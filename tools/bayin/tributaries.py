"""Sculpt short, connected dry tributaries from the already checked-in DEM.

No remote sources: NASA/SRTM and Copernicus attribution in the terrain notes.
Run with the project root as cwd. The signed residual uses 12.5 cm per sample.
"""
import argparse
import gzip
from pathlib import Path
import struct

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates


def smooth(a, b, x):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def bake(field):
    # The 4 m lattice is deliberately much finer than the distance mesh.
    # Split weathering into shallow fingers and larger ribs which survive
    # both sampling tiers, without changing the datum of the main drainage.
    z, x = np.indices(field.shape, dtype=np.float32)
    relief = gaussian_filter(field, .72)
    gz, gx = np.gradient(gaussian_filter(field, 2.4))
    steep = np.hypot(gz, gx)/4.
    shoulder = smooth(.076, .52, steep)*smooth(37., 103., relief)
    hollow = gaussian_filter(field, 5.6) - relief
    upland = smooth(34., 86., relief)
    # A second high-pass band is taken from steep catchments of the same
    # survey, rotated and re-scaled. Transport streaks follow the receiving
    # slope, never the image axes or the camera.
    def small(rx, rz, a, b):
        return map_coordinates(field, [rz*x+rx*z+b, rx*x-rz*z+a],
                               order=1, mode='reflect')
    clasts = small(2.43, 1.19, 121, -194)
    ridges = small(-1.23, 1.71, -218, 371)
    micro = np.tanh((clasts-gaussian_filter(clasts, 1.37))/5.0)
    scar = np.tanh((ridges-gaussian_filter(ridges, 3.11))/9.0)
    advance = .93/np.maximum(.24, np.hypot(gz,gx))
    receivers = [z + gz*advance, x + gx*advance]
    grains = micro
    for _ in range(5):
        grains = .33*micro+.67*map_coordinates(grains,receivers,order=1,mode='nearest')
    rills = smooth(.11,.78,-grains) * smooth(-3.5,3.,hollow-.92*scar)
    loose = shoulder*(4.7*rills+1.61*smooth(.16, .74, -scar))
    fan = np.zeros_like(loose)
    bed = loose
    for _ in range(5):
        bed = .81*map_coordinates(bed, receivers,order=1,mode='nearest')
        fan += bed
    # Scale the real survey's short-wave crests while incising narrow gullies.
    # Taper the valley grade out entirely near wet benches.
    edges = np.minimum.reduce([x,z,field.shape[0]-1-x,field.shape[1]-1-z])
    head = np.tanh((relief-gaussian_filter(field,3.3))/5.)
    wall = np.tanh((relief-gaussian_filter(field,8.7))/15.)
    abrasion = (4.8*head+3.8*wall+3.6*scar+2.9*grains)*(.34*upland+.66*shoulder)
    apron = (1.-smooth(.14,.58,steep))*.28*fan
    return smooth(0.,12.,edges)*upland*np.clip(abrasion+apron-loose,-13.,11.5)


if __name__ == '__main__':
    source = Path('assets/terrain/bayin')
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output', type=Path, default=source/'tributaries.bin.gz')
    args = p.parse_args()
    raw = gzip.decompress((source/'tianshan-field.bin.gz').read_bytes())
    assert struct.unpack_from('<4sHh',raw)==(b'BYN1',1021,2040)
    arr = np.frombuffer(raw,'<i2',1021**2,8).reshape(1021,1021)
    heights = np.cumsum(arr,axis=1,dtype=np.float32)/8.
    delta = np.rint(8.*bake(heights)).astype('i1')
    args.output.write_bytes(gzip.compress(delta.tobytes(),mtime=0))
