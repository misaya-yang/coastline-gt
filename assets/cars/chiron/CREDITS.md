# Free Bugatti Chiron · Chiron
Author: **ALIEEEN**. [Original model](https://sketchfab.com/3d-models/free-bugatti-chiron-374890e62c5a44e9a739ca638b6e0a18); [license CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Author's page includes a modeling timelapse. The data is not a manufacturer product or endorsement.

The original artist selects CC BY 4.0 in the model listing and separately asks that the standalone model not be sold individually or as part of an asset pack. This repository distributes the adapted model in a playable game; it does not offer a model pack or claim rights over the artist’s work.

Derived from the CC-credited [Rhy Hyper adaptation](https://github.com/freaxnx01/game-rhyflitzer/blob/main/assets/hyper.LICENSE.md) by **freaxnx01 / Map Madness**. That author simplified the original from about 97k to 30k triangles, removed badges and textures, centered and separated the wheels and remapped the materials. [Actual downloadable GLB](https://raw.githubusercontent.com/freaxnx01/game-rhyflitzer/main/assets/hyper.glb), 857,724 bytes, SHA-256 `351c1013bc03d695ce944502c3c46e371fcf41705954b24c5f5d792ea78b3471`. The same title, author, URL and CC BY 4.0 are embedded in the binary.

Coastline GT adaptation: axis conversion, wheel-local quantization and compression, calipers detached from the sprung body and mounted on steering pivots, two distinct clearcoat finishes, rubber/cockpit/glass/lighting an original recessed honeycomb grille, and twin reverse markers. Geometry remains available under CC BY 4.0. Studio cards depict the in-game model.

Rebuild: acquire the file above and `meshoptimizer@0.24.0/meshopt_decoder.module.js` under an .mjs name. Run `node rebuild/expand-meshopt.mjs hyper.glb hyper-plain.glb /path/to/meshopt_decoder.mjs`, then `python rebuild/pack-chiron.py hyper-plain.glb` with NumPy installed. Decoder is for offline packing only.

Coastline GT's intermediate pack subdivides selected segments of the fenders, rear shoulders and door flare. New shared edge points use the donor tangents, limited to 12 mm of displacement. The donor vertices and sharp seams remain fixed during this stage.

The runtime model and metadata are checked against `tools/asset-sources.json` in the source tree. Verify the refit from the pinned CC BY source by expanding it as described above, then building both forms.

```sh
python rebuild/pack-chiron.py hyper-plain.glb --donor-panels --output /tmp/chiron-donor
python rebuild/pack-chiron.py hyper-plain.glb --output /tmp/chiron-refined
python rebuild/verify-coachwork.py /tmp/chiron-donor /tmp/chiron-refined
```

The current exterior adds an authored Blender refit over that intermediate pack. The reshaped bonnet and front wings use Blender BVH cross sections. Front arches follow the measured axles. The lower cooling ducts have rounded returns and recessed louvers. The polished C trim follows the existing glass edge. The original glass, lights, mounts, chassis bounds and non-exterior material rows are kept in the pack. The refit adds 54,165 compressed bytes over the intermediate geometry. [Bugatti Geneva 2016 exterior reference](https://newsroom.bugatti.com/en/press-releases/geneva-international-motor-show-2016)

```sh
blender --background assembled-chiron.blend --python-exit-code 1 --python rebuild/blender-outer.py -- /tmp/chiron-refined /tmp/chiron-body --blend /tmp/chiron-exterior.blend
python rebuild/verify-outer.py /tmp/chiron-refined /tmp/chiron-body
```

The rebuild uses Blender's Python with NumPy. Supply an editable Chiron scene as the host if an assembled working file is needed. The source of the four refitted mesh partitions is the pinned pack above. The resulting geometry remains CC BY 4.0.

Coastline GT authored separate optical finishes for the French blue body and the deep blue rear, together with the polished blue-tinted glazing, graphite diffuser and tyre finish. The original Chiron colour separation and polished C-line informed the distinct material response. [Bugatti on the original Atlantic Blue and French Racing Blue finish](https://newsroom.bugatti.com/en/press-releases/celebrating-the-end-of-the-incomparable-chiron-era)

Coastline GT authored the modelled leather seats, piping, centre speedometer, side display frames, four console controls, cabin spine and inner glass seals under the project terms. The parts fit the original ALIEEEN donor cabin dimensions and glazing geometry. The donor steering hub and metal controls are articulated with a reshaped leather rim about a fitted column pivot. The production car photographs and published cabin layout guided the fit. The added detail uses original geometry and procedural materials. [Bugatti cabin material and control layout](https://newsroom.bugatti.com/press-releases/interior-design-reduction-to-the-essentials) · [Bugatti Chiron launch](https://newsroom.bugatti.com/press-releases/geneva-international-motor-show-2016)
