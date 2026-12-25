# Asset previews, reproducible offline
From the game source root: install Python's moderngl, glcontext, numpy and Pillow and configure an EGL implementation (hardware or Mesa llvmpipe). Run `node tools/fleet/export-geometry.mjs` then `python tools/fleet/render-preview.py`. The exporter reads each **actual createCar scene graph** and its world vertices, indices, normals, colors, PBR parameters and material groups. The OpenGL studio renderer creates 14 front/rear garage cards without a browser, external runtime texture or CDN; the previous 930 retains its photographs of the licensed textured game model. The studio shader approximates clearcoat and reflections; the running Three.js app remains the fidelity reference.

## Wheel housings and clearance checks

After [exporting and reopening the vehicle GLBs](../interchange/README.md), point `out` at the exchange folder and `BLENDER` at the Blender executable. The first command also writes the F40 and 930 compressed in-game housings. Run it only when regenerating those assets.

```sh
"$BLENDER" -b -t 3 --factory-startup --python-exit-code 1 --python tools/fleet/bake-axle-bays.py -- "$out/bays"
"$BLENDER" -b -t 3 --factory-startup --python-exit-code 1 --python tools/fleet/check-wheel-fit.py -- "$out" --output "$out/sections"
```

The checker opens the exported stock and track-preset Blender files. It casts five sections across each tyre at thirteen angles, repeating the front probes at −18° and +18° steering. Distances are in millimetres. Null means the ray missed a surface. Each hit identifies its mesh. The central underside probes also identify places where a bottom-up view reaches seats or instruments. Review unusual results against actual gameplay, including sprung-body travel and the tyre shader. These static checks omit real-time tread flex.
