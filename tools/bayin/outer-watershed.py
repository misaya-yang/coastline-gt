"""Resample the 1-arcsecond Tian Shan observations in projected game coordinates.

Use the original Skadi .hgt.gz files, not rendered relief or satellite colour.
See assets/terrain/bayin/README.md for credit and offline regeneration.
"""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter1d

from bake import projected, ROTATION, SCALE

N, ROWS = 2304, 64
NEAR, FAR = 15_800, 82_600
SITE = Path(__file__).resolve().parents[2] / "assets/terrain/bayin"
TAU = 2*np.pi
# The azimuth wraps in both the terrain and the slope atlas.
BOUNDARY = ('nearest', 'wrap')


def srtm(cache, n=8192, rows=1024):
    """Use log radius so a DEM texel covers a similar angle at each depth."""
    tiles = {}
    result = np.full((rows+1,n),np.nan,dtype='f4')
    a = np.arange(n)[None, :]*TAU/n
    distance = np.geomspace(NEAR,FAR,rows+1)[:,None]/SCALE
    # Read only the six 1-degree HGTs touched by this extent. Each tile's
    # northern/western edge is a sample, hence no half-pixel offset.
    for start in range(0,rows+1,96):
        r = distance[start:start+96]
        lat, lon = projected(r*np.sin(a), r*np.cos(a))
        ilat, ilon = np.floor(lat).astype(int), np.floor(lon).astype(int)
        block = result[start:start+96]
        for la in (42,43):
            for lo in (83,84,85):
                mask = (ilat==la)&(ilon==lo)
                if not mask.any():
                    continue
                name = f'N{la:02}E{lo:03}.hgt.gz'
                if name not in tiles:
                    raw = (cache/name).read_bytes()
                    tiles[name] = (
                        dict(url=f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/N{la}/{name}',
                             sha256=hashlib.sha256(raw).hexdigest()),
                        np.frombuffer(gzip.decompress(raw),dtype='>i2').reshape(3601,3601))
                y, x = 3600*(la+1-lat[mask]), 3600*(lon[mask]-lo)
                block[mask] = map_coordinates(tiles[name][1],[y,x],order=1,output='f4')
    if not np.isfinite(result).all() or result.min()<300 or result.max()>6000:
        raise ValueError('Incomplete Tian Shan SRTM footprint')
    return result, {k:v[0] for k,v in sorted(tiles.items())}


def crest_field(terrain):
    """Resolve intersecting ridges before compression into sparse radial cells."""
    rows = terrain.shape[0]-1
    # Save the skyline through each radial interval, but keep the hollows
    # between successive ridges. Filtering over azimuth here would remove
    # the sharp projection of a spur between two glacial basins.
    stride = rows//ROWS
    upper = maximum_filter1d(terrain,stride+1,axis=0,mode='nearest')
    grade = gaussian_filter(terrain,(stride*.34,.82),mode=BOUNDARY)
    ridge = .73*upper+.27*grade
    x = np.arange(N)*terrain.shape[1]/N
    field = map_coordinates(ridge[::stride], np.meshgrid(np.arange(ROWS+1),x,indexing='ij'), order=1)
    # Suppress single-sample peaks but keep the asymmetry of the section.
    field = gaussian_filter(field,(.22,.51),mode=BOUNDARY)
    return np.rint((field-2385)/2).astype('i4')


def surface(terrain):
    """Derive slope, snow-holding capacity and aspect at native output scale."""
    rows,n=terrain.shape
    a=np.arange(n,dtype='f4')[None,:]*(TAU/n)
    r=np.geomspace(NEAR,FAR,rows,dtype='f4')[:,None]
    base=gaussian_filter(terrain,.58,mode=BOUNDARY)
    # Convert the two polar derivatives to cartesian components *before*
    # depth compression. Both x and z have positive orientation in game.
    radial=np.gradient(base,axis=0)/np.gradient(r,axis=0)
    around=(np.roll(base,-1,axis=1)-np.roll(base,1,axis=1))/(r*(2*TAU/n))
    nx=-np.sin(a)*radial-np.cos(a)*around
    nz=-np.cos(a)*radial+np.sin(a)*around
    grade=np.hypot(nx,nz)
    # Use the actual rotation of the surveyed footprint to distinguish
    # cool northern cirques from the opposite sun-exposed slopes. Snow
    # survives lower in concave chutes, and sheds from steep headwalls.
    north=nx*np.sin(ROTATION)+nz*np.cos(ROTATION)
    folds=gaussian_filter(base,3.8,mode=BOUNDARY)-base
    trough=gaussian_filter(base,10.,mode=BOUNDARY)-base
    reservoir=base+522.*north+3.40*folds+1.57*trough-790.*np.maximum(0.,grade-.25)
    snow=np.clip(.5+(reservoir-3530.)/312.,0.,1.)*(1.-.93*np.clip((grade-.49)*1.92,0.,1.))
    norm=1./np.sqrt(.24+grade**2)
    # The last channel stores terrain openness, independent of the sun.
    # Work in angular units so the near and far surveys have similar
    # response to a ravine of the same apparent width.
    ledge=(base-gaussian_filter(base,1.9,mode=BOUNDARY))
    openness=np.tanh((1.7*ledge-.55*folds-.14*trough)/(r*.00043+.83))
    surface=np.stack([nx*norm,nz*norm,2.*snow-1.,openness],axis=-1)
    # A horizontal-only UV projection collapses the headwalls. Unfold
    # the steep faces along their rise as well as their radial pitch.
    # Find the first exposed slope along each meridian independently.
    # The mesh uses the same rise-plus-depth parameter at each vertex.
    t=np.linspace(0,1,rows,dtype='f4')[:,None]
    shoulder=gaussian_filter(base,(1.03,23.),mode=BOUNDARY)
    rate=(r*r-NEAR**2)/(2*6371000)
    reduction=np.clip((r-26400.)/13400.,0.,1.)
    gain=2.55+.84*reduction**2*(3.-2.*reduction)
    rise=(gain*(shoulder-2385.-.42*rate)+2.09*(base-shoulder))/r
    cover=np.clip((t-.048)/(.389-.048),0.,1.)
    rise=-.045+(rise+.045)*cover**2*(3.-2.*cover)
    # Only the front face of each ridge is exposed. Keep real slopes
    # on crests at different depths separate via the meridian term.
    strip=rise+.038*t+.002
    ridge=np.maximum.accumulate(strip,axis=0)
    reference=np.linspace(-.048,.258,513,dtype='f4')
    coords=np.zeros((513,n),dtype='f4')
    for i in range(n):
        k=np.searchsorted(ridge[:,i],reference).clip(1,rows-1)
        den=np.maximum(strip[k,i]-strip[k-1,i],.00001)
        local=np.clip((reference-strip[k-1,i])/den,0.,1.)
        coords[:,i]=np.where(reference>ridge[-1,i],np.argmax(strip[:,i]),k-1+local)
    trace=[coords,np.broadcast_to(np.arange(n),coords.shape)]
    layer=np.stack([map_coordinates(surface[:,:,c],trace,order=1,mode='nearest')
                    for c in range(4)],axis=-1)
    rgb=gaussian_filter(layer,(.52,.63,0),mode=('nearest','wrap','nearest'))[:,::2]
    packed=np.clip(np.rint(128+126*rgb),1,255).astype('u1')
    # Protect linear RGB data from zero-alpha loss during browser decode.
    packed[:,:,3]=51 + np.rint(packed[:,:,3]/21.25).astype('u1')*17
    return packed


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--output',type=Path,default=SITE)
    args=p.parse_args()
    terrain,tiles=srtm(args.cache)
    data=crest_field(terrain)
    args.output.mkdir(exist_ok=True,parents=True)
    # Keep native elevation to render the same snowline on the low tier,
    # which skips the additional normal map and takes every second sample.
    head=struct.pack('<4sHHII',b'BYR2',N,ROWS,NEAR,FAR)
    delta=np.diff(data,axis=1,prepend=0).astype('<i2').tobytes()
    (args.output/'outer-range.bin.gz').write_bytes(gzip.compress(head+delta,mtime=0))
    rgb=surface(terrain)
    Image.fromarray(rgb).save(args.output/'outer-slope.webp',quality=91,method=6)
    record=dict(tiles=tiles,metres=[NEAR,FAR],azimuthSamples=N,radialIntervals=ROWS,
                slopeAtlas=[rgb.shape[1],rgb.shape[0]],
                minMetres=float(terrain.min()),maxMetres=float(terrain.max()))
    (args.output/'outer-range-sources.json').write_text(json.dumps(record,indent=2)+'\n')


if __name__=='__main__':
    main()
