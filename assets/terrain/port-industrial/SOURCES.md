# Meridian industrial facilities

Coastline GT authored the geometry, palette, wear placement and site layout. Dimensions and mechanical arrangements use the following visual and engineering references. No manufacturer's logo, photography, CAD or commercial game data is included.

- The 45 tonne reach-stack class has roughly 6–7.5 m wheelbases. Our 6.5 m machine uses a front dual-wheel axle, single steer tyres at the rear, low counterweight, glazed elevated cab, inclined telescopic boom, two lift rams and a transverse four-lock 20-foot spreader. [Kalmar official dimensions](https://www.kalmarglobal.com/equipment/reachstackers/gloria-reachstacker) · [Konecranes reach stacker specifications](https://www.konecranes.com/sites/default/files/download/kc_rst_print_8809022_low.pdf#page=23)
- The service installation uses a 21.34 m steel-deck scale with ramps, protected cabin and entry signals, modelled as original props. [METTLER TOLEDO 70-foot steel and concrete weighbridges](https://www.mt.com/my/en/home/products/Transport_and_Logistics_Solutions/truck-and-rail-scale-systems/truck-scale-systems/truckpass-wim-30804850001.html)
- The cold-store annex uses a 1.22 m loading height, approximately 3 m bays, compressible dock seals, steel levelers, external refrigeration headers and three axial fans. [Rite-Hite loading dock sizing and levelers](https://www.ritehite.com/en/am/news/2021/blog/designing-the-right-loading-dock-for-your-operation) · [Heatcraft horizontal condenser configurations](https://www.heatcraftrpd.com/products/condensers-and-gas-coolers/fluid-coolers/)

## Photographic surfaces

`stacker-paint.webp` and `stacker-relief.webp` are derivatives of **Rusty Metal 04** by **Amal Kumar**, published by Poly Haven under **CC0 1.0**. Coastline GT resampled the source 1,024 px diffuse using Lanczos to 512 px and encoded WebP at quality 86. The derivative relief stores box-downsampled OpenGL normal XY in RG and grayscale roughness in B. Source 16-bit roughness was rounded to 8 bits. The relief is a lossless 512 px WebP. The two images occupy 554,214 bytes total and use the original two-metre photo scale. Normal strength fades past 26 m. The [download and derivative receipt](stacker-scan.source.json) records exact sources, sizes and SHA-256 digests. [Amal Kumar's Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) · [Poly Haven CC0 licence](https://polyhaven.com/license)

The apron and warehouse also reuse the project's existing city concrete and corrugated iron textures at their metre UV scale. [Shared city asset credits](../../../ASSET-CREDITS.md)

## Warehouse, rail gantries and industrial skyline

Coastline GT authored `port-facades.mjs`, `port-gantry.mjs` and `port-skyline.mjs` for this project. The models, layout and geometry are original. Their dimensional and architectural references were consulted visually, with no source images or geometry shipped. Existing brick and concrete surfaces retain their previous credits.

- The brick warehouse has three loading openings and six steel-sash openings with 0.42 m masonry reveals. The upper workshop floors use independent concrete piers, spandrels and recessed steel sash. [National Park Service on loading-door infill](https://www.nps.gov/orgs/1739/upload/its-16-infill-loading-doors.pdf#page=2) · [National Park Service Ogilvie warehouse](https://www.nps.gov/articles/ogilvie-hardware-la.htm)
- The quay gantries follow the existing 24.99 m rail gauge. Each working crane has a different lift and outreach, and the standby machine has a raised lattice boom. Rail bogies, lattice joints, an operator cab, machinery stairs, rear ballast, stays and hoist cables follow actual crane assemblies. The reduced detail models retain eight-sided wheel profiles with the same rail contact. [Liebherr's Alicante lattice crane](https://www.liebherr.com/en-id/n/new-liebherr-ship-to-shore-container-crane-enters-service-at-terminales-maritimas-del-sureste-in-the-port-of-alicante-26197-5290562) · [Konecranes rail assembly and technical specifications](https://www.konecranes.com/system/files/2024-04/7593_sts_monobox_technical_doc_v1.pdf#page=4)
- The dock fabrication shop has a sawtooth roof, high glazing and a separate process vent tower. The district steam plant is wider and set farther back, with a distinct turbine hall, steps in the roofline, stacks and utility pipes. Both use terrain-sampled foundations. [Historic England's review of industrial roof construction](https://www.royal-arsenal-history.com/uploads/4/8/8/8/4888981/firstworldwarnationalfactories-anarchaeologicalarchitecturalandhistoricalreview__1_.pdf#page=21) · [Historic England, engine house and chimney](https://historicengland.org.uk/listing/the-list/list-entry/1138336/)

## Scene contract

`installPortOperations(T, parent, options)` returns `{group, update(camera), ready, stats}`. The factory accepts the rendered ground elevation, real route geometry, quality and an optional list of metre-scale sites. The reach stacker sits on the existing independent 1.435 m quay and is omitted with `quayReady: false`. With the default site plans the nearest centreline distances are 12.35, 33.68, 15.53 and 15.57 m. The brick frontage has a separately grounded utility header and pallet staging area. Depot fences and 24 local terrain-conforming rubber, oil and edge stains are also authored geometry. Scene installation takes the measurements as clearance constraints and never alters the driving pavement or collision data.

The high tier adds hydraulic hardware, hub bolts, louvres, rails and closures within approximately 66–82 m. Each facility merges its geometry into material buckets. The low tier retains the same primary structures, wheels and control geometry in 20 draw submissions including a single vertex-alpha weathering batch, with no extra texture requests. Dock and site draw counts are source budgets. Visual appearance and live browser frame timing depend on the integration and require driving captures.

## Berth 03 and Exchange streets

- Coastline GT authored the quay curb, staff-access fence runs, drainage lanes, cast-concrete fender faces, tide ladders and bollards. The cell fenders, heavy front panels, chain geometry and mooring ropes use the existing pier edge and tide plane. Four lines land on the side of the repositioned feeder. Reference geometry is original. [Trelleborg cell fenders](https://www.trelleborg.com/en/marine-and-infrastructure/products-solutions-and-services/marine/marine-fenders/fixed-fenders/sck-cell-fenders) · [Port of Auckland multi-cargo wharves](https://www.poal.co.nz/our-operations/multi-cargo-wharves)
- Tevy's original CC0 `container-ship-lod2` and its paint atlas are retained. This adaptation moves the ship against the working fender line and applies local plate seams, vertical salt residue and toned bridge glazing in the material. [Tevy source and CC0 metadata](../architecture95/SOURCES.json)
- The Exchange avenues use different panel glazing, spandrels, masonry stairs and projecting arcades, with curb cuts, underdrains and planted street pits. These structures are original Coastline GT geometry, and the curbs share the existing real concrete scan. [HafenCity urban spaces](https://www.hafencity.com/en/urban-development/urban-spaces) · [Melbourne rain garden street diagrams](https://mvga-prod-files.s3.ap-southeast-4.amazonaws.com/public/2024-05/elizabeth-street-catchment-plan.pdf#page=17)
- The North Transfer yard has a dedicated rail siding for sheet steel. Original wagon meshes have bogies set to standard gauge, transverse saddles and coils with hollow eyes. A separate overhead crane has a trolley and coil lifting beam. [ZSSK coil wagon catalogue](https://www.zscargo.sk/fm_source/SLUZBY/KNV_EN/S_shimmns-4668_en.pdf#page=1) · [Greenbrier coil handling dimensions](https://www.greenbrier-europe.com/2022/10/08/shimmns-s12a-4-axle-coil-steel-product-wagon/)
- The five local service yards use original Coastline GT geometry and the existing concrete scan. The wharf cabinet row follows the working pier datum. Reel blocks, marked forklift passages, daylight inspection canopies, wheel-mounted refuse bins and the district header are separate facilities. [Reefer outlet equipment at Ports of Auckland](https://currentelectrical.co.nz/case-studies/ports-of-auckland-reefer-gantrys/) · [Mecalux cable reel handling](https://www.mecalux.com/warehouse-manual/storage-systems/warehouse-special-large-products) · [TECO Central Utility Plant reference](https://info.burnsmcd.com/hubfs/Collateral/Case%20Studies/District-Energy-Systems-Are-Bigger-in-Texas-Too-case-study-burns-mcdonnell-12092.pdf?hsLang=en#page=1)
- The street trees are derived from **Tree Small 02** by **Rico Cilliers**, Poly Haven, **CC0 1.0**. The offline script simplifies trunks and limbs to roughly 3,500 triangles and keeps real source leaf sprigs and UVs. The near crown has 28,620 triangles, and the far one has 10,752. The detail tiers preserve depth with actual branch and foliage geometry. The source diffuse and opacity are combined into WebP, and trunk and branch albedos share a 512 pixel atlas. The dense source is needed only to reproduce the derivatives. [Tree Small 02](https://polyhaven.com/a/tree_small_02) · [CC0 licence](https://polyhaven.com/license) · [Source and hashes](street-tree.source.json) · [Offline bake](../../../tools/bake-meridian-tree.py)

The inclined covered grain gallery, belt housing, access decks, truck hopper and braced transfer tower are original Coastline GT geometry. It connects the existing grain elevator to the working pier. The game reuses the steel, paint and concrete scans credited above. [Richardson International's North Vancouver terminal photograph](https://www.world-grain.com/articles/13771-richardson-completes-updates-at-north-vancouver-terminal) informed the relationship between the storage bins, truss gallery and waterfront. No part of the photograph is distributed.

## North Transfer and harbor approaches

The North Transfer cold store and the two rail workshops use original Coastline GT mesh designs authored with Blender 5.3. Designs follow their existing parcels. The openings have physical jambs, laid-in lintels, recessed rolled sash and back walls inside the loading bays. The workshops use double-pitched roofs, roll seams, raised clerestories and an extraction stack. The cold store has a separate headhouse, roof-mounted condenser banks and external stairs. Office corners at Customs use separate stone piers, inner glazing, measured sills and a lower entrance level. [Historic England maritime architecture](https://historicengland.org.uk/images-books/publications/dlsg-maritime-naval-buildings/heag114-maritime-and-naval-lsg/#page=8) · [Historic England railway goods sheds](https://historicengland.org.uk/images-books/publications/railway-goods-shed-and-warehouse-in-england/the-railway-goods-shed-and-warehouse/#page=30)

The active aft berth crane has welded tapered box beams, a ladder-side service landing and divided cabin windows. The working fore crane retains its older full lattice structure. Both share the existing 24.99 m rails. The lift and outreach are based on ordinary feeder and Panamax container handling. Port photographs informed the arrangement of access platforms, boom cables and lower gantry frames. [Liebherr dimensional reference](https://www.liebherr.com/en-int/maritime-cranes/products/port-equipment/ship-to-shore-container-cranes-5391550) · [Port of Long Beach waterfront photo](https://polb.granicus.com/MetaViewer.php?clip_id=3143&meta_id=248665&view_id=18#page=8)

The new quay approaches use original rubble mound profiles and fixed concrete beacon plinths. The armour blocks reuse Rob Tuytel and Rico Cilliers’s CC0 [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02). The same local mesh and textures supply both coastal circuits. Rotated, irregularly scaled instances sit partly below the local tide. The three warehouse lots and reclaimed loading courts reuse the local concrete and corrugated-steel surface scans. Their wear follows water drainage, slab joints and truck axle spacing. [Concrete and steel sources](../regions/README.md)

Jan Burghardt’s CC0 **Brick Wall 006** supplies the clay brick and mortar. The 3 m source repeats in wall metres. Coastline GT resampled the 1K albedo to 768² WebP and the normal XY and roughness channels to a lossless 384² WebP. The source bitmaps and both derivatives are fingerprinted in the local source record. [Poly Haven asset](https://polyhaven.com/a/brick_wall_006) · [CC0 licence](https://polyhaven.com/license) · [Source and derivative hashes](works-brick.source.json)

Run the Blender generator from the repository root to regenerate the two runtime mesh packs. It evaluates the bevel modifiers and stores indexed triangles, vertex paint and metre-scale positions in six material groups. City loads these models after the driving scene is ready and swaps each parcel once its own geometry has loaded. [Blender generator](../../../tools/port-works/model.py) · [Photographic surface generator](../../../tools/port-works/brick.py)

The breakbulk court has an open corrugated transfer shed, stacked timber crates, hollow steel bundles on load-bearing chocks, and a fenced outbound wait area. The Steam District uses a rail-mounted twin-girder gantry with grounded travel rails, trolley, hoist, bridge rails and an operator cab. These structures and the two transfer skyline subdivisions are original Coastline GT work. The new yards reuse the local photo-based Portland cement, corrugated steel and roughness derivatives. Roof setbacks, cast facade shadows and separate plant enclosures draw on the reuse of old port districts. [Antwerp steel-handling yards](https://www.katoennatie.com/app/uploads/2017/04/Katoen-Natie-Port-Operations-EN-1.pdf#page=10) · [Antwerp gantry and breakbulk operations](https://www.dpworld.com/en/ports-terminals/belgium/antwerp) · [HafenCity Headquarters and roof terrace](https://carusostjohn.com/projects/hafencity-headquarters-building/)

## Classic circuit roadside works

Coastline GT contributors authored the North Transfer inspection shed, Foundry reclaim station and pilot house in [Blender](../../../tools/port-works/roadside.py). The game's high setting uses the packed, indexed meshes `works-inspection.bin.gz`, `works-reclamation.bin.gz` and `works-pilot.bin.gz`. The Blender export quantizes metre-space geometry and bakes short-range occlusion into vertex colours. The roofs, profiles, cut window and door openings, process vessels, stairways and yard layout are original Coastline GT assets. The street shuttle court, pilot intake header, local cast slabs and grate details, Exchange relay house returns, and gantry number plates are original procedural modelling by the project. The low setting uses locally generated silhouettes with the same footprints and ground datum.

The models reuse eye-candy.xyz’s Concrete Floor, Charlotte Baglioni’s Rusty Corrugated Iron, Amal Kumar’s Rusty Metal 04 and Jan Burghardt’s Brick Wall 006, all under **CC0 1.0**. Colour and roughness are applied at metre scale. Patch surfaces follow the rendered grade and have their own local wetness response. The original geometry is distributed with Coastline GT under the repository’s project terms. [Regional material record](../regions/README.md) · [Metal derivative](#photographic-surfaces) · [Brick derivative](works-brick.source.json)

Visual structure references cover paved inspection and maintenance lanes, the spacing between berths and gates, and the rail crane operator installations. [Port of Los Angeles terminal plan and photographs](https://portoflosangeles.org/kmedia/getmedia/ea502e22-1e26-4876-8b61-6184feb9fd03/B121-131-DEIR-Chapter-2-Project-Description#page=5) · [Northwest Seaport Alliance Terminal 46 site layout](https://www.nwseaportalliance.com/cargo-operations/terminals/terminal-46) · [Historic England record of the North Docks bonded warehouse](https://historicengland.org.uk/listing/the-list/list-entry/1392859)

## Working-port renewal

Coastline GT contributors authored five facilities for the existing Meridian alignments in Blender 5.3.1. The old quay hoist shares its surveyed location on the classic and long layouts. The north freight workshop, hydraulic house, launch-repair cradle and southern bonded shed belong to separate long-line sites. The launch has welded, tapered hull strakes and an elevated working deck. The replacement bonded shed has individual roof monitors, real loading openings and recessed shutters. The canal armouring uses original shaped stone meshes and leaves the bathymetry and bridge deck in place. Tidal meadow grass and sediment colour are procedural.

The warehouse references distinguish older masonry, hydraulic towers and loading bays from later sheet-metal annexes. Repair and transfer operations use the reach, support and spacing visible in working-port references. These references supplied visual context. Photographs and source geometry are absent from the asset bundles. [Historic England’s Albert Dock photograph](https://historicengland.org.uk/images-books/photos/item/AA010809) · [Historic England’s Stanley Dock survey](https://historicengland.org.uk/content/heritage-counts/pub/2017/case-study-stanley-dock-conservation-area-pdf/#page=1) · [Port of Los Angeles working-port photography](https://portoflosangeles.org/news/photo-gallery)

The project licence covers the original additions. High quality reuses the credited **Rusty Metal 04** by Amal Kumar, **Rusty Corrugated Iron** by Charlotte Baglioni, **Concrete Floor** by eye-candy.xyz, and **Brick Wall 006** by Jan Burghardt, all under **CC0 1.0**. The low setting uses the indexed far geometry and baked vertex colours with no new texture requests. [Existing derivative sources and scales](#photographic-surfaces) · [Brick receipt](works-brick.source.json) · [Regional concrete and iron credits](../regions/README.md)

Rebuild from the project root. The source below defines the individual structural pieces, named parts, paint tints and both geometric LODs. Set `MERIDIAN_BLEND_DIR` to retain editable Blender scenes outside the web assets. The same operation writes deterministic packed runtime geometry. [Blender source](../../../tools/port-works/renewal.py)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-blend ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/renewal.py
```

## Intermodal freight reaches

Coastline GT authored the embedded-track turnout, cut load slabs, transfer apron, twin service corridors and fire-main and connected South Exchange utility deck in scene metres. The geometry reuses the existing original container and flat-wagon kits. The way the rail crosses the forklift court, the 1.435 m track gauge, the recessed flange channel, and the mechanical order of lead, turnout, siding and stop are modelled explicitly. Separate openings, sealed doors, reveal depth and load decks distinguish the chandlery, receiving hall and cold store. The geometry and layouts use the project licence and contain no downloaded photographs, manufacturer marks or third-party rail assets. [Port of Los Angeles on-dock rail](https://portoflosangeles.org/business/supply-chain/rail?s=09) · [Berth 142–147 grade, switch and terminal construction](https://www.shimmick.com/portfolio/port-of-los-angeles-berth-reconstruction/) · [Historic England's early port warehouse entry](https://historicengland.org.uk/listing/the-list/list-entry/1376153)

The existing concrete and weathered metal finishes supply high-quality yard materials. Both quality levels retain continuous rail crowns, open slots and built loading openings. Reduced geometry omits small flange furniture and closely spaced metal inserts. [Concrete and steel material credits](../regions/README.md)

## Inner harbour and dock streets

The inland freight belt, viaduct berth, repair ward and workers’ streets are original Coastline GT designs under the project licence. The five Blender building types use deep loading openings, rolled-steel frames, slate and glazed roof monitors, masonry arch heads and individual thresholds. Curved service access, grain and mixed-load pads, light crane frames, quay steps and product pipes follow the rendered grade. Existing ISO containers, flat wagons and coastal broadleaf meshes are reused. Contemporary shed details and the older brick dock buildings draw on engineering and architectural records. Worker terraces and the market street use the arrangement of doors, front garden walls and pedestrian space seen in the Port Sunlight archive. [Historic England dockyard survey](https://historicengland.org.uk/images-books/publications/twentieth-century-naval-dockyards-devonport-portsmouth-characterisation-report/part4-appendices-twentieth-century-naval-dockyards-devonport-portsmouth-characterisation/#page=74) · [Port Sunlight archival streetscape](https://historicengland.org.uk/education/schools-resources/educational-images/post-office-and-workers-housing-port-sunlight-merseyside-bl13547-002)

The Blender source bakes short-range contact shading into vertex colours. High quality uses the existing CC0 concrete, Rusty Corrugated Iron, Rusty Metal 04 and Brick Wall 006 derivatives at metre scale. Low quality retains structural frames, recessed openings and foundations with reduced geometry and vertex colours. The runtime packs share decoded meshes among all placements. References contributed design context. Asset packs contain original model geometry and no reference images. [Coastal tree asset provenance](../woodland-v98/CREDITS.md) · [Source and rebuild script](../../../tools/port-works/inner_harbour.py)

The outer repair belt uses original tidal inlets, the retained fitting-dock basin, pile-supported access decks, fender lines and a heavy load apron. The cuts use the existing harbour datum and stay clear of the road profile. Berth fixtures, cranes and footing panels are original amendments using the already credited materials and existing container-wagon models. [Port of Auckland berth and fender reference](https://www.poal.co.nz/our-operations/multi-cargo-wharves)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-dock-streets ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/inner_harbour.py
```

## Rail exchange and coastal plate works

Coastline GT authored the open-bay exchange, riveted brick plate mill, scale recovery bins and covered dispatch platforms under the project licence. The mill occupies the old outer transit shed's parcel and replaces its stock model after the new geometry passes the footing and course clearance checks. Each hall has structural bearings, modelled loading openings and rolled I-section bridge or runway beams. The original 1.435 m rail linework was extended on a smooth alignment to the outbound end of the coast apron. Inspection courts, a weighbridge, the apron-to-mill turn-out, and the coast distributor connect the areas by use. [Historic England, *Railway Goods Sheds and Warehouses in England*](https://historicengland.org.uk/images-books/publications/railway-goods-shed-and-warehouse-in-england/the-railway-goods-shed-and-warehouse/#page=30) · [Historic England, industrial northlight roof construction](https://www.royal-arsenal-history.com/uploads/4/8/8/8/4888981/firstworldwarnationalfactories-anarchaeologicalarchitecturalandhistoricalreview__1_.pdf#page=21) · [Port of Los Angeles on-dock rail](https://portoflosangeles.org/business/supply-chain/rail?s=09)

The buildings reuse the existing CC0 **Brick Wall 006** by Jan Burghardt, **Concrete Floor** by eye-candy.xyz and **Rusty Corrugated Iron** by Charlotte Baglioni. Steel, exposed rails, cast retaining walls and aprons in the surrounding precinct share the existing estuary finishes, including **Rusty Metal 04** by Amal Kumar. The 3 m brick and approximately 2 m concrete and roof repeats are applied in model metres. Reduced geometry retains the structural view and the available openings. The 3 additional far/near pairs occupy approximately 270 kB compressed in total. [Existing PBR source and repeat scales](#photographic-surfaces) · [Regional concrete and steel source receipts](../regions/README.md)

Run this from the repository root to rebuild the indexed runtime meshes and retain named Blender objects as editable `.blend` scenes. The layout and the terrain-conforming surfaces and track beds are defined separately in `transit-belt.mjs`.

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-transit-belt ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/transit_belt.py
```

## South outer harbour working ward

Coastline GT authored the combined rail transit hall, heavy hull assembly shop and breakbulk dispatch buildings. The corresponding older transit shed models yield to the new mesh only after it passes the footing and course clearance survey. Original Blender geometry uses rolled I-sections, steel sided trusses, recessed loading openings, pile caps, a raised shed, glazed roof monitors and cast dock seats. The open piled working deck, paved parking and plate handling courts, boat service landing, and tidal basin form separate sites with connected transport access. The original tug geometry was also used at the new tidal pocket. [Historic England naval dockyard survey](https://historicengland.org.uk/images-books/publications/twentieth-century-naval-dockyards-devonport-portsmouth-characterisation-report/part4-appendices-twentieth-century-naval-dockyards-devonport-portsmouth-characterisation/#page=74) · [Port of Auckland multi-cargo wharves](https://www.poal.co.nz/our-operations/multi-cargo-wharves)

Building geometry, the shore cuts and matching tidal mesh are under the project licence. The same metre-scale CC0 brick, concrete and oxidised sheet derivatives credited above are shared across both rounds of the south works. The three additional near/far pairs occupy approximately 326 kB compressed. The far models preserve the structural openings, floor and roof, and omit small roof seams, glazing bars and cast edge bevels.

Run from the repository root. The optional output directory retains separately named, editable Blender objects. This also rebuilds the six indexed runtime packs. [Editable construction source](../../../tools/port-works/southern_ward.py) · [Placement and quay geometry](southern-ward.mjs)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-south-blend ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/southern_ward.py
```

The inner repair slip's four stepped apron sections, open hull-transfer hall and opposite caisson house are original Coastline GT construction. The berth rim uses the existing chart datum and retains a visible water passage between the repair hall and machinery gallery. The near loading structure uses separate rolled flanges, webs, runway crowns and removable truss braces. Reduced detail retains the large structural parts and submerged footing geometry. [Editable berth construction and section planes](repair-ward-berths.mjs) · [Port of Auckland wharf reference](https://www.poal.co.nz/our-operations/multi-cargo-wharves)

## North bonded and maintenance district

The two-storey cross-dock, insulated reefer building, brick pump house and heavy carriage shop are original Coastline GT designs. The cross-dock loading openings expose a 12.4 m floor before the inner bulkhead. The reefer shop and carriage works have 8.7 m and 14.3 m loading bays, respectively. The stores use overhead spans, raised dock levellers, purlins, braced canopy columns, industrial glazing, cast pile footings and a separate later thermal plant roof. The loading and packing floors join the surveyed aprons, drainage benches and embedded track. Existing secondary truck and container facilities stay in use. [Historic England's railway goods buildings](https://historicengland.org.uk/images-books/publications/railway-goods-shed-and-warehouse-in-england/the-railway-goods-shed-and-warehouse/#page=30) · [Port of Los Angeles on-dock rail](https://portoflosangeles.org/business/supply-chain/rail?s=09)

The buildings and pavement reuse the previously credited **Brick Wall 006** by Jan Burghardt, **Concrete Floor** by eye-candy.xyz, **Rusty Corrugated Iron** by Charlotte Baglioni and **Rusty Metal 04** by Amal Kumar, under **CC0 1.0**. The photographs and relief maps retain real repeat scale in scene metres. No new photo requests are added. The four new near/far mesh pairs total 542,173 bytes compressed. Low detail loads 139,032 bytes of far geometry, retaining real bays and roof profiles. [Existing photographic surface sources](#photographic-surfaces) · [Concrete and sheet derivative receipts](../regions/README.md) · [Brick receipt](works-brick.source.json)

Run from the repository root to rebuild the runtime mesh packs and to keep the Blender assembly objects for the eight related tiers. The project licence covers the original geometry. [Blender construction source](../../../tools/port-works/north_ward.py) · [Surveyed placement, rail apron and retaining streets](north-ward.mjs)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-north-blend ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/north_ward.py
```

## North turning basin and river goods district

Coastline GT authored the surveyed yard layouts, lowered rail landing, stepped pile wharf, covered timber transfer and unequal elevator banks under the project licence. The new placements reuse the four existing north-ward Blender packs and the existing inner quay store, market hall and pump exchange. The lighter and its material are the existing original mesh with a new berth and heading. The aprons and working structures share the previously credited concrete, brick, corrugated sheet and weathered-metal CC0 maps with their metre UV scales. [Layout and landing source](north-basins.mjs) · [Existing north-ward Blender source](../../../tools/port-works/north_ward.py) · [Existing surface sources](#photographic-surfaces)

## Customs loading bank and east exchange

Coastline GT authored the surveyed raised truck and rail decks, steel shed
openings, transfer runway, and plate forwarding layout under the project
licence. The plate works and forwarding store reuse the original north
hydraulic and inner quay-store Blender packs. The decks and open halls reuse
the previously credited CC0 concrete and weathered steel materials with
the existing metre UV scales. [Editable placement and structural source](north-exchange-frontages.mjs) · [North hydraulic Blender source](../../../tools/port-works/north_ward.py) · [Quay store Blender source](../../../tools/port-works/inner_harbour.py) · [Existing surface credits](#photographic-surfaces)

The timber packets and two-level plate racks are original Coastline GT assemblies derived from the existing breakbulk stock and cradle layouts. They reuse the existing estuary paint, concrete and steel material batches.

## West freight harbour

Coastline GT authored the west piled quay, long- and short-outreach crane assemblies, rail alignment and parcel layout under the project licence. The layout reuses the original coastal rail hall, repair workshop, masonry quay store, compressor house, workers' terraces and occupied cargo vessel. The operated deck follows the existing west seawall and tide datum. Concrete, painted steel and corrugated cladding retain the existing metre-scale CC0 surfaces and their attribution. [Editable layout and berth construction](west-freight-harbour.mjs) · [Rail hall Blender source](../../../tools/port-works/transit_belt.py) · [Warehouse and civic Blender source](../../../tools/port-works/inner_harbour.py) · [Cargo vessel source](../estuary-berths.mjs)

## East Basin canal and inland dispatch

Coastline GT authored the masonry canal goods house, its open loading depth and control tower, and the instrumentation shops with full rail bays and concrete foundations. The vessels and sheds named by the placement plan yield only after their replacements load and pass the surveyed footing and road setback. The open canal deck, press yards and continuous freight alignment are original construction. Both Blender levels use the existing local CC0 derivatives of **Brick Wall 006** by Jan Burghardt, **Concrete Floor** by eye-candy.xyz, and **Rusty Corrugated Iron** by Charlotte Baglioni. [Survey and quay source](east-basin-district.mjs) · [Blender construction](../../../tools/port-works/east_basin.py) · [Existing surface credits](#photographic-surfaces)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-east-basin ~/Applications/Blender.app/Contents/MacOS/Blender \
  -b --factory-startup --python-exit-code 1 --python tools/port-works/east_basin.py
```


## West return waterfront and freight exchange

Coastline GT authored the wagon maintenance works, customs exchange with recessed wagon bays, and their paved service approaches. The return district replaces surveyed grey warehouse, silo, check-house, workshop and municipal parcels as their new models load. The paired Blender models are exported with separate near and far geometry. Receiving, cold storage, grain, dispatch, cable works and housing reuse the existing original port packs. High quality uses the locally credited CC0 Brick Wall 006 (Jan Burghardt), Concrete Floor (eye-candy.xyz) and Rusty Corrugated Iron (Charlotte Baglioni) derivatives. [Editable building source](../../../tools/port-works/return_exchange.py) · [Survey and ground layouts](city-return-district.mjs) · [Surface sources](#photographic-surfaces)

```sh
MERIDIAN_BLEND_DIR=/tmp/meridian-return-blend blender -b --factory-startup --python-exit-code 1 --python tools/port-works/return_exchange.py
```


## North quay approach, examination hall and old city boundary

Coastline GT authored the offset grain banks, connected loading canopies, overwater transfer retained at the existing ship-loader heading, and the two-level wet cleaning headworks. Shoreside service roads, rail and inspection aprons are surveyed against the existing rendered land and navigation route. The customs hall reuses the original Blender west exchange pack at the surveyed North Terminal parcel. The other warehouse replacements reuse the project's named receipt, cold dispatch, grain and carriage geometry. Their concrete, brick and profiled steel use the existing metre-scale derivatives of CC0 Concrete Floor (eye-candy.xyz), Brick Wall 006 (Jan Burghardt) and Rusty Corrugated Iron (Charlotte Baglioni). No new texture or external mesh is bundled. [Grain structure source](../estuary-grain.mjs) · [Parcel and working ground source](north-return-ward.mjs) · [West exchange model source](../../../tools/port-works/return_exchange.py) · [Existing surface credits](#photographic-surfaces)

## Shipyard, process mains and town shore

Coastline GT contributors authored the [shipyard geometry](../../../tools/port-works/shipyard.py), [surveyed runways and launch positions](slipway.mjs), [pipe racks](refinery-heads.mjs), sheltered coil store, earth banks and borough layout under the project licence. The [Belfast harbour photograph from Discover Northern Ireland](https://discovernorthernireland.com/things-to-do/harland-and-wolff-cranes-samson-and-goliath-p677211) informed the two different crane supports, box girders and relationship to the water. No photograph, lettering or third-party geometry from that reference ships in the game. The travel wheels, guide rails, machinery and the launch cradle use the existing harbour datum in metres. Runtime packs preserve separate low and high meshes and use the existing CC0 measured coatings listed under [photographic surfaces](#photographic-surfaces).

[Shore tree source](../../../tools/port-works/shore_trees.py) derives the stem and crown from Rico Cilliers’ Poly Haven [Tree Small 02](https://polyhaven.com/a/tree_small_02), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). It reduces the existing [local branch geometry](street-tree.source.json) in Blender and fits folded leafy sprays to the original twig cluster centres. The gameplay renderer samples the existing [leaf atlas](../regions/CANOPY-SOURCES.json). These assemblies are for planted reserves outside the vehicle corridor. The street tree at the inner harbour retains its original higher detail geometry.

Rebuild both derivatives offline at the repository root. The optional directory preserves the named editable Blender objects outside the game package.

```sh
export MERIDIAN_BLEND_DIR=/tmp/meridian-shipyard
mkdir -p "$MERIDIAN_BLEND_DIR"
blender --background --factory-startup --python-exit-code 1 --python tools/port-works/shipyard.py
blender --background --factory-startup --python-exit-code 1 --python tools/port-works/shore_trees.py
```

## Bonded district and repair slips

Coastline GT contributors created the wool store, sack hoist, covered connecting bridge, barrel-roof exchange, weighted tank tower, rolling mill, stepped office blocks, cargo courts, slipway traveller and cable-repair tender. These are original metre-scale designs under the repository's PolyForm Strict terms. The [Stanley Dock aerial photograph](https://images.historicenglandservices.org.uk/towns-cities/liverpool/stanley-dock-28765-006-23749084.html) informed the bonded street and roofs. [Belfast shipyard coverage](https://www.maritimejournal.com/industry-news/reports-hint-at-harland-and-wolff-rescue/1497353.article) informed the arrangement of the gantry and work bays. No reference photographs, logos, CAD or external geometry are distributed with these models.

Blender 5.3.1 evaluates bevels, bakes short-range contact shading and exports indexed near and far meshes. From the repository root, set `MERIDIAN_BLEND_DIR` to an external directory to retain all editable components. The building shaders project the previously credited CC0 Brick Wall 006, Concrete Floor, Rusty Corrugated Iron and Rusty Metal 04 scans in local metres. No new photographic files are needed. The [original families and attribution](../estuary-CREDITS.md) and [brick scan hashes](works-brick.source.json) apply.

| Blender script under `tools/port-works/` | Updated runtime stems under `works-*` |
| --- | --- |
| `woolstore.py` | `inner-wool-bond` |
| `return_exchange.py` | `west-city-exchange` |
| `shipyard.py` | `slip-traveller` |
| `cable_ship.py` | `slip-tender` |
| `transit_belt.py` | `belt-scale-recovery` |

```sh
for model in woolstore return_exchange shipyard cable_ship transit_belt
do
  blender --background --factory-startup --python-exit-code 1 --python "tools/port-works/$model.py"
done
```

The game places the tender at the harbour's tide datum and the crane wheels on their rail heads. `exchange-roofs.mjs` builds the office and mill roofs on the existing classic and grand parcels. The estuary modules assemble the station, overhead goods gallery, berth cladding, hull section, rail and flue works. Wind perturbations and approximate reflection sections share the same local tide across the outer basins.

## Rope works, winding floors and ship-repair skyline

Coastline GT contributors authored the new mill, gallery, extraction plant, exchange crowns, headlands and terraced housing under the project's PolyForm Strict licence. The [Belfast harbour photograph](https://discovernorthernireland.com/things-to-do/harland-and-wolff-cranes-samson-and-goliath-p677211) informed the proportions of the crane halls against the hills. The photograph itself is excluded. The building packs reuse the [photographic finishes credited above](#photographic-surfaces), including the existing CC0 brick, concrete and corrugated iron scans. No additional third-party image or model is distributed.

Blender 5.3.1 rebuilds the wired north lights, full-depth door pockets, upper winding loft, tank and supported ventilation frames in metres. `inner_harbour.py` includes the previously shipped unmodified inner-port assets. `MERIDIAN_BLEND_DIR` holds editable copies outside the site. Near and far exports share their foundations and all major roof lines.

```sh
export MERIDIAN_BLEND_DIR=/tmp/meridian-mills
for model in ropeworks woolstore inner_harbour
do
  blender --background --factory-startup --python-exit-code 1 --python "tools/port-works/$model.py"
done
```

[Outer headlands](outer-headlands.mjs) reprojects three sections of the existing [NASA/NGA SRTM field distributed by Mapzen](../regions/SURVEY95-SOURCES.json) under the [original survey and public-domain attribution](../regions/README.md). The source sample is the N42E084 tile. The three fictional harbour profiles retain local drainage ridges and taper into the tidal plane. No new survey file is bundled. [Shipyard roof structures](shipyard-roofs.mjs) follow the installed slipway bents. [Glazing and ambient contact](quay-light.mjs) use a two-metre plan sampled from the final far-tier roof meshes on high quality. This is an approximate height lookup with no hardware ray tracing.

## Rail Gate, maltings and the produce exchange

Coastline GT contributors authored the [Blender assemblies](../../../tools/port-works/railway_quarter.py), the [old railway parcel survey](works-sites.mjs), [station gardens](station-gardens.mjs), [west repair berth](cable-berth.mjs) and the [new infill plan](railway-quarter.mjs) under the project’s PolyForm Strict licence. Historical photographs of [the Albert Dock colonnade](https://victorianweb.org/art/architecture/industrial/4.html) and [North Fremantle’s flour mills](https://www.freotopia.org/north/img.html) informed the architectural proportions and the relationship of rail access to storage. The clock tower, mill, rolling stock, observation saloon and crane are fictional. No reference image, game assets or third-party CAD from those references are distributed.

The six packed files are `works-quarter-{maltings,arcade,customs}-{near,far}.bin.gz`. Each uses metre coordinates and the existing PWR1 format. The two detail levels retain structural openings, the hopper discharge profile, rail and wheel contacts, cast columns and curved observation glazing. Blender evaluates bevels and bakes local ambient contact only. The scene supplies the direct light. On both routes individual replacement buildings displace the provisional land parcels after a successful load. Grand-route high detail also includes their roof profiles in the existing quay shadow and reflection survey.

Existing [industrial surfaces](#photographic-surfaces) and [brick scan](works-brick.source.json) provide the coatings. The planting reuses the existing CC0 [Tree Small 02 by Rico Cilliers](street-tree.source.json), including the [shore-tree reduction](../../../tools/port-works/shore_trees.py), bark and [folded sprig atlas](../regions/CANOPY-SOURCES.json). [Grass Medium 01 by Rico Cilliers and Rob Tuytel and Grass Path 3 by Rob Tuytel](../SOURCES.md) supply the short verge tufts and soil. The reused cable tender and warehouse families retain the credits above. There are no new photographic files or external runtime requests.

Rebuild from the repository root with Blender 5.3.1. The optional output directory retains editable construction objects outside the web package.

```sh
export MERIDIAN_BLEND_DIR=/tmp/meridian-railway
blender --background -t 3 --factory-startup --python-exit-code 1 --python tools/port-works/railway_quarter.py
node tests/regression/v98/test-v98-meridian-railway-quarter.mjs
```

## East Cut crossing and dock road

Coastline GT authored the two steel half-spans, bracing, hangers, connections, bearing blocks and foundations in [Blender](../../../tools/port-works/east_link.py) for the curved freight-belt alignment. The `works-east-link-*` meshes use the existing metric PWR1 exporter and a baked short-radius occlusion pass. Each near and far pair joins at world (843, 16, 158). A separate [cast edge and approach lighting profile](../../track/quay-parapet.mjs) follows the surveyed guard rail on each route. The wheel tracks, saw cuts, drainage and joint response of the loading apron are original procedural materials using the existing [scans](../../track/asphalt/) and the port's concrete and painted-steel finishes credited above. The sky and its reflection probe use the same [licensed sunset and cloud sources](../../lighting/sky/CREDITS.md). No reference photography is redistributed.
