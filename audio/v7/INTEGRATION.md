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
| `setRoomRole` | `('rest' \| 'combine')` | On room change. Also call `setRoomRole('default')` or `setRoomRole(null)` for ordinary rooms (accepted by the module; please do this or rest/combine will stick). Lamp waits should coerce to `'rest'`. | Filter + gain on the music insert: calmer in rest, fuller in combine. |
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

Prefer an explicit kind (`hourgate-close`, `bridge-fade`, `pool-leave`, `bough-hiss`) over relying on `eta` heuristics.

`sfx('warn')` stays as a **fallback** only when there is no typed cue. Do not fire `warn` and a character cue together.

## Extra helpers (not in `setAudioHooks`’s official list)

| Function | Why |
|---|---|
| `onLampRest()` | If Foto walks in and presses E within 2 s, call this when `sfx('lamp-rest')` fires (or skip `onLampArrive` instead). It fades the quiet settle so only the rest confirmation plays. |
| `onLevelResolved()` | Call from `levelDone()` **alongside** `sfx('chime')` on levels that are not the L8 relight. L8 should call `onRimeLanternRelight()` only; that hook already sequences the shared resolve. |
| `setSurgeTension(0..1)` | Manual L6-style tension on the music insert. `kind: 'front'` already pulses this. |
| `setGazePan(pan)` | If you have a pan value separate from `setGaze`. `onMoverTelegraph` already pans one-shots from `dir`. |

## Files in this folder

| File | Role |
|---|---|
| `v7audio.js` | Hook impl, synth fallbacks, sample playback |
| `demo.html` | One button per cue |
| `check-spectrum.mjs` | Phone-band energy check |
| `sfx/*.mp3` | 19 generated character SFX (prefer these when loaded) |
| `cloud-wind.mp3` | 0-credit fallback wind swell |
| `blacktwin-wind.mp3` | 0-credit fallback black-twin (used only if the generated cloud-wind is not loaded) |
| `lamp-settle.mp3` | Quieter, slightly quicker `lamp-rest` (no generated replacement) |
| `moonpetal-chime.mp3`, `hourgate-open.mp3`, `brazier-whoomp.mp3`, `good-sun-resolve.mp3`, `rime-lantern.mp3` | 0-credit fallbacks if the matching `sfx/` file is missing |

When `sfx/cloud-wind.mp3` is loaded, the black-twin cue is a reversed, darker transform of that buffer (rate 0.80, 1450 Hz low-pass, 320 Hz peak, gain 0.38), not the reuse `blacktwin-wind.mp3`.

All delivery files are mono MP3, 48 kHz, 96 kbps, well under 3 MB. If a file fails to load, the same cue is synthesized.

## Existing mixer cues to keep

`sfx('chime')`, `sfx('lamp-rest')`, `sfx('rekindle')`, `sfx('die')`, `sfx('open')` / `sfx('tick')` for sundial events that are not hour-gates, `sfx('creep')` as a generic shade-creep fallback, jump / land / footsteps / lever / crystal-turn / beam-hit. Low-light should move from `meter < 40` `sfx('warn')` to `setTimeToDark`.

On `origin/v7-engine` @ 5d7b619, `w.v7.onTelegraph(fn)` already exists but currently emits only eclipse events as `{ kind, id, inSec, f0, f1, text }`. Please adapt that to `hooks.onMoverTelegraph(type, dir, eta, kind)` when you wire `setAudioHooks`.
