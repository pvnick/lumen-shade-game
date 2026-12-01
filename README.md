# Lumen: a shade game

A 3D browser game built with three.js. Foto, a small glowing creature, has to cross a village and a forest of giant trees while staying in the sunlight. Deep shade drains his luminescence, and the sun moves across the sky so the shade shifts. Lamps give perpetual light to wait out the night. Since v5 there are also four puzzle mazes ("Mazes of Light") where the sun's movement opens some paths and closes others.

Live: https://lumen-shade-game.pvnick.workers.dev

- `game/`: the game (`index.html`, `main.js`, `audio.js`, `foto.js`, vendored three.js r170, music, Foto model)
- `foto-model/`: Blender 4.2 headless scripts that model, texture, rig and animate Foto and export `foto.glb`
- `deploy/`: build script for the Cloudflare Workers deploy
- `tests/`: headless Chrome test and screenshot scripts

Run locally: `cd game && python3 -m http.server` and open http://localhost:8000.

## Mazes of Light (v5)

Pick a maze from **Levels** on the start screen, or press **L** in game. Each maze has a 160-second day, its own terrain and its own drain rates. A sundial HUD (top right) shows the sun, plus marks for the hours that matter in that maze.

1. **The Elder Canopy**: rope bridges between giant trees above a fern gloom that drains light fast. A wall of colossal Elder trees down the middle throws its shadow west in the morning and east in the afternoon. The Heartwood's drawbridge only lowers from a far root-bell lever. *Solution:* take the sunny east bridges in the morning to pull the lever on the north-east tree, then return and wait at the Rootlamp. Once the shadow swings east (about 0.55 of the day), take the now-sunlit west bridges and the lowered drawbridge to the Heartbloom.
2. **Prism Hollow**: a crystal cavern lit only by skylight wells. The sun-eye crystal catches sunlight only when the sun is high (about 0.35 to 0.65 of the day). Turnable prisms bend its beam, a beam is light you can walk in, and the beam must hold on the sun-lock to keep the crystal door open. *Solution:* turn the sun-eye north toward the prism and the prism east onto the sun-lock, then wait for midday. While the beam holds the door open, cross the dark west tunnel, refill in the skylight-well patch (lit about 0.45 to 0.55), and go through the door to the Heart Prism.
3. **Temple of the Sundial**: an open-air temple around a great gnomon. The west, north and east sun-gates open only while the gnomon's shadow lies on their hour stone (about 0.31, 0.50 and 0.70) and close again after. The court's slanted louvres admit only the morning sun, and the north gate also needs the dawn lever in the dark West Keep. *Solution:* go through the west gate at its hour, pull the dawn lever, and get back out before the gate closes. Wait in the sunny court until noon, pass the north gate, wait at the Noon Shrine lamp, then take the east gate at its hour to the Sun Altar.
4. **The Drifting Isles**: floating islands above a cloud sea, where falling is death. A light-bridge is solid only while its sun-anchor crystal is lit. Drifting clouds keep blotting out the first anchor, and the Shadow Fin hides the second anchor from the eastern sun. The direct west route runs under a storm bank that no light budget can survive, and the east route starts with a one-way drop. *Solution:* wait at the Skyhearth until a cloud clears the first anchor, cross, and wait on the sunny middle isle. Drop east once the low isle is out of the Fin's shadow (about 0.35 or later), wait until the second anchor lights (about 0.48), then cross and climb the ramp to the Zenith Bloom.

**Controls added:** **F** use (levers, crystals), **E** at a lamp to wait while the sun moves (time ×12; moving cancels), **R** restart the maze, **L**/**Esc** level menu, plus a touch "use" button. Existing controls: WASD/arrows move, Space jump, Shift sprint, W into vines climb, Q graphics quality, M/-/= music.

**Solver:** `game/solver.js` checks that each maze can be solved, using the game's own sun-exposure rays, lamps, drain rates, gates and beams at walking speed (`__game.solve(level, opts)` in the console). `tests/lv.mjs` runs the solver and naive-route checks. `tests/replay.mjs` drives Foto through the solver's plan with the real controls and physics.

## v6: danger telegraphs, fast respawn, tutorial

- **Tutorial: First Light** comes first in the level menu, before the Elder Canopy. It has one path that's sunny at dawn and falls into shade later, and a lamp (the Dawn Shrine). It teaches you to wait with **E** at the lamp until the sun opens the west path, with gentle on-screen hints and no levers.
- **Telegraphs:**
  - Light-bridges flicker orange and play a warning about 2.3 s before a cloud or the sun's angle takes their anchor dark.
  - Gates flicker and warn about 3 s before they close.
  - Ground that will fall into shade within about 2.5 s shimmers violet. When it's under Foto, his glow dims, the music dips and a soft cue plays.
  - The sundial HUD pulses the next hour mark and shows a line like "North (noon) gate opens in 7.8 s", with ticks in the last 3 seconds. Waiting at a lamp stops by itself when the awaited event happens.
- **Fast, fair failure:** in mazes Foto respawns about 1.1 s after going dark, at the last lamp he touched. Time of day and switches are kept. With no lamp touched, the maze restarts. Space-to-respawn remains in the Vale.
- **Light budget:** Elder Canopy drains a little less (shade 12, dapple 2.5). Prism Hollow's entry hall has glowing moss (dapple light). The safe routes now keep 37–77% light (see `tests/v6-solver-results.txt`).
- **Juice:** synthesized sounds (`game/sfx.js`) for using levers and crystals (with sparks), beam hits, gates and bridges opening, landings (with a squash) and respawn.

## v6.1: no soft-locks, day cycles, dreamy textures

- **A mistake never forces a restart.**
  - Every maze cycles day, night and the next dawn, and every timed window comes back each day.
  - Night drains like deep shade, so lamps are the only shelter. **E** at any lamp fast-forwards as long as needed, through the night too. It stops by itself when the window opens.
  - When Foto goes dark he rekindles in about 1 s at the last lamp he touched (or at the entrance), with levers, crystals and the clock kept.
  - If the entrance can't make it from the current hour, time moves on to the next dawn instead of rewinding.
  - The sundial shows "Next: … in N s · press E to wait" at lamps and after a respawn.
- **Soft-lock audit:** `tests/audit.mjs` runs the solver from every checkpoint (entrance plus every lamp), every lever/crystal state and times spread over the whole day+night cycle. The goal must stay reachable within two more cycles; results are in `tests/v6.1-audit.txt`. `tests/missed.mjs` misses a window on purpose, goes dark, then re-plans and finishes with real physics.
- **Dreamy look:**
  - Seamless painterly tiles and a pastel sky panorama generated with Gemini 4 Neon (Google Antigravity CLI), embedded as WebP in `game/dreamtex.js`, with runtime normal maps.
  - Drifting painterly clouds with pastel dawn/dusk, stars and aurora at night, plus lavender haze and pastel pollen.
  - Swaying meadow tufts with glowing flower heads. Low quality mode uses half the density.
  - Per-level grounds: mossy soil, crystal, temple tiles, cloud rock, and a flagstone tutorial path.
- **Code-review fixes (Neon review of 129fa0a):**
  - Mazes no longer start with `lamps[0]` as the checkpoint.
  - An afternoon rest in the Vale now lasts until dawn.
  - The Canopy Lantern respawns Foto on its platform.
  - Prism Hollow: sunbeams beat the entry-hall moss, and the duplicate wall occluders are gone.
  - Temple: gate occluders sink with the gates, and the sundial ring now sits on the north side.
  - Pointer lock is kept on maze deaths, and events carry explicit `go` flags.
  - Closing the level menu from the solved screen brings that screen back.
  - Hints time out by real time, held keys clear on blur, and every level's `def.reset()` is complete.
  - Foto rebuild: the right ear's loft frame is fixed, eyelids are no longer re-bound to the eye bones, and the normal map is lossless WebP instead of JPEG.
  - The tests assert and exit non-zero on failure (`tests/flows.mjs` covers the UI flows).
  - SFX have their own bus, so muting the music keeps the cues. Shade audio clears on a level win, and one noise buffer is reused.
