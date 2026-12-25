# Developer tools

**Players need none of these tools.** For a local game build run `sh scripts/build-static.sh --package-only`, then `python3 tools/serve-local.py --directory dist`. Both tools work offline. Run `sh scripts/foundation-check.sh` for full deterministic release checks.

| Area | Entry point |
| --- | --- |
| Package / validate / serve | [package-static.py](package-static.py) stages and verifies a complete, replacement `dist/`. [verify-static.py](verify-static.py) checks a supplied static tree, including both HTML entry points. [serve-local.py](serve-local.py) serves only on loopback. |
| WebGL and input on actual hardware | [mac-handoff-smoke.mjs](mac-handoff-smoke.mjs); for phone/garage/longer runs see [browser recipes](../tests/browser/README.md). |
| Source locks, upstream assets and permissions | [ASSETS.md](ASSETS.md), [asset-sources.json](asset-sources.json), [fetch-assets.mjs](fetch-assets.mjs). `--verify` is offline; acquiring a source is an explicit separate step. |
| Car, sound and environment authoring | `fleet/`, `fruita-car/` and `audio-captures/` contain vehicle tools. The region-specific directories plus the top-level `bake-*` and `pack-*` commands reproduce packaged assets. Open the source's documentation and credits for its inputs and dependencies before running a baker. |

Authoring scripts can overwrite their target assets; they are **not** setup steps or part of the normal build. Keep new raw sources, editable Blender scenes, preview renders, screenshots and local dependency caches out of the runtime package unless there is an explicitly documented runtime consumer and the right to distribute the file.
