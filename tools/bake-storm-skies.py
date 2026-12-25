"""Convert the four CC0 2K Radiance hemispheres used in regional showers.
Read the original .hdr files from a local source directory. Asset hashes,
authors and download URLs are pinned in tools/asset-sources.json."""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {
    # route: source, first usable elevation in degrees, median radiance
    'ginestre': ('quarry_cloudy', 17., .245),
    'bayin': ('farmland_overcast', 9., .258),
    'alpine': ('overcast_soil_puresky', 0., .314),
    'city': ('snow_field_2_puresky', 0., .239)
}


def bake(path, edge, target, dest):
    raw = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if raw is None or raw.shape != (1024, 2048, 3):
        raise ValueError(f'Expected a complete 2K Radiance panorama at {path}')
    # Exclude every ground feature. Fit only the sky above the highest
    # captured ridge to the visible 90 degrees. Longitude is unmodified.
    rows = round(512*(1.-edge/90.))
    sky = cv2.resize(raw[:rows, :, ::-1], (2048, 512), interpolation=cv2.INTER_LINEAR)
    luma = sky @ np.array([.2126, .7152, .0722], dtype='f')
    meter = float(np.median(luma[250:491]))
    if not np.isfinite(meter) or meter <= 0:
        raise ValueError('Missing sky radiance')
    radiance = sky*(target/meter)
    encoded = np.rint(np.log2(1+5*radiance)*(255./7.6)).clip(0, 255).astype('uint8')
    Image.fromarray(encoded).save(dest, format='WebP', quality=100, method=6)
    print(dest.name, dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('originals', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'assets/lighting/sky')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    records = json.loads((ROOT/'tools/asset-sources.json').read_text())['assets']
    for region, (name, crop, target) in PROFILES.items():
        path = args.originals/(name+'.hdr')
        asset = next(item for item in records if item['id'] == name)
        if hashlib.sha256(path.read_bytes()).hexdigest() != asset['sources'][0]['sha256']:
            raise ValueError('Source does not match the published capture '+name)
        bake(path, crop, target, args.out/(region+'-rain.sky.webp'))
