# Red Mesa survey terrain

The standard Red Mesa Run uses georeferenced landforms and land cover from Utah Red Canyon in Dixie National Forest. The fictional course alignment, compressed terrain and Sonoran-influenced roadside vegetation remain part of Coastline GT. This terrain package preserves the warm sandy fans and darker sandstone bands of the route.

| Layer | Source and author | License and game derivative |
|---|---|---|
| Elevation | U.S. Geological Survey, The National Map, 3DEP Elevation ImageServer. The local inventory lists USGS UT Statewide Kane 2020 and UT Southern B2 2018 1 m products. | U.S. federal public-domain data. Two mosaicked exports were interpolated, aligned with the survey already in the game, sealed to its boundary and resampled onto a four-game-metre grid. Game-space cliffs amplify select sediment contacts. |
| Land cover | U.S. Department of Agriculture, Farm Production and Conservation Business Center, NAIP mosaic distributed by U.S. Geological Survey through The National Map. | U.S. federal public-domain imagery. Reprojected with the elevation, reduced to mineral and canopy color variation, and graded for open desert. The fictional road uses its own pavement. |
| Rock faces | Grand Wash Wingate and tafoni photographs in the [mesa beds collection](../mesa-beds/README.md). The near geometry comes from [existing Poly Haven cliff scans](../mesa-outcrops/CREDITS.md). | See the linked source credits. Photos use oblique projection at the stated scale. Meshes are extended into the supporting surface and their diffuse hues are mixed with Red Mesa sediment. |
| Vegetation and cobbles | [Existing Plateau roadside study](../mesa-flora/CREDITS.md) and the [Poly Haven rocks collection](../mesa-outcrops/CREDITS.md). | CC0 1.0. New placement follows slope, deposited fines and spacing of dry scrub pockets. The photographed proxy species are credited with the originating models. |

The [USGS 3DEP product guide](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) describes source DEM accuracy and coverage. The [USU red canyon field photograph](https://extension.usu.edu/rra/photos/red-canyon) and [U.S. Forest Service geologic description](https://www.govinfo.gov/content/pkg/GOVPUB-A13-PURL-gpo75387/pdf/GOVPUB-A13-PURL-gpo75387.pdf#page=14) provided reference for the eroded Claron landscape. Runtime ground detail is measured in game coordinates. Native export spacing is about 9–11 real metres for the far field and 3–4 real metres for the refined window. In the game, one horizontal metre covers 2.85 metres of the surveyed land.

Rebuild locally with [prepare.py](../../../tools/desert-survey/prepare.py). Downloads, export parameters and hashes are listed in [SOURCES.json](SOURCES.json).

The high desktop mesh retains the original twelve-metre approach planes by barycentric subdivision before the surveyed data arrive. Subdivision resolves four-metre game samples on the inner field, with coarser intervals away from the route. Outside 29 metres from the centreline, the game blends the measured relief into the engineered cut. Subtractive erosion on the weak beds uses the same dip as the material boundaries. These are art-directed modifications to the measured data.

The channel bed uses local downslope flow, accumulating tributaries from the highest cells through eight neighbouring cells with physical slope weights. It removes soft beds and deposits finer sediment on gentle fans. The drained fraction and grade also influence the placement of dwarf trees and scrub with the aerial canopy estimate. The engineered road and shoulder remain unchanged. This is a game-space drainage model.

Coastline GT modeled the jointed sandstone remnants at the water tower, north bend and return in `fins.mjs`. Their foundations extend through the drawn terrain. The material carries the same dip and face photography as the adjacent cut. The downhill trains reuse [Namaqualand Rocks 01](../mesa-outcrops/CREDITS.md) by Greg Zaal and Jenelle van Heerden and the smaller [Coast Land Rocks 02 shelf](../SOURCES.md) by Rob Tuytel and Rico Cilliers. Both are CC0. Placement, tilt, size sorting and iron-rich weathering are authored for this course.

The multi-view upland atlas `wash-groves.webp` contains four orthographic elevations of each of the three Wild Rooibos Bush and three Searsia Burchellii models from [the existing vegetation pack](../mesa-flora/CREDITS.md), by James Ray Cock and Jenelle van Heerden for Poly Haven, CC0 1.0. [Rebake from the packed models](../../../tools/desert-survey/bake_scrub.py) with a loopback checkout running. The broad crowns are visual proxies for the sheltered stands, not species records. Fixed orientations receive light from the game, with a coarser second tier on low quality.

## Water-tower aprons and eastern descent

The Coastline GT geometry follows the branching rills, rubbly benches and low depositional fans documented in the [U.S. Forest Service Pink Ledges Trail guide](https://dyeclan.com/docs/brochure-pink-ledges-trail.pdf) and the [Red Canyon campground and Scenic Byway account](https://www.recreation.gov/camping/campgrounds/10404030). These photographs and guide pages served as reference. The marked washes use the same U.S. Geological Survey 3DEP elevation and game coordinates credited above. The rills, berms and coarser deposit tongues are authored at the water tower, opposite low flats, eastern descent and lower return. They enter the existing terrain mesh and drainage attributes outside the safety shoulder.

The slope continues to use the two Grand Wash photographs and Castle Valley relief pack from the [mesa beds collection](../mesa-beds/README.md). The relief pack now separates coarse rockfall from the finer accumulated sand at the wall foot. The eastern cut adds embedded, inclined sections of the existing CC0 Namaqualand Cliff 01 and 02 meshes credited above. Late-switchback slabs reuse the two already packed Coast Land Rocks 02 tiers. Those shelves were lowered and seated more deeply, with their photographed joints and UVs preserved. Weathering and dislodged stone reuse the existing materials and simplified meshes on the low tier.

## Painted Rim Highway

### Painted Shelf haul road

The lower quarry alignment (5,650–6,140 m on the highway) and the fitting code are original Coastline GT work under the project terms. The route uses the internal Painted Shelf survey. Its cut follows the local 3DEP grade, with independent bedding recesses, two re-seated upper fans and clearance for the existing power line. The compact and detailed cuts reshape the same [Blender strike sections](#claron-strike-belts-and-outwash) with their CC0 geometry, scanned relief and baked occlusion. The exposed faces retain the [Chalk Narrows material sources](#chalk-narrows-sandstone-and-marl-52655666-km).

The upper spur exposes [Namaqualand Cliff 01 and 02](../mesa-outcrops/CREDITS.md) by Jenelle van Heerden, Dario Barresi and Rico Cilliers. The toe deposits reuse [Namaqualand Rocks 01](../mesa-outcrops/CREDITS.md) by Greg Zaal and Jenelle van Heerden and [Wild Rooibos Bush](../mesa-flora/CREDITS.md) by James Ray Cock and Jenelle van Heerden. All four are Poly Haven CC0 1.0. The game resizes, tints and seats the scans on the cut and in the eroded gullies. The source mesh files and PBR maps are unchanged.

### Adjacent rim and shoulders

The long alignment adds original cross sections at the Claron gate, eastern varnished cut, chalk apron, South Rim, dry creek bench and the salt-pan remnants. The cross sections model resistant caps over alternating weaker beds. Their outer skirts extend beneath the actual surveyed mesh. Sediment colors and steep faces use the Grand Wash photography, Castle Valley relief pack and the existing Red Mesa triplanar projection. The open washes remain broad and flatter than the cuts through resistant rock.

Exposed slump blocks reuse the existing CC0 Namaqualand Cliff 01 and 02 assets credited above. Their texture charts and captured relief remain visible at the exposed face. Ends, toes and heels are inclined and sunk into the rendered terrain individually. The new surface sections and scan placements load only with the extended alignment. The fixed surveyed depth pass lights the large cuts, while local dynamic shadows handle the smaller visible blocks.

The chalk-cut talus and the Dry Creek Bench roadside use different original cross sections in `grand-shoulders.mjs`. The former has oblique debris tongues below the resistant beds. The latter has compact caliche shelves, shallow spillways and isolated plant pockets outside the engineered verge. The placement reuses the [CC0 low-tier Namaqualand Cliff 01 and 02 scans](../mesa-outcrops/CREDITS.md) from Poly Haven, with photography by Jenelle van Heerden and Dario Barresi respectively and modeling by Rico Cilliers. These rocks are pitched, scaled, weathered and seated at multiple contact points along the original survey. The fine fragments reuse Coastline GT's original bedding geometry. Shrubs and tuft grasses reuse the [existing CC0 dryland models](../mesa-flora/CREDITS.md). No new downloads are required, and the low tier reduces cross-section resolution, fragment geometry and instance counts.

### Painted Rim dry-wash geometry

Coastline GT authored the rabbitbrush, ephedra, saltbush, sandstone, shale, caliche and dry-wash sections in Blender 5.3.1. The new mesh artwork is released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No photograph pixels or third-party models enter these meshes. The existing route, surveyed road clearance and terrain grade supply the placement and available drainage. The plant proportions reference the [NPS Colorado National Monument vegetation inventory](https://www.nps.gov/im/vmi-colm.htm) and [BLM Red Rock Canyon plant communities](https://www.blm.gov/programs/national-conservation-lands/nevada/red-rock-canyon/natural-and-cultural-plants-and-flowers). The rock and alluvial shapes use the [NPS Monument Canyon trail photographs](https://www.nps.gov/places/monument-canyon-trail-colorado-national-monument.htm), [Capitol Reef dry wash photograph by the American Southwest](https://www.americansouthwest.net/utah/capitol_reef/red-canyon-streambed2_l.html), and [BLM description of alluvial fan sediment](https://eplanning.blm.gov/public_projects/nepa/39483/48478/52649/Red_Rock_Canyon_Low_Water_Crossing_EA_140610.pdf#page=23) as physical references.

The meshes use metres and vertex-colour materials, with near, middle and distant levels. A separate compact archive contains the two lighter levels. The long-route loader seats the mesh templates into the existing terrain and groups plants and fallen clasts into local instance batches. The draped channels share the survey's wet and dry ground material. Rebuild the editable scene and runtime archives with:

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/arroyo-kit.py -- --blend /tmp/RedMesa-Arroyos.blend
```

Pass `--output /tmp/redmesa-export` after the blend path to generate the packed assets outside the source tree.

### Middle Flat and north Salt Pan exposures

Coastline GT authored the two measured-in-game strike traces, layer profiles, recessed joints and sloping toes in `bedded-escarpments.mjs`. This original geometry is CC0 1.0. The geometry follows the exposed hard sandstone over eroded softer beds and downhill collapse described by [NPS Capitol Reef Geology](https://www.nps.gov/care/learn/nature/geology.htm). The camera-visible Middle Flat elevation follows the existing 3DEP-based game terrain, while the north Salt Pan trace fits the artistic mesa already present on the original route.

The existing Wingate and tafoni images by NPS/E. Van Ness remain under their [public-domain photo credits](../mesa-beds/README.md). The wall sample stays in a metric strike plane across the folded sides and insets. At the toe it blends into the existing slope material and surveyed drainage, using the same inputs in clear and wet weather. Both quality tiers evaluate the same trace and retain the key resistant beds. The update uses the existing imagery and terrain data without a new download.

### Painted Rim floodplain reaches

The original `grand-floodplains.mjs` terrain artwork is authored in metres from the surveyed highway. The offset terraces, branching dry channels and debris levees are CC0 1.0. Their forms follow [NPS Capitol Reef Geology](https://www.nps.gov/care/learn/nature/geology.htm), including flash-flood deposition and resistant benches above softer beds. The reaches share the existing dry-wash Blender branch and scree meshes. Rigid rock bedding reuses the already packed [CC0 Poly Haven Namaqualand Cliff 01 and 02 meshes and maps](../mesa-outcrops/CREDITS.md), embedded into the fitted terrain to preserve the scanned faces and texture charts. No additional images or downloads are needed.

### Painted Rim connected bedrock and gravel country

Coastline GT authored the ledges, gully mouths, caliche risers, quarry-spoil banks and playa rims in Blender 5.3.1. The new meshes are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Model footprints run 48–65 m along strike by 32–46 m across the apron, with local placement adjustments on the existing survey. Resistant strata, intersecting joints and receding softer beds follow the [NPS Moenkopi outcrop notes](https://www.nps.gov/cany/learn/nature/moenkopi.htm), [Capitol Reef strata overview](https://www.nps.gov/places/scenic-drive-stop-2.htm) and [Oyler outcrops](https://www.nps.gov/places/scenic-drive-stop-3.htm). The spoil surrounds the existing original headframe inspired by [Copper Globe](https://www.blm.gov/visit/copper-globe-trailhead). These are geological and scale references. No new photographs were repacked.

The local mesh vertices carry independent bedding pigment, bed support, drainage and debris weights. Fitted bases conform to the active survey and older floodplain meshes. The lower skirts disappear under that triangulated ground. Cliff faces and fragments keep the existing metric sandstone photography, material and weather response described above. Near and low archives each contain two variants of each formation and a 620 metre authoring strip for the gravel collectors. The South Rim collector follows the bends of the surveyed slope between 5282 m and 5948 m, spreading into shallower bars where tributary mouths meet the main drainage. Larger beds, collector banks and major fragments persist at the lower tier. Rebuild both archives and the artist-editable metre-scale scene from the repository root:

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/river-terraces.py -- --blend /tmp/painted-rim-terraces.blend
```

Pass `--output /tmp/other-export` after the blend path to leave the checked-out archives alone during a reproduction check.

The same authored wash strip and bed meshes fit the eastern basin from 2948 m to 3632 m and the chalk approach from 4856 m to 5286 m. The eastern shelf, the 3196–3260 m rock shoulder broken by a tributary, and the iron-rich gravel deposits lead to the existing mine scene. The chalk reach connects near and rear sandstone contacts, crosses below the narrows and meets the South Rim collector. Two original CC0, 72–78 m wide escarpments replace the narrow slabs. Bedding sites have independent dips, open joints and downslope slip wedges. Two additional Blender surfaces model graded colluvium. The 152 m study follows both banks of the Chalk approach and the 426 m study follows the 5159–5589 m side slope with coalescing fans, incised channels and detached foreground debris. The original project retains both tiers and their vertex attributes.

The eastern basin now uses a connected 2768–4196 m survey section. Five pairs of metre-scale editable Blender meshes share their section edges across both banks. Old gravel terraces and erosion channels follow separate traces under the saddle and near the mine. The new rockfall shapes and vertex fields in `tools/redmesa/east_valley.py` are original Coastline GT geometry under CC0 1.0. The uneven resistant sandstone and lower outwash follow the erosional relationships in the [NPS Capitol Reef geology guide](https://www.nps.gov/care/learn/nature/geology.htm). The original survey, road profile and archived photographic textures are shared with the existing route.

The revised east valley replaces the five-sided rubble proxies and broad smooth risers. Coastline GT authored the discontinuous lower beds, joints and feeder channels in Blender and releases that mesh work under CC0 1.0. The compact bank coordinates are unrolled along the road in metres. Their 120-unit cross section is fitted to the valley widths in `canyon-reaches.mjs`. Heights are offsets from the surveyed valley floor. The road shoulder, the mine opening and two washes keep their original alignments.

The new exposed surfaces use frontal depth samples of the existing [Poly Haven CC0 Namaqualand Cliff 02](../mesa-outcrops/CREDITS.md) by Dario Barresi and Rico Cilliers. Detached blocks use reduced versions of the same site's Rocks 01 and Boulders 02 and 05 by Greg Zaal, Jenelle van Heerden, Dario Barresi and Rico Cilliers. The eastern and Chalk banks share the original 18-ray local occlusion bake and [Cliff Side, Grand Wash and Oyler sources](../mesa-beds/README.md), together with the [existing gravel scans](north-beds/sources.json). The renderer projects the Oyler outcrop in both vertical planes and the slope plane. The new intermediate normal response reuses the Cliff Side relief map. Neither tier adds a photographic asset.

Selected footings reuse the existing [Namaqualand Cliff 01 and 02 scans and PBR maps](../mesa-outcrops/CREDITS.md). The CC0 source credits are Jenelle van Heerden and Dario Barresi for photography and Rico Cilliers for modeling. At the new sites the detached faces keep their original texture coordinates and share the archived scan textures. Both tiers conform to the surveyed ground and retain the buried back edge and road clearances. These placements require no additional scan or image downloads.

### Northern sandstone and gravel, 874–2208 m

Coastline GT modeled seven sloping banks, scour grooves, older terraces and detached fragments in Blender under CC0 1.0. The newer feet embed into the active survey and meet existing banks, dry channels and shrub colonies. The long layout reuses the independently shaped, CC0 Namaqualand Cliff 01, Namaqualand Cliff 02 and Rock Face 02 meshes with their original UVs and PBR maps. The small Rock Face 02 specimen stays between 3.1 m and 3.55 m in width. [Cliff authors and derivative checksums](../mesa-outcrops/CREDITS.md)

The granular surfaces use Rob Tuytel's [Rock Ground](https://polyhaven.com/a/rock_ground) at 1.5 m and Dario Barresi's [Sandy Gravel 02](https://polyhaven.com/a/sandy_gravel_02) at 2.53 m. Both are CC0 1.0 photogrammetric materials. The two photographs keep independent metric scales. For each quality tier the contact atlas packs colour separately from normal XY, roughness and AO, with cyclic borders for repeat and mip sampling. The atlas is used on the northern footprints only. The survey's sandstone, wet response and aerial pigment remain visible at feathered edges. [Original files and hashes](north-beds/sources.json)

To reproduce the compact maps and metric Blender patches, run these from the repository root with NumPy, Pillow, curl, cwebp and Blender 5.3.1. The editable project packs both scanned surfaces so it can be viewed offline.

```sh
python3 tools/redmesa/northern_materials.py
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/northern_beds.py -- --blend /tmp/red-mesa-northern-beds.blend
```

### Dry Creek, Salt Pan and the return, 6068–7970 m

The ten new editable Coastline GT bank sections are CC0 1.0. Resistant upper beds break into tilted blocks and gravel steps, feeding branching channels and the original open flats. The mesh contours and metre-scale detritus use the same shoreline and eroded-stone references credited above. The original road profile and terrain survey provide the grade and protected road envelope.

Changes reuse the northern PBR atlas and the same CC0 Namaqualand cliffs and Rock Face 02. The intact scan faces preserve their original UVs and roughness response. Each fragment is fitted into the new fall line so its buried edge is covered by the supporting terrace. No new photographs or materials were imported. Export the same two mesh tiers and an editable Blender project with:

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/salt_return.py -- --blend /tmp/red-mesa-salt-return.blend
```

The Salt Pan runout at approximately 6.72–7.65 km adds asymmetric gravel fans, shallow feeder gullies, and weathered rock at the mouths. The editable Blender sections incorporate samples of the CC0 Namaqualand Cliff 02 geometry by Dario Barresi and Rico Cilliers, using the existing reduced mesh in `mesa-outcrops`. The sampled relief tapers into each fan. The Blender bake keeps its drainage, sediment, and exposure attributes on both tiers. Native rabbitbrush, ephedra, and saltbush reuse the original Coastline GT CC0 arroyo kit. The placement follows rendered gravel instead of the buried land under the new fans.

### Copper Cut mine and dry fork, 3.65–4.43 km

The original Coastline GT Blender landform is CC0 1.0. Eroded sandstone banks across the mine access, low spoil beneath the existing ore bins and adjoining outwash fans form one continuous ground surface. The mine structures retain the underlying grade and footing locations. The relief reuses the reduced [CC0 Namaqualand Cliff 02 scan](../mesa-outcrops/CREDITS.md) by Dario Barresi and Rico Cilliers, plus the existing Red Canyon terrain materials. The bake integrates the scan's measured relief into the exposed dip slope. The supplied datum samples the drawn Red Mesa survey in metres. It and the editable Blender surface stay outside the browser asset path.

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/sculpt-mine-basin.py -- \
  --datum tools/redmesa/mine-datum.json.gz --blend /tmp/red-mesa-copper-cut.blend
```

### Juniper and Ferry Creek, 1.22–2.44 km

This original Coastline GT landform is released under CC0 1.0. The Blender surface uses a metre-scale sample of the existing 3DEP-based Red Canyon terrain and relief from the [CC0 Namaqualand Cliff 02 scan](../mesa-outcrops/CREDITS.md) by Dario Barresi and Rico Cilliers. The scanned surfaces are fitted into the connected terrain, with staggered beds, recessed feeder channels and alluvial toes. The patch replaces earlier separate sheets that duplicated the slopes. Both quality tiers keep the earlier road and engineered shoulder grades. Real Wingate sandstone photographs project vertically across steep faces through the existing mesa material slots. Existing CC0 dryland plant models are used in the gravel pockets and retained colonies.

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/sculpt-juniper-valley.py -- \
  --datum tools/redmesa/juniper-datum.json.gz --blend /tmp/red-mesa-juniper.blend
```

### Water Tower and Crossbedded Gulch, 0.35–0.94 km

The landform and the editable cliff sections are Coastline GT originals under CC0 1.0. The supplied datum samples the existing USGS 3DEP-based terrain and keeps the surveyed road grade. Four cliff sections use measured recesses from the [CC0 Namaqualand Cliff 02 scan](../mesa-outcrops/CREDITS.md) by Dario Barresi and Rico Cilliers. The sections contain vertical faces, recessed contacts and buried caps. Their seats are cut into the same ground as the fan and adjoining washes. The existing Wingate sandstone photos carry the exposed faces through metre-scale vertical projections. The old detached aprons at 493 and 611 m are retained as a fallback for the original relief.

The high and low meshes share the cliff profile with different sampling along the strike. The Blender project is generated from the survey datum and contains both the continuous ground and the editable rock surfaces.

```sh
Blender --background --factory-startup --python-exit-code 1 \
  --python tools/redmesa/sculpt-water-tower.py -- --blend /tmp/red-mesa-water-tower.blend
```

### Chalk Narrows sandstone and marl, 5.265–5.666 km

Coastline GT modeled the exposed beds, tributaries, gravel cones and detached rocks on the two banks in Blender 5.3.1. The mesh artwork follows the CC0 1.0 terms of the other original Painted Rim sections. The editable source is [sculpt-chalk.py](../../../tools/redmesa/sculpt-chalk.py) with its [survey datum](../../../tools/redmesa/chalk-datum.json.gz). From station 5265 to 5667 m at 3 m intervals, the datum stores the road height in centimetres and the rendered 3DEP-based terrain relative to it every 2 m across ±100 m. The local X axis follows station relative to 5465.5 m. Y measures setback and Z measures height above the road. The game maps the sections to the unchanged road and seals their edges below the terrain.

The revised cut follows a broken sandstone contact with unequal surviving ledges, a sloping collapse and a lower resistant lens. Its new control points, talus depth and fracture planes are interpretations by Coastline GT under CC0 1.0. Both the compact tiers and editable geometry use the existing photographic and scan sources below.

- [Poly Haven CC0 geometry](../mesa-outcrops/CREDITS.md) includes Namaqualand Cliff 02 by Dario Barresi and Rico Cilliers, Boulders 02 and 05 by Greg Zaal, Dario Barresi, Rico Cilliers and Jenelle van Heerden, and Rocks 01 by Greg Zaal and Jenelle van Heerden. The bake samples the exposed cliff from the front, simplifies the detached rocks, and seats each rigid fragment on the new triangle surface. An 18-ray local occlusion field covers recesses and rock contacts in both detail tiers.
- [Sandstone photographs and Cliff Side PBR](../mesa-beds/README.md) supply the two orthogonal face projections and triplanar grit, normal, roughness and height. The Grand Wash and Oyler photographs are public domain, NPS / E. Van Ness. The Castle relief is public domain, NPS. Cliff Side is CC0 from Dario Barresi, James Ray Cock and Jenelle van Heerden. The [existing CC0 gravel atlas](north-beds/sources.json) from Rob Tuytel and Dario Barresi supplies the sloping deposits. The local projection scales are artistic estimates.
- The browser loads one RTM1 tier for the long route. Rock, runoff and debris attributes control dry or wet shading. The debris byte stores ambient occlusion in its upper four bits. Shared photographs and gravel maps stay on the original texture objects. If the optional section fails to load, the previous cuts and collectors remain available.

From the project root, generate the editable scene outside the web bundle and rebuild the runtime meshes with

```sh
Blender --background --factory-startup --threads 3 --python-exit-code 1 \
  --python tools/redmesa/sculpt-chalk.py -- --out assets/terrain/desert-survey/chalk \
  --blend /tmp/red-mesa-chalk.blend
```

### Claron contacts on the long route

Coastline GT authored the two-sided sandstone and gravel sections at Water Tower (48–384 m), Ferry Creek (1660–1996 m) and Salt Pan (6900–7236 m). This original mesh artwork is CC0 1.0. The road, USGS 3DEP survey and the existing earthworks define the reference surface. The surviving cap heights, joint planes, sediment boundaries and contact slopes are interpretations for the fictional alignment. Outside the close cuts, both layouts now use oblique fracture fields on the measured upper slopes and exposed fins.

[Poly Haven CC0 meshes and authors](../mesa-outcrops/CREDITS.md) supplied Namaqualand Cliff 02 for frontal relief samples, with Boulders 02 and 05 and Rocks 01 simplified and seated on the bank triangles. The two detail levels share the existing [Cliff Side PBR and NPS rock photographs](../mesa-beds/README.md), [Rock Ground and Sandy Gravel 02](north-beds/sources.json), and [regional ground scans](../regions/README.md). No new photograph is distributed. The renderer uses metre-scale world projections, sampled material normals and roughness, and the short-range ambient occlusion baked in Blender. Existing Coastline GT CC0 wash shrubs follow the exposed gravel pockets. The older aprons remain as a loading fallback.

Rebuild from the repository root using Node and Blender 5.3.1. The temporary datum contains elevations in centimetres sampled on a two-metre grid. The editable Blender scene has unrolled sections in metres, with local X along the road, Y across the bank and Z above road level. Each runtime section is bent onto the original route by the loader.

```sh
node tools/redmesa/claron-datum.mjs > /tmp/gt-claron-datum.json
Blender --background --factory-startup --threads 3 --python-exit-code 1 \
  --python tools/redmesa/sculpt-claron.py -- --datum /tmp/gt-claron-datum.json \
  --blend /tmp/gt-claron.blend
```

### Claron strike belts and outwash

Coastline GT authored the new rock members, incision profiles, levees and fitted deposits in [strike-belts.py](../../../tools/redmesa/strike-belts.py) and the upper faults in [east_valley.py](../../../tools/redmesa/east_valley.py). These mesh contributions are CC0 1.0. Blender uses metres with X along strike, Y across the deposit and Z up. The runtime fits the tops to local bedding planes and the skirts to the drawn 3DEP surface. The two road alignments share the water-tower approach and have independent formations elsewhere. The fault traces and joint scale are artistic interpretations. The [USU Red Canyon photography](https://extension.usu.edu/rra/photos/red-canyon) was consulted as a visual reference only.

- Frontal depth samples reuse the CC0 [Namaqualand Cliff 02](../mesa-outcrops/CREDITS.md) mesh by Dario Barresi and Rico Cilliers. The seated fragments reuse CC0 Namaqualand Rocks 01 and Boulders 02 and 05 by Greg Zaal, Jenelle van Heerden, Dario Barresi and Rico Cilliers. Each mesh tier bakes its own short-range occlusion. The high and low archives are loaded separately. Distant sections use a reduced index range over the same vertices.
- The exposed floor and verge reuse the 512 px CC0 [Sandy Gravel 02 colour and relief](../mesa-wash/SOURCES.md) by Dario Barresi with 2.5 m mapping. The long layout shares the existing [Cliff Side and NPS photography](../mesa-beds/README.md), [gravel atlas](north-beds/sources.json) and Coastline GT wash shrubs. The upper slopes extend drainage across the surveyed headwaters. All files referenced here are local derivatives.

Rebuild both editable scenes and their runtime tiers from the checkout root. Use Blender 5.3.1. To keep the working assets untouched, provide a separate output directory with `--out` for the first script and `--output` for the second.

```sh
Blender -b -t 3 --factory-startup --python-exit-code 1 -P tools/redmesa/strike-belts.py -- --blend /tmp/strike.blend
Blender -b -t 3 --factory-startup --python-exit-code 1 -P tools/redmesa/river-terraces.py -- --blend /tmp/river-terraces.blend
```

### Plateau watershed and exposed footwalls

Both Red Mesa alignments use a common series of oblique sections reconstructed in Blender from the [USGS 3DEP and Utah Geospatial Resource Center Fruita bare-earth survey](../mesa-survey/README.md) (UT_StatewideSouth_2020_A20, US public domain). Coastline GT extracted the 4 m overview of the existing height archive, rotated and rescaled individual sections, carved dry tributaries, fractured the cap, and re-seated the perimeter against the local Red Canyon terrain. These are adapted landforms on a fictional road. The distant silhouettes are real depth geometry. The terrain grid beneath the running surface is unchanged.

The long alignment also uses four close cuts in the Juniper, mine and Salt Head reaches. The [Namaqualand Cliff 02](../mesa-outcrops/CREDITS.md) scan by Dario Barresi and Rico Cilliers (Poly Haven, CC0 1.0) supplies the fitted cliff relief. The existing [Rock Face albedo, normal and roughness](../regions/README.md) by Greg Zaal and Dario Barresi (Poly Haven, CC0 1.0) and [NPS Grand Wash photography](../mesa-beds/README.md) by E. Van Ness (US public domain) follow the inclined strata. The [Fruita Canyon photograph by NPS / Lynne Mager](https://www.nps.gov/colm/planyourvisit/scenic-rim-rock-drive.htm) was used as a reference for the relationship between the cliff edge and scree slopes. Its pixels were not distributed.

Coastline GT authored the modified relief, contact and erosion masks and exposed profiles. Blender coordinates are X east along game X, Y opposite game Z and Z up. The footwall Z values are offsets above the supporting terrain. Distances are in game metres. The CGD2 archives contain the horizontal transform per grid, signed elevation deltas in eighths of a metre, a contact mask and fissure occlusion. Low detail retains the same boundaries and samples every second vertex along each axis. Only the selected tier loads in game.

Rebuild the editable scene and both archives from repository inputs with Blender 5.3.1. Pass `--output` after the blend path for an isolated reproduction.

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/redmesa/canyon-divides.py -- --blend /tmp/Canyon-Divides.blend
node tests/regression/v98/test-v98-desert-divides.mjs
```

## Depositional fans and rooted washes on both routes

Coastline GT authored the branching fan meshes, weathering and plant placement in
`alluvial-fans.mjs`. Graded pockets, broken beds and dry-channel edges reference
[Grand Wash in Capitol Reef](https://runwildmychild.com/exploring-capitol-reef-with-kids/)
and the [National Park Service upland shrub catalogue](https://www.nps.gov/care/learn/nature/shrubs.htm).
These are visual references only. The fans use the same USGS-derived game surface and
sediment material as the surrounding terrain. The root solver follows the visible
Blender sections wherever they rise above the measured soil.

The `scree.bin.gz` and `scree-low.bin.gz` meshes are Blender reductions of the four
[Poly Haven Namaqualand Rocks 01](https://polyhaven.com/a/namaqualand_rocks_01)
scans by Greg Zaal and Jenelle van Heerden, [CC0 1.0](https://polyhaven.com/license).
Welded positions retain split UV islands, surface normals and the existing colour,
normal and ARM maps. The game regrades the rock varnish for local sediment. The
[original asset manifest](../mesa-outcrops/sources.json) records the upstream sources.
The two layouts also reuse [the CC0 scrub, dried grass, fallen wood and Utah juniper
photography](../mesa-flora/CREDITS.md) credited there to James Ray Cock, Jenelle van
Heerden, Rico Cilliers, Greg Zaal and Z3lvs / zx3lvta7us. The new short-range
juniper crowns fan out around individual woody forks. The existing distant cutouts
start beyond the close and middle slope communities.

Rebuild both stone tiers and an editable Blender file offline from the retained
source meshes and PBR maps. The editable file retains the decimation modifiers.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/redmesa/scree-lod.py -- /tmp/red-mesa-scree.blend
node tests/regression/v98/test-v98-desert-piedmont.mjs
```
