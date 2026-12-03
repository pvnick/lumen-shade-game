# L1 hedges: leafy bushes, pink azaleas, no base + cast shade + linger fingers (patches 0001 + 0002 + 0003)

A `git format-patch` stack on `origin/l1-shade-fingers` `3b57ec3` (stamp of preview `6d95468`, which already has the shade recolour and oak/cloud). Apply 0001, 0002, then 0003. `git apply --check` of 0001 is clean on 3b57ec3; 0002 is clean on 0001; 0003 is clean on 0002 (checked; the result equals commit 85ef8cf). Do **not** push these to `l1-shade-fingers`, `main`, or live — Coder puts them on the preview.

0001 is the same patch as `l1-hedge-bushes-3b57ec3/0001` (the leafy 3D Bush scatter Paul already reviewed, art commit `a4a0e62`). 0002 is the darker green + pink azalea pass (art `ee952c5`). 0003 removes the umbral base under the hedges and gives them oak-style cast shade with linger fingers. **0003 replaces the earlier tan-ground 0003 (art 41da198 / 25e1984), which Paul rejected; that patch is deleted from this folder, not stacked with an undo.**

Paul (Dec 3, 2:11 PM America/New_York): "I like them but would actually like a darker green i think, with flowers. More like blooming pink azaleas or roses."

## Change (0002, 3 files)

- `game/levels-v7.js` `L1_HEDGE_BUSHES`: node is now `Bush_Flowers` (fallback `Bush`). Same grid / scale / jitter / upper mounds as 0001, so the corridor shape is unchanged.
- Foliage: `Bush_Flowers` leaves use the kit `Leaves_Oak_Dream` texture (warmer lime, already closer to L1 grass than the teal `Leaves_Elder_Dream` on `Bush`). Instance tone **[0.55, 0.70, 0.38]** with per-bush tint **[0.88, 1.06]** — a richer, deeper green than the pale mint of 0001, still pastel, not muddy. No pack texture is edited (L2–L8 and other L1 dressing are untouched).
- Flowers: kit `Bush_Flowers` flower cards (468 tris, `Flowers` / `Flowers_Dream` atlas, CC0). The authored UVs sample the lavender 3-lobe in the top-right of that atlas. `pinkAzaleaFlowers` (in `game/art-hooks.js`) remaps each bloom onto the 5-petal peach, mid-pink, or coral-rose in the same atlas (pink dominates: peach / mid-pink / mid-pink / coral), grown 1.22× about its centre so the blooms read from the corridor viewpoint. A **cloned** flower material gets emissive **0xa45d6a** and instance tone **[1.04, 0.80, 0.92]**. Flowers sit on the base bushes only (not the smaller upper mounds), so they do not cover the whole hedge. Mobile keeps 75% of whole blooms, Low 80%, High 100%.
- `game/zones.js` `placeZoneScatter` now accepts a multi-material node and flushes all three L1 hedges into one InstancedMesh per material after the zone loop. Result: 1 leaf draw + 1 flower draw (2 total) instead of the three Bush meshes from 0001 — **−1 draw call**. Cast false, no collider, no occluder.
- Placement, the umbral slab / pale grey-green rim, fingers, drain, shade colours, and L2–L8 are unchanged. No new asset (Bush_Flowers is already in the loaded `lumen-foliage.glb`).


## Change (0003, 2 files) — no base under the hedges; cast shade + linger fingers like the oaks

Paul (Dec 3, 3:29 PM America/New_York): "Why are you making weird colored bases? I already said that the bushes should be just like the trees with no base, other than the shade they cast which will also have fingers that extend to Foto when he stands still."

**What the base was:** the merged V7FX `UmbralBand` (`UmbralBand_Slab` fill + pale rim line + veil curtain + motes) drawn for the three wall zones `hedgeS`, `hedgeN`, `driftHedgeW`. The old 0003 only recoloured it tan; this 0003 removes it. Nothing is added under the bushes: no tan or green pad, no platform, no rim, no curtain. The bushes (0001 + 0002, unchanged) stand directly on the terrain like the oaks.

- `game/levels-v7.js`: the three zone defs get `"visual": false`. `createZones` already skips the visual loop for such a zone, so the slab, rim, veil and motes are never built for them. The zones themselves stay `kind: 'wall'`, `mech: 'static'`, same boxes, same `telegraph`, so the drain, `query`/`evalZoneHit`, the solver and the ground warnings are untouched. The leafy bushes are placed by the separate `def.art.zones` pass (`placeZoneArt`), which does not depend on `visual`, so they stay. (The old 0003 palette code in `v7fx.js` / `zones.js` and `L1_HEDGE_GROUND` is not in this stack at all.)
- `game/l1-fingers.js`: three new `L1_FINGER_SOURCES` entries (`hedgeShadeS`, `hedgeShadeN`, `driftHedgeShade`, `kind: 'hedge'`, `linger: true`, zones `fingersHedgeS/N/DriftHedgeW`). Each is the same `buildHand2` hand the oaks use (same shader, colour and alpha, no new material): palm just outside the hedge face, fingers reaching into the corridor. hedgeS faces east from (-2.45, 165.4), hedgeN faces west from (2.45, 168.6) (staggered 3.2 m so the two hands interleave instead of stacking), driftHedgeW faces south from (-8, 177.55) toward the lane by the Hedgewatch lamp. The hedge boxes were already finger obstacles (`l1Obstacles`), so a hand never covers or passes through the bushes, lamp wards, hold spots, the log, or other objects. Oak sources and every existing entry are unchanged.

**The cast shade** is that rest hand: the same soft grey-green ordinary shadow the hero oaks have (no filled rectangle, no border). **Fingers:** the sources are `linger: true`, so if Foto stands within about 7 m of a hedge palm and idles (`FINGER_TIMING.linger` 3.0 s; never inside lamp wards or hold spots; only while the evil sun is up and after the Stile arms the fingers) the hand stirs 2.4 s, closes around him 0.7 s, holds 2.0 s and releases, exactly like an oak. Verified in game: standing still at (0, 163.4) the hedgeS and hedgeN hands read lingerT 2.1 at 2 s, stir at about 3 s, close at about 5.4 s, hold at about 6.1 s, cool by 9.8 s. The drift hedge hand does the same at (-6.8, 174.4).

### Gameplay: what the hedge zone still does

- `hedgeS`, `hedgeN`, `driftHedgeW` remain lethal **wall** zones (`rules.wall` 50 /s, drag 0.5 inside the box) and the solver still routes around them. **Their drain is unchanged but there is now no slab drawn over it.** The cue is the bushes themselves (the box is exactly the footprint they fill) plus the existing "Umbral wall approaching" telegraph and UMBRAL WALL HUD. The hedges never had a collider; the kill is the zone. I kept the wall rather than converting it to ordinary shade like the oaks, because that would change the level (50 /s to 14 /s, new walkable ground, new solver paths). Say so if you want that conversion instead.
- The hands are **extra ordinary shade** (14 /s in L1) in the corridor and by the drift hedge, same as an oak's shadow. They never overlap the hedge boxes.
- **Not touched, and worth knowing:** the dark rectangle between the two hedges (z 161 to 173) is not the hedge base. It is the timed corridor gate `hedgeVeil` (a `drainZone` mover, 50 /s, off for f 0.248 to 0.68 of the day) plus the `hedgeCloud` shadow. They are separate movers and were left as authored.
- `tests/l1-fingers.mjs` (drawn == drain, fingers never pass through objects, linger / dodge / close, hold spots never grabbed): ALL PASS, including the three new sources. L1 solver `__game.solve(1)` ok at margin 10 and 25 (same end time 0.54 / 0.544).

### 0003 shots

`art/worlds/preview/hedge-corridor/nobase/`: `before/` = tan base (the old 0003, copied from `ground/after`); `after/` = no base. Corridor (Foto local z 146, yaw π, pitch 0.28, dist 8.2) and close (z 158, dist 4.6), Mobile and High. `contact_before_after.jpg`. `linger/` = Foto standing still at the hedges (rest, stir, close), the drift hedge, and the hero oak meadowOak for comparison, Mobile and High; `contact_linger_fingers.jpg`. The linger shots are taken at midday (f 0.40, so the timed `hedgeVeil` gate is off and the fingers read on the path), with the moving cloud `Clouds_Art_Cloud_Puff` hidden (its shadow covers the corridor) and Foto's meter pinned, for the shot only. Script: `art/worlds/tools/hedge_linger_shots.mjs`. Perf: `nobase/perf_compare.md` — 0 draw calls, −278 tris in every tier measured.

### 0003 tests (on `85ef8cf`)

`tests/orbit-sky.mjs` RESULT PASS; `tests/movers.mjs` RESULT PASS; `tests/l1-fingers.mjs` ALL PASS. Logs in `nobase/`.

## Asset and license

`Bush_Flowers` in `lumen-foliage.glb` — Quaternius Stylized Nature MegaKit [Standard], **CC0 1.0**. `Flowers_Dream` / `Leaves_Oak_Dream` are project recolours of those CC0 textures (`art/lumen-assets/LICENSES.md`). Courtesy credit only; CC0 does not require it.

## Perf (0001 + 0002)

Draw calls **−1** in every view and tier. Tris: Mobile **+16,054**, Low **+16,698**, High **+32,154** versus the leafy 0001 bushes (the remapped flower cards). Table: `art/worlds/preview/hedge-corridor/flowers/perf_compare.md`.

## Tests (0002)

On 0002 (`695f5d7`): `tests/orbit-sky.mjs` RESULT PASS; `tests/movers.mjs` RESULT PASS (sandbox-movers 74 calls, sim4x mobile 3.19 ms, low 2.86 ms).

On 0003 (`25e1984`): `tests/orbit-sky.mjs` RESULT PASS (0 FAIL, zero page/console errors). `tests/movers.mjs` RESULT PASS (0 FAIL; sandbox-movers 74 calls high/mobile, sim4x mobile 3.92 ms, low 2.94 ms). Logs in `art/worlds/preview/hedge-corridor/ground/`.

## Flower shots (0002)

`art/worlds/preview/hedge-corridor/flowers/{before,after}/` — corridor (Foto local z 146, yaw π, pitch 0.28, dist 8.2, goal 108 m) and close (z 158, dist 4.6), Mobile / High / Low. Before is the 0001 leafy bushes. Contact: `contact_before_after.jpg`.

## Unfixed / honest notes

- The kit blooms are individual 5-petal flower cards, not tight azalea flower-heads, so from the far corridor they read as a scatter of pink / rose blooms on the hedge rather than solid mounds of blossom.
- A minority of blooms are the warmer coral-rose (every fourth bloom) so the hedge is not a single flat pink; a few can look a touch redder than a pure pink azalea.
- (superseded by 0003: the umbral rim and slab under the hedges are gone.)
