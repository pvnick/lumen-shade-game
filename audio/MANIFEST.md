# Lumen audio manifest

Updated: 2026-11-30 23:35 America/New_York.

Batch 1A (6 ambience loops) and 1B (14 SFX) are generated. ElevenLabs flow: [Lumen audio batch 1](https://elevenlabs.io/app/flows/jUQN1nf8ki05CFTZTCxQ) (`jUQN1nf8ki05CFTZTCxQ`), model `eleven_text_to_sound_v3`, one take each. Prompts are the Neon-drafted, reviewed text in `PLAN.md` §7.

**Credits:** `account_get_usage` still could not be read (missing `user_read`). Costs below are exactly as each run/generation result reported. **Total used this turn: 1,516 credits** (estimate for 20×1 was also 1,516). Remaining balance unknown. First attempt at `warn` and `level-solved` hit a free-plan per-minute limit and did not start (not charged); a retry after a wait succeeded.

Delivery: MP3, 48 kHz, 96 kbps. Ambience stereo, loudnorm ≈ −20 LUFS. SFX mono, peak-normalized to −3 dBFS (integrated LUFS is often unmeasurable on short transients). Suggested playback `gain` is unchanged from the mixer-math review.

## Shipped music (unchanged)

| File | Hook | Loop | Bytes | Duration | LUFS |
|---|---|---|---:|---:|---:|
| `audio/day.mp3` | `music.update` day gain | yes | 1,392,812 | 116.000 s | −17.6 |
| `audio/night.mp3` | `music.update` night gain | yes | 1,366,316 | 113.800 s | −20.1 |
| `audio/shade.mp3` (v3a) | `music.update` shade gain | yes | 560,516 | 80.000 s | −22.5 |

## Batch 1A — ambience (generated)

| File | World | Hook | Loop | Gain | Bytes | Duration | LUFS | TP | Credits |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| `ambience/vale.mp3` | `vale` | new ambience on music bus | yes | 0.35 | 248,012 | 20.600 s | -20.3 | -5.9 | 220 |
| `ambience/first-light.mp3` | `first-light` | new ambience on music bus | yes | 0.30 | 248,012 | 20.600 s | -20.6 | -7.4 | 220 |
| `ambience/elder-canopy.mp3` | `elder-canopy` | new ambience on music bus | yes | 0.38 | 271,916 | 22.600 s | -19.9 | -7.3 | 240 |
| `ambience/prism-hollow.mp3` | `prism-hollow` | new ambience on music bus | yes | 0.34 | 259,820 | 21.600 s | -20.4 | -4.2 | 240 |
| `ambience/sundial-temple.mp3` | `sundial-temple` | new ambience on music bus | yes | 0.35 | 248,012 | 20.600 s | -20.5 | -8.5 | 220 |
| `ambience/drifting-isles.mp3` | `drifting-isles` | new ambience on music bus | yes | 0.36 | 271,916 | 22.600 s | -20.6 | -7.6 | 240 |

## Batch 1B — core SFX (generated)

| File | Cue / hook | Gain | Bytes | Duration | Peak dBFS | Credits |
|---|---|---:|---:|---:|---:|---:|
| `sfx/footstep-grass.mp3` | footstep-grass — **new** walk cycle | 0.18 | 5,516 | 0.399 s | -3.44 | 5 |
| `sfx/footstep-stone.mp3` | footstep-stone — **new** | 0.20 | 6,380 | 0.476 s | -3.38 | 5 |
| `sfx/footstep-wood.mp3` | footstep-wood — **new** | 0.22 | 6,668 | 0.481 s | -3.45 | 5 |
| `sfx/footstep-crystal.mp3` | footstep-crystal — **new** | 0.18 | 5,228 | 0.378 s | -3.27 | 5 |
| `sfx/footstep-cloud.mp3` | footstep-cloud — **new** | 0.15 | 7,820 | 0.600 s | -3.53 | 6 |
| `sfx/jump.mp3` | jump — **new** (Space) | 0.28 | 7,532 | 0.576 s | -3.80 | 6 |
| `sfx/land.mp3` | existing `sfx('land')` | 0.32 | 6,668 | 0.481 s | -3.40 | 5 |
| `sfx/lever.mp3` | split `sfx('use')` for levers | 0.36 | 9,836 | 0.765 s | -3.58 | 8 |
| `sfx/crystal-turn.mp3` | split `sfx('use')` for crystals | 0.36 | 10,124 | 0.773 s | -4.57 | 9 |
| `sfx/beam-hit.mp3` | split Prism `K.sfx('chime')` on lockLit | 0.46 | 17,036 | 1.351 s | -4.25 | 14 |
| `sfx/lamp-rest.mp3` | **new** when resting starts | 0.34 | 17,036 | 1.355 s | -5.07 (TP −4.5) | 16 |
| `sfx/warn.mp3` | existing `sfx('warn')` | 0.55 | 11,276 | 0.880 s | -3.49 | 9 |
| `sfx/death.mp3` | existing `sfx('die')` | 0.50 | 17,900 | 1.417 s | -3.60 | 18 |
| `sfx/level-solved.mp3` | existing `sfx('chime')` in `levelDone()` only | 0.48 | 25,388 | 2.054 s | -3.60 | 25 |

lamp-rest.mp3 was re-encoded from the original raw take so its true peak is −4.5 dBFS (was −2.9); no new generation credits. Batch 1C is below. Batch 2 per-world day music is below. Full prompts and hook strings: `manifest.json` and `PLAN.md` §7 / `neon-draft/MUSIC-PROMPTS.md`. Raw ElevenLabs takes are in `/workspace/lumen-audio/raw/` on the box and are not committed.

## Batch 2 — per-world day music (generated)

Neon-drafted, reviewed prompts (see `neon-draft/MUSIC-PROMPTS.md`). Model `eleven_music_v2_5` on flow [Lumen music batch 2](https://elevenlabs.io/app/flows/RJvJHmsO3hNJ7bq3ppoA) (`RJvJHmsO3hNJ7bq3ppoA`). Forced instrumental (`lyrics_type=instrumental`, `instrumental=true`). One take per world.

A 75 s estimate for all six was **6,750 credits** (1,125 each), over the ~6,000 cap, so duration was shortened to 60 s (still in the approved 60–90 s range). Re-estimate and exact billed cost: **900 credits per track, 5,400 total**. The first vale take was confirmed at 900 before the rest ran. Remaining account balance is still unknown (`account_get_usage` lacks `user_read`). Cumulative known spend with Batch 1: 6,916 credits.

These tracks **replace the shared `audio/day.mp3`** when `LEVELS[].id` matches the world. They stay on the existing **music bus** (shade ducks to 0.35 and low-passes 18 kHz→650 Hz; **M** mutes them with music). Global `night.mp3` and `shade.mp3` (`shade-v3a` + synth drone, which bypass the muffler) are unchanged. Suggested playback gain **0.9**, the same multiplier as the shipped day layer.

Delivery: 48 kHz stereo 96 kbps MP3, loudnorm ≈ −18 LUFS. Beat-aligned 1.5–3 s equal-power loop crossfade plus a 250 ms post-loudnorm seam fix.

**Worker splitting:** each file is ~0.65–0.67 MB, well under the 3 MiB *per-file* limit, but the six tracks together are **4,161,288 bytes (3.97 MiB)** and already exceed 3 MiB as one bundle — before counting shipped day/night/shade (3.17 MiB) or Batch 1A ambience. Host these in split Workers (or equivalent), not one free-plan Worker.

| File | World | Loop | Gain | Bytes | Duration | LUFS | TP | Seam jump | Credits | Vocals |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `music/vale.mp3` | `vale` | yes | 0.90 | 698,732 | 58.171 s | -18.3 | -1.8 | 0.0112 (-39.0 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |
| `music/first-light.mp3` | `first-light` | yes | 0.90 | 693,836 | 57.750 s | -18.4 | -1.8 | 0.0041 (-47.7 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |
| `music/elder-canopy.mp3` | `elder-canopy` | yes | 0.90 | 692,108 | 57.607 s | -18.3 | -2.6 | 0.0030 (-50.4 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |
| `music/prism-hollow.mp3` | `prism-hollow` | yes | 0.90 | 696,716 | 57.985 s | -18.8 | -3.2 | 0.0000 (-112.4 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |
| `music/sundial-temple.mp3` | `sundial-temple` | yes | 0.90 | 684,044 | 56.938 s | -18.4 | -7.4 | 0.0161 (-35.9 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |
| `music/drifting-isles.mp3` | `drifting-isles` | yes | 0.90 | 695,852 | 57.932 s | -18.6 | -1.9 | 0.0005 (-65.5 dBFS) | 900 | clean (metadata instrumental; local heuristic did not flag) |

Total Batch 2 music: **4,161,288 bytes**. No vocal flags. Prompts used are the reviewed Neon drafts, with duration wording changed from 75 s to 60 s after the budget estimate.

## Batch 1C — remaining live synth cues (generated)

Generated on the existing Batch 1 flow [Lumen audio batch 1](https://elevenlabs.io/app/flows/jUQN1nf8ki05CFTZTCxQ) (`jUQN1nf8ki05CFTZTCxQ`), model `eleven_text_to_sound_v3`, one take each, using the approved Neon/PLAN.md prompts. These replace the synthesized `sfx('rekindle')`, `sfx('open')`, `sfx('creep')`, and `sfx('tick')` cues. `tick` and `creep` fire repeatedly, so they were kept short and subtle.

**Credits (exact as reported):** rekindle 13, open 15, creep 12, tick 5 + 5. The first tick take peaked around −60 dBFS and was discarded; take 2 (5 more credits) is the delivery file. **Total billed: 50 credits**, under the ~300 cap. No quota failure.

Delivery: mono 48 kHz 96 kbps MP3, peak-normalized to about −3 dBFS plus a limiter (same as 1B).

| File | Cue / hook | Gain | Bytes | Duration | Peak dBFS | TP | Credits |
|---|---|---:|---:|---:|---:|---:|---:|
| `sfx/rekindle.mp3` | existing `sfx('rekindle')` (respawn) | 0.40 | 13,004 | 1.014 s | -3.37 | -3.4 | 13 |
| `sfx/open.mp3` | existing `sfx('open')` / `K.sfx('open')` | 0.44 | 17,324 | 1.373 s | -3.36 | -3.4 | 15 |
| `sfx/creep.mp3` | existing `sfx('creep')` (repeated) | 0.42 | 14,156 | 1.107 s | -3.88 | -3.9 | 12 |
| `sfx/tick.mp3` | existing `sfx('tick')` (repeated) | 0.34 | 2,060 | 0.115 s | -3.92 | -3.9 | 10 |

## v7 minimal — 0-credit fallback (2026-12-01 10:02 America/New_York)

WebAudio synthesis in `audio/v7/v7audio.js` plus the reused/retimed MP3s below. **0 ElevenLabs credits.** Cumulative known spend stays **6,966**. Hook names match Coder’s `setAudioHooks` signatures (see `audio/v7/INTEGRATION.md`). Paul later approved a 450-credit ElevenLabs character batch; this folder remains the fallback when a sample has not loaded.

Delivery: mono MP3, 48 kHz, 96 kbps, high-passed at 150 Hz. Short cues are peak-limited (integrated LUFS often unmeasurable). Phone check: all 8 files and 27 synth/hook renders passed energy in 150–4000 Hz (35/35). `lamp-settle`, `moonpetal-chime`, and `brazier-whoomp` were re-balanced so midrange energy is audible on phone speakers (the Batch 1 `lamp-rest` / `rekindle` sources were very bright).

| File | Hook | Gain | Bytes | Duration | TP dBFS | Credits | Source |
|---|---|---:|---:|---:|---:|---:|---|
| `v7/cloud-wind.mp3` | `onMoverTelegraph('cloud', dir, eta, 'cloud'|'train')` | 0.30 | 26,828 | 2.232 s | -16.4 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/blacktwin-wind.mp3` | `onMoverTelegraph(type, dir, eta, 'blacktwin')` | 0.38 | 33,452 | 2.784 s | -12.6 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/lamp-settle.mp3` | `onLampArrive() (faded if onLampRest() follows within 2 s)` | 0.24 | 19,628 | 1.632 s | -2.0 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/moonpetal-chime.mp3` | `onMoverTelegraph(..., 'moonpetal')` | 0.36 | 12,716 | 1.056 s | -8.8 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/hourgate-open.mp3` | `onMoverTelegraph(..., 'hourgate'|'hourgate-open')` | 0.42 | 17,036 | 1.416 s | -2.7 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/brazier-whoomp.mp3` | `setBrazierChord(n) when n increases` | 0.46 | 14,732 | 1.224 s | -8.7 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/good-sun-resolve.mp3` | `onLevelResolved(), or after onRimeLanternRelight() on L8` | 0.48 | 57,356 | 4.776 s | -4.0 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |
| `v7/rime-lantern.mp3` | `onRimeLanternRelight()` | 0.54 | 49,004 | 4.08 s | -3.4 | 0 | reuse-retime+ffmpeg (0 ElevenLabs credits) |

Also in `audio/v7/`: `v7audio.js`, `demo.html` (serve over http), `INTEGRATION.md`, `check-spectrum.mjs`.

Synth-only cues (no new files): umbral hum, drink texture, heartbeat, mover telegraphs not listed above, eclipse held note + swell/release, brazier chord bed, bridge shimmer/fade, gaze whine + 60 ms lee mute, fast-forward whoosh, pool shimmer/leave, sun-swing swell, room-role intensity and L6 surge tension on the music insert.

## v7 SFX — ElevenLabs character batch (2026-12-01 10:20 America/New_York)

Paul approved up to **450** credits for these 19 sound effects only (09:59 America/New_York). Optional ambience and new world tracks were not approved. The 0-credit synth and reuse files above stay as the fallback when a sample has not loaded.

Flow: [Lumen v7 SFX](https://elevenlabs.io/app/flows/gtbMk9wHwQKsr2uCzCFH), model `eleven_text_to_sound_v3`, `generations_count=1`. Estimate for all 19 was **343.5**. **Total billed: 354.5**, under the cap. Cumulative known spend is now **7,320.5**.

`front-drum` take 1 (11 credits) had only one strike and was discarded. Take 2 (11 more) was also a single strike; the delivery file overlays a second hit at 0.36 s from that take. No other takes were discarded. Rate-limit / concurrency waits were not charged.

Delivery: mono MP3, 48 kHz, 96 kbps, under `audio/v7/sfx/`. Loudness targets the existing SFX batch (~−16 LUFS, true peak about −2 dBFS). `umbral-drink` and `evil-burn` are loop-seamed. Eight takes were mid-forward remixed so 150–4000 Hz carries the cue (raw energy was mostly above 4 kHz, or below 150 Hz for `front-drum`). Phone check: **48/48 passed** (19 sfx + `lamp-settle` + `blacktwin-wind` + 27 synth/hook fallbacks).

Vocals: generation metadata had no lyric/vocal tags. The librosa heuristic (mid/side cue disabled on mono files) did not flag any file. No transcription credits were spent.

| File | Hook | Gain | Bytes | Duration | LUFS | TP dBFS | Credits | Loop | Vocals |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| `v7/sfx/umbral-drink.mp3` | `setUmbral(proximity, true)` | 0.28 | 22,220 | 1.780 s | -16.6 | -5.8 | 25 | yes | clean |
| `v7/sfx/cloud-wind.mp3` | `onMoverTelegraph('cloud', dir, eta, 'cloud'\|'train')` | 0.30 | 25,964 | 2.096 s | -16.0 | -2.1 | 22 | no | clean |
| `v7/sfx/bough-creak.mp3` | `onMoverTelegraph(..., 'bough')` at end of swing | 0.34 | 10,700 | 0.831 s | -18.3 | -2.5 | 11 | no | clean |
| `v7/sfx/bough-hiss.mp3` | `onMoverTelegraph(..., 'bough-hiss')` on cross | 0.30 | 14,732 | 1.154 s | -15.5 | -1.8 | 14 | no | clean |
| `v7/sfx/tide-swell.mp3` | `onMoverTelegraph(..., 'tide')` | 0.32 | 26,540 | 2.152 s | -23.2 | -2.1 | 22 | no | clean |
| `v7/sfx/tide-ebb.mp3` | `onMoverTelegraph(..., 'tide-ebb')` | 0.28 | 19,628 | 1.575 s | -16.4 | -2.6 | 16 | no | clean |
| `v7/sfx/moonpetal-chime.mp3` | `onMoverTelegraph(..., 'moonpetal')` | 0.36 | 17,036 | 1.360 s | -16.4 | -2.4 | 14 | no | clean |
| `v7/sfx/orrery-tick.mp3` | `onMoverTelegraph(..., 'orrery')` | 0.28 | 6,092 | 0.454 s | -16.4 | -3.1 | 5.5 | no | clean |
| `v7/sfx/louvre-rattle.mp3` | `onMoverTelegraph(..., 'louvre')` | 0.30 | 10,124 | 0.788 s | -21.7 | -2.4 | 9 | no | clean |
| `v7/sfx/hourgate-open.mp3` | `onMoverTelegraph(..., 'hourgate'\|'hourgate-open')` | 0.42 | 18,476 | 1.480 s | -16.4 | -3.7 | 15 | no | clean |
| `v7/sfx/hourgate-close.mp3` | `onMoverTelegraph(..., 'hourgate-close')` | 0.40 | 13,004 | 1.012 s | -18.2 | -1.9 | 14 | no | clean |
| `v7/sfx/eclipse-swell.mp3` | `setEclipse` rising through the inhale | 0.36 | 21,932 | 1.771 s | -17.4 | -2.1 | 20 | no | clean |
| `v7/sfx/eclipse-release.mp3` | `setEclipse` falling through the exhale | 0.32 | 21,356 | 1.713 s | -16.4 | -2.1 | 18 | no | clean |
| `v7/sfx/front-drum.mp3` | `onMoverTelegraph(..., 'front')` | 0.44 | 10,988 | 0.851 s | -17.4 | -2.4 | 11 (+11 discarded) | no | clean |
| `v7/sfx/brazier-whoomp.mp3` | `setBrazierChord(n)` when n increases | 0.46 | 4,652 | 0.323 s | n/a (short) | -2.3 | 12 | no | clean |
| `v7/sfx/islet-rise.mp3` | `onMoverTelegraph(..., 'islet')` | 0.34 | 23,660 | 1.906 s | -16.8 | -2.0 | 20 | no | clean |
| `v7/sfx/evil-burn.mp3` | `setBurning(true)` | 0.30 | 19,340 | 1.550 s | -16.6 | -5.6 | 20 | yes | clean |
| `v7/sfx/good-sun-resolve.mp3` | `onLevelResolved()`, or after `onRimeLanternRelight()` on L8 | 0.48 | 29,132 | 2.353 s | -18.5 | -2.0 | 35 | no | clean |
| `v7/sfx/rime-lantern.mp3` | `onRimeLanternRelight()` | 0.54 | 33,740 | 2.740 s | -16.6 | -1.9 | 40 | no | clean |

Total delivery size: **349,316 bytes**. Kept-take credits 343.5 + discarded front-drum take 1 (11) = **354.5**.
