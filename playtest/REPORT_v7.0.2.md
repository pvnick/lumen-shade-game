# Level 1 retest — v7.0.2 · c420fff

_This short results note was written by the playtest bot from measured captures. Neon (`gemini-4-neon-high`) was requested for the draft but returned 429 Individual quota reached (resets in ~137 h, about 2:00 PM ET Dec 8). **Not Neon-reviewed.** Paths are relative to `playtest/v702/`._

Live retest of `v7.0.2 · c420fff` (main `e1f3c47`, Worker `193744a6`) on https://lumen-shade-game.pvnick.workers.dev (Dec 2, 2026, 8:29–8:39 AM ET). **All six claimed L1 fixes pass**, AudioContext is still 0 before Play, and there were no audio/console errors in the sessions. Traversal S4, soft-locks 0/5, all four mobile profiles, and desktop/mobile collision routes all PASS. The west-lane finale freebie is unchanged (known open, not refiled). New L1 audio (`first-light` music and ambience, death/rekindle, grass footsteps, and a regular drain tick) was recorded objectively; peak −8.0 dBFS with 0 clipped samples. A human ear still needs to judge mix, the drain telegraph, and the lamp-settle + rekindle overlap.

## Pass / fail summary

| Check | Result | Evidence |
| --- | --- | --- |
| **1.** L1 death shows “Foto went dark” at ~0.6 s; Space, Enter, and tap Rekindle work; auto-rekindle at 3.5 s | **PASS** (game time) | `?fast` + `__game.step(1/60)`: panel visible at **0.6 s** (`#dead` `display:flex`, `#respawnBtn` Rekindle). Auto-rekindle at **3.517 s** after death (2.917 s after the panel). Space, Enter, and a click on Rekindle all respawn in 0–0.017 s once the panel is up. A natural umbral death shows the panel at **0.583 s** with umbral copy. Headless realtime wall-clock is longer (~7 s to the panel) because of low SwiftShader FPS; game time is the right clock. `logs/death702.json`, `shots-annotated/L1_death_panel.jpg`, `shots-annotated/L1_death_panel_portrait.jpg`. |
| **2.** L1 respawn hint does not mention levers | **PASS** | After auto-rekindle and after Space/Enter: `Foto rekindles at the Dawn Shrine (the sun stays as it was). Press E to wait for the next window.` No “lever(s)” in the panel, hint, or prompt (`logs/death702.json`). |
| **3.** Portrait `#lvlToast` at 216 px, below Restart/Gfx/Menu; goal pill at 252 px; overlaps in portrait and landscape | **PASS** | CSS `top` is `216px` (toast) and `252px` (goal) on Pixel 7 and iPhone 14 portrait. Forced layout: toast below the buttons and above the goal, overlaps `[]`. Official `mobile7` `hudOverlaps` is `[]` on all four devices, including `L1_start` with the toast visible. Landscape toast (`top` 58 px) is clear of Restart; Music and `#ver` stay stacked with no overlap. `shots-annotated/L1_portrait_toast_foto.jpg`, `shots-annotated/L1_landscape_toast_clear.jpg`. |
| **4.** Start cottage stands on a grassy knoll and does not float | **PASS visually** | Looking west from the Dawn Shrine, the cottage sits on a raised grassy knoll with a dirt side (`shots-annotated/L1_cottage_on_knoll.jpg`). New mesh `L1_CottageKnoll`. Collision route PASS (0 deaths). Off-route bake artifacts only, not player-reachable (`reached` 0/4): 2 clip rows under the knoll cylinder at y≈−12 (`dv` 0.30 / 0.75, `insideConfirmed` 0/2) and 51 extra hole-drops on the knoll (total hole-drop 336 vs 285). The old 0.22 m `UmbralBand_Slab` clip is still gone. |
| **5.** Foto at the Dawn Shrine lamp in portrait reads as a shape, not a white bloom | **PASS** | Official Pixel 7 / iPhone 14 portrait start shots show a readable fox (ears, tail, body) rather than a featureless white bloom (`shots-annotated/L1_portrait_foto_shape.jpg`, `shots-annotated/L1_portrait_toast_foto.jpg`). Lamp glow is still there; the silhouette is clear. Camera is still 7.41 m (want 7.0) on all viewports. |
| **6.** Stamp says v7.0.2 on the title, levels, and HUD | **PASS** | `#ver` / `#verStart` / `#verLevels` / `#verDone` and the in-game HUD all read `v7.0.2 · c420fff` (`shots-annotated/L1_title_stamp.jpg`, `shots-annotated/L1_levels_stamp.jpg`). |
| **AudioContext before Play** | **PASS** | Count 0 on the idle title; 1 `running` after Play. No autoplay warnings or pageerrors (`logs/retest702.json`, `logs/audio702.log`). |
| **L1 audio (objective)** | **Recorded, no errors / no clipping** | See the audio section below. `audio/mix.wav`, `audio/audio_log.json`, `shots-annotated/L1_audio_timeline.jpg`. |

## Audio results

A ~65 s destination-bus recording was taken in realtime after Play, covering shrine linger, a walk, lamp rest, an umbral death, Rekindle, a mid-corridor walk, and mute/unmute.

**What fired**
- Looped beds at Play: `audio/music/first-light.mp3` (57.75 s), `audio/ambience/first-light.mp3` (20.6 s), plus `audio/shade.mp3` and `audio/night.mp3` (gains at the snapshot: day 0.864, shade 0, night 0, ambience 0.249, master 0.36).
- One-shots: `audio/sfx/footstep-grass.mp3` (6 starts, rate 0.9–1.06, no sub-150 ms doubles), `audio/sfx/death.mp3` once at meter 0, `audio/sfx/rekindle.mp3` once on respawn.
- Unlabelled 1.63 s one-shots at lamp rest and again stacked with `rekindle.mp3` at respawn — very likely `audio/v7/lamp-settle.mp3` (fetched; the decode-URL hook missed some v7 files).
- A 2.00 s unlabelled buffer ticks about every 0.8 s (tightening to ~0.4 s below 10% meter) throughout the umbral drain; `audio/v7/sfx/umbral-drink.mp3` was fetched and is the likely source.
- Three 2 s loops start in the same instant the AudioContext is created (at Play).

**Levels:** peak **−8.0 dBFS**, **0 clipped samples**. RMS p50 −34.5, p95 −21.5, max −18.2 dBFS. Mute (`M`) drops the mix to about −87 dBFS (silence 60.36–62.21). A 2.60 s silence at the start is the title / pre-Play gap. `music.ambience` / `dayTrack` `failed: []`. No console audio errors.

**Needs a human ear [Sound]**
- Quality of the new `first-light` music and ambience against the shade/night beds.
- Whether the ~0.8 s drain ticks read as a useful danger telegraph.
- The lamp-settle + rekindle overlap at respawn.
- Footstep cadence at a real 60 fps (this capture walked slowly under SwiftShader).
- Overall loudness (peak −8 dB is conservative).

## Traversal, mobile, collision

- `traverse701.mjs`: S4 guided run PASS, `minMeter=90.35`, `endF=0.967`, 0 deaths. S6 soft-locks **0/5**. Jump and Use are still not required on L1.
- Mobile L1 (Pixel 7 and iPhone 14, portrait and landscape, touch): all four PASS, 0 deaths, `minMeter=79.65`, `errs []`, `hudOverlaps []`.
- Collision desktop and mobile: route PASS, 0 deaths, minMeter 72.7 / 73.15, pen=0, step-pop=0, jit=0, walk-into 0/17. See the off-route knoll notes under claim 4.

## Still open / residual

- **West-lane finale freebie** (known open, not refiled): S7 `bloomWest` shade fraction is still **0.002** vs `bloomEast` 0.088.
- **Title-load early-click lag** (known open, not refiled): not retested in depth this pass.
- **Off-route `L1_CottageKnoll` void clips [Coder]:** 2 unconfirmed clip rows and 51 knoll hole-drops sit in the void under the new knoll (y≈−12, `reached` 0/4). Not a floating-cottage regression and not on the walk path.
- **L1 audio mix and telegraph [Sound]:** need a human listen, as listed above.

## Evidence

Paths relative to `playtest/v702/`:

- **Logs:** `logs/retest702.json`, `logs/death702.json`, `logs/traverse701.json`, `logs/audio702.log`
- **Mobile:** `mobile/*.json`
- **Collision:** `collision/c7_L1.json`, `collision/c7_L1_mobile.json`
- **Audio:** `audio/mix.wav`, `audio/audio_log.json`, `shots-annotated/L1_audio_timeline.jpg`
- **Annotated shots:** `shots-annotated/L1_title_stamp.jpg`, `L1_levels_stamp.jpg`, `L1_death_panel.jpg`, `L1_death_panel_portrait.jpg`, `L1_portrait_toast_foto.jpg`, `L1_landscape_toast_clear.jpg`, `L1_cottage_on_knoll.jpg`, `L1_portrait_foto_shape.jpg`
