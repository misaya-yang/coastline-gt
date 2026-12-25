#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ "$#" -gt 1 ]; then echo "Usage: sh scripts/build-static.sh [--package-only]" >&2; exit 2; fi
case "${1:-}" in
  --package-only) exec python3 -B tools/package-static.py ;;
  "") ;;
  *) echo "Usage: sh scripts/build-static.sh [--package-only]" >&2; exit 2 ;;
esac
# A syntax error in a nested domain (e.g. src/world/mesa/) fails the gate, too.
find src -type f -name '*.mjs' -exec sh -ec 'for file do node --check "$file"; done' sh {} +
node tests/gameplay/test-race.mjs
node tests/gameplay/test-race-telemetry.mjs
node tests/gameplay/test-skill-chain.mjs
node tests/regression/v9/test-v9-skill-props.mjs
node tests/vehicles/test-rally-lod.mjs
node tests/gameplay/test-ghost-car.mjs
node tests/gameplay/test-practice.mjs
node tests/driving/physics.test.mjs
node tests/driving/qa-drive.mjs
node tests/audio/test-audio.mjs
node tests/audio/test-fleet-banks.mjs
node tests/vehicles/test-feedback-trails.mjs
python3 tests/integration/test-key-contract.py
node tests/world/qa-architecture.mjs
node tests/integration/test-main-contract.mjs
node tests/integration/test-interface-polish.mjs
node tests/integration/test-garage-contract.mjs
node tests/integration/test-startup-asset.mjs
node tests/integration/test-startup-network.mjs
node tests/integration/test-optional-detail.mjs
node tests/integration/test-startup-foliage.mjs
node tests/vehicles/test-930-model.mjs
node tests/world/test-coastal-assets.mjs
node tests/world/dry-lap.test.mjs
node tests/world/test-photo-lighting.mjs
node tests/gameplay/test-race-feel.mjs
node tests/driving/test-rail-exit.mjs
node tests/driving/test-rail-geometry.mjs
node tests/driving/test-barrier-foundation.mjs
node tests/driving/test-barrier-contact.mjs
node tests/driving/test-contact-continuity.mjs
node tests/driving/test-drift-line.mjs
node tests/gameplay/test-rivals.mjs
node tests/gameplay/test-rival-foundation.mjs
node tests/gameplay/test-rival-grid-launch.mjs
node tests/driving/test-grid-recovery.mjs
node tests/gameplay/test-game-catalog.mjs
node tests/gameplay/test-weather-selection.mjs
node tests/gameplay/test-content-matrix.mjs
node tests/vehicles/test-fleet-models.mjs
node tests/vehicles/test-shared-mesh-loader.mjs
node tests/regression/v9/test-v9-pair-models.mjs
node tests/driving/test-axle-character.mjs
node tests/driving/test-keyboard-transients.mjs
node tests/driving/test-driving-weather.mjs
node tests/driving/test-course-contact.mjs
node tests/driving/test-wet-launch-reservation.mjs
node tests/regression/v9/test-v9-seven-routes.mjs
node tests/regression/v9/test-v9-contact-geometry.mjs
node tests/world/test-road-dressing.mjs
node tests/regression/fleet/v9-weather/test-weather.mjs
node tests/regression/v9/test-v9-landmarks.mjs
node tests/regression/v9/test-v9-rendered-ground.mjs
node tests/world/test-forest-habitat.mjs
node tests/regression/v96/test-v96-geology.mjs
node tests/driving/test-grip-records.mjs
node tests/regression/v93/test-v93-near-scenery.mjs
node tests/regression/v93/test-v93-sliced-scenery.mjs
node tests/world/test-night-lighting.mjs
node tests/regression/fleet/v9-height-air/test.mjs
node tests/regression/fleet/v9-weather/test-weather-airborne.mjs
node tests/world/test-regional-loading.mjs
node tests/gameplay/test-corner-coach.mjs

# Pick up each scoped V98/next release regression without relying on forgotten
# additions to this allowlist. The earlier tests remain in explicit dependency order.
for f in tests/regression/v98/test-v98-*.mjs; do
  if [ -f "$f" ]; then node "$f"; fi
done
node tests/tooling/test-layout.mjs
node tests/tooling/test-fetch-assets.mjs
python3 -B tests/tooling/test-static-graph.py
python3 -B tools/package-static.py
node tools/fetch-assets.mjs --verify --root ./dist
