# Haruna ground and exposed rock

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The selected 2021 GLO-30 public tile is distributed by the [AWS Open Data program](https://registry.opendata.aws/copernicus-dem/) under the [Copernicus licence](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). The game reshapes the TanDEM-X-derived digital surface model to the original closed course. The 321 × 321 sample grid covers 4,080 game metres across. It rotates and scales the selected area of Mount Haruna, reduces short-scale canopy interference, and encodes elevation and lateral concavity separately. Where the course passes through the surroundings, an earthwork model lowers some over-steep slopes, and the pre-existing grade still defines tyre and drainage heights. [Source ranges, checksums and transforms](sources.json).

The summit and rim in [Eiichi Sudo's Route 33 photographs for JAF Mate](https://jafmate.jp/drive/driveroute_20231120.html) establish the proportions of enclosed wooded roads, mountain shoulders and vistas. [Gunma Prefecture's Soma-yama and Kuroiwa survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report44-5.pdf#page=5) and [Geological Survey of Japan, Geology of the Harunasan District](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=55) describe discontinuous andesite exposures, dark tephra and scree at the foot of broken lava. The road, cuts and vista composition are original Coastline GT work. Reference images are used for comparison and are stored outside the game.

Coastline GT composed and decimated the six rock meshes in Blender 5.3.1. Each formation joins selected pieces of Rob Tuytel's [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) scans. The scan positions are transformed to form three overlapping joints. Their UV islands and local color/normal maps are preserved. A lower tier retains the support and shadow silhouette with fewer triangles. Each instance is checked against terrain triangles and set back from the road before it replaces a generic stand-in. [Source scan and map ledger](../regions/V95-ROCK-SOURCES.json).

The ground mixes the two existing CC0 [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) and [Rocks Ground 05](https://polyhaven.com/a/rocks_ground_05) derivatives by Rob Tuytel with the existing [Rock Face](https://polyhaven.com/a/rock_face) derivative, photographed by Greg Zaal and processed by Dario Barresi. The cliff pair uses independent XYZ projections and the diffuse macro layer follows slope and survey concavity. The existing leaf litter and root-wood details use the same substrate. [Texture asset ledger](../../../tools/asset-sources.json) · [Regional conversions](../SOURCES.md).

## Rebuild

Run the following from the repository root. The first command requires numpy, scipy, tifffile and imagecodecs. It fetches only the four requisite GeoTIFF tiles via HTTP Range, or accepts a local source TIFF as a positional argument. Blender is required only for building the meshes.

```sh
python3 tools/haruna-geology/bake.py
blender -b --python-exit-code 4 -P tools/haruna-geology/outcrops.py -- /tmp/Haruna-outcrops.blend
node tests/regression/v98/test-v98-haruna-geology.mjs
```

The compressed terrain and six geometry files total approximately 274 kB. Low quality uses the same terrain source and requests only the three low-detail rock files. The unchanged SRTM terrain remains available if the detailed terrain transfer fails.
