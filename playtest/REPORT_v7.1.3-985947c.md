# Lumen · v7.1.3 · 985947c — retest + full pass

**Not Neon-reviewed.** Neon is still out (last try 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8). I did not try it again, wrote this report myself and used no other model (`v713/review/NEON.md`). Test window: 8:38–9:10 PM ET, Wed Dec 2 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev (cache-bust `?v=31227c3`) · main `31227c3`.
- Stamp: `v7.1.3 · 985947c` on title, levels menu, HUD and corner stamp (PASS, all 4 phone viewports + desktop). AudioContext count: 0 before Play, 1 after.
- Rig: same as v7.1.2 — desktop 1280×720 (+1440), Pixel 7 + iPhone 14 portrait + landscape with real touch (CDP), `?fast` / `?capture` hooks, collision sweep L1–L8 (desktop + mobile), audio recorded from the live AudioContext (stepping driver, `?fast=1`).
- Artifacts: `playtest/v713/` (logs, mobile, shots, shots-annotated, collision, l1, audio, review, scripts). Annotated shots/charts: `playtest/v713/shots-annotated/`.

**Headline:** 7.1.3 fixes everything it set out to fix — **B12 (0.341 / 1.088 s live), the black rectangle, the undrawn lethal strip (visual = lethal data, 1518/1518 cells), N3 marks, N4, N5 and Play/Enter all PASS.** What is new: **(1)** the Hold-Rest skip from the safe patch now stops at f 0.473, which is *outside* the survivable bell window (f 0.38–0.435 walking) — a player who uses B5 as taught walks into a death with no warning (0/4 survived), and **(2)** the solver plan for L1 now leaves the patch later and crosses the ditch with 31–53 % light, so scripted *touch* L1 fails on all 4 devices (passes if I leave ~2 game-seconds later). The level is still completable; the margin is just thin. Level Designer's Two Suns claim **reproduces** (f 0.43, solver route, sprint, minM 11); the bigger finding is that a sprint from the East Ridge mark (f 0.47–0.485) makes the lee wait optional with minM 25–33.

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it is fun-relevant |
|---|-----|-----|-----------------------|
| 1 | **[Level Designer] / [Coder]** | **Give the Hold-Rest skip a "front clear" stop before the bell window.** From the safe-light patch (f 0.31–0.47) skip now stops at **0.473** (0.017 f before Lee 0.49). Leaving the patch for the bell + Crestwatch survives only at **f 0.38–0.435 walking / 0.375–0.455 sprinting** (`l1/window713.json`); leaving at 0.473 or 0.49 died **4/4** (walk and sprint) before reaching the sluice gate / Crestwatch (`l1/afterskip713.json`). Add a go/safe mark at **~0.40–0.41** ("front clear", best margin: min meter 73) so the skip stops at ~0.393, or put a mark that makes 0.473 safe. Chart: `shots-annotated/N3_skip_target_outside_bell_window_FAIL.jpg`. | B5 taught the player to hold Rest on the patch ("Stay in this light until the front passes"). The skip now does exactly that — and drops them in the one slot where the ditch + bell + cloud front kill. They die far from any cue, respawn at Hedgewatch with the clock unchanged, and must wait out another day. |
| 2 | **[Level Designer]** | **Widen (or show) the L1 bell window.** The solver plan now leaves the patch at f 0.385 and crosses the ditch at 0.393–0.401 with 31–53 % meter (v7.1.2: 39–46 %), L1 replay minM 33.3 (v7.1.2: 48 mobile / 41 high). Scripted touch L1 **fails on all 4 devices** (10 deaths each, "died going to ditch_n"), **passes 4/4 with a 2-game-s later departure (minM 43.3), fails again with +4 s** (`PAD` runs, `v713/mobile/*_pad2.json`). Keyboard sim window is 8.8 game-s (0.38–0.435); the *finger-driven* window is only ~2–4 s. Pull the cloud front clear ~0.01–0.02 f earlier, or show the clear moment on the dial (the same "front clear" mark as fix 1). | A real thumb will not hit a 2-second slot. It is a pure timing trap on the first level where the player has to use a dial. |
| 3 | **[Level Designer]** | **Decide what Two Suns' lee wait is for.** With no wait from Crestwatch (0,210), sprinting the solver's nodes (act3_e1 → lee → g_-4_232 → act3_w1 → knoll → jump) **wins** at departure f **0.47–0.485 (minM 25–33)** and f 0.425–0.435 (minM 5–9; f 0.43 → **11**, LD's number reproduced); it dies at 0.40–0.42, 0.44–0.465 and 0.49 (ends level at f 0.46–0.52, 0.03–0.09 f before the intended 0.55). Straight (0,z) and lee-hug lines only work at 0.47–0.485 (minM 8–20); the west lane never works; walking at 0.43 dies. **Verdict:** at 0.43 it is an expert gamble (≈1.6 game-s window, route-exact, 5–11 % meter) — not a shortcut a player will find by accident. At **0.47–0.485** it is a forgiving shortcut: **the "wait in the lee for the green tick" is optional** if you sprint at the East Ridge mark. The full-level sprint-rush still fails (dies at `rush_hedgeN`, z 169.6, f 0.212). Chart: `shots-annotated/TwoSuns_nowait_sprint_windows.jpg`. Keep it if you want a skill reward; otherwise make the violet sun bite harder between 0.47 and 0.50. | The lee/Go mechanic is L1's "wait for the right moment" lesson; if the East Ridge sprint beats it by 25 %+ meter, the lesson is skippable. |
| 4 | **[Art]** | **Make the new hedge read as umbral, not as a hole.** `driftHedgeW` is now drawn exactly where it kills (x −11…−5, z 178…183) — good — but as the same flat black slab with a pale rim and violet motes as hedgeS/hedgeN, so it looks like a pit in the grass, not "the purple umbral veil" of the brief. Reuse the purple translucent veil from the umbral wall at Hedgewatch (`shots-annotated/N2_new_hedge_reads_as_black_pit_ART.jpg`). | A black rectangle on the ground still reads as a missing mesh; the player is more likely to try walking *into* a pit than a purple wall. |
| 5 | **[Art]** | **Declutter the East Ridge dial on phones** (carry-over; unchanged). Four labels (Crossing / East Ridge / Lee / Go) at ~8 px over ticks 0.02–0.03 apart; "Crossing" touches "Lee" on Pixel 7 landscape. Show only the next label or merge Lee/Go. | N3 made the marks the *skip targets*; the player now needs to read them. |
| 6 | **[Sound]** | **Latch lever click is below the bed** (carry-over): 0–0.34 s RMS **−34.4 dB vs −32.4 dB before** (open chime −24.6, +10 dB). B12 timing is now right, so the click should lead the chime audibly: +2…3 dB on `lever.mp3`. | The latch beat reads "something opened", not "I pulled it". |
| 7 | **[Coder]** | **"Next: window in 3 min · tap Rest to wait" at the very start of L1** (carry-over). Overlap with the toast is fixed, but a fresh level still shows a countdown while standing in full sun beside the shrine's own "Tap Rest: wait here". | First-second noise. Low. |

---

## 2. Rechecks — pass / fail

| ID | Check | Result | Evidence |
|---|---|---|---|
| **B12** | Pasture Latch lever→open ≈ 0.35 s | **PASS** | Live capture: lever 41.856 → open 42.197 = **0.341 s** (wall 0.344). Fast sim 0.35 (`l1/cues713.json`). v7.1.2: 0.480 |
| **B12** | Sluice Bell bell→open ≈ 1.1 s | **PASS** | Live: bell 54.656 → open 55.744 = **1.088 s** (wall 1.096). Sim 1.083. v7.1.2: 1.237 |
| **N1** | Black rectangle by the bell gone | **PASS** | `shots-annotated/N1_black_rectangle_gone_PASS.jpg` (same view v7.1.2 vs v7.1.3); 4 more bell angles in `shots/v713_ditch_bell*` |
| **N2/B10** | `driftHedgeW` = 6×5 m box x −11…−5, z 178…183 | **PASS** | `l1/wallprobe713.json`: extent exact; lethal static cells 1518 = drawn static 1518; undrawn lethal 0; drawn-but-safe 0 |
| **N2/B10** | Standing/walking at (−3, 188.5) alive; jump the ditch at x −3 alive | **PASS** | Stood 3 s alive; ditch jumps at x −14…14 alive at departure f 0.30, 0.33, 0.40, 0.45, 0.48 (`l1/jumpsweep713.json`) |
| **N2/B10** | Cloud front: ditch jumps survive once it passes | **PASS** | At f 0.36 x ≤ −6 and x ≥ 3 die of *shade* because `driftCloudFront` (z 186–195, f 0.33–0.40) is there; clear by 0.45. This is the intended front, not the hedge |
| **N2/B10** | New hedge fully visible, loopable | **PASS** (look: Art #4) | Visual rect = lethal rect. West loop (x −13.3, gap ~2.6 m, walkable limit −13.64), east loop, x −4.5 and x −12.5 OK; straight lines through x −8/−6 die (`l1/loop713.json`) |
| **B10** | Walking stops at z 188.54 for every x | **PASS** | x −14.5…14.5 all stop at z 188.54, alive |
| **B10** | Jump windows unchanged; old bypasses blocked | **PASS** | walk 186–188.5, sprint ≥183.5. (0,184)→(−3,191)→(−7.5,192.2) ends (−5.4, 188.54); x −12.5 stops 188.54 alive |
| **N3** | Hold-Rest stops at next safe/go mark | **PASS with a trap — see fix #1** | Stops **0.017 f before** the mark (~2.7 game-s): Crossing 0.31 → 0.293; Lee 0.49 → 0.473; Go 0.52 → 0.503. From shrine f 0.13 → 0.293 (2.2 s real); from patch f 0.33–0.44 → 0.473; from Crestwatch 0.35/0.45 → 0.473; from lee f 0.49 → 0.503; from f ≥ 0.52 (no mark left) → next dawn f 0.063 (~10 s). At f 0.30 nothing skips. East Ridge 0.47 is not a stop |
| **B5** | Hold Rest on safe patch still works | **PASS** | Skip engages, meter stays 100; real touch hold works (`touchrest713`, ends "The next window is close. Foto stops waiting.") |
| **N4** | "Next: window…" vs level toast, phone landscape | **PASS** | `hudOverlaps` [] on all 4 devices (v7.1.2: `evLine~lvlToast`); `shots-annotated/N4_landscape_evLine_vs_toast_PASS.jpg` |
| **N5** | Splash once per contact, re-arms | **PASS** | Brook and ditch: 1 on first push, still 1 after 3 s push + strafe, 2 after back-off + push, 3 after the next; jump-spam 1; 10 s continuous push 1; once-per-life hint still fires (`l1/splash713.json`) |
| — | Play / Enter from title starts cleanly | **PASS** | Click, Enter (deep-link and plain title), phone tap: state=play in 0.16–0.44 s wall, no errors (`l1/title713.json`). The level card still holds input ~9–10 s (known) |
| — | Two Suns early sprint (LD) | **Reproduced, narrow** | Fix #3 |
| — | All 8 levels completable, desktop | **PASS** | Replays L1–L8, high + mobile quality: 16/16, 0 deaths. Times: L1 74.2 s, L2 87.9, L3 88.0, L4 68.9, L5 102.1, L6 91.6, L7 77.7, L8 89.7 |
| — | All 8 levels completable, touch (Pixel 7 + iPhone 14, portrait + landscape) | **PASS for L2–L8; L1 FAIL as scripted, PASS with later departure** | L2–L8 28/28, minMeters same as v7.1.2 (iPhone 14 landscape L5 57.7 vs 66.7 is jitter). L1: 10 deaths ×4 devices (plan too early, bug N7). `PAD=2`: 4/4 PASS, minMeter 43.3. `PAD=4`: fail again (7 deaths) |
| — | Soft-locks | **None found** | L1 solver playthrough levelwon, 0 deaths, 0 console errors (minM 43.7); the skip trap is a death + wait-a-day (respawn keeps the clock, Hold-Rest still skips), not a stuck state. I did not replay the full recover-after-trap path end to end |

---

## 3. Bugs (new first)

| # | Sev | Tag | Bug |
|---|-----|-----|-----|
| **N6** | Med-High | [Level Designer]/[Coder] | **Hold-Rest from the safe patch lands at f 0.473, outside the survivable bell window** (walk 0.38–0.435, sprint 0.375–0.455; 0/4 survive from 0.473/0.49). See fix #1. |
| **N7** | Med | [Level Designer] | **L1 plan timing is marginal**: departure f 0.385, ditch at 0.393–0.401, meter 31–53 %. Scripted touch L1 fails 4/4 devices; +2 game-s later passes, +4 fails. Keyboard sim fine (8.8 s window). See fix #2. |
| **N8** | Low | [Art] | New hedge drawn as a flat black slab, not the purple veil (fix #4). |
| **N9** | Info | [Level Designer] | Two Suns lee wait skippable by sprinting from East Ridge 0.47–0.485 (minM 25–33), expert window at 0.43 (minM 11) — fix #3. |
| **C1** | Low | [Coder] | Carry-over: forced-toast overlaps `lvlToast~goalCallout` (v7.1.2: desktop 272×34, phone landscapes 251×31). Only when the toast is force-shown (test); not re-measured this pass, not seen in normal play. |
| **H1** | Info | harness | `d@z250` with no cause for survivors in lane scans — a harness tolerance, not a game bug. |

Closed this pass: **B12**, **N1**, **N2/B10** (all drains), **N3** (marks; but see N6), **N4**, **N5**, Play/Enter hang.

---

## 4. L1 detail

**Solver plan (`solve(1,{margin:25})`)**: `p2_wait` at (−2,184) f 0.335→0.385; ditch_s at f 0.393 (meter 53), ditch_n 0.397 (31), bell ring 0.401. v7.1.2 crossed at f 0.402–0.41 with 39–46. **Survivable leave-the-patch window** (walk to bell + Crestwatch, `window713`): walk 0.38–0.435 (best 0.405–0.41, min meter 73), sprint 0.375–0.455; outside it the cloud front or the late sun kills. Skip target 0.473 → 0/4.

**Jump windows**: brook walk 33–35.5, sprint 30.5–35.5. Ditch walk 186–188.5, sprint ≥183.5. Hints once per life.

**Lee / ridge lanes** (`lee713`, unchanged from v7.1.2): leaving the lee from (0,229) survives from f 0.52 to 0.61 on all 3 lanes; 0.62+ dies (late gate). Straight walk from Crestwatch dies until ~0.50, survives 0.51+.

**Two Suns no-wait sprints** — table in fix #3 and `l1/twosuns713.json`, `twosuns713_b.json`.

**Hedge probes** (`wallprobe713`, `loop713`): see §2. `driftHedgeW` drain = shade-death anywhere in x −11…−5, z 178…183, and nowhere else (1518 static cells both sides).

---

## 5. Collision sweep (desktop + mobile)

L1 `sweepCounts` desktop: inside 50, hole-drop 396, float-nomesh 2, clip 36, **float 54**; mobile: inside 36, hole-drop 387, float-nomesh 2, clip 29, **float 54** — same as v7.1.2. Route PASS, 0 deaths (min meter 31.7), penetration 0, step-pop 0, jitter 0. Slope-stuck 8/18 (v7.1.2 8/19), walk-into 44/75 (42/75): noise. L2–L8 **identical to v7.1.2** (L5 pen 1, L7 pen 2, L7 slope-stuck 3/8).

---

## 6. Audio

Capture: stepping-driven live AudioContext (`audio713.mjs`, `?fast=1`), 74 s, `v713/audio/mix_full.wav`; **`v713/audio/mix.wav`** = 45 s excerpt (capture origin 5.7 s so the music loop starts 0.145 s in — same alignment as v7.1.2's 4.0 s / 0.139 s), 44.1 kHz stereo. Integrated −25.8 LUFS, LRA 13.5, true peak **−7.6 dBFS**, 0 clips.

Triggers: lever 1, bell 1, open 2, death 1, rekindle 1, level-solved 1, jump 2, land 1 — no doubles. Mute: −92 dB RMS while muted (−34.8 before, −34.1 after unmute). AudioContext 0 → 1. Console: only the THREE `toNonIndexed` warning.

| Cue | t (s) | Δ |
|---|---|---|
| `lever.mp3` (Pasture Latch) | 41.856 | — |
| `open.mp3` | 42.197 | **+0.341** (spec 0.35; v7.1.2 0.480) |
| `bell.mp3` (Sluice Bell) | 54.656 | — |
| `open.mp3` | 55.744 | **+1.088** (spec 1.1; v7.1.2 1.237) |

Loudness: bell moment **−20.8 LUFS vs −25.4 before = +4.6 LU**; chime over the tail −23.2; latch open chime −21.4 vs −28.6 before (+7.2). The lever click itself (0–0.34 s) is −34.4 dB RMS vs −32.4 before (fix #6).

**Beds vs music at matched music-loop phase** (`stems3.py` as v7.1.2, windows at the same loop phase after music start; `stems3_{v713,v712,v711,v71}_phase.json`):

| window (loop phase) | version | music | ambience | air | beds−music (LU) | fit err |
|---|---|---|---|---|---|---|
| rest, 2.2–5.0 s | v7.1 | −13.8 | −18.1 | −18.8 | −2.3 | 0.66 |
| | v7.1.1 | −14.3 | −18.3 | −17.6 | −1.3 | 0.42 |
| | v7.1.2 | −14.8 | −20.5 | −19.0 | −2.6 | 0.39 |
| | **v7.1.3** | **−14.7** | **−20.5** | −17.5 | **−2.1** | 0.50 |
| hold-E rest, 8.8–11.8 s | v7.1.2 → **v7.1.3** | −13.1 → −13.0 | −20.9 → **−20.4** | −16.8 → −18.3 | −5.6 → −6.4 | 3.2 → 2.45 (poor: time skipping) |
| walking, 16.1–20.1 s | v7.1.2 → **v7.1.3** | −11.8 → −12.3 | −12.1 → −12.2 | — | −3.8 → −3.4 | 2.7 → 2.7 (poor) |

Reading: B13 is unchanged — ambience duck holds (−20.5 dB at rest, −12.2 walking), no audio regressions from 7.1.3. Splash: re-arm confirmed in the sim (N5), not separately audible-tested beyond the trigger counts.

---

## 7. Regressions watched

| Item | Result |
|---|---|
| **B1** camera 7.41 m at spawn, shrine, brook, Stile, Spine, Crestwatch, lee, goal, hedgewatch, after respawn and after respawn at Crestwatch; desktop + Pixel 7 portrait (capture `cam713` + live `camlive713`) | **PASS** |
| **B3** desktop prompt vs goal pill (prompt y 62–137) | **PASS** |
| **B4** landscape prompt vs Restart/Gfx/Menu and meter (Pixel 7 landscape prompt x 200–575, Restart starts 586; iPhone 14 landscape to 504) | **PASS** |
| **B6** respawn hint "Foto rekindles at the Dawn Shrine (the gate, the bell and the sun stay as they were)…", no "levers"; panel 0.6 s, auto-rekindle 3.52 s; Space / Enter / tap all rekindle | **PASS** |
| **B7** iPhone 14 landscape Rest button vs pill; `hudOverlaps` [] on all 4 devices | **PASS** |
| **B8** Ridge prompt "Rest here until the East Ridge mark, take the lee…" | **PASS** |
| **B9** Violet Sun text "Shelter behind the stone, then go on the green tick." | **PASS** |
| **B13** rest duck | **PASS** (§6) |
| Cottage on the knoll, Foto readable in portrait, stamp | unchanged |

*Drafts for others are in the chat reply, not sent.*
