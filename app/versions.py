"""Small per-document undo timelines in the workspace database."""
import json
import zlib
from datetime import date
from time import time_ns

LIMIT = 50


def initialize(db):
    db.execute('''CREATE TABLE IF NOT EXISTS doc_versions(
        version INTEGER PRIMARY KEY, project TEXT NOT NULL, document TEXT NOT NULL,
        current INTEGER NOT NULL, content BLOB NOT NULL)''')
    db.execute('CREATE INDEX IF NOT EXISTS timeline ON doc_versions(project, document, version)')
    db.execute('''CREATE TABLE IF NOT EXISTS version_images(
        version INTEGER REFERENCES doc_versions ON DELETE CASCADE,
        image TEXT NOT NULL, PRIMARY KEY(version, image))''')
    db.execute('CREATE INDEX IF NOT EXISTS image_refs ON version_images(image)')


def controls(db):
    # Only expose availability. History text and image bytes stay out of /state.
    return db.execute('''SELECT project, document,
        min(version) < max(CASE WHEN current THEN version END),
        max(version) > max(CASE WHEN current THEN version END)
        FROM doc_versions GROUP BY project, document''').fetchall()


def documents(workspace):
    return {(p['id'], str(d['id'])): d for p in workspace['projects'] for d in p['docs']}


def _append(db, key, doc, current):
    data = zlib.compress(json.dumps(doc, ensure_ascii=False, allow_nan=False).encode(), 3)
    version = db.execute('''INSERT INTO doc_versions(project,document,current,content)
                            VALUES(?,?,?,?)''', (*key, current, data)).lastrowid
    db.executemany('INSERT INTO version_images VALUES(?,?)',
                   [(version, i['id']) for i in doc.get('images', [])])
    return version


def record(db, previous, updated):
    before, after = documents(previous), documents(updated)
    for key in before.keys() - after.keys():
        db.execute('DELETE FROM doc_versions WHERE project=? AND document=?', key)
    for key, doc in after.items():
        old = before.get(key)
        if old == doc:
            continue
        # A first uninterrupted writing session can produce just one save.
        # Undo its content without deleting the newly created document.
        if old is None:
            if not (doc.get('body') or doc.get('images')):
                continue
            old = dict(id=doc['id'], title=doc['title'], date=doc.get('date', date.today().isoformat()), body='')
        if all(old.get(k) == doc.get(k) for k in ('title', 'body', 'rich', 'images')):
            continue
        cursor = db.execute('''SELECT version FROM doc_versions
                               WHERE project=? AND document=? AND current=1''', key).fetchone()
        if cursor:
            db.execute('''DELETE FROM doc_versions WHERE project=? AND document=? AND version>?''',
                       (*key, cursor[0]))
            db.execute('UPDATE doc_versions SET current=0 WHERE version=?', cursor)
        else:
            _append(db, key, old, 0)
        _append(db, key, doc, 1)
        db.execute('''DELETE FROM doc_versions WHERE version IN
            (SELECT version FROM doc_versions WHERE project=? AND document=?
             ORDER BY version DESC LIMIT -1 OFFSET ?)''', (*key, LIMIT))


def restore(db, data, project, document, direction):
    """Move the cursor without creating another edit or affecting other documents."""
    key = (project, document)
    doc = documents(data).get(key)
    if not doc:
        return False
    neighbor = 'max(v.version)' if direction == 'undo' else 'min(v.version)'
    op = '<' if direction == 'undo' else '>'
    version, = db.execute(f'''SELECT {neighbor} FROM doc_versions v
        JOIN doc_versions c USING(project, document)
        WHERE c.project=? AND c.document=? AND c.current=1 AND v.version {op} c.version''', key).fetchone()
    if version is None:
        return False
    content, = db.execute('SELECT content FROM doc_versions WHERE version=?', (version,)).fetchone()
    doc.clear()
    doc.update(json.loads(zlib.decompress(content)))
    doc.update(modified=time_ns() // 1_000_000, date=date.today().isoformat())
    db.execute('UPDATE doc_versions SET current=(version=?) WHERE project=? AND document=?',
               (version, *key))
    return True


def owns_image(db, key, image, title):
    # A Trix undo can reinsert a previously saved image after an autosave removed it.
    return db.execute('''SELECT 1 FROM version_images JOIN doc_versions USING(version)
        JOIN uploads ON uploads.id=image WHERE project=? AND document=? AND image=?
        AND filename=? LIMIT 1''', (*key, image, title)).fetchone() is not None


def prune_images(db, live):
    # A single upload can be referenced by many versions. Reclaim it only
    # after its last reference (including a still-live document) disappears.
    candidates = db.execute("""SELECT id FROM uploads WHERE id GLOB 'inline-*'
        AND NOT EXISTS (SELECT 1 FROM version_images WHERE image=uploads.id)""")
    db.executemany('DELETE FROM uploads WHERE id=?', [(key,) for key, in candidates if key not in live])


def hidden_image(db, key):
    return db.execute('''SELECT max(current) FROM version_images
                         JOIN doc_versions USING(version) WHERE image=?''', (key,)).fetchone()[0] == 0
