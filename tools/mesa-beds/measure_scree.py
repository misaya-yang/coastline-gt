"""Bake three material response fields from The Castle (NPS, public domain)."""
from pathlib import Path
from urllib.request import urlopen
import argparse, hashlib, json
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from build import OUTPUT, NPS, linear_rgb, LUMA

NAME = '7ADDAC79-0CC2-491C-0479FF9E985F2D5C.jpg'
# Four corners in the original 4032x2268 frame, following the dip of the beds.
SAMPLES = {
    'talus': [(1254,798),(1929,994),(2001,1317),(1191,1071)],
    'ledge': [(1944,24),(3339,244),(3330,468),(1950,149)],
    'mudstone': [(918,1497),(1941,1881),(1917,2142),(966,1761)]
}

def residual(photo, quad):
    a,b,c,d = np.asarray(quad,dtype=np.float32)
    v,u = np.mgrid[0:1:256j,0:1:768j].astype(np.float32)[...,None]
    xy = (1-v)*((1-u)*a+u*b)+v*((1-u)*d+u*c)
    level = map_coordinates(photo, xy[:,:,::-1].transpose(2,0,1), order=1)
    # Zero the broad illumination field. Store one signed channel for each
    # lithology, no photographed RGB values or absolute light direction.
    band = level-gaussian_filter(level, (13,23))
    return np.tanh(.38*band/max(.04, float(np.std(band))))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache',type=Path,required=True)
    cache=parser.parse_args().cache
    cache.mkdir(parents=True,exist_ok=True)
    path=cache/NAME
    if not path.exists():
        with urlopen(NPS+NAME, timeout=45) as resp:
            path.write_bytes(resp.read())
    raw=Image.open(path).convert('RGB')
    assert raw.size==(4032,2268)
    image=np.log(np.maximum(linear_rgb(raw)@LUMA,.004))
    response=np.stack([residual(image,q) for q in SAMPLES.values()],axis=2)
    name='castle-relief.jpg'
    Image.fromarray(np.rint(128+127*response).astype('uint8')).save(OUTPUT/name,quality=94,subsampling=0)
    data={'file':name,'sha256':hashlib.sha256((OUTPUT/name).read_bytes()).hexdigest(),
          'page':'https://www.nps.gov/places/the-castle.htm','source':NPS+NAME,
          'sourceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),
          'author':'National Park Service','license':'Public domain',
          'responseChannelQuads':SAMPLES}
    (OUTPUT/'castle-relief.json').write_text(json.dumps(data,indent=2)+'\n')
    print(name,(OUTPUT/name).stat().st_size,data['sha256'])

if __name__=='__main__':
    main()
