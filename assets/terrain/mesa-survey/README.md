# Capitol Reef bare-earth elevation

The U.S. Geological Survey 3D Elevation Program (3DEP) and the Utah Geospatial Resource Center (UGRC) published the `UT_StatewideSouth_2020_A20` LiDAR survey in The National Map. This game uses a crop around Fruita in Capitol Reef National Park. The USGS DEM collection is public domain under [USGS data and software policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). See the [3DEP 1-meter collection](https://data.usgs.gov/datacatalog/data/USGS%3A77ae0551-c61e-4979-aedd-d797abdcde0e), [project metadata](https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/metadata/UT_StatewideSouth_2020_A20/), and original [TIFFs](https://prd-tnm.s3.amazonaws.com/index.html?prefix=StagedProducts/Elevation/1m/Projects/UT_StatewideSouth_2020_A20/TIFF/). The source tiles are `x47y424`, `x48y424`, and `x47y425`.

The crop rotates the source grid to a driving heading of 112° in NAD83 UTM zone 12N (EPSG:26912). World `(-303,-170)` maps to easting 477975 and northing 4237900. Elevations are NAVD88 metres relative to a 1655 m valley reference and shifted to y=9 m. Coastline GT made the crop, coordinate alignment, multiresolution sampling, and quantization at 0.125 m. No horizontal or vertical scaling was applied. The broad grid has 4 m spacing from the source overview and the foreground uses 1 m spacing from the native DEM. Vertical faces are limited to the single height surface the survey records.

Rebuild with `python tools/mesa-survey/prepare.py --cache /path/to/working/cog-cache` from the repository root. The script needs NumPy, Rasterio, Requests and tifffile. The cache contains sparse GeoTIFFs reconstructed from byte ranges read from USGS's public bucket.

## Projected ground relief

`fruita-relief.jpg` (3072 × 3520) and `fruita-relief-low.jpg` (1536 × 1760) cover the same bounds as the NAIP orthophoto. The first column maps to x = −2300 m and the first row to z = −1200 m. The world-space survey drives both assets. The full window uses 4 m elevations, the middle distance uses the USGS 2 m COG overview over x = −1780 to 1288 m and z = −668 to 3000 m, and the foreground uses native 1 m elevations. The bake blends survey resolutions at their borders before measuring the local slopes. The geometry height pack is unchanged.

R and G contain the horizontal components of the upward-facing world normal. Recover +Y from their length. B stores the signed local height relative to terrain sampled at three radii, from concave drainage to convex spurs. For each linear channel, decode signed values as `(byte - 128) / 127`. The runtime uploads with `flipY=false`. Both JPEGs use 4:4:4 sampling to preserve the separate data channels.

Rebuild with `python tools/mesa-survey/bake_relief.py --cache /path/to/working/cog-cache` from the repository root, with SciPy and Pillow in addition to the survey script's dependencies. The same three public-domain USGS tiles supply the higher resolution window. The bake applies coordinate resampling, Gaussian filtering, slope and neighbourhood calculations, quantization and JPEG encoding.

## Fruita cliff lip

The exposed cut at world x = −46 to 72 m and z = 406 to 493 m has a 0.5 m grid of height corrections derived from the original [USGS 3DEP StatewideSouth 3, 2020 point cloud](https://portal.opentopography.org/usgsDataset?dsid=UT_StatewideSouth_3_2020), distributed in [Entwine Point Tiles](https://usgs-lidar-public.s3.amazonaws.com/UT_StatewideSouth_3_2020/ept.json) under the [USGS 3DEP public-domain terms](https://registry.opendata.aws/usgs-lidar/). The collection is credited to USGS and the Utah Geospatial Resource Center. Coastline GT selected 25 octree nodes and 106,864 classified bare-earth returns, converted their horizontal coordinates to the field's world frame, and sampled a piecewise linear interpolation of the observed returns. A slope and sample-coverage filter confines the correction to supported rock faces. In this capture the signed correction ranges from −11.75 to +10.48 m before the road-side fade. The layer adds roughly 7.4 KB to the compressed height pack.

The engine reads that delta only within the exposed face beyond the engineered road apron. Rebuild it after the basic survey with `python tools/mesa-survey/bake_cliff.py --cache /path/to/working/ept-cache --output /path/to/fruita-dem.bin.gz`. The script also uses pyproj, laspy and its lazrs backend. The point cloud cache stays outside the project.

### Raw cliff reconstructions

`python tools/mesa-survey/fetch_wall.py --wall left --cache /path/to/left-cache` crops world x = −185 to 150 m, z = 0 to 700 m and source elevations 1600–1980 m. `--wall right` crops world x = −790 to 20 m, z = 512 to 1140 m and elevations 1600–1920 m. The cache holds the original EPT hierarchy JSON and LAZ tiles by node name and can resume an interrupted transfer. Each command atomically writes `oriented.npy` in that cache.

The four columns are world x, world z, original NAVD88 elevation and LAS classification. The horizontal projection goes from the EPT's EPSG:3857 to NAD83 / UTM zone 12N, then to the same rotated world frame as the DEM. Subtract 1646 m from an elevation to place it on the game terrain datum. A LAS class value of 2 identifies bare-earth returns. The output retains other classifications for reconstruction comparisons. All data comes from the public-domain 3DEP point cloud listed above.

## Vertical canyon returns

The two cliff sections in `fruita-scarps.bin.gz` and `fruita-scarps-low.bin.gz` use the same USGS 3DEP and UGRC public-domain survey, in its [original point cloud distribution](https://usgs-lidar-public.s3.amazonaws.com/UT_StatewideSouth_3_2020/ept.json). The western and eastern fetches contain 1,955,319 and 927,795 bare-earth returns respectively. The narrower masks for the faces retain 1,487,190 and 710,856 ground observations. All survey products use the origin and units above.

Coastline GT changes the representation at the two steep walls. The west wall uses X along strike and Z for depth, the east return uses Z along strike and X for depth. A second coordinate equals elevation plus 0.6 times depth. Distance-weighted fitting in that plane reconstructs vertical and locally overhanging sections. Data spacing in the section plane is 1 m or 2 m. Both tiers sample the same surface. Signed depth is stored at 1/16 m precision. The extra byte describes local concavity. The perimeter passes into the terrain behind the exposed face. Neither these meshes nor the visual clasts affect the driveable height.

Thin joint gaps, projecting beds and erosion at the crest are art-directed additions to incomplete returns. Their offsets depend on the measured ridge shape and a deterministic fracture field. They are not metre-accurate survey features. The cross-section bake consults the game's actual road cut, so regenerate it after changing the grade. The [section builder](../../../tools/mesa-survey/bake_scarps.py) uses NumPy and SciPy and invokes Node to read the co-registered support grade.

```sh
python3 tools/mesa-survey/fetch_wall.py --wall right --cache /tmp/fruita-right
python3 tools/mesa-survey/fetch_wall.py --wall left --cache /tmp/fruita-left
python3 tools/mesa-survey/bake_scarps.py --right /tmp/fruita-right --left /tmp/fruita-left --out /tmp/fruita-faces
Blender -b --factory-startup --python-exit-code 1 --python tools/mesa-survey/sculpt-wingate.py -- /tmp/fruita-faces /tmp/Fruita-wingate.blend
```

The [Wingate sculpture](../../../tools/mesa-survey/sculpt-wingate.py) fits individual fracture planes, keeps the measured return as an editable basis shape and bakes local sky access at the exposed surface. Both exported sampling tiers share the resulting chart. The relief, joints and recesses are authored by Coastline GT. The source is the same public-domain USGS and UGRC survey.

## South return and finishing hills

The fourth grid in the DEM pack uses the 2 m 3DEP COG overview over world x = −506 to 704 m and z = −930 to 248 m. The original 1 m foreground has priority where the two grids overlap. The southern grid keeps the same rotation, horizontal scale and NAVD88 reference as the earlier grids.

The fifth grid contains signed 1 m corrections over x = −276 to 370 m and z = −669 to −142 m. A crop of 142 EPT nodes from the same USGS and UGRC distribution supplied 1,404,378 classified ground points. Coastline GT fitted the local observations against the 2 m surface, rejected large residuals and poorly supported cells, and then confined the remaining corrections to exposed slopes. Corrections lie between −6.8 and +6.8 m before the runtime fade. Both grids add about 269 KiB to the compressed pack. High and low render tiers share them.

Along the fictional return, the deposited beds and eroded gulches are authored on the engineered valley grade. The watershed follows the actual adapted triangle field and weights contributors by their grid area in square metres. The cut is confined to slopes farther than 19.6 m from the route. Resistant beds interrupt the slope, while connected erosion cuts along drainages guided by the survey. The softer finishing hills use a separate, weaker profile. Photographs and cross sections informed the rock benches, gullied clay and talus. [National Park Service Capitol Reef Scenic Drive](https://www.nps.gov/thingstodo/scenic-drive-tour.htm) · [USGS Southern Utah geologic sections](https://pubs.usgs.gov/imap/1033h/plate-1.pdf) · [Bureau of Land Management New Mexico badlands photographs](https://www.blm.gov/blog/2020-06-05/armchair-adventures)

Run after the lip correction. This appends or replaces only the southern grids. Keep both caches outside the repository.

```sh
python3 tools/mesa-survey/bake_return.py --cache /tmp/fruita-cog --ept-cache /tmp/fruita-south-ept \
  --survey /tmp/fruita-with-lip.bin.gz --output assets/terrain/mesa-survey/fruita-dem.bin.gz
```

## Erosion over the road cut

Coastline GT used the three public-domain, classified USGS and UGRC crops above to refine the exposed mudstone. The [apron builder](../../../tools/mesa-survey/bake_apron.py) reads the underlying grade and survey, integrates runoff down the surface three times and varies weathering with bedding, joints and local deposition. The tilted faces keep their independent vertical charts. The 1 m field in `fruita-apron.bin.gz` stores a signed offset in 1/24 m units, upward world normal XZ, curvature and coverage. The visual incision is an artistic interpretation. It does not change the course elevation or grip. Rebuild it before the rock contact and diffuse light bakes.

```sh
python3 tools/mesa-survey/bake_apron.py --right /tmp/fruita-right --left /tmp/fruita-left --south /tmp/fruita-south-ept
```

## Southern rock contacts and reflected light

The sculpted return lies on the game cut derived from the public-domain USGS and Utah survey above. Coastline GT traced dipping contacts against the drivable grade. The two sides of each strip meet that grade. The exposed parts between them are modeled rock thickness, vertical joints and projecting lips. Local displacement samples use the [Poly Haven CC0 Namaqualand cliff scans](../mesa-outcrops/CREDITS.md) by Dario Barresi, Jenelle van Heerden and Rico Cilliers. The ribs are reconstructions, not individual field observations. They share the Grand Wash and Oyler materials. The high tier loads the centimetre-quantized sections in `southern-beds.bin.gz`. The compact tier uses the continuous underlying grade.

Coastline GT integrated incoming irradiance over successive horizon intervals along 40 azimuths of the rendered grade. The resulting `fruita-irradiance.bin.gz` stores a scalar energy and three directional moments on a 96 × 96 × 12 grid. The volume represents diffuse return from sunlit sandstone, excludes sky and vehicle emitters, and loads only for the Fruita daytime sample. The solar angle and surface approximation used by the builder are in `src/world/mesa/indirect.mjs`. Rebuild after editing the cut, sun or rock anchors. The other cliff geometry has its own [inner valley record](../mesa-upper/CREDITS.md).

From the repository root, use Node and Blender 5.3 with its bundled NumPy. The intermediate contact trace also writes a companion floor grid and profiles for the excavated shoulders alongside the JSON. The Blender writer samples the licensed cliff scans in their own plane, closes each exposed shelf inside the bank and trims the entire section at a switchback. The runtime uses the same [CC0 scan set](../mesa-outcrops/CREDITS.md) for fractured lenses and downslope fragments.

```sh
node tools/mesa-survey/trace-beds.mjs /tmp/contacts.json
Blender -b --factory-startup --python-exit-code 1 --python tools/mesa-survey/sculpt-beds.py -- /tmp/contacts.json /tmp/Fruita-south.blend
node tools/mesa-survey/bake-irradiance.mjs
```

## Blender alignment scene

`layout.mjs` exports the road, shoulder, lane paint, W-beam, selected terrain tiles, upright survey returns and the exposed beds in the game's coordinate frame. First build the editable `F40.blend` and `F40-plate.blend` beside the intended output. Then run the following from the repository root.

```sh
node tools/mesa-survey/layout.mjs /tmp/fruita-layout.bin
Blender -b --factory-startup --python-exit-code 1 --python tools/mesa-survey/layout.py -- /tmp/fruita-layout.bin /tmp/Fruita.blend
```

The assembly embeds those files as editable objects. One unit is a metre. Blender X, Y and Z correspond to game X, negative Z and Y. The F40 sits at the 1790 m station, where a road camera looks into the return gorge. The remaining cameras are fixed alignment aids. Select the centreline curve or the dedicated road collection to inspect the complete 2431.18 m route. This file uses working materials and a stationary vehicle. Foliage, buildings, weather effects, dynamic suspension and the final lighting are evaluated by the game. The Blender scene is an offline working reference and is excluded from the game distribution.
