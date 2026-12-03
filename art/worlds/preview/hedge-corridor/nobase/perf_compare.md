# Hedge corridor, no base + cast shade + linger fingers: perf

Before = flowering hedges with the tan umbral slab (art 41da198 / patches 0001+0002+old 0003 tan).
After = same bushes and flowers; hedge slab / rim / veil / motes gone; three finger hands (rest = cast shade) added to the existing ShadeFingers mesh (new 0003).

Measured with G.info() after 2 frames, SwiftShader, 1024x576, same cameras as the earlier passes (dawn).

| view | tier | calls before | calls after | tris before | tris after | delta calls | delta tris |
|---|---|---|---|---|---|---|---|
| corridor | mobile | 93 | 93 | 247,784 | 247,506 | 0 | -278 |
| close | mobile | 97 | 97 | 247,436 | 247,158 | 0 | -278 |
| corridor | high | 98 | 98 | 427,879 | 427,601 | 0 | -278 |
| close | high | 102 | 102 | 433,577 | 433,299 | 0 | -278 |

Low tier uses the same code path as Mobile for this change (not re-measured this pass; the previous passes had Low = Mobile +/- bush LOD only).
No new mesh, asset, texture or draw call: the hedge hands are triangles in the one ShadeFingers mesh the oaks already use (dynamic buffer, 30,000 vertex cap); removing the slab drops 3 rects from the merged UmbralBand.
