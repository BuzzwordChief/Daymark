"""Public resources shared by the source server and the zipapp builder."""
from functools import cache
from pathlib import Path

# Only these files are served or packaged. Keep dependency archives out.
APP_FILES = (
    'index.html', 'style.css', 'mark.svg', 'app.js', 'hill.js',
    'motion.js', 'navigation.js', 'writing.js', 'references.js', 'checkins.js',
    'checklist.js', 'theme.css', 'home.js', 'home.css', 'controls.js', 'editors.js', 'menus.js', 'day.js',
    'pins.js', 'pins.css', 'checkins.css', 'document.css', 'document.js', 'clips.js',
)
DEPENDENCIES = {
    'inter': ('inter.woff2', 'Inter-LICENSE.txt'),
    'trix': ('trix.js', 'trix.css', 'Trix-LICENSE.txt'),
}
TYPES = {
    '.css': 'text/css',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.woff2': 'font/woff2',
}


def sources(root):
    files = {name: root / 'app' / 'static' / name for name in APP_FILES}
    for folder, names in DEPENDENCIES.items():
        for name in names:
            files[name] = root / 'deps' / folder / name
    return files


_public = sources(Path(__file__).resolve().parents[1])
CONTENT_TYPES = {name: TYPES[path.suffix] for name, path in _public.items()}


@cache
def asset(name):
    if hasattr(__loader__, 'archive'):
        return __loader__.get_data('static/' + name)
    return _public[name].read_bytes()
