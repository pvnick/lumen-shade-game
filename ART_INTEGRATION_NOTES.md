# Art pack integration notes (`integrate-art-packs`)

## What changed
- `game/assets/` — pack GLBs, vine textures, `assets.js`, `vines.js`, meshopt decoder (copied from `art/lumen-assets/web/`)
- `game/assets/vines.js` — `VINE_TEXTURES` hook for the pending vine-texture redo
- `game/main.js` — load packs (top-level await, standalone skip + try/catch fallback), swap Vale visuals only, instancing, vines, LOD
- `game/levels.js` — First Light dressing, Elder wall/Gloom/lever, Prism crystals/prisms/moss, temple gnomon/sundial/altar/columns/hanging vines, isle undersides/anchors/rocks
- `deploy/build.sh` — esbuild `--format=esm` (needed for top-level await), service bindings + routes for `lumen-asset-forest/nature/world`. Packs are not inlined in the standalone HTML.

`/workspace/shade-game` is a non-git working copy of `game/` and was synced after these edits. Source of truth is this repo.

## Cottage scaling (wall-footprint fit, origin/art 6d353bc)
Existing Vale colliders/occluders were left unchanged. Visuals now follow INTEGRATION.md §3: scale the **wall footprint** to the proxy (`sx = w / wallW`, `sz = d / wallD`, `sy = 1`) and let the eaves (0.76–1.13 m per side) overhang the collider. After a π/2 extra yaw, those scales are applied in model space (world X comes from local Z). §3 advisory mapping:

| x | z | proxy w×d | model | extra yaw | local sx | local sz | stretch | note |
|---|---|---|---|---|---|---|---|---|
| -24 | -27 | 6×5 | Cottage_Medium | 0 | 1.000 | 1.000 | 1.000 | exact; was AABB-fit Large ~0.62 |
| 15 | -37 | 8×6 | Cottage_Large | 0 | 1.000 | 1.000 | 1.000 | exact; AABB-fit stretch was 1.14 |
| 17 | -53 | 6×8 | Cottage_Large | π/2 | 1.000 | 1.000 | 1.000 | exact |
| 11 | -71 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| -10 | -50 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| -8 | -30 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| 21 | -27 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| -24 | -74 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| 24 | -64 | 6×6 | Cottage_Wide | 0 | 1.000 | 1.000 | 1.000 | exact |
| -11 | -70 | 7×6 | Cottage_Large | 0 | 0.875 | 1.000 | 1.143 | wall-fit stretch along width |
| -19 | -40 | 7×6 | Cottage_Large | 0 | 0.875 | 1.000 | 1.143 | same |
| -15 | -58 | 6×7 | Cottage_Large | π/2 | 0.875 | 1.000 | 1.143 | turned; world 6×7 |
| 8 | -59 | 7×5 | Cottage_Medium | 0 | 1.167 | 1.000 | 1.167 | slightly wide |

Roof occluder y-range was **not** moved (INTEGRATION.md offered y0=3.1…y1=5.5; that would change shade). With `sy = 1` the authored 8 m ridges sit taller than the wall+roof proxies; eaves now overhang the collider as intended.

Wall footprints vs mesh AABB (from ASSET_TABLE.md): Small 4×4 (mesh 5.5×5.6, overhang 0.76/0.79); Medium 6×5 (8.2×6.7, 1.12/0.85); Long 6×4 (8.2×5.6, 1.12/0.79); Wide 6×6 (8.2×8.0, 1.12/1.02); Large 8×6 (9.7×8.3, 0.84/1.13). Walls are 3.12 m tall.

## Vine texture hook
`game/assets/vines.js` exports `VINE_TEXTURES` (current `vine_bark.webp`, `vine_bark_n.webp`, `vine_leaves.webp`, `vine_flowers.webp`, `vine_moss.webp`, `vine_moss_n.webp`). VineKit accepts `{ files }` to override. Redo is still pending Neon image-quota reset; current textures are used.

## Deploy steps still needed (do not run until Paul approves)
Nothing has been deployed. Asset-worker payloads are generated locally (gitignored under `art/lumen-assets/deploy/deploy-asset-*.js`).

1. Rebuild payloads (already runnable; sizes must stay under 3 MB each):
   `python3 /workspace/lumen-repo/art/lumen-assets/deploy/build-asset-workers.py`
   or from `/workspace/lumen-assets/deploy/` if that tree is used.
2. After approval, upload the three asset Workers with the Cloudflare MCP `execute` tool:
   - `user-Cloudflare execute {"code":"$file:/workspace/lumen-assets/deploy/deploy-asset-forest.js"}`
   - same for `deploy-asset-nature.js` and `deploy-asset-world.js`
3. Sync `/workspace/lumen-repo/game/` → `/workspace/shade-game/` if needed, then build the main Worker (does not upload by itself):
   `/workspace/shade-game-deploy/build.sh`
   (repo copy: `/workspace/lumen-repo/deploy/build.sh` — same script; it reads `/workspace/shade-game` and writes `/workspace/shade-game-deploy/deploy-code.js`)
4. After approval, upload the main Worker:
   `user-Cloudflare execute {"code":"$file:/workspace/shade-game-deploy/deploy-code.js"}`
5. Confirm `lumen-shade-game` has service bindings `ASSET_FOREST` → `lumen-asset-forest`, `ASSET_NATURE` → `lumen-asset-nature`, `ASSET_WORLD` → `lumen-asset-world`, plus the existing audio/foto bindings. Routes are already in the generated worker fetch (packs + `/assets/vines/` + existing `/assets/foto.glb` and `/audio/*`).

Standalone HTML stays on the procedural fallback (pack load is skipped when `window.LUMEN_FOTO` is a data: URI). Do not inline the ~5 MB packs.

## Intentionally skipped from INTEGRATION.md
- No new `colCyl` / `occSph` / `colBox` (ruin columns, background Elder trees, temple court columns). Visual meshes only, so the solver stays valid.
- Cottage roof occluder y0/y1 left unchanged.
- Optional far-background `Tree_Elder_*` in the Vale (would have needed new occluders).

## For Lumen Art Bot
- Cottage_Medium and the §3 wall-footprint table are now integrated. Vine texture redo still pending Neon image-quota reset; hook is ready.
- Fern and Plant_Broad use the `Leaves_Bright` / `Leaves_Bright_Dream` material embedded in `lumen-foliage.glb` (confirmed present in the packed GLB).
- The 7×6 and 7×5 Vale proxies still stretch Cottage_Large / Cottage_Medium by 1.14–1.17 (within the “under about 1.2×” guidance).

## Antigravity
`agy --model=gemini-4-neon-high --dangerously-skip-permissions` was used first (read INTEGRATION.md / game source and planned cottage scaling). The session was interrupted before it wrote files. Integration was finished by direct edits following that plan and INTEGRATION.md.

## Verification (local, 2026-11-30, America/New_York)

- `node --check` on `game/main.js`, `game/levels.js`, `game/assets/vines.js`, `game/assets/assets.js`: pass
- Served `/workspace/lumen-repo/game` at `http://127.0.0.1:8765/` and loaded in headless Chrome (`playwright-core`, executable `/usr/bin/google-chrome`). Boot: `hasLib=true`, 72 pack nodes, no console/page errors. Assets (`*.glb`, vines, meshopt) returned HTTP 200.
- Screenshots: `/workspace/lumen-integration-shots/vale-village.png`, `vale-gate.png`, `temple.png`, `temple-court.png`, `first-light.png`
- Solver (`tests/lv.mjs` equivalent via playwright — `puppeteer-core` is not installed globally): all of levels 1–5 PASS (safe `{}` and `{margin:25}` solvable; no-wait / no-act / banned-route cases unsolvable; naive rush fails as required). No console errors.

## Asset Worker sizes (local rebuild)

| Worker | files | raw | payload |
|---|---|---|---|
| lumen-asset-forest | 8 | 1.71 MB | 2.28 MB |
| lumen-asset-nature | 2 | 1.74 MB | 2.32 MB |
| lumen-asset-world | 2 | 2.19 MB | 2.92 MB |

All under the 3 MB free-plan limit. World is close to the cap after the pass-2 village/foliage rebuild (village 1.62 MB, foliage 0.84 MB). Flag if a later pack bump pushes it over 3 MB.
