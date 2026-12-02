# Lumen · v7.1.1 · 1d08c03 — retest + full pass

**Not Neon-reviewed.** Neon is still out (last try 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8), so I wrote this report myself and used no other model. Test window: 4:45–5:40 PM ET, Wed Dec 2 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev · main `2bed362` · Worker `lumen-shade-game 4b269ffe` · `lumen-asset-audio e88fb6ac`
- Stamp: `v7.1.1 · 1d08c03` on title, levels menu, HUD and the corner stamp (PASS). AudioContext count: 0 before Play, 1 after.
- Rig: desktop 1280×720 (and 1440), Pixel 7 + iPhone 14, portrait + landscape, real touch (CDP); `?fast` / `?capture` hooks; collision sweep (desktop + mobile, L1–L8); audio capture recorded from the live AudioContext.
- Artifacts: `playtest/v711/` (logs, mobile, shots, shots-annotated, collision, l1, audio, review). Annotated shots: `playtest/v711/shots-annotated/`.

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it is fun-relevant |
|---|-----|-----|-----------------------|
| 1 | **[Coder]** | Make **Hold Rest on safe-light patches actually fast-forward** (B5 still FAILS). Root cause: `canNonLampSunSkip()` → `nextGoGap()` is 1e9 because L1's `events` use `when:{…}` and have no `text`, so `sundialEvents()` filters every L1 event out; the new `scanSpotStaysSun` / `waiting` fixes in main.js therefore never run. Either give the L1 events a `text` (or teach `sundialEvents()` about `when` events) or drop the rest-to-skip hint on patches. | Drift/Safe-Light is the L1 "patience" beat. The hint says *"Rest at the Hedgewatch Lamp (just behind you) to skip"* — it sends the player 6 m back into the front. Holding Rest at the patch does nothing, so the player waits 8–25 real seconds (phone players especially). |
| 2 | **[Level Designer]** | **Close the sluice-ditch bypass.** `sluiceWater` only spans x −12…−5 (w 7), the corridor is |x|≤10+. Walking (0,184)→(0,189)→(−3,191)→(−7.5,192.2), or straight up x=−12.5, reaches the bell with no jump. Make it span the corridor like the brook (w 20) or add a mirror wall at the west end, **and** keep the bell reachable from the near bank. | The v7.1.1 headline was "the brook and sluice jumps are enforced". The brook is. The sluice is a free walk-round for any player who is not already at x −12…−5, so the second jump beat is optional. |
| 3 | **[Sound]** | The new **−2.2 dB rest duck does not reach the dominant bed.** `L1_REST_DUCK` is applied to `L1.nodes.atmos`, which only carries the v7 L1 chain (birds/air/under/dread). The big bed is the `first-light` ambience loop in music.js (`music.ambience.targetGain` = 0.30 at rest and walking). Measured: ambience stem weight −18.1 dB (v7.1) vs −18.2…−18.7 (v7.1.1) at the Dawn Shrine; the music insert correctly drops 0.76→0.62 (lpf 9200→3200 Hz). Apply the same ×0.78 to the ambience target while the room role is `rest`. | At the shrine the player hears music ducked −2.7 dB with the biggest bed unchanged, so the bed sits proud of the music exactly where the rest moment is meant to be quiet. |
| 4 | **[Art] / [Coder]** | **Give the brook and ditch a visible, audible "no wading" language.** Both are now invisible hard walls (`brookWater` top y 1.65, wall at z 35.9; ditch at z 188.5/191.5) behind a flat translucent teal strip. Foto simply stops at z 35.54 with no splash, hop-back, toast or foam line. | A hard wall that the art reads as shallow water feels like a bug on first contact. A foam line + "too deep" splash/hop-back would make the jump read as the answer. |
| 5 | **[Sound]** | **Tighten the gate-chime cues by ~0.13 s.** Measured in the live audio log: lever→open **0.480 s** (asked 0.35), bell→open **1.237 s** (asked 1.1). The game's interact hit-stop slows the world `dt` to ~0.45× for the first ~0.25 s after a use, and `_gateCues` counts down on that dt. Count cues in wall time or queue 0.22 / 0.97. | Both land fine musically, but the bell chime now arrives while the 3.3 s toll is still blooming; −0.13 s would line it up with the strike peak. |
| 6 | **[Level Designer]** | **Mark the lee stop on the dial.** East Ridge mark 0.47 is exactly the solver's earliest no-wait departure, which is right. But a straight walk down the basin centre/east from the mark dies at z≈238 (ridge shade runs to f≈0.52); the player must take the lee of the stone and wait ~0.03 f. The reworded prompt says so, but nothing marks the lee spot. A small second tick ("go" at 0.52) or a lit lee pad would stop the "I rested to the mark and still died" read. | Fair-death clarity at the L1 finale. |
| 7 | **[Level Designer]** | Decide if hop-spam out of the bed is intended. From the brook bed, repeated Jump + W lands on the invisible box top (y 1.65) and walks across; same at the ditch. It is retry-friendly (good), but it means the jump window is a soft gate. If it should be hard, lower the box top below the jump apex over the bed or make it non-standable. | Tuning the jump beat. |
| 8 | **[Art]** | Crestwatch basin: the magenta checker floor reads very hot next to the amber lamp (annotated shot `B1_crestwatch_camera_PASS`). The "violet sun" copy now explains it, but a slightly cooler/less saturated tile would let Foto's silhouette carry more. | Readability. |

---

## 2. Rechecks — pass / fail

| Check | Result | Evidence |
|---|---|---|
| Stamp `v7.1.1 · 1d08c03` (title, levels, HUD, corner) | **PASS** | `logs/retest702.json` |
| **B1** camera at Dawn Shrine / Crestwatch ≈7 m (spawn + respawn) | **PASS** | Capture camera and live non-capture camera both **7.41 m** at spawn (1.4,1,10.4), Crestwatch, Stile, Spinegate, Hedgewatch, and after respawn at Hedgewatch and Crestwatch; desktop and Pixel 7 portrait. v7.1 was 1.64 m / 1.94 m. `B1_spawn_camera_7m_PASS`, `B1_crestwatch_camera_PASS` |
| **B3** desktop `trigPrompt` vs `goalCallout` | **PASS** | prompt y 62–118 (was 22), goal y 18–52 at 1280 and 1440. `B3_desktop_prompt_vs_goal_PASS` |
| **B4** phone-landscape prompt vs `meterWrap` | **PASS** | prompt left 200 px, clear of meter on Pixel 7 and iPhone 14. `B4_landscape_prompt_vs_meter_PASS` |
| **B7** iPhone 14 landscape Rest vs distance pill (L2, L3, L8) | **PASS** | mobile71 `hudOverlaps: []` on L1–L8 (v7.1 had 10 `tRest~dist` hits). `B7_i14_landscape_rest_vs_pill_PASS` |
| **B6** respawn hint says latches, not levers | **PASS** | "Foto rekindles at the Dawn Shrine (the gate, the bell and the sun stay as they were). Press E to wait for the next window." `leverMention:false` |
| **B9** act-3 prompt says violet sun | **PASS** | "Violet Sun — The violet sun drinks the open ground. Shelter behind the stone, then go." |
| **B8** East Ridge mark 0.47 + reworded prompts | **PASS** | Dial shows "East Ridge" at 0.47; Safe Light / Ridge / Violet Sun copy as specified. Solver: earliest no-wait departure from Crestwatch is f 0.47 (0.45 needs a 4 s wait); straight lanes do not survive until ≈0.50 (see fun fix 6) |
| L1 brook jump enforced, cannot be waded | **PASS** | Wading blocked at z 35.54 at every x incl. the edges ±9.6/±9.9; take-off window walk z 32.5–35.5 (sprint ≥31); take-off z≥36 or ≤32 fails into the bed (recoverable). `L1_brook_enforced_PASS`, `l1/jump711.json` |
| L1 sluice jump enforced, cannot be waded | **FAIL (bypass)** | Wading the ditch is blocked, but x −12.5 and the (0,184)→(−3,191)→(−7.5,192.2) route reach the bell with no jump. See B10. `L1_sluice_ditch_BYPASS_walk_BUG` |
| **B5** Hold Rest on safe-light patches (touch) | **FAIL** | Keyboard and a real CDP touch hold on #tRest at the drift patch (−2,184) and lee patch (0,229), f 0.26–0.50: no fast-forward, game time = real time; `canNonLampSunSkip()` false. Control: Crestwatch lamp skip works (35.6 game s in 3 real s). `B5_safe_light_hold_rest_FAIL`, `l1/patch711*.json` |
| **Sound** Sluice Bell tolls as `bell.mp3` | **PASS** | `bell.mp3` started once at the press, rate 0.99–1.0, dur 3.3 s |
| `open.mp3` ≈1.1 s after bell | **PARTIAL** | measured **1.237 s** (live capture, 59 fps), sim 1.233 s at dt 1/30, 1/60, 1/120 |
| Pasture Latch plays lever then open | **PASS (timing +0.13 s)** | `lever.mp3` then `open.mp3` **0.480 s** later (spec 0.35). One `open` per first use; second press plays only the click |
| No double triggers / no clips | **PASS** | exactly 1 bell, 1 lever, 2 open (latch + bell); peak −7.2 dBFS; mute −89 dB RMS, unmute restores |
| Beds duck ≈2.2 dB at rest (v7.1 only −1.8 LU) | **PARTIAL / FAIL on the mix** | wiring OK: `atmos` 0.78 at rest (−2.2 dB) vs 1.0 walking, music insert 0.62 vs 0.76. But the ambience bed is not on that bus (fix 3); fit shows no measurable lowering |
| All 8 levels completable, desktop | **PASS** | replays L1–L8 high + mobile quality: 0 deaths each; L1 74.13 s, min light 41 |
| All 8 levels completable, touch | **PASS** | mobile71 on Pixel 7 and iPhone 14, portrait + landscape: L1–L8 PASS, 0 deaths, 0 errors, `hudOverlaps: []` |
| Soft-locks | **none** | latch/bell persist through death; resting at Crestwatch through night works; bed of brook/ditch recoverable |
| Death panel | **PASS** | panel at 0.6 s, auto-rekindle 3.517 s, Space/Enter/tap all work |

---

## 3. Bugs (new first)

| ID | Sev | Level | Summary |
|---|---|---|---|
| **B5** (still open) | **Medium** | L1 Drift / Lee | Hold Rest on safe-light patches does not fast-forward. Repro: `?level=v7-first-light`, latch open, f 0.36, teleport (−2,184), hold E (or hold the Rest button). Expected: world fast-forwards while the patch is safe. Actual: game time = real time, hint "Rest at the Hedgewatch Lamp (just behind you) to skip." Root cause in fun fix 1. Shot `B5_safe_light_hold_rest_FAIL`. |
| **B10 (new)** | **Medium** | L1 Sluice | Ditch is bypassable by walking: `sluiceWater` x −12…−5 only. Repro: after the latch, walk (0,184)→(0,189)→(−3,191)→(−7.5,192.2): reaches "Ring Sluice Bell" with no jump; x −12.5 also passes. Expected: crossing requires the jump like the brook. Shot `L1_sluice_ditch_BYPASS_walk_BUG`. `l1/jump711.json` (`ditchAround`, `ditchEdges`). |
| **B11 (new)** | **Low** | L1 Brook/Ditch | The invisible `brookWater`/`sluiceWater` boxes have a walkable top (y 1.65 / 3.65). Hop-spamming from the bed lands on it and walks across (`l1/hop711.json`: x 0 and 9.6 reach z 61; ditch reaches z 197). The collision sweep now reports **54 extra "float" points** (108 vs 54) at z≈36–40 and z≈190, and slope-stuck 10 vs 6 (the 4 new = the blocked wall slopes). No feedback on contact (fun fix 4). |
| **B12 (new)** | **Low** | L1 audio | Gate cues arrive 0.13 s late: lever→open 0.480 s, bell→open 1.237 s (interact hit-stop dilates the cue countdown). |
| **B13 (new)** | **Low** | L1 audio | The rest duck (−2.2 dB) applies only to the v7 L1 chain; the first-light ambience bed (music.js, gain 0.3) is not ducked. |
| B14 | Info | L1 | Straight walk from the East Ridge mark (f 0.47) through the basin centre dies at z 237–239 (cause: shade) until ≈0.50; the solver passes by stopping at the lee. Not a defect given the prompt, see fun fix 6. |
| B15 (carry-over) | Low | all | With both force-shown, `lvlToast~goalCallout` overlaps on desktop and phone landscape (same as v7.0.2; not hit in normal flow; portrait clean). |
| Harness | Info | L1 | The collision harness's own L1 route shows `FAIL:play` (8 deaths): it has no jump logic for the new brook, so it cannot be used as a completability signal; the replay and touch runs are. |

No new page errors. Console: only `THREE.BufferGeometry.toNonIndexed(): already non-indexed` (known, benign).

---

## 4. L1 detail

**Prompt order (as walked):** Walk → Jump (z29) → Use (z51) → Light (z68) → Lamps (z77) → Rest (z131) → Ink (z141) → Clouds (z148) → Jump log (z165) → Drift (z173) → Safe Light (z180) → Ridge (z205) → Violet Sun (z214).

**Spawn:** now (1.4,10.4) east of the shrine (was on it); Foto readable, shrine framed (`B1_spawn_camera_7m_PASS`).

**Brook:** blocked at z≈35.54 for |x|≤10 incl. edges. Walking take-off window z 32.5–35.5; sprint from z≥31 clears; take-off at z 36 fails. Standing jump from the slope bottom (z 35.4) clears. Log1/Log2 still must be jumped.

**Ditch:** wading blocked (stuck z 188.5 south / 191.5 north); jump window z 185.5–188; bypass: B10.

**Finale lane scan (departure f from Crestwatch):** all four lanes dead for f 0.44–0.49 (death at z 237–239 or earlier from shade), x=±4 first survive at 0.50 (x=0 at 0.51), x=0/4/−4 survive to 0.55, only ±4 at 0.56, all dead 0.57–0.58, reopen briefly at 0.59; west lane x=−9 dead at every f (freebie still closed).

**Late-arrival waits (solver, f vs wait seconds):** identical to v7.1 — Crestwatch 0.45→4 s, 0.47→0 s; lamp waits cost ~2 real seconds because lamp rest fast-forwards ~12×; `l1/waits71.json`.

**Death/hint:** respawn text reads "the gate, the bell and the sun stay as they were".

---

## 5. Collision sweep (desktop + mobile)

L2–L8 match v7.1 (only the walk-into tested count differs by 1 on L4 and L8; L5 pen 1; L7 pen 2 + one fall-through at z≈93; L3, L4, L6, L8 0 pen/0 pop/0 jitter). L1: 0 pen / 0 pop / 0 jitter, clip flags 36 (v7.1 39), walk-inside 43/75 (same grass/tuft false positives as v7.1: 44/75), new `float` and slope-stuck entries are the new brook/ditch boxes (B11). Desktop and mobile agree.

---

## 6. Audio

Capture driven with `?fast=1` real-time stepping (59 fps, stable) so cue timing is not distorted by SwiftShader frame stalls. Files: `v711/audio/mix.wav` (45 s, stereo 44.1 kHz excerpt from capture t=10 s: Dawn Shrine linger + hold-E rest, footsteps, brook/log jumps, latch, Stile rest, ink, bell), `mix_full.wav` (64 s), `mix.webm`, `audio_log.json`, `audio_timeline.png`, `cue_timing.json`, `moment_lufs.json`, `stems3.py` + `stems3_v711.json` / `stems3_v71_baseline.json`.

| Cue | t (s) | Δ |
|---|---|---|
| `lever.mp3` (Pasture Latch) | 36.853 | — |
| `open.mp3` | 37.333 | **+0.480** (spec 0.35) |
| `bell.mp3` (Sluice Bell) | 49.792 | — |
| `open.mp3` | 51.029 | **+1.237** (spec 1.1) |

Loudness (EBU R128 over 2 s windows of the capture): bell moment **−20.8 LUFS vs −25.9 before = +5.1 LU** (v7.1 lever-as-bell was +0.4; coder predicted +6.1); latch click +2.6, open chime +6.7 (+4.1 over the lever click); peak −7.2 dBFS.

Beds vs music at rest — what can and cannot be claimed:
- Gain readout (objective): L1 `atmos` 0.78 at the shrine and Stile rest (−2.2 dB), 1.0 walking; `musicInsert` 0.62/lpf 3200 at rest vs 0.76/9200 walking. `music.ambience` target 0.30 in both.
- Stem fit (same method as v7.1, validated by reproducing v7.1's −1.8 LU on the v7.1 mix): the music stem's LUFS swings ~9 LU depending on the loop position, so a single beds-minus-music number is not comparable across captures (v7.1.1 windows give +5.1, −4.5, −3.8 LU). Loop-position-independent weights: music −13.5…−12.7 dB (v7.1 −13.8), ambience −18.2…−18.7 (v7.1 −18.1), air −15.7…−17.7 (v7.1 −18.7). **So the ambience bed did not get quieter at rest** (fix 3). The 0.8 dB step the coder predicted is not demonstrable on this mix.
- Walking in the sun fit: beds −4.6 LU under the music (v7.1 −5.8 on the same method).

Mute: −89 dB RMS while muted, restored on unmute. AudioContext: 0 → 1. No autoplay warnings.

---

## 7. Regressions watched

- Prompt order, toast, portrait toast (216 / goal 252), cottage on the knoll, Foto readability at the shrine: unchanged / better.
- L2–L8 identical to v7.1 on desktop, touch, collision.
- v7.1 B1 (camera 1.64 m) fixed; the v7.0.2 fix holds.

*Drafts for others are in the chat reply, not sent.*
