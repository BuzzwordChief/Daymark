"""Small, disposable workspaces for the HTTP and browser tests."""
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path
import sqlite3
import sys
from zipfile import ZipFile
from zipimport import zipimporter

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = ROOT / 'dist' / 'Daymark.pyz'


def load_app():
    """Run the same package as the release, failing if it needs rebuilding."""
    sys.path.insert(0, str(ARCHIVE))
    loader = zipimporter(str(ARCHIVE))
    app = dict(__loader__=loader, __name__='daymark')
    exec(loader.get_code('__main__'), app)
    from assets import sources
    files = {path.name: path for path in (ROOT / 'app').glob('*.py')}
    files.update({'static/' + name: path for name, path in sources(ROOT).items()})
    with ZipFile(ARCHIVE) as package:
        if set(package.namelist()) != files.keys() or any(
            package.read(name) != path.read_bytes() for name, path in files.items()
        ):
            raise RuntimeError('Daymark.pyz is stale. Run build.py before testing.')
    return app


def two_page_pdf():
    """Generate two blank pages for the page navigation and zoom tests."""
    data = bytearray(b'%PDF-1.4\n')
    page = b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 400] /Resources << >> >>'
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',
        page, page,
    ]
    offsets = []
    for n, obj in enumerate(objects, 1):
        offsets.append(len(data))
        data.extend(f'{n} 0 obj\n'.encode() + obj + b'\nendobj\n')
    start = len(data)
    data.extend(b'xref\n0 5\n0000000000 65535 f \n')
    for offset in offsets:
        data.extend(f'{offset:010d} 00000 n \n'.encode())
    data.extend(b'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n')
    data.extend(f'{start}\n%%EOF\n'.encode())
    return bytes(data)


def seed(app, path):
    """Initialize a fresh test database. Never seed an existing workspace."""
    if path.exists():
        raise FileExistsError(path)
    app['initialize'](path)
    from boards import new_project
    today = date.today().isoformat()
    state = app['workspace']()
    project = state['projects'][0]
    state['projects'].extend([new_project('app', 'App'), new_project('ops', 'Operations')])

    def card(n, title, lane=0, **extra):
        return dict(id=n, title=title, lane=lane, scope=str(n % 5), label='Test', body='',
                    steps=[], active=today, due='', stamps=[dict(event='Filed', date=today)], **extra)

    project['cards'] = [
        card(20, 'Design homepage hero'), card(24, 'Review layout'),
        card(23, 'Draft copy', doc='brief'), card(17, 'Review feedback', mail='sam'),
        card(19, 'Set up staging'), card(18, 'Build navigation'), card(16, 'Write copy'),
        card(21, 'Later', -1), card(12, 'Done', 3),
    ]
    project['cards'][0].update(due=today, steps=[dict(text=str(i), done=i < 3) for i in range(5)])
    project['hills'] = [dict(id=str(n), name=f'Scope {n}', pos=10+n*20, color=n) for n in range(5)]
    project['history'] = [dict(date=today, note='Update', hills=project['hills'])]
    project['checks'] = [dict(id='first', date=(date.today() - timedelta(days=1)).isoformat(), focus='Check', wins='', blockers='')]
    project['docs'] = [dict(id='brief', title='Website redesign brief', date=today,
                            body='## What needs to change?\n- One\n- Two\n- Three')]
    pdf = two_page_pdf()
    project['files'] = [dict(id='test-pdf', title='Two pages.pdf', size=len(pdf), date=today)]
    state.update(next=25, pins=[20, 24], mail=[
        dict(id='unlinked', title='Unlinked', projects=['app'], sender='Test', date=today, body=''),
        dict(id='sam', title='Feedback on wireframes', projects=['site'], sender='Test', date=today, body=''),
    ])
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('UPDATE workspace SET data=? WHERE id=1', (app['encode_state'](state),))
        db.execute('INSERT INTO uploads VALUES(?,?,?)', ('test-pdf', 'Two pages.pdf', pdf))
