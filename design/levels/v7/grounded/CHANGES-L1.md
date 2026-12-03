# L1 First Light — changes for Coder (pull this file + L1.json)

Lab testing used a copy of the v7-terrain heightfield engine (`createTerrain` / `groundAt` bilinear + `normalAt`, not yet on `v7-engine` as of 20b0fb9). `maxSlopeDeg` is **20**. Jump edges are in `L1.nav.jumpEdges`. The lab solver grew an `e.kind === 'jump'` arc traverse as specified in CODER-L1.md.

## 2026-12-01 (America/New_York) — bank ease so the 20° clamp is walkable

**What:** Regenerated `terrain.heights` in `L1.json`. Spine path slopes are now all ≤ 20°.

**Why:** The first lab hookup found 21.8° lips on the brook north bank (z≈39), the sluice ditch banks (z≈189/191 at x=−7.5), and a 0.8 m cliff at the Bloom Knoll (z=246). Jump landings could not walk off those lips, so the nav graph dead-ended at the brook.

**Exact:**

| Feature | Old | New |
|---|---|---|
| Meadow Brook banks (`abs(x)≤10`) | 0.8 m over 2 m (21.8°) | 0.8 m over 3 m (~14.9°), z=33–36 and z=38–41. Bed still y=0.2 at z=36–38. West walk-out at x=−8..−5 kept (~14°, 4 m). |
| Sluice Ditch banks (`x=−12..−5`) | 0.8 m over 2 m (21.8°), walk-out only on the south-west | Both banks 0.8 m over 3 m (~14.9°), z=186–189 and z=191–194. Bed still y=2.2 at z=189–191. |
| Bloom Knoll | Instant +0.8 m at z=246, then +0.2 m to z=250 (21.8° lip) | Single 1.0 m smooth rise `ss(242, 250, z)` (~7°). East walk-up x=5..8 kept. |

`buildL1Terrain()` in CODER-L1.md matches this. Jump edge coordinates are unchanged.

## First harness (lab, stub = Coder terrain.js copy + L1.json heights)

Identical on **high, mobile, and low**. Start lamp Dawn Shrine (1.2 m). Rules after drainMul 1.5: shade/night 21, dapple 4.5, sun 30, wall 50, evil 40.

| Preset | careful (minM≥31) | lamp-to-lamp max | rush (no wait) | sprint-rush (speed 9) | naive | soft-locks (56 runs, 7 cps × 4 sw × 2 t) |
|---|---|---|---|---|---|---|
| high / mobile / low | pass, 50.1 s, minM **46** | **16.5 s** (careful31) | **pass, minM 42** (should fail) | **reaches, minM 18** (should go dark) | dies at p:0,128 after 14 s | **0**, worst 150 s |

- Peak moving-shade speed: **2.4 m/s** (meadow / act3 clouds, 24 m ping-pong / 20 s). Under 3.8 m/s.
- Telegraphs: **2.75 s** on all 5 clouds, 6 umbral walls, and the evil-sun sector.
- Careful plan used **0 waits** — same route as default-speed rush. Puzzles are not yet forcing a timing beat.
- Next: retune with Neon so rush and sprint-rush fail while careful minM stays ≥31. No further data change in this commit beyond the bank ease.

## Deltas against greybox f2d1115 (for Coder's v7-terrain 2436086)

Coder's grounded L1 at **2436086** implements f2d1115 plus Art's dawn-meadow dressing, events/audio hooks, and a local spineWall rush tune. It does **not** yet include the 82a81fb bank eases. `maxSlopeDeg` in that build is **22** (please set to **20** after applying the banks below). These are the design deltas to apply on top of f2d1115 / 2436086.

### 1. Bank ease (already in L1.json + CODER-L1.md `buildL1Terrain`, commit 82a81fb)

Apply the heightfield patch in the table above. Without it, brook north bank, sluice banks, and the Bloom Knoll lip are 21.8°. That is walkable only because 2436086 uses a 22° clamp; it will fail a 20° clamp.

### 2. SpineWall rush tune — already in 2436086, but it hits teaching, not the three puzzles

f2d1115: `spineWall` height **4**, segment `[3.6, 88]–[3.6, 130]`.
2436086: height **7.2**, segment `[3.6, 86]–[3.6, 134]`.

This is what currently makes rush fail. Leave it for now if you need rush to fail tonight; design intent is to move that pressure into the three puzzles and keep Acts 1 / early Act 2 teaching forgiving (no forced wait). A later note will say whether to revert this wall once the puzzle retune lands.

### 3. Puzzle retune (Inked Crossing, Bell in the Drift, Two Suns) — see Patch 2 below

## Baseline on Coder 2436086 (America/New_York, 11:51–11:53 PM) — no bank ease, no puzzle retune

Fresh lab copy of 2436086 only (no edits to Coder's branch). Identical on **high, mobile, and low**. No page errors.

| Preset | careful (minM≥31) | lamp-to-lamp | rush | sprint-rush | naive |
|---|---|---|---|---|---|
| high / mobile / low | pass, 63.8 s, minM **42**, **1 wait** at `g_-4_88` @ f=0.256 | **18.1 s** | **fails** | **fails** | dies at `g_0_128` after 14 s (f=0.17) |

- Start: Dawn Shrine, 1.2 m. Nav: 313 nodes, 5 jumps, 902 edges.
- The single careful wait is beside the raised spineWall (early Act 2 teaching), not in Inked Crossing / Bell in the Drift / Two Suns. The careful route visits `p2_wait`, `lee_sanctuary`, and Crestwatch but does not wait there; `meadow_wait` and `p1_wait` are unused.
- Soft-lock full audit not rerun on this snapshot (cheap baseline was solves only).

## Art dressing check (2436086)

- `game/assets/worlds/dressing.js` places kit with `cast: false`, `occlude: false` and keeps props out of the walkable corridor and lamp wards.
- Live `w.occ`: **5** gameplay wall boxes (cairnEave, spineWall, eastRidgeWall, leeMonolith, westEscarpment) + **25** cloud-puff occluders (5 clouds × 5 puffs). No dressing occluders on the path.
- Sight lines: Stile Lamp → First Bloom and Crestwatch → First Bloom, 2.4–4 m above ground along x=0, hit **0** wall occluders. Beacon is visible up the spine; spineWall sits at x=3.6 and does not block the north look.


## 2026-12-02 (America/New_York, ~5:15 AM) — Patch 2: puzzles force waits; spineWall softened; Playtester west-lane closed

Apply on top of f2d1115 / Coder 2436086 **and** Patch 1 (bank eases + `maxSlopeDeg` 20, commit eb5cb58). Lab: isolated copy of 2436086 at `v7lab-coder-l1` port 8843. Do **not** deepen `spineWall` again.

Teaching (Acts 1 / early Act 2, z<138) stays forgiving: no forced wait, `spineWall` height **4** at `[3.6, 88]–[3.6, 130]`. Rush and sprint-from-start fail because of the three puzzles.

### Old → new

| Id / field | Old (f2d1115 / 2436086) | New | Why |
|---|---|---|---|
| `spineWall` height / segments | 2436086: height **7.2**, `[3.6,86]–[3.6,134]` (f2d1115 was already 4 / 88–130) | height **4.0**, `[3.6,88]–[3.6,130]`; matching segBlocker `[3.6,87.2,3.6,130.8,1.3]` | Move fail out of teaching |
| `eastRidgeWall` height / segments | height 5.2, `[7.5,214]–[7.5,232]` | height **8.5**, `[7.5,212]–[7.5,244]`; segBlocker `[7.5,211.2,7.5,244.8,1.3]` | Close east walk-around in Two Suns |
| `hedgeS` box | x=-4.5, z=163, w=13, d=2.4 | x=**-7.5**, z=**167**, w=**9**, d=**12** (west half) | Span the passage; center lane over log2 |
| `hedgeN` box | x=4.5, z=171, w=13, d=2.4 | x=**7.5**, z=**167**, w=**9**, d=**12** (east half) | Span the passage |
| `driftHedgeW` box | w=2.4, d=10 | w=**3.2**, d=**11** | No Bell bypass |
| `act3UmbralS` box | x=-1.5, z=220, w=7, d=2.4 | x=**-5.5**, w=**17**, d=2.4 | Staggered west-biased cut |
| `act3UmbralN` box | x=2.5, z=238, w=9, d=2.4 | x=**5.5**, w=**17**, d=2.4 | Staggered east-biased cut |
| `driftCloud1` / `driftCloud2` | points z 206–178, period 22, phases 0 / 0.5, r 6.5 | points z **221–169**, period **26**, phase **0.385**, r **7.5** | Sync with front |
| **new** `driftCloudFront` | — | kind **wall**, cloud mech axis z, from 208, dir -1, speed 2.0, len 26, period 26, phase 10, rect `[-14.5,179.5,14.5,206.5]`, telegraph 2.75 | Bell timing front; wall kind so sprint cannot slip through |
| **new** `hedgeVeil` mover | — | keys period cycle, down at 0.248–0.680, target drainZone size `[6.4,1.4,12]`, rate 50, drag 0.5, telegraph 2.75 | Inked Crossing wait until Crossing mark f=0.31 |
| **new** `driftSunPatch` mover | — | static `[-2, 3.06, 184]`, light r 2.2, safe 0.85, color 0xffe69c | Cued rest for Bell |
| **new** `act3RidgeShade` | — | kind shade, box x=0, z=230.5, w=30, d=38, **windows `[[0, 0.52], [0.62, 1.0]]`**, telegraph 2.75 | Good-sun path only in 0.52–0.62; closes Playtester always-sunny west lane at 0.74 / 0.78 / 0.82 (evening sun throws cloud shadows east). Late arrivals in 0.70–0.90 wait for the next 0.52 window |
| `L1_EVIL_MOTION` `uo` | 0.35 | **0.25** | Earlier burn in the basin |
| evil sector `halfAngle` | 17 | **20** | Wider burn on the direct line |
| marks | Spine f=0.27, East Ridge f=0.44 | **Crossing f=0.31**, **East Ridge f=0.52** | Match veil drop and ridge-shade clear |
| `L1_WALKABLE_POLY` | x=±14 through Inked | pinched to **x=±8 at z 158–174** (`[14,154],[8,158],[8,174],[14,178]` and west mirror) | No side walk-around |
| `buildL1Terrain` hw pinch | hw=14 in Act 2-3 | if z 150–182: `hw = 14 - 5.5 * ss(150,158,z)*(1-ss(174,182,z))` | Match poly pinch |
| `buildL1Terrain` sluice east lip | bed edge at x=-5 was a 21.8° lip | ease x=-5..-2 over 3 m (z 186–194) | Keep ≤20° |
| `jumpLogs` oak 1 | `[-8,47]–[8,47]` | `[-10.6,47]–[10.6,47]`; blocker `[-11.1,47,11.1,47,1.05]` | Jump required, no walk around the log |
| **new** `spineStepA/B/C` | — | non-occluding treads height 0.2 / 0.4 / 0.2 at z=88.5 / 89.5 / 90.5, x=±8.4 | Rise and steps in the tutorial |
| intro + `def.triggers` | one long intro card; older tuts | Short intro: "Follow the morning sun north and kindle the First Bloom." Staged prompts lamp-by-lamp (`tut_move` … `tut_red_sun`), including Rest at Spinegate / Hedgewatch / Crestwatch as the cued solve. Shade telegraphed ahead (lead 2.75 on every preset). | Playtester tutorial notes; keep the run brisk |

Nav anchors to keep/add: `p1_wait`, `p2_wait` (-2, 184), `act3_e1` (4.2, 220), `lee_sanctuary` (0, 229), `act3_w1` (-4.2, 238), plus existing `rush_*` test nodes.

### Harness (2436086 lab, Patch 2 applied, high / mobile / low identical samples)

Identical light samples on **high, mobile, and low**. Soft-lock audit: **56 runs** (7 cps × 4 sw × 2 t), **0 soft-locks**, worst **190 s** on every preset.

| Preset | careful (minM≥31) | waits | lamp-to-lamp | rush | sprint-rush (speed 9) | teach no-wait (to Spinegate) | soft-locks |
|---|---|---|---|---|---|---|---|
| high / mobile / low | pass, **76.6 s**, minM **39**, legMax **13.7 s** | Inked `g_4_156` 6 s @ f=0.259–0.297; Bell `p2_wait` 10 s @ f=0.335–0.398; Two Suns `crestwatch_lamp` 8 s @ f=0.453–0.503 | 13.7 s | **fails** | **fails** | **PASS** minM 50 in 23.7 s | **0**, worst 190 s |

Puzzle legs (from each lamp at the careful arrival time): Inked, Bell, and Two Suns all **walk-no-wait FAIL** and **sprint-no-wait FAIL**; careful passes with the waits above.

Finale arrival-f sweep (start at Crestwatch, sw1 on, high):

| arrival f | no-wait | careful margin 31 |
|---|---|---|
| 0.48 | FAIL | pass, 11.7 s, minM 36 (leaves after the shade lifts) |
| 0.52 (window open) | PASS minM 55, 8.7 s | pass minM 63, 8.9 s, 0 waits |
| 0.55 (window open) | PASS minM 96, 8.7 s | pass minM 96, 8.7 s, 0 waits |
| 0.62, 0.70, 0.74, 0.78, 0.82, 0.86, 0.90 | **FAIL** | pass, wait at Crestwatch until next **f ≈ 0.50–0.52** (timing read; ~2–3 min including night) |

Playtester 0.74 / 0.78 / 0.82 west-lane hole is closed. Peak front 2.4 m/s, all telegraphs 2.75 s, maxSlopeDeg 20, drainMul 1.5, evil 40, slopes at brook 14.9°.

`L1.json` / `L1.md` / `CODER-L1.md` in this folder (and `/workspace/lumen-worlds-specs`) match this patch.


## 2026-12-02 (America/New_York, ~5:20 AM) — Patch 2 polish (prompts / signposts) + open item

Implementation-only. No puzzle-window or geometry retune.

### What changed

- Staged `def.triggers` (already lamp-by-lamp) tightened and signposted:
  - `tut_lamp`: hold E / Rest to wait (prepares the rest-at-lamp solve).
  - `tut_log2`: short Jump cue at the Inked Crossing log `(0, 167)` (marker).
  - `tut_drift`: points to the lit patch ahead, not only the Hedgewatch lamp.
  - **new** `tut_sunpatch` at `p2_wait` / `driftSunPatch` `(-2, 184)` with a diegetic marker: rest in this light until the front passes, then ring the bell.
  - `tut_red_sun`: marker at `lee_sanctuary` `(0, 229)`; text cues shelter behind the stone.
- `suns.evil.telegraph.lead = 2.75` (engine already defaulted to 2.75; now explicit in the data, all presets).

### Crestwatch evening wait (measured, high, margin 31, start at `crestwatch_lamp`, sw1 on)

`act3RidgeShade` windows stay `[[0, 0.52], [0.62, 1.0]]`. The next open after 0.62 is f≈0.50 of the next day (day 160 + night 40). Waiting at the lamp is safe. Seconds at Crestwatch:

| arrive f | wait at Crestwatch | total to goal | minM |
|---|---|---|---|
| 0.62 | **178 s** | 189.9 s | 51 |
| 0.66 | **170 s** | 184.1 s | 50 |
| 0.70 | **166 s** | 177.0 s | 37 |
| 0.74 | **160 s** | 170.6 s | 45 |
| 0.78 | **154 s** | 164.6 s | 52 |
| 0.82 | **146 s** | 157.8 s | 52 |
| 0.86 | **140 s** | 152.1 s | 50 |
| 0.90 | **134 s** | 145.0 s | 37 |

All of these are 134–178 s (well over 100 s). The start-to-goal careful path is unchanged (~8 s at Crestwatch, 76.6 s total).

### Open item — late-arrival Two Suns wait is tedious

A 100+ s lamp wait at the finale is safe but slow. Paul's rule: Neon does design thinking; do **not** redesign the windows without a Neon call. One Neon follow-up was tried at 5:19 AM ET (`agy --model=gemini-4-neon-high`, prompt in `lumen-design-notes/v7/grounded/neon-evening-wait-prompt.txt`) and returned **429 Individual quota reached, resets in ~140 h 28 m**. Left as an open item: consider a second short later window so arrivals in 0.62–0.90 wait tens of seconds, not 2–3 minutes, while keeping the 0.52–0.62 careful window and the evening west-lane closure. No window change in this commit.

Post-polish harness (high / mobile / low, 5:20–5:33 AM ET): identical to Patch 2 — careful **76.6 s**, minM **39**, 3 waits, rush fail, sprint fail, teach no-wait PASS, **56 runs, 0 soft-locks, worst 190 s**, ERRORS []. Telegraphs now list `evil` lead 2.75 as well.

## 2026-12-02 (America/New_York, ~7:13–8:00 AM) — Crestwatch late-arrival fix (executor design; Neon still 429)

Paul authorized design without Neon until quota resets. Level 1 only, applied in the 2436086 lab on top of `977afca`. Data-only; no new engine APIs.

### Reasoning

A second `act3RidgeShade` clear window is required so arrivals at `f = 0.62–0.90` do not wait 134–178 s for next-day `0.52`. Constraints:

- Keep the `0.52–0.62` careful window (start-to-goal still times the East Ridge mark).
- Do not reopen the Playtester always-sunny west apron (local `x ≈ -10` to `-5` at `f = 0.74 / 0.78 / 0.82`). That means the second clear cannot include those `f`.
- Every late arrival `f` must still need a timing read (no-wait fails).
- Wait at the finale should be tens of seconds, target ≤ 40 s.

Probe (natural Act 3 light with ridge shade forced off, `expAt` / `evalRate` / solver, `f = 0.50–0.96`):

- Evening sun already throws cloud shadows east. With ridge shade off, no-wait from Crestwatch **passes** at `0.62, 0.66, 0.70, 0.78, 0.82, 0.86, 0.90` (fails only at `0.74` and `0.94`). Cloud phase (`0–1` in steps of `0.05`) does not change those late no-wait results; it only moves minM in the `0.52` window. A cloud-phase-only fix cannot force a timing read after `0.84`.
- Therefore the second ridge clear must start after `0.82` (west lane stays shaded at the Playtester times) and early enough that a `0.62` arrival waits ≤ 40 s, **plus** a sun-direction-independent gate so leaving immediately at `0.86` / `0.90` (inside the late clear) still dies.
- A single late clear long enough to finish the ~8.7–10.3 s crossing and opening by `~0.87` necessarily contains `0.90`. A shade-window-only design cannot both serve `0.62` in ≤ 40 s and make `0.90` no-wait fail. A short full-width **wall** pulse (`kind: wall`, existing API, drain 50/s, telegraph 2.75 s) across the basin, plus a safe `leeSunPatch` (same pattern as `driftSunPatch`) so careful play can wait in the lee rather than through night, solves that. `act3WestShade` (always-on shade on `x ≈ -11` to `-5`) keeps the west apron dark even when the ridge is later clear (`act3_w1` at `x = -4.2` stays open).

Windows were tuned in-solver. Opening the ridge at `0.84` (not `0.86`) lets a `0.62` arrival walk to the lee patch and slip through just before the late gate, in **36.7 s**. The gate starts at `0.86` so a `0.82` no-wait cannot finish the 8.7 s crossing in the pre-gate gap.

### Old → new

| key | old (`977afca`) | new | why |
|---|---|---|---|
| `act3RidgeShade.windows` | `[[0, 0.52], [0.62, 1.0]]` (clear only `0.52–0.62`) | `[[0, 0.52], [0.62, 0.84]]` (clear `0.52–0.62` and after `0.84`) | Second evening gap so late arrivals are not stuck until next-day `0.52`. `0.74 / 0.78 / 0.82` stay in shade. |
| **new** `act3LateGate` | — | kind wall, same box as the ridge shade, windows `[[0.86, 0.925]]`, telegraph 2.75 | Timing read inside the late gap. No-wait at `0.62–0.90` fails; careful waits at Crestwatch or `lee_sanctuary` and still finishes before night. |
| **new** `act3WestShade` | — | kind shade, box `x=-8, z=230.5, w=6, d=38`, always on, telegraph 2.75 | Closes the sun-side west apron (`x ≈ -10` to `-5`) even when the ridge is clear. |
| **new** `leeSunPatch` | — | static safe light `r:2.4, value:0.85` at `(0, 3.56, 229)` | Safe mid-path rest in the lee of `leeMonolith` (evening lee is otherwise drain 21/s). Same mover API as `driftSunPatch`. |
| `act3Cloud` phase | `0.25` | unchanged | Phase sweep could not replace the late gate. |

### Arrival-f sweep (high, margin 31, start at `crestwatch_lamp`, sw1 on, m0=100)

| arrive f | old wait (to next-day 0.52) | new careful (total / waits) | minM | no-wait |
|---|---|---|---|---|
| 0.52 (open) | 0 s | 8.9 s, no wait | 63 | PASS minM 55, 8.7 s |
| 0.55 (open) | 0 s | 8.7 s, no wait | 96 | PASS minM 96, 8.7 s |
| 0.62 | **178 s** | **36.7 s**, lee_sanctuary 28 s | 41 | FAIL |
| 0.66 | 170 s | 30.3 s, crest 8 s + lee 12 s | 41 | FAIL |
| 0.70 | 166 s | 24.6 s, crest 2 s + lee 12 s | 49 | FAIL |
| 0.74 | 160 s | 18.1 s, lee 2+6 s | 64 | FAIL |
| 0.78 | 154 s | 27.4 s, crest 6 s + lee 10 s | 52 | FAIL |
| 0.82 | 146 s | 21.0 s, lee 10 s | 77 | FAIL |
| 0.86 | 140 s | 18.4 s, g_4_212 8 s | 72 | FAIL |
| 0.90 | **134 s** | **11.7 s** | 52 | FAIL |

All late waits are 11.7–36.7 s (≤ 40). West-lane samples at `0.74 / 0.78 / 0.82` stay drain 21 (ridge + west shade); at `0.86–0.925` they are drain 50 (late gate) or 21 (west shade) after the gate. The `0.52–0.62` window is unchanged.

### Harness (high / mobile / low, identical; same light samples)

- careful **74.6 s**, minM **39**, legMax **13.7 s**, 3 waits: Inked `g_4_156` 6 s @ f=0.259; Bell `p2_wait` 10 s @ f=0.335; Two Suns `lee_sanctuary` 4 s @ f=0.489 (still a timing read; walk/sprint no-wait from Crestwatch FAIL, careful pass minM 61).
- rush FAIL; sprint-rush FAIL.
- teach no-wait to Spinegate PASS minM 50 in 23.6 s.
- All three puzzle legs: walk no-wait FAIL, sprint no-wait FAIL, careful pass.
- Audit 56 runs (7 cps × 4 sw × 2 t), **0 soft-locks**, worst **188 s**. ERRORS [].
- peakFront **2.4**; all telegraphs **2.75** (including `act3LateGate`, `act3WestShade`, evil); drainMul **1.5**; evil **40**; maxSlopeDeg **20**.

The 5:20 AM open item is closed.

## 2026-12-02 (America/New_York, ~3:40 PM) — v7.1 playtester fixes + L1 orbit (Dawn Hearth and the Western Gaze)

Worked in an isolated lab copy of Coder's v7.1 build **0227eed** (port 8845). No edits to Coder branches or `/workspace/shade-game`. Neon still rate-limited; design reasoning is the executor's, per Paul's 7:13 AM ET rule. Level 1 only. Act 3 shade / late-gate / west-shade windows are **unchanged**.

Playtester report: `REPORT_v7.1-0227eed.md` on `playtest@df483e4`.

### A. Spawn camera collapse (top priority) — data fix + engine note

**Diagnosis:** `startLamp.offset [0, 1.2]` placed Foto 1.2 m due north of Dawn Shrine, exactly on the default camera axis (`camYaw = Math.PI`, camera south of Foto, `camDist` 7). The shrine sat on the look ray.

- Live camera ray-tests `colBoxes` only (skips `thin` / `noCam`), not `colCyls`, so it stays at 7 m and can sit inside or behind the shrine mesh. Foto is hidden after spawn / respawn.
- `?capture` also runs `captureCamDist`, which ray-tests every `colCyl` (shrine `r = 0.85` → ≈ 1.64 m; post `r = 0.18` → ≈ 1.94 m) and mesh-raycasts `Lamp_Shrine` / `Lamp_Post`.

**Data fix:** `offset [1.4, 0.4]` — Foto east and slightly north of the shrine, still in the ring, facing up the valley (startCheck dist 1.456 ≤ 1.5 m). Lab: `camDist` want 7, `camToFoto` 7.00, `camToShrine` 7.20. The Dawn Shrine spawn collapse is fixed in data.

**Engine note for Coder (remaining):** ignore lamp and shrine colliders (`colCyl` on `Lamp_Post` r=0.18 and `Lamp_Shrine` r=0.85, plus those art meshes) in **both** the live box ray and `captureCamDist`. Extend the existing box `noCam` flag. Do not ignore gameplay walls. Crestwatch and every other x=0 post can still pull a capture camera to ~1.94 m, and the live camera can clip through the post mesh. Full text in `ORBIT-L1.md` Coder note A and `CODER-L1.md` item 6.

### 1. Water was wadable — jump not enforced

Deeper banks alone cannot block a 0.8 m dip under a 20° clamp; `stepHeight` 0.5 also auto-steps a 0.5 m lip. Fix: existing `K.colBox` water volumes, tops ~0.65 m above the banks (above stepHeight, under a 0.8 m log jump), `occlude: false`, `noCam: true`, `surface: 'stone'`. Do **not** also add meshed `def.walls` (collision would double and a blockout slab would appear). Missed jump lands on/at the volume and can jump or walk out (sluice east lip still eases out). Banks stay ≤ 20° / 0.5 m lips.

Lab: brook no-jump at x=0, ±6 never reached z=41 (stuck ~z=35.5); brook jump crossed in 1.4 s; missed jump recovered north in 0.5 s. Ditch jump crossed in 1.07 s; missed jump recovered north in 0.5 s.

### 2. Ridge prompt vs basin opening

The windows were not wrong. `leeSunPatch` lets a Crestwatch departure at f≈0.47 survive the last seconds of ridge shade (officially off at 0.52). Fix (preferred): move the East Ridge mark to **0.47** and rewrite the Ridge prompt so it is diegetic and matches the real opening. Windows were not retuned.

### 3. “Hold Rest in this light” does nothing at the drift sun patch

Not a broken touch binding. `scanSpotStaysSun` ignores `W.v7.lightInfoAt` / `safe: true` lights; `nextGoGap()` is sundial “go” events, not the drift front; `waiting && !lampNear` clears off-lamp waits unless `sunSkip` is set.

**Data fix:** Safe Light copy is now “Stay in this light until the front passes, then go ring the bell.”

**Engine note for Coder:** include `lightInfoAt` / `safe: true` lights in `scanSpotStaysSun` (value > 0.62), and do not cancel a safe-patch wait with `waiting && !lampNear`. Full text in `ORBIT-L1.md` Coder note B and `CODER-L1.md` item 7.

### B. L1 orbit — Dawn Hearth and the Western Gaze

See `ORBIT-L1.md`. The good sun is a regular gold disc on the built-in east → high-south noon → west arc (`suns.good.motion` stays null on L1 so today's charge and cloud shadows do not move). The counter-sun is a dark-purple inverse light (`0xb828ff`) that casts darkness, parked at elevation 20°, azimuth pendulum 180° ± 34°, period 20 s ping-pong, intensity 0 until u=0.25 of each leg, window `[0.24, 0.96]`. Hidden in Act 1, smudge from `b3_quiet_rise`, fully readable with the good sun in the Two Suns finale. Today's windows already are the puzzle shutters for this pattern; they were not retuned.

`TEMPLATE.md` now has a standing rule: every level has a unique three-body orbit that drives its puzzles.

### Old → new

| key | old (`ee5b991`) | new | why |
|---|---|---|---|
| `startLamp.offset` / spawn | `[0, 1.2]`, spawn `(0, 1.0, 11.2)` | `[1.4, 0.4]`, spawn `(1.4, 1.0, 10.4)`, face 0 | Off the shrine camera axis; still in the ring (dist 1.456 ≤ 1.5 m) |
| **new** `colBoxes` `brookWater` | — (bed was wadable) | `K.colBox` at `(0, 0.2, 37)`, `w:20, h:1.45, d:2.2`, `occlude:false`, `noCam:true` | Jump required at the brook; fair missed-jump recovery |
| **new** `colBoxes` `sluiceWater` | — (ditch was wadable) | `K.colBox` at `(-8.5, 2.2, 190)`, `w:7, h:1.45, d:2.2`, same flags | Jump required at the sluice |
| East Ridge `marks[].f` | `0.52` | `0.47` | Mark matches the first real opening (`leeSunPatch`) |
| `tut_two_suns` | “The ridge shades the basin until the East Ridge mark. Rest here until then.” | “Rest here until the East Ridge mark, then take the lee of the standing stone.” | Diegetic; agrees with 0.47 |
| `tut_sunpatch` | Desktop “Rest in this light…”; touch “Hold Rest in this light…” | “Stay in this light until the front passes, then go ring the bell.” | Rest does not work off-lamp today |
| `tut_red_sun` | Title “Red Sun”; “The red sun burns in the open…” | Title “Violet Sun”; “The violet sun drinks the open ground. Shelter behind the stone, then go.” | Matches the inverse-light look |
| `act3RidgeShade` / `act3LateGate` / `act3WestShade` / evil motion | late-arrival values | **unchanged** | Orbit explains the windows; does not retune them |
| `ORBIT-L1.md` | — | new | Coder / Art / Sound orbit brief |
| `TEMPLATE.md` item 11 | — | three-body orbit standing rule | Every later level needs its own pattern |

### Harness (high / mobile / low, identical; same light samples)

Lab: `http://127.0.0.1:8845/game/`, build 0227eed + the data fixes above. Start `[21001.4, 1, 10.4, 0]`, Dawn Shrine dist 1.5 m, 293 nodes, 5 jumps, maxSlopeDeg 20.

- careful **74.6 s**, minM **39**, legMax **13.8 s**, 4 waits: Inked `g_-8_152` 4 s @ f=0.258 + `g_-8_156` 2 s @ f=0.287 (6 s total, same beat as the earlier 6 s Inked wait); Bell `p2_wait` 10 s @ f=0.335; Two Suns `lee_sanctuary` 4 s @ f=0.489 (still a timing read; walk/sprint no-wait from Crestwatch FAIL, careful pass minM 61).
- rush FAIL; sprint-rush FAIL.
- teach no-wait to Spinegate: margin 31 PASS minM **50**; alive in **23.7 s**.
- All three puzzle legs: walk no-wait FAIL, sprint no-wait FAIL, careful pass (Inked minM 85 wait 6.0 s; Bell minM 39 wait 10.0 s; Two Suns minM 61 wait 4.0 s).
- Audit 56 runs (7 cps × 4 sw × 2 t), **0 soft-locks**, worst **188 s**. ERRORS [].
- peakFront **2.4**; all telegraphs **2.75** (including `act3LateGate`, `act3WestShade`, evil); drainMul **1.5**; evil **40**; maxSlopeDeg **20**.

Windows held. No retune.

### What Coder, Art, and Sound need to do

- **Coder:** Pull `L1.json`, `CODER-L1.md`, `ORBIT-L1.md`, and this file. Apply the data table (offset, colBoxes, mark, prompts). Wire `def.colBoxes` with `K.colBox` only. Leave `suns.good.motion` null on L1; leave evil motion and Act 3 windows as they are. Then the two engine notes: (A) camera ignores lamp/shrine cyls and meshes; (B) Rest works on `safe: true` light patches. Optional: `suns.evil.look = { kind: 'inverse', bloom: false }` so the directional is not a second key light and the disc is not additive. Later levels set their own `suns.*.motion`.
- **Art:** Good sun = regular gold disc. Counter-sun = dark-purple inverse disc, no bloom, subtractive rim, not a second key. Model list, tri budgets, and collision notes (clouds, trees, gates, fences, logs, hedges, lamps) are in `ORBIT-L1.md`. Kit, ground-snapped, decorative `cast: false`, `occlude: false`.
- **Sound:** Orbit-phase cues in `ORBIT-L1.md` (smudge rise already specified; quiet Act 2 intensity flips; clearer Act 3 gaze pulse and west drain bed; East Ridge sundial tick). No voiceline, nothing informational only below 150 Hz.


## 2026-12-02 (America/New_York, ~4:20 PM) — orbit follow-up (visible from the start; period wording; inverse default; post-win park)

Answers to Coder's `l1-orbit` @7714cb6 (`docs/ORBITS.md`, `game/orbits.js`), terms matched to that engine. Motion keys, drain `window [0.24, 0.96]`, and Act 3 shutters are unchanged, so light samples must stay the same.

### Old → new

| key | old (`de6e298`) | new | why |
|---|---|---|---|
| `rooms.act1_meadow.counterSunMode` / `b1_dawn` | `'hidden'` | `'faint'` | Counter-sun visible from the start: a faint, small violet disc low west, visual only, gameplay intensity 0, drawn even outside the drain window |
| `b6_relight_resolve` | `keepCounterSunHorizon: true` only | also `counterSunMode: 'faint'` | After the win it parks low west, faint and non-draining (even inside the window) |
| `suns.evil.look` | optional `look: { kind: 'inverse' }` to opt in | **omitted**; inverse is the drain default | Old additive look is opt-out: `look: { kind: 'legacy' }` |
| Period wording in `ORBIT-L1.md` | “20 s per leg (40 s round trip)”, “5 s” rest (`uo = 0.25`) | Canonical tested keys: `period: 20` ping-pong is the **full** round trip; ~10 s per leg including a ~2.4 s rest (`u < 0.24`) | Description only; keys unchanged |
| `TEMPLATE.md` | item 11 (unique orbit) | items 12–13: inverse default; post-win park | Standing rules for every later level |

`faint` is a new ladder step (below `smudge` ×0.45, about ×0.2 and a smaller disc). Coder must draw it outside `window` with gameplay intensity 0; today's `hidden` = not drawn, and `antiSun.k` = 0 outside the window, would hide Act 1.

Harness re-check on high / mobile / low after the L1.json visibility fields: **identical** to `de6e298` (careful 74.6 s, minM 39, legMax 13.8 s, rush/sprint fail, audit 56 runs 0 soft-locks worst 188 s). Light samples unchanged and the same on every preset.


## 2026-12-02 (America/New_York, ~6:10 PM) — playtester v7.1.1 follow-ups (sluice, East Ridge ticks, water language) and orbit-ramp direction

Source: `playtest/REPORT_v7.1.1-1d08c03.md` (fixes 4, 6, 7; B11, B14). Lab: `git archive 1d08c03` plus this data. Orbit keys, windows and Act 3 shutters are unchanged.

### Old → new

| key | old | new | why |
|---|---|---|---|
| `terrain` ditch rows (z 186–194) | bed and banks only at `x -12..-5`, east lip eased `x -5..-2` | banks and bed across the whole lane (`|x| ≤ 18`); lip easing removed | You could walk round the ditch (x −3..−7.5, x ≤ −12.5, x ≥ −4). 46 height vertices change; corridor max slope 14.9° (was 21.8° at x −14) |
| `colBoxes.sluiceWater` | `x −8.5, w 7` | `x 0, w 29` (x −14.5..14.5) | Closes the lane. Walking probe: blocked at z 188.54 for every x from −14 to 14 |
| `colBoxes.*` flags | none | `water: true, gap: true` on both | Engine hints (see below); ignored by v7.1.1, so safe to ship early |
| nav ditch blocker | `(-12.5,190)→(-4.5,190)` | `(-15,190)→(15,190)` | Solver now matches the closed lane; the jump edge (−7.5,188)→(−7.5,192) is unchanged |
| terrain `surfaces` ditch stone rect | `[-12,188.5,-5,191.5]` | `[-14.5,188.5,14.5,191.5]` | Footsteps over the full width |
| `marks` | Crossing 0.31, East Ridge 0.47 | + violet `0.49` (lee), green `0.52` (go), both `label: ''` | Playtester fix 6. Empty labels: any label near East Ridge overprints it on the 120 px dial. East Ridge label unchanged |
| `tut_jump` copy | “Space to jump. Clear the brook and the log.” | “Too deep to wade. Space to jump the brook, then the log.” (touch matches) | Fix 4 |
| `tut_two_suns` (6.5 s) | “…until the East Ridge mark, then take the lee of the standing stone.” | “…until the East Ridge mark, take the lee of the standing stone, then go on the green tick.” | Consistent with the ticks |
| `tut_red_sun` | “…Shelter behind the stone, then go.” | “…Shelter behind the stone, then go on the green tick.” | Same |
| new `tut_ditch` | — | box `(0, 187.4) 29×1.6`, “Too deep to wade. Jump the ditch, then ring the bell.” | Ditch wall is now explained |
| new `tut_lee` | — | circle `(0, 229) r 3.5`, “Safe here. Wait for the green tick on the dial, then go.” | Marks the lee stop in words |
| new `waterEdges` (spec only) | — | foam bands, deep water colour, edge stones, reeds for brook and ditch | Fix 4 / Art |
| `TEMPLATE.md` | items 1–13 | + item 14: orbit complexity ramps level by level | Paul's 5:22 PM direction |

### Decisions

- **(a) Sluice:** closed by widening the ditch to the lane edge, not a wall, so the water language is the same as the brook.
- **(b) East Ridge:** probe (real drain, straight walk from Crestwatch, x 0): departing at f 0.46 dies, 0.47–0.49 dies at z ≈ 238, 0.50 survives at light 0, 0.51 min 11, 0.52 min 15, 0.53 min 24. Stop at the lee at z 229 from 0.47 and leave at f 0.50 or 0.51 dies, 0.515 survives at light 0, **0.52 survives with min light 23**, 0.53 min 23. Solver: lee wait 4 s from f 0.489 gives departure ≈ 0.514, so the green tick sits at 0.52. The violet tick at 0.49 is where careful play arrives (0.489).
- **(c) Hop-spam: not intended, but not fixable in data.** The water box top is hop-reachable (ground + 1.9 m) and standable; a `lip` box (never standable) needs the player 0.65 m above the bank for 2.9 m of flight, a take-off window under 0.3 s. Lowering or raising the box either leaves the exploit or breaks the real jump. Engine request: `gap: true` (non-standable, blocks grounded movement only, push-out on a short landing). Full spec in `CODER-L1.md`, “Water volumes”. Until it ships, the hop-spam is the same soft gate as before (retry-friendly; a jump is still needed to leave the dip).
- **(d) “Too deep” language:** copy now says it; `waterEdges` plus `ART-L1.md` specify the foam band, deeper colour, stones, reeds; Coder and Sound get the splash and hint.

### Harness (lab 1d08c03 + this data; high / mobile / low identical)

- careful31: **74.6 s, minM 39, legMax 13.7 s, 3 waits** (was 13.8 s, 4 waits; the lane now forces the jump at the same node, route cost identical). margin25: 74.7 s, minM 39. default 69.1 s, minM 6.
- rush FAIL, sprint-rush FAIL. All three puzzle legs: walk no-wait FAIL, sprint no-wait FAIL, careful pass (Inked minM 85 wait 6.0 s; Bell minM 39 wait 10.0 s; Two Suns minM 61 wait 4.0 s). NAIVE goes dark at g_0_128 after 14 s.
- Audit **56 runs (7 cps × 4 sw × 2 t), 0 soft-locks, worst 188 s**. ERRORS [].
- Lamp-to-lamp ≤ 35 s (legMax 13.7 s). peakFront 2.4; every telegraph 2.75; drainMul 1.5; evil 40; maxSlopeDeg 20.
- Movement probes on the lab (real engine, walking speed unless noted): walk into the ditch blocked at z 188.54 for x ∈ {−14, −12.5, −11, −8.5, −7.5, −6, −4, −3, 0, 6, 12, 14}; single jump from the bank crosses with take-off z 186.0–188.5 (any x), sprint from z 184; too-early (≤185) or too-late (≥189) jumps land back on the bank. Hop-spam still crosses both gates (13 hops, every x): open engine item (c).

### What Coder, Art, and Sound need to do

- **Coder:** apply `L1.json` (terrain heights, `sluiceWater`, marks, triggers) and `CODER-L1.md` (generator and nav blocker). Add `gap: true` (and optional `water: true` feedback) to `K.colBox` per the new section. Optional: per-mark `labelR` on the dial.
- **Art:** `ART-L1.md` “Water”: ditch ribbon at lane width, deeper water colour, foam bands, edge stones, reeds.
- **Sound:** water contact splash; East Ridge tick unchanged (label); optional soft tick on the green mark.


## 2026-12-02 (America/New_York, ~8:05 PM) — playtester v7.1.2 follow-up (`driftHedgeW` honest footprint)

Source: `playtest/REPORT_v7.1.2-7a0f4bd.md` (fun fix 1, bugs N1 / N2). Art's water pass (art@3599137 patch 0005) is unchanged. Orbit keys, windows and Act 3 shutters are unchanged.

### Decision

Do **not** paint the old 11 m box over the ditch (option A). That would keep the jump at x −3 lethal, fight Coder's `keepPlateauRuns` (which already refuses to draw ink over water and bank slopes), and put a dark veil on Art's new water. Instead **shrink and move the zone** (option B) onto the south-bank plateau, west of the sun patch, entirely south of the jump, and draw it as the same purple umbral veil as `hedgeS` / `hedgeN`. The drift puzzle stays: rest in the lit patch, loop the visible hedge, hop the ditch, ring the bell. Every jump x, including −3, is now survivable.

### Old → new

| key | old (729c9c4 / live 7a0f4bd) | new | why |
|---|---|---|---|
| `zones.driftHedgeW` | box `x -3.5, z 191, w 3.2, d 11.0` (lethal x −5.1..−1.9, z 185.5..196.5) | box `x -8.0, z 180.5, w 6.0, d 5.0` (lethal x −11..−5, z 178..183) | The old box crossed the full-lane ditch. Only the north-bank leftover was drawn (3.2 × ~3.4 m black slab by the bell, z ≈ 193–196); the south bank and bed killed at 50 / s with nothing on screen, including a ditch jump at x −3. The new box sits on flat y = 3.0 ground, so the whole footprint is drawn. 0.5 m gap to sprint take-off (z 183.5); east face 0.8 m west of `driftSunPatch` and 5 m west of Hedgewatch (just outside the 4.5 m ward). |
| nav ditch-area walk blocker | none for this hedge | segment `[-11, 180.5, -5, 180.5, 2.5]` | Solver loops the hedge instead of walking through it. |

### Probe (lab 7a0f4bd + this data, `__game.v7.zoneAt`)

- Old death spots are clean: (−3, 188.5) and the whole former strip x −5.1..−1.9, z 185.5..196.5 have no static wall (only the moving, visible `driftCloudFront` when it is over that z).
- New hedge is lethal on its box (stand at (−8, 180.5): 50 / s drain) and not on the patch, the lamp ward, or the take-off.
- Ditch jumps at x ∈ {−14, −12.5, −11, −8.5, −7.5, −6, −5, −4, −3, −2, 0, 3, 6, 10, 13}, walk take-off z 186, all land on the north bank (z 196.35), 0 deaths, including with wall rate 50 at x −3 and −7.5.
- Full zone audit is in `CODER-L1.md` (v7.1.3). The only shade/wall that overlaps the jump corridor is `driftCloudFront`, and only while the visible front is there (the wait-for-the-front beat).

### Harness (high / mobile / low **identical**)

- careful31: **74.8 s, minM 46, legMax 13.7 s, 4 waits** (was 74.6 s, minM 39, 3 waits). margin25: 74.8 s, minM 31. default 68.8 s, minM 11.
- rush FAIL, sprint-rush FAIL (full-level).
- Puzzle legs: Bell walk/sprint no-wait FAIL, careful pass minM 53. Two Suns walk no-wait FAIL; careful pass minM 64 (waits at Crestwatch and the lee). Isolated Two Suns sprint-no-wait from the earlier crestwatch arrival (f 0.43) now survives at minM 11 — the full-level sprint-rush still fails. Inked Crossing sub-check reports `missing: spinegate_lamp` on this route (the solver took the west spine and did not stop at Spinegate; the lamp is still there for the player).
- Audit **56 runs (7 cps × 4 sw × 2 t), 0 soft-locks, worst 188 s**. ERRORS [].
- Lamp-to-lamp ≤ 35 s (legMax 13.7 s). peakFront 2.4; every telegraph 2.75.

### What Coder, Art, and Playtester need to do

- **Coder:** Pull `L1.json` and `CODER-L1.md`. Apply the new `driftHedgeW` box and the nav blocker segment. No new engine hook. The north-bank slab should disappear once the data is in, because `keepPlateauRuns` will emit the new plateau rect and nothing by the bell. Optional: fail or warn a load when `keepPlateauRuns` clips a static wall, so a later terrain cut cannot hide a lethal again.
- **Art:** `ART-L1.md` “Drift hedge (v7.1.3)”: draw the new 6 × 5 m box as the same purple umbral veil as `hedgeS` / `hedgeN`; remove any leftover black slab by the bell. Water pass 0005 is unchanged.
- **Playtester:** Re-test N1 / N2 / B10. Walking or jumping at x −3 should no longer die on the south bank or in the ditch. The black rectangle by the bell should be gone. The new purple hedge should be west of Hedgewatch / the sun patch, fully visible, loop-able, and the only static lethal in that approach. Ditch jumps at every x should survive once the cloud front has passed.



## 2026-12-02 (America/New_York, ~11 PM) — playtester v7.1.3 (985947c): N6 / N7 / N9 (+ N8 check)

Source: `playtest/REPORT_v7.1.3-985947c.md`. Hedge fix 5a5fa01 checks out (drawn = lethal, x −3 safe). Water, orbit keys and Act 1–2 timings are unchanged.

### Decisions

- **N6 (skip held past the window): data.** The skip stops 3 s before the nearest skip mark (`nextGoGap`: `go / safe / skip` flag or a label matching `go|lee|crossing|window|gate|porch|dawn|clear|open|safe|noon`). From the patch the only mark ahead was `Lee 0.49`, so it stopped at 0.473. Added a skip mark `Clear` at **0.41** → the skip now stops at **0.393** (patch and Hedgewatch). No engine note needed. All skip marks now carry an explicit `go` flag; East Ridge is `go: false`.
- **N7 (thin touch window): front retimed.** `driftCloudFront` `len 26 → 16`, `period 26 → 32`, `phase 10 → 22`, speed unchanged at 2.0. The head still hits the patch at 0.334 (rush still dies), the tail clears the ditch ~4 s earlier, the next head arrives ~6 s later. Plus the `Clear` tick on the dial and a new `tut_drift` line that names it.
- **N9 (optional East Ridge sprint): intended to be required, now is.** New `act3RidgeGate` (wall, box x 0, z 241, w 24, d 9, window `[0, 0.52]`) is an ink veil across the knoll approach that dissolves at the green `Go` tick. I rejected raising `drainMul` (already at the 1.5 cap) and changing the ridge shade rate (shade has no per-zone rate in the engine; making it a wall would turn the whole basin into a black slab). Careful and touch play are unaffected (they leave the lee at ≥ 0.5125). The expert sprint at f 0.42–0.43 also dies now; nobody needs it.
- **N8 (flat black slab): not integrated yet, not a data issue.** art@7f91693 (patch 0006) lives on `origin/art`. Coder integrated it as `ab3690a` on `origin/l1-orbit-v711`. The playtested build `985947c` / main `31227c3` does not contain it (`git branch --contains 985947c` = main, l1-orbit-v711, polish-v713; `7f91693` = art only). The slab should be gone on `l1-orbit-v711 ab3690a`; re-test there or after it is merged to main.

### Old → new

| key | v7.1.3 | v7.1.4 |
|---|---|---|
| `marks` | Crossing 0.31, East Ridge 0.47, `Lee` 0.49 (empty label in the spec, `Lee` + `labelR 24` in Coder's bundle), `Go` 0.52 (same, `labelR 15`) | adds **Clear 0.41** (`#ffd98a`, `go: true`); `go` flags on all; Lee / Go labels and `labelR` now in the spec |
| `zones.driftCloudFront.mech` | len 26, period 26, phase 10 | **len 16, period 32, phase 22** |
| `zones.act3RidgeGate` | — | **new**: wall, box (0, 241, 24 × 9), windows `[[0, 0.52]]`, telegraph 2.75 |
| `triggers.tut_drift` | "…Rest in the lit patch ahead, then follow behind it to ring the bell." | "…Rest in the lit patch until the Clear mark on the dial, then jump the ditch and ring the bell." |
| `triggers.tut_lee` | "Safe here. Wait for the green tick on the dial, then go." | "Safe here. The ink ahead lifts on the green tick on the dial. Wait for it, then go." |

### Numbers (lab 985947c + this data; real-physics probes, `v714/`)

- **Skip stop f:** patch 0.3933 / 0.3935 / 0.3937 (was 0.4735 / 0.4738 / 0.4733); Hedgewatch Lamp 0.3927 (was 0.4729).
- **Bell window, walking from the patch (game s; day = 160 s, 0.01 f = 1.6 s):** survives 9.6 → **19.6**; min light ≥ 31: 6.4 → **16.4**; ≥ 60: 1.6 → **12.0**; untouched 0 → **6.4**. Slow (72 % duty) walk: survives 5.6 → **15.6**; ≥ 31 2.4 → **12.0**; ≥ 60 0 → **9.2**; untouched **4.4**. Skip stop 0.393 → min light 87–91. Playtester's scripted touch: leaving at 0.385 → 81; +2 s → 100; +4 s → 100.
- **East Ridge (from Crestwatch):** sprint wins 0.42–0.43 (min 7–12) and 0.47–0.49 (3–30) before; **none below f 0.50 now** (0.50: min 12, 0.505: 58). Walk from 0.49 min 39 both versions. Solver Two Suns sprint-no-wait from the real arrival (f 0.417): PASS minM 11 → **FAIL**.
- **Harness, high / mobile / low identical:** careful31 74.6 s, minM **49**, legMax 13.7 s, 4 waits (was 74.8 s, 46); margin25 minM 33; default minM 15; **rush FAIL, sprint-rush FAIL**; Bell and Two Suns walk and sprint no-wait FAIL; audit **56 runs, 0 soft-locks**, worst 188 s; telegraphs 2.75; peakFront 2.4. Waits: g_4_156 6 s @ 0.259, p2_wait 6 s @ 0.335, Crestwatch 8 s @ 0.417, lee 4 s @ 0.49.

### What Coder, Art, Sound and Playtester need to do

- **Coder:** `CODER-L1.md` “v7.1.4”. Data only: marks, front mech, new zone, two trigger lines. Remember `levels-v7.js` hand-copies `zones` and `movers`.
- **Art:** `ART-L1.md` “v7.1.4”: front is a 16 m band now; new ridge gate veil; confirm the hedge slab is gone on `l1-orbit-v711`.
- **Sound:** `SOUND-L1.md` “v7.1.4”: no new cues required; optional soft tick on `Clear`.
- **Playtester:** re-run N6 / N7 / N9 on a build with this data (and ab3690a for N8).
