# Asset source locker
No tool below is needed to play the game: the published site only requests local converted packs, and only for selected features/circuits. No account, external CDN, or downloads of large source GLBs at startup. The CLI uses Node 20+ and built-in modules only.

| Task | Command |
|---|---|
| Offline plan, no writes or network (default) | `node tools/fetch-assets.mjs` |
| Fast, offline check of bundled geometry/material assets | `node tools/fetch-assets.mjs --verify` |
| Check a separately built site | `node tools/fetch-assets.mjs --verify --root ./dist` |
| List only original vehicle downloads | `node tools/fetch-assets.mjs --dry-run --only cars` |
| Download exact sources for one vehicle | `node tools/fetch-assets.mjs --fetch --only r8` |
| Download only the optional three rally originals | `node tools/fetch-assets.mjs --fetch --only rally` |
| Validate cached originals, no access to network | `node tools/fetch-assets.mjs --verify-cache --only rally` |
| Fetch a particular photo set / new regional sources | `node tools/fetch-assets.mjs --fetch --only rocky_gravel`, or `--only regions` |
| Choose another local cache | append `--cache /path/to/scratch` |

`asset-sources.json` contains creator, individual source and license, retrievable URL, reviewed source SHA-256 and mapped runtime SHA-256. Verification never downloads; acquisition requires explicit selectors and writes beneath `.asset-cache/<asset-id>/` or your chosen cache. Repeated acquisition verifies and reuses valid files. Missing source, changed upstream bytes, or bad cache fails without substituting another model. Downloaded `.part` files are never installed unless the hash matches. Disk space for all originals is much greater than the playable package.

**Coverage:** eight CC BY 4.0 car adaptations (including source glTF + BIN for the Nissan and the credited intermediate Chiron); the SVJ source is credited to SDC PERFORMANCE; the older original coachwork remains a fallback, not the primary mesh; three optional fictional opponents by Kayque Rotondo under CC0; 13 sets of actual regional CC0 surface photographs (39 maps), six regional HDR probes, five separate photographic skies, four metre-scaled aerial surfaces, asphalt and sheet metal wear, and two coastal sky/reflection captures. Legacy coastal scans outside this lock are separately credited in [assets/terrain/SOURCES.md](../assets/terrain/SOURCES.md) and tested by the existing terrain checks. Do not infer that the studio cards are photos, that any marque endorses this work, or that a software repository's license replaces the artist's.
 
See each `assets/cars/<id>/CREDITS.md`, [regional credit ledger](../assets/terrain/regions/README.md), [upstream MD5s](../assets/terrain/regions/SOURCES.json), [coastal lighting](../assets/lighting/CREDITS.md) and [rally grid](../assets/rally/CREDITS.md). The lock covers visual mesh/material outputs, not mutable driving/lighting logic or card renders. The three rally originals share a single binary; its pin is recorded on the first rally entry. An attribution source (not a texture download) is retained for the Nissan. Repacking instructions for each vehicle live beside its credits. WebP byte reproducibility depends on image encoder/version; raw upstream hash pinning does not.

The six regional HDR pins refer to the actual prefiltered `*-cubeuv.rgb9e5.gz` sampled at runtime, not the source-only RGBE intermediates. Local and distilled copies verify against the same pins.

The [Fruita survey and scan sources](../ASSET-CREDITS.md#fruita-gorge) have per-pack provenance alongside their loaders. The sky and F40 tyre pins are also in the shared locker.
