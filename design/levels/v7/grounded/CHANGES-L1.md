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
