"""Read the public 3DEP window from the original TIFF or local range cache."""
import argparse
from hashlib import sha256
from io import BytesIO
from pathlib import Path

import numpy as np
import tifffile

WINDOW='930c1bf19ef055b9f2afe9fe3af5a52b348fe599cf979c885fb7384e91cb0cae'


def skagit_window(source):
    cached=source.is_dir()
    path=BytesIO((source/'header.tif').read_bytes()) if cached else source
    with tifffile.TiffFile(path) as tif:
        page=tif.pages[0]
        if page.shape!=(10812,10812) or page.tilewidth!=512 or page.tilelength!=512:
            raise ValueError('Expected USGS 1/3 arc-second tile N49W122')
        def tile(i,j):
            k=j*22+i
            if cached:
                raw=(source/f'{k}.bin').read_bytes()
            else:
                tif.filehandle.seek(page.dataoffsets[k])
                raw=tif.filehandle.read(page.databytecounts[k])
            return page.decode(raw,k)[0].reshape(512,512)
        elevation=np.block([[tile(i,j) for i in range(10,15)] for j in range(8,13)])
    elevation=elevation.astype('<f4')
    if sha256(elevation.tobytes()).hexdigest()!=WINDOW:
        raise ValueError('Survey source changed. Check the CRS, registration and vertical units.')
    return elevation


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('target',type=Path)
    args=parser.parse_args()
    np.save(args.target,skagit_window(args.source),allow_pickle=False)
