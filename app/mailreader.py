"""Read-only email parser, HTML sanitizer, and attachment extractor for .eml and .msg."""
from array import array
import base64
import codecs
from email import policy
from email.parser import BytesParser
import html as html_lib
from html.parser import HTMLParser
import mimetypes
from pathlib import Path
import re
from struct import unpack_from
import sys
from urllib.parse import unquote, urlsplit

MAX_ATTACH_BYTES = 25 * 1024 * 1024
MAX_HTML_BYTES = 4 * 1024 * 1024
MAX_INLINE_IMAGE_BYTES = 5 * 1024 * 1024

# MS-OXRTFCP 207-byte initial dictionary for LZFu compressed RTF.
_RTF_PREBUF = (
    b'{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss '
    b'\\fmodern \\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier'
    b'{\\colortbl\\red0\\green0\\blue0\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx'
)

_SKIP_RTF_DESTINATIONS = {
    'fonttbl', 'colortbl', 'stylesheet', 'info', 'header', 'footer', 'headerl',
    'headerr', 'headerf', 'footerl', 'footerr', 'footerf', 'pict', 'object',
    'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'mmathPr', 'fldinst',
    'datafield', 'themedata', 'colorschememapping', 'latentstyles', 'datastore',
    'pntext', 'mhtmltag',
}

_VOID_TAGS = {'br', 'hr', 'img', 'col', 'wbr'}
_DROP_SUBTREE_TAGS = {
    'script', 'noscript', 'iframe', 'frame', 'frameset', 'object', 'embed',
    'applet', 'svg', 'math', 'template', 'title', 'xml', 'textarea', 'select',
    'option', 'button', 'audio', 'video', 'canvas', 'map',
}
_ALLOWED_TAGS = _VOID_TAGS | {
    'a', 'abbr', 'address', 'article', 'aside', 'b', 'bdi', 'bdo', 'big',
    'blockquote', 'caption', 'center', 'cite', 'code', 'colgroup', 'dd', 'del',
    'details', 'dfn', 'dir', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
    'font', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'i', 'ins',
    'kbd', 'li', 'main', 'mark', 'nav', 'ol', 'p', 'pre', 'q', 's', 'samp',
    'section', 'small', 'span', 'strike', 'strong', 'sub', 'summary', 'sup',
    'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'tt', 'u',
    'ul', 'var',
}
_GLOBAL_ATTRS = {
    'class', 'dir', 'lang', 'title', 'align', 'valign', 'width', 'height',
    'bgcolor', 'style',
}
_TAG_ATTRS = {
    'table': {'border', 'cellpadding', 'cellspacing', 'summary', 'rules', 'frame'},
    'td': {'colspan', 'rowspan', 'headers', 'scope', 'nowrap', 'abbr'},
    'th': {'colspan', 'rowspan', 'headers', 'scope', 'nowrap', 'abbr'},
    'col': {'span'},
    'colgroup': {'span'},
    'ol': {'start', 'type', 'reversed'},
    'li': {'value'},
    'font': {'color', 'face', 'size'},
    'img': {'alt'},
}

_CSS_UNSAFE = re.compile(
    r'(?:url\s*\(|@import|expression\s*\(|javascript\s*:|vbscript\s*:|behavior\s*:|-moz-binding)',
    re.IGNORECASE,
)
_CSS_COMMENT = re.compile(r'/\*.*?\*/', re.DOTALL)
_CSS_FIXED = re.compile(r'position\s*:\s*(?:fixed|sticky)\b', re.IGNORECASE)
_META_CHARSET = re.compile(rb'charset\s*=\s*["\']?\s*([A-Za-z0-9._-]+)', re.IGNORECASE)


def image_mime(content):
    """Detect safe raster image formats from magic bytes."""
    if not content:
        return None
    if content.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'image/png'
    if content.startswith(b'\xff\xd8\xff'):
        return 'image/jpeg'
    if content.startswith((b'GIF87a', b'GIF89a')):
        return 'image/gif'
    if content[:4] == b'RIFF' and content[8:12] == b'WEBP':
        return 'image/webp'
    if content[4:12] in (b'ftypavif', b'ftypavis'):
        return 'image/avif'
    if content.startswith(b'BM'):
        return 'image/bmp'
    return None


def safe_filename(name, fallback='attachment'):
    """Return a clean single filename component up to 255 characters."""
    text = str(name or '').replace('\\', '/').split('/')[-1]
    text = ''.join(ch for ch in text if ord(ch) >= 32).strip()
    if not text or text in ('.', '..'):
        text = fallback
    if len(text) > 255:
        suffix = Path(text).suffix[:32]
        stem = text[:255 - len(suffix)].rstrip() or 'attachment'
        text = stem + suffix
    return text


def decode_bytes(raw, declared=None):
    """Decode HTML or text bytes using declared charset, meta charset, UTF-8, or cp1252."""
    if not raw:
        return ''
    if raw.startswith(b'\xef\xbb\xbf'):
        return raw.decode('utf-8-sig', 'replace')
    if raw.startswith((b'\xff\xfe', b'\xfe\xff')):
        return raw.decode('utf-16', 'replace')
    candidates = []
    if declared:
        candidates.append(declared)
    meta = _META_CHARSET.search(raw[:4096])
    if meta:
        candidates.append(meta.group(1).decode('ascii', 'ignore'))
    for enc in candidates:
        try:
            codecs.lookup(enc)
            return raw.decode(enc)
        except (LookupError, UnicodeError):
            pass
    try:
        return raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw.decode('cp1252', 'replace')


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.parts = []
        self.in_row_cell = False

    def handle_starttag(self, tag, attrs):
        if tag in ('style', 'script', 'head', 'xml', 'title'):
            self.hidden += 1
        if not self.hidden:
            if tag in ('br', 'p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
                self.parts.append('\n')
                if tag == 'tr':
                    self.in_row_cell = False
            elif tag in ('td', 'th'):
                if self.in_row_cell:
                    self.parts.append('\t')
                self.in_row_cell = True

    def handle_endtag(self, tag):
        if tag in ('style', 'script', 'head', 'xml', 'title'):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def plain(html):
    parser = PlainText()
    parser.feed(html)
    parser.close()
    lines = []
    for raw_line in ''.join(parser.parts).splitlines():
        cells = [re.sub(r'\s+', ' ', cell).strip() for cell in raw_line.split('\t')]
        line = '\t'.join(cells).strip()
        if line:
            lines.append(line)
    return '\n'.join(lines)


def sanitize_css(text, inline=False):
    """Strip external loads, script expressions, and layout-breaking positioning from CSS."""
    if not text:
        return ''
    cleaned = text.replace('\x00', '')
    prev = None
    while prev != cleaned:
        prev = cleaned
        cleaned = _CSS_COMMENT.sub('', cleaned)
    cleaned = cleaned.replace('<!--', '').replace('-->', '')
    cleaned = cleaned.replace('<', ' ')
    cleaned = re.sub(r'url\s*\([^)]*\)', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'@(?:import|charset)\b[^;{}]*;?', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'@font-face\s*\{[^}]*\}', '', cleaned, flags=re.IGNORECASE)
    cleaned = _CSS_FIXED.sub('position: static', cleaned)
    if inline:
        kept = []
        for decl in cleaned.split(';'):
            decl = decl.strip()
            if not decl or _CSS_UNSAFE.search(decl) or '\\' in decl:
                continue
            kept.append(decl)
        return '; '.join(kept)
    out = []
    for chunk in re.split(r'([{}])', cleaned):
        if chunk in ('{', '}'):
            out.append(chunk)
        elif _CSS_UNSAFE.search(chunk) or '\\' in chunk:
            safe_parts = [p for p in chunk.split(';') if not _CSS_UNSAFE.search(p) and '\\' not in p]
            out.append(';'.join(safe_parts))
        else:
            out.append(chunk)
    return ''.join(out)


def _safe_href(value):
    href = (value or '').strip()
    if not href:
        return None, False
    if href.startswith('#'):
        return href, False
    scheme = urlsplit(href).scheme.lower()
    if scheme in ('http', 'https', 'mailto'):
        return href, True
    return None, False


def _normalize_cid(value):
    return unquote(value or '').strip().strip('<>').strip().lower()


class _HtmlSanitizer(HTMLParser):
    def __init__(self, inline_images):
        super().__init__(convert_charrefs=True)
        self.inline_images = inline_images or {}
        self.used_cids = set()
        self.styles = []
        self.out = []
        self.drop_depth = 0
        self.in_style = False
        self.in_head = False
        self.style_buf = []
        self.stack = []

    def _resolve_img(self, src):
        raw = (src or '').strip()
        if not raw:
            return None
        lower = raw.lower()
        if lower.startswith('cid:'):
            cid = _normalize_cid(raw[4:])
            match = self.inline_images.get(cid)
            if not match:
                return None
            mime, data = match
            if mime and data and len(data) <= MAX_INLINE_IMAGE_BYTES:
                self.used_cids.add(cid)
                return f'data:{mime};base64,{base64.b64encode(data).decode("ascii")}'
            return None
        if lower in self.inline_images:
            mime, data = self.inline_images[lower]
            if mime and data and len(data) <= MAX_INLINE_IMAGE_BYTES:
                self.used_cids.add(lower)
                return f'data:{mime};base64,{base64.b64encode(data).decode("ascii")}'
            return None
        if lower.startswith('data:image/') and ';base64,' in lower:
            _, b64 = raw.split(',', 1)
            if len(b64) <= (MAX_INLINE_IMAGE_BYTES * 4) // 3 + 16:
                try:
                    decoded = base64.b64decode(b64, validate=False)
                except Exception:
                    return None
                mime = image_mime(decoded)
                if mime:
                    return f'data:{mime};base64,{base64.b64encode(decoded).decode("ascii")}'
        return None

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if self.drop_depth:
            if tag not in _VOID_TAGS:
                self.drop_depth += 1
            return
        if tag == 'style':
            self.in_style = True
            self.style_buf = []
            return
        if tag == 'head':
            self.in_head = True
            return
        if tag == 'body':
            self.in_head = False
            return
        if tag in _DROP_SUBTREE_TAGS:
            if tag not in _VOID_TAGS:
                self.drop_depth = 1
            return
        if self.in_head or tag not in _ALLOWED_TAGS:
            return
        allowed = _GLOBAL_ATTRS | _TAG_ATTRS.get(tag, set())
        clean_attrs = []
        external_link = False
        has_img_src = False
        for name, value in attrs:
            if not name:
                continue
            attr = name.lower()
            val = '' if value is None else value
            if attr == 'href' and tag == 'a':
                safe, external_link = _safe_href(val)
                if safe:
                    clean_attrs.append(('href', safe))
            elif attr == 'src' and tag == 'img':
                resolved = self._resolve_img(val)
                if resolved:
                    clean_attrs.append(('src', resolved))
                    has_img_src = True
            elif attr == 'style':
                css = sanitize_css(val, inline=True)
                if css:
                    clean_attrs.append(('style', css))
            elif attr in allowed:
                clean_attrs.append((attr, val))
        if tag == 'img' and not has_img_src:
            return
        if tag == 'a' and external_link:
            clean_attrs.extend([('target', '_blank'), ('rel', 'noopener noreferrer')])
        rendered = ''.join(f' {k}="{html_lib.escape(v, quote=True)}"' for k, v in clean_attrs)
        self.out.append(f'<{tag}{rendered}>')
        if tag not in _VOID_TAGS:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self.drop_depth:
            if tag not in _VOID_TAGS:
                self.drop_depth = max(0, self.drop_depth - 1)
            return
        if tag == 'style':
            if self.in_style:
                css = sanitize_css(''.join(self.style_buf), inline=False)
                if css.strip():
                    self.styles.append(css)
                self.in_style = False
                self.style_buf = []
            return
        if tag == 'head':
            self.in_head = False
            return
        if self.in_head or tag not in _ALLOWED_TAGS or tag in _VOID_TAGS:
            return
        if tag in self.stack:
            while self.stack:
                top = self.stack.pop()
                self.out.append(f'</{top}>')
                if top == tag:
                    break

    def handle_data(self, data):
        if self.drop_depth:
            return
        if self.in_style:
            self.style_buf.append(data)
            return
        if self.in_head:
            return
        self.out.append(html_lib.escape(data, quote=False))

    def finish(self):
        while self.stack:
            self.out.append(f'</{self.stack.pop()}>')
        return '\n'.join(self.styles), ''.join(self.out)


def sanitize_email_html(raw_html, inline_images=None):
    """Sanitize email HTML and resolve inline cid: images. Returns (document_html, used_cids)."""
    sanitizer = _HtmlSanitizer(inline_images)
    sanitizer.feed(raw_html[:MAX_HTML_BYTES])
    sanitizer.close()
    styles, body = sanitizer.finish()
    return wrap_email_document(body, styles), sanitizer.used_cids


def wrap_email_document(body_html, extra_css='', plain_text=False):
    """Wrap sanitized email markup or plain text in a clean, isolated HTML document."""
    base_css = (
        '@font-face{font-family:Inter;src:url(/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}'
        'html{color-scheme:light !important}'
        '*{box-sizing:border-box}'
        'body{margin:0 !important;padding:18px 22px;background:#ffffff;color:#22241f;'
        'font:14.5px/1.58 Inter,"Segoe UI",system-ui,sans-serif;overflow-x:auto !important;'
        'overflow-wrap:break-word;word-wrap:break-word}'
        'a{color:#137751}'
        'img{max-width:100%;height:auto}'
        'table{border-collapse:collapse;max-width:100%}'
        'td,th{vertical-align:top}'
        'table:not([cellpadding="0"])>thead>tr>th,table:not([cellpadding="0"])>tbody>tr>th{text-align:left;font-weight:600;padding:6px 10px;border-bottom:1px solid #d5d8d2}'
        'table[border]:not([border="0"]) td,table[border]:not([border="0"]) th{border:1px solid #c9cbc1;padding:6px 9px}'
        'blockquote{margin:10px 0;padding-left:14px;border-left:3px solid #cbd6cc;color:#4a5049}'
        'pre{white-space:pre-wrap;overflow-x:auto;font-family:ui-monospace,Consolas,monospace;font-size:13px}'
        '.plainMail{white-space:pre-wrap;margin:0;font:14.5px/1.6 Inter,"Segoe UI",system-ui,sans-serif}'
    )
    style_block = f'<style>{base_css}</style>'
    if extra_css:
        style_block += f'<style>{extra_css}</style>'
    content = f'<div class="plainMail">{html_lib.escape(body_html)}</div>' if plain_text else body_html
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'{style_block}</head><body>{content}</body></html>'
    )


def decompress_rtf(data):
    """Decompress Outlook PR_RTF_COMPRESSED (MS-OXRTFCP)."""
    if len(data) < 16:
        return b''
    comp_size, raw_size, magic, _crc = unpack_from('<4I', data, 0)
    src = data[16:16 + max(0, comp_size - 12)]
    limit = min(raw_size, MAX_HTML_BYTES)
    if magic == 0x414C454D:  # MELA (uncompressed)
        return src[:limit]
    if magic != 0x75465A4C:  # LZFu
        return b''
    buf = bytearray(4096)
    buf[:len(_RTF_PREBUF)] = _RTF_PREBUF
    write_off = len(_RTF_PREBUF)
    out = bytearray()
    pos = 0
    end = len(src)
    while pos < end and len(out) < limit:
        control = src[pos]
        pos += 1
        for bit in range(8):
            if (control >> bit) & 1:
                if pos + 2 > end:
                    return bytes(out)
                token = (src[pos] << 8) | src[pos + 1]
                pos += 2
                offset = token >> 4
                if offset == write_off:
                    return bytes(out)
                length = (token & 0xF) + 2
                for k in range(length):
                    if len(out) >= limit:
                        return bytes(out)
                    b = buf[(offset + k) & 4095]
                    out.append(b)
                    buf[write_off] = b
                    write_off = (write_off + 1) & 4095
            else:
                if pos >= end:
                    return bytes(out)
                b = src[pos]
                pos += 1
                out.append(b)
                buf[write_off] = b
                write_off = (write_off + 1) & 4095
    return bytes(out)


def rtf_to_html(rtf):
    """Extract HTML encapsulated in Outlook RTF (\\fromhtml1, MS-OXRTFEX)."""
    if not rtf or b'\\fromhtml' not in rtf[:2048]:
        return ''
    cpg_match = re.search(rb'\\ansicpg(\d+)', rtf[:512])
    codec = 'cp1252'
    if cpg_match:
        candidate = 'utf-8' if cpg_match.group(1) == b'65001' else 'cp' + cpg_match.group(1).decode('ascii')
        try:
            codecs.lookup(candidate)
            codec = candidate
        except LookupError:
            pass
    text = rtf.decode('latin-1')
    n = len(text)
    i = 0
    # Each stack frame: [skip, in_htmltag, htmlrtf, uc, at_group_start]
    stack = [[False, False, False, 1, False]]
    out = []
    hex_buf = bytearray()

    def flush_hex():
        if not hex_buf:
            return
        decoded = bytes(hex_buf).decode(codec, 'replace')
        hex_buf.clear()
        frame = stack[-1]
        if not frame[0] and (frame[1] or not frame[2]):
            out.append(decoded if frame[1] else html_lib.escape(decoded, quote=False))

    def emit(s):
        flush_hex()
        frame = stack[-1]
        if not frame[0] and (frame[1] or not frame[2]):
            out.append(s if frame[1] else html_lib.escape(s, quote=False))

    while i < n:
        ch = text[i]
        frame = stack[-1]
        if ch == '{':
            flush_hex()
            stack.append([frame[0], frame[1], frame[2], frame[3], True])
            i += 1
            continue
        if ch == '}':
            flush_hex()
            if len(stack) > 1:
                stack.pop()
            i += 1
            continue
        if ch in '\r\n':
            i += 1
            continue
        if ch == '\\':
            i += 1
            if i >= n:
                break
            c = text[i]
            if c == "'":
                if i + 2 < n:
                    try:
                        hex_buf.append(int(text[i + 1:i + 3], 16))
                        i += 3
                        continue
                    except ValueError:
                        pass
                i += 1
                continue
            flush_hex()
            if c in '\\{}':
                frame[4] = False
                emit(c)
                i += 1
                continue
            if c == '*':
                i += 1
                # Peek ahead to check for {\*\htmltag...}
                if i < n and text[i] == '\\':
                    m = re.match(r'\\([A-Za-z]+)(-?\d+)? ?', text[i:])
                    if m and m.group(1) == 'htmltag':
                        frame[1] = True
                        frame[2] = False
                        frame[4] = False
                        i += len(m.group(0))
                        continue
                frame[0] = True
                frame[4] = False
                continue
            if c == '~':
                frame[4] = False
                emit('\u00a0')
                i += 1
                continue
            if c == '_':
                frame[4] = False
                emit('-')
                i += 1
                continue
            if c == '-':
                frame[4] = False
                emit('\u00ad')
                i += 1
                continue
            if c in '\r\n':
                frame[4] = False
                emit('\n')
                i += 1
                continue
            if c.isalpha():
                start = i
                while i < n and text[i].isalpha():
                    i += 1
                word = text[start:i]
                neg = False
                if i < n and text[i] == '-':
                    neg = True
                    i += 1
                num_start = i
                while i < n and text[i].isdigit():
                    i += 1
                param = int(text[num_start:i]) * (-1 if neg else 1) if i > num_start else None
                if i < n and text[i] == ' ':
                    i += 1
                was_start = frame[4]
                frame[4] = False
                if frame[0]:
                    continue
                if was_start and word in _SKIP_RTF_DESTINATIONS:
                    frame[0] = True
                    continue
                if word == 'htmlrtf':
                    frame[2] = (param != 0)
                elif word == 'uc' and param is not None:
                    frame[3] = max(0, param)
                elif word == 'u' and param is not None:
                    code = param + 65536 if param < 0 else param
                    if 0 <= code <= 0x10FFFF:
                        emit(chr(code))
                    # Skip fallback replacement characters according to \ucN
                    skip = frame[3]
                    while skip > 0 and i < n:
                        if text[i] == '\\' and i + 3 < n and text[i + 1] == "'":
                            i += 4
                        elif text[i] in '{}':
                            break
                        else:
                            i += 1
                        skip -= 1
                elif word in ('par', 'line'):
                    emit('\n')
                elif word == 'tab':
                    emit('\t')
                continue
            frame[4] = False
            i += 1
            continue
        flush_hex()
        frame[4] = False
        if not frame[0] and (frame[1] or not frame[2]):
            # Fast scan plain text run
            start = i
            while i < n and text[i] not in '\\{}\r\n':
                i += 1
            chunk = text[start:i]
            out.append(chunk if frame[1] else html_lib.escape(chunk, quote=False))
        else:
            i += 1
    flush_hex()
    return ''.join(out)


def integers(data):
    result = array('I', data)
    if sys.byteorder == 'big':
        result.byteswap()
    return result


def parse_msg(data):
    """Read properties, HTML body, inline images, and attachments from an Outlook .msg (MS-CFB)."""
    if not data.startswith(bytes.fromhex('d0cf11e0a1b11ae1')) or len(data) < 512:
        raise ValueError('Not an Outlook message')
    shift = unpack_from('<H', data, 30)[0]
    if shift not in (9, 12):
        raise ValueError('Invalid sector size')
    sector_size = 1 << shift
    total = len(data) // sector_size - 1
    end = 0xfffffffe

    def sector(i):
        if i >= total:
            raise ValueError('Truncated message')
        start = (i + 1) * sector_size
        return data[start:start + sector_size]

    count, directory = unpack_from('<II', data, 44)
    mini, n_mini, dif, n_dif = unpack_from('<4I', data, 60)
    if count > total or n_dif > total or n_mini > total:
        raise ValueError('Invalid allocation table')
    ids = integers(data[76:512])
    seen = set()
    for _ in range(n_dif):
        if dif in seen:
            raise ValueError('Circular allocation table')
        seen.add(dif)
        block = integers(sector(dif))
        dif = block.pop()
        ids.extend(block)
    if count > len(ids) or len(set(ids[:count])) != count:
        raise ValueError('Invalid sector list')
    fat = integers(b''.join(sector(i) for i in ids[:count]))

    def chain(i, table, read, size):
        if not size:
            return b''
        visited = set()
        content = bytearray()
        while i != end and len(content) < size:
            if i >= len(table) or i in visited:
                raise ValueError('Invalid sector chain')
            visited.add(i)
            content.extend(read(i))
            i = table[i]
        return bytes(content[:size])

    def stream_info(entry):
        # Version 3 (512-byte sectors) leaves the upper size word undefined.
        return unpack_from('<II' if sector_size == 512 else '<IQ', entry, 116)

    entries = chain(directory, fat, sector, len(data))
    if len(entries) < 128:
        raise ValueError('Missing root entry')
    mini_data = chain(mini, fat, sector, n_mini * sector_size)
    if len(mini_data) != n_mini * sector_size:
        raise ValueError('Truncated mini-FAT')
    small_fat = integers(mini_data)
    root, size = stream_info(entries)
    small = chain(root, fat, sector, size)
    entry_count = len(entries) // 128

    def chunk(i):
        if i * 64 >= len(small):
            raise ValueError('Invalid mini sector')
        return small[i * 64:i * 64 + 64]

    def read_stream(info, limit):
        start_sector, stream_size = info
        table, reader = (small_fat, chunk) if stream_size < 4096 else (fat, sector)
        return chain(start_sector, table, reader, min(stream_size, limit))

    def children_of(child_id):
        stack = [child_id]
        visited = set()
        streams = {}
        storages = {}
        while stack:
            i = stack.pop()
            if i == 0xffffffff:
                continue
            if i in visited or i >= entry_count:
                raise ValueError('Invalid stream directory')
            visited.add(i)
            entry = entries[i * 128:i * 128 + 128]
            stack.extend(unpack_from('<II', entry, 68))
            obj_type = entry[66]
            if obj_type not in (1, 2):
                continue
            length = unpack_from('<H', entry, 64)[0]
            if not 2 <= length <= 64 or length % 2:
                raise ValueError('Invalid directory entry name length')
            name = entry[:length - 2].decode('utf-16-le', 'replace').split('\0', 1)[0].upper()
            if obj_type == 2:
                if name.startswith('__SUBSTG1.0_'):
                    streams[name[12:]] = stream_info(entry)
                elif name == '__PROPERTIES_VERSION1.0':
                    streams[name] = stream_info(entry)
            elif obj_type == 1:
                storages[name] = unpack_from('<I', entry, 76)[0]
        return streams, storages

    def read_codepage(streams, header_size=32):
        info = streams.get('__PROPERTIES_VERSION1.0')
        if not info:
            return None
        raw = read_stream(info, 65536)
        if len(raw) < header_size + 16:
            return None
        for off in range(header_size, len(raw) - 15, 16):
            ptype, pid, _flags, val = unpack_from('<HHIQ', raw, off)
            if ptype == 0x0003 and pid in (0x3FDE, 0x3FFD):
                cp = val & 0xFFFFFFFF
                if cp == 65001:
                    return 'utf-8'
                if cp:
                    return f'cp{cp}'
        return None

    def get_text(streams, tag, limit=512000, default_codec='cp1252'):
        for suffix, codec in [('001F', 'utf-16-le'), ('001E', default_codec), ('0102', 'utf-8')]:
            if tag + suffix in streams:
                raw = read_stream(streams[tag + suffix], limit)
                if suffix == '0102':
                    return decode_bytes(raw, default_codec).strip('\0 \n\r')
                try:
                    codecs.lookup(codec)
                except LookupError:
                    codec = 'cp1252'
                return raw.decode(codec, 'replace').strip('\0 \n\r')
        return ''

    root_child = unpack_from('<I', entries, 76)[0]
    streams, storages = children_of(root_child)
    if not any(k != '__PROPERTIES_VERSION1.0' for k in streams):
        raise ValueError('No Outlook properties found')
    codepage = read_codepage(streams) or 'cp1252'
    subject = get_text(streams, '0037', default_codec=codepage)
    sender = (
        get_text(streams, '0C1A', default_codec=codepage)
        or get_text(streams, '5D01', default_codec=codepage)
        or get_text(streams, '0042', default_codec=codepage)
        or get_text(streams, '0C1F', default_codec=codepage)
    )
    plain_body = get_text(streams, '1000', limit=MAX_HTML_BYTES, default_codec=codepage)

    raw_html = ''
    if '1013001F' in streams:
        raw_html = read_stream(streams['1013001F'], MAX_HTML_BYTES).decode('utf-16-le', 'replace').strip('\0')
    elif '10130102' in streams:
        raw_html = decode_bytes(read_stream(streams['10130102'], MAX_HTML_BYTES), codepage).strip('\0')
    elif '1013001E' in streams:
        raw_html = decode_bytes(read_stream(streams['1013001E'], MAX_HTML_BYTES), codepage).strip('\0')
    elif '10090102' in streams:
        rtf = decompress_rtf(read_stream(streams['10090102'], MAX_HTML_BYTES))
        raw_html = rtf_to_html(rtf)

    inline_images = {}
    candidate_attachments = []
    attach_keys = sorted(k for k in storages if k.startswith('__ATTACH_VERSION1.0_#'))
    for idx, key in enumerate(attach_keys, 1):
        try:
            att_streams, _ = children_of(storages[key])
        except ValueError:
            continue
        if '37010102' not in att_streams:
            continue
        content = read_stream(att_streams['37010102'], MAX_ATTACH_BYTES + 1)
        if not content or len(content) > MAX_ATTACH_BYTES:
            continue
        raw_name = (
            get_text(att_streams, '3707', default_codec=codepage)
            or get_text(att_streams, '3704', default_codec=codepage)
            or get_text(att_streams, '3001', default_codec=codepage)
        )
        mime_tag = get_text(att_streams, '370E', default_codec=codepage).lower()
        if mime_tag in ('application/pkcs7-signature', 'application/x-pkcs7-signature'):
            continue
        cid = _normalize_cid(get_text(att_streams, '3712', default_codec=codepage))
        cloc = get_text(att_streams, '3713', default_codec=codepage).strip().lower()
        if not raw_name:
            ext = mimetypes.guess_extension(mime_tag) or ''
            raw_name = f'attachment-{idx}{ext}'
        filename = safe_filename(raw_name, f'attachment-{idx}')
        img_type = image_mime(content)
        if img_type:
            if cid:
                inline_images[cid] = (img_type, content)
            if cloc:
                inline_images[cloc] = (img_type, content)
        candidate_attachments.append((filename, content, cid, cloc))

    rendered_html = ''
    used_cids = set()
    if raw_html.strip():
        rendered_html, used_cids = sanitize_email_html(raw_html, inline_images)

    attachments = [
        (filename, content)
        for filename, content, cid, cloc in candidate_attachments
        if not ((cid and cid in used_cids) or (cloc and cloc in used_cids))
    ]
    body = plain_body or (plain(raw_html) if raw_html.strip() else '')
    return subject, sender, body, rendered_html, attachments


def _part_text(part):
    try:
        content = part.get_content()
        return content if isinstance(content, str) else decode_bytes(content)
    except (LookupError, UnicodeError, KeyError, TypeError):
        payload = part.get_payload(decode=True) or b''
        return decode_bytes(payload, part.get_content_charset())


def parse_eml(data):
    """Read headers, HTML/plain bodies, inline images, and attachments from an .eml."""
    message = BytesParser(policy=policy.default).parsebytes(data)
    if not any(k in message for k in ('Subject', 'From', 'Date', 'To')):
        raise ValueError('Missing message headers')
    subject = str(message.get('Subject', ''))
    sender = str(message.get('From', ''))

    plain_part = message.get_body(preferencelist=('plain',))
    html_part = message.get_body(preferencelist=('html',))
    body_ids = {id(p) for p in (plain_part, html_part) if p is not None}

    plain_body = _part_text(plain_part) if plain_part is not None else ''
    raw_html = _part_text(html_part) if html_part is not None else ''

    inline_images = {}
    candidate_attachments = []
    unnamed_index = 0

    def walk_parts(part):
        nonlocal unnamed_index
        ctype = part.get_content_type().lower()
        disposition = (part.get_content_disposition() or '').lower()
        if ctype == 'message/rfc822':
            # Treat attached emails as a single .eml file instead of descending into them.
            sub_payload = part.get_payload()
            if isinstance(sub_payload, list) and sub_payload:
                raw_bytes = sub_payload[0].as_bytes()
                sub_subject = str(sub_payload[0].get('Subject', '')).strip()
            elif hasattr(sub_payload, 'as_bytes'):
                raw_bytes = sub_payload.as_bytes()
                sub_subject = str(sub_payload.get('Subject', '')).strip()
            else:
                raw_bytes = part.get_payload(decode=True) or b''
                sub_subject = ''
            if raw_bytes and len(raw_bytes) <= MAX_ATTACH_BYTES:
                unnamed_index += 1
                raw_name = part.get_filename() or (f'{sub_subject}.eml' if sub_subject else f'attached-message-{unnamed_index}.eml')
                if not raw_name.lower().endswith('.eml'):
                    raw_name += '.eml'
                candidate_attachments.append((safe_filename(raw_name, f'attached-message-{unnamed_index}.eml'), raw_bytes, '', ''))
            return
        if part.is_multipart():
            for child in part.iter_parts():
                walk_parts(child)
            return
        if id(part) in body_ids:
            return
        if ctype in ('application/pkcs7-signature', 'application/x-pkcs7-signature'):
            return
        raw_bytes = part.get_payload(decode=True)
        if not raw_bytes or len(raw_bytes) > MAX_ATTACH_BYTES:
            return
        cid = _normalize_cid(part.get('Content-ID'))
        cloc = (part.get('Content-Location') or '').strip().lower()
        img_type = image_mime(raw_bytes)
        if img_type:
            if cid:
                inline_images[cid] = (img_type, raw_bytes)
            if cloc:
                inline_images[cloc] = (img_type, raw_bytes)
        raw_name = part.get_filename()
        is_body_alt = ctype in ('text/plain', 'text/html') and disposition != 'attachment' and not raw_name
        if is_body_alt:
            return
        if disposition == 'attachment' or raw_name or ctype not in ('text/plain', 'text/html'):
            if not raw_name:
                unnamed_index += 1
                ext = mimetypes.guess_extension(ctype) or ''
                raw_name = f'attachment-{unnamed_index}{ext}'
            filename = safe_filename(raw_name, f'attachment-{unnamed_index or 1}')
            candidate_attachments.append((filename, raw_bytes, cid, cloc))

    walk_parts(message)

    rendered_html = ''
    used_cids = set()
    if raw_html.strip():
        rendered_html, used_cids = sanitize_email_html(raw_html, inline_images)

    attachments = [
        (filename, content)
        for filename, content, cid, cloc in candidate_attachments
        if not ((cid and cid in used_cids) or (cloc and cloc in used_cids))
    ]
    body = plain_body if plain_body.strip() else (plain(raw_html) if raw_html.strip() else '')
    return subject, sender, body, rendered_html, attachments


def render_mail_html(data, extension):
    """Build a sanitized standalone HTML page for rendering a stored .msg or .eml message."""
    if extension == 'msg':
        _subject, _sender, body, rendered_html, _attachments = parse_msg(data)
    else:
        _subject, _sender, body, rendered_html, _attachments = parse_eml(data)
    if rendered_html:
        return rendered_html
    return wrap_email_document(body or 'No readable text preview. Download the original message to view it.', plain_text=True)


def preview(data, extension):
    if extension == 'msg':
        subject, sender, body, rendered_html, attachments = parse_msg(data)
    else:
        subject, sender, body, rendered_html, attachments = parse_eml(data)
    if not sender.strip().strip('"').strip():
        sender = ''
    return dict(
        title=subject.strip()[:500] or '(No subject)',
        sender=sender.strip()[:500] or 'Unknown sender',
        body=body[:50000].strip(),
        ext=extension,
        hasHtml=bool(rendered_html),
        _attachments=attachments,
    )
