# Lumen v7 art: integration notes for Lumen Coder

Spec: `design/levels/worklists/v7-art.md` and `design/levels/v7/proposal.md` (branch `design/levels` @ a12898b).
Everything here lives under `art/v7/` on the `art` branch. **Nothing is merged or deployed.** Wiring below is a proposal for the
v7 feature branch; it ships only with Paul's go-ahead.

## Files

| Path | What | Size |
|---|---|---|
| `web/lumen-v7.glb` | New props pack (meshopt + webp), 8 root nodes, 5,674 tris total | 170 KB |
| `web/v7fx.js` | Art FX kit (umbral walls, Counter-Sun, eclipse grade, telegraphs, lamp ward, Foto ring rim, evil tint, sun-mote). three r170, no other deps | ~50 KB source |
| `web/umbral_ink.webp` | Umbral wall ink detail, 256², tileable (Neon) | 1.4 KB |
| `web/counter_sun_corona.webp` | Counter-Sun corona, 512², additive (Neon; interior cleaned to pure black) | 9.6 KB |
| `web/sun_flame.webp` | Brazier flame sprite, 256², additive (fallback generator, Neon hit 429) | 2.7 KB |
| `blender/build_v7.py`, `tools/post_v7.mjs` | Rebuild the pack (Blender 4.2 → gltf-transform). Reuses helpers from `art/lumen-assets/blender/build_packs.py` | |
| `deploy/build-asset-v7-worker.py` | Payload for a NEW 4th asset Worker `lumen-asset-v7` (0.25 MB). Not run against Cloudflare | |
| `preview/index.html` | Harness: mobile preset (pixel ratio 1, PCF 1024 shadows, no AA), game lights (hemi 0x8fa8d8/0x3a2a50 0.55, sun 0xffe2b0 3.3, ACES) | |
| `tools/shoot_v7.mjs`, `tools/greytest.py` | Headless screenshots + the A1 greyscale probe test | |
| `preview/shots/` | Before/after and per-feature shots; `preview/v7_contact_sheet.jpg` | |

## Routing / deploy (new split)
`lumen-asset-world` is at ~2.9 MB of 3 MB, so v7 art gets its own Worker:
1. `python3 art/v7/deploy/build-asset-v7-worker.py` → `art/v7/deploy/deploy-asset-v7.js` (gitignored; 0.25 MB payload).
2. After Paul approves: `user-Cloudflare execute {"code":"$file:<that file>"}`.
3. Main Worker: add service binding `ASSET_V7 → lumen-asset-v7` and route `/assets/v7/*` to it (same pattern as `ASSET_WORLD`).
4. Copy `art/v7/web/v7fx.js` → `game/assets/v7/v7fx.js` (bundled by esbuild; it is code, not a pack file).
5. Load: `const lib7 = new AssetLib(THREE, GLTFLoader, MeshoptDecoder, { base: 'assets/v7/' }); await lib7.load(['lumen-v7']);`
   `const fx = new V7FX(THREE, { quality, base: 'assets/v7/' }); await fx.load();` and call `fx.update(dt, camera)` once per frame.
   Pass 2: also call `fx.setLamps(K.lamps, Foto.x, Foto.z)` on level load / room change (and every few metres if a level has
   more than 8 lamps), and `fx.liftShade(hemi, sun)` every frame after the sky code and `fx.applyEclipse()` (see A1).
   Standalone HTML: skip like the other packs; every factory still works without the textures (procedural fallback).

## lumen-v7.glb (A5 NEW props)
Units metres, Y up, origin on the ground at the footprint centre unless noted. Moving parts are named child nodes.

| Node | Level | Tris | Size (x × y × z) | Parts / notes |
|---|---|---|---|---|
| `Bell_Root` | L2 root-bell | 772 | 1.48 × 2.00 × 0.70 | Arch of roots that stands over `Lever_Base` (same origin). `Bell_Root_Bell` pivots at its top (y 1.85): swing it about X when rung. |
| `Moonpetal` | L3 | 386 | 0.53 × 0.74 × 0.52 | Emissive Flowers_B-style variant. `Moonpetal_Bloom` = petals + cores; `fx.moonpetal(model, open)` opens + lights them (silver-blue, not sun-gold). Scale 2–2.5 to read as a light source. |
| `Orrery_Crown` | L4 | 942 | 20.5 × 3.2 × 20.5 | Static rim; `Orrery_Crown_Rotor` = hub + two 80° dark ribs (rib 0 centred on yaw 0). Hang the crown at y ≥ 12, scale 2.24 for the 22.4 m hall (r 5.6 cells), and set `rotor.rotation.y` = the rotor mover's angle. |
| `Louvre_Span` | L5/L6 | 144 | 4.32 × 0.30 × 4.40 | Frame + `Louvre_Span_Slats` (8 slats, 0.5 m pitch along z). Origin at slat height: put it on the gallery roof (y ≈ 4.2 on Wall_Block). Scale x to the gallery width; keep z = 1 (the slat pivot maths assume the 0.5 m pitch). `fx.louvre(model).set(open, rattle)`. |
| `Sun_Pipe_Mouth` | L6 | 320 | 1.58 × 1.53 × 0.96 | Wall-mounted (flange at x 0, y 3); mouth points +x and down. `Sun_Pipe_Mouth_Glow` = throat: `fx.glow(glow, 0..3)` before pouring. |
| `Sun_Brazier` | L6/L8 | 1,004 | 1.70 × 1.80 × 1.51 | Altar-sized plinth + bowl. `Sun_Brazier_Coals` (dim until lit). `fx.brazier(model)` adds the flame sprite and the light blast ring; `.light()` once, permanent. |
| `Rime_Lantern` | L8 finale | 1,874 | 3.49 × 3.30 × 3.91 | ~1.8× Lamp_Shrine, frosted pillars, `Rime_Lantern_Crystal` floats at y 2.6 (spin it like `spin`). Unlit: `fx.glow(crystal, 0.1)`; relit: `fx.glow(crystal, 1.5)`. Collider: cylinder r 1.75, h 0.8. |
| `Hour_Mark` | L5 hour-gates | 232 | 1.68 × 0.07 × 1.68 | Bronze sun-glyph plaque inlaid at each gate's mark. `Hour_Mark_Glow` pulses (`fx.glow`) while the obelisk shadow tip is within ~1 m of it. |

Total 5,674 tris; 2 textures (stone, temple tile at 512²); 170 KB. (Unchanged in pass 2.)

## v7fx.js: what to call where (all visual; rules stay in movers.js/solver.js)

**Shared:** every umbral surface reads `fx.umbral` uniforms (`uSwell` metres, `uPulse` 0..1 inhale). Set them once per frame and
every wall, decal and mover follows.

### A1 umbral walls
- `fx.umbralBand(rects, { y, h: 0.22, veil: 1.5–2.2, motes: true })` — rects are the exact authored drain volumes
  (`[x, z, w, d, yaw]`, the same numbers C3 feeds the rule). One call per level (merge all static bands): 3 draw calls total
  (slab, veil, motes). Slab is a 0.22 m raised, hard-edged near-black block with a violet-grey rim line on every edge; the veil
  is a soft dark curtain up to 1.5–2.2 m so the band reads as a *wall* on tilted cameras; motes drift inward.
  `setOn(k)` fades a moving wall (louvre span closed, etc.).
- `fx.umbralWrap(object)` — re-skins Bush/Bush_Flowers hedges (L1–L3) and Wall_Block bands (L5/L8) in the same look; keeps
  instancing and alpha cards. Always put an `umbralBand` under it: **the band is the drain footprint, not the bushes.**
  In the preview, hedge bushes inside a band are scaled to ~0.85 so they stay inside the footprint and the slab rim shows.
- Moving walls with box shapes: one `umbralBand([[0,0,w,d]])` per mover, parented to the mover's pose.
- `fx.umbralDisc(r)` for round wall footprints (black twin).
- **Three grey tiers (pass 2).** `fx.liftShade(hemi, sun)` every frame, after the time-of-day code and `applyEclipse()`:
  hemi × 1.45 (cool sky fill lifts every shadow evenly, no warm specks, so shade never reads as dapple) and sun × 0.91
  (sunlit ground stays put). Umbral surfaces are unlit, so they don't move. Equivalent static tweak if Coder prefers:
  hemi 0.55 → 0.80 and sun 3.3 → 3.0 at full day (scale the per-level `theme.hemi`/`theme.sun` the same way).
  Greyscale test, mobile preset, 9×9 px probes (`preview/shots/A1_greyscale_gamecam.png`, `A1_greyscale_highcam.png`):

  | Probe | Before (v6 look) game / high cam | After (pass 2) game / high cam |
  |---|---|---|
  | sun (near / far) | 190, 163 / 179, 162 | 188, 161 / 177, 160 |
  | ordinary shade (tree / rock shadow) | 43, 40 / 43, 41 | **58, 53 / 58, 53** |
  | wall (near ×2 / far) | 40, 32, 26 / 60, 35, 33 | **3, 2, 3 / 4, 3, 6** |

  Hedge bushes were made darker in the wrap (fresnel squared, 0.45) so they sit in the wall tier, not between tiers.
- **Edge contract (pass 2), verified.** The slab covers exactly the rect (+ swell on every face), the rim line sits 0.03–0.11 m
  inside the edge, the veil stands on the edge and leans 0.18 m inward at the top, lamp-ward circles are cut out, and
  `fx.fitHedge(instancedBushes, rects, 0.05, K.lamps)` moves/shrinks any bush whose bounding box pokes out of its band (and drops
  bushes touching a ward). In the preview the 0.85-scaled bushes overhung the band by **0.42–0.55 m** before `fitHedge`;
  after, the worst bush is 0.05 m inside. Top-down pixel test (`tools/edgetest.py`, 3.5 cm/px, visible = pixels that change
  when the walls are added, rule = rects + swell − lamp circles): swell 0 → 1 px outside / 12 px missing out of 56,384, max
  0.1 cm; swell 4 m → 3 / 20 px of 195,845, max 0.1 cm (sub-pixel). Overlays: `preview/shots/edge_swell0.png`, `edge_swell4.png`.

### A2 Counter-Sun + eclipse
- `cs = fx.counterSun()`; each frame `cs.update(camera, goodSunDir, { mode, dir?, eclipse })`.
  `mode: 'smudge'` in L3–L4 (faint dark smudge, low), `'full'` from L5, `'hidden'` before. It has no light and no lit material.
- `e = fx.eclipse(t, t0, t1, swellMax = 4)` from the rule's eclipse window in seconds → `{ approach, dim, inhale, swell }`;
  pass `approach` to `cs.update(..., { eclipse: e.approach })` and call `fx.applyEclipse(e, { sun, hemi, fog, base })`.
  Timing: the disc leaves home 5 s before t0, reaches a staging point beside the sun, then edges onto it over the last 3.5 s
  (≥ 3 s, A2). `swell` reaches full 0.4 s **before** the rule's window and releases **after** it, so the visual never understates
  the wall. The "inhale" is a rim brightening + motes rushing inward; the footprint never shrinks.
  No post pass: the grade is sun/hemi intensity + fog colour, so it costs nothing extra on phones.
- Draw order: the disc writes depth (so the bright sky sun behind it is hidden at totality). Keep `dist` (default 380) **less**
  than the distance of the sky sun sprite/disc. Corona is additive, renderOrder 11; halo 9; disc 10.
- **Swell (answered): 4 m per side**, one cell outward on every face; pass `e.swell` straight through (`swellMax = 4`). Bands,
  `umbralDisc`, `sectorDecal` and `gaze` all swell like the rule (radial ± swell, angular + atan2(swell, r)). The front's band
  does not swell itself (`swell: false`): position the front at the rule's reach, which already includes `eclipsePush`.
- **Lamps keep their rings.** Every umbral surface (bands, veils, motes, decals, gaze, tide) is cut out of the lamp-ward circles
  given to `fx.setLamps()`, with the rim line drawn along the cut. The rule already does this (`nearLamp` refills before any
  zone is read). Shot: `preview/shots/swell_lamp.png`.
- **Counter-Sun home (answered):** beside the good sun (35° round the horizon, `o.beside`) on the side away from the room's
  travel direction: `cs.setRoom(roomId, { travel: Vector3, sunDir })` on room entry freezes it for the room. In L8 R2–R3 pass
  `cs.setRoom(roomId, { dir: fx.bearingDir(gaze.from) })`. Inside a room `update()` ignores `dir`; the only way to move it is
  `cs.announce(newDir, secs ≥ 2.5)` (visible slide with a pulsing halo; pair it with a level event/sound).

### A3 telegraphs (2.5–3 s ahead)
| Mover | Call | Drive with |
|---|---|---|
| Cloud / train | (existing cloud mesh + shadow; mobile PCF shadows are already hard-edged) | — |
| Swaying bough (L2) | `fx.leafFall()` → `setTarget(x, z, r)`, `setOn(u)`; `fx.creak(u, dir)` added to the bough's rotation | `u` = 0→1 over the 2.75 s before each swing; target = where the sway band will be at t + 2.75 s |
| Tide (L3) | `fx.tide([w, d])` → `set(levelY, warn)`; tide-stones: `fx.rim(stoneMaterial)` | `warn` 0→1 over the 3 s before the swell |
| Moonpetals (L3) | `fx.moonpetal(model, open)` + `pool = fx.moonpetalPool({ r })` → `pool.set(open)` | open 0→1 at dusk (f > 0.93 / night). **The pool is the lit safe zone (+12 at night):** silver-white fill with a gold core and a crisp ring exactly at `r`. `r` = the rule's radius: `R = 3.0` in Gloamcap's `def.light` (`design/levels/levels-draft.js`); pass the level's value. Keep the petal PointLight `distance ≤ 1.3 r` (the draft's 7 m spills light past the safe edge). Greyscale at night: pool 95, tide/dark 25. |
| Orrery ribs (L4) | crown model + `fx.sectorDecal({ r0, r1: 22.4, width: 80, lead: 33 })` → `set(yaw)` (lead = violet wash + bright leading line on the floor) | rotor yaw; lead 33° = 2.75 s at 1 turn / 30 s |
| Louvres (L5–L6) | `row = fx.louvreRow({ mech, spans, bands, leakDrop, onRattle, onOpen, onClose })` → `row.update(tw, sunDir)` | `mech` = the engine's shutter mech (segs/period/open/step/phase), `spans[k]` = the Louvre_Span over `segs[k]`. Per span: `onRattle(k)` fires once exactly 1.0 s before it opens (bind the rattle sound), slats shake and warm leaked-light stripes ramp up on the floor under the gaps over that second (shifted along the sun to where the real light lands); `onOpen(k)` at the opening; slats finish closing 0.1 s before the rule closes (`onClose(k)` 0.7 s before). Self-test over 40 s at 50 Hz: every rattle exactly 1.00 s before its open. `leakDrop` = slat height above the gallery floor in span-local units. |
| Hour-gates (L5) | `Hour_Mark` + `fx.glow(mark, k)` | k from the obelisk shadow tip's distance to the mark |
| Tug-of-war front (L6, L8) | `fx.front({ width, depth, lead: 8 })` → `set(lean, surge)` (4 draw calls incl. a violet floor wash with a bright leading line `lead` m ahead of the edge while `lean` rises); braziers `fx.brazier(model).light()` | lean 0→1 in the 2.75 s before a surge; `.light()` the moment a brazier is lit (blast ring expands 14 m in 1.2 s) |
| Light-bridge (L7) | `k = fx.flicker(u)` → multiply plank opacity / anchor emissive | u 0→1 over the 1.5 s before fading; `fx.glow(anchorCrystal, k)` dims it |
| Drifting islets (L7) | `fx.glow(mossNode, inReach ? 1.4 : 0.2)` or `fx.rim(mossMat, 0xc8ffb0)` | in-reach window |
| Black twin (L7) | `fx.blackTwin({ r })` + `fx.umbralDisc(r)` under it; `setVel(vx, vz)` | mirror mover pose; smoke trails behind |
| Gaze (L8) | `g = fx.gaze({ mech, origin, rect, from })` → `g.update(tw)` each frame | `mech` = the engine's gaze mech (cx, cz, r0, r1, arms, armW, center, amp, period, phase, pillars), `tw` = the rule's level clock. Wedge = `gazeBaseAngle(tw)`; glare line = the wedge's leading edge at `tw + 2.75 s` (reversals included); lee = the rule's strip test (proj/perp), with rim lines along it. **`from`** (deg, engine bearing `atan2(dz, dx)`) is a level-data parameter per room: the side the Counter-Sun watches from; lees always fall on the far side of the pillars from it. Default = bearing from the rect centre to the pivot; a console warning fires if level data sets it > 30° off the pivot side. Pixel test vs the engine's `evalZoneHit` (`preview/gazetest.html`, 10 cases incl. swell 4): **0 mismatched pixels**. |

### A4 lamps, Foto ring, evil sun (Mobile/Low readability)
- `fx.lampWard(4.5)` replaces the thin ring in `K.lamp` (main.js ~l.807): bright warm band at the ward radius, soft fill and
  turning ticks, drawn above umbral surfaces. One draw call per lamp.
- `fx.patchFotoRing(lightRing.material)` once; then `lightRing.material.userData.setEvil(k)` with k = evil exposure over its
  threshold. Keeps the existing ring and its colour/opacity logic; adds a pulsing red rim.
- `et = fx.evilTint({ cells: 24, cell: 2, threshold, lead: 2.75 })`; `et.patch(material)` on each ground/terrain material
  (chains existing `onBeforeCompile`); call `et.update(Foto.x, Foto.z, (x, z, dt) => evilExposureAt(x, z, t + dt), { rows: 6 })`
  at 4–5 Hz. **Pass 2:** the red-violet tint shows only where exposure ≥ the drain threshold *now*; cells that will cross it
  within 2.75 s (sampled at +1.4 s and +2.75 s) get a fainter flickering edge and a moving hatch, so red always arrives with a
  2.5–3 s warning. 3 samples per cell per refresh; movers are deterministic so `t + dt` is exact. Use the same threshold for
  `lightRing.material.userData.setEvil()`.

### A6 little world in view (guidance, not code)
- Keep the Orrery crown ≥ 12 m up and the louvre spans on the roof line; nothing taller than 1.5 m on a lamp-to-lamp line
  (hedge bushes in bands are ≤ 1.3 m; veils are see-through above ~1 m).
- Put the Counter-Sun's `dir` high and to the side of the room's travel direction, never low behind the player.
- Spawn clouds, the black twin and the front at the top/far side or the sides of the frame; on phones keep their entry out of
  the bottom 35 % of the screen (thumb zone).

### A7 sun-motes
`fx.sunMote()` → place 1 per level at the proposal §5 spot (y ≈ 1.2), `collect()` on pickup. 2 sprites, never on the main path.

## Mobile budget (measured in the preview at the mobile preset)
- Static umbral walls: 3 draw calls per level regardless of band count; slab 12 tris/rect; veil 8 tris/rect; motes ≤ 24/rect.
- Each moving wall: 2–3 draw calls. Orrery sectors, gaze, tide: 1 each. Front: 4. Brazier: +2 (flame, blast ring). Counter-Sun: 3 (disc, corona, halo). Lamp ward: 1/lamp.
- Evil tint: 1 texture lookup in patched ground shaders; CPU up to 3 × 576 rule samples per refresh, spread over frames.
- Lamp cut-out: 8 shared uniforms, ≤ 8 distance tests per umbral fragment. Louvre row: +1 draw call per span (leak decal, only
  while visible). Moonpetal pool: 1 per petal. `liftShade`: free (two intensity multiplies).
- No new post-processing passes. All textures ≤ 512².

## Choices made where the spec was ambiguous
- "Slightly raised 0.1–0.3 m" → a 0.22 m slab plus a see-through veil; the veil is what makes it read as a wall from the
  game camera.
- Hedges: the drain volume is the band rect, the bushes are dressing (wrapped) inside it.
- Eclipse "inhale" never shrinks the footprint (fairness): it is a light/motion pulse.
- Swell is per side (confirmed in pass 2).
- Louvres are roof slats over the gallery (they shade the floor), not wall shutters.
- Moonpetal is a new small model (Blender cannot re-import the meshopt Flowers_B), styled to match Flowers_B.

## Design review (Neon) and what changed
`neon/review-prompt.txt` / `neon/review-out.txt`: Neon (Antigravity, gemini-4-neon-high) critiqued the first contact shots.
Applied: brighter/thicker rim, darker/steeper veil, ink colour 0x0e0a1c (palette violet-black, not pure black), Counter-Sun
draw order + tighter halo, brighter gaze glare line with a white core, orrery and front floor lead lines, dark outer stroke on
the lamp ward (survives greyscale), bigger brazier flame. Not applied (noted for the Level Designer): open shade vs wall
contrast in ordinary shade (out of scope of A1), making the orrery crown semi-transparent (its ribs are the shade casters).

## Level Designer answers (pass 2) and where they landed
1. Swell is 4 m per side; lamps keep their rings → all umbral surfaces swell like the rule and are cut out of lamp wards
   (`fx.setLamps`). Shot `swell_lamp.png`, edge test `edge_swell4.png`.
2. Ordinary shade lifted to ~55 → `fx.liftShade(hemi, sun)` (or hemi 0.80 / sun 3.0). Measured: sun 177–190, shade 53–58,
   walls 2–6.
3. Drain = band rect, bushes inside at ~0.85 → `fx.fitHedge()`; verified by bounding boxes and a top-down pixel test (≤ 0.1 cm).
4. Counter-Sun beside the good sun, away from travel; gaze `from` per room in level data; frozen per room (`setRoom`), moved
   only by `announce()`.
5. Louvres = roof slats opening span by span → `fx.louvreRow()` with `onRattle/onOpen/onClose` hooks and 1 s leaked light.
6. Moonpetals are lit safe zones → `fx.moonpetalPool({ r })`, r = 3.0 m from levels-draft.js (parameter).
7. Evil tint only above threshold, with a 2.75 s early edge/hatch → `fx.evilTint({ threshold, lead })`.

## Remaining notes for the Level Designer
- Petal pool vs tide: the pool is drawn over the tide; if the rule lets the tide win inside a petal's radius, tell me and I'll
  cut the pool out where the tide is above it.
- Lamps overlapping a hedge band: the wall is cut at the ward and the bushes touching it are dropped. If a level wants a hedge
  to run through a ward, that's a rule question (the lamp currently wins).
- The evil tint is a colour cue; in pure greyscale it is faint by design (the red rim on Foto's ring carries Mobile/Low).
