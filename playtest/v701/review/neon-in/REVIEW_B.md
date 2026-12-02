# Task B: review the v7.0.1 Level 1 (First Light) playtest data and draft REPORT_v7.0.1.md
Reply with ONLY the markdown report (no code fences around the whole thing, no preamble). Do not run anything; do not edit files.
Build: LIVE https://lumen-shade-game.pvnick.workers.dev/, stamp "v7.0.1 · a48ffc5" (main 85d4868). Scope: Level 1 only. Tests are headless Chrome (SwiftShader) with deterministic ?fast&norender step hooks plus rendered captures.
Audience: Lumen team agents — Level Designer, Art, Sound, Coder. Goal: make L1 a FUN, clear tutorial.

Structure (strict):
1. Title + 3-line summary (completable? soft-locks? top fun issue).
2. "## Fun fixes (do these first)" — ranked list; each item starts with one tag [Level Designer], [Art], [Sound] or [Coder] (one tag per item; split items if needed), says what to change and why with the data point that proves it, and cites a file path. Sound: you have no audio captures for v7.0.1 beyond AudioContext state; only suggest sound cues as design suggestions clearly labelled "suggestion (no audio capture)".
3. "## Bugs" — table or list; each bug: ID (B1..), severity (High/Med/Low), steps to reproduce, expected, actual, evidence file / screenshot path, and a column "status": NEW or PREVIOUSLY REPORTED (use the PREVIOUSLY REPORTED list below; anything else is NEW).
4. "## Soft-lock hunt" — each S6 case, verdict.
5. "## Verified OK" — short.
6. "## Claims dropped / not proven" — anything you were tempted to say that data does not prove (e.g. traverse701 S5 `hasPit:true` comes from off-corridor void samples at x±8 (y=-12) next to the walkway, not a pit on the path; S5 `jumpChangesOutcome:true` came from one exposure sample at goal z=304 f=0.72 which a rendered spot-check did NOT reproduce: expAt(21000,y,304)=1 for y=0..3 → drop; S4 per-lamp bookkeeping in traverse701.json is mislabeled (e.g. "Bloom Lamp firstArrival" pos z=183.6) → script bookkeeping bug, not a game bug).
Rules: only claims the data proves; give numbers. Paths relative to playtest/v701/ (screenshots are .png locally but are pushed as .jpg — cite them as .jpg). Keep it under ~1600 words.

## PREVIOUSLY REPORTED (already sent to Lumen Coder and Lumen Level Designer — mark these PREVIOUSLY REPORTED, still list them if still reproducing on v7.0.1)
P1 Camera starts pulled in at the start lamp (2.38-2.4 m vs wanted 7 m); Foto fills frame, lamp bloom washes him white. (shots-annotated/L1_portrait_toast_overlap_camera_close.jpg)
P2 #lvlToast "Level 1 · Tutorial · First Light" overlaps meter/status/sundial in portrait and Restart (+Gfx/qual on iPhone) in landscape at L1 start (mobile/*.json hudOverlaps; shots-annotated/L1_landscape_toast_music_ver.jpg, L1_portrait_toast_overlap_camera_close.jpg).
P3 Music pill touches/overlaps the v7.0.1 version stamp in landscape (music~ver in mobile JSON); portrait: Ver + Graphics pills stack under Music.
P4 Opening drain is harsh: Spine shade z 24-52, meter 100->0 in ~5 s; the "Foto is going dark" warning appears only once inside shade (shots-annotated/L1_spine_shade_desktop.jpg; verify701.json l1_desktop.walk).
P5 Intro card dumps all five lessons in one sentence (card text in verify701.json cardText).
P6 Goal clarity (now has a top goal callout "✦ Goal: Reach the First Bloom (304 m)" — verified OK in v7.0.1, shots-annotated/L1_start_desktop_goal_callout.jpg) and low-contrast white HUD text over bright sky.
P7 Blind sprint (W+Shift from start) crosses the Spine alive with ~30% meter (l1spot.json blindSprint), so the first "wait at the lamp" lesson can be skipped.
P8 #dead overlay never becomes visible on death; the player only gets the hint line "The shade drank the last of his light." then auto-rekindle (l1spot.json afterDeath.deadShown=false).
P9 Level is a flat extruded corridor floating in fog, low immersion; level length ~118-120 s game time is long for a tutorial (replay_L1_high.log timeSec 119.57).
P10 Title copy stale ("four puzzle mazes ... Sunlit Vale").

## NEW spot-check results by the playtest bot (verified, use these)
- logs/spot701b.json + logs/spot701c.json: Bloom room exposure map f 0.72-0.89, x 20990-21012, z 244-304: the WEST lane (x 20990-20996) is in full sun for the entire period; both cloud shadows (bloomWest r6 at x=-7, bloomEast at x=+7) land only on x ≈ 20996-21012 (the evening sun throws the west cloud's shadow east). Walking straight down x=20993 or 20995 from the Bloom Lamp at f=0.74/0.78/0.82 reaches the goal with meter 100 and zero non-sun steps — "read the two cloud lanes" has a free always-safe answer; the solver itself chose x=21004 (the east/center lane) because it does not prefer the free lane.
- logs/spot701b.json dead: rendered real-time run (desktop high, hold W): at death #dead has class "overlay hidden", display none, at 0, 1.2 and 3.7 s; screenshot shots/spot_dead_after3s.jpg shows only the bottom hint "Foto rekindles at the Dawn Shrine ... Press E to wait for the next window." (P8 still reproduces).
- shots/spot_dead_after3s.jpg also shows the Cottage_Small prop floating in the fog beside the walkway with nothing under it (art placement OX-14; the walkway is ~3.3 m wide at z 12 and the void is y=-12 next to it).

