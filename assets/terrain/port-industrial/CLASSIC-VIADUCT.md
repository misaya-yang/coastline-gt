# Meridian Exchange railway

Coastline GT contributors authored the iron span, brick barrels, railway goods houses, adapted arches and low transfer wing in Blender. The assembly is original project geometry. It uses the same 1.435 m track gauge through the elevated freight district. The masonry texture is Jan Burghardt’s CC0 [Brick Wall 006](works-brick.source.json). The concrete and metal use the existing [photographic surfaces](SOURCES.md#photographic-surfaces). The older workers’ block reuses the previously credited original Blender model.

Bridge references informed the use of brick piers, stone bearings, heavy railway trusses and reused arch bays. [Historic England, Castlefield Railway Viaduct](https://historicengland.org.uk/listing/the-list/list-entry/1292315) · [Historic England, Manchester South Junction and Altrincham Railway Viaduct](https://historicengland.org.uk/listing/the-list/list-entry/1200837)

The [editable construction source](../../../tools/port-works/classic_viaduct.py) generates the two runtime tiers and optionally saves the near-tier construction objects into individual editable Blender files. The source meshes use metres. The game places and shades the original mesh families on the existing classic circuit, around station 1235 m.

```sh
Blender --background --factory-startup --python tools/port-works/classic_viaduct.py -- \
  --output assets/terrain/port-industrial --editable /tmp/meridian-viaduct
```
