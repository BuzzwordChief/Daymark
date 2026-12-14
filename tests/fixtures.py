"""Small, disposable workspaces for the HTTP and browser tests."""
from contextlib import closing
from datetime import date, timedelta
from email.message import EmailMessage
from io import BytesIO
from pathlib import Path
import sqlite3
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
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


SAMPLE_PNG = (
    b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01'
    b'\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0'
    b'\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82'
)


def _zip_bytes(entries):
    buf = BytesIO()
    with ZipFile(buf, 'w', ZIP_DEFLATED) as zf:
        for name, data in entries:
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            zf.writestr(info, data)
    return buf.getvalue()


def sample_docx():
    """Generate a valid minimal .docx with localized heading style, list, table, link and image."""
    return _zip_bytes([
        ('word/styles.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="berschrift1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:outlineLvl w:val="0"/></w:pPr>
  </w:style>
</w:styles>'''),
        ('word/numbering.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>'''),
        ('word/_rels/document.xml.rels', '''<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.org/spec" TargetMode="External"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/chart.png"/>
</Relationships>'''),
        ('word/media/chart.png', SAMPLE_PNG),
        ('word/document.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="berschrift1"/></w:pPr><w:r><w:t>Quarterly Report</w:t></w:r></w:p>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>Bold text &lt;script&gt;</w:t></w:r>
      <w:hyperlink r:id="rId1"><w:r><w:t> Spec link</w:t></w:r></w:hyperlink>
      <w:hyperlink r:id="rId2"><w:r><w:t> Unsafe link</w:t></w:r></w:hyperlink>
    </w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Bullet item</w:t></w:r></w:p>
    <w:p><w:r><w:drawing><a:blip r:embed="rId3"/></w:drawing></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:trPr><w:tblHeader/></w:trPr>
        <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>Merged Header</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Tall cell</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Row 1</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>
        <w:tc><w:p><w:r><w:t>Row 2</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>'''),
    ])


def sample_xlsx():
    """Generate a valid minimal .xlsx with two sheets, shared strings, merges, dates and styles."""
    return _zip_bytes([
        ('xl/workbook.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Budget" sheetId="1" r:id="rId1"/>
    <sheet name="Schedule" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>'''),
        ('xl/_rels/workbook.xml.rels', '''<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/sheet2.xml"/>
</Relationships>'''),
        ('xl/sharedStrings.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="4" uniqueCount="4">
  <si><t>Q4 Budget &lt;draft&gt;</t></si>
  <si><t>Hosting</t></si>
  <si><t>Launch Date</t></si>
  <si><t>Milestone One</t></si>
</sst>'''),
        ('xl/styles.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2"><font/><font><b/></font></fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F4EB"/></patternFill></fill>
  </fills>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2"/>
    <xf numFmtId="14" fontId="0" fillId="0"/>
  </cellXfs>
</styleSheet>'''),
        ('xl/worksheets/sheet1.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="s" s="1"><v>0</v></c></row>
    <row r="2">
      <c r="A2" t="s"><v>1</v></c>
      <c r="B2"><v>1250</v></c>
      <c r="C2" s="2"><v>46005</v></c>
    </row>
  </sheetData>
  <mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells>
</worksheet>'''),
        ('xl/worksheets/sheet2.xml', '''<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>2</v></c>
      <c r="B1" t="s"><v>3</v></c>
    </row>
  </sheetData>
</worksheet>'''),
    ])


def sample_eml_with_table_and_attachments():
    """Generate a multipart .eml with an HTML table, inline cid image, and Word/Excel/PDF attachments."""
    msg = EmailMessage()
    msg['Subject'] = 'Budget & Timeline'
    msg['From'] = 'Clara <clara@example.org>'
    msg.set_content('Plain fallback summary')
    html_body = '''<!doctype html><html><head>
<style>
  @import url("https://tracker.invalid/evil.css");
  table.grid td, table.grid th { border: 1px solid #888; padding: 6px; }
  body { background: url(https://tracker.invalid/bg.png); }
</style>
<script>window.pwned = true;</script>
</head><body>
<p>Hi team, see the table below:</p>
<table class="grid" border="1">
  <thead><tr><th colspan="2">Summary</th></tr></thead>
  <tbody>
    <tr><td rowspan="2">Core</td><td>Phase 1</td></tr>
    <tr><td>Phase 2</td></tr>
  </tbody>
</table>
<p onclick="alert(1)"><a href="https://example.org/plan">Project plan</a>
<a href="javascript:alert(2)">Bad link</a></p>
<img src="cid:logo@example.org" alt="Logo">
<img src="https://tracker.invalid/pixel.gif" alt="Track">
</body></html>'''
    msg.add_alternative(html_body, subtype='html')
    msg.get_payload()[1].add_related(SAMPLE_PNG, maintype='image', subtype='png', cid='<logo@example.org>', filename='logo.png')
    msg.add_attachment(sample_docx(), maintype='application',
                       subtype='vnd.openxmlformats-officedocument.wordprocessingml.document', filename='Report.docx')
    msg.add_attachment(sample_xlsx(), maintype='application',
                       subtype='vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename='Budget.xlsx')
    msg.add_attachment(two_page_pdf(), maintype='application', subtype='pdf', filename='Notes.pdf')
    msg.add_attachment(b'signature-bytes', maintype='application', subtype='pkcs7-signature', filename='smime.p7s')
    return msg.as_bytes()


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
