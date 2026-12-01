# Lumen audio manifest

Updated: 2026-11-30 23:00 America/New_York.

**Status: no audio generated.** ElevenLabs `account_get_usage` still needs a `user_read` grant; generation was not started. Prompts and gains below were drafted by Gemini Neon (High) and reviewed (see `PLAN.md` § Neon review and `neon-draft/`).

Delivery format is **`.mp3`** (not `.ogg`) for Safari / `decodeAudioData` compatibility with the shipped loops. Gains are suggested playback levels after LUFS normalize; the sfx bus (0.9) is hotter than the music master (default 0.36).

## Shipped music (not in this folder)

| File | Purpose | Hook | Loop | Bus | Bytes | Duration | LUFS |
|---|---|---|---|---|---|---|---|
| `audio/day.mp3` | Global day | `music.update` day gain | yes | music bus, `dayAmt * 0.9` | 1,392,812 | 116.000 s | −17.6 |
| `audio/night.mp3` | Global night | `music.update` night gain | yes | music bus, `(1-dayAmt) * 1.0` | 1,366,316 | 113.800 s | −20.1 |
| `audio/shade.mp3` (v3a) | Global shade | `music.update` shade gain | yes | master (bypass muffler) | 560,516 | 80.000 s | −22.5 |

Those three already total **3,319,644 bytes (3.17 MiB)** and live on three Workers. New files need their own Worker (or a split).

## Batch 1A — ambience (pending)

| File | World | Hook | Loop | Gain | API dur | Prompt source |
|---|---|---|---|---|---|---|
| `ambience/vale.mp3` | vale | new ambience on music bus | yes | 0.35 | 22 s | neon-draft/PROMPTS.md |
| `ambience/first-light.mp3` | first-light | same | yes | 0.30 | 22 s | same |
| `ambience/elder-canopy.mp3` | elder-canopy | same | yes | 0.38 | 24 s | same |
| `ambience/prism-hollow.mp3` | prism-hollow | same | yes | 0.34 | 24 s | same |
| `ambience/sundial-temple.mp3` | sundial-temple | same | yes | 0.35 | 22 s | same |
| `ambience/drifting-isles.mp3` | drifting-isles | same | yes | 0.36 | 24 s | same |

## Batch 1B — core SFX (pending)

| File | Cue | Hook | Gain | Notes |
|---|---|---|---|---|
| `sfx/footstep-grass.mp3` | footstep-grass | **new** | 0.18 | jitter 0.90–1.12 |
| `sfx/footstep-stone.mp3` | footstep-stone | **new** | 0.20 | |
| `sfx/footstep-wood.mp3` | footstep-wood | **new** | 0.22 | |
| `sfx/footstep-crystal.mp3` | footstep-crystal | **new** | 0.18 | |
| `sfx/footstep-cloud.mp3` | footstep-cloud | **new** | 0.15 | |
| `sfx/jump.mp3` | jump | **new** | 0.28 | |
| `sfx/land.mp3` | land | existing `sfx('land')` | 0.32 | |
| `sfx/lever.mp3` | lever | split `sfx('use')` | 0.36 | |
| `sfx/crystal-turn.mp3` | crystal-turn | split `sfx('use')` | 0.36 | |
| `sfx/beam-hit.mp3` | beam-hit | split Prism `chime` on lockLit | 0.46 | |
| `sfx/lamp-rest.mp3` | lamp-rest | **new** when resting starts | 0.34 | |
| `sfx/warn.mp3` | warn | existing `sfx('warn')` | 0.55 | audible if music muted |
| `sfx/death.mp3` | die | existing `sfx('die')` | 0.50 | |
| `sfx/level-solved.mp3` | chime | existing `sfx('chime')` in `levelDone()` only | 0.48 | |

## Batch 1C — if credits remain

| File | Cue | Hook | Gain |
|---|---|---|---|
| `sfx/rekindle.mp3` | rekindle | existing | 0.40 |
| `sfx/open.mp3` | open | existing | 0.44 |
| `sfx/creep.mp3` | creep | existing | 0.42 |
| `sfx/tick.mp3` | tick | existing | 0.34 |

Full prompts, API parameters, and hook strings are in `manifest.json` and `PLAN.md` §7.
