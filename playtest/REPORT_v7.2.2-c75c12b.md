# Lumen · v7.2.2 · c75c12b — audio-only pass (S1 Mute, Pasture Latch, optional L1 ticks)

**Not Neon-reviewed.** Neon is still out (last tried 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8). I did not try it again, wrote this report myself and used no other model (`v722/review/NEON.md`). Test window: 11:20–11:41 PM ET, Wed Dec 2 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev/?v=524acfc · main `524acfc` · stamp commit `c75c12b` (as Coder said).
- Stamp: **`v7.2.2 · c75c12b`** on the title, levels menu, HUD and corner stamp on desktop and Pixel 7 (PASS). AudioContext 0 before Play, 1 after. No page errors (only the usual two `toNonIndexed` warnings).
- Rig (same as v7.2.1): desktop 1280×720, Pixel 7 and iPhone 14 in portrait and landscape with real touch (CDP), `?fast` / `?capture` hooks, full render (`&q=high`) for graphics shots, audio from the live AudioContext (stepping driver, `?fast=1`).
- Artifacts: `playtest/v722/` (logs, mobile, shots, shots-annotated, l1, audio, review, scripts). Annotated shots: `playtest/v722/shots-annotated/`.

**Headline.** The three audio fixes land cleanly: **S1 is fixed** (post-win orbit bed goes to digital silence under Mute, −90.7 dBFS vs −52.6 in v7.2.1), **the Pasture Latch has its own louder `latch` cue** (same `lever.mp3` at +2.5 dB) with the open chime still at +0.341 s, and **the optional Clear and Go ticks fire only on L1**, quieter than the existing East Ridge tick, with Crossing, Lee and L8's Clear mark staying silent. B12, B13, no double triggers, no clipping, and all 8 levels still complete on desktop (16/16) and touch (32/32). **G1 and G2 are not in this stamp and are still present** — the stale anti-light after L1, and the L1 20 s brightness pulse, look the same as in v7.2.1.

---

## 1. Ranked fun fixes (do these first)

These are unchanged from v7.2.1. This stamp does not address them.

| # | Tag | Fix | Why it matters |
|---|-----|-----|----------------|
| 1 | **[Coder]** | **Remove or zero the anti-light when the world changes (G1).** Still present: finish L1 in an "on" window, click Next, and L2 renders with dark/black ground. A fresh deep link to L2 is clean. The hidden L1 group still holds a directional light at −1.25 (`b3f9aa`, `castShadow` true). `GFX_G1_G2_still_present.jpg`. | This is still the most likely cause of "ground that randomly turns black." |
| 2 | **[Coder] / [Art]** | **Do not drive the scene with a negative light (G2).** Still present: at Crestwatch the anti-light is −1.25 at f 0.31 (ground darkened) and 0 at f 0.37 (ground brighter). Same 20 s on/off pulse as v7.2.1. | Same black ground, intermittent with the pulse. |
| 3 | **[Art]** | Unify the umbral/shade tone across levels (G3, carry-over). | "Inconsistent shade colors." |
| 4 | **[Art]** | Make the drift hedge read as a purple umbral veil (N8). | Unchanged. |
| 5 | **[Art]** | Declutter the East Ridge dial labels (N10: Crossing / Clear / East Ridge overlap on desktop). | Unchanged. |
| 6 | **[Art] / [Level Designer]** | Fade the leftover rim line and dark pool after the ridge gate lifts (N11). | Unchanged. |
| 7 | **[Coder]** | Art GLBs are still fetched twice when Play enters L1 (A1). Log_Oak collider float flags still 110. | Unchanged, not in this stamp. |

---

## 2. Rechecks — pass / fail

| ID | Check | Result | Evidence |
|----|-------|--------|----------|
| — | Stamp `v7.2.2 · c75c12b` | **PASS** | title, levels, HUD, corner; desktop and Pixel 7; AC 0→1. `Stamp_title_PASS.jpg`, `Stamp_HUD_desktop_PASS.jpg`, `Stamp_HUD_Pixel7_PASS.jpg` |
| — | Title loads; Play enters L1 (click, Enter, phone tap) | **PASS** | Play reachable and play-tap started on all 4 phone viewports; desktop Play and Enter in the audio/title path enter `play` with no errors |
| **S1** | After an L1 win, orbit trace / drain / warm follow music Mute | **PASS** | Unmuted post-win bed (after the win chime, 65.7–68.4 s): **−38.3 dBFS RMS**, balanced L/R (v7.2.1 was left-heavy). Mute window 68.8–70.4 s: **−90.7 dBFS RMS, peak −70.3**, 277/311 Hz tone gone. Coder: unmuted −44.1 / muted −103.4 (window and meter differ; both are "audible bed → digital silence"). v7.2.1 leak was −52.6 dBFS. `S1_mute_timeline.jpg`. Code: orbit `n.vol` now follows `readMusicVol()` / Mute, same path as the other L1 beds (`v7audio.js`, 0012) |
| **Latch** | Dedicated `latch` cue, same `lever.mp3` at +2.5 dB; open chime still +0.35 s; other levers unchanged | **PASS** | `sfxLog` on the Pasture Latch: `latch` then `open`. Isolated file peaks (gain × sfx bus 0.9): **latch −8.4 dBFS** (gain 0.64), **open −12.5 dBFS** (gain 0.39). Coder: −8.7 / −12.1. Latch isolated peak is 17 dB above the dawn-bed peak (−25.9). Live mix: latch at 40.587, open at 40.928, **Δ 0.341 s** (spec 0.35). Other levers still `lever` (gain 0.48): L2 root-bell, L4 both prisms, L8 prism-to-anchor. L3/L5/L6/L7 have no lever/latch interactable in this build. `Latch_open_timing_PASS.jpg`, `l1/levers722_fire.json` |
| **Ticks** | Quiet Clear tick at 0.41, soft Go tick at 0.52, L1-only; L8 Clear unaffected | **PASS** | Marks fire at the exact f. Crossing and Lee: no orrery-tick, no extra tone. Clear: `orrery-tick` at rate **1.06** (gain 0.12, isolated peak **−21.5 dBFS**) — quieter than East Ridge (rate 1.00, gain 0.20, **−17.1 dBFS**). Go: `orrery-tick` at rate **0.92** (gain 0.09, **−24.0**) plus `eclipse-release` (gain 0.12, **−20.5**). Audible but below gameplay SFX (latch −8.4) and only a few dB above the dawn bed. L8 Clear 0.57, fresh and after playing L1: `l1Active()` is false, no Clear orrery-tick and no Clear sine. `Ticks_Clear_Go_L1_gated_PASS.jpg` |
| **B12** | Latch lever→open ≈ 0.35 s; bell→open ≈ 1.1 s | **PASS** | Live capture: latch → open **0.341 s**, bell → open **1.088 s** (`audio/cue_timing.json`) |
| **B13** | Ambience duck at rest, matched phase | **PASS** | stems3 at matched music-loop phase: rest music −14.5 / amb −20.4 / air −17.4 (v7.2.1 −14.7 / −20.3 / −19.2); hold-E −12.9 / −20.4 / −18.9; walking music −12.4 / amb −11.9 (beds duck ~8 dB at rest vs walking) |
| — | No double triggers, no clipping | **PASS** | Starts: latch/lever.mp3 1, open 2, bell 1, jump 2, land 1, death 1, rekindle 1, level-solved 1. True peak −8.3 dBFS on the 45 s mix, 0 clips on the 73 s capture |
| **B1 / B3–B7 / HUD** | Camera, prompts, respawn, overlaps | **PASS** (spot-checked) | `hudOverlaps` [] on all 4 phone viewports. Death panel 0.6 s, auto-rekindle 3.5 s, Space / Enter / tap work, no "levers" in the hint (`death722`) |
| **G1** | Stale anti-light after L1 | **FAIL — still present, not in this stamp** | L2 after L1 (left at f 0.54, an ON window): scene still has `b3f9aa` at −1.25, parent `v7-first-light`, ground dark. Fresh L2 deep link: no such light. `GFX_G1_G2_still_present.jpg` |
| **G2** | L1 anti-light pulse | **FAIL — still present, not in this stamp** | Crestwatch: intensity −1.25 at f 0.31, 0 at f 0.37. Same as v7.2.1 |
| — | All 8 levels completable, desktop (high and mobile quality) | **PASS 16/16** | Times identical to v7.2.1: L1 73.7 s (minM 37.2), L2 87.9, L3 88.0, L4 68.9, L5 102.1, L6 91.6, L7 77.7, L8 89.7; 0 deaths |
| — | All 8 levels completable, touch (4 viewports) | **PASS 32/32** | L1 minM 19.03, L2 48.3, L3 3.7, L4 37, L5 66.7, L6 33.1, L7 70, L8 27.5 — same as v7.2.1, 0 deaths, 0 console errors, Play tap starts the game on every viewport |
| — | Soft-locks | **None found** | |
| **Open, not in this stamp** | Log_Oak float flags, A1, N8 | **Unchanged** | Not re-swept; same source as v7.2.1 for these items |

---

## 3. Bugs (new first)

No new bugs in this audio-only stamp.

| # | Sev | Tag | Bug |
|---|-----|-----|-----|
| **G1** | High | [Coder] | Stale anti-light after L1 (still open; see v7.2.1 report). |
| **G2** | Med-High | [Coder]/[Art] | Negative anti-light still darkens L1 and pops every 20 game s. |
| **G3** | Med | [Art] | Umbral/shade tone inconsistent. Carry-over. |
| **N8** | Low | [Art] | Hedge still green topiary on a black panel. |
| **N10** | Low | [Art] | Dial labels overlap on desktop. |
| **N11** | Low | [Art]/[Level Designer] | Leftover rim/pool after Go. |
| **A1** | Info | [Coder] | 7 Art GLBs fetched at title and again at Play. |
| **A2** | Info | [Coder] | THREE `toNonIndexed` warnings ×2. Harmless. |

S1, the quiet latch, and the missing Clear/Go ticks are **closed**.

---

## 4. Audio detail

- Capture: `v722/audio/mix.wav` (45 s, origin 4.452 s = music start 4.597 − 0.145), full 73 s in `mix_full.wav` (local only). Driver: `STEPDRV=1`, `?v=524acfc&fast=1`.
- Integrated **−28.5 LUFS**, LRA 8.5, true peak **−8.3 dBFS**, 0 clips.
- Moments: bell −20.9 LUFS vs −27.2 before; open chime over the bell tail −23.3; open after the latch −21.7 vs −29.5 before.
- **S1:** orbit `master` / `warm` now connect through `n.vol`, and `updateL1Vol()` ramps that gain with Mute. After the win, `ORBIT_TRACE` is still 0.045, but Mute takes it to the noise floor. The unmute window (70.8–72.0 s) returns to about −40.6 dBFS, so the bed is still there when music is on.
- **Latch:** `game/sfx.js` adds `latch: { file: 'lever.mp3', gain: 0.64 }` (0.48 × 10^(2.5/20)); only the L1 Pasture Latch interactable uses `sfx: 'latch'`. Synth fallback exists if the file is still loading; the live path played the MP3 (one `lever.mp3` start).
- **Ticks:** `onSundialMark` still keys East Ridge off `/ridge/i` only. Clear and Go run only when `l1Active()` is true, so L8's Clear mark at 0.57 does not pick them up (verified fresh and after an L1 session). Isolated peaks sit near the dawn bed (Clear −21.5, Go orrery −24.0 / release −20.5, bed peak −25.9), clearly quieter than East Ridge (−17.1) and gameplay SFX.

## 5. Graphics (quick confirm only)

G1 and G2 were not claimed as fixed and are not. Lights and full-render shots at Crestwatch and on L2 after L1 match v7.2.1. I did not rerun the collision sweep or the full shade-tone survey.

## 6. Commands / artifacts

`playtest/v722/scripts/` (audio722, replay722, mobile722, death722, ticks722e/f, levers722c, gfxquick722, chain722, sync722, ann charts in shots-annotated). Local mix: `/workspace/lumen-playtest/v722/audio/mix.wav`. Notes: `playtest/PROGRESS.md`.
