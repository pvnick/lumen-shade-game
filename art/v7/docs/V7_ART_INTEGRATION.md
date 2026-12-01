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

Total 5,674 tris; 2 textures (stone, temple tile at 512²); 170 KB.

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
- Greyscale test (mobile preset): `preview/shots/A1_greyscale_gamecam.png`, `A1_greyscale_highcam.png`.
  Probe luminance (0–255, greyscale): sun 179–190, open shade 40, umbral wall interior 3–4 with a bright violet-grey rim line
  at every edge (the near probe that lands on the rim/bushes reads 31–53). Before: hedges 25–60, the same range as open shade
  and sunlit leaves. The harness's open shade is darker than the live game's; re-check in the real game once wired.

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
- **Rule note:** `uSwell` grows every band outward by `swell` metres on each side. If the rule swells by 4 m total (2 m each
  side), pass 2. See open question 1.

### A3 telegraphs (2.5–3 s ahead)
| Mover | Call | Drive with |
|---|---|---|
| Cloud / train | (existing cloud mesh + shadow; mobile PCF shadows are already hard-edged) | — |
| Swaying bough (L2) | `fx.leafFall()` → `setTarget(x, z, r)`, `setOn(u)`; `fx.creak(u, dir)` added to the bough's rotation | `u` = 0→1 over the 2.75 s before each swing; target = where the sway band will be at t + 2.75 s |
| Tide (L3) | `fx.tide([w, d])` → `set(levelY, warn)`; tide-stones: `fx.rim(stoneMaterial)` | `warn` 0→1 over the 3 s before the swell |
| Moonpetals (L3) | `fx.moonpetal(model, open)` | open 0→1 at dusk (f > 0.93 / night) |
| Orrery ribs (L4) | crown model + `fx.sectorDecal({ r0, r1: 22.4, width: 80, lead: 33 })` → `set(yaw)` (lead = violet wash + bright leading line on the floor) | rotor yaw; lead 33° = 2.75 s at 1 turn / 30 s |
| Louvres (L5–L6) | `fx.louvre(model).set(open, rattle)` + `umbralBand(...).setOn(closed)` under each span | rattle = 1 in the 1 s before opening |
| Hour-gates (L5) | `Hour_Mark` + `fx.glow(mark, k)` | k from the obelisk shadow tip's distance to the mark |
| Tug-of-war front (L6, L8) | `fx.front({ width, depth, lead: 8 })` → `set(lean, surge)` (4 draw calls incl. a violet floor wash with a bright leading line `lead` m ahead of the edge while `lean` rises); braziers `fx.brazier(model).light()` | lean 0→1 in the 2.75 s before a surge; `.light()` the moment a brazier is lit (blast ring expands 14 m in 1.2 s) |
| Light-bridge (L7) | `k = fx.flicker(u)` → multiply plank opacity / anchor emissive | u 0→1 over the 1.5 s before fading; `fx.glow(anchorCrystal, k)` dims it |
| Drifting islets (L7) | `fx.glow(mossNode, inReach ? 1.4 : 0.2)` or `fx.rim(mossMat, 0xc8ffb0)` | in-reach window |
| Black twin (L7) | `fx.blackTwin({ r })` + `fx.umbralDisc(r)` under it; `setVel(vx, vz)` | mirror mover pose; smoke trails behind |
| Gaze (L8) | `fx.gaze({ rect, pivot, half, lead, pillars })` → `set(angle, dir)` | wedge angle `atan2(-dz, dx)` from the pivot; lead = sweep speed × 2.75 s (27–31° at 9.8–11.4°/s); pillar lee is computed in the shader from the same pillar circles |

### A4 lamps, Foto ring, evil sun (Mobile/Low readability)
- `fx.lampWard(4.5)` replaces the thin ring in `K.lamp` (main.js ~l.807): bright warm band at the ward radius, soft fill and
  turning ticks, drawn above umbral surfaces. One draw call per lamp.
- `fx.patchFotoRing(lightRing.material)` once; then `lightRing.material.userData.setEvil(k)` with k = evil exposure over its
  threshold. Keeps the existing ring and its colour/opacity logic; adds a pulsing red rim.
- `et = fx.evilTint({ cells: 24, cell: 2 })`; `et.patch(material)` on each ground/terrain material (chains existing
  `onBeforeCompile`); call `et.update(Foto.x, Foto.z, (x, z) => evilExposure01(x, z), 6)` at 4–5 Hz (6 rows per call spreads the
  576 samples over 4 calls). Red-violet tint where the evil sun reaches; no extra draw calls; same on every preset.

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
- Evil tint: 1 texture lookup in patched ground shaders; CPU 576 samples per refresh, spread over frames.
- No new post-processing passes. All textures ≤ 512².

## Choices made where the spec was ambiguous
- "Slightly raised 0.1–0.3 m" → a 0.22 m slab plus a see-through veil; the veil is what makes it read as a wall from the
  game camera.
- Hedges: the drain volume is the band rect, the bushes are dressing (wrapped) inside it.
- Eclipse "inhale" never shrinks the footprint (fairness): it is a light/motion pulse.
- Swell is per side (see question 1).
- Louvres are roof slats over the gallery (they shade the floor), not wall shutters.
- Moonpetal is a new small model (Blender cannot re-import the meshopt Flowers_B), styled to match Flowers_B.

## Design review (Neon) and what changed
`neon/review-prompt.txt` / `neon/review-out.txt`: Neon (Antigravity, gemini-4-neon-high) critiqued the first contact shots.
Applied: brighter/thicker rim, darker/steeper veil, ink colour 0x0e0a1c (palette violet-black, not pure black), Counter-Sun
draw order + tighter halo, brighter gaze glare line with a white core, orrery and front floor lead lines, dark outer stroke on
the lamp ward (survives greyscale), bigger brazier flame. Not applied (noted for the Level Designer): open shade vs wall
contrast in ordinary shade (out of scope of A1), making the orrery crown semi-transparent (its ribs are the shade casters).

## Open questions for the Level Designer
1. Eclipse swell: is "walls swell 4 m" per side or total? `uSwell` is per side; pass 2 if total.
2. Ordinary (non-umbral) shade in the greyscale test is luminance ~40 against wall interiors ~3–4; fine here, but should
   ordinary shade be lifted a little in the real game so the two never get close on dim phones?
3. Hedges: OK that the drain footprint is the band rect and the bushes sit inside it (scaled ~0.85)? If the rule uses the
   bush hulls instead, the band rects must match them exactly.
4. Counter-Sun `dir` per level (L5–L8): I default to staging 0.2 rad beside the good sun on the side away from travel; give a
   per-level direction if the story wants it to come from a fixed quarter.
5. Louvres: roof slats over the gallery (they shade the floor) vs wall shutters. I built roof slats.
6. Moonpetal light: purely visual glow, or does it make a small lit/safe area for the rule? (art assumes visual only)
7. Evil-sun tint: show from any exposure > 0, or only above the drain threshold? The API takes 0..1 so either works.
8. Real-game before/after shots for A1 need Lumen Coder's wiring; the numbers above come from the harness.
