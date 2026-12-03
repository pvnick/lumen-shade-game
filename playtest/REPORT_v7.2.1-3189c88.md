# Lumen · v7.2.1 · 3189c88 — Hold-Rest / touch-timing follow-up + graphics check (shade colors, black ground)

**Not Neon-reviewed.** Neon is still out (last tried 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8). I did not try it again, wrote this report myself and used no other model (`v721/review/NEON.md`). Test window: 10:30 PM → 11:20 PM ET, Wed Dec 2 2026. Paul's steering note at 10:36 PM ("inconsistent shade colors, ground that randomly turns black") was added as a full-render graphics pass; see §3.

- Live: https://lumen-shade-game.pvnick.workers.dev/?v=82606ad · main `82606ad` · Worker `acddf07e` (as Coder said).
- Stamp: **`v7.2.1 · 3189c88`** on the title, levels menu, HUD and corner stamp on desktop and all 4 phone viewports (PASS). AudioContext 0 before Play, 1 after. No page errors.
- Rig (same as v7.2): desktop 1280×720 (+1440), Pixel 7 and iPhone 14 in portrait and landscape with real touch (CDP), `?fast` / `?norender` / `?capture` hooks, **full render (`&q=high`) for every sky, gate and graphics shot**, collision sweep L1–L8 (desktop and mobile), audio from the live AudioContext (stepping driver, `?fast=1`).
- Artifacts: `playtest/v721/` (logs, mobile, shots, shots-annotated, gfx, collision, l1, audio, review, scripts). Annotated shots and charts: `playtest/v721/shots-annotated/`.

**Headline.** The v7.2.1 level fixes work: **N6, N7 and N9 all pass live**, the ridge gate reads as the purple umbral veil and is gone after Go, all 8 levels are 16/16 on replay and L1–L8 pass on all 4 touch viewports, and nothing regressed. **But Paul's complaint is real, and it is not a level-data problem.** v7.2's counter-sun is implemented as a *negative-intensity shadow-casting directional light* (the "anti-light"). It darkens the ground to black-purple **in L1 about 75% of the time** and **pops the whole scene bright for ~5 game s every 20 game s** (3-frame ramp), and **it is never removed when you leave L1, so levels 2–8 start with a stale negative light** and render with dark brown/black ground on a fresh "Next level". I could not find z-fighting, shadow acne or texture swaps. Details, shots and code causes are in §3. This is the top fix.

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it matters |
|---|-----|-----|----------------|
| 1 | **[Coder]** | **Remove or zero the anti-light when the world changes.** `ensureEvil` (`game/movers.js` ~L679–790) does `w.group.add(light)` with `color rgb(.45,.95,.4)` and each frame sets `evilState.light.intensity = on ? -ANTI_LIGHT*up*curIntensity : 0` (L2255–2272), but that update only runs for the active world. `enterWorld` (`main.js:2589`) only does `W.group.visible=false`, so a light left at −1.25 stays in the scene (the light stays in the scene graph, so it keeps lighting the next world). **Repro:** finish L1 in an "on" window and click Next. L2, L3 and L5 now render with black/brown ground and a dark purple tint (`shots-annotated/GFX2_stale_antilight_after_L1_L2_L3_L5.jpg`, fresh deep link of the same levels is normal). On the same session `scene.traverse` finds a directional light with intensity −1.25 in L2/L3/L5. Fix: on level exit set `light.intensity=0` and `scene.remove(light)` (or `dispose` the world's lights in `enterWorld`). | This is very likely the "ground that randomly turns black": it only happens after you have played another level and depends on which phase of the 20 s pulse you left L1 in. Makes later levels look wrong on every device. |
| 2 | **[Coder] / [Art]** | **Do not drive the scene with a negative light.** (a) The anti-light subtracts `rgb(.45,.95,.4)×1.25` from sun+ambient on everything it "sees", so lit ground clamps toward black instead of violet. In L1 near-black pixels go from ~1–2% to **18%** of the frame at Crestwatch f 0.30/0.48/0.66 (`gfx/alsweep/summary.json`; shots `GFX1_antilight_darkens_ground_ON_vs_OFF.jpg`). (b) It switches **off over 3 frames** (−1.25 → −0.83 → −0.42 → 0 in 0.001 f) and back on ~5 game s later, so the entire lit ground flashes bright/dark every 20 game s (`GFX3_antilight_pop_3_frames.jpg`, `GFX5_antilight_pulse_timeline.jpg`; ON f 0.016–0.11, OFF 0.11–0.14, repeating every 0.125 f). (c) It casts shadows on desktop (1024 map, ±40 m ortho following Foto), so cloud/wall shadows from the counter-sun move with Foto. Fix options: replace it with a violet multiply in `GradeShader` (shadow-side tint), or clamp the output so it can never go below the ambient floor, and add a ≥1 s ease for the pulse; set `castShadow=false`. | Same black ground, but intermittent: "randomly" matches the 20 s pulse. Hits Pixel 7 as well (`GFX4_phone_antilight_ON_vs_OFF.jpg`; no anti-light shadow on mobile, but the subtraction is the same). |
| 3 | **[Art]** | **Unify the umbral/shade tone across levels.** Same "shade" reads as: L1 violet veil with white motes, L2/L5 pure black with sparkle motes, L3 flat blue-purple slab, cloud shadows navy-black, wall shadows warm violet, anti-light shadows green-black. Pick one umbral colour (suggest the L1 violet `#2a1646`-ish) and one rim colour, and apply it to the veil, the cloud shadow and the wall shadow. | Paul's "inconsistent shade colors". Best seen by comparing `v721_stale_L*_off` vs `v721_fresh_L*` and the L1 gate frames. |
| 4 | **[Art] / [Level Designer]** | **After Go, the ridge still has leftover dark bits** (thin pale rim line + a black cloud/ink pool across the knoll). The gate itself is gone (`N9_gate_veil_before_after_Go_PASS.jpg`, f 0.529), but the remaining pool sits exactly where the veil was and reads as "still blocked". Not lethal in my runs (walks at f ≥ 0.513 and the L1 solver pass through z 240–250), so please remove the rim line or fade the pool out with the veil. | Players wait for the green tick, then hesitate. |
| 5 | **[Art]** | **Make the drift hedge read as a purple umbral veil** (N8, unchanged, still green topiary on a black panel with pale rim). | Looks like a hole. `N8_hedge_green_on_black_panel_ART_unchanged.jpg`. |
| 6 | **[Art]** | **Dial labels overlap on desktop now** (new mark Clear 0.41): "Crossing" over "Clear", "Clear" over "East Ridge", "Lee" tucked under (`N10_dial_labels_overlap_ART.jpg`, 1280×720). Carry-over from v7.2 on phones. Show only the next label, or stagger the labels. | Readability of the very ticks the fix relies on. |
| 7 | **[Sound] / [Coder]** | **Route the orbit post-win trace bed through Mute** (S1, unchanged). | Mute should be silent: −52.6 dBFS during the Mute window (v7.2 −54, v7.1.3 −92). |
| 8 | **[Coder]** | Carry-over candidates (all unchanged from v7.2, listed in §6): the 7 Art GLBs are fetched twice (A1), Log_Oak collider float flags (110). | Polish. |

---

## 2. Rechecks — pass / fail

| ID | Check | Result | Evidence |
|----|-------|--------|----------|
| — | Stamp `v7.2.1 · 3189c88` | **PASS** | title, levels, HUD, corner, 4 phone viewports; AC 0→1; `Stamp_v721_PASS.jpg` |
| — | Title loads; Play enters L1 (click, Enter, phone tap) | **PASS** | state=play in 0.31–0.64 s for click/Enter (deep link + plain title) and phone tap, no errors (`l1/title721.json`) |
| **N6** | Hold Rest on the lit patch at f 0.33–0.39 stops at the Clear mark | **PASS** | patch f 0.33 / 0.36 → **0.393** (Clear 0.41 − 3 game s); Crestwatch f 0.35 → 0.393; patch f 0.40 → no skip (gap < 3 s, clock runs: 0.398); f 0.44 → 0.473; lee 0.49 → 0.5035; ≥ 0.52 → next dawn 0.063. Real touch (`touchrest721`, Pixel 7 `tRest` held 3 s real): clock advances 15.1 / 12.2 / 7.8 / 4.8 game s from f 0.30 / 0.33 / 0.36 / 0.38, i.e. ends at f 0.394 / 0.406 / 0.409 / 0.410 (skip to the Clear mark, then normal run), meter 100; from f 0.42 / 0.44 / 0.46 it ends at 0.487–0.490 (skip to 0.473). Prompt "Hold Rest: skip to the next sun window" shows. Leaving for the bell after the skip survives: walk minM 95, sprint 93 for patch f 0.33–0.385 (`l1/skipleave721.json`) |
| **N7** | Ditch/bell window much wider; touch leave around 0.40 comfortable | **PASS** | Live window (walk **and** sprint) survives every departure f 0.355–0.465 (23/23). Walk ≥ 31 light for f 0.365–0.465 (~16 game s); sprint ≥ 31 for f 0.36–0.465+ (v7.2 live: walk 0.38–0.435, sprint 0.375–0.455). Leave at 0.40: minM 100 (walk) / 100 (sprint). Chart: `N6_N7_bell_window_v721_LIVE.jpg`. Touch L1 scripted on all 4 combos below |
| **N7 touch** | Scripted touch L1, 4 device/orientation combos | **PASS 4/4** | Pixel 7 portrait / landscape, iPhone 14 portrait / landscape: all `PASS`, 0 deaths, **minMeter 19.03** (v7.2: all 4 failed with 10 deaths). With extra wait padding PAD=4 and PAD=6: also 4/4, minMeter 44. Note: the minimum is tight in the default script (19) vs the keyboard solver (37) |
| **N9** | Sprint from Crestwatch at f 0.42–0.485 dies at the ridge gate | **PASS** | all 29 no-wait sprints at f 0.40–0.47 (plan ×7, direct ×7, west lane ×7, lee-hug ×7, plan-walk) die at z 236–246 (plan, direct, west lane, lee-hug, plan-walk) (`N9_TwoSuns_nowait_v721_LIVE.jpg`; v7.2 live: wins at 0.42–0.43 and 0.47). The 0.47 run dies at z 246 at f 0.50, so the gate covers up to the lee window. Rush from f 0.213 dies at the hedge (z 168) |
| **N9** | Careful play from the lee after Go wins | **PASS** | `l1flow721`: levelwon, 0 deaths, minM 45.3, ends at f 0.541; replay L1 PASS 73.7 s |
| **N9** | LD note: lee skip stops ~0.5013, immediate walk dies until ~0.5125 | **PASS (skip 0.5035)** | Lee skip stops at **0.5035** (not 0.5013, +0.0022 f ≈ 0.35 game s; harmless). Immediate walk from the stop dies at every f up to 0.509; lives from **0.513** in the centre lane (0.510 east lane, 0.514 west lane): matches LD ~0.5125 (`N9_lee_leave_fine_v721.jpg`). Sprint from the stop also dies; after waiting through Go (f 0.521) alive |
| **N9 gate look** | Reads as the purple umbral veil; disappears after the green Go tick (f > 0.52) | **PASS** | `N9_gate_veil_before_after_Go_PASS.jpg`: f 0.469 and 0.509 veil on (purple-black with white motes and pale rim), f 0.529 and 0.569 gone. Mesh check: gate vertices have `aWin = [0, 0.52]`, a hard step (no fade; dissolve is instant at the tick). See `v721_gateB_f*.png`, `v721_gatetop_f*.png` |
| **B1** | Camera 7.41 m at spawn / Crestwatch / respawns | **PASS** | cam721 + camlive721, desktop and Pixel 7: 7.41 m everywhere, after respawn and after respawn at Crestwatch |
| **B3/B4/B7** | Prompt vs goal pill / HUD buttons / toast | **PASS** | prompt rects clear on desktop, 1440, Pixel 7, iPhone 14 in both orientations; `hudOverlaps` [] on all 4 devices |
| **B5** | Hold Rest on safe light skips; meter stays 100 | **PASS** | keyboard and real touch; target now 0.393 / 0.473 / 0.5035 by mark |
| **B6** | Respawn flow, no "levers" in hint | **PASS** | panel 0.6 s, auto-rekindle 3.5 s, Space / Enter / tap all work (`death721`) |
| **B10** | Walk stops at z 188.54; bypasses blocked; ditch jumps; hedge loopable | **PASS** | jump sweep alive f 0.30–0.48 for all x; straight lines through the hedge die; east loop and west passes OK; standing at the old spot alive (`loop721`, `jumpsweep721`, `hop721`, `gap721`) |
| **B11** | Brook/ditch water boxes, splash once per contact | **PASS** | `splash721`: 1 per contact on brook and ditch; hints correct |
| **B12** | Latch lever→open ≈ 0.35 s; bell→open ≈ 1.1 s | **PASS** | live capture: lever → open **0.342 s**, bell → open **1.098 s** (`audio/cue_timing.json`) |
| **B13** | Ambience duck at rest, matched phase | **PASS** | stems3 matched phase: rest music −14.7 / amb −20.3 / air −19.2 (v7.2 −14.9 / −20.4 / −20.0), hold-E −13.0 / −20.6 / −18.2, walking −13.2 / −11.7 |
| **L2–L8** | Unchanged | **PASS** | replays and collision identical to v7.2 (below) |
| — | All 8 levels completable, desktop (high and mobile quality) | **PASS 16/16** | L1 73.7 s (minM 37.2), L2 87.9, L3 88.0, L4 68.9, L5 102.1, L6 91.6, L7 77.7, L8 89.7; 0 deaths; times identical to v7.2 except L1 (74.2 → 73.7 s) |
| — | All 8 levels completable, touch (4 viewports) | **PASS 32/32** | L1 minM 19.03, L2 48.3, L3 3.7, L4 37, L5 66.7, L6 33.1, L7 70, L8 27.5, every device, 0 deaths, 0 console errors |
| — | Soft-locks | **None found** | The only "trap" left is death + wait-a-day |
| **Graphics** | Shade colors / black ground | **FAIL — real, see §3** | stale and pulsing anti-light |
| **Known open items** | S1, N8, A1, Log_Oak float flags still as in v7.2, not new | **Unchanged** | §6 |

---

## 3. Graphics: shade colors and black ground

**Reproduced. Two real causes plus one design inconsistency. No z-fighting, shadow acne or material swap found.**

Method: full render (`&q=high`; also automatic mobile quality on Pixel 7), `__game.frame(n, draw)` stepping so consecutive frames are exactly one tick apart. Desktop L1, L2, L3, L5 (start, every lamp, time of day f 0.12 / 0.15 / 0.20 / 0.30 / 0.50 / 0.70 / 0.88, and walking sequences); Pixel 7 L1 and L3; consecutive-frame diffs at the same spot (16×16 block flicker count, max block diff, mean diff, near-black and purple pixel fractions; `gfx/desktop/analysis.json`); ON/OFF comparison of each suspect (shadows, anti-light) on the same frame; the light list of the scene via `scene.traverse`.

### G1 — Stale anti-light after L1 (cause of "ground randomly turns black", [Coder])

- **Where / when:** any level 2–8 entered in the same session after L1 (deep links to those levels are clean). Not time-of-day dependent, but it depends on which phase of the 20 s pulse L1 was left in: **left in an "on" window → permanent black/brown ground in the next level**; left in an off window (e.g. f 0.50) → clean. Intermittent from the player's side. Device: desktop (high); on mobile quality the light still subtracts but does not cast a shadow.
- **Evidence:** `GFX2_stale_antilight_after_L1_L2_L3_L5.jpg` (L2 ground goes from lit tan to dark brown; L3 grey-blue to black with an orange cast on the lamp; L5 pale gold to black-purple). `scene.traverse` in the stale state returns a directional light `b3f9aa`, intensity −1.25, `castShadow` true, with the L1 world hidden. `stale721*` scripts: first run falsely passed because it switched at an off window (f 0.5), second run at f 0.54 reproduced it.
- **Cause (code):** `ensureEvil` adds the light to the world group (`movers.js` ~L679–790); intensity is only written by the per-frame update of that world (L2255–2272); `enterWorld` (`main.js:2589`) does `W.group.visible=false` and nothing else. Nothing zeroes or removes the negative light.
- **Fix:** zero + remove the light on level exit.

### G2 — Anti-light darkens lit ground to black and pops every 20 s (cause of "randomly", [Coder]/[Art])

- **Where / when:** L1, any f with the pulse on (about f 0.016–0.11, 0.14–0.235, 0.266–0.36, … repeating every 0.125 f; off windows are f 0.11–0.14, 0.235–0.265, 0.36–0.39, 0.485–0.515, 0.61–0.64, 0.735–0.765, 0.86–0.89). Desktop and Pixel 7.
- **Evidence:** near-black pixel fraction at Crestwatch (as shipped vs anti-light off, same frame): f 0.30 **18.3% vs 2.0%**, f 0.48 **18.8% vs 1.6%**, f 0.66 **17.8% vs 0.2%**, f 0.06 11.4% vs 3.0%, f 0.60 4.0% vs 0.8%; f 0.90 16.5% vs 16.0% (both dusk). The hedge-lane view is mixed (anti-light off is not always brighter there), so I only rely on the Crestwatch numbers. Shots `GFX1_antilight_darkens_ground_ON_vs_OFF.jpg` (crest f 0.80, lee f 0.55, lane f 0.60), phone `GFX4_phone_antilight_ON_vs_OFF.jpg`, pop sequence `GFX3_antilight_pop_3_frames.jpg` (3 frames: −0.83, −0.42, 0 at f 0.4846–0.4850), timeline `GFX5_antilight_pulse_timeline.jpg`.
- **Cause (code):** `ANTI_LIGHT 1.25`, colour (0.45, 0.95, 0.40), intensity set to `-ANTI_LIGHT * up * curIntensity` with no easing beyond `up` (3 frames); negative lights subtract in the lit-material shader and are clamped at 0, so lit ground goes black; it casts a shadow map (1024, ±40 m, `target` follows Foto) so its shadow edges shimmer when Foto moves.
- **Fix:** see Fix #2.

### G3 — Umbral/shade colour is inconsistent by design ([Art])

Same "shade" shown as L1 violet veil, L2/L5 black with motes, L3 flat blue-purple, cloud shadows navy-black vs wall shadows warm violet vs anti-light shadows green-black (`v721_stale_L*_off`, `v721_gatetop_*`, `v721_al_off_*`). Not a bug in the strict sense but it is exactly "inconsistent shade colors".

### Checked and found clean

- **Z-fighting / shadow acne on ground:** none seen. Stationary consecutive frames (3 per spot, 17 groups after excluding time jumps and win screens): 0–5 changed 16×16 blocks, mean diff 0.15–1.0 (motes and lamp flame). L2 groups show 6–21 changed blocks at mean 0.6–0.75 (particles, not terrain). No persistent block pattern, no tile flicker; the sun shadow (bias −0.0004, normalBias 0.05, 2048 PCFSoft high / PCF mobile) is stable. `shadowoff721` (sun shadow off vs on) shows only the expected loss of shadows, no change in ground tone.
- **Time of day:** ground and shade colour change smoothly with f (`L1_tod_f15…f88`); no single-frame colour jump except the anti-light ramps and the f 0.88 → 0.12 time jump in my own harness (ignored).
- **Texture / material swap:** none (`GradeShader` purple tint in mid shadows preserves near-black; hemi 0.22+0.33·day). Phone (Pixel 7, mobile quality) L1 and L3 show the same tones as desktop minus soft shadows; blocky shadow edges on phone are expected from the PCF map.
- Caveat: I stepped frames in headless Chrome with software GL (SwiftShader), so GPU-specific shadow acne on real devices cannot be ruled out; the two causes above do not depend on the GPU.

---

## 4. Bugs (new first)

| # | Sev | Tag | Bug |
|---|-----|-----|-----|
| **G1** | **High** | [Coder] | Anti-light is never removed on level exit; levels 2–8 render with dark/black ground after L1. (§3) |
| **G2** | **Med-High** | [Coder]/[Art] | Negative anti-light darkens L1 ground to ~18% near-black and pops every 20 game s. (§3) |
| **G3** | Med | [Art] | Umbral/shade tone inconsistent across levels and between cloud / wall shadows. |
| **N10** | Low | [Art] | Sun-dial labels overlap on desktop (Crossing/Clear/East Ridge/Lee); worse with the new Clear mark (`N10_dial_labels_overlap_ART.jpg`). |
| **N11** | Low | [Art]/[Level Designer] | After Go the thin rim line and a dark pool remain at the gate line (not lethal in tests). |
| **N8** | Low | [Art] | Hedge not a purple veil. Unchanged from v7.2. |
| **S1** | Low | [Sound]/[Coder] | Orbit trace bed ignores Mute (−52.6 dBFS). Unchanged. |
| **A1** | Info | [Coder] | The 7 Art GLBs are fetched at the title and again when Play enters L1 (22 GLB requests vs 15). Not a deep-link-only issue. Unchanged. |
| **A2** | Info | [Coder] | THREE `toNonIndexed` console warnings ×2. Unchanged, harmless. |

---

## 5. L1 detail

- **Flow:** shrine → brook → Spinegate → Hedgewatch → Crestwatch → lee → First Bloom. Solver replay PASS 73.7 s, minM 37.2 (walk to g_-8_196, f 0.378), 0 deaths. `l1flow721` (UI flow) levelwon, minM 45.3.
- **Marks:** Crossing 0.31, **Clear 0.41**, East Ridge 0.47, Lee 0.49, Go 0.52. `act3RidgeGate` (x 0, z 241, 24×9, window [0, 0.52]) is merged into the shared `umbralBand` and dissolves with `uF`; hard step at 0.52 (no fade).
- **Skip stops:** patch → 0.393 (Clear), Crestwatch f 0.35 → 0.393, f 0.45 → 0.473, lee 0.49/0.50 → 0.5035, ≥ 0.52 → next dawn 0.063. After a stop at 0.473 an immediate walk or sprint to the lee still dies (v7.1.3 trap), but that is now only reachable by choosing not to leave at 0.393–0.46; the new window covers 0.355–0.465.
- **Wall probe:** lethal static cells 1518 = drawn static 1518, undrawn lethal 0 (hedge); gate cells are time-windowed and not counted as static.

## 6. Collision sweep and open items

- **L2–L8 `sweepCounts` identical to v7.2** (desktop and mobile). L1: desktop inside 172, hole-drop 508, clip 145, float 110; mobile inside 205, hole-drop 463, clip 125, float 110 — **identical to v7.2**, so the ridge gate and 7.2.1 art add nothing. All routes PASS, 0 deaths, penetration 0 (L5 1, L7 2 as in v7.2), pop 0, jitter 0; minMeter L1 34.9, L2 36.7, L3 14.7, L4 34.8, L5 74.3, L6 33.1, L7 70, L8 24.2 (desktop).
- **S1 (Mute leak)** unchanged: −52.6 dBFS RMS during the 2 s Mute window (L −50.0 / R −63.1), tonal ~277/311 Hz.
- **N8** unchanged: green hedge on a black panel.
- **A1** unchanged (see bug table).
- **Log_Oak collider float flags:** 110, same as v7.2 (z 46–48 and x −2…2 z 166–168).

## 7. Audio (live capture, `v721/audio/mix.wav`, 45 s, origin 3.7 s − 0.145)

- Levels: integrated **−28.7 LUFS**, LRA 8.6, true peak −11.1 dBFS (this 45 s excerpt; v7.2 excerpt −26.0, different window), no clipping.
- Moments: bell −20.3 LUFS vs −25.5 before; open chime over tail −23.3; latch open −21.4 vs −28.8 before.
- B12 timing and B13 duck: see table. S1 above. `audio/audio_timeline.png` has the loudness trace and cue markers (full 72 s in `mix_full.wav`, local only).

## 8. Regressions

None found against v7.2: replays, touch L1–L8, collision L2–L8, B1/B3–B7/B10–B13, HUD overlaps all hold. New since v7.2.1: N10 (dial label overlap with the new mark) and N11 (leftover rim/pool). The graphics bugs G1/G2 are v7.2 behaviour that I only caught now with full-render L1→L2+ play.

## 9. Commands / artifacts

`playtest/v721/scripts/` (retest721, death721, mobile721, collision721, audio721, probes721.sh, padrun721.sh, chain721.sh, gfx721, shadowoff721, antilight721, alsweep721, alflip721, alpop721, lights721, stale721*, gateshot721b/c, gatetop721, ann721.py). Local mix: `/workspace/lumen-playtest/v721/audio/mix.wav`. Notes: `playtest/v721/PROGRESS.md`.
