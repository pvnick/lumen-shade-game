# Lumen audio plan (and audit)

Written: 2026-11-30 22:50 America/New_York.
Scope: read-only audit of existing audio + a first-batch plan. **No files were generated this turn** (see Credits). Game code was read at `/workspace/shade-game` and was not modified. Live site checked: https://lumen-shade-game.pvnick.workers.dev.

---

## 1. Inventory — `/workspace/shade-game-audio`

11 files. No metadata tags beyond encoder (`Lavf` / `Lavc`). No filename or tag evidence of vocals; vocal presence was not verified by ear or transcription. README in the game tree says day/night came from ElevenLabs Music (`eleven_music_v2`) and the first shade layer was derived from the night theme (pitched down an octave, filtered, echoed). `shade-v3a` is a later alternate (see below).

Sizes are exact byte lengths. Bitrate is the stream/format bitrate from ffprobe. Loudness is ffmpeg `ebur128=peak=true` integrated LUFS and true peak. Loop checks used a full PCM decode (game-style): first vs last 10 ms RMS, and the absolute jump between the last and first sample.

| File | Format | sr / ch | Duration (container / decoded) | Bitrate | Bytes | LUFS / TP | Role | Loop? | Vocals? |
|---|---|---|---|---|---|---|---|---|---|
| day-loop.wav | wav pcm_s16le | 48 kHz / 2 | 116.000 s / 116.000 s | 1536 kbps | 22,272,078 | −17.1 / −5.1 dBFS | Day layer source loop | Yes — sample jump 0.00525 (−45.6 dBFS); 10 ms RMS −19.90 vs −21.99 dBFS. Clean enough. | No evidence in name/tags |
| day-original.mp3 | mp3 | 48 kHz / 2 | 120.024 s / 120.000 s | 192 kbps (container 193,182) | 2,898,322 | −12.8 / −0.7 dBFS | Untrimmed day source | **No** — start almost quiet (sample 0.00083), end loud (0.24488); jump 0.244. LRA 3.5 LU. | No evidence in name/tags |
| day.mp3 | mp3 | 48 kHz / 2 | 116.040 s / 116.000 s | 96 kbps (container 96,022) | 1,392,812 | −17.6 / −5.3 dBFS | **Deployed day loop** | Usable, slightly worse than WAV: jump 0.02140 (−33.4 dBFS); 10 ms RMS −20.64 vs −22.43 dBFS. MP3 padding is not trailing silence (content to last frame). | No evidence in name/tags |
| night-loop.wav | wav pcm_s16le | 48 kHz / 2 | 113.800 s / 113.800 s | 1536 kbps | 21,849,678 | −19.7 / −4.3 dBFS | Night layer source loop | Yes — jump 0.00346 (−49.2 dBFS); 10 ms RMS −25.59 vs −22.73 dBFS. Cleanest WAV seam. LRA 8.7 LU (more dynamics than day). | No evidence in name/tags |
| night-original.mp3 | mp3 | 48 kHz / 2 | 120.024 s / 120.000 s | 192 kbps (container 193,182) | 2,898,322 | −23.3 / −6.2 dBFS | Untrimmed night source | **No** — ~185 ms leading silence; last ~1.18 s below −60 dBFS. LRA 18.7 LU. Same byte size as day-original.mp3 but different MD5. | No evidence in name/tags |
| night.mp3 | mp3 | 48 kHz / 2 | 113.832 s / 113.800 s | 96 kbps (container 96,023) | 1,366,316 | −20.1 / −4.6 dBFS | **Deployed night loop** | Usable: jump 0.01004 (−40.0 dBFS); 10 ms RMS −26.00 vs −23.18 dBFS. | No evidence in name/tags |
| shade-loop.wav | wav pcm_s16le | 48 kHz / **1** | 80.000 s / 80.000 s | 768 kbps | 7,680,078 | −17.6 / −1.5 dBFS | Older shade source loop (not what the game ships) | Weak energy match: 10 ms RMS −17.61 vs −22.21 dBFS (**4.60 dB**); 200 ms RMS ratio 0.398. Sample jump is small (0.00192) so more of a level bump than a click. | No evidence in name/tags |
| shade-original.mp3 | mp3 | 44.1 kHz / 2 | 0.522449 s / 0.480 s | 128 kbps (container 397,298 — tiny file, header-skewed) | 25,946 | −12.8 / −0.4 dBFS | **Stub / failed take**, not a shade track | Not a loop. Jump 0.377. Unusable. | No evidence in name/tags |
| shade-v3a-loop.wav | wav pcm_s16le | 48 kHz / **1** | 80.000 s / 80.000 s | 768 kbps | 7,680,078 | −22.1 / −2.7 dBFS | Source loop of the shipped shade layer | Better than shade-loop.wav: 10 ms RMS −21.37 vs −18.71 dBFS (2.66 dB); jump 0.00369 (−48.7 dBFS). | No evidence in name/tags |
| shade-v3a.mp3 | mp3 | 48 kHz / **1** | 80.040 s / 80.000 s | 56 kbps (container 56,023) | 560,516 | −22.5 / −3.1 dBFS | **Deployed shade loop** (same MD5 as `shade-game/audio/shade.mp3` and the live file) | Usable: jump 0.01604 (−35.9 dBFS); 10 ms RMS −21.90 vs −19.33 dBFS. Quieter than the other shade.mp3 in this folder. | No evidence in name/tags |
| shade.mp3 | mp3 | 48 kHz / **1** | 80.040 s / 80.000 s | 56 kbps (container 56,023) | 560,516 | −18.1 / −1.9 dBFS | Alternate encode of older shade-loop.wav. **Same size as v3a but different MD5** (`094446d8…` vs `a57f064e…`). Not used by the game or the live site. | Jump 0.00244; 10 ms RMS −18.04 vs −22.67 dBFS (energy mismatch inherited from shade-loop.wav). | No evidence in name/tags |

No file had clipped samples at |x| ≥ 0.999 on a full decode. `shade-original.mp3` is the only broken asset.

MD5 (content):

- day.mp3 = `1bf1fab848374dfe3166a55cdf0738c1` (workspace, game folder, and live — identical)
- night.mp3 = `da66fd26f673ec78f6116d781b404a44` (same)
- live / game `shade.mp3` = shade-v3a.mp3 = `a57f064e41ea2b9846480b92c0757f6a`
- folder `shade.mp3` = `094446d840e769b36c72f5e91b3b0594` (not shipped)

---

## 2. Mixer (`/workspace/shade-game/audio.js`, `sfx.js`)

Do not edit these files; this is a hook map for Lumen Coder later.

### Music graph

- Tracks loaded: `day`, `night`, `shade` only. URL is `window.LUMEN_AUDIO[name]` (standalone data URI) or `audio/${name}.mp3`.
- `fetch` → `decodeAudioData` → `AudioBufferSourceNode` with `loop = true`. Day starts at 0 and flips `ready`. Night and shade start at a random offset in `[0, 0.5 * duration)`.
- Started from a user gesture (`music.start()` on Play / the notes button). Volume default **0.6**, mute default off; both persisted as `lumenMusicVol` / `lumenMusicMuted`. Output gain is `volume * volume` (perceptual), or 0 if muted.
- Controls in `main.js`: **M** `music.toggleMute()`, **-** / **=** `music.setVolume(±0.1)`, plus the HUD button and slider. These affect the music master only.

Buses / filters:

1. **master** (Gain) → destination.
2. **lp** (Biquad low-pass, Q 0.9) → master. Open 18,000 Hz; shut 650 Hz.
3. **bus** (Gain) → lp. Day and night go through this bus. In shade it ducks to **0.35** (`DUCK_MIN`). Frequency sweep: `18000 * (650/18000)^pow(s, 0.8)`.
4. **gains.day / gains.night** → bus. Crossfade with the sun, tau **1.2 s**: day = `dayAmt * 0.9`, night = `(1 - dayAmt) * 1.0`.
5. **gains.shade** → master (does **not** go through the muffle filter). Level `min(1.1, pow(s, 1.1) * (0.85 + 0.35 * drain))`. Tau 0.22 s entering shade, 0.3 s leaving.
6. **drone** (synthesized: detuned saws at 55 / 55.7 Hz, triangle 82.4, sine 36.7, low-passed at 320 Hz, LFO 0.18 Hz on cutoff) → master. Level `pow(s, 1.5) * (0.10 + 0.08 * drain)`.
7. On `state === 'won' | 'levelwon'`: shade forced to 0, shade gain and drone to 0. On `state === 'dead'`: shade forced to 1.

`main.js` calls `music.update(sky.dayAmt, audioShade, 1 - clamp(meter/100), state)` each frame.

There is **no per-world music or ambience bus**. Every world shares these three loops.

### SFX (`sfx.js`)

All current SFX are **synthesized** (oscillators + one reusable 1 s white-noise buffer). No SFX files are loaded.

- Own gain bus at **0.9**, connected **straight to `ctx.destination`**, not through `music` master — muting music leaves danger cues audible (v6.1).
- Silent until `music.start()` has created a running `AudioContext`.
- Public API: `sfx(name)` (also `K.sfx` from levels). Unknown names are ignored. `sfxLog` records names for tests.

Existing cues and exact call sites:

| Cue | Synthesis (current) | Trigger |
|---|---|---|
| `use` | triangle 660→990 Hz + delayed sine 1320 Hz | `main.js` interact (**F** / use): levers, crystals, any `nearestInter()` |
| `chime` | four sines 880, 1108, 1320, 1760 | `levelDone()` — level solved; **also** Prism Hollow sun-lock lighting (`levels.js` when `lockLit` rises) |
| `open` | sines 523 + delayed 784 | Temple sun-gate opens; Drifting Isles light-bridge appears; sundial event becomes “go” (`isGo`) |
| `warn` | three square beeps (740, 740, 554) | Danger telegraph, first time a warning key appears (`main.js`) |
| `tick` | short 1200 Hz sine | Sundial countdown (≤ 3.2 s) and “not yet go” time events |
| `creep` | falling saw 110→82 Hz | Shade creeping toward Foto (Vale / creep hint) |
| `rekindle` | rising sine 392→784 + triangle 988 | Respawn |
| `land` | 120 ms noise, 500 Hz low-pass, peak 0.12 | Hard landing only (`P.vel.y < -6`) |
| `die` | sine 330→110 + 500 ms noise | Death |

**No hooks today** for: footsteps (any surface), jump / double jump, lamp **rest** start, lamp **wait** toggle, climb, sprint, distinct lever vs crystal, a beam-hit cue separate from the victory chime, or UI clicks. Rest/wait only show on-screen hints.

---

## 3. Worlds and what music they have

`LEVELS` order in `levels.js`:

| Index | id | Name | Music / ambience today |
|---|---|---|---|
| 0 | `vale` | The Sunlit Vale (prologue; village and forest, journey to the Sun Beacon) | Shared day / night / shade only |
| 1 | `first-light` | First Light (tutorial) | Shared day / night / shade only |
| 2 | `elder-canopy` | The Elder Canopy | Shared day / night / shade only |
| 3 | `prism-hollow` | Prism Hollow (crystal cave) | Shared day / night / shade only |
| 4 | `sundial-temple` | Temple of the Sundial | Shared day / night / shade only |
| 5 | `drifting-isles` | The Drifting Isles (floating sky islands) | Shared day / night / shade only |

Sky/fog themes already differ per maze; audio does not.

---

## 4. Live site assets

https://lumen-shade-game.pvnick.workers.dev is a bundled HTML document (885,381 bytes). `window.LUMEN_AUDIO` is referenced but **not** embedded (`data:audio` count = 0). The mixer falls back to `audio/${name}.mp3`.

Live audio (HTTP 200, `content-type: audio/mpeg`), hashes match `/workspace/shade-game/audio/`:

| URL | Bytes | % of 3 MiB (3,145,728) | Notes |
|---|---|---|---|
| `/audio/day.mp3` | 1,392,812 | 44.3% | Same file as local day.mp3 |
| `/audio/night.mp3` | 1,366,316 | 43.4% | Same file as local night.mp3 |
| `/audio/shade.mp3` | 560,516 | 17.8% | Same as shade-v3a.mp3, not folder shade.mp3 |

README: these three are served via service bindings to `lumen-audio-day`, `lumen-audio-night`, `lumen-audio-shade` so each Worker stays under the **free-plan 3 MB** limit. Standalone `lumen-standalone.html` embeds the three MP3s as data URIs (~5 MB total).

Nothing currently deployed is near the 3 MB cap. The 192 kbps originals (2,898,322 bytes = 92.1% of 3 MiB) would be uncomfortably close and should not be deployed. The WAV loops (7.3–21.2 MiB) cannot be Worker assets as-is. New ambience/SFX must stay well under 3 MB **per file** (target: ambience ~96 kbps, short mono SFX).

---

## 5. ElevenLabs credits

`user-Elevenlabs` / `account_get_usage` was called once (read-only). It failed: the connector needs an additional `user_read` permission. The product asked that this not be retried until Paul re-approves the ElevenLabs sign-in, and that the service not be reached another way.

**Tier, credits used, credits remaining, and reset date are therefore unknown this turn.** Paul is reported to have cancelled the paid subscription around October 2026; that could not be confirmed from the API. **No sound, music, or other ElevenLabs generation was attempted.**

When the connector is re-authorized: check `account_get_usage` before and after the first batch; stop if the balance cannot cover the remaining items.

---

## 6. Prioritized gaps (existing audio)

1. **No per-world ambience or themes.** Six distinct worlds share one day/night/shade bed. This is the largest musical gap.
2. **SFX are all tiny synth beeps.** No footsteps, no jump, no rest, no surface materials. `land` only fires on hard landings. Lever and crystal share `use`. Victory `chime` is reused for the Prism Hollow sun-lock, so a beam hit sounds like a solve.
3. **shade-loop.wav / folder shade.mp3** have a 4.6 dB loop-level bump; they are not what is live, but should not be redeployed. Live shade (v3a) is quieter (−22.5 LUFS) and loops better, but is mono 56 kbps.
4. **shade-original.mp3** is a 0.52 s stub — ignore.
5. **day-original.mp3 / night-original.mp3** do not loop; night-original fades in and out. Keep as sources only.
6. **Deployed MP3 seams** are slightly worse than the WAV masters (jumps around −33 to −40 dBFS). A gapless re-encode (or slightly longer crossfade) would be a cheap polish. Not a blocker.
7. **No music tracks for later worlds** beyond the global day/night beds. First generation batch should be ambience + SFX, not new music, unless credits are plentiful after a successful balance check.
8. **New files need mixer hooks.** Ambience and most new SFX cannot play until Coder wires buses and call sites. Assets can still be prepared.

---

## 7. Creative plan (first batch + later music)

Style for everything: mystical, dreamy, instrumental. No vocals, no lyrical humming, no speech. Soft, luminous, slightly uncanny — Foto is a small spirit of light, and the shade drinks him.

### Music themes (not in the first generation batch)

These are briefs for a later music pass, after ambience/SFX and a credit check. Each world should eventually have a short identifiable motif that can live over or instead of the global day bed, plus a dusk/night color.

- **Sunlit Vale** — Open, pastoral, hopeful. Soft plucked strings or a gentle harp ostinato, warm pads, a simple rising four-note “sun” figure. Village bells very distant and sparse; forest leaves as texture, not cartoon birds stacked on top of the music. Night: the same motif slower, more flute/pad, fewer plucks.
- **First Light** — The tutorial: the Vale idea reduced to almost a lullaby. Sparse, clear, teaching-safe. One or two instruments. Should feel like dawn learning to be a day theme, not a new genre.
- **Elder Canopy** — Vertical and woody. Low drones like huge trunks, higher glassy harmonics like leaves in sun, a slow swaying meter (rope bridges). Darker in the gloom under the Elder wall; never horror-jump, but older and heavier than the Vale.
- **Prism Hollow** — Subterranean and refractive. Crystal-like bell tones, slow filtered noise like underground air, a minor-key motif that “bends” (small pitch drifts) the way the sunbeams bend. Dry, not a huge cave slapback that muddies dialogue-less space. When a beam is held, music can open slightly (brighter harmonic) — that would be a later interactive hook.
- **Temple of the Sundial** — Stone, open air, ceremonial but not martial. Soft low choir-like pads (wordless, no phonemes), a measured pulse like a gnomon’s shadow crawling, golden midrange. Motif in a simple descending fifth, solar and calm.
- **Drifting Isles** — Weightless. High airy pads, slow harmonic clouds, barely-there wind chimes, a floating unresolved progression. Less bass than the other worlds. Bridges of light could be hinted with a thin shimmer, not a fanfare.

Global **shade** layer (already exists): keep a single cross-world shade bed, or later offer a slightly darker tint per world. Do not replace v3a in this first batch.

### Ambience loops (first batch — generate these)

One seamless 20–25 s loop per world, `loop=true`, instrumental bed without a lead melody so it can sit under the existing day/night music (suggested bus: new `ambience` gain into the **music bus**, so it muffles and ducks in shade with day/night; suggested level 0.25–0.40). Stereo, later loudness-normalized to about **−20 LUFS**, encoded ~96 kbps.

Prompts to use (also copied into `manifest.json`):

1. **vale** — `Seamless looping ambient bed, no melody and no vocals. Mystical dreamy sunlit valley: soft wind in grass and distant leaves, very sparse faraway village-like wooden wind chimes, warm air, gentle pastoral atmosphere. Instrumental only, wide stereo, no sudden events, no birds stacked in a pattern, no footsteps, no speech. Smooth loop.`
2. **first-light** — `Seamless looping ambient bed, no melody and no vocals. Quiet dawn meadow at first light: soft dew-air hush, distant gentle breeze, a few very far soft insect-like sparkles, warm and safe, tutorial-calm. Instrumental only, sparse, no sudden sounds, no speech, smooth loop.`
3. **elder-canopy** — `Seamless looping ambient bed, no melody and no vocals. Ancient giant-tree canopy high above a fern gloom: deep woody air, slow creaks of huge branches, rustling leaves far overhead, distant dripping in the shade below, mystical and heavy but not scary. Instrumental only, no speech, no animals screaming, smooth loop.`
4. **prism-hollow** — `Seamless looping ambient bed, no melody and no vocals. Subterranean crystal cave: slow hollow air, soft glassy resonances, distant water drip, faint shimmer like light through quartz, dark and beautiful, dry-ish cave, no melody, no vocals, no sudden hits, smooth loop.`
5. **sundial-temple** — `Seamless looping ambient bed, no melody and no vocals. Open-air sandstone temple around a great sundial: warm stone heat shimmer, soft open-air wind across courtyards, very distant soft cloth or banner flutter, calm ceremonial space, dry and golden, no crowd, no speech, no melody lead, smooth loop.`
6. **drifting-isles** — `Seamless looping ambient bed, no melody and no vocals. Floating sky islands above a sea of cloud: high thin wind, soft cloud-like airy hush, distant open-sky space, weightless and dreamy, no birds close to the mic, no melody, no vocals, no sudden events, smooth loop.`

Target filenames: `ambience/vale.ogg`, `ambience/first-light.ogg`, `ambience/elder-canopy.ogg`, `ambience/prism-hollow.ogg`, `ambience/sundial-temple.ogg`, `ambience/drifting-isles.ogg`. Raw ElevenLabs output in `raw/`.

### Improved SFX set (first batch — generate after ambience)

Normalize to about **−16 LUFS**, short **mono**, no loop unless noted. Keep well under 3 MB (these will be a few tens of KB).

| Planned file | Hook | Bus / vol (suggested) | Duration | Prompt |
|---|---|---|---|---|
| `sfx/footstep-grass.ogg` | **New hook needed** (walk/run cycle; grass / Vale / First Light / forest floor) | sfx bus, 0.25–0.4, slightly randomized playback rate later | 0.3–0.5 s | `Single soft footstep on lush grass and soil, light small creature, dry-ish not squelchy, no vocals, no music, short one-shot, no reverb tail longer than 200 ms.` |
| `sfx/footstep-stone.ogg` | **New hook** (temple stone, vale paths) | sfx, 0.3–0.45 | 0.3–0.5 s | `Single light footstep on weathered sandstone, small spirit, soft tap not heavy boots, short dry, no vocals, no music, one-shot.` |
| `sfx/footstep-wood.ogg` | **New hook** (Elder Canopy rope bridges / platforms) | sfx, 0.3–0.45 | 0.3–0.5 s | `Single light footstep on old wood planks of a rope bridge, faint creak, small creature, short, no vocals, no music, one-shot.` |
| `sfx/footstep-crystal.ogg` | **New hook** (Prism Hollow) | sfx, 0.25–0.4 | 0.3–0.5 s | `Single light footstep on smooth crystal and glass-like stone, faint delicate chime in the impact, short, no vocals, no music, one-shot.` |
| `sfx/footstep-cloud.ogg` | **New hook** (Drifting Isles) | sfx, 0.2–0.35 | 0.35–0.55 s | `Single soft footstep on a spongy cloud-like sky island surface, airy poof, weightless, short, no vocals, no music, one-shot.` |
| `sfx/jump.ogg` | **New hook** (Space / double jump; Foto clip already exists) | sfx, 0.35 | 0.35–0.6 s | `Light magical jump whoosh of a small spirit of light leaving the ground, soft and dreamy, short upward air, no vocals, no music, one-shot.` |
| `sfx/land.ogg` | Replace or layer on existing `sfx('land')` (hard land `vel.y < -6`) | sfx, 0.4 | 0.3–0.5 s | `Soft landing impact of a small light spirit, gentle body and foot settle, not a crash, short, no vocals, no music, one-shot.` |
| `sfx/lever.ogg` | Map to `sfx('use')` when the interact is a lever (or replace `use` for levers) | sfx, 0.45 | 0.5–0.8 s | `Wooden and bronze lever being pulled by a small creature, satisfying mechanical clunk with a faint magical glow, short, no vocals, no music, one-shot.` |
| `sfx/crystal-turn.ogg` | Map to `sfx('use')` when the interact is a crystal / sun-eye / prism | sfx, 0.45 | 0.5–0.9 s | `A large quartz prism turning on a pedestal, glassy rotational scrape and a soft tonal lock at the end, mystical, short, no vocals, no music, one-shot.` |
| `sfx/beam-hit.ogg` | Map to Prism Hollow `K.sfx('chime')` on sun-lock (leave victory `chime` for `levelDone`) | sfx, 0.5 | 0.8–1.4 s | `A focused sunbeam striking and filling a crystal sun-lock, bright refractive shimmer and a warm magical confirm, not a victory fanfare, no vocals, no music, one-shot.` |
| `sfx/lamp-rest.ogg` | **New hook** when rest begins at a lamp (`resting = true`) | sfx, 0.4 | 1.0–1.8 s | `Settling to rest beside a warm shrine lamp until dawn: soft flame bloom, gentle safe sigh of light, comforting, no vocals, no music, short one-shot with a smooth tail.` |
| `sfx/warn.ogg` | Replace existing `sfx('warn')` | sfx, 0.55 (must stay audible when music is muted) | 0.6–1.0 s | `Urgent but not shrill danger warning for a dreamy game, two or three soft tonal pulses, like light flickering in alarm, no scream, no vocals, no music, one-shot.` |
| `sfx/death.ogg` | Replace existing `sfx('die')` | sfx, 0.55 | 1.0–1.8 s | `A small spirit of light dying as shade drinks the last of his luminescence: fading glow, soft ash and smoke, descending and sad, not gory, no vocals, no music, one-shot.` |
| `sfx/level-solved.ogg` | Replace `sfx('chime')` in `levelDone()` only | sfx, 0.5 | 1.5–2.5 s | `Gentle mystical level-solved chime, dreamy four-note rising resolution, warm bells and soft pad, triumphant but quiet, instrumental, no vocals, no speech, one-shot.` |

Optional soon after (not first batch unless credits are clearly plentiful): `rekindle` (already hooked), `creep` (already hooked), `tick`, `open` (gates/bridges), climb start, wait-at-lamp toggle, UI click. Music themes only after ambience + core SFX and a second credit check.

### Post-process (when generation is possible)

1. Save raw bytes under `raw/`.
2. Trim leading/trailing silence below about −60 dBFS, except keep a few milliseconds if needed for a loop.
3. Ambience: equal-power crossfade of the last ~0.5–1.0 s into the first, then verify first/last sample jump and 10 ms RMS.
4. Loudness: ambience ≈ −20 LUFS, SFX ≈ −16 LUFS; true peak ≤ −1 dBFS; flag clipping.
5. Encode: ambience stereo Opus in Ogg (or MP3 96 kbps) ; SFX mono Opus/MP3. Every file well under 3 MB (expected << 400 KB for 25 s @ 96 kbps).
6. Sanity-check duration, mid-file RMS not silence, no clip. Listening is not available in this environment.
7. Fill `manifest.json` / `MANIFEST.md` with measured size, duration, LUFS, and the prompt actually used.

Suggested new mixer work (for Coder, not done here): an `ambience` source per `LEVELS[i].id` into the music bus; surface-aware footsteps and a `jump` call in `updatePlayer`; split `use` into lever vs crystal; point Prism lock at `beam-hit` instead of `chime`; play `lamp-rest` when rest starts.

---

## 8. Status of this folder

```
/workspace/lumen-audio/
  PLAN.md            this file
  MANIFEST.md        planned assets, all pending
  manifest.json      machine-readable pending list
  ambience/          empty (waiting on generation)
  sfx/               empty
  raw/               empty
```

Nothing was written under `/workspace/shade-game`.
