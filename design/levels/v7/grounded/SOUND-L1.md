# SOUND-L1 — First Light cue list

Mystical, dreamy, instrumental. Must read on phone speakers (no information only below 150 Hz). No vocals. Never name a philosophy.

Orbit-phase cues (good-sun hearth, smudge rise, 20 s gaze-intensity flips, pendulum extremes, East Ridge mark, Two Suns west bed) are in `ORBIT-L1.md`. Reuse the hooks below; keep Act 2 flips quiet so they do not nag during Inked Crossing and Bell.

Hooks (for `audio-hooks.js` / `v7audio.js`): `setAmbienceGain(level, fadeSec)`, `setDreadMotif(level, fadeSec)`, `onRelightResolve()`, plus existing `setGaze`, `setBurning`, `setUmbral`, `onLampArrive`, `onLevelResolved`.

| Beat / action | Cue | Notes |
|---|---|---|
| `b1_dawn` | Dawn meadow birds, gentle wind, warm day theme | Birds gain 1.0, dread 0 |
| Ordinary shade (cairn eave, Spine shade) | Subtle low-pass duck | Act 1 only; mild drain, no dread |
| Arrive at a lamp | Warm lamp chime (`onLampArrive`) | Also rest / rekindle |
| Pasture latch (`E`) | Lever / latch chime | First interact, before lamps |
| Sluice Bell (`E`) | Root-bell | Puzzle 2 |
| `b3_quiet_rise` | **Birds cut to silence** (1.5 s fade); **dread motif** fades in over 3 s | No stinger, no voiceline, no announcement |
| `b4_creeping_dark` | Dread motif deepens; umbral proximity hum; cloud telegraph whoosh (2.75 s lead) | |
| `b5_gaze_opens` | Dread tightens; directional Counter-Sun gaze bed (`setGaze` / `setBurning`) | 2.75 s telegraph before a burn sweep |
| `b6_relight_resolve` | **Relight resolve** warm chord (`onRelightResolve`, may reuse `good-sun-resolve`); birds return faintly (0.35); low drone lingers (dread 0.20) | Partial resolve, hook for later levels |
| Footsteps | Map new surfaces to existing grass / stone / wood | Shrine path = stone; meadow = grass; logs = wood |

Trigger points match `def.events` in `CODER-L1.md` and `L1.json`.
