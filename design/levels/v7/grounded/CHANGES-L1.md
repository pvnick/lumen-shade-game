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
