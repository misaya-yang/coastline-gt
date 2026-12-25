#!/usr/bin/env python3
"""Extract diffuse-only approximations from the two NPS Grand Wash photos."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


OUTPUT = Path(__file__).resolve().parents[2] / 'assets/terrain/mesa-beds'
NPS = 'https://www.nps.gov/common/uploads/cropped_image/primary/'
FACES = [
    ('wingate', 'F42C9966-CB92-7FCF-DE4E168E69CDEE5B.jpg', (64, 744, 3736, 1656), (2048, 908), (.31, .67, .92), .205),
    ('tafoni', '2DBB97F5-BEF3-1E9E-4ACA88BA1B89BF5A.jpg', (1392, 900, 2720, 1340), (2048, 1008), (.14, .27, .76), .185),
]
LUMA = np.array([.2126, .7152, .0722], dtype=np.float32)


def linear_rgb(image):
    rgb = np.asarray(image, dtype=np.float32) / 255
    return np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055)**2.4)


def srgb_image(rgb):
    rgb = np.clip(rgb, 0, 1)
    encoded = np.where(rgb <= .0031308, 12.92 * rgb, 1.055 * rgb**(1/2.4) - .055)
    return Image.fromarray(np.rint(255 * encoded).astype('uint8'))


def recover_diffuse(original, strengths, exposure):
    rgb = linear_rgb(original)
    luma = np.maximum(rgb @ LUMA, .003)
    log = np.log(luma)
    support = gaussian_filter(log, 10)
    # Broad luminance is largely lighting. Mid-band contrast includes relief;
    # the finer residual preserves breaks, grain and narrow mineral streaks.
    field = gaussian_filter(support, (53, 73))
    broad, mids, fine = strengths
    detail = .74 * np.tanh((log - support) / .74)
    reflected = np.exp(broad*(field - np.median(field)) + mids*(support - field) + fine*detail)
    reflected *= exposure / reflected.mean()
    colour = rgb / luma[..., None]
    result = colour * reflected[..., None]
    result /= np.maximum(1, result.max(axis=2, keepdims=True))
    stats = {
        'sourceLowFrequencyLogLumaStd': float(field.std()),
        'diffuseLowFrequencyLogLumaStd': float(gaussian_filter(np.log(result @ LUMA), (53, 73)).std()),
    }
    return result, stats


def box_mipmap(linear, size):
    channels = [np.asarray(Image.fromarray(linear[..., c]).resize(size, Image.Resampling.BOX)) for c in range(3)]
    return srgb_image(np.stack(channels, axis=-1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    receipts = []
    for key, remote, crop, size, strengths, exposure in FACES:
        source_file = args.cache / remote
        if not source_file.exists():
            with urlopen(NPS + remote, timeout=35) as response:
                source_file.write_bytes(response.read())
        x, y, w, h = crop
        source = Image.open(source_file).convert('RGB').crop((x, y, x+w, y+h)).resize(size, Image.Resampling.LANCZOS)
        diffuse, process = recover_diffuse(source, strengths, exposure)
        outputs = []
        for tag, image in [('', srgb_image(diffuse)), ('-lo', box_mipmap(diffuse, (size[0]//2, size[1]//2)))]:
            name = f'grand-wash-{key}{tag}.webp'
            path = OUTPUT / name
            image.save(path, format='WEBP', quality=90, method=5)
            decoded = linear_rgb(Image.open(path).convert('RGB'))
            outputs.append({'filename':name, 'size':image.size, 'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
                            'linearMean':decoded.mean(axis=(0,1), dtype=np.float64).tolist(), 'linearLuma':float((decoded @ LUMA).mean())})
        receipts.append({'name':key, 'source':NPS+remote, 'sourceSha256':hashlib.sha256(source_file.read_bytes()).hexdigest(),
                         'cropXywh':crop, 'logLumaWeights':strengths, 'targetExposure':exposure, 'process':process, 'outputs':outputs})
        print(key, process, *[(o['filename'],o['linearLuma']) for o in outputs], flush=True)
    (OUTPUT/'sources.json').write_text(json.dumps(receipts, indent=2)+'\n')


if __name__ == '__main__':
    main()
