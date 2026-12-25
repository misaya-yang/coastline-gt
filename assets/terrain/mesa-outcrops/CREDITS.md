# Red Mesa photogrammetry

These downloads are from [Poly Haven](https://polyhaven.com/), licensed
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Scan | Author | Use |
|---|---|---|
| [Namaqualand Cliff 02](https://polyhaven.com/a/namaqualand_cliff_02) | Dario Barresi photography and Rico Cilliers modeling | A 20.23 m Karoo cliff section with escarpments and boulder beds |
| [Namaqualand Cliff 01](https://polyhaven.com/a/namaqualand_cliff_01) | Jenelle van Heerden photography and Rico Cilliers modeling | An 8.28 m escarpment with dislocated blocks and recesses |
| [Rock Face 02](https://polyhaven.com/a/rock_face_02) | Dario Barresi and Rico Cilliers | Weathered sandstone with mineral seams and green-brown lichen |
| [Namaqualand Boulder 02](https://polyhaven.com/a/namaqualand_boulder_02) | Greg Zaal photography and Rico Cilliers modeling | Dark weathered Karoo sandstone |
| [Namaqualand Boulder 05](https://polyhaven.com/a/namaqualand_boulder_05) | Dario Barresi photography and Jenelle van Heerden modeling | Warm eroded sandstone |
| [Namaqualand Rocks 01](https://polyhaven.com/a/namaqualand_rocks_01) | Greg Zaal photography and Jenelle van Heerden modeling | Four distinct real stones using a single atlas |

Coastline GT simplified the source glTF geometry into two distance tiers with
meshoptimizer. Vertex selection retained captured positions, UVs and normals,
including the outer border and all axis extrema. Each part is centered on XZ,
seated on Y=0, and divided by its longer horizontal source dimension. The three
cliff and face scans open towards +Z and retain an unscanned back. Sink the ends into
the parent terrain or use neighboring strata to hide the acquisition boundary.
Do not flatten the shape by normalizing its axes independently.

The original 2K cliff and face albedo, GL tangent normals and packed ARM maps
were converted to WebP. Boulder and scree atlases use the original 1K variants.
No author colors are replaced. Shared arrays use the original UV islands, with
each member of the scree group centered on its own origin rather than left in
the author's display row. The glTF binary, source images, derivative checksums
and triangle counts are recorded in [sources.json](sources.json).

Low quality reuses the real far mesh for both distance tiers. Its cliff and
face albedos are 1,024 px. The boulder and scree albedos and all normal and
ARM maps are 512 px. The data maps are resized and encoded losslessly.

Fruita reuses these scans in the actual track's lower slopes. It samples the
underside of each transformed shape against the terrain triangles before
placing it, and grades angular fragments along the real downhill direction.
Existing local aerial colour modulates the scans without changing their
geometry, original UV islands or photographed relief. The placement follows
the slabby Wingate and rounded lower debris shown in the [NPS geology guide](https://www.nps.gov/colm/learn/nature/wingate-sandstone.htm)
and the [USGS Rim Rock Drive rockfall photograph](https://www.usgs.gov/media/images/colorado-national-monument-field-boulders-along-rim-rock-drive).
These reference photographs are not shipped in the game.

## Repack locally

Install Node, curl, cwebp and meshoptimizer **for offline asset preparation**
only. The browser has no new external library or network asset dependency.

```sh
npm install --prefix /tmp/coast-mesa-outcrops meshoptimizer@0.25.0
node tools/mesa-outcrops/pack.mjs /tmp/coast-mesa-outcrops /tmp/coast-mesa-outcrops/node_modules/meshoptimizer/index.module.js
python3 tools/mesa-low-textures.py
node tools/mesa-outcrops/verify.mjs
```

`loadOutcrops(T, {ids, far, low})` returns separate rows for each scan part, with
`id`, `group`, `kind`, `sourceSize` in metres, `geometry`, `farGeometry`, and
`material`. The caller places each group after the first paint and switches
geometry by camera distance. Select one or two groups at a time through `ids`
to stage transfer and decode. Low quality supplies a single shared mesh in
both fields. Render with a uniform scale based on
`Math.max(sourceSize[0], sourceSize[2])` for the measured size.
