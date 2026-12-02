# L1 retest facts — live v7.0.2 · c420fff (main e1f3c47, Worker 193744a6)
Site: https://lumen-shade-game.pvnick.workers.dev
When: Dec 2, 2026, 8:29–8:39 AM America/New_York (ET)
Write a SHORT report draft for REPORT_v7.0.2.md. Do not invent measurements or paths. Do not refile known-open items (west-lane finale freebie, title-load early-click lag) as new bugs — you may note they are still present. Paths relative to playtest/v702/.

## Stamp (claim 6)
**PASS.** Title `#ver` / `#verStart` / `#verLevels` / `#verDone` all read `v7.0.2 · c420fff`. Levels menu stamp is the same (under Close). In-game HUD `#ver` is the same on desktop and all four phone viewports. Shots: `shots-annotated/L1_title_stamp.jpg`, `shots-annotated/L1_levels_stamp.jpg`, `mobile/pixel7-portrait_L1_start.png`.

## Claimed fixes

### 1. L1 death shows 'Foto went dark' at ~0.6 s; Space, Enter, tap Rekindle work; auto-rekindle at 3.5 s
**PASS** (measured in game time with `?fast` + `__game.step(1/60)`). `G.die()`: panel becomes visible at exactly **0.6 s** (`#dead` display:flex, text "Foto went dark The shade drank the last of his light. Foto will rekindle at the Dawn Shrine. Rekindle", button `#respawnBtn`). Auto-rekindle at **3.517 s** after death (2.917 s after the panel). Space, Enter, and a click on Rekindle all respawn on the next step (0–0.017 s after the input) once the panel is shown. A natural umbral-wall death (teleport to z=76) shows the panel at **0.583 s** after death with umbral copy, and auto-rekindles 2.917 s after the panel. Wall-clock times in a SwiftShader realtime session are longer (panel ~7 s) because of low headless FPS — game-time is the right clock. Shots: `shots-annotated/L1_death_panel.jpg`, `shots-annotated/L1_death_panel_portrait.jpg`, `logs/death702.json`.

### 2. L1 respawn hint does not mention levers
**PASS.** After auto-rekindle and after Space/Enter: `Foto rekindles at the Dawn Shrine (the sun stays as it was). Press E to wait for the next window.` No "lever(s)" in the death panel, hint, or prompt (`logs/death702.json`).

### 3. Portrait #lvlToast at 216 px, below Restart/Gfx/Menu; goal pill at 252 px; check overlaps p+l
**PASS.** CSS `top` is `216px` (toast) and `252px` (goal) on Pixel 7 and iPhone 14 portrait. Forced-visible layout: toast rect y=216 (Pixel 7 / iPhone), goal y=252, overlaps `[]` (toast sits below the buttons and above the goal, no contact). Official `mobile7` `hudOverlaps` is `[]` on all four devices (portrait and landscape), including at `L1_start` while the toast is visible. Landscape toast CSS `top` is `58px`, Restart is at y≈10, and official start shots show the toast mid-screen clear of Restart; Music and `#ver` remain stacked with no overlap. When toast and goal are both force-shown in landscape they share the same mid band (`lvlToast~goalCallout`), but the official start flow shows the toast with the goal callout not visible at the same time, and `mobile7` recorded no live overlap. Shots: `shots-annotated/L1_portrait_toast_foto.jpg`, `shots-annotated/L1_landscape_toast_clear.jpg`.

### 4. Start cottage stands on a grassy knoll and does not float
**PASS visually.** From the Dawn Shrine, looking west, the cottage sits on a raised grassy knoll with a dirt side (`shots-annotated/L1_cottage_on_knoll.jpg`). The mesh is named `L1_CottageKnoll` (new vs 74c60f4). Collision route still PASS (0 deaths). New sweep artifacts are off-route and not player-reachable (`reached` 0/4): 2 clip rows under the knoll cylinder at y≈−12 (`dv` 0.30 and 0.75, `insideConfirmed` 0/2), and 51 extra hole-drops on `L1_CottageKnoll` plus the same off-route cottage-interior drops as before (total hole-drop 336 vs 285). The old 0.22 m `UmbralBand_Slab` clip is still gone (0 of those). Do not treat the under-knoll void clips as a floating-cottage regression.

### 5. Foto at the Dawn Shrine lamp in portrait reads as a shape, not a white bloom
**PASS.** Official Pixel 7 / iPhone 14 portrait start shots and the held start frame show a readable fox (ears, tail, body, pale blue-white) rather than a featureless white bloom (`shots-annotated/L1_portrait_foto_shape.jpg`, `shots-annotated/L1_portrait_toast_foto.jpg`). Lamp glow is still present but the silhouette is clear. Camera remains 7.41 m (want 7.0) on all viewports.

### 6. Stamp says v7.0.2 — see above, PASS.

## Audio / AudioContext
- AudioContext count **0 before Play**, 1 `running` after Play (title probe and the audio session). No AudioContext/autoplay console warnings; `errs []` in `mobile7` and the audio run.
- Recorded a ~65 s mixed bus (`audio/mix.wav`, `audio/audio_log.json`, `shots-annotated/L1_audio_timeline.jpg`) after hooking `AudioBufferSourceNode.start` and tapping the destination.
- **Triggered during the L1 session:** looping `audio/music/first-light.mp3` (57.75 s) and `audio/ambience/first-light.mp3` (20.6 s) at Play; looping `audio/shade.mp3` and `audio/night.mp3` also start then (gains at snapshot: day 0.864, shade 0, night 0, ambience 0.249, master 0.36). One-shots: `audio/sfx/footstep-grass.mp3` (6 starts, rate 0.9–1.06, no 150 ms doubles), `audio/sfx/death.mp3` once at meter 0, `audio/sfx/rekindle.mp3` once on respawn. Unlabelled 1.63 s one-shots fired at lamp rest and again stacked with `rekindle.mp3` at respawn (very likely `audio/v7/lamp-settle.mp3`, which was fetched; the decode-URL hook missed some v7 files). A 2.00 s procedural/unlabelled buffer ticks about every 0.8 s (tightening to ~0.4 s below 10% meter) throughout the umbral drain; `audio/v7/sfx/umbral-drink.mp3` was fetched and is the likely source. Three 2 s loops start in the same instant the AudioContext is created (at Play).
- **Fetched but not observed as named starts in this run:** `warn.mp3`, `tick.mp3`, `lamp-rest.mp3`, `open.mp3`, jump/land, and other world-specific v7 SFX (cloud-wind, etc.). `music.ambience` / `dayTrack` `failed: []`.
- **Levels:** peak **−8.0 dBFS**, **0 clipped samples**. RMS p50 −34.5, p95 −21.5, max −18.2 dBFS. Mute (`M`) drops the mix to about −87 dBFS for the 2 s mute window (silence 60.36–62.21). A 2.60 s silence at the start is the title / pre-Play gap. No pageerrors.
- **Needs a human ear:** musical quality of `first-light` music + ambience vs the shade/night beds; whether the ~0.8 s drain ticks (`umbral-drink`?) read as a useful danger telegraph; the lamp-settle + rekindle overlap at respawn; footstep cadence at a real 60 fps (this capture walked slowly under SwiftShader); overall loudness (peak −8 dB is conservative).

## Traversal, soft-locks, mobile, collision
- `traverse701.mjs`: S4 guided run PASS, `minMeter=90.35`, `endF=0.967`, 0 deaths. S6 soft-locks **0/5**. S5: jump/Use still not required; 0 levers. S2 naive W still dies at z=75.78 in the hedge umbral (taught to wait). Opening sprint skip still gone (spine sunlit, minMeter 100).
- West-lane freebie **still present** (S7 `bloomWest` shade fraction **0.002** vs `bloomEast` 0.088) — known open, do not refile.
- Mobile L1 all four profiles PASS, 0 deaths, `minMeter=79.65`, `errs []`, `hudOverlaps []`.
- Collision desktop and mobile: route PASS, 0 deaths, minMeter 72.7 / 73.15, pen=0, stepPop=0, jit=0, walkInto 0/17. See knoll notes under claim 4.

## Report structure required
Title: Level 1 retest — v7.0.2 · c420fff
Lead with a one-paragraph verdict. Then a pass/fail table for claims 1–6, AudioContext-before-Play, and a short audio summary row. Then "still open / residual" (west-lane known-open; off-route knoll void clips only if you mention them as non-blockers; anything that needs a human ear). Then evidence pointers. Keep it short. Tag residuals [Coder]/[Sound]/[Art] as appropriate. No Level Designer action unless you truly have a new design issue (do not refile the west-lane freebie).
