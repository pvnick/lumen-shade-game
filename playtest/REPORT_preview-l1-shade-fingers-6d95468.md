# Playtest report: preview `l1-shade-fingers` 6d95468 (retest of 56a7053 + ae537b4)

**Status: not Neon-reviewed (self-written).**
Tester: Lumen Playtest Bot. Date: Thu Dec 3 2026, 5:08–5:50 PM America/New_York. Preview only (https://lumen-shade-game-preview.pvnick.workers.dev/). Nothing pushed to main or `l1-shade-fingers`.

## 0. Build provenance
- Served stamp `v7.2.3 · 6d95468` on all 5 profiles (title + HUD; `logs/stamp.json`, re-checked at the end). Branch `l1-shade-fingers` head at start and end of the run: **3b57ec3** (stamp of 6d95468, 12:40 PM). The head did not move during the run.
- Baseline ("before") for visual comparisons: I exported ae537b4 (= 56a7053 art/code, plus the 0014 audio) from git and served it locally (`http://127.0.0.1:8901/`, reads "56a7053" because the stamp commit comes later) so before/after frames use the same script, camera and time of day. Live 56a7053 shots from earlier today (`preview56a7053/…`) are used where a same-script set existed (camera shots, audio).
- Audio before = `preview078f108/audio` (0013) and `preview56a7053/audio` (0014); after = `preview6d95468/audio` (0015).
- **Art hedge patches 0001–0004 and the two-sun shade physics / flower-bush tendrils are NOT in the served preview.** Checked three ways: no marker (`L1_HEDGE_BUSHES`, `pinkAzalea…`, `hedgeShadeS/N`, `driftHedgeShade`, two-sun terms `w_g`/`w_e`, tendrils) in `game/` of 3b57ec3; the served GLBs (`lumen-trees.glb`, `Cloud_Puff.glb`) are byte-identical to the branch; the in-game hedge corridor (C1 row 2, C2 row 1) is still the old stretched hedge rolls on a flat slab with a pale rim line. I did not test or judge them.

## 1. Pass/fail per item

| # | Item | Result |
|---|---|---|
| 1a | L1 shade shares the lighter grey-green | **PASS with a nuance.** All L1 shade is now the lighter olive/grey-green (violet gone); fingers and oak shadow are one family, but hedge/wall/cloud shadows read warmer/khaki and umbral bands greyer. Table §2. |
| 1b | Bad-sun violet disc/rim still there; no violet wash | **PASS.** Disc core RGB (21,23,34) → (21,24,32); rim/ray most-violet pixels (163,135,166) → (164,135,166). Sunlit grass (140,162,108) → (139,162,106), so no global tint. Residual violet is listed in §2. |
| 1c | L2, L3, L5 starts unchanged | **PASS.** Same-script diff before→after: L2 0.74 / 0.33 / 0.53 (desktop / p7 / iPhone landscape), L3 0.17 / 0.15 / 0.16, L5 0.19 / 0.16 / 0.20 mean abs diff; the only differing pixels are drifting motes (diff map). |
| 2 | Oak undersides lifted, no longer near-black | **PASS.** Near-black pixel share (lum<30, rows 10–70 %) from under: intro oak p7 6.0→0.8 %, stile desktop 3.5→1.4 %, meadow p7 9.4→2.9 %, act-3 desktop 6.0→1.8 %, act-3 p7 7.5→0.8 %. Intro hold frame: canopy is now a bright leaf green instead of navy-black (K2, K3). |
| 3 | Cloud slab at the meadow oak softer/rounder | **PASS.** The flat hard-edged slab is gone from the raised camera (S5b rows 1–2: at f 0.30 and 0.40 it was a white wall; now a faint haze). Far view still reads as a flat white bar (A5). |
| 4 | Closed-grab fingers look unchanged | **PASS.** Hand shape and colour unchanged (fingers samples (110,124,79)→(109,123,76), (96,120,75)→(95,120,71); meadow (110,126,79)→(110,128,78)). Frame diffs are larger than last time only because the canopy and the shadows around the hand changed (see §4, K3). |
| 5 | Audio 0015 | **PASS** (close, shimmer in isolation, no clip, no doubles, mute holds). Release unchanged by design. Needs a human listen. §5. |
| 6a | Skip prompt hidden during stir/close/hold | **PASS**, 5 profiles × 4 oaks: 0 prompt-visible frames in 72 stir / 21 close / 60 hold; returns at retract/cool (36/36, 20/20). Identical to 56a7053. |
| 6b | Stile cutscene / skip / once logs | **PASS**, byte-identical to 56a7053 on all 5 profiles (cine ×5, cineskip ×4, once ×2). |
| 6c | Linger only while idle (personas, Pixel 7 portrait, real touch) | **PASS**, 12 stirs, **0 mid-walk** (speed > 0.6 m/s in the prior 1.5 s). Stir timing unchanged. §6. |
| 6d | Collision sweep desktop + mobile | **PASS.** Desktop, Pixel 7 portrait (touch stick), iPhone 14 landscape; rows and terrain walk identical to ae537b4: 37 colliders, 114 tries, 70 valid, 64 blocked, 6 stepped over (pasture-gate rails 0.27–0.47 m; the harness counter labels these "walkedThrough"), 0 objects passed. 143 terrain walks, 0 airborne, 0 below ground, max slope 0.27, rise −0.71…+0.76 m. |
| 6e | L1 completable | **PASS.** Desktop keyboard (Q=high) `levelwon`, 0 deaths, 73.7 s game time, min light 43.7 %. Pixel 7 touch (mobile quality, synthetic stick stand-in for the walk) `levelwon`, 0 deaths, 73.7 s. `ERRORS []`. |
| 7 | Still-open items | **All still open** (§7). |

## 2. Shade colour samples (observation + before/after)
Desktop High, 16×16 px means at fixed pixels, same script and camera, before = ae537b4 local, after = live 6d95468 (`colour/samples_desktop.json`). "family" = R/G and B/G of the after colour.

| Surface (L1) | Before RGB | After RGB | After R/G, B/G |
|---|---|---|---|
| Sunlit grass (reference) | (140,162,108) | (139,162,106) | 0.86, 0.65 |
| **Fingers** (stile oak hold, lobe A / B) | (110,124,79) / (96,120,75) | (109,123,76) / (95,120,71) | 0.89, 0.62 / 0.79, 0.59 |
| **Oak shadow** (trunk base; meadow oak) | (104,118,74); (85,104,70) | (103,118,71); (84,108,62) | 0.87, 0.60; 0.78, 0.57 |
| **Hedge shadow** (hedge corridor, on tan path) | (50,35,73) / (49,36,73) | (98,93,50) / (97,95,51) | 1.05, 0.54 / 1.02, 0.54 |
| **Wall/pillar shadow** on grass (stile) | (56,57,62) / (49,51,56) | (87,95,54) / (76,85,48) | 0.92, 0.57 / 0.89, 0.56 |
| **Wall shadow** on ground (wall lane) | (50,36,64) / (45,32,57) | (95,85,52) / (87,76,47) | 1.12, 0.61 / 1.14, 0.62 |
| Wall faces in shade | (11,11,11); (9,5,4) crest; (26,13,34) lee | (32,37,21); (22,22,10); (32,33,17) | ≈0.86–1.0, 0.5–0.6 |
| **Safe lee** (wall-shadow sliver on the lee floor) | (61,45,100) | (104,110,88) | 0.95, 0.80 |
| **Umbral band ground** (Crestwatch / act-3) | (22,12,53); (55,22,83); mottled (104,71,80) | (74,99,79); (112,101,78); mottled (125,111,78) | 0.75, 0.80; 1.11, 0.77 |
| **Cloud shadow** (lee decal; act-3) | (56,38,81) / (62,41,79); (67,56,92) | (107,93,59) / (117,98,60); (79,90,77) | 1.15, 0.64 / 1.20, 0.65; 0.88, 0.86 |
| Ink thorn base (violet-black) | (47,17,65) | (48,23,47) | 2.1, 2.0 |

Reading it: no violet remains in any cast shadow. Fingers/oak shadow are the olive green family (R/G 0.8–0.9). Hedge, wall and cloud shadows are now the same lightness band (G 76–125) with low blue (B/G 0.54–0.65) but **warmer/yellower (R/G 1.0–1.2)**, partly because they fall on the tan path; umbral-band ground is greyer (B/G 0.8). Wall *faces* are still very dark (G 22–37). So they now share "lighter grey-green" in lightness and saturation, not in exact hue.
Objective violet metric (share of shade-ish pixels with min(R,B) > G+4, desktop, before→after): stile 13.7→0 %, intro 3.1→0, meadow 16.9→0, hedge 52.8→0.3, lee 84.4→0.1, Crestwatch 67.5→**6.2**, wall lane 55.3→0, wall 25.4→0, act-3 band 95.0→**3.6**. Phones show the same (p7 crest 36.8→3.7 %, umbral 65.5→6.3 %; iPhone landscape crest 54.6→3.8 %, umbral 85.2→3.2 %); all other shots ≤0.3 %. `colour/violet_metric.json`.
Residual violet that I can see: mottled violet blotches in the umbral-band ground at Crestwatch / act-3 (the 3.6–6.3 %), the black-violet ink thorns around the lamps, Foto's drain ring, and the sky/bad sun (K1). No recommendation made.
Shots: `shots-annotated/C1…C4` (before | after pairs: stile hold, hedge corridor, lee, Crestwatch, hedge-top, wall lanes, act-3 burn; desktop, Pixel 7, iPhone landscape), `K1_bad_sun_disc_still_violet_before_after.jpg`.

## 3. Oak undersides and cloud
- `K2_oak_undersides_under_and_wide_desktop.jpg`, `…_pixel7-portrait.jpg` (56a7053 vs 6d95468; intro, spine, act-3 oaks; under 1.6 m and raised 0.8 rad). The intro/spine canopies seen from below are now mid-green (desktop mean RGB intro (139,148,105)→(143,155,104)), and act-3 lifts from (82,84,79) to (107,123,88).
- Mobile/Low trunks still solid (`S2b_mobile_low_oak_trunk_6d95468.jpg`: Pixel 7 default Mobile, Low, High).
- Cloud: `S5b_cloud_puff_before_after_desktop.jpg`, `S5b_cloud_puff_before_after_p7.jpg` (raised f 0.30 / 0.40, follow cam, far). Cloud mesh is transparent (soft fresnel/camera fade), 4 cloud meshes unchanged in count. The visible cloud shadow on the ground is now olive, not navy.

## 4. Closed-grab look
`K3_closed_grab_before_after_desktop.jpg`, `K3_closed_grab_before_after_p7.jpg` (close + hold at stile, intro, meadow oaks). Frame mean abs diff before→after: stile 6.9 / 6.1 (close/hold, desktop), 5.4 / 4.2 (p7); meadow 4.6 / 4.3 (desktop); intro 19.9 / 19.2 (desktop), 12.1 / 11.7 (p7): the intro frame is dominated by the canopy, now bright green instead of navy. The hand silhouette, lobes, ring and colour are unchanged. Not a redesign.

## 5. Audio: patch 0015 (served from 11:44 f7b6a71, in 6d95468)
Capture: Pixel 7 portrait, master-bus tap at 48 kHz, real time, run alone. `preview6d95468/audio/mix.wav` (10.3 s idle grab at the spine oak, 0015), compare with `preview56a7053/audio/mix.wav` (0014) and `preview078f108/audio/mix.wav` (0013). Data: `compare_0015_vs_0014_vs_0013.json`, `compare_iso_0015_0014_0013.json`, `analyze_*.txt`, `take_p7_mute/ctrl` summaries in §5.3.

### 5.1 Real idle grab at the spine oak (300 ms RMS peaks, dBFS)
| Metric | 0013 078f108 | 0014 ae537b4 | **0015 6d95468** |
|---|---|---|---|
| Close peak, 300 Hz–4 kHz | −35.1 | −30.9 | **−29.5** |
| Pre-close bump (1.0 s before close) | −33.9 | −31.8 | −36.5 |
| **Close minus bump** | −1.2 | +0.9 | **+7.0** (Sound predicted ≈ +3) |
| Stir peak | −29.6 | −31.0 | −31.1 |
| Stir tail (last 0.5 s) minus stir peak | −4.4 | −6.1 | −9.3 |
| Hold peak, 300 Hz–4 kHz | −35.9 | −34.7 | −33.5 |
| Hold, 400 Hz–2 kHz RMS minus early bed | +0.4 | +0.3 | +6.8 |
| Release peak | −32.9 | −30.5 | −30.4 (unchanged by 0015) |
| Take peak / clipped samples | −8.99 / 0 | −9.22 / 0 | **−8.90 / 0** (peak is an old cue, not the grab) |
Caveat: the bump differs take to take (tail is shorter and ducked now, so part of the +7.0 is a quieter bump, not only a louder close). The close alone is +1.4 dB vs 0014.
The bed in the 400 Hz–2 kHz band swings ±4 dB on its own in a real grab (birds, dread layers), so "hold shimmer vs bed" from the real take is noisy (hold vs the second just before the stir: −1.1 / +1.7 / −1.5 dB). Use the isolated numbers below.

### 5.2 Isolated cues (clean bed at z=10, two takes each, dB over the pre-cue bed)
| | 0013 | 0014 | 0015 |
|---|---|---|---|
| Close peak (300–4 k) | −37.8 / −32.4 | −30.6 / −30.3 | **−28.8 / −28.7** (+1.8 / +1.6 vs 0014; claim +2) |
| Close over bed | +4.2 / +4.1 | +12.7 / +6.3 | +13.4 / +9.6 |
| **Hold shimmer over bed, 400 Hz–2 kHz** | −0.7 / +2.8 | +3.0 / +3.8 | **+4.6 / +4.7** (Sound predicted +3.9) |
| Release peak / over bed | −34.4 / +7.3, −29.0 / +10.8 | −30.6 / +15.3, −27.8 / +11.3 | −30.5 / +12.6, −27.3 / +10.4 |
| Stir peak | −32.2 / −29.4 | −32.9 / −29.2 | −32.4 / −33.1 |
Timing intact: stir 34.517, close 36.907, hold 37.611, retract 39.627 (hook = state change within 10 ms).
Doubles: hook counts stir 2 / close 1 / release 2 equal the state transitions (stir 2 / close 1 / retract 2; the take holds the idle grab plus the escape run). In the isolated take the 10 hooks fired exactly as scheduled (the deliberate stir ×2 600 ms excepted). Clipping: 0 samples ≥ 0.999 in main, cutscene (peak −13.5 dBFS) and isolated (peak −9.6 dBFS) takes.

### 5.3 Mute (duck must not unmute)
Music muted (`music.toggleMute()`, flag true at start and end) vs unmuted control, 3 × stir/close/release at z=10 via the hooks:
- Muted: the bed is digital silence before every close (−100.6 dBFS in the 0.5 s before each close, i.e. after the previous duck release) and in the last 1.5 s of the take (−180 dBFS). The close and release stings still play at the same level as the control (close window −26.5 vs −26.4 dBFS RMS).
- Unmuted control: bed −34…−41 dBFS before each close, back to −35 dBFS in the last 1.5 s.
- So the −3.5 dB cue-duck release does not re-open a muted bed or music. The duck depth under the sting itself (~0.6 s) is not separable from the sting in a master tap, so I did not measure it directly.

## 6. Personas (Pixel 7 portrait, real touch, 6 seeds each)
| Persona | Stirred | Mid-walk stirs | Grabbed | Light lost in contact |
|---|---|---|---|---|
| slow | 3/6 | 0 | 3/6 | 10.5 / 0.7 / 2.1 |
| normal | 3/6 | 0 | 1/6 | 5.8 |
| curious | 6/6 | 0 | 6/6 | 7.7–26.6 |
Same as 56a7053 (stir timing 2.9 s idle). Fidget probe unchanged: idle stirs 2.9 s, crawl 0.5 m/s stirs 2.9 s, 1.1 m/s never (peak 0.27), 1.0 s walk / 0.5 s stand ×8 never (peak 0.33), 0.5 s walk / 2.0 s stand ×6 stirs 7.07 s, **0.3 s nudge / 1.5 s stand ×8 never stirs (plateau 2.07)**.

## 7. Still-open items (re-checked)
| Item | Result |
|---|---|
| Grab camera close-up crops the closing hand | **Open.** camtrunk on desktop, Pixel 7, iPhone 14 landscape: 0 occluded frames, camera 3.03 m steady during hold. At the act-3 oak with the trunk behind the camera the shot is Foto's face and no hand (`K4_act3_grab_camera_p7.jpg`; open-side camera 6.55 m shows hand + trunk). |
| Fidget sidestep | **Open** (above). |
| Skip prompt at full light | **Open.** "Hold E/Rest: skip to the next sun window" shows at 7 of 14 route points, incl. 100 % meter at z 16 / 40 / 62 (`tour/<dev>/tour.json`). |
| Mobile HUD clutter | **Open.** Portrait still stacks stamp "v7.2.3 · 6d95468", "Graphics: Mobile (tap Gfx to switch)", Restart/Gfx/Menu, objective chip, tutorial card, prompt and footer line (`S7_…pixel7-portrait_6d95468.jpg`). |
| Generic "⚠ Moving shade approaching" | **Open.** Same text, no direction, at 5 of the 14 route points (z 150, 178, 196, 210, 229), even at 100 % light. |
| Stir hint once per session | **Open.** "The shade is reaching for Foto…" shows only at the stile oak (72/72 frames); spine/intro/meadow stir frames show no hint (0/72). |

## 8. Fun and polish review of Level 1 (rubric `fun-level-design.md`; no path/act/lesson changes proposed)
Evidence: `S7_L1_tour_desktop_6d95468.jpg`, `S7_L1_tour_pixel7-portrait_6d95468.jpg`, replay shots in `shots/` and `shots/touch/`.
What now works: L1 reads as one lighter, friendlier world (all cast shade is olive/grey-green), the oak canopies are leafy from every camera, the cloud no longer walls the screen, and the fingers pop against the lighter shade. Pace: 73.7 s run, min light 43.7 %, 0 deaths (F6/F7 met), telegraph present (F8), lamps as rest beats (F11).

### Ranked fun fixes
1. **[Coder] / [Concept Designer]** Grab camera hides the hero moment: with the trunk behind the camera the hand is off-screen on every phone profile. Hold ≥ 5–6 m or orbit so hand and Foto share the frame (no change to the fingers).
2. **[Level Designer] / [Coder]** Fidget sidestep: 0.3 s nudge every 1.5 s idles in oak shade forever; slow the linger decay or use net displacement.
3. **[Coder]** Skip prompt at full light (7/14 route points): show it only at a lamp, in shade, or below ~70 % light.
4. **[Coder]** Mobile HUD: hide the build stamp and the "Graphics … (tap Gfx to switch)" line in release; auto-fade tutorial cards (the same Stile-lamp hint is still up 20 m past the lamp at z 100).
5. **[Art]** Wall faces are the one near-black element left in a light shade world (G 22–37 vs wall shadow on the ground G 85–95): the lane walls look like black slabs next to olive shadows. Decide whether they should lift with the shade.
6. **[Art]** Violet leftovers inside the light world: ink thorns around the lamps (violet-black), mottled violet ground in the Crestwatch / act-3 bands (3.6–6.3 % violet pixels), Foto's drain ring. Flagged only; I made no recommendation about shade colour.
7. **[Level Designer] / [Coder]** "⚠ Moving shade approaching" is generic and up at 5 of the 14 route points through acts 2–3 (z 150–229): add a direction or an icon per mover type.
8. **[Art]** Hedge corridor: the pale thin rim line around each hedge slab reads as a wireframe outline, and the hedges are still stretched rolls (art hedge patches pending, not live, not judged).
9. **[Art]** Cloud puffs: slab fixed up close, but the far view is still a flat white bar; add volume or break the silhouette (minor).
10. **[Sound]** 0015 close and release now read clearly; the shimmer is +4.6 dB over a clean bed but not distinguishable from the bed's own ±4 dB swing in a real grab. Consider +2 dB more or a slower swell. Needs a human listen.
11. **[Coder]** Re-show a short stir hint on later oaks (currently blank while the skip prompt is hidden).

### Bugs / non-blockers
- B1 **[Coder]** The 4 mobile-profile runs log `EncodingError: Unable to decode audio data` ×4 per page load (Pixel 7 and iPhone profiles; desktop 0). Identical in 56a7053, probably a headless-Chrome codec limit, but please confirm on a real phone. Not new.
- B2 **[Level Designer]** Spine oak trunk and both stones sit outside the walkable terrain polygon, so Foto can never touch them (cosmetic; collider test N/A).
- B3 (harness) The tour teleports to z=62 inside the gate frame, so S7 z062 shows a plank; walking stops at z 61.3.
No new regressions found against 56a7053 / ae537b4.

## 9. Artifacts
- Annotated shots: `preview6d95468/shots-annotated/` — C1…C4 shade colour, K1 bad sun, K2 oak undersides, K3 closed grab, K4 act-3 camera, S2b mobile trunk, S5b cloud, S7 tours.
- Raw data: `preview6d95468/{colour_before,colour,cloud,sky,cam,collision,gfx,lod,tour,cine,curious,prompt,audio,logs,shots}`.
- Audio: `preview6d95468/audio/mix.wav`, `mix_cutscene_p7.wav`, `mix_escape_p7.wav`.
- Scripts: `preview6d95468/scripts/` (`r_colour.mjs`, `r_cloud.mjs`, `r_sky.mjs`, `analyze_cmp15.py`, `r_audio.mjs` with `MM=mute|ctrl`).
