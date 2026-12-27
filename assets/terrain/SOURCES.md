# Photographic coastal scenery

These are actual, locally bundled derivatives of Poly Haven **CC0** assets: no marketplace login, remote requests or commercial game files are needed to play. Upstream download MD5s were verified against each asset’s `/files/` JSON. The build does not claim the procedurally shaped coastline or tree skeletons are themselves scans.

| Original source | Shipped use | Derivative |
|---|---|---|
| [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02), photography/processing Rob Tuytel, cleanup Rico Cilliers | Primary geological ledges | 1,291,146-triangle source simplified in Blender to 1,700 / 159 triangle tiers; keep original photographed UVs and normal map; 1K colour / 512px normal; starts from a 10.45 m long surveyed shelf. Ginestre fits the rigid placement of both tiers to the rendered ground or the separate cape mesh at load time. |
| [Coast Land Rocks 01](https://polyhaven.com/a/coast_land_rocks_01), Poly Haven | Seaward faces and steep inland outcrops | Normalize diffuse colour for per-vertex geology; preserve fine albedo, micro normals and real roughness. 1K / 512px. |
| [Grass Path 3](https://polyhaven.com/a/grass_path_3), Rob Tuytel | Inland terrain, pasture, gravel-worn verges | Normalize diffuse colour for macro habitat tint and bake normal XY and roughness into a single 512 px texture. |
| [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), modeling Rico Cilliers, photography Rob Tuytel | Three close native tuft geometries (40, 310 and 340 triangles) | Original mesh, UVs, photographed green/dry atlases and alpha; crop by draw distance, group by sector, and avoid the road. |
| [Pine Tree 01](https://polyhaven.com/a/pine_tree_01), modeling Rico Cilliers, photography Rob Tuytel | Pine crown sprays and bark | Extracted a photographed needle-covered twig from the official alpha atlas. Four authored sprig arrangements; original diffuse and displacement convert to 512px bark, 384px relief. Native timber/trunks remain original procedural geometry. |

[Poly Haven asset license (CC0)](https://polyhaven.com/license). `.geo` is our compact local indexed mesh representation; verify with `node tests/world/test-coastal-assets.mjs`. All derivatives are sampled in metres, with source images only, no cold-load third party dependencies.

Local dry lap (without a renderer): `node tests/world/dry-lap.test.mjs` validates actual file presence, all placement/LOD files, expected shader substitutions and include resolution. It does not measure GPU FPS or prove final screenshot appearance.

V9 adds 13 more photographic PBR materials, six independent HDR captures and regional landmarks. See [the regional photography ledger](regions/README.md), with exact checked source files in [SOURCES.json](regions/SOURCES.json).

V9 Akina canopy: CC0 [Tree Small 02](https://polyhaven.com/a/tree_small_02) textured half-edges and photographed broad leaves (Rico Cilliers), packed into a 768×192 four-sprig atlas. See [source hashes](regions/CANOPY-SOURCES.json). Bayin gorge wall ledges reuse the original 1,700-triangle level and UV maps from Coast Land Rocks 02.

## Canopy forms and lighting

The Ginestre stone-pine skeleton retains its spreading crown at both distances. Akina has
two original narrow sugi forms, and Alder Mill's original fir and cedar foliage has been
reshaped into uneven, pitched branchlets. The trees reuse the credited local atlases and bark.
The needles are photographic cutouts originally authored by Rico Cilliers and photographed
by Rob Tuytel. The sugi uses a local recomposition of these CC0 pine needle photographs.
[Pine Tree 01](https://polyhaven.com/a/pine_tree_01) · [Alder bough derivation](woodland-v98/CREDITS.md)

The reference photographs and species descriptions informed crown position, trunk clearance
and stand structure. Reference photos are not distributed with the game.
[European Atlas of Forest Tree Species, stone pine](https://forest.jrc.ec.europa.eu/media/atlas/Pinus_pinea.pdf) ·
[NParks, Japanese cedar](https://www.nparks.gov.sg/florafaunaweb/flora/3/3/3317) ·
[US Forest Service, coast Douglas-fir](https://research.fs.usda.gov/feis/species-reviews/psemenm) ·
[US Forest Service, Pacific Northwest conifer stands](https://research.fs.usda.gov/download/treesearch/63672.pdf#page=3)

The renderer estimates light through a thin leaf with the light direction, view direction
and the same visibility used for direct illumination. Exposure inside the crown uses a
separate geometric term. Atmospheric lighting, shadow maps and the headlight cookie
remain inputs to the existing rendering pipeline.
[Tiago Sousa, vegetation shading, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)

Alder Mill and Akina's shoulder belts reuse a 310-triangle grass tuft and licensed
photo atlas from [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), by Rico
Cilliers and Rob Tuytel (CC0). The game scales dry clumps and longer sheltered grass
separately and sets each root on its rendered terrain triangle. Planting and culling
are route-local. No duplicate geometry or texture file is distributed.

Fern and moss-stone clusters in the Akina and Alder Mill roadside layer reuse the
bundled decimated [Fern 02](https://polyhaven.com/a/fern_02) by Rob Tuytel (scanning)
and Rico Cilliers (modeling) and [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01)
by Kless Gyzen, both CC0.
The game resizes and roots the meshes against its terrain, retaining their UVs
and the photographed surface detail. File provenance and packed derivatives are
in [the regional scan manifest](regions/V95-ROCK-SOURCES.json).
On the Haruna east descent, the same packs supply two sizes of embedded talus
and bracken around the gullies. The meshes keep their photographed UVs.

The east-descent concrete lattice and steel anchor plates are original geometry.
Its spacing and exposed soil pockets use Japanese road slope treatments as
visual reference. No reference images are included.
[MLIT roadside slope protection](https://www.mlit.go.jp/road/bosai/bosai_gensai02.html) ·
[MLIT slope-frame field report](https://www.hrr.mlit.go.jp/library/happyoukai/R3/e/e-09.pdf)

## Road cuts, embankments and freight yards

The Haruna frame beams, anchor heads, planted backfill and local erosion
profile are original Coastline GT geometry. The damp concrete reuses the
selected route’s existing ground scan. Exposed volcanic, woodland and alpine
blocks use the local weathered stone form with a support test against the
drawn hillside. These authored landforms are independent of the measured
[regional elevation and material sources](regions/README.md).

The cold store, workshops, receiving stages, service lanes and both stationary
tractor trailers are original Coastline GT work. The loading sites reuse the
existing [harbour scans and ISO containers](architecture95/SOURCES.json).

## Ginestre north fields

The north ascent uses original plot layouts, stone courses and planting plans.
Slope stands reuse the Blender pine meshes by Rico Cilliers, the original
Coastline GT broadleaf branch forms, and their credited CC0 foliage photography.
The broadleaf shapes are local woodland stand-ins. Crown dimensions and
placement vary by exposure and terrain grade. [Woodland asset sources and rebuild details](woodland-v98/PINE-FOREST-SOURCES.md)

The unmanaged field edges reuse the adapted Bermuda grass and Searsia shrub
geometries. The field walls and soil reuse the existing road masonry and coastal
ground scans. [Coastline understory credits](coast-understory/CREDITS.md)
