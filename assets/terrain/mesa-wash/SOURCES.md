# Red Mesa shoulder and wash textures

| Files | Photographic source | Author | Width | License |
| --- | --- | --- | ---: | --- |
| `gravel-*` | [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02) | Dario Barresi | 2.5 m | CC0 |
| `wash-*` | [Dirt Aerial 03](https://polyhaven.com/a/dirt_aerial_03) | Rob Tuytel | 25 m | CC0 |

Poly Haven publishes both source assets under [CC0](https://polyhaven.com/license) and permits redistribution and commercial use. The fine layer retains photographed grit, compacted grains and small exposed stones. The coarse scan captures dried sediment, patches of gravel and erosion at its original 25 m scale. The scans supply local relief and material response, while the registered Fruita orthophoto supplies the actual locations and large-scale colour of the landscape.

Coastline GT resampled the 2K diffuse maps to square 1,024 px sRGB textures with Lanczos and encoded them as WebP at quality 88. The relief files contain the source 1K OpenGL tangent-space normal X and Y in red and green. Blue contains the red channel of the grayscale roughness map. The 16-bit Sandy Gravel roughness was rounded to 8 bits. The relief files are lossless WebP and use no colour-space conversion. No colour grading, height or geometry was added.

`sources.json` records source download links, SHA-256 digests, and linear colour and roughness means. The loader exposes the arithmetic mean of linear Rec. 709 luminance for each final decoded diffuse texture as `meanLuma`, along with each original physical width in metres.

The `*-low.webp` files retain the same physical widths and reduce both maps to 512 px. The packed relief remains lossless WebP. Regenerate them and their checksums with `python3 tools/mesa-low-textures.py`.
