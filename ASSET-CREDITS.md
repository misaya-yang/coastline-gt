# Coastline GT — Asset and source notes

## Which rights travel with the game?

The game contains a mix of project work and separately licensed material. [PolyForm Strict 1.0.0](LICENSE) for Coastline GT's own contributions **does not change the rights granted by third parties**, including permission to adapt or use their material commercially where their licences allow this. Keep this file, the linked credits, licence files and modification notes with copies of the game. Do not treat the complete `assets/` directory as a collection of exclusively owned or unrestricted stock artwork.

- **Vehicle artwork:** the [eight artist-licensed models, their adapted meshes and showroom renders](assets/cars/FLEET-CREDITS.md) and corresponding [opponent meshes](assets/rivals/CREDITS.md) retain the documented **CC BY 4.0** rights and credits. The [three fictional rally cars](assets/rally/CREDITS.md) use CC0. Software, archive or dataset licences are not a substitute for a model's individual grant.
- **Brands are separate:** the artist grants concern their 3D works, not vehicle manufacturers' names, model design rights, badges, tyre marks or dealer artwork. The original [930 donor](assets/cars/930/CREDITS.md) had a multi-mark decal sheet. This distribution replaces that sheet with an independently drawn, unbranded hood insert. Other depictions still carry their documented brand exceptions; this is not a stock logo collection. No manufacturer affiliation or endorsement is claimed.
- **Surfaces, landscape and sound:** the Poly Haven HDRIs, PBR captures and scans and the Tevy models cited below are CC0. This does **not** describe all scenery: geographic inputs use their own terms. The [R8 exhaust recording](assets/audio/captures/CREDITS.md) is CC BY 4.0; the other listed Freesound recordings are CC0. The [eight Sound-produced engine banks](assets/audio/sound/CREDITS.md) are project-specific effects, not recordings licensed by car manufacturers.
- **Code and fonts:** the bundled [Three.js MIT notice](vendor/three/LICENSE), [Barlow Condensed OFL 1.1](assets/type/OFL.txt) and [EZ-Tree MIT notice](assets/terrain/tree-v95/LICENSE-EZ-TREE.txt) remain intact.

**Copernicus WorldDEM-30 distribution notice** ([licence, art. 6](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf)). The modified Haruna and Bayanbulak elevation layers were produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. No endorsement is implied. Subsequent distributors of these data, modified or not, must retain the applicable notices and comply with article 6. The [Haruna](assets/terrain/haruna-geology/CREDITS.md) and [Bayanbulak](assets/terrain/bayin/README.md) ledgers describe the actual changes. Sentinel imagery and ESA WorldCover have separate credits in those regional records and the [Ginestre ledger](assets/terrain/ginestre-outcoast-CREDITS.md).

## Source index

- Original Coastline GT track layout, driving code and SVJ-inspired study: retained as the baseline and reference. The original design study is not a scan or a production Lamborghini model.
- [Barlow Condensed and Archivo](assets/type/CREDITS.md), The Barlow and Archivo Project Authors (SIL OFL 1.1). Instrument graphics and route symbology authored for Coastline GT.
- Three.js: [MIT](vendor/three/LICENSE), vendor source included.
- External materials and models are credited with their specific asset when bundled. Brand marks and vehicle designs do not imply sponsorship or endorsement.

- [1975 Porsche 911 (930) Turbo model and conversion notes](assets/cars/930/CREDITS.md), by Karol Miklas / Lionsharp Studios.
- [Photographic environment and reflection lighting](assets/lighting/CREDITS.md), Poly Haven (CC0).
- [Road, gravel and masonry photography](assets/road/CREDITS.md), Poly Haven (CC0).
- [Coastal rock, terrain surfaces and foliage scans](assets/terrain/SOURCES.md), Poly Haven (CC0).

## Recorded engine audio

- **Lamborghini Murciélago LP670-4 SuperVeloce** (sound only): cheesepuff, [Lambo idle and rev.mp3](https://freesound.org/people/cheesepuff/sounds/112075/) and [lambo rev.mp3](https://freesound.org/people/cheesepuff/sounds/112076/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The author identifies these as recordings from a visit to a Lamborghini dealership. Lamborghini's [model page](https://www.lamborghini.com/en-en/history/murcielago-lp-670-superveloce) identifies the engine as a naturally aspirated 6.5 L V12. The game uses the actual recorded waveform, cut, filtered, re-timed and crossfaded into loops. The sound does not claim that the on-screen Porsche has a V12.

- [Recorded Murciélago V12](assets/audio/CREDITS.md), Cheesepuff (CC0).

## Touring fleet and revised audio
- [Eight vehicle designs — licences and original geometry](assets/cars/FLEET-CREDITS.md). Imported cars are attributed individually and model adaptations are documented; original design studies are unaffiliated interpretations.
- [Engine sound and attribution](assets/audio/CREDITS.md) and [R8, selector and compressor recordings](assets/audio/captures/CREDITS.md).
- Regional scenery includes bundled CC0 photographic materials; routes and regional scenery geometry are original. See the regional material source manifest.

- [Regional CC0 PBR scans and HDR source manifest](assets/terrain/regions/SOURCES.json): original source identifiers, download variants and verified checksums.
- [Bayin rally opponents](assets/rally/CREDITS.md): three independent CC0 artworks, selectively loaded only for Bayin AI race.
- [Further regional terrain and canopy source notes](assets/terrain/regions/README.md).
- [Art-directed local scenery scans](assets/terrain/detail-v9/CREDITS.md).

## V95 model pass
- [New SVJ external model, CC BY 4.0](assets/cars/svj/CREDITS.md) and [derived opponent geometry](assets/rivals/CREDITS.md).
- [Tevy authored CC0 dock machinery, cargo ship, milling and woodland buildings](assets/terrain/architecture95/SOURCES.json).
- [Photographic scanned road hardware](assets/road/furniture-v95/CREDITS.md).
- [Regional survey elevation sources](assets/terrain/regions/SURVEY95-SOURCES.json), [additional scanned landforms](assets/terrain/regions/V95-ROCK-SOURCES.json).
- Conifer geometry generated with Daniel Greenheck's [EZ-Tree v1.1.0](https://github.com/dgreenheck/ez-tree), [MIT](assets/terrain/tree-v95/LICENSE-EZ-TREE.txt) with offline density/shape adaptations. Needle photography derives from previously credited local atlas and Douglas sprig; no bundled third-party generator runtime.

## V98 visual additions
- [Alder Mill conifer geometry and photo-derived bough atlas](assets/terrain/woodland-v98/CREDITS.md).
- New exposed rock cuts, coastal fishing-yard craft and industrial sheds are original geometry; reuse existing credited materials.
- The ribbed saguaros, embedded stones and gravel clusters in Red Mesa and Bayin are original Coastline GT geometry and vertex colors. Saguaro shape follows the [U.S. National Park Service species notes](https://www.nps.gov/articles/saguaro-cactus-facts.htm). Cluster placement was informed by the Arizona-Sonora Desert Museum's [Desert Soils](https://www.desertmuseum.org/books/nhsd_desert_soils). The reference photographs are not redistributed.

## Port Meridian, Ginestre and Col des Aiguilles architecture

- [Bonded warehouse, machine hall and cold store](assets/terrain/port-industrial/DOCK-HOUSES.md), [crane and cargo equipment](assets/terrain/port-industrial/MACHINERY-SOURCES.md) and [steam plant and receiving yards](assets/terrain/port-industrial/BACKLOT-SOURCES.md) document the original local geometry, material reuse and authoring tools.
- Coastline GT contributors authored the expanded port warehouse and office geometry, metre-based glazing, revised cold-storage bays, covered dispatch lane with trailer, and Ginestre plaster and roof treatment for this project. These additions use the project's existing source licensing terms.
- Port sheets reuse Charlotte Baglioni's [Rusty Corrugated Iron](https://polyhaven.com/a/rusty_corrugated_iron) ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)) and their packed maps. The shed walls, doors and roofs use this local scan in place of consuming new image files.
- The pier deck uses the previously bundled [Concrete Floor](https://polyhaven.com/a/concrete_floor) by eye-candy.xyz ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). The existing albedo and packed roughness are shared with the nearby ground. Slab joints, dampness and tire lanes are original shading.
- The south-exchange work yards and converted workshops use the same concrete scan at its 2.1 m capture width. The chassis, railheads, curb, and pavement markings are original to Coastline GT. The outbound ISO container is an individual unit of the existing [Tevy CC0 container stack](assets/terrain/architecture95/SOURCES.json). [Port of Los Angeles terminal plans](https://portoflosangeles.org/kmedia/getmedia/ea502e22-1e26-4876-8b61-6184feb9fd03/B121-131-DEIR-Chapter-2-Project-Description#page=5) and the [PIANC pavement guidance](https://www.pianc.org/publication/design-and-maintenance-of-container-terminal-pavements/) informed the separate traffic, equipment and loading areas.
- The southern water-service pad, warehouse ventilation, and pier inspection canopy are original gameplay scenery by Coastline GT contributors. Pump vessels and building panels reuse the locally bundled corrugated iron and the [freight material atlas](assets/terrain/detail-v9/CREDITS.md).
- The receiving shed's loading front and dispatch office's street return use the same credited steel and concrete scans. Coastline GT contributors drew the practical windows, folding shutter, corner rain cover, pedestrian guard and small painted depot signs.
- The dispatch-yard tractor and trailer geometry, yard turn markings, gate rails and the central office annex are original. The trailer sides reuse the credited corrugated steel weathering.
- The dispatch tractor's revised original bodywork, wheels, glass and chassis details were informed by the [Volvo FH exterior photography](https://www.volvotrucks.fr/content/dam/volvo-trucks/markets/france/brochures1/Volvo_FH_Product_Overview_Euro6_2020_FR-FR.pdf#page=13). No photograph, model or manufacturer mark was incorporated.
- Ginestre's original plaster and roof geometry uses the previously credited [local limewash and plaster normal](assets/road/CREDITS.md). Changes affect tint, damp shading and ceramic surface relief.
- The [Port of Los Angeles photo gallery](https://portoflosangeles.org/news/photo-gallery), [Newham's Pudding Mill planning document](https://www.newham.gov.uk/downloads/file/8213/document-06#page=35), and [UNESCO's Ligurian coast documentation](https://whc.unesco.org/en/list/826/) informed the original design.
- Coastline GT contributors authored the larch, fieldstone, eaves, shutters, exterior stair flights and their stone footings for the Alpine refuge and outbuildings. The [Valais collection at Ballenberg](https://development.ballenberg.ch/en/guide/theme-zones/valais/) informed the use of level timber sills over stepped hillside masonry.
- Coastline GT contributors authored the continuous Red Mesa sandstone window and the roadside pump shed. The arch shares the route's existing [sandstone scan and normal map](assets/terrain/detail-v9/CREDITS.md). Form and construction references include the National Park Service's [Arches geodiversity atlas](https://www.nps.gov/articles/nps-geodiversity-atlas-arches-national-park-utah.htm) and [Painted Desert maintenance building photographs](https://irma.nps.gov/DataStore/FileSource/Get/2306779?filename=Painted_Desert_Community_Complex_NHL_WSecFinal_2021-09-02_508.pdf#page=105).
- Red Mesa's erosion-window buttresses, late switchback shelf and wash talus adapt the bundled [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02) photogrammetry by Rob Tuytel and Rico Cilliers ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Both existing levels retain UVs and original capture normals. The scene adjusts scale, bedding angle, rock tint and ground placement. The split-level arch profile, creosote, brittlebush, agave and tapered distribution-feeder geometry are original Coastline GT work. [USGS geology of Arches](https://www.usgs.gov/geology-and-ecology-of-national-parks/geology-arches-national-park) and [Arizona-Sonora Desert Museum](https://desertmuseum.org/books/nhsd_geologic_origin.php) informed weathering and the arrangement of the talus fans.

## Photographic skies and road surfaces

- [Regional skies](assets/lighting/sky/CREDITS.md) from Greg Zaal, Sergej Majboroda and Jarod Guest. Four CC0 radiance captures are exposed, cropped, encoded and registered to the sun.
- [Grass, dirt, rock and scree](assets/terrain/regions/AERIAL-SOURCES.json) by Rob Tuytel and Amal Kumar, CC0. The [processing notes](assets/terrain/regions/README.md) describe spatial scale and packed displacement.
- [Road wear and rolled steel](assets/road/CREDITS.md) from Rob Tuytel and Amal Kumar, CC0. The game combines local aggregate, broad wear, sheet oxidation and roughness at their own scales.
- The timing posts, sleeves, bases, static terrain exposure and tidal shelf are original Coastline GT work. The shelf traces the waterline of the [surveyed coastal headlands](assets/terrain/GINESTRE-SOURCES.md).

## Fruita gorge

The optional Red Mesa driving sample follows the existing fictional SR 66. The road bench and cliff placements are authored for Coastline GT. The source surveys, photography and geometry have different footprints.

- [USGS and Utah 3DEP elevation](assets/terrain/mesa-survey/README.md) and [USDA NAIP aerial photography](assets/terrain/mesa-orthophoto/SOURCES.md) cover the same 4.1 × 4.7 km area. Public domain. The vertical reference is shifted to the game datum. The road bench and rock returns are fitted locally. Upright sections use the original USGS LiDAR point returns with authored joints and cliff ledges.
- [Grand Wash vertical photographs](assets/terrain/mesa-beds/README.md) by NPS / E. Van Ness, public domain. Cropped Wingate and tafoni details are projected onto steeper slopes. The NPS photograph of The Castle supplies band-limited material variation for talus, ledges and clay. Projection dimensions are estimates.
- [Rock photogrammetry](assets/terrain/mesa-outcrops/CREDITS.md), [plant geometry and photographs](assets/terrain/mesa-flora/CREDITS.md) and [gravel and dry soil](assets/terrain/mesa-wash/SOURCES.md) are Poly Haven CC0 derivatives. The Karoo rock and vegetation serve as visual stand-ins. The scans retain photographic UVs, with geometry reduction, rescaling, colour changes and contact shading.
- [Asphalt and aggregate](assets/track/mesa-pavement/CREDITS.md) use CC0 Poly Haven scans. [Roadside hardware](assets/track/mesa-metal/CREDITS.md) is original work on the existing support and barrier layout.
- [Sky lighting](assets/lighting/sky/CREDITS.md) uses CC0 photographs with local prefiltering. [Black Snow's F40](assets/cars/f40/CREDITS.md) retains its CC BY 4.0 attribution. Coastline GT added moving reflections, panel-space water beads, body and wheel shading, and shadow casting by the original engine and interior.

- The [Fruita orchard and agricultural buildings](assets/terrain/fruita-ranch/CREDITS.md) use the existing licensed timber and galvanized metal. The [inner-valley beds](assets/terrain/mesa-upper/CREDITS.md) and southern ledges are authored Blender reconstructions tied to the survey.

## Regional landscapes

- [Ginestre](assets/terrain/ginestre-outcoast-CREDITS.md) uses original terraced houses, weathered headlands and tidal reefs. The terrain and vegetation credits in [Ginestre sources](assets/terrain/GINESTRE-SOURCES.md) still apply. [Stone walls and parapets](assets/track/ginestre-masonry-CREDITS.md) reuse the scanned rock finish.
- [Col des Aiguilles](assets/terrain/alpine-snowmelt-CREDITS.md) has original snow fences, scoured rock and culverts. [Haruna](assets/terrain/haruna-CREDITS.md) has original retaining masonry and understory. These share previously credited Poly Haven CC0 surfaces.
- The [Haruna ground and exposed rock](assets/terrain/haruna-geology/CREDITS.md) adapt Copernicus WorldDEM-30 to the fictional route and place locally grounded Blender assemblies of CC0 rock scans. The linked credits identify each source and transformation.
- Haruna's [planting and Blender trees](assets/terrain/haruna-flora/CREDITS.md), [drainage and road detailing](assets/track/haruna/CREDITS.md), [roadside buildings and utilities](assets/terrain/haruna-architecture/CREDITS.md), [reinforced cuts](assets/terrain/haruna-slope-frame-CREDITS.md) and [daylight sky](assets/lighting/sky/CREDITS.md#haruna-daylight) have separate source and processing notes.
- [Bayanbulak](assets/terrain/bayin/README.md) uses NASA/NGA SRTM elevation and **contains modified Copernicus Sentinel data [2023]**. The fictional road is preserved and the survey is rescaled to the surrounding valley. The new slope field incorporates **Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018**, with the full notice and modifications listed in the linked source record. [Roadside stone and vegetation](assets/terrain/bayin-verge-CREDITS.md) and the [seasonal camp](assets/terrain/BAYIN-YURT-SOURCES.md) have separate records.
- [Alder Mill](assets/terrain/woodland-v98/CREDITS.md) uses original conifer branching and LOD geometry with CC0 needle photography. [Port Meridian](assets/terrain/port-industrial/SOURCES.md) uses original facilities, ground marks, industrial equipment and locally processed surfaces.
- [Regional paving](assets/track/asphalt/CREDITS.md) reuses the road scans. [Sky sources](assets/lighting/sky/CREDITS.md) cover the directional rain texture and wet reflection probe. Coastline GT authored the local drainage and visibility fields.

### Local survey and lighting details

- The [coastal relief and orchard record](assets/terrain/ginestre-outcoast-CREDITS.md) includes the Ligurian height field, land cover, surf and local vegetation. [Alpine survey](assets/terrain/alpine-survey-CREDITS.md) records IGN LiDAR HD, BD ORTHO, the Mountainside scan and their respective processing and terms.
- [Red Mesa](assets/terrain/desert-survey/CREDITS.md) uses registered USGS terrain and NAIP imagery. The highland marshes, alluvial fans, shelter construction and vegetation textures are documented with the [Bayanbulak sources](assets/terrain/bayin/README.md).
- The standard Red Mesa circuit's [water tower, power distribution and succulent record](assets/terrain/RED-MESA-ROADSIDE-CREDITS.md) covers the construction and plant references, original meshes, and reused metal and timber scans.
- [Haruna](assets/terrain/haruna-CREDITS.md), [Alder Mill](assets/terrain/woodland-v98/CREDITS.md), [Meridian](assets/terrain/port-industrial/SOURCES.md) and [the road surface library](assets/track/asphalt/CREDITS.md) list individual authors and transformations. The road furniture, approach luminaires, teahouse, quay equipment and visibility calculations are original Coastline GT work unless otherwise indicated.
- [Registered clear skies](assets/lighting/sky/CREDITS.md#registered-daylight-sunset-and-moonlight) use CC0 captures by Greg Zaal and Sergej Majboroda with edits by Jarod Guest. The [vehicle finish record](assets/cars/FLEET-CREDITS.md) covers additional exterior geometry, finishes, tyre relief and plates.
- [Vehicle studio](assets/lighting/studio/SOURCES.md) uses a CC0 photographic light field, reused floor materials and original softbox geometry. The floor occlusion is integrated from the selected vehicle.
- [Regional rain skies](assets/lighting/sky/CREDITS.md#regional-storm-exposures) use four additional Poly Haven CC0 panoramas by Dimitrios Savva, Grzegorz Wronkowski and Sergej Majboroda, with processing by Jarod Guest where listed. Coastline GT removed the terrestrial portion, metered the sky, resampled in linear light and encoded the lighting hemisphere locally. The storm fronts, droplet motion and terrain irradiance calculations are original code.
- [Coastal terraces](assets/terrain/ginestre-parcels-CREDITS.md), [Alpine moraine and snow channels](assets/terrain/alpine-snowmelt-CREDITS.md), [steppe road cuts](assets/terrain/bayin/README.md), [Haruna forest and road fittings](assets/terrain/haruna-CREDITS.md), [Alder creek banks and fallen timber](assets/terrain/woodland-v98/CREDITS.md) and [Meridian transfer yards](assets/terrain/port-industrial/SOURCES.md) document the regional modelling work, scan transformations and reused materials.

## Interactive engine banks

[Sound source notes and edit decisions](assets/audio/sound/CREDITS.md) identify the eight separate engine banks, their generated source recordings, the air-release effects and the offline processing. [Powertrain references](assets/audio/ENGINE.md) also document the separate fallback system.

## Long routes and workshop

The [six alternate alignments and structural art](assets/terrain/grand/CREDITS.md) include the Skagit USGS elevation derivative. The [Galibier cuts](assets/terrain/alpine-schist/CREDITS.md), [coastal working landscapes](assets/terrain/ginestre-outcoast-CREDITS.md), [industrial docks](assets/terrain/port-industrial/SOURCES.md), [Alder woodland](assets/terrain/woodland-v98/CREDITS.md), [Tian Shan meadows](assets/terrain/bayin/README.md) and [canyon shelves](assets/terrain/desert-survey/CREDITS.md) retain separate source ledgers.

The [bodywork, exhausts](assets/workshop/aero/CREDITS.md), [wheels and brake assemblies](assets/workshop/wheels/CREDITS.md) are Coastline GT Blender designs. The livery shapes and workshop icons are original. The installed body meshes, measured lens seats and light guides remain subject to the respective vehicle credits above. The source jig `tools/workshop/bake-optics.mjs` traces existing lamps and generates a local millimetre-scale placement table. [R8 lens correction](assets/cars/r8/CREDITS.md). The tiny prisms and reverse-light geometry were authored for this project.

Workshop sound uses the previously documented [Sound banks](assets/audio/sound/CREDITS.md). It selects donor recordings and reshapes pressure, filters and shift timing. A belt-drive sound is approximated with the existing pressure layer. No additional recordings or music are included. Engine reference points are linked to their respective sources in [the powertrain data](src/workshop/performance-data.mjs). Intervening torque, inertia and retrofit values are game calibrations.

### In-car driving and wet forest

The cockpit rig, instruments, procedural gloves, glass deposition, flexible wiper geometry and real-time dynamics are Coastline GT work. The original donor licences remain in force for the [F40](assets/cars/f40/CREDITS.md) and [Chiron](assets/cars/chiron/CREDITS.md). See the [wet forest ground scans](assets/terrain/woodland-v98/CREDITS.md) and [understory](assets/terrain/woodland-v98/UNDERSTORY-SOURCES.md) for the sources, authors, CC0 terms and adaptations. No NVIDIA scripts, footage, frames or sound assets are distributed.

The [wheel housings, suspension and arch fit](assets/cars/axles/CREDITS.md) and fitted cockpits are authored by Coastline GT. The model-specific sources and adaptations are recorded for [Porsche](assets/cars/cabins/PORSCHE-SOURCES.md), [R8 and AMG](assets/cars/cabins/SPORT-CREDITS.md), [GT-R and SVJ](assets/cars/cabins/SUPER-CABINS.md), [Chiron](assets/cars/cabins/chiron-SOURCES.md) and the [F40 bridge wing and cabin](assets/cars/f40/CREDITS.md).

### Regional scenery and studio fabrication

- [Alder forest source ledger](assets/terrain/woodland-v98/PINE-FOREST-SOURCES.md) lists the individual Poly Haven trees, forest floor and original broadleaf variants. The [windthrow](assets/terrain/alder-south-windthrow-CREDITS.md) and [high pass conifers](assets/terrain/alpine-biome/CREDITS.md) have separate geography, branching and source models.
- [Haruna hillside](assets/terrain/haruna-geology/CREDITS.md), [slope protection](assets/terrain/haruna-slope-frame-CREDITS.md) and [regional flora](assets/terrain/haruna-flora/CREDITS.md) cover the fitted scan, road drainage and Blender vegetation. The [coastal habitat](assets/terrain/ginestre-biome-CREDITS.md) covers the Mediterranean forms.
- [Bayanbulak terrain](assets/terrain/bayin/README.md), [meadow plants](assets/terrain/bayin/vegetation/CREDITS.md), [Red Mesa channels](assets/terrain/desert-survey/CREDITS.md), [estuary](assets/terrain/estuary-CREDITS.md) and [working port](assets/terrain/port-industrial/SOURCES.md) document the drainage, agricultural and industrial meshes.
- [Showroom architecture](assets/lighting/studio/SOURCES.md) documents the fabricated shell, fixtures and tools. Blender inputs and rebuild scripts are kept outside the browser package.

## Route surveys, branch roads and driving sounds

- Coastline GT authored the [four optional alignments](assets/track/choices/), junction sign faces, bank geometry and local pavement wear. Original project code follows the repository license. The new roads reuse existing elevation data, Blender forms and scanned material sources. See the [Needle Pass](assets/terrain/alpine-snowmelt-CREDITS.md), [Painted Shelf](assets/terrain/desert-survey/CREDITS.md) and [Port Meridian](assets/terrain/estuary-CREDITS.md) modification notes for the original credits and asset licenses.

- [Yunling Gorge](assets/terrain/yunling/CREDITS.md) and [Akina Twin Ridges](assets/terrain/haruna-traverse/CREDITS.md) include the elevation references, authored roads and model build steps.
- [Alder valley](assets/terrain/alder-skagit/CREDITS.md), [forest crowns](assets/terrain/woodland-v98/CREDITS.md), [quay and forest roads](assets/track/asphalt/CREDITS.md), [Meridian factories](assets/terrain/port-campus/CREDITS.md), [bridge](assets/terrain/port-industrial/SOURCES.md) and [cargo equipment](assets/terrain/port-industrial/MACHINERY-SOURCES.md) have separate source ledgers.
- [Tyre, road and nitrous effects](assets/audio/traction/CREDITS.md) cover the original Sound recordings, local edits and game mix.
