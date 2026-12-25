# Haruna woodland and retaining cuts

The original route uses woodland and volcanic road-cut references from Mount Haruna in Gunma. The stand locations, openings, retaining courses, drains and grilles were authored to fit Coastline GT's track and rendered ground mesh.

- Broadleaf regeneration and the bamboo-grass layer follow the observed mixed forest composition. The tree understorey, tapering culms, forks and curved sprays are original meshes. They reuse Rico Cilliers's **Tree Small 02** CC0 leaf photographs in the existing four-sprig atlas. Species proportions and shape were informed by the prefecture's descriptions of lower-slope sugi and hinoki stands and the museum's records of oak and sasa communities. [Gunma Prefecture Haruna trail](https://www.pref.gunma.jp/page/1189.html) · [Gunma Museum vegetation survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/aa09259ea4eb1a5c78c410e9c235be0e.pdf#page=14) · [Tree Small 02](https://polyhaven.com/a/tree_small_02) · [Existing atlas ledger](regions/CANOPY-SOURCES.json)
- The retaining wall uses original battered geometry with staggered bevelled stone faces, a continuous cap and backfill, weep mouths and open drain tread. Its diffuse and normal reuse the bundled `bedrock-*.webp` textures derived from **Rock Face**, photographed by Greg Zaal and processed by Dario Barresi (CC0). Prefectural Route 33 reference photographs informed the enclosed forest hairpins and exposed road cuts. Japanese slope reinforcement case material informed drainage and the transition from retaining work to the slopes. [Rock Face](https://polyhaven.com/a/rock_face) · [Rock texture conversion](../../tools/pack-v9-cliff.py) · [JAF Route 33 photographs](https://jafmate.jp/drive/driveroute_20231120.html) · [MLIT slope protection](https://www.mlit.go.jp/road/bosai/bosai_gensai02.html)

The browser reuses the project's bundled textures. None of the route-reference photography is distributed.

## Surveyed slope and highway fittings

- The [Haruna ground and rock layer](haruna-geology/CREDITS.md) uses modified
  Copernicus GLO-30 elevation data, reshaped earthworks and locally embedded
  photogrammetry. The earlier NASA/USGS SRTM Mount Haruna survey remains
  available as a terrain fallback.
- Coastline GT modeled the battered stonework, mortar joints and embedded
  coping. The stone faces use individual crops of Charlotte Baglioni's CC0
  [Volcanic Rock Tiles](https://polyhaven.com/a/volcanic_rock_tiles) diffuse,
  OpenGL normal and roughness. The [atlas baker](../../tools/bake-haruna-masonry.py)
  verifies the three original 2K JPEG digests. Name the originals
  `volcanic-color.jpg`, `volcanic-normal.jpg`, and `volcanic-rough.jpg` in
  the input folder. The output atlas excludes the photographed grout.
- The roadside mirrors use original geometry for the 800 mm convex faces,
  seals, brackets and posts. The stainless surfaces use the existing local
  environment lighting. [Miyagi standard road mirror drawing](https://www.pref.miyagi.jp/documents/6532/r6sekisankijunzusyuhen.pdf#page=75)

## Growth stages and forest-floor surfaces

Coastline GT reshaped the near-road transition from the valley to the north return. The tributary axes, channel branches, talus ramps and regeneration pockets are original interpretations of this fictional road. The source elevation beyond the transition remains intact. The banks reuse the existing Rock Moss Set 01 and fern scans documented above. The reduced tier selects a subset of the same planted positions.

- Four original cedar skeletons represent juvenile growth, high-crowned older trees, competition for light, and a damaged tree with a replacement leader. Both LODs keep the same dead lower limbs and live crown layout. The existing CC0 needle and bark textures derive from **Pine Tree 01**, modeled by Rico Cilliers and photographed by Rob Tuytel. Branch and root geometry was authored for Akina. [Japanese cedar habitat and foliage](https://www.nparks.gov.sg/florafaunaweb/flora/3/3/3317) · [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) · [Existing needle/bark atlas credits](woodland-v98/CREDITS.md)
- The launch and east-cut surfaces use separate layers for damp duff, exposed volcanic material, and fallen wood. The local color field is computed from rendered slopes and existing stems. Compact, closed andesite shapes are seated in checks against the rendered slope and reuse **Rock Face** diffuse and normal derivatives. The real east bank terrain mesh carries the recessed drainage gullies and shoulder bench. The fallen cedar uses the same **Pine Tree 01** bark conversion as the living conifers. The frames' rough ash/moss infill and raised anchor heads are locally modeled. [Rock Face](https://polyhaven.com/a/rock_face) · [MLIT slope protection case photographs](https://www.mlit.go.jp/road/bosai/bosai_gensai02.html)
- Regenerating cedar clusters sit behind the roadside belt on stable portions
  of the slope. New exposed stones reuse the project’s CC0 [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
  meshes and materials from Rob Tuytel. Each mesh is oriented to the local
  bank and checked against rendered terrain before placement. Existing
  derivatives and their original download digests are recorded in
  [the scan ledger](regions/V95-ROCK-SOURCES.json).

## Soba shop

The original shop has a tiled gable, cedar joinery, recessed lattice glazing,
stone stairs and a cut platform at road elevation. Shakemachi inns and food
shops informed its materials and profile. [Haruna Shrine Town reference](https://hosp.jp/japan-temple-towns/en/s/12.html)
The existing **Pine Tree 01** bark and **Rock Face** textures provide material
relief. All signage and geometry were drawn for the game.

The [roadside architecture](haruna-architecture/CREDITS.md) adds an original Blender water tower, Takane-inspired lookout and authentic-scale road furniture.

## Slope-foot drains and movement joints

Coastline GT authored the precast U-section, flared hillside inlets, open grates, catch boxes and separately cast toe panels. The installations sit behind the crash rail. The regional survey controls the grade and seating of each panel and chute. The concrete samples the luminance of Rob Tuytel’s CC0 Forest Ground 01 derivative already loaded for Akina. [Construction module](haruna-drainage.mjs) · [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01)

Gunma Prefecture’s guidance informed the relationship between hillside drains, slope toe collection and discharge. MLIT’s construction specifications informed the precast modules and junction boxes. The shipped geometry, layout and colors were drawn for this fictional course. [Gunma Prefecture surface drainage guidance](https://www.pref.gunma.jp/uploaded/attachment/678888.pdf#page=5) · [MLIT construction specifications](https://www.mlit.go.jp/tec/r08dobokukoujikyoutsuusiyousyo/honbun10_syo02_setsu05.html)

## Western return

Coastline GT regraded the surveyed outer bank above the Takane return into two lava spurs, shallow saddles and talus aprons. The layout follows the existing route and takes regional cues from the Geological Survey of Japan’s descriptions of Haruna’s thick lava bodies, eroded tributaries and volcanic breccia. The western bands reuse the existing triplanar rock and soil maps, the embedded andesite uses the existing CC0 rock derivatives, and the new forest stands reuse the local sugi and broadleaf models at both quality tiers. [GSJ Haruna overview](https://gbank.gsj.jp/volcano/Act_Vol/haruna/) · [Original source map report](https://www.gsj.jp/data/50KGM/PDF/GSJ_MAP_G050_08004_2012_D.pdf#page=38) · [Elevation and scans](haruna-geology/CREDITS.md)
