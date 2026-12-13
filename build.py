"""Build the offline Daymark zipapp with the Python standard library."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from app.assets import sources

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'dist' / 'Daymark.pyz'


def build():
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, 'w', compression=ZIP_DEFLATED) as archive:
        for path in sorted((ROOT / 'app').glob('*.py')):
            archive.write(path, path.name)
        for name, path in sources(ROOT).items():
            archive.write(path, 'static/' + name)
    print(OUTPUT)


if __name__ == '__main__':
    build()
