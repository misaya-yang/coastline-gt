# Coastline GT photography stage

The studio reuses **Studio Small 09** by **Sergej Majboroda**, published by Poly Haven under **CC0 1.0**. It contributes the documented softboxes and surrounding room bounce in the reflection probe. Coastline GT resampled scene-linear radiance to 512 × 256 pixels, reduced absolute exposure, compressed only the brightest part of the range, and packed the result into a gzipped planar RGBE texture. The source and derivative hashes are listed below. [Studio Small 09](https://polyhaven.com/a/studio_small_09) · [CC0 licence](https://polyhaven.com/license)

Coastline GT authored the cyclorama, overhead diffusion panels and area-light shadow pass. The rounded stage is original geometry. The softbox proportions follow car photography stages with ceiling diffusion longer than the car. The uncut render only uses model geometry, lighting and the same real concrete albedo and relief provided with Meridian. [Automotive cyclorama and large overhead diffuser reference](https://drivingstudios.com/wp-content/uploads/2025/02/Brochure-Studio-2025-Driving-Studios.pdf#page=4) · [Existing concrete source](../../terrain/regions/README.md)

| Item | Bytes | SHA-256 |
|---|---:|---|
| [Original 1K Radiance HDR](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr) | 1,615,248 | `e7cfda5f4e98e623db12b8bfd0184e048488e4855d9c83e2751fb44a32e80c45` |
| `studio-small-09.rgbe.gz` | 294,669 | `395d2708af4412db834b395a612e63108d892c3e8e5c1fc5e041ef7c66de5297` |

Rebuild the derivative with [the offline packer](../../../tools/bake-garage-light.py). The showroom retains its own physical light panels and an untextured matte cove while the HDRI and concrete finish load. The orbit camera does not recalculate the area-light floor shadow. The selected car and WebGL context are the shadow pass invalidation boundaries.
