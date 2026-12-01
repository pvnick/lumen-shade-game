# Lumen audio manifest

Updated: 2026-11-30 22:50 America/New_York.

**Status: no audio generated this turn.** ElevenLabs `account_get_usage` requires a `user_read` re-authorization; generation was not started, so there is no credit-usage delta to report.

Existing shipped music (not in this folder; documented for hooks):

| File (live / game) | Purpose | World | Trigger / hook | Loop | Suggested vol / bus | Bytes | Duration |
|---|---|---|---|---|---|---|---|
| `audio/day.mp3` | Global day music | all | `music.start` / `music.update` day gain | yes | music bus, gain `dayAmt * 0.9` | 1,392,812 | 116.000 s decoded |
| `audio/night.mp3` | Global night music | all | `music.update` night gain | yes | music bus, gain `(1-dayAmt) * 1.0` | 1,366,316 | 113.800 s decoded |
| `audio/shade.mp3` (v3a) | Global deep-shade layer | all | `music.update` shade gain → master | yes | master (bypasses muffler), up to ~1.1 | 560,516 | 80.000 s decoded |

Planned first-batch files (all `status: pending`):

## Ambience

| File | Purpose | World | Hook | Loop | Bus / vol | Prompt (short) |
|---|---|---|---|---|---|---|
| `ambience/vale.ogg` | Vale bed | vale | new `ambience` on music bus, select by `LEVELS[].id` | yes | music bus 0.25–0.40 | See PLAN.md §7 vale prompt |
| `ambience/first-light.ogg` | Tutorial dawn bed | first-light | same | yes | music bus 0.25–0.40 | PLAN.md §7 |
| `ambience/elder-canopy.ogg` | Canopy bed | elder-canopy | same | yes | music bus 0.25–0.40 | PLAN.md §7 |
| `ambience/prism-hollow.ogg` | Cave bed | prism-hollow | same | yes | music bus 0.25–0.40 | PLAN.md §7 |
| `ambience/sundial-temple.ogg` | Temple bed | sundial-temple | same | yes | music bus 0.25–0.40 | PLAN.md §7 |
| `ambience/drifting-isles.ogg` | Sky-island bed | drifting-isles | same | yes | music bus 0.25–0.40 | PLAN.md §7 |

## SFX

| File | Purpose | World | Hook | Loop | Bus / vol |
|---|---|---|---|---|---|
| `sfx/footstep-grass.ogg` | Grass/soil step | vale, first-light, forest | **new** walk cycle | no | sfx 0.25–0.40 |
| `sfx/footstep-stone.ogg` | Stone step | sundial-temple, paths | **new** | no | sfx 0.30–0.45 |
| `sfx/footstep-wood.ogg` | Wood / bridge step | elder-canopy | **new** | no | sfx 0.30–0.45 |
| `sfx/footstep-crystal.ogg` | Crystal floor step | prism-hollow | **new** | no | sfx 0.25–0.40 |
| `sfx/footstep-cloud.ogg` | Cloud / sky step | drifting-isles | **new** | no | sfx 0.20–0.35 |
| `sfx/jump.ogg` | Jump / double jump | all | **new** (Space) | no | sfx 0.35 |
| `sfx/land.ogg` | Land | all | existing `sfx('land')` | no | sfx 0.40 |
| `sfx/lever.ogg` | Lever | canopy / where levers exist | existing `sfx('use')` (split by interact type) | no | sfx 0.45 |
| `sfx/crystal-turn.ogg` | Crystal / prism turn | prism-hollow | existing `sfx('use')` (split) | no | sfx 0.45 |
| `sfx/beam-hit.ogg` | Sunbeam hits sun-lock | prism-hollow | existing `K.sfx('chime')` on `lockLit` — should be a new name so `levelDone` can keep `chime` | no | sfx 0.50 |
| `sfx/lamp-rest.ogg` | Rest at lamp until dawn | all lamps | **new** when `resting` becomes true | no | sfx 0.40 |
| `sfx/warn.ogg` | Danger warning | all | existing `sfx('warn')` | no | sfx 0.55 |
| `sfx/death.ogg` | Death | all | existing `sfx('die')` | no | sfx 0.55 |
| `sfx/level-solved.ogg` | Level solved | all mazes / vale clear | existing `sfx('chime')` in `levelDone()` only | no | sfx 0.50 |

Full prompts are in `PLAN.md` and `manifest.json`.
