# Fruita upper inner-valley rock beds

Coastline GT contributors built and edited the inner-valley beds in Blender 5.3. The two runtime mesh tiers derive from the same four sculpted exposures. The lower tier uses Blender decimation. The game seats each mesh in the co-registered upper terrain and applies its existing bedding material.

The original bare-earth survey comes from the USGS 3D Elevation Program and the Utah Geospatial Resource Center. The public-domain 3DEP collection and its NAD83 / UTM 12N to game transformation are documented at the original [Fruita survey record](../mesa-survey/README.md). The close terrain grids remain in their original coordinate frame. The local Blender study included 111,281 classified ground returns from the original [StatewideSouth point cloud](https://portal.opentopography.org/usgsDataset?dsid=UT_StatewideSouth_3_2020). Blender retains a decimated reference point set and the registered terrain control mesh in a hidden collection.

The exposed curves, changes in bed thickness, cantilevered lips, different sandstone relief, joints and broken toes were reconstructed over the lowered fictional valley floor. The measured point-cloud residuals contribute local relief. Reconstructed ledges follow Utah field examples of alternating hard beds and eroded shale. [National Park Service Capitol Reef cliff profiles](https://www.nps.gov/places/scenic-drive-stop-10.htm) · [USGS Geology of the Capitol Reef area](https://pubs.usgs.gov/pp/0363/report.pdf)

The East lobe and Opposite spur lower beds were deepened and stepped into the measured embankment. The visible sandstone now rests on splayed lower courses with irregular footing. Coastline GT also modeled the loose angular sandstone in three small rockfall deposits below each repaired exposure. Their position follows the same registered ground. Surface convexity comes from the Blender geometry and blends to the terrain input at the buried contact. The older caps and original materials remain in use. [National Park Service record of sandstone blocks weathering into the Chinle slopes](https://www.nps.gov/places/the-castle.htm)

Use the already-cropped Fruita east EPT data, Python, and the Blender command line to regenerate the local assets.

```sh
python3 tools/mesa-survey/prepare-upper.py --points /path/to/left-cache/oriented.npy --output /tmp/fruita-upper.npz
blender --background --factory-startup --python-exit-code 1 --python tools/mesa-survey/model-upper.py -- \
  /tmp/fruita-upper.npz /tmp/Fruita-upper.blend assets/terrain/mesa-upper
```
