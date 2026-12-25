"""Import the two CC0 sediment scans used by the northern Red Mesa cut."""
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / 'assets/terrain/desert-survey/north-beds'
SPECIMENS = {'talus': 'rock_ground', 'sand': 'sandy_gravel_02'}
CHANNELS = {'albedo': ('Diffuse', 'jpg'), 'normal': ('nor_gl', 'png'), 'arm': ('arm', 'png')}


def response(url):
    return subprocess.check_output(['curl', '--silent', '--show-error', '--location', '--fail', '--max-time', '25', url])


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = {'license': 'CC0 1.0', 'specimens': {}}
    with TemporaryDirectory(prefix='red-mesa-polyhaven-') as path:
        source_dir = Path(path)
        sources = {}
        for prefix, asset in SPECIMENS.items():
            metadata = json.loads(response('https://api.polyhaven.com/info/'+asset))
            files = json.loads(response('https://api.polyhaven.com/files/'+asset))
            row = {'asset': asset, 'page': 'https://polyhaven.com/a/'+asset,
                   'authors': metadata['authors'], 'sizeMm': metadata['dimensions'], 'maps': {}}
            for target, (channel, suffix) in CHANNELS.items():
                url = files[channel]['1k'][suffix]['url']
                raw = response(url)
                path = source_dir/f'{asset}-{target}.{suffix}'
                path.write_bytes(raw)
                sources[prefix,target]=Image.open(path).convert('RGB')
                row['maps'][target] = {'url': url, 'sourceSha256': hashlib.sha256(raw).hexdigest()}
            manifest['specimens'][prefix] = row
        manifest['atlases']={}
        for side,gutter,suffix in ((768,8,''),(384,4,'-low')):
            tile=side+2*gutter
            atlas=Image.new('RGBA',(tile*2,tile*2))
            for n,specimen in enumerate(('sand','talus')):
                channels={key:np.asarray(sources[specimen,key].resize((side,side),Image.Resampling.LANCZOS))
                          for key in CHANNELS}
                albedo=np.dstack((channels['albedo'],np.full((side,side),255,dtype=np.uint8)))
                data=np.dstack((channels['normal'][...,:2],channels['arm'][...,1],channels['arm'][...,0]))
                for y,quad in enumerate((albedo,data)):
                    padded=np.pad(quad,((gutter,gutter),(gutter,gutter),(0,0)),mode='wrap')
                    atlas.paste(Image.fromarray(padded),(n*tile,y*tile))
            png=source_dir/f'sediment{suffix}.png'
            atlas.save(png)
            webp=OUTPUT/f'sediment{suffix}.webp'
            subprocess.run(['cwebp','-quiet','-m','6','-q','91','-sharp_yuv','-exact',str(png),'-o',str(webp)],check=True)
            manifest['atlases'][webp.name]={'size':tile*2,'gutter':gutter,'sha256':hashlib.sha256(webp.read_bytes()).hexdigest()}
    (OUTPUT/'sources.json').write_text(json.dumps(manifest,indent=2)+'\n')


if __name__ == '__main__':
    main()
