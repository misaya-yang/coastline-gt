# Alder Mill woodland assets

| Runtime form | Source and scope |
| --- | --- |
| Seedling | Model by Rico Cilliers and photographs by Rob Tuytel, CC0. Uses original specimen A branches and the placement of its foliage. [Pine Sapling Small](https://polyhaven.com/a/pine_sapling_small) |
| Young pine and shelter pine | Model by Rico Cilliers and photographs by Rob Tuytel, CC0. Uses original specimens A and C, retaining different trunk and branch architecture. [Pine Sapling Medium](https://polyhaven.com/a/pine_sapling_medium) |
| Mature pine | Model by Rico Cilliers and photographs by Rob Tuytel, CC0. Uses specimen A for the tall, open pine form. [Pine Tree 01](https://polyhaven.com/a/pine_tree_01) |
| Red alder and alder regrowth | Original Coastline GT stem, branch and leaf-support geometry. Uses CC0 photographs by Rico Cilliers through the existing akina-broadleaf atlas. The original alder shapes follow open, ascending branching and uneven regrowth. [Tree Small 02](https://polyhaven.com/a/tree_small_02), [US Forest Service red alder silvics](https://research.fs.usda.gov/silvics/red-alder) |
| Forest mineral soil and mud | Soil photographs by eye-candy.xyz, CC0. Blends the 2.35 m scanned soil with the existing Forest Leaves 02 duff. Packs albedo, OpenGL XY normals and roughness into the woodland floor atlas with wrap gutters for each quadrant. [Mud Forest](https://polyhaven.com/a/mud_forest) |

The Blender conversion simplifies connected pine wood geometry, selects original twig-cluster placements across height and depth, and wraps the shipped bough photographs onto folded sprays. Live crowns remain instanced on the terrain. The two original red alder forms reuse these batches and replace selected larger specimens of the river-broadleaf proxy on wet shelves. Existing understory and downed wood scans retain their own credits. [Poly Haven asset license](https://polyhaven.com/license)

## Recreate the runtime assets

Place the 1K exports in folders named for each source. The pine builder uses the Pine Tree 01 and Pine Sapling Medium .blend exports, and the Pine Sapling Small .gltf and .bin. Existing game textures supply the bark and foliage atlases.

~~~sh
Blender -b --factory-startup -t 4 --python tools/bake-alder-pines.py -- "$source" --editable "$editable"
python tools/bake-alder-mud.py "$source/mud_forest" "$source/mud_forest.files.json"
~~~

The Blender script writes two gzip packs. High quality loads both packs. Low quality loads the shared far pack. The optional .blend and .glb contain editable LOD meshes with their game bark and leaf assets. The forest-floor atlas uses one sampler. Its additional source inputs are the Mud Forest 1K JPG diffuse, OpenGL normal and ARM pack. [Mud Forest API receipt](https://api.polyhaven.com/files/mud_forest)

| Source file | SHA-256 |
| --- | --- |
| pine_tree_01_1k.blend | db517cc486475860f308b8064673b841fee6f9ad2986446d8e02d1b81b22284d |
| pine_sapling_medium_1k.blend | 2878214412c985b91ff9cde7c6c3756cdb4bbc59864d39df33ac7f0bfffb4c96 |
| pine_sapling_small_1k.gltf | f358c01926861dd082f32dba60f7c9fba232b585a985cf38c0d2229eecf4bc48 |
| pine_sapling_small.bin | b4d2fc73d53f1d8717eb5ef9a2c66957d2a53152787e543aace88fcd6fca94ef |
| mud_forest_diff_1k.jpg | 6b874ef298dd06671624032311e0dd1456251a92e396883852bf5ec75cd099eb |
| mud_forest_nor_gl_1k.jpg | 7ccce706a05d804ecf961c4c6be2ab5f496e717e05b13bd87fa086c9e082c3cf |
| mud_forest_arm_1k.jpg | 5c2e4a8ab7146f98350d11de3c6a3032741509a7ac8aaf5c34b8277fb23d568b |

## Shelter pine upper forks

Coastline GT rebuilt the three upper forks on Pine Sapling Medium C, credited
above. The repair splits the retained trunk at shared attachment points,
tapers each limb along the original model's growth direction and seats its
folded needle shoots on the bark rings. The three levels of detail keep
the same branch origins. The existing CC0 bark and foliage maps are unchanged.

A full source conversion includes the repair. To rebuild only this form
with Blender 5.3, recover the two original ALPN packs in a separate directory
from the earlier public revision. The packer checks both input hashes to
prevent applying the repair twice.

~~~sh
source_dir=$(mktemp -d)
for file in pine-detail.bin.gz pine-far.bin.gz; do
  git show "4f36edec1b14a4379dd992101ebc89f6360c95f2:assets/terrain/woodland-v98/$file" > "$source_dir/$file"
done
blender -b --factory-startup --python-exit-code 1 --python tools/bake-alder-pines.py -- "$source_dir" --shelter-only --editable "$source_dir/editable"
~~~

The two runtime packs are written to this asset directory. The optional
editable Blender project and glTF export stay outside the game package.
