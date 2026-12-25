# Coastline GT photography stage

The studio reuses **Studio Small 09** by **Sergej Majboroda**, published by Poly Haven under **CC0 1.0**. It contributes the documented softboxes and surrounding room bounce in the reflection probe. Coastline GT resampled scene-linear radiance to 512 × 256 pixels, reduced absolute exposure, compressed only the brightest part of the range, and packed the result into a gzipped planar RGBE texture. The source and derivative hashes are listed below. [Studio Small 09](https://polyhaven.com/a/studio_small_09) · [CC0 licence](https://polyhaven.com/license)

Coastline GT authored the 30.4 × 32 × 8.1 metre photography hall, overhead diffusion panels, wall glazing, directional fill and area-light shadow pass. The broad key is 8.87 metres long. A narrower angled source separates curved body panels and satin trim from the graphite wall panels. The automotive references guided light shapes and room proportions, and their photography is absent from the application. [Philipp Rupprecht's automotive lighting demonstration](https://broncolor.swiss/news/how-to-photoshoot-a-car) · [Dragon Image's 6 × 6 metre automotive diffusion rig](https://dragonimage.com.au/blogs/news/big-box-cars-studio-build) · [Rene Staud Studio 40](https://new.renestaud.com/wp-content/uploads/2025/02/2022_Studio_40-ohne_Text-V2.pdf#page=6)

The 7.28-metre transverse scrim and two side fill cards add near-field radiance to the room probe. The reflected ray intersects each finite card from its position on the car, so highlights move with the view and turn with the bodywork. The local lobe broadens with roughness and distance. Directional fixtures still supply diffuse light and shadows, with their punctual specular peaks reduced. The adapter retains the car material's existing clearcoat, roughness, color and normal maps.

The sealed floor reuses the game’s existing Meridian concrete color and packed roughness/normal tiles. The reflection camera follows the showroom camera above the satin floor, with a clipped 640 × 360 target at high and 320 × 180 at low. The floor shader blends the reflected light using angle, surface roughness and contact occlusion. [Existing concrete sources](../../terrain/regions/README.md)

Coastline GT authored the surrounding fabrication shop in Blender. The high and compact variants include structural rooflight curbs, purlins and wall lintels, deep window sills, formed sectional doors, a roller chest, a shelving bay, and a fixed fitting bench with hand tools and conduit. The editable mesh generator is [bake-fabrication.py](../../../tools/studio/bake-fabrication.py). The project owns and may distribute both the geometry and the packed color attributes. Both variants have four merged finish groups and no extra textures. The compact version reduces bevels and removes small brackets and irregularities. Depth-tested footprints anchor the equipment. The main camera and live floor reflection see the architecture. The existing photographic lighting rig supplies the car environment independently. The hall loads optionally in the showroom and starts with the geometric shell while it is unavailable.

```sh
blender -b --factory-startup --python tools/studio/bake-fabrication.py -- assets/lighting/studio /tmp/coastline-fabrication.blend
```

| Item | Bytes | SHA-256 |
|---|---:|---|
| [Original 1K Radiance HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr) | 1,615,248 | `e7cfda5f4e98e623db12b8bfd0184e048488e4855d9c83e2751fb44a32e80c45` |
| `studio-small-09.rgbe.gz` | 294,669 | `395d2708af4412db834b395a612e63108d892c3e8e5c1fc5e041ef7c66de5297` |

Rebuild the derivative with [the offline packer](../../../tools/bake-garage-light.py). The stage is available with its geometric lighting while the photographic capture and concrete finish load. A parked camera reuses the planar reflection, material changes refresh only the reflection, and geometry changes or context restoration rebuild the area-light shadow. The studio releases its probe, captured textures, reflection and shadow targets, lights and geometry on disposal.
