# Art pack integration notes (`integrate-art-packs`)

## What changed
- `game/assets/` — pack GLBs, vine textures, `assets.js`, `vines.js`, meshopt decoder (copied from `art/lumen-assets/web/`)
- `game/assets/vines.js` — `VINE_TEXTURES` hook for the pending vine-texture redo
- `game/main.js` — load packs (top-level await, standalone skip + try/catch fallback), swap Vale visuals only, instancing, vines, LOD
- `game/levels.js` — First Light dressing, Elder wall/Gloom/lever, Prism crystals/prisms/moss, temple gnomon/sundial/altar/columns/hanging vines, isle undersides/anchors/rocks
- `deploy/build.sh` — esbuild `--format=esm` (needed for top-level await), service bindings + routes for `lumen-asset-forest/nature/world`. Packs are not inlined in the standalone HTML.

`/workspace/shade-game` is a non-git working copy of `game/` and was synced after these edits. Source of truth is this repo.

## Cottage proxy mismatches
Existing Vale colliders/occluders were left unchanged. Visuals are scaled to the **actual** ASSET_TABLE AABB (not the logical 4x4 / 6x4 / 6x6 / 8x6 footprints in INTEGRATION.md §3, which omit roof overhang). Height is the average of the XZ scales so the mesh is not crushed.

| x | z | proxy w×d | h | yaw | model | extra yaw | sx | sz | stretch |
|---|---|---|---|---|---|---|---|---|---|
| -11 | -70 | 7×6 | 3.4 | 0.1 | Cottage_Large | 0 | 0.722 | 0.723 | 1.002 |
| 11 | -71 | 6×6 | 3.2 | -0.15 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |
| -15 | -58 | 6×7 | 3.6 | 0.3 | Cottage_Large | π/2 | 0.723 | 0.722 | 1.002 |
| 8 | -59 | 7×5 | 3.4 | 0 | Cottage_Long | 0 | 0.854 | 0.893 | 1.046 |
| -10 | -50 | 6×6 | 3.8 | -0.2 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |
| 17 | -53 | 6×8 | 3.6 | 0.1 | Cottage_Long | π/2 | 1.071 | 0.976 | 1.098 |
| -19 | -40 | 7×6 | 3.4 | 0.2 | Cottage_Large | 0 | 0.722 | 0.723 | 1.002 |
| 15 | -37 | 8×6 | 4.4 | -0.1 | Cottage_Large | 0 | 0.825 | 0.723 | 1.141 |
| -8 | -30 | 6×6 | 3.4 | 0 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |
| 21 | -27 | 6×6 | 3.4 | 0.4 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |
| -24 | -27 | 6×5 | 3.2 | -0.3 | Cottage_Large | 0 | 0.619 | 0.602 | 1.027 |
| -24 | -74 | 6×6 | 3.4 | 0.5 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |
| 24 | -64 | 6×6 | 3.6 | -0.4 | Cottage_Wide | 0 | 0.732 | 0.750 | 1.025 |

Roof occluder y-range was **not** moved (INTEGRATION.md offered y0=3.1…y1=5.5; that would change shade). The authored cottage height (6.9–8 m) is taller than the wall+roof proxies, but XZ scale-to-fit also shrinks height (~0.62–0.85), so eaves should stay close to the existing roof occ.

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
- Please align INTEGRATION.md §3 logical footprints (Cottage_Small 4×4, Long 6×4, Wide 6×6, Large 8×6) with ASSET_TABLE.md actual AABBs (5.5×5.6, 8.2×5.6, 8.2×8.0, 9.7×8.3) or publish a “collider size” vs “mesh AABB” column so integrators do not have to guess overhang.
- Vine texture redo still pending Neon image-quota reset; hook is ready.
- §7 already notes Plant_Broad and Fern are still the darkest greens in the set.
- The 6×5 Vale cottage (`-24, -27`) fits Cottage_Large with the least stretch but at a small scale (~0.62). A 6×5-ish variant would sit more naturally.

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
| lumen-asset-nature | 2 | 1.63 MB | 2.17 MB |
| lumen-asset-world | 2 | 2.05 MB | 2.73 MB |

All under the 3 MB free-plan limit.
