# Hedge baseline sun shade (patch 0004): perf

Same page, same frame, same camera: baseline shade ON vs hidden (hidden = the no-base 0003 look). G.info() after the frame, SwiftShader 1024x576.

| view | tier | sun f | calls on | calls hidden | tris on | tris hidden | delta |
|---|---|---|---|---|---|---|---|
| corridor | mobile | 0.13 | 92 | 91 | 240,706 | 238,186 | +1 call, +2,520 tris |
| close | mobile | 0.13 | 96 | 95 | 240,358 | 237,838 | +1, +2,520 |
| corridor | mobile | 0.40 | 95 | 94 | 241,474 | 238,954 | +1, +2,520 |
| close | mobile | 0.40 | 94 | 93 | 240,354 | 237,834 | +1, +2,520 |
| corridor | high | 0.13 | 97 | 96 | 426,847 | 424,327 | +1, +2,520 |
| close | high | 0.13 | 101 | 100 | 426,499 | 423,979 | +1, +2,520 |
| corridor | high | 0.40 | 100 | 99 | 427,615 | 425,095 | +1, +2,520 |
| close | high | 0.40 | 99 | 98 | 426,495 | 423,975 | +1, +2,520 |

The cost is one draw (`HedgeSunShade`: a 36 x 35 cell terrain-hugging grid, 2,520 tris, 1.25 m cells) and one 180 x 171 canvas mask, repainted (about 93 capsules) and re-uploaded only when the shadow tip moves about 5 cm per metre of bush height. Hedge rest-hand palms are smaller than in 0003 (a few dozen fewer finger tris, inside the noise). Absolute call counts differ from the 0003 table because the camera settle differs between runs; compare the on/hidden pairs.
