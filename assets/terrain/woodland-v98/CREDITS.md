Alder Mill's four tree forms, LOD geometry, canopy layering and seed layout are original.
The later pine and red alder variants and packed soil atlas have their own [Pine Forest sources and rebuild notes](PINE-FOREST-SOURCES.md).
The two low-area bough cutouts are recomposed from the existing game asset
`detail-v9/douglas-spray.webp`, itself derived from [Pine Tree 01](https://polyhaven.com/a/pine_tree_01)
by Rico Cilliers and Rob Tuytel, [CC0](https://polyhaven.com/license).
Bark photographs are unchanged and credited in `../SOURCES.md`.
The two current sprites use five separate shoots with visible gaps. The bake
reduces the fraction of pixels with alpha above 100 from 50.2% to 27.4%.
Regenerate with `python3 tools/bake-alder-bough.py` from the checkout (Pillow).
The same tool makes `alder-needles.webp`, a narrower two-frame atlas for the
Forest-only three-dimensional bough skeleton. Its two frames isolate shoots
from the same photograph, retaining the photographed needles and their gaps.
The roadside cedar and fir use tapered three-dimensional needle sheaths at
the base of their sprays. These use the existing needle photographs for color
and coverage. At distance, the surrounding stands vary crown size across
successive age groups while their roots stay on the same terrain.

## Creek banks, nurse logs and clearings

- [Alder Mill shrub beds](UNDERSTORY-SOURCES.md) documents Shrub 02, the locally baked foliage forms, and their planting references.
- `nurse-bole-a-*` uses [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk)
  by Rob Tuytel. `nurse-bole-b-*` uses [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02),
  photographed by Jenelle van Heerden and processed by Rico Cilliers. Both are
  [CC0](https://polyhaven.com/license). The game retains the scans' photographed
  bark, GL normals, ambient occlusion and roughness. Both meshes are centred
  in metres, aligned along the X axis and simplified to two local draw tiers.
  Their 1K maps are resampled to 768 or 512 pixels and encoded to WebP. The
  low tier uses the coarser mesh and skips the normal map.
  [First 1K source files](https://api.polyhaven.com/files/dead_tree_trunk) ·
  [Second 1K source files](https://api.polyhaven.com/files/dead_tree_trunk_02)
- The floor reuses existing derivatives of [Fern 02](https://polyhaven.com/a/fern_02)
  by Rob Tuytel and Rico Cilliers, [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
  by Kless Gyzen, and [Grass Medium 01](https://polyhaven.com/a/grass_medium_01)
  by Rico Cilliers and Rob Tuytel. All are [CC0](https://polyhaven.com/license).
  The underlying meshes and photos are shared with the shipped woodland and
  coastal assets. Forest supplies the placement, scale and grade only.
  [Existing fern and moss provenance](../regions/V95-ROCK-SOURCES.json) ·
  [Existing grass provenance](../SOURCES.md)

The Forest-only placement draws on references for wet cedar and hemlock
stands, glacial cobbles and decay on wet montane forest floors. It roots each
reused scan against the rendered terrain. The game assets contain none of the
reference photography.
[National Park Service, montane forests](https://home.nps.gov/noca/learn/nature/bio-diversity3.htm) ·
[US Forest Service, wood decay](https://research.fs.usda.gov/download/treesearch/54797.pdf)

Download the two 1K glTF packs and their referenced buffers and JPEGs into one
directory. Run `python3 tools/bake-alder-deadfall.py /path/to/1k/files` with
NumPy, Pillow and `fast-simplification` to reproduce the bundled derivatives.

## Upland canopy and cutover

- The twelve views in `ridge-crowns.webp` were baked from the authored
  redcedar and fir meshes using the same Pine Tree 01 photographs. The low
  preset uses the baked views. At high quality, both upland geometry tiers
  reuse the same Pine Tree 01 needle photographs on individual boughs. Orchard
  or forestry photographs were used for reference only. Grove placement is
  original, guided by [Washington DNR’s stand development field guide](https://www.dnr.wa.gov/publications/lm_hcp_west_oldgrowth_guide_full_lowres.pdf)
  and the [US Forest Service description of western hemlock](https://research.fs.usda.gov/silvics/western-hemlock).
  Run `python3 tools/bake-alder-ridge.py --url http://127.0.0.1:8090` against a
  local build with Playwright, Pillow and Chrome.
- The cutbanks reuse the existing forest terrain and broadleaf textures.
  Their gravelly till, woody debris and brush pockets draw on the Forest
  Service's descriptions of thinned and cutover stands. No new photography
  is redistributed for the uplands.
  [Falls Creek field photographs](https://research.fs.usda.gov/pnw/projects/falls-creek-enames) ·
  [Continuous Cover Forestry in the Pacific Northwest](https://research.fs.usda.gov/download/treesearch/54261.pdf#page=2)
- The shallow gullies on the exposed north hillside are original local terrain
  geometry. The road mesh, roadside collision space and colocated relief use
  their existing shared world coordinates.
- The two southern cut banks use original channels, erosion benches and fans
  above the long logging road at 5152 and 5612 m. Exposed stone reuses the
  [Rock Face](https://polyhaven.com/a/rock_face) CC0 albedo by Greg Zaal and Dario
  Barresi. The fans share Rock Moss Set 01 and Fern 02 with the forest floor.
  The underlying relief is derived from the same USGS Skagit
  survey recorded in [the extended-route credits](../grand/CREDITS.md).
- `leaf-litter-*.webp` come from Rob Tuytel’s [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02)
  ([CC0](https://polyhaven.com/license)). The albedo and tangent-space normal
  were reduced from 1024 to 512 texels across three metres. The normal’s red
  and green and the source roughness share one WebP.
- `stump.geo` and `stump-*.webp` come from Rob Tuytel’s
  [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) ([CC0](https://polyhaven.com/license)).
  The mesh was reduced from 41,046 to 4,312 triangles with UV
  boundaries preserved. The 512 px albedo and GL normal were resampled and
  encoded to WebP. The normal is optional on the low tier.

The [Forest Leaves 02 file list](https://api.polyhaven.com/files/forest_leaves_02)
and [Tree Stump 01 file list](https://api.polyhaven.com/files/tree_stump_01)
identify the source 1K JPEG and glTF files. Run
`python3 tools/bake-alder-ground.py /path/to/the/downloaded/1k/files` to
regenerate the ground and stump derivatives.

The mill fixtures are original meshes. The guarded bandsaw carriage and
roller bed use the physical arrangement shown in the [Wood-Mizer history of
portable saw heads](https://mc-staging.woodmizer.co.uk/articles/the-lt40-sawmill-history-sawhead-and-control-panel-upgrades).
The small shavings receiver and cyclone follow the process geometry described
in the [Idaho DEQ sawmill and planer mill record](https://www2.deq.idaho.gov/admin/LEIA/api/document/download/9162#page=12).
Only the existing CC0 bark and stone textures are redistributed.

## Divide groves, creek shelves and log decks

- The interior traverse uses two original Coastline GT Blender models for
  young and mature western hemlocks. Forked, drooping stem and spray
  meshes use the existing CC0 Pine Tree 01 bark and needle photography by
  Rob Tuytel and Rico Cilliers as surface references. Placement follows the
  surveyed banks and the [US Forest Service description of western hemlock](https://research.fs.usda.gov/silvics/western-hemlock).
  Root ledges and dry duff lips are original geometry. The faces reuse
  Forest Leaves 02 and join the existing Mud Forest soil atlas and contour
  masks. The fern, salal, grass, mossy cobble and decaying bole beds reuse
  their credited CC0 scans above. No additional photography was acquired.
  Re-export the LODs with
  `Blender -b -t 4 --python tools/alder-interior/bake-hemlock.py -- --source tools/alder-interior/rebuild/hemlocks.blend`
  and `Blender -b -t 4 --python tools/alder-interior/bake-banks.py -- --source tools/alder-interior/rebuild/duff-banks.blend`.
  The entrance between 0.42 and 1.87 km reuses both models, floor textures
  and scan packs. A narrow gravel seep follows sculpted ground below the
  first shelf. Retained hemlocks, younger cohorts and sunlit openings on
  the upper bank follow the same wet ground and shade masks.
- The North Fork between 1.94 and 3.23 km uses seven original Coastline GT
  Blender landforms over the existing Skagit survey. Survey-based beds,
  rills and bluffs define the wet ground, open thickets and retention
  edges. The original vine maple meshes model separate rooted stems,
  branch forks and folded palmate leaves at two levels of detail. Their
  branching and woodland-edge habitat follow the [US Forest Service vine
  maple profile](https://research.fs.usda.gov/feis/species-reviews/acecir).
  The existing soil, fern and conifer scans retain the credits above.
  Rebuild the survey forms with
  `Blender -b -t 4 --python tools/bake-alder-watershed.py -- --north-fork --source tools/alder-north-fork/rebuild/north-fork-terraces.blend`.
  Rebuild the maple packs with
  `Blender -b -t 4 --python tools/alder-north-fork/bake-maple.py -- --source tools/alder-north-fork/rebuild/vine-maple.blend`.
- For the south spur around 5.22–6.24 km, the till ledges, fractured rock
  and river-worn cut faces are original editable Blender meshes made for
  Coastline GT. They seat into the surveyed terrain. The three forms share
  existing CC0 Rock Face color and normal surfaces above, with separate
  vertex tones for damp joints and exposed layers. The adjacent mixed age
  groves and seep use the same authored contours and the credited pine,
  red-alder, fern and rock assets. The editable source is
  `tools/alder-escarpment/rebuild/glacial-cut-faces.blend`. Re-export with
  `Blender -b -t 4 --python tools/bake-alder-escarpment.py -- --source tools/alder-escarpment/rebuild/glacial-cut-faces.blend`.
- The long-route watershed sculpt is original Coastline GT work shaped on
  the existing USGS Skagit survey. Seventeen editable Blender relief grids
  define connected drainage and retention terraces. Wet gravel, shaded
  cedar benches and exposed harvest units use the same masks for terrain
  and planting. Their ground and foliage reuse the credited CC0 rock,
  leaf litter, mud and tree assets above.
  [DNR western forest stages](https://dnr.wa.gov/forest-resources/habitat-conservation-state-trust-lands/identifying-mature-and-old-forests-washington) ·
  [US Forest Service red alder ecology](https://research.fs.usda.gov/feis/species-reviews/alnrub) ·
  [North Cascades river systems](https://www.nps.gov/noca/learn/nature/rivers.htm)
  To recreate the Blender file and runtime grid, run
  `Blender -b -t 4 --python tools/bake-alder-watershed.py -- --editable /tmp/alder-watershed.blend`.
- The Divide's working timber landing, aggregate access, timber sorting gantry,
  harvested and retained tracts and four outwash hollows are original Coastline GT
  meshes and terrain edits, shaped on the credited USGS Skagit survey. They
  reuse the existing CC0 timber grain, bedrock, mud, pine and ground maps listed
  here. No factory models or reference imagery are included.
  The haul spur and till benches north of the sorting apron use original grade
  work and the same aggregate surface and tree forms.
- The newer divide groves and creek-shelf colonies are original placement and
  vary with elevation, drainage, disturbance and canopy age. Their spruce-like
  geometry uses the existing CC0 needle photos and the fern and grass meshes
  credited above. The distant tier retains radial boughs around the bole with
  fewer whorls and inner branches. Planting references include [North Cascades
  montane forests](https://www.nps.gov/noca/learn/nature/bio-diversity3.htm),
  [Pacific Northwest field photographs](https://irma.nps.gov/DataStore/FileSource/Get/2283945?filename=nccn_sup6_assn_descriptions.pdf#page=197)
  and the [US Forest Service swordfern review](https://research.fs.usda.gov/feis/species-reviews/polmun).
  The original north-bench gullies and fan profile draw on the
  [North Cascades Chilliwack River watershed landform inventory](https://irmadev.nps.gov/DataStore/Reference/Profile/2184497).
- The sorted logs and transverse sleepers are original geometry. The bark
  reuses the [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) photograph
  by Rob Tuytel and Rico Cilliers (CC0) listed in `../SOURCES.md`. The sawn ends use
  [Tree End 003](https://ambientcg.com/view?id=TreeEnd003) by ambientCG
  (Lennart Demes), [CC0](https://docs.ambientcg.com/license/).
  The 1K source color and GL normal were cropped to the interior of the
  ring, then reduced to 384 and 256 pixels for WebP. The low preset loads
  the color map alone. Run `python3 tools/bake-alder-timber.py /path/to/extracted/1k-jpg`
  with Pillow to reproduce them. The log arrangements use the
  [US Forest Service landing photographs, figures 7-16 and 7-17](https://www.fs.usda.gov/t-d/pubs/pdf/08191815.pdf#page=96)
  and the [Maybeso log deck photographs](https://research.fs.usda.gov/download/treesearch/65554.pdf#page=26)
  as visual references.

## Outwash ravines and damaged crowns

The first V98 ravines, side-cut moraine banks, and raised aprons are original geometry in the route's survey frame. The long route still uses the separately attributed USGS Skagit elevations. The mid-distance woods in that pass added irregular stands using the existing Pine Tree 01 needle photographs. Mature conifers use forked break-offs at damaged bough ends. Existing moss-covered stone instances form the earlier roadside deposits.

The south bend's 5612–5632 m rill forks and exposed till layers are original Coastline GT geometry. The slabs share the existing Alder yard derivative of Rock Face, photographed by Greg Zaal and processed by Dario Barresi, CC0. The bedrock source pack remaps the original albedo and reconstructs the tangent normal from the packed XY relief. The foot of the wash uses existing mossy stones, ferns, and the photographed deadfall already credited above. [Rock Face](https://polyhaven.com/a/rock_face) · [Bedrock conversion](../../../tools/pack-v9-cliff.py)

The foliage and deadwood shapes use field images of western hemlock, Douglas-fir and mixed-age forest as visual references. [NPS Hoh Rain Forest comparison photographs](https://www.nps.gov/olym/planyourvisit/visiting-the-hoh.htm) · [Washington DNR western hemlock field images](https://dnr.wa.gov/sites/default/files/2025-03/lm_hcp_west_oldgrowth_guide_wh_hires.pdf#page=3) · [Washington DNR Pacific silver fir field images](https://dnr.wa.gov/sites/default/files/2025-03/lm_hcp_west_oldgrowth_guide_psf_hires.pdf#page=2)

The 1.7–2.85 km approach banks, runoff channels, southern divide shoulders and mixed-age stands are original Coastline GT edits to the credited USGS Skagit terrain. The forest floor and near crowns reuse the CC0 litter, fern, mud and pine scans credited above. The outer crowns retain the solid branches of the existing Alder ridge geometry. The editable ground sections and planting groups are in [`alder-overlook.mjs`](../alder-overlook.mjs).

The return reach's eroded till fans, settling basins and gravel timber landing are original terrain and mesh work in [`alder-outwash-basin.mjs`](../alder-outwash-basin.mjs). The ledges reuse the editable Blender escarpment forms and the CC0 bedrock material credited above. The landing uses the same CC0 Pine Tree 01 bark and ambientCG Tree End 003 scans as the existing saw-log decks.

Cedar Creek's glacial ledges, runoff and planting tracts are original Coastline GT edits to the credited Skagit survey. The ledges reuse the Blender escarpment forms and existing CC0 bedrock finish. The forest floor uses the fern and leaf-litter scans credited above. The hemlock and pine models are reused, and the smaller palmate leaves and connected shoots use original Blender geometry. Generate editable terrain and maple sources locally with [`bake-alder-cedar-creek.py`](../../../tools/bake-alder-cedar-creek.py) and [`bake-cedar-creek-maple.py`](../../../tools/alder-north-fork/bake-cedar-creek-maple.py).

The upturned root plates, tapered root forks and grounded broken boles are original Coastline GT meshes. The tops stop above the forest floor, and lower roots are partly embedded in the modeled grade. They use the already credited Forest Leaves 02 colour photograph as a bark-and-litter detail. [Hoh Rain Forest windthrow and nurse logs, visual reference](https://www.nps.gov/olym/planyourvisit/visiting-the-hoh.htm)

## Truss approach and south drainage

- The three `drainwood-*` forms come from Rico Cilliers' Dry Branches Medium 01
  photoscan. Each branch was centred in metres with its underside at ground
  zero and simplified to 719–720 high-tier or 219–220 low-tier triangles.
  The original UV atlas uses 512 px photographed colour with mild source
  occlusion baked in and a 384 px OpenGL normal map. The low tier uses colour
  and its coarse mesh. [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) ·
  [1K glTF and files](https://api.polyhaven.com/files/dry_branches_medium_01) ·
  [Poly Haven CC0](https://polyhaven.com/license)
- The cobbles share Kless Gyzen's Rock Moss Set 01 meshes and maps with the
  existing alder forest floor. The silt and wood litter bands reuse Rob
  Tuytel's Forest Leaves 02 colour map. The sorted clusters, partly buried
  footing, bank-scale fragments and drainage shapes are original to Coastline
  GT. [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) ·
  [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02) ·
  [Poly Haven CC0](https://polyhaven.com/license)

To rebuild the branches, preserve the glTF download's `textures/` paths and
run `python3 tools/bake-alder-roadside.py /path/to/verified/1k-glTF` with NumPy,
Pillow and fast-simplification 0.2.0. The tool checks each input's SHA-256
against the verified official download.

## East Fork above the steel bridge

The surveyed bridge exit at 4.49–5.08 km has five original terrain meshes
for till shelves, seep hollows and the retained south incline. The terrain
bake shares the Cedar Creek sculpting tools and keeps a 24 m grade buffer,
the original truss channel and the downstream windthrow. The western
hemlock and Douglas-fir models are original branched geometry with near,
middle, and far meshes. Their needles reuse the CC0 Pine Tree 01 cutouts
described above. Existing fern, salal, soil and nurse-log scans are reused
in the new understory and have their source credits in this directory.

The editable models are under `tools/alder-east-fork/rebuild`. After edits,
the following commands rebake the runtime assets with Blender.

```sh
blender -b --python tools/bake-alder-east-fork.py -- \
  --source tools/alder-east-fork/rebuild/terraces.blend
blender -b --python tools/alder-interior/bake-east-fork-boughs.py -- \
  --source tools/alder-east-fork/rebuild/east-fork-conifers.blend
```

The forest surface-response pass reuses the packed Forest Leaves 02 and Mud Forest colour, tangent normal and roughness channels above. High-tier live conifer bark also reuses the existing 384 px Pine Tree 01 displacement derivative, credited in [terrain sources](../SOURCES.md). Needle material coverage and light response use the existing Pine Tree 01 colour and alpha; no new needle normal or roughness photograph is claimed.

### Crown and understory rebuild

Coastline GT made the branching, stem collars, slope fields and placement
code for this project. Original work remains under the project's terms.
The [Hoh Rain Forest photographs](https://www.nps.gov/olym/planyourvisit/visiting-the-hoh.htm)
informed the mixed crown and fern layers. The game contains no reference stills.

- The two hemlocks and two East Fork trees have continuous buttressed
  trunks, irregular primary branches and folded side shoots. The branch
  positions agree between tiers. The existing Pine Tree 01 images by
  Rico Cilliers and Rob Tuytel supply the photographed needles and bark.
  Runtime variation in branch spread and exposure applies to the visible
  meshes and their directional shadow geometry.
- The creek and vine maple shoots now have separate, curved leaf clusters
  with UVs for the existing [Tree Small 02](https://polyhaven.com/a/tree_small_02)
  derivative by Rico Cilliers. These are foliage proxies. Retained pines
  and alder use the [pine builder and source list](PINE-FOREST-SOURCES.md).
  The new pass grafts the primary shoots onto surviving wood after
  simplification and restores lateral growth on the mature pine.
- [Understory geometry and placement](forest-skirts.mjs) reuses the Fern 02
  and Tree Small 02 photographs above. [Forest Floor](https://polyhaven.com/a/forest_floor)
  by eye-candy.xyz and [Mossy Rock](https://polyhaven.com/a/mossy_rock)
  by Rob Tuytel supply albedo, OpenGL normals and roughness beneath the plants.
  The same surface also uses the credited leaf-litter and mud atlas.
  All Poly Haven source assets remain [CC0](https://polyhaven.com/license).
- The classic return uses five original till shelves resampled into the
  existing ground and soil field. It retains the same road elevation.

Run the following from the checkout root after editing the Blender meshes.
The scripts also generate their editable sources with `--editable` in
place of `--source`. Tree mesh coordinates use one unit of normalized height.
The stand supplies size in metres. Runtime materials supply the photography.

~~~sh
blender -b --python tools/alder-interior/bake-hemlock.py -- --source tools/alder-interior/rebuild/hemlocks.blend
blender -b --python tools/alder-interior/bake-east-fork-boughs.py -- --source tools/alder-east-fork/rebuild/east-fork-conifers.blend
blender -b --python tools/alder-north-fork/bake-maple.py -- --source tools/alder-north-fork/rebuild/vine-maple.blend
blender -b --python tools/alder-north-fork/bake-cedar-creek-maple.py -- --source tools/alder-cedar-creek/rebuild/closed-maple.blend
blender -b --python tools/bake-alder-classic-shelves.py -- --source tools/alder-interior/rebuild/classic-shelves.blend
~~~

### Forest edges and understory

Coastline GT rebuilt the hemlock and Douglas-fir boughs in Blender. The first
and second tiers have separately oriented inner and terminal shoots. Younger
trees keep their lower living branches, while mature trees have a clear bole
and heavier hanging secondaries. The two maple models now unwrap the bark
along each stem. Rebuild the editable geometry and runtime meshes with the
commands above. The mixed-age groves, fern colonies, root spacing and
bank-side grass placement in both layouts are original to Coastline GT.

- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) by Rob Tuytel
  (photography) and Rico Cilliers (model), [CC0](https://polyhaven.com/license).
  The high setting uses the 1K twig colour, opacity and OpenGL normal
  photographs. The two-column `fir-laterals.webp` registers two generations
  of shoots along curved woody axes for the Alder forest. Its matching
  `fir-sprays-normal.webp` rotates the sampled tangent vectors with those
  forks. The original `fir-sprays.webp` stays on the shorter Haruna fronds.
  Roughness is estimated from coverage and colour. These are conifer foliage
  proxies, not a species survey.
  Compact conifers share the Fir Tree 01 lateral colour and opacity atlas
  to keep the long, coarse branches porous. They omit the normal texture.
  The smaller Pine Tree 01 map remains the fallback.
- [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers,
  [CC0](https://polyhaven.com/license). `alder-boughs.webp` groups the four
  existing [photographed leaf clusters](../regions/CANOPY-SOURCES.json)
  into second-order shoots. Smaller shrubs retain the first derivative. The
  larger hardwoods use the branch half of the [existing bark atlas](../port-industrial/street-tree.source.json).
- Coastline GT authored the ditch sedges as bent individual blades with
  tapered tips, shaded roots and lighter exposed ends. The existing
  meadow tufts retain [Grass Medium 01](https://polyhaven.com/a/grass_medium_01)
  by Rob Tuytel and Rico Cilliers, [CC0](https://polyhaven.com/license).

Run `python3 tools/alder-interior/bake-sprays.py /path/to/fir-cache` with
Pillow and NumPy to rebuild the four WebP maps. It uses the same verified
Fir Tree 01 source files as the [Alpine texture packer](../../../tools/alpine-biome/pack-textures.py)
and the existing local Tree Small 02 derivative.

Coastline GT authored the new pendant lateral forks and asymmetric leaders
in the hemlock and [East Fork](../../../tools/alder-interior/bake-east-fork-boughs.py) Blender generators. Both use [the shared branch generator](../../../tools/alder-interior/bake-hemlock.py).
The revised red alder and sapling forks in both pine packs use the local
[alder generator](../../../tools/bake-alder-pines.py) and retain the four
existing CC0 pine models. [Source details and conversion steps](PINE-FOREST-SOURCES.md)
cover the pine packs.

The per-model branch sky field, clonal ground cover, hanging valley relief
and forested ridge geometry are original Coastline GT work under the project
license. The outer watershed extends the same credited USGS Skagit elevation
field using fictional glacial spurs and drainage cuts. No additional survey
or third-party imagery was incorporated.

### Red alder coppice and upper divide

Coastline GT authored the forked red alder, the younger multi-stem stool,
their UVs and all three levels of detail in Blender. The wind-bent conifer
scaffolds, coppice, fern beds, forest-floor response, ridge crowns and
fictional headwalls above the Skagit-derived terrain are also original
project work under PolyForm Strict. The upland shapes
are an artistic extension of the existing survey. No additional survey data
was used.

The two red alder forms reuse [Tree Small 02](https://polyhaven.com/a/tree_small_02)
by Rico Cilliers under [CC0](https://polyhaven.com/license), including the
existing `alder-boughs.webp` and `street-tree-bark.webp` derivatives credited
above. Compact settings reuse the existing smaller leaf clusters. The
photographs remain under their original license. No new maps are bundled.

Run from the checkout with Blender 5.3. The first command generates a packed
editable project outside the website and three `red-alder-*.bin.gz` mesh
packs. Use the second to export edited vertices and UVs. The wood and leaves
share a root origin. One Blender unit represents nominal tree height, scaled
to metres at each planting site. The ALHM packs store positive Y up.

~~~sh
blender -b -t 3 --python-exit-code 1 --python tools/alder-interior/bake-red-alder.py -- --editable /tmp/red-alder.blend
blender -b -t 3 --python-exit-code 1 --python tools/alder-interior/bake-red-alder.py -- --source /tmp/red-alder.blend
~~~

The foreground juvenile cedar uses an original continuous inner crown and
folded outer shoots by Coastline GT. Its existing Pine Tree 01 photographs,
credited above, remain CC0. The single draw still separates bark, core and
leaf coverage. Juvenile shoots use the shared foliage transmission shader.

## Alder Mill canopy and harvest blocks

Coastline GT authored the three-tier `canopy-*.bin.gz` stocks, their branching algorithms, rolled shoots, bark collars, age and moisture selection and the swale regeneration pass. They carry the project licence (PolyForm Strict in the public edition). The western redcedar, edge and veteran Douglas-fir, western hemlock and three-leader red alder are original artistic forms inspired by [Olympic forest communities](https://www.nps.gov/olym/learn/nature/forests.htm) and [USGS observations of forest structure](https://www.usgs.gov/geology-and-ecology-of-national-parks/ecology-olympic-national-park). No reference photographs are redistributed.

The Blender stock and runtime meshes reuse the existing [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) shoots by Rob Tuytel and Rico Cilliers, [Tree Small 02](https://polyhaven.com/a/tree_small_02) hardwood photos by Rico Cilliers, the existing [tree bark atlas](../port-industrial/street-tree.source.json) and [pine bark](../SOURCES.md). These photographs retain [CC0](https://polyhaven.com/license). They model small shoots and bark along actual branches, with coverage, species proxies and high-tier relief as detailed above. No new photographic derivatives are required.

Run from the project root with Blender 5.3. The three runtime packs store unit-height Y-up stems, normals and bark/branch UVs in ALPN. The driver scales them in metres on the surveyed ground. The optional editable Z-up scene has a row for each LOD, packed photographs and separate bark and foliage objects for every stock.

~~~sh
blender -b -t 4 --factory-startup --python-exit-code 1 --python tools/alder-interior/bake-canopy.py -- --editable /path/to/canopy.blend
~~~
