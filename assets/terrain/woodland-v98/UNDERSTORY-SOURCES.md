# Alder Mill shrub beds

The two shrub forms are **Shrub 02** by **Rico Cilliers**, licensed **CC0 1.0** by Poly Haven. The shapes stand in for upright and spreading evergreen understory plants in the Coast Ranges. Local derivatives retain the branching geometry, widen and gently grade the individual leaves, seat each stem at ground level, and quantize the indexed geometry. The texture combines the diffuse and cutout maps in one sRGB atlas. [Poly Haven asset](https://polyhaven.com/a/shrub_02) · [License](https://polyhaven.com/license)

| File obtained directly from Poly Haven | SHA-256 |
| --- | --- |
| [Original Blender file](https://dl.polyhaven.org/file/ph-assets/Models/blend/1k/shrub_02/shrub_02_1k.blend) | `56d0a66207ade193224ec2f1ca1996d35b415ec0fc3ec8fdd17574629d0ace7b` |
| [Diffuse JPG](https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/shrub_02/shrub_02_diff_1k.jpg) | `9956eff294034d70516d867e9668428a23d782feb3d4c34061dce5e44bacd5a8` |
| [Alpha PNG](https://dl.polyhaven.org/file/ph-assets/Models/png/1k/shrub_02/shrub_02_alpha_1k.png) | `5c2c31bac311051db77443e1780078403c2df0a832c40fe6ed7bcd982695cdf0` |

To rebuild, pass `-- assets/terrain/woodland-v98` to Blender with the source file open in background mode and [`bake-alder-shrubs.py`](../../../tools/terrain/bake-alder-shrubs.py) as its Python script. Use `python3 tools/terrain/bake-alder-shrubs.py --atlas ORIGINAL_TEXTURES assets/terrain/woodland-v98` with Pillow for the combined texture. The local geometry packs gzip the engine's existing CLDG format. The full texture and meshes total 280 KiB. Low settings fetch 171 KiB and use only the lower-detail meshes. The shrub pass uses at most four instanced draws and 50,840 source triangles on high, or two draws and 25,416 triangles on low. The floor reuses the licensed fern and grass assets already documented in [CREDITS.md](CREDITS.md).

The arrangement follows the Pacific Northwest associations of fern, shrubby ground cover and conifer canopy. Wet draws use grouped ferns and low spreading shrubs. Shaded shelves under older stands favor taller, narrower forms and smaller shoots. Open cutting margins carry low sedges with scattered shrubs. The slope, nearby stone and trunk footprints, and engineered clear zones constrain placement. [USGS vegetation association](https://data.usgs.gov/usnvc-explorer/unitDetails/942421) · [US Forest Service salal review](https://research.fs.usda.gov/feis/species-reviews/gausha)
