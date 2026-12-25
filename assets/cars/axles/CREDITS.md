# Wheel bays and suspension

Coastline GT authored the Blender wheel tubs, pressed beads, return flanges, fasteners, control links, damper barrels, drivetrain links and visual bump-stop response. The two packed meshes were made from the fitted section measurements of the [F40](../f40/CREDITS.md) and [930](../930/CREDITS.md). Their original donor terms and attributions remain in effect. No manufacturer CAD or game extracts are included.

The front and rear apertures are measured in the final vehicle coordinate frame, with metres, positive Y up and positive Z forward. The other body shells keep their original files. The loader forms their inner returns on installation, interpolating sections across wide undertray triangles, adjusting the inner edge and preserving the direction of surface normals. Donor credits and licences are recorded for the [Chiron](../chiron/CREDITS.md), [GT-R](../gtr/CREDITS.md), [GT3](../gt3/CREDITS.md), [SVJ](../svj/CREDITS.md), [AMG GT](../amggt/CREDITS.md) and [R8](../r8/CREDITS.md). See [tyre sizes](TYRE-STAGGER.md) for the model-year references and scope of the three width adjustments.

The four knuckles use the actual wheel centres, steering angles and road heights of the playable car. The connections are a visual approximation based on those mounts. The compression limit protects clearance without altering the tyre contact solver, braking or stored handling options. At an extreme lowering request the visual suspension can rest on its stops before using the full requested travel. Measured sections at a few steering poses cannot rule out every intersection at all suspension positions.

Use the fleet tools described in the source tree at `tools/fleet/README.md` to regenerate the two mesh streams and check the assembled vehicles in Blender.
