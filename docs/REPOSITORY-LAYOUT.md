# Repository layout

The public repository starts from a single source snapshot. The two browser entry pages share the layout of the generated site: the game starts at [`src/app/main.mjs`](../src/app/main.mjs) and the garage at [`src/app/garage.mjs`](../src/app/garage.mjs). Keep asset URLs and imports relative so the game works at both a domain root and a subpath.

| Location | Responsibility |
|---|---|
| Root | The two HTML entries, their styles, project documentation/licence and the optional `package.json` command aliases. No loose JS, Python or shell files. |
| `src/<domain>/` | Game logic. Keep imports inside `src/`, `assets/` and `vendor/`; the playable module graph must not reach development tools or tests. |
| `assets/<domain>/`, `vendor/` | Converted assets and their coupled loaders; third-party code remains pinned. Preserve attribution beside the artifacts. Authoring tools that require model-relative inputs may stay with that model. |
| `tools/`, `scripts/`, `tests/` | Offline asset tooling, release/acceptance entry points, and grouped regression/browser tests. These do not enter the playable bundle. |
| `dist/` | Generated local site; do not edit or commit. Build with `sh scripts/build-static.sh --package-only` or `npm run package`, without installing dependencies. |

See the [development commands](../README.md#开发与验收), [code map](HANDOFF-6.3.md) and [test index](../tests/README.md) for current entry points.

## Historical V98 cleanup

The observations below describe an earlier organization pass. Its commit history was not imported. These figures are not the current project's file count, bundle size or performance measurements.

### Changes in that pass
- Remove abandoned opt-in world-contact patch: active collision system already uses real world-contact implementation; patch targets old paths. Remove old V9 plan and duplicate V92 report. Older useful evidence remains in docs/archive/.
- Remove 3 byte-identical V96 test aliases; merge duplicate launch and grid tests without removing either handling preset; retain the old asphalt-only ray in the seven-course suite. Consolidate transport assertions and execute them for both actual loaders. Revive unique dry-lap material/LOD checks with current shader expressions and add to gate.
- Delete unreferenced procedural atelier generator, 26,703 bytes. The actual fallback SVJ stays. Delete the obsolete one-car garage catalogue; the 8-car canonical catalogue is maintained.
- Retire duplicate cliff albedo/relief texture copies, 220,386 bytes, using existing byte-identical pinned desert2 textures. Keep all original source materials required for reproduction and all licenses.
- R8 and AMG GT share mesh decode/mount logic; both retain their own metadata, asset URLs, model cache and per-instance materials. Unit test verifies simultaneous same-model loads share geometry and cross-model caches do not.
- Remove unused roof construction, zero-instance roof batch, unused reflector material, discarded pure track samples, unused locals and write-only HUD cache. All 31 root runtime modules were reachable, so none of those modules were removed.

### Historical measurements
- Relocation-stage dependency graph: 88 modules before/after, 322 mapped release files. 207 non-code/non-Markdown runtime bytes identical. After deliberate cleanup: 89 reachable modules, 321 released files, 30,175,483 bytes (two redundant textures removed, one shared loader added); final build gate passed. Surviving resource binary bytes unchanged; 80 checksums pass.
- [Catalog/physics A/B](archive/qa/layout/layout-catalog-ab.json): 168 combinations, 360 ticks each, 1,176 state snapshots exactly identical, 2,016 record keys, 336 navigation URLs identical.
- [Scene A/B](archive/qa/layout/layout-scene-ab.json): seven scenes, 2,140 meshes, 85,199 instances, 14,814,163 vertices checked; per-route digest unchanged.
- [Subpath garage test](archive/qa/layout/layout-garage-subpath.json): 930→SVJ, real 3D/rear view, simulated WebGL loss fallback, return URL preserved, no JS/HTTP error.
- [First relocation-only GPU smoke](archive/qa/layout/layout-max-smoke.json); [Final cleanup GPU smoke](archive/qa/layout/layout-final-max-smoke.json) all 8 cases pass at 60 FPS in this short sample, render scale 1, zero JS/HTTP errors. Short drive test is not full-course sustained performance.

- Final full `sh scripts/foundation-check.sh` exited 0 (including packaged wrapped game, strict steering, handling and front-bite); installed Max `dist` independently hashed identical to the validated 321-file package. Final strict steering/handling/front-bite also ran from the installed checkout with exit 0.
