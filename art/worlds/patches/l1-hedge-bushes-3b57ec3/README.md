# L1 hedge corridor: real leafy 3D hedges (patch 0001)

Base: `origin/l1-shade-fingers` `3b57ec3` (stamp of preview `6d95468`, which already has the shade recolour 48d7379 and oak/cloud 6d95468). `git apply --check` clean and `git am` on a clean checkout of 3b57ec3 gives an identical tree. Do not push to `l1-shade-fingers`, `main` or live; Coder puts it on the preview.

Paul (Dec 3): "That hedge corridor looks terrible - needs 3d models."

## Cause
hedgeS / hedgeN (9 x 12 m boxes) and driftHedgeW (6 x 5 m) were one `Hedge_Row` (about 1.1 m wide, Mobile/Low LOD1 100 tris) box-fitted ~8x sideways, a smooth pillow; the dark vertical spikes under the front edge were the ink-reed ring (`makeWallExtras.inkEdge`) merged into MazeWalls.

## Change (4 files, +101/-3)
- `game/zones.js` `placeZoneScatter`: `def.art.zones[id].scatter` lays a jittered grid of the kit `Bush` (lumen-foliage, 900 tris, 1 material, ~1.9 x 1.6 x 2.0 m) over the zone box: scale 1.0-1.3, random yaw, +/-0.28 m jitter, a smaller bush riding on ~35% for a bumpy skyline, per-bush brightness and a green instance tone (the kit leaf is pale teal), ground-snapped per bush (`groundAt`, sunk 0.1 m). Centres sit 0.8 m inside the box edge, so foliage overshoots the footprint by about 0.2-0.5 m; the corridor gap (x -3..3) stays open. ONE `InstancedMesh` per zone, cast false, receive true, no collider/occluder. Falls back to the old `Hedge_Row` skin if `Bush` is not loaded.
- `game/art-hooks.js`: `floatGeo` (de-quantises kit geometry; `applyMatrix4` clamps quantised positions) and `thinLeafCards` (Mobile/Low keep 50% of the 450 leaf cards grown 1.3x = 450 tris/bush; High keeps 80% grown 1.12x = 720 tris/bush).
- `game/levels-v7.js`: `L1_HEDGE_BUSHES` data (cell High 2.1 m, Low/Mobile 2.4 m) for hedgeS, hedgeN, driftHedgeW.
- `game/assets/worlds/L1/first-light.world.js`: hedges dressed with Bush skip the blob row and the ink reeds/flat stones in `makeWallExtras` (spikes gone). Other walls keep their dressing.
- The umbral slab / veil / pale grey-green rim under the bushes is unchanged (rim stays visible at the edges for Mobile/Low edge read). Fingers, drain, shade colours and L2-L8 untouched. No new asset (Bush is already in the loaded `lumen-foliage.glb`).

## Perf
Draw calls identical in every view and tier (3 instanced Bush draws replace the 3 Hedge_Row draws; the removed blob/ink dressing was in the already-merged MazeWalls). Net tris: Mobile +23,606, Low +23,762, High +55,252 (about +11% / +12% / +16% on the L1 hedge views). Table: `art/worlds/preview/hedge-corridor/perf_compare.md`.

## Tests (patched tree 8a19a3d)
`tests/orbit-sky.mjs` RESULT PASS (0 FAIL, zero page/console errors); `tests/movers.mjs` RESULT PASS (0 FAIL; sandbox-movers 74 calls high/mobile, sim4x mobile 4.12 ms, low 2.35 ms). Logs in the shots folder.

## Shots
`art/worlds/preview/hedge-corridor/{before,after}/` corridor (Foto local z 146, yaw PI, pitch 0.28, dist 8.2, goal 108 m), close (z 158, dist 4.6), side, drift, all Mobile / Low / High. Contact: `contact_before_after.jpg`. Script: `art/worlds/tools/hedge_corridor_shots.mjs`.

## Unfixed
- Bush leaf cards are alpha-tested (cast false), so from the top/inside the veil shows dark through gaps; the hedge is still a shade zone, the veil is the gameplay read.
- The slab skirt (dark band + pale rim) is still visible under the front edge at close range; kept on purpose for edge readability.
- Tris cost: the corridor is +23.6k on Mobile; if Coder needs it lower, `thin.mobile` / `cell.mobile` in `L1_HEDGE_BUSHES` are the knobs.
- Level 1 only; hedge colour is a fixed instance tone, not driven by the shade lighting.
