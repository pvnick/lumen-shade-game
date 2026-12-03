# Lumen · v7.2 · 3a26059 — two-sun orbit L1 retest + full pass

**Not Neon-reviewed.** Neon is still out (last try 3:12 PM ET Dec 2 → 429, quota resets ~1:50 AM ET Dec 8). I did not try it again, wrote this report myself and used no other model (`v72/review/NEON.md`). Test window: 9:45–10:30 PM ET, Wed Dec 2 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev/?v=303bfec · main `303bfec`.
- Stamp: **`v7.2 · 3a26059`** on title, levels menu, HUD and corner stamp on desktop and all 4 phone viewports (PASS — matches what Coder said). AudioContext count 0 before Play, 1 after. No page errors.
- Rig: same as v7.1.3 — desktop 1280×720 (+1440), Pixel 7 + iPhone 14 portrait + landscape with real touch (CDP), `?fast` / `?norender` / `?capture` hooks, **full render (`&q=high`) for sky and hedge shots**, collision sweep L1–L8 (desktop + mobile), audio recorded from the live AudioContext (stepping driver, `?fast=1`).
- Artifacts: `playtest/v72/` (logs, mobile, shots, shots-annotated, collision, l1, audio, review, scripts, `ld/` = LD-patched preview). Annotated shots/charts: `playtest/v72/shots-annotated/`.

**Headline:** v7.2 delivers what it set out to: **both suns are in the sky** (gold sun + inverse purple counter-sun, conjunction at dusk f 0.85–0.90), **the bell-bank slab is gone, the drift hedge is exactly the 6×5 m lethal pad, and all 7 Art packs load as real GLBs with 200s (no 302, no failed requests, 0 texture issues)**. Replays L1–L8 are 16/16 with timings identical to v7.1.3, nothing else regressed, and the L2–L8 collision sweeps are identical. **`af78c98` (LD) is not in this build**, so **N6 / N7 / N9 are unchanged — labelled v7.2.1 follow-up, NOT v7.2 ship blockers.** I verified `af78c98` on a scratch copy: it fixes all three (numbers in §4). Open items: **N8** hedge is still not a purple veil (Art), and **one new low-severity audio bug: the orbit "post-win trace" bed ignores Mute** (§3, S1).

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it matters |
|---|-----|-----|---------------|
| 1 | **[Level Designer] / [Coder]** | **Land `af78c98` for v7.2.1** (Clear mark 0.41 go:true, `driftCloudFront` len 16 / period 32 / phase 22, `act3RidgeGate`). On a scratch build with `af78c98`'s data: skip from the patch stops at **0.393** (live 0.473), the bell window is survivable for walk **and** sprint for every departure f 0.355–0.465 (23/23; live: walk 0.38–0.435, sprint 0.375–0.455), and every Two Suns no-wait sprint from Crestwatch dies (live: wins at f 0.42–0.43 and 0.47). | Removes the "Hold-Rest then die" trap, makes touch L1 survivable without a late departure, and makes the lee wait mean something at every speed. Scratch L1 solver replay PASS (minM 37.2), touch L1 Pixel 7 PASS (0 deaths, minMeter 19 — tight, see §4). |
| 2 | **[Art]** | **Make the drift hedge read as a purple umbral veil.** It is no longer a black pit (5 green topiary Hedge_Row bushes stand on the north row) but the pad is still a flat black floor panel with a pale rim; the purple only shows as a few violet motes. | N8 is the reason the pad looks like a hole to a first-time player. Tint the panel/rim violet and let the veil rise above the bushes, matching hedgeS/hedgeN once those have the purple look. |
| 3 | **[Sound] / [Coder]** | **Route the orbit drain/trace bed through the music Mute** (or fade it to 0 on Mute). `ORBIT_TRACE 0.045` is parked on `bedBus` after the win; Mute leaves it at −54 dBFS (v7.1.3 Mute = −92 dB digital silence). The file's own comment says "every L1 layer … follows the music volume and mute". | Mute should be silent. Low risk, one gain. |
| 4 | **[Art] / [Level Designer]** | **Give `act3RidgeGate` a gate look** (post/arch/two plinths) when it lands. On the preview build it reads as the same dark ink band as the other walls — consistent with the toast "The ink ahead lifts…", but not as a *gate*. | Players read the lee wait faster if the thing they wait for looks like a door. |
| 5 | **[Art]** | **Declutter the East Ridge dial on phones** (carry-over, unchanged): Crossing / East Ridge / Lee / Go at ~8 px over ticks 0.02–0.03 apart; "Crossing" touches "Lee" on Pixel 7 landscape. Show the next label only. | |
| 6 | **[Sound]** | **Lever click still below the bed** (carry-over): 0–0.34 s RMS −34.6 dB vs −32.6 dB before (open chime −24.5). +2…3 dB on `lever.mp3`. B12 timing is right. | |
| 7 | **[Coder]** | **"Next: window in 3 min · rest at the lamp to skip" shows at the start of L1** while standing in full sun (carry-over, minor). And with `?level=` deep links each Art GLB is fetched twice (14 requests; plain title: 7). | Polish. |

---

## 2. Rechecks — pass / fail

| ID | Check | Result | Evidence |
|---|---|---|---|
| — | Stamp `v7.2 · 3a26059` | **PASS** | title, levels, HUD, corner, 4 phone viewports; AC 0→1 |
| — | Title loads; Play enters L1 (click, Enter, phone tap) | **PASS** | state=play in 0.25–0.60 s wall for click/Enter (deep link + plain title) and phone tap; no errors (`l1/title72.json`, `logs/title72.log`) |
| **Suns** | Gold sun + inverse purple counter-sun both in sky | **PASS** | `shots-annotated/Suns_conjunction_dusk_f085_PASS.jpg`, `Suns_dusk_f090_PASS.jpg`, `Suns_f30_evil`, `Suns_f60_both`; 14 sky shots f 0.08–0.95 in `shots/sky_*`. Orbit API: good sun az/el 352.8°/12.6° (f 0.08) → 325.9°/44.9° (0.30) → 236.4°/55.9° (0.60) → 189°/15.6° (0.90); counter-sun ≈159–214°/20–22°; conjunction f 0.85–0.90 (sep ~6°; 19° at 0.75). Counter-sun = dark violet disc + thin purple rim, visible faint (Act 1) → smudge → full |
| **N2/B10** | `driftHedgeW` = 6×5 m, x −11…−5, z 178…183; drawn == lethal | **PASS** | `l1/wallprobe72.json`: extent exact; lethal static cells 1518 = drawn static 1518; undrawn lethal 0; drawn-but-safe 0 |
| **N2/B10** | Fully visible, loopable | **PASS** (look: Art #2) | East loop OK; west pass at x −12.5 and −13.3 OK; east edge x −4.5 OK; straight lines through x −8/−6/−10 die; standing at the old spot is alive (`l1/loop72.json`) |
| **B10** | Walk stops at z 188.54 for every x; old bypasses blocked; ditch jumps | **PASS** | jump sweep alive at f 0.30/0.33/0.40/0.45/0.48 at all x; at f 0.36 cloud front kills x ≤ −6 and x ≥ 3 (intended); bypass blocked at z 188.54 (`l1/jumpsweep72.json`, `hop72`, `gap72`) |
| **N1** | Sluice Bell bank: no leftover dark slab | **PASS** | `shots-annotated/N1_bell_bank_before_after_PASS.jpg` (v7.1.3 vs v7.2 same view); 4 more angles `shots/v72_ditch_bell*`. Bank is now fence, ditch water ribbon, edge stones, reeds. (A faint dark band at z ≈ 188.5 is unchanged from 7.1.3.) |
| **Art** | L1 packs load, not procedural fallbacks | **PASS** | All 7 (Gate_Pasture, Gate_Sluice, Cloud_Bank, Cloud_Puff, Fence_Meadow, Log_Oak, Hedge_Row) 200, 0 redirects, at title and in L1; 0 failed requests, 0 console errors/warnings, 0 texture issues; `K.lib.has` true ×7. pastureGate/sluiceGate movers are skinned GLBs, 5 clouds Art_Cloud_Puff, Art_Cloud_Bank ×3, Art_Hedge_Row ×7. Shots: `Art_pasture_gate_GLB_PASS`, `Art_sluice_gate_GLB_PASS`, `Art_fence_meadow_PASS`, `Art_clouds_PASS` |
| **N8** | Hedge reads as a purple umbral veil | **PARTIAL — Art #2** | `shots-annotated/N8_hedge_reads_green_on_black_panel_ART.jpg` (overhead f 0.44): not a black pit any more, but green topiary on a black panel; veil barely visible |
| **N6** | `af78c98` Clear mark → skip stops 0.393 | **Not in build — v7.2.1 follow-up (not a v7.2 blocker)** | Live: patch f 0.33–0.44 → 0.473; Crestwatch → 0.473; lee 0.49 → 0.503; ≥0.52 → next dawn 0.063. Trap still present (afterskip from 0.473/0.49 dies). Scratch with `af78c98`: patch f 0.33/0.36 → **0.393**, Crestwatch f 0.35 → 0.393; patch f 0.40 → no skip (gap <3 s to Clear, clock runs); f 0.44 → 0.473; lee 0.49 → 0.503 |
| **N7** | `af78c98` front retime → wider touch window | **Not in build — v7.2.1 follow-up (not a blocker)** | Live window unchanged (walk 0.38–0.435, sprint 0.375–0.455; plan departs 0.385, ditch 0.393–0.401). Touch L1 as scripted fails 4/4 devices (10 deaths each, same as 7.1.3); with a later departure (PAD=2) passes 4/4, 0 deaths, minMeter 43. Scratch: walk **and** sprint survive 0.355–0.465 (23/23), plan departs 0.364, ditch/bell/g_-4_196/sgate meters 88–100 (live 53–68); touch L1 Pixel 7 PASS |
| **N9** | `act3RidgeGate` → Crestwatch sprint dies <0.50 | **Not in build — v7.2.1 follow-up; verified on scratch** | Live: no-wait solver-node sprint **wins** at f 0.42–0.43 (minM 8–11), dies at 0.40 and 0.44–0.46, wins at 0.47 (minM 25). Scratch: **all** no-wait sprints die at 0.40–0.47 on every route. Lee leave on scratch: f 0.48/0.49 die at z 243 (all lanes); 0.51 two of three lanes die; 0.52 all live (LD says ~0.5125 ✔). Skip from lee stops 0.503 (LD: 0.5013). Gate look: ink band, see fix #4 (`shots-annotated/N9_ridge_gate_live_vs_af78c98.jpg`, `N9_TwoSuns_nowait_live_vs_LD.jpg`) |
| **B1** | Camera 7.41 m at spawn / Crestwatch / respawns | **PASS** | cam72 + camlive72, desktop and Pixel 7: 7.41 m at every spot, after respawn and after respawn at Crestwatch |
| **B3/B4/B7** | Prompt vs goal pill / HUD buttons / toast | **PASS** | prompt72 rects clear on desktop, 1440, Pixel 7 and iPhone 14 in both orientations; `hudOverlaps` [] on all 4 devices |
| **B5** | Hold Rest on safe light skips; meter stays 100 | **PASS** | keyboard (`patch72`, `skiplamp72`, `skiplen72`) and real touch (`touchrest72`): skip engages, hint "The next window is close. Foto stops waiting.", meter 100. Target is 0.473 (N6) |
| **B6** | Respawn flow, no "levers" in hint | **PASS** | panel 0.6 s, auto-rekindle 3.5 s, Space/Enter/tap all work (`death72`) |
| **B11** | Brook/ditch water boxes, splash once per contact | **PASS** | `l1/splash72.json`: 1 per contact; hop/gap72 hints correct. L1 collision float count 54→110: see §5 |
| **B12** | Latch lever→open ≈ 0.35 s; bell→open ≈ 1.1 s | **PASS** | Live capture: lever 39.851 → open 40.203 = **0.352 s** (wall 0.344); bell 52.629 → open 53.728 = **1.099 s** (wall 1.096) (`audio/cue_timing.json`) |
| **B13** | Ambience duck at rest, matched phase | **PASS** | stems3 at matched music-loop phase: rest music −14.9 / amb −20.4 / air −20.0 (v7.1.3 −14.7 / −20.5 / −17.5); beds−music −3.2 LU (−2.1) |
| — | Mute silent | **FAIL (low)** | S1 below |
| — | All 8 levels completable, desktop | **PASS** | Replays L1–L8, high + mobile: 16/16, 0 deaths, identical to v7.1.3. L1 74.2 s (minM 33.3), L2 87.9, L3 88.0, L4 68.9, L5 102.1, L6 91.6, L7 77.7, L8 89.7 |
| — | All 8 levels completable, touch (4 devices) | **PASS for L2–L8 (28/28); L1 FAIL as scripted (N7), PASS with PAD=2** | L2 48.3 s, L3 3.7, L4 37, L5 66.7, L6 33.1, L7 70, L8 27.5 — same as 7.1.3 |
| — | Soft-locks | **None found** | L1 solver playthrough (`l1flow72`) levelwon, 0 deaths, 0 console errors, minM 43.7, ends at 0.544. The N6 trap is death + wait-a-day, not a stuck state |

---

## 3. Bugs (new first)

| # | Sev | Tag | Bug |
|---|-----|-----|-----|
| **S1** | Low | [Sound]/[Coder] | **Orbit "post-win trace" bed ignores Mute.** After the win `applyOrbit` sets drain = `ORBIT_TRACE` (0.045, pan −0.72, bandpass 720 Hz; Eb/C# sine pair 311/277 Hz + noise). The orbit nodes feed `bedBus`, which is not gated by the music Mute (the file comment at `v7audio.js:1078` says every L1 layer follows mute). Measured during a 2 s Mute window (67.8–69.8 s of the capture): **−54 dBFS RMS, left-heavy (L −49.7 / R −62.9), tonal at ~277/311 Hz**, vs −92 dB in v7.1.3. Audible only on quiet playback, but Mute should be silent. The trace itself is intended. |
| **N8** | Low | [Art] | Hedge not a purple veil (fix #2). Partially improved. |
| **N6** | Med-High (v7.2.1) | [Level Designer]/[Coder] | Hold-Rest from the patch lands at 0.473, outside the bell window — `af78c98` not in build; fixed on scratch. |
| **N7** | Med (v7.2.1) | [Level Designer] | L1 plan timing marginal; touch L1 4/4 fail as scripted — fixed on scratch. |
| **N9** | Info (v7.2.1) | [Level Designer] | Two Suns lee wait skippable at 0.42–0.43 and 0.47 — fixed on scratch. |
| **A1** | Info | [Coder] | Deep link `?level=` fetches each Art GLB twice (14 vs 7 requests). |
| **A2** | Info | [Coder] | THREE `toNonIndexed` console warnings ×2 (v7.1.3 ×1). Harmless. |

---

## 4. L1 detail

- **Flow:** shrine → brook (new Log_Oak, Gate_Pasture, Fence_Meadow) → Spinegate → Hedgewatch (drift hedge pad + bell/ditch) → Crestwatch → lee → First Bloom. Solver replay PASS in 74.17 s, minM 33.3 (jump>ditch_n, f 0.397), 0 deaths; touch L1 4/4 only with a later departure (N7).
- **Orbit schedule observed:** HUD at f 0.9 "Dusk · Next: window in 69 s · rest at the lamp to skip". Counter-sun visible faint (Act 1), smudge (Act 2), full (Act 3), consistent with docs/ORBITS.md.
- **LD `af78c98` preview** (scratch copy at `/workspace/lumen-v72-ld`, data only, never live): charts `N6_N7_bell_window_live_vs_LD.jpg`, `N9_TwoSuns_nowait_live_vs_LD.jpg`; raw JSON `v72/ld/`. Caveat: touch L1 on the preview passes with minMeter 19, tighter than the keyboard solver (37) — worth a look when it lands. A walk leaving the patch at 0.385 dies at the lee only because the harness doesn't wait for the lee window (expected).
- **N9 gate look:** `N9_ridge_gate_live_vs_af78c98.jpg` — the gate is an ink band across the knoll approach with white motes, matching the toast; reads as an ink wall, not a gate.

## 5. Collision sweep

- **L2–L8 `sweepCounts` identical to v7.1.3** (desktop and mobile).
- **L1 changed because of new art meshes** (desktop): inside 50→172, hole-drop 396→508, clip 36→145, float 54→110 (mobile: inside 36→205, hole-drop 387→463, clip 29→125, float 54→110). By mesh: new Art_Hedge_Row (inside 101, clip 57, hole-drop 42), Cloud_Puff/Cloud_Bank (hole-drop 290/104), Dressing_Rocks, MazeWalls_NoCast. These are decorative skins (hedge row bushes on the lethal pad, clouds in the sky). Route PASS, 0 deaths, minMeter 31.7, penetration 0, pop 0, jitter 0.
- **New float flags** (56 points, z 46–48 x −10…10 and x −2…2 z 166–168, dv −0.8 on GroundedTerrain, physics height 1.8 vs visual terrain ~1.0): z 46–48 is the new Log_Oak. Visually the log matches where the player stands (`shots/v72_art_log1.png`); likely the sweep no longer matches the collider to the art mesh name. No player-visible symptom, not chased further. [Coder] please confirm the log/z 166–168 colliders match the art.

## 6. Audio (live capture, `v72/audio/mix.wav`, 45 s, origin 3.7 s)

- Triggers: lever 1, bell 1, open 2, death 1, rekindle 1, level-solved 1, jump 2, land 1. No doubles.
- Levels: integrated −26.0 LUFS, LRA 13.6, true peak −7.1 dBFS, 0 clips.
- Moments: bell −20.8 LUFS vs −25.6 before (+4.8 LU); open chime over tail −23.2; latch open −21.5 vs −28.7 before (+7.2). Lever click −34.6 dB RMS (quiet, fix #6).
- B13 matched phase (stems3): rest −14.9 / −20.4 / −20.0, beds−music −3.2 LU; hold-E −13.2 / −20.6 / −16.5 (−5.2); walking −12.0 / −12.1 (−3.6). Orbit drain is 0 in Acts 1–2 (no new bed in the first minutes).
- S1 Mute leak above. `audio/audio_timeline.png` has the loudness trace with cue markers.

## 7. Regressions

None found against v7.1.3: replays, touch L2–L8, collision L2–L8, B1/B3/B4/B5/B6/B10/B11/B12/B13, HUD overlaps all hold. New since v7.1.3: S1 (Mute), A1/A2 info only.

## 8. Commands / artifacts

`playtest/v72/scripts/` (retest72, death72, mobile72, collision72, audio72, probes72.sh, padrun72.sh, ann72.py…). Local mix: `/workspace/lumen-playtest/v72/audio/mix.wav`. Notes: `playtest/v72/PROGRESS.md`.
