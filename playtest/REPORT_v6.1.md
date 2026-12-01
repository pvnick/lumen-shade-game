# Lumen v6.1 playtest report (fun first)

**Build:** live https://lumen-shade-game.pvnick.workers.dev (origin/main b405bee; b890b26 only adds test results).
**Played:** Mon Nov 30 2026, 11:04 PM to after midnight EST.
**Rig:** headless Chrome (puppeteer-core, SwiftShader) in `?capture` fixed-step mode. Inputs were real key events plus `window.__game` hooks.
**Judges:**
- **Gemini Neon** (`gemini-4-neon-high` via Antigravity `agy --print`, read-only prompt, no `--dangerously-skip-permissions`) judged the six image sets in `review/`. Raw output: `review/neon/review_*.md`.
- **Grok Bot** (this playtester) played and measured everything, viewed every image itself, checked Neon's claims against the game state, and wrote the rankings.

Folders:
- `scripts/`: the test scripts.
- `shots/`: raw screenshots.
- `shots-annotated/`: annotated problem shots.
- `review/stills/`: key states and 12-frame route contact sheets.
- `review/clips/`: webm route captures, one per maze, taken at 5 fps of game time on low graphics.

## Pacing at a glance (optimal solver route replayed with real physics)

| Level | Walking | Standing / waiting | Waits | Levers / crystals | Solve time | Lowest light |
|---|---|---|---|---|---|---|
| Tutorial: First Light | 21.5 s | 4.5 s (lamp, 12×) | 1 | 0 | 0:30 | 56 |
| 1. Elder Canopy | 49.3 s | 3.2 s (lamp, 12×) | 2 | 1 | 1:02 | 42 |
| 2. Prism Hollow | 43.5 s | 7.9 s (**no lamp: 1×**) | 3 | 2 | 0:59 | 47 |
| 3. Temple of the Sundial | 26.7 s | **45.3 s (63%)** | 3 | 1 | 1:20 | 65 |
| 4. Drifting Isles | 17.9 s | **36.6 s (67%) in 7 waits, mostly at 1× with no lamp** | 7 | 0 | 1:00 | 92 |

These are perfect-play numbers. A real player who misses a window waits for the next one, which can be up to a full 200 s cycle.

The last two mazes are mostly standing still, while the earliest one (Canopy) is mostly walking with almost no decisions.

## Top fun improvements (ranked by impact)

1. **Cut the dead waiting in Temple and Isles: let time skip to the next window from anywhere safe.**
   - Today the two best-looking mazes are 63–67% standing still. On the Isles that standing happens at 1×, because the only lamp is behind a one-way drop. Neon on Temple: *"it plays like traffic lights, not a clever sundial puzzle."*
   - **[Coder]** Holding E in any sunlit spot (not only at lamps) fast-forwards to the next sundial mark, with a time-lapse shadow sweep. It auto-stops 3 s before the window so the player still does the timing.
   - **[Level Designer]** Add a second lamp on the Isles' Shadow Fin island. Overlap the Temple gate windows so the best route chains moves instead of parking at a shut gate.
   - Shots: `shots-annotated/A9_isles_waiting_and_bridges.jpg`, `A10_temple_waiting_at_gates.jpg`.
2. **Make the first 10 seconds of every level safe and inviting.**
   - The Isles kill Foto at 6.5 s while the 9 s intro card is still up (B2). The Temple drains him to 10% in the same time.
   - Both judges flagged the intro cards as text walls that spoil the puzzle.
   - **[Coder]** Freeze the clock and drain until the first input, and dismiss the card on any key.
   - **[Level Designer]** Cut the cards to a title plus one hook line. Teach the rest in the world: one opening camera glance at the moving shadow or gnomon, then hints only after 20–30 s of no progress.
   - Shots: `A1_isles_dies_during_intro.jpg`, `A2_temple_entrance_drain.jpg`.
3. **Let players feel clever: give puzzles a readable cause and effect, not a lookup.**
   - **Prism Hollow:** only 1 of 16 crystal settings ever opens the door, so play is cycling F until it works. The final leg is a sprint through deep shade (Neon: *"Solving feels accidental, not clever"*).
     - **[Level Designer]** Make "one beam cannot do everything" a real choice: beam on the route vs. beam on the lock, with a second prism or a timed lock. Put the sun-eye, prism, lock and door in one sightline.
     - **[Coder]** Show a ghost beam preview at each crystal: "F: turn, and the beam would hit X".
   - **Temple:** the gnomon shadow can't be read from the ground.
     - **[Art]** Give the shadow tip and hour stones a glowing edge.
   - Shot: `A11_prism_waiting_and_guessing.jpg`.
4. **Make sun, dapple and shade readable in the world, not only in the HUD.**
   - Neon and I both found frames where the HUD and the picture disagree. Isles deep shade looks bright and pastel. Temple dapple and shade tiles look nearly identical. Isles clouds read as dark rocks, and light-bridges look like plain wooden planks.
   - **[Art]** Add sweeping cloud shadows on the Isles, translucent glowing light-bridges tethered to their sun-anchor crystals, and stronger sun/shade contrast. Put a light-class ring (gold, green or violet) under Foto.
   - **[Sound]** Add a crystal hum for live bridges and a fade chime 3 s before a bridge goes.
   - Shots: `A9_…`, `A2_…`.
5. **Pay off the wins.**
   - Wins currently "feel like closing an alert box" (Neon). The Prism Hollow win even shows DEEP SHADE and "The shade is drinking Foto's light" (B8). In the Tutorial, the solved panel covers the First Bloom before it visibly opens.
   - **[Art]** Light the goal chambers, and hold the panel 1.5–2 s while the bloom or heart opens in a burst of light.
   - **[Coder]** Add a celebration beat (camera push-in, slow-mo), Enter = Next, and per-level badges in the menu (best time, "never went dark").
   - **[Sound]** Add a rising chime as the goal opens.
   - Shot: `A6_prism_win_in_shade.jpg`.
6. **Give the Elder Canopy tension early, and make falls fast.**
   - The Canopy is 49 s of mostly safe boardwalk at 100% light until the last stretch. A fall to the floor means 8.4 s of helpless drain (B9), and the floor renders as a white void instead of gloom (B10).
   - **[Level Designer]** Shorten the bridges about 30%, and add 2–3 moving shade gaps on the east run that the player must time.
   - **[Coder]** A fall to the floor should mean a 1.5 s gloom fade and then rekindle.
   - **[Art]** Make the floor dark gloom with a faint glow.
   - **[Sound]** Add a low-pass "engulfed" sting on a fall.
   - Shot: `A4_canopy_white_floor.jpg`.
7. **Make near-death tense but readable.**
   - At low light, the smoke column covers Foto and the escape route at the centre of the screen. The camera sits on his tail at the Temple entrance.
   - **[Art]** Move the smoke to a screen-edge vignette, and dim Foto while keeping his rim light.
   - **[Sound]** Add a heartbeat or flicker that speeds up below 30%, plus a relief chime on reaching light.
   - **[Coder]** Use a slightly higher, pulled-back camera in mazes.
   - Shot: `A2_…`.
8. **Amplify the delights that already work.** Both judges loved these moments:
   - walking the Prism sunbeam through the black cavern;
   - sprinting across the Temple louvre light-stripes;
   - the Vale twilight with lamp pools and fireflies;
   - the Canopy's cyan trunk spirals;
   - the first time-lapse at the Tutorial lamp, when the east path goes dark and the west lights up.

   Make these the signature beats: **[Sound]** a harmonic chime when the beam ignites; **[Art]** refracted caustics; **[Level Designer]** one more louvre sprint section in the Temple.
9. **Clean up the UI clutter.**
   - Bottom hints collide with the footer at common sizes, and "Press E" appears three times at a lamp.
   - The Levels menu is clipped at 960×540 (B11), and the permanent music slider and graphics label sit on the play screen.
   - **[Coder]** Stack the hint above the footer, show one prompt, scale or scroll the menu, and move music and graphics into a pause panel.
   - Shots: `A5_levels_menu_clipped.jpg`, `A7_tiny_viewport_overlap.jpg`.
10. **Smooth the difficulty curve.**
    - Shade drain goes 12 → 8 → 10 → 22 per second across the mazes.
    - The Canopy (lowest light 42 on the ideal route) is harder than Prism Hollow, which only gets tight in the goal chamber.
    - **[Level Designer]** Lower the Isles' drain to 14–16/s or add a checkpoint lamp. Consider making Prism Hollow Level 1.

---

## Bugs

### B1 — MAJOR — All levels (mazes and the Vale): opening the Level menu during the death beat unpauses the game behind the menu

- **Steps:**
  1. In any maze, die (let the light run out or fall).
  2. Within 1.1 s (the death beat), press **L**.
  3. Wait 2 s, then hold **W**.
- **Expected:** the game stays paused while the Levels menu is open.
- **Actual:**
  - The death timer keeps running and `respawn()` sets `state = 'play'` while the menu is still open.
  - Foto respawns and moves with WASD behind the menu (moved 5.3 m in the test).
  - The clock runs and luminescence drains, so he can die again behind the menu.
  - Closing the menu with L then just hides it.
  - In the Vale it is the same: the 7 s auto-respawn fires behind the menu.
- **Likely fix:** `toggleLevelMenu()` pauses only when `state === 'play'`. It should also pause when the state is `dead`. Alternatively, `respawn()` could check whether `#levels` is open and go to `paused`.
- **Screenshots:** `shots/menu_while_dead.png` (HUD live behind the menu, "Foto rekindles at the entrance" hint), `shots/menu_while_dead_vale.png`

### B2 — MAJOR — The Drifting Isles (and Temple of the Sundial): Foto goes dark at the entrance while the player is still reading the intro card

- **Steps:**
  1. Start The Drifting Isles from Play, Next or Levels.
  2. Don't press anything while the 9 s intro card is shown.
- **Expected:** the player can read the intro safely. Either time and drain wait until the card is dismissed or the first input, or the entrance is lit.
- **Actual:**
  - **Isles:** the entrance is sunlit for about 3.8 s, then the HUD says DEEP SHADE (shade drain is 22/s). Foto dies at **6.5 s, with the card still on screen**. The ground under him doesn't look shaded in the high-quality render (pastel, evenly lit), so the death looks unfair.
  - **Temple:** starts in DEEP SHADE and is at **10%** luminescence by the time the card fades.
  - Prism Hollow drops to 73% during the card. First Light and Canopy are fine.
- **Screenshots:** `shots/idle_start_5s_L5.png` (DEEP SHADE, meter about 20%, card up), `shots/idle_start_death_L5.png`, `shots/idle_start_5s_L4.png`

### B3 — MINOR — Prism Hollow: crystal door collision and visuals are out of sync (invisible wall / walking through crystal)

- **Steps:**
  1. At midday, set the sun-eye to N and the prism to E so the door opens.
  2. Turn the prism away while Foto walks toward the door.
- **Expected:** collision follows the sliding crystal mesh.
- **Actual:**
  - `door.on()` switches the collision box the instant `doorOpen` changes, but the mesh takes about 1 s to slide.
  - Closing: one frame after the switch, collision is solid while the mesh is still 90% raised, so Foto stops short of an open-looking doorway (blocked at z 50.4, door at z 52.5).
  - Opening: collision drops while the crystal still covers the doorway (mesh only 10% raised).
- **Screenshot:** `shots/prism_door_invisible_wall.png`. Numbers are in `logs/flows2.log` (`doorSync`, `doorClose`) and `extra.mjs` output.

### B4 — MINOR — Sunlit Vale: pressing Space to dismiss the death screen also makes Foto jump on respawn

- **Steps:**
  1. Die in the Vale.
  2. Press Space on "Foto went dark".
- **Expected:** Foto rekindles standing on the ground.
- **Actual:** the keydown both calls `respawn()` and queues `jumpQueued`, so Foto respawns and jumps at once (y 0 → 1.02). Clearing `jumpQueued` in `respawn()` would fix it.
- **Screenshot:** n/a (state log in `logs/flows.log`, `valeSpaceRespawn`)

### B5 — MINOR (UX) — Sunlit Vale: E at a lamp before late afternoon does nothing and gives no feedback

- **Steps:** stand at the Market Square lamp at f = 0.3 and press E.
- **Expected:** a hint such as "Foto can rest here from late afternoon".
- **Actual:** nothing happens. The hint and prompt stay empty, and the title screen says "E at a lamp: ... rest until dawn". Mazes say "Press E: wait here", which makes it worse: the same key works everywhere else.
- **Screenshot:** n/a (`logs/flows.log`, `valeRestMorning`)

### B6 — MINOR — All mazes: the event line goes blank overnight (NEON #16, partly still reproduces)

- **Steps:** in the Temple, away from the lamp, set the time to dusk or night.
- **Expected:** the HUD still says when the next window opens.
- **Actual:** `#evLine` is empty from f 0.9 through night (`["Dusk",""], ["Night",""]`). It reappears only near a lamp or for 8 s after a respawn, and the clock just reads "Night". A player who misses a window in the open has no countdown to plan with.
- **Screenshot:** n/a (`logs/flows2.log`, `knownRecheck.sundialNight`)

### B7 — COSMETIC — HUD overlaps at small or portrait viewports

- **Steps:** resize to 320×240, or to 390×844 portrait.
- **Actual:**
  - At 320×240, the meter, status, music slider, sundial, level card title, hint and footer all sit on top of each other.
  - In portrait, the meter runs into the sundial, "Music 100%" collides with the clock text, and the "Music volume" hint overlaps the footer.
- **Screenshots:** `shots/resize_tiny.png`, `shots/resize_portrait.png`

### B8 — COSMETIC — Prism Hollow: the win moment reads as "DEEP SHADE"

- **Steps:** finish Prism Hollow.
- **Actual:** under the "Prism Hollow solved" panel, the HUD still shows ☾ DEEP SHADE and "The shade is drinking Foto's light...", with the meter about 45%. The Heart Prism chamber is lit only by a point light, not by the light model.
- **Screenshot:** `shots/replay_L3_end.png`

### B9 — MINOR (feel) — Elder Canopy: a fall to the forest floor means 8.4 s of helpless draining

- **Steps:** step off any canopy bridge to the floor (y 0).
- **Actual:** there is no kill plane and no way back up (sprint and jumps in every direction reach at most y 1.3). Foto just drains in deep shade until dark at 8.4 s, every time. The Isles, by contrast, respawn instantly on a fall.
- **Screenshot:** `shots/canopy_floor.png`


### B10 — MAJOR (visual) — Elder Canopy: the "gloom" forest floor renders as a flat white void (High graphics)
- **Steps:** start the Elder Canopy on High graphics and look down from any bridge.
- **Expected:** a dark, gloomy floor.
- **Actual:** the floor under the fern cards is flat white. It reads as a missing texture or a fog bug, and it contradicts the level's "gloom that drinks light" rule.
- **Found by:** Neon. Confirmed by me in `review/stills/L2_sun.png` and `L2_lamp.png`.
- **Screenshot:** `shots-annotated/A4_canopy_white_floor.jpg`

### B11 — MINOR — The Levels menu overflows at 960×540
- **Steps:** set a 960×540 window and press L.
- **Actual:** the "Mazes of Light" title is cut off at the top and Close is cut off at the bottom. A 1280×720 window fits.
- **Screenshot:** `shots-annotated/A5_levels_menu_clipped.jpg`

### B12 — COSMETIC — Temple of the Sundial: plain untextured brown 0.9 m blocks look like placeholders
- **Screenshot:** `shots-annotated/A8_temple_placeholder_block.jpg`

**Neon claims I checked and did not count as bugs:**
- "SUNLIGHT while dead", "LAMPLIGHT on the death overlay" and "0:00 solve time": my scripts forced these by calling `die()` or teleporting.
- "A stale Rootlamp / Sun Beacon hint after a level switch": it didn't reproduce with `stalehint.mjs`, because the new level's hint replaces it.

No blockers or soft-locks were found in live play.
The Prism Hollow exhaustive soft-lock audit (`audit.mjs 3`) did not finish. Its browser was killed when the box was replaced midway, and the rerun was stopped to free CPU for the captures. Its coverage comes from the replay, the door-timing tests and the crystal-combination sweep instead.

---

## Multimodal review details

**Method:**
- `capture.mjs` drove each maze's solver route with real physics and grabbed a frame every 6 game frames, giving 135–295 frames per maze. These became `review/clips/L*_route.webm` and 12-frame contact sheets in `review/stills/sheet_L*_route.jpg`.
- `states.mjs` captured key states on High graphics:
  - sun, dapple, shade and lamp in the Canopy, Temple and Isles;
  - near death;
  - the dark beat and the rekindle;
  - the Vale and Isles from day into night;
  - the Levels menu, the solved screen and the death overlay.
- Neon got one prompt per maze plus one for the cross-level states. Every prompt was read-only and focused on fun first (boredom, frustration, unclear goals, dead waiting, pacing, feeling clever, delight, the urge to keep playing), then readability and anything broken.
- Output is in `review/neon/review_1..6.md`.

**Neon's main verdicts** (Gemini Neon's words, trimmed):
- **Tutorial:** *"It feels like following GPS directions, not learning to read the sun."*
  - Problems: the intro and countdowns spoil the "aha"; 21 s of corridor autopilot; no payoff at the First Bloom.
  - Delight: the time-lapse shadow sweep at the lamp.
- **Elder Canopy:** *"a narrated walking tour, not a survival puzzle."*
  - Problems: 49 s of zero-stakes walking at 100% light; the puzzle is spoiled by the text; the 8.4 s helpless floor death.
  - Broken: the white void floor; lamp rings projecting into mid-air off platform edges.
- **Prism Hollow:** *"Solving feels accidental, not clever."*
  - Problems: blind 1-of-16 guessing with no shared sightline; 8–13 s idle waiting for the sun-eye with no lamp nearby; the rule dump.
  - Delight: *"Sprinting along a razor-sharp light beam splitting a pitch-black crystal cavern is genuinely magical."*
- **Temple:** *"it plays like traffic lights, not a clever sundial puzzle"* (63% waiting).
  - Other notes: the gnomon shadow is unreadable from the ground, and the lamp bloom washes Foto out.
  - Delight: the louvre light-stripes.
- **Drifting Isles:** death during the intro card; *"Spending 37 s of a 60 s run motionless across 7 waits feels like serving timers."*
  - Clouds and light-bridges are unreadable.
  - Delight: the night mood and the sky-bridge sprint.
- **States and UI:** the day-to-night mood shift is strong (Vale twilight is the best-looking moment in the game).
  - The near-death smoke blinds the player.
  - The solved screen and menus are cold and unmotivating, with no completion or mastery hooks.

**Where I agree or disagree with Neon:**
- I agree with all of the pacing findings. The numbers back them up: see the table above.
- On "deep shade looks sunlit" on the Isles, the two of us disagreed on one frame. In a first single-image check, Neon read `idle_start_5s_L5.png` as visibly shaded (purple-grey, overcast). I read it as evenly pastel-lit with no visible shadow edge under Foto.
- Either way, nothing on screen shows where the shade boundary is or which way to go, and that is the fun problem.

## Other findings

### What was run

| Run | Script | Result |
|---|---|---|
| Real-physics replay of the solver route (margin 25), all 5 mazes | `replay.mjs` | **5/5 solved, 0 deaths, no page errors.** Lowest luminescence: Tutorial 45, Canopy 25, Prism 47 (at the goal chamber), Temple 65, Isles 77. |
| Soft-lock audit (solver from every checkpoint × switch state × start time) | `audit.mjs` | First Light: 16 runs, 0 soft-locks. The Prism Hollow exhaustive pass did not finish (see Bugs). |
| Wall-climb / sequence-break attempts (sprint + jump + double jump into walls, 120 tries per maze) | `wallclimb.mjs` | Maze walls can't be climbed. The only ledges reached were the 0.9 m plinths in the Temple, which are harmless. |
| 80 random drops per maze from +12 m, then trying to walk out | `wallclimb.mjs` | 0 stuck in geometry, 0 below the floor. |
| Waiting (E) at every maze lamp through day, night and day | `flows2.mjs lampLoops` | Luminescence never dropped below 100. No deaths and no drift. Waiting stops automatically on every "opens/comes into the sun" event (4 per cycle). |
| 600-input key mash (WASD, Space, Shift, E, F, R, L, Esc, Q, M, Enter, plus random level-menu clicks) | `flows.mjs mash` | No exceptions, no NaN positions, no paused-without-menu states. |
| Spamming Q (quality) 20×, M (mute), and −/= past their limits | `flows.mjs qualityMute` | OK. Volume stays within 0–1 and the setting persists in localStorage. |
| Resizing to 390×844, 320×240, 1920×1080 and 2560×600 | `flows.mjs resize` | Works. HUD overlap problems at small sizes: see B7. |
| Restart mid-jump; switching level while waiting, mid-air, and during the death beat | `flows*.mjs` | Clean. Position, velocity, waiting state and clock all reset. |
| Intro card left up for 9 s at each maze entrance | `flows2.mjs idleCard`, `shots.mjs` | **Deaths:** see B2. |
| Onboarding: fresh localStorage, then Play | `flows2.mjs onboarding` | Play opens the Tutorial as intended. |
| High-quality screenshots along each solver route, plus the Vale at 4 times of day | `shots.mjs` | Used for the feel notes below. |

### Earlier review findings (NEON_REVIEW.md) rechecked on v6.1

- **Fixed:**
  - #1: startGame no longer overwrites the checkpoint. Dying before any lamp in the Tutorial or the Temple respawns at the entrance.
  - #2: Vale afternoon rest now lasts until dawn.
  - #3: Canopy Lantern respawns on the platform at y 7.4.
  - #8: Canopy waiting now stops only on "West bridges come into the sun".
  - #10: Solved → Levels → Close brings the solved screen back.
  - #17: playTime keeps running through a death with no checkpoint (shows 0:10 after 10 s).
  - #19: window blur clears held keys.
- **Partly still reproduces:** #16. The sundial countdown and event line are blank all night unless Foto is near a lamp or has just respawned (see B6).


### Earlier fun/feel notes (first pass, before the fun-first restructure)

1. **Keep the first seconds of every level safe.**
   - Freeze the clock and drain while the intro card is up, then start on the first input. Show "press any key" on the card.
   - Or move the Isles and Temple entrances into a guaranteed-sun or lamp pool.
   - Dying before you've moved (B2) is the worst first impression in the game right now.
2. **Make deep shade vs. dapple readable on screen, not only in the HUD.**
   - On the Isles, the pastel lighting makes deep shade look sunlit (`idle_start_5s_L5.png`).
   - Ideas: a light-class ring decal under Foto (gold, green or violet), a stronger desaturation or vignette ramp the moment he enters deep shade, and visible cloud-shadow edges on the isles.
   - The shade-creep violet dots are good; extend them to cloud shadows.
3. **Prism Hollow: show the beam before you commit, and give the puzzle more than one answer.**
   - Only 1 of 16 eye/prism combinations ever opens the door (eye N + prism E, for 39% of the day). The puzzle comes down to cycling F until it works.
   - Ideas:
     - Draw a faint ghost line of the beam path when standing at a crystal ("F: turn → beam would go ...").
     - Animate the beam sweeping as a crystal turns.
     - Add a second prism or lock, so "one beam cannot do everything" becomes a real choice between lighting the route and holding the door.
   - Light the Heart Prism chamber so arriving feels like stepping into the sun (B8).
4. **Make falls quick and fair everywhere.**
   - Give the Canopy floor a short "fell into the gloom" respawn after 1–2 s, or a glowing climbable trunk back up near each bridge. The 8 s of helpless drain (B9) adds nothing.
   - Show the death cause in mazes too ("fell", "shade", "night"), since the overlay text is Vale-only.
5. **More juice at the key moments.** Levers, gates, doors and bridges opening, plus the goal, deserve:
   - a short camera nudge toward the thing that changed, with a slow-down;
   - a Foto celebration animation and a bigger bloom pulse at the goal;
   - a rising chime arpeggio as luminescence refills at a lamp.
   - Right now the main feedback is a hint line and a single chime.
6. **Waiting at a lamp:** let "hold E" fast-forward straight to the next marked window on the sundial, with a time-lapse sweep of the shadows. At the moment it stops 4 times a cycle and you have to press E again, which feels choppy at 12× speed. Show a ⏩ badge on the sundial while waiting.
7. **Tutorial guidance after the card fades.** Once the 9 s card is gone, the HUD is empty: no objective, event line or prompt (`onboard_10s.png`). A soft objective line ("Follow the east path to the lamp") or a few glowing footprints would help new players. Teach the dapple/shade drain on purpose with a short shaded stretch.
8. **Vale rest consistency:** let E at a lamp always do something. In the Vale, use "wait" (12×) like the mazes, and use "rest until dawn" only after late afternoon (B5).
9. **Difficulty curve:**
   - Shade drain jumps from 12/s (Canopy) to 8 (Prism), 10 (Temple) and 22 (Isles). The Isles' 22/s with cloud shadows is a steep wall after Temple.
   - Consider 14–16/s on the Isles, or give its first bridge segment a lamp checkpoint.
   - Canopy's lowest luminescence on the intended route was 25, the tightest of all mazes, yet it is labelled Level 1. Consider swapping its order with Prism Hollow (Prism's lowest was 47, and only in the goal chamber).
10. **Camera:** in tight maze corridors (Prism, Temple) the default 7 m camera often hides Foto behind walls or shows only his back in darkness, and he reads as a dark blob in deep shade (`hq_L3_*`, `idle_start_5s_L5.png`). A small pull-in plus a slight top-down tilt in mazes, and a brighter rim light on Foto when his meter is low, would help both readability and mood.
