# Bayanbulak graminoid models

Coastline GT original geometry, pigments, growth forms and level-of-detail revisions, authored in Blender with `tools/bayin/graminoids.py`. Six plant families model needle grass, fescue, short mixed meadow grass, sedges, rushes and low sward on damp banks. Each family has two forms. Each form has a full model, a medium model and a distant mesh made of fewer broad leaves and seed heads. The files contain no downloaded textures or meshes. These artistic interpretations follow the grassland and marsh community descriptions in [Tian Shan Montane Steppe and Meadows](https://www.oneearth.org/ecoregions/tian-shan-montane-steppe-and-meadows/) and the community survey table in the [CAS Institute of Geographic Sciences and Natural Resources Research annual report](https://www.lreis.ac.cn/en/AU/AR/202006/P020250317389305161858.pdf#page=52).

The underlying meadow keeps the existing [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) 90 m scan by Amal Kumar. The original separate roadside layer uses [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) by Rico Cilliers and Rob Tuytel. Both Poly Haven assets are [CC0 1.0](https://polyhaven.com/license). Source dimensions, processing and credited files remain in [Bayanbulak terrain notes](../README.md) and [vegetation sources](../../SOURCES.md).

The runtime loads one tier of local indexed GLB. It uses authored vertex colours, no leaf textures. The high file contains all three levels and the low file contains medium and distant meshes. Runtime batches locate the plants on the rendered surface, use the existing surveyed drainage and water level, and choose detail by distance. The active river banks also receive separate terrain-conforming silt skins. Each editable authoring collection keeps plants at metre scale and separates near, mid and far levels on the staging plane. Exports return their origins to the root plane for instancing.

Rebuild from the repository root using Blender 5.3.

```sh
~/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --python-exit-code 1 --python tools/bayin/graminoids.py -- \
  --output assets/terrain/bayin/vegetation \
  --blend assets/terrain/bayin/vegetation/rebuild/graminoids.blend
```

## Slope-foot colonies

Coastline GT contributors authored the original needlegrass, short fescue and foxtail forms with [pasture-clumps.py](../../../../tools/bayin/pasture-clumps.py). Generate the local Blender input with `--blend` before using `--input`. The leaf strips have folded ribs and taper to individual tips. The upright stems use tubular sections, with separate needle awns, open fescue panicles and bristled foxtail heads. Each species has two modeled variants, with three unequal basal crowns and metre-scale near, middle and far meshes. The near and middle polygons retain the visible stalk and seed shape. The lowest tiers simplify the foliage further and use fewer placements.

From 3.97 to 5.20 km and across the southern saddle at 5.27–6.65 km, the original models grow in groups fitted to the rendered slope, surveyed catchments, exposed gravel and shelter. The terrain beneath the groups reuses the existing CC0 [Withered Grass](https://polyhaven.com/a/withered_grass) scan by Charlotte Baglioni and [Rocky Gravel](https://polyhaven.com/a/rocky_gravel), photographed by Dimitrios Savva and processed by Dario Barresi. The shader samples albedo, packed normals and roughness in world metres. Small exposed clasts reuse the project's credited [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) scan by Kless Gyzen. The [regional texture provenance](../../regions/README.md) records the source processing and exact files.

```sh
~/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --python-exit-code 1 --python tools/bayin/pasture-clumps.py -- \
  --input assets/terrain/bayin/vegetation/rebuild/pasture-clumps.blend \
  --output assets/terrain/bayin/vegetation
```

To regenerate the original editable geometry, replace `--input` with `--blend` and pass the Blender output path. Preserve the model names and root plane when editing the saved meshes.

## Wind-shaped tussocks

Coastline GT contributors authored the metre-scale `tussocks.glb` geometry, UV layout, pigments, wind deformation, shoulder seating and drainage-based distribution under PolyForm Strict. The two forms have six overlapping, curved leaf fans with different origins, lean and crown heights. The close geometry includes tapered blades, tubular stems and branched spikelets. The middle tier retains fewer individual blades and one flowering culm. The outer tier keeps the pleated leaf groups. The lower graphics setting uses only the middle and outer meshes.

The game reuses four leaf groups from the existing [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) atlas by Rico Cilliers and Rob Tuytel, licensed under [CC0 1.0](https://polyhaven.com/license). The botanical photograph supplies fine luminance and opacity. The shoulder uses the existing 2 m [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) photograph by Dimitrios Savva, processed by Jenelle van Heerden, also CC0. An additional world-space orientation of the same scan breaks up the grass and silt contact. [Vegetation record](../../SOURCES.md) · [Gravel provenance](../../../road/credits.json)

The distribution follows [Bayanbulak grassland and marsh photographs](https://english.ts.cn/system/2025/07/04/036967377.shtml) and the habitat references above. The [public grassland driving reference](https://forza.net/news/exploring-forza-horizon-5-biomes-and-seasons) informed the change in visual scale with distance. None of the reference photography or game imagery is included.

The GLB axes follow glTF conventions with Y up, the root plane at 0 m and linear vertex colours. For a standalone viewer, use `assets/terrain/verge-grass.webp` as sRGB with linear opacity on the first UV set where U exceeds 0.01. The untextured stems have U equal to zero. The editable Blender project packs the opacity reference. The web export loads the existing game texture separately.

Rebuild with Blender 5.3 from the repository root. Keep the editable project outside the published site. To repack an edited project, replace `--blend` with `--input` and preserve the named meshes, first UV layer and root plane.

```sh
"$BLENDER" -b --factory-startup --python-exit-code 1 \
  --python tools/bayin/tussocks.py -- --output assets/terrain/bayin/vegetation \
  --blend "$WORK/tussocks.blend"
```
