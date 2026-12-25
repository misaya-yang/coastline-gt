#!/usr/bin/env python3
"""Fit measured Tian Shan ravines and apron sediments to the existing SRTM datum."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
import rasterio
from rasterio.windows import Window
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter
import tifffile

from bake import HALF, OUTPUT, STEP, projected, raw_relief, sample_hgt, write_heights
from ortho import range_bytes

COG = 'https://copernicus-dem-30m.s3.amazonaws.com'
CELLS = ((42,83),(42,84),(43,84))


def read_cog(path, url, lon, lat):
    if not path.exists():
        head,size=range_bytes(url,0,65536)
        path.write_bytes(head)
        with path.open('r+b') as out:
            out.truncate(size)
    with rasterio.open(path) as tile:
        if tile.crs.to_epsg() != 4326:
            raise ValueError(f'Unexpected projection in {path.name}')
        e,n=(~tile.transform)*(lon,lat)
        x=np.clip(e-.5,0,tile.width-1)
        y=np.clip(n-.5,0,tile.height-1)
        x0,y0=int(x.min()),int(y.min())
        x1,y1=min(tile.width,int(x.max())+2),min(tile.height,int(y.max())+2)
        bx,by=tile.block_shapes[0][::-1]
        stride=(tile.width+bx-1)//bx
    with tifffile.TiffFile(path) as tif:
        page=tif.pages[0]
        blocks=[j*stride+i for j in range(y0//by,(y1-1)//by+1)
                 for i in range(x0//bx,(x1-1)//bx+1)]
        ranges=[(page.dataoffsets[b],page.databytecounts[b]) for b in blocks]
    def fetch(block):
        offset,length=block
        marker=path.with_suffix(f'.{offset}.{length}.part')
        if marker.exists():return
        chunk=430000
        def get(start):
            data,_=range_bytes(url,offset+start,min(chunk,length-start))
            with path.open('r+b',buffering=0) as out:
                out.seek(offset+start)
                out.write(data)
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(get,range(0,length,chunk)))
        marker.touch()
    print(path.stem,len(ranges),'native DEM blocks',flush=True)
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(fetch,ranges))
    with rasterio.open(path) as tile:
        height=tile.read(1,window=Window(x0,y0,x1-x0,y1-y0))
    return map_coordinates(height,[y-y0,x-x0],order=1,mode='nearest'),height


def sample_copdem(cache):
    axis = np.arange(-HALF, HALF + STEP, STEP, dtype=np.float64)
    lat, lon = projected(axis[None,:], axis[:,None])
    heights = np.full(lat.shape, np.nan, dtype=np.float32)
    inputs = {}
    def get_tile(cell):
        la,lo=cell
        name = f'Copernicus_DSM_COG_10_N{la}_00_E{lo:03}_00_DEM'
        path = cache / f'{name}.tif'
        url = f'{COG}/{name}/{name}.tif'
        mask = (lat >= la) & (lat < la + 1) & (lon >= lo) & (lon < lo + 1)
        values,native=read_cog(path,url,lon[mask],lat[mask])
        heights[mask] = values
        inputs[name] = {'href':url,'sourceWindowShape':native.shape,
                        'sourceWindowSha256':hashlib.sha256(native.astype('<f4').tobytes()).hexdigest()}
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(get_tile,CELLS))
    if not np.isfinite(heights).all() or heights.min() < 1500:
        raise ValueError('Incomplete WorldDEM footprint')
    return 24 + (heights - 2385) * .197, inputs


def runoff(height, upstream):
    """Split runoff across the two strongest descending neighbours."""
    h,w = height.shape
    ix = np.arange(h*w).reshape(h,w)
    lower = np.pad(height, 1, constant_values=np.inf)
    score = np.zeros_like(height)
    runner_up = np.zeros_like(height)
    receiver = ix.copy()
    alternate = ix.copy()
    for j,i in [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]:
        sink = lower[1+j:1+j+h,1+i:1+i+w]
        descent = (height - sink) / np.hypot(i,j)
        better = descent > score
        second = ~better & (descent > runner_up)
        runner_up[better] = score[better]
        alternate[better] = receiver[better]
        runner_up[second] = descent[second]
        alternate[second] = ix[second] + i + j*w
        score[better] = descent[better]
        receiver[better] = ix[better] + i + j*w
    weight = upstream.ravel().copy()
    receiver = receiver.ravel()
    alternate = alternate.ravel()
    fraction = (.37*smooth(.56,.99,runner_up/np.maximum(score,1e-6))).ravel()
    for origin in np.argsort(height.ravel())[::-1]:
        dest = receiver[origin]
        if dest != origin:
            share = weight[origin] * fraction[origin]
            weight[dest] += weight[origin]-share
            if share:
                weight[alternate[origin]] += share
    return weight.reshape(h,w)


def smooth(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def slope_failures(h, slope, bulk, catchment, tributary):
    """Retreat divides on broken faces, then advect loosened material downslope.

    A slump starts at a change in gradient, not at a particular contour.
    Share its load with downhill neighbours, arresting on flatter ground.
    The field models local relief below the resolution of the surveys.
    """
    coarse = gaussian_filter(h, 44/STEP)
    local = h - gaussian_filter(h, 10/STEP)
    exposed = smooth(48, 100, coarse)*smooth(.18, .76, slope)
    wall = smooth(.35, 3.3, local)*smooth(-2, 8, h-coarse)
    hollows = smooth(.15, 2.7, -local)
    incised = np.maximum(tributary, hollows*smooth(1.4, 7, bulk-h))
    source = exposed*(.28*wall + 3.8*incised + 1.8*smooth(.42, 1.2, slope))
    release = (source + .85*catchment*tributary)*smooth(38, 74, h)
    flux = release.copy()
    deposited = np.zeros_like(h)
    norm = np.zeros_like(h)
    stencil = []
    for j,i in [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]:
        grade = (h-np.roll(h,(-j,-i),axis=(0,1)))/(STEP*np.hypot(j,i))
        if j: grade[-1 if j>0 else 0,:] = 0
        if i: grade[:,-1 if i>0 else 0] = 0
        fall = np.maximum(grade,0).astype(np.float32)**2
        norm += fall
        stencil.append((j,i,fall))
    advance = (.93*smooth(.068,.67,slope))/np.maximum(norm,1e-8)
    for _ in range(16):
        mobile = flux*advance
        deposited += flux-mobile*norm
        flux = np.zeros_like(h)
        for j,i,w in stencil:
            flux += np.roll(mobile*w,(j,i),axis=(0,1))
    load = gaussian_filter(deposited+flux, .78)
    scree = np.minimum(6.,load)*smooth(.045,.23,slope)
    # Preserve short, hard spurs between neighbouring cuts. Concavity and
    # weathering vary independently of the ridge's elevation.
    spur = exposed*np.clip(.95*local+.34*(h-bulk),-4.6,5.5)
    return spur - 1.12*release + .87*scree, smooth(.8,4.9,load)*smooth(.075,.26,slope)


def fit_fields(srtm, cop):
    # Keep long wavelength SRTM height to preserve the fictional course datum.
    # Transfer WorldDEM relief only within the open source grid. Differences in
    # the sensors' geoid and broad coverage cannot tilt the course horizon.
    diffuse = 45 / STEP
    buffered = gaussian_filter(cop,.52)
    correct = gaussian_filter(srtm-buffered,diffuse)
    detail = buffered+correct-srtm
    h = srtm + .87 * np.clip(detail,-11,11)
    bulk = gaussian_filter(h,23/STEP)
    dx,dz = np.gradient(gaussian_filter(h,2/STEP),STEP)
    slope = np.hypot(dx,dz)
    hollows = gaussian_filter(h,63/STEP)-h
    baseline = gaussian_filter(h,105/STEP)
    catchment = smooth(43,113,baseline)*smooth(.085,.46,slope)
    accumulation = runoff(gaussian_filter(h,.6),.075+.925*catchment)
    convergent = smooth(.25,9.4,hollows)
    wetness = smooth(10,280,accumulation)*convergent*(1-smooth(.18,.51,slope))
    runnel = gaussian_filter(smooth(7,142,accumulation)*(.26+.74*convergent),.73)
    # Fan lobes spread where a confined ravine crosses a measured break in slope.
    basin = 1-smooth(63,131,baseline)
    grade_break = smooth(.039,.18,np.hypot(*np.gradient(bulk,STEP)))
    grade_break *= 1-smooth(.19,.46,slope)
    fan_sources = basin*grade_break*smooth(12,160,accumulation)
    fans = smooth(.012,.31,gaussian_filter(maximum_filter(fan_sources,size=7),24/STEP))
    fans *= (1-smooth(.33,.48,slope))*smooth(.025,.093,np.hypot(*np.gradient(bulk,STEP)))
    fan_chute = fans*gaussian_filter(smooth(19,125,accumulation),.68)
    # Wider headward erosion grows in hollows already visible in the DEM.
    # The smaller tapped-in rill remains deepest where its source area converges.
    fresh = gaussian_filter(smooth(10,112,accumulation),1.08)*convergent
    tributaries = fresh*smooth(.10,.38,slope)*smooth(43,92,baseline)
    erosion = runnel * smooth(.08,.36,slope) * (1.6+4.7*smooth(41,184,baseline))
    erosion += 3.8*tributaries
    erosion += 2.6 * fan_chute
    sediment = 3.6*fans*(1-.85*runnel)
    # Differential erosion opens a few beds only on exposed shoulders. The
    # underlying measured ridge and valleys determine their extent.
    u = np.arange(h.shape[1],dtype=np.float32)[None,:]*STEP-HALF
    v = np.arange(h.shape[0],dtype=np.float32)[:,None]*STEP-HALF
    fold = h-.11*u+.073*v+(gaussian_filter(h,36/STEP)-baseline)*.52
    competent = smooth(.27,.88,.55+.26*np.sin(fold*.238)+.24*np.sin(fold*.112+.007*(.77*u+.53*v)))
    shoulder = smooth(.07,.38,slope)*smooth(56,119,baseline)*(1-.8*convergent)
    benches = 3.7*shoulder*(competent-.34)*(1-.82*tributaries)
    retreat, scree = slope_failures(h,slope,bulk,catchment,tributaries)
    h = h-erosion+sediment+benches+retreat
    ledge = h-gaussian_filter(h,18/STEP)
    fractured = smooth(.11,.55,slope)*np.maximum(smooth(.25,3.1,ledge),.54*competent*shoulder)
    # A compact rockfall on a high, steep face should not read as a broad
    # alluvial fan. Only open out once the grade transitions to the foothills.
    apron = scree*(1-smooth(.28,.56,slope))*(1-smooth(94,160,baseline))
    return h, np.stack([runnel,np.maximum(fans,.64*apron),np.maximum(.56*wetness,fractured)],axis=-1)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--srtm',type=Path,required=True)
    p.add_argument('--copdem',type=Path,help='Read WorldDEM 30 COGs into this cache. Use SRTM only when omitted.')
    p.add_argument('--output',type=Path,default=OUTPUT)
    args=p.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    srtm,_=sample_hgt(args.srtm)
    if args.copdem:
        args.copdem.mkdir(parents=True,exist_ok=True)
        cop,inputs=sample_copdem(args.copdem)
    else:
        cop,inputs=srtm,{}
    height,material=fit_fields(srtm,cop)
    hollow=.5+.5*np.tanh((gaussian_filter(height,96.9/STEP)-height)/13)
    write_heights(args.output/'tianshan-field.bin.gz',height,hollow)
    for stride,suffix in [(1,''),(2,'-lo')]:
        Image.fromarray(raw_relief(height[::stride,::stride],STEP*stride)).save(
            args.output/f'tianshan-relief{suffix}.jpg',quality=89,subsampling=0,optimize=True)
        atlas=np.uint8(np.clip(np.rint(material*255),0,255))
        atlas=atlas[::stride,::stride]
        Image.fromarray(atlas).save(args.output/f'tianshan-drainage{suffix}.webp',lossless=True,method=5)
    stats = {'worlddem': inputs,'meshPitchGameM':STEP,'worldExtentGameM':HALF,
        'maxCorrectionGameM':float(np.max(np.abs(height-srtm))),
        'rmsCorrectionGameM':float(np.std(height-srtm)),
        'resolvedChannelFraction':float((material[:,:,0]>.28).mean()),
        'resolvedFanFraction':float((material[:,:,1]>.30).mean())}
    (args.output/'landform-sources.json').write_text(json.dumps(stats,indent=2)+'\n')
    print(json.dumps({k:v for k,v in stats.items() if k!='worlddem'}))


if __name__=='__main__':
    main()
