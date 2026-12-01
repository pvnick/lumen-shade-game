# Lumen v6: Foto and the moving sun, with Mazes of Light

Play: open `lumen-standalone.html` directly (a single self-contained file that runs offline), or serve this folder (`python3 -m http.server`) and open `index.html`.

Debug URL params: `?t=0.5` sets the start time of day (0 = sunrise, 1 = sunset, >1 = night). `?autoplay` skips the start screen.

URL params: `?q=low|high` sets graphics quality (Q toggles in game).

Live: https://lumen-shade-game.pvnick.workers.dev (Cloudflare Worker `lumen-shade-game` on Paul's account)
Redeploy: run /workspace/shade-game-deploy/build.sh, then call the Cloudflare MCP `execute` tool with code "$file:/workspace/shade-game-deploy/deploy-code.js".
Tests: /workspace/shade-game-tests/ (puppeteer-core + headless Chrome/SwiftShader; run from /tmp/tnpm or any dir with puppeteer-core installed).
v1 backup: /workspace/shade-game-v1-backup/

## Music (v3)
- `audio/day.mp3` (day exploration theme, 1:56 loop), `audio/night.mp3` (night/dusk theme, 1:54 loop), `audio/shade.mp3` (deep-shade ambience, 1:20 loop).
  Day and night themes were generated with ElevenLabs Music (eleven_music_v2); the shade layer is derived from the night theme (pitched down an octave, filtered, echoed).
  Originals and loop WAVs: /workspace/shade-game-audio/.
- `audio.js`: Web Audio mixer. Starts on the Play click; day/night crossfade follows the sun (sky.dayAmt); the shade layer fades in with shade depth and drain; music ducks in deep shade and on death.
- Controls: **M** mute/unmute, **-** / **=** volume, and the note button + slider under the status (top left). Volume and mute are saved in localStorage (`lumenMusicVol`, `lumenMusicMuted`).
- Standalone `lumen-standalone.html` embeds the audio as data URIs (about 5 MB). The live Worker serves `/audio/*.mp3` through service bindings to three audio Workers (`lumen-audio-day`, `lumen-audio-night`, `lumen-audio-shade`), so every Worker stays under the free-plan 3 MB limit.

## v4: Blender-made Foto + shade music fix (2026-11-30)
- **Foto model**: `assets/foto.glb` (1.38 MB, 12.3k tris, 41 bones, 9 clips), built from `/workspace/foto-model/` (Blender 4.2 scripts). It's loaded asynchronously by `foto.js` (`loadFoto(window.LUMEN_FOTO || 'assets/foto.glb', {scale:1.15, glow:0.5})`). The old primitive Foto stays in the scene as a fallback until the model loads, and if it fails to load.
  - Clips: dead → death (plays once, and the "dead" overlay waits 1.7 s so the clip finishes); resting → rest; climbing → climb; airborne → jump (when vel.y > 0.5; restarts on double jump) or fall; on the ground, speed picks idle, walk, run or sprint, with timeScale following speed.
  - `setLuminescence(meter/100, flicker)` dims the body, rim and markings toward ash grey. The halo sprite and point light keep their v3 curves. The halo is scaled ×0.55 when the model is loaded, and a shader patch (`selfLight` 0.12) stops the point light from blowing out Foto's own fur.
  - Embers and shade smoke emit from the `fx_core` bone. A smoke puff comes out of the core at the end of the death clip.
- **Shade music**: `audio.js` now routes day and night through a bus gain and then a low-pass filter. In deep shade the bus ducks to 0.35 and the low-pass sweeps 18 kHz → 650 Hz. The shade layer is louder (up to about 0.85–1.1), and a synthesized low drone fades in. `main.js` feeds the audio a faster-smoothed shade value (`audioShade`), so the change happens in about 1 s and recovers in about 1 s in sun. To test it: `node /workspace/shade-game-tests/v4audio.mjs [url]`.
- **Hosting**: `/assets/foto.glb` is served by the Worker `lumen-asset-foto` (base64 inside the Worker, about 1.84 MB upload) through the service binding `ASSET_FOTO` on `lumen-shade-game`. The standalone HTML embeds it as `window.LUMEN_FOTO` (data URI).
- **Deploy**: `bash /workspace/shade-game-deploy/build.sh`, then Cloudflare MCP `execute` with `$file:/workspace/shade-game-deploy/deploy-asset-foto.js`, then `$file:.../deploy-code.js`. The audio Workers are unchanged, so only redeploy them (`deploy-audio-*.js`) when the mp3s change.
- **Backup of v3**: `/workspace/shade-game-v3-backup-20261130-1755/` (the `_deploy/` folder inside it holds the v3 deploy payloads, so you can roll back by running `execute` on `_deploy/deploy-code.js`).

## v5: Mazes of Light (2026-11-30)
Four puzzle mazes played in order after (or instead of) the original Vale. Each is its own world (`levels.js`), built lazily into a scene group at x = 1000·i, with its own colliders, light occluders, lamps, rules (drain rates), day length (160 s day) and sky/fog theme.
- **Level select**: Levels button on the start screen, or **L** / **Esc** in game. Solved levels get a check mark (localStorage `lumenSolved`). Each level opens with a name/intro card (any key or 9 s hides it) and ends with a "solved" card and a Next button.
- **Controls added**: **F** use (levers, crystals), **E** at a lamp: wait while the sun moves (time ×12; any move cancels), **R** restart the maze, **L** level menu. Touch: a "use" button.
- **Sundial HUD** (top right): the sun's arc, and per-level hour marks (e.g. W/N/E gate hours).
- **Levels**: 1 The Elder Canopy, 2 Prism Hollow, 3 Temple of the Sundial, 4 The Drifting Isles. Logic state is a pure function of (time, switches) via `def.apply`, so the solver can replay any moment.
- **Solver** (`solver.js`): earliest-arrival search over (node, switch state, time) on each level's nav graph, using the game's own sun-exposure rays, lamps, drain/refill rates, gates and beams, at walking speed (5.6 m/s). Options: `margin` (never let light fall below N), `wait:false` (rush, no waiting), `act:false` (no levers/crystals), `ban` (forbid nodes). `__game.solve(i, opts)` and `__game.naive(i)` in the browser console.
- **Tests** (`/workspace/shade-game-tests/`): `lv.mjs <level> solve,shot` (solver + naive checks), `replay.mjs <level>` (drives Foto through the solver's plan with the real controls and physics), `probe.mjs` (exposure tables), `shots5.mjs [url] [dir]` (one screenshot per level), `ui5.mjs` (start screen + level menu).
- **Backup of v4**: `/workspace/shade-game-v4-backup-20261130-2015/` (`_deploy/deploy-code.js` rolls back the live Worker).

## v6: danger telegraphs, fast respawn, tutorial (2026-11-30)

- New level LT "First Light" (tutorial, first in the menu). LEVELS = [vale, LT, L1..L4]. Solved state is keyed by level id (localStorage lumenSolved2).
- `sfx.js`: synthesized cues on the music AudioContext (use, chime, open, warn, tick, creep, rekindle, land, die).
- `main.js` updateTelegraphs():
  - live `W.warns` (bridge, gate and door flicker), timed `events` (countdown line #evLine, ticks, auto-stop of waiting);
  - shade-creep sampling (64 ring points, t+2.5 s lookahead) drawn as violet points.
- Maze death: auto-respawn after 1.1 s at the last lamp (checkpoint), keeping time and switches. With no checkpoint, the maze restarts.
- Budgets: Elder rules shade 12 / dapple 2.5. Prism entry-hall moss (dapple 0.45) plus a shade drain of 8.
- Tests: tests/v6tele.mjs, tests/shots6.mjs, tests/v6-solver-results.txt.
