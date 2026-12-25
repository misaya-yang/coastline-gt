# Red Mesa orthophoto

`fruita-base.webp` covers 4,100 × 4,700 metres of Capitol Reef around Fruita, Utah. The high deck is 3,584 × 4,096 pixels at about 1.15 m per pixel. `fruita-base-lo.webp` uses the same bounds at 1,792 × 2,048. The colour field follows the photographed Fremont River, riparian cover, bare sandstone, scree and sediment. Use it for large-scale diffuse colour over the corresponding 3DEP relief.

## Source and rights

- Acquisition and source imagery by the United States Department of Agriculture, Farm Service Agency, Aerial Photography Field Office (USDA–FSA–APFO), National Agriculture Imagery Program. The USGS catalogue identifies the Fruita imagery as September 2021, with 0.6 m source resolution and four recorded bands. The shipped texture uses its natural-colour visible bands. [USGS imagery catalogue](https://index.nationalmap.gov/arcgis/rest/services/USGSNAIPImageryIndex/MapServer/0)
- Distribution by United States Geological Survey, The National Map. USGS identifies the NAIP orthoimagery covering the contiguous United States as public domain. [USGS source and public-domain statement](https://www.usgs.gov/national-map-supporting-themes) · [USGS NAIP image service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer)
- Processed for Coastline GT with the [build script](../../../tools/mesa-orthophoto/build.py) and [illumination correction](../../../tools/mesa-orthophoto/delight.py). The four 1 m NAD83 / UTM zone 12N downloads form a north-up mosaic sampled onto the game axes. A 4 m 3DEP relief predicts directional exposure and cliff occlusion from an approximate sun direction fitted to the source imagery. A local colour and brightness constraint resolves smaller shadows and protects green cover. A captured shadow mask shifts cool ambient colour independently of the scalar exposure correction. This single-view estimate leaves some residual captured light and carries no calibrated mineral reflectance measurements. [Topographic correction reference](https://rese-apps.com/pdf/atcor_atbd.pdf#page=75)
- Hand-traced inpainting replaces conspicuous asphalt and parking pads on 1.01% of the frame with nearby colours. The actual in-game road remains independent from this image. The low tier is a 2×2 box average in scene-linear RGB. Both tiers are sRGB WebP. The median linear luminance for likely captured shadow pixels rose from 0.0346 to 0.2004. The high-tile linear mean RGB is `(0.443192, 0.383069, 0.288655)`.

## Alignment

The file covers world X from −2,300 to 1,800 m and world Z from −1,200 to 3,500 m. Its left edge is minimum X, and its top edge is minimum Z. World X and Z correspond to UTM vectors `(0.374606593415912, 0.927183854566787)` and `(0.927183854566787, −0.374606593415912)` respectively. World `(−303, −170)` maps to UTM `(477975, 4237900)` in EPSG:26912. Pixel centres are offset by half a texel from the image boundaries. The runtime texture uploads without vertical flipping.

`fruita-base.source.json` records the exact download requests, image and 3DEP hashes, projection, image dimensions and illumination statistics. Rebuild from the repository root with Python, Pillow, NumPy, SciPy and OpenCV installed.

```sh
python3 tools/mesa-orthophoto/build.py --cache /tmp/coastline-gt-naip
```
