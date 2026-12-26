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

### Lower hairpin watershed

Coastline GT modeled the terrain between both legs of the hairpin in Blender.
The sculpt uses the surveyed base, five runoff gullies and noise measured by
ray casting into Dario Barresi and Rico Cilliers' [Mountainside](https://polyhaven.com/a/mountainside)
photogrammetry under [CC0 1.0](https://polyhaven.com/license). The runtime uses
only quantized target heights from that sculpt in the existing terrain mesh.
The ground retains the existing CC0 Rock Face, Forest Ground 01 and Rocks
Ground 05 maps. Fragments dispersed down the gullies use Rob Tuytel's already
credited Rock Moss Set 01 geometry. The course remains fictional. Geological
proportions follow the [Harunasan District survey](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=85).

```sh
node tools/haruna-geology/survey-strata.mjs /tmp/haruna-watershed-survey.json
blender -b --python-exit-code 4 -P tools/haruna-geology/watershed.py -- \
  /tmp/haruna-watershed-survey.json /tmp/haruna-watershed.blend
```

The compressed terrain and six geometry files total approximately 274 kB. Low quality uses the same terrain source and requests only the three low-detail rock files. The unchanged SRTM terrain remains available if the detailed terrain transfer fails.

### Central saddle

The cut between the 1.9 and 2.1 km stations reuses the existing [Mountainside](https://polyhaven.com/a/mountainside) photogrammetry by Dario Barresi (photography) and Rico Cilliers (processing), under [CC0 1.0](https://polyhaven.com/license). The [shared mesh and texture records](../alpine-outcrops/sources.json) apply here too. The high and low geometric tiers retain the original photo UVs. Coastline GT adapted the face to the surveyed rise and strike, buried the returns below the terrain, and matched the damp rock to the local volcanic surface. The original frame drains and the regraded terraces are fictional engineering details. The references in [the shotcrete source notes](../haruna-slope-frame-CREDITS.md) informed their scale. No new third-party image was bundled for this cut.

### Connected cuts and drainage from the summit to the east rise

The 4.13 km fictional course uses the local measured elevation already
credited above. Coastline GT regraded the forest cutting, downhill
switchbacks and east rise to distinguish intact lava, tree-covered ash
and gullies. The modeled drainage heads follow the existing Haruna inlets.
The Gunma natural history museum's descriptions of exposed andesitic
intrusions and the JAF Route 33 drive informed the proportions and forest
continuity. The modeled channel locations are original. Between 1.36 and 1.66 km,
the two road legs share a newly recessed ridge with separate forested
benches, discontinuous andesite brows and three drainage fingers.

Coastline GT sculpted eleven sets of buried beds in Blender 5.3.1 from Rob
Tuytel's [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) geometry.
The build reshapes the scans, varies exposure and strike, fits the footing
against rendered terrain, and retains the original albedo and normal UVs.
Their texture files are shared with the existing Haruna foot rocks.
[Prepared scan ledger](../regions/V95-ROCK-SOURCES.json) ·
[Reference geology](https://gbank.gsj.jp/volcano/Act_Vol/haruna/) ·
[Gunma drainage references](../haruna-CREDITS.md#slope-foot-drains-and-movement-joints)

To rebuild the editable Blender project and its two browser derivatives:

```sh
node tools/haruna-geology/survey-strata.mjs /tmp/haruna-strata-survey.json
blender -b --python-exit-code 4 -P tools/haruna-geology/strata.py -- \
  /tmp/haruna-strata-survey.json /tmp/haruna-strata.blend
node tests/regression/v98/test-v98-haruna-geology.mjs
```

### Lower traverse from the hairpin to the eastern rise

Coastline GT modeled the connected 1.66–2.74 km road cuts, ash gullies and
forested side valleys in Blender 5.3.1. The sculpt derives short-scale relief
from the previously credited Mountainside CC0 mesh. It uses the existing
Haruna elevation survey and exposes the same Rock Face and forest-floor
scans in the native terrain. Rock Moss Set 01 fragments and the authored sugi
and broadleaf meshes are reused where their feet meet the new terrain.
The fictional road and the positions of these cuts are original. The
[Gunma museum survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report44-5.pdf#page=5)
and [Geological Survey of Japan](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=63)
describe lava walls, angular scree and incised ash fans on Haruna.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-ravine-survey.json
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-ravine-survey.json /tmp/haruna-ravines.blend
```

### Upper switchbacks from the forest entry

Coastline GT extended the original editable Blender terrain from 0.18 to
1.54 km with alternating eroded channels, rooted andesite benches and
weathered toes. The sculpt uses the Haruna survey geometry and short-scale
recesses measured from the already credited Mountainside CC0 scan.
Near-field contact meshes project that same source scan into the actual
slope. Their margins are buried behind the surveyed surface, new exposed
faces are shaded from their physical normals, and the original Cliff/Rock Face
and forest-floor photographs remain in use. The later road has a separate
preserved corridor in the source survey. Geological proportions follow the
[Harunasan District survey](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=63).

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-upper-survey.json upper
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-upper-survey.json /tmp/haruna-upper-switchbacks.blend
```

### Lower traverse catchments and woodland

Coastline GT sculpted the 1.60–2.80 km traverse as connected erosion
channels and forested shoulders on the measured terrain using Blender 5.3.1.
The cuts reuse the CC0 Mountainside photogrammetry credited above for both
short-scale displacement and the mapped rupture faces. Weathered toes use
the existing authored stone shapes with Greg Zaal and Dario Barresi's CC0
Rock Face photographs. The mixed stands use the existing sugi,
mizunara oak, shade maple and floor assets described in the [woodland source
records](../haruna-flora/CREDITS.md). Geological profiles draw from the
[Harunasan District survey](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=63).
The catchment layout is original. No new third-party images are shipped.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-gorge-survey.json gorge
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-gorge-survey.json /tmp/haruna-gorge.blend
```

### West ravine and stone check dams

Coastline GT modeled the two banks and tributaries along the 3.40–4.13 km
approach with the existing Haruna survey and editable Blender terrain. The
andesite joints use the credited Mountainside CC0 scan. Its vertex-scale
relief and frames sit within the native slope. The woods reuse the [Haruna
sugi, mizunara oak, shade maple and leaf-litter assets](../haruna-flora/CREDITS.md).
The two fictional dry masonry dams use Rob Tuytel's
[Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01), CC0. Coastline GT
fit and independently decimated the interlocking stones in Blender, retained
the photo UVs, and fitted the buried courses into the same channel profile.
[Gunma’s Haruna trail notes](https://www.pref.gunma.jp/page/1189.html) document
local Meiji-period stone check dams and the area's mixed forest.
[Haruna Shrine's local geology landmarks](https://www.city.takasaki.gunma.jp/site/cultural-assets/4631.html)
informed the proportions of the enclosed rock shoulders. No reference media
is bundled.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-west-survey.json west
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-west-survey.json /tmp/haruna-west-ravine.blend
```

### Eastern wooded cuts

Between approximately 2.80 and 3.39 km, Coastline GT fitted the existing
Haruna elevation survey into side channels, talus and weathered lava beds.
The editable Blender formations use both the geometric detail and original
photo UVs of Dario Barresi and Rico Cilliers' CC0 Mountainside scan.
The skirts are sunk into the surveyed ground, with exposed lips following
the change in rock and soil along the same face. The adjacent ground
reuses the already documented Rock Face, Forest Ground and rock-grain
textures by Greg Zaal, Dario Barresi and Rob Tuytel. Mature sugi, oak and
maple reuse the [credited Haruna woodland pack](../haruna-flora/CREDITS.md).
The clearances and grades at the existing drainage mouths and
reinforcement frames follow the original race layout.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-east-survey.json east
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-east-survey.json /tmp/haruna-east-basin.blend
```

### Upper hairpin rock shoulder

The 1.25–1.54 km traverse uses the existing Haruna elevation survey. Coastline
GT carved the shoulders and the catchment above the original 1.449 km
precast culvert in Blender, fitted the previously credited CC0 Mountainside
geometry by Dario Barresi and Rico Cilliers, and retained its photographic
UVs. The sculpt reuses the credited triplanar Rock Face and forest-floor
photographs. It retains the original road and the seated concrete chute.
The bank and its mature sugi, maple and mizunara oak reuse the
[Haruna woodland source pack](../haruna-flora/CREDITS.md). No new reference
media is included.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-upper-hairpin.json hairpin
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-upper-hairpin.json /tmp/haruna-upper-hairpin.blend
```

### Pine-valley cut and the lower inside bend

At 0.895–1.245 km, the bench through 1.37 km and the lower bend at
1.69–1.84 km, Coastline GT shaped irregular andesite spurs,
recessed runoff cuts and varied slope benches in the existing elevation
survey. The editable Blender bake includes both the surveyed and revised
terrain. Sixteen local outcrops reuse the CC0 Mountainside mesh and
photo projection credited above. The runtime seats independently
decimated high and low meshes on the displayed terrain. Existing
forest-floor PBR maps and authored Haruna sugi, mizunara oak and maple
make up the recovering lower forest. Sources are listed above and in
[Haruna woodland credits](../haruna-flora/CREDITS.md). The original road,
two culvert inverts and the older bore are retained.

The eastern, hairpin and pine valley meshes are rebuilt in that order.
Coastline GT rotated the scan in the local slope plane with positive
depth facing downhill, buried the margins, then regenerated the two
detail levels and their normals. Dario Barresi and Rico Cilliers’
[Mountainside](https://polyhaven.com/a/mountainside) supplies geometry,
photographic UVs, normals and roughness. Greg Zaal and Dario Barresi’s
[Rock Face](https://polyhaven.com/a/rock_face) is projected across both
sides of the rock–soil transition. These derivatives retain [CC0](https://polyhaven.com/license).
The terrain keeps the Copernicus attribution above. Only the compact
runtime derivatives ship. Each command above or below recreates the
corresponding editable Blender source with Blender 5.3.1.

```sh
node tools/haruna-geology/survey-ravines.mjs /tmp/haruna-pine-valley.json pines
blender -b --python-exit-code 4 -P tools/haruna-geology/ravines.py -- \
  /tmp/haruna-pine-valley.json /tmp/haruna-pine-valley.blend
```

### Weathered road cuts

Coastline GT fitted the existing [Mountainside](https://polyhaven.com/a/mountainside)
scan by Dario Barresi and Rico Cilliers to lower slope breaks and the
upper joints above them. The [placement and projection](saddle-ledges.mjs)
follow each displayed elevation grid, recess the rock at the concrete
drainage channels and trim buried faces. [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
by Rob Tuytel supplies the downslope fragments. Their mineral mix uses
the same [Rock Face](https://polyhaven.com/a/rock_face) photograph by
Greg Zaal and Dario Barresi as the bank. All three scan sources and
their mesh and material derivatives retain [CC0 1.0](https://polyhaven.com/license).
The game generates these contacts at load time from the existing packs.
The original Copernicus notice above continues to apply to the elevation data.

### Continuous road-cut exposures

Coastline GT fitted the [Mountainside](https://polyhaven.com/a/mountainside)
photogrammetry by Dario Barresi and Rico Cilliers to the inclined lengths
of exposed banks between the toe and the first stable bench. The high
tier uses the existing 4,872-triangle source. The low tier uses
`cut-bed-low.geo.gz`, simplified in Blender with the same photographic UVs.
The source scan, PBR maps and derivative retain [CC0](https://polyhaven.com/license).
Rebuild the editable source and reduced mesh from the repository root.

```sh
blender -b --python-exit-code 4 -P tools/haruna-geology/cut_bed.py -- \
  /tmp/haruna-cut-bed.blend assets/terrain/haruna-geology/cut-bed-low.geo.gz
```

[Cut fitting](cut-faces.mjs) removes the source plane and seats each
fracture on the displayed terrain. Both tiers clear the concrete drains.
The embedded apron blocks in [Haruna drainage](../haruna-drainage.mjs)
are original Coastline GT geometry with the existing [Rock Face](https://polyhaven.com/a/rock_face)
colour and normal by Greg Zaal and Dario Barresi, CC0. The Copernicus
elevation notice above applies to the underlying survey.

The lower exposures reuse the same [Mountainside](https://polyhaven.com/a/mountainside)
meshes and [Rock Face](https://polyhaven.com/a/rock_face) maps credited above.
Coastline GT fitted new joint notches, displaced crests, gullies and ash
aprons to the summit, forest park and east return. Both tiers use these
profiles in [the terrain](../haruna-cut.mjs) and [the fitted faces](cut-faces.mjs).
The loose [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
scans now leave room for established trunks and roots. These changes use
the existing CC0 derivatives and the original elevation source.
