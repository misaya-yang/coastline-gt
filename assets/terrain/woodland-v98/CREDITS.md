Alder Mill's four tree forms, LOD geometry, canopy layering and seed layout are original.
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

## Creek banks, nurse logs and clearings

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
