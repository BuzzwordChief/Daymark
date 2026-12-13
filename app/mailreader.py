"""Small, read-only message previewer. Keep the original file for fidelity."""
from array import array
from email import policy
from email.parser import BytesParser
from html.parser import HTMLParser
from struct import unpack_from
import sys


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = False
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ('style', 'script', 'head'):
            self.hidden = True
        if tag in ('br', 'p', 'div', 'li', 'tr'):
            self.parts.append('\n')

    def handle_endtag(self, tag):
        if tag in ('style', 'script', 'head'):
            self.hidden = False

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def plain(html):
    parser = PlainText()
    parser.feed(html)
    return '\n'.join(line.strip() for line in ''.join(parser.parts).splitlines() if line.strip())


def integers(data):
    result = array('I', data)
    if sys.byteorder == 'big':
        result.byteswap()
    return result


def msg_properties(data):
    """Read selected root streams in a Microsoft Compound File (MS-CFB)."""
    if not data.startswith(bytes.fromhex('d0cf11e0a1b11ae1')) or len(data) < 512:
        raise ValueError('Not an Outlook message')
    sector_size = 1 << unpack_from('<H', data, 30)[0]
    if sector_size not in (512, 4096):
        raise ValueError('Invalid sector size')
    total = len(data) // sector_size - 1
    end = 0xfffffffe

    def sector(i):
        if i >= total:
            raise ValueError('Truncated message')
        start = (i + 1) * sector_size
        return data[start:start + sector_size]

    count, directory = unpack_from('<II', data, 44)
    mini, _, dif, n_dif = unpack_from('<4I', data, 60)
    if count > total or n_dif > total:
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

    entries = chain(directory, fat, sector, len(data))
    small_fat = integers(chain(mini, fat, sector, len(data))) if mini != end else []
    root, size = unpack_from('<IQ', entries, 116)
    small = chain(root, fat, sector, size)

    def chunk(i):
        if i * 64 >= len(small):
            raise ValueError('Invalid mini sector')
        return small[i * 64:i * 64 + 64]

    stack = [unpack_from('<I', entries, 76)[0]]
    visited = set()
    streams = {}
    while stack:
        i = stack.pop()
        if i == 0xffffffff:
            continue
        if i in visited or i >= len(entries) // 128:
            raise ValueError('Invalid stream directory')
        visited.add(i)
        entry = entries[i * 128:i * 128 + 128]
        stack.extend(unpack_from('<II', entry, 68))
        name = entry[:64].decode('utf-16-le', 'replace').rstrip('\0').upper()
        if entry[66] == 2 and name.startswith('__SUBSTG1.0_'):
            streams[name[12:]] = unpack_from('<IQ', entry, 116)

    def get(tag):
        for suffix, codec in [('001F', 'utf-16-le'), ('001E', 'cp1252'), ('0102', 'utf-8')]:
            if tag + suffix in streams:
                i, size = streams[tag + suffix]
                table, read = (small_fat, chunk) if size < 4096 else (fat, sector)
                value = chain(i, table, read, min(size, 512000))
                return value.decode(codec, 'replace').strip('\0 \n\r')
        return ''

    if not streams:
        raise ValueError('No Outlook properties found')
    return get('0037'), get('0C1A') or get('5D01') or get('0042'), get('1000') or plain(get('1013'))


def preview(data, extension):
    if extension == 'msg':
        subject, sender, body = msg_properties(data)
    else:
        message = BytesParser(policy=policy.default).parsebytes(data)
        if not any(k in message for k in ('Subject', 'From', 'Date', 'To')):
            raise ValueError('Missing message headers')
        subject = str(message.get('Subject', ''))
        sender = str(message.get('From', ''))
        part = message.get_body(preferencelist=('plain', 'html'))
        body = ''
        if part:
            body = part.get_content()
            if part.get_content_type() == 'text/html':
                body = plain(body)
    return dict(title=subject[:500] or '(No subject)', sender=sender[:500] or 'Unknown sender',
                body=body[:50000].strip(), ext=extension)
