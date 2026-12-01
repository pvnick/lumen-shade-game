# Lumen v7 Audio Plan (Draft)

> **Status:** Planning draft only — **no audio generated, 0 credits spent.** No ElevenLabs generation may run without Paul's explicit go-ahead.  
> **Delivery target:** MP3, 48 kHz, 96 kbps (SFX mono, peak-normalized to `-3 dBFS` with true-peak limiter; loops/ambience stereo `-20 LUFS`; music stereo `-18 LUFS`). Per-file Worker ceiling: `3 MB`.  
> **Tone guardrail:** Darkness has wrongly risen to stand as light's equal; light is rightfully supreme, and Foto restores that order. Tension stays implied and subtle. All audio is mystical, dreamy, and strictly instrumental—no vocals, no wordless choir, and no human voice or human breath (air movement is always wind or a draft through stone/hollows).

---

## 1. Existing Mixer Baseline (Unchanged Facts)

- **SFX bus (`0.9`):** Routes straight to destination; music mute (`M`) does **not** mute SFX. All gameplay telegraphs, hazard cues, burning alerts, and progression stingers route here unless explicitly noted as musical beds.
- **Music + ambience muffler bus:** Per-world day music, global `night.mp3`, and per-world ambience pass through a bus that ducks to `0.35` and low-passes `18 kHz → 650 Hz` in shade.
- **Unmuffled shade path:** `shade.mp3` (`shade-v3a`) and the existing synth drone (`36–82 Hz` fundamentals—too low for phones; see §6) bypass the shade muffler to master.
- **Master volume default:** `0.6`.

---

## 2. Audio Hooks: Found in Code vs. Proposed for Coder

### 2.1 Existing Hooks (Found in `v7-engine @ 03f6f5d`, `main` / `integrate-audio`)

| Hook / Call | Current Trigger | v7 Action |
|---|---|---|
| `sfx('warn')` | `updateTelegraphs` on new `W.warns` key (`playOrQueueCue`); **also** `lowWarnLatched` when `meter < 40` | Keep for generic fallback warns only; **remove** `meter < 40` trigger (replaced by C-P5 `low-light-pulse` via `setUmbralState`) |
| `sfx('creep')` | Foto's spot enters deep shade in `~2.5 s` | Keep for standard good-sun shadow creep |
| `sfx('tick')` | Sundial countdown `≤ 3.2 s`, non-go timed events | Keep for sundial ticks |
| `sfx('open')` | Gate/bridge appears or sundial event becomes `"go"` | Keep for generic gates; hour-gates use dedicated bell hooks |
| `sfx('lamp-rest')` | Pressing `E` to rest at a lamp | Keep; coalesce with proposed `onLampArrive` (2 s cooldown) |
| `sfx('chime')` | `levelDone()` | Replace or layer with shared `sun-resolve` stinger |
| `sfx('rekindle')`, `sfx('die')`, `jump`, `land`, `footstep-*`, `lever`, `crystal-turn`, `beam-hit` | Existing gameplay events | Unchanged |
| `music.update(dayAmt, shade, drain, state)` | Continuous mixer loop (`'won'`/`'levelwon'` zeros shade & drone) | Extend with room-role intensity & eclipse ducking |

### 2.2 Proposed New Hooks (**Proposed** — Not Yet Implemented in Code)

| Proposed Hook Signature | Label | Firing Condition & Payload |
|---|---|---|
| `audio.onMoverTelegraph(moverType, phase, meta)` | **Proposed** | Phase 2 mover telegraph firing `2.5–3.0 s` before a mover reaches any walkable cell (or exact offsets: louvre `1.0 s`, light-bridge fade `1.5 s`, hour-gate close `3.0 s`). `meta`: `{ pan: -1..1, dist, id, duration }` |
| `audio.setUmbralState({ dist, inside, timeToDark })` | **Proposed** | Continuous/throttled update: `dist` (meters to nearest umbral wall, active `≤ 6 m`), `inside` (bool), `timeToDark` (seconds remaining, C-P5 triggers at `≤ 4.0 s` or `inside === true`) |
| `audio.onEvilSunExposure(active, intensity)` | **Proposed** | Coder Q#5 hook: fires when Foto enters/exits evil-sun exposure (`intensity` `0..1`) so phones on Low get immediate audible feedback |
| `audio.onLampArrive(lampId)` | **Proposed** | Fires once when Foto enters a room lamp's safe radius (ignored if lamp was active `< 2 s` ago) |
| `audio.setFastForward(active, mode)` | **Proposed** | Fires on `waiting` (12× wait) or `sunSkip` (`mode: 'wait' \| 'skip'`) start and end |
| `audio.setRoomRole(role)` | **Proposed** | Room pacing tag: `'rest' \| 'normal' \| 'combine'` (lamp waits temporarily coerce to `'rest'`) |
| `audio.setEclipseState(phase, progress)` | **Proposed** | `phase: 'none' \| 'approach' \| 'swell' \| 'release'`, `progress: 0..1` |
| `audio.setBrazierState(litCount, totalCount, justLitIndex)` | **Proposed** | Updates active tug-of-war brazier chords (`0..totalCount`) and triggers ignition whoomp when `justLitIndex != null` |
| `audio.setGazeState({ active, proximity, inLee, pan })` | **Proposed** | Continuous gaze wedge proximity (`0..1`) and `inLee` bool (immediate silence when behind a pillar) |
| `audio.onRimeLanternRelight()` | **Proposed** | L8 finale moment when the Rime Lantern is relit |

---

## 3. v7 Cue Plan Tables

Credit estimates use billed `eleven_text_to_sound_v3` rates from `MANIFEST.md` (~10–12 credits/s, 5 cr floor).  
**Minimal batch = 0 ElevenLabs credits** (100% asset reuse + WebAudio synthesis).  
**Full batch = 19 short SFX on `eleven_text_to_sound_v3` (~388 credits)**; continuous, tempo-scaled, or reversed cues remain WebAudio/reuse even in the full batch.

### 3.1 S1 — Umbral Walls & Low-Light Urgency

| Cue ID | Filename (Full Batch) | Hook & Timing Offset | Loop | Target Len | Minimal Source (0 cr) | Full-Batch Source | Bus & Gain |
|---|---|---|---|---:|---|---|---|
| `umbral-hum` | *(none — synth)* | **[Proposed]** `setUmbralState`: `dist <= 6 m`, gain rises smoothly as `dist → 0` | Yes | Continuous | WebAudio synth (§4.1) | **WebAudio synth** (§4.1), 0 cr | SFX (`0.00–0.28`) |
| `umbral-drink` | `sfx/umbral-drink.mp3` | **[Proposed]** `setUmbralState`: `inside === true` (fades in 120 ms, out 250 ms) | Yes | `2.5 s` | WebAudio synth (§4.1) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~28 cr | SFX (`0.36`) |
| `low-light-pulse` | *(none — synth)* | **[Proposed]** `setUmbralState`: `timeToDark <= 4.0 s` or `inside === true`; pulse accelerates `1.2 Hz → 3.2 Hz` | Pulsed | `0.28 s` / beat | WebAudio synth (§4.1) | **WebAudio synth** (§4.1), 0 cr | SFX (`0.42`) |

### 3.2 S2 — Mover Telegraphs (13 Mechanics) + Evil-Sun Burning

| Cue ID | Filename (Full Batch) | Hook & Timing Offset | Loop | Target Len | Minimal Source (0 cr) | Full-Batch Source | Bus & Gain |
|---|---|---|---|---:|---|---|---|
| `mover-cloud-wind` | `sfx/cloud-wind.mp3` | **[Proposed]** `onMoverTelegraph('cloud', 'approach')`, `2.5–3.0 s` ahead | No | `2.2 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~24 cr | SFX (`0.34`) |
| `mover-bough-creak` | `sfx/bough-creak.mp3` | **[Proposed]** `onMoverTelegraph('bough', 'apex')`, at end of each swing (`~2.5 s` before sweep) | No | `1.1 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~13 cr | SFX (`0.38`) |
| `mover-bough-hiss` | `sfx/bough-hiss.mp3` | **[Proposed]** `onMoverTelegraph('bough', 'cross')`, as shadow crosses walkable path | No | `1.4 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~16 cr | SFX (`0.32`) |
| `mover-tide-swell` | `sfx/tide-swell.mp3` | **[Proposed]** `onMoverTelegraph('tide', 'swell')`, `2.5–3.0 s` before surge | No | `2.2 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~24 cr | SFX (`0.38`) |
| `mover-tide-ebb` | `sfx/tide-ebb.mp3` | **[Proposed]** `onMoverTelegraph('tide', 'ebb')`, on ebb onset | No | `1.6 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~18 cr | SFX (`0.30`) |
| `mover-moonpetals` | `sfx/moonpetals.mp3` | **[Proposed]** `onMoverTelegraph('moonpetals', 'open')`, as petals open at dusk | No | `1.4 s` | Reuse `sfx/beam-hit.mp3` (`rate 1.32`, gain `0.24`, HPF `600 Hz`) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~16 cr | SFX (`0.36`) |
| `mover-orrery-tick` | `sfx/orrery-tick.mp3` | **[Proposed]** `onMoverTelegraph('orrery', 'tick', {pan})`, per rib step (`2.5–3.0 s` ahead), stereo panned | No | `0.55 s` | Reuse `sfx/tick.mp3` (`rate 0.68`) + `sfx/lever.mp3` first 140 ms | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~7 cr | SFX (`0.34`, panned) |
| `mover-louvre-rattle` | `sfx/louvre-rattle.mp3` | **[Proposed]** `onMoverTelegraph('louvre', 'pre-open')`, `1.0 s` before span opens | No | `0.9 s` | Reuse `sfx/lever.mp3` (`rate 1.18`) + synth grit (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~11 cr | SFX (`0.40`) |
| `mover-hourgate-open` | `sfx/hourgate-open.mp3` | **[Proposed]** `onMoverTelegraph('hourgate', 'open')`, at gate open (`0 s`) | No | `1.5 s` | Reuse `sfx/open.mp3` + synth bell partial (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~17 cr | SFX (`0.42`) |
| `mover-hourgate-close` | `sfx/hourgate-close.mp3` | **[Proposed]** `onMoverTelegraph('hourgate', 'pre-close')`, `3.0 s` before gate closes | No | `1.4 s` | WebAudio synth 2-tone descending bell (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~16 cr | SFX (`0.44`) |
| `mover-eclipse-note` | *(none — synth)* | **[Proposed]** `setEclipseState('approach' \| 'swell', progress)`, as black disc nears | Yes | Continuous | WebAudio synth + music bus duck (§4.2, §5.1) | **WebAudio synth** + music duck (§4.2), 0 cr | Music (`0.32`) |
| `mover-eclipse-swell` | `sfx/eclipse-swell.mp3` | **[Proposed]** `setEclipseState('swell')`, as umbral walls swell (`2.5–3.0 s` lead-in) | No | `2.0 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~22 cr | SFX (`0.44`) |
| `mover-eclipse-release` | `sfx/eclipse-release.mp3` | **[Proposed]** `setEclipseState('release')`, when eclipse releases | No | `1.8 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~20 cr | SFX (`0.38`) |
| `mover-front-drum` | `sfx/front-drum.mp3` | **[Proposed]** `onMoverTelegraph('front', 'surge')`, `2.5–3.0 s` before surge | No | `1.1 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~13 cr | SFX (`0.46`) |
| `brazier-ignite` | `sfx/brazier-ignite.mp3` | **[Proposed]** `setBrazierState(..., justLitIndex)`, immediate (`0 s`) on brazier light | No | `1.2 s` | Reuse `sfx/rekindle.mp3` (`rate 0.88`) + noise burst | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~14 cr | SFX (`0.46`) |
| `brazier-chord` | *(none — synth)* | **[Proposed]** `setBrazierState(litCount, totalCount)`, sustained per lit brazier | Yes | Continuous | WebAudio synth additive voices (§4.2) | **WebAudio synth** (§4.2), 0 cr | Music (`0.08`/voice, cap `0.28`) |
| `mover-bridge-shimmer` | *(none — synth)* | **[Proposed]** `onMoverTelegraph('bridge', 'active')`, while light-bridge plank is lit | Yes | Continuous | WebAudio synth (§4.2) | **WebAudio synth** (§4.2), 0 cr | SFX (`0.20`) |
| `mover-bridge-fade` | *(none — synth)* | **[Proposed]** `onMoverTelegraph('bridge', 'pre-off')`, `1.5 s` before bridge disappears | No | `1.5 s` | WebAudio synth (§4.2) | **WebAudio synth** (§4.2), 0 cr | SFX (`0.36`) |
| `mover-islet-rumble` | `sfx/islet-rumble.mp3` | **[Proposed]** `onMoverTelegraph('islet', 'rise')`, `2.5–3.0 s` as islet rises into reach | No | `2.0 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~22 cr | SFX (`0.40`) |
| `mover-blacktwin-wind` | *(reuses `cloud-wind.mp3`)* | **[Proposed]** `onMoverTelegraph('blacktwin', 'approach')`, `2.5–3.0 s` ahead | No | `2.2 s` | Reversed synth `mover-cloud-wind`, darker LPF | **Reuse/reverse** `sfx/cloud-wind.mp3` in WebAudio (`rate 0.80`, LPF `1.4 kHz`, resonant peak `320 Hz`), 0 cr | SFX (`0.38`) |
| `mover-gaze-whine` | *(none — synth)* | **[Proposed]** `setGazeState({active, proximity, inLee, pan})`, rises as wedge nears; `0` in pillar lee | Yes | Continuous | WebAudio synth (§4.2) | **WebAudio synth** (§4.2), 0 cr | SFX (`0.00–0.36`, panned) |
| `evil-sun-burn` | `sfx/evil-sun-burn.mp3` | **[Proposed]** `onEvilSunExposure(true, intensity)`, immediate (`0 s`) on entering evil exposure | Yes | `2.0 s` | WebAudio synth (§4.2) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~22 cr | SFX (`0.44`) |

### 3.3 S3 — Lamps, Fast-Forward, Pacing, Level Resolve & Finale

| Cue ID | Filename (Full Batch) | Hook & Timing Offset | Loop | Target Len | Minimal Source (0 cr) | Full-Batch Source | Bus & Gain |
|---|---|---|---|---:|---|---|---|
| `lamp-arrive` | *(reuses `sfx/lamp-rest.mp3`)* | **[Proposed]** `onLampArrive(lampId)` on entering lamp radius (`0 s`; 2 s cooldown against `sfx('lamp-rest')`) | No | `1.355 s` | **Reuse** `sfx/lamp-rest.mp3` (`rate 1.04`, gain `0.24`) | **Reuse** `sfx/lamp-rest.mp3` (`rate 1.04`, gain `0.24`), 0 cr | SFX (`0.24`) |
| `fast-forward-whoosh` | *(none — synth)* | **[Proposed]** `setFastForward(active, mode)` on `waiting` (12×) or `sunSkip` | Optional (`wait`) | `0.9 s` (`skip`) / held (`wait`) | WebAudio synth (§4.3) | **WebAudio synth** (§4.3), 0 cr | SFX (`0.26`) |
| `music-intensity` | *(none — bus DSP)* | **[Proposed]** `setRoomRole('rest' \| 'normal' \| 'combine')` + lamp wait | Yes | Continuous | Music bus filter + gain (§5.1) | **Music bus filter + gain** (§5.1), 0 cr | Music bus |
| `sun-resolve` | `sfx/sun-resolve.mp3` | **[Found]** `levelDone()` (replaces/augments `sfx('chime')`); `music.update(..., 'levelwon')` zeros shade/drone | No | `3.5 s` | Reuse `sfx/level-solved.mp3` + synth 4-note major-Lydian sun figure (§4.3) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~40 cr | SFX (`0.48`) |
| `rime-lantern-relight` | `sfx/rime-lantern-relight.mp3` | **[Proposed]** `onRimeLanternRelight()` in L8 finale (followed by `music.update(..., 'won')`) | No | `4.0 s` | Layer `rekindle.mp3` + `beam-hit.mp3` (+200 ms) + `level-solved.mp3` (+450 ms) + synth bloom (§4.3) | **ElevenLabs** `sfx` / `eleven_text_to_sound_v3`, ~45 cr | SFX (`0.54`) |

---

## 4. WebAudio Synthesis Specs (Coder-Ready, All Energy >150 Hz)

Every spec below puts primary audible energy in **`180 Hz – 3.5 kHz`** for phone speakers. Use `setTargetAtTime` / linear ramps on all gain changes to prevent clicks.

### 4.1 S1 Specs (Umbral & Low-Light)

- **`umbral-hum` (Full + Minimal, SFX bus):** Two detuned `triangle` oscillators (`185 Hz` and `277.5 Hz` = perfect 5th, detune ±4 cents) + subtle `sawtooth` (`370 Hz`, gain `0.15`) → `BiquadFilter(bandpass, 240→580 Hz scaled by closeness, Q=2.4)` → `GainNode`. Map `closeness = clamp(1 - dist/6, 0, 1)`; `gain = 0.28 * closeness^1.6`; slow LFO (`0.35 Hz`, depth `±18 Hz`) modulates filter cutoff.
- **`low-light-pulse` (Full + Minimal, SFX bus):** Scheduled double-thump ("lub-dub", `0 ms` and `+135 ms`). Each thump: `triangle` osc pitch-dropping `240 Hz → 165 Hz` over `110 ms` (2nd thump `290 Hz → 195 Hz`, `90 ms`) + short filtered noise click (`bandpass 650 Hz, Q=3.0, 22 ms`, gain `0.25` for phone crispness). Envelope: `attack 6 ms`, `decay 120 ms` to `0.001`. Cadence: `period = lerp(0.82 s, 0.30 s, 1 - clamp(timeToDark/4, 0, 1))`; when `inside === true`, lock fast floor `period = 0.32 s` and boost click `bandpass 820 Hz`.
- **`umbral-drink` (Minimal fallback, SFX bus):** White noise → two parallel `bandpass` filters (`520 Hz, Q=8` and `1,380 Hz, Q=10`) swept downward in a repeating `1.4 s` saw-LFO cycle (`-25%` pitch pull) + quiet `sine` beating pair (`311 Hz` & `316 Hz`, gain `0.08`). Env: `A 120 ms / R 250 ms`.

### 4.2 S2 Specs (Movers & Evil-Sun Burning)

- **`mover-eclipse-note` (Full + Minimal, Music bus):** Three phase-locked partials: `sine 165 Hz` (`0.55`) + `triangle 330 Hz` (`0.30`) + `sine 495 Hz` (`0.15`) → `BiquadFilter(lowpass, 720 Hz, Q=1.0)` → `GainNode`. Slow tremolo (`0.18 Hz`, ±12%). Fade in over `1.2 s` as eclipse approaches; release over `1.0 s` on `'release'`.
- **`brazier-chord` (Full + Minimal, Music bus):** Up to 4 additive voices in warm Lydian voicing (`D4 293.7 Hz`, `A4 440.0 Hz`, `E5 659.3 Hz`, `G#5 830.6 Hz` — or `F#5 740.0 Hz` pure major). Each voice = soft `triangle` + `sine` (`0.6/0.4`) → `lowpass 1,800 Hz`, subtle chorus LFO (`0.22 Hz`, ±3 cents). Gain per active voice `0.08` (max `0.28`), `A 400 ms / R 900 ms`.
- **`mover-bridge-shimmer` (Full + Minimal, SFX bus):** `sine 880 Hz` + `sine 1,320 Hz` + `triangle 1,760 Hz` (`gains 0.45/0.35/0.20`) with asynchronous slow amplitude LFOs (`0.9 Hz`, `1.3 Hz`, `1.7 Hz`) → `highpass 500 Hz` → `GainNode(0.20)`.
- **`mover-bridge-fade` (Full + Minimal, SFX bus):** `1.5 s` one-shot triggered `1.5 s` before vanish: `triangle 1,175 Hz → 587 Hz` + `sine 1,760 Hz → 880 Hz` exponential ramp over `1.45 s`, `bandpass 1,400→600 Hz (Q=1.5)`, gain `0.36 → 0.001`.
- **`mover-gaze-whine` (Full + Minimal, SFX bus, `StereoPannerNode`):** `sawtooth` + `triangle` (`50/50`) sweeping `420 Hz → 1,480 Hz` as `proximity` rises `0 → 1` → `bandpass` tracking `1.3×` fundamental (`Q=4.5`) + subtle `sine` ring-mod at `19 Hz`. Gain `0.36 * proximity^1.4`; when `inLee === true`, ramp gain to `0.0001` in `45 ms` (immediate, unmistakable silence in pillar lee).
- **`mover-blacktwin-wind` (Full batch buffer transform, SFX bus):** Clone decoded `sfx/cloud-wind.mp3` PCM once at load, reverse samples into a cached `AudioBuffer`. Play at `playbackRate = 0.80` through `BiquadFilter(peaking, 320 Hz, +4 dB, Q=1.4)` → `BiquadFilter(lowpass, 1,450 Hz)` → `GainNode(0.38)`.
- **Minimal-batch fallbacks for ElevenLabs S2 cues (SFX bus, all >150 Hz):**
  - `mover-cloud-wind`: Pink noise → `bandpass 320→980→420 Hz (Q=2.2)`, env `A 900 ms / H 300 ms / R 1,000 ms`, gain `0.30`.
  - `mover-bough-creak`: `sawtooth 240→185 Hz` pitch-jittered by `14 Hz` LFO → `bandpass 480 Hz (Q=5)`, `A 80 ms / D 950 ms`.
  - `mover-bough-hiss`: White noise → `bandpass 2,400→1,600 Hz (Q=1.8)`, `A 180 ms / D 1,100 ms`.
  - `mover-tide-swell` / `mover-tide-ebb`: `triangle 190→250 Hz` + filtered noise (`bandpass 380→950 Hz` swell; `1,100→340 Hz` ebb, `Q=2.6`).
  - `mover-louvre-rattle`: 5 staggered `35 ms` white-noise bursts over `450 ms` through `bandpass 1,150 Hz (Q=4)` + `sfx/lever.mp3` (`rate 1.18`).
  - `mover-hourgate-open` / `close`: FM bell (`carrier 587 Hz`, `mod 880 Hz`, index `1.8→0.2`, `1.4 s` decay) for open; two descending FM strikes (`587 Hz` at `0 ms`, `440 Hz` at `380 ms`) for pre-close.
  - `mover-eclipse-swell` / `release`: Filtered noise (`bandpass 260→820 Hz` inward swell; `920→280 Hz` outward release) + `triangle 220 Hz`.
  - `mover-front-drum`: `triangle 210→155 Hz` (`180 ms`) + `bandpass 420 Hz` noise transient (`25 ms`), two pulses (`0 ms`, `360 ms`).
  - `mover-islet-rumble`: `sawtooth 175 Hz` + `triangle 233 Hz` + noise → `bandpass 280 Hz (Q=1.8)` + `bandpass 780 Hz (Q=3.0)` grit, `A 400 ms / D 1,500 ms`.
  - `evil-sun-burn`: High-passed white noise (`1,800 Hz`) amplitude-modulated by rapid random crackle bursts (`18–35 Hz`) + harsh `sawtooth` pair (`622 Hz` & `659 Hz` minor-2nd heat tension, `bandpass 1,400 Hz, Q=3.5`), gain `0.38`.

### 4.3 S3 Specs (Fast-Forward, Resolve & Climax Fallbacks)

- **`fast-forward-whoosh` (Full + Minimal, SFX bus):** Pink noise → `bandpass` sweeping `340 Hz → 1,750 Hz → 460 Hz` (`Q=2.0`) + quiet `sine 523 Hz → 784 Hz` air harmonic (`gain 0.08`). For `mode === 'skip'`: `0.9 s` arch (`A 220 ms / R 680 ms`). For `mode === 'wait'`: attack into gentle steady `650 Hz` airy bed (`gain 0.14`) and sweep down over `280 ms` on release.
- **`sun-resolve` (Minimal fallback, SFX bus):** Play `sfx/level-solved.mp3` (`gain 0.40`) layered with 4 rising warm `triangle+sine` bell notes echoing the Vale sun figure (`D4 294 → E4 330 → B4 494 → A4 440 Hz` at `0, 320, 680, 1,150 ms`, `lowpass 2,800 Hz`, `1.8 s` tail).
- **`rime-lantern-relight` (Minimal fallback, SFX bus):** Layer `sfx/rekindle.mp3` (`0 ms`), `sfx/beam-hit.mp3` (`+220 ms`), `sfx/level-solved.mp3` (`+480 ms`) + major-Lydian synth chord bloom (`D4, A4, E5, F#5, G#5→A5`, `A 500 ms / R 3,000 ms`, `gain 0.32`).

---

## 5. Music Intensity, New-World Reuse & Good-Sun Resolve (S3)

### 5.1 Music-Intensity Stage (Filter + Gain on Existing Tracks — No New Stems)

Insert one `BiquadFilterNode` (low-pass) + one `BiquadFilterNode` (high-shelf `2,800 Hz`) + one `GainNode` on the per-world day-music path **before** the existing shade muffler (so shade ducking to `0.35` / `650 Hz` always overrides cleanly). Ramp all changes smoothly (`τ = 0.9 s`).

| Room Role / State | Trigger | Day Music Gain | Music LPF | High-Shelf (`2.8 kHz`) | Ambience Gain |
|---|---|---:|---:|---:|---:|
| `rest` | L4 Crystal Mouth; any active lamp wait | `0.62×` | `3,200 Hz` | `-1.5 dB` | `1.05×` |
| `normal` | Standard puzzle rooms | `0.85×` | `12,000 Hz` | `0.0 dB` | `1.00×` |
| `combine` | L1 First Bloom, L2 Heartwood, L3 Moonpool, L4 Heart Prism, L5 Sun Altar, L6 Pools & Front + Amber Heart, L7 Mirror Storm, L8 R2–R4 | `1.05×` | `18,000 Hz` | `+2.0 dB` | `0.90×` |
| `eclipse` (override) | `setEclipseState('approach' \| 'swell')` | `0.12×` | `420 Hz` | `-3.0 dB` | `0.40×` |
| `levelwon` / `won` | Existing `music.update` (zeros shade + drone) | `0.30×` (3.5 s duck for `sun-resolve`) | `6,000 Hz` | `0.0 dB` | `0.80×` |

### 5.2 Music & Ambience Mapping for v7's 8 Worlds (0 Credits)

Prologue `vale` is removed, freeing `music/vale.mp3` and `ambience/vale.mp3`. The mapping below puts all 6 existing music/ambience pairs to work with **zero adjacent repeats** across L1–L8:

| Level | v7 World ID | Day Music Asset (WebAudio treatment) | Ambience Asset (WebAudio treatment) | Rationale |
|---|---|---|---|---|
| L1 | `first-light` | `music/first-light.mp3` (`1.00×`) | `ambience/first-light.mp3` (`1.00×`) | Existing |
| L2 | `elder-canopy` | `music/elder-canopy.mp3` (`1.00×`) | `ambience/elder-canopy.mp3` (`1.00×`) | Existing |
| L3 | `gloamcap-hollow` **(new)** | **`music/vale.mp3`** (`rate 0.93`, LPF `6.5 kHz`) | **`ambience/vale.mp3`** (`rate 0.88`, LPF `4.5 kHz`) | Rescues orphaned `vale` pair; slowed warmth fits dusky mushroom hollow; no clash with L2/L4 |
| L4 | `prism-hollow` | `music/prism-hollow.mp3` (`1.00×`) | `ambience/prism-hollow.mp3` (`1.00×`) | Existing |
| L5 | `sundial-temple` | `music/sundial-temple.mp3` (`1.00×`) | `ambience/sundial-temple.mp3` (`1.00×`) | Existing |
| L6 | `hourpipe-gallery` **(new)** | **`music/elder-canopy.mp3`** (`rate 1.03`, HPF `130 Hz`) | **`ambience/prism-hollow.mp3`** (`rate 0.92`) | Grounded pulsing cello/wood without repeating L5 `sundial-temple`; hollow chamber room tone |
| L7 | `drifting-isles` | `music/drifting-isles.mp3` (`1.00×`) | `ambience/drifting-isles.mp3` (`1.00×`) | Existing |
| L8 | `rimeglass-crevasse` **(new)** | **`music/prism-hollow.mp3`** (`rate 1.04`, `+2 dB @ 4 kHz`) | **`ambience/first-light.mp3`** (`rate 1.08`, HPF `220 Hz`) | Crystalline bells/bowed glass match icy rimeglass (4 levels after L4); crisp high wind avoids L7 clash |

### 5.3 Shared Good-Sun Resolve Stinger

Use **one** shared `sfx/sun-resolve.mp3` (`3.5 s`, ~40 cr in Full Batch; synth+reuse in Minimal Batch) rather than 8 per-level endings. It quotes the rising 4-note warm major/Lydian sun motif on harp, felt piano, and bright celesta—reinforcing across all 8 worlds that light is the unifying rightful order.

---

## 6. Phone Speaker Readiness & Verification (S4)

1. **Zero sub-only cues:** Every new SFX prompt and WebAudio spec carries primary tonal/textural energy in **`200 Hz – 3.5 kHz`**.
2. **Existing shade synth drone patch (0 credits):** Keep existing `36–82 Hz` fundamentals for headphones, and add a parallel soft harmonic voice (`3×` and `4×` fundamental = `148–328 Hz`, `triangle`, `bandpass 200–650 Hz`, gain `0.14` of drone) so shade presence is legible on phone speakers.
3. **150 Hz High-Pass Audition Preview:** Add a preview pass (e.g., in `postprocess.py` or a standalone script) writing phone-simulated auditions to `preview-phone/` (uncommitted):
   ```bash
   ffmpeg -y -i sfx/<cue>.mp3 \
     -af "highpass=f=150:poles=2,highpass=f=150:poles=2,lowpass=f=7500:poles=2" \
     preview-phone/<cue>.mp3
   ```
   Review every cue through `preview-phone/` (and a real phone speaker at 50% volume) before sign-off.
4. **Automated Spectrum Energy Check:** Measure active-frame (`> -45 dBFS`) band RMS in `20–150 Hz` (`E_sub`) vs `150–4000 Hz` (`E_phone`) vs total (`E_tot`):
   - **Pass rule (standard cues):** `E_phone / E_tot >= 0.65` AND post-150 Hz-HPF peak loss `<= 4.0 dB`.
   - **Pass rule (low-character cues: `islet-rumble`, `front-drum`, `tide-swell`, `eclipse-swell`):** `E_phone / E_tot >= 0.50`, post-HPF peak loss `<= 6.0 dB`, and post-HPF peak `>= -9.0 dBFS`.
   - Run the same check on `3 s` offline WebAudio captures of every synth cue.
5. **Muted playability:** Audio reinforces—never replaces—Art's Phase 2 visual telegraphs, C-P5 HUD timer, Q#5 HUD "burning" alert, and pillar-lee visuals.

---

## 7. File Sizes vs. 3 MB Worker Limit & Credit Budget

### 7.1 File Size Accounting (`48 kHz / 96 kbps MP3 ≈ 12 KB/s`)

| Asset Group | Files | Largest Single File | Group Total | vs. 3 MB Per-File Limit |
|---|---:|---:|---:|---|
| Existing shipped (`day`, `night`, `shade`) | 3 | `1.39 MB` (`day.mp3`) | `3.32 MB` | Pass (`< 3 MB` each) |
| Existing Batch 1A ambience | 6 | `0.27 MB` | `1.55 MB` | Pass |
| Existing Batch 2 day music | 6 | `0.70 MB` | `4.16 MB` | Pass |
| Existing Batch 1B + 1C SFX | 18 | `0.025 MB` | `0.21 MB` | Pass |
| **v7 Minimal Batch (reuse + synth)** | **0** | `0 KB` | **`0 KB`** | Pass |
| **v7 Full Batch (19 short SFX, ~34.4 s total)** | **19** | `~0.049 MB` (`rime-lantern-relight.mp3`) | **`~0.42 MB`** | Pass (~60× below ceiling) |
| *Optional Batch: 3 new ambience (~21 s each)* | *3* | *`~0.26 MB`* | *`~0.77 MB`* | *Pass* |
| *Optional Batch: 3 new day music (~58 s each)* | *3* | *`~0.70 MB`* | *`~2.09 MB`* | *Pass* |

> **Split-Worker reminder:** Every individual file is well under the `3 MB` per-file limit, but the combined audio library is already `9.24 MB` (`~9.66 MB` with v7 Full Batch SFX). Keep hosting audio via split Workers / static bucket rather than a single 3 MiB free-plan Worker bundle.

### 7.2 Credit Budget Split (Past Spend: 6,966 Credits; Balance Unknown)

| Batch | Contents | Model(s) | Estimated Credits | Notes |
|---|---|---|---:|---|
| **Minimal Batch** | All S1–S4 + burning via reuse & WebAudio synth; `vale` reused for L3 | *(none)* | **0** | Recommended first ship to validate gameplay hooks & pacing immediately |
| **Full Batch** | 19 characterful short SFX (Tables §3.1–§3.3); continuous/tempo/reversed cues stay synth/reuse; existing music reused | `eleven_text_to_sound_v3` | **~388** *(cap **450** with ~15% retake buffer)* | High acoustic payoff at ~5.5% of past spend; pace calls for free-plan per-minute rate limit |
| **Optional A (New Ambience)** | 3× ~21 s ambience (`gloamcap-hollow`, `hourpipe-gallery`, `rimeglass-crevasse`) | `eleven_text_to_sound_v3` | *~690* *(~230 × 3)* | Deferred unless Paul approves |
| **Optional B (New Day Music)** | 3× 60 s day loops for the 3 new worlds (`instrumental=true`) | `eleven_music_v2_5` | *~2,700* *(900 × 3)* | Deferred unless Paul approves; removing unused `vale` would reclaim `~0.95 MB` |

---

## 8. Open Questions for the Level Designer

1. **Marching pools (pipe hiss) & sun-swing:** Both appear in the earlier proposal table but are **not** in the Sound S2 list of 13 cues. Should they reuse existing cues (e.g., `mover-tide-ebb` / `mover-bough-hiss` for pipe hiss, and `sfx/creep.mp3` + `mover-cloud-wind` for sun-swing), stay silent/visual-only, or be promoted to S2? *(No new assets budgeted unless requested.)*
2. **L6 `hourpipe-gallery` music continuity:** Do you prefer non-adjacent variety (`music/elder-canopy.mp3` @ `1.03×`, as proposed) or deliberate sonic continuity with L5 (`music/sundial-temple.mp3` @ `0.94×`)?
3. **Room-lamp arrival vs. pressing `E` to rest:** If a player walks onto a lamp and immediately presses `E`, is a `2.0 s` cooldown (skipping the duplicate `sfx/lamp-rest.mp3`) desirable, or should pressing `E` always play a distinct confirmation?
4. **Eclipse timing window:** How many seconds elapse between the black disc nearing (`approach`), walls swelling (`swell`), and release (`release`)? Knowing exact seconds ensures `mover-eclipse-swell` (`2.0 s`) and `mover-eclipse-release` (`1.8 s`) align tightly with visuals.
5. **Tug-of-war brazier count & reset:** What is the maximum number of simultaneously lit braziers in L6 (`Pools and Front + Amber Heart`), and can a surge extinguish a lit brazier (needing a soft quench cue or chord voice drop)?
6. **Gaze pillar-lee flicker:** If Foto edges rapidly in and out of a pillar's lee, is a `45 ms` mute / `80 ms` re-entry ramp right, or do you want a brief `150 ms` hysteresis so the whine doesn't stutter at pillar corners?

---

## 9. Draft ElevenLabs Prompts (Full-Batch ElevenLabs Cues Only)

All 19 cues below use node type **`sfx`**, model **`eleven_text_to_sound_v3`**, one take each, mono `48 kHz / 96 kbps` delivery. Prompts lead with physical materials and envelope, keep clear energy above `150 Hz` for phone speakers, and stay strictly instrumental and non-vocal.

1. **`umbral-drink`** (`sfx/umbral-drink.mp3`, `2.5 s`, loopable, ~28 cr)  
   `Hollow chilled glass tubing and dry slate resonating with a steady inward pulling draft, producing a thin cold siphoning hum with crisp midrange mineral shimmer around 300 to 1600 Hz and faint crystalline ice-tick overtones; smooth, even envelope suitable for seamless looping, subtle eerie stillness, dry close acoustic texture.`

2. **`mover-cloud-wind`** (`sfx/cloud-wind.mp3`, `2.2 s`, ~24 cr)  
   `Soft high-altitude laminar wind sweeping over smooth pale stone and dry grass, rising gently over one second into a warm airy midrange swell centered around 400 to 1800 Hz with a silky breeze texture, then tapering smoothly away to silence; dreamy natural outdoor acoustics.`

3. **`mover-bough-creak`** (`sfx/bough-creak.mp3`, `1.1 s`, ~13 cr)  
   `Massive ancient hardwood tree branch flexing slowly at the pause of a heavy pendulum swing, dry fibrous oak grain creaking and straining with resonant woody midrange harmonics between 220 and 900 Hz; brief tense swell into a clean dry woody settle.`

4. **`mover-bough-hiss`** (`sfx/bough-hiss.mp3`, `1.4 s`, ~16 cr)  
   `Dense canopy foliage and dry broad leaves rushing swiftly through cool forest air as a large bough sweeps past overhead; crisp papery leaf rustle and airy swish focused in 900 to 4500 Hz, quick crescent rise in the middle and soft trailing flutter.`

5. **`mover-tide-swell`** (`sfx/tide-swell.mp3`, `2.2 s`, ~24 cr)  
   `Dark subterranean pool water lapping firmly against carved stone walls layered over a rising hollow cavern resonance; rich woody-mineral low-mid hum from 200 to 700 Hz climbing steadily beneath crisp wet water-lap splashes and stony reflections, building tension cleanly over two seconds.`

6. **`mover-tide-ebb`** (`sfx/tide-ebb.mp3`, `1.6 s`, ~18 cr)  
   `Cool air rushing softly outward through a wide hollow stone arch as dark shallow water recedes smoothly off smooth rock; gentle downward-filtering hollow wind draft around 300 to 1400 Hz paired with a soft retreating water-trickle fade to silence.`

7. **`mover-moonpetals`** (`sfx/moonpetals.mp3`, `1.4 s`, ~16 cr)  
   `Delicate thin blown-glass petals unfurling smoothly in still dusk air, producing a shimmering ascending cluster of three tiny crystalline chimes and soft celesta-like glass overtones between 1200 and 4500 Hz; fragile feathery attack with a luminous, dreamy sparkling decay.`

8. **`mover-orrery-tick`** (`sfx/orrery-tick.mp3`, `0.55 s`, ~7 cr)  
   `Heavy antique brass ring and dry carved stone gear advancing a single slow measured notch, combining a brief granular stone-on-metal grinding scrape with a crisp muted mechanical tick centered in 400 to 2500 Hz; tight dry close recording with a short clean stop.`

9. **`mover-louvre-rattle`** (`sfx/louvre-rattle.mp3`, `0.9 s`, ~11 cr)  
   `Row of carved sandstone shutter slats shifting and chattering lightly in their stone tracks just before pivoting open; rapid dry clack-and-rattle cascade of mineral clicks and faint sandy grit concentrated in 500 to 3200 Hz, crisp attack tapering cleanly within one second.`

10. **`mover-hourgate-open`** (`sfx/hourgate-open.mp3`, `1.5 s`, ~17 cr)  
    `Warm cast-bronze and thick crystal bell struck once with a soft felt mallet, ringing out with a clear bright open fifth overtone glow centered at 587 and 880 Hz; gentle rounded attack and luminous ringing decay in a dry sunlit stone courtyard.`

11. **`mover-hourgate-close`** (`sfx/hourgate-close.mp3`, `1.4 s`, ~16 cr)  
    `Two measured strikes on a damped antique bronze bell descending a warm minor third from 587 Hz to 494 Hz, soft wooden mallet attack with clear metallic midrange ring and slightly muted dark sustain, signaling an urgent but stately warning before a stone gate shuts.`

12. **`mover-eclipse-swell`** (`sfx/eclipse-swell.mp3`, `2.0 s`, ~22 cr)  
    `Powerful inward rush of cool dry wind drawing rapidly into a vast hollow stone chamber as heavy mineral walls expand; sweeping hollow-pipe draft rising from 220 to 950 Hz layered with subtle resonant slate rumble and taut crystalline tension, cresting sharply at two seconds.`

13. **`mover-eclipse-release`** (`sfx/eclipse-release.mp3`, `1.8 s`, ~20 cr)  
    `Wide outward rush of warming breeze releasing smoothly from a hollow stone gallery into open sunlit air, paired with a gentle bloom of soft distant harp harmonic shimmer around 500 to 2400 Hz; crisp initial release pressure easing cleanly into luminous calm.`

14. **`mover-front-drum`** (`sfx/front-drum.mp3`, `1.1 s`, ~13 cr)  
    `Large taut hide frame drum struck twice with a heavy soft-wrapped wooden beater in a steady warning cadence; punchy warm woody shell resonance and crisp skin-overtone snap centered in 180 to 900 Hz, dry acoustic courtyard reflection, clear and authoritative.`

15. **`brazier-ignite`** (`sfx/brazier-ignite.mp3`, `1.2 s`, ~14 cr)  
    `Dry brass oil bowl catching flame in an instant bright golden whoomp, combining a warm airy flame-bloom surge across 250 to 1800 Hz with lively crisp ember crackles and a brief bright metallic ring of the heated bronze bowl; uplifting energetic decay.`

16. **`mover-islet-rumble`** (`sfx/islet-rumble.mp3`, `2.0 s`, ~22 cr)  
    `Floating slab of weathered limestone grinding upward through crisp high-altitude air into place; textured mid-low stone scraping and tumbling fine gravel grit rich in 180 to 1400 Hz harmonics, swelling steadily over one second and settling with a resonant earthy thud.`

17. **`evil-sun-burn`** (`sfx/evil-sun-burn.mp3`, `2.0 s`, loopable, ~22 cr)  
    `Parched sun-baked quartz and heated dry glass crackling with sharp taut sizzling static and a thin metallic heat-shimmer whine between 700 and 3800 Hz; steady, urgent dry searing texture with crisp high-mid bite, even seamless-loop envelope.`

18. **`sun-resolve`** (`sfx/sun-resolve.mp3`, `3.5 s`, ~40 cr)  
    `Warm acoustic nylon harp, close-miked felt piano, and bright delicate celesta playing a luminous rising four-note major-Lydian melodic cadence (upward step, open fifth leap, radiant settling chord) over a soft muted string swell; clear midrange acoustic sparkle, tender triumphant serenity fading smoothly to silence.`

19. **`rime-lantern-relight`** (`sfx/rime-lantern-relight.mp3`, `4.0 s`, ~45 cr)  
    `Thin crystalline frost shattering cleanly into sparkling glassy chimes as a radiant golden flame blooms inside a great quartz lantern, immediately expanding into an ascending luminous chord of resonant nylon harp, warm felt piano, bright celesta overtones, and glowing high bowed-string harmonics; unmistakable triumphant warmth and restoration of light fading gracefully across four seconds.`
