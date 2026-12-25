# Testing Coastline GT

Run from the repository root. The game loads two static HTML pages; the standard gates need modern Node.js and Python 3, not npm dependencies, network access, Blender, or a signed-in browser.

| Goal | Command | What it proves |
| --- | --- | --- |
| Make a local playable package | `sh scripts/build-static.sh --package-only` | Both entry-point dependency graphs, local resources and required third-party notices. Does **not** run gameplay tests. |
| Normal change | `sh scripts/build-static.sh` | Registered deterministic gameplay, physics, content, rendering-contract and tool checks; packages the site and verifies the locked runtime assets in `dist/`. |
| Release candidate | `sh scripts/foundation-check.sh` | Runs the normal build, then drives the packaged game in the integration harness and checks the steering/handling matrix. Not a real GPU benchmark. |
| Real launch and acceleration on a Mac | `node tools/mac-handoff-smoke.mjs dist "$(mktemp -d)"` | Starts a loopback server and isolated Chrome profile; exercises menus, actual drive and 120 rendered frames in each of eight sampled combinations. Set `COAST_QA_CASES=akina,bayin` to select routes. |
| Garage, phone, sustained driving or visual A/B | [Browser recipes](browser/README.md) | Install only the optional dependencies named by the selected recipe. Browser mobile emulation does not measure iPhone performance. |

## Where checks belong

- `driving/`, `gameplay/`, `vehicles/`, `world/`, `audio/`: domain checks. `integration/` checks game startup, UI and cross-domain behavior. `tooling/` checks repository layout, asset locks and static delivery. `support/` adapts explicitly supplied before/after fixtures to old and current directory layouts.
- `regression/` contains current assertions, **including older-version names** that still protect live content. `scripts/build-static.sh` is the authoritative list; it discovers `regression/v98/test-v98-*.mjs` and explicitly lists other release checks. Not every standalone diagnostic is a release gate.
- [archive/](archive/README.md) is reserved for a confirmed old contract; [historical measurements](../docs/archive/qa/README.md) are not required inputs.

Useful optional checks still use the production loaders:

```sh
node tests/integration/qa-startup-slow-link.mjs .   # controlled local slow transfer, not a network benchmark
node tests/regression/v95/test-v95-photo-geometry.mjs
node tests/regression/v95/test-v95-survey.mjs
node tests/driving/qa-ground-contact.mjs
node tests/integration/qa-render-budget.mjs         # estimated submitted geometry, not GPU time
node tests/vehicles/qa-930-textures.mjs            # optional Python + Pillow; select interpreter with PYTHON
```

Keep new test outputs outside the site/repository. Archive a test only when the old assertion is demonstrably no longer a contract; keep independent or older-but-working evidence and do not relax a threshold simply to get a pass.
