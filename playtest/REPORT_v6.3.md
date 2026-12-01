# Lumen v6.3 playtest report

**Build:** https://lumen-shade-game.pvnick.workers.dev. The in-game stamp reads **"v6.3 · 35e6526"** (`v6.3/mobile/*_title.png`). The live bundle matches main **b8fa6db**, built from a clone at `/workspace/lumen-v63-src` (`v6.3/verify/verify.txt`).
**Pass:** desktop and mobile emulation of every level (iPhone 390×844 portrait and landscape, Pixel 412×915 portrait and landscape, CDP touch, safe-area insets), a collision sweep on desktop and mobile, flicker, art, audio, perf, and a Neon multimodal review. All times are ET.

## 1. Top fun improvements (ranked)

1. **[Coder] Hide or disable the touch layer whenever a panel is open (mobile blocker).** With the Levels menu open from the Menu button, `#stick` sits on top of **Close** in all four orientations (elementFromPoint returns "stick"). Sprint covers part of "4. The Drifting Isles". Restart/Gfx/Menu draw over every intro card's header, and the controls stay visible over the solved panel. In portrait, the Levels panel also opens scrolled with Close below the fold. Evidence: `shots-annotated/menu_close_under_stick.jpg`, `logs/menuprobe_*.json`, `mobile/*_menu_from_tMenu.png`.
2. **[Level Designer][Coder] Make the Elder Canopy fair on phones.** On the Mobile preset (the phone default) and on Low, the Canopy is much darker. The High route replayed on Low bottoms out at a **4 % minimum meter, against 25 % on High**. The route the solver builds for Mobile/Low has Foto wait at node Co2, where he drifts off the edge at (980.7, 24.7) and dies at f = 0.53 (`logs/replay_L2_low.log`, `logs/replay_L2_mobile.log`). The Canopy floor is now an instant 'fell' death after 1.4 s; it used to be an 8.5 s drain. Fixes: a lip or collider at Co2 (or move the wait spot inward), the same exposure on every quality, and maybe 3–4 s of floor grace before the gloom kills.
3. **[Coder] Use touch wording everywhere.** The title help is fixed, but phones still show "hold E in the sun to skip" (event line), "Hold E: skip to the next sun window", "Tap E: wait here" (lamp), "then tap E to wait" (tutorial card), "Press E to wait for the next window" (respawn hint) and "Press Enter for the next level" (solved panel). There is no E button; the button is **Rest**. Evidence: `shots-annotated/touch_copy_tap_E_and_buttons_over_card.jpg`, `mobile/iphone-portrait_L3_end.png`.
4. **[Level Designer] Dead waiting is only partly solved.** Hold-to-skip works well in the Tutorial (56 s of game time in 4.7 s real). On the Isles and in the Temple it stops after 0.5–2.7 s, because the start spot falls into shade ("light is leaving") (`logs/skipprobe.json`). Let the skip run while Foto stands at a lamp, or point out the spot to wait on.
5. **[Sound][Coder] The low-meter warning comes too late on fast-drain levels.** It fires at 40 %, which leaves 1.7 s before death in the Tutorial and 1.8 s on the Isles (Temple 4 s, Prism 13 s; `logs/telegraph.json`). Trigger it by seconds left rather than percent (about 4 s), or at 55 %.
6. **[Coder] Restart brings the full intro card back every time.** Restart works (Foto returns to the start), but the card returns too, holding up to 9 s or until a tap. After the first view, show a one-line title instead.
7. **[Art] Prism readability is still weak.** The HUD reads DAPPLED over most of the Prism floor because of the crystal light (`W.def.light`), while the floor looks uniformly dark blue. Sun, dapple and shade stills look alike (`art/states_L3_*.png`, `logs/statecheck.log`). Paint visible crystal-light pools on the floor.
8. **[Coder][Art] Phone HUD legibility.** The phone fonts shrank: meter label 10 px, event line, quality and distance 11 px, clock 12 px. The red "Next: …" event line is hard to read over the bright Isles sky in portrait (`mobile/pixel-portrait_L5_start.png`). Use at least 12–13 px and a light scrim.
9. **[Art] Bloom.** The Canopy floor is no longer white (B10), but on High Foto's glow still blows out close shots and the pale Canopy leaves (`art/states_L2_*.png`).
10. **[Coder] The High preset on a phone is a CPU trap on the Canopy.** Sim is 19–20 ms per frame at 4× throttle, and 30 ms at 6× (see §7). The Gfx button lets players pick High on a phone. Warn or cap it there.

## 2. Verification of the claimed v6.3 fixes

| Claim | Verdict | Evidence |
|---|---|---|
| Isles z-fight (ground flicker) | **Fixed** | No cap boxes remain (`logs/isleszf.log`, boxes 0). Ground-only flicker, ac6da95 → v6.3: High orbit 1.49 → 0.78 %, High walk 3.9 → 1.4 %, d4 1.4 → 0.08 %, High toggled to Low 3.86 → 0.008 %, Low 0.13 → 0.001 % (`logs/flicker_ground.log`, `flicker/compare/zf_*.png`). What's left is grass-blade shimmer. |
| Isles grass you fell through | **Fixed** (one small overhang left) | On 6 of 7 islands the visual edge is within ±0.15 m of the collider (`collision/isleedge_{high,low}.json`). Isle (4015, 68), facing 90°: the visual extends 1.05 m past physics (z 74.1–75.15) on the procedural drifting-isles mesh. Low severity. The t12 "inside the grass" shot is the camera clipping, not a fall-through. |
| Canopy Rock_C and Rock_A, Isles rock | **Fixed** | Foto now stops at the rock surface. Rock_C: 998.51 (was 996.97, the centre). Rock_A: 983.81 (was 982.09). Isles rock: 3971.49 (was 3973.03). The Vale dodecahedron rock is also fixed: 22.64 (was 21.42). `collision/compare/L2_rockC_walkthrough.png`, `logs/canalyze.txt` |
| Temple sand and coplanar planes | **Fixed** | Coplanar 3118 → 0, clip 208 → 35, hole-drop 766 → 240 (`logs/canalyze.txt`, `collision/compare/L4_sundial_sand_sink.png`) |
| Vale plank | **Still there** | The box/plank at x 13.5–17.5, z 21.5–25.5 still clips 0.24–0.25 m (BoxGeometry 1×1×1). `collision/compare/L0_box1x1_clip.png` |
| Canopy rope and mushroom | **Partly fixed** | Mushroom fixed (`collision/compare/L2_mushroom_shelf.png`). The rope still clips 0.72 m at (1014.5, 53.5), and so does the lever base at (1018.5, 52.5). Reachable clip/inside on the Canopy went from 188 to 6. |
| Tutorial mound | **Fixed** | Clip 64 → 0; reachable clip/inside 39 → 3 (`collision/compare/L1_terrain_sink_wide.png`). 0.2 m terrain sinks remain on the raised walk at x ≈ 5010. |
| Canopy floor | **Fixed** (terrain sink) | `collision/compare/L2_floor_sink_wide.png`. Note: touching the floor is now an instant death at 1.4 s (`logs/cardcues_high.json`). |
| Landscape start and menus | **Fixed** | Play is reachable and the panel fits in both landscape devices (`mobile/*-landscape_title.png`) |
| Mobile preset | **Fixed** | Picked automatically on touch devices (quality 'mobile'). Gfx cycles mobile → low → high → mobile. |
| Tapping away the intro card | **Fixed** | A tap dismisses it. The clock and drain stay frozen while it's up (df 0). `mobile/*.json` |
| Safe areas | **Fixed** | Emulated insets are honoured: portrait stick bottom 64 = 30 + 34; landscape left edge at 63/71. `mobile/*.json` |
| B1 menu while dead | **Fixed** | Stays dead/paused and Foto doesn't move (`logs/flows.log`) |
| B2 card holds the clock | **Fixed** | Clock delta 0 under the card |
| B3 Prism door invisible wall | **Fixed** | The collider is only active while door.a < 0.7, matching the mesh (`shots/prism_door_invisible_wall.png`, `logs/flows2.log`) |
| B4 jump on respawn | **Fixed** | `logs/flows2.log` |
| B5 rest hint | **Fixed** | Hint reads "Foto can rest here from late afternoon." |
| B6 overnight event line | **Fixed** | The countdown shows overnight |
| B10 white Canopy floor | **Fixed** (bloom still strong on High) | `art/states_L2_*.png` |
| Footstep surface tags | **Fixed** (Vale partly) | Tutorial plays stone, Isles grass plays on Isl_Grass, Prism crystal only on crystal tiles. In the Vale, stepping stones and sand columns still play grass (`logs/surfaces_high.json`). |
| Warn cue | **Fixed** (lead time short) | It now plays on every level at about 40 % (§1 item 5) |
| Warn/creep under the intro card | **Fixed** (sound) / **partly** (text) | Isles warn/creep play at 9.03 s, as the card leaves; only 'open' fires under the card. The "⚠ A cloud is coming" hint text is still visible under the Isles card. |
| Touch Sprint | **Fixed** | Holding it covers ×1.61 the distance |
| Touch Restart | **Fixed** | Returns Foto to the start, but re-shows the card (§1 item 6) |
| Leftover 'E' in the start help | **Fixed** on the title / **still there** elsewhere | §1 item 3 |
| Perf: Vale draw calls ≈ 224 | **Fixed** | 219–256 on Mobile (was 1101–1133), 301–318 on High (§7) |
| Perf: Canopy sim at 4× ≈ 4.5 ms | **Fixed on Mobile/Low** / **not on High** | Mobile 3.5–4.1 ms, Low 3.8–3.9 ms; **High 18.6–19.9 ms** (was 22–25) |

**v6.1 fun proposals**

| Proposal | Status |
|---|---|
| Dead waiting | Partly addressed (hold-to-skip; it breaks off on the Isles and in the Temple) |
| Intro clock freeze | Addressed |
| Prism readability | Not really addressed (§1 item 7) |
| Win payoff | Addressed: the solved panel shows the best time and "Never went dark" badges |

## 3. Bugs (new or remaining, ranked)

1. **Major (mobile):** the touch layer sits over modals. The stick covers Close; Sprint covers the Isles entry. You can only get out by tapping Menu again.
2. **Major:** on Mobile/Low the Canopy Co2 wait drifts off the edge. Low/Mobile exposure on the Canopy is darker (minimum meter 4 % against 25 %).
3. Medium: keyboard wording on touch (6 strings, §1 item 3).
4. Medium: the portrait Levels panel opens scrolled, with its title cut off and Close off-screen at first.
5. Medium: on the High preset the Canopy sim is still about 19 ms per frame at 4×.
6. Low: Restart re-shows the intro card. The touch controls show over the solved panel and the death screen.
7. Low: Isle (4015, 68) has a 1.05 m visual overhang past the collider. The Vale plank clips 0.24 m. The Canopy rope clips 0.72 m and the lever base clips too. 0.2 m tutorial sinks at x ≈ 5010.
8. Low: on the Isles, the warn hint text shows under the intro card.
9. Low: the camera passes through the big yellow flower clumps at the Isles start. This drives a 35 % full-scene flicker number during the orbit; stills show 0.2 %.
10. Low: at 960×540 on desktop, the bottom-centre hint overlaps the bottom-right level/distance line (`art/states_L3_sun.png`).
11. Info: in the Vale, stepping stones and sand columns play grass footsteps. The canopyWait flow test didn't start a wait, so it's inconclusive (lamp waits elsewhere work, waitPct 97–98).

## 4. Mobile

The Mobile preset was picked automatically on every device. Every level was played to the goal with real CDP touch (stick, Jump, Sprint, Use, Rest).

| Level | iPhone portrait | iPhone landscape | Pixel portrait | Pixel landscape |
|---|---|---|---|---|
| L0 Sunlit Vale | PASS | PASS | PASS | PASS |
| L1 Tutorial | PASS | PASS | PASS | PASS |
| L2 Elder Canopy | PASS* | PASS* | PASS* | PASS* |
| L3 Prism Hollow | PASS | PASS | PASS | PASS |
| L4 Temple | PASS | PASS | PASS | PASS |
| L5 Drifting Isles | PASS | PASS | PASS | PASS |

\* The Canopy passes on the High-quality route (`<dev>_L2highplan.json`). The Mobile/Low route falls at Co2 (bug 2).

Other mobile checks:
- **New buttons:** Sprint ×1.61. Restart works. Gfx cycles correctly. Menu toggles the Levels list.
- **Audio:** the first tap on Play unlocks audio (AudioContext 'running'; four loops start: day, night, shade, ambience and music; `logs/mobaudio.json`).
- **HUD and safe areas:** the insets are respected. The overlaps found are the card with the top buttons, the card with the stick/Jump/Use in landscape, and clock with sunDial (by design).
- **Screenshots:** `mobile/<device>_{title,tutorial_card,menu_*,L*_start,L*_end,after_restart,vale_dead}.png`, `shots-annotated/`.

## 5. Collision (desktop and mobile)

The sweep uses `collision2.mjs` (triangle bake on a 1 m grid plus a vertical-ray query). Results are in `collision/c2_*.json` and the summary in `logs/canalyze.txt` (ac6da95 baseline: `logs/canalyze_ac6da95.txt`). Mobile physics matches desktop (`collision/c2_mobile_*.json`). There are no collider penetrations except two in L4, no step pops and no jitter.

| # | Level | Location (x, z) | Issue | Severity | Shot |
|---|---|---|---|---|---|
| 1 | Canopy | Co2 ≈ (980.7, 24.7) | The Mobile/Low wait drifts off the edge; fall death | Major | `shots/replay_L2_low_end.png` |
| 2 | Isles | (4015, 68), z 74.1–75.15 | Visual 1.05 m past the collider | Low | `collision/shots/L5_isle32_edge_*.png` |
| 3 | Canopy | (1014.5, 53.5) | Rope clips 0.72 m | Low | `collision/compare/L2_bridge_rope_start.png` |
| 4 | Canopy | (1018.5, 52.5) | Lever base clips | Low | — |
| 5 | Vale | x 13.5–17.5, z 21.5–25.5 | Plank/box clips 0.24–0.25 m | Low | `collision/compare/L0_box1x1_clip.png` |
| 6 | Tutorial | x ≈ 5010 raised walk | Terrain sinks 0.2 m | Low | `collision/shots/L1_terrain_sink_*.png` |
| 7 | Isles | Island_A × Island_A, Island_B × Island_B instances | Coplanar overlaps (2225 / 707 cells); no visible flicker after the fix | Info | — |

## 6. Flicker, art and audio

- **Flicker:** Isles ground is fixed (table in §2). The remaining flicker is grass-blade aliasing and the camera inside flower clumps.
- **Art:**
  - Stills in `art/states_L*_{sun,dapple,shade,start}.png`.
  - B10 is fixed.
  - Bloom is still heavy around Foto on High.
  - Prism and Temple sun/dapple reads poorly.
  - Neon called the Canopy's sphere-blob trees placeholder-looking (opinion; kept as a note for [Art]).
- **Audio:**
  - Footstep tags are mostly right (§2).
  - The warn cue now plays on every level.
  - Cues are held back under the card.
  - Audio unlocks from a touch.

## 7. Performance and phone FPS estimate

Measured with `scripts63/msim2.mjs` → `logs/sim_cost.json`:
- **CPU:** sim CPU per frame via `__game.sim` under CDP CPU throttle, on iPhone portrait (390×844) and Pixel landscape (915×412).
- **GPU load:** draw calls and triangles via a WebGL hook, cross-checked against `renderer.info`.

| Level | Mobile calls / tris | Mobile sim ms ×1 / ×4 / ×6 | High calls / tris | High sim ms ×1 / ×4 / ×6 |
|---|---|---|---|---|
| L0 Vale | 244–256 / 1.25 M | 0.5 / 2.2 / 3.4–3.8 | 301–318 / 1.91 M | 1.4–1.6 / 5.8–5.9 / 8.9–9.4 |
| L1 Tutorial | 63–67 / 64 k | 0.1 / 0.4 / 0.3–0.7 | 65–73 / 352 k | 0.3–0.4 / 1.2–1.4 / 2.2–2.6 |
| L2 Canopy | 172–183 / 590 k | 0.9–1.0 / 3.5–4.1 / 5.5–5.6 | 176–187 / 710 k | 4.5–4.7 / 18.6–19.9 / 29.6–30.5 |
| L3 Prism | 72–75 / 23 k | 0.1 / 0.4–0.6 / 0.7–0.9 | 74–76 / 22 k | 0.2 / 0.9–1.2 / 1.4–1.5 |
| L4 Temple | 104–119 / 80 k | 0.2 / 0.8 / 1.2–1.4 | 110–125 / 418 k | 0.6–1.1 / 2.3–2.6 / 3.6–4.2 |
| L5 Isles | 132–136 / 57 k | 0.1 / 0.3–0.4 / 0.6 | 136–142 / 190 k | 0.2–0.3 / 0.9 / 1.5 |

Low is close to Mobile, with 10–20 fewer draw calls (Canopy sim at ×4: 3.8–3.9 ms).

Real-time FPS can't be measured here: the box renders with SwiftShader (software GL), which reads 1–2 fps in real time. That says nothing about a phone.

**Estimate:**
- **Recent iPhone (A15+) or flagship Android (≈ ×1–×2 CPU), Mobile preset:** a steady 60 fps on every level. Sim is under 2 ms and draw calls are under 260. The Vale's 1.25 M triangles are the heaviest load, but at pixel ratio 1 that's fine for these GPUs. With 120 Hz on: 90–120 everywhere except the Vale.
- **Mid-range Android (≈ ×4):**
  - Tutorial, Prism, Temple, Isles: 55–60.
  - Canopy: 45–60. The sim is 4 ms, but there are 180 calls plus bloom.
  - Vale: 30–45. It's GPU and triangle-bound: 1.25 M triangles plus a 1024 shadow pass that draws them again. JS render overhead for about 250 calls is roughly 2–4 ms.
- **Low-end Android (≈ ×6):**
  - Small levels: 30–50.
  - Canopy: 25–35.
  - Vale: 20–30.
- **On the High preset on a phone:** the Canopy becomes CPU-bound. 19–20 ms of sim plus render at ×4 means **about 25–35 fps**, and about 20 fps at ×6. The Vale's 1.9 M triangles push mid-range phones under 30.
- **Biggest remaining win:** cut the Vale's triangle count on Mobile (grass and foliage instancing, LOD), and give the High Canopy sim the same savings Mobile got.

**FPS on a real phone.** The game has no FPS overlay or debug URL flag (`?fps` does nothing). `__game.fps` exists (a 1 s rolling count), but only in the console. To read FPS on the phone itself, use the bookmarklet in `perf/fps_bookmarklet.txt`. It was tested here; it shows "NNfps minNN worstNNms mobile" at the top centre, below the notch (`perf/bookmarklet_overlay.png`).

1. On the phone, bookmark any page. Edit the bookmark: name it **LumenFPS** and replace its URL with the whole single line from `fps_bookmarklet.txt` (it starts with `javascript:`).
2. Open https://lumen-shade-game.pvnick.workers.dev and tap **Play**.
3. Start the overlay:
   - **iPhone Safari:** tap the address bar, then Bookmarks, then LumenFPS.
   - **Android Chrome:** tap the address bar, type `LumenFPS`, and tap the bookmark suggestion. Chrome only runs `javascript:` bookmarks when you pick them from the address bar this way.
   Shortcut to a level: open `https://lumen-shade-game.pvnick.workers.dev/?autoplay&level=N&q=mobile` (N: 0 Vale, 1 Tutorial, 2 Canopy, 3 Prism, 4 Temple, 5 Isles; q can be mobile, low or high), then run the bookmark. These flags already exist in main.js. Audio stays off until the first tap.
4. Play each level for about 30 s. Note the fps number, "min" (ignores the first 5 s) and "worst" (longest frame, in ms). Tap Gfx to compare mobile, low and high.

Alternatives:
- **Android:** USB debugging, then on a desktop open chrome://inspect → inspect the tab → run `setInterval(()=>console.log(__game.fps, __game.info()),1000)` in the console. The DevTools Rendering tab also has "Frame rendering stats".
- **iPhone:** Settings → Safari → Advanced → Web Inspector, then on a Mac use Safari → Develop → (iPhone) → Lumen, and run the same console line.

## 8. Neon multimodal review

**Setup:**
- Model **gemini-4-neon-high** via `agy --model gemini-4-neon-high --print`, without `--dangerously-skip-permissions`.
- The working folder (`v6.3/review/`) held only the three contact sheets. The prompt was read-only.
- Prompt and outputs: `review/neon/base.txt`, `review/neon/review_{mobile,collision,art}.md`; sheets in `review/sheet_*.jpg`.

**Kept (confirmed):**
- The touch layer over modals and cards, and Close blocked.
- The portrait Levels panel clipped.
- The keyboard wording (E/Enter).
- Restart re-showing the card.
- Hint text visible under the Isles card.
- HUD contrast over a bright sky.
- Small type in landscape.
- The desktop bottom hint overlapping the level line.
- Bloom and Foto glow on High.

**Dropped (checked and found wrong):**
- *"L3 light probes broken, everything DAPPLED"*: by design, since crystal light (`W.def.light`) raises Prism exposure; `logs/statecheck.log`. It does feed the readability point.
- *"L4 all DEEP SHADE / camera in wall"*: a harness framing artifact. statecheck shows SUNLIGHT/DEEP SHADE track exposure correctly.
- *"Keyboard prompts"* on the desktop art sheet: correct for desktop.
- *Collision #3/#6/#7 "still broken" with a "stuck death toast" and the "card reappears as LEVEL 1"*: the shots were taken just after the harness restarted the level or after the instant floor fall. The numeric sweep shows the fixes. "Level 1" for the Canopy is the intended numbering.
- *#4 "Temple sand still buried"*: it's a low camera angle. Coplanar 3118 → 0, and Foto is on the surface.
- *#10 "Low flicker still there"*: the coloured pixels are grass blades and Foto, per the legend. Ground-only flicker on Low is 0.001 %.

## 9. Paths

| What | Where |
|---|---|
| Work directory | `/workspace/lumen-playtest/v6.3/` |
| Scripts | `/workspace/lumen-playtest/scripts63/` |
| Notes | `/workspace/lumen-playtest/PROGRESS.md` |
| Mirrored to the `playtest` branch | `playtest/v6.3/` (PNG → JPG) and `playtest/REPORT_v6.3.md` |
