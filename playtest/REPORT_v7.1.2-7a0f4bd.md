# Lumen · v7.1.2 · 7a0f4bd — retest + full pass

**Not Neon-reviewed.** Neon is still out (last try 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8). I did not try it again, wrote this report myself and used no other model (`v712/review/NEON.md`). Test window: 7:24–7:55 PM ET, Wed Dec 2 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev · main `3897f3e` · Worker `lumen-shade-game cccc96e0` (as reported by Coder; I verified the stamp, not the Worker id).
- Stamp: `v7.1.2 · 7a0f4bd` on title, levels menu, HUD and corner stamp (PASS). AudioContext count: 0 before Play, 1 after.
- Rig: same as v7.1.1 — desktop 1280×720 (+1440), Pixel 7 + iPhone 14 portrait + landscape with real touch (CDP), `?fast` / `?capture` hooks, collision sweep L1–L8 (desktop + mobile), audio recorded from the live AudioContext (stepping driver, `?fast=1`, ~58 fps).
- Artifacts: `playtest/v712/` (logs, mobile, shots, shots-annotated, collision, l1, audio, review, scripts). Annotated shots: `playtest/v712/shots-annotated/`.

**Headline:** 9 of 11 retests pass. **Still failing: the black rectangle by the bell (only partly fixed — and it exposes an undrawn lethal strip) and B12 gate chime timing (identical to v7.1.1, root cause found).** B5 passes, but the skip overshoots to the next dawn.

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it is fun-relevant |
|---|-----|-----|-----------------------|
| 1 | **[Level Designer] / [Art]** | **Make the `driftHedgeW` umbral wall honest.** Its lethal footprint is a static box x −5.1…−1.9, z 185.5…196.5 (`levels-v7.js:602`), 50 meter/s anywhere in it (measured in 1 s drains on a 6×10 grid). 7a0f4bd's `keepPlateauRuns` now draws only the north-bank piece (a 3.2 × ~4 m black slab with a pale rim, next to the bell), and nothing over the ditch bed or the south bank. So Foto **dies standing on the south bank at (−3, 188.5) or jumping the ditch at x −3 with nothing on screen**, while a black rectangle sits on the far bank looking like a hole. Either draw the whole footprint as the same purple umbral veil used by hedgeS/hedgeN, or shrink the zone to the drawn slab and re-theme that slab as umbral (not flat black). | The ditch is the second jump lesson. A player who lines up the jump on the west side gets a death with no cause on screen; the black rectangle next to the bell reads as a missing mesh. Fixing it also closes the "no black rectangle near the bell" check. |
| 2 | **[Coder] / [Level Designer]** | **Hold-Rest skip should stop at the next *go* event, not the next dawn.** B5 works (game time ~12× real), but `nextGoGap()` only knows `b1_dawn` (the only L1 event with a numeric `when.f`, 0.08), so on a Safe-Light patch at f 0.35 the skip runs the whole cycle to f ≈ 0.063 next day in 9.5–16 real s. The dial marks (0.31 Crossing, 0.47 East Ridge, 0.49 Lee, 0.52 Go) are not skip targets, so "wait for the green tick" cannot be skipped to — the player either overshoots a full day (and the drift front, bell window and ridge window are all behind/ahead of them again) or has to release by feel. Add `go` events at 0.31 / 0.52 (and the drift-front gap) or let skip stop at any dial mark. | This is the L1 patience beat on touch. The fix is only half a fix if the skip drops you at dawn and you then wait ~35 more game minutes for the ridge. |
| 3 | **[Coder]** | **B12: pass `wallDt` through the `movers.js` tick wrapper.** `main.js:2835` calls `W.def.tick(W,K,simDt,clockT,wallDt)` and `levels-v7.js:876` uses `wallDt`, but `movers.js:3028` replaces `def.tick` with `(w2,K2,dt,t) => …origTick(w2,K2,dt,t)` and drops the 5th argument, so `cueDt` falls back to the hit-stop-dilated `dt`. Fix: `(w2,K2,dt,t,wd) => { …; origTick(w2,K2,dt,t,wd); … }`. | Gate chimes land +0.13 s late (0.48 / 1.237 s) in both v7.1.1 and v7.1.2. The bell→chime gap is the best "it worked" beat in L1; 0.13 s is audible. |
| 4 | **[Art]** | **Declutter the East Ridge dial on phones.** Four labels (Crossing / East Ridge / Lee / Go) at ~8 px are stacked under three ticks that are 0.02–0.03 apart (orange 0.47, violet 0.49, green 0.52); "Crossing" touches "Lee" on Pixel 7 and the sun disc covers the ticks at midday. Show only the next label, or put Lee/Go on one line ("Lee · Go"). | The marks are now the L1 tutorial's whole timing language; if the green tick is the thing to follow it should be the easiest thing to read. |
| 5 | **[Sound]** | **One splash per water contact, not one every 0.35 s.** Pushing at the brook/ditch wall plays `splash` ~every 0.35 s (7 in 2.4 s) on top of footsteps. Play once on contact and re-arm after leaving the gap, or lengthen the cooldown to ~1.5 s. | A held W at the water edge sounds like a machine gun. Low severity. |
| 6 | **[Coder]** | **Hide the "Next: window in 3 min · tap Rest to wait" line at L1 start, or relabel.** B5's fix now makes L1's `b1_dawn` show up as a "sun window", so a fresh level shows a countdown to "the next window" while you stand in full sun. On Pixel 7 / iPhone 14 landscape it also touches the level toast (see bug N4). | Confusing first-second message; the lamp already says "Tap Rest: wait here". |
| 7 | **[Sound]** | Latch lever click is barely audible before the open chime (−27.6 LUFS vs −28.6 before = +1 LU, v7.1.1 +2.6 LU), while the chime is +7. Consider +2 dB on `lever` or let the chime lead by a hair once B12 is fixed. | The latch beat reads as "something opened", not "I pulled it". |

---

## 2. Rechecks — pass / fail

| ID | Check | Result | Evidence |
|---|---|---|---|
| **B5** | Hold Rest on safe-light patches, keyboard | **PASS** (caveat: overshoots, fix #2) | Game time ~12× real (`Next: window in 10 s · skipping`; game clock 20 → 80 s during a 5 s hold); `l1/…`, `shots-annotated/B5_safe_light_hold_rest_PASS.jpg` |
| **B5** | Real touch hold on Rest | **PASS** | touchrest712: ~12×, release/move stops it; same overshoot |
| **B10** | Walking stops at z 188.54 for every x | **PASS** | `l1/jump712.json` ditchWade: x −14.5…14.5 all stop at z 188.54 (x −5, −3 die — see N2) |
| **B10** | Jump from 186–188.5 walking, from 184 sprinting | **PASS** (window is wider than spec) | Walk from z 186 → lands 195.7; z 185.5 and below stops short. Sprint from 183.5 → lands. Water-edge jumps land on the far bank at all x except −3 (wall) |
| **B10** | Old bypasses | **PASS (blocked)** | (0,184)→(−3,191)→(−7.5,192.2): ends at (−2.9, 188.54), dead (wall). x −12.5 straight up: stops at z 188.54, alive. (−3.8, 191.5) route: dead at 188.54 |
| **B11** | Hop-spam out of brook/ditch bed; no float points | **PASS** | L1 collision `float` 54 (v7.1.1: 108, v7.1: 54) desktop and mobile; `groundAt` in the gap = bed height (0.2 / 2.2); 9 drop tests all land on a bank edge (south/north per take-off, ties → take-off side); no standing on the water tops |
| **B12** | Gate chime timing | **FAIL** | Live capture: lever→open **0.480 s** (spec 0.35), bell→open **1.237 s** (spec 1.1). Fast sim: 0.50 / 1.25. **Identical to v7.1.1.** Root cause in fix #3 |
| **B13** | Rest duck ×0.78 on atmos **and** `music.ambience` | **PASS** | Debug: `music.levels.ambienceDuck` 0.78 (live 0.781) and `atmos` 0.781 while resting at the shrine and Stile Lamp; both go to 1.0 walking. Measured at matched loop phase: ambience stem weight −18.3 → **−20.5 dB** (−2.2 dB = ×0.78) |
| — | "Too deep to wade. Jump." | **PASS** | Brook and ditch, once per life (re-armed on respawn); hint text exact; `shots/v712_brook_wade_hint.png` |
| — | tut_lee | **PASS** | "Safe here. Wait for the green tick on the dial, then go." at the lee (0,229) |
| — | tut_ditch | **PASS** | "Too deep to wade. Jump the ditch, then ring the bell." at the ditch bank |
| — | East Ridge marks | **PASS** | Marks: Crossing 0.31, East Ridge 0.47, **Lee 0.49 violet #c4a6ff**, **Go 0.52 green #9be8a6** |
| — | Straight walk from the mark still dies until ~0.50 | **PASS** | Three lanes: dead for every start f ≤ 0.49; survive from 0.50–0.51 on |
| — | Leaving the lee on green survives | **PASS** | Start f 0.52–0.61: all 3 lanes reach the goal; 0.62+ dies again (late gate) |
| — | No black rectangle near the bell | **FAIL** | A black slab with a pale rim and motes is still on the north bank, left of the Sluice Bell, at every time of day. See `shots-annotated/BLACK_RECT_near_bell_FAIL.jpg`; fix #1 |
| — | All 8 levels completable, desktop + touch, no soft-locks | **PASS** | Replays L1–L8 high + mobile: 16/16 PASS, 0 deaths. Touch L1–L8 on Pixel 7 + iPhone 14, portrait + landscape: 32/32 PASS, 0 deaths, 0 console errors. L1 softlock hunt: 8 cases, none stuck (latch-then-die, bell-then-die, night at Crestwatch, ditch bed, brook bed, log top, west knoll, east flank) |

---

## 3. Bugs (new first)

| # | Sev | Tag | Bug |
|---|---|---|---|
| **N1** | Med | [Art]/[Level Designer] | **Black rectangle still next to the bell** (north bank, flat black slab with a pale blue rim and white motes, ~3.2 m wide). Leftover of the `driftHedgeW` wall after 7a0f4bd trimmed it to the plateau. Does not change with time of day. |
| **N2** | Med-High | [Level Designer] | **Undrawn lethal strip over the ditch and south bank.** `driftHedgeW` still kills across x −5.1…−1.9, z 185.5…196.5 (50 meter/s). From x −5…−2 the south bank (z 186–188.5, exactly the legit jump window) and the ditch bed show nothing. Reproduce: stand at (−3, 188.5) or jump the ditch at x = −3 → dead; jumping at x 0 or −8.5 is fine. The new B10 walk-around test in `jump712` hits it (x −5, −3). |
| **N3** | Med | [Coder]/[Level Designer] | **Rest-skip overshoots to the next dawn** (f ≈ 0.063) in 9.5–16 real s; marks are not skip targets. See fix #2. |
| **B12** | Med | [Coder] | **Gate chimes still +0.13 s late** (see fix #3). |
| **N4** | Low | [Coder] | **B7 regression, phone landscape:** `hudOverlaps` = `evLine~lvlToast` at L1_start on Pixel 7 and iPhone 14 landscape (~3 px, new "Next: window in 3 min · tap Rest to wait" line touching "Level 1 · Tutorial · First Light"). v7.1.1 was []. Portrait is clean. The Rest button/prompt clearances (B4/B7) hold. |
| **N5** | Low | [Sound] | Splash repeats every 0.35 s while pushing at the water (fix #5). |
| **C1** | Low | [Coder] | Carry-over from v7.0.2: forced-toast overlaps `lvlToast~goalCallout` (desktop 272×34, Pixel 7 landscape 251×31, iPhone 14 landscape 251×31 plus `evLine~goalCallout` 19.5×3). Only when the toast is force-shown (test); not seen in normal play. |
| **H1** | Info | harness | Lane scans print `d@z250` with no cause for survivors — a harness tolerance, not a game bug. |

---

## 4. L1 detail

**Prompt order (solver playthrough, 87.6 s game time, 0 deaths, 0 console errors):**
Walk (z 10) → Jump "Too deep to wade. Space to jump the brook, then the log." (z 29) → Use "Press F at the latch to open the gate." (z 52) → Light (z 68) → Lamps (z 77) → Rest "The hedge lane is ink until the Crossing mark. Hold E at this lamp until it clears." (z 131) → Ink (z 141) → Clouds (z 148) → Jump "Space to jump the log." (z 165) → Drift (z 173) → Safe Light "Stay in this light until the front passes, then go ring the bell." (z 180) → **Ditch "Too deep to wade. Jump the ditch, then ring the bell."** (z 187) → Ridge "Rest here until the East Ridge mark, take the lee of the standing stone, then go on the green tick." (z 205) → Violet Sun "The violet sun drinks the open ground. Shelter behind the stone, then go on the green tick." (z 214) → **tut_lee** (z 229).

**Water gaps:** brook x −10…10, water top boxes are non-standable (groundAt 0.2 in the gap, 0.47 on the banks). Wall stops walking at z 35.54 / 188.54. Brook jump window walk 33–35.5, sprint 30.5–35.5. Ditch jump window walk 186–188.5, sprint ≥183.5. Hint fires once per life.

**Lee / ridge lanes (start f vs outcome, 3 lanes each):**
- Straight walk from the mark: dies for f ≤ 0.49, survives from f 0.50.
- Leave the lee from (0,229): f 0.44–0.47 dies (one lane at 0.44 lives), 0.48 one lane lives, 0.49–0.50 dies, 0.51 one lane lives, **0.52–0.61 all lanes live**, 0.62+ dies.

**Hold-Rest skip:** 9.5–16 real s from f 0.35 to the next dawn f ≈ 0.063; overshoot as N3.

---

## 5. Collision sweep (desktop + mobile)

L1 `sweepCounts` desktop: inside 50, hole-drop 396, float-nomesh 2, clip 36, **float 54** (v7.1.1: 108); mobile: inside 36, hole-drop 387, float-nomesh 2, clip 29, **float 54** (v7.1.1: 108). Route PASS, 0 deaths (v7.1.1 route: FAIL, 8 deaths). Penetration 0, step-pop 0, jitter 0. Slope-stuck 8/19 (v7.1.1 10/22). Walk-into 42/75.

L2–L8 are **identical to v7.1.1 and v7.1** on desktop and mobile (float-nomesh 5.6k–12k, hole-drop 80–2068, penetrations L5 1 / L7 2 as before, L7 slope-stuck 3/8).

---

## 6. Audio

Capture: stepping-driven live AudioContext (`audio712.mjs`, `?fast=1`, ~58 fps), 73 s, `v712/audio/mix_full.wav`, 45 s excerpt `mix.wav` (capture time origin 4.0 s, 44.1 kHz stereo). Integrated −25.7 LUFS, LRA 12.7, true peak **−7.8 dBFS**, no clips.

Triggers: lever 1, bell 1, open 2, death 1, level-solved 1 — no doubles. Mute: −70 LUFS (silence) while muted (−31.4 before, −29.8 after unmute). AudioContext 0 → 1. Console: only a THREE `toNonIndexed` warning.

| Cue | t (s) | Δ |
|---|---|---|
| `lever.mp3` (Pasture Latch) | 40.171 | — |
| `open.mp3` | 40.651 | **+0.480** (spec 0.35) |
| `bell.mp3` (Sluice Bell) | 53.099 | — |
| `open.mp3` | 54.336 | **+1.237** (spec 1.1) |

Loudness (2 s windows): bell moment **−20.7 LUFS vs −25.2 before = +4.5 LU**; chime over the tail −22.4; latch click −27.6 vs −28.6 before (+1.0), open chime −21.5 (+7.1 over the pre-latch bed).

**Beds vs music at matched music-loop phase** (method of `audio/v7/tools/mix-v71/README.md`: stems fit on 7 octave bands, offsets from the capture's own `start()` log, windows placed at the same loop phase after the music loop start). `stems3_{v712,v711,v71}_phase.json`:

| window (loop phase) | version | music | ambience | air | beds−music (LU) | fit err |
|---|---|---|---|---|---|---|
| rest, 2.2–5.0 s | v7.1 | −13.8 dB | −18.1 | −18.8 | −2.3 | 0.66 |
| | v7.1.1 | −14.3 | −18.3 | −17.6 | −1.3 | 0.42 |
| | **v7.1.2** | **−14.8** | **−20.5** | −19.0 | **−2.6** | 0.39 |
| hold-E rest, 8.8–11.8 s | v7.1.2 | −13.1 | −20.9 | −16.8 | −5.6 | 3.2 (poor fit: time skipping) |
| walking, 16.1–20.1 s | v7.1.2 | −11.8 | −12.1 | — | −3.8 | 2.7 (poor fit) |

Reading: at the shrine the ambience bed drops **−2.2 dB** (−18.3 → −20.5), air −1.4 dB (within the fit noise), and beds-minus-music is **−2.6 LU, exactly what the v7.1 README predicted** for the full duck (v7.1.1 −1.3, v7.1 −2.3 on the same phase). The ambience weight in the sun stays ~−12 dB (the duck releases to 1.0 walking). The hold-E and walking windows fit poorly (hold-E skips the day clock; walking is a zigzag against the corridor edge), so only the ambience weight is comparable there, not the LU gap. **B13 PASS.**

Splash: plays on contact (once-per-life hint); repeat rate every 0.35 s (fix #5).

---

## 7. Regressions watched

| Item | Result |
|---|---|
| **B1** camera 7.41 m (live `__game.cam` and capture) at spawn, shrine, brook, Stile, Spine, Crestwatch, lee, hedgewatch, after respawn and after respawn at Crestwatch; desktop and Pixel 7 portrait | **PASS** |
| **B3** desktop prompt vs goal pill (prompt y 62–137, goal pill clear) | **PASS** |
| **B4** landscape prompt vs Restart/Gfx/Menu and meter (Pixel 7 landscape prompt x 200–575, Restart starts 586; iPhone 14 landscape to 504) | **PASS** |
| **B6** respawn hint: "Foto rekindles at the Dawn Shrine (the gate, the bell and the sun stay as they were)…", no "levers"; Space / Enter / tap all rekindle | **PASS** |
| **B7** iPhone 14 landscape Rest button vs pill | **PASS** for the Rest button; **N4** is a new 3 px overlap elsewhere in the HUD |
| **B8** prompts and the 0.47 mark | **PASS** (Ridge prompt reworded to the East Ridge/lee/green flow) |
| **B9** Violet Sun text | **PASS** ("Shelter behind the stone, then go on the green tick.") |
| Cottage on the knoll, Foto readable in portrait, stamp | unchanged |

*Drafts for others are in the chat reply, not sent.*
