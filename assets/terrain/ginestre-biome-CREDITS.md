# Ginestre coast vegetation, houses and hillsides

Coastline GT contributors authored the folded pine needles, olive shoots, salt-pruned brush, mastic, flysch fragments and terracotta roof pan profiles in `tools/ginestre/biome-models.py`. These original additions and the generated mesh data can be reused under CC0 1.0. The Blender file and GLB contain each high and low mesh and the sprig UVs. The game adds the separate pine, olive and cypress branching forms and reads the existing local photographed Pine Tree 01 needle alpha and recomposed Tree Small 02 broadleaf alpha on the curved foliage surfaces. The bark uses its existing local material. [Pine Tree 01 by Rico Cilliers and Rob Tuytel, CC0](https://polyhaven.com/a/pine_tree_01) · [Tree Small 02 by Rico Cilliers, CC0](https://polyhaven.com/a/tree_small_02)

The site layout is original. The documented scales and land uses come from local references. The Cinque Terre National Park describes native sandstone walls supporting cultivated slopes and the Macigno flysch at Manarola. The Liguria Region's olive cultivation study includes photographs of low, broad crowns and uneven dry-stone terraces. Kew records opened, mature stone-pine crowns above Mediterranean maquis. Only those physical observations informed the geometry. The reference photographs stay with their publishers. [Dry-stone walls](https://www.parconazionale5terre.it/page.php?id=103) · [Via dell'Amore geology](https://www.parconazionale5terre.it/Eman_dettaglio.php?id=137792) · [Liguria olive cultivation study, p. 14](https://sia.regione.liguria.it/docs/bollettini/libri/STUDIO_RISTRUTTURAZIONE_OLIVICOLTURA.pdf#page=14) · [Kew on Pinus pinea](https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:263221-1/general-information)

Current capes retain their credited geographic windows, coast rock scans and limewash. The new incisions and foliage beds are authored modifications of the terrain near the road and on the Levante headlands. The close work on the first bay and the orchard descent reuses the same brush and flysch meshes at the appropriate scale. [Existing Ginestre survey and scans](ginestre-outcoast-CREDITS.md)

## Rebuild in Blender

Run from the checkout, with the chosen artifact destination outside the build directory.

```sh
"$HOME/Applications/Blender.app/Contents/MacOS/Blender" -b -t 2 --factory-startup \
  --python-exit-code 1 --python tools/ginestre/biome-models.py -- \
  /tmp/cgt-grand/out/biomes/ginestre/models --runtime assets/terrain/ginestre-biome-models.mjs
```

The current pine and olive shoot families have independently inclined upper and lower lobes and smaller spring growth. Both meshes are original Coastline GT modelling under CC0 1.0. They use the same credited needle and broadleaf atlas cutouts. The touring districts now select three-dimensional near crowns and distant atlas views by camera distance to the grove, with root elevations sampled from the current layout. [The touring district renderer](ginestre-tour-mesh.mjs)
