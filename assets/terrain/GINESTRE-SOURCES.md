# Ginestre / surveyed coastal districts (V96)
## Measured land, not a backdrop
Five original map-local vista meshes use public [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), tile [N44E009](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N44/N44E009.hgt.gz), retrieved 2026-12-22. Input SHA-256: `4d5392dd3ee786c30c7fdf9f4a062a0a9b66ab3bc7f380bfb5b6380397ac218f`.
Original tile 3,601 × 3,601. Five geographically distinct 89 × 61 north-up windows from Liguria: Punta Mesco, Bonassola, Levanto inlet, Monterosso, Vernazza. Bilinear resampling, metre elevation quantization (3 or 4m), rotated/horizontally scaled and vertically compressed to fit coastal racing geography. Cropped rear margins descend gently into sea; rocky fringe, water and road placement are authored. The racing circuit is fictional: this is not an exact road survey or a 1:1 recreation of the villages.

[Mapzen / Tilezen attribution and sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data courtesy of NOAA. The product is a geographical composite, not a point-by-point assertion that each elevation came from an individual satellite mission.

## Light, crops and rock
The [Cinque Terre National Park natural habitats](https://www.parconazionale5terre.it/pagina.php?id=61) and [park terrace maintenance guidelines](https://db.parks.it/pdf/sitiufficiali/PN5TRdocumento-7-1.pdf) informed the sparse maritime low shrubs, successively higher woody cover, tilted rock and dry-stone agricultural terraces. No park reference photos were copied. Joined blocks and rows, seafloor rocks and flowering-broom geometry are original code. Existing locally packaged CC0 ground captures are reused without another network dependency; creators and exact source titles are in SOURCES.md.

The cape meshes retain their distinct elevation windows and original submerged perimeter. Game-local edits lower the central skyline to show the cape behind it, cut back weak beds, and raise discontinuous ledges above the wave-cut foot. The three forward capes have different rock tones and bed dips. The tide darkens the lowest exposed rock. The road bed, lighthouse and ocean geometry use their existing geometry.

All five capes share the existing 20 m Coast Land Rocks 01 diffuse map under CC0. Rob Tuytel photographed and processed the surface. Rico Cilliers tiled and adjusted it. The game projects the scan along three axes and uses the exposed bed geometry to weight its weathered features. The map file needs no extra request. [Coast Land Rocks 01](https://polyhaven.com/a/coast_land_rocks_01) · [Packaged source and derivative notes](SOURCES.md)

Uneven sandstone packets end along strike and give way to recessed pelitic layers. Cross-cutting gullies interrupt the exposed ledges and join weathered material at the wave-cut foot. The mix and relative slope refer to the park's published coastline photographs and geomorphology. The game-local erosion and lithology are original. [Cinque Terre geological survey, Andrea Cevasco](https://www.parconazionale5terre.it/pdf/Inquadramento_geologico_franosita-CinqueTerre-Cevasco-04_03_2019.pdf#page=18) · [Coastal erosion guidelines](https://www.parconazionale5terre.it/pdf/Linee_guida_rischio_costiero_MAREGOT.pdf#page=6)

### Hillside drainage and sea response

Coastline GT contributors wrote the downhill catchment and concavity solver in `ginestre-runoff.mjs`. It operates on the authored survey and cliff grids above. Each knot contributes its represented area, and roadside cuts intercept downhill accumulation. The exposed shale and maquis blend in `ginestre-inland.mjs` uses that result with the existing shore and soil scans. No new photograph or aerial image is embedded in these channels. The sea shader shares the [registered Ginestre sky](../lighting/sky/CREDITS.md#registered-daylight-sunset-and-moonlight) and estimates wind roughness, masking and solar return over distant wave footprints. All game-authored work retains the repository license.

### Serra watershed, Punta Mesco and the Foce inlet

Coastline GT contributors adapted [the Mapzen N44E009 survey](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N44/N44E009.hgt.gz) credited at the top of this file. Its source hash and Copernicus, EU-DEM, USGS and NOAA attribution apply here too. The [Blender source](../../tools/ginestre/topography.py) reprojects the inland field along the existing WorldCover axes and fits an adjacent divide behind the south pass. The Mesco and Foce windows use separate rotations and scales. Blender keeps the sampled and incised profiles as separate shape keys. The game blends these elevations into the authored road cuts and estuaries. The grid pitches are game-space metres, not a survey resolution claim.

The three relief fields derive from Rob Tuytel and Rico Cilliers's [Coastal Cliff 01](scanned-outcrops/CREDITS.md) under [CC0 1.0](https://polyhaven.com/license). The Blender script casts rays into the full-resolution sections, removes the placement plane and reduces each section to signed fracture relief. The surface projections reuse the existing Coast Land Rocks 01 dry and weathered channels. [Andrea Cevasco's field photographs on pp. 18 and 25](https://www.parconazionale5terre.it/pdf/Inquadramento_geologico_franosita-CinqueTerre-Cevasco-04_03_2019.pdf#page=25) informed the inclined beds and wooded cape profiles. No reference photograph is redistributed.

From the repository root, rebuild with Blender 5.3 and the original compressed survey. The first command uses the existing editable coastal cliff sections and writes a local Blender scene. The optional second command exports again after vertical edits. Keep the grid locations and ordering.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/ginestre/topography.py -- --hgt /path/to/N44E009.hgt.gz --blend /tmp/Serra.blend
blender --background --factory-startup --disable-autoexec /tmp/Serra.blend --python-exit-code 1 \
  --python tools/ginestre/topography.py -- --out /tmp/ginestre-topography-data.mjs
```

Only the packed [survey module](ginestre-topography-data.mjs) is loaded by the coastal terrain entry. The source DEM, survey PDF and editable scene stay outside the site.
