# Lumen audio plan (and audit)

Written: 2026-11-30 22:50 America/New_York.
Scope: read-only audit of existing audio + a first-batch plan. **No files were generated this turn** (see Credits). Game code was read at `/workspace/shade-game` and was not modified. Live site checked: https://lumen-shade-game.pvnick.workers.dev.

---

## Neon review (2026-11-30 22:54–22:59 America/New_York)

Google Gemini Neon (High) via Antigravity (`agy --model=gemini-4-neon-high`) drafted, from this folder only:

- `neon-draft/THEMES.md` — per-world Phase 2 music briefs and Batch 1 ambience pictures
- `neon-draft/PROMPTS.md` — revised ElevenLabs `text_to_sound_v2` prompts and API params
- `neon-draft/MANIFEST-REVIEW.md` — format, gain, schema, and batch-order critique

The audit in §§1–6 (file inventory, loop seams, mixer hooks, live sizes, credit-check failure) is original measurement, not Neon. Section 7 and the manifest were then **reviewed and accepted with edits**:

- **Accepted:** rewrite prompts to lead with materials/envelope and drop negative-token traps (“no birds…”, “not gory”, “sigh of light”) that can make the SFX model attend to the forbidden noun; no wordless choir / vocal formants; prefer **`.mp3`** delivery (Safari/`decodeAudioData`, matches shipped day/night/shade); recalibrate SFX *suggested* gains because the sfx bus is 0.9 into destination while music master defaults to `0.6² = 0.36`; Batch 1C (`rekindle`, `open`, `creep`, `tick`) next if credits remain, before new UX cues or music; 1.5–2.0 s world-ambience crossfade; music mute also mutes ambience; footstep playback-rate jitter in the mixer rather than spending credits on variants first; loader-ready manifest fields (`gain`, `cue`, `hook_status`, `pitch_jitter`, `cooldown_ms`).
- **Corrected:** Neon’s “Batch 1 (~1.82 MB) fits in a single 3 MB Worker” is true **for the new files alone**. The three *already shipped* loops are 1,392,812 + 1,366,316 + 560,516 = **3,319,644 bytes (3.17 MiB)** and are already split across `lumen-audio-day` / `lumen-audio-night` / `lumen-audio-shade`. New ambience should be a **new Worker** (or split), not packed with the existing music. Size figures for ungenerated files remain estimates.
- **Held:** first generation is still 6 ambience loops, then the 14 core SFX. No music tracks until a successful credit check shows plenty left. Do not replace shipped `shade-v3a`.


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

## 7. Creative plan (Neon-drafted themes & prompts, reviewed)

Style: mystical, dreamy, instrumental. No vocals, no speech, no choir phonemes. Soft, luminous, slightly uncanny. Foto is a small spirit of light; the shade drinks him.

Ambience beds must sit *under* the existing global day/night music: unpitched or harmonically neutral, no lead melody, no sudden events that expose a 22–24 s loop. Route a new `ambience` gain into the **music bus** (muffles and ducks in shade; muted with **M**). Crossfade 1.5–2.0 s when `LEVELS[].id` changes.

Delivery: **MP3**, 48 kHz (96 kbps stereo ambience; 64–96 kbps mono SFX), true peak ≤ −1.0 dBFS. Loudness: ambience ≈ −20 LUFS, SFX ≈ −16 LUFS. Then apply the suggested **playback gains** below, which are lower than a naive 0.3–0.45 because the sfx bus (0.9 to destination) is much hotter than the music master (default 0.36).

### Phase 2 music themes (do not generate in Batch 1)

Neon’s briefs, condensed and accepted:

- **Sunlit Vale (`vale`)** — Warm major with a spare Lydian lift. Rising four-note “sun” figure (step, fifth, settle), never a fanfare. Day: nylon harp / soft guitar, felt-piano harmonics, muted viola/cello, rare kalimba flecks. Night: the same motif slower; breathy alto flute and muted celesta, fewer plucks. This motif can later be echoed, not replaced, by other worlds.
- **First Light (`first-light`)** — Vale idea as a lullaby: major pentatonic, two or three notes and generous silence. Day: at most two voices (felt piano + soft harp/celesta). Teaching-safe headroom for tutorial cues.
- **Elder Canopy (`elder-canopy`)** — Swaying Dorian / minor in a slow 6/8, heavier and older than the Vale. Low trunk drones, glassy high harmonics like sunlit leaves, woody rather than horror.
- **Prism Hollow (`prism-hollow`)** — Refractive Aeolian / minor. Crystal bells, dry cave air (not huge slapback), small pitch drifts like bent sunbeams. No music-bed in the Batch 1 ambience.
- **Temple of the Sundial (`sundial-temple`)** — Solar Mixolydian, descending fifth, ceremonial but not martial. Soft instrumental pads (muted horn / cello / harmonium — **not** choir). Measured pulse like a shadow crawling.
- **Drifting Isles (`drifting-isles`)** — Unresolved Lydian / suspended ninths, least bass of the six, high airy pads and thin shimmer for light-bridges, never a fanfare.

Global **shade** (`shade-v3a` + synth drone) stays the cross-world threat in Batch 1.

### Batch 1A — ambience loops (generate first)

`text_to_sound_v2`, `loop: true`. Suggested music-bus gains in parentheses.

1. **`ambience/vale.mp3`** (22 s, influence 0.45, gain 0.35) — *Seamless looping natural outdoor ambience of a warm sunlit meadow bordering a quiet forest. Soft steady summer breeze moving through tall grass and leafy trees, open warm valley air, subtle wide stereo space, barely audible faraway wooden wind-chime shimmer drifting softly on the breeze. Continuous even texture with smooth gentle air movement. No voices, no melody, no sudden transients.*
2. **`ambience/first-light.mp3`** (22 s, 0.45, gain 0.30) — *Seamless looping quiet dawn meadow ambience at first sunrise. Cool dew-softened outdoor stillness, feather-light breeze grazing low grass, delicate airy warmth of early morning light in a sheltered clearing, wide stereo, sparse and calm. Steady whisper-quiet natural air bed with no prominent events. No voices, no melody, no sudden transients.*
3. **`ambience/elder-canopy.mp3`** (24 s, 0.45, gain 0.38) — *Seamless looping outdoor ambience high inside an ancient giant redwood forest canopy. Deep resonant wind moving slowly through massive treetops far overhead, vast woody timber stillness, soft layered rustling of high foliage, faint hushed coolness of deep shaded ferns far below, wide stereo, solemn and serene. Continuous smooth texture without sharp cracks or loud creaks. No voices, no melody, no sudden transients.*
4. **`ambience/prism-hollow.mp3`** (24 s, 0.50, gain 0.34) — *Seamless looping ambience of a quiet dry subterranean quartz crystal cavern. Slow cool underground air drifting softly through smooth stone galleries, subtle hollow mineral room tone, whisper-faint delicate crystalline air shimmer like stillness inside glass chambers, controlled dry acoustics, wide stereo, hushed and serene. Even continuous texture without prominent drips or metallic rings. No voices, no melody, no sudden transients.*
5. **`ambience/sundial-temple.mp3`** (22 s, 0.45, gain 0.35) — *Seamless looping outdoor ambience of a sun-warmed empty sandstone temple courtyard open to the sky. Soft dry warm breeze gliding across weathered carved stone walls and pillars, spacious golden courtyard air resonance, very faint distant flutter of dry linen cloth in steady light wind, wide stereo, serene and ceremonial. Even continuous airflow with no sharp snaps. No voices, no melody, no sudden transients.*
6. **`ambience/drifting-isles.mp3`** (24 s, 0.45, gain 0.36) — *Seamless looping high-altitude sky ambience above a quiet sea of clouds. Thin silky laminar breeze drifting weightlessly through open air, soft pillowy cloud-hush, expansive open-horizon stereo width, light and airy with minimal low bass rumble, serene and dreamlike. Continuous smooth airflow without howling gusts or whistling peaks. No voices, no melody, no sudden transients.*

Post: 0.6–0.8 s equal-power crossfade on the WAV before MP3 encode; check first/last sample jump and 10 ms RMS; high-pass rumble if needed (keep elder-canopy clean below ~100 Hz so it does not fight the 55 Hz drone). Estimated ~264–288 KB each, well under 3 MB per file. Host in a **new** audio Worker (see correction above).

### Batch 1B — core SFX (generate after 1A)

`loop: false`. Hook names must stay accurate. Pitch jitter on footsteps at playback time.

| File | Hook | Dur (API / trim) | Gain | Influence | Prompt |
|---|---|---|---|---|---|
| `sfx/footstep-grass.mp3` | **New** walk cycle (vale, first-light, forest) | 0.5 / ~0.25 s | 0.18 | 0.60 | Single isolated light footstep of a tiny nimble barefoot creature stepping softly onto dry meadow grass and firm earth. Delicate muted brush of blades and faint soft pad contact, crisp and brief, close dry foley recording, decay under 200 ms. Dry one-shot, no music, no voices. |
| `sfx/footstep-stone.mp3` | **New** (temple, stone paths) | 0.5 / ~0.22 s | 0.20 | 0.60 | Single isolated light soft footstep of a small agile spirit stepping on dry weathered sandstone tile. Subtle muted soft tap with tiny fine dust grit, feather-light not heavy boots, close dry foley recording, very short decay under 180 ms. Dry one-shot, no music, no voices. |
| `sfx/footstep-wood.mp3` | **New** (elder-canopy bridges) | 0.5 / ~0.25 s | 0.22 | 0.60 | Single isolated light footstep of a tiny nimble creature on an old weathered timber plank of a suspended wooden bridge. Soft hollow wooden tap with a whisper-faint warm timber resonance, feather-light impact, close dry foley recording, decay under 220 ms. Dry one-shot, no music, no voices. |
| `sfx/footstep-crystal.mp3` | **New** (prism-hollow) | 0.5 / ~0.26 s | 0.18 | 0.60 | Single isolated light footstep of a tiny delicate creature on smooth polished quartz crystal floor. Crisp gentle glassy tap with a barely audible high crystalline ping, clean dry close foley recording, short decay under 240 ms. Dry one-shot, no music, no voices. |
| `sfx/footstep-cloud.mp3` | **New** (drifting-isles) | 0.6 / ~0.30 s | 0.15 | 0.60 | Single isolated feather-light footstep of a small spirit landing softly on a dense springy cloud cushion. Gentle airy puff and velvet-soft muted cushion thump, weightless and dreamy, close dry sound design, decay under 260 ms. Dry one-shot, no music, no voices. |
| `sfx/jump.mp3` | **New** (Space / jumpQueued) | 0.6 / ~0.45 s | 0.28 | 0.55 | Quick delicate upward air whoosh with a faint warm crystalline light-sparkle lift, sound of a tiny glowing light spirit hopping gently off the ground. Feather-light, breezy, ascending soft flutter, crisp onset and clean fade under 450 ms. Dry one-shot, no music, no voices. |
| `sfx/land.mp3` | existing `sfx('land')` | 0.5 / ~0.32 s | 0.32 | 0.60 | Soft grounded landing settle of a small nimble light spirit touching down after a jump. Gentle muffled padded thump with a tiny whisper of settled dust and faint warm light shimmer, tactile and light rather than heavy crash, clean decay under 320 ms. Dry one-shot, no music, no voices. |
| `sfx/lever.mp3` | split `sfx('use')` for levers | 0.8 / ~0.70 s | 0.36 | 0.55 | Tactile mechanical pull of an old carved wooden and aged bronze temple lever clicking firmly into place. Warm wooden slide, solid brass latch clunk, followed by a subtle soft golden bell-like sparkle confirming activation, clean dry recording. One-shot, no music, no voices. |
| `sfx/crystal-turn.mp3` | split `sfx('use')` for crystals | 0.9 / ~0.80 s | 0.36 | 0.55 | Carved quartz crystal prism rotating one notch on a smooth stone pedestal. Brief velvety stone-and-glass rotational slide settling into a crisp glassy detent click with a delicate harmonic crystal ring, mystical and precise, dry acoustics. One-shot, no music, no voices. |
| `sfx/beam-hit.mp3` | split Prism `K.sfx('chime')` on `lockLit` (leave `chime` for `levelDone`) | 1.4 / ~1.30 s | 0.46 | 0.55 | Focused beam of pure sunlight locking into a carved quartz crystal receptacle. Crisp luminous ignition flare followed by a bright refractive glass-harp shimmer and a warm two-note ascending crystalline harmonic bloom, clear confirmation without a long fanfare, smooth natural decay. One-shot, no music bed, no voices. |
| `sfx/lamp-rest.mp3` | **New** when `resting` becomes true | 1.6 / ~1.50 s | 0.34 | 0.50 | Warm sanctuary lantern gently brightening as a small spirit settles beside it to rest. Soft hearth-flame whoosh blooming warmly inside glass, accompanied by a gentle calming warm celesta harmonic swell that settles into cozy stillness, comforting and tranquil, smooth fade-out. One-shot, no music bed, no voices. |
| `sfx/warn.mp3` | existing `sfx('warn')` (must stay audible when music is muted) | 0.9 / ~0.85 s | 0.55 | 0.60 | Crisp urgent yet mystical danger alert chime for a dreamy fantasy game. Three quick, clear plucked glass-bell warning pulses in a tense slightly descending minor interval, like a flickering lantern signaling imminent darkness, sharp legible attack without harsh electronic buzzer or shrillness, clean short decay. One-shot, no music, no voices. |
| `sfx/death.mp3` | existing `sfx('die')` | 1.8 / ~1.70 s | 0.50 | 0.55 | A small luminous lantern flame and fragile crystal glow gently extinguishing into cool dark air. Soft descending hollow glass harmonic fading downward, delicate whisper of cooling embers and fine ash dispersing on a muted draft, melancholic and tender, smooth fade to silence. One-shot, no music bed, no voices. |
| `sfx/level-solved.mp3` | existing `sfx('chime')` in `levelDone()` only | 2.5 / ~2.30 s | 0.48 | 0.55 | Mystical peaceful puzzle-solved chime on pure acoustic celesta and warm tuned glass bells. A gentle rising four-note major pentatonic arpeggio resolving onto a luminous airy high octave bell shimmer, triumphant yet serene and intimate, natural resonant decay into silence. Pure instrumental one-shot, no backing music, no voices. |

### Batch 1C — remaining live synth hooks (only if credits remain)

These already have call sites; replacing them avoids lush new death/rest cues sitting next to oscillator beeps.

- `sfx/rekindle.mp3` — `sfx('rekindle')`, 1.3 s, gain 0.40 — *Small lantern flame and golden light spirit gently reigniting into warmth. Crisp warm spark bloom rising into a luminous two-note ascending celesta and glass-chime shimmer, hopeful and restorative, clean natural tail. One-shot, no music bed, no voices.*
- `sfx/open.mp3` — `sfx('open')`, 1.5 s, gain 0.44 — *Ancient sunlit stone sanctuary mechanism awakening with pure light. Subtle warm sliding sandstone resonance blooming into an airy ascending harmonic fifth on resonant bells and glass, clear magical opening cue, smooth decay. One-shot, no music bed, no voices.*
- `sfx/creep.mp3` — `sfx('creep')`, 1.2 s, gain 0.42 — *Soft ominous shadow tide inching closer across forest ground. Low velvety rushing dark draft with a subtle descending hollow resonant hum and quiet dry rustle, uncanny and hushed without harsh noise, smooth decay. One-shot, no music, no voices.*
- `sfx/tick.mp3` — `sfx('tick')`, 0.5 s trim ~0.22, gain 0.34 — *Single crisp resonant tap of a carved sandstone and brass sundial timepiece. Clean dry mineral click with a delicate short crystalline overtone, precise and calm, decay under 160 ms. Dry one-shot, no music, no voices.*

UX cues (`climb`, `lamp-wait`, `ui-click`) wait until Coder wires hooks. Music themes wait for a second credit check.

### Post-process (when generation is possible)

1. Save raw bytes under `raw/`.
2. Trim leading/trailing silence below about −60 dBFS (keep a few milliseconds if needed for a loop).
3. Ambience: equal-power crossfade of the last ~0.6–0.8 s into the first; verify sample jump and 10 ms RMS.
4. Loudness: ambience ≈ −20 LUFS, SFX ≈ −16 LUFS; true peak ≤ −1 dBFS.
5. Encode MP3 48 kHz as above. Every file well under 3 MB (expected: ambience ≲ 300 KB, SFX a few tens of KB).
6. Sanity-check duration, mid-file RMS not silence, no clip. Listening is not available here.
7. Fill measured size, duration, LUFS, true peak, and MD5 into `manifest.json`.

---

## 8. Status of this folder

```
/workspace/lumen-audio/
  PLAN.md, MANIFEST.md, manifest.json   audit + Neon-reviewed plan
  neon-draft/                           Neon THEMES, PROMPTS, MANIFEST-REVIEW
  ambience/  sfx/                       empty (waiting on generation)
  raw/                                  empty (raw ElevenLabs bytes, not for git unless small)
```

Mirrored (without `raw/`) to `/workspace/lumen-audio-repo` on branch `audio`. Nothing was written under `/workspace/shade-game`.

**Generation has not started.** `user-Elevenlabs` `account_get_usage` still requires a `user_read` re-grant; the call was not retried after that failure, and the service was not reached another way. Tier and remaining credits are unknown. The MCP catalog has no sound-effects tool (account + agents + creative image/speech/video tools only); when credits can be read, generation should use a sanctioned SFX path if one appears, otherwise report the gap — do not spend credits via an unsanctioned workaround.
