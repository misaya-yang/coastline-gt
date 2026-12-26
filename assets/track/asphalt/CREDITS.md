# Regional asphalt finish

The regional finish samples the existing [Asphalt 01](https://polyhaven.com/a/asphalt_01) 2.1 m albedo and tangent normals by Charlotte Baglioni and Dario Barresi, and the [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) 2 m shoulder scan by Dimitrios Savva and Jenelle van Heerden. The base surface also uses the 30 m [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) scan by Rob Tuytel. All are available under [CC0 1.0](https://polyhaven.com/license). The existing [texture manifest](../../road/credits.json) records the originals, baked files, and their hashes. The finish reuses those textures in a second world-space orientation and applies route-specific colour and binder polish. The [FHWA pavement distress guide](https://infopave.fhwa.dot.gov/InfoPave_Repository/Reports/C20/C20_30/05001.pdf#page=19) informed crack shape and width. Guardrail shading is positioned from the game's surveyed rail runs and post spacing.

## Close wearing courses

High-quality ordinary routes load one measured wearing-course texture. The canyon sample retains its separate material. Each course preserves the measured physical scale.

| Material | Physical span | Routes | Source |
|--|--:|--|--|
| Dense urban asphalt | 2.05 m | Port Meridian | [Asphalt 03](https://polyhaven.com/a/asphalt_03) by Charlotte Baglioni and Dario Barresi |
| Weathered aggregate | 2.20 m | Ginestre, Alpine, Red Mesa and Bayin | [Road Damaged](https://polyhaven.com/a/road_damaged) by Dimitrios Savva |
| Worn asphalt with fine organic debris | 2.00 m | Alder Woods and Akina | [Worn Asphalt](https://polyhaven.com/a/worn_asphalt) by Amal Kumar |

All three scans use [CC0 1.0](https://polyhaven.com/license). The [source manifest](COURSE-SOURCES.json) records the original download, authors, hashes, and sizes of both the inputs and baked assets. The bake tool reduces albedo to median-balanced luma and removes part of the broad source exposure. It stores the two independent tangent normal axes, luma, and roughness in a lossless WebP at 768 pixels. Shader sampling blends two fixed world-space orientations with explicit gradient mip selection. The game compiles the high-quality road shader with a neutral placeholder, then blends the real near-field channels over 360 ms once the optional texture is ready. The low setting retains its existing asphalt scans. Bayin loose aggregate continues to use the locally licensed scan already attributed in [regional sources](../../terrain/SOURCES.md).

Repairs, traffic wear, paint fraying and shoulder chips are original Coastline GT artwork. Their physical dimensions and placement follow the categories in the [FHWA distress guide](https://www.fhwa.dot.gov/publications/research/infrastructure/pavements/ltpp/13092/001.cfm) and the road's existing centreline, grade and cut profile. Repair settlement feeds the wet drainage field and the material uses the same chainage and lateral dimensions. Utility patches are centred on the cast-cover installations, with the same positions used by the furniture loader. The scene's road mesh and driving contact remain continuous.

The six outlying routes use individual resurfacing intervals and asphalt wear. Ginestre has bleached fines, the high pass has transverse freeze-thaw fissures, and Alder Woods has more organic surface deposits off the swept tracks. Akina follows the original drainage cuts and the port has sealed utility joints with freight traffic wear. Bayin keeps its gravel and rolled seal as distinct materials. Swept tracks, windrows and residual binder at the sealed transition reference gravel wearing-course photographs in the [FHWA gravel roads guide](https://www.fhwa.dot.gov/construction/pubs/ots15002.pdf#page=21). The thin wet film uses the existing surveyed crossfall and depths, with diffuse cloud light between exposed grains and coherent reflections in connected water. The reference for texture, polishing and surface drainage is the [Austroads Guide to Road Design](https://austroads.gov.au/__data/assets/pdf_file/0020/701237/AGRD05A-23_Guide_to_Road_Design_Part_5_Drainage_Road_Surface_Networks_Basins_and_Subsurface.pdf#page=47).

## Surveyed stone profiles and shoulder relief

Coastline GT reconstructed sixteen pieces of loose stone from [Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) by Dimitrios Savva and Jenelle van Heerden. Rob Tuytel's [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) supplies the wide asphalt survey. Both are published by Poly Haven under [CC0 1.0](https://polyhaven.com/license). The existing 30 m colour and roughness bake is an offline input. Its original source URLs and hashes are listed in the [pavement manifest](../mesa-pavement/SOURCES.json).

For a local rebuild, place these inputs in the same directory. The [Blender exporter](../../../tools/bake-verge-scan.py) checks their SHA-256 hashes.

- [Gravel Floor 02 albedo](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_floor_02/gravel_floor_02_diff_1k.jpg)
- [Gravel Floor 02 normals](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_floor_02/gravel_floor_02_nor_gl_1k.jpg)
- [Gravel Floor 02 roughness](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/gravel_floor_02/gravel_floor_02_rough_1k.jpg)
- [Gravel Floor 02 displacement](https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/gravel_floor_02/gravel_floor_02_disp_1k.png)
- [Aerial Asphalt 01 normals](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/aerial_asphalt_01/aerial_asphalt_01_nor_gl_2k.jpg)

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/bake-verge-scan.py -- /path/to/inputs --blend /tmp/shoulder.blend
```

The emitter follows the slope of each visible shoulder triangle. The profile library stores signed normalized coordinates and each selected gravel size sets the final scale in metres. The 512² shoulder map stores normal XY, relative albedo and roughness. The 896² asphalt map stores wear, two centred slope components and roughness. Both are linear data. They replace the normal and wear samplers in the high tier once ready. Low detail and the standalone canyon retain their own resource paths. No wheel collision or lane widths are changed.

Coastline GT also projects the same 2 m Gravel Floor 02 survey across the joint between asphalt and fill. The high-detail fragments use its [existing albedo](../../road/credits.json) and the measured profiles above. Their placement, compact vertex encoding, regional sediment colours, bank fitting and contact blending are original runtime work. These changes reuse the existing CC0 files without repacking or adding downloads.

## Bayanbulak summer road

Coastline GT contributors authored the sealed lanes, load-bearing outer apron, worn construction joint, crossing wheel paths and shallow water retention on the unsealed courses. The surface reuses the CC0 scans above and the [Bayanbulak gravel material](../../terrain/regions/README.md). [Duku Highway field photography](https://bbs.zol.com.cn/dcbbs/d33992_23041_6.html) informed the edge and shoulder proportions. The dimensions are adapted to the playable route. No new photograph or road survey is distributed.

### Ligurian paved refuge

The Coastline GT team reworked both Ginestre layouts around a 3.78 m lane, with a separate sealed refuge, fractured longitudinal join and swept limestone fines. The material separates coarse staining from the fine grains of the existing weathered-course scan credited above. Dry wear and the rainfall solver use the same 1.10 and 2.66 m wheel paths per side. The road, guard and collision envelopes retain their original coordinates. This is an authored game cross-section.

### Rim Rock highway

The Coastline GT team authored the wider sealed shoulder, iron-bearing sand deposits, weathered transverse joints and independent runoff paths in `rim-rock.mjs` and the regional road renderer. They sample the existing CC0 road survey and weathered aggregate credited above. The separate Fruita sample retains its survey. The high-pass road in `regional.mjs` uses the same sources with a crushed limestone shoulder, a freeze-thaw profile and locally interrupted edge paint.

### Alder forest road and freight apron

The [Alder swale plants](swale.mjs) and [metric Blender generator](../../../tools/bake-alder-swale.py) are original Coastline GT models. The folded sedges, foxtail stems and low rosettes share one local sod origin. To reproduce `alder-swale.bin` and the editable metric scene, run Blender from the repository root with `--background --factory-startup --python tools/bake-alder-swale.py -- /path/to/outputs`. The loader plants each colony against a triangle of the finished shoulder. The distant level uses the existing stone scan and ground cover. The [forest asphalt](cedar.mjs) and [quay pavement](freight.mjs) reuse the road surveys listed above. Port structures and their source files are described in the [industrial model catalogue](../../terrain/port-industrial/SOURCES.md).
