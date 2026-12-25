# Coastline GT content catalogue

`src/catalog/game-catalog.mjs` is the source of truth for playable car IDs, course titles, event labels, and standard countdowns. It binds data to **explicit local code**. It does not download a manifest or turn strings into imports. It does not create a new engine or add more stock courses.

## Shipped entries

- Eight playable entries: 930, SVJ, F40, GT3, Chiron, R8, AMG GT, GT-R. The source-of-truth label identifies design studies; it is not an official vehicle or licensed simulator. No fallback may silently change the saved car.
- Seven courses: Ginestre, Col des Aiguilles, Red Mesa Run, Port Meridian, Alder Mill, Akina Touge and Bayanbulak Rally. Each course provides its own road geometry, practice sections and checkpoints.
- Three event modes per track: solo time trial, four-car rivals and bend practice (21 selectable events). The default route preserves its three original event IDs; non-default routes prefix their IDs with the circuit ID.
- 168 separate course/car/weather record slots; query parameters car, circuit and weather select the local catalogue entry. Unknown values fall back to the default before loading assets. The race uses the actual model if an explicitly signalled fallback is required.

## Consumer API

```js
import { GAME_CATALOG as catalog, GAME_PROVIDERS as providers } from './src/catalog/game-catalog.mjs';

const track = providers.createTrack(THREE, scene, {
  circuitId: catalog.defaultCircuitId,
  quickArt: true,
});
const car = await providers.createCar(THREE, scene, {
  carId: catalog.defaultCarId,
  track,
  progressive: true,
});
const timing = providers.createEvent(track, {
  eventId: 'solo',
  carId: car.model,             // Use the actual car, including fallback.
  storage: localStorage,
  handling: 'polished',
});
```

The provider classifies and creates the timer. Starting rival drivers or choosing a practice bend is still the mode controller's job. `catalog.car(id)`, `catalog.circuit(id)`, and `catalog.event(id)` return frozen entries and reject unknown IDs. With no argument they return their respective defaults. The arrays are frozen, in display order. Validation runs before any asset is loaded.

## Extension contract

1. **Car.** Add an ID, `label`, `shortLabel`, a registered `provider`, and a supported `physicsModel`. Optional `preview.front` and `preview.rear` reference local renders below `car-assets/`. Register a local factory returning the loaded `model`, `root`, `update`, and `setTrack`; only a declared `fallback: true` can return the catalogue fallback instead. A new car using a shipped physics tune is just configuration plus its render provider. New drivetrain/physics characteristics require the respective engine work.
2. **Circuit.** Add an ID, `name`, `localName`, and a registered synchronous `provider` returning a track with positive `length`/half-`width`, `sample(s)`, `project(x,z)`, and `surfaceY(s,lateral)`. A new circuit should provide its own obstacles, art and checkpoints. Build it through `providers.createTrack` so a timer cannot silently use another circuit.
3. **Event.** Add an ID, `label`, `circuitId`, `countdown`, and one existing `mode`: `time-trial`, `grid`, or `practice`. A time trial requires a positive `recordVersion`; a tuning/layout change incompatible with old ghosts should increment it. Its generated slot is `coast-gt-record-<event>:<car>:v<version>`. `legacyRecords` is only for intentionally carrying over historically shipped slots, not new events.

New screen design or different rules still require explicit implementation; the catalogue does not claim a complete content editor. Test fixture entries are not shipped. Existing gates and corner distances are not duplicated here.

## Saves and checks

Polished solo preserves the existing exact record keys `coast-gt-lap-930-v1` and `coast-gt-lap-v1`. The foundation and legacy comparison modes, grid races, and practice never read or write these slots. Do not replace the existing shared browser-local records with migrated copies.

`node tests/gameplay/test-game-catalog.mjs` verifies both packaged cars against the real race route, unknown/duplicate identifiers, broken providers, mismatched courses, local preview paths, extension fixtures, and writing only the appropriate saved ghost. `node tests/gameplay/test-game-catalog.mjs dist` exercises a built package.

V9 preserves the 930/SVJ record keys. The six newly tuned vehicles use version 2 record slots on all seven routes so existing v1 ghosts remain untouched.

## Conditions
Clear/dry is the original baseline. Rain changes tire forces and braking, fog changes visibility. Each route/vehicle/condition has its own timing/ghost record; existing clear records retain their keys.
