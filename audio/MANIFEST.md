# Lumen audio manifest

Updated: 2026-11-30 23:12 America/New_York.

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
| `sfx/lamp-rest.mp3` | **new** when resting starts | 0.34 | 17,036 | 1.355 s | -2.89 | 16 |
| `sfx/warn.mp3` | existing `sfx('warn')` | 0.55 | 11,276 | 0.880 s | -3.49 | 9 |
| `sfx/death.mp3` | existing `sfx('die')` | 0.50 | 17,900 | 1.417 s | -3.60 | 18 |
| `sfx/level-solved.mp3` | existing `sfx('chime')` in `levelDone()` only | 0.48 | 25,388 | 2.054 s | -3.60 | 25 |

Batch 1C and music were not generated. Full prompts and hook strings: `manifest.json` and `PLAN.md` §7. Raw ElevenLabs MP3s (44.1 kHz stereo 128 kbps) are in `/workspace/lumen-audio/raw/` on the box and are not committed.
