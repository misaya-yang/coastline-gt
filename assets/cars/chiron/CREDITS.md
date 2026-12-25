# Free Bugatti Chiron · Chiron
Author: **ALIEEEN**. [Original model](https://sketchfab.com/3d-models/free-bugatti-chiron-374890e62c5a44e9a739ca638b6e0a18); [license CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Author's page includes a modeling timelapse. The data is not a manufacturer product or endorsement.

The original artist selects CC BY 4.0 in the model listing and separately asks that the standalone model not be sold individually or as part of an asset pack. This repository distributes the adapted model in a playable game; it does not offer a model pack or claim rights over the artist’s work.

Derived from the CC-credited [Rhy Hyper adaptation](https://github.com/freaxnx01/game-rhyflitzer/blob/main/assets/hyper.LICENSE.md) by **freaxnx01 / Map Madness**. That author simplified the original from about 97k to 30k triangles, removed badges and textures, centered and separated the wheels and remapped the materials. [Actual downloadable GLB](https://raw.githubusercontent.com/freaxnx01/game-rhyflitzer/main/assets/hyper.glb), 857,724 bytes, SHA-256 `351c1013bc03d695ce944502c3c46e371fcf41705954b24c5f5d792ea78b3471`. The same title, author, URL and CC BY 4.0 are embedded in the binary.

Coastline GT adaptation: axis conversion, wheel-local quantization and compression, calipers detached from the sprung body and mounted on steering pivots, two distinct clearcoat finishes, rubber/cockpit/glass/lighting an original recessed honeycomb grille, and twin reverse markers. Geometry remains available under CC BY 4.0. Studio cards depict the in-game model.

Rebuild: acquire the file above and `meshoptimizer@0.24.0/meshopt_decoder.module.js` under an .mjs name. Run `node rebuild/expand-meshopt.mjs hyper.glb hyper-plain.glb /path/to/meshopt_decoder.mjs`, then `python rebuild/pack-chiron.py hyper-plain.glb` with NumPy installed. Decoder is for offline packing only.

Coastline GT also subdivides selected curved segments of the painted fenders, rear shoulders and door flare. The credited donor's vertex positions, edge boundaries, sharp seams and extents remain fixed. New shared edge points use the donor tangents, limited to 12 mm of chordal displacement, and all inserted faces are tested against inversion after quantization. The two refined layers add 1,152 faces and approximately 11.2 KiB to the compressed vehicle. The runtime uses a separate machined finish and local occlusion for the wheel barrels. The metal trim retains the original finish.

The runtime model and metadata are checked against `tools/asset-sources.json` in the source tree. Verify the refit from the pinned CC BY source by expanding it as described above, then building both forms.

```sh
python rebuild/pack-chiron.py hyper-plain.glb --donor-panels --output /tmp/chiron-donor
python rebuild/pack-chiron.py hyper-plain.glb --output /tmp/chiron-refined
python rebuild/verify-coachwork.py /tmp/chiron-donor /tmp/chiron-refined
```

Coastline GT authored separate optical finishes for the French blue body and the deep blue rear, together with the polished blue-tinted glazing, graphite diffuser and tyre finish. The original Chiron colour separation and polished C-line informed the distinct material response. [Bugatti on the original Atlantic Blue and French Racing Blue finish](https://newsroom.bugatti.com/en/press-releases/celebrating-the-end-of-the-incomparable-chiron-era)
