# Haruna woodland

The game uses original woodland layouts fitted to the fictional Akina route. Terrain slope, root support and habitat around the road cuts determine the position of each plant. The outer forest uses the installed Haruna survey surface.

## References

- The [Gunma Museum of Natural History survey of Sōma-yama and Kuroiwa](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report44-5.pdf#page=15) documents Japanese oak woodland with maple, hornbeam and Nikkō dwarf bamboo, as well as open slopes and rocky habitat. The survey informed the composition of the upper mixed stands.
- The museum’s [West Haruna rare-plant survey](https://www.gmnh.pref.gunma.jp/wp-content/uploads/report37-7.pdf#page=3) describes cedar and larch plantations alongside secondary oak and red pine woods on the lower slopes. The game interprets the separation between planted and mixed compartments along the route.
- The [Gunma Prefecture Haruna trail description](https://www.pref.gunma.jp/page/1189.html) describes cedar and cypress on the lower trail. The game uses straight cedar boles with deeper, uneven foliage skirts and denser, wider cypress crowns.
- [Japan Tohge Project’s Haruna hairpin photographs](https://www.tohge-project.jp/tohge/?id=7) and the [JAF Route 33 drive](https://jafmate.jp/drive/driveroute_20231120.html) informed the continuity of the roadside forest, its openings and the relationship between cover and guardrails. These photographs remain separate from the shipped assets.

## Runtime assets

Coastline GT modeled five crown forms in Blender. The three deciduous trees represent Japanese oak, maple and hornbeam habits. Two evergreen specimens represent Japanese cedar and hinoki cypress. Modeling includes tapered trunks, attached roots and irregular branching. The leaf materials use these bundled photographs as approximate foliage references:

- [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers, CC0. The crown uses the existing derivative called `akina-broadleaf.webp`, recorded in the [canopy ledger](../regions/CANOPY-SOURCES.json). The two-part bark atlas reuses the [Meridian derivative](../port-industrial/street-tree.source.json).
- [Pine Tree 01](https://polyhaven.com/a/pine_tree_01), textures photographed by Rob Tuytel from an asset modeled by Rico Cilliers, CC0. Evergreen twig photos and bark reuse the [bundled conifer derivatives](../woodland-v98/CREDITS.md).
- `ridge-atlas.webp` is a Blender render of four authored crowns from four different angles. It carries transparent cutouts and diffuse color. The runtime applies light, exposure and fog to the atlas. The ridge group keeps each view plane at a fixed angle to the world.
- `woods.bin.gz` and `woods-light.bin.gz` contain two indexed meshes per species in order of oak, maple, hornbeam, cedar and cypress. Each record is prefixed with a little-endian byte count. Geometry is stored in the project’s existing coastal mesh format. The lighter file uses the same trunk line and crown dimensions.
- Bamboo-grass clumps, underbrush, foliage litter and twig fragments use original geometry. Slope litter uses modeled folded leaves. Fallen trunks reuse the documented [bark and relief textures](../woodland-v98/CREDITS.md).

## Rebuild

```sh
Blender --background --python tools/haruna-flora/bake.py -- assets/terrain/haruna-flora /path/to/working-folder
python3 tools/haruna-flora/pack.py /path/to/working-folder assets/terrain/haruna-flora/ridge-atlas.webp
```

The packer uses Pillow, NumPy and SciPy. Blender 5.3 produces the editable `haruna-woodland.blend` and raw atlas views in the working folder. Runtime assets stay in this directory.
