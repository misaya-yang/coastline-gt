# Alder Mill upper catchments

The [US Geological Survey 3DEP N49W122 elevation raster](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w122/USGS_13_n49w122.tif) is a [US government public domain work](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). This bake takes the 5 × 5 block window around the original [Alder River Divide](../grand/CREDITS.md). Columns 10 through 14 and rows 8 through 12 are zero-based 512-pixel TIFF tiles. The decoded 2,560 × 2,560 elevation window has SHA-256 `930c1bf19ef055b9f2afe9fe3af5a52b348fe599cf979c885fb7384e91cb0cae` in row-major little-endian float32.

Coastline GT authored the Blender reconstruction, fictional road fit, wider upland projection, cut profiles and placements under the project licence. The broad drainage comes from the measured elevations. The close outcrops use five separate relief transects with authored oblique joints, worn lips, slip recesses and a buried toe. Their exposed edges are sculpted interpretations of the local geology. The [National Park Service Skagit Gorge climbing areas](https://home.nps.gov/noca/learn/management/skagit_gorge_climbing.htm) and [Newhalem valley](https://en.wikipedia.org/wiki/Newhalem%2C_Washington) informed the relationship between timber, the river and roadside rock. Reference images are not distributed.

The scene reuses existing albedo, normal and roughness derivatives of Rob Tuytel's **Mossy Rock**, eye-candy.xyz's **Forest Floor**, and Greg Zaal and Dario Barresi's **Rock Face** from Poly Haven under [CC0 1.0](https://polyhaven.com/license). See [woodland credits](../woodland-v98/CREDITS.md) and [ground materials](../regions/README.md). All variants use the regional world-space material projection. No new photographs or sampler slots are required.

## Rebuild

The extraction script uses NumPy, tifffile and imagecodecs. Supply the original TIFF or the existing local range cache containing its header and compressed blocks. The loader selects one indexed geometry tier for the active Alder route. The named Blender objects and source elevation window stay outside the web package.

```sh
python3 tools/alder-skagit/extract.py /path/to/USGS_13_n49w122.tif /tmp/skagit.npy
blender -b --factory-startup --python-exit-code 1 -P tools/alder-skagit/bake.py -- /tmp/skagit.npy --blend /tmp/Skagit.blend
```

Blender 5.3.1 produced the reference packs. Scene metres use Blender X, −Y, Z for world X, Z, height. The 10 and 20 metre watershed grids are row-delta encoded to 1/16 metre. The local outcrops are indexed, stored at 1/1024 metre and fitted to the final rendered grade. The script's `--out` option directs both packs to a separate comparison directory.
