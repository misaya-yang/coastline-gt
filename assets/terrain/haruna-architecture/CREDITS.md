# Haruna roadside architecture

Coastline GT authored the steel water tower and independent valve room, open viewing deck and benches, luminaire housing and signs. The positions and dimensions are adapted to the fictional circuit. The projects use separate materials for steel, concrete, wood, old enamel and the sealed optical cover. The source geometry is editable in Blender.

- The Yaseone water tower uses a square ribbed cistern, narrow catwalk, splayed angle sections, paired braces and an offset low valve room. Shape and proportions were checked against photographs of the actual structure and its approach on Prefectural Route 33. [近景 by owner 150645](https://minkara.carview.co.jp/userid/150645/spot/43158) · [沿道 by owner 130798](https://minkara.carview.co.jp/userid/130798/spot/14764/) · [関東森林管理局](https://www.rinya.maff.go.jp/kanto/shochougakataru.pdf)
- The open deck, timber rails and adjacent parking strip follow the construction and arrangement at Takane. The modeled deck is about 5.6 × 11.9 metres. Footings, treads and paved shoulder are fitted at runtime to the rendered terrain. [來田 淳](https://koroda.blog.jp/archives/28294650.html) · [プレスマンユニオン編集部](https://tabi-mag.jp/gu0324/) · [JAF Mate Route 33 drive](https://jafmate.jp/drive/driveroute_20231120.html)
- The curve panels are original SVG artwork inspired by the field markings and standard Japanese warning sign shapes. The renderer treats the printed panels as opaque reflective surfaces and limits their retroreflection to headlamp and camera alignment. [MLIT warning signs](https://www.mlit.go.jp/road/sign/sign/keikoku/warning-sign.htm)

The reference photographs were used for visual study. They are not distributed with the game.

## Texture originals and derivatives

All six new maps are 512-pixel WebP derivatives of CC0 diffuse, OpenGL normal and roughness channels. The original URLs, authors and SHA-256 digests are in [SOURCES.json](SOURCES.json).

- Old zinc and rain-exposed steel use Amal Kumar’s [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet).
- Planks and joinery use Rob Tuytel’s [Wood Planks Grey](https://polyhaven.com/a/wood_planks_grey).
- The cast base reuses the existing CC0 **Rock Face** derivatives. The parking strip shares the bundled woodland asphalt. [Terrain credits](../haruna-CREDITS.md) · [Asphalt credits](../../track/asphalt/CREDITS.md)

## Rebuild

From the repository root, run Blender with [build.py](../../../tools/haruna-architecture/build.py). Blender 5.3.1 produced the checked-in geometry. Specify a separate output path for the editable Blender file.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python tools/haruna-architecture/build.py -- assets/terrain/haruna-architecture /tmp/Haruna-structures.blend
python3 tools/haruna-architecture/resize-surfaces.py /path/to/original-jpegs
```

The high mesh includes bevels at fabricated edges, ladder safety rings, louvers and tie-down hardware. The low mesh retains the same major structural elements, railings and stairs with simpler shapes. All three geometry sets arrive in one gzip resource per quality tier. Lamp heads are instanced across the pass. Daylight uses unlit glass and omits the real-time lamp spill and scatter.

## Distribution poles and wires

[Route 33 reference](https://www.tohge-project.jp/tohge/?id=7) informed the scale and rhythm of the overhead runs. The road, utility layout and three Blender assemblies are original Coastline GT work. The pole has a tapered concrete shaft, a braced crossarm, glazed insulators and service pins. Transformer tanks, fins and lower sleeves are separate attachments. The surveyed ground sets the foot of each pole. The conductors follow the pin positions with short-span parabolic sag. Material photographs reuse the credited wall and metal sources above. The low tier omits climbing irons and fine cooling fins, halves radial subdivisions and shortens visibility range.

Rebuild from the project root with Blender 5.3.1.

```sh
blender --background --factory-startup --python-exit-code 1 \
  --python tools/haruna-architecture/feeder.py -- assets/terrain/haruna-architecture /tmp/Haruna-feeder.blend
```

## Forest park approach

The new fictional visitor area uses a timber management building, separate shelter, original unbranded parked vehicles, marked hardstands and walking paths. Coastline GT authored the geometry, coloring and lettering. Three terrain-seated clearings join the existing forest and the existing guardrail opening. The nearest ridges carry separate cedar and mixed hardwood stands. The site organization draws on the real Ikaho Forest Park management building, lookout shelters and trailhead parking. [Shibukawa City park photographs](https://www.city.shibukawa.lg.jp/kankou-site/kankou/000391/000394/p000231.html) · [Gunma Prefecture facility inventory](https://www.pref.gunma.jp/uploaded/attachment/158041.pdf#page=1)

The parking and walkway use the luminance of Rob Tuytel’s CC0 Forest Ground 01 already loaded for Akina. The buildings share the existing Rob Tuytel CC0 Wood Planks Grey map and normals. [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) · [Wood Planks Grey](https://polyhaven.com/a/wood_planks_grey)

Coastline GT fitted the lodge plinths to the final park grade, rebuilt
the exposed roof framing, fascia, side lights and gable joinery, and
restored the terrain bench under the car park. These changes to
`haruna-reach.mjs` use the original project licence and the credited CC0
surface materials above. No third-party building geometry was added.

Coastline GT rebuilt the hardstands, trail and painted stall geometry
by clipping their plan to the final surveyed terrain triangles. The
turnouts reuse the same CC0 Forest Ground 01 material credited above.
