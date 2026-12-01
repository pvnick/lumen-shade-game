# Lumen v6.1 playtest report

- **Build:** live https://lumen-shade-game.pvnick.workers.dev (origin/main b405bee, plus b890b26, which only adds test results)
- **Date:** Mon Nov 30 2026, 11:04 PM – about midnight EST
- **Rig:** headless Chrome with puppeteer-core and SwiftShader WebGL, run in `?capture` fixed-step mode (1/30 s frames). Input came from two sources: real `keydown`/`keyup` events through the game's own handlers, and the `window.__game` hooks.
- **Scripts:** `scripts/`. Screenshots are in `shots/` and raw logs in `logs/`.

## What was run

| Run | Script | Result |
|---|---|---|
| Real-physics replay of the solver route (margin 25), all 5 mazes | `replay.mjs` | **5/5 solved, 0 deaths, no page errors.** Lowest luminescence: Tutorial 45, Canopy 25, Prism 47 (at the goal chamber), Temple 65, Isles 77. |
| Soft-lock audit (solver from every checkpoint × switch state × start time) | `audit.mjs` | First Light: 16 runs, 0 soft-locks. The Prism Hollow pass (`audit.mjs 3 12`, 16 switch states) was still running when this report was written; see `logs/audit_prism.log`. |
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

No blockers or soft-locks were found in live play.

---

## Fun / feel suggestions (prioritized)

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
