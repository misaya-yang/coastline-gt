# Meridian loading facilities

Coastline GT contributors modelled the three buildings in Blender for this project. The geometry and the procedural source have the same terms as the project. No geometry, decals, branding or photographic pixels were taken from the reference buildings.

| Game file | Local axes in metres | What was modelled |
| --- | --- | --- |
| `works-bond.bin.gz` | Loading front faces −X, along the starting straight | Full brick reveals, soldier courses, trussed canopy, cases, clerestory, hanging lights and rainwater fittings |
| `works-forge.bin.gz` | 5 m west of the centre of the original fabrication yard | Sawtooth roof, industrial windows, recessed workshop entrance, exhaust stacks, compressed-air lines and receivers |
| `works-cooler.bin.gz` | Truck approach from +Z, inherited dispatch-yard heading | Three dock positions, flexible seals, buffers, lift lips, a recessed open bay, condensers, filter end, pipework and access platforms |

[Walsh Bay engineering history](https://createdigital.org.au/engineering-heritage-of-the-walsh-bay-arts-precinct/) and the [Urk cold store case study](https://www.ritehite.com/en/eu/resource-center/case-studies/04ecefec7a5a4d5da45db3018ce452aa/eclipse-coldstore-urk_eu) supplied industrial context and examples of shelter details. Each building uses the game's own footprint and clearances.

The browser reuses the existing CC0 1.0 materials. The clay walls use Jan Burghardt's [Brick Wall 006](https://polyhaven.com/a/brick_wall_006), with the existing [derivative hashes](works-brick.source.json). The steel finish uses Amal Kumar's [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) with the [existing packed relief](stacker-scan.source.json). Roofs and platforms use Charlotte Baglioni's [Rusty Corrugated Iron](https://polyhaven.com/a/rusty_corrugated_iron) and eye-candy.xyz's [Concrete Floor](https://polyhaven.com/a/concrete_floor). The loader projects the textures at their local metric scales, varies the roughness near drainage areas and retains the glass and lens colours from the model.

Run from the repository root using Blender 5.3.1 or a compatible release.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/port-works/docks.py
node tests/regression/v98/test-v98-loading-facilities.mjs
```

Set `MERIDIAN_BLEND_DIR` to keep editable .blend files outside the game. The exporter evaluates the bevels, samples short-distance occlusion against the unmodified construction meshes and writes indexed position, normal and colour groups in the existing PWR1 format. Direct lighting and vehicle shadows remain live. These three streams load only for the high-detail harbour. A failed stream leaves that site's lighter structure in use.
