# V98 vehicle visual registration
The released car effect used one tailpipe plume for most cars (even the four-tip GT-R). It also identified the F40, GT3, Chiron, R8 and AMG as the Porsche plume, and the afterfire subsystem looked only at the first and last generated vertices. This caused misplaced or missing boost and shift effects.

- car.mjs: explicit per-model, metre-scale outlet anchors with oval/round aperture dimensions. GT-R four independently positioned ports; F40 three; SVJ, GT3, Chiron, R8 and AMG each two; 930 one. Anchors derived from the existing loaded vehicle mesh's connected components/metal regions, not a new OEM scan. The fallback concept retains its own old pipe geometry. One mesh, one material, independent phases.
- skill-props.mjs: afterfire reuses the exact per-port registration and dimensions. No double fire while nitro is active.
- test-v98-exhaust.mjs: eight actual loaded car models, port count, position/ellipse, one plume draw, boost visibility and release. Existing two-car boost/shift regression passes. V9 skill props test covers all eight cars and exact afterfire count, stationary brake no heating and reset/release.
- No change to handling/accelerations/axle dimensions. These are effect registration fixes, not exterior modeling upgrades. Full-screen screenshots and physical performance are validated separately.
