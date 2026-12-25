# Workshop geometry transfer

The live fit report loads the eight catalogued vehicles and mounts each workshop recipe with the production loaders. Run it from the checkout with Node 24. It reads the local archives and writes JSON to standard output.

```sh
node tools/workshop/rig-fit.mjs > /tmp/coastline-rig-fit.json
```

The report includes factory hub centres, carrier rotations, indexed mesh bounds, the lowest tyre vertex on each corner, wheel and brake parts in their actual attaching frames, and the front and rear aero and exhaust fitted bounds. The street, track, drift and rally entries each exercise both geometry tiers. Two compatible representative brake and tip choices are included. Runtime stock outlet coordinates describe the exhaust effect origins. The workshop pack stores an origin for each fitted visible outlet.

## Mount and axis convention

- Runtime units are metres in a right-handed frame. Positive X is across the vehicle, positive Y is up and positive Z is forward. X=0 is the body centre plane. Y=0 is the rest road plane, with the original individual tyre radii and donor differences recorded in `tyreGroundY`. The axle midline separates the negative rear and positive front Z stations.
- The part hierarchy is road plane → steering pivot → handed carrier → spinning wheel or stationary caliper. Apply a part's reported local quaternion and scale under its correct group. The axle direction is the carrier's local X vector. Preserve each per-corner handedness. The steering pivot yaws both branches; the spinning wheel rotates only its own branch.
- Aero and exhaust are already expressed in coachwork coordinates and mount under the sprung coachwork. The front splitter shoes lead back into the bumper. The diffuser shoes lead upward into the lower rear fascia. Tall wing pylons bolt into the deck. Cars with a factory-integrated wing use an extension seated along its existing trailing edge.
- In [aero-fit.json](aero-fit.json), `nose` rows hold [x, y, z] lower bumper seats from centre outward. The `sills` rows hold [z, x, y] along one rocker, mirrored by the builder. The `tail` row holds half-width, rear Z, exit Y and floor Y. The `wing` row holds mount type, half-width, joint Z and Y, sweep and height offsets. `pipes` rows hold the centre and aperture radii [x, y, z, rx, ry] individually.
- The aero Blender source already converts game points to Blender [x, -z, y]. The wheel authoring file keeps the source profile axes and moves families apart vertically for inspection. The fitted glTF hierarchy uses Y-up; Blender's glTF import performs its axis conversion. When adapting raw coordinates directly, convert once to Blender [x, -z, y].
- For a rest sanity check, lower each tyre to the measured `tyreGroundY` and compare the factory and selected build values. The report records rigid rest points. Running suspension travel, road camber and loaded rubber flex are evaluated live. Keep the camera-neutral origin while aligning the assembled coachwork and wheels.

## Rebuild the editable geometry

The commands use the same pinned fitting measurements and packed topology as the runtime. The optional Blender files contain named source parts and application-neutral fallback materials. Geometry baking requires Blender and the checkout.

```sh
mkdir -p /tmp/coastline-workshop/wheels
COAST_AERO_OUTPUT=/tmp/coastline-workshop/aero \
COAST_AERO_BLEND_DIR=/tmp/coastline-workshop/aero-source \
  blender --background --factory-startup --python-exit-code 1 \
  --python tools/workshop/aero.py

blender --background --factory-startup --python-exit-code 1 \
  --python tools/workshop/wheels-bake.py -- \
  /tmp/coastline-workshop/wheels /tmp/coastline-workshop/wheel-authoring.blend
```

For an editable GLB of an aero preset, open its named `.blend` and export visible mesh objects using Blender's glTF 2.0 exporter. For a fitted car or wheel-only export, select the neutral car root or the four steering pivots in the assembled scene. Include the complete parent chain or bake the recorded world matrices into independent parts. Game material shaders for procedural wear, paint, rain and tyre deformation need baking or a Blender material equivalent to carry those effects into another renderer.

Verify the full stock and track fleet plus the F40 compact track build from the GLB files and their adjacent JSON sidecars.

```sh
node tools/workshop/verify-transfer.mjs /tmp/coastline-exports /tmp/coastline-rig-fit.json
```

Use `--partial` to verify the cars already exported during a rebuild. The verifier checks the mesh coordinates and nondegenerate faces from the embedded GLB buffer, the attachment hierarchy and the collision and exhaust locators against the live fit report. It also records zero-area faces removed during transfer.

[Aero geometry credits](../../assets/workshop/aero/CREDITS.md) · [Wheel geometry credits](../../assets/workshop/wheels/CREDITS.md)
