# Regional long alignments

Coastline GT authored six alternate racing splines, approach grades, practice markers, shoulder openings, structural placements and moving cable cars. The routes are game designs. The real sources below inform geometry, textures and construction scale.

## Alder River Divide

The [US Geological Survey 3DEP 1/3 arc-second elevation tile N49W122](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n49w122/USGS_13_n49w122.tif) supplies the Skagit valley landform. See [USGS 3DEP products](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) and [USGS public domain policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). The USGS elevation data are US government public domain work. Nine 512 × 512 blocks cover the portion used. The decoded little-endian float32 window has SHA-256 `a3c9ec337b4ce0645226452c16b63582c35c816b40a1dd712e68dd620be4ddb2`.

[The baker](../../../tools/bake-alder-divide.py) rotates, shears and compresses the relief, fits the road height residual over three spatial scales and writes 461 × 461 elevations at eight game metres. The approach cuts, channels, bridge and highway profile are fictional. Only the long forest road requests the compressed derivative. Rebuild with Python, using the source dependencies listed in the script.

The Alder steel bridge is an original through truss. [Library of Congress, Historic American Engineering Record](https://www.loc.gov/item/wa0431/) and [WSDOT's Skagit River bridge engineering presentation](https://www.wsdot.wa.gov/eesc/bridge/WBES/2013/Session2/2B_2_Swett.pdf) informed its portal proportions and braces. The deck width, curved bearing seats and portal clearances were fitted to the game route.

## Civil works

Coastline GT modeled the Ligurian watercourse, timber ore bins, headframe and inclined feed, dual gondola line and Tian Shan transmission towers in road coordinates. The [Bureau of Land Management's Copper Globe mining site](https://www.blm.gov/visit/copper-globe-trailhead) was a design reference. References were consulted for structure and scale. No third-party image pixels or building meshes were copied.

The structural materials reuse these local [CC0](https://polyhaven.com/license) Poly Haven derivatives with per-instance scale and weathering.

- Amal Kumar, [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet). The high-grade girders sample its normals and roughness in addition to colour.
- Rob Tuytel, [Castle Wall Slates](https://polyhaven.com/a/castle_wall_slates), CC0. The Ligurian arcade uses three 1K JPEG inputs, MD5 diffuse `0f32f47b63c6303ba0d2c79d6672a402`, OpenGL normal `e2909f4123b3dce0a4774de14e5f8685`, roughness `d8bf1af4754dea48327002d4ec417925`. Coastline GT converted them with cwebp -m 6, quality 81 at 1024 for colour and normal, quality 72 at 512 for roughness. The three files are `liguria-*.webp`. [Genoa reference](https://www.donnamoderna.com/green/trekking-liguria) informed the barrel profile and cut stones. The voussoirs, recessed joints, piers and stepped masonry were constructed in metre coordinates in vault.mjs and masonry.mjs.
- Greg Zaal and Dario Barresi, [Rock Face](https://polyhaven.com/a/rock_face), used on substructures.
- Rob Tuytel, [Rough Wood](https://polyhaven.com/a/rough_wood), used on the ore sheds.

See also the habitat and local reference records for [Alder](../woodland-v98/CREDITS.md), [Ginestre](../ginestre-outcoast-CREDITS.md), [Galibier](../alpine-schist/CREDITS.md), [Painted Rim](../desert-survey/CREDITS.md), [Bayin](../bayin/README.md), [the estuary](../estuary-CREDITS.md) and [Meridian works](../port-industrial/SOURCES.md).
