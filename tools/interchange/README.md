# Coastline GT portable assets

The source tree is the authoring library. Build the exchange directory outside both the repository and the static site. The browser game reads its existing compact packs. None of the GLBs, Blender files, validation logs or editing tools belong on the production render path.

## Rebuild

Run from the repository root with Node 24, Python 3 and Playwright, a local Chrome channel, and Blender 5.3. Point `BLENDER` at the executable. The GLB builder starts a loopback server only while it reads the game loaders. It disables GPU rendering. Validation of the geometry is separate from WebGL image and driving tests.

```sh
out="/tmp/coastline-interchange"
python3 tools/export-interchange.py "$out"
python3 tools/export-interchange.py "$out" --kit track --sites
python3 tools/export-interchange.py "$out" --kit track --compact --cars f40 --sites ginestre
node tools/export-alignments.mjs --output "$out/alignments"
node tools/export-alignments.mjs --output "$out/alignments" --verify
validator="$(mktemp -d)"
npm install --prefix "$validator" --ignore-scripts --no-audit --no-fund gltf-validator@2.0.0-dev.3.10
NODE_PATH="$validator/node_modules" node tools/interchange/validate.cjs "$out"
"$BLENDER" -b -t 4 --factory-startup --python-exit-code 1 --python tools/verify-interchange.py -- "$out" --output "$out/blender-audit.json" --blend-dir "$out/blend"
node tools/workshop/rig-fit.mjs > "$out/rig-fit.json"
node tools/workshop/verify-transfer.mjs "$out" "$out/rig-fit.json" > "$out/car-fit-verification.json"
python3 tools/interchange/manifest.py "$out"
```

Use a fresh directory when testing a new revision. Running the Blender verifier with `--replace-blend` replaces edited files in its output directory. Keep your own authoring work separate. Filter individual rebuilds with `--cars` or `--sites`. Passing an empty list skips that group. `--kit` also accepts street, drift and rally. A compact build uses the production low tier for the selected attachments, environment and F40 panels. The main body can share the same geometry across tiers.

## Transfer contract

- The game catalogue determines all IDs. Each GLB has a JSON twin with the SHA-256 of the payload, runtime input checksums, source and licence entry points, layout, kit and measured attributes. Preserve these credits with any downstream use. The eight vehicle licences are recorded in [fleet credits](../../assets/cars/FLEET-CREDITS.md). Original kit construction and attachment coordinates are in [workshop transfer](../workshop/TRANSFER.md).
- Distance is in metres. Right-handed X/Y/Z has Y up, vehicle forward +Z and driver left +X. Blender's glTF importer maps these coordinates to X, −Z, Y. Environment exports are representative landmarks, rebased to a useful origin. Add each JSON origin to place it on the matching course. The rally and coast landscape heights remain in the runtime elevation data and bakers.
- `pivot_FL_steer` and siblings describe actual hub positions. Their child spin axes are local X, steering is about local Y. The caliper is outside the spinning hub. Pipe empties and the solver's XZ collision rectangle carry measured centres and radii or half extents. The rectangle has no invented vertical collision surface. See also the independent fitting check on nondegenerate wheel meshes.
- Materials follow glTF metallic and roughness conventions. Base colour and emissive images are sRGB. Linear inputs include vertex colours, occlusion R, roughness G, metallic B, OpenGL tangent normals with +Y, and clearcoat channels where present. Existing vertex-colour surfaces do not necessarily have UVs or images. Imported normal textures carry tangent frames. HDR colour factors outside the glTF interval are clamped for transfer and counted. Weather, flex, custom clearcoat flakes, studio lights, reflected sky, electrical effects and dynamic exhaust require the target engine's shading or gameplay code.
- The exchange writer excludes collapsed triangles below the documented width or area precision. For three folded surfaces on R8 and SVJ it splits corner attributes to prevent invalid shading normals on reimport. Source geometry stays intact. The packaged Blender scene embeds available textures. Check `blender-audit.json` for real per-mesh UV coverage, extents, corner normals and material slots. GPU instancing uses `EXT_mesh_gpu_instancing`. Each outline tile exports the selected mesh, with source LOD distances in the JSON beside it.
- Each vehicle JSON includes the stock powertrain, measured dimensions, permitted donors and a map of engine audio cues in seconds. The fitted build name selects the production preset. Preserve the [Sound provenance](../../assets/audio/sound/CREDITS.md) and the checksums of the original recordings. The exchange directory includes playback banks, not private generation sessions. Runtime logic, transient gating, and the power curve calculation remain in their source modules.
- Import `alignments/manifest.json` separately. Its 13 layouts have closed route splines, sampled cross sections no more than 2 m apart, surface and grade, timing gates, barrier faces, practice points and material source references. A landmark is only one part of the map. This export does not bake sky, traffic or an entire scene into the GLB.
