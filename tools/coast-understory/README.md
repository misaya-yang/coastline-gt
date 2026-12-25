# Rebuild the coast understory

`sources.json` records the vendor URLs and digests for both original CC0 glTF kits. Fetch the listed files into separate `grass_bermuda_01` and `searsia_lucida` directories, using the recorded relative filenames. Confirm the byte count and SHA-256 before importing. All runtime files load locally.

From the repository root, point `BLENDER` to Blender and `plant_sources` to the folder holding both source directories. Pillow is needed for the texture pass.

```sh
"$BLENDER" -b --disable-autoexec --python-exit-code 1 --python tools/coast-understory/bake.py -- \
  blender "$plant_sources" assets/terrain/coast-understory \
  --blend tools/coast-understory/rebuild/coastal-understory.blend
python3 tools/coast-understory/bake.py textures "$plant_sources" assets/terrain/coast-understory
```

The editable Blender file packs the licensed image maps and shows the near and middle groups in separate rows. The hidden source collection keeps the unmodified geometry and UVs. In the scene Z is up. The runtime export uses X, Z, −Y from Blender and preserves the root datum and UVs in metres.
