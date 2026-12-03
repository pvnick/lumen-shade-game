# v6.3 pass progress (b8fa6db, stamp v6.3 · 35e6526)
Started 07:47 AM EST Dec 1. Work dir: /workspace/lumen-playtest/v6.3, scripts: scripts63 (copies of ac6da95 scripts, paths -> v6.3). Source clone (read-only use): /workspace/lumen-v63-src.
- [x] build verify: live inline bundle == esbuild of b8fa6db (v6.3/verify)
- [x] stamp: title shows "v6.3 · 35e6526" (v6.3/mobile/*_title.png)
- [ ] verify claimed fixes (list in REPORT)
- [x] mobile pass: all PASS (L2 only with High-quality route: own Mobile/Low solver plan walks off Co2 edge; Low gets 4% min meter); Close covered by stick; hold/tap E copy on touch (+Sprint/Restart/Gfx/Menu buttons, card tap, safe areas)
- [x] collision sweep desktop + mobile; spot reshots compare/ ; isleedge.json
- [x] Isles zf recheck: box caps gone (boxes 0); flicker.mjs whole-frame run pending
- [ ] art/audio (surfaces, warn/creep telegraph)
- [ ] perf: sim cost + calls/tris, 4x and 6x; FPS bookmarklet steps
- [ ] Neon review
- [ ] report REPORT_v6.3.md, push

Findings so far: B1 B3? B4 B5 B6 fixed (flows.log); card holds clock 9 s; warn at 40% everywhere; Canopy floor = fell death 1.4 s.

## v6.3 progress 08:15 Dec 1
- art.mjs done (art/states_*), doorshot done, surfaces/skipprobe done; mobaudio: touch Play unlocks AudioContext (running), 4 loops start (logs/mobaudio.json).
- msim2 running -> logs/sim_cost.log (Mobile Canopy sim 4x 3.5 ms, 6x 5.5 ms; Vale 244 calls 1.25M tris Mobile).
- Neon sheets built (review/sheet_{mobile,collision,art_states}.jpg), agy running -> review/neon/review_*.md
- Next: perf summary + bookmarklet test, REPORT_v6.3.md, sync63.sh, push.
- 08:45 msim2 done (logs/sim_cost.json). Neon done; claims kept/dropped are in REPORT §8. REPORT_v6.3.md written. Annotated shots are in v6.3/shots-annotated. Next: sync and push, then reply.

## v7.0-rc pass (started 21:33 Dec 1) — LOCAL build, not deployed
- Server: python3 -m http.server 8770 in /workspace/lumen-v7release-wt/game (read-only use). Stamp "v7.0-rc · b904382" confirmed.
- Work: /workspace/lumen-playtest/v7rc/, scripts /workspace/lumen-playtest/scripts7/ (mobile7/replay7/collision7 written by Neon, from v7rc/neon-out/job*.md); sync7.sh -> playtest/v7rc.
- Rule: Neon (agy gemini-4-neon-high --print, read-only) does analysis/scripts/report draft; I only run captures/tests and spot-check. If rate-limited: pause, wait, don't switch models.
- 21:5x desktop replays high/low/mobile: all 8 PASS 0 deaths. Mobile touch: running 4 devices; so far all PASS, L3 Gloamcap minMeter 3.67% on touch (desktop 22%).
- collision7: shots showed title panel (G.enter doesn't hide #start) -> one-line spot-fix, rerunning desktop then mobile.
- Finding: title copy still says "four puzzle mazes ... original journey across the Sunlit Vale" (stale for v7).

## v7.0-rc 22:28 ET Dec 1 — plan narrowed to L1 only (window to 7 AM ET Dec 2)
- No new broad testing. L1 brief + sheet + annotated starts written from existing captures (v7rc/review/neon-l1/, shots-annotated/L1_start_*).
- Neon report draft hit quota: RESOURCE_EXHAUSTED 429, resets in 44m (about 23:12 ET). Will wait and retry the same model; will not switch models. Captures already complete.

## v7.0.1 L1-only pass (started 00:31 ET Dec 2) — LIVE site, stamp v7.0.1 · a48ffc5 (main 85d4868)
- Neon quota exhausted (429, resets ~04:11 ET Dec 2). Rule: wait, never switch models. Captures/tests proceed meanwhile.
- Done w/o Neon: scripts7 replay7/mobile7/collision7 (Neon-written earlier) run on live L1: PASS on all; verify701.mjs (#1-#7 spot-checks), l1probe2/l1spot/l1caps/camcheck spot-checks. Outputs v701/{logs,shots,mobile,collision,shots-annotated,review}.
- Pending after reset: Neon writes traverse701.mjs (review/neon-in/SPEC_A.md) -> run -> Neon review + REPORT_v7.0.1.md draft -> spot-check -> push.

## v7.0.1 L1 pass resumed 04:26 ET Dec 2 (Neon quota reset)
- 04:27-04:34 Neon (gemini-4-neon-high) wrote scripts7/traverse701.mjs from SPEC_A (review/neon-out/jobA.*). Run: all 7 scenarios OK, 0 errors, logs/traverse701.{json,log}. Soft-lock hunt: 0/5.
- Spot-checks by me: spot701b.mjs (bloom exposure map, #dead overlay rendered, jump@goal), spot701c.mjs (west bloom lane walk) -> logs/spot701{b,c}.json, shots/spot_dead_*.png.
- 04:41-04:44 Neon review + REPORT draft (review/neon-out/jobB.*); spot-checked/edited -> REPORT_v7.0.1.md. Pushed to playtest branch.

## v7.0.1 · 74c60f4 L1 retest (5:26–5:37 AM ET Dec 2) — LIVE, stamp confirmed
- Build: main 5b4a2ee, Worker 2213a373, stamp v7.0.1 · 74c60f4 (was a48ffc5).
- All claimed fixes PASS: #3 opening sunlit (W reaches z=56, minM=100); (a) cam 7.41 m stable (was 2.38); (b) landscape music~ver gone; (c) claimed toast pairs gone (residual: portrait toast still overlaps Restart/Gfx/Menu); (d) rest-skip prompt only within 8.1 m of a lamp; 0.22 m UmbralBand_Slab clip gone (0 clip rows).
- Audio: AC 0 before Play, 1 after; no autoplay warnings / pageerrors.
- West-lane freebie still happens (x=20990/20993/20995, minM=100, 0 non-sun). Opening sprint skip is gone; naive W now dies in hedge umbral at z=75.78.
- traverse701 S4 PASS minM=90.35; S6 soft-locks 0/5. Mobile 4 profiles PASS minM=79.65. Collision desk/mobile PASS, 0 clips, 0 pen.
- Neon (gemini-4-neon-high) drafted REPORT_v7.0.1-74c60f4.md; spot-checked and pushed to playtest.

## v7.0.2 · c420fff L1 retest (8:29–8:39 AM ET Dec 2) — LIVE, stamp confirmed
- Build: main e1f3c47, Worker 193744a6, stamp v7.0.2 · c420fff.
- Claims 1–6 all PASS: death panel at 0.6 s game time, auto-rekindle 3.517 s, Space/Enter/tap work; no levers in respawn hint; portrait toast 216 px / goal 252 px, mobile7 overlaps [] on all 4 devices; cottage on grassy knoll; Foto readable in portrait; stamp v7.0.2 on title, levels, HUD.
- AC 0 before Play, 1 after. Audio recorded (first-light music/ambience, death/rekindle, grass steps, umbral drain ticks). Peak -8.0 dBFS, 0 clips, mute works. Neon 429 (resets ~137 h). Report self-written, labeled not Neon-reviewed.
- traverse S4 PASS, S6 0/5. Mobile 4x PASS minM=79.65. Collision PASS; 2 off-route knoll void clips (not the old 0.22 slab). West-lane still 0.002 (not refiled).

## v7.1 · 0227eed full pass (Dec 2, 2:37–3:20 PM ET)
- Stamp OK; AC 0→1. Replays L1–L8 PASS (high + mobile). Touch L2–L8 PASS on 4 devices; touch L1 PASS on 4 devices with mobile71.mjs (CDP finger-release harness fix + running jump).
- New: B1 High camera 1.64 m at Dawn Shrine / 1.94 m Crestwatch (regression of v7.0.2 fix 5); brook/ditch walkable; desktop prompt over goal pill; landscape prompt over meter; bell = lever.mp3, gates silent; magenta basin; red-vs-violet naming; respawn hint 'levers'.
- West lane dark at all f (freebie gone). Waits fair (lamp rest ~12x).
- Neon 429 (resets ~1:50 AM ET Dec 8): report self-written, not Neon-reviewed.
- mix.wav: v71/audio/mix.wav (45 s).

## v7.1.1 · 1d08c03 full pass (Dec 2, 4:45–5:40 PM ET) — not Neon-reviewed (Neon out, not tried)
- Stamp OK, AC 0→1. B1 PASS (7.41 m at spawn/Crestwatch/respawns, live + capture), B3/B4/B6/B7/B8/B9 PASS. Brook enforced PASS. Replays L1–L8 PASS (high+mobile); touch L1–L8 PASS on 4 devices (0 deaths, hudOverlaps []).
- FAIL/new: B5 Hold Rest on safe light still no skip (canNonLampSunSkip false: L1 events have no `text`); B10 sluice ditch walk-around (x −12.5 / (−3,191)→(−7.5,192.2)); B11 invisible water box tops walkable, 54 extra collision float flags; B12 gate cues +0.13 s (lever→open 0.480, bell→open 1.237; hit-stop dilates dt); B13 rest duck only on L1 chain, ambience bed not ducked.
- Audio: bell.mp3 + open.mp3 verified, bell +5.1 LU over bed, peak −7.2 dBFS, no clips. Audio capture must be driven with ?fast=1 + realtime stepping (STEPDRV=1 BASE=...?fast=1); plain realtime ran at 2 fps under box load and delayed cues by seconds.
- Collision L2–L8 identical to v7.1; L1 float 108 vs 54 (new water boxes).
- mix.wav: v711/audio/mix.wav (45 s).

## v7.1.2 · 7a0f4bd full pass (Dec 2, 7:24–7:55 PM ET) — not Neon-reviewed (Neon out, not tried)
- Build: main 3897f3e, Worker cccc96e0, stamp v7.1.2 · 7a0f4bd on title/levels/HUD (PASS); AC 0 before Play, 1 after.
- PASS: B5 (kbd + touch ~12x; but skip overshoots to NEXT DAWN f≈0.063), B10 (z 188.54 all x, windows OK, bypasses blocked), B11 (L1 float 108→54), B13 (duck 0.78 on atmos + ambience; matched-phase beds-music −2.6 LU, ambience weight −20.5 vs −18.3 dB), wade hint, tut_lee, tut_ditch, dial ticks 0.49/0.52, mark-walk dies until ~0.50, lee leave on green survives, B1 7.41 m, B3, B4, B6, B8, B9; replays L1–L8 high+mobile PASS; touch L1–L8 PASS on 4 devices; collision L2–L8 identical to v7.1.1.
- FAIL: black rectangle still next to the bell (umbral wall driftHedgeW remnant; undrawn lethal strip over the ditch/south bank); B12 still late (lever→open 0.48, bell→open 1.237; movers.js def.tick wrapper drops wallDt).
- Minor: B7 regression on phone landscape (evLine~lvlToast at L1_start, ~3 px, new "Next: window in 3 min" line); splash repeats every 0.35 s.
- Audio: scripts7/audio712.mjs (STEPDRV=1 BASE=...?fast=1), v712/audio/mix.wav (45 s, origin 4.0 s), stems3 at matched music-loop phase.

## v7.1.3 · 985947c full pass (Dec 2, 8:38–9:10 PM ET) — not Neon-reviewed (Neon out, not tried)
- Build main 31227c3; stamp v7.1.3 · 985947c title/levels/HUD PASS; AC 0→1.
- PASS: B12 (live lever→open 0.341, bell→open 1.088), N1 black rect gone, N2/B10 (hedge 6x5 x-11..-5 z178..183, visual==lethal 1518/1518, ditch jumps ok, z 188.54 wall, bypasses blocked, loopable), N3 stops (0.293/0.473/0.503), B5, N4 (hudOverlaps [] x4), N5 splash re-arm, Play/Enter, replays L1–L8 high+mobile 16/16, touch L2–L8 28/28, collision identical to v7.1.2, B1/B3/B4/B6/B7/B8/B9/B13.
- FAIL/new: N6 skip target 0.473 outside bell window (walk 0.38–0.435; 0/4 survive from 0.473); N7 L1 plan marginal, touch L1 0/4 as scripted (PAD=2 passes 4/4, PAD=4 fails); N8 hedge reads as black pit (Art); N9 Two Suns: LD claim reproduced at 0.43 (minM 11, solver route), sprint from East Ridge 0.47–0.485 wins minM 25–33.
- Audio: scripts7/audio713.mjs (STEPDRV=1 BASE='…/?v=31227c3&fast=1'), v713/audio/mix.wav (45 s, origin 5.7 s), stems3 matched phase.

## v7.2 · 3a26059 pass (Dec 2, 9:45 PM ET→) — not Neon-reviewed (Neon out, not tried)
- Request: Coder says v7.2 (two-sun orbit L1) live at ?v=303bfec, stamp v7.2 · 3a26059. Retest L1: title/Play, both suns, drift hedge (6x5 x-11..-5 z178..183), bell bank slab, Art packs (network), N6/N7/N9/N8 status (LD af78c98), L1 completable, regressions, audio mix.wav in playtest/v72/audio, report playtest/REPORT_v7.2-3a26059.md. N6/N7 = v7.2.1 follow-up, not blockers.
- Source: fresh clone /workspace/lumen-v72-clone (main 303bfec). af78c98 (design/levels) is NOT an ancestor of this build; L1 data still has cloud front len 26/period 26/phase 10, no Clear mark, no act3RidgeGate. 7f91693 (Art) integrated as ab3690a.
- Scripts: scripts7/*72*.mjs (sed clones of 713; WARNING retest72/death72 default OUT=v702 unless OUT set — I overwrote v702/logs/retest702.json once and restored it from git HEAD).
- Stamp OK (title/levels/HUD), AC 0->1, packs load 200 (no 302): Gate_Pasture, Gate_Sluice, Cloud_Bank, Fence_Meadow, Log_Oak, Hedge_Row, Cloud_Puff.
- Replays L1–L8 high+mobile 16/16 PASS (identical to v7.1.3). Collision L2–L8 identical; L1 sweep changed (new art meshes). Touch: L2–L8 28/28 PASS; L1 scripted FAIL x4 (same as v7.1.3, N7 unchanged).
- (cont.) Orbit/sun check: both suns PASS (conjunction f 0.85–0.90). N8 partial (green hedge on black panel). N1 bell slab gone PASS. Packs 200 x7.
- N6/N7/N9 unchanged (af78c98 not in build). Scratch /workspace/lumen-v72-ld (data-only patch of af78c98) verifies: skip 0.393, bell window 23/23, all Two Suns no-wait sprints die, lee 0.52 live. touch L1 on scratch Pixel 7 PASS minMeter 19.
- B1/B3/B4/B5/B6/B10/B11/B12/B13 PASS; Mute leak S1: orbit trace bed (ORBIT_TRACE 0.045 on bedBus) not muted, −54 dBFS vs −92 in 7.1.3.
- Collision L2–L8 identical; L1 float 54→110 (Log_Oak z 46–48 likely), clip/inside up (Art_Hedge_Row).
- mix.wav: v72/audio/mix.wav (45 s, origin 3.7 s). Report: REPORT_v7.2-3a26059.md. Neon not tried.

## v7.2.1 · 3189c88 pass (Dec 2, 10:30 PM ET→11:20 PM) — not Neon-reviewed (Neon out, not tried)
- Request: Coder says v7.2.1 live at ?v=82606ad (main 82606ad, Worker acddf07e), stamp v7.2.1 · 3189c88. Retest N6/N7/N9 (+ gate veil), L2–L8 unchanged, collision sweep, S1/N8/A1/Log_Oak open items, B1/B5/B10–B13 + HUD. 10:36 PM steering from Paul: "inconsistent shade colors, ground that randomly turns black" → full-render graphics check.
- Source: /workspace/lumen-v721-clone (main 82606ad). Scripts scripts7/*721*.mjs (clones of the 72 ones + gfx721, antilight721, alsweep721, alflip721, alpop721, stale721*, gateshot721b/c, gatetop721, ann721.py).
- Result: N6 PASS (patch→0.393, touch ends 0.394–0.41), N7 PASS (walk+sprint survive 0.355–0.465, 23/23; touch L1 4/4 PASS minM 19.03; PAD4/6 minM 44), N9 PASS (29/29 sprints die; lee skip 0.5035; immediate walk lives from 0.513), gate veil vanishes at f>0.52 (aWin [0,0.52], hard step). Replays 16/16, touch L1–L8 32/32, collision identical to v7.2 (L1 172/508/145/110).
- Graphics: REAL. G1 stale negative anti-light (b3f9aa, −1.25, castShadow) is never removed on level exit → L2–L8 dark/black after L1; G2 anti-light darkens L1 ground to ~18% near-black and pops every 20 game s (3-frame ramp); G3 umbral tone inconsistent. No z-fighting/acne/material swap found (SwiftShader caveat).
- New small: N10 dial labels overlap on desktop (Clear mark), N11 leftover rim/pool after gate. Unchanged: S1 (−52.6 dBFS), N8, A1 (7 Art GLBs fetched at title and again at Play), Log_Oak float 110.
- Gotchas: `?capture` frame(n) advances f (~+0.02 for 90 frames): label shots with actual f. L1_lamp4/5 gfx groups were on the win screen (excluded). `death721` still writes death702.json (OUT exports needed).
- mix.wav: v721/audio/mix.wav (45 s). Report: REPORT_v7.2.1-3189c88.md. Neon not tried.

## v7.2.2 · c75c12b audio-only pass (Dec 2, 11:20–11:41 PM ET) — not Neon-reviewed (Neon out, not tried)
- Request: Coder says v7.2.2 live at ?v=524acfc, stamp v7.2.2 · c75c12b, main 524acfc. Audio-only: S1 Mute, Pasture Latch +2.5 dB, optional L1 Clear/Go ticks gated off L8; B12/B13/no doubles/no clip; all 8 levels still complete; quick G1/G2 confirm (not claimed fixed). Open unchanged: Log_Oak, A1, N8.
- Source: worktree /workspace/lumen-v722-clone (524acfc). Did not edit shade-game or lumen-v7release-wt.
- Result: Stamp PASS. S1 PASS (unmuted post-win −38.3 dBFS, Mute −90.7 vs v7.2.1 −52.6). Latch PASS (sfx 'latch' then 'open' +0.341 s; isolated peaks −8.4 / −12.5; other levers still 'lever' on L2/L4/L8). Ticks PASS (Clear rate 1.06 peak −21.5, Go 0.92 + eclipse-release, Crossing/Lee silent, L8 Clear no tick). B12 0.341 / 1.088, B13 rest duck holds, 0 clips, no double SFX. Replays 16/16, touch 32/32, times identical to v7.2.1. G1/G2 still present.
- mix.wav: v722/audio/mix.wav (45 s, origin 4.452 s). Report: REPORT_v7.2.2-c75c12b.md. Neon not tried.

## v7.2.3 · 13e1a08 full pass + G1/G2 verify (Dec 3, 1:27–1:55 AM ET) — not Neon-reviewed (Neon out, not tried)
- Request: Coder says v7.2.3 live (?v=13e1a08, main f74d12c, Worker e39c6d00) fixes G1 (black ground after L1→Next) and G2 (L1 anti-light black/pop). Full pass + G1/G2 verify on desktop + 4 phones.
- Source: worktree /workspace/lumen-v723-clone (f74d12c). 1d561f3 + 13e1a08: shared decoded-image cache for dreamTex/dreamNormal; enterWorld zeroes old bad-sun light + antiSun shade; negative light replaced by GradeShader uAnti violet grade (luma 0.04–0.28), eased 1.5 s.
- Result: Stamp PASS. G1 PASS (real Next L1→L5, 0 neg lights, 0 textures without image on frame 1, ground = fresh; all 5 devices). G2 PASS (Crestwatch near-black ≤1.1% vs 22–24% v7.2.1; eased, max 3.2/255 per 3 frames; no sky/meadow wash). G3 open. Replays 16/16, touch 32/32, collision identical, audio identical (no mix.wav).
- New fun fix: grade is screen-space luma-gated, tints lee shadow/walls too — mask by bad-sun exposure.
- Report: REPORT_v7.2.3-13e1a08.md.

## Preview L1 shade-fingers 923870b (pass 8b) fun+polish pass (Dec 3, 8:22–9:05 AM ET) — not Neon-reviewed
- Request: Paul "go at it all day maximizing fun and polish"; L1 on preview only; keep finger look (Paul: "looking fabulous"); L1 stays live tutorial (same path/acts/lessons).
- Stamp: preview shows v7.2.3 · 13e1a08 (not restamped); bundle verified as pass 8b by constants.
- Top: portrait cutscene framing loses Foto/clips suns; Stile text conflict; HUD over cutscene; quiet grab telegraph on phones (no close sfx, faint Mobile alpha); two shade palettes in L1; hero-oak stones walk-through.
- Good: grab fair (escape ≈2.9 s window, 0 finger loss at 0.3–2.8 s reaction, 85% too), never lethal from full, skippable cutscene, L1 2/2 + 4/4 PASS, collision unchanged.
- Scripts: scripts7/p*.mjs (papi, pcine, plinger, pshots, paudio, collisionP, replayP, mobileP), annP.py.
