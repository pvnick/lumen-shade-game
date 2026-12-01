# Lumen — World Music Themes & Ambience Guide

*Draft prepared in `/workspace/lumen-audio/neon-draft/THEMES.md` (does not overwrite `PLAN.md`).*  
*Style mandate: mystical, dreamy, purely instrumental. No vocals, no choir phonemes, no humming, no speech.*

---

## 1. Sonic Identity & Light/Shade Grammar

Lumen is an intimate, wordless journey about **Foto**, a small spirit of light navigating sunlit paths while the shade steadily drinks his luminescence. Every musical and environmental choice should reinforce two physical feelings:

1. **Smallness inside wonder** — Foto is fragile and light-footed. The world around him is ancient, spacious, and luminous, never bombastic or cinematic-trailer loud.
2. **Sunlight as clarity, shade as absorption** — Light is open, air-filled, and rich in high harmonics; shade is not jump-scare horror, but a slow, velvet pull inward that drains brightness and warmth.

### How This Fits the Current Mixer (Audit Baseline)

All six worlds currently share three global loops in `/workspace/shade-game/audio.js`:

- **`audio/day.mp3`** (`116.0 s` decoded, `1,392,812 B`, `-17.6 LUFS`) and **`audio/night.mp3`** (`113.8 s` decoded, `1,366,316 B`, `-20.1 LUFS`) crossfade by `sky.dayAmt` (`tau = 1.2 s`, gains `dayAmt * 0.9` and `(1 - dayAmt) * 1.0`) into the music `bus`, which passes through a biquad low-pass filter (`lp`, `Q = 0.9`).
- **In shade**, the music `bus` ducks down to `0.35` (`DUCK_MIN`) and `lp` sweeps shut from `18,000 Hz` to `650 Hz`.
- **`audio/shade.mp3`** (`shade-v3a`, `80.0 s` mono, `560,516 B`, `-22.5 LUFS`) and the **synthesized low drone** (detuned saws `55 / 55.7 Hz`, triangle `82.4 Hz`, sine `36.7 Hz`, low-passed at `320 Hz` with a `0.18 Hz` LFO) route **straight to `master`**, bypassing the muffle filter.

### Two-Phase Architecture

- **Batch 1 (Immediate — Ambience + Core SFX, no new music tracks):**  
  Each world gets a **20–25 s seamless stereo ambience bed** routed through a new `ambience` gain node into the existing music `bus` (so it ducks and low-passes alongside `day.mp3`/`night.mp3` when shade closes in). Because these beds must coexist with the global day/night music without harmonic clashes, Batch 1 ambiences are **unpitched or harmonically neutral environmental textures**—no lead melody, no chord progressions, and no sudden foreground events that expose the loop boundary.
- **Phase 2 (Later Music Pass — After Credit Check):**  
  Each world receives its own bespoke day/night instrumental theme (or modular melodic motif over a world-tinted bed). The global `shade.mp3` + low drone remains the unifying threat signature across all six worlds so danger always reads instantaneously.

---

## 2. World-by-World Sonic Profiles

Worlds are listed in exact `LEVELS` order (`levels.js`).

---

### 0. `vale` — The Sunlit Vale *(Prologue: Village & Forest)*

**Emotional & Spatial Premise**  
Home before the journey deepens: warm sunlit clearings, sleepy timber eaves, footpaths winding through leafy woodland toward the Sun Beacon. The light feels generous and pastoral, yet the forest edge introduces the first quiet brush with creeping shade.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** Warm major with a subtle **Lydian lift** (raised 4th used sparingly as a "sunbeam breaking through leaves" inflection). Open fifths and ninths rather than dense triads.
- **Core Motif:** A gentle, rising **four-note "sun" figure** (ascending step, fifth, soft settling tone) that feels hummed by an instrument rather than stated like a fanfare. It anchors the whole game; later worlds echo or refract fragments of it.
- **Instrumentation Palette:**
  - *Day:* Nylon-string plucked harp or soft acoustic guitar arpeggios, felt piano harmonics, warm muted strings (viola/cello sustain), and very sparse distant wooden-mallet marimba or kalimba flecks.
  - *Night:* Same four-note motif slowed down with wider pauses; plucked strings recede in favor of a breathy wooden alto flute, muted celesta overtones, and a soft bowed-string horizon pad.
- **Shade Interaction:** As `lp` closes toward `650 Hz`, the harp plucks lose their sparkle and turn into a distant memory, leaving Foto's pulse to the cool low drone.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Wide, sun-drenched meadow and woodland air. Soft breeze combing through tall grass and mid-height deciduous leaves; warm open-valley stillness; a rare, far-off wooden wind-chime resonance suggesting a quiet village just beyond the treeline.
- **Spectral Footprint:** Soft broadband air centered in `400 Hz–5 kHz` (leaf rustle and grass sigh), rolling off below `120 Hz` so it never muddies `day.mp3` bass or the `55 Hz` shade drone.
- **Loop-Safety:** Continuous gentle wind movement with no rhythmic gusts, no rhythmic birdsong loops, and no footsteps.
- **Avoid:** Prominent bird calls (which telegraph a 22 s repeat immediately), village crowd chatter, loud bell melodies, or water streams close to the mic.

---

### 1. `first-light` — First Light *(Tutorial)*

**Emotional & Spatial Premise**  
Dawn before the world fully wakes. Dew still holds the meadow in hush; sunlight arrives in clean, forgiving pools so the player can learn movement, shadows, and warmth without sensory overload. This is the Vale's quietest, youngest sibling.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** Pure **major pentatonic** in the same key family as the Vale—zero harmonic tension, open and teaching-safe.
- **Core Motif:** The Vale's four-note sun figure pared down to a **two- or three-note dawn lullaby**, answered by generous silence. It should feel like the Vale theme still waking up, not a separate musical genre.
- **Instrumentation Palette:**
  - *Day:* Only two primary voices at a time—intimate felt piano (soft damper resonance) paired with delicate plucked harp harmonics or music-box-like celesta played very softly.
  - *Night:* Warm single-note bowed-glass sustain and faint harp overtones, keeping space open so tutorial warnings and cues stand out effortlessly.
- **Shade Interaction:** Because the arrangement is sparse, entering shade feels starkly quiet and intimate—teaching the player immediately what the low-pass muffle means.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Early-morning dew stillness across a sheltered clearing. Cool, hushed dawn air, feather-light breeze grazing low grass blades, a tiny airy shimmer of morning warmth rising off damp earth.
- **Spectral Footprint:** Ultra-delicate, airy texture (`600 Hz–7 kHz`) at slightly lower perceived density than `vale`, leaving wide dynamic headroom for tutorial SFX and `warn` cues.
- **Loop-Safety:** Nearly static, meditative air floor with slow micro-swells; zero discrete calls or clicks.
- **Avoid:** Roosters, dawn chorus birds, buzzing insects close to the microphone, or synth pads that sound melodic.

---

### 2. `elder-canopy` — The Elder Canopy *(Giant Trees & Rope Bridges)*

**Emotional & Spatial Premise**  
Suddenly the world turns **vertical, ancient, and towering**. Foto crosses swaying timber bridges high above a fern-choked floor while colossal trunks cast long, slow-moving walls of shade. It feels older, weightier, and slightly solemn—awe-inspiring rather than frightening.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** **Dorian or natural minor with open woody fifths**, shifting toward warm major when Foto steps into high sun-shafts above the boughs.
- **Core Motif:** A slow, gently swaying **6/8 or 3/4 pendulum pulse** (evoking suspended rope bridges and giant branches shifting in wind), anchored by deep wooden resonance and answered by high, glassy harmonics like sunlight filtering through canopy needles.
- **Instrumentation Palette:**
  - *Day:* Bowed double-bass / cello low fifths, resonant wooden marimba or bass kalimba pulses, high harmonics on bowed violin or glass harp representing dappled canopy light.
  - *Night:* Deeper woody drones, slower swaying pulse, faint hollow bamboo-flute breath tones floating in the upper canopy.
- **Shade Interaction:** Under the Elder wall, the already woody low-mid weight blends seamlessly into `shade.mp3`, making the darkness feel ancient and cavernous without needing horror stingers.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Elevated forest-giant atmosphere. Deep, resonant wind moving through high treetops far overhead; vast woody stillness of massive timber trunks; gentle rustling canopy foliage; a very faint, diffused sense of deep fern-filled air far below.
- **Spectral Footprint:** Slightly richer low-mid body (`150 Hz–600 Hz` woody wind resonance) balanced with soft upper leaf-shimmer (`2 kHz–6 kHz`), kept clear below `100 Hz` to respect the shade drone.
- **Loop-Safety:** Smooth, continuous wind-in-canopy texture; any wood-creak character must be diffused and subtle rather than a single sharp creak that repeats on a clock.
- **Avoid:** Loud snapping branches, heavy rain, animal calls/owls/screams, or close-mic creaky-door clichés.

---

### 3. `prism-hollow` — Prism Hollow *(Subterranean Crystal Cave)*

**Emotional & Spatial Premise**  
Beneath the earth, sunlight survives only where shafts pierce the ceiling and bounce across carved quartz prisms. The space is hushed, cool, and jewel-like—shadow dominates the perimeter, while narrow beams of refracted light turn crystal corridors into delicate instruments.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** **Aeolian / Phrygian-tinged minor** with suspended seconds and shimmering upper partials—mysterious and crystalline, never gloomy mud.
- **Core Motif:** A sparse, fragile **refracted arpeggio** whose notes subtly drift or bend in micro-harmonics (suggesting white light splitting into color inside quartz). *(Optional future interactive hook: when a sun-lock beam connects, a bright upper harmonic layer blooms gently.)*
- **Instrumentation Palette:**
  - *Day (Sunbeam active):* Tuned quartz singing bowls (softly struck/rubbed, no harsh ring), celesta, damped vibraphone harmonics, subtle bowed glass, and dry plucked harp harmonics.
  - *Night:* Lower, cooler muted vibraphone and hollow air-like flute harmonics, keeping reflections tight and clean.
- **Reverb Discipline:** Keep cave reflections **controlled and relatively dry**—excessive cathedral wash blurs puzzle clarity and obscures directional crystal SFX.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Quiet underground mineral chamber. Slow, cool subterranean air moving softly through dry stone galleries; whisper-faint natural crystalline shimmer (like stillness humming lightly inside quartz cavities); rare, ultra-distant micro-echoes of quiet cavern air—dry rather than wet-sewer.
- **Spectral Footprint:** Hollow stone room tone (`200 Hz–500 Hz`) paired with delicate glassy high-mid air (`3 kHz–8 kHz`); carefully devoid of a fixed loud musical pitch that could clash with `day.mp3` or `night.mp3`.
- **Loop-Safety:** Even, velvety subterranean stillness. Avoid prominent single water drops with big reverb tails—one memorable "plip" every 22 seconds becomes an instant earworm.
- **Avoid:** Boomy wet cave drips, rattling rocks, spooky ghostly moans, melodic synth pads, or cavernous 8-second slapback reverb.

---

### 4. `sundial-temple` — Temple of the Sundial *(Open-Air Sandstone Sanctuary)*

**Emotional & Spatial Premise**  
Sun-baked carved stone, sweeping courtyards, and a monumental gnomon whose shadow measures every movement like a slow clock. The atmosphere is ceremonial, dry, golden, and serene—yet governed by timing as sun-gates open and shadow bands sweep across the tiles.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** **Mixolydian / Dorian solar warmth**—noble, sunlit, and timeless, neither mournful nor triumphalist-martial.
- **Core Motif:** A calm **descending fifth** over a slow, measured pulse (like a sundial shadow advancing across incised stone), evoking sacred geometry and sun-measured patience.
- **Instrumentation Palette:**
  - *Day:* Warm sustained **instrumental** pads built from muted French horn harmonics, low bowed cello fifths, and soft reed-organ/harmonium warmth *(explicitly replacing "choir-like pads" from earlier notes so no vocal formants ever appear)*, accented by dry plucked lute/harp ticks and soft stone-like percussive woodblock/marimba pulses.
  - *Night:* Cooler dusk breeze over solo muted cello harmonics and sparse slow harp fifths, stripped of daytime warmth.
- **Shade Interaction:** As the gnomon's shadow overtakes a courtyard, `lp` mutes the golden brass/harp shimmer down to solemn low stone warmth, sharpening the tension around `tick` and `open` timing cues.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Empty, sun-warmed sandstone ruins open to a bright sky. Soft dry courtyard breeze brushing past wide stone pillars and carved ledges; subtle golden stillness; a whisper-quiet, distant flutter of sun-bleached cloth or temple banners in steady air.
- **Spectral Footprint:** Warm, dry midrange stone air (`250 Hz–2.5 kHz`) with soft sand-air whisper above `3 kHz`; uncluttered and spacious so rhythmic sundial `tick` and `open` cues read with razor clarity.
- **Loop-Safety:** Steady dry airflow across stone; cloth movement stays faint and continuous rather than snapping sharply.
- **Avoid:** Crowd murmurs, chanting, metallic wind-bells clanging in rhythm, desert howling windstorms, or harsh sandblasting noise.

---

### 5. `drifting-isles` — The Drifting Isles *(Floating Sky Islands)*

**Emotional & Spatial Premise**  
The climax of altitude and freedom: mossy rock islands suspended above an endless cloud sea, bridged by thin filaments of pure sunlight. Gravity feels gentler here, the horizon is infinite, and darkness means stepping off light into open sky-shadow.

#### Later Music Theme (Phase 2)
- **Tonal Color & Mode:** Floating **Lydian / major-7th / add-9 clouds** with intentionally **unresolved cadences** that hover rather than land heavily on the tonic.
- **Core Motif:** High, weightless sustained harmonic swells answering a drifting three-note upper-register figure—echoing the Vale's sun motif now lifted into the stratosphere. Deliberately **less bass** than every earlier world so the whole mix feels airborne.
- **Instrumentation Palette:**
  - *Day:* High airy string harmonics (divisi violins sul tasto), shimmering celesta/glockenspiel whispers, delicate bowed glass, light harp glissando wisps, and barely-there glassy wind-chime overtones.
  - *Night:* Starlit high-altitude stillness—sparse high felt-piano harmonics and thin, luminous bowed-metal sustain floating in open stereo space.
- **Light-Bridge Accent (Future Hook):** Rather than a brass fanfare, bridges of light resonate as a thin, ascending crystalline shimmer tied gently to the world's tonal center.

#### Ambience Bed (Batch 1 — Ready to Generate)
- **Sonic Picture:** Endless sky above a quiet sea of clouds. Thin, silky high-altitude breeze gliding cleanly through open space; soft pillowy cloud-hush; vast stereo width that feels weightless, serene, and unhurried.
- **Spectral Footprint:** Lightest low end of all six worlds (gently high-passed above `180 Hz`); airy mid-high silkiness (`800 Hz–8 kHz`) that lifts the entire soundstage upward.
- **Loop-Safety:** Effortless, smooth laminar airflow with subtle stereo drift; no whistling wind peaks or harsh white-noise hiss.
- **Avoid:** Jet-stream howling gales, close-mic wind rumble/buffeting, seabirds or eagles, thunderstorm rumbles, or pitched synth chords.

---

## 3. Cross-World Sonic Arc Summary

| Order | `LEVELS[].id` | Space & Altitude | Primary Ambience Texture (Batch 1) | Spectral Focus | Phase 2 Tonal Color | Primary Footstep Surface |
|---|---|---|---|---|---|---|
| 0 | `vale` | Open meadow, village edge, woodland | Soft grass/leaf breeze, rare distant wooden chime | Warm mid-high (`400 Hz–5 kHz`) | Warm Major / gentle Lydian | `footstep-grass`, `footstep-stone` |
| 1 | `first-light` | Sheltered dawn meadow (tutorial) | Quiet dew stillness, feather-light breeze | Delicate sparse air (`600 Hz–7 kHz`) | Pure Major Pentatonic | `footstep-grass` |
| 2 | `elder-canopy` | Towering trunks, rope bridges, fern gloom | High canopy wind, deep woody air resonance | Rich low-mid + leaves (`150 Hz–6 kHz`) | Swaying Dorian / Minor 6/8 | `footstep-wood`, `footstep-grass` |
| 3 | `prism-hollow` | Dry subterranean crystal caverns | Cool hollow stone air, whisper-faint quartz shimmer | Hollow mid + glass air (`200 Hz–8 kHz`) | Refractive Aeolian / Minor | `footstep-crystal`, `footstep-stone` |
| 4 | `sundial-temple` | Open-air sandstone courtyard | Dry stone courtyard breeze, faint distant linen flutter | Warm dry mid (`250 Hz–3 kHz`) | Solar Mixolydian / Descending 5th | `footstep-stone` |
| 5 | `drifting-isles` | Floating islands over cloud sea | Thin high-altitude wind, silky cloud-sea hush | Weightless upper air (`800 Hz–8 kHz`, light bass) | Unresolved Lydian / Suspended 9ths | `footstep-cloud`, `footstep-stone` |

---

## 4. Guardrails Preserved From Audit

- **No vocals anywhere:** Even "wordless choir" is excluded from `sundial-temple` and replaced with muted horn/cello/harmonium sustain so neither future music generators nor sound-effect models drift toward vocal formants.
- **Global shade stays intact in Batch 1:** Do not replace `audio/shade.mp3` (`shade-v3a`) or the synthesized low drone in the first batch; per-world shade tints remain an optional Phase 2 refinement.
- **Danger clarity first:** Every ambience bed must leave clear headroom and transient space for the unmuted `sfx` bus (`warn`, `die`, `tick`, `creep`).
