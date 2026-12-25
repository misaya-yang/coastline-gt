# Track surface credits

Photographed material sets licensed [CC0](https://polyhaven.com/license). Downloaded the original 1K pixel maps, rather than preview thumbnails. No network fetch needed at runtime: all WebP maps ship with the build. Exact URLs, original and shipped SHA-256s are in `credits.json`.

- [Asphalt 01](https://polyhaven.com/a/asphalt_01) — Charlotte Baglioni (photography), Dario Barresi (processing). Desaturated/matched diffuse to binder; retained aggregate contrast. GL normal. Source physical dimension 2.1 m; the lengthwise UV closes exactly at the lap seam. Roughness varies over the circuit, independently of the repeating scan.
- [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) by Rob Tuytel (photogrammetry, CC0). The 30 m albedo and roughness maps were resampled to 512 px. The luminance is centered at source value 100 with a contrast multiplier of 3 to form an asphalt wear mask. Roughness was smoothed with a 1.35 px Gaussian and quantized to steps of 4 before packing into alpha. Encoded with cwebp quality 69, alpha quality 83 and method 6. The track shader blends two orientations over the existing 2.1 m grain and shares one texture on all sealed routes.
- [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) — Dimitrios Savva (photography), Jenelle van Heerden (processing). 2 m scan adapted as 512 px limestone shoulder tint modulation.
- [Plastered Wall](https://polyhaven.com/a/plastered_wall) — Amal Kumar. Diffuse neutralized for original Ligurian stucco tints; normal map downsampled.

Road marks, angular sign designs, roof pans, shutter profiles, timber shelter and local racing-course design are original; no Forza or proprietary racing-game data is used.

### Roadside steel

Amal Kumar's [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet) is [CC0](https://polyhaven.com/license). Coastline GT resampled the 1K diffuse and roughness scans to a single 512 × 512 WebP with roughness in alpha (`galvanized-wear.webp`). The first 2 m correspond to one full repeat of the source. Weathering follows the run and fold of the existing guardrails. The source and output hashes are registered as `rusty_metal_sheet` in the repository's asset locker.

Weathered rail uses the scan luminance for zinc grain and the chroma to locate traces of oxide. Each region has its own dust, damp staining and zinc patina treatment. Small differences between new and weathered panels start at the existing hardware seams. The [American Galvanizers Association finish and appearance guide](https://galvanizeit.org/designing-for-hot-dip-galvanizing/inspection/finish-appearance) informed the coating treatment.
