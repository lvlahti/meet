"""Render a temporary presentation without network access or portal credentials."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, time, re

def run(*args):
    subprocess.run(args, timeout=55, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def convert(src):
    folder = src.parent
    with TemporaryDirectory() as tmp:
        pdf = src
        if src.suffix != '.pdf':
            run('libreoffice','-env:UserInstallation=file://'+tmp+'/profile','--headless','--norestore',
                '--convert-to','pdf','--outdir',tmp,str(src))
            pdf = Path(tmp)/'source.pdf'
        run('pdftoppm','-jpeg','-scale-to','1680','-f','1','-l','201',str(pdf),tmp+'/slide')
        pages = sorted(Path(tmp).glob('slide-*.jpg'),key=lambda p:int(p.stem.split('-')[1]))
        if not 1 <= len(pages) <= 200:
            raise ValueError()
        for i, page in enumerate(pages,1):
            (folder/f'page-{i}.jpg').write_bytes(page.read_bytes())
        src.unlink()
        (folder/'count').write_text(str(len(pages)))
        (folder/'count').rename(folder/'done')

while True:
    for src in Path('/exchange').glob('*/source.*'):
        if not re.fullmatch('[0-9a-f]{48}',src.parent.name) or (src.parent/'error').exists():
            continue
        try:
            convert(src)
        except Exception:
            try:
                (src.parent/'error').touch()
            except OSError:
                pass
    time.sleep(.5)
