# Lumen worlds (grounded levels) — log

Scope (Paul, 10:17 PM ET Dec 1): L1 First Light is tonight's vertical slice (dawn meadow valley); other levels polish only.

- 22:21 ET — Neon prompts written (art/terrain/neon/tex-prompt.txt, build-prompt.txt). Neon returned 429 RESOURCE_EXHAUSTED ("resets in 51m"); work waits for Neon (art/worlds/tools/neon-run.sh retries with backoff).
- 22:40 ET — BEFORE baseline, release-v7 bf20d31, L1 start view 844x390 (art/worlds/tools/perf_before.mjs): Low 42 calls / 43,970 tris; Mobile 42 / 43,970; High 58 / 54,015. Shots: art/worlds/preview/before/.
- 23:16 ET — Neon quota reset; Neon generated 5 tileable L1 ground textures (art/terrain/tex-src: meadow_grass, meadow_path, path_flagstone, bank_earth, moss_clover; mean grey 154-169). Neon build run (generator, cover, skyline, dressing, acts, patch, shots) started.
