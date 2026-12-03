# L1 props + suns patches for `l1-orbit` @ 7714cb6 (Art, 2026-12-02)

A `git format-patch --binary` stack. Each patch passes `git apply --check` on a clean 7714cb6, and the six apply in order (`git am 0001..0006` verified on a clean checkout of 7714cb6). Apply them with `git am` or `git apply`. Checks on the patched tree: `tests/orbit-sky.mjs` PASS and `tests/movers.mjs` PASS (`drawCalls high < 150`).

| # | Patch | Files | What it does |
|---|-------|-------|--------------|
| 0001 | art hooks: tiled wall models baked into the merged walls mesh, cloud models batched | `game/art-hooks.js`, `game/movers.js` | Adds `artBatchPart(K, node, lodTiers)` and `artFitGeo`. **Walls** (`def.art.walls`): a model with COLOR_0 + TEXCOORD_0 is baked per piece into `MazeWalls_*`, so it costs 0 extra draw calls. On 7714cb6 every 2.1 m fence section is its own Group (+22 calls on L1). Any other model gets one InstancedMesh per node. **Clouds** (`def.art.models.cloud`): the model's geometry goes into the existing cloud InstancedMesh batch, so it is 1 call per node with `castShadow` on by default. On 7714cb6 each cloud is a clone (+4 calls) with no visible cloud shadow. `ms.cast:false` turns the shadow off. `ms.yaw`, `fit != 'box'` and multi-material models keep the clone path, so the orbit-sky "Fence yaw pi/2" test is unchanged. Low uses `<node>_LOD1` when the pack has one. Walls also use it on Mobile; clouds keep LOD0 on Mobile. |
| 0002 | `w.artWallGeo` / `w.artWallExtra` + `v7.evilSun`/`goodSun` getters | `game/movers.js` | Modelled stone and slab walls stay inside each authored wall box (colliders are untouched). Hedges, ink-pit reeds and stones, and bank stones ride the no-cast walls mesh: 0 calls, cast:false, occlude:false, no collider. |
| 0003 | L1 art | `game/assets/packs/*.glb` (7 new), `game/main.js` (`PACK_NAMES` +7), `game/assets/worlds/{suns,props}.js` (new), `game/assets/worlds/L1/first-light.world.js` | The GLB pack, modelled walls, water surfaces on the brook and sluice (visual only, 1 call, no walls), the latch, and the burn-tint wash. Also the `sunPositions(levelId, t)` API. With `antiSun.enabled` the engine's inverse sun is the bad sun and Art's disc stays off. |
| 0004 | v7fx evilTint soft look | `game/assets/v7/v7fx.js`, `game/main.js`, `game/levels-v7.js` | Opt-in `def.art.organicTint`. Burn cells get a ragged world-space edge and darken the ground toward violet while keeping its texture, instead of a flat magenta 2 m grid (playtest v7.1). The telegraph hatch, threshold and 2.75 s lead are unchanged. Only L1 opts in. |
| 0005 | L1 water readability (design/levels 729c9c4, ART-L1.md "Water", `L1.json` `waterEdges`) | `game/assets/worlds/props.js`, `game/assets/worlds/L1/first-light.world.js` | Brook and ditch no longer read as invisible walls. **Ribbons:** the ditch spans the whole lane (x 0, w 29.6, d 2.1, matching `sluiceWater` x −14.5..14.5); the brook ribbon is centred on its box (z 37.0, was 37.1). Colour `#2f7d93`, opacity 0.9, a touch lighter toward the rim; still ONE merged transparent mesh. **Foam:** 0.45 m `#c8f0f0` strips on both faces of each water (z 35.95/38.05 and 188.95/191.05) merged into that same mesh (0 extra calls), ragged soft-edged in the shader, slow UV scroll on High only (static on Low/Mobile). **Stones:** `waterEdgeStones()` places Rock_A/B on the spec rows (step 2.4 / 2.7, jitter 0.35, scale 0.45–0.7) into the existing merged `Rocks` dressing bucket (0 calls); footprints never enter `keepClear` (centres are pushed out by the stone half width, or the stone is dropped); y = min of `groundAt` under the footprint. **Reeds:** `Grass_Tall` kit blades baked into the no-cast walls mesh (0 calls): all 27 blades on High, every 2nd on Mobile, every 3rd on Low; 14 brook / 18 ditch, `keepClear` respected. All cast:false, occlude:false, no collider; no collider, `def.walls` or gameplay file touched. `def.waterEdges` (or `spec.waterEdges`) overrides the bundled `L1_WATER_EDGES` mirror when LD's data carries it. The old generic bank stones/reeds in `makeWallExtras` are replaced. **Needs LD's 729c9c4 terrain** to look right: on the old heights only x −12..−5 of the ditch is a dip. |
| 0006 | L1 drift hedge (design/levels 5a5fa01, ART-L1.md "Drift hedge") | `game/levels-v7.js`, `game/assets/worlds/L1/first-light.world.js`, `game/assets/worlds/props.js` | The black rectangle in the ditch views was stale `driftHedgeW` (`x:-3.5, z:191, w:3.2, d:11`), drawn in the existing merged `fx.umbralBand` (slab + 1.5 m veil + motes + violet-white rim). **Data:** the live zone in `L1_FIRST_LIGHT` moves to `{ x:-8, z:180.5, w:6, d:5 }` (x −11..−5, z 178..183, flat y = 3.0 south-bank plateau), so the same merged band (0 extra calls) draws the new box exactly as `hedgeS` / `hedgeN`, and nothing is left at the Sluice Bell (z 193–196, x −5..−2). `applyDriftHedgeV713()` also rewrites `w.def.zones` and the dressing zone list at build time, so a stale `L1_SPEC` copy cannot resurrect the slab. **Dressing:** the ditch-break `hedgeRow` (z 188.4 / 191.6) is gone; kit bushes sit 0.7 m outside the new box, same as the other hedges (`cast:false`, no second collider). Rim, motes and the evil tint stay on Low and Mobile because this is the existing umbral-band path. Water pass 0005 is unchanged. **Needs LD's 5a5fa01 (or 729c9c4) terrain** only in the sense that the plateau is already y = 3.0 there; the zone rewrite does not depend on it. Nav blocker `[-11, 180.5, -5, 180.5, 2.5]` is Coder/LD data and is not in this patch. |

## Pack: `game/assets/packs/` (source and exporter in `art/worlds/packs/L1/` and `art/worlds/tools/export_l1_props.mjs`)
Each model is one file, and the file name equals the top node name. Where a LOD1 exists it is a second top node, `<name>_LOD1`, in the same file. Each node has one mesh and one material (white base, vertex colours, roughness 0.88 or 1.0 for clouds, no textures). Clouds have a faint emissive.

| File / node | Tris (LOD0 / LOD1) | Size X × Y × Z (m) | Budget (ORBIT-L1) | KB |
|---|---|---|---|---|
| Gate_Pasture | 168 / – | 4.20 × 2.20 × 0.60 | ≤1200 / ≤400 | 18 |
| Gate_Sluice | 276 / – | 4.40 × 2.80 × 0.80 | ≤1200 / ≤400 | 29 |
| Cloud_Puff | 480 / 180 | 2.02 × 0.59 × 1.98 (unit r=1, sy 0.35) | ≤600 / ≤200 | 97 |
| Cloud_Bank | 1120 / 320 | 69.5 × 9.8 × 21.2 | ≤1200 / ≤400 | 210 |
| Fence_Meadow | 180 / 108 per section | 0.70 × 2.40 × 2.10 | ≤400 / ≤150 | 31 |
| Log_Oak | 144 / 76 | 1.24 × 0.80 × 4.00 | ≤800 / ≤250 | 18 |
| Hedge_Row | 860 / 100 | 1.09 × 1.73 × 4.20 | ≤1500 / ≤500 | 141 |

Conventions:
- +Y up, units are metres.
- Origin is at the ground contact: the footprint centre with the base at y = 0. Clouds are centred, because the hook places them with `base:'center'`.
- Yaw 0 is the hooks' slot frame:
  - Walls, fences, logs and hedges run their length along +Z. Thickness is X.
  - Gates span X and are thin in Z, so they face ±Z.
  - No `ms.yaw` is needed.
- Gates, fences and logs are authored at exactly the hooks' slot size, so `fit:'box'` scales them by 1 and nothing is stretched.
- Hedge_Row and Cloud_Bank are not referenced yet. They load and are ready for `art.swap` or a wall entry, for example `walls: { someHedge: { node: 'Hedge_Row', section: 4.2 } }`.

## Not changed / notes
- Colliders and occluders: unchanged. `tests/orbit-sky.mjs` checks the gate collider `[2.1, 0.3, 2.2]` and the 16 fence boxes.
- The brook colBox top sits about 0.65 m above the visual banks, so a player standing on it floats above the water surface. Art cannot fix this, because the water is dressing only. LD/Coder may want to lower the box top.
- The sky-shader counter-sun (0 calls, negative light) is yours and untouched. `sunPositions('L1', t)` (art/worlds/suns.js) matches `debug().evilSun` to about 0.005 and gives Art and tests the same timing (`evil.soon` uses the 2.75 s lead).
- In tests/orbit-sky.mjs the line "pre-wired 'Cloud_Puff' not loaded yet -> procedural clouds" still PASSes now that the pack is loaded. You may want to flip that check to "loaded".

## 0005 water: perf (Low / Mobile / High, 12 camera placements, `art/worlds/preview/water/perf.json`)
Before = 7714cb6 + 0001..0004, both with L1.json 729c9c4 data. Draw calls are identical in every placement (Low 72/57/58, Mobile 88/73/74, High 105/82/83 at brook/ditch views). Tris: Low +16.0k (110.5k → 126.6k), Mobile +19.4k (123.6k → 143.0k), High +28.6k (253.2k → 281.7k). Most of that is the Grass_Tall reeds and the stones, which sit in merged meshes. `tests/orbit-sky.mjs` PASS and `tests/movers.mjs` PASS (mobile calls 76 < 150).
Deviations from the spec: stones are capped at about 0.7 m tall (xz scale stays 0.45–0.7). At full kit height the stones were 1–1.6 m and hid the water from the approach camera, which breaks the 2.5–3 s hazard-visibility rule.

## 0006 drift hedge: perf (Low / Mobile / High, 12 camera placements, `art/worlds/preview/drift-hedge/perf.json`)
Before = 7714cb6 + 0001..0005 with L1.json 729c9c4 (old `driftHedgeW`). After = +0006 with L1.json 5a5fa01 (new box). Terrain is the same. Draw calls are identical in every placement (e.g. hedge-east Low 48 / Mobile 64 / High 73; ditch-side 58 / 74 / 83; bell-bank close 44 / 60 / 69). Tris go slightly down: Low −144, Mobile −280, High −172 (the new 6 × 5 m box is smaller than the old 3.2 × 11 m box, and the ditch-break dressing is gone). `tests/orbit-sky.mjs` and `tests/movers.mjs` PASS.
