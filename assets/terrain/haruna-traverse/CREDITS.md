# Akina Twin Ridges

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The two ground meshes are Coastline GT interpretations of the Mount Haruna area. [GLO-30 licence](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) and [2021 source tile, block offsets and SHA-256 digests](../haruna-geology/sources.json). Four verified blocks of N36 E138 supply ridges, saddles, secondary incisions and drainage. The mesh rotates, compresses and reshapes these data around a fictional climb, descent, lake outlet and two access roads. The contours do not depict a navigable real road. Eiichi Sudo’s [Route 33 photographs for JAF Mate](https://jafmate.jp/drive/driveroute_20231120.html) informed the balance of autumn crowns and open hillside. Reference photos stay outside the release.

Coastline GT authored the new Blender relief, forestry layout, ash and rock blend, surface shader and roadside assembly. The project licence covers original additions, subject to the separate source rights above and these existing asset records.

- Rock Moss Set 01 by Rob Tuytel, Forest Ground 01 and Rocks Ground 05 by Rob Tuytel, Rock Face by Greg Zaal and Dario Barresi. CC0 scan derivatives and the two Blender detail levels are documented in the [geology credits](../haruna-geology/CREDITS.md).
- Oak, maple, hornbeam, sugi, hinoki and bamboo use [Coastline GT geometry and CC0 source photographs](../haruna-flora/CREDITS.md) by Rico Cilliers and Rob Tuytel. The long route uses a new survey-based planting plan. Crossed renderings of the modeled trees begin at least 142 metres from every road edge.
- The [Blender tower, lookout, pole hardware and luminaire](../haruna-architecture/CREDITS.md) reuse CC0 surfaces by Amal Kumar and Rob Tuytel. The timber shop, convex mirrors, drainage and retaining structures follow the [existing Haruna asset credits](../haruna-CREDITS.md).

## Rebuild

Use Node.js, Python with NumPy, SciPy, tifffile and imagecodecs, and Blender 5.3.1. From the repository root with the original COG identified above, run the following. The supplied COG must retain the block numbering and hashes of the public source.

```sh
python3 tools/haruna-traverse/survey.py /path/to/source.tif /tmp/haruna-traverse
blender -b --factory-startup --python-exit-code 1 -P tools/haruna-traverse/sculpt.py -- /tmp/haruna-traverse
node tests/regression/v98/test-v98-haruna-traverse.mjs
```

The working directory holds the editable Haruna-Twin-Ridges.blend, intermediate survey arrays and lane coordinates. Blender uses metres with Z up and exports X, Z height, minus Y to the runtime. Each mesh retains an adjustable lava and erosion shape key, masks for earthwork, exposure and drainage, three material zones and metre-scaled UVs. Runtime meshes use world-space projection and carry differential heights in 1/64 metre units, lateral normals and humidity. The central grid pitch is 4 metres at high detail and 6 metres at low detail, widening toward the outer rim. Only the selected tier loads for the grand layout. Use `--out /path/to/rebuild --no-blend` after the working directory to verify runtime output separately.
