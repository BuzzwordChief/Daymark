"""Exercise the actual packaged server with in-memory HTTP requests, without binding a port."""
from contextlib import closing
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
import copy
import json
import sqlite3
import struct
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
from fixtures import (
    ARCHIVE, SAMPLE_PNG, load_app, sample_docx, sample_eml_with_table_and_attachments,
    sample_xlsx, seed,
)

app = load_app()


def fixture_msg():
    """Synthetic Unicode MSG, with a mini stream and a larger regular body stream."""
    empty, end = 0xffffffff, 0xfffffffe
    data = bytearray(13 * 512)
    data[:8] = bytes.fromhex('d0cf11e0a1b11ae1')
    struct.pack_into('<5H', data, 24, 62, 3, 0xfffe, 9, 6)
    struct.pack_into('<9I', data, 44, 1, 1, 0, 4096, 2, 1, end, 0, 0)
    struct.pack_into('<108I', data, 80, *[empty]*108)
    struct.pack_into('<128I', data, 512, 0xfffffffd, end, end, end, *range(5, 12), end, *[empty]*116)
    struct.pack_into('<128I', data, 3*512, end, end, *[empty]*126)

    def entry(i, name, first, size, child=empty, right=empty):
        start = 2*512 + i*128
        encoded = (name+'\0').encode('utf-16-le')
        data[start:start+len(encoded)] = encoded
        struct.pack_into('<HBBIII', data, start+64, len(encoded), 2 if i else 5, 1, empty, right, child)
        struct.pack_into('<IQ', data, start+116, first, size)

    entry(0, 'Root Entry', 3, 128, child=1)
    for i, (tag, text) in enumerate([('0037', 'Team review'), ('0C1A', 'André')]):
        encoded = (text+'\0').encode('utf-16-le')
        entry(i+1, '__substg1.0_'+tag+'001F', i, len(encoded), right=i+2)
        start = 4*512 + 64*i
        data[start:start+len(encoded)] = encoded
    entry(3, '__substg1.0_1000001F', 4, 4096)
    data[5*512:] = ('Next steps'+' '*2038).encode('utf-16-le')
    return bytes(data)


def build_cfb_msg(root_streams, attachments=()):
    """Build a valid MS-CFB .msg file with arbitrary root streams and attachment sub-storages."""
    empty, end, fat_sect = 0xffffffff, 0xfffffffe, 0xfffffffd
    # Lay out every stream in regular 512-byte sectors (streams < 4096 use mini-stream).
    # Keep it clean: store all small streams in the mini-stream and large streams in regular sectors.
    mini_chunks = bytearray()
    mini_fat = []
    regular_sectors = []
    fat = []

    def alloc_regular(raw):
        if not raw:
            return end
        first = len(regular_sectors)
        chunks = [raw[i:i+512].ljust(512, b'\0') for i in range(0, len(raw), 512)]
        for idx, chunk in enumerate(chunks):
            regular_sectors.append(chunk)
            fat.append(first + idx + 1 if idx + 1 < len(chunks) else end)
        return first

    def alloc_mini(raw):
        if not raw:
            return end
        first = len(mini_fat)
        chunks = [raw[i:i+64].ljust(64, b'\0') for i in range(0, len(raw), 64)]
        for idx, chunk in enumerate(chunks):
            mini_chunks.extend(chunk)
            mini_fat.append(first + idx + 1 if idx + 1 < len(chunks) else end)
        return first

    # Reserve directory entries as a list of dicts.
    dir_entries = [dict(name='Root Entry', obj_type=5, left=empty, right=empty, child=empty, first=end, size=0)]

    def add_tree(items):
        """Add directory entries chained by right-sibling pointers; return first entry index."""
        if not items:
            return empty
        first_idx = len(dir_entries)
        for pos, item in enumerate(items):
            idx = len(dir_entries)
            item['right'] = idx + 1 if pos + 1 < len(items) else empty
            dir_entries.append(item)
        return first_idx

    def stream_item(name, raw):
        if len(raw) < 4096:
            first = alloc_mini(raw)
        else:
            first = alloc_regular(raw)
        return dict(name=name, obj_type=2, left=empty, right=empty, child=empty, first=first, size=len(raw))

    # Build root children: streams + attachment storages.
    root_items = [stream_item(name, raw) for name, raw in root_streams.items()]
    att_specs = []
    for idx, att_streams in enumerate(attachments):
        att_entry = dict(name=f'__attach_version1.0_#{idx:08X}', obj_type=1, left=empty, right=empty, child=empty, first=0, size=0)
        root_items.append(att_entry)
        att_specs.append((att_entry, att_streams))
    dir_entries[0]['child'] = add_tree(root_items)
    for att_entry, att_streams in att_specs:
        child_items = [stream_item(name, raw) for name, raw in att_streams.items()]
        att_entry['child'] = add_tree(child_items)

    # Allocate mini-stream container and mini-FAT in regular sectors.
    if mini_chunks:
        dir_entries[0]['first'] = alloc_regular(bytes(mini_chunks))
        dir_entries[0]['size'] = len(mini_chunks)
    if mini_fat:
        mf_bytes = b''.join(struct.pack('<I', x) for x in mini_fat)
        mini_fat_start = alloc_regular(mf_bytes)
        mini_fat_count = (len(mf_bytes) + 511) // 512
    else:
        mini_fat_start = end
        mini_fat_count = 0

    # Serialize directory entries.
    dir_bytes = bytearray()
    for ent in dir_entries:
        rec = bytearray(128)
        encoded = (ent['name'] + '\0').encode('utf-16-le')
        rec[:len(encoded)] = encoded
        struct.pack_into('<HBBIII', rec, 64, len(encoded), ent['obj_type'], 1, ent['left'], ent['right'], ent['child'])
        struct.pack_into('<II', rec, 116, ent['first'], ent['size'])
        dir_bytes.extend(rec)
    dir_start = alloc_regular(bytes(dir_bytes))

    # Allocate FAT sectors (handles up to 109 FAT sectors).
    fat_sectors_ids = []
    while True:
        needed = (len(fat) + len(fat_sectors_ids) + 127) // 128
        if needed == len(fat_sectors_ids):
            break
        fat_sectors_ids.append(len(regular_sectors))
        regular_sectors.append(b'\0' * 512)
        fat.append(fat_sect)

    fat_padded = fat + [empty] * (len(fat_sectors_ids) * 128 - len(fat))
    for i, sect_id in enumerate(fat_sectors_ids):
        regular_sectors[sect_id] = b''.join(struct.pack('<I', x) for x in fat_padded[i*128:(i+1)*128])

    header = bytearray(512)
    header[:8] = bytes.fromhex('d0cf11e0a1b11ae1')
    struct.pack_into('<5H', header, 24, 62, 3, 0xfffe, 9, 6)
    struct.pack_into('<8I', header, 44, len(fat_sectors_ids), dir_start, 0, 4096, mini_fat_start, mini_fat_count, end, 0)
    difat = fat_sectors_ids + [empty] * (109 - len(fat_sectors_ids))
    struct.pack_into('<109I', header, 76, *difat)
    return bytes(header) + b''.join(regular_sectors)


class Request:
    def __init__(self, path, body, rev, origin, method=None, content_type=None):
        headers = f'Host: 127.0.0.1:8123\r\nX-Daymark: local\r\nOrigin: {origin}\r\n'
        if content_type:
            headers += f'Content-Type: {content_type}\r\n'
        method = method or ('POST' if body else 'GET')
        wire = f'{method} /{path} HTTP/1.0\r\n{headers}Content-Length: {len(body)}\r\nIf-Match: {rev}\r\n\r\n'
        self.input = BytesIO(wire.encode() + body)
        self.output = bytearray()

    def makefile(self, *args):
        return self.input

    def sendall(self, data):
        self.output.extend(data)


class DaymarkTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name)/'test.sqlite3'
        self.initialize = app['initialize']
        seed(app, self.path)
        self.server = SimpleNamespace(host='127.0.0.1:8123', url='http://127.0.0.1:8123', db=self.path)

    def request(self, path, body=b'', status=200, rev=0, origin=None, method=None):
        req = Request(path, body, rev, origin or self.server.url, method)
        app['Handler'](req, ('127.0.0.1', 123), self.server)
        header, response = bytes(req.output).split(b'\r\n\r\n', 1)
        self.assertEqual(int(header.split()[1]), status)
        return json.loads(response) if b'application/json' in header else response

    def test_assets(self):
        for path in ['', 'style.css', 'app.js', 'mark.svg', 'trix.css', 'trix.js', 'Trix-LICENSE.txt',
                     'writing.js', 'hill.js', 'inter.woff2', 'home.js', 'home.css', 'controls.js', 'editors.js', 'menus.js', 'day.js',
                     'pins.css', 'pins.js', 'checkins.css', 'document.css', 'document.js', 'clips.js']:
            self.assertTrue(self.request(path))
        self.request('test.sqlite3', status=404)
        self.request('state', status=403, origin='https://other.invalid')

    def test_project_organization(self):
        state = self.request('state')['data']
        # Unused organization metadata from an older database must not
        # prevent existing projects being loaded and saved.
        state['folders'] = [dict(id='sites', name='Sites')]
        project = state['projects'][0]
        project.update(folder='sites', description='A short project description', starred=True)
        saved = self.request('state', json.dumps(state).encode())
        self.initialize(self.path)
        self.assertEqual(self.request('state'), saved)
        self.assertEqual(saved['data']['projects'][0], project)
        for field, value in [('starred', 1), ('description', {})]:
            update = copy.deepcopy(state)
            update['projects'][0][field] = value
            self.request('state', json.dumps(update).encode(), status=400, rev=1)
        self.assertEqual(self.request('state'), saved)

    def test_project_overview(self):
        state = self.request('state')['data']
        project = state['projects'][0]
        self.assertEqual(len(project['hills']), 5)
        ids = {scope['id'] for scope in project['hills']}
        assigned = {card.get('scope') for card in project['cards'] if card.get('scope')}
        self.assertEqual(assigned, ids)
        before = project['history'][0]['hills'][0]['pos']
        project['hills'][0]['pos'] = 99
        project['status'] = 'At risk'
        self.request('state', json.dumps(state).encode())
        saved = self.request('state')['data']['projects'][0]
        self.assertEqual(saved['status'], 'At risk')
        self.assertEqual(saved['hills'][0]['pos'], 99)
        self.assertEqual(saved['history'][0]['hills'][0]['pos'], before)

    def test_completed_project_keeps_cards_pins_and_files_on_restart(self):
        state = self.request('state')['data']
        project = state['projects'][0]
        project.update(status='Complete', starred=True)
        project['cards'][0]['active'] = '2020-01-01'
        saved = self.request('state', json.dumps(state).encode())
        self.initialize(self.path)
        self.assertEqual(self.request('state'), saved)
        self.assertEqual(saved['data'], state)
        self.assertTrue(self.request('preview/test-pdf').startswith(b'%PDF'))

    def test_project_removal_requires_explicit_request_and_matching_revision(self):
        before = self.request('state')
        state = copy.deepcopy(before['data'])
        state['projects'].pop(0)
        self.request('state', json.dumps(state).encode(), status=400)
        body = b'{"name":"My project"}'
        self.request('delete-project/site', body, status=409, rev=1)
        self.request('delete-project/site', b'{"name":"App"}', status=400)
        self.request('delete-project/unknown', body, status=404)
        self.request('delete-project/site', body, status=403, origin='https://other.invalid')
        self.assertEqual(self.request('state'), before)
        self.assertTrue(self.request('download/test-pdf'))

    def test_delete_owns_only_project_files_and_unshared_mail(self):
        raw = fixture_msg()
        state = self.request('import/msg/site', raw)['data']
        shared = state['mail'][0]['id']
        state['mail'][0]['projects'].append('app')
        self.request('state', json.dumps(state).encode(), rev=1)
        result = self.request('import/eml/site', b'Subject: Project mail\r\n\r\nTest', rev=2)
        private = result['data']['mail'][0]['id']
        result = self.request('upload/ops/keep.txt', b'keep', rev=3)
        kept_file = result['data']['projects'][2]['files'][0]['id']
        saved = self.request('delete-project/site', b'{"name":"My project"}', rev=4)
        self.assertEqual(saved['rev'], 5)
        self.assertEqual(saved['data']['projects'], result['data']['projects'][1:])
        self.assertEqual(saved['data']['pins'], [])
        self.assertEqual(saved['data']['next'], state['next'])
        self.assertEqual([m['id'] for m in saved['data']['mail']], [shared, 'unlinked'])
        self.assertEqual(saved['data']['mail'][0]['projects'], ['app'])
        self.request('original/'+private, status=404)
        self.request('download/test-pdf', status=404)
        self.assertEqual(self.request('original/'+shared), raw)
        self.assertEqual(self.request('download/'+kept_file), b'keep')
        self.initialize(self.path)
        self.assertEqual(self.request('state'), saved)

    def test_delete_last_project_keeps_global_workspace(self):
        state = self.request('state')['data']
        state.update(theme='dark', checks=[dict(id='global', date='2026-01-01', focus='Keep')])
        self.request('state', json.dumps(state).encode())
        for rev, project in enumerate(state['projects'], 1):
            saved = self.request('delete-project/'+project['id'],
                                 json.dumps({'name':project['name']}).encode(), rev=rev)
        self.initialize(self.path)
        self.assertEqual(self.request('state'), saved)
        self.assertEqual(saved['data'], dict(state, projects=[], mail=[], pins=[]))
        saved['data']['theme'] = 'light'
        self.request('state', json.dumps(saved['data']).encode(), rev=4)

    def test_idle_cards_move_to_not_now_on_restart(self):
        from datetime import date, timedelta
        state = self.request('state')['data']
        p = state['projects'][0]
        self.assertEqual(p['columns'], [])
        self.assertEqual(p['archiveDays'], 30)
        self.assertEqual(set(c['lane'] for c in p['cards']), {-1, 0, 3})
        # Simulate the app having been closed for one month.
        for c in p['cards']:
            c['active'] = (date.today() - timedelta(days=30)).isoformat()
        p['cards'][0]['active'] = (date.today() - timedelta(days=29)).isoformat()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('UPDATE workspace SET data=?', (json.dumps(state),))
        self.initialize(self.path)
        result = self.request('state')
        cards = result['data']['projects'][0]['cards']
        self.assertEqual(cards[0]['lane'], 0)
        self.assertEqual(cards[1]['lane'], -1)
        self.assertTrue(cards[1]['automatic'])
        self.assertEqual(cards[1]['active'], cards[1]['archived'])
        self.assertEqual(cards[1]['stamps'], p['cards'][1]['stamps'])
        self.assertEqual(cards[-1]['lane'], 3)
        self.initialize(self.path)
        self.assertEqual(self.request('state'), result)

    def test_legacy_columns_and_archive_override(self):
        state = self.request('state')['data']
        p = state['projects'][0]
        del p['columns']
        p['archiveDays'] = 0
        for n in (1, 2):
            p['cards'][n].update(lane=n, active='2020-01-01')
        saved = self.request('state', json.dumps(state).encode())['data']['projects'][0]
        self.assertEqual([col['id'] for col in saved['columns']], [1, 2])
        self.assertEqual(saved['cards'][1]['lane'], 1)
        p['archiveDays'] = 10
        result = self.request('state', json.dumps(state).encode(), rev=1)['data']
        self.assertEqual(result['projects'][0]['cards'][1]['lane'], -1)

    def test_uploaded_documents_survive_restart(self):
        raw = b'%PDF-1.6\n\xff\0binary\n%%EOF'
        result = self.request('upload/site/R%C3%A9sum%C3%A9%20%231.pdf', raw)
        entry = result['data']['projects'][0]['files'][0]
        self.assertEqual(entry['title'], 'Résumé #1.pdf')
        self.assertEqual(entry['size'], len(raw))
        self.assertFalse(result['data']['projects'][1]['files'])
        self.assertNotIn('binary', json.dumps(result))
        self.initialize(self.path)
        url = 'download/' + entry['id']
        self.assertEqual(self.request(url), raw)
        self.request('upload/site/old.txt', b'bad', status=409)
        self.request('upload/unknown/no.txt', b'bad', status=400, rev=1)
        result['data']['projects'][0]['files'].clear()
        self.request('state', json.dumps(result['data']).encode(), rev=1)
        self.request(url, status=404)

    def test_project_incoming_mail(self):
        raw = fixture_msg()
        msg = self.request('import/msg/site', raw)['data']['mail'][0]
        self.assertEqual(msg['projects'], ['site'])
        self.assertNotIn('filed', msg)
        self.assertEqual(self.request('original/'+msg['id']), raw)
        self.request('import/msg/absent', raw, status=404, rev=1)

    def test_persistence(self):
        state = self.request('state')['data']
        self.assertEqual(len(state['projects']), 3)
        state['projects'][1]['name'] = 'New work'
        payload = json.dumps(state).encode()
        self.assertEqual(self.request('state', payload)['rev'], 1)
        self.request('state', payload, status=409)
        self.initialize(self.path)
        self.assertEqual(self.request('state')['data'], state)
        with closing(sqlite3.connect(self.path)) as db:
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')

    def test_msg(self):
        raw = fixture_msg()
        msg = self.request('import/msg/app', raw)['data']['mail'][0]
        self.assertEqual((msg['title'], msg['sender'], msg['body']), ('Team review', 'André', 'Next steps'))
        self.assertEqual(self.request('original/'+msg['id']), raw)

    def test_eml(self):
        raw = (b'Subject: Project notes\r\nFrom: Alex <alex@example.org>\r\n'
               b'Content-Type: text/html; charset=utf-8\r\n\r\n'
               b'<head><style>body{}</style></head><p>Discuss &amp; approve</p><script>hidden</script>')
        state = self.request('import/eml/site', raw)['data']
        mail = state['mail'].pop(0)
        self.assertEqual(mail['body'], 'Discuss & approve')
        self.assertEqual(self.request('original/'+mail['id']), raw)
        self.request('state', json.dumps(state).encode(), rev=1)
        self.request('original/'+mail['id'], status=404)

    def test_invalid_files(self):
        for ext in ['eml', 'msg']:
            self.request('import/'+ext+'/site', b'not valid', status=400)
        self.assertEqual(self.request('state')['rev'], 0)

    def test_pins_rich_fields_and_backup(self):
        state = self.request('state')['data']
        self.assertNotIn('name', state)
        state['pins'] = [20, 19, 20]
        p = state['projects'][0]
        for field in ('cards', 'checks', 'docs', 'history'):
            p[field][0]['rich'] = {'body': '<div><strong>hello</strong></div>'}
        state = self.request('state', json.dumps(state).encode())['data']
        self.assertEqual(state['pins'], [20, 19])
        dest = self.path.with_name('copy.sqlite3')
        app['backup'](self.path.resolve(), dest)
        with self.assertRaises(FileExistsError):
            app['backup'](self.path.resolve(), dest)
        self.server.db = dest
        self.assertEqual(self.request('state')['data'], state)
        state['projects'][0]['cards'] = [c for c in state['projects'][0]['cards'] if c['id'] != 19]
        saved = self.request('state',json.dumps(state).encode(),rev=1)
        self.assertEqual(saved['data']['pins'],[20])

    def test_recover_unassigned_mail(self):
        state = self.request('state')['data']
        for mail in state['mail']:
            mail.pop('projects', None)
            mail['filed'] = False
        state.pop('pins')
        state['name'] = 'Legacy'
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('UPDATE workspace SET data=?', (json.dumps(state),))
        self.initialize(self.path)
        result = self.request('state')['data']
        self.assertEqual(len(result['projects']),4)
        self.assertEqual(result['mail'][0]['projects'], ['recovered-mail'])
        self.assertEqual(result['mail'][-1]['projects'], ['site'])
        self.initialize(self.path)
        self.assertEqual(self.request('state')['data'], result)

    def test_invalid_state_does_not_replace_data(self):
        before = self.request('state')
        self.request('state', b'{',status=400)
        self.request('state', b'{"projects":[],"mail":[]}',status=400)
        data = self.request('state')['data']
        data['projects'][0]['cards'][0]['active']='bad date'
        self.request('state', json.dumps(data).encode(), status=400)
        self.request('import/msg',fixture_msg(),status=404)
        self.assertEqual(self.request('state'),before)

    def test_offline_dependencies_are_packaged(self):
        self.assertIn(b'Trix 2.1.21', self.request('trix.js'))
        self.assertIn('<trix-editor', self.request('writing.js').decode())
        for name in ('inter.woff2', 'theme.css', 'references.js', 'checklist.js', 'checkins.js'):
            self.assertTrue(self.request(name))
        self.request('pdf.mjs', status=404)

    def test_native_pdf_response(self):
        def headers(path):
            req = Request(path, b'', 0, self.server.url)
            app['Handler'](req, ('127.0.0.1', 123), self.server)
            return bytes(req.output).split(b'\r\n\r\n', 1)[0]
        self.assertIn(b'Content-Type: application/pdf',headers('preview/test-pdf'))
        self.assertIn(b'Content-Disposition: inline;',headers('preview/test-pdf'))
        self.assertIn(b'Content-Disposition: attachment;',headers('download/test-pdf'))
        self.assertEqual(self.request('preview/test-pdf'),self.request('download/test-pdf'))
        self.assertEqual(self.request('preview/test-pdf/Two%20pages.pdf'),self.request('download/test-pdf'))
        self.request('preview/test-pdf/other.pdf',status=404)
        response = self.request('upload/site/broken.pdf',b'No PDF')
        key = response['data']['projects'][0]['files'][0]['id']
        self.request('preview/'+key,status=415)
        self.assertEqual(self.request('download/'+key),b'No PDF')

    def test_preview_formats(self):
        samples = [
            ('example.PNG', b'\x89PNG\r\n\x1a\n', 'image/png'),
            ('photo.jpeg', b'\xff\xd8\xff', 'image/jpeg'),
            ('loop.gif', b'GIF89a', 'image/gif'),
            ('still.webp', b'RIFF1234WEBP', 'image/webp'),
            ('small.avif', b'1234ftypavif', 'image/avif'),
            ('drawing.bmp', b'BM', 'image/bmp'),
            ('invalid.png', b'<html>', None),
            ('invalid.jpg', b'GIF89a', None),
            ('drawing.svg', b'<svg></svg>', None),
            ('notes.txt', b'GIF87a', None),
        ]
        for rev,(name,content,mime) in enumerate(samples):
            with self.subTest(name=name):
                result = self.request('upload/site/'+name, content, rev=rev)
                key = result['data']['projects'][0]['files'][0]['id']
                self.assertEqual(self.request('download/'+key),content)
                if not mime:
                    self.request('preview/'+key,status=415)
                    continue
                req = Request('preview/'+key,b'',0,self.server.url)
                app['Handler'](req, ('127.0.0.1',123), self.server)
                headers,body = bytes(req.output).split(b'\r\n\r\n',1)
                self.assertIn(b'Content-Type: '+mime.encode(),headers)
                self.assertIn(b'Content-Disposition: inline;',headers)
                self.assertIn(b'X-Content-Type-Options: nosniff',headers)
                self.assertEqual(body,content)

    def test_document_undo_timeline(self):
        def write(title,rev,project='site'):
            value = dict(id='brief',title=title,body='Text '+title,date='2026-03-19',
                         rich={'body': '<div><strong>Text '+title+'</strong></div>'})
            return self.request('document/'+project+'/brief',json.dumps(value).encode(),rev=rev)

        def brief(state):
            return state['data']['projects'][0]['docs'][0]

        original = self.request('state')
        first = write('First',0)
        second = write('Second',1)
        self.assertEqual(second['versions'],[['site','brief',1,0]])
        # A document with the same id in another project owns its own history.
        write('Other',2,'app')
        self.request('history/site/brief/undo',b'{}',rev=2,status=409)
        self.initialize(self.path)
        undone = self.request('history/site/brief/undo',b'{}',rev=3)
        self.assertEqual(brief(undone)['rich'],brief(first)['rich'])
        self.assertEqual(undone['data']['projects'][1]['docs'][0]['title'],'Other')
        self.initialize(self.path)
        restored = self.request('history/site/brief/redo',b'{}',rev=4)
        self.assertEqual(brief(restored)['title'],'Second')
        self.request('history/site/brief/undo',b'{}',rev=5)
        initial = self.request('history/site/brief/undo',b'{}',rev=6)
        self.assertEqual(brief(initial)['body'],brief(original)['body'])
        self.request('history/site/brief/undo',b'{}',rev=7,status=404)
        branch = write('New path',7)
        self.request('history/site/brief/redo',b'{}',rev=8,status=404)
        branch['data']['projects'][0]['docs'].clear()
        result = self.request('state',json.dumps(branch['data']).encode(),rev=8)
        self.assertEqual(result['versions'],[['app','brief',1,0]])
        self.request('history/site/brief/undo',b'{}',rev=9,status=404)
        self.assertEqual(self.request('state'),result)

    def test_document_history_is_bounded_and_skips_identical_writes(self):
        with patch.object(app['versions'],'LIMIT',3):
            for rev,title in enumerate(['One','Two','Three','Three']):
                doc = dict(id='brief',title=title,body='Text',date='2026-04-04',modified=rev)
                self.request('document/site/brief',json.dumps(doc).encode(),rev=rev)
            self.request('history/site/brief/undo',b'{}',rev=4)
            oldest = self.request('history/site/brief/undo',b'{}',rev=5)
            self.assertEqual(oldest['data']['projects'][0]['docs'][0]['title'],'One')
            self.request('history/site/brief/undo',b'{}',rev=6,status=404)

    def test_document_owns_images(self):
        data = self.request('state')['data']
        image_id = 'inline-'+'a'*32
        data['projects'][0]['docs'][0]['images'] = [dict(id=image_id,title='Notes.png')]
        self.request('state',json.dumps(data).encode(),status=400)
        # A document and all its images must be saved or rejected together.
        content = b'\x89PNG\r\n\x1a\n\x00\xff\r\n'
        def submit(payload,rev,status):
            body = (b'--daymark\r\nContent-Disposition: form-data; name="workspace"\r\n\r\n'
                    +json.dumps(data).encode()+b'\r\n--daymark\r\nContent-Disposition: form-data; name="'
                    +image_id.encode()+b'"; filename="image"\r\n\r\n'+payload+b'\r\n--daymark--\r\n')
            req = Request('state',body,rev,self.server.url,content_type='multipart/form-data; boundary=daymark')
            app['Handler'](req, ('127.0.0.1',123), self.server)
            self.assertEqual(int(req.output.split()[1]),status)
        submit(b'not an image',0,400)
        submit(content,99,409)
        self.request('preview/'+image_id,status=404)
        submit(content,0,200)
        self.assertEqual(self.request('preview/'+image_id),content)
        self.initialize(self.path)
        self.assertEqual(self.request('download/'+image_id),content)
        self.request('delete-project/site',json.dumps({'name':'My project'}).encode(),rev=1)
        self.request('preview/'+image_id,status=404)

    def test_existing_workspace_upgrade(self):
        state = self.request('state')['data']
        for field in ('theme', 'checks', 'schedules'):
            del state[field]
        for project in state['projects']:
            del project['schedules']
        state['projects'][0]['cards'][0]['mark'] = 'Priority'
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('UPDATE workspace SET data=?', (json.dumps(state),))
        self.initialize(self.path)
        result = self.request('state')
        saved = result['data']
        self.assertTrue(saved['projects'][0]['cards'][0]['golden'])
        self.assertEqual(saved['projects'][0]['checks'],state['projects'][0]['checks'])
        self.assertEqual(saved['checks'], [])
        self.assertEqual(saved['schedules'][0]['cadence'],'weekdays')
        self.assertEqual(saved['projects'][0]['schedules'][0]['cadence'],'manual')
        saved['projects'][0]['cards'][0]['golden'] = False
        saved['theme'] = 'dark'
        updated = self.request('state',json.dumps(saved).encode(),rev=result['rev'])
        self.initialize(self.path)
        self.assertEqual(self.request('state'),updated)
        self.assertFalse(updated['data']['projects'][0]['cards'][0]['golden'])

    def test_invalid_schedule_or_theme(self):
        before = self.request('state')
        for field, value in [('cadence','whenever'),('monthDay',32),('weekday',True),
                             ('weekday',7),('questions',[]),('questions',[' '])]:
            for owner in ('global','project'):
                with self.subTest(field=field,owner=owner):
                    state = copy.deepcopy(before['data'])
                    target = state if owner=='global' else state['projects'][0]
                    target['schedules'][0][field] = value
                    self.request('state',json.dumps(state).encode(),status=400)
        state = dict(before['data'],theme='unknown')
        self.request('state',json.dumps(state).encode(),status=400)
        self.assertEqual(self.request('state'),before)

    def test_api_errors_and_query_strings(self):
        self.assertEqual(self.request('?source=test'), self.request(''))
        self.assertEqual(self.request('state?cache=off'), self.request('state'))
        for path, body, status in [
            ('state', b'', 400), ('missing', b'{}', 404), ('import/eml', b'bad', 404)
        ]:
            with self.subTest(path=path):
                error = self.request(path, body, method='POST', status=status)
                self.assertIsInstance(error, str)
        self.assertEqual(self.request('state')['rev'], 0)

    def test_reject_invalid_types_references_and_lanes(self):
        before = self.request('state')

        def column(n, name='Review'):
            return dict(id=n, name=name, color='doing')

        for field, value in [
            (('archiveDays',), True),
            (('hills', 0, 'color'), False),
            (('hills', 0, 'color'), 8),
            (('hills', 0, 'color'), -1),
            (('hills', 0, 'pos'), True),
            (('cards', 0, 'id'), True),
            (('cards', 0, 'lane'), False),
            (('cards', 0, 'lane'), 37),
            (('docs', 0, 'body'), None),
            (('columns',), [column(4, '  ')]),
            (('columns',), [column(4), column(4, 'Duplicate')]),
            *[(('columns',), [column(n)]) for n in (-1, 0, 3, True)]
        ]:
            with self.subTest(field=field, value=value):
                data = copy.deepcopy(before['data'])
                record = data['projects'][0]
                for step in field[:-1]:
                    record = record[step]
                record[field[-1]] = value
                self.request('state', json.dumps(data).encode(), status=400)
        blank = app['workspace']()
        blank['next'] = True
        with self.assertRaises(ValueError):
            app['validate_state'](blank, blank)
        self.assertEqual(self.request('state'), before)

    def test_utf8_storage_matches_budget_and_maintains_once(self):
        data = self.request('state')['data']
        data['projects'][0]['name'] = 'Überblick · 東京'
        encoded = app['encode_state'](data)
        with patch.dict(app, MAX_BYTES=len(encoded.encode()), maintain=Mock(wraps=app['maintain'])):
            self.request('state', encoded.encode())
            app['maintain'].assert_called_once()
        with closing(sqlite3.connect(self.path)) as db:
            stored, = db.execute('SELECT data FROM workspace WHERE id=1').fetchone()
        self.assertEqual(stored, encoded)

    def test_mail_parser_runs_before_write_lock(self):
        def read_mail(payload, ext):
            with closing(sqlite3.connect(self.path,timeout=0)) as other:
                other.execute('BEGIN IMMEDIATE')
                other.rollback()
            return dict(title='Parsed',sender='Author',body='Message',ext=ext)
        with patch.dict(app, preview=read_mail):
            self.request('import/msg/site', b'body')

    def test_explicit_db_for_backup(self):
        custom = self.path.with_name('custom.sqlite3')
        destination = self.path.with_name('dummy-copy')
        # Mock backup to verify the CLI selection without accessing a work database.
        with patch.dict(app, backup=Mock()), patch.object(sys, 'argv', [
                str(ARCHIVE), '--db', str(custom), '--backup', str(destination)]):
            app['main']()
            app['backup'].assert_called_once_with(custom.resolve(), destination)

    def test_msg_padding_and_v3_high_words(self):
        for mode in ('padding', 'size'):
            raw = bytearray(fixture_msg())
            for i in range(4):
                offset = 1024 + i * 128
                if mode == 'padding':
                    raw[offset+62] = 33
                else:
                    struct.pack_into('<I', raw, offset+120+4, 17)
            with self.subTest(mode=mode):
                m = app['preview'](bytes(raw), 'msg')
                self.assertEqual((m['title'], m['sender'], m['body']), ('Team review', 'André', 'Next steps'))

    def test_msg_missing_directory_and_mini_fat(self):
        for offset, fmt, value in [(30, '<H', 65535), (48, '<I', 0xfffffffe),
                                   (64, '<I', 0), (64, '<I', 0xffffffff)]:
            raw = bytearray(fixture_msg())
            struct.pack_into(fmt, raw, offset, value)
            with self.subTest(offset=offset, value=value), self.assertRaises(ValueError):
                app['preview'](bytes(raw), 'msg')

    def test_msg_sender_email_fallback(self):
        raw = fixture_msg().replace('0C1A'.encode('utf-16-le'), '0C1F'.encode('utf-16-le'))
        self.assertEqual(app['preview'](raw, 'msg')['sender'], 'André')

    def test_eml_nested_hidden_sections_and_decoded_whitespace(self):
        raw = (b'Subject: =?UTF-8?B?ICAg?=\r\nFrom: =?UTF-8?B?ICAg?=\r\n'
               b'Content-Type: text/html; charset=utf-8\r\n\r\n'
               b'<head><style>unused</style><title>Leaked</title></head>'
               b'<body>Actual<script>hidden</script></body>')
        mail = app['preview'](raw, 'eml')
        self.assertEqual(mail['body'], 'Actual')
        self.assertEqual(mail['title'], '(No subject)')
        self.assertEqual(mail['sender'], 'Unknown sender')

    def test_eml_bad_charset_and_blank_alternative(self):
        for codec in ('utf-8', 'cp1252'):
            raw = b'Subject: test\r\nContent-Type: text/plain; charset=x-missing\r\n\r\n' + 'Prix 2€'.encode(codec)
            self.assertEqual(app['preview'](raw, 'eml')['body'], 'Prix 2€')
        raw = (b'Subject: test\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n'
               b'--b\r\nContent-Type: text/plain\r\n\r\n  \r\n'
               b'--b\r\nContent-Type: text/html\r\n\r\n<p>Actual</p>\r\n--b--\r\n')
        self.assertEqual(app['preview'](raw, 'eml')['body'], 'Actual')

    def test_new_blank(self):
        self.server.db = self.path.with_name('work.sqlite3')
        self.initialize(self.server.db)
        data = self.request('state')['data']
        self.assertEqual(data, app['workspace']())
        self.assertEqual(self.request('state')['rev'], 0)

    def raw_response(self, path):
        req = Request(path, b'', 0, self.server.url)
        app['Handler'](req, ('127.0.0.1', 123), self.server)
        return bytes(req.output).split(b'\r\n\r\n', 1)

    def test_eml_html_tables_sanitization_and_attachments(self):
        raw = sample_eml_with_table_and_attachments()
        result = self.request('import/eml/site', raw)
        mail = result['data']['mail'][0]
        self.assertTrue(mail['hasHtml'])
        self.assertEqual(mail['title'], 'Budget & Timeline')
        files = result['data']['projects'][0]['files']
        imported = [f for f in files if f.get('mail') == mail['id']]
        # Order preserved, inline cid image and S/MIME signature excluded.
        self.assertEqual([f['title'] for f in imported], ['Report.docx', 'Budget.xlsx', 'Notes.pdf'])
        self.assertEqual(self.request('download/' + imported[0]['id']), sample_docx())
        self.assertEqual(self.request('download/' + imported[1]['id']), sample_xlsx())
        self.assertTrue(self.request('download/' + imported[2]['id']).startswith(b'%PDF-'))

        headers, body = self.raw_response('mail/' + mail['id'])
        self.assertIn(b'200 OK', headers)
        self.assertIn(b'Content-Type: text/html; charset=utf-8', headers)
        self.assertIn(b"script-src 'none'", headers)
        self.assertIn(b"default-src 'none'", headers)
        self.assertIn(b"frame-ancestors 'self'", headers)
        html_text = body.decode('utf-8')
        self.assertIn('<table class="grid" border="1">', html_text)
        self.assertIn('colspan="2"', html_text)
        self.assertIn('rowspan="2"', html_text)
        self.assertIn('data:image/png;base64,', html_text)
        self.assertIn('href="https://example.org/plan" target="_blank" rel="noopener noreferrer"', html_text)
        for forbidden in ('<script', 'pwned', 'onclick', 'javascript:', 'tracker.invalid', '@import'):
            self.assertNotIn(forbidden, html_text)

        # Deleting the project removes both the email and all imported attachment blobs.
        self.request('delete-project/site', b'{"name":"My project"}', rev=result['rev'])
        self.request('mail/' + mail['id'], status=404)
        for att in imported:
            self.request('download/' + att['id'], status=404)

    def test_eml_attached_rfc822_message(self):
        raw = (
            b'Subject: Forwarded thread\r\nFrom: Alex <alex@example.org>\r\n'
            b'MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=mix\r\n\r\n'
            b'--mix\r\nContent-Type: text/plain\r\n\r\nOuter body\r\n'
            b'--mix\r\nContent-Type: message/rfc822\r\nContent-Disposition: attachment\r\n\r\n'
            b'Subject: Inner note\r\nFrom: Bob <bob@example.org>\r\n\r\nInner body\r\n'
            b'--mix--\r\n'
        )
        result = self.request('import/eml/site', raw)
        mail = result['data']['mail'][0]
        self.assertEqual(mail['body'], 'Outer body')
        imported = [f for f in result['data']['projects'][0]['files'] if f.get('mail') == mail['id']]
        self.assertEqual(len(imported), 1)
        self.assertEqual(imported[0]['title'], 'Inner note.eml')
        self.assertIn(b'Inner body', self.request('download/' + imported[0]['id']))

    def test_msg_html_and_attachments(self):
        html_bytes = (
            '<html><body><table border="1"><tr><td>Quarter</td><td>Q4</td></tr></table>'
            '<img src="cid:sig@msg.local"><script>evil()</script></body></html>'
        ).encode('utf-8')
        raw = build_cfb_msg(
            {
                '__substg1.0_0037001F': 'Outlook table'.encode('utf-16-le'),
                '__substg1.0_0C1A001F': 'Hannah'.encode('utf-16-le'),
                '__substg1.0_10130102': html_bytes,
            },
            attachments=[
                {
                    '__substg1.0_3707001F': 'sig.png'.encode('utf-16-le'),
                    '__substg1.0_3712001F': 'sig@msg.local'.encode('utf-16-le'),
                    '__substg1.0_37010102': SAMPLE_PNG,
                },
                {
                    '__substg1.0_3707001F': 'Proposal.docx'.encode('utf-16-le'),
                    '__substg1.0_37010102': sample_docx(),
                },
            ],
        )
        result = self.request('import/msg/site', raw)
        mail = result['data']['mail'][0]
        self.assertTrue(mail['hasHtml'])
        self.assertEqual(mail['body'], 'Quarter\tQ4')
        imported = [f for f in result['data']['projects'][0]['files'] if f.get('mail') == mail['id']]
        self.assertEqual([f['title'] for f in imported], ['Proposal.docx'])
        rendered = self.request('mail/' + mail['id']).decode('utf-8')
        self.assertIn('<table border="1">', rendered)
        self.assertIn('data:image/png;base64,', rendered)
        self.assertNotIn('<script', rendered)
        docx_preview = self.request('preview/' + imported[0]['id']).decode('utf-8')
        self.assertIn('Quarterly Report', docx_preview)

    def test_msg_rtf_encapsulated_html(self):
        rtf_src = (
            b'{\\rtf1\\ansi\\ansicpg1252\\fromhtml1 '
            b'{\\fonttbl{\\f0 Arial;}}'
            b'{\\*\\htmltag64 <table><tr><td>}'
            b'\\htmlrtf ignored\\htmlrtf0 '
            b'Plan & M\\\'e4rz'
            b'{\\*\\htmltag72 </td></tr></table>}}'
        )
        # Uncompressed MELA block
        mela = struct.pack('<4I', len(rtf_src) + 12, len(rtf_src), 0x414C454D, 0) + rtf_src
        # Compressed LZFu block: back-reference to "{\rtf1\ansi" at offset 0 (len 11 -> code 9) + literals
        # Offset 0, length 11 -> token = (0 << 4) | (11 - 2) = 0x0009
        tail = rtf_src[11:]
        lz_payload = bytearray()
        # First control byte: bit 0 = 1 (ref to "{\rtf1\ansi"), bits 1..7 = 0 (7 literals)
        lz_payload.append(0x01)
        lz_payload.extend(struct.pack('>H', (0 << 4) | (11 - 2)))
        pos = 0
        for _ in range(7):
            lz_payload.append(tail[pos])
            pos += 1
        while pos < len(tail):
            chunk = tail[pos:pos + 8]
            lz_payload.append(0x00)
            lz_payload.extend(chunk)
            pos += len(chunk)
        # Emit end-of-stream marker (offset == write_off = (207 + len(rtf_src)) % 4096)
        end_off = (207 + len(rtf_src)) & 4095
        lz_payload.append(0x01)
        lz_payload.extend(struct.pack('>H', end_off << 4))
        lzfu = struct.pack('<4I', len(lz_payload) + 12, len(rtf_src), 0x75465A4C, 0) + bytes(lz_payload)

        for rev, (label, payload) in enumerate([('MELA', mela), ('LZFu', lzfu)]):
            with self.subTest(format=label):
                msg_raw = build_cfb_msg({
                    '__substg1.0_0037001F': f'RTF {label}'.encode('utf-16-le'),
                    '__substg1.0_0C1A001F': 'Lena'.encode('utf-16-le'),
                    '__substg1.0_10090102': payload,
                })
                res = self.request('import/msg/site', msg_raw, rev=rev)
                mail = res['data']['mail'][0]
                self.assertTrue(mail['hasHtml'])
                rendered = self.request('mail/' + mail['id']).decode('utf-8')
                self.assertIn('<table><tr><td>Plan &amp; März</td></tr></table>', rendered)
                self.assertNotIn('ignored', rendered)

    def test_docx_and_xlsx_previews(self):
        docx_bytes = sample_docx()
        xlsx_bytes = sample_xlsx()
        r1 = self.request('upload/site/Quarterly%20Report.docx', docx_bytes, rev=0)
        docx_id = r1['data']['projects'][0]['files'][0]['id']
        r2 = self.request('upload/site/Budget%202026.xlsx', xlsx_bytes, rev=1)
        xlsx_id = r2['data']['projects'][0]['files'][0]['id']

        headers, body = self.raw_response('preview/' + docx_id + '/Quarterly%20Report.docx')
        self.assertIn(b'200 OK', headers)
        self.assertIn(b'Content-Type: text/html; charset=utf-8', headers)
        self.assertIn(b'Content-Disposition: inline;', headers)
        self.assertIn(b"script-src 'none'", headers)
        self.assertIn(b"default-src 'none'", headers)
        self.assertIn(b"frame-ancestors 'self'", headers)
        docx_html = body.decode('utf-8')
        self.assertIn('<h1>Quarterly Report</h1>', docx_html)
        self.assertIn('<strong>Bold text &lt;script&gt;</strong>', docx_html)
        self.assertIn('<li>Bullet item</li>', docx_html)
        self.assertIn('colspan="2"', docx_html)
        self.assertIn('rowspan="2"', docx_html)
        self.assertIn('href="https://example.org/spec"', docx_html)
        self.assertIn('data:image/png;base64,', docx_html)
        self.assertNotIn('javascript:', docx_html)
        self.assertEqual(self.request('download/' + docx_id), docx_bytes)

        headers, body = self.raw_response('preview/' + xlsx_id)
        self.assertIn(b'200 OK', headers)
        self.assertIn(b'Content-Type: text/html; charset=utf-8', headers)
        self.assertIn(b"script-src 'none'", headers)
        xlsx_html = body.decode('utf-8')
        self.assertIn('Q4 Budget &lt;draft&gt;', xlsx_html)
        self.assertIn('colspan="3"', xlsx_html)
        self.assertIn('1250', xlsx_html)
        self.assertIn('2025-12-14', xlsx_html)
        self.assertIn('Budget', xlsx_html)
        self.assertIn('Schedule', xlsx_html)
        self.assertIn('Milestone One', xlsx_html)
        self.assertEqual(self.request('download/' + xlsx_id), xlsx_bytes)

        # Invalid or legacy Office formats must not preview and stay downloadable.
        from zipfile import ZipFile
        empty_zip = BytesIO()
        with ZipFile(empty_zip, 'w') as zf:
            zf.writestr('readme.txt', 'not office')
        for offset, (name, raw) in enumerate([
            ('fake.docx', b'<html>not a zip</html>'),
            ('not-word.docx', empty_zip.getvalue()),
            ('fake.xlsx', b'plain text'),
            ('legacy.doc', b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'),
            ('legacy.xls', b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'),
        ], start=2):
            with self.subTest(name=name):
                res = self.request('upload/site/' + name, raw, rev=offset)
                fid = res['data']['projects'][0]['files'][0]['id']
                self.request('preview/' + fid, status=415)
                self.assertEqual(self.request('download/' + fid), raw)

    def test_legacy_stored_email_renders_via_mail_endpoint(self):
        raw = (b'Subject: Legacy HTML\r\nFrom: Sam <sam@example.org>\r\n'
               b'Content-Type: text/html; charset=utf-8\r\n\r\n'
               b'<table><tr><td>Alpha</td><td>Beta</td></tr></table>')
        res = self.request('import/eml/site', raw)
        mail = res['data']['mail'][0]
        # Simulate an older database where hasHtml was never stored in workspace JSON.
        del mail['hasHtml']
        self.request('state', json.dumps(res['data']).encode(), rev=res['rev'])
        rendered = self.request('mail/' + mail['id']).decode('utf-8')
        self.assertIn('<table><tr><td>Alpha</td><td>Beta</td></tr></table>', rendered)

    def test_clips_persistence_and_validation(self):
        state = self.request('state')['data']
        # Legacy workspaces without a clips array are upgraded on initialize().
        del state['projects'][0]['clips']
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('UPDATE workspace SET data=?', (json.dumps(state),))
        self.initialize(self.path)
        current = self.request('state')
        state = current['data']
        self.assertEqual(state['projects'][0]['clips'], [])

        clips = [
            dict(id='kt1', label='Kostenträger', text='KT-4711-0815', date='2026-12-14', modified=1),
            dict(id='sn2', label='', text='Line 1\nLine 2', date='2026-12-14', modified=2,
                 source=dict(kind='email', id='sam')),
            dict(id='sn3', label='Brief', text='Key detail', date='2026-12-14', modified=3,
                 source=dict(kind='document', id='brief')),
            dict(id='sn4', label='Card', text='Card detail', date='2026-12-14', modified=4,
                 source=dict(kind='card', id=20)),
        ]
        state['projects'][0]['clips'] = clips
        saved = self.request('state', json.dumps(state).encode(), rev=current['rev'])
        self.initialize(self.path)
        self.assertEqual(self.request('state')['data']['projects'][0]['clips'], clips)

        bad_cases = [
            'not-a-list',
            [dict(id='bad id!', label='X', text='Val')],
            [dict(id='dup', label='A', text='1'), dict(id='dup', label='B', text='2')],
            [dict(id='empty', label='Kostenträger', text='   ')],
            [dict(id='badlbl', label=123, text='Val')],
            [dict(id='badsrc1', label='', text='Val', source='email')],
            [dict(id='badsrc2', label='', text='Val', source=dict(kind='project', id='site'))],
            [dict(id='badsrc3', label='', text='Val', source=dict(kind='card', id=True))],
            [dict(id='badsrc4', label='', text='Val', source=dict(kind='email', id='  '))],
        ]
        for bad in bad_cases:
            with self.subTest(bad=bad):
                broken = copy.deepcopy(saved['data'])
                broken['projects'][0]['clips'] = bad
                self.request('state', json.dumps(broken).encode(), status=400, rev=saved['rev'])
        self.assertEqual(self.request('state')['data']['projects'][0]['clips'], clips)


if __name__ == '__main__':
    unittest.main()
