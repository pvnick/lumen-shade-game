# Playtest report: preview `l1-shade-fingers` 56a7053 (retest of 078f108)

**Status: not Neon-reviewed (self-written, Neon is out).**
Tester: Lumen Playtest Bot. Date: Thu Dec 3 2026, 11:10–11:35 AM America/New_York.
Preview only (https://lumen-shade-game-preview.pvnick.workers.dev/). Nothing pushed to main or to l1-shade-fingers.

## 0. Build provenance (read this first)

| Time (ET) | Served build | Notes |
|---|---|---|
| ≈11:10 | `v7.2.3 · 56a7053` (stamp commit 9d8ec60) | Verified in title + HUD on all 5 device profiles (`logs/stamp.json`, `shots/stamp_*.jpg`). |
| 11:18 | `v7.2.3 · ae537b4` (stamp commit 3ed5c02) | Sound patch 0014 landed ("L1 fingers preview: Sound mix patch 0014"). Diff vs 56a7053 is **audio-only** (`v7audio.js`, `version.js`). |
| 11:30 | still ae537b4 / 3ed5c02 | `git fetch` head of origin/l1-shade-fingers re-checked at the end. |

Because the preview moved mid-run, **some logs say `BUILD … 56a7053` and others `BUILD … ae537b4`** (each log's first line is its BUILD stamp). Since the only delta is audio, all non-audio results are valid for both builds. Audio results are **ae537b4 only**; the 56a7053 audio is byte-identical in behaviour to 078f108's.

**Is 0014 on the preview? YES, as of 11:18 (ae537b4).**

## 1. Pass/fail per claim

| # | Claim | Result |
|---|---|---|
| 1a | Skip prompt hidden during stir/close/hold | **PASS** on all 5 profiles (desktop, Pixel 7 portrait + landscape, iPhone 14 portrait + landscape) at stile, spine, intro and meadow oaks (`r_prompt`): 0 prompt-visible frames across ~72 stir + ~21 close + ~60 hold frames per oak per device. Also hidden at the act-3 oak. |
| 1b | Stir hint still readable | **PASS.** "The shade is reaching for Foto. Keep moving!" shows for every stir frame of the first stir (stile: 72/72 frames), then "The shade is drinking Foto's light…" at close and "Foto is going dark! Get into the light!" at hold. See note N1 (hint only shows on the first stir of a session; later oaks leave the bottom blank during stir, same as 078f108). |
| 1c | Prompt unchanged outside a grab | **PASS.** Idle/retract/cool frames show "Hold E/Rest: skip to the next sun window" (46/60 idle frames, 36/36 retract, 20/20 cool). Lamp prompts "Tap Rest: wait here (hold Rest to skip)" still win near lamps. Skip path works (desktop, p7 portrait, iPhone portrait + landscape). |
| 1d | Stile sequence suppression kept | **PASS.** Timeline identical to 078f108 on all 5 devices: LIGHT card shows the prompt 0.9 s, LAMPS card/cutscene/shade line hide it, lamp-wait prompt at 18.8 s. Top-right chip still hidden in cutscene. |
| 2a | Mobile/Low oak trunk shards (Q1/R4) fixed | **PASS.** Trunks solid brown on Pixel 7 default Mobile and on Low (`S2…`, `S4_canopy_trunk_p7…`). No shards on any oak. |
| 2b | Pale canopy from above (Q3) now green | **PASS with caveat.** Canopies at stile/spine/intro/act-3 are now textured leaf canopies (mean RGB of changed pixels pale mint (185,198,157) → (50,58,62)); pale-pixel fraction p7: spine 0.062→0.037, act-3 0.046→0.026, intro 0.077→0.055. Caveat: they now read **dark** green/navy, and the shaded interior reads near-black (see Art finding A3). |
| 3 | Closed-grab look unchanged | **PASS** (fingers). Fingers code/mesh/colour untouched by the diff (only main.js prompt, trees glb, test, version changed); see §3 for the pixel numbers. |
| 4 | L1 completable desktop + touch | **PASS.** Desktop keyboard replay: `levelwon`, 0 deaths, 73.7 s game time, min light 43.7 %. Pixel 7 touch (mobile quality; synthetic stick stand-in for the walk): `levelwon`, 0 deaths, 73.7 s. `ERRORS []`. |
| 5 | Collision sweep | **PASS.** See §5. |
| 6 | Linger-only-while-idle (personas) | **PASS**, no regression. 0/18 mid-walk stirs. See §6. |
| 7 | Audio 0014 | **Present; partly confirmed.** See §7. |

### Still-open items from 078f108
| Item | Result on 56a7053/ae537b4 |
|---|---|
| Camera pull-in fills frame with Foto, crops closing hand | **STILL OPEN** (unchanged). Confirmed at act-3 oak as well (`S6`). |
| Fidget sidestep (0.3 s nudge every 1.5 s never stirs) | **STILL OPEN** (unchanged). |
| Spine oak stone colliders | **N/A, not testable**: trunk + both stones sit outside the walkable terrain polygon (x < −8 at z 86–138), Foto is pushed back and cannot reach them. All other oak stones block. |

## 2. Skip prompt: before/after
- `preview56a7053/shots-annotated/S1_skip_prompt_during_grab_desktop_078f108_vs_56a7053.jpg`
- `preview56a7053/shots-annotated/S1_skip_prompt_during_grab_p7_078f108_vs_56a7053.jpg`
- Per-frame JSON + shots: `preview56a7053/prompt/<device>/` (`prompt.json`).
- Per-device logs: `logs/prompt_<device>.log` (p7 portrait is 56a7053, the other four ae537b4; identical numbers).

## 3. Oak art patch and closed-grab look
- Trunk before/after: `S2_mobile_oak_trunk_078f108_vs_56a7053.jpg`, `S4_canopy_trunk_p7_078f108_top_vs_56a7053_bottom.jpg` (top row 078f108 shards, bottom row 56a7053 solid), `S4_canopy_desktop_078f108_vs_56a7053.jpg`, `S4_canopy_wide_overview.jpg`.
- **Closed-grab compare:** `S3_closed_grab_hold_desktop_923870b_078f108_56a7053.jpg`, `S3_closed_grab_hold_p7_923870b_078f108_56a7053.jpg` (three builds side by side). The shadow hand on the grass is visibly the same in all three.
- Pixel diff 078f108 → 56a7053 (full-frame mean abs diff): stile/meadow desktop 3.2–3.6 (≈6–7 % of pixels changed), p7 stile 2.7–3.0 (top-60 % region only 0.15–0.56, i.e. the change is the bottom prompt), **intro oak 38.7 desktop / 19.5 p7** (top 60 % 54–56). The intro-oak number is large because the new hero-oak canopy and trunk fill a third of that frame (see S3 row 2); the hand region itself is unchanged. Earlier builds 923870b→c2efc99→56698f6→078f108 were all ≤0.04 desktop, so **this is the first time the diff is not ~0, and the cause is the tree mesh, not the fingers.**
- **Correction to my previous (pass-2) Q3 note:** the big pale slab I attributed to the meadow-oak canopy is **not the canopy**. Hiding meshes named `Cloud*` removes it (`S5_meadow_pale_slab_is_cloud_hide_test.jpg`); it is `Cloud_Bank`/`Cloud_Puff`. It is unchanged in 56a7053 and is logged as new finding A2.

## 4. Camera pull-in, act-3 oak
- camtrunk on desktop, Pixel 7 and iPhone 14 landscape: no occluded frames at stile/spine/intro/meadow (steady 3.03 m during hold). The pull-in itself is the problem: the camera sits 3.03 m from Foto in hold and the frame is Foto's face, with the hand off-screen.
- Act-3 (`r_lastoak`, lit spot found at tt=0.6, e.g. (−13.2, 215.7)): open-side camera shows Foto + trunk (camDist 6.55, hand visible, good); with the trunk behind the camera the camera snaps to a Foto close-up (3.03 m), hand not in shot. See `S6_act3_oak_grab_camera_p7_openSide_vs_trunkBehindCam.jpg` and `cam/<device>/lastoak.json`. Foto then died of deep shade during the hold in both setups (expected: no lamp light in that spot at that time).
- The prompt is hidden and the stir hint shown at act 3 as well.

## 5. Collision sweep (desktop, Pixel 7 portrait with real touch stick, iPhone 14 landscape: identical)
- Objects: 37 colliders, 114 approaches, 70 valid; 64 blocked, 6 stepped over (pasture-gate rails 0.27–0.47 m high: intended steps), **0 walk-throughs**. (Rotated boxes with s≈1 have hw/hd swapped; my first pass false-flagged these, fixed in the harness.)
- Terrain grid (x ∈ {−8,−3,0,3,8}, z 10–230 every 10): 143 walks, 0 airborne, 0 below ground, max slope 0.27, rise −0.71…+0.76 m (steps and raised terrain are walked up and down). 18 stops, all explained: brook edge z 38.5, wall/gate z 61.3, lamp posts z 81.5/178.5, terrain notch z 138.4, sluice gate z 198.7.
- Data: `preview56a7053/collision/sweep_<device>.json`, `spine_stones_<device>.json`.

## 6. Persona rerun (Pixel 7 portrait, real touch, 6 seeds each, BUILD 56a7053)
| Persona | Stirred | Mid-walk stirs | Grabbed | Light lost in contact |
|---|---|---|---|---|
| slow | 3/6 | 0 | 3/6 | 10.5 / 0.7 / 2.1 |
| normal | 3/6 | 0 | 1/6 | 5.8 |
| curious | 6/6 | 0 | 6/6 | 7.7–26.6 |
Stir timing identical to 078f108 (idle ≈2.9 s). Players read the stir hint more now (12/12 stirred seeds vs 4/12 on 078f108) because the prompt no longer competes with it. Fidget: idle stirs 2.9 s, crawl 0.5 m/s stirs 2.9 s, 1.1 m/s never (peak 0.27), 1.0 s walk/0.5 s stand ×8 never (peak 0.33), 0.5 s walk/2.0 s stand ×6 stirs at 7.07 s, **0.3 s nudge/1.5 s stand ×8 never stirs (plateau 2.07)**.

## 7. Audio: patch 0014 (ae537b4)
`preview56a7053/audio/mix.wav` (10.3 s idle grab at the spine oak, master-bus tap, 48 kHz) vs `preview078f108/audio/mix.wav`; `audio/compare_0014_vs_078f108.json`, `analyze_*.txt`.
- Timing intact: hooks at stir 32.779, close 35.179, retract 37.877; no doubled hooks; peak −9.22 dBFS, 0 clipped.
- Real idle grab, band 300 Hz–4 kHz, 300 ms RMS peaks (dBFS): 

| | 078f108 | ae537b4 | Δ |
|---|---|---|---|
| close peak | −35.1 | −30.9 | **+4.2** |
| bump before close | −33.9 | −31.8 | +2.1 |
| close − bump | −1.2 | +0.9 | **+2.1 net** |
| stir peak | −29.6 | −31.0 | −1.4 |
| stir tail − stir peak | −4.4 | −6.1 | tail shortened/ducked (−1.7) |
| hold | −35.9 | −34.7 | +1.2 |
| release | −32.9 | −30.5 | +2.4 |
- Isolated one-shots (no bed), full band: close −30.9 → −27.1 (+3.8), release −32.9 → −29.8 (+3.1); band-limited close −38.7 → −31.7 (**+7.0**), release −34.3 → −30.5 (+3.8). So the claimed +8/+4 dB holds for the isolated cue, but in a real grab (with bed, stir and creep present) the audible gain is **+4.2 close / +2.4 release, and close stands only +2.1 dB over the bump before it.** Hold shimmer exists (buffers at 36.36 s) but sits below the game bed, effectively inaudible. This needs a human listen. [Sound]

## 8. Shade colour: observation only (no proposal)
Sampled (20×20 px mean) from `gfx/desktop/stileOak_5_hold.jpg` and cam shots:
- Sunlit grass ≈ RGB (141,162,108).
- Finger/hand shadow lobes ≈ (111,125,80) and (98,122,76): olive green.
- Oak cast shadow near the trunk ≈ (104,117,74): same green-olive family as the hand.
- Stone-wall shadow on grass ≈ (55,57,62) and (49,51,56): neutral dark grey-blue.
- Umbral/wall shadow slab at the meadow ≈ (38,32,64): violet-black.
So today the oak shadow and the fingers are one colour family, whereas wall/umbral shadows are a separate cooler, much darker family. No recommendation made.

## 9. Fun and polish review of Level 1 (rubric `fun-level-design.md`)
I did not touch the path, acts or lessons. Evidence: `S7_L1_tour_desktop_14pts.jpg`, `S7_L1_tour_p7_portrait_14pts.jpg`, `tour/<device>/tour.json`, replay shots in `shots/` and `shots/touch/`.
Pacing is healthy: 73.7 s run, min light 43.7 %, 0 deaths (F6/F7 comfortably met); the telegraph exists (F8); the world reads small and readable (F10); lamps act as rest beats (F11).

### Ranked fun fixes
1. **[Coder] / [Concept Designer] Grab camera hides the hero moment.** When the trunk is behind the camera the camera pulls to a 3.03 m Foto close-up and the hand is out of frame (all oaks, act-3 included). The best-looking asset (fingers) is not seen on phones in portrait. Keep ≥ ~5–6 m and/or orbit so hand + Foto share the frame for stir/close/hold. No change to the fingers.
2. **[Level Designer] / [Coder] Fidget sidestep.** A 0.3 s nudge every 1.5 s keeps the linger meter at a plateau of 2.07 and never stirs, so a savvy player can idle in the shade forever. Slow the decay or use hysteresis/net-displacement so micro-moves do not fully cancel.
3. **[Art] Meadow-oak cloud slab.** `Cloud_Bank`/`Cloud_Puff` read as a flat, hard-edged pale octagon covering the top third of the frame at the "Cloud shadows move" moment (S5). Looks unfinished. Soften edges, add alpha/volume, or lower it out of the follow-cam's view.
4. **[Art] Canopies are now dark.** Green, but heavy navy; near-black clusters when seen from under (intro oak under-view). Intro oak canopy is a large dark mass in the top-right third of the default hold frame (S3 row 2). Lift leaf value/saturation to match the bright meadow.
5. **[Coder] "Hold E/Rest: skip to the next sun window" is on screen at full light for most of the opening walk** (shown at 7/14 route points, including at 100 % meter at z 16, 40, 62). It is meaningful only when waiting or in shade. Show it only when light < ~70 %, in shade, or at a lamp.
6. **[Coder] Mobile HUD clutter / dev text.** Portrait shows build stamp, "Graphics: Mobile (tap Gfx to switch)", Restart/Gfx/Menu, objective chip, tutorial card, prompt and footer line at once (`S7_p7`). Hide stamp/gfx hint in release and let tutorial cards auto-fade.
7. **[Level Designer] / [Coder] Generic telegraph.** "⚠ Moving shade approaching" is the same text for every mover and is up at 5 of the last 6 route points with no direction. Add direction/icon or distinguish cloud/wall/moving shade.
8. **[Sound]** 0014 raises the close, but in context it is only +2.1 dB over the bump before it and the hold shimmer is inaudible; consider +2–3 dB more on close (or a short duck of the bed) and a shimmer that clears the bed. Needs a human listen first.
9. **[Coder] Hint lingers/limits.** Stir hint "The shade is reaching for Foto…" only fires for the first stir per session (N1); the Stile Lamp hint is still up 20 m past the lamp (z 100).
10. **[Art]** Hedge rolls (z 150–164) look glossy and sausage-like next to the painted grass; stone/umbral wall planes at z 210–229 read as flat black.

### Bugs / non-blockers (after fun list)
- B1 [Level Designer] Spine oak trunk + both stones lie outside the walkable terrain polygon, so Foto can never touch them (cosmetic; collision N/A).
- B2 [Coder] Prompt hide uses an `else if` chain: a lamp prompt wins near a lamp even during a grab (by design, not seen in practice).
- B3 (harness, not game) The tour teleports to z=62, inside the gate frame, so S7 z062 shows a huge plank; walking stops at z 61.3 and is fine.
No console errors in any run; no regressions found vs 078f108.

## 10. Artifacts
- Annotated shots: `preview56a7053/shots-annotated/` (S1…S7).
- Raw data: `preview56a7053/{prompt,cam,collision,gfx,lod,tour,cine,curious,audio,logs,shots}`; audio `preview56a7053/audio/mix.wav`, `mix_cutscene_p7.wav`, `mix_escape_p7.wav`.
- Scripts: `preview56a7053/scripts/` (run_live2.sh, r_prompt, r_collide, r_stones_spine, r_lastoak, analyze_cmp.py …).
