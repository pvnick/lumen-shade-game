# Lumen v7.1 · 0227eed: full playtest pass (grounded L1 + L1–L8 regression)

> **Not Neon-reviewed.** I tried Neon once (`agy --model gemini-4-neon-high --print`) at about 3:12 PM ET on Dec 2. It returned 429 "Individual quota reached… Resets in 130h36m", which is about 1:50 AM ET on Dec 8. I wrote this report myself and used no other model.

- **Build:** live https://lumen-shade-game.pvnick.workers.dev, main 509b632, workers lumen-shade-game 07ceb832 and lumen-asset-v7 c767700d.
- **Pass window:** Dec 2, 2:37–3:20 PM ET.
- **Harness:** headless Chrome with SwiftShader. Movement, physics and timing use `?fast&norender`. Rendered stills use `?capture` at High (desktop) and Mobile (Pixel 7) quality.
- **Devices:** desktop 1280×720 and 1440×900, Pixel 7 (412×915) and iPhone 14 (390×844), each in portrait and landscape, with real CDP touch.

## Stamp first
`v7.1 · 0227eed` appears on the title (#ver, #verStart, #verLevels, #verDone) and in the HUD on every viewport. The page creates **0 AudioContexts before Play and 1 after** (`logs/retest702.json`).

## Top fun fixes (ranked)
1. **[Coder] Fix the camera at the Dawn Shrine and the lamp posts. This is the first thing every player sees.**
   - Foto spawns 1.2 m in front of the shrine.
   - The camera ray hits the shrine and pulls the camera in to **1.64 m** (it wants 7.4 m). Foto becomes a blown-out white blob filling the screen (A1).
   - After a respawn, Foto is hidden behind or inside the shrine (A2).
   - The same thing happens at the Crestwatch Lamp (1.94 m) (A3) and anywhere a lamp post sits directly behind Foto.
   - v7.0.2 measured 7.41 m here, so the "Foto readable at the shrine" fix has regressed on the new layout.
   - Suggested fixes: let the camera ray ignore lamp/shrine colliders, or spawn Foto beside the shrine facing up the valley.
2. **[Level Designer] Make the brook (and the Sluice ditch) actual jump lessons.**
   - The brook is a walkable 0.8 m dip (bed y 0.2, banks inside the 20° slope limit). Walking straight through takes the same 1.4 s as jumping, at any x (A7).
   - The ditch is also walk-through.
   - The prompt "Space to jump. Clear the brook and the log." therefore teaches nothing at the brook. Only the logs force a jump: they are 0.8 m high and can't be walked around. That part is good.
   - Fix: make the brook too wide or deep to wade, make it a soft hazard (slow plus drain), or reword the prompt to "Jump the log".
3. **[Level Designer] Line up the "wait for the mark" prompts with the real windows, and keep the forced waits at lamps.**
   - The Ridge prompt says "rest until the East Ridge mark" (f 0.52), but the basin opens from Crestwatch at **f 0.47**.
   - The finale is crossable only at f 0.47–0.59 (about 19 s) and f 0.76–0.94.
   - Late arrivals wait 6–30 game seconds (for example, arriving at f 0.60 means 30 s). Resting at a lamp fast-forwards about 12×, so that costs only **about 2 real seconds**. These waits are fair and not dead time *if* the player rests.
   - Waits away from lamps run in real time: the drift sun patch takes about 8 s and the lee stone about 4 s. Those feel like tension rather than idling, but the touch copy "Hold Rest in this light" is wrong (see B5).
4. **[Art] The Act-3 evil-sun basin floor renders as a flat magenta grid** (A3, around Crestwatch).
   - It reads as a missing texture rather than dread.
   - The copy calls it the "red sun", but the sun and its tint are violet (`0xb828ff`) (A8). Pick one name and colour.
5. **[Sound] Give the Sluice Bell and the gates their own sounds.**
   - The bell plays the generic `lever.mp3`. There is no toll.
   - Both gates drop silently, although `sfx/open.mp3` ships and is never played.
   - A bell toll plus a gate grind would pay off the Act-2 puzzle.
6. **[Art] Obstacles still read as blockout on the new grounded terrain.**
   - The brook is a flat blue stripe.
   - Fences, the log and the hedges are dark brick slabs.
   - Ink pits are pure black rectangles.
   - The meadow, cottage and terrain splat look good, and they create a real sense of place in Act 1.
7. **[Coder] Keep tutorial prompts off key HUD.**
   - On desktop, the prompt covers the goal pill (A4).
   - On phones in landscape, it covers the Luminescence meter (A5).

## Results by area
| Area | Result |
|---|---|
| Stamp, AudioContext | PASS: v7.1 · 0227eed everywhere; 0 before Play, 1 after |
| Completability, desktop | **PASS L1–L8** (solver replay at High; L1 in 74 s game time, 0 deaths) |
| Completability, mobile quality | **PASS L1–L8** (replay at `q=mobile`, 0 deaths) |
| Touch-only, 4 devices | **PASS L2–L8** on all 4 devices. **PASS L1** on all 4 devices (min light 48%), using `mobile71.mjs`, see note below |
| L1 terrain walkability | PASS on 19 N–S sweep lines: Foto stays exactly on the terrain (Δy = 0), no floating or sinking. Spine steps 0.2/0.4/0.2 climb cleanly (Δy up to 0.47 on the step tops). Escarpments and bounds block. Slopes stop only at objects: lamp posts, logs, closed gates |
| Brook / ditch / log / knoll | Logs: walking into one stops Foto at z 46.04, and it can't be walked around; a jump clears it. Brook, ditch and knoll can all be walked (see fix 2). Jumping from a standstill against the log works |
| Pasture Latch, Sluice Bell | PASS. The gate blocks until F/Use is pressed; the latch sets sw0 and the gate drops to y −6; the bell sets sw1. Both persist through death. Touch Use works |
| Tutorial order | Walk → Jump → Use → Light → Lamps → Rest → Ink → Clouds → Jump (log) → Drift → Safe Light → Ridge → Red Sun. The order is logical, and the touch text uses stick/Jump/Use/Rest wording. The prompts show once per browser (localStorage) |
| Forced waits | Fair. Solver total wait is 24 s (6+2+8+4+4); lamp waits fast-forward about 12×. Details in fix 3 and `l1/waits71.json` |
| Three evil-sun acts | Act 1 hidden; Acts 2a/2b "smudge" (cosmetic only, no drain measured); Act 3 drains. Basin passable only in the windows above |
| **Finale west lane** | **PASS, the freebie is gone.** Walking x = −8 or −10 from Crestwatch died at every one of 13 departure times (f 0.25–0.95). The centre lane (x −4 to +4) survives only at f 0.50–0.56 |
| Death panel / respawn | PASS. Panel at 0.6 s; auto-rekindle at 3.517 s; Space, Enter and tap all work. Respawn goes to the last lamp. **But** the hint now says "levers…" (B6) and Foto is hidden at the shrine (B1) |
| Soft-locks | None found. Checked: latch then death, bell then death, resting at Crestwatch through the night (resumes at f 0.72), and standing in the brook bed, ditch bed, on the log, at the knoll edge and on the east flank. You can always walk out |
| HUD / toast | Portrait toast at 216 px / goal at 252 px: PASS on Pixel 7 and iPhone 14. mobile7 overlap scan: [] on Pixel 7 p/l and iPhone 14 portrait; iPhone 14 landscape has Rest touching the distance pill (B7). Desktop and landscape trigPrompt overlaps: B3, B4 |
| Collision sweep L1–L8 (desktop + mobile) | L2–L8 match v7.0-rc exactly: pen 0 except L5 (1) and L7 (2), plus the L7 fall at z≈93 (already in rc). L1 walk-inside flags are grass and tufts you walk through, plus three bounding-box false positives (log2, lee monolith, sluice fence); the shots show Foto against the surface, not inside it. collision7's L1 route "FAIL" is the same harness jump timing |
| v7.0.2 fixes | Death panel PASS. Toast at 216 PASS. Cottage is grounded on the knoll above the shrine (PASS). Stamp PASS. 0 AudioContexts before Play PASS. **Foto readable at the shrine: FAIL** (B1). **No levers text in L1: changed** (B6) |
| Audio | 0 clips; peak −6.7 dBFS over the 112 s capture (−9.0 in the excerpt). Loops: music/first-light, ambience/first-light, shade, night. One-shots fire once each (no double triggers): footsteps, lever ×2 (latch and bell), death, rekindle, level-solved. Jump and land were verified in `?fast` sfxLog. Mute drops to silence. No console audio errors |

**Harness note.** mobile7's L1 "FAIL" came from the harness, not the game. CDP never releases a finger that is simply dropped from `touchMove`, so `#tJump` stayed `.active` and the second tap was ignored. The old L1 never needed two jumps, so this hadn't shown up. `mobile71.mjs` lifts all fingers and re-presses the stick, and taps Jump while running. On a real phone the touchend fires normally.

## Bugs
**B1 (High, L1): the camera collapses onto Foto at the spawn, after a respawn, and at the Crestwatch Lamp.**
- Repro: start L1 on any device; or rekindle; or stand at (0, 212).
- Expected: camera at about 7.4 m with Foto readable, as in v7.0.2.
- Actual: 1.64 m at spawn and 1.94 m at Crestwatch; Foto is a blown-out blob. After a respawn, Foto is hidden by the shrine.
- Screenshots: `v71/shots-annotated/A1_L1_spawn_camera_1.64m.jpg`, `A2_…respawn…jpg`, `A3_…crestwatch…jpg`.
- Data: `logs/retest702.json` (viewports.cam) and `cam71.mjs` output.

**B2 (Medium, L1, design): the brook and the Sluice ditch don't need a jump.**
- Repro: hold W from z 33 to z 41 at x 0 or ±6.
- Expected: the jump lesson is required.
- Actual: Foto wades through the 0.8 m dip in 1.4 s. Shot: A7.

**B3 (Medium, desktop all levels): the tutorial prompt covers the goal pill.**
- Repro: 1280×720 or 1440×900, any L1 prompt.
- Expected: the prompt sits clear of `#goalCallout`.
- Actual: `#trigPrompt` at top 22 px overlaps `#goalCallout` at top 18 px. On touch, the goal pill is hidden while a prompt shows; desktop has no such rule. Shot: A4.

**B4 (Medium, phone landscape): the tutorial prompt covers the Luminescence meter.**
- Repro: Pixel 7 or iPhone 14 in landscape, L1 prompts.
- Expected: the meter stays visible.
- Actual: the prompt box (x 146–575, y 10–104) overlaps `#meterWrap`. Shot: A5.

**B5 (Low, L1 touch): wrong copy on the Safe Light prompt.**
- Repro: touch, drift sun patch at (−2, 184).
- Expected: "Hold Rest" does something.
- Actual: Rest doesn't fast-forward away from a lamp. The wait is 8 real seconds either way, so the copy should be "Stay in this light…".

**B6 (Low, L1): the respawn hint says "levers and the sun stay as they were".**
- L1 now has a latch and a bell, so the meaning is right, but "levers" doesn't match L1's world.
- Expected: "the gate, the bell and the sun stay as they were" (the v7.0.2 claim was no levers text in L1).
- Shot: A2. Data: `logs/death702.json`.

**B7 (Low, iPhone 14 landscape, L2/L3/L8): the Rest button touches the bottom distance pill.**
- Data: mobile7 `tRest~dist`, 10 hits. Shot: A6.

**B8 (Low, L1): the Ridge prompt asks the player to wait until f 0.52, but the basin opens at f 0.47.**
- Data: `l1/waits71.json` (crestwatch_lamp rows).

**B9 (Low, L1, copy and art): the "Red Sun" prompt is paired with a violet sun and tint.** Shot: A8.

**B10 (Low, L1, sound): the Sluice Bell reuses `lever.mp3` and the gates are silent.** `open.mp3` is unused. Data: `audio/audio_log.json` and the sfx71 log.

**Unchanged and not refiled:**
- Forced-show toast overlaps the goal pill on desktop and in landscape. Same as v7.0.2.
- Collision results for L5 and L7. Same as rc.
- Known issues: early-click lag on the title under 20× throttle, and Foto glowing bright in sunlit patches on mobile.

## Audio for a human listen
- `v71/audio/mix.wav` is 45 s of L1, 44.1 kHz stereo: spawn linger, the walk, the latch lever and gate, rest at the Stile Lamp, the ink drink and the Sluice Bell. The full 112 s webm and the timeline plot (`audio_timeline.png`) are in the same folder.
- Listen for:
  - Whether the bell moment lands with a lever click alone.
  - The music-to-ambience balance in the meadow.
  - Whether the evil-sun burn (in the full webm, 53–78 s) reads as danger.
- Realtime SwiftShader is slow, so the walk segment in the capture stalls before the jumps. Jump and land were verified objectively in `?fast` instead.

## Annotated shots
![A1_L1_spawn_camera_1.64m](v71/shots-annotated/A1_L1_spawn_camera_1.64m.jpg)
![A2_L1_respawn_foto_hidden_levers](v71/shots-annotated/A2_L1_respawn_foto_hidden_levers.jpg)
![A3_L1_crestwatch_camera_magenta](v71/shots-annotated/A3_L1_crestwatch_camera_magenta.jpg)
![A4_desktop_prompt_over_goal](v71/shots-annotated/A4_desktop_prompt_over_goal.jpg)
![A5_landscape_prompt_over_meter](v71/shots-annotated/A5_landscape_prompt_over_meter.jpg)
![A6_i14l_rest_vs_dist_pill](v71/shots-annotated/A6_i14l_rest_vs_dist_pill.jpg)
![A7_L1_brook_walkable](v71/shots-annotated/A7_L1_brook_walkable.jpg)
![A8_L1_west_lane_dark_violet_sun](v71/shots-annotated/A8_L1_west_lane_dark_violet_sun.jpg)

## Evidence
- `v71/l1/`: terrain, jump and gate probes (`l1v71.json`); flow, prompt order, lanes, acts and soft-locks (`l1flow71.json`); solver waits by arrival time (`waits71.json`).
- `v71/l1mob/`: touch-only L1 on 4 devices.
- `v71/mobile/`: L1–L8 on 4 devices.
- `v71/collision/`: desktop and mobile sweeps.
- `v71/logs/`: replays, death, retest and audio logs.
- `v71/shots/` and `v71/shots-annotated/`.
- `v71/scripts/`: l1v71, l1flow71, waits71, skip71, cam71, prompt71, mobile71, audio71, sfx71, l1caps71.
