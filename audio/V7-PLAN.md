# Lumen v7 audio plan

Written: 2026-12-01 09:48 America/New_York.
Revised: 2026-12-01 10:20 America/New_York (19 v7 SFX generated under a 450-credit cap; 0-credit path remains the fallback).

The **0-credit batch** in `audio/v7/` (WebAudio synth plus reused/retimed MP3s) is still the fallback. The 19 character SFX Paul approved on 2026-12-01 09:59 America/New_York now live in `audio/v7/sfx/` and play when loaded. Optional ambience and new world tracks were not approved and were not generated.

Tone (hard rule): darkness has wrongly risen to stand as light's equal; light is rightfully supreme; Foto restores that order. Horror stays implied and subtle. No file, prompt, or hook text names any philosophy or religion. Audio stays mystical, dreamy, and instrumental.

---

## Revision — Level Designer answers and Coder hooks (2026-12-01)

### Answers (all applied)

1. **Marching pools and sun-swing** get quiet cues, reuse or synth only, never louder than the wall hum (0.28) or gaze (0.36). Each pool: a soft shimmer as it moves (`kind: 'pool'`) and a falling tone 2.5–3 s before it leaves Foto (`kind: 'pool-leave'`, or `kind: 'pool'` with `eta >= 2.2`). Sun-swing: a slow, low mid swell (`kind: 'sunswing'`). Gains: pool 0.16, sun-swing 0.18.
2. **L6 music** uses `sundial-temple`. Extra tension on surges is **DSP on the existing track** (music insert: tighter low-pass, mid peak, slight gain), pulsed when `kind === 'front'`. No new generation.
3. **Walk in and press E:** skip the quiet arrival; keep the rest confirmation. `onLampArrive()` plays `lamp-settle`. If `onLampRest()` (helper) is called within 2 s, the settle fades and existing `sfx('lamp-rest')` stands alone.
4. **Gaze lee** goes fully quiet in **60 ms** (inside 45–80 ms) after Foto enters a pillar’s lee. It should feel instant. Other SFX and music are not muted.
5. **L6 has 3 braziers (a, b, c)**, lit in order on the ebbs, and they stay lit, same as L8. Chord voice cap is 3. Whoomp on each increase of `n`.
6. **L8:** `onRimeLanternRelight()` plays the relight first, then flows into the shared good-sun resolve (about 0.55 s overlap at the tail). Do not also fire `onLevelResolved()` on L8.
7. **Coder owns the hook names.** They adopted the proposed names. Official signatures (game/audio-hooks.js: `hooks` no-ops + `setAudioHooks(impl)` — file not yet on `origin/v7-engine` @ 5d7b619; `v7audio.js` registers at load if the module is reachable):

| Hook | Signature | Origin |
|---|---|---|
| `onMoverTelegraph` | `(type, dir, eta, kind?)` | **Coder’s real name.** `type`: `'wall'`, `'platform'`, `'cloud'`, `'evil'`, `'eclipse'`. `dir`: unit vec3 from Foto toward the mover, or `null` (pan via `dir.x`). `eta` in seconds, once per approach 2.5–3 s ahead. **`kind` is Sound’s optional 4th argument** so the 13 mover cues (plus pool and sun-swing) can be told apart; without it the module falls back to a generic cue per `type`. |
| `setUmbral` | `(proximity 0..1, inside)` | **Coder’s real name.** |
| `setBurning` | `(on)` | **Coder’s real name** (boolean, not an amount). |
| `onLampArrive` | `()` | **Coder’s real name** (no lamp id). |
| `setFastForward` | `(on)` | **Coder’s real name** (no wait/skip mode; one whoosh). |
| `setRoomRole` | `('rest' \| 'combine')` | **Coder’s real name.** The module also accepts `'default'` / `null` so ordinary rooms can reset; please call that or the last role will stick. |
| `setEclipse` | `(t 0..1)` | **Coder’s real name** (scalar, not named phases). Held note follows `t`; swell one-shot at 0.7 rising; release one-shot when it later falls through 0.3. |
| `setBrazierChord` | `(n)` | **Coder’s real name.** Whoomp when `n` increases. |
| `setGaze` | `(near 0..1, inLee)` | **Coder’s real name.** |
| `onRimeLanternRelight` | `()` | **Coder’s real name.** |
| `setTimeToDark` | `(seconds)` | **Coder’s real name** (heartbeat is driven here, not from `setUmbral`). |

Still **proposed helpers** (not in the official `setAudioHooks` list): `onLampRest()`, `onLevelResolved()`, `setSurgeTension(amount)`, `setGazePan(pan)`.

Discrete setters fire only when the value changes. Continuous ones may be throttled to ~10 Hz; the module smooths with `setTargetAtTime`.

### 0-credit build (default)

Shipped on branch `audio` under `audio/v7/`. Implementer: `v7audio.js` (`init(ctx, sfxOut)` plus `getMusicInsert()`). Listen: `demo.html`. Coder notes: `INTEGRATION.md`. Phone check of the 0-credit build: `check-spectrum.mjs` — **35/35 passed** (8 files + 27 synth/hook renders). Reuse MP3s stay in `audio/v7/*.mp3`. Generated SFX are in `audio/v7/sfx/`.

### 19 SFX character batch (2026-12-01 10:20 America/New_York)

Flow: https://elevenlabs.io/app/flows/gtbMk9wHwQKsr2uCzCFH (`Lumen v7 SFX`), model `eleven_text_to_sound_v3`, one take each. Estimate **343.5**. Billed **354.5** of the 450-credit cap (includes an 11-credit discarded `front-drum` take). Cumulative known spend: **7,320.5**.

`v7audio.js` plays `audio/v7/sfx/<cue>.mp3` when `loadSamples()` has fetched it, and falls back to the 0-credit file or the synth recipe otherwise. If `sfx/cloud-wind.mp3` is loaded, the black-twin cue is a reversed, darker transform of that buffer (rate 0.80, 1450 Hz LPF, 320 Hz peak). Looping beds `umbral-drink` and `evil-burn` attach as looping buffer sources into the existing gain ramps.

Actual credits per delivery file (plus the discarded take noted):

| Cue | Credits | Notes |
|---|---:|---|
| umbral-drink | 25 | loop-seamed |
| cloud-wind | 22 | mid-forward remix (raw was very bright) |
| bough-creak | 11 | mid-forward remix |
| bough-hiss | 14 | mid-forward remix |
| tide-swell | 22 | |
| tide-ebb | 16 | |
| moonpetal-chime | 14 | mid-forward remix (raw was very bright) |
| orrery-tick | 5.5 | |
| louvre-rattle | 9 | mid-forward remix |
| hourgate-open | 15 | |
| hourgate-close | 14 | |
| eclipse-swell | 20 | |
| eclipse-release | 18 | |
| front-drum | 11 (+11 discarded) | Take 1 and take 2 were each a single strike; delivery overlays a second hit at 0.36 s, then mid-forward EQ (raw was almost all below 150 Hz) |
| brazier-whoomp | 12 | short one-shot (0.32 s) |
| islet-rise | 20 | |
| evil-burn | 20 | loop-seamed; mid-forward remix (raw was very bright) |
| good-sun-resolve | 35 | |
| rime-lantern | 40 | |
| **Total billed** | **354.5** | under the 450 cap |

Vocals: clean (no lyric tags in generation metadata; librosa heuristic did not flag; no transcription credits). Phone check after remix: **48/48 passed**. Total delivery size: **349,316 bytes**.

---

## Neon review (2026-12-01 09:40–09:46 America/New_York)

Google Gemini Neon (High) via Antigravity (`agy --model=gemini-4-neon-high`), run only from `/workspace/lumen-audio`, drafted `neon-draft/V7-PLAN-DRAFT.md` from `NEON-V7-BRIEF.md`. This document is that draft **reviewed and corrected**.

**Accepted:** prefer a 0-credit minimal batch (reuse + WebAudio) before any generation; keep continuous, tempo-scaled, and reversed cues on synth even in the full batch; one shared good-sun resolve stinger rather than eight tracks; reuse existing music/ambience for the three new world ids, with new tracks only as an optional later batch; phone-speaker energy above 150 Hz, with a high-pass preview and a band-energy check; proposed hook signatures clearly labelled as proposed; materials-first ElevenLabs prompts; brazier chord and eclipse held-note as mixer treatments, not new music files.

**Corrected:**
- Credit rates are not a documented "10–12 credits per second" tariff. Estimates use past billed costs: about 7–12 credits per short SFX (historically 5–25), about 230 per 20 s ambience loop, 900 per 60 s music track. The full-batch sum (~388, cap 450 with a retake buffer) is kept as a conservative duration-based estimate, not a quote.
- Bough cues are *not* 2.5–3 s ahead. The work list times the creak at the end of each swing and the leaf hiss as the shadow crosses.
- Eclipse inhale/exhale fire when walls swell and when they release. The 3+ s telegraph is the disc approach plus the held note, not a 2.5 s lead on the inhale file.
- Islet rumble plays as the islet rises into reach (the rise *is* the cue), not a separate 2.5 s warning.
- Light-bridge shimmer is a short one-shot when the bridge appears (plus the 1.5 s fade tone). A continuous shimmer while the plank is up would fatigue on long waits.
- Eclipse held note and the lingering brazier chord are gameplay feedback. They must ride a bus that is **not** muted with music (the SFX bus, or a sibling bed bus to destination). Putting them on the music bus would drop them when the player presses M, which phones-on-Low cannot afford.
- Low-light heartbeat is driven only by time-to-dark (period about 0.85 s at 4 s left, about 0.35 s at 0 s). Entering a wall starts it immediately because drain 50/s already puts time-to-dark at or under 4 s from a full meter. Do not also fire `sfx('warn')` beeps at the same time.
- `sfx('creep')` must also preview approaching *evil-sun* exposure 2.5–3 s ahead (Coder Q#4). Typed mover telegraphs take precedence so warn/creep do not double-fire with a character cue.
- Lamp arrival reuses `lamp-rest.mp3` quieter. Pressing E to rest still plays the full `sfx('lamp-rest')`. If both would start within about 2 s, skip the quiet arrival and keep the rest confirmation.
- `levelDone()` should **layer** the resolve stinger with existing `sfx('chime')`, not replace it.
- L6 default music reuse is `sundial-temple` (same temple-day family as L5). Neon’s `elder-canopy` mapping is kept as the variety alternative in the Level Designer questions.
- Proposal fact: braziers stay lit once lit, so the chord only adds voices. No quench cue is planned.
- Eclipse windows are already in the proposal: L5 is 8 s (f 0.58–0.63 of a 160 s day); L8 is 6.4 s (f 0.53–0.57). The disc edges in over 3+ s.

**Held:** no ElevenLabs generation until Paul approves a batch and a credit cap. Do not generate new 60 s world tracks or 20 s ambience in the default full batch.

---

## 1. Mixer facts (unchanged)

Read from `/workspace/shade-game/audio.js` and `sfx.js` (also present on `origin/v7-engine` @ 03f6f5d and `origin/integrate-audio`). Do not edit those files; Coder integrates.

- SFX bus at 0.9 goes straight to destination. Music mute (M) does not mute SFX. All v7 telegraphs, the heartbeat, burning, and stingers use this bus (or a sibling bed bus to destination).
- Per-world day music, shared `night.mp3`, and per-world ambience go through the music bus, which ducks to 0.35 and low-passes 18 kHz → 650 Hz in shade.
- `shade.mp3` (shade-v3a) and the synth drone (fundamentals 36–82 Hz, too low for phones by themselves) bypass the muffler to master.
- Volume defaults to 0.6. `music.update(dayAmt, shade, drain, state)` already zeros shade and the drone on `won` / `levelwon`.
- Delivery remains MP3, 48 kHz, 96 kbps. SFX mono, peak-normalized (true peak ≤ −1 dBFS). Loops follow existing loudness: ambience ≈ −20 LUFS, music ≈ −18 LUFS. Per-file Worker limit: 3 MiB (3,145,728 bytes). Past known spend: **6,966 credits**. Balance unknown (`user_read` still missing). Free plan, per-minute rate limit.

---

## 2. Hooks found, missing, and proposed

### 2.1 Found in code

Found on `origin/v7-engine` @ 03f6f5d, `origin/main`, and `origin/integrate-audio` (game/main.js, game/sfx.js). `docs/MOVERS.md` on v7-engine confirms there is still no mover telegraph implementation.

| Hook | Current trigger | v7 use |
|---|---|---|
| `sfx('warn')` via `updateTelegraphs` / `playOrQueueCue` | First time a `W.warns` key appears | Keep as **fallback only** when a warning has no typed mover cue. Do not double-fire with a character cue. |
| `lowWarnLatched` → `sfx('warn')` | `meter < 40` | **Replace** with the heartbeat (C-P5): time-to-dark ≤ 4 s, or immediately on entering an umbral wall. |
| `sfx('creep')` | Foto’s own spot will be deep shade in ~2.5 s | Keep, and extend the lookahead to approaching evil-sun exposure (Coder Q#4). Yield to a typed telegraph. |
| `sfx('tick')` | Sundial countdown ≤ 3.2 s; non-go timed events | Keep for sundial ticks. |
| `sfx('open')` | Gate or bridge appears; sundial event becomes "go" | Keep for generic gates and bridges. Hour-gates use the bell cues; do not also fire `open` for those. |
| `sfx('lamp-rest')` | Rest starts at a lamp (E) | Keep for rest start. Arrival is a separate quieter reuse (below). |
| `waiting` / `sunSkip` | 12× wait at a lamp, or hold-E sun skip | No whoosh today. Add `fastforward-whoosh` on start (and a short release on stop). Lamp-rest (45× until dawn) already has `lamp-rest`; do not also whoosh that start. |
| `sfx('chime')` in `levelDone()` | Level solved | Keep, and layer `good-sun-resolve`. |
| `sfx('rekindle')`, `sfx('die')`, jump, land, `footstep-*`, lever, `crystal-turn`, `beam-hit` | Existing gameplay | Unchanged. |
| `music.update(...)` | Each frame | Extend with room-role intensity and an eclipse duck of the day/night/ambience path. |

`game/movers.js` has no telegraph, sfx, or hook calls. The Coder work list (Phase 2) specifies a telegraph hook in prose but does not name an API. Engine gap, also in `docs/MOVERS.md`: updateTelegraphs / shade-creep still evaluate the good sun only; eclipse still “needs a telegraph hook.”

### 2.2 Proposed hooks (not in code — for Coder)

Kind strings follow v7-engine mover types where they exist (`cloud`, `sway`, `tide`, `rotor`, `shutter`, `front`, `mirror`, `gaze`, `eclipse`). Acts that are not mover types use the names below.

| Proposed signature | Fires when | Notes |
|---|---|---|
| `onMoverTelegraph({ kind, phase, id, leadSec, pan })` | 2.5–3 s before a mover’s shape reaches a walkable cell, unless a row below gives another offset | Drives Art and Sound. `pan` is −1..1 when a direction is known (orrery ribs, gaze, clouds). |
| `setUmbral({ distM, inside, timeToDark })` | Continuous, throttled (~10 Hz is enough) | Hum if `distM ≤ 6`. Drink texture if `inside`. Heartbeat if `timeToDark ≤ 4` or `inside`. `timeToDark` must use **total** drain, evil sun included (C-P5, Coder Q#4). |
| `setBurning(amount)` | `amount` 0..1, 0 on exit | Coder Q#5: phones on Low have no evil-sun shadow cue. Pair with the HUD "burning" rim. |
| `onLampArrive(lampId)` | Foto first enters a room lamp’s ring | Debounce ~2 s against `sfx('lamp-rest')` so a walk-in-and-press-E does not stack two settles. |
| `setFastForward(active, mode)` | `waiting` or `sunSkip` starts or ends | `mode`: `'wait'` \| `'skip'`. |
| `setRoomRole(role)` | Room changes, or a lamp wait begins or ends | `role`: `'rest'` \| `'default'` \| `'combine'`. Lamp waits coerce to `'rest'`. |
| `setEclipse(phase, progress)` | `phase`: `null` \| `'approach'` \| `'swell'` \| `'release'`; `progress` 0..1 | Approach starts ≥ 3 s before the disc covers. Swell / release are the wall inhale and exhale. |
| `setBrazierChord(litCount, justLit)` | A brazier is lit (`justLit` true once); `litCount` is how many stay lit | Braziers are permanent. Chord voices only increase. |
| `setGaze({ active, proximity, inLee, pan })` | Continuous while the gaze is in play | Immediate silence in a pillar’s lee (`inLee`). |
| `onRimeLanternRelight()` | L8, the Rime Lantern is relit | Then `music.update` with `won` / `levelwon`. |

Typed telegraph `kind` / `phase` map:

| Mechanic | kind | phase | Timing offset |
|---|---|---|---|
| Cloud / train | `cloud` | `approach` | 2.5–3 s ahead |
| Swaying bough creak | `sway` | `apex` | End of each swing (not 2.5 s ahead) |
| Swaying bough leaf hiss | `sway` | `cross` | As the shadow crosses the walkway |
| Tide swell | `tide` | `swell` | 3 s before the swell (work list / proposal) |
| Tide ebb | `tide` | `ebb` | On the ebb |
| Moonpetals | `moonpetal` | `open` | As they open at dusk (night, or f > 0.93) |
| Orrery ribs | `rotor` | `tick` | Per rib, panned to its direction; 2.5–3 s before the sector reaches a walkable cell if that is later than the tick, otherwise on the tick |
| Louvre wave | `shutter` | `pre-open` | **1 s** before the span opens |
| Hour-gate open | `hourgate` | `open` | At open |
| Hour-gate close warning | `hourgate` | `pre-close` | **3 s** before close |
| Tug-of-war surge | `front` | `surge` | 2.5–3 s before the surge |
| Light-bridge appear | `lightbridge` | `appear` | When the plank is up / appears (`sfx('open')` already exists; prefer shimmer, do not double) |
| Light-bridge fade | `lightbridge` | `pre-off` | **1.5 s** before it goes |
| Drifting islet | `islet` | `rise` | As it rises into reach |
| Black twin | `mirror` | `approach` | 2.5–3 s ahead |
| Gaze | (state hook, not a one-shot) | — | Whine rises with proximity; mute in lee |

---

## 3. Cue list

Sources in the Minimal and Full columns are: **reuse** (existing file, possibly retimed), **synth** (WebAudio spec in §4), or **EL** (ElevenLabs `sfx` node, model `eleven_text_to_sound_v3`, draft prompt in §8). Full-batch credit estimates are conservative duration-based figures, not a quote.

### 3.1 S1 — Umbral walls and low light

| id | filename | hook / timing | loop | length | minimal | full | notes |
|---|---|---|---|---|---|---|---|
| `umbral-hum` | *(none)* | `setUmbral`, dist ≤ 6 m; gain rises as dist → 0 | yes | continuous | synth | synth (0 cr) | Mid-band hum, not the 36–82 Hz drone. |
| `umbral-drink` | `sfx/umbral-drink.mp3` (full) | `setUmbral`, `inside === true` | yes | ~2.5 s loop | synth | EL ~28 cr | Distinct from ordinary shade (`shade.mp3` + drone). |
| `heartbeat` | *(none)* | `setUmbral`, time-to-dark ≤ 4 s or `inside`; period 0.85 s → 0.35 s | pulsed | ~0.28 s / beat | synth | synth (0 cr) | Replaces `meter < 40` `sfx('warn')`. Mid thud so phones hear it. |

### 3.2 S2 — Mover telegraphs, plus evil-sun burning

| id | filename | hook / timing | loop | length | minimal | full | notes |
|---|---|---|---|---|---|---|---|
| `cloud-wind` | `sfx/cloud-wind.mp3` | `cloud` / `approach`, 2.5–3 s | no | ~2.2 s | synth | EL ~24 cr | Soft wind swell. |
| `bough-creak` | `sfx/bough-creak.mp3` | `sway` / `apex`, end of swing | no | ~1.1 s | synth | EL ~13 cr | |
| `bough-hiss` | `sfx/bough-hiss.mp3` | `sway` / `cross`, as shadow crosses | no | ~1.4 s | synth | EL ~16 cr | |
| `tide-swell` | `sfx/tide-swell.mp3` | `tide` / `swell`, 3 s ahead | no | ~2.2 s | synth | EL ~24 cr | Rising hum + water lap. |
| `tide-ebb` | `sfx/tide-ebb.mp3` | `tide` / `ebb`, on ebb | no | ~1.6 s | synth | EL ~18 cr | Air leaving a hollow, not a human breath. |
| `moonpetal-chime` | `sfx/moonpetal-chime.mp3` | `moonpetal` / `open` | no | ~1.4 s | reuse `beam-hit.mp3` at rate 1.32, gain 0.24, HPF 600 Hz | EL ~16 cr | Glassy dusk chime. |
| `orrery-tick` | `sfx/orrery-tick.mp3` | `rotor` / `tick`, panned | no | ~0.55 s | synth (preferred over retiming `tick.mp3`, which is a 0.115 s 1200 Hz pip) | EL ~7 cr | Slow grinding tick. |
| `louvre-rattle` | `sfx/louvre-rattle.mp3` | `shutter` / `pre-open`, **1 s** | no | ~0.9 s | reuse `lever.mp3` at rate 1.18 + synth grit | EL ~11 cr | |
| `hourgate-open` | `sfx/hourgate-open.mp3` | `hourgate` / `open` | no | ~1.5 s | reuse `open.mp3` | EL ~17 cr | Do not also fire `sfx('open')`. |
| `hourgate-close` | `sfx/hourgate-close.mp3` | `hourgate` / `pre-close`, **3 s** | no | ~1.4 s | synth descending bell | EL ~16 cr | Distinct from sundial `tick`. |
| `eclipse-held-note` | *(none)* | `setEclipse('approach'\|'swell')` | yes | continuous | synth + duck day/night/ambience | synth (0 cr) | Held mid note (above 150 Hz) on the **SFX / bed** bus. |
| `eclipse-swell` | `sfx/eclipse-swell.mp3` | `setEclipse('swell')` | no | ~2.0 s | synth | EL ~22 cr | Inward air / hollow, not a human inhale. |
| `eclipse-release` | `sfx/eclipse-release.mp3` | `setEclipse('release')` | no | ~1.8 s | synth | EL ~20 cr | Outward air, not a human exhale. |
| `front-drum` | `sfx/front-drum.mp3` | `front` / `surge`, 2.5–3 s | no | ~1.1 s | synth | EL ~13 cr | Mid-frequency drum, not a sub kick. |
| `brazier-whoomp` | `sfx/brazier-whoomp.mp3` | `setBrazierChord`, on light | no | ~1.2 s | reuse `rekindle.mp3` at rate 0.88 + short noise bloom | EL ~14 cr | Bright whoomp; light wins a step of ground. |
| `brazier-chord` | *(none)* | `setBrazierChord(litCount)` | yes | continuous | synth additive voices | synth (0 cr) | One voice per lit brazier, **SFX / bed** bus, cap gain. |
| `lightbridge-shimmer` | *(none)* | `lightbridge` / `appear` | no | ~0.8 s | synth | synth (0 cr) | Short shimmer, not a held loop. |
| `lightbridge-fade` | *(none)* | `lightbridge` / `pre-off`, **1.5 s** | no | 1.5 s | synth | synth (0 cr) | Replaces generic `warn` for this case. |
| `islet-rise` | `sfx/islet-rise.mp3` | `islet` / `rise` | no | ~2.0 s | synth | EL ~22 cr | Rumble with mid grit so phones hear it. |
| `blacktwin-wind` | *(none — transform)* | `mirror` / `approach`, 2.5–3 s | no | ~2.2 s | reverse the cloud-wind buffer (synth or EL), rate 0.80, LPF ~1.4 kHz, slight 320 Hz peak | same reuse (0 cr) | Darker mirror of the white cloud’s cue. |
| `gaze-whine` | *(none)* | `setGaze`, rises with proximity | yes | continuous | synth | synth (0 cr) | Panned. |
| `gaze-lee` | *(none)* | `setGaze`, `inLee === true` | — | — | mixer: ramp the whine to silence in ~45–80 ms | same (0 cr) | Do not mute other SFX or music. |
| `evil-burn` | `sfx/evil-burn.mp3` (full) | `setBurning(amount > 0)` | yes | ~2.0 s loop | synth | EL ~22 cr | Thin heat-shimmer, mid-high, loops while burning. |

### 3.3 S3 — Lamps, fast-forward, intensity, resolve

| id | filename | hook / timing | loop | length | minimal | full | notes |
|---|---|---|---|---|---|---|---|
| `lamp-settle` | *(reuses `sfx/lamp-rest.mp3`)* | `onLampArrive` | no | 1.355 s | reuse at rate 1.04, gain 0.24 | reuse (0 cr) | Full `sfx('lamp-rest')` still plays when rest starts. |
| `fastforward-whoosh` | *(none)* | `setFastForward(true, mode)` | skip: no; wait: soft bed | ~0.9 s skip / held wait | synth | synth (0 cr) | Gentle. Release sweep on stop. |
| `music-intensity` | *(none)* | `setRoomRole` | yes | continuous | filter + gain on existing day / ambience | same (0 cr) | No new stems. See §5. |
| `good-sun-resolve` | `sfx/good-sun-resolve.mp3` (full) | `levelDone()`, layered with `sfx('chime')` | no | ~3.5 s | reuse `level-solved.mp3` + short rising synth figure | EL ~40 cr | One shared stinger for every level. |
| `rime-lantern` | `sfx/rime-lantern.mp3` (full) | `onRimeLanternRelight()` | no | ~4.0 s | layer `rekindle` + `beam-hit` (+0.22 s) + `level-solved` (+0.48 s) + synth bloom | EL ~45 cr | Light winning at the finale. Then also play or skip the shared resolve so they do not clash (prefer this cue alone on L8, then music `won`). |

Existing world ambience and per-world day music stay in place for L1, L2, L4, L5 and L7. See §5.2 for the three new world ids.

### 3.4 Count by source

**31** new v7 cues (including the gaze-lee mute and the music-intensity DSP).

| Batch | reuse / retime | synth / DSP / mute | ElevenLabs | credits |
|---|---:|---:|---:|---:|
| Minimal | 6 (`moonpetal-chime`, `hourgate-open`, `brazier-whoomp`, `lamp-settle`, `good-sun-resolve` layers, `rime-lantern` layers) plus `blacktwin-wind` as a transform of the synth cloud buffer | 25 (all other cues, including synth stand-ins for the 19 full-batch EL files) | 0 | **0** |
| Full | 3 (`lamp-settle`, `blacktwin-wind` from the new cloud buffer, plus existing `chime` / rest / warn / creep / tick / open still in the mixer) | 9 stay synth/DSP: `umbral-hum`, `heartbeat`, `eclipse-held-note`, `brazier-chord`, `lightbridge-shimmer`, `lightbridge-fade`, `gaze-whine`, `gaze-lee`, `fastforward-whoosh`, `music-intensity` | **19** short SFX | **~388** (cap **450** with retakes) |

The 19 full-batch EL cues: `umbral-drink`, `cloud-wind`, `bough-creak`, `bough-hiss`, `tide-swell`, `tide-ebb`, `moonpetal-chime`, `orrery-tick`, `louvre-rattle`, `hourgate-open`, `hourgate-close`, `eclipse-swell`, `eclipse-release`, `front-drum`, `brazier-whoomp`, `islet-rise`, `evil-burn`, `good-sun-resolve`, `rime-lantern`.

Optional later batch (not in the default full plan): 3 ambience loops (~690 cr) and/or 3 × 60 s day tracks (~2,700 cr) for `gloamcap-hollow`, `hourpipe-gallery`, `rimeglass-crevasse`.

---

## 4. WebAudio specs for Coder

Primary energy in **180 Hz–3.5 kHz**. High-pass at 150 Hz on the cue’s output. Ramp gains to avoid clicks. Play on the SFX bus unless noted.

### 4.1 S1

- **`umbral-hum`:** Two detuned triangles at 185 Hz and 277.5 Hz (±4 cents) plus a quiet saw at 370 Hz (gain 0.15) → bandpass 240–580 Hz (Q 2.4) scaled by closeness. `closeness = clamp(1 - distM/6, 0, 1)`; `gain = 0.28 * closeness^1.6`. Slow LFO 0.35 Hz, ±18 Hz on the cutoff.
- **`heartbeat`:** Double thud at 0 ms and +135 ms. First: triangle 240 → 165 Hz over 110 ms. Second: 290 → 195 Hz over 90 ms. Plus a 22 ms bandpass-650 Hz (Q 3) noise click (gain 0.25) so phones hear the beat. Attack 6 ms, decay 120 ms. `period = 0.85 - 0.50 * (1 - clamp(timeToDark/4, 0, 1))` seconds (0.85 s at 4 s left, 0.35 s at 0).
- **`umbral-drink` (minimal):** White noise into parallel bandpasses at 520 Hz (Q 8) and 1380 Hz (Q 10), a 1.4 s downward pitch cycle (~25%), plus a quiet beating sine pair at 311 and 316 Hz (gain 0.08). Fade in 120 ms, out 250 ms.

### 4.2 S2 (always-synth, and minimal stand-ins)

- **`eclipse-held-note`:** Sine 196–220 Hz (gain 0.55) + triangle at 2× (0.30) + sine at 3× (0.15) → lowpass 800 Hz, slow tremolo 0.18 Hz. Fade in 1.2 s on approach, out 1.0 s on release. SFX/bed bus, not the muted music bus. Meanwhile duck day/night/ambience on the music bus (gain ~0.12, LPF ~420 Hz) so the note is the one held tone.
- **`brazier-chord`:** Up to four additive voices, warm open voicing (e.g. D4 293.7, A4 440, E5 659.3, F#5 740). Each voice: triangle + sine → lowpass 1800 Hz, slight chorus ±3 cents. Gain 0.08 per voice, cap 0.28. Attack 400 ms, release 900 ms. SFX/bed bus.
- **`lightbridge-shimmer`:** Short 0.8 s: sines at 880 and 1320 Hz + triangle 1760 Hz, light AM, highpass 500 Hz, gain 0.22, decay out.
- **`lightbridge-fade`:** 1.5 s one-shot: triangle 1175 → 587 Hz + sine 1760 → 880 Hz, bandpass 1400 → 600 Hz, gain 0.36 → 0.001.
- **`gaze-whine`:** Saw + triangle sweeping 420 → 1480 Hz with proximity, bandpass tracking 1.3× (Q 4.5). Gain `0.36 * proximity^1.4`, panned. On `inLee`, ramp to silence in 45–80 ms (hysteresis is an open question).
- **`blacktwin-wind`:** Cache a reversed copy of the cloud-wind buffer (rendered from the synth graph in the minimal batch, or decoded `cloud-wind.mp3` in the full batch). Play at rate 0.80 through a 320 Hz peak (+4 dB) and a 1450 Hz lowpass, gain 0.38.
- **Minimal stand-ins for the 19 EL cues:**
  - `cloud-wind`: pink noise, bandpass 320 → 980 → 420 Hz (Q 2.2), attack 900 ms, hold 300 ms, release 1000 ms, gain 0.30.
  - `bough-creak`: saw 240 → 185 Hz with 14 Hz jitter, bandpass 480 Hz (Q 5), attack 80 ms, decay 950 ms.
  - `bough-hiss`: white noise, bandpass 2400 → 1600 Hz (Q 1.8), attack 180 ms, decay 1100 ms.
  - `tide-swell` / `tide-ebb`: triangle 190–250 Hz + bandpass noise (380 → 950 Hz swell; 1100 → 340 Hz ebb).
  - `louvre-rattle`: five 35 ms noise bursts over 450 ms, bandpass 1150 Hz (Q 4), layered with `lever.mp3` at rate 1.18.
  - `hourgate-close`: two descending FM or additive bells (587 Hz at 0 ms, 440 Hz at 380 ms), ~1.4 s decay.
  - `hourgate-open` (if not only reuse): FM bell, carrier 587 Hz, modulator 880 Hz.
  - `eclipse-swell` / `eclipse-release`: filtered noise (260 → 820 Hz in; 920 → 280 Hz out) + triangle 220 Hz.
  - `front-drum`: triangle 210 → 155 Hz (180 ms) + 25 ms bandpass-420 Hz click; two pulses at 0 and 360 ms.
  - `islet-rise`: saw 175 Hz + triangle 233 Hz + noise, bandpass 280 Hz and 780 Hz, attack 400 ms, decay 1500 ms.
  - `evil-burn`: highpassed noise (1800 Hz) with irregular 18–35 Hz crackle AM + a saw pair at 622 and 659 Hz (bandpass 1400 Hz, Q 3.5), gain 0.38, looped.
  - `orrery-tick`: short filtered-noise grind (bandpass 400–1200 Hz) + a mid click at ~800 Hz, 0.55 s, panned.
  - `moonpetal-chime` / `brazier-whoomp` / resolve / rime: prefer the reuse/layer recipes in the tables; add a short noise bloom under the whoomp if needed.

### 4.3 S3

- **`fastforward-whoosh`:** Pink noise, bandpass 340 → 1750 → 460 Hz (Q 2.0), plus a quiet sine 523 → 784 Hz (gain 0.08). Skip mode: 0.9 s arch. Wait mode: attack into a gentle 650 Hz airy bed (gain 0.14), sweep down 280 ms on release.
- **`good-sun-resolve` (minimal):** `level-solved.mp3` at gain 0.40, plus four rising triangle+sine bells (D4 294, E4 330, A4 440, D5 587 Hz) at 0 / 320 / 680 / 1150 ms, lowpass 2800 Hz, 1.8 s tail. (Any warm rising fifth/octave figure is fine; keep it instrumental and short.)
- **`rime-lantern` (minimal):** `rekindle.mp3` at 0, `beam-hit.mp3` at +220 ms, `level-solved.mp3` at +480 ms, plus a rising open chord (D4, A4, E5, F#5) attack 500 ms, release 3 s, gain 0.32.

---

## 5. Music intensity and world mapping

### 5.1 Filter and gain, not stems

Insert a low-pass, a 2.8 kHz high shelf, and a gain on the per-world **day** path **before** the existing shade muffler, so shade can still duck to 0.35 and 650 Hz. Ramp with τ ≈ 0.9 s (about 1.5–2 s to settle on a room change).

| Role / state | Trigger | Day gain | Day LPF | Shelf @ 2.8 kHz | Ambience gain |
|---|---|---:|---:|---:|---:|
| rest | L4 Crystal Mouth (`rest: true` in the harness); other calm rest beats; any lamp wait | 0.62× | 3200 Hz | −1.5 dB | 1.05× |
| default | Teach / ordinary rooms | 0.85× | 12 kHz | 0 dB | 1.00× |
| combine | L1 First Bloom, L2 Heartwood, L3 Moonpool, L4 Heart Prism, L5 Sun Altar, L6 Pools and Front + Amber Heart, L7 Mirror Storm, L8 R2–R4 | 1.05× | 18 kHz | +2.0 dB | 0.90× |
| eclipse (override) | `setEclipse('approach'\|'swell')` | 0.12× | 420 Hz | −3 dB | 0.40× |
| levelwon / won | existing `music.update` | 0.30× for ~3.5 s under the resolve (L8 uses the longer rime cue) | 6 kHz | 0 dB | 0.80× |

No rest or combine stems, and no per-world resolve tracks. That alone avoids several 900-credit music generations.

### 5.2 Music and ambience for eight v7 worlds (0 credits)

v7 ids from `design/levels/v7/sim/levels-v7.mjs` @ a12898b. The prologue (`vale`) is removed, so `music/vale.mp3` and `ambience/vale.mp3` are free to reassign.

| Level | id | Day music | Ambience | Why |
|---|---|---|---|---|
| L1 | `first-light` | `music/first-light.mp3` | `ambience/first-light.mp3` | Existing pair. |
| L2 | `elder-canopy` | `music/elder-canopy.mp3` | `ambience/elder-canopy.mp3` | Existing pair. |
| L3 | `gloamcap-hollow` (new) | `music/vale.mp3` (rate 0.93, LPF 6.5 kHz) | `ambience/vale.mp3` (rate 0.88, LPF 4.5 kHz) | Orphaned vale pair, slightly slower and darker for the dusk hollow. |
| L4 | `prism-hollow` | `music/prism-hollow.mp3` | `ambience/prism-hollow.mp3` | Existing pair. |
| L5 | `sundial-temple` | `music/sundial-temple.mp3` | `ambience/sundial-temple.mp3` | Existing pair. |
| L6 | `hourpipe-gallery` (new) | `music/sundial-temple.mp3` (rate 0.96) | `ambience/sundial-temple.mp3` (rate 0.96) | Same temple-day family as L5. Alternative, if the Level Designer wants more variety: `music/elder-canopy.mp3` at rate 1.03. |
| L7 | `drifting-isles` | `music/drifting-isles.mp3` | `ambience/drifting-isles.mp3` | Existing pair. |
| L8 | `rimeglass-crevasse` (new) | `music/prism-hollow.mp3` (rate 1.04, +2 dB @ 4 kHz) | `ambience/prism-hollow.mp3` (rate 1.04, HPF 180 Hz) | Crystal / ice family, four levels after L4. |

New dedicated tracks for L3 / L6 / L8 wait for a later, approved optional batch.

---

## 6. Phone checks (S4)

Every telegraph also has a visual (Art A3); the game stays playable muted. Audio must still work on phone speakers: **no information only below 150 Hz.**

1. Design and synth with primary energy in 200 Hz–3.5 kHz. Heartbeat, front drum, islet rise, tide swell, and the eclipse note all need mid harmonics, not a sub-only fundamental.
2. Optional 0-credit improvement to the *existing* shade drone (not required for v7 cues): keep 36–82 Hz for headphones, and add a parallel soft harmonic at 3× and 4× (bandpass 200–650 Hz) so shade is also legible on phones.
3. High-pass preview (uncommitted `preview-phone/`):
   ```bash
   ffmpeg -y -i sfx/<cue>.mp3 \
     -af "highpass=f=150:poles=2,highpass=f=150:poles=2,lowpass=f=7500:poles=2" \
     preview-phone/<cue>.mp3
   ```
   The cue must remain recognisable after this preview. A real phone-speaker listen is still needed before sign-off (not available in this environment).
4. Spectrum check on the active region (frames above about −45 dBFS): band RMS 20–150 Hz vs 150–4000 Hz vs total.
   - Standard cues: energy in 150–4000 Hz ≥ 65% of total, and peak loss after a 150 Hz high-pass ≤ 4 dB.
   - Low-character cues (`islet-rise`, `front-drum`, `tide-swell`, `eclipse-swell`, `heartbeat`): ≥ 50% above 150 Hz, peak loss ≤ 6 dB, and post-high-pass peak ≥ −9 dBFS.
   - Run the same check on a short offline capture of every synth cue (for example 3 s of the loop or one-shot).

---

## 7. File sizes and credits

### 7.1 Sizes vs the 3 MiB per-file Worker limit

At 48 kHz / 96 kbps MP3, short SFX are a few tens of KB; a 4 s stinger is about 50 KB.

| Group | Files | Largest | Total | Per-file 3 MiB |
|---|---:|---|---|---|
| Shipped day / night / shade | 3 | day.mp3 1,392,812 B | 3,319,644 B (3.17 MiB) | Pass (already split across Workers) |
| Batch 1A ambience | 6 | ~272 KB | ~1.55 MB | Pass |
| Batch 2 day music | 6 | ~699 KB | 4,161,288 B (3.97 MiB) | Pass per file; already needs a split bundle |
| Batch 1B + 1C SFX | 18 | level-solved 25,388 B | ~0.21 MB | Pass |
| v7 minimal | 0 new files | 0 | 0 | Pass |
| v7 full (19 short SFX, ~34 s) | 19 | rime-lantern ~50 KB | ~0.42 MB | Pass, far under the ceiling |
| Optional 3 ambience + 3 music | 6 | ~0.70 MB each music | ~2.9 MB | Pass per file; do not pack into one Worker with existing music |

The library as a whole already exceeds 3 MiB (shipped 3.17 MiB + Batch 2 3.97 MiB + ambience ~1.55 MiB). Keep split Workers. The v7 full SFX add well under 0.5 MB and can ride with the existing SFX Worker.

### 7.2 Credit budget

Past spend: **6,966**. Remaining balance unknown. No generation in this turn.

| Batch | Contents | Estimate | Cap to ask Paul for |
|---|---|---:|---:|
| **Minimal** | All S1–S4 + burning, reuse + synth only; music reuse in §5.2 | **0** | 0 (no generation) |
| **Full** | 19 short `eleven_text_to_sound_v3` SFX; continuous / reversed / intensity stay synth or reuse | **~388** | **450** (retakes + free-plan rate-limit retries, which were not charged last time when a run did not start) |
| Optional A | 3 × ~21 s ambience for the new worlds | ~690 | only if Paul asks |
| Optional B | 3 × 60 s instrumental day loops (`eleven_music_v2_5`, `instrumental=true`) | ~2,700 | only if Paul asks |

Recommend shipping the **minimal** hook-and-synth pass first so Coder can wire events, then a full character batch if Paul approves the 450-credit cap.

---

## 8. Draft ElevenLabs prompts (full batch only)

Node type `sfx`, model `eleven_text_to_sound_v3`, one take each, mono 48 kHz / 96 kbps after post. Prompts lead with materials and envelope. Keep energy above 150 Hz. Instrumental only.

1. **`umbral-drink`** (`sfx/umbral-drink.mp3`, 2.5 s, loopable, ~28 cr)
   Hollow chilled glass tubing and dry slate resonating with a steady inward pulling draft, a thin cold siphoning hum with crisp midrange mineral shimmer around 300 to 1600 Hz and faint crystalline ice-tick overtones; smooth even envelope for a seamless loop, dry close texture.

2. **`cloud-wind`** (`sfx/cloud-wind.mp3`, 2.2 s, ~24 cr)
   Soft high-altitude laminar wind sweeping over smooth pale stone and dry grass, rising gently over one second into a warm airy midrange swell centered around 400 to 1800 Hz with a silky breeze texture, then tapering smoothly to silence; dreamy outdoor air.

3. **`bough-creak`** (`sfx/bough-creak.mp3`, 1.1 s, ~13 cr)
   Massive ancient hardwood branch flexing slowly at the pause of a heavy pendulum swing, dry fibrous oak grain creaking and straining with resonant woody midrange harmonics between 220 and 900 Hz; brief tense swell into a clean dry woody settle.

4. **`bough-hiss`** (`sfx/bough-hiss.mp3`, 1.4 s, ~16 cr)
   Dense canopy foliage and dry broad leaves rushing through cool forest air as a large bough sweeps past overhead; crisp papery leaf rustle and airy swish focused in 900 to 4500 Hz, a quick crescent rise in the middle and a soft trailing flutter.

5. **`tide-swell`** (`sfx/tide-swell.mp3`, 2.2 s, ~24 cr)
   Dark subterranean pool water lapping firmly against carved stone, layered over a rising hollow cavern resonance; woody-mineral low-mid hum from 200 to 700 Hz climbing under crisp wet water-lap and stony reflections, building cleanly over two seconds.

6. **`tide-ebb`** (`sfx/tide-ebb.mp3`, 1.6 s, ~18 cr)
   Cool air rushing softly outward through a wide hollow stone arch as dark shallow water recedes off smooth rock; a gentle downward-filtering hollow wind draft around 300 to 1400 Hz with a soft retreating water-trickle fade to silence.

7. **`moonpetal-chime`** (`sfx/moonpetal-chime.mp3`, 1.4 s, ~16 cr)
   Delicate thin blown-glass petals unfurling in still dusk air, a shimmering ascending cluster of three tiny crystalline chimes and soft glass overtones between 1200 and 4500 Hz; fragile attack with a luminous sparkling decay.

8. **`orrery-tick`** (`sfx/orrery-tick.mp3`, 0.55 s, ~7 cr)
   Heavy antique brass ring and dry carved stone gear advancing one slow measured notch, a brief granular stone-on-metal grinding scrape and a crisp muted mechanical tick centered in 400 to 2500 Hz; tight dry close recording with a short clean stop.

9. **`louvre-rattle`** (`sfx/louvre-rattle.mp3`, 0.9 s, ~11 cr)
   A row of carved sandstone shutter slats shifting and chattering lightly in their stone tracks just before pivoting open; a rapid dry clack-and-rattle of mineral clicks and faint sandy grit in 500 to 3200 Hz, crisp attack tapering cleanly within one second.

10. **`hourgate-open`** (`sfx/hourgate-open.mp3`, 1.5 s, ~17 cr)
    Warm cast-bronze and thick crystal bell struck once with a soft felt mallet, a clear bright open-fifth overtone glow centered at 587 and 880 Hz; gentle rounded attack and luminous ringing decay in a dry sunlit stone courtyard.

11. **`hourgate-close`** (`sfx/hourgate-close.mp3`, 1.4 s, ~16 cr)
    Two measured strikes on a damped antique bronze bell descending a warm third from 587 Hz to 494 Hz, soft wooden-mallet attack, clear metallic midrange ring and slightly muted sustain, a stately signal that a stone gate is about to shut.

12. **`eclipse-swell`** (`sfx/eclipse-swell.mp3`, 2.0 s, ~22 cr)
    A powerful inward rush of cool dry wind drawing into a vast hollow stone chamber as heavy mineral walls expand; a sweeping hollow-pipe draft rising from 220 to 950 Hz with a subtle resonant slate texture and taut crystalline tension, cresting at two seconds.

13. **`eclipse-release`** (`sfx/eclipse-release.mp3`, 1.8 s, ~20 cr)
    A wide outward rush of warming breeze releasing from a hollow stone gallery into open sunlit air, with a gentle bloom of soft distant plucked-string harmonic shimmer around 500 to 2400 Hz; an initial release of pressure easing into luminous calm.

14. **`front-drum`** (`sfx/front-drum.mp3`, 1.1 s, ~13 cr)
    A large taut hide frame drum struck twice with a heavy soft-wrapped wooden beater in a steady warning cadence; punchy warm woody shell resonance and a crisp skin-overtone snap centered in 180 to 900 Hz, dry courtyard reflection, clear and authoritative.

15. **`brazier-whoomp`** (`sfx/brazier-whoomp.mp3`, 1.2 s, ~14 cr)
    A dry brass oil bowl catching flame in an instant bright golden whoomp, a warm airy flame-bloom surge across 250 to 1800 Hz with lively crisp ember crackles and a brief bright metallic ring of the heated bronze bowl; uplifting energetic decay.

16. **`islet-rise`** (`sfx/islet-rise.mp3`, 2.0 s, ~22 cr)
    A floating slab of weathered limestone grinding upward through crisp high-altitude air into place; textured mid-low stone scraping and tumbling fine gravel grit rich in 180 to 1400 Hz harmonics, swelling over one second and settling with a resonant earthy thud.

17. **`evil-burn`** (`sfx/evil-burn.mp3`, 2.0 s, loopable, ~22 cr)
    Parched sun-baked quartz and heated dry glass crackling with sharp taut sizzling static and a thin metallic heat-shimmer whine between 700 and 3800 Hz; a steady urgent dry searing texture with crisp high-mid bite, even seamless-loop envelope.

18. **`good-sun-resolve`** (`sfx/good-sun-resolve.mp3`, 3.5 s, ~40 cr)
    Warm acoustic nylon harp, close-miked felt piano, and bright delicate celesta playing a luminous rising four-note major cadence (an upward step, an open fifth leap, a radiant settling chord) over a soft muted string swell; clear midrange acoustic sparkle, tender triumphant serenity fading smoothly to silence.

19. **`rime-lantern`** (`sfx/rime-lantern.mp3`, 4.0 s, ~45 cr)
    Thin crystalline frost shattering cleanly into sparkling glassy chimes as a radiant golden flame blooms inside a great quartz lantern, expanding into an ascending luminous chord of resonant nylon harp, warm felt piano, bright celesta overtones, and glowing high bowed-string harmonics; unmistakable triumphant warmth and the restoration of light, fading gracefully across four seconds.

Post-process (done 2026-12-01): raw bytes under `/workspace/lumen-audio/raw/v7/`; trim silence; loudness to match existing SFX; loop crossfade only on `umbral-drink` and `evil-burn`; phone-band check and mid-forward remix where needed; `manifest.json` / `MANIFEST.md` / this plan updated with actual credits.

---

## 9. Open questions for the Level Designer

**All seven were answered on 2026-12-01 (see the revision at the top). The answers are in the 0-credit build. The original questions are kept below for the record.**

1. **Marching pools and sun-swing** are in the proposal’s mechanic table (pipe glow and hiss before a pour; sun-arc / shadow-edge only) but not in the Sound S2 list of 13. Should they stay visual-only, reuse an existing cue (for example a quiet `bough-hiss`-like air for the pipe, and no extra cue for sun-swing), or be added to the plan? No new assets are budgeted unless requested.
2. **L6 music reuse:** this plan defaults to `sundial-temple` (continuity with L5). Do you prefer that, or more variety via `elder-canopy` at a slight rate change?
3. **Lamp arrival vs rest:** if Foto walks into a ring and immediately presses E, this plan skips the quiet arrival and keeps the full rest confirmation. Should E always play a distinct confirmation even when arrival just played?
4. **Gaze lee hysteresis:** the plan ramps the whine to silence in 45–80 ms. If Foto clips in and out of a pillar corner, do you want ~150 ms hysteresis so the whine does not stutter?
5. **L6 brazier count:** L8’s Tug at the Rim lights three braziers (b, c, d), and braziers stay lit once lit (no quench cue). What is the maximum lit at once in L6, so the chord voice cap is right?
6. **L8 resolve stacking:** the plan plays `rime-lantern` alone at the relight (no second `good-sun-resolve` on top), then the mixer `won` state. Prefer that, or always play the shared resolve under it?
7. **Hook names:** Coder has not published an API for the Phase 2 telegraph hook (only the prose in the Coder work list). The signatures in §2.2 are a proposal. If Coder already has names in flight, Sound will match them.

---

## 10. Status of this folder

```
/workspace/lumen-audio/
  V7-PLAN.md                 this reviewed plan (also audio/V7-PLAN.md on branch audio)
  neon-draft/V7-PLAN-DRAFT.md  raw Neon draft
  NEON-V7-BRIEF.md             brief given to Neon (box only)
  PLAN.md, MANIFEST.md, manifest.json, ambience/, sfx/, music/
```

No files under `/workspace/shade-game` were written. No ElevenLabs flow was started.
