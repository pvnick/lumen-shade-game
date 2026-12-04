# L1 hedges: leafy bushes, pink azaleas, no base + linger fingers, sun-driven baseline shade, drain, two-sun shade, plain resting pools (patches 0001 to 0006)

A `git format-patch` stack on `origin/l1-shade-fingers` `3b57ec3` (stamp of preview `6d95468`, which already has the shade recolour and oak/cloud). Apply 0001, 0002, 0003, then 0004. `git apply --check` of 0001 is clean on 3b57ec3; 0002 is clean on 0001; 0003 is clean on 0002 (result = commit 85ef8cf); 0004 is clean on 0003 (result = commit 4fd3da3). Do **not** push these to `l1-shade-fingers`, `main`, or live — Coder puts them on the preview.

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

## Change (0004, 2 files) — sun-driven baseline shade from the hedges

Paul (Dec 3, 4:17 PM America/New_York): "It looks good but there should be a baseline level shade from the bushes based on where the sun is."

The no-base look stays: no slab, rim, pad, platform or curtain comes back, and the flowering bushes are untouched.

**What the baseline shade is.** `hedgeSunShade` in `game/l1-fingers.js`. Each kit bush of `hedgeS`, `hedgeN` and `driftHedgeW` (93 bushes on High) casts a soft capsule. It starts at the bush base with the bush's radius and runs along `-sunDir.xz` for `0.85 × top height / tan(sun elevation)`. The run is capped at 3.6 m per metre of height for a grazing sun, and the shade fades out below about 6° and at night. The union of the capsules is a scalloped shadow attached to the bushes. It falls on the side away from the sun and is long when the sun is low: at f 0.13 (sun east-south-east, 20° up) it runs about 3.5 to 5.5 m west and a little north; at midday (f 0.40, 56° up) it is a short lip about 1 to 1.4 m north-west of the bushes. The capsules are painted into one 180 × 171 canvas mask over the hedge area, repainted only when the sun has moved. The mask is drawn on one terrain-hugging grid that shares the `ShadeFingers` uniforms (`uCol`, `uA`, `uEdge`), so it has exactly the oaks' grey-green colour, alpha and soft outline on each tier. It sits 2.5 cm under the finger hands and is depth-tested against them, so a linger hand on top never double-darkens. `zones.js` `flushZoneScatter` records `w.zoneScatterFootprints` (position, radius and top of each scatter bush) for this. Nothing else in zones changed.

**Why this approach.**
- **Reorienting the rest hand:** not used. The rest hand is a drain zone the solver reads, so rotating it each frame would change gameplay.
- **Bush shadow-map casting:** compared in `sunshade/shadowmap-compare/` and rejected. The leaf-card bushes cast only faint, speckled shadows. The colour is the scene's shadow-map shadow, not the oaks' drawn shade. It only exists on tiers that render shadow maps, and it costs the bush instances again in the shadow pass.

**Linger fingers.** The three hedge hands still linger and reach for Foto when he stands still (3.0 s linger, stir, close, hold, release; verified at (0, 163.4) and (-6.8, 174.4) on Mobile and High). Their rest pose is now a small palm (0.45 m) tucked against the hedge face instead of 0003's fixed-direction five-finger hand, which pointed the wrong way for most of the day next to a sun-driven shadow. The fingers grow out of the baseline shade when they reach.

**Gameplay.**
- **The baseline shade is visual only.** It is not a zone and does not occlude the sun. Points inside it, outside the hedge boxes, read `zoneAt = null` and sun exposure 1.0, so it does not drain.
- **The hedge zones are unchanged lethal walls**, and the corridor `hedgeVeil` gate is untouched. The L1 solver still solves at margins 10 and 25 with the same end time (0.54 / 0.544).
- **Mismatch with "drawn = drain":** Foto can stand in drawn baseline shade at full sun.
- **0003's rest hands shrank:** 0003's always-on hedge rest hands were ordinary shade 14 /s. Shrinking them to palms shrinks that small static drain area back to a strip at the hedge face; the solver is unaffected.

### 0004 shots, perf, tests

`art/worlds/preview/hedge-corridor/sunshade/`:
- `after/`: corridor and close views (cameras as before), Mobile and High, at a low sun (f 0.13) and midday (f 0.40).
- `decal-hidden/`: the same frames with the baseline hidden.
- `top/`: overhead pairs at both sun times on Mobile and High, where the shift is easiest to see.
- `linger/`: Foto standing still, with the fingers stirring, closing, plus the drift hedge and the oak comparison.
- `shadowmap-compare/`: the rejected alternative.
- `contact_sunshade.jpg`: side-by-side sheet.

From the corridor and close cameras, which look north, the sun is behind the camera at both times, so most of the baseline falls behind the hedges and is hard to see; the overhead shots show it clearly. The overhead shots hide the moving cloud so its shadow doesn't cover the hedges. Linger shots are at midday with the cloud hidden and the meter pinned.

Perf: +1 draw call and +2,520 tris in every view and tier (`perf_compare.md`). Tests on `4fd3da3`: `tests/orbit-sky.mjs` RESULT PASS, `tests/movers.mjs` RESULT PASS, `tests/l1-fingers.mjs` ALL PASS.

## Change (0005, 2 files) — the baseline hedge shade drains

Paul (4:56 PM): "Why doesnt it drain Foto? All shade should drain foto." 0004's baseline was a picture only (no zone). 0005 tests the SAME capsules analytically (`hedgeSunShade.hit`) and exposes them to the zone query (`w.extraShade`, `game/movers.js zoneAt`, after the real zones) as `hit: 'shade'`. Live play, `expAt` and the solver all see it: sun 0, ordinary-shade rate, exactly like an oak's drawn shadow (-21 /s at the preview's current rules, same as the oak; +28.85 /s in sun). Lamp wards and safe light never reach `zoneAt`, so they still win (measured +37.3 /s inside a lamp ward standing in hedge shade). Hedge wall zones are untouched lethal walls.

## Change (0006, 4 files) — two-sun shade, plain resting pools, tendrils only close AND bad sun up

Paul, Dec 3 (4:57 to 5:55 PM).

**Two-sun offset** (`hedgeSunShade.run` in `game/l1-fingers.js`): `o = w_g * (-G_xz / G_y) + w_e * (E_xz / E_y)` per metre of height; a bush's capsule tip is `h * 0.85 * o` from its base; capped at `maxRun` 3.6 per metre.
- G = `K.sunDir` (live good sun). E = `w.v7.evilSun.dir` (live evil sun, `evilState` in `game/movers.js`).
- `w_g = smoothstep(0.02, 0.14, G.y)`. `w_e = ladder * evilState.curIntensity * smoothstep(0.04, 0.14, E.y)` when `evilState.active`, else 0. `curIntensity` and `active` are the evil sun's own window (f 0.24 to 0.96), pendulum intensity and trigger, exactly what `evilAt()` uses. `ladder` is the room ladder the sky uses for how present the counter-sun is: hidden 0, faint 0.2, smudge 0.45, full 1 (`def.rooms counterSunMode`; the hedges are in `act2_hedges` = smudge, so `w_e` tops out at 0.45 there).
- Grazing / down suns fade through the weights, and `G_y` / `E_y` are floored at 0.12 / 0.3 in the denominator, so nothing explodes.
- Drawn and drain use the same capsules: `hedge-consistency.mjs` compares the painted mask with `hit()` on a 0.25 m grid at 8 times of day: 0 drawn-not-drain, 0 drain-not-drawn outside the ~4% soft edge band (`tests-solver-perf/consistency.txt`). Weights and offsets by time: `weights.txt`.

**Resting shade is a plain pool.** The five oaks (stile, spine, intro, meadow, act3S) rest as a round soft pool (`pool: { r: 3.1 }`, new `buildHand2` lobe) with `lens` 0; the hedges rest as the baseline shade plus a tiny hidden palm. No finger lobes at rest anywhere (except `act3N`, a wall-kind static hand with no linger; left as is).

**Tendrils grow out of that shade only when Foto lingers close AND the bad sun is up.** `game/main.js` passes `evilUp = day && evilState.active && curIntensity > 0 && E.y > 0.04` (it used to be just "is day"). The stir / close / hold / retract machine and its timings are unchanged; a stir retracts if the bad sun leaves mid-grow. Five-finger hands come from a per-source `reach` pose (`game/fingers.js`: palm / finger params, root and ignore list worn while stirring / closing): the oaks reuse their old finger lengths, the hedges get an oak-style hand rooted under the bushes (own hedge box ignored) so five fingers read in the 6 m corridor.

**What is not literally Paul's physics.** The tendrils reach from a fixed root toward Foto (like an oak's); only the baseline pool follows `o`. The oak pools are static (not sun-driven). The evil term is 0.45 (smudge room), not 1.

**Gameplay / solver.** `tests-solver-perf/solver-*.txt`: L1 still solves at default, margin 10 and margin 25. Min meter along the found route: default 5 (base 10), margin 10 -> 13 (base 20), margin 25 -> 33 (base 25); end time f 0.541 / 0.544 / 0.544 (base 0.540 / 0.543 / 0.544). The oak pools shrink every oak's static shade footprint (old rest fingers were 3.4 to 15.6 m long; `introOak` / `act3S` were authored as long shadow walls and are now 3.1 m pools until they reach), which opens more ground. The hedge baseline and the 0005 drain move with the suns, so the solver sees time-varying shade there.

**Shots** (`art/worlds/preview/hedge-corridor/twosun/`): `1-resting-no-tendrils/` (oak + hedge at rest), `2-tendrils-close-and-bad-sun-up/` (f 0.60, evil sun up: oak and hedge tendrils; `states.txt`), `3-close-no-bad-sun/` (f 0.50, Foto close and still for 11 s while the evil sun is in its off phase: nothing grows; `states.txt`), `4-two-sun-shade-high|mobile/` (corridor / close / overhead at good-sun-only f 0.20 / 0.50 and evil-present f 0.30 / 0.90; `*-red` frames paint the shade red to show its direction), `5-drain/` (HUD proof from 0005). Perf (`tests-solver-perf/perf-on-vs-off.txt`): +1 draw call and +2,520 tris versus the no-base pass, same as 0004; the mask repaint is under 1 ms CPU. Tests on 0006: `orbit-sky` PASS, `movers` PASS, `l1-fingers` ALL PASS (one assertion changed: the static drawn == drain sampling treats the baseline shade `hedgeSunShade` as not a finger zone).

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

## 0007: smooth two-sun resting shadows for the oaks, hedge tongues, latched evil-sun gate (game fd8e1e9)

Follows Paul's Dec 3 6:31 PM review of 0005/0006. Apply 0001–0007 in order on 3b57ec3 with `git am`. The result is checked to be identical to fd8e1e9.

- **Oak resting shade (fixes 1 and 2).** Each hero oak (stile, spine, intro, meadow, act3S) and act3N rests as one smooth, soft capsule. It has no lobes, tips or pool. It starts at the trunk/origin and runs along the same two-sun offset `o` as the hedges (`twoSunOffset`, shared code), using each room's counter-sun ladder. Its size matches the old resting coverage at |o| = 1.5:
  - intro: r 3.5, run 11.7
  - act3S: r 3.0, run 15.6
  - act3N: r 2.5, run 8.1
  - stile/meadow: r 2.5, run 4.6
  - spine: r 2.6, run 4.9

  The run scales 0.5–1.5× with |o|, so the shade is longer at low sun and its direction follows `o`. One shader mesh draws it (+1 draw call, +6.6k tris on both tiers). The same capsule is the drain (`w.extraShade`, zoneId `oakSunShade`). Drawn == drain was checked at 8 times of day: 0 drawn-not-drain and 0 drain-not-drawn. The oak and act3N rest hands are now a small hidden palm; `reach` keeps the old palm and finger lengths.
- **Southwest claws (fix 4).** These were meadowOak's resting five-finger hand (trunk (12.8, 151), with two rocks and a log). In the yaw-π overhead shots it sits at the bottom left and its fingers point −x (screen right). It is now the smooth capsule: see `rest-corridor-top-*`.
- **Hedge tendrils (fix 3).** The reach is narrower (splay .42, fw .9, stirFw .6, curl .5). The closed pose is now five straight soft tongues from the shade under the bushes to Foto, replacing the wrap-around crescent claws.
- **Evil-sun gate (fix 5).** `evilUp` is latched: once the evil sun has been active today, tendrils may start, also during later pendulum dips (see `latch-f0.50-*`, where the evil sun is inactive). The latch resets at night, on a new day, or when the clock rewinds (restart).
- **Shots:** `preview/hedge-corridor/rest-shade-0007/`
  1. Resting shade, no tendrils.
  2. Close with the bad sun up, including the latch case.
  3. Close at the stile oak at f 0.20 before the bad sun has risen. The hand is forced armed, so only the evil-sun gate is holding it back, and it stays idle.
  4. Resting shade at f 0.20 vs 0.80.
  5. Logs.
- **Tests:** l1-fingers ALL PASS; orbit-sky PASS; movers PASS. Hedge consistency is 0/0 at all 8 times; the hedge finger drains at −21/s.

  | solver | default | margin 10 | margin 25 |
  |---|---|---|---|
  | base be0b476 | 10 | 20 | 25 |
  | 0006 | 5 | 13 | 33 |
  | 0007 | 10 | 20 | 33 |

  End f for 0007 is 0.543 / 0.541 / 0.546.

## 0008: hedge tendrils as soft lobes joined to the shade (game 41def35)

Follows Paul's Dec 3 6:51 PM review of 0007. Apply 0001–0008 in order on 3b57ec3 with `git am`; the result is checked to be identical to 41def35. Resting shade and the latch are unchanged.

- **Cause:** `stirPose` forced curl ≥ 0.55 and widened the splay, and the `tongues` branch existed only in `closePose`. The hedgeN reach root also sat north of the jump log (z 167), so the log truncated its fingers into thin streaks.
- **Hedge reach, stir and hold:** a new `lobePose()` serves both poses. It builds a broad palm under the hedge (2.4 × 2.0) and three fat round-ended lobes (the outer two 0.82× the middle, `full 3`, `rcap`). Splay is 0.5 and curl 0.2. Stir stops 0.9 m short of Foto; hold runs 0.9 m past him, so the drain is unchanged.
- **hedgeN root:** moved to z 165.2, so both hedges reach him.
- **Stile oak reach:** it now uses the same lobes (it showed a detached crescent hook at 7 s). The meadow, spine, intro and act3S oak reach are unchanged.
- **Shots:** `preview/hedge-corridor/rest-shade-0008/`
  1. Paired hedge-vs-oak.
  2. Hedge stir and hold timelines.
  3. Stile oak.
  4. Resting corridor at f0.20 and f0.60 with no tendrils.
  5. Test and solver logs.
- **Tests:** l1-fingers, orbit-sky and movers all PASS. The solver is unchanged from 0007: min meter 10 / 20 / 33 at default / margin 10 / margin 25. The hedge drains at −21/s, and the drawn-vs-drain check is 0/0 at all 8 times.
