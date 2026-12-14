"""Offline HTML preview renderer for Word (.docx) and Excel (.xlsx) files using stdlib only."""
import base64
from datetime import date, datetime, time, timedelta
import html
from io import BytesIO
from pathlib import Path
import posixpath
import re
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile

from mailreader import image_mime

MAX_TOTAL_UNZIP = 16 * 1024 * 1024
MAX_MEMBER_BYTES = 8 * 1024 * 1024
MAX_IMAGE_BYTES = 4 * 1024 * 1024
MAX_SHEETS = 50
MAX_ROWS = 5000
MAX_COLS = 200

_W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
_R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
_A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main'
_V_NS = 'urn:schemas-microsoft-com:vml'
_X_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
_PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'

_HIGHLIGHTS = {
    'yellow': '#fff59d',
    'green': '#b9f6ca',
    'cyan': '#b2ebf2',
    'magenta': '#f8bbd0',
    'blue': '#bbdefb',
    'red': '#ffcdd2',
    'darkblue': '#90caf9',
    'darkcyan': '#80deea',
    'darkgreen': '#a5d6a7',
    'darkmagenta': '#ce93d8',
    'darkred': '#ef9a9a',
    'darkyellow': '#ffe082',
    'darkgray': '#cfd8dc',
    'lightgray': '#eceff1',
}

_DATE_FMT_IDS = {14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47}
_TIME_FMT_IDS = {18, 19, 20, 21, 45, 46, 47}
_CELL_REF_RE = re.compile(r'^([A-Za-z]+)(\d+)$')
_HEX6_RE = re.compile(r'^[0-9A-Fa-f]{6}$')


class _SafeZip:
    def __init__(self, content):
        self.zf = ZipFile(BytesIO(content))
        self.names = set(self.zf.namelist())
        self.total_read = 0

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.zf.close()

    def normalize(self, base_dir, target):
        if not target:
            return None
        cleaned = target.replace('\\', '/')
        if cleaned.startswith('/'):
            path = posixpath.normpath(cleaned.lstrip('/'))
        else:
            path = posixpath.normpath(posixpath.join(base_dir, cleaned))
        if path.startswith('..') or path.startswith('/'):
            return None
        return path if path in self.names else None

    def read(self, name, limit=MAX_MEMBER_BYTES):
        if not name or name not in self.names:
            return None
        info = self.zf.getinfo(name)
        if info.file_size > limit or self.total_read + info.file_size > MAX_TOTAL_UNZIP:
            return None
        data = self.zf.read(info)
        self.total_read += len(data)
        return data

    def xml(self, name):
        data = self.read(name)
        if not data:
            return None
        try:
            return ET.fromstring(data)
        except ET.ParseError:
            return None


def office_kind(filename, content):
    """Return 'docx' or 'xlsx' only if filename and ZIP structure both match."""
    ext = Path(filename).suffix.lower()
    if ext not in ('.docx', '.xlsx'):
        return None
    if not content or not content.startswith((b'PK\x03\x04', b'PK\x05\x06')):
        return None
    required = 'word/document.xml' if ext == '.docx' else 'xl/workbook.xml'
    try:
        with ZipFile(BytesIO(content)) as zf:
            if required in zf.namelist():
                return ext[1:]
    except (BadZipFile, OSError, ValueError):
        return None
    return None


def _parse_rels(sz, rels_path):
    rels = {}
    root = sz.xml(rels_path)
    if root is None:
        return rels
    for rel in root.findall(f'{{{_PKG_REL_NS}}}Relationship'):
        rid = rel.get('Id')
        if rid:
            rels[rid] = (rel.get('Type', ''), rel.get('Target', ''), rel.get('TargetMode', ''))
    return rels


def _w(tag):
    return f'{{{_W_NS}}}{tag}'


def _parse_docx_styles(sz):
    headings = {}
    based_on = {}
    root = sz.xml('word/styles.xml')
    if root is None:
        return headings
    for style in root.findall(_w('style')):
        sid = style.get(_w('styleId'))
        if not sid:
            continue
        base = style.find(_w('basedOn'))
        if base is not None and base.get(_w('val')):
            based_on[sid] = base.get(_w('val'))
        name_el = style.find(_w('name'))
        name = (name_el.get(_w('val')) or '').strip().lower() if name_el is not None else ''
        ppr = style.find(_w('pPr'))
        outline = ppr.find(_w('outlineLvl')) if ppr is not None else None
        if outline is not None:
            try:
                lvl = int(outline.get(_w('val')))
                if 0 <= lvl <= 5:
                    headings[sid] = lvl + 1
                    continue
            except (TypeError, ValueError):
                pass
        if name == 'title':
            headings[sid] = 1
        elif name == 'subtitle':
            headings[sid] = 2
        else:
            m = re.fullmatch(r'heading\s*([1-6])', name)
            if m:
                headings[sid] = int(m.group(1))
    # Resolve simple inheritance chains for derived heading styles.
    for sid in list(based_on):
        if sid in headings:
            continue
        cur = sid
        seen = set()
        while cur in based_on and cur not in seen:
            seen.add(cur)
            cur = based_on[cur]
            if cur in headings:
                headings[sid] = headings[cur]
                break
    return headings


def _parse_docx_numbering(sz):
    abstract_fmts = {}
    num_to_abstract = {}
    root = sz.xml('word/numbering.xml')
    if root is None:
        return {}
    for ab in root.findall(_w('abstractNum')):
        aid = ab.get(_w('abstractNumId'))
        if aid is None:
            continue
        for lvl in ab.findall(_w('lvl')):
            ilvl = lvl.get(_w('ilvl'), '0')
            fmt = lvl.find(_w('numFmt'))
            val = (fmt.get(_w('val')) or '').lower() if fmt is not None else 'bullet'
            abstract_fmts[(aid, ilvl)] = 'ul' if val in ('bullet', 'none', '') else 'ol'
    for num in root.findall(_w('num')):
        nid = num.get(_w('numId'))
        ref = num.find(_w('abstractNumId'))
        if nid is not None and ref is not None:
            num_to_abstract[nid] = ref.get(_w('val'))
    resolved = {}
    for nid, aid in num_to_abstract.items():
        for (a, ilvl), tag in abstract_fmts.items():
            if a == aid:
                resolved[(nid, ilvl)] = tag
    return resolved


def _flag_on(el):
    if el is None:
        return False
    val = el.get(_w('val'))
    return val is None or val.lower() not in ('0', 'false', 'off', 'none')


def _safe_hex(val):
    return '#' + val if val and _HEX6_RE.fullmatch(val) else None


def _render_docx(sz, title):
    root = sz.xml('word/document.xml')
    if root is None:
        return None
    body = root.find(_w('body'))
    if body is None:
        return None
    rels = _parse_rels(sz, 'word/_rels/document.xml.rels')
    headings = _parse_docx_styles(sz)
    numbering = _parse_docx_numbering(sz)
    image_cache = {}

    def resolve_image(rid):
        if not rid or rid not in rels:
            return ''
        if rid in image_cache:
            return image_cache[rid]
        _rtype, target, mode = rels[rid]
        if mode.lower() == 'external':
            image_cache[rid] = ''
            return ''
        path = sz.normalize('word', target)
        raw = sz.read(path, limit=MAX_IMAGE_BYTES) if path else None
        mime = image_mime(raw) if raw else None
        tag = f'<img src="data:{mime};base64,{base64.b64encode(raw).decode("ascii")}" alt="">' if mime else ''
        image_cache[rid] = tag
        return tag

    def render_run(run):
        parts = []
        for child in run:
            local = child.tag.rsplit('}', 1)[-1]
            if local == 't' and child.text:
                parts.append(html.escape(child.text))
            elif local == 'tab':
                parts.append('&emsp;')
            elif local == 'br':
                if child.get(_w('type')) == 'page':
                    parts.append('<hr class="pageBreak">')
                else:
                    parts.append('<br>')
            elif local == 'cr':
                parts.append('<br>')
            elif local == 'drawing':
                for blip in child.iter(f'{{{_A_NS}}}blip'):
                    rid = blip.get(f'{{{_R_NS}}}embed')
                    if rid:
                        parts.append(resolve_image(rid))
            elif local == 'pict':
                for imgdata in child.iter(f'{{{_V_NS}}}imagedata'):
                    rid = imgdata.get(f'{{{_R_NS}}}id')
                    if rid:
                        parts.append(resolve_image(rid))
        text = ''.join(parts)
        if not text:
            return ''
        rpr = run.find(_w('rPr'))
        if rpr is None:
            return text
        styles = []
        color_el = rpr.find(_w('color'))
        if color_el is not None:
            color = _safe_hex(color_el.get(_w('val')))
            if color:
                styles.append(f'color:{color}')
        hl_el = rpr.find(_w('highlight'))
        if hl_el is not None:
            bg = _HIGHLIGHTS.get((hl_el.get(_w('val')) or '').lower())
            if bg:
                styles.append(f'background:{bg}')
        else:
            shd = rpr.find(_w('shd'))
            if shd is not None:
                bg = _safe_hex(shd.get(_w('fill')))
                if bg:
                    styles.append(f'background:{bg}')
        sz_el = rpr.find(_w('sz'))
        if sz_el is not None:
            try:
                pt = int(sz_el.get(_w('val'))) / 2
                if 7 <= pt <= 48 and abs(pt - 11) > 1.5:
                    styles.append(f'font-size:{pt:g}pt')
            except (TypeError, ValueError):
                pass
        if _flag_on(rpr.find(_w('b'))):
            text = f'<strong>{text}</strong>'
        if _flag_on(rpr.find(_w('i'))):
            text = f'<em>{text}</em>'
        u_el = rpr.find(_w('u'))
        if u_el is not None and (u_el.get(_w('val')) or '').lower() != 'none':
            text = f'<u>{text}</u>'
        if _flag_on(rpr.find(_w('strike'))) or _flag_on(rpr.find(_w('dstrike'))):
            text = f'<del>{text}</del>'
        va = rpr.find(_w('vertAlign'))
        if va is not None:
            val = va.get(_w('val'))
            if val == 'superscript':
                text = f'<sup>{text}</sup>'
            elif val == 'subscript':
                text = f'<sub>{text}</sub>'
        if styles:
            text = f'<span style="{";".join(styles)}">{text}</span>'
        return text

    def render_inlines(container):
        out = []
        for child in container:
            local = child.tag.rsplit('}', 1)[-1]
            if local == 'r':
                out.append(render_run(child))
            elif local == 'hyperlink':
                inner = render_inlines(child)
                if not inner:
                    continue
                rid = child.get(f'{{{_R_NS}}}id')
                href = ''
                if rid and rid in rels:
                    target = rels[rid][1]
                    if urlsplit(target).scheme.lower() in ('http', 'https', 'mailto'):
                        href = target
                if href:
                    out.append(f'<a href="{html.escape(href, quote=True)}" target="_blank" rel="noopener noreferrer">{inner}</a>')
                else:
                    out.append(inner)
            elif local in ('ins', 'smartTag'):
                out.append(render_inlines(child))
            elif local == 'sdt':
                content = child.find(_w('sdtContent'))
                if content is not None:
                    out.append(render_inlines(content))
        return ''.join(out)

    def paragraph_info(p):
        ppr = p.find(_w('pPr'))
        style_id = ''
        heading = None
        list_info = None
        align = None
        if ppr is not None:
            ps = ppr.find(_w('pStyle'))
            if ps is not None:
                style_id = ps.get(_w('val')) or ''
                heading = headings.get(style_id)
                if heading is None:
                    m = re.match(r'^(?:heading|title|subtitle)\s*([1-6])?$', style_id.lower())
                    if m:
                        heading = int(m.group(1)) if m.group(1) else (1 if style_id.lower().startswith('title') else 2)
            numpr = ppr.find(_w('numPr'))
            if numpr is not None:
                nid_el = numpr.find(_w('numId'))
                ilvl_el = numpr.find(_w('ilvl'))
                nid = nid_el.get(_w('val')) if nid_el is not None else None
                ilvl = ilvl_el.get(_w('val'), '0') if ilvl_el is not None else '0'
                if nid and nid != '0':
                    list_tag = numbering.get((nid, ilvl), 'ul')
                    try:
                        depth = min(max(int(ilvl), 0), 6)
                    except ValueError:
                        depth = 0
                    list_info = (list_tag, depth)
            jc = ppr.find(_w('jc'))
            if jc is not None:
                val = (jc.get(_w('val')) or '').lower()
                if val in ('center', 'right', 'left'):
                    align = val
                elif val == 'both':
                    align = 'justify'
        return heading, list_info, align

    def render_table(tbl):
        rows = tbl.findall(_w('tr'))
        if not rows:
            return ''
        # First pass: build cell grid with colspan and vertical merge (rowspan).
        grid = []
        active_vmerge = {}
        for tr in rows:
            trpr = tr.find(_w('trPr'))
            is_header = trpr is not None and trpr.find(_w('tblHeader')) is not None
            row_cells = []
            col = 0
            next_vmerge = {}
            for tc in tr.findall(_w('tc')):
                tcpr = tc.find(_w('tcPr'))
                span = 1
                vmerge = None
                bg = None
                valign = None
                if tcpr is not None:
                    gs = tcpr.find(_w('gridSpan'))
                    if gs is not None:
                        try:
                            span = max(1, min(int(gs.get(_w('val'))), 64))
                        except (TypeError, ValueError):
                            span = 1
                    vm = tcpr.find(_w('vMerge'))
                    if vm is not None:
                        vmerge = (vm.get(_w('val')) or 'continue').lower()
                    shd = tcpr.find(_w('shd'))
                    if shd is not None:
                        bg = _safe_hex(shd.get(_w('fill')))
                    va = tcpr.find(_w('vAlign'))
                    if va is not None and va.get(_w('val')) in ('top', 'center', 'bottom'):
                        valign = 'middle' if va.get(_w('val')) == 'center' else va.get(_w('val'))
                if vmerge == 'continue' and col in active_vmerge:
                    anchor = active_vmerge[col]
                    anchor['rowspan'] += 1
                    for c in range(col, col + span):
                        next_vmerge[c] = anchor
                else:
                    cell = dict(tc=tc, colspan=span, rowspan=1, header=is_header, bg=bg, valign=valign)
                    row_cells.append(cell)
                    if vmerge == 'restart':
                        for c in range(col, col + span):
                            next_vmerge[c] = cell
                col += span
            active_vmerge = next_vmerge
            grid.append(row_cells)

        html_rows = []
        for row_cells in grid:
            tds = []
            for cell in row_cells:
                tag = 'th' if cell['header'] else 'td'
                attrs = []
                if cell['colspan'] > 1:
                    attrs.append(f'colspan="{cell["colspan"]}"')
                if cell['rowspan'] > 1:
                    attrs.append(f'rowspan="{cell["rowspan"]}"')
                styles = []
                if cell['bg']:
                    styles.append(f'background:{cell["bg"]}')
                if cell['valign']:
                    styles.append(f'vertical-align:{cell["valign"]}')
                if styles:
                    attrs.append(f'style="{";".join(styles)}"')
                inner = render_blocks(cell['tc']) or '&nbsp;'
                attr_s = (' ' + ' '.join(attrs)) if attrs else ''
                tds.append(f'<{tag}{attr_s}>{inner}</{tag}>')
            html_rows.append('<tr>' + ''.join(tds) + '</tr>')
        return '<div class="tblWrap"><table>' + ''.join(html_rows) + '</table></div>'

    def render_blocks(container):
        out = []
        open_list = None  # (tag, depth)

        def close_list():
            nonlocal open_list
            if open_list is not None:
                out.append(f'</{open_list[0]}>')
                open_list = None

        for child in container:
            local = child.tag.rsplit('}', 1)[-1]
            if local == 'sdt':
                content = child.find(_w('sdtContent'))
                if content is not None:
                    close_list()
                    out.append(render_blocks(content))
            elif local == 'tbl':
                close_list()
                out.append(render_table(child))
            elif local == 'p':
                heading, list_info, align = paragraph_info(child)
                inner = render_inlines(child)
                align_attr = f' style="text-align:{align}"' if align else ''
                if list_info:
                    if open_list != list_info:
                        close_list()
                        tag, depth = list_info
                        pad = f' style="margin-left:{depth * 22}px"' if depth else ''
                        out.append(f'<{tag}{pad}>')
                        open_list = list_info
                    out.append(f'<li{align_attr}>{inner or "&nbsp;"}</li>')
                else:
                    close_list()
                    if heading:
                        out.append(f'<h{heading}{align_attr}>{inner or "&nbsp;"}</h{heading}>')
                    elif inner:
                        out.append(f'<p{align_attr}>{inner}</p>')
                    else:
                        out.append('<p class="blank">&nbsp;</p>')
        close_list()
        return ''.join(out)

    content_html = render_blocks(body)
    css = (
        'html{color-scheme:light}*{box-sizing:border-box}'
        'body{margin:0;padding:20px 14px;background:#eceee9;color:#22241f;'
        'font:15px/1.6 "Segoe UI",system-ui,-apple-system,sans-serif}'
        '.page{max-width:820px;margin:0 auto;padding:38px 46px;background:#fff;border-radius:8px;'
        'box-shadow:0 1px 4px rgba(0,0,0,.08),0 6px 20px rgba(0,0,0,.05);overflow-wrap:break-word}'
        'h1,h2,h3,h4,h5,h6{margin:1.25em 0 .45em;line-height:1.25;color:#181b17}'
        'h1{font-size:1.75em}h2{font-size:1.4em}h3{font-size:1.18em}'
        '.page>:first-child{margin-top:0}'
        'p{margin:.45em 0}.blank{margin:.2em 0;line-height:.9}'
        'ul,ol{margin:.5em 0;padding-left:24px}li{margin:.25em 0}'
        'a{color:#137751}img{max-width:100%;height:auto;display:inline-block;vertical-align:middle}'
        '.tblWrap{overflow-x:auto;margin:14px 0}'
        'table{border-collapse:collapse;width:100%;font-size:14px}'
        'td,th{border:1px solid #d0d4cc;padding:7px 10px;vertical-align:top;text-align:left}'
        'th{background:#f4f6f2;font-weight:650}'
        'td p,th p{margin:2px 0}'
        '.pageBreak{border:0;border-top:2px dashed #d8dbd4;margin:24px 0}'
        '@media(max-width:640px){body{padding:10px 6px}.page{padding:20px 18px}}'
    )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title>'
        f'<style>{css}</style></head><body><article class="page">{content_html or "<p><em>Empty document.</em></p>"}</article></body></html>'
    )


def _col_to_index(letters):
    idx = 0
    for ch in letters.upper():
        idx = idx * 26 + (ord(ch) - 64)
    return idx - 1


def _index_to_col(idx):
    chars = []
    n = idx + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        chars.append(chr(65 + rem))
    return ''.join(reversed(chars))


def _parse_cell_ref(ref):
    m = _CELL_REF_RE.match(ref or '')
    if not m:
        return None
    return int(m.group(2)) - 1, _col_to_index(m.group(1))


def _is_date_format(fmt_id, custom_fmts):
    if fmt_id in _DATE_FMT_IDS:
        return True, fmt_id in _TIME_FMT_IDS
    code = custom_fmts.get(fmt_id)
    if not code:
        return False, False
    # Strip quoted literals, bracketed conditions/colors, and escaped chars.
    stripped = re.sub(r'"[^"]*"|\[[^\]]*\]|\\.|_.', '', code).lower()
    has_date = any(ch in stripped for ch in ('y', 'd'))
    has_time = any(ch in stripped for ch in ('h', 's'))
    return (has_date or has_time), (has_time and not has_date)


def _format_excel_date(serial, date1904, time_only):
    try:
        val = float(serial)
    except (TypeError, ValueError):
        return str(serial)
    if val < 0 or val > 2958465:
        return _format_number(serial)
    days = int(val)
    frac = val - days
    secs = round(frac * 86400)
    if secs >= 86400:
        days += 1
        secs = 0
    if time_only or (days == 0 and secs > 0):
        h, rem = divmod(secs, 3600)
        m, s = divmod(rem, 60)
        return f'{h:02d}:{m:02d}:{s:02d}' if s else f'{h:02d}:{m:02d}'
    base = date(1904, 1, 1) if date1904 else date(1899, 12, 30)
    if not date1904 and days < 60:
        # Excel treats 1900 as a leap year; serials 1..59 are off by 1 day from 1899-12-30.
        days += 1
    d = base + timedelta(days=days)
    if secs:
        h, rem = divmod(secs, 3600)
        m, s = divmod(rem, 60)
        t = time(h, m, s)
        return datetime.combine(d, t).strftime('%Y-%m-%d %H:%M:%S' if s else '%Y-%m-%d %H:%M')
    return d.isoformat()


def _format_number(raw):
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return str(raw)
    if val == int(val) and abs(val) < 1e15:
        return str(int(val))
    return f'{val:.12g}'


def _parse_xlsx_styles(sz):
    root = sz.xml('xl/styles.xml')
    if root is None:
        return []
    ns = f'{{{_X_NS}}}'
    custom_fmts = {}
    num_fmts = root.find(ns + 'numFmts')
    if num_fmts is not None:
        for nf in num_fmts.findall(ns + 'numFmt'):
            try:
                custom_fmts[int(nf.get('numFmtId'))] = nf.get('formatCode', '')
            except (TypeError, ValueError):
                pass
    bold_fonts = set()
    font_colors = {}
    fonts = root.find(ns + 'fonts')
    if fonts is not None:
        for i, font in enumerate(fonts.findall(ns + 'font')):
            b = font.find(ns + 'b')
            if b is not None and (b.get('val') or '1').lower() not in ('0', 'false'):
                bold_fonts.add(i)
            col = font.find(ns + 'color')
            if col is not None:
                rgb = col.get('rgb') or ''
                if len(rgb) == 8:
                    rgb = rgb[2:]
                if _HEX6_RE.fullmatch(rgb):
                    font_colors[i] = '#' + rgb
    fill_colors = {}
    fills = root.find(ns + 'fills')
    if fills is not None:
        for i, fill in enumerate(fills.findall(ns + 'fill')):
            pf = fill.find(ns + 'patternFill')
            if pf is None or pf.get('patternType') != 'solid':
                continue
            fg = pf.find(ns + 'fgColor')
            if fg is not None:
                rgb = fg.get('rgb') or ''
                if len(rgb) == 8:
                    rgb = rgb[2:]
                if _HEX6_RE.fullmatch(rgb) and rgb.lower() not in ('000000', 'ffffff'):
                    fill_colors[i] = '#' + rgb
    xfs = []
    cell_xfs = root.find(ns + 'cellXfs')
    if cell_xfs is not None:
        for xf in cell_xfs.findall(ns + 'xf'):
            try:
                fmt_id = int(xf.get('numFmtId', '0'))
            except ValueError:
                fmt_id = 0
            try:
                font_id = int(xf.get('fontId', '-1'))
            except ValueError:
                font_id = -1
            try:
                fill_id = int(xf.get('fillId', '-1'))
            except ValueError:
                fill_id = -1
            is_date, time_only = _is_date_format(fmt_id, custom_fmts)
            align_el = xf.find(ns + 'alignment')
            align = align_el.get('horizontal') if align_el is not None else None
            if align not in ('left', 'center', 'right'):
                align = None
            bg = fill_colors.get(fill_id)
            fg = font_colors.get(font_id)
            if fg and fg.lower() == '#ffffff' and not bg:
                fg = None
            xfs.append((is_date, time_only, font_id in bold_fonts, bg, align, fg))
    return xfs


def _parse_shared_strings(sz):
    root = sz.xml('xl/sharedStrings.xml')
    if root is None:
        return []
    ns = f'{{{_X_NS}}}'
    strings = []
    for si in root.findall(ns + 'si'):
        strings.append(''.join(t.text or '' for t in si.iter(ns + 't')))
    return strings


def _render_xlsx(sz, title):
    wb = sz.xml('xl/workbook.xml')
    if wb is None:
        return None
    ns = f'{{{_X_NS}}}'
    wb_pr = wb.find(ns + 'workbookPr')
    date1904 = wb_pr is not None and (wb_pr.get('date1904') or '').lower() in ('1', 'true')
    rels = _parse_rels(sz, 'xl/_rels/workbook.xml.rels')
    shared = _parse_shared_strings(sz)
    xfs = _parse_xlsx_styles(sz)

    sheets_el = wb.find(ns + 'sheets')
    if sheets_el is None:
        return None
    all_sheets = []
    for sh in sheets_el.findall(ns + 'sheet'):
        name = sh.get('name') or 'Sheet'
        rid = sh.get(f'{{{_R_NS}}}id')
        state = (sh.get('state') or 'visible').lower()
        if not rid or rid not in rels:
            continue
        target = sz.normalize('xl', rels[rid][1])
        if target:
            all_sheets.append((name, target, state))
    visible = [s for s in all_sheets if s[2] != 'veryhidden'] or all_sheets
    visible = visible[:MAX_SHEETS]
    if not visible:
        return None

    rendered_sheets = []
    for name, target, _state in visible:
        ws = sz.xml(target)
        if ws is None:
            rendered_sheets.append((name, '<p class="empty">Unable to read this sheet.</p>'))
            continue
        merges = {}
        covered = set()
        mc_parent = ws.find(ns + 'mergeCells')
        if mc_parent is not None:
            for mc in mc_parent.findall(ns + 'mergeCell'):
                ref = mc.get('ref', '')
                if ':' not in ref:
                    continue
                a, b = ref.split(':', 1)
                start, end = _parse_cell_ref(a), _parse_cell_ref(b)
                if not start or not end:
                    continue
                r1, c1 = start
                r2, c2 = end
                if r1 >= MAX_ROWS or c1 >= MAX_COLS:
                    continue
                r2 = min(r2, MAX_ROWS - 1)
                c2 = min(c2, MAX_COLS - 1)
                merges[(r1, c1)] = (r2 - r1 + 1, c2 - c1 + 1)
                for r in range(r1, r2 + 1):
                    for c in range(c1, c2 + 1):
                        if (r, c) != (r1, c1):
                            covered.add((r, c))

        rows_data = {}
        max_r = -1
        max_c = -1
        truncated_rows = False
        truncated_cols = False
        sheet_data = ws.find(ns + 'sheetData')
        if sheet_data is not None:
            cur_r = -1
            for row_el in sheet_data.findall(ns + 'row'):
                r_attr = row_el.get('r')
                if r_attr and r_attr.isdigit():
                    cur_r = int(r_attr) - 1
                else:
                    cur_r += 1
                if cur_r >= MAX_ROWS:
                    truncated_rows = True
                    continue
                cur_c = -1
                row_map = rows_data.setdefault(cur_r, {})
                for c_el in row_el.findall(ns + 'c'):
                    parsed = _parse_cell_ref(c_el.get('r'))
                    if parsed:
                        cur_c = parsed[1]
                    else:
                        cur_c += 1
                    if cur_c >= MAX_COLS:
                        truncated_cols = True
                        continue
                    ctype = c_el.get('t', '')
                    s_attr = c_el.get('s')
                    xf = None
                    if s_attr and s_attr.isdigit():
                        idx = int(s_attr)
                        if 0 <= idx < len(xfs):
                            xf = xfs[idx]
                    val = ''
                    is_num = False
                    if ctype == 'inlineStr':
                        isel = c_el.find(ns + 'is')
                        if isel is not None:
                            val = ''.join(t.text or '' for t in isel.iter(ns + 't'))
                    else:
                        v_el = c_el.find(ns + 'v')
                        raw = v_el.text if v_el is not None and v_el.text is not None else ''
                        if ctype == 's':
                            if raw.isdigit() and int(raw) < len(shared):
                                val = shared[int(raw)]
                        elif ctype == 'b':
                            val = 'TRUE' if raw == '1' else 'FALSE' if raw == '0' else raw
                        elif ctype in ('str', 'e'):
                            val = raw
                        elif raw != '':
                            if xf and xf[0]:
                                val = _format_excel_date(raw, date1904, xf[1])
                            else:
                                val = _format_number(raw)
                                is_num = True
                        else:
                            f_el = c_el.find(ns + 'f')
                            if f_el is not None and f_el.text:
                                val = '=' + f_el.text
                    has_style = bool(xf and xf[3])
                    if val != '' or has_style or (cur_r, cur_c) in merges:
                        row_map[cur_c] = (val, is_num, xf)
                        if cur_r > max_r:
                            max_r = cur_r
                        if cur_c > max_c:
                            max_c = cur_c

        for (r1, c1), (rs, cs) in merges.items():
            if r1 <= max_r and c1 <= max_c:
                max_r = max(max_r, r1 + rs - 1)
                max_c = max(max_c, c1 + cs - 1)

        if max_r < 0 or max_c < 0:
            rendered_sheets.append((name, '<p class="empty">This sheet is empty.</p>'))
            continue

        head_cells = ['<th class="corner"></th>'] + [f'<th>{_index_to_col(c)}</th>' for c in range(max_c + 1)]
        body_rows = []
        for r in range(max_r + 1):
            row_map = rows_data.get(r, {})
            tds = [f'<th class="rowNum">{r + 1}</th>']
            for c in range(max_c + 1):
                if (r, c) in covered:
                    continue
                val, is_num, xf = row_map.get(c, ('', False, None))
                attrs = []
                if (r, c) in merges:
                    rs, cs = merges[(r, c)]
                    if rs > 1:
                        attrs.append(f'rowspan="{rs}"')
                    if cs > 1:
                        attrs.append(f'colspan="{cs}"')
                classes = []
                if is_num and not (xf and xf[4]):
                    classes.append('num')
                if xf and xf[2]:
                    classes.append('bold')
                if classes:
                    attrs.append(f'class="{" ".join(classes)}"')
                styles = []
                if xf and xf[3]:
                    styles.append(f'background:{xf[3]}')
                if xf and xf[5]:
                    styles.append(f'color:{xf[5]}')
                if xf and xf[4]:
                    styles.append(f'text-align:{xf[4]}')
                if styles:
                    attrs.append(f'style="{";".join(styles)}"')
                attr_s = (' ' + ' '.join(attrs)) if attrs else ''
                tds.append(f'<td{attr_s}>{html.escape(val)}</td>')
            body_rows.append('<tr>' + ''.join(tds) + '</tr>')

        notice = ''
        if truncated_rows or truncated_cols:
            notice = f'<div class="notice">Showing up to {MAX_ROWS} rows and {MAX_COLS} columns. Download the workbook to view everything.</div>'
        table_html = (
            f'{notice}<div class="gridWrap"><table class="sheetGrid">'
            f'<thead><tr>{"".join(head_cells)}</tr></thead>'
            f'<tbody>{"".join(body_rows)}</tbody></table></div>'
        )
        rendered_sheets.append((name, table_html))

    radios = []
    panels = []
    tabs = []
    tab_rules = []
    for i, (name, table_html) in enumerate(rendered_sheets):
        checked = ' checked' if i == 0 else ''
        radios.append(f'<input class="sheetRadio" type="radio" name="sheet" id="s{i}"{checked}>')
        panels.append(f'<section class="sheet" id="p{i}">{table_html}</section>')
        tabs.append(f'<label for="s{i}">{html.escape(name)}</label>')
        tab_rules.append(
            f'#s{i}:checked~.sheets #p{i}{{display:block}}'
            f'#s{i}:checked~.tabs label[for="s{i}"]{{background:#fff;color:#137751;border-top-color:#137751;font-weight:660}}'
        )

    css = (
        'html{color-scheme:light}*{box-sizing:border-box}'
        'html,body{height:100%;margin:0;padding:0;background:#fff;color:#22241f;'
        'font:13.5px/1.45 "Segoe UI",system-ui,-apple-system,sans-serif}'
        '.workbook{display:flex;flex-direction:column;height:100%}'
        '.sheetRadio{position:absolute;opacity:0;pointer-events:none}'
        '.sheets{flex:1;min-height:0;overflow:auto;background:#fff}'
        '.sheet{display:none;min-height:100%}'
        '.gridWrap{min-width:100%}'
        '.sheetGrid{border-collapse:separate;border-spacing:0;width:max-content;min-width:100%}'
        '.sheetGrid th,.sheetGrid td{border-right:1px solid #e1e3dc;border-bottom:1px solid #e1e3dc;'
        'padding:5px 9px;white-space:pre-wrap;max-width:340px;overflow-wrap:anywhere;vertical-align:top}'
        '.sheetGrid thead th{position:sticky;top:0;z-index:2;background:#f4f6f2;color:#5d635c;'
        'font-weight:620;font-size:12px;text-align:center;border-bottom-color:#cfd3cb;min-width:68px}'
        '.sheetGrid .rowNum{position:sticky;left:0;z-index:1;background:#f4f6f2;color:#5d635c;'
        'font-weight:560;font-size:12px;text-align:right;min-width:42px;border-right-color:#cfd3cb;user-select:none}'
        '.sheetGrid thead .corner{left:0;z-index:3;min-width:42px;border-right-color:#cfd3cb}'
        '.sheetGrid td.num{text-align:right;font-variant-numeric:tabular-nums}'
        '.sheetGrid td.bold{font-weight:680}'
        '.tabs{flex:none;display:flex;gap:2px;overflow-x:auto;padding:0 8px;background:#f2f4ef;'
        'border-top:1px solid #d7dbd2}'
        '.tabs label{cursor:pointer;padding:8px 14px;font-size:13px;font-weight:540;color:#525851;'
        'white-space:nowrap;border-top:2px solid transparent;border-radius:0 0 6px 6px;user-select:none}'
        '.tabs label:hover{color:#137751;background:#e8eee9}'
        '.empty{padding:24px;color:#666b62;margin:0}'
        '.notice{padding:8px 12px;background:#fff8dc;border-bottom:1px solid #e8d89b;font-size:12.5px;color:#6f5212}'
        + ''.join(tab_rules)
    )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title>'
        f'<style>{css}</style></head><body><div class="workbook">'
        f'{"".join(radios)}<div class="sheets">{"".join(panels)}</div>'
        f'<div class="tabs">{"".join(tabs)}</div></div></body></html>'
    )


def render_office(filename, content):
    """Render a validated .docx or .xlsx file into a standalone HTML preview, or return None."""
    kind = office_kind(filename, content)
    if not kind:
        return None
    try:
        with _SafeZip(content) as sz:
            return _render_docx(sz, filename) if kind == 'docx' else _render_xlsx(sz, filename)
    except (BadZipFile, OSError, ValueError, KeyError):
        return None
