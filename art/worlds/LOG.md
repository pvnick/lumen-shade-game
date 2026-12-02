# Lumen worlds (grounded levels) — log

Scope (Paul, 10:17 PM ET Dec 1): L1 First Light is tonight's vertical slice (dawn meadow valley); other levels polish only.

- 22:21 ET — Neon prompts written (art/terrain/neon/tex-prompt.txt, build-prompt.txt). Neon returned 429 RESOURCE_EXHAUSTED ("resets in 51m"); work waits for Neon (art/worlds/tools/neon-run.sh retries with backoff).
- 22:40 ET — BEFORE baseline, release-v7 bf20d31, L1 start view 844x390 (art/worlds/tools/perf_before.mjs): Low 42 calls / 43,970 tris; Mobile 42 / 43,970; High 58 / 54,015. Shots: art/worlds/preview/before/.
- 23:16 ET — Neon quota reset; Neon generated 5 tileable L1 ground textures (art/terrain/tex-src: meadow_grass, meadow_path, path_flagstone, bank_earth, moss_clover; mean grey 154-169). Neon build run (generator, cover, skyline, dressing, acts, patch, shots) started.

- 23:30 ET — Milestone 1: Rebuilt `art/terrain/terrain-gen.js` against LD's final `L1.json` (`terrainFromSpec` + `normalizeTerrain`, exact 5,781 vertices with `< 5e-7 m` delta, `v00->v11` triangulation + `terrain.groundAt`, 5-surface splat map derived from `L1.json` areas/paths/lamps/slopes, 35 deg slope-aware shading + `evilTint.patch` chaining, continuous notched far skirt); wrote `WORLDS_INTEGRATION.md`, `art/terrain/README.md`, `LICENSES.md`, `handoff/ART-1.md`.
- 23:32 ET — Milestone 2: Updated `groundcover.js` (variable-elevation `L1.json` support, Act 1 dense meadow/brook -> Act 2 thinning near umbral hedges -> Act 3 sparse, `Grass_Short`/`Grass_Tall`/`Clover`/`Pebble_A` + low/mobile crossed tufts, sightline & ward protection), `skyline.js` (horizon heights capped so low-west Counter-Sun reads cleanly above ridges), and `dressing.js` (strict `ART-L1.md` kit presets `Tree_Oak_A/B`, `Rock_A/B/C`, `Cottage_Small/Long`, `cast:false`/`occlude:false`, slope-safe cottage corner snapping).
