# Lumen · L1 shade-fingers PREVIEW · deeper pass 2 (tested on c2efc99, pass 8c)

**Not Neon-reviewed.** Neon is still out. I reviewed every screenshot and number myself and used no other model.
- Test window: about 8:55 to 9:45 AM ET, Thu Dec 3 2026. The session was interrupted at about 9:45; this report was finished from the saved data in `preview8c/` plus a few small checks (stamp, patch lookup, wording lookup, one live comparison). No captures were redone.
- Constraints honoured: the finger look is untouched (Paul: "Actually its looking fabulous"). L1 stays as it is (same path, acts, lessons). Preview only; nothing merged, deployed or changed. No edits to `/workspace/shade-game` or `/workspace/lumen-v7release-wt`. No git config change. No messages sent.
- First-batch report: `playtest/REPORT_preview-l1-shade-fingers-923870b.md`.

## 0. Which build, and what is served now

| What | Value |
|---|---|
| First-batch data (`preview923/`) | **923870b** (pass 8b). The bundle then contained the 8b constants `1.85-1.35` and the old finger lengths. |
| **This pass's data (`preview8c/`)** | **c2efc99** (pass 8c: closed grab from five explicit finger lobes). All captures used `?v=c2efc99`. |
| Branch `origin/l1-shade-fingers` head (fetched 9:46) | **c2efc99**. Nothing newer. |
| **Preview URL serves now (9:46)** | **c2efc99 / pass 8c.** The HTML is byte-identical to the copy I took at 8:56 (md5 `1af812f0…`). Markers: `1.5-.664` present, the new tip table `[1,.3,0,.3,1]` present, `1.85-1.35` absent. |
| Stamp the player sees | Still **`v7.2.3 · 13e1a08`** (title and HUD). `game/version.js` was not touched by 8c, so the stamp still does not identify the build (first-batch #11, still open). |
| Live | v7.2.3, no fingers, untouched. |
| Level Designer's final Stile wording | **Not in the build yet.** The bundle has no "sunlit patches are safe"; it still has the old hint strings. Coder has not landed it. |
| Sound patch 0013 (`62ead25`, audio branch) | **Not in c2efc99.** `git merge-base --is-ancestor` says no, and `62ead25` is only on `origin/audio`. It adds synthesised cues in `audio/v7/v7audio.js` (+49 lines) plus a patch file and a test, no new mp3. There was nothing to recapture or measure on mobile. See section 6. |

**What pass 8c changed vs 923870b:** only `game/fingers.js` (closed-grab outline) and its test. I compared the grab frames side by side (`shots/grab_compare_923_vs_8c.jpg`: meadow oak, stir late, close, hold, retract). I see no clipping, flicker, missing parts or breakage in 8c. The outline is slightly rounder; otherwise it reads the same as the look Paul approved. **Heads-up for CoS:** the build behind the preview moved after Paul's "looking fabulous" at 8:20 AM, so Paul may want to glance at c2efc99.

## 1. First-batch recheck on c2efc99 (nothing but `fingers.js` changed, so I expected no change)

| Item | Status on c2efc99 | Evidence |
|---|---|---|
| Portrait cutscene framing | **Unchanged (still a bug).** Shot A clips the evil sun at the left edge and the golden sun is off-screen. Shot B (2.3 to 6.8 s) has no Foto: the hand reaches off the right edge, and only a sliver of oak trunk shows at the left edge. | `shots/recheck_p7_portrait_cine.jpg`, `cine/pixel7-portrait/`, `cine/iphone14-portrait/` |
| Stile text conflict | **Unchanged.** Lamp hint "Foto will rekindle here. Tap Rest to wait…" for about 3.3 s during the cutscene (E/Rest skips it). After the cutscene: card, prompt and the "shade has woken…" hint at once. "Something stirs in the west…" is still never visible. The new wording is not in the build. | `cine/*/cine.json`, `tour/pixel7-portrait/z080.png` |
| HUD over cutscene | **Unchanged.** Meter, dial, goal, graphics label and the phone stick and buttons all stay up. | `cine/desktop/cine_08_t3.27.png` etc. |
| Hero-oak stones | **Unchanged (still walk-through).** Walking at the stone at (10.8, 78) ended with Foto at (11.64, 77.69), past it. | `gfx/desktop/shots.json` (`rocks`), `gfx/desktop/rock_10.8.png` |
| Preview stamp | Unchanged, still `v7.2.3 · 13e1a08`. | `shots/title_desktop.png` |

**Note on the new Stile wording** ("one message at a time"): in this build the Stile area shows up to four text blocks (goal pill, lamp card, bottom prompt, hint). The bottom prompt line ("Press E: wait here", or "Hold E: skip to the next sun window") is a separate system from the card and the hint. When Coder applies the wording, also suppress that prompt for the cutscene and for the first few seconds after it, or "one at a time" will not hold on screen. [Coder]

## 2. New findings, ranked by how much they hurt fun or polish

| # | Sev | Tag | Where | Finding | Evidence |
|---|---|---|---|---|---|
| **1** | **High (phones)** | **[Art]** (asset), [Coder] if the fix is code | Every hero oak, Mobile and Low quality | **The hero oak trunk renders as shattered shards on phones.** On Pixel 7 at default Mobile quality, and at Low, the trunk is a pile of torn, floating triangles in brown and near-black purple. At High quality the same view is a clean bark trunk. It shows in ordinary play near any oak, in the Stile cutscene (left edge, portrait), and fills the screen when the camera is behind the trunk. In L1 the only users of `Tree_Oak_A_LOD1` are the 5 hero oaks (2 instanced meshes: 872 and 1132 triangles, scale 1.45). The same asset is used for ambient oaks on mobile in other levels (`main.js` around line 642), so it may break there too. I did not check those levels. | `shots-annotated/Q1_mobile_oak_trunk_shards_BUG.jpg`, `shots/lod_compare_p7.jpg`, `lod/`, `cam/pixel7-portrait/*_behind2.2.png` |
| **2** | **Medium** | **[Coder]** | Follow camera near any oak trunk | **The follow camera ignores the oak trunk, so Foto can vanish behind it exactly when the hand closes.** The live follow ray skips cylinders, and the trunk colliders are `noCam`. Only the capture-mode camera (used for my first-batch shots) pulls in for them. With the camera 4.3 m behind a trunk, the trunk fills 1/7 of the screen, Foto is hidden, and only a tail tip shows. Reproduced at 5 of 5 oaks (the camera line runs through the trunk). It also happens in natural play: in 1 of 3 curious runs with camera tracking (seed 4) the camera line crossed the spine trunk for 16 frames (about 1.6 s). No camera snap or jump from trunks (the live ray never reacts to them); the problem is occlusion only. Suggested fix, leaving the fingers alone: include the trunk cylinder in the follow ray, or fade or ghost the trunk while it is between camera and Foto. | `shots-annotated/Q2_camera_through_trunk_hides_Foto.jpg`, `cam/desktop/*_behind2.2.png`, `cam/cam.json` per device, `curious/pixel7-portrait/curious_s4.json` (`camStat`) |
| **3** | **Medium-Low** | **[Level Designer]** decides, [Coder] implements | Spine oak, first real stir on the route | **Slow walkers get stirred while walking.** The linger timer counts time inside the near radius (about 7.6 m), moving or not. The route passes the spine oak at x = -4 (5.8 m from the trunk), which is a chord of about 9.8 m, so anyone averaging below about 3.3 m/s (stick below about 58%) gets the stir mid-walk. In my simulated players (6 seeds each, real touch stick on Pixel 7 portrait, 3 personas): slow stirred 6/6, curious 6/6, normal 3/6. Nobody died. The stir fires without the player "lingering", while the hint text says "if Foto lingers". The Stile oak is 9.6 m off the route, so the spine oak is the first stir a typical player meets, not the Stile one. Two options that keep the same lesson: make the timer count only when Foto is slow or still (matches the words), or keep the mechanic and reword. Level Designer's call. | `curious/pixel7-portrait/*.json`, `logs/curious_runs.log`, `logs/curious_runs2.log` |
| **4** | Low-Medium | **[Art]** | Hero-oak canopies, raised or pulled-out camera | **The canopy reads as a flat pale grey-white slab from above.** At camera pitch 0.8 and distance 13 the canopy is mean RGB (188,190,187) against grass (154,160,109). From inside it (pitch 1.15) the leaf cards are large and pale mint (181,195,149). At the default camera (pitch 0.36, distance 7) the canopy is lush green or out of frame (see `gfx/desktop/stileOak_5_hold.png`), so this only shows when the player orbits up or zooms out. The close-up "near-white" I noted in the first batch was this. | `shots-annotated/Q3_canopy_pale_from_above.jpg`, `cam/desktop/meadowOak_wide3_p0.8.png`, `cam/desktop/introOak_under1.6.png` |
| **5** | Low | **[Coder]** / [Level Designer] | L1, most of the route, sun | **"Hold E: skip to the next sun window" sits on screen most of the walk.** It comes from `canNonLampSunSkip`, which is true wherever Foto's current spot stays sunny until the next window. It is shown at z 16, 40, 100, 118 and so on, in the tour captures. It is **not new**: the code is identical in v7.2.3, and live shows it at z 16 too. It competes with every new message, including the new Stile sequence. It is also useful by accident: resting counts as safe from the fingers, so holding E near an oak is a valid escape, but nothing teaches that. Suggest suppressing the line during the Stile sequence only. A broader change belongs with Level Designer. | `tour/desktop/*.png`, `tour/live_z016_desktop.png`, `shots/tour_pixel7-portrait.jpg` |
| **6** | Low / Info | **[Level Designer]** | Touch escape fairness | **Judgement on Q4: fair.** See section 3. No change needed. Optional: the fast escape is "away from the tree", while the hint says "keep moving", which along the route leaves the reach later. | `shots-annotated/Q4_touch_escape_matrix.jpg`, `escape/*/*_escape.json` |
| **7** | Info | none | Harness | **`errs:4` is harness noise.** All 4 are `EncodingError: Unable to decode audio data`, thrown at the first CDP touch in `?fast&norender`. They reproduce on live v7.2.3 with the same harness, and a normal (non-fast) load on both builds gave no page errors. Not a branch regression. | `scripts7/qtest3.mjs`, `qtest3l.mjs`, `qerr.mjs`, `qerr2.mjs` |

**Correction to the first batch.** I wrote that the stirring hand never drains Foto. That holds for a still Foto, but running across the reaching hand's shade costs about 1 to 4% (seen in the escape runs). Also, my first-batch captures used the capture camera, which does pull in for trunks. This pass uses the live follow camera (`?fast&norender`, stepped 1/30 s, `renderOnce` for shots).

**Checked and dropped.** In one tour shot Foto looked blown out to a white silhouette at the Dawn Shrine. I re-ran that exact view on live and on the branch at 40 and 150 steps: white fraction 0.011 vs 0.011 and 0.013 vs 0.013, so it was a transient and not a branch problem.

**Superseded.** My first-batch #5 ("two shade palettes in L1") is replaced by Art and Concept's joint proposal (all L1 shade becomes the fingers' grey-green (83,94,63); violet only for the bad sun's disc, rim and rays). I propose nothing that conflicts, and no fingers recolour. My G3 measurements stay as the baseline; if Paul approves, the recheck is that ordinary shadows, the safe lee and the umbral veils measure grey-green and the bad sun stays violet.

## 3. Real-touch escape (Q4): is it fair?

Setup: Pixel 7 portrait, CDP touch on the real stick and Sprint button, camera facing the trunk, Foto 4.3 m from the trunk on a verified lit spot. Reaction delay is the time after the stir starts before the thumb moves. Stir is 2.4 s, close 0.7 s. iPhone 14 landscape gave identical cells.

- **Straight back (away from the trunk) and back + Sprint:** 0% at every delay from 1.2 to 2.6 s. Only the earliest delay (0.6 s) brushes the reaching hand for 0 to 1%.
- **Strafe or route heading at full stick:** 0% up to 1.8 s. At 2.2 s: 0 to 3%. At 2.6 s: 4 to 7%.
- **Route heading + Sprint:** 0 to 5% at every delay. Sprint never hurts. The 1 to 3% cells are from running across the reaching fingers' shade.
- **Route heading at HALF stick (about 2.8 m/s):** caught from 1.8 s on (3 to 4%), then 11 to 15% at 2.2 and 2.6 s.

Why it is fair:
- The warning is stir 2.4 s plus close 0.7 s, so 3.1 s before the drain starts. Leaving the reach takes about 1.2 s at full stick and about 2.3 s at half stick, so the slack is about 1.9 s at full and 0.8 s at half.
- The rubric's F13 asks for at least 1.5 s of slack at 85% speed. That is about 1.75 s here, which passes. Half stick fails it, but the worst outcome is 15%, and a full idle grab was 59 to 71% in the first batch, so nothing is unfair.
- It is a soft, forgiving catch, which suits a tutorial.

The "n/a" cells in Q4 are trials where the stir was not detected within the harness window; they are not failures.

**Simulated curious players** (Pixel 7 portrait, real touch stick and camera drags, 6 seeds per persona; seeds 1 to 3 were also run on iPhone 14 portrait with bit-identical output because the RNG is deterministic, so n = 6, not 12; only walked z 70 to 140, so this is not a completion test):

| Persona | Stirred | Hand contact | Light lost where in contact |
|---|---|---|---|
| Slow (about 2.8 m/s) | 6/6 | 2/6 | 15.4%, 17.5% |
| Normal (about 4.5 m/s) | 3/6 | 2/6 | 2.1%, 7.7% |
| Curious (walks up to each oak and stares) | 6/6 | 5/6 | 2.4%, 6.3%, 7.7%, 11.9%, 21% |

- Seeds 4 to 6 alone: curious lost 21% and 11.9% in 2 of 3, and slow lost 0 in 3 of 3. Across all 6 seeds slow did make contact in 2.
- 0 deaths.
- Losses can include some environment shade near the spine oak, so they slightly overstate the fingers' share.
- The Stile oak never lingers in these runs, because the oaks are not armed until the cutscene has played.

## 4. What is good and should be kept

- **The finger look and the grab sequence** (not judged, Paul approved it; the 8c change causes no visible breakage).
- **Stile oak grab (desktop, hold):** `gfx/desktop/stileOak_5_hold.png` shows the lush oak and the hand in place. Good shot to keep.
- **The escape is forgiving** for back-pedal, sprint and strafe at any reaction time.
- **No deaths** in 18 simulated runs.
- **The cutscene is still skippable and does not repeat after death** (first batch, unchanged).

## 5. Other polish noticed on the L1 tour (all pre-existing, not tagged as new)

Persistent developer labels crowd the portrait HUD: "Graphics: Mobile (tap Gfx to switch)", the version stamp, and the bottom status line. Combined with the toast, goal pill and prompt they take a lot of the top and bottom of the screen. [Concept Designer] / [Coder]. This is the first look a phone player gets. See `shots/tour_pixel7-portrait.jpg`.

## 6. Sound patch 0013: status and what I will do when it lands

Not in c2efc99, so there was nothing to measure on the preview. Once Coder applies it to `l1-shade-fingers`:
1. Recapture the grab on a phone (stir, close, hold, release).
2. Measure the three cues' levels with `paudio.mjs` against the existing creep, warn and footstep cues.
3. Check the cues fire on every stir, with no doubles.
4. Check they are audible on phone speakers (the old stir cue's low content may not be).

## 7. Worth a later look

1. Re-run the Stile sequence and the portrait cutscene framing once Coder lands the new wording.
2. A recapture after the Sound patch.
3. Tree_Oak_A_LOD1 on other levels on Mobile.
4. Hero-oak trunk fade or pull-in once Coder picks a fix.
5. A full-route completion run with a real stick, if wanted.

## 8. Artifacts
`playtest/preview8c/`: `shots-annotated/` (Q1 to Q4), `cam/`, `curious/`, `escape/`, `lod/`, `tour/`, `gfx/`, `cine/`, `shots/`, `logs/`, `scripts/`.

Best shots: Q1 (`Q1_mobile_oak_trunk_shards_BUG.jpg`), Q2 (`Q2_camera_through_trunk_hides_Foto.jpg`), Q4 (`Q4_touch_escape_matrix.jpg`). Optional: Q3.
