# Hedge corridor perf (before = origin/l1-shade-fingers 3b57ec3, after = + hedge-bushes patch)

Measured with G.info() (renderer.info.render calls / triangles) after 2 frames, SwiftShader, 1024x576. Drift view = camera at the south bank looking at driftHedgeW (hedgeS/N also in frame).

| view | tier | calls before | calls after | tris before | tris after | Δ tris |
|---|---|---|---|---|---|---|
| corridor | mobile | 94 | 94 | 208,124 | 231,730 | +23,606 |
| close | mobile | 98 | 98 | 207,776 | 231,382 | +23,606 |
| side | mobile | 85 | 85 | 206,438 | 230,044 | +23,606 |
| drift | mobile | 98 | 98 | 223,754 | 247,360 | +23,606 |
| corridor | low | 78 | 78 | 190,371 | 214,133 | +23,762 |
| close | low | 82 | 82 | 190,023 | 213,785 | +23,762 |
| side | low | 69 | 69 | 188,685 | 212,447 | +23,762 |
| drift | low | 82 | 82 | 206,001 | 229,763 | +23,762 |
| corridor | high | 99 | 99 | 340,473 | 395,725 | +55,252 |
| close | high | 103 | 103 | 346,171 | 401,423 | +55,252 |
| side | high | 90 | 90 | 344,833 | 400,085 | +55,252 |
| drift | high | 111 | 111 | 359,862 | 415,114 | +55,252 |
