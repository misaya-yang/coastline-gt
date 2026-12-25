"""Download the specified source files to a local cache and verify their pinned SHA-256."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen
import hashlib,json,sys

project=Path(__file__).resolve().parents[2]
cache=Path(sys.argv[1])
sources=json.loads((project/'assets/terrain/mesa-flora/SOURCES.json').read_text())
def acquire(job):
    path,url,sha=job
    if path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest()==sha:
        return
    with urlopen(url,timeout=35) as response:
        raw=response.read()
    if hashlib.sha256(raw).hexdigest()!=sha:
        raise ValueError(f'Source differs from the reviewed file {path}')
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(raw)
jobs=[]
for item in sources.values():
    name=item['asset'].rsplit('/',1)[1]
    jobs.extend((cache/name/f,p['url'],p['sha256']) for f,p in item['upstream'].items())
with ThreadPoolExecutor(max_workers=7) as pool:
    for result in pool.map(acquire,jobs): pass
