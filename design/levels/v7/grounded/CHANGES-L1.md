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

### 3. Puzzle retune (Inked Crossing, Bell in the Drift, Two Suns) — pending

Not in this file yet. Neon is specifying exact zone/cloud/evil-sector/bounds changes so each puzzle forces ≥1 careful wait, with no walk-around. Will append as a numbered old→new list.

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
