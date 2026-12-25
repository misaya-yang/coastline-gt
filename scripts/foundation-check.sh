#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
./scripts/build-static.sh
COAST_QA_TARGET=dist COAST_QA_STARTUP=1 COAST_QA_RIVALS=1 COAST_QA_ROUTE=1 COAST_QA_FULL=1 COAST_QA_JITTER=1 COAST_QA_BOOST=1 COAST_QA_PRACTICE=1 COAST_QA_MODES=1 COAST_QA_POLISH=1 node tests/integration/qa-wrapped-game.mjs
node tests/driving/test-steering-foundation.mjs --strict
node tests/driving/test-handling-polish.mjs dist
node tests/driving/test-front-bite.mjs dist --matrix
