# Rebuild the coastal sections

Use Blender 5.3.1, Python 3.9+ and cwebp. Source downloads go to a directory outside the repository. The preparation tool verifies all files against the [pinned source manifest](../../assets/terrain/scanned-outcrops/sources.json) before use.

```sh
python3 tools/scanned-outcrops/prepare.py /tmp/coastal-cliff-01 --download \
  --blender "$HOME/Applications/Blender.app/Contents/MacOS/Blender" \
  --blend assets/terrain/scanned-outcrops/rebuild/coastal-cliff-sections.blend
node tools/scanned-outcrops/verify.mjs
```

`sections.py` contains the cut planes and the triangle counts. Its generated catalog includes sample distances measured in both directions between the full cut and each simplified mesh. The game loads all three validated parts using `loadScannedOutcrop(T, id, {low})`. The Vallone rib is embedded into its bed. For the early Levante coast, the visible source faces are reprojected into the headland’s connected higher-density terrain mesh. The inputs are sourced under CC0. [Asset record](../../assets/terrain/scanned-outcrops/CREDITS.md)

The offline preview uses the same lighting and lens for both tiers. The columns are headland, undercut and rib. High detail is on the upper row.

```sh
blender -b assets/terrain/scanned-outcrops/rebuild/coastal-cliff-sections.blend \
  --python tools/scanned-outcrops/preview.py -- /tmp/coastal-preview.png
```
