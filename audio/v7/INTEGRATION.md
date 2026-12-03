# Lumen v7 audio — integration notes for Coder

Module: `audio/v7/v7audio.js`. Listen with `audio/v7/demo.html` (serve the folder over http). Generated character SFX live in `audio/v7/sfx/` and play when `loadSamples()` has loaded them. If a sample is missing, the module falls back to the 0-credit reuse MP3s beside this file, then to the synth recipe.

Hook **names and signatures** are Coder’s, as confirmed and as they will appear on `game/audio-hooks.js` (`hooks` no-ops plus `setAudioHooks(impl)`). That file was not on `origin/v7-engine` @ 5d7b619 when this was written; the module still tries to register at load time and ignores a failed import so the demo can run alone.

## Routing

```
init(audioContext, sfxOut, opts?)
```

- `sfxOut` should be the existing SFX bus (gain 0.9, **straight to destination**). Music mute (M) must not mute these cues.
- The module high-passes its own SFX chain at 150 Hz, then connects to `sfxOut`.
- `getMusicInsert()` returns `{ input, output, lpf, shelf, peak, gain }`. Splice it onto the **per-world day music path, before the shade muffler**, so shade can still duck to 0.35 and 650 Hz:

  `daySource -> musicInsert.input`, `musicInsert.output -> existing music bus`.

  Room-role intensity and L6 surge tension are DSP on that insert (gain, low-pass, high shelf, mid peak). No new music files.

- Eclipse held note and the lingering brazier chord ride the **SFX / bed** chain, not the muted music bus, so they stay audible when music is muted.

## Registering hooks

Default import path, relative to this file: `../../game/audio-hooks.js`.

Override before the module loads:

```html
<script>window.LUMEN_AUDIO_HOOKS_PATH = '../../game/audio-hooks.js';</script>
```

or at runtime: `await connectAudioHooks(path)`.

On load, `v7audio.js` calls `connectAudioHooks()` and then `setAudioHooks({ ... })` with the impl below. Set `window.LUMEN_SKIP_AUDIO_HOOKS = true` (the demo does) to skip that import.

Suggested game boot:

```js
import { init, loadSamples, getMusicInsert, connectAudioHooks, hooks } from '../../audio/v7/v7audio.js';
import { setAudioHooks } from './audio-hooks.js';

// After music.start() has a running AudioContext and the sfx bus:
init(music.ctx, sfxBus);
await loadSamples();              // MP3s next to v7audio.js; synth still works if a file is missing
setAudioHooks(hooks);            // or rely on the load-time connectAudioHooks()
const insert = getMusicInsert(); // splice into the day-music path
```

`init` must run from a user gesture (the same Play click that starts the mixer).

Discrete setters (`setBurning`, `setFastForward`, `setRoomRole`, and the whoomp edge of `setBrazierChord`) no-op when the value has not changed. Continuous setters (`setUmbral`, `setGaze`, `setEclipse`, `setTimeToDark`) are safe to call at about 10 Hz; the module smooths with `setTargetAtTime`.

## Official hooks (Coder’s names)

| Hook | Signature | When to call | What you hear |
|---|---|---|---|
| `onMoverTelegraph` | `(type, dir, eta, kind?)` | Once per approach, 2.5–3 s ahead (unless a shorter lead, below). `type` is `'wall'`, `'platform'`, `'cloud'`, `'evil'`, or `'eclipse'`. `dir` is a unit vec3 from Foto toward the mover, or `null` (used as stereo pan via `dir.x`). `eta` is seconds until contact. | See kind table. If `kind` is omitted, a generic cue for `type` plays (`cloud` wind, `wall` mid swell, `platform` rise, `evil` thin heat-shimmer, `eclipse` held-note fade-in). |
| `setUmbral` | `(proximity 0..1, inside)` | ~10 Hz. `proximity` is 0 at 6 m and 1 at the wall (or an equivalent 0..1 closeness). | Mid-band proximity hum; a colder “drink” texture while `inside` is true. |
| `setTimeToDark` | `(seconds)` | ~10 Hz, using **total** drain (evil sun included). Pass a large number or `Infinity` when safe. | Heartbeat starts at ≤ 4 s and speeds up toward 0 s (period 0.85 s → 0.35 s). Replaces `meter < 40` `sfx('warn')` for low light. |
| `setBurning` | `(on)` | When Foto enters or leaves evil-sun exposure (phones on Low have no shadow cue). | Looped mid-high heat-shimmer while `on`. |
| `onLampArrive` | `()` | Foto first enters a room lamp’s ring. | Quiet settle (`lamp-settle.mp3`). |
| `setFastForward` | `(on)` | `waiting` or `sunSkip` starts or ends. No wait/skip mode in this signature; one whoosh / quiet bed. | Whoosh in; soft air bed while on; short release when off. Do **not** also whoosh the 45× lamp-rest start (`sfx('lamp-rest')` already covers that). |
| `setRoomRole` | `('rest' \| 'combine')` | On room change. Also call `setRoomRole('default')` or `setRoomRole(null)` for ordinary rooms (accepted by the module; please do this or rest/combine will stick). Lamp waits should coerce to `'rest'`. | Filter + gain on the music insert: calmer in rest, fuller in combine. After 0009, L1 atmos and `music.ambience` also duck 0.78 in rest, upstream of the shade muffler. |
| `setEclipse` | `(t 0..1)` | ~10 Hz. `0` = none, `1` = peak (disc covering, walls swollen). | Held mid note on the SFX bus (and you should also let the muffler duck day music). A swell one-shot fires when `t` crosses 0.7 going up; a release one-shot when it later falls through 0.3. |
| `setBrazierChord` | `(n)` | `n` is how many braziers stay lit (L6 and L8: max 3, lit in order, never extinguished). | A whoomp when `n` increases; one lingering chord voice per lit brazier (cap 3). |
| `setGaze` | `(near 0..1, inLee)` | ~10 Hz while the gaze is in play. | Rising mid-high whine. If `inLee` becomes true, the whine is fully quiet in **60 ms** (inside 45–80 ms; it should feel instant). Other SFX and music are left alone. Optional helper `setGazePan(pan)` if you have a pan value. |
| `onRimeLanternRelight` | `()` | L8, the Rime Lantern is relit. | The relight plays first, then flows into the shared good-sun resolve (~0.55 s overlap at the tail). After that, `music.update(..., 'won')` as usual. |

## Optional 4th argument: `kind`

The five `type` values are not enough for the 13 mover cues (plus pool and sun-swing). Pass a string `kind` as the 4th argument. If it is absent, the module falls back to the `type` cue.

| kind | Typical `type` | Timing | Cue |
|---|---|---|---|
| `cloud` | `cloud` | 2.5–3 s ahead | Soft wind swell |
| `train` | `cloud` | 2.5–3 s ahead | Slightly slower / softer wind |
| `blacktwin` | `cloud` or `wall` | 2.5–3 s ahead | Reversed, darker transform of the loaded cloud-wind sample (generated file preferred) |
| `bough` or `bough-creak` | `wall` | End of each swing (not 2.5 s ahead) | Wood creak |
| `bough-hiss` | `wall` | As the shadow crosses the walkway | Leaf hiss |
| `tide` or `tide-swell` | `wall` | 3 s before the swell | Rising hum + water lap |
| `tide-ebb` | `wall` | On the ebb | Air leaving a hollow |
| `moonpetal` | `platform` | As petals open at dusk | Glassy chime (reused `beam-hit`) |
| `orrery` | `wall` | Per rib, panned with `dir` | Slow grinding tick |
| `louvre` | `wall` | **1 s** before the span opens | Stone rattle |
| `hourgate` / `hourgate-open` | `platform` | At open | Bell (`hourgate-open.mp3`, from `open.mp3`) |
| `hourgate-close`, or `hourgate` with `eta >= 2.2` | `platform` | **3 s** before close | Descending bell (do not also fire `sfx('open')` / `sfx('tick')` for these) |
| `front` | `wall` | 2.5–3 s before a surge | Mid drum + tension DSP on the music insert (~5 s decay) |
| `bridge` / `bridge-appear` | `platform` | When the plank appears | Short shimmer (do not also fire `sfx('open')`) |
| `bridge-fade`, or `bridge` with `0 < eta <= 1.8` | `platform` | **1.5 s** before it goes | Fading tone (replaces generic `sfx('warn')` here) |
| `islet` | `platform` | As it rises into reach | Mid rumble |
| `pool` | `platform` | As the pool moves (`eta` omitted or 0) | Soft shimmer, quieter than wall or gaze |
| `pool-leave`, or `pool` with `eta >= 2.2` | `platform` | 2.5–3 s before the pool leaves Foto | Soft falling tone, also quiet |
| `sunswing` | `wall` or `evil` | As the great shadow starts to swing | Slow, low swell, quiet |
| `evil` (type, no kind) | `evil` | 2.5–3 s before evil exposure reaches Foto | Thin approaching heat (also extend existing `sfx('creep')` lookahead if you still use it; do not double-fire) |
| `gaze-pulse` | `evil` | **2.75 s** before an L1 Western Gaze intensity rise (`i` 0→1) in Act 3 (`full` only) | Soft west whoosh (reused `cloud-wind`, then `umbral-drink`, then synth). Do not also fire this in Act 2 (`smudge`) |

Prefer an explicit kind (`hourgate-close`, `bridge-fade`, `pool-leave`, `bough-hiss`) over relying on `eta` heuristics.

`sfx('warn')` stays as a **fallback** only when there is no typed cue. Do not fire `warn` and a character cue together.

## Extra helpers (not in `setAudioHooks`’s official list)

| Function | Why |
|---|---|
| `onLampRest()` | If Foto walks in and presses E within 2 s, call this when `sfx('lamp-rest')` fires (or skip `onLampArrive` instead). It fades the quiet settle so only the rest confirmation plays. |
| `onLevelResolved()` | Call from `levelDone()` **alongside** `sfx('chime')` on levels that are not the L8 relight. L8 should call `onRimeLanternRelight()` only; that hook already sequences the shared resolve. |
| `setSurgeTension(0..1)` | Manual L6-style tension on the music insert. `kind: 'front'` already pulses this. |
| `setGazePan(pan)` | If you have a pan value separate from `setGaze`. `onMoverTelegraph` already pans one-shots from `dir`. |
| `setOrbit(mode, intensity, az, u)` | L1 orbit-phase bed, ~10 Hz. `mode` is `'hidden'`, `'smudge'` or `'full'`; `intensity` 0..1; `az` degrees (0=east, 90=north, 180=west); `u` 0..1 along the current motion leg. No-op on every other level (until First Light hooks have run). Patch `0008`. |
| `onSundialMark(label, f)` | Once when the clock crosses a `def.marks` `f`. East Ridge stays keyed off `/ridge/i` (`orrery-tick`, patch `0008`). After `0011`, `Clear` gets a quieter Crossing-family tick and `Go` a softer tick plus a soft veil release; Crossing and Lee stay silent. |
| `onShadeFinger(phase, pan?)` | L1 linger-hand grab (and the Stile cutscene reach). `phase` is `'stir'`, `'close'` or `'release'`. Optional `pan` −1..1. Patch `0013`; mix passes `0014` and `0015` (close +10 dB vs 0013, a −3.5 dB / ~0.6 s duck of L1 beds and day music under the close, hold shimmer ~3–4 dB over the bed in 400 Hz–2 kHz). |

## Files in this folder

| File | Role |
|---|---|
| `v7audio.js` | Hook impl, synth fallbacks, sample playback |
| `demo.html` | One button per cue |
| `check-spectrum.mjs` | Phone-band energy check |
| `sfx/*.mp3` | 19 generated character SFX (prefer these when loaded), plus `l1-dawn-birds`, `l1-dread-bed`, `l1-shadow-sweep` for Level 1 |
| `patches/*.patch`, `patches/v7-terrain/` | game patches for Coder (see below) |
| `tools/` | live Chrome tests, offline mixers, patch check |
| `cloud-wind.mp3` | 0-credit fallback wind swell |
| `blacktwin-wind.mp3` | 0-credit fallback black-twin (used only if the generated cloud-wind is not loaded) |
| `lamp-settle.mp3` | Quieter, slightly quicker `lamp-rest` (no generated replacement) |
| `moonpetal-chime.mp3`, `hourgate-open.mp3`, `brazier-whoomp.mp3`, `good-sun-resolve.mp3`, `rime-lantern.mp3` | 0-credit fallbacks if the matching `sfx/` file is missing |

When `sfx/cloud-wind.mp3` is loaded, the black-twin cue is a reversed, darker transform of that buffer (rate 0.80, 1450 Hz low-pass, 320 Hz peak, gain 0.38), not the reuse `blacktwin-wind.mp3`.

All delivery files are mono MP3, 48 kHz, 96 kbps, well under 3 MB. If a file fails to load, the same cue is synthesized.

## Existing mixer cues to keep

`sfx('chime')`, `sfx('lamp-rest')`, `sfx('rekindle')`, `sfx('die')`, `sfx('open')` / `sfx('tick')` for sundial events that are not hour-gates, `sfx('creep')` as a generic shade-creep fallback, jump / land / footsteps / lever / crystal-turn / beam-hit. Low-light should move from `meter < 40` `sfx('warn')` to `setTimeToDark`.

On `origin/v7-engine` @ 5d7b619, `w.v7.onTelegraph(fn)` already exists but currently emits only eclipse events as `{ kind, id, inSec, f0, f1, text }`. Please adapt that to `hooks.onMoverTelegraph(type, dir, eta, kind)` when you wire `setAudioHooks`.

---

## Polish pass (what changed in `v7audio.js` since the first hand-off)

Nothing here needs game code except the patches listed under "Game patches". Copy `audio/v7/v7audio.js` into `game/audio/v7/` and you have all of it.

| Area | What it does |
|---|---|
| Mix | Beds and cues re-levelled against the music at default volume (eclipse and brazier beds were 7–10 dB hot; tide-swell, louvre and evil-approach were buried). Measure with `tools/` + ebur128 momentary max. |
| Gaze lee | `setGaze(near, inLee)` mutes the gaze bed with a linear 60 ms fade ending in an exact zero (inside the 45–80 ms window). `tools/lee-test.mjs` renders it offline. |
| Guards | Per-cue wall-clock cooldowns (per left/centre/right side), no one-shots while the context is suspended or the tab is hidden, periodic telegraphs stay silent during the 12x lamp wait (`setFastForward`). `window.__v7audio.stats` counts `played / droppedCooldown / droppedSuspended / droppedFastForward`. |
| Mobile and tab lifecycle | Resume on the first `touchend / pointerup / click / keydown`, `navigator.audioSession.type = 'playback'` (iOS silent switch), a silent looping `<audio>` fallback for older iOS, one silent unlock tick, re-resume after `statechange`, fade-and-suspend on `visibilitychange / pagehide`, resume on `visible / pageshow / focus`. iOS devices were not available: only desktop Chrome was tested. |
| Level menu | The game stops calling hooks while `#levels` is open, so beds would hang: v7audio watches `#levels` and ducks the beds. |
| UI cues | Quiet glass tones above 150 Hz on the sfx bus for Play and other buttons, menu open and close, level card show and dismiss, mute on and off, volume steps, quality switch. They are installed from `init()` with delegated DOM listeners (`#muteBtn`, `#vol`, `#levels`, `#lvlCard`, `#qual`); `demo.html` stays silent. `window.LUMEN_NO_UI_AUDIO = true` or `init(ctx, bus, { uiAudio: false })` turns them off. |
| `onClimbStep` | Optional extra hook: one soft rustle per vine reach (game patch 0003 calls it). |

### Game patches (apply in order at the repo root: `git apply audio/v7/patches/*.patch`)

| Patch | Files | What |
|---|---|---|
| `0001-sfx-gain-rebalance.patch` | `sfx.js` | SAMPLES gains (footsteps, land, warn and others) against the measured hierarchy; no other behaviour change. |
| `0002-v7-no-double-triggers.patch` | `main.js`, `movers.js` | The old mixer cues no longer sound on top of the v7 hooks when v7audio is up: `warn` for `v7_tele_*` keys, the low-light `warn` (the heartbeat is the warning), `burn` (setBurning has it), `creep` for evil creeps, sundial/eclipse `open` / `tick` events, and the brazier interactable (`sfx: 'none'`; `setBrazierChord` has the whoomp). Hints still show. |
| `0003-vine-climb-sound.patch` | `main.js`, `audio-hooks.js` | Calls `onClimbStep`. |
| `0004-ios-unlock-latch.patch` | `touch.js` | The one-shot unlock no longer latches before the context really runs (iOS needs `touchend` or `click`). |
| `0005-footstep-surfaces-no-repeat.patch` | `sfx.js` | `sfx.footstep(surface)` takes any terrain name (`meadow, flowers, dirt, path, sand, moss, gravel, cobble, bridge, log, puddle, ...`), maps it onto the five footstep files with its own pitch, level and tone, and never repeats the previous variation. `sfxLog` still records `footstep-<file>`. Unknown names play grass. |

`audio/v7/patches/v7-terrain/` holds the same five rebased on `origin/v7-terrain`, where `main.js` and `audio-hooks.js` have moved, plus `0008-l1-orbit-phase-hooks.patch` and `0007-l1-sluice-bell-toll-and-gate-open-cues.patch` (v7-terrain/main only, see below) and `0006-l1-reset-on-trigger-reset.patch` (v7-terrain only): `triggers.js` `reset()` calls `callAudioHook('l1Reset')` and `audio-hooks.js` gets the `l1Reset` no-op default, so a level restart (`reset()` clears `fired`) ends the First Light beds before `b1_dawn` fires again. Verified live on origin/v7-terrain 2436086 with 0001-0006: entering L1 logs `l1Reset() setAmbienceGain(1,1.5) setDreadMotif(0,2)`, and the triggers at z=90, 140, 210 fire `(0,1.5)+(0.35,3)`, `(0.65,2)`, `(0.9,1.5)` as specified. `tools/check-patches.sh` applies every set in order to pristine `origin/release-v7`, `origin/main` and `origin/v7-terrain`, and checks `0009` against `origin/l1-orbit` / 7714cb6 and `0010`/`0011`/`0012` against `origin/main` and `0013`/`0014`/`0015` against `origin/l1-shade-fingers`, and prints any failure (none at the time of writing). Patch `0009-rest-duck-atmos-and-ambience.patch` is written against `origin/l1-orbit` 7714cb6 (which already has 0007 and 0008). At the time of writing it also applies to current `origin/l1-orbit` and `origin/main` (same `v7audio.js` / `audio.js` context; `bedsBuilt` is preserved).


---

## L1 Sluice Bell and gate cues (v7.1 playtest bug B10): patch `0007`

**Playtest finding (v7.1 · 0227eed, playtest `df483e4`):** the Sluice Bell played `lever.mp3` with no toll, and both L1 gates opened silently (`open.mp3` ships but never played).

**Root cause (game code, not a hook):** `levels-v7.js` builds the L1 interactables by hand, and the Sluice Bell is hard-coded `sfx: 'lever'` (the `"sfx": "bell"` in `L1-data.js` is read only by the generic grid builder, not by this one). `sfx.js` had no `bell` entry at all. The gates (`pastureGate`, `sluiceGate`) are switch-driven `keys` movers: they never emit `onMoverTelegraph` and nothing else calls `sfx('open')` for them. So no hook is missing and no `kind` spelling is wrong; `VALID_TELEGRAPH_KINDS` is untouched.

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0007-l1-sluice-bell-toll-and-gate-open-cues.patch` (applies to `origin/main` and `origin/v7-terrain`) | `sfx.js`, `levels-v7.js` | `sfx.js`: new `bell` sample (`bell.mp3`, gain 0.30) with a synth toll fallback in `CUES`. `levels-v7.js` (L1 only): the bell interactable uses `sfx: 'bell'`; the first press of the Pasture Latch queues `sfx('open')` after 0.35 s and the first ring of the Sluice Bell after 1.1 s (game-time countdown in `tick()`, cleared in `reset()`, a repeat press never repeats the chime). |

Also copy **`audio/sfx/bell.mp3`** (27 KB, 3.3 s, 0 credits) next to the other `audio/sfx/*.mp3` and rebuild/redeploy the audio asset Worker (`deploy/build-asset-audio.py`; the 3 MB cap still has room: sfx + ambience are 1.75 MB raw). Until the file is live the synth toll plays.

* `bell.mp3` is rendered by `tools/render-bell.py` (additive church-bell partials 0.5/1/1.19/1.5/2/2.51/3/4.07/5.4 on C4 = 261.6 Hz, 4 ms strike, clapper tick, 3.3 s). 5.6% of the energy is under 150 Hz (the hum only; the prime and nominal carry the pitch on a phone).
* Levels: gain 0.30 puts the toll at +6.1 LU over the bed at the measured bell moment (M -20.7 vs -26.8 LUFS) with the whole capture peak at -6.0 dBFS. The latch moment is unchanged (`lever.mp3`, then the open chime).
* Not changed: other levels' bells (L2's root-bell still plays `lever`; `tests/audio-batch1.mjs` asserts that). If you want a toll there too, make the generic builder use `a.prop === 'Bell_Root' ? 'bell' : 'lever'` and update that test.
* Test: `node audio/v7/tools/bell-gate-test.mjs origin/main` builds an unpatched and a patched game root from the ref, walks to both interactables in headless Chrome, presses F, and reads `__game.sfxLog` (before: `[lever]`, `[lever]`, no `open`; after: `[lever, open]` and `[bell, open]`, chime not repeated on a second press).

The rest-role duck that started in `v7audio.js` (atmos bus only) is finished by patch `0009`, which also ducks `music.ambience`. See **L1 rest-role duck for atmos and first-light ambience: patch `0009`** below.

---

## L1 orbit-phase cues (ORBIT-L1.md / SOUND-L1.md): patch `0008`

Read-only source: `design/levels` @ de6e298, Sound section of `ORBIT-L1.md`. No new ElevenLabs spend: pulses and beds are existing assets (`cloud-wind`, `umbral-drink`, `orrery-tick`, `l1-dread-bed`) then synth. No voicelines. Level 1 only.

### Cue mapping

| Phase / beat | Hook(s) | What you hear | Notes |
|---|---|---|---|
| `b1_dawn` / good sun already up | Existing `setAmbienceGain(1)` + day theme | Dawn birds, warm meadow air | No sunrise stinger. |
| Ordinary good-sun charge | none | — | Light refill stays silent except lamp arrives. |
| `b3_quiet_rise` (smudge) | Existing `setAmbienceGain(0, 1.5)`, `setDreadMotif(0.35, 3)` | Birds cut; dread fades in | First western-gaze sound. No voiceline, no announcement (`announce: false` is already in the event). |
| Evil intensity flip in Act 2 (`smudge`) | `setOrbit('smudge', i, az, u)` only | No stinger, no drain bed | Keep the flips quiet so they do not nag during Inked Crossing / Bell. |
| Evil intensity flip in Act 3 (`full`) | `onMoverTelegraph('evil', dir, 2.75, 'gaze-pulse')` plus `setOrbit` | Soft west whoosh, 2.75 s lead (`def.suns.evil.telegraph.lead`) | Clearer than Act 2. One pulse per rise, 8 s cooldown, suppressed during lamp 12× wait. |
| Pendulum extremes (az 146° and 214°) in Act 3 | `setOrbit(..., az, u)` | Slight pan / brightness shift of the drain bed, still west | No extra one-shot. |
| East Ridge mark | `onSundialMark('East Ridge', f)` | Existing sundial colour: `orrery-tick` (then a soft glass tick; synth fallback) | Fires when the clock crosses `def.marks` with a Ridge label (`f = 0.47` on current `origin/main`). The hook keys off `/ridge/i`, not a hardcoded f. Crossing stays silent. After patch `0011`: `Clear` (0.41) ticks quieter in the same family; `Go` (0.52) is a softer tick plus a soft `eclipse-release` as `act3RidgeGate` dissolves; `Lee` (0.49) stays silent. |
| Two Suns open floor vs lee | `setOrbit('full', i, az, u)` + existing `setGaze(near, inLee)` | Violet drain bed from the west (180 Hz high-pass, mid band-pass, reused dread-bed / umbral-drink / synth). Lee of the stone ducks the drain in 60 ms and lets a quiet warm air through. | Drain is off while intensity is dark, up while the counter-sun watches. |
| `b5_gaze_opens` | Existing `setDreadMotif(0.9, 1.5)` + `setGaze` / `setBurning`; `setOrbit` mode becomes `full` | Dread tightens; drain bed and pulses become available | Both suns are now readable. |
| `b6_relight_resolve` | Existing `onRelightResolve`; birds 0.35; dread 0.20 | Warm chord, faint dread trace; the drain bed stays faintly parked west | `l1Reset` ends it. |

### Patch

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0008-l1-orbit-phase-hooks.patch` (applies to `origin/main` and `origin/v7-terrain`, including after 0007) | `audio-hooks.js`, `movers.js` | Adds no-op `setOrbit` / `onSundialMark` and kind `gaze-pulse`. `updateAudio` (~10 Hz) resolves `counterSunOverride` ?? room `counterSunMode`, live intensity, azimuth (`atan2(dir.z, dir.x)`) and motion `u`, and calls `setOrbit`. In `full` only, one `gaze-pulse` telegraph 2.75 s before an intensity 0→1. `onSundialMark` fires once when the clock crosses each `def.marks` `f`. `silenceAudioBeds` / reset clear the state. |

Apply at the repo root after 0001–0007: `git apply audio/v7/patches/v7-terrain/0008-l1-orbit-phase-hooks.patch`. No new audio files. `setAudioHooks(hooks)` already picks up the new impl from `v7audio.js`.

Debug: `__v7audio.l1.orbit` (`mode`, `intensity`, `az`, `u`, `drain`, `warm`, `pan`, `bp`). Tests: `tools/l1-offline-test.mjs` covers pre-init `setOrbit`, Act 2 quiet flips, Act 3 drain / lee duck / pendulum shift / gaze-pulse / East Ridge tick / faint post-resolve park, and silence after `l1Reset`.


## L1 rest-role duck for atmos and first-light ambience: patch `0009`

Measured on `playtest/v71/audio/mix.wav` (see `tools/mix-v71/README.md`): in the sun the L1 beds sit about 4.7 LU under the music, but while the room role is `rest` the music drops by 0.62/0.85 (−2.7 dB) and the beds did not, so they were within 2 LU of the music at the Dawn Shrine.

The first pass (`fbd4da3`) ducked the L1 atmosphere bus by 0.78 (−2.2 dB) while `setRoomRole('rest')` is active (`L1_REST_DUCK`, same 0.35 s ramp; `__v7audio.l1.gains.atmos`). Coder applied 0007 and 0008 on `l1-orbit` at 7714cb6, but that merge dropped the rest duck from the game copy of `v7audio.js` (the iOS `bedsBuilt` / `tryResume` gesture gate was kept). Three of our offline rest-role checks then failed against that copy.

The v7.1.1 recapture (`playtest/v711/audio/`) showed the duck is wired when the game is running our `v7audio.js`: atmos is 0.78 at rest and the music insert is 0.62 / 3200 Hz versus 0.76 / 9200 Hz walking. `music.ambience` (the first-light loop in `audio.js`, `AMB_GAINS['first-light']` = 0.30) is not on the atmos bus, so beds-to-music at rest did not change (`targetGain` stayed 0.30). Single LUFS beds-minus-music numbers also swing about 9 LU with the music loop's position and are not comparable between captures; prefer the octave-band `weights_db` or a phase-gated window (see `tools/mix-v71/README.md`).

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0009-rest-duck-atmos-and-ambience.patch` (against `origin/l1-orbit` 7714cb6, which already has 0007 and 0008; also applies to current `origin/l1-orbit` and `origin/main` at the time of writing) | `audio/v7/v7audio.js`, `game/audio.js` | Restores `L1_REST_DUCK` on atmos in the game copy without touching `bedsBuilt`. Adds `music.setAmbienceDuck(mul, tau)`: a dedicated `ambDuck` gain after each ambience loop's own level and before the shade muffler (`bus.gain` / low-pass) and the master volume/mute. `applyMusicShape` ramps it to 0.78 during `setRoomRole('rest')` and back to 1 afterwards, same 0.35 s curve. `music.ambience.targetGain` stays 0.30; `duck` / `duckedGain` (0.234 at rest) and `music.levels.ambienceDuck` report the mul. Also sets `window.LUMEN_MUSIC` so v7audio can bind if `__game.music` is not up yet. |

Apply at the repo root on `l1-orbit` (or a tree at 7714cb6): `git apply audio/v7/patches/v7-terrain/0009-rest-duck-atmos-and-ambience.patch`. No new audio files. Do not lower `AMB_GAINS['first-light']` as part of this change; the rest duck is the role fix. The existing 0.30 → 0.24 trim remains a listen-first recommendation, not this patch.

The shade muffler, mute, and volume slider are left alone: rest and shade multiply if both apply. World xfades still use `AMB_GAINS`. Offline/demo pages without `audio.js` no-op `duckMixerAmbience`. Tests: `tools/l1-offline-test.mjs` against a 7714cb6 root with 0009 applied checks atmos 1 / 0.78 / 1 and that `setAmbienceDuck` is called with 0.78 then 1.



## L1 Pasture Latch click: patch `0010`

**Playtest finding (v7.1.3 · 985947c, `playtest/v713/audio/`):** the Pasture Latch `lever.mp3` click sits under the bed (−34.4 dB RMS against −32.4 for the bed in the 0–0.34 s window), while the following `open.mp3` chime is about 10 dB louder. The capture's true peak is −7.6 dBFS on the 74 s full take and −10.9 dBFS on the 45 s excerpt.

Other `lever` uses must not move: L2's Elder Canopy root-bell and the Sundial Temple lever still play `sfx: 'lever'` at gain 0.48 (`tests/audio-batch1.mjs` asserts the root-bell cue is `lever`).

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0010-l1-pasture-latch-click-gain.patch` (against current Coder `origin/main` 82606ad / v7.2.1, which already has 0007–0009; does not apply cleanly to `origin/l1-orbit` because the batch tests have drifted) | `sfx.js`, `levels-v7.js`, `tests/audio-batch1.mjs`, `tests/audio-batch2.mjs` | New `latch` cue: same `lever.mp3`, gain 0.64 (+2.5 dB). Only the hand-built L1 Pasture Latch interactable uses it. Synth fallback if the file is still loading. Batch 1/2 now expect 20 loaded samples (the extra key shares `lever.mp3`; no new asset). |

Apply at the repo root on `main`: `git apply audio/v7/patches/v7-terrain/0010-l1-pasture-latch-click-gain.patch`. No new audio files, no ElevenLabs spend.

Peak check (v7.1.3 excerpt, lever aligned at wav 36.145 s = log 41.856 − 5.7 s origin): the isolated click component is −20.2 dBFS; +2.5 dB puts it at −17.7. The latch window's sample peak is the open chime (−8.4, −8.0 after the louder lever tail). Both stay under −6 dBFS. Global peak is still the later bell / drink, not this click.

## L1 sundial Clear and Go ticks: patch `0011`

Optional SOUND-L1 items (design/levels `729c9c4` v7.1.2 and `af78c98` v7.1.4). Cheap: existing `orrery-tick` / `eclipse-release` plus synth fallbacks; no new hook and no game-side change beyond this v7audio patch. East Ridge remains keyed off `/ridge/i` only.

| Mark | `f` | Cue |
|---|---|---|
| Crossing | 0.31 | Silent (unchanged). |
| Clear | 0.41 | Optional: quieter gold go tick (`orrery-tick` at 0.12, slightly brighter). Keyed off `/^clear$/i`, not `/ridge/i`. |
| East Ridge | 0.47 | Unchanged: `/ridge/i`, `orrery-tick` at 0.20. |
| Lee | 0.49 | Silent (the violet tick stays quiet). |
| Go | 0.52 | Optional: softer tick (`orrery-tick` at 0.09) plus a soft veil release (`eclipse-release` at 0.12) as `act3RidgeGate` dissolves. Keyed off `/^go$/i` (the v7.1.4 label; no colour/index hook change). |

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0011-l1-sundial-clear-and-go-ticks.patch` (against `origin/main` 82606ad; also applies to `origin/audio` `v7audio.js`) | `audio/v7/v7audio.js` | The optional Clear and Go cues above. |

Apply at the repo root on `main`: `git apply audio/v7/patches/v7-terrain/0011-l1-sundial-clear-and-go-ticks.patch`. No new audio files. Tests: `tools/l1-offline-test.mjs` covers Crossing silent, East Ridge tick, Clear tick, Lee silent, Go tick.


## Orbit beds follow music volume and mute: patch `0012`

**Playtest finding (v7.2):** the post-win orbit trace bed played through Mute. It measured about −54 dBFS while muted, against −92 dB in v7.1.3.

**Root cause (v7audio.js, not a missing hook):** `buildOrbit()` connected the drain master (via the panner) and the warm layer straight to `bedBus`. The L1 layers go through `L1.nodes.vol`, which `readMusicVol()` / `updateL1Vol()` drive from the volume slider and Mute (same `volume^2` curve as `audio.js`). The orbit drain, the post-win trace, and the warm lee air never saw that gain, so they kept speaking at full bed level. Level-menu pause (`bedBus.gain`) and the 150 Hz phone-band HPF were already downstream and still apply.

The game build on `origin/main` (v7.2.1) does not keep a separate copy of this file: `game/audio/v7` is a symlink to `../../audio/v7`. The patch still goes against that tree so Coder can apply it without merging all of `audio`.

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0012-orbit-beds-follow-music-mute.patch` (against `origin/main` 82606ad / v7.2.1; applies on top of 0011) | `audio/v7/v7audio.js` | Dedicated `ORBIT.nodes.vol` after the drain panner and the warm layer, before `bedBus`. `updateL1Vol()` ramps it with the L1 vol node. Mute is honored even in an OfflineAudioContext (`setMusicMute` for tests). Shade muffling and pause are unchanged. |

Apply at the repo root on `main`: `git apply audio/v7/patches/v7-terrain/0012-orbit-beds-follow-music-mute.patch`. No new audio files, no ElevenLabs spend. Tests: `tools/l1-offline-test.mjs` mutes a parked post-win orbit trace and checks the render is silent in that window.


## L1 shade-finger cues: patch `0013`

**Playtest finding (preview `l1-shade-fingers` @ 923870b, report on `playtest`):** when Foto idles 3 s near a hero oak, only one `creep.mp3` plays at stir start. The close (0.7 s) and the hold/drain have no cue, and there is no release sound. `creep.mp3` is the existing Batch 1 game SFX (gain 0.52 in `sfx.js`), not a v7audio finger cue; 38% of its energy is under 150 Hz, so on phones — and on Mobile quality, where the reaching hand is a faint blur (alpha 0.5) — the warning is weak. No mix.wav was captured (nothing new to listen to). The finger look is not touched.

States in `game/fingers.js` (`FINGER_TIMING`: linger 3, stir 2.4, close 0.7, hold 2, retract 1.2, cooldown 3.5): `idle` → `stir` (`onStir`, was `sfx('creep')`) → `close` (`onClose`, was unwired) → `hold` → `retract` (`onRelease`, new) or escape during `stir` also goes to `retract`. The Stile cutscene reach at t > 2.6 s is a scripted `stir` (also used `sfx('creep')`); `endCine()` retracts and now shares `onRelease`.

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0013-l1-shade-finger-cues.patch` (against `origin/l1-shade-fingers` c2efc99 / pass 8c; also applies to the tested preview 923870b). Does not apply to `origin/main` (no finger code yet). | `audio-hooks.js`, `fingers.js`, `main.js`, `l1-fingers.js`, `audio/v7/v7audio.js` | New hook `onShadeFinger(phase, pan?)` with phases `stir`, `close`, `release`. Three sfx-bus cues (audible while music is muted; 150 Hz HPF; no shade/master writes). Stir: short `umbral-drink` unfurl (gain 0.36, faded after 0.45 s) plus a mid breath; close: soft mid snap + quiet `orrery-tick`; release: `cloud-wind` exhale (rate 0.72). Synth fallbacks if a file is still loading. |

Apply at the repo root on `l1-shade-fingers`: `git apply audio/v7/patches/v7-terrain/0013-l1-shade-finger-cues.patch`. No new audio files, no ElevenLabs spend. Tests: `tools/l1-offline-test.mjs` fires all three phases (including while music is muted) and checks they are audible.

Measured offline (sfx bus, 150 Hz HPF, music muted): stir RMS −29.5 dBFS / peak −17.1; close −34.8 / −22.5; release −36.7 / −22.7. The old `creep.mp3` at gain 0.52 is −30.7 dB RMS in the 150–8 kHz band, but 38% of its full-band energy sits under 150 Hz (synth fallback is a 110→82 Hz sawtooth), so phones lose most of it. The new stir is almost all mid-band and about as loud in that band as creep's whole file, with a higher usable peak. All three stay under −6 dBFS.

## L1 shade-finger mix pass: patch `0014`

**Playtest finding (preview `l1-shade-fingers` @ 078f108, Pixel 7 recapture, report on `playtest`):** timing of the 0013 cues is within 11 ms, with no doubles or clips (take peak −9.0 dBFS). Isolated 300 ms peaks: stir −26.9, close −31.0, release −29 to −33 dBFS, versus old creep −23.6, warn −22.5, die −21.8. In a real grab the close sits only about 6 dB over the bed and is partly masked; the hold/drain has no cue.

`game/audio/v7` is still a symlink to `../../audio/v7`, so this is a `v7audio.js`-only change (no new hooks, no `fingers.js` / `main.js` edits). Patch `0014` is written against `origin/l1-shade-fingers` 078f108 (current tip `794b4f6` is a stamp of that preview and has the same `v7audio.js`) so Coder can apply it without merging the whole `audio` branch. The same cue edits are mirrored in `audio/v7/v7audio.js` on `audio`.

ffmpeg / octave-band read of `playtest/preview078f108/audio/mix.wav` (10.304 s, 48 kHz stereo, one idle grab at the spine oak). The wav is aligned at stir hook = 1.50 s from the left-panned mid onset (take pan −0.7); close 3.90, hold 4.60, release 6.61, matching the take spans (stir 2.40, close 0.70, hold 2.01, release at +5.110). File true peak −10.3 dBFS, integrated −26.8 LUFS, LRA 3.0 LU.

| Phase window (mix local time) | Momentary LUFS | RMS dBFS | 300 Hz–4 kHz dBFS | Notes |
|---|---|---|---|---|
| Bed (0.20–1.20) | −32.3 | −36.8 | −41.5 | Pre-stir floor |
| Stir attack (1.58–2.00) | −23.2 | −25.3 | −29.2 | Energy in the 250–500 Hz bands |
| Pre-close bump (3.60–3.85) | −30.2 | −32.3 | −31.3 | 1 kHz-dominant (−31.9); +10 dB over the bed in 300 Hz–4 kHz |
| Close attack (3.90–4.25) | −28.8 | −32.4 | −34.8 | Only +6.7 dB over the pre-stir bed mid; **−3.4 dB vs the bump** (the bump is louder, −6.7 dB in the 1 kHz band) |
| Hold mid (5.10–6.10) | −26.2 | −27.3 | −37.8 | No designed mid cue; the louder RMS is low-frequency bed energy |
| Release attack (6.71–7.11) | −24.3 | −25.9 | −33.5 | Mixed with bed; use the isolated peaks for cue level |

The designed stir envelope is already short (iso audible 0.66–0.89 s), so at +2.4 s the drink buffer has ended. The masker at close is a 200 ms mid bump 0.24 s before the sting, strongest at 1 kHz, not the same 250–500 Hz shape as the stir attack. Whether that bump is an unfaded drink tail or a bed event, the close sting does not clear it. After 0014 the stir fades from 0.22 s (tau 0.08) and is hard-ducked when close fires, and the sting is +8 dB so it sits with the old creep peak and above that bump.

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0014-l1-shade-finger-mix.patch` (against `origin/l1-shade-fingers` 078f108 / current tip). Does not apply to `origin/main` (no finger cues yet). | `audio/v7/v7audio.js` only | Close sting +8 dB (peaks stay under −6 dBFS). Release +4 dB. Stir tail shortened and ducked into close. Very quiet mid hold shimmer (band-passed noise + sine, sfx bus) scheduled 0.70 s after close, auto-ends after the 2 s hold or on release / a new stir. Same mute/HPF rules as 0013. No new assets, no ElevenLabs spend, no new hook. |

Apply at the repo root on `l1-shade-fingers` (0013 already applied): `git apply audio/v7/patches/v7-terrain/0014-l1-shade-finger-mix.patch`. Because `game/audio/v7` is a symlink, that is enough. Tests: `tools/l1-offline-test.mjs` checks stir decay before close, the lifted close and release stay under −6 dBFS, and the hold shimmer is audible but quieter than the close, all with music muted.

Measured offline after 0014 (sfx bus, 150 Hz HPF, music muted): stir RMS −34.2 dBFS / peak −18.0 (shorter envelope than 0013; peak about the same); close −26.8 / −14.6 (exactly +8.0 dB RMS vs 0013's −34.8 / −22.5); hold shimmer −43.0 / −30.7 (about 16 dB under the close, mid-band, enough to tint the drain without competing); release −33.5 / −19.0 (about +3 to +4 dB vs 0013's −36.7 / −22.7). Render peak −10.2 dBFS. All stay under −6 dBFS. The stir tail before close is −91 dBFS (down from the stir body by more than 50 dB).

## L1 shade-finger mix pass: patch `0015`

**Playtest finding (preview `l1-shade-fingers` @ ae537b4, Pixel 7 recapture of 0014, report on `playtest` 2d130e9):** timing intact, no doubles or clips, take peak −9.2 dBFS (ffmpeg true peak −9.6). In the 300 Hz–4 kHz band of the real grab, close went from −35.1 to −30.9 dBFS (+4.2 vs 078f108) and only +0.9 dB over the bump before it. Isolated close +7.0 dB, release +3.8 dB. The hold shimmer existed but sat under the bed and was effectively inaudible.

`game/audio/v7` is still a symlink to `../../audio/v7`, so this is a `v7audio.js`-only change (no new hooks). Patch `0015` is written against current `origin/l1-shade-fingers` (ae537b4 / stamp `3ed5c02`, which already has 0014).

ffmpeg of `playtest/preview56a7053/audio/mix.wav` (10.304 s, 48 kHz stereo, one idle grab at the spine oak, master-bus tap). Integrated −27.0 LUFS, LRA 1.5 LU, true peak −9.6 dBFS. Mix local time, stir hook ≈ 1.50 s (left-panned mid onset), close 3.90, hold 4.61, release 6.60.

| Phase window | Momentary LUFS | RMS dBFS | 300 Hz–4 kHz | 400 Hz–2 kHz |
|---|---|---|---|---|
| Bed (0.20–1.20) | −32.2 | −36.7 | −40.7 | −41.0 |
| Stir attack | −24.7 | −27.1 | −34.7 | −36.2 |
| Stir tail (last 0.5 s) | −29.9 | −34.0 | −39.0 | −39.3 |
| Close attack (0–0.35 s) | −25.6 | −27.0 | −29.9 | −30.3 |
| Hold mid | −27.7 | −28.3 | −38.2 | −38.7 (+2.3 dB over the bed; not a clear mid cue) |
| Release attack | −26.5 | −26.7 | −33.1 | −39.6 |

Playtesting's 300 ms peak figures (300 Hz–4 kHz) are the ones to compare against 078f108: close −30.9, bump −31.8 (+0.9), hold −34.7. The close already cleared the designed stir tail (last 0.5 s of stir is −6.1 dB under the stir peak). The remaining problem is the bed under the sting, and a shimmer that does not clear the bed's 400–500 Hz energy.

| Patch | Files | What |
|---|---|---|
| `v7-terrain/0015-l1-shade-finger-close-duck.patch` (against `origin/l1-shade-fingers` ae537b4 / current tip). Does not apply to `origin/main`. | `audio/v7/v7audio.js` only | Close sting +2 dB on top of 0014 (about +10 dB vs 0013). A dedicated `bedCueDuck` / music-insert `cueDuck` ramps the L1 beds and day theme −3.5 dB for ~0.6 s under the close (0.10 s in, 0.38 s hold, 0.20 s back), sitting after music volume/mute and the rest-role atmos duck, and before the shade muffler. `music.ambience` is composed as `restMul * closeDuck` via `setAmbienceDuck` (does not write `bus.gain` or `master.gain`). Hold shimmer moved to a narrower ~1.3 kHz band and lifted to sit about 3–4 dB over the bed in 400 Hz–2 kHz. No new assets, no ElevenLabs spend, no new hook. |

Apply at the repo root on `l1-shade-fingers` (0014 already applied): `git apply audio/v7/patches/v7-terrain/0015-l1-shade-finger-close-duck.patch`. Because `game/audio/v7` is a symlink, that is enough.

Measured offline after 0015 (sfx bus, 150 Hz HPF): close RMS −24.9 dBFS / peak −12.6 (exactly +2.0 dB vs 0014's −26.8 / −14.6); in context with L1 beds up, close peak −12.3 dBFS, under −6. Isolated hold shimmer 400 Hz–2 kHz −38.6 dBFS; with L1 beds it sits **+3.9 dB** over the bed in that band (hold −35.5, bed −39.4). The −3.5 dB bed duck is 0.668 during the close window and returns to 1 as hold begins; mute stays down; rest-role atmos stays 0.78 and ambience is `0.78 × 0.668`. Render peak −9.7 dBFS.

Predicted in-grab 300 Hz–4 kHz close (using playtest bed −32.5 and isolated close −31.7, then +2 dB on the cue and −3.5 dB on the bed): combined about −28.8 dBFS, **+3.0 dB** over the unducked bump (−31.8) and **+7.2 dB** over the ducked bed, vs 0014's +0.9 dB close-vs-bump. Predicted hold 400 Hz–2 kHz on the recapture bed (−41.0) is about **+4.4 dB**.

## Level 1 (First Light): `setAmbienceGain`, `setDreadMotif`, `onRelightResolve`

Matches `design/levels/v7/grounded/SOUND-L1.md` and the `def.events` in `L1.json` / `triggers.js` (`ambience` and `audio` actions): the game calls these through `callAudioHook`, and `v7audio.js` registers them in `hooks`, so `setAudioHooks(hooks)` is all the wiring needed (the no-op defaults in `audio-hooks.js` are already on `v7-terrain`).

| Hook | Args | Beat and values | What you hear |
|---|---|---|---|
| `setAmbienceGain(level, fadeSec)` | `level` 0..1 (meadow bird and air level), `fadeSec` default 3 | `b1_dawn` `(1)`; `b3_quiet_rise` `(0, 1.5)`; `b6_relight_resolve` `(0.35, 1.5)` | Birds (loop, low-pass closing from 12 kHz to 2.2 kHz) fade to an exact zero over `fadeSec`; the warm meadow air (vale loop, 450–5500 Hz) starts draining at 60% of the fade and takes about twice as long, and gets thinner and darker as it goes. At 0.35 they come back faint. |
| `setDreadMotif(level, fadeSec)` | `level` 0..1, `fadeSec` default 3 | `b1` `(0)`; `b3` `(0.35, 3)`; `b4` `(0.65, 2)`; `b5` `(0.9, 1.5)`; `b6` `(0.2, 2)` | A hollow Ab3 root with a D4 tritone and a slow Eb4 → D4 → Ab3 phrase (9.6 s cycle, stereo delay), all above 200 Hz, with a bowed-glass bed under it. Level drives loudness (`0.052 * level^0.75`), brightness (low-pass 440 → 1450 Hz) and how many voices are awake (the phrase wakes at 0.28, the F#4 shimmer at 0.8). Above 0.55 two competing suns pulse and taut air joins (the two-suns layers). The day music darkens a little with the level. A step up of 0.2 or more after the first rise adds one soft shadow hush (`l1-shadow-sweep.mp3`). The first rise has no stinger. |
| `onRelightResolve()` | none | `b6_relight_resolve` (fires after the `ambience` action) | The tension layers clear in 0.45 s and the dread dips so the warm chord (`good-sun-resolve`) blooms; 1.85 s later one slow ghost sigh plays and the dread settles to a faint lingering trace (about 14 dB under the music, easing to 0.82x over 20 s so it never fatigues the end card) as the hook for later levels. If the dread level was 0 it is set to 0.2 so the trace always plays; afterwards `setDreadMotif(0)` (or `b1_dawn`) unlatches the resolve. Latched: a second call does nothing. The game's call order (`ambience` action `(0.35)` + `(0.2, 2)`, then `onRelightResolve`) and the reverse both work; before `init()` or while the context is suspended the state is kept and applied when audio is live. Shares the `resolve` cooldown with `onLevelResolved`, so the chord never plays twice if the goal also calls `onLevelResolved()`. |
| `l1Reset(fadeSec?)` | default 0.6 | Leaving L1 or restarting it | Everything fades out and the L1 bed graph is torn down (the other levels pay nothing). Safety net inside `v7audio.js`: when `#lvlCardT` changes to a level other than First Light, it calls this itself. `b1_dawn` on a restart also clears the resolve latch. Called by `triggers.js reset()` with patch `v7-terrain/0006`. |

Notes for Coder:

* Mute (`M`) and the volume slider follow: the L1 layers use the same `volume^2` curve as `audio.js` (read from `#vol` / `#muteBtn`), so they are music, not SFX. The level-menu pause and the tab-hidden fade apply to them too. The `onRelightResolve` chord and the shadow hush play on the sfx bus.
* The built-in `ambience/first-light.mp3` in `audio.js` keeps playing (a quiet low breeze, about 10 dB under the music). After patch `0009` it shares the rest-role duck (0.78) via `music.setAmbienceDuck`, upstream of the shade muffler and master volume/mute; `targetGain` stays 0.30. Draining or filtering it on the relight itself (when the birds and air have gone and this loop is what is left) is still a separate `ambience` action / insert, not part of 0009.
* Samples load lazily on the first L1 hook (`sfx/l1-dawn-birds.mp3`, `sfx/l1-dread-bed.mp3`, `sfx/l1-shadow-sweep.mp3` and `../ambience/vale.mp3`, relative to `audio/v7/`). Until they arrive, and in the standalone build, the birds are a zero-asset synth chirp scheduler and the dread is the synth alone. Copy the three new `sfx/l1-*.mp3` files with the folder.
* Debug handles: `__v7audio.l1` (state and live gains), `__v7audio.l1Log` (every L1 hook call with `applied`), `__v7audio.clearL1Log()`, `__v7audio.hooks.setDreadMotif(...)`.
* Tests: `tools/l1-live-test.mjs <game-root>` (real engine: hooks, mute, fades, resolve latch, reset, card change), `tools/l1-offline-test.mjs` (pre-init hooks, restart and resolve sequences, NaN-free render), `tools/l1-level-test.mjs <v7-terrain root>` (the real First Light level driving the hooks), `tools/l1-mix.mjs` + `tools/l1-mix-analyze.py` (offline timeline loudness and phone-band split).

Measured offline at default volume (music about -28.5 LUFS): dawn birds and air about -37 LUFS momentary (-9 dB under the music), dread `0.35` -38, `0.65` -35, `0.9` -30 (momentary, all energy above 150 Hz), faint trace -42.5 momentary / -44.5 integrated. The graph is staged so a cheap L1 pays only for what has started: birds and air at the first hook, the dread voices at the first level above 0, the two-suns layers above 0.55. Nobody has listened to these on a phone speaker yet.

### ElevenLabs files for L1 (410 credits of the 1,500 ceiling)

| File | Credits | Use |
|---|---|---|
| `sfx/l1-dawn-birds.mp3` | 220 | birds loop: raw take high-passed at 1.6 kHz, gated to the chirps, 2 s loop crossfade |
| `sfx/l1-dread-bed.mp3` | 160 | bowed-glass tone, played +74 cents (on Ab5) under the synth motif |
| `sfx/l1-shadow-sweep.mp3` | 30 | soft shadow hush, band-passed 220–3200 Hz |

Raw takes and the credit ledger: `l1-credits.json`, processing: `tools/postprocess-l1.py`, `l1-postprocess-report.json`.
