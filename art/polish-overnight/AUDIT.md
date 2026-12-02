# Lumen v7 Overnight Polish Audit (release-v7 @ `bf20d31`)

**Reviewer:** Neon (Lead Art / Polish)
**Scope:** Visual polish only — lighting & shade readability, materials & textures, edges & silhouettes, VFX feel, UI/HUD readability (desktop + small mobile). Zero new content; zero draw-call / triangle / asset-budget regressions; hazards readable 2.5–3 s ahead.
**Target Greyscale Tiers (Mobile & Low):** sunlit ground ~180 · ordinary shade ~55 · umbral walls 3–4 (near-black) · evil-sun ground tint red-violet (colour cue) · red rim on Foto's light ring when evil sun hits him.

---

## (a) Per-Level Greyscale Tier Verdict (L1–L8, Visual Inspection)

*(Exact histogram numbers will follow once `work/measure_grey.py` is run into `work/grey_stats.csv`.)*

- **L1 — First Light** (`v7release-grey-L1-mobile.png`, `L1-low.png`)
  - **Sun / Shade:** Sunlit ground sits near ~155–175 (slightly below 180 due to 8× over-tiled stone normal noise); cloud shadow ahead reads cleanly at ~45–60 (**PASS** on separation).
  - **Walls / Evil / Ring:** No umbral band prominent in mid-shot foreground; no evil sun in L1. **Mobile vs Low:** Low blows out a solid 255-white circular halo behind the lamp post and washes out the top-right sundial.
- **L2 — The Elder Canopy** (`v7release-grey-L2-mobile.png`, `L2-low.png`)
  - **Sun / Shade:** **FAIL (sun too dark)** — sunlit walkway top reads ~100–120 (`floorColor: 0x8e7c64` + over-tiled stone), while vertical walkway sides drop to ~45–60 and collide with the ordinary-shade tier.
  - **Walls / Evil / Ring:** Right-side umbral slab holds near-black (~3–8, **PASS**), though its vertical veil cuts off as a hard rectangular curtain box; no evil sun in L2. Low again adds a blown-out white blob behind the lamp post.
- **L3 — Gloamcap Hollow** (`v7release-grey-L3-mobile.png`, `L3-low.png`)
  - **Sun / Shade:** **Dusk compression** — shot is at Dusk (`f ≈ 0.9+`), pushing unlit ground down to ~25–45 (creeping toward umbral black), while the shrine pedestal and crystal clip hard to 250–255 white (worse on Low, erasing stone facets).
  - **Walls / Evil / Ring:** Distant umbral bands hold ~3–8 (**PASS**), separated mainly by their bright rim lines and motes, with visible rectangular veil cutoffs and bright corner triangles. Counter-Sun smudge only; no evil-sun drain in L3.
- **L4 — Prism Hollow** (`v7release-grey-L4-mobile.png`, `L4-low.png`)
  - **Sun / Shade:** **FAIL (both dark)** — sunlit bridge reads ~115–135 (`floorColor: 0x7a88a8`, well below ~180); ordinary cast shadows on the foreground-left edge and bridge strip crush to ~20–35 (too close to umbral black).
  - **Walls / Evil / Ring:** Foreground-right umbral wedge hits ~3–6 (**PASS**) with crisp bright rim; overhead crown underside sits ~35–45. No evil-sun drain in L4. Low adds the blown-out lamp halo and washes out `Eye`/`Lock` dial labels.
- **L5 — Temple of the Sundial** (`v7release-grey-L5-mobile.png`, `L5-low.png`)
  - **Sun / Shade:** Captured mid-Eclipse (`Eclipse ends in 5 s`); only the small lamp ward shows bright ground (~155–175), while distant dimmed temple steps read ~50–70.
  - **Walls / Evil / Ring:** Swollen umbral slabs hold ~3–6 (**PASS on tier**), **FAIL on edge quality** — two harshly aliased 1 px white internal seam rails cut down the foreground (severely stair-stepped on Low), plus giant foreground bokeh motes. No evil-sun drain in L5.
- **L6 — The Hourpipe Gallery** (`v7release-grey-L6-mobile.png`, `L6-low.png`)
  - **Sun / Shade:** Inside the lamp ward, floor reads ~165–185 (**PASS**); gallery tunnel shade ahead sits ~55–75 (**PASS**), cleanly separated from both lit ward and umbral dark.
  - **Walls / Evil / Ring:** Foreground umbral floor hits ~3–6 (**PASS**) and cuts cleanly around the lamp ward, but suffers the same jagged 1 px white internal seam rails. No evil-sun drain in L6. Low adds a bright blown-out halo behind the lamp post.
- **L7 — The Drifting Isles** (`v7release-grey-L7-mobile.png`, `L7-low.png`)
  - **Sun / Shade:** **BELOW TARGET** — sunlit walkways read ~120–140 (`floorColor: 0x9ab898` + over-tiled stone), foreground-right floating platform is flat untextured ~105 grey, and walkway sides (~75–95) have weak sun-vs-shade contrast.
  - **Walls / Evil / Ring:** Only a sliver of dark pocket/umbral shadow visible (~20–30); a giant flat grey cloud sphere (`~75`) clips the right edge of the frame. No evil-sun drain in L7. Mobile and Low look nearly identical.
- **L8 — The Rimeglass Crevasse** (`v7release-grey-L8-mobile.png`, `L8-low.png`)
  - **Sun / Shade:** Sunlit icy walkway hits ~165–185 (**PASS**); foreground-right rime wall sits in mottled mid-shadow (~55–110) due to oversized cobble normals, while distant rime pillars read flat bright ~200.
  - **Walls / Evil / Ring:** Far umbral wall/front holds ~3–10 (**PASS**) with a hard diagonal veil cutoff. **Evil tint & ring rim not visible in these shots** — Foto stands inside `Rim Lamp` (`v7Status = 'lamp'` suppresses `setEvil`), and `v7EvilTint` has a 0.88 s cold-start delay (`rows: 6` of 24); must verify out-of-ward during active R1/R3 gaze sweeps.

---

## (b) Top 12 Polish Issues Across L1–L8 (Ranked)

| ID | Issue | Where (Level + Shots) | Owner | Mobile Cost | Effort |
|---|---|---|---|---|---|
| **P1** | Mobile `#prompt`/`#hint` overlap & desktop `#hint`/`#dist` collision | L1–L8 (`iphone14-L*-mid`, `desktop-L2/5/6/7/8-mid`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P2** | Start shrine & Foto blow-out; Low-preset giant white lamp halo | L1–L8 (`desktop-L*-start`, `iphone14-L1-start`, `grey-L1/2/4/5/6-low`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P3** | Floor 8× double-tiling moiré, all-stone biome fallback, dark sunlit tiers | L1–L8 (`desktop-L1/2/4/7/8-mid`, `grey-L2/4/7-mobile`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P4** | Umbral walls: hard box veil cutoffs, aliased 1 px white seams, giant motes | L2, L3, L5, L6, L8 (`desktop-L2/3/5-start`, `L5/6-mid`, `grey-L5/6-low`) | ART | 0 calls / 0 tris / 0 B | M |
| **P5** | Sun Dial overlapping mark labels (`Noonst`, `EcClear`) & low contrast | L1–L8 (`desktop-L2/4/5/8-mid`, `grey-L1/4/6/7-low`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P6** | L7 giant unflattened cloud spheres clipping camera (`r: 9.6` at `y = 9`) | L7 (`desktop-L7-start`, `grey-L7-mobile`, `grey-L7-low`) | CODER | 0 calls / ≤0 tris / 0 B | S |
| **P7** | Lamp ward ring (`r = 4.5 m`) floats off 4 m walkways into empty sky | L1, L2, L4, L7, L8 (`desktop-L1/2/4/7/8-mid`, `iphone14-L1/4/7-mid`) | ART + CODER | 0 calls / −16 tris/lamp / 0 B | M |
| **P8** | Floating off-path trees/cottage (L1–L3) & floating `Sun_Pipe_Mouth` (L6) | L1, L2, L3, L6 (`desktop-L1/2-start/mid`, `L3-mid`, `L6-mid`, `iphone14-L6-mid`) | CODER | 0 calls / net ≤0 tris* / 0 B | S |
| **P9** | L8 bloated cobble wall beside camera vs flat untextured white pillars | L8 (`desktop-L8-start`, `L8-mid`, `grey-L8-mobile`, `iphone14-L8-mid`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P10** | Harsh floor cutoff behind Foto's heels at spawn; untextured L7 platforms | L1–L8 start (`desktop-L*-start`), L7 (`grey-L7-mobile`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P11** | Mobile portrait HUD clutter (`#ver`/`#qual` mid-screen) & truncated `#dist` | L1–L8 (`iphone14-L*-start/mid`, `pixel7-portrait-L3-mid`) | CODER | 0 calls / 0 tris / 0 B | S |
| **P12** | Evil-sun ground tint 0.88 s cold-start gap, hatch AA & ring rim punch | L8 (`desktop-L8-start`, `grey-L8-mobile/low`) | ART + CODER | 0 calls / 0 tris / 0 B | S |

*\*P8 adds 12 tris per terrain plinth merged into `floorGeos` (+36 tris in L1/L2), offset by P7 reducing `lampWard` `CircleGeometry` from 64→48 segs (−16 tris × 4–5 lamps = −64 to −80 tris/level → net negative tris).*

---

### Detailed Issue Breakdown

#### P1 — Mobile Portrait `#prompt`/`#hint` Overlap & Desktop `#hint`/`#dist` Collision
- **What / Where:** On iPhone 14 Portrait (`v7release-iphone14-L1-mid.png`, `L2-mid.png`, `L4-mid.png`, `L5-mid.png`, `L6-mid.png`, `L7-mid.png`, `L8-mid.png`), `"Tap Rest: wait here (hold Rest to skip)"` prints directly over `"Meadow Stone / Noon Bough Lantern / Altar Steps Lamp..."` (`MeadRest to skip)to will...`). On Desktop (`v7release-desktop-L2-mid.png`, `L5-mid.png`, `L6-mid.png`, `L7-mid.png`, `L8-mid.png`), `#hint` collides with `#dist` at bottom-right.
- **Why it hurts:** Unreadable garbled UI text on every checkpoint makes the game feel unpolished immediately.
- **Proposed Fix:**
  - `game/mobile.css` L286–305: move `html.touch #prompt` from `bottom: calc(236px + ...)` to `bottom: calc(268px + ...)` and `html.touch #lampArrowWrap` to `bottom: calc(302px + ...)` (or wrap `#lampArrowWrap`, `#prompt`, `#hint` in a flex column container so multi-line text can never collide). In landscape (`mobile.css` L555–570), raise `#prompt` from `66px` → `86px` and `#lampArrowWrap` from `96px` → `118px`.
  - `game/style.css` L15: raise desktop `#hint` from `bottom: 28px` → `bottom: 58px`, narrow `max-width: min(700px, 72vw)`, and add subtle backdrop (`background: rgba(8,12,24,0.42); padding: 4px 12px; border-radius: 10px;`) when non-empty (`#hint:empty { display: none; }`).
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** S.

#### P2 — Start Shrine & Foto Blow-Out; Low-Preset Giant White Lamp Halo
- **What / Where:** Every level start (`v7release-desktop-L1-start.png` .. `L8-start.png`, `v7release-iphone14-L1-start.png`, `L3-mid.png`) clips Foto and the shrine pedestal to solid 255-white; on Low (`v7release-grey-L1-low.png`, `L2-low.png`, `L4-low.png`, `L5-low.png`, `L6-low.png`), every lamp post sits inside an ugly clipped white circle against the sky.
- **Why it hurts:** The first second of every level looks severely overexposed, hiding Foto's cute silhouette and the sculpted shrine stonework; Low looks broken around every lamp.
- **Proposed Fix:**
  - `game/main.js` L854–856 & L2981 (`lamp()`): reduce `PointLight` intensity from `18` (tick `16 + 1.5*sin`) → `7.5` (post) / `6.5` (shrine) with `distance: 10, decay: 2.0` (tick `6.5 + 0.6*sin`); shrink additive glow sprite `sp.scale` from `3.5` → `1.6` (post) / `1.8` (shrine) and `opacity` from `0.6` → `0.26` (and cap at `0.14` when `quality === 'low'`, where there is no bloom/grade composer).
  - `game/main.js` L247: lower `mat.lampGlow.emissiveIntensity` from `4` → `2.1` (still blooms above `BLOOM_THR = 1.15` without blowing out white).
  - `game/foto.js` L38: lower `makeFoto` defaults `glow: 0.65 → 0.52` and `selfLight: 0.12 → 0.04` so nearby lamp PointLights don't wash Foto's fur to flat white.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B (smaller sprite reduces fragment overdraw) · **Effort:** S.

#### P3 — Floor Double-Tiling Moiré (8× Repeat), All-Stone Biome Fallback & Under-Target Sunlit Ground
- **What / Where:** All 8 levels (`v7release-desktop-L1-mid.png`, `L2-mid.png`, `L4-mid.png`, `L7-mid.png`, `L8-mid.png`; `v7release-grey-L2-mobile.png`, `L4-mobile.png`, `L7-mobile.png`).
- **Why it hurts:** `levels-v7.js` L301 calls `K.boxGeo(CELL, 2, len, 4)` (1 tile per 4 m) AND L283–284 passes `repeat = 8` to `K.dreamTex(spec.floorTex || 'stone', 8)` → **2 tiles per metre**, causing severe diagonal waffle moiré on every walkway. Furthermore, no level sets `floorTex`, so grass/wood/moss/sand/ice biomes all render miniature cobblestones, and L2 (`0x8e7c64`), L4 (`0x7a88a8`), L7 (`0x9ab898`) fall 40–75 greyscale levels below the ~180 sunlit tier target.
- **Proposed Fix:**
  - `game/levels-v7.js` L283–284: change `repeat` from `8` → `1` (or `0.85`), soften `dreamNormal` strength from `3` → `1.2`, and wire existing `DREAM` textures per level (`L1`/`L7`: `'grass'`, `L2`: `'ground_detail'`, `L3`: `'moss_soil'`, `L4`/`L5`: `'temple_tile'`, `L6`: `'stone'`, `L8`: `'cloud_rock'`).
  - Lift `floorColor` so sunlit ground measures ~175–185 on Mobile/Low (e.g., L2 `0x8e7c64 → 0xc8b496`, L3 `0x5c6878 → 0x8c9ab0`, L4 `0x7a88a8 → 0xb2bed6`, L7 `0x9ab898 → 0xc0d8b8`; verify via `work/measure_grey.py`).
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B (uses already-bundled `dreamtex.js` assets) · **Effort:** S.

#### P4 — Umbral Wall Shader Polish: Hard Veil Box Cutoffs, Aliased 1 px White Seams & Giant Foreground Motes
- **What / Where:** L2, L3, L5, L6, L8 (`v7release-desktop-L2-start.png`, `L2-mid.png`, `L3-start.png`, `L3-mid.png`, `L5-start.png`, `L5-mid.png`, `L6-mid.png`, `L8-mid.png`, `v7release-grey-L5-low.png`, `L6-low.png`).
- **Why it hurts:** Vertical umbral veils end abruptly like black cardboard boxes (`L2-mid`, `L3-mid`, `L5-start`, `L8-mid`), un-antialiased `line * 1.45` rims shatter into jagged 1 px white railroad tracks down L5/L6 on non-MSAA Mobile/Low, and close motes swell into 100+ px blurry white discs (`L5-mobile`, `L6-mobile`).
- **Proposed Fix (all in `art/v7/web/v7fx.js`):**
  - `GLSL_UMBRAL` (L29–36): compute derivative AA width `float fw = max(fwidth(edge), 0.045);`, replace hard `line` with `float line = 1.0 - smoothstep(0.025, 0.025 + fw * 1.8, edge);`, dial intensity `1.45 → 1.05`, and soften grazing distance shimmer (`smoothstep(65.0, 12.0, length(vW - cameraPosition))`).
  - `umbralBand` veil (L117–123, L180–191): pass a `vEnd` attribute (0 at each quad's start/end corners, 1 along middle) and multiply veil alpha by `smoothstep(0.0, 0.15, vEnd) * pow(1.0 - vUp, 2.4) * (0.52 + 0.25 * n)`; reduce inward top lean `ins` from `0.18 → 0.08` to eliminate bright corner-gap triangles.
  - `umbralBand` motes (L218–219), `leafFall` (L548), `blackTwin` (L887): clamp `gl_PointSize = clamp(..., 2.0, 18.0)` and fade `vA *= smoothstep(1.5, 4.5, -mv.z)` so near-camera particles never blow up into giant bokeh blobs.
- **Owner:** ART (`art/v7/web/v7fx.js`) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** M.

#### P5 — Sun Dial (`#sunDial`) Overlapping Labels & Low Contrast Against Sky
- **What / Where:** L1–L8 (`v7release-desktop-L2-mid.png` `Noonst`, `L4-mid.png` `Lock/Heart`, `L5-mid.png` `U-Eclipse/Y-Gate`, `L8-mid.png` `EcClear`; `v7release-grey-L1/4/6/7-low.png`).
- **Why it hurts:** Players rely on sundial marks to time windows 2.5–3 s ahead; overlapping words and white-on-white SVG strokes make the dial hard to parse at a glance.
- **Proposed Fix:**
  - `game/main.js` L2291–2295: sort marks by `f`; when `m.f - prevF < 0.14`, alternate label radius between `r = 35` and `r = 21` (preventing collisions on L2/L4/L5/L8). Add `paint-order="stroke" stroke="rgba(6,10,20,0.85)" stroke-width="2.5"` to SVG `<text>`.
  - `game/style.css` L12–14 & `game/mobile.css` L253–265: add a soft radial dark scrim behind `#sunDial` (`background: radial-gradient(ellipse at 50% 56%, rgba(8,12,26,0.48), rgba(8,12,26,0) 76%); padding: 4px 6px;`) so ticks, sun dot, and `Morning/Midday/Dusk` always pop over both bright sky and dark foliage/walls.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** S.

#### P6 — L7 Giant Unflattened Cloud Spheres Clipping Into Camera
- **What / Where:** L7 (`v7release-desktop-L7-start.png`, `v7release-grey-L7-mobile.png`, `v7release-grey-L7-low.png`).
- **Why it hurts:** `levels-v7.js` L1141, L1157, L1218 spawn `skyCloudPuff` (`r: 9.6`, `y = 9`), `finCloudPuff0/1` (`r: 8.4`, `y = 9`), and `whiteCloud` (`r: 5`, `y = 7`) as unflattened spheres (`shape: 'sph'`). A 9.6 m radius sphere at `y = 9` extends down to `y = -0.6` (below the ground!), swallowing the camera at `L7-start` in a blinding white triangle and slicing `L7-mid` with a giant flat grey polygon.
- **Proposed Fix:**
  - `game/levels-v7.js` L1140–1141, L1156–1157, L1217–1218: raise `y` to `11.5` (`whiteCloud` to `9.5`) and switch `target` to flattened `{ kind: 'cloud', r: 7.5, sy: 0.32, t: 0.08, puffs: 5 }` (matching L1/L3 clouds) or add `sy: 0.32` flattening to `shape: 'sph'` cloud puffs.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / ≤0 tris / 0 B · **Effort:** S.

#### P7 — Lamp Safe-Zone Ward Ring Floats Off Narrow 4 m Walkways Into Empty Sky
- **What / Where:** L1, L2, L4, L7, L8 (`v7release-desktop-L1-mid.png`, `L2-mid.png`, `L4-mid.png`, `L7-mid.png`, `L8-mid.png`, `v7release-iphone14-L1-mid.png`, `L4-mid.png`, `L7-mid.png`).
- **Why it hurts:** `lampWard(4.5)` has a 9 m diameter over a 4 m-wide bridge (`CELL = 4`), so half the golden circle hangs in empty air, breaking spatial grounding.
- **Proposed Fix:**
  - Clip `lampWard` (and `lightRing`) to actual walkable floor geometry via hardware stencil buffer while keeping the exact 4.5 m gameplay radius intact:
    1. `game/main.js` L1692 (`buildComposer`): add `stencilBuffer: true` to `WebGLRenderTarget` (WebGL2 packs D24S8 in the same 32-bit buffer).
    2. `game/levels-v7.js` L280 (`floorMat`) + platform materials: set `stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp`.
    3. `art/v7/web/v7fx.js` L655–664 (`lampWard`): accept `o.stencil` to set `stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc` and drop `CircleGeometry` segments from `64` → `48` (−16 tris/lamp).
- **Owner:** ART + CODER · **Mobile Cost:** 0 draw calls / −16 tris per lamp / 0 B · **Effort:** M.

#### P8 — Floating Off-Path Trees/Cottage (L1–L3) & Floating `Sun_Pipe_Mouth` Above Roof (L6)
- **What / Where:** L1 (`desktop-L1-start.png`, `L1-mid.png`), L2 (`desktop-L2-start.png`, `L2-mid.png`), L3 (`desktop-L3-mid.png`), L6 (`desktop-L6-mid.png`, `iphone14-L6-mid.png`).
- **Why it hurts:** Trees and cottages at `OX ± 10..16` float over empty void with cut-off trunks in mid-air; in L6, `Sun_Pipe_Mouth` floats ~2.6 m in the sky above the gallery roof because the GLB already offsets its flange to local `y = 3` (`V7_ART_INTEGRATION.md` L43), yet `levels-v7.js` L1069 places it at world `y = 3.6` (total `y = 6.6`!).
- **Proposed Fix:**
  - `game/levels-v7.js` L1069: change `Sun_Pipe_Mouth` placement `y` from `3.6` → `0.8` (so its built-in flange at `y + 3` mounts cleanly onto the roof fascia at `y = 3.8`).
  - `game/levels-v7.js` L572–574, L663–665, L769–770: merge one small terrain plinth `boxGeo(4.5, 2, 4.5, 4)` (or `9×2×9` for cottage) into `floorGeos` under each off-path prop (0 extra draw calls; +12 tris/prop, offset by P7's −64 to −80 tris/level → net negative tris).
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / net ≤0 tris (paired with P7) / 0 B · **Effort:** S.

#### P9 — L8 Giant Muddy Cobblestone Wall vs Flat Untextured White Rime Pillars
- **What / Where:** L8 (`v7release-desktop-L8-start.png`, `L8-mid.png`, `v7release-grey-L8-mobile.png`, `v7release-iphone14-L8-mid.png`).
- **Why it hurts:** `mazeWalls` (`movers.js` L313, L334) hardcodes `K.tex.stone` + `K.tex.stoneN` (strength 4!) at 2.5 m UV pitch on L8's icy rime wall (`x = -2.6`, inches from the camera), creating bloated dark cobbles right beside `RIME_PILLARS` (`levels-v7.js` L1361) which have zero texture at all.
- **Proposed Fix:**
  - `game/movers.js` L313, L331–336: allow `sp.tex` (`'crystal'` / `'cloudRock'`), `sp.uvScale` (default `2.5`, L8 `4.5`), and `sp.normalScale` (L8 `0.45`) on `def.walls`, using existing loaded `K.tex.cloudRock`/`K.tex.crystal`.
  - `game/levels-v7.js` L1361: add `map: K.tex.crystal, normalMap: K.tex.crystalN, normalScale: new K.THREE.Vector2(0.45, 0.45)` to `RIME_PILLARS` so walls and pillars share one cohesive frosted-ice material.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B (reuses existing `tex.crystal`/`tex.cloudRock`) · **Effort:** S.

#### P10 — Harsh Floor Cutoff Behind Foto's Heels at Spawn & Untextured Flat Platforms in L7/L2
- **What / Where:** L1–L8 start (`v7release-desktop-L1-start.png` .. `L8-start.png`, `iphone14-L1-start.png`), L7 (`v7release-grey-L7-mobile.png`).
- **Why it hurts:** Because `S` sits at `cx = 1` and `cx = 0` is `#` (no floor mesh), the ground slab ends abruptly 2 m behind Foto's heels on every level start, slicing horizontally across the bottom 15% of the screen. Meanwhile moving/static platforms (`skyBridge`, `finBridge`, `islet1..3`, `heartBridge`) render as flat untextured boxes.
- **Proposed Fix:**
  - `game/levels-v7.js` L294–305: extend the start row's visual floor run backward by 1 cell (`-4 m`) behind `S` while keeping the `cx = 0` boundary collider at `z = OZ + 2` (same single `boxGeo`, 0 extra tris/calls).
  - `game/movers.js` (`target.kind === 'platform'`): apply existing `K.tex.temple` (with `boxGeo` UV scaling + soft `normalScale: 0.4`) so bridges and islets match the world's tactile materials.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** S.

#### P11 — Mobile Portrait HUD Clutter (`#ver`/`#qual` Mid-Screen) & Truncated `#dist`
- **What / Where:** All levels on iPhone 14 Portrait & Pixel 7 Portrait (`v7release-iphone14-L1-start.png`, `L2-mid.png`, `L5-mid.png`, `L8-mid.png`, `pixel7-portrait-L3-mid.png`).
- **Why it hurts:** `v7.0-rc · 806656b` and two wrapped lines of `Graphics: Mobile (tap Gfx to switch)` float inside the upper-left play area, while the bottom `#dist` line truncates mid-word (`... · Menu for lev...`, `... · Men...`).
- **Proposed Fix:**
  - `game/mobile.css` L233–251: hide `#ver` and `#qual` in `html.touch` HUD (`display: none`; version is already inside Menu `.verLine`, and `#tQual` button label can display `Gfx: Mob` / `Gfx: Low` / `Gfx: Hi` via `touch.js`).
  - `game/main.js` `#dist` formatter: on touch, omit the redundant `· Menu for levels` suffix (the `Menu` button is already on screen), so level title + distance never clip with `...`.
- **Owner:** CODER (patch/snippet) · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** S.

#### P12 — Evil-Sun Ground Tint Cold-Start Gap (0.88 s), Hatch Aliasing & Foto Ring Red-Rim Punch
- **What / Where:** L8 (`v7release-desktop-L8-start.png`, `v7release-grey-L8-mobile.png`, `v7release-grey-L8-low.png`).
- **Why it hurts:** `main.js` L2277 resets `uEvilRect.w = 0` on level load and `update()` (L2474–2476) refreshes `rows: 6` of 24 every 0.22 s, leaving the red-violet ground cue invisible for the first ~0.88 s of L8. Also, `v7fx.js` L721 uses un-antialiased `step(0.62, fract(...))` for the 2.75 s early-warning hatch (shimmers on 1× Mobile/Low), and `patchFotoRing` (L677) uses a narrow rim band (`0.84..0.95`) that can read thin on 390 px phones.
- **Proposed Fix:**
  - `art/v7/web/v7fx.js` L721 (`evilTint`): replace `step(0.62, fract(...))` with smooth `fwidth`-AA'd stripe + slightly stronger red-violet tint (`mix` cap `0.78`) and widen `patchFotoRing` (L677) rim to `smoothstep(0.78, 0.88, v7d) * (1.0 - smoothstep(0.95, 1.0, v7d))` with `diffuseColor.a = max(diffuseColor.a, v7r)`.
  - `game/main.js` L2277: when entering a level with `W.v7.fx.evil`, immediately prime `v7EvilTint.update(..., { rows: 24, threshold, lead: 2.75 })` once so evil ground tint is live from frame 1.
- **Owner:** ART + CODER · **Mobile Cost:** 0 draw calls / 0 tris / 0 B · **Effort:** S.

---

## (c) Proposed Batch 1 (First 6 Fixes — Highest Value, Lowest Risk)

All 6 fixes below have **zero draw-call / triangle / byte regressions**, **effort S–M**, and fix the most visible defects across every single level on Desktop, Mobile, and Low:

1. **P1 (CODER patch — `style.css`, `mobile.css`):** Eliminate `#prompt`/`#hint` text collision on Mobile Portrait and `#hint`/`#dist` collision on Desktop. *Immediate massive legibility win across L1–L8.*
2. **P2 (CODER patch — `main.js`, `foto.js`):** Tame lamp PointLight (18 → 6.5–7.5), glow sprite (scale 3.5 → 1.6, opacity 0.6 → 0.26 / 0.14 Low), `lampGlow` emissive (4 → 2.1), and Foto `selfLight` (0.12 → 0.04). *Fixes every level's blown-out start frame and Low's giant white lamp circles.*
3. **P3 (CODER patch — `levels-v7.js`):** Fix 8× UV double-tiling (`repeat: 8 → 1`, normal strength `3 → 1.2`), assign existing per-biome `floorTex`, and lift L2/L3/L4/L7 `floorColor` to hit the ~180 sunlit greyscale tier. *Removes moiré everywhere and fixes L2/L4/L7 tier failures.*
4. **P4 (ART — `art/v7/web/v7fx.js`):** Derivative-AA umbral rim lines (`fwidth`), soften veil horizontal/corner fades, clamp near-camera mote `gl_PointSize` (max 18 px + near fade). *Directly owned by Art; transforms L2/L3/L5/L6/L8 umbral walls.*
5. **P5 (CODER patch — `main.js`, `style.css`, `mobile.css`):** Stagger close Sun Dial mark radii (`|Δf| < 0.14`) and add dark SVG text stroke + subtle dial scrim. *Fixes `Noonst`, `EcClear`, `U-Eclipse`, and washed-out Low dials.*
6. **P6 (CODER patch — `levels-v7.js`):** Flatten and raise L7's giant cloud spheres (`y: 9 → 11.5`, `sy: 0.32`). *3-line fix that eliminates L7's blinding camera-clipping start frame.*

*(Batch 2 follows immediately with P7 stencil-clipped lamp wards + 48-seg savings, P8 grounded props & L6 `Sun_Pipe_Mouth` y-fix, P9 L8 rime wall/pillar cohesion, P10 start-heel floor skirt & textured platforms, P11 mobile HUD declutter, and P12 evil-tint frame-1 prime + AA hatch & red-rim verification.)*
