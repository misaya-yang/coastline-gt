# Haruna woodland

The game uses original woodland layouts fitted to the fictional Akina route. Terrain slope, root support and habitat around the road cuts determine the position of each plant. The outer forest uses the installed Haruna survey surface.

## References

- The [Gunma Museum of Natural History survey of Sōma-yama and Kuroiwa](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report44-5.pdf#page=15) documents Japanese oak woodland with maple, hornbeam and Nikkō dwarf bamboo, as well as open slopes and rocky habitat. The survey informed the composition of the upper mixed stands.
- The museum’s [West Haruna rare-plant survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report37-7.pdf#page=3) describes cedar and larch plantations alongside secondary oak and red pine woods on the lower slopes. The game interprets the separation between planted and mixed compartments along the route.
- The [Gunma Prefecture Haruna trail description](https://www.pref.gunma.jp/page/1189.html) describes cedar and cypress on the lower trail. The game uses straight cedar boles with deeper, uneven foliage skirts and denser, wider cypress crowns.
- [Japan Tohge Project’s Haruna hairpin photographs](https://www.tohge-project.jp/tohge/?id=7) and the [JAF Route 33 drive](https://jafmate.jp/drive/driveroute_20231120.html) informed the continuity of the roadside forest, its openings and the relationship between cover and guardrails. These photographs remain separate from the shipped assets.
- The [Gunma Museum’s Numano-hara mowing survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/bcd9a5c3c36c0cf2d4b9cfeedd1fbb24.pdf) records dwarf bamboo and silvergrass together at the transition from the meadow to secondary woodland. Use these colonies in discontinuous glades on the return and damp slopes below planted stands. The game’s route and habitat boundaries are original.

## Runtime assets

Coastline GT modeled five crown forms in Blender. The three deciduous trees represent Japanese oak, maple and hornbeam habits. Two evergreen specimens represent Japanese cedar and hinoki cypress. Modeling includes tapered trunks, attached roots and irregular branching. The leaf materials use these bundled photographs as approximate foliage references:

- [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers, CC0. The crown uses the existing derivative called `akina-broadleaf.webp`, recorded in the [canopy ledger](../regions/CANOPY-SOURCES.json). The two-part bark atlas reuses the [Meridian derivative](../port-industrial/street-tree.source.json).
- [Pine Tree 01](https://polyhaven.com/a/pine_tree_01), photographed by Rob Tuytel and modeled by Rico Cilliers, CC0. The bark and backup needle atlas reuse the [bundled conifer derivatives](../woodland-v98/CREDITS.md).
- [Fir Tree 01](https://polyhaven.com/a/fir_tree_01), photographed by Rob Tuytel and modeled by Rico Cilliers, [CC0 1.0](https://polyhaven.com/license). Coastline GT reused the two photographed branchlet crops in `woodland-v98/fir-sprays.webp` as a needle material proxy for the Japanese cedars and hinoki. The [atlas packer](../../../tools/alder-interior/bake-sprays.py) reads the CC0 twig color and coverage sources in the [Alpine ledger](../alpine-biome/CREDITS.md).
- `ridge-atlas.webp` is a Blender render of four authored crowns from four different angles. It carries transparent cutouts and diffuse color. The runtime applies light, exposure and fog to the atlas. The ridge group keeps each view plane at a fixed angle to the world.
- `woods.bin.gz` and `woods-light.bin.gz` contain two indexed meshes per species in order of oak, maple, hornbeam, cedar and cypress. Each record is prefixed with a little-endian byte count. Geometry is stored in the project’s existing coastal mesh format. The lighter file uses the same trunk line and crown dimensions.
- Bamboo-grass clumps, underbrush, foliage litter and twig fragments use original geometry. Slope litter uses modeled folded leaves. Fallen trunks reuse the documented [bark and relief textures](../woodland-v98/CREDITS.md).
- Coastline GT’s updated shade maple, plantation sugi, dwarf bamboo and silvergrass are original Blender meshes under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The maple spreads several independently rooted leaders, the taller sugi has a bare lower bole and recurved branch sprays, and the two grasses use solid culms, folded blades and modeled panicle branches. The two canopy models inherit the CC0 photo derivatives documented above, with the existing pine-bark derivative as a sugi bark proxy. The grasses use vertex pigments with no external images. `biomes-high.bin.gz` and `biomes-low.bin.gz` contain only the two understory meshes and are requested only by Akina, after the regional ground is available. Lower-detail meshes keep the same planting positions.

## Rebuild

```sh
Blender --background --python tools/haruna-flora/bake.py -- assets/terrain/haruna-flora /path/to/working-folder
python3 tools/haruna-flora/pack.py /path/to/working-folder assets/terrain/haruna-flora/ridge-atlas.webp
Blender --background --python tools/haruna-flora/biomes.py -- /path/to/working-folder assets/terrain/haruna-flora
```

The packer uses Pillow, NumPy and SciPy. Blender 5.3 produces `haruna-woodland.blend` and raw atlas views. The biome baker writes the editable `haruna-biomes.blend` and `haruna-biomes.glb` with the four original plant forms to the working folder. Runtime assets stay in this directory.

## Upper switchbacks and west return

Coastline GT authored the young and self-pruned mature sugi, forked
mizunara oak, shade-maple thickets, bedrock contacts and raised litter aprons
in Blender 5.3.1. The high and reduced shapes share the same main branches,
root positions and compartment boundaries. [Gunma’s Haruna trail guide](https://www.pref.gunma.jp/page/1189.html#plant)
and [the Sōma-yama and Kuroiwa survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report44-5.pdf#page=15)
were used for forest structure and species. The drainage collars fit three
fictional outlets already present on the route. Photography is reused as a
material proxy, with no photographic landmarks shipped from those references.

- Sugi uses the Pine Tree 01 bark and height and Fir Tree 01 tips credited above. Bark is sampled at a consistent longitudinal scale across the different-sized specimens. Oak and maple reuse the existing [Tree Small 02](https://polyhaven.com/a/tree_small_02) leaf derivative and [attributed bark atlas](../port-industrial/street-tree.source.json).
- Rock pores come from ray samples of [Mountainside](https://polyhaven.com/a/mountainside), by Dario Barresi and Rico Cilliers, CC0. The stone uses the existing [Rock Face](https://polyhaven.com/a/rock_face) diffuse and normal derivative by Greg Zaal and Dario Barresi. The duff uses Rob Tuytel’s [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02) CC0 albedo, with red/green tangent normal and blue roughness on high only. [Derivative ledger](../woodland-v98/CREDITS.md)

Rebuild the editable Blender scene and the two instanced mesh packs from the repository root:

```sh
mkdir -p /tmp/haruna-woodland
blender -b --python-exit-code 4 -P tools/haruna-flora/shoots.py -- /tmp/haruna-woodland/haruna-shoots.blend
python3 tools/haruna-flora/pack.py --shoots /tmp/haruna-woodland assets/terrain/haruna-flora
blender -b --python-exit-code 4 -P tools/haruna-flora/old-growth.py -- \
  /tmp/haruna-woodland assets/terrain/haruna-flora
```

The first 0.18–1.54 km reuses the same authored sugi, oak and maple, with
wetted litter and andesite seated in the upper switchback gullies.
`switchback-woods.mjs` defines the original compartments, scree pockets and
collars at the existing drainage heads. It loads the already credited
asset packs and materials through the existing Haruna woodland loader.

### Roadside crowns and hardwood shoots

Coastline GT remodeled the young and mature boles, root spread, directional
forks and hanging sprays in the two old-growth packs and the four cedar
growth forms in `haruna-cedar.mjs`. The reduced meshes keep a supporting woody twig for each surviving leaf spray.
The distribution follows the forest
edge and sheltered lower shoulders. [Kiyuu’s Haruna road photograph](https://note.com/kiyuu_s/n/n995bd1e2c727)
was used for roadside scale and woodland gaps. No part of the photograph
is distributed.

The small twig clusters in `hardwood-shoots.webp` are orthographic bakes
of four original branching meshes. Their leaves and bark use the existing
[Tree Small 02](https://polyhaven.com/a/tree_small_02) derivatives by
Rico Cilliers, [CC0](https://polyhaven.com/license), as identified in the
[bark source record](../port-industrial/street-tree.source.json).
The clusters are mapped to individual forked sprays on the oak, maple
and hornbeam models. Both tiers retain the structural branches.

### Road cut regeneration

Coastline GT rebuilt the oak, maple, hornbeam, sugi and hinoki meshes
and their reduced tiers with Blender 5.3.1. Their terminal shoots now
attach directly to tapered twigs. The mature and young cedars have
separate upper whorls and curved secondary sprays. The hairpin cedars
use the same upright and hanging growth pattern on a separate procedural
skeleton. Sasa leaves fold along the midrib and taper to a point.
These original mesh derivatives retain [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Rebuild the shoots before the two mesh packs and ridge renders with the
commands above. The editable inputs are the scripts, existing scan
derivatives and [planting plan](biomes.mjs). The same plan checks both
road legs and the concrete drainage clearances. The reference for the
woodland edge was [Japan Tohge Project's Haruna bend](https://www.tohge-project.jp/tohge/?id=7).
The reference photo stays outside the game.

### Crown exposure and coppice

Coastline GT rebuilt the asymmetric oak, hornbeam and cedar branches,
lower maple pockets and the ridge atlas with the Blender scripts above.
The folded sprays in both geometry tiers measure sky visibility against
the detailed crown over sixteen upper-hemisphere rays. The editable
Blender mesh exposes this as the point attribute `Canopy sky gap`. Only
Haruna foliar meshes use byte 9 of each CLDG vertex for this fraction.
The new geometry and atlas derivatives retain [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The close cedar branches also use the existing [Fir Tree 01](https://polyhaven.com/a/fir_tree_01)
OpenGL normal derivative `woodland-v98/fir-sprays-normal.webp`, from the
photography by Rob Tuytel and model by Rico Cilliers. See the [woodland
source notes](../woodland-v98/CREDITS.md#forest-edges-and-understory).
No new reference media is distributed.

### Forest margin and overhanging oak

Coastline GT rebuilt the oak leaders, sugi and maple skeletons and the
folded tips in both Blender packs. `hardwood-shoots.webp` contains
the unlit colour and alpha of four new forks. `hardwood-normal.webp`
stores their orthographic surface normals in linear data space
(+X right, +Y up, +Z toward camera). The high tier uses the normals on
the close broadleaves. The photographic inputs are the same CC0
[Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers
and [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) by Rob Tuytel
and Rico Cilliers. The new geometry and maps retain [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Build the shoots and close stands first, using the commands above.
Then run `bake.py` and `pack.py` under Rebuild to regenerate both woodland
tiers and the ridge atlas. The packer uses Python 3.11 or later. The
editable Blender scenes and intermediate PNGs remain outside the site.

The forest-edge planting uses the [Haruna bend photographs](https://www.tohge-project.jp/tohge/?id=7)
for reference. Sasa and silvergrass use the existing Blender plants.
They follow the final bank triangles and leave the drainage channels open.
