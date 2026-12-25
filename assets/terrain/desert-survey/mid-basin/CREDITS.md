# Chalk Narrows catchments

Coastline GT contributors sculpted the dry wash network, outwash terraces,
and resistant sandstone courses in the existing game survey frame. The
original surface follows the Red Canyon 3DEP data. The editable Blender mesh
stores the original heights and separate runoff and gravel attributes. The
sculpt is original Coastline GT work under CC0 1.0.
[Red Mesa elevation and materials](../CREDITS.md)

Depth samples from the CC0 Namaqualand Cliff 02 mesh by Dario Barresi and
Rico Cilliers introduce breaks and depressions within the rock courses. The
continuous terrain uses its existing Red Mesa photographed rock and debris
materials. [Scan provenance](../../mesa-outcrops/CREDITS.md)

To re-export the existing sculpt, open the Blender source in background mode
and run the exporter. It reads the editable mesh, its baseline height and
its painted material attributes.

```sh
Blender --background assets/terrain/desert-survey/mid-basin/rebuild/Chalk-Narrows.blend \
  --python tools/redmesa/sculpt-mid-basin.py -- --output /tmp/fan-field.bin.gz
```
