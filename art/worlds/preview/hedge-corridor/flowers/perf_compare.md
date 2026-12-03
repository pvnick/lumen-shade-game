# Hedge corridor flowers perf

Before = leafy 3D bushes (art a4a0e62 / patch l1-hedge-bushes-3b57ec3 on origin/l1-shade-fingers 3b57ec3).
After = darker green + pink azalea blooms (Bush_Flowers).

Measured with G.info() after 2 frames, SwiftShader, 1024x576, same corridor / close cameras as the previous hedge pass.

| view | tier | calls before | calls after | tris before | tris after | Δ calls | Δ tris |
|---|---|---|---|---|---|---|---|
| corridor | mobile | 94 | 93 | 231,730 | 247,784 | -1 | +16,054 |
| close | mobile | 98 | 97 | 231,382 | 247,436 | -1 | +16,054 |
| corridor | low | 78 | 77 | 214,133 | 230,831 | -1 | +16,698 |
| close | low | 82 | 81 | 213,785 | 230,483 | -1 | +16,698 |
| corridor | high | 99 | 98 | 395,725 | 427,879 | -1 | +32,154 |
| close | high | 103 | 102 | 401,423 | 433,577 | -1 | +32,154 |

Draw calls: the three per-zone Bush InstancedMeshes become one shared leaf InstancedMesh + one shared flower InstancedMesh across hedgeS, hedgeN and driftHedgeW (−1 call). Triangle cost is the remapped, slightly thinned flower cards (Mobile keeps 75% of blooms, Low 80%, High 100%; flowers only on the base bushes, not the upper mounds).
