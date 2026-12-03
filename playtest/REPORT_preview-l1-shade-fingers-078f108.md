# Preview L1 shade-fingers retest: v7.2.3 · 078f108 (main result) + 56698f6 baseline

**Not Neon-reviewed** (self-review only; Neon is out).
Preview only. I did not merge, deploy or change the game, and I did not touch /workspace/shade-game or /workspace/lumen-v7release-wt. Fingers look kept (no redesign). L1 path, acts and lessons unchanged.
Date: Thu Dec 3 2026, run about 9:55 to 10:55 AM America/New_York.

## 0. Build timeline and stamp the player sees

| Time (ET) | Preview served | Stamp commit | What I did |
|---|---|---|---|
| about 9:55 | `56698f6` | `0accda4` "stamp preview v7.2.3 · 56698f6" | first runs (some got caught by the swap, see note) |
| about 10:15 on | **`078f108`** | **`794b4f6`** "stamp preview v7.2.3 · 078f108" | everything in sections 1 to 8 |

- **Stamp seen on the title screen and the in-game HUD, on all 5 devices (desktop, Pixel 7 portrait and landscape, iPhone 14 portrait and landscape): `v7.2.3 · 078f108`.** See `preview078f108/logs/stamp.json` and `shots/stamp_title_*.jpg`, `shots/stamp_hud_*.jpg`.
- The served build changed while my 56698f6 batch was running. To get a clean 56698f6 baseline I served the exact 0accda4 tree locally and re-ran there (`preview56698f6/`, logs, cine, collision, lod, gfx and tour only; the cam shots are not in the repo). The first mixed-provenance run was set aside and is not used for any build claim. Sound patch 0013 code is byte-identical in both builds, so the audio numbers hold for both.
- Every 078f108 log line carries `BUILD v7.2.3 · 078f108 live`.

## 1. Results at a glance (078f108)

| # | Item | Result |
|---|---|---|
| 1 | Stamp | **PASS** `v7.2.3 · 078f108` on 5 devices |
| 2 | Persona rerun (Pixel 7 portrait, real touch, 6 seeds each): mid-walk stirs | **PASS 0/6 slow, 0/6 normal, 0/6 curious** |
| 2b | Standing still near an oak still stirs after about 3 s | **PASS** stir at 2.9 s |
| 2c | Stop-and-go and crawl | **PASS with one gap**, see section 2 (a 0.3 s nudge / 1.5 s stand loop never stirs) |
| 3 | Camera vs trunks, all 5 hero oaks (desktop, Pixel 7, iPhone 14 landscape): Foto visible while the hand closes | **PASS** 0 occluded frames at 30 fps in every run; 4 of 5 oaks had a live grab; the last (act-3) oak could not be held, see caveat |
| 3b | Pull-in occlusion time | **0 frames (under 33 ms)**; Coder's 0.2 s did not reproduce |
| 4 | Bottom sun-skip prompt hidden during the Stile sequence, back after (Pixel 7 + iPhone 14) | **PASS** |
| 4b | Top-right "Next: window..." chip visible in the cutscene? | **NO, it is hidden in the cutscene** on all 5 devices (this differs from what I was told); it is visible before and after |
| 5a | Portrait cutscene framing (both suns in A, Foto + hand in B) | **PASS** Pixel 7 and iPhone 14 |
| 5b | HUD and touch controls hidden in cutscene | **PASS** |
| 5c | Stile message sequence, LD wording | **PASS** (timeline in section 4) |
| 5d | Hero-oak stone colliders | **PASS** 0 walk-throughs |
| 5e | Cutscene once per page session | **PASS** |
| 5f | Sound 0013 on mobile | **PASS** timing exact, no doubles, no clipping; `mix.wav` saved |
| 5g | Mobile oak trunk shards (Tree_Oak_A_LOD1) | **STILL THERE** |
| 5h | Pale canopy from above | **STILL THERE** unchanged |
| 5i | Closed-grab look vs 923870b / c2efc99 | **NO CHANGE** to the fingers' look |
| 5j | "Hold E: skip to the next sun window" always on | **Still on at 7 of 14 route points**; only hidden in the Stile sequence now (that is the intended change) |
| 6 | L1 completable, desktop and touch | **PASS** both, 0 deaths |

## 2. Persona rerun and linger timer (Level Designer's change)

Pixel 7 portrait, real touch stick and camera drags, seeds 1 to 6 for each persona, walking z 70 to about 140 (not a completion test). Data: `preview078f108/curious/pixel7-portrait/*.json`, `logs/personas_*.log`. Stirs are classified by what the player was doing when the hand woke: every stir came while the simulated player was **paused** (look-around, reading, or staring at the oak). None came while walking.

| Persona | Stirred | Stirred while walking | Hand contact | Light lost in contact |
|---|---|---|---|---|
| slow (stick about 50%) | 3/6 (spine oak) | **0/6** | 1/6 | 21.7 |
| normal | 3/6 (spine oak) | **0/6** | 1/6 | 5.8 |
| curious (stares at oaks) | 6/6 (spine oak) | **0/6** | 6/6 | 7.7 to 30.8 |

Pass 2 (c2efc99) for comparison: slow stirred 6/6, curious 6/6, normal 3/6, all while walking. Nobody died in either run.

Linger timer probes (real touch, stile-route start, `logs/linger.log`):

| Probe | Result |
|---|---|
| Idle next to the oak | stir at **2.9 s** (linger 3.0 s) |
| Crawl 0.5 m/s (9% stick) | stirs at **2.9 s** (under 0.6 m/s counts as lingering) |
| Creep 1.1 m/s (20% stick) | **never stirs**, linger peaks at 0.27 |
| Slow 2.2 m/s, walk 3.4 m/s, full stick 5.6 m/s | never stirs, peak 0.2 / 0.17 / 0 |
| Stop-and-go, 1.0 s walk / 0.5 s stand, 8 cycles | never stirs, peak 0.33 |
| Stop-and-go, 0.5 s walk / 2.0 s stand, 6 cycles | **stirs at 7.07 s** (3 cycles; linger builds across pauses: 1.77, 2.60, 2.97) |
| Nudge, 0.3 s move / 1.5 s stand, 8 cycles | **never stirs**, plateaus at 2.07 |

So the timer now follows the words ("if Foto lingers"). One gap: a player who nudges every 1.5 s, or creeps at 1.1 m/s, can stand next to an oak indefinitely without a stir. That is the 1.5x decay doing its job, but it means the trap can be sidestepped by fidgeting. Level Designer's call whether that is fine.

## 3. Follow camera vs hero-oak trunks (Coder's change)

Method: for each oak, a lit spot 4.3 m from the trunk on the route side, camera yawed so the trunk sits between camera and Foto (worst case), idle through stir / close / hold; then a camera swing onto the trunk side in 1, 6 and 15 frames; then strafing past the trunk at 3 and 5.6 m/s. 30 fps stepping, "occluded" = trunk (radius 0.6 m for the test) on the Foto to camera line. Data: `cam/<dev>/camtrunk.json`, `cam/<dev>/*_A_{stir_late,close,hold}.jpg`, `*_B_swing1_end.jpg`.

| | Desktop | Pixel 7 portrait | iPhone 14 landscape |
|---|---|---|---|
| Stile, Spine, Intro, Meadow oaks: occluded frames in steady / swing 1, 6, 15 / strafe 3 and 5.6 m/s | 0 | 0 | 0 |
| Camera distance during close and hold | 3.03 m | 3.03 m | 3.03 m |
| Last (act-3) oak | not testable, see caveat | same | same |

- **Foto is visible while the hand closes at all 4 oaks I could hold him at, on all 3 device setups.** Pull-in occlusion time: **0 frames at 30 fps, so under 33 ms.** The pull-in is instant, so Foto is never behind the trunk for a frame. Coder's "about 0.2 s hidden" did not reproduce at the intro, spine, stile or meadow oak (a per-frame repeat of the 1-frame swing at the stile oak gave a camera to Foto distance of 4.5, 3.0, 2.6, then 2.7 to 3.7 m, never under 2.5 m; `scripts9/r_camswing.mjs`).
- **Caveat, last oak (act3S):** the lit spot at 4.3 m does not exist there (Foto dies in the umbral zone), so the fingers never stirred at my test spot. Its camera numbers (3.03 m, 0 occluded) are valid for steering and swing, but I did not see a hand close there. Not verified.
- **What the player sees when it pulls in** (`shots-annotated/R2_camera_pullin_hand_closing_p7.jpg`): Foto fills the screen, 1.5 to 3 m away, and the trunk and the closing hand are behind the camera and **not in shot**. Only the lavender ring on the grass and Foto turning dark tell the player what is happening. See [Concept Designer]/[Coder] item in the findings.
- Walking away after a pull-in (`cam/camwalk_*.json`, `logs/camwalk_*.log`): the camera starts at 1.5 m and eases out to about 6.9 m in 1.4 to 1.6 s, max step 0.13 m per frame (4 m/s). No snap. At the stile oak, walking east right beside the trunk pins the camera at 1.5 m for the whole 1.8 s I watched.

## 4. Stile sequence, sun-skip prompt and chip (Pixel 7 and iPhone 14, portrait and landscape; desktop too)

Timeline, identical on Pixel 7 portrait and landscape and iPhone 14 portrait and landscape (desktop the same with keyboard wording), from `cine/<dev>/seq.json`:

| Time | What the player sees | Bottom prompt |
|---|---|---|
| 0.0 to 0.9 s | LIGHT card "Shade drains your light..." | "Hold Rest: skip to the next sun window" **shown** |
| 0.9 to 5.9 s | LAMPS card "Lamps refill your light and save your place. Hold Rest to wait." | **hidden** |
| 6.0 to 6.4 s | clear | hidden |
| 6.5 to 13.2 s | cutscene, only "Something stirs in the west..." (2.4 s), then no text; HUD and touch controls hidden | cutscene skip prompt only ("Tap to skip" / "Space / Enter / E: skip") |
| 13.3 to 13.7 s | clear (0.5 s gap) | hidden |
| 13.8 to 18.8 s | "The shade has woken. If Foto lingers by a shadow, it reaches for him. Lamps and sunlit patches are safe." | **hidden** |
| 18.8 s on | lamp wait prompt "Tap Rest: wait here (hold Rest to skip)" | lamp prompt shown |
| later (z 100 and beyond) | route continues | "Hold Rest: skip to the next sun window" **back** at z 100, 118, 150, 229 |

- One at a time with 0.5 s clear gaps: yes. Lamp wait prompt held until the shade line is done: yes. Skip path (real tap / Space on the cutscene): cutscene ends at once, the shade line still plays after 0.5 s clear, then the lamp prompt (`seq_skip.json`, 4 of 5 devices; I did not run the skip on Pixel 7 landscape).
- **Top-right chip** ("Next: window in 3 min · hold Rest to skip" / "tap Rest to wait"): visible before the sequence, during the cards, during the shade line and after. **Not visible during the cutscene on any device**: the chip is a child of the sun dial (`#sunDial > #evLine`), which `body.cine-on` hides. Screenshots `cine/<dev>/2_cineA.jpg`, `4_cineB.jpg` show only "Tap to skip" and the cutscene line. If someone saw it in the cutscene, it was in a different build or state.
- Route tour, bottom prompt per point (`tour/<dev>/tour.json`, desktop and Pixel 7): "Hold E / Hold Rest: skip to the next sun window" is shown at 7 of 14 points, lamp wait prompts at 4, nothing at 3. Same as 56698f6 outside the Stile sequence.

## 5. Carry-over rechecks

- **Portrait cutscene framing: PASS.** Shot A has both suns in frame (white sun and the dark violet-rimmed one), shot B has Foto and the hand's shadow over the plaza. Landscape also fine. `shots-annotated/R1_cutscene_portrait_078f108.jpg`.
- **HUD and touch hidden in cutscene: PASS** (`hudDuringCine` empty on all 5 devices; touch rect 0x0).
- **Stone colliders: PASS.** 8-angle walk-in test from 2.8 m at every stone of the stile, intro, meadow and last oaks: all block at about 0.97 m, 0 walk-throughs. The spine oak's two stones had no valid start positions (they sit against the trunk), so they are untested. `collision/`, `logs/stones_*.log`.
- **Cutscene once per page session: PASS.** Plays on the first walk; not again after death/respawn, after Restart/`enter(1)`, after re-entering via L2, or after the R key. A page reload resets it (module variable), which matches "per page session". `cine/once_*.json`.
- **Sound patch 0013 on mobile (Pixel 7 portrait, master output tap, 48 kHz):**
  - Timing matches the visual phases to within 11 ms: stir cue 32.917 s (state 32.928), close 35.317 s (35.320), release 38.027 s (38.027). Hold has no cue. In the cutscene the stir cue lands at 2.6 s in and the release at the end.
  - Levels, isolated cues, peak over a 300 ms window (dBFS): **stir -26.9, close -31.0, release -29 to -33.** Existing cues in the same take: creep -23.6, warn -22.5, die -21.8, lamp-rest -27.2. So the stir sits about 3 dB under the old creep, the close about 7 to 8 dB under, and the release 5 to 10 dB under. In a real grab with the game bed running, the close adds only about 6 dB over the floor and its onset is partly masked by the stir tail (onset at 1.27 s into its window).
  - Doubles: none. Hook counts match state transitions (stir 2/2, close 1/1, release 2/2); two stir hooks 0.6 s apart play one sound (1.8 s cooldown).
  - Clipping: none. Take peak -9.0 dBFS, 0 samples at or above 0.999; the cutscene take peaks at -14 dBFS.
  - Only the audio decode errors seen are the harness's `EncodingError: Unable to decode audio data` (4 per page, same as pass 2).
  - **`mix.wav`** (10.3 s, stereo 48 kHz: stir, close, hold, release of one idle grab at the spine oak): `preview078f108/audio/mix.wav`. Also `mix_cutscene_p7.wav` and `mix_escape_p7.wav`. Plots: `shots/audio_levels_p7.jpg`, `shots/audio_iso_levels.jpg`. Needs a human ear: I can measure level and timing, not whether the cues feel right.
- **Mobile oak trunk shards (Q1): STILL THERE.** Mobile quality still shows jagged dark shards over the oak trunk base at all three oaks; High quality shows a smooth trunk. `shots-annotated/R4_mobile_oak_shards_still_there.jpg`, `lod/`.
- **Pale canopy from above (Q3): STILL THERE, unchanged.** Pale grey-white canopy pixels average (193,193,187) and cover about 13% of the frame at pitch 0.8 and distance 13, identical in 56698f6 and 078f108.
- **Closed-grab look: NO CHANGE.** Same camera, same phase, mean absolute pixel difference over the whole frame: 923870b to c2efc99 0.00 to 0.02, c2efc99 to 56698f6 0.02 to 0.04, 56698f6 to 078f108 0.02 to 0.03 on desktop (0.06 to 0.27 on Pixel 7, small and not visible), out of 255. Stile, intro and meadow oaks, three phases each. `shots-annotated/R3_closed_grab_923870b_c2efc99_56698f6_078f108.jpg`.
- **L1 completion: PASS.** Desktop (keyboard physics replay of the solver plan, high quality): `levelwon`, 0 deaths, 73.7 s game time, minimum light 43.7. Pixel 7 (mobile quality, `touch.isTouch`, synthetic stick input as the stand-in for the thumb stick): `levelwon`, 0 deaths, 73.7 s. The persona runs above and the cutscene skip used real touch events; the full replay used the stand-in stick, not a physical thumb drag.

## 6. 56698f6 baseline (kept short, as asked)

Exact 56698f6 tree, served locally (`preview56698f6/`):
- Stamp `v7.2.3 · 56698f6`. Sequence wording, 0.5 s gaps and HUD/touch hiding correct; skip path works; portrait framing correct; stones block; once-per-session worked.
- The follow camera **still passed through trunks** (Q2). The linger timer was **still proximity based** (stir at 2.9 s at any speed from 1.1 to 3.4 m/s). Shards (Q1) and pale canopy (Q3) present. The bottom sun-skip prompt showed through the lamp card.
- Sound 0013 identical to 078f108 (same file).
- 078f108 fixes the camera (Q2), the linger (proximity) and the sun-skip prompt in the sequence. Nothing else changed visibly.

## 7. New bugs and ranked remaining findings (owner tags)

1. **[Coder] / [Level Designer]: the bottom prompt still says "Hold E: skip to the next sun window" while the hand is stirring.** It sits right above "The shade is reaching for Foto. Keep moving!" (see the closed-grab shots), so the player is told to rest and to move at the same moment. Hide the sun-skip prompt while any finger is in stir, close or hold. Medium.
2. **[Concept Designer] / [Coder]: the pull-in fixes visibility but removes the hand from the shot.** With the trunk behind the camera, Foto fills the frame at 1.5 to 3 m and the closing hand is out of shot; the hold shot shows only a ring and a darkening Foto. Consider pulling the camera sideways rather than in, or a short pull-back at the close. Medium-low.
3. **[Art]: mobile oak trunk shards (Tree_Oak_A_LOD1)** still show on Pixel 7 and iPhone 14 at default quality. Visible in every close-up of an oak on mobile. Medium-low (unchanged since pass 2).
4. **[Art]: canopy reads as a flat pale grey-white slab from above** (193,193,187). Low-medium (unchanged).
5. **[Level Designer]: the trap can be sidestepped by fidgeting.** A 0.3 s nudge every 1.5 s, or creeping at 1.1 m/s, never stirs the hand. If that is wanted, fine; if not, a longer decay window or a position-based component would close it. Low.
6. **[Sound]: the close cue is quiet** (about 8 dB under the old cues, about 6 dB over the bed in a real grab, partly masked by the stir tail) and the hold has no cue. Needs a human listen to `mix.wav`. Low.
7. **[Coder]: the LIGHT card (first card) still has the bottom sun-skip prompt behind it** for its 0.9 s on screen. It is before the sequence proper, so probably as intended. Cosmetic.
8. **[Coder] / [Concept Designer]: not verified at the last (act-3) oak:** no lit spot at 4.3 m, so the hand-closing view there is untested. I could not test it without changing the game.
9. Not a bug: `errs:4` per page is the harness's audio decode, same as pass 2.

## 8. Best shots

1. `preview078f108/shots-annotated/R1_cutscene_portrait_078f108.jpg`: portrait cutscene shots A and B on Pixel 7 and iPhone 14, no HUD, no chip.
2. `preview078f108/shots-annotated/R2_camera_pullin_hand_closing_p7.jpg`: camera pulled in at stile, spine and intro oaks while the hand stirs, closes and holds; Foto visible, hand out of shot.
3. `preview078f108/shots-annotated/R3_closed_grab_923870b_c2efc99_56698f6_078f108.jpg`: closed-grab look across 4 builds, unchanged.
(Extra: `R4_mobile_oak_shards_still_there.jpg`.)

## 9. Files and method

- Data: `preview078f108/` (main), `preview56698f6/` (baseline). Scripts: `preview078f108/scripts/` (`scripts8/` baseline set, `scripts9/` live set).
- Harness: puppeteer-core, headless Chrome with SwiftShader, devices desktop 1280x720, Pixel 7 412x915, iPhone 14 390x844 (both orientations), real touch through CDP `Input.dispatchTouchEvent`. Frame stepping through `__game.step`. SwiftShader is not a phone GPU, so frame rates and shader look on real phones can differ.
- Audio: master-bus tap through a ScriptProcessor at 48 kHz, real-time driver.
- Not run: real device (hardware) tests, Pixel 7 landscape skip path, spine-oak stone walk-ins, a hand-closing view at the act-3 oak.
