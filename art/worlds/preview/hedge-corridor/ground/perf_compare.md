# Hedge corridor ground perf

Before = flowering hedges with green umbral slab (art ee952c5 / patches 0001+0002).
After = same bushes and flowers, hedge-zone umbral fill recoloured to tan (0003).

Measured with G.info() after 2 frames, SwiftShader, 1024x576, same cameras as the flowers pass.

| view | tier | calls before | calls after | tris before | tris after | Δ calls | Δ tris |
|---|---|---|---|---|---|---|---|
| corridor | mobile | 93 | 93 | 247,784 | 247,784 | 0 | 0 |
| close | mobile | 97 | 97 | 247,436 | 247,436 | 0 | 0 |
| corridor | high | 98 | 98 | 427,879 | 427,879 | 0 | 0 |
| close | high | 102 | 102 | 433,577 | 433,577 | 0 | 0 |

Per-rect ink/rim is baked into vertex colours on the existing merged UmbralBand (slab + veil + motes). No new mesh, no new asset, 0 extra draws, 0 extra tris.
