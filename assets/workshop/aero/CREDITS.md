# Workshop aero and exhaust

Coastline GT contributors authored the new splitter, sill, diffuser, trailing-edge extension, aerofoil, mount, tailpipe and fastener geometry in Blender. These parts follow the project’s distribution terms. Their material treatments are generated at runtime. The project’s existing [vehicle and surface credits](../../cars/FLEET-CREDITS.md) cover the underlying cars.

[Aero build script](../../../tools/workshop/aero.py) and [fitting measurements](../../../tools/workshop/aero-fit.json) reproduce all sixteen packs. Run from the repository root.

```sh
Blender --background --factory-startup --python-exit-code 1 --python tools/workshop/aero.py
```

The fitted dimensions are in metres in the production coachwork frame. Nose and sill positions were gauged against rays through the loaded meshes. Existing wing edges and tailpipe mouths were checked in the loaded car from the rear. The R8 has paired pipes on both sides, the F40 keeps the smaller centre wastegate, and the SVJ keeps the raised pair. The aftermarket jet origins are included with the fittings so the in-game boost effect follows the new outlet rim. Stock restores the original silhouette and jet geometry.

Street uses a shallow splitter, low sill edge and short trailing extension. Track uses extra chord, functional-looking tension stays, underbody strakes and an upturned rear edge. Drift adds the widest nose projection, exposed turn-out vanes and a more pronounced rear profile. Rally uses a tucked metal protection edge and retains greater front clearance. The fitted fins and ducts are visual details. The wing mounts follow the available body surfaces. Cars with integrated factory wings receive an extension that seats on the trailing edge.

Each pack contains the four complete style choices and two exhaust choices for one car and one tier. The high files range from about 28 to 44 KB compressed. Low uses the same silhouette and smaller meshes, including fewer tube segments and omission of close-up fasteners. No exterior photographs, logos, CAD geometry or aftermarket brand assets were incorporated.

The visual design uses published engineering examples of splitter profiles, diffuser strakes, and wing mounting, then fits original geometry to the bundled game model. [Porsche newsroom overview of 911 GT3 aero](https://newsroom.porsche.com/en/press-kits/911-GT3/Aerodynamics-and-design.html) · [Porsche handbook section on front and rear downforce surfaces](https://pnr-prd2-pub2.newsroom.porsche.com/dam/jcr%3Afb50dab0-0b3d-4b2d-b4d7-70e42fc381cf/PAG_992_GT3_EN.pdf#page=20)
