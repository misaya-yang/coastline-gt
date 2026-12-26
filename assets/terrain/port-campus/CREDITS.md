# Port Meridian works and bonded street

Coastline GT authored the five building families, turning basin foundations, historic street fronts and shop bays under the project licence. The gabled wool store, sawtooth machine shop, framed mill, stepped exchange tower and thermal plant use original geometry. The scheme adapts the rhythm of hoist doors and linked roof spans seen at [Millwall Wharf](https://historicengland.org.uk/listing/the-list/list-entry/1242314) and the layered industrial skyline at [Belfast harbour](https://discovernorthernireland.com/things-to-do/harland-and-wolff-cranes-samson-and-goliath-p677211). Both references were visual only. No reference photography or third-party building geometry ships.

The existing [port surface derivatives and credits](../port-industrial/SOURCES.md#photographic-surfaces) cover **Brick Wall 006** by Jan Burghardt, **Concrete Floor** by eye-candy.xyz, **Rusty Corrugated Iron** by Charlotte Baglioni and **Rusty Metal 04** by Amal Kumar. These Poly Haven materials remain CC0 1.0. Their stored albedo, tangent normals and roughness are reused at building scale without adding another texture set.

From the repository root, run the [Blender construction source](../../../tools/port-works/hinterland.py) to recreate editable scenes and the eight indexed PWR1 files. Blender 5.3.1 was used for the bake. `MERIDIAN_BLEND_DIR` retains native objects separately from the runtime files. `MERIDIAN_BAKE_TARGET` optionally redirects the generated packs for comparison.

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-editable blender -b --factory-startup --python-exit-code 1 --python tools/port-works/hinterland.py
```

Construction uses metres. The existing [PWR1 exporter](../../../tools/port-works/model.py) packs positions, normals, paint and short-range baked occlusion. The two tallest structures are packed in one-third size after the metre-scale bake, then restored by the instance matrix. Low quality retains the roof profiles, floor plates, recessed glazing and open cargo bays. High quality adds the close-range sash bars, truss ties, canopy hardware and raised seams. The [placement table](index.mjs) keeps independent footprints for both layouts. Old temporary buildings are retired only after a successful load and site check.
