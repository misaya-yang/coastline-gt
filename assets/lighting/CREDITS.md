# Photographic lighting · coastal late afternoon

**Kloppenheim 06**, Greg Zaal ([source](https://polyhaven.com/a/kloppenheim_06)); **Kloppenheim 06 (Pure Sky)**, photography by Greg Zaal, sky edit by Jarod Guest ([source](https://polyhaven.com/a/kloppenheim_06_puresky)). Both are [CC0](https://polyhaven.com/license). No manufacturer footage, screenshots or game-derived artwork are used.

| Local runtime resource | Source & transformation |
|---|---|
| `kloppenheim06-sky.webp` | [2K pure sky, Radiance](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/kloppenheim_06_puresky_2k.hdr) MD5 `590a829b3cf71216451655e601d542c6` (verified against Poly Haven API). Equirectangular 2048×1024, sun azimuth aligned with the coastal key, fixed exposure and filmic highlight shoulder, WebP. |
| `kloppenheim06-probe.rgbe.gz` | [Original 1K HDRI, Radiance](https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_06_1k.hdr), source download MD5 `d07c687c24e34e66910d8659c137ec9a`. Both hemispheres, box-filtered in scene-linear light to 512×256, rotated to the same horizon, RGBE packed into four byte planes and gzip compressed. Includes the original hillside/ground, **not** a bright mirrored sky under the car. |

Three.js uses the radiance map for its roughness-dependent PMREM; the display plate has its own photographic exposure. The vehicle casts a directional shadow and has a separate meter-scaled underbody/tyre occlusion layer which survives reduced-quality mode. No online service is required at game runtime.

**Pre-baked specular atlas:** `kloppenheim06-cubeuv.rgb9e5.gz` is the result of
running the locally vendored Three.js r180 `PMREMGenerator.fromEquirectangular`
on that same 512×256 CC0 probe and reading the real RGBA16F WebGL2 target. All
384×512 packed roughness levels and cube orientations are retained, not inferred
from a JPEG. The runtime uploads the native linearly filtered RGB9_E5 words
directly; with `CubeUVReflectionMapping` no browser PMREM is built for this
texture. The original RGBE remains in the source checkout for regeneration and
tests, not as a runtime dependency. Re-bake on a Three.js revision change.
