# Lumen ac6da95 playtest report: art + audio drop, mobile, collision (fun first)

**Build:** main **ac6da95**, verified byte-identical with live https://lumen-shade-game.pvnick.workers.dev before testing.
**Played:** Tue Dec 1 2026, 12:10 AM to about 1:40 AM EST.
**Rig:** headless Chrome (puppeteer-core, SwiftShader) in `?capture` fixed-step mode, with real key and real CDP touch events plus `window.__game` hooks. Audio was logged through WebAudio hooks and recorded for real through a MediaRecorder tap on the master bus.
**Judges:**
- **Gemini Neon** (`gemini-4-neon-high` via Antigravity `agy --print`, read-only prompt, no `--dangerously-skip-permissions`, cwd = a folder holding only the contact sheets) judged four sheets: mobile, collision, art states, cottages. Raw output: `ac6da95/review/neon/review_*.md`.
- **Grok Bot** (this playtester) ran and measured everything, viewed every image, checked Neon's claims against game state, and wrote the rankings.

All paths below are relative to `playtest/ac6da95/` on branch `playtest`. Screenshots in the repo are JPG; the scripts that made them are in `scripts/`.

---

## Top fun improvements and mobile blockers (ranked by impact)

1. **Landscape phones cannot start the game. [Coder]**
   - At 844×390 (iPhone) and 915×412 (Pixel) the title panel is 576 px tall and centred, so its top sits at y −93 and Play/Levels are below the fold. Swipes and scroll gestures don't scroll it (`overflow` is clipped, and touch handlers swallow the pan).
   - The Levels menu has the same problem: top −117, bottom 507 on a 390 px screen, and **Close is off-screen**.
   - Fix: `max-height:100dvh; overflow-y:auto; touch-action:pan-y` on `#title` and the Levels panel, with a sticky button row. Better still, a compact landscape layout (two columns).
   - Shots: `shots-annotated/M1_landscape_title_no_play.jpg`, `M2_landscape_levels_menu.jpg`, `mobile/iphone-landscape_title_after_swipe.jpg`.
2. **Danger is silent: no audio telegraph before Foto goes dark. [Sound][Coder]**
   - Measured by idling Foto in shade (`logs/telegraph.json`):
     - Tutorial deep shade: death at **4.3 s** with zero cues.
     - Canopy floor: death at 8.5 s with zero cues.
     - Temple entrance: death at 10.1 s with zero cues.
     - Prism Hollow dapple: `tick` only starts at meter 11%, 3.8 s before death.
   - On the Isles, `warn` and `creep` do fire, but at t = 0.03 s, stacked on `open` while the intro card is still up. Death comes 6.6 s later with nothing in between. That is the loudest moment of the level and tells the player nothing they can act on.
   - `tick` also behaves inconsistently. In the Temple it is silent on the first life, then ticks every second from meter 100 after a rekindle, so it reads as a countdown, not a warning.
   - Fix: a low-meter heartbeat or dimming pad that starts at about 40%, speeds up below 20%, and is ducked under music. Fire `warn` when shade actually begins to reach Foto, not on level entry.
3. **No touch path to sprint, restart, levels or quality; on-screen copy still says R/L/Q/E/Shift. [Coder]**
   - The HUD has no `#levelsBtn` (the size is 0 on every device). `#qual` is a label, not a button. There is no sprint input.
   - Phones also **default to High** (bloom composer, DPR capped at 1.5), with no auto-Low and no way to switch by touch.
   - Fix:
     - add a 44 px pause button holding Levels, Restart, Quality and Audio;
     - sprint at full stick deflection;
     - swap the key hints for touch wording when `matchMedia('(pointer:coarse)')`;
     - default to Low on coarse pointers.
   - Shot: `shots-annotated/M3_portrait_hud_keyboard_copy.jpg`.
4. **Drifting Isles ground flickers (z-fighting), confirmed. [Coder][Art]** See the [Isles flicker](#drifting-isles-ground-flicker-confirmed) section.
   - The seven pale `d8f0c8` island-top BoxGeometry slabs render 0.4–0.5 mm under the new `Island_A/B_LOD1` grass (`Isl_Grass`) art. Some instances are exactly coplanar.
   - The flicker is on High and Low and at any time of day. It is worst while the camera moves at close and mid distance. It is not shadow acne.
   - Fix: hide the proxy boxes (`visible=false`) or drop them 5 cm, and keep them as colliders only.
   - Shots: `shots-annotated/C1_isles_zfight_heat.jpg`, `flicker/zf_strip_high_back.jpg`, clips `flicker/clip_zf_high_back.webm`, `clip_zf_low_eve.webm`.
5. **Isles: the visible grass rim runs 1.5–2.5 m past the colliders, so Foto falls through "solid" grass, including at the goal isle. [Level Designer][Coder]**
   - Neon ranks this as the worst trust breaker: *"Falling to your death through solid-looking grass at the goal destroys player trust instantly."*
   - Fix: grow the colliders to the art silhouette, or trim the skirt.
   - Shot: `shots-annotated/C2_isles_falls_through_visible_grass.jpg`.
6. **Elder Canopy start is a white-out on High. [Art][Coder]**
   - Pale leaves plus the new bloom blow out 24–32% of the centre of the screen in sun and dapple, and the forest floor is still a white void (B10).
   - Neon: *"Sun (#4) and dapple (#5) are whiteouts; only shade (#6) reads clearly."*
   - Fix: raise the bloom threshold to about 0.9 luminance and/or cap the albedo of the pale leaf material. Clamp Foto's glow when the camera is close: Foto's halo covers 40–60% of the frame in tight spots.
   - Shot: `shots-annotated/A1_canopy_bloom_blowout.jpg`.
7. **Light-state readability: dapple reads like shade almost everywhere. [Art]**
   - In the Vale, sun versus cottage shade reads crisply, but dapple is a thin edge you can't tell from shade.
   - In Prism, shade shows bright cyan floor glows that read as "safe light" (a Neon claim, plausible but unverified; Grok confirmed only that sun and dapple look the same dim purple).
   - Temple louvers are thin zebra stripes that shimmer at phone sizes.
   - Fix: a warm gold tint for sun, a distinct leafy pattern for dapple, and a cooler, deeper tint for shade.
   - Shots: `review/sheet_art_states.jpg`, `art/states_L*_*.jpg`.
8. **The tutorial terrain slab buries Foto in the first minute. [Level Designer]**
   - A green terrain mound rises through the stone corridor floor at (5030, 15.5) and (5006, 14.5). Foto walks into it up to his head.
   - Shot: `shots-annotated/C3_tutorial_terrain_slab.jpg`.
9. **The level intro card can't be dismissed by tap, and in landscape it covers the stick and buttons for 9 s. [Coder][Level Designer]**
   - Fix: tap to dismiss, and cut the card to two lines.
   - Shot: `shots-annotated/M4_landscape_card_over_controls.jpg`.
10. **Wrong surface footsteps undercut the new SFX. [Sound][Coder]**
    - The tutorial cobble corridor plays **grass**.
    - Isles grass plays **cloud**.
    - Prism Hollow plays **crystal** on every surface, including stone and dirt.
    - Surface lookup seems to be per-world, not per-material.
    - Fix: tag surfaces per collider or per material.
11. **Lamp rest is silent outside the Vale. [Sound]**
    - The maze lamp wait (E) has no audio; `lamp-rest` plays only in the Vale. The time-skip has no aural "whoosh", so it feels broken.
12. **Mobile performance risk: the Elder Canopy sim and Vale draw calls. [Coder][Art]**
    - At 4× CPU throttle the Canopy simulation alone takes 22–25 ms per frame, which already misses 60 fps.
    - The Vale issues about 1,100 draw calls and 1.1–1.6 M triangles.
    - Phones default to High with bloom.
    - See the Mobile section's FPS table. SwiftShader can't give real-phone FPS.
13. **Mobile HUD overlaps and safe areas. [Coder][Art]**
    - Portrait: the sun dial sits over the meter and status.
    - Every orientation: Jump/Rest sit over `#qual`.
    - Portrait: the stick sits over `#dist`.
    - There are no `env(safe-area-inset-*)` paddings, so the top HUD hugs the notch and Dynamic Island, and the bottom hints hug the home indicator.
    - Fonts run 12–22 px; `evLine`, `qual`, `meterLabel` and the music label are 12 px.

What got better in ac6da95:
- Music crossfades are clean and equal-power (about 1.8 s), with no pops, even when switching worlds four times in 1.2 s (`audio2/audio_rapid_switch.png`).
- Ambience mutes correctly with M.
- The Vale cottages read well at storybook scale: Foto is 1/3–1/4 of door height.
- The canopyWait fix holds.
- Prism has no soft-locks (384 runs).
- Every level can be completed by touch.

---

## Bugs

### New in ac6da95

| # | Sev | Level | Bug | Evidence |
|---|---|---|---|---|
| N1 | MAJOR (mobile) | Title, Levels menu | Landscape: Play/Levels/Close are off-screen and can't be scrolled to, so the game can't be started or the menu closed by touch | `mobile/*landscape_title*.jpg`, `*landscape_levels_menu.jpg`, `mobile/*-landscape.json` |
| N2 | MAJOR (visual) | Drifting Isles | Ground z-fighting between the island-top boxes and the new Island_A/B_LOD1 grass | Isles flicker section |
| N3 | MAJOR | Drifting Isles | Visible grass extends 1.5–2.5 m past the colliders, so Foto falls through apparent ground (goal isle, isle at z 32) | `collision/shots/L5_goal_isle_edge_*.jpg`, `L5_isle32_edge_*.jpg` |
| N4 | MAJOR (feel) | Tutorial | A terrain slab pokes through the corridor floor, burying Foto | `collision/shots/L1_terrain_sink_*.jpg` |
| N5 | MAJOR (audio) | Tutorial, Canopy, Temple | No danger cue before death (Prism only at 11%); Isles `warn`/`creep` fire at level entry | `logs/telegraph.json` |
| N6 | MINOR (mobile) | All | No touch sprint, restart, levels or quality; keyboard copy; High by default on phones | `mobile/*.json` `controls` |
| N7 | MINOR (mobile) | All | Intro card can't be tapped away; it overlaps the controls in landscape | `mobile/*landscape_tutorial_card.jpg` |
| N8 | MINOR | Elder Canopy | Floor terrain sinks Foto up to 0.76 m (x 956–1043, z 4–11) | `collision/shots/L2_floor_terrain_sink*.jpg`, `shots-annotated/C4_canopy_floor_sink.jpg` |
| N9 | MINOR | Canopy, Isles | Walk-through rocks: Canopy Rock_C (997, −9), Rock_A (982, 48.5); Isles rocks (3973, 44.5) | `collision/shots/L2_rock*_walkthrough*.jpg`, `L5_rock_*.jpg` |
| N10 | MINOR (audio) | Tutorial, Isles, Prism | Wrong footstep surface (cobble→grass, grass→cloud, all→crystal) | `audio2/audio_log.json` `starts[].surf` |
| N11 | MINOR (audio) | Mazes | Lamp rest has no SFX outside the Vale | `audio2/audio_log.json` |
| N12 | MINOR (visual) | Elder Canopy (High) | Pale leaves plus bloom blow out 24–32% of the centre screen at start/sun/dapple | `shots-annotated/A1_canopy_bloom_blowout.jpg` |
| N13 | MINOR | Temple | Sundial-court sand renders 0.3 m above physics (3046–3059, 11–23), so Foto wades in it | `collision/shots/L4_sundial_sand_*.jpg` |
| N14 | COSMETIC | Sunlit Vale | Cottage roofs are 8 m but the gameplay occluder tops out at about 5 m, so the visual and analytic shadows can disagree near tall roofs; cottage 6's eave overlaps a pole | `art/eaves.json`, `logs/cottage_bounds.json` |
| N15 | COSMETIC | Vale, Canopy | Minor clipping: Vale dodecahedron rocks (21.5, 28), plank/box (15.5, 23.5), mushroom shelves, Canopy bridge rope gaps | `collision/shots/L0_*.jpg`, `L2_bridge_rope_start.jpg`, `L2_mushroom_shelf.jpg` |
| N16 | COSMETIC | Temple | Plane 95×50 and 420×420 are coplanar at 2 cm, a possible distant flicker | `collision/c2_L4.json` |
| N17 | COSMETIC (mobile) | All | HUD overlaps (sun dial over meter, Jump over qual, stick over dist); no safe-area insets | `mobile/*.json` `overlaps` |
| N18 | MINOR (mobile perf) | Elder Canopy, Vale | Canopy sim 22–25 ms/frame at 4× throttle; Vale 1,100 draw calls / 1.1–1.6 M tris; phones default to High | `logs/sim_cost.json` |

### Known bugs (not refiled): do they still reproduce on ac6da95?

| Bug | Status |
|---|---|
| B1: Level menu during the death beat unpauses the game | **Still reproduces** (`shots/menu_while_dead*.jpg`) |
| B2: Isles kills Foto during the intro card | **Still reproduces.** Death at 6.6 s, card is 9 s, and the new `warn` + `creep` cues now also fire at t = 0 |
| B3: Prism crystal door collision/visual desync | **Still reproduces.** Collision is open while the mesh alpha is 0.1 (`logs/flows2.log` doorSync) |
| B4: Space on the Vale death screen also jumps on respawn | **Still reproduces** |
| B5: Vale E at a lamp before late afternoon gives no feedback | **Still reproduces** |
| B6: Event line blank overnight | **Still reproduces** (sundialNight shows empty strings at f 0.9–1.24) |
| B10: Canopy floor white void on High | **Still reproduces**, now made worse by bloom on the pale leaves |
| v6.1 fun fix "canopyWait" | **Holds.** Foto stops waiting when the west bridges come into sun |

---

## Mobile

**Method:**
- `scripts/mobile.mjs`: puppeteer with `isMobile` and `hasTouch` at the real DPR.
- Real CDP `Input.dispatchTouchEvent` on `#stick` (drag), `#tJump`, `#tUse`, `#tRest`, and taps on menus.
- Each level was driven to the win with touch only: the solver path was replayed as stick angles, and the Vale used a waypoint walk.
- Data: `mobile/<device>.json`. Screenshots: `mobile/<device>_L*_start.jpg`, `_end.jpg`, `_title.jpg`, `_levels_menu.jpg`, `_tutorial_card.jpg`, `_vale_dead.jpg`.

### Level × orientation (completed by touch)

| Level | iPhone 390×844 portrait | iPhone 844×390 landscape | Pixel 412×915 portrait | Pixel 915×412 landscape |
|---|---|---|---|---|
| Sunlit Vale (0) | PASS | PASS* | PASS | PASS* |
| Tutorial: First Light (1) | PASS | PASS* | PASS | PASS* |
| Elder Canopy (2) | PASS | PASS* | PASS | PASS* |
| Prism Hollow (3) | PASS | PASS* | PASS | PASS* |
| Temple of the Sundial (4) | PASS | PASS* | PASS | PASS* |
| Drifting Isles (5) | PASS | PASS* | PASS | PASS* |
| Start the game from the title by touch | PASS | **FAIL** (Play off-screen) | PASS | **FAIL** |
| Close the Levels menu by touch | PASS | **FAIL** (Close off-screen) | PASS | **FAIL** |

\* After the level was started with a JS fallback (`__game.startGame`). Once in play, every level in landscape was completed by touch with 0 deaths, and the end-screen Next and Levels buttons were reachable. A real landscape player is stuck at the title (N1).

### Controls reachable?

| Control | Portrait | Landscape | Notes |
|---|---|---|---|
| Stick `#stick` 132 px | yes | yes | Overlaps `#dist` in portrait; overlaps the level card for 9 s in landscape |
| Jump `#tJump` 90 px | yes | yes | Covers `#qual` |
| Use `#tUse`, Rest `#tRest` 60 px | yes | yes | Rest covers `#qual` |
| Camera drag | yes | yes | Yaw −0.54 rad per swipe |
| Mute / music volume | yes | yes | The volume slider is 16 px tall, which is hard to grab |
| Respawn and Next buttons | yes | yes | |
| Sprint, Restart (R), Levels (L), Quality (Q) | **none** | **none** | No touch equivalent exists |
| Dismiss intro card | **no** | **no** | Keydown or 9 s timeout only |

**HUD readability and safe areas:**
- Font sizes are 12–22 px: status 22, prompt 20, hint 16, clock and dist 13, and evLine, qual, meterLabel and music label 12. The 12 px labels on bright bloom backgrounds are hard to read (Neon agrees).
- No safe-area insets are used. The top HUD sits flush against the notch and Dynamic Island, and the bottom hints sit over the home indicator.
- Portrait: the sun dial overlaps the meter and status label.
- Shots: `shots-annotated/M3_portrait_hud_keyboard_copy.jpg`, `M4_landscape_card_over_controls.jpg`, `review/sheet_mobile.jpg`.

**Load:** 4.3–4.6 s from navigation to the Play button being ready (no throttle).

### FPS (rAF timing)

**Caveat:** the box renders with SwiftShader (software GL) on a shared, loaded CPU (load average 7–12). Real-time rAF FPS therefore measured **0.2–3 fps** for every device, quality and throttle, including Low at 390×844 (`logs/fps.log`, `fps2.json`). Those numbers say nothing about a real phone GPU. So I measured what does carry over: CPU sim cost per frame, with and without 4× throttle, and the render load (draw calls and triangles) at an iPhone 390×844 viewport (`scripts/msim.mjs`, `logs/sim_cost.json`).

| Level | Quality | Canvas px | Draw calls | Triangles | Sim ms/frame at 1× | Sim ms/frame at **4× CPU throttle** |
|---|---|---|---|---|---|---|
| Sunlit Vale | Low | 390×844 | **1,101** | **1.10 M** | 1.35 | 4.9 |
| Sunlit Vale | High (phone default) | 585×1266 (DPR capped 1.5) + bloom | **1,133** | **1.62 M** | 1.26 | 5.2 |
| Elder Canopy | Low | 390×844 | 139 | 0.56 M | 4.7 | **22.1** |
| Elder Canopy | High | 585×1266 + bloom | 175 | 0.71 M | 6.4 | **25.3** |
| Drifting Isles | Low | 390×844 | 104 | 0.06 M | 0.25 | 1.0 |
| Drifting Isles | High | 585×1266 + bloom | 122 | 0.19 M | 0.28 | 1.4 |

What this means for phones:
- **Elder Canopy is CPU-bound at 4× throttle.** The sim alone takes 22–25 ms per frame, past the 16.7 ms budget for 60 fps, before any rendering. A mid-range phone will drop to roughly 30–40 fps or lower there. This is the gameplay simulation, likely exposure raycasts against the canopy occluders. **[Coder]**
- **The Vale's draw-call count (about 1,100) is a mobile GPU risk.** Typical phone budgets are about 200–300 calls. The 1.1–1.6 M triangles come mostly from the cottages and foliage, which aren't instanced or merged. **[Coder][Art]**
- **Phones default to High:** bloom composer at 1.5× DPR (585×1266), with no auto-Low and no touch toggle. **[Coder]**
- The Isles are light on every axis.

Real-device FPS still needs a pass on hardware, or on a box with a GPU.

---

## Collision

**Method** (`scripts/collision2.mjs`, `canalyze.py`, `collshots.mjs`; data in `collision/c2_L*.json`, mobile reruns in `c2_mobile_L{1,4,5}.json`):
1. **Rendered vs physics height grid.** Every opaque rendered triangle in each world (instances expanded) was baked into a 1 m xz grid and ray-cast top-down, then compared with `findGround` physics at the same point.
   - Classes: `sink` (render above physics), `float`, `hole-fall`/`hole-drop` (render with no physics), `clip`, `inside`, `coplanar`.
2. **Collider drives.** For each prop and collider, Foto was driven at it from 4–8 directions at walk and sprint, logging penetration, vertical velocity, step pops over 0.3 m and jitter.
3. **Spot shots.** Each candidate spot was confirmed with a drive and a screenshot.
4. **Mobile emulation** (390×844 touch) was re-run on L1, L4 and L5. Results were identical; physics doesn't depend on viewport.

Totals: no collider penetrations beyond 0.36 m, **0 step pops, 0 jitter events** on any slope or step, and stable vertical velocity on every ramp. The problems are all *render vs physics* mismatches.

| Rank | Sev | Level | Coordinates (x, z) | Issue | Shot |
|---|---|---|---|---|---|
| 1 | High | Drifting Isles | island tops, y 19.7 / 11.7 | Z-fighting: box tops vs `Island_A/B_LOD1` 0.4–0.5 mm apart, some exactly coplanar | `shots-annotated/C1_isles_zfight_heat.jpg` |
| 2 | High | Drifting Isles | goal isle rim (4010, 98 ±8); isle at (4000, 32) | Visible grass 1.5–2.5 m past the collider, so Foto falls through apparent ground (hole-fall 21,910 cells) | `collision/shots/L5_goal_isle_edge_drive.jpg`, `_t3`, `_t12`, `L5_isle32_edge_*.jpg`, `shots-annotated/C2_*.jpg` |
| 3 | High | Tutorial | (5030, 15.5), (5006, 14.5) | Terrain slab rises through the corridor and buries Foto | `collision/shots/L1_terrain_sink_east.jpg`, `_west`, `_wide`, `shots-annotated/C3_*.jpg` |
| 4 | Med | Elder Canopy | x 956–1043, z 4–11 | Floor terrain sits up to 0.76 m above physics, so Foto sinks to the chest | `collision/shots/L2_floor_terrain_sink*.jpg`, `L2_floor_sink_wide.jpg`, `shots-annotated/C4_*.jpg` |
| 5 | Med | Elder Canopy | Rock_C (997, −9); Rock_A (982, 48.5) | No collider: Foto walks into hollow rocks and the camera sees inside | `collision/shots/L2_rockC_walkthrough*.jpg`, `L2_rockA_walkthrough.jpg` |
| 6 | Med | Drifting Isles | (3973, 44.5) | Rock without a collider, walk-through | `collision/shots/L5_rock_inside_*.jpg`, `L5_rock_walkthrough_wide.jpg` |
| 7 | Med | Temple | x 3046–3059, z 11–23 | Sundial sand is 0.3 m above physics, so Foto wades | `collision/shots/L4_sundial_sand_sink.jpg`, `_wide` |
| 8 | Low | Sunlit Vale | (21.5, 28) | Low dodecahedron rocks, walk-through | `collision/shots/L0_lowrock_dodeca.jpg`, `shots-annotated/C5_vale_rock_walkthrough.jpg` |
| 9 | Low | Sunlit Vale | (15.5, 23.5) | Plank/box clip (sinks about 0.2 m) | `collision/shots/L0_box1x1_clip.jpg` |
| 10 | Low | Elder Canopy | bridge starts, mushroom shelves | Rope gaps, and the mushroom shelf visual sits off its collider | `collision/shots/L2_bridge_rope_start.jpg`, `L2_mushroom_shelf.jpg` |
| 11 | Low | Temple | world floor | Plane 95×50 vs 420×420 coplanar at 2 cm (distant flicker risk) | `collision/c2_L4.json` |
| 12 | Info | Vale, Temple | wall tops, roofs, cone roof 12 m | "Inside" cells that can't be reached (double-jump max 2.25 m); cottage roofs are walkable only by teleport | `collision/shots/L0_cottage*_*.jpg`, `L0_cone_roof_12m.jpg`, `L4_box*.jpg` |

Known false positives (not filed): Prism cave ceilings (`inside` 2,807 cells), and walking under raised platforms.

---

## Drifting Isles ground flicker (confirmed)

**Verdict:** yes, the reported flicker reproduces on the live build (= ac6da95). It is **z-fighting**, not shadow acne.

**Meshes:**
- Seven procedural island-top `BoxGeometry` slabs (`MeshStandardMaterial`, colour `#d8f0c8`, textured, no `polygonOffset`). Positions:
  - (4000, 19.7, 0), w 14
  - (4000, 19.7, 32), w 14
  - (3972, 19.7, 40), w 12
  - (3972, 19.7, 68), w 12
  - (4015, 11.7, 44), w 12
  - (4015, 11.7, 68), w 12
  - (4010, 19.7, 98), w 16
- These fight the new `Island_A_LOD1` / `Island_B_LOD1` grass tops (material `Isl_Grass`). The surfaces are 0.4–0.5 mm apart, and some instances are exactly coplanar.
- Data: `flicker/zf/boxes.json`.

**How it was isolated:**
- Per-pixel masks of what changes when the boxes are hidden versus shown (`flicker/zf/<q_view>/mask_*.jpg`).
- Frame-to-frame flip heatmaps during a slow orbit (`zf_heat.jpg`).
- Strobing pixels concentrate inside the box mask: up to **10–12% of masked pixels flip per frame**, against 0.4–3% outside it.
- The strip `flicker/zf_strip_high_back.jpg` shows the ground alternating pale (box) and green (island grass) across consecutive frames.

**When it happens** (`flicker/zf/zf.json`, `flicker/*/heat.jpg`):

| Condition | Result |
|---|---|
| Camera moving (orbit or walk) vs still | Strong while moving; still frames are stable but show a frozen pale/green patchwork |
| Camera distance and angle | Worst at close and mid distance (4–10 m, pitch 0.15–0.35). Looking back toward the start (yaw π) is worst: 10.3% of the mask flips. From overhead at 18–20 m it is gone on High (0.07% mask) |
| Time of day | Present at morning, midday and evening. Evening on Low is high, because a low sun sharpens the colour difference |
| High | Present (fwd 4.2%, back 10.3%, side 12.3% of mask) |
| Low / `?q=low` | Present; the mask is larger on Low (30–35% of the screen) because Low drops the grass cards that partly cover it. It still shows from overhead at 18 m (9% mask) |
| Shadows off (`NOSHADOW`) | No change, so it is not shadow acne |

A separate, milder effect: the grass tufts shimmer from aliasing, more on High. They aren't the reported flicker, but they add to the "busy ground" feel.

**Clips and stills:**
- `flicker/clip_zf_high_back.webm` and `clip_zf_low_eve.webm`
- `flicker/clip_zf_*_crop.gif`
- `flicker/zf_strip_high_back.jpg`
- `shots-annotated/C1_isles_zfight_heat.jpg`

**Fix [Coder]:** set the proxy boxes to `visible=false` and keep them only as colliders, or lower their tops 2–5 cm under the art. Also check the Temple coplanar planes (N16).

---

## Art (new drop)

- **Bloom on pale leaves (Elder Canopy, High):** blows out 24–32% of the centre screen at start, sun and dapple (`art/states_L2_*.jpg`, `shots-annotated/A1_*.jpg`). B10's white floor is still there.
- **Foto's glow:** dominates close-ups (Neon: "flashbang", 40–60% of the frame in tight spots).
- **Cottage eaves (Sunlit Vale, 13 cottages):**
  - Front and side shots: `art/cottage_*_{front,side}.jpg`.
  - Bounds: `logs/cottage_bounds.json`, `art/eaves.json`.
  - Only one real eave overlap: cottage 6 over a pole.
  - The roofs are about 8 m tall, but the shade occluder tops out at about 5 m, so the drawn and computed shadows can disagree near tall roofs.
  - The cottages read well at storybook scale.
- **Light/dapple/shade readability** (`review/sheet_art_states.jpg`):
  - Vale: sun vs shade is good; dapple is hard to tell from shade.
  - Canopy: sun and dapple are white-outs.
  - Prism: sun and dapple look alike.
  - Temple: thin louver stripes.
  - Isles: pale stone erases the light edges.

## Audio (new drop)

Instrumented with a WebAudio hook log plus a real MediaRecorder capture of the master mix: `audio2/audio_log.json`, `audio2/mix.webm`, timeline `audio2/audio_timeline.png`, crossfade zoom `audio2/audio_rapid_switch.png`, spectrogram `audio2/audio_spectrogram.png`. The first run in `audio/` was CPU-starved and is kept for reference.

- **Music crossfades:** equal-power, about 1.8 s, and the sum stays near 1 with no gap or pop. A rapid 1→3→5→2 switch at 300 ms intervals overlaps cleanly and settles on the right track. No generic `day.mp3` plays before the world track.
- **Ambience:** sits on its own bus under master (about 0.36–0.38). It follows the world crossfade and mutes with M.
- **Surface footsteps:** wrong in three places (N10). The Vale grass, wood and stone are right.
- **New SFX:**
  - `open` and `warn` at level entry is the loudest event in the mix.
  - Lamp rest is silent in the mazes (N11).
  - Rekindle and die are clear.
- **Do warn and creep telegraph danger?** **No** (N5; table in `logs/telegraph.json`).

| Scenario | Death at | Cues before death |
|---|---|---|
| Tutorial deep shade | 4.3 s | none |
| Elder Canopy floor | 8.5 s | none |
| Temple entrance | 10.1 s | none (after rekindle, `tick` plays every 1 s from meter 100) |
| Prism Hollow dapple | 33.5 s | `tick` from meter 11.4% (3.8 s before death) |
| Drifting Isles start | 6.6 s | `warn` and `creep` at 0.03–0.27 s (level entry, under the card), then nothing |
| Vale at night | no death in 120 s | n/a |

## Prism soft-lock audit (finished)

384 runs covering every start checkpoint, all 16 switch states and start times across the day: **0 soft-locks**. Longest time to goal is 196 s (maze start, switches 00, start f 0.52). Log: `logs/audit_prism.log`.

## Multimodal review details

Gemini Neon (`gemini-4-neon-high`) judged:

| Sheet | Neon's top calls | Kept / dropped |
|---|---|---|
| `review/sheet_mobile.jpg` | Landscape menus trap players; no touch Restart/Levels/Sprint/Quality; controls shown over modals; text-wall intros; no safe areas | Kept everything Grok measured. "Controls stay active over modals" was **not verified** by Grok |
| `review/sheet_collision.jpg` | Ranked Isles false grass > tutorial slab > Canopy burial/Rock_C > Isles shimmer > Temple sand > Vale rocks; "players will clearly read this as distracting ground flicker" | Kept; the ranking matches Grok's except that Grok puts the z-fight first because it shows constantly |
| `review/sheet_art_states.jpg` | Canopy white-out; Foto glow; dapple ≈ shade; Prism shade cyan glows look "safe"; Temple zebra louvers | Kept. The Prism cyan claim is plausible but unverified. "Camera clipping into walls" was **dropped**: it was a framing artifact of the capture camera |
| `review/sheet_cottages.jpg` | "5 of 9 tiles broken" by eave clipping | Mostly **dropped**: the fixed capture camera was placed inside neighbouring cottages, which is not gameplay framing. The eaves bake found only one real overlap (cottage 6 / pole). Kept: storybook scale and the lack of village guidance or lit windows |

## Build verification and replays

- ac6da95 is byte-identical with the live deploy.
- Solver replays for L1 and L2: PASS with 0 deaths (`logs/replay_*.log`).
- Flow checks: `logs/flows2.log`.
- No console errors in any run.
