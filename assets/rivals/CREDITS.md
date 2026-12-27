# Opponent / close-range vehicle geometry

Original authors and source files are identified in the linked model-specific attribution documents: [Porsche 930](../cars/930/CREDITS.md), [F40](../cars/f40/CREDITS.md), [GT-R](../cars/gtr/CREDITS.md), [SVJ](../cars/svj/CREDITS.md), [R8](../cars/r8/CREDITS.md), [AMG GT](../cars/amggt/CREDITS.md), [GT3](../cars/gt3/CREDITS.md), [Chiron](../cars/chiron/CREDITS.md). The adapted game-resolution meshes are distributed under those original model licences (CC BY 4.0 where stated). No affiliation or endorsement by the artists or manufacturers.

Differences from playable foreground cars: normalized dimensions to the existing AI collider (4.06 × 1.70 m nominal), reduced topology at authored material borders, vertex-coded physically-based finish, opaque road-distance glazing, and one pair of shared axle meshes per car. The near meshes load on race entry; far traffic retains the small procedural mesh, and Bayin uses the dedicated CC0 rally kits. Meshoptimizer (MIT, offline tool only) used for simplification.

Coastline GT removes the two disconnected remnants of the 930 radio aerial from the close opponent at decode time. The [shared assembly step](../cars/930/aerial.mjs) removes 81 trim triangles and retains the painted wing and vertex finish. The packed LOD remains unchanged. [Lionsharp Studios and source terms](../cars/930/CREDITS.md) apply to this CC BY 4.0 adaptation.

The F40 close-range LOD receives a new reduction of Black Snow's licensed painted body and an original matte inner valance to block ground visible through the old approximation. Its four wheels, glass and lamps use the existing packs. The rebuilt LOD uses 23 fewer rendered triangles and the same draw count. High-grade opponents use Coastline GT's axle-based contact shadow, alloy and glazing finishes, and existing race-appropriate tail-lamp details. The GTR registration was authored by Coastline GT to match the playable car's fictional CG35 caption. The other projected registrations use the existing local touring artwork. No additional face draws are required.

The complete current runtime result is included. Reproducing the *historical conversion* requires a separate, pre-refinement rival donor directory (`manifest.mjs` plus the corresponding binary/geometry records). It is not included in this clean repository. The current output is not a substitute input: the conversion reduces an earlier mesh. If you have the correct donor and Meshoptimizer 0.25.0's offline ES module, run from the repository root:

```sh
node tools/fleet/repack-rival-coachwork.mjs /path/to/meshopt_simplifier.module.mjs /tmp/coastline-rival-output /path/to/pre-refinement/assets/rivals
```

Playing, testing and packaging the existing meshes do not require the donor, Meshoptimizer or a previous Git history.

Rebuilt F40 runtime SHA-256 is `97febe103826937fcf1c8df6bcd0a1733632a03283ae392015a19dff564b3613` (71,379 B). The locally authored CG35 plate atlas SHA-256 is `836780c8b895e452cf43afcb19730973858718cdc5c090c7cfa136bf490d1781` (3,986 B).
