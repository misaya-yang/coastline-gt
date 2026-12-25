"""Co-register bare-earth Fruita points with the Blender study grid."""
import argparse
from pathlib import Path
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--points', required=True, type=Path)
p.add_argument('--output', required=True, type=Path)
a = p.parse_args()
raw = np.frombuffer(subprocess.check_output(['node', str(Path(__file__).with_name('upper-support.mjs'))]), dtype='<f4')
x0, z0, w, h = map(int, raw[:4])
grid = raw[4:].reshape(h, w, 3)
cloud = np.load(a.points, mmap_mode='r')
mask = (cloud[:, 3] == 2) & (cloud[:, 0] > x0 - 4) & (cloud[:, 0] < x0 + w + 4) & (cloud[:, 1] > z0 - 4) & (cloud[:, 1] < z0 + h + 4)
points = np.asarray(cloud[mask, :3])
xx, zz = np.meshgrid(x0 + np.arange(w), z0 + np.arange(h))
dst, ids = cKDTree(points[:, :2]).query(np.stack((xx, zz), axis=-1), k=7, workers=4)
residuals = points[ids, 2] - 1646.0 - grid[..., 2, None]
weights = np.maximum(0., 1.-dst/2.7)/(dst * dst+.36)
weights *= np.abs(residuals)<8
ept = np.sum(weights*residuals, axis=-1)/np.maximum(.01, weights.sum(axis=-1))
ept = np.clip(ept, -3.6, 3.6)
ept -= .52*gaussian_filter(ept, 5.2)
np.savez_compressed(a.output, origin=(x0,z0), ground=grid[...,0], clearance=grid[...,1], elevation=grid[...,2], relief=ept, points=points[::5])
print(f'{len(points):,} class-2 LiDAR records in the Blender support study')
