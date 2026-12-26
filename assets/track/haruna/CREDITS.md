# Haruna roadside and water

The classic circuit is Coastline GT’s original fictional loop. The render-only
carriageway edge, direction of the lane numerals and road furniture use
Japanese mountain-pass proportions. The physical ribbon, five channels,
barrier envelopes and checkpoints retain their gameplay coordinates.

- Japan Tohge Project photographs of the Gunma Prefectural Route 33
  approach show amber restriction markings, worn white edge markings,
  cast concrete channels on tight inside radii, and painted and galvanized
  steel on the outside of bends. Photography is used only as a visual
  reference and does not ship with the game.
  [Haruna pass](https://www.tohge-project.jp/tohge/?id=5) ·
  [Wooded inside channel](https://www.tohge-project.jp/upload/touge/5-4l.jpg) ·
  [Exposed outer shoulder](https://www.tohge-project.jp/upload/touge/5-5l.jpg)
- The Japan Iron and Steel Federation's W-beam profile and Japanese roadway
  markings guidance informed the visible finish and white/yellow
  distinction. The road's fictional safety crew uses aged single and renewed
  double amber centre markings and lane-facing 30 km/h numerals.
  [Guardrail profiles](https://www.jisf.or.jp/business/tech/civil/product/road.html) ·
  [Road appurtenances and markings](https://www.mod.go.jp/j/budget/documents/gijutsu_kijun/no1/1-15.pdf#page=71)
- Cast iron grate, steel mounting cup and lens meshes were built in Blender
  5.3 with bevelled cast edges, real gaps, lens shoulders and mounting tabs.
  The mesh parts and the numeral paths are original Coastline GT assets.
  The binary is 34,780 bytes and uses signed 0.1 mm positions and 16-bit
  normalized normals. The loader instance-batches each part. Grates are
  165 × 515 mm, centred in the 540 mm wide existing channel. The 96 mm lens
  faces receive the game's headlamp-dependent return and have no emission.
- The existing Poly Haven [Plastered Wall](https://polyhaven.com/a/plastered_wall)
  albedo and GL normal by Amal Kumar supply the concrete grain. The cast
  slab joins, mineral stains and moss runnels are generated along the
  chainage. Leaf geometry reuses the project's 512 px derivative of
  [Forest Leaves 02](https://polyhaven.com/a/forest_leaves_02) by Rob Tuytel.
  Both are [CC0](https://polyhaven.com/license). Individual leaf blades
  use a small UV interval in that atlas and sit in batches at the road
  margins. [Road photos](../../road/CREDITS.md) and
  [woodland scan credits](../../terrain/woodland-v98/CREDITS.md)
  document the existing derivatives and their workflow.
- Wet appearance samples the shared runoff field. Haruna's steeper roads
  retain shallower pools, and the five physical channels gather runoff
  on the downhill side. Reflected image coverage is controlled by thin
  local films and standing pockets. The visuals use the existing depth
  resolve on high and the rough sky lobe on low.

To rebuild the packed Blender hardware in the repository, run this from the
root with Blender 5 or later. Use an absolute path for the optional editable
Blender file.

```sh
blender --background --factory-startup --python tools/haruna-road/hardware.py -- /tmp/haruna-road-hardware.blend
```

`hardware.bin` SHA-256
`901fb255bd24ab114cc5f2e0a758a4837e4090edc0a9437530fe24ad2efcc1b3`

Stage and surface validation

```sh
node tests/regression/v98/test-v98-haruna-road.mjs
node tests/regression/v9/test-v9-seven-routes.mjs
node tests/world/test-road-dressing.mjs
node tests/regression/v98/test-v98-regional-weather.mjs
```


## Twin Ridges

The separate summit road, two open shortcuts, elevation profile, nine
inside channels, warning plates and practice sections are original
Coastline GT work under the project license. The editable survey data in
[grand.mjs](grand.mjs) defines both racing geometry and the terrain cuts.
The amber plates show the signed change in elevation per horizontal
distance along the next 100 m. They reuse the road sign atlas. Grates,
return reflectors, asphalt and concrete reuse the assets credited above.
The east forest track uses the project's existing
[aggregate finish](../../terrain/region-light.mjs).

The [Haruna hill climb](https://www.haruna-hc.jp/outline/) and the
[Route 33 approach photographs](https://www.carshares.jp/blog/22823/)
informed the length of the descents, the spacing of bends and the
transition from wooded ridge to valley. The layout is fictional.
No photographs, tracings or survey data from those sites are distributed.

Run `node tests/regression/v98/test-v98-twin-ridges.mjs` to check both
alignments, branch mouths, channels, warning plates and return climbs.
