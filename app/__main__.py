"""Run Daymark from a directory or a .pyz using the Python standard library."""
import argparse
from functools import cache
from contextlib import closing
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from pathlib import Path
import sqlite3
import webbrowser
from uuid import uuid4
from urllib.parse import quote, unquote, urlsplit

from boards import DONE, MAYBE, NOT_NOW, maintain
from mailreader import preview
from sample import workspace


def backup(source, target):
    with closing(sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)) as src:
        with target.open('xb'):
            pass
        try:
            with closing(sqlite3.connect(target)) as dst:
                src.backup(dst)
                if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                    raise ValueError('Backup integrity check failed')
        except Exception:
            target.unlink(missing_ok=True)
            raise


MAX_BYTES = 25 * 1024 * 1024
COLUMN_COLORS = {'doing', 'waiting', 'coral', 'todo', 'done', 'later'}


def encode_state(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':'))


def validate_state(data, previous):
    def key(item):
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,128}', item['id']):
            raise ValueError('Invalid identifier')
        return item['id']

    def label(value):
        return isinstance(value, str) and value.strip()

    def validate_scopes(scopes):
        if not isinstance(scopes, list):
            raise ValueError('Invalid hill chart')
        for h in scopes:
            if (type(h['pos']) not in (int, float) or not 0 <= h['pos'] <= 100
                    or type(h['color']) is not int or not 0 <= h['color'] < 8
                    or not label(h['name'])):
                raise ValueError('Invalid hill scope')

    projects = data['projects']
    if not isinstance(projects, list) or not projects or not isinstance(data['mail'], list):
        raise ValueError('Bad workspace')
    pins = data.get('pins', [])
    if not isinstance(pins, list) or any(type(i) is not int for i in pins):
        raise ValueError('Invalid pins')
    ids = {key(p) for p in projects}
    if len(ids) != len(projects) or not {key(p) for p in previous['projects']} <= ids:
        raise ValueError('Invalid projects')
    existing_files = {(p['id'], f['id']) for p in previous['projects'] for f in p.get('files', [])}
    existing_mail = {m['id'] for m in previous['mail']}
    card_ids = set()
    for p in projects:
        if not label(p['name']):
            raise ValueError('Missing project name')
        for field in ('cards', 'docs', 'history', 'hills', 'checks'):
            if not isinstance(p[field], list):
                raise ValueError('Missing collection')
        for field in ('columns', 'files'):
            if not isinstance(p.get(field, []), list):
                raise ValueError('Invalid collection')
        if not all((p['id'], key(f)) in existing_files for f in p.get('files', [])):
            raise ValueError('Unknown file')
        days = p.get('archiveDays', 30)
        if type(days) is not int or not 0 <= days <= 3650:
            raise ValueError('Invalid retention')
        validate_scopes(p['hills'])
        for record in p['history']:
            validate_scopes(record['hills'])
        for doc in p['docs']:
            if not label(doc['title']) or not isinstance(doc['body'], str):
                raise ValueError('Invalid document')
        lanes = {MAYBE, NOT_NOW, DONE}
        if 'columns' not in p:
            lanes.update((1, 2))  # Legacy stages, converted by maintain().
        for col in p.get('columns', []):
            if (col['color'] not in COLUMN_COLORS or type(col['id']) is not int
                    or col['id'] <= 0 or col['id'] in lanes or not label(col['name'])):
                raise ValueError('Invalid column')
            lanes.add(col['id'])
        for c in p['cards']:
            if (type(c['id']) is not int or c['id'] in card_ids or not label(c['title'])
                    or type(c['lane']) is not int or c['lane'] not in lanes
                    or not isinstance(c.get('body', ''), str) or not isinstance(c['steps'], list)):
                raise ValueError('Invalid card')
            card_ids.add(c['id'])
            if 'active' in c:
                date.fromisoformat(c['active'])
    if type(data['next']) is not int or data['next'] <= max(card_ids, default=0):
        raise ValueError('Invalid card sequence')
    if not all(key(m) in existing_mail for m in data['mail']):
        raise ValueError('Unknown message')


def initialize(path, blank):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, ext TEXT, original BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY, filename TEXT, content BLOB)')
        sample = b'' if blank else asset('website-study.pdf')
        seed = workspace(blank, len(sample))
        inserted = db.execute('INSERT OR IGNORE INTO workspace VALUES(1,0,?)', (encode_state(seed),))
        if inserted.rowcount and sample:
            info = seed['projects'][0]['files'][0]
            db.execute('INSERT INTO uploads VALUES(?,?,?)', (info['id'], info['title'], sample))

        old, = db.execute('SELECT data FROM workspace WHERE id=1').fetchone()
        current = encode_state(maintain(json.loads(old)))
        if current != old:
            db.execute('UPDATE workspace SET rev=rev+1,data=? WHERE id=1', (current,))


@cache
def asset(name):
    if '__loader__' in globals() and hasattr(__loader__, 'archive'):
        return __loader__.get_data('static/' + name)
    return (Path(__file__).parent / 'static' / name).read_bytes()


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, mime='application/json', status=200, filename=None):
        if not isinstance(body, bytes):
            body = encode_state(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        if filename:
            self.send_header('Content-Disposition', "attachment; filename*=UTF-8''" + quote(filename, safe=''))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return self.headers.get('Host') == self.server.host and self.headers.get(
            'Origin', self.server.url) == self.server.url

    def do_GET(self):
        if not self.allowed():
            return self.reply('Invalid local request.', status=403)
        name = urlsplit(self.path).path[1:] or 'index.html'
        types = {'navigation.js':'text/javascript','motion.js':'text/javascript',
                 'pdf-preview.js':'text/javascript','pdf.mjs':'text/javascript',
                 'pdf.worker.mjs':'text/javascript','pdf-assets.json':'application/json',
                 'PDFjs-LICENSE.txt':'text/plain','writing.js': 'text/javascript', 'trix.js':'text/javascript','trix.css':'text/css',
                 'index.html': 'text/html; charset=utf-8', 'style.css': 'text/css',
                 'app.js': 'text/javascript', 'inter.woff2': 'font/woff2',
                 'mark.svg': 'image/svg+xml', 'hill.js': 'text/javascript',
                 'cover.svg': 'image/svg+xml', 'Inter-LICENSE.txt': 'text/plain', 'Trix-LICENSE.txt': 'text/plain'}
        if name in types:
            return self.reply(asset(name), types[name])
        with closing(sqlite3.connect(self.server.db)) as db:
            if name == 'state':
                rev, data = db.execute('SELECT rev,data FROM workspace WHERE id=1').fetchone()
                return self.reply(dict(rev=rev, data=json.loads(data)))
            if name.startswith('download/'):
                row = db.execute('SELECT filename,content FROM uploads WHERE id=?', (name[9:],)).fetchone()
                if row:
                    return self.reply(row[1], 'application/octet-stream', filename=row[0])
            if name.startswith('original/'):
                row = db.execute('SELECT ext,original FROM messages WHERE id=?', (name[9:],)).fetchone()
                if row:
                    return self.reply(row[1], 'application/octet-stream', filename='message.' + row[0])
        self.reply('Item not found.', status=404)

    def do_POST(self):
        if not self.allowed() or self.headers.get('X-Daymark') != 'local':
            return self.reply('Invalid local request.', status=403)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            rev = int(self.headers['If-Match'])
        except (ValueError, TypeError):
            return self.reply('Missing or invalid request headers.', status=400)
        if size <= 0:
            return self.reply('Please send a nonempty file or workspace.', status=400)
        if size > MAX_BYTES:
            return self.reply('The request exceeds 25 MiB.', status=413)
        payload = self.rfile.read(size)
        if len(payload) != size:
            return self.reply('Incomplete upload. Please try again.', status=400)

        path = urlsplit(self.path).path
        parts = path.split('/', 3)
        if path.startswith('/import/'):
            if len(parts) != 4 or parts[2] not in ('msg', 'eml'):
                return self.reply('Unknown email import.', status=404)
            # Decoding can be slow. Acquire the write lock and check the
            # revision only after the preview has been prepared.
            try:
                mail = preview(payload, parts[2])
            except Exception:
                return self.reply('Could not read the message. Try saving it as an Outlook Unicode .msg or .eml file.', status=400)
            mail.update(id=uuid4().hex, date=date.today().isoformat(), projects=[parts[3]])
        elif path != '/state' and not path.startswith('/upload/'):
            return self.reply('Unknown operation.', status=404)

        with closing(sqlite3.connect(self.server.db)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            current, old = db.execute('SELECT rev,data FROM workspace WHERE id=1').fetchone()
            if current != rev:
                return self.reply('Another window changed your workspace. Reload before saving.', status=409)
            previous = json.loads(old)
            if path == '/state':
                try:
                    data = json.loads(payload)
                    validate_state(data, previous)
                except (TypeError, ValueError, KeyError, AttributeError, IndexError, RecursionError):
                    return self.reply('Invalid workspace update. Nothing was saved.', status=400)
                removed = {m['id'] for m in previous['mail']} - {m['id'] for m in data['mail']}
                db.executemany('DELETE FROM messages WHERE id=?', [(key,) for key in removed])
                old_files = {f['id'] for p in previous['projects'] for f in p.get('files', [])}
                kept = {f['id'] for p in data['projects'] for f in p.get('files', [])}
                db.executemany('DELETE FROM uploads WHERE id=?', [(key,) for key in old_files - kept])
            elif path.startswith('/upload/'):
                data = previous
                project = next((p for p in data['projects'] if p['id'] == parts[2]), None)
                if not project or len(parts) != 4:
                    return self.reply('Choose a project and a file.', status=400)
                name = unquote(parts[3]).replace('\\', '/').split('/')[-1]
                if not name or len(name) > 255 or any(ord(ch) < 32 for ch in name) or name in ('.','..'):
                    return self.reply('Choose a valid filename up to 255 characters.', status=400)
                key = uuid4().hex
                project.setdefault('files', []).insert(0, dict(id=key, title=name, size=size, date=date.today().isoformat()))
                db.execute('INSERT INTO uploads VALUES(?,?,?)', (key, name, payload))
            else:
                data = previous
                if not any(p['id'] == parts[3] for p in data['projects']):
                    return self.reply('Project not found.', status=404)
                data['mail'].insert(0, mail)
                db.execute('INSERT INTO messages VALUES(?,?,?)', (mail['id'], parts[2], payload))
            try:
                encoded = encode_state(maintain(data))
                length = len(encoded.encode('utf-8'))
            except (TypeError, ValueError, KeyError, AttributeError, IndexError, RecursionError):
                db.rollback()
                return self.reply('Invalid workspace update. Nothing was saved.', status=400)
            if length > MAX_BYTES:
                db.rollback()
                return self.reply('This update would exceed the workspace text limit.', status=413)
            db.execute('UPDATE workspace SET rev=rev+1,data=? WHERE id=1', (encoded,))
        self.reply(dict(rev=rev+1, data=data))


def main():
    parser = argparse.ArgumentParser(description='Daymark local workspace')
    parser.add_argument('--db', type=Path)
    parser.add_argument('--port', type=int, default=0)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--blank', action='store_true', help='Start without examples (the default)')
    mode.add_argument('--demo', action='store_true', help='Explore a separate sample database')
    parser.add_argument('--no-browser', action='store_true')
    parser.add_argument('--backup', type=Path, help='Write a consistent backup to a new file and exit')
    args = parser.parse_args()
    if args.db is None:
        args.db = Path.home() / ('Daymark-demo.sqlite3' if args.demo else 'Daymark.sqlite3')
    if args.backup:
        backup(args.db.resolve(), args.backup)
        print(f'Backup saved to {args.backup}')
        return
    initialize(args.db, not args.demo)
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.db = args.db
        server.host = f'127.0.0.1:{server.server_port}'
        server.url = 'http://' + server.host
        print(f'Daymark is running at {server.url}\nData: {args.db.resolve()}\nPress Ctrl+C to stop.', flush=True)
        if not args.no_browser:
            webbrowser.open(server.url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
