# Lumen v4: Foto and the moving sun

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
