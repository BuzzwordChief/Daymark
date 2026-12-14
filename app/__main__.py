"""Run Daymark from a directory or a .pyz using the Python standard library."""
import argparse
from contextlib import closing
from datetime import date
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from pathlib import Path
import sqlite3
from time import time_ns
import webbrowser
from uuid import uuid4
from urllib.parse import quote, unquote, urlsplit

import versions
from assets import CONTENT_TYPES, asset
from boards import DONE, MAYBE, NOT_NOW, maintain, workspace, validate_checkins, without_project
from mailreader import preview, render_mail_html, safe_filename
from officepreview import render_office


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


def preview_type(filename, content):
    """Only serve recognized, matching formats inline. Keep other uploads as downloads."""
    ext = Path(filename).suffix.lower()
    if ext == '.pdf' and b'%PDF-' in content[:1024]:
        return 'application/pdf'
    if ext in ('.png', '.apng') and content.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if ext in ('.jpg', '.jpeg', '.jfif') and content.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if ext == '.gif' and content.startswith((b'GIF87a', b'GIF89a')):
        return 'image/gif'
    if ext == '.webp' and content[:4] == b'RIFF' and content[8:12] == b'WEBP':
        return 'image/webp'
    if ext == '.avif' and content[4:12] in (b'ftypavif', b'ftypavis'):
        return 'image/avif'
    if ext == '.bmp' and content.startswith(b'BM'):
        return 'image/bmp'
    return None


def document_images(data):
    images = {}
    for project in data['projects']:
        for doc in project['docs']:
            for image in doc.get('images', []):
                key, title = image['id'], image['title']
                if (not re.fullmatch(r'inline-[a-f0-9-]{32,40}', key) or key in images
                        or not re.fullmatch(r'[^/\\\x00-\x1f]{1,255}', title)):
                    raise ValueError('Invalid document image')
                images[key] = title
    return images


def read_document(content_type, payload, field='workspace'):
    # FormData sends the workspace JSON and only the newly inserted images.
    # Keep the bytes out of the workspace text, including on subsequent saves.
    message = BytesParser(policy=default).parsebytes(
        b'Content-Type: ' + content_type.encode('ascii') + b'\r\n\r\n' + payload)
    parts = {}
    for part in message.iter_parts():
        name = part.get_param('name', header='content-disposition')
        if not name or name in parts or part.is_multipart():
            raise ValueError('Invalid document upload')
        parts[name] = part.get_payload(decode=True)
    return json.loads(parts.pop(field)), parts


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

    if data.get('theme', 'system') not in ('system', 'dark', 'light'):
        raise ValueError('Invalid theme')
    validate_checkins(data)
    projects = data['projects']
    if not isinstance(projects, list) or not isinstance(data['mail'], list):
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
        validate_checkins(p)
        if (not isinstance(p.get('starred', False), bool) or
                not isinstance(p.get('description', ''), str)):
            raise ValueError('Invalid project details')
        if not label(p['name']):
            raise ValueError('Missing project name')
        for field in ('cards', 'docs', 'history', 'hills', 'checks'):
            if not isinstance(p[field], list):
                raise ValueError('Missing collection')
        for field in ('columns', 'files', 'clips'):
            if not isinstance(p.get(field, []), list):
                raise ValueError('Invalid collection')
        clip_ids = set()
        for clip in p.get('clips', []):
            cid = key(clip)
            if cid in clip_ids or not label(clip['text']) or not isinstance(clip.get('label', ''), str):
                raise ValueError('Invalid clip')
            source = clip.get('source')
            if source is not None:
                if (not isinstance(source, dict)
                        or source.get('kind') not in ('email', 'document', 'file', 'card')
                        or type(source.get('id')) not in (str, int)
                        or not str(source['id']).strip()):
                    raise ValueError('Invalid clip source')
            clip_ids.add(cid)
        if not all((p['id'], key(f)) in existing_files for f in p.get('files', [])):
            raise ValueError('Unknown file')
        days = p.get('archiveDays', 30)
        if type(days) is not int or not 0 <= days <= 3650:
            raise ValueError('Invalid retention')
        validate_scopes(p['hills'])
        for record in p['history']:
            validate_scopes(record['hills'])
        if len({str(doc['id']) for doc in p['docs']}) != len(p['docs']):
            raise ValueError('Duplicate document')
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
            if not isinstance(c.get('golden', False), bool):
                raise ValueError('Invalid priority')
            for step in c['steps']:
                if not label(step['text']) or type(step['done']) is not bool:
                    raise ValueError('Invalid checklist step')
            card_ids.add(c['id'])
            if 'active' in c:
                date.fromisoformat(c['active'])
    if type(data['next']) is not int or data['next'] <= max(card_ids, default=0):
        raise ValueError('Invalid card sequence')
    if not all(key(m) in existing_mail for m in data['mail']):
        raise ValueError('Unknown message')


def initialize(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, rev INTEGER, data TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, ext TEXT, original BLOB)')
        db.execute('CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY, filename TEXT, content BLOB)')
        versions.initialize(db)
        db.execute('INSERT OR IGNORE INTO workspace VALUES(1,0,?)', (encode_state(workspace()),))

        old, = db.execute('SELECT data FROM workspace WHERE id=1').fetchone()
        current = encode_state(maintain(json.loads(old)))
        if current != old:
            db.execute('UPDATE workspace SET rev=rev+1,data=? WHERE id=1', (current,))


class Handler(BaseHTTPRequestHandler):
    def reply(self, body, mime='application/json', status=200, filename=None, sandboxed=None):
        if not isinstance(body, bytes):
            body = encode_state(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('X-Content-Type-Options', 'nosniff')
        pdf = mime == 'application/pdf'
        if pdf:
            policy = "frame-ancestors 'self'; base-uri 'none'; form-action 'none'; script-src 'none'"
        elif sandboxed == 'mail':
            policy = ("default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'self'; "
                      "script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
        elif sandboxed == 'office':
            policy = ("default-src 'none'; style-src 'unsafe-inline'; img-src data:; "
                      "script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")
        else:
            policy = ("default-src 'self'; object-src 'none'; img-src 'self' data: blob:; "
                      "style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Content-Security-Policy', policy)
        if filename:
            disposition = 'inline' if pdf or sandboxed or mime.startswith('image/') else 'attachment'
            self.send_header('Content-Disposition', disposition + "; filename*=UTF-8''" + quote(filename, safe=''))
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        return self.headers.get('Host') == self.server.host and self.headers.get(
            'Origin', self.server.url) == self.server.url

    def do_GET(self):
        if not self.allowed():
            return self.reply('Invalid local request.', status=403)
        name = urlsplit(self.path).path[1:] or 'index.html'
        if name in CONTENT_TYPES:
            return self.reply(asset(name), CONTENT_TYPES[name])
        with closing(sqlite3.connect(self.server.db)) as db:
            if name == 'state':
                db.execute('BEGIN')
                rev, data = db.execute('SELECT rev,data FROM workspace WHERE id=1').fetchone()
                return self.reply(dict(rev=rev, data=json.loads(data), versions=versions.controls(db)))
            if name.startswith(('download/', 'preview/')):
                action, key = name.split('/', 1)
                # Direct browser tabs get a URL ending in the original filename.
                # Keep the short preview URLs used by older links and embeds.
                key, named, title = key.partition('/')
                if key.startswith('inline-') and versions.hidden_image(db, key):
                    return self.reply('Item not found.', status=404)
                row = db.execute('SELECT filename,content FROM uploads WHERE id=?', (key,)).fetchone()
                if row:
                    filename, content = row
                    if named and (action != 'preview' or unquote(title) != filename):
                        return self.reply('Item not found.', status=404)
                    if action == 'preview':
                        mime = preview_type(filename, content)
                        if mime:
                            return self.reply(content, mime, filename=filename)
                        rendered = render_office(filename, content)
                        if rendered is not None:
                            return self.reply(rendered.encode('utf-8'), 'text/html; charset=utf-8',
                                              filename=filename, sandboxed='office')
                        return self.reply('No preview available.', status=415)
                    return self.reply(content, 'application/octet-stream', filename=filename)
            if name.startswith('mail/'):
                row = db.execute('SELECT ext,original FROM messages WHERE id=?', (name[5:],)).fetchone()
                if row:
                    try:
                        rendered = render_mail_html(row[1], row[0])
                    except Exception:
                        return self.reply('No preview available.', status=415)
                    return self.reply(rendered.encode('utf-8'), 'text/html; charset=utf-8', sandboxed='mail')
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
        content_type = self.headers.get('Content-Type', '')
        document = re.fullmatch(r'/document/([\w-]{1,128})/([\w-]{1,128})', self.path)
        history = re.fullmatch(r'/history/([\w-]{1,128})/([\w-]{1,128})/(undo|redo)', self.path)
        multipart = (self.path == '/state' or document) and content_type.startswith('multipart/form-data;')
        if multipart and size > 2 * MAX_BYTES + 65536:
            return self.reply('Add up to 25 MiB of new images at a time.', status=413)
        if not multipart and size > MAX_BYTES:
            return self.reply('The request exceeds 25 MiB.', status=413)
        payload = self.rfile.read(size)
        if len(payload) != size:
            return self.reply('Incomplete upload. Please try again.', status=400)

        path = urlsplit(self.path).path
        images = {}
        if multipart:
            try:
                request, images = read_document(content_type, payload, 'document' if document else 'workspace')
            except (ValueError, KeyError, TypeError, RecursionError):
                return self.reply('Could not read the document and its images.', status=400)
            if sum(map(len, images.values())) > MAX_BYTES:
                return self.reply('Add up to 25 MiB of new images at a time.', status=413)
        parts = path.split('/', 3)
        deletion = re.fullmatch(r'/delete-project/([A-Za-z0-9_-]{1,128})', path)
        attachments = []
        if path.startswith('/import/'):
            if len(parts) != 4 or parts[2] not in ('msg', 'eml'):
                return self.reply('Unknown email import.', status=404)
            # Decoding can be slow. Acquire the write lock and check the
            # revision only after the preview has been prepared.
            try:
                mail = preview(payload, parts[2])
            except Exception:
                return self.reply('Could not read the message. Try saving it as an Outlook Unicode .msg or .eml file.', status=400)
            attachments = mail.pop('_attachments', [])
            today = date.today().isoformat()
            now_ms = time_ns() // 1_000_000
            mail.update(id=uuid4().hex, date=today, modified=now_ms, projects=[parts[3]])
        elif not (deletion or document or history) and path != '/state' and not path.startswith('/upload/'):
            return self.reply('Unknown operation.', status=404)

        with closing(sqlite3.connect(self.server.db)) as db, db:
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('BEGIN IMMEDIATE')
            current, old = db.execute('SELECT rev,data FROM workspace WHERE id=1').fetchone()
            if current != rev:
                return self.reply('Another window changed your workspace. Reload before saving.', status=409)
            previous = json.loads(old)
            if history:
                data = previous
                if not versions.restore(db, data, *history.groups()):
                    return self.reply('No further edits in that direction.', status=404)
            elif path == '/state' or deletion or document:
                try:
                    if not multipart:
                        request = json.loads(payload)
                    if deletion:
                        # A normal save must never be able to drop a project.
                        # Remove only the confirmed ID from the stored revision.
                        key = deletion[1]
                        project = next((p for p in previous['projects'] if p['id'] == key), None)
                        if not project:
                            return self.reply('Project not found.', status=404)
                        if request != {'name': project['name']}:
                            return self.reply('Project name does not match.', status=400)
                        data = without_project(previous, key)
                    elif document:
                        project_id, doc_id = document.groups()
                        project = next((p for p in previous['projects'] if p['id']==project_id), None)
                        if not project or str(request['id']) != doc_id:
                            return self.reply('Document not found.', status=404)
                        docs = [request] + [d for d in project['docs'] if str(d['id']) != doc_id]
                        data = dict(previous, projects=[
                            dict(p, docs=docs) if p is project else p for p in previous['projects']])
                        validate_state(data, previous)
                    else:
                        data = request
                        validate_state(data, previous)
                    old_images = document_images(previous)
                    kept_images = document_images(data)
                    added = kept_images.keys() - old_images.keys()
                    if document:
                        for key in list(added):
                            if versions.owns_image(db, document.groups(), key, kept_images[key]):
                                added.remove(key)
                                images.pop(key, None)
                    if images.keys() != added:
                        raise ValueError('Missing document image')
                    for key in old_images.keys() & kept_images.keys():
                        if kept_images[key] != old_images[key]:
                            raise ValueError('Invalid document image')
                except (TypeError, ValueError, KeyError, AttributeError, IndexError, RecursionError):
                    return self.reply('Invalid workspace update. Nothing was saved.', status=400)
                for key, content in images.items():
                    if not (preview_type(kept_images[key], content) or '').startswith('image/'):
                        return self.reply('Could not read ' + kept_images[key] + ' as an image.', status=400)
                # Insert and prune images in the same transaction as the document.
                db.executemany('INSERT INTO uploads VALUES(?,?,?)',
                               [(key, kept_images[key], content) for key, content in images.items()])
                versions.record(db, previous, data)
                versions.prune_images(db, kept_images)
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
                upload = dict(id=key, title=name, size=size, date=date.today().isoformat(),
                              modified=time_ns() // 1_000_000)
                project.setdefault('files', []).insert(0, upload)
                db.execute('INSERT INTO uploads VALUES(?,?,?)', (key, name, payload))
            else:
                data = previous
                project = next((p for p in data['projects'] if p['id'] == parts[3]), None)
                if not project:
                    return self.reply('Project not found.', status=404)
                data['mail'].insert(0, mail)
                db.execute('INSERT INTO messages VALUES(?,?,?)', (mail['id'], parts[2], payload))
                imported = []
                for idx, (att_name, att_bytes) in enumerate(attachments, 1):
                    if not att_bytes or len(att_bytes) > MAX_BYTES:
                        continue
                    clean_name = safe_filename(att_name, f'attachment-{idx}')
                    key = uuid4().hex
                    imported.append((
                        dict(id=key, title=clean_name, size=len(att_bytes),
                             date=today, modified=now_ms, mail=mail['id']),
                        clean_name,
                        att_bytes,
                    ))
                if imported:
                    files = project.setdefault('files', [])
                    files[:0] = [entry for entry, _, _ in imported]
                    db.executemany('INSERT INTO uploads VALUES(?,?,?)',
                                   [(entry['id'], clean_name, att_bytes) for entry, clean_name, att_bytes in imported])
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
            controls = versions.controls(db)
        self.reply(dict(rev=rev+1, data=data, versions=controls))


def main():
    parser = argparse.ArgumentParser(description='Daymark local workspace')
    parser.add_argument('--db', type=Path, default=Path.home() / 'Daymark.sqlite3')
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--no-browser', action='store_true')
    parser.add_argument('--backup', type=Path, help='Write a consistent backup to a new file and exit')
    args = parser.parse_args()
    if args.backup:
        backup(args.db.resolve(), args.backup)
        print(f'Backup saved to {args.backup}')
        return
    initialize(args.db)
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
