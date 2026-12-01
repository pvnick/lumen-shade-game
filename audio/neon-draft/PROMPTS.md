# Lumen — ElevenLabs Sound-Effect Prompts (`text_to_sound_v2`)

*Draft prepared in `/workspace/lumen-audio/neon-draft/PROMPTS.md` (does not overwrite `PLAN.md`, `MANIFEST.md`, or `manifest.json`).*  
*Target model: ElevenLabs Sound Effects (`text_to_sound_v2`). No audio generated in this draft. Check `account_get_usage` before and after Batch 1 once ElevenLabs is re-authorized.*

> **Format note:** Current `MANIFEST.md` / `manifest.json` list `.ogg` filenames. See [`MANIFEST-REVIEW.md`](file:///workspace/lumen-audio/neon-draft/MANIFEST-REVIEW.md) for why switching final delivery encodes to **`.mp3`** (universal Safari/iOS `decodeAudioData` compatibility, matching shipped `day.mp3`/`night.mp3`/`shade.mp3`) is strongly recommended. Raw lossless/high-bitrate outputs always land in `raw/` first.

---

## 1. Prompt Engineering Rules Used Here

Several subtle phrasing hazards in the first-pass prompts were revised specifically for how `text_to_sound_v2` responds:

1. **Removed negative-token traps:** Phrases like *"no birds stacked in a pattern"*, *"no animals screaming"*, *"no crowd"*, and *"not gory"* often cause sound models to attend to the forbidden noun and inject birds, vocalizations, or horror textures anyway. Every prompt below front-loads **what should be heard** (materials, recording distance, envelope, decay) and ends with a minimal, neutral constraint (`No voices, no melody, no sudden transients.` or `Dry one-shot, no music, no voices.`).
2. **Eliminated vocal-trigger words:** Replaced *"gentle safe sigh of light"* (`lamp-rest`) and *"dying"* (`death`) with physical elemental imagery (lantern flame bloom, warm glass resonance, ember fade into cool air) so ElevenLabs never hallucinates human breath or groans.
3. **Eliminated music-bed leakage on SFX:** Replaced *"soft pad"* (`level-solved`) and vague *"mystical dreamy"* filler with specific acoustic/crystalline instruments (celesta, tuned glass harp, warm handbell, quartz resonance) so SFX stay clean, mixable one-shots rather than mini music clips.
4. **Loop-safety on ambiences:** Removed punctual one-off events (distinct cave drips, loud branch snaps, rhythmic chimes) that reveal a 22–24 s loop seam. Textures are continuous, diffused, and harmonically neutral so they sit cleanly beneath `audio/day.mp3` and `audio/night.mp3`.

### Recommended API & Post-Process Defaults

| Batch | API Parameters | Post-Process Target | Encoding / Size |
|---|---|---|---|
| **Batch 1A: World Ambience (6)** | `duration_seconds`: `22` (or `24`), `loop`: `true`, `prompt_influence`: `0.45` | Equal-power crossfade `0.6–0.8 s` on raw WAV; verify first/last sample jump & 10 ms RMS; normalize to **`-20 LUFS`**, true peak `≤ -1.0 dBFS` | Stereo, ~96 kbps MP3 or Opus/Ogg (`~260–300 KB` each, well under 3 MB cap) |
| **Batch 1B: Core SFX (14)** | `duration_seconds`: `0.5–2.2` (per cue), `loop`: `false`, `prompt_influence`: `0.50–0.65` | Trim leading/trailing silence (`< -60 dBFS`); retain tight natural tail; normalize to **`-16 LUFS`**, true peak `≤ -1.0 dBFS` | Mono, ~64–96 kbps MP3 or Opus/Ogg (`~4–30 KB` each) |

---

## 2. Batch 1A — World Ambience Loops (6 Files)

All six route into a **new** `ambience` gain node on the existing music `bus` (selected by `LEVELS[].id`), so they duck to `0.35` and low-pass `18 kHz → 650 Hz` in shade alongside `day.mp3` / `night.mp3`.

### 1. `ambience/vale.ogg` *(recommended: `ambience/vale.mp3`)*
- **World (`LEVELS[].id`):** `vale` — The Sunlit Vale (prologue; village and forest)
- **API Params:** `duration_seconds: 22`, `loop: true`, `prompt_influence: 0.45`
- **Final Prompt:**
  > Seamless looping natural outdoor ambience of a warm sunlit meadow bordering a quiet forest. Soft steady summer breeze moving through tall grass and leafy trees, open warm valley air, subtle wide stereo space, barely audible faraway wooden wind-chime shimmer drifting softly on the breeze. Continuous even texture with smooth gentle air movement. No voices, no melody, no sudden transients.
- **Post-Check:** Confirm no prominent repeating bird chirps or rhythmic chime strikes; gentle high-pass roll-off around `90 Hz` if wind rumble creeps in.

### 2. `ambience/first-light.ogg` *(recommended: `ambience/first-light.mp3`)*
- **World (`LEVELS[].id`):** `first-light` — First Light (tutorial)
- **API Params:** `duration_seconds: 22`, `loop: true`, `prompt_influence: 0.45`
- **Final Prompt:**
  > Seamless looping quiet dawn meadow ambience at first sunrise. Cool dew-softened outdoor stillness, feather-light breeze grazing low grass, delicate airy warmth of early morning light in a sheltered clearing, wide stereo, sparse and calm. Steady whisper-quiet natural air bed with no prominent events. No voices, no melody, no sudden transients.
- **Post-Check:** Should feel noticeably sparser and gentler than `vale` so tutorial cues stand out cleanly.

### 3. `ambience/elder-canopy.ogg` *(recommended: `ambience/elder-canopy.mp3`)*
- **World (`LEVELS[].id`):** `elder-canopy` — The Elder Canopy (giant trees, rope bridges, fern gloom)
- **API Params:** `duration_seconds: 24`, `loop: true`, `prompt_influence: 0.45`
- **Final Prompt:**
  > Seamless looping outdoor ambience high inside an ancient giant redwood forest canopy. Deep resonant wind moving slowly through massive treetops far overhead, vast woody timber stillness, soft layered rustling of high foliage, faint hushed coolness of deep shaded ferns far below, wide stereo, solemn and serene. Continuous smooth texture without sharp cracks or loud creaks. No voices, no melody, no sudden transients.
- **Post-Check:** Keep sub-`100 Hz` clean so it doesn't compete with the `55 / 55.7 Hz` shade synth drone; verify no single loud wood creak creates a rhythmic 24 s landmark.

### 4. `ambience/prism-hollow.ogg` *(recommended: `ambience/prism-hollow.mp3`)*
- **World (`LEVELS[].id`):** `prism-hollow` — Prism Hollow (subterranean crystal cave)
- **API Params:** `duration_seconds: 24`, `loop: true`, `prompt_influence: 0.50`
- **Final Prompt:**
  > Seamless looping ambience of a quiet dry subterranean quartz crystal cavern. Slow cool underground air drifting softly through smooth stone galleries, subtle hollow mineral room tone, whisper-faint delicate crystalline air shimmer like stillness inside glass chambers, controlled dry acoustics, wide stereo, hushed and serene. Even continuous texture without prominent drips or metallic rings. No voices, no melody, no sudden transients.
- **Post-Check:** Verify there is no strong fixed pitch/drone tone that clashes with `day.mp3` or `night.mp3`, and no isolated loud water-drip transient.

### 5. `ambience/sundial-temple.ogg` *(recommended: `ambience/sundial-temple.mp3`)*
- **World (`LEVELS[].id`):** `sundial-temple` — Temple of the Sundial (open-air sandstone sanctuary)
- **API Params:** `duration_seconds: 22`, `loop: true`, `prompt_influence: 0.45`
- **Final Prompt:**
  > Seamless looping outdoor ambience of a sun-warmed empty sandstone temple courtyard open to the sky. Soft dry warm breeze gliding across weathered carved stone walls and pillars, spacious golden courtyard air resonance, very faint distant flutter of dry linen cloth in steady light wind, wide stereo, serene and ceremonial. Even continuous airflow with no sharp snaps. No voices, no melody, no sudden transients.
- **Post-Check:** Confirm dry, sunlit stone air with zero gust-clipping or flapping banner spikes that would mask sundial `tick` cues.

### 6. `ambience/drifting-isles.ogg` *(recommended: `ambience/drifting-isles.mp3`)*
- **World (`LEVELS[].id`):** `drifting-isles` — The Drifting Isles (floating sky islands)
- **API Params:** `duration_seconds: 24`, `loop: true`, `prompt_influence: 0.45`
- **Final Prompt:**
  > Seamless looping high-altitude sky ambience above a quiet sea of clouds. Thin silky laminar breeze drifting weightlessly through open air, soft pillowy cloud-hush, expansive open-horizon stereo width, light and airy with minimal low bass rumble, serene and dreamlike. Continuous smooth airflow without howling gusts or whistling peaks. No voices, no melody, no sudden transients.
- **Post-Check:** High-pass gently around `160–180 Hz` if needed so this world feels palpably lighter and higher than the five grounded worlds.

---

## 3. Batch 1B — Core SFX One-Shots (14 Files)

All SFX play on the dedicated `sfx` bus (`0.9` straight to `ctx.destination`, independent of music volume/mute). Danger cues (`warn`, `death`) must stay immediately legible even when music is muted.

> **Footstep generation tip:** ElevenLabs `duration_seconds` has a practical minimum of `0.5 s`. Request `duration_seconds: 0.5` with `prompt_influence: 0.60` for crisp single steps, then trim strictly to `0.15–0.32 s` in post so rapid running never overlaps tails. *(See `MANIFEST-REVIEW.md` for playback-rate/filter jitter and an optional single-call 3-step slicing technique to prevent repetition.)*

### 7. `sfx/footstep-grass.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** walk/run cycle (`vale`, `first-light`, forest floors)
- **API Params:** `duration_seconds: 0.5`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Single isolated light footstep of a tiny nimble barefoot creature stepping softly onto dry meadow grass and firm earth. Delicate muted brush of blades and faint soft pad contact, crisp and brief, close dry foley recording, decay under 200 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Trim to single transient (`~0.18–0.28 s`), no double-step heel-toe stutter, no mud squelch.

### 8. `sfx/footstep-stone.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** walk/run cycle (`sundial-temple`, vale stone paths)
- **API Params:** `duration_seconds: 0.5`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Single isolated light soft footstep of a small agile spirit stepping on dry weathered sandstone tile. Subtle muted soft tap with tiny fine dust grit, feather-light not heavy boots, close dry foley recording, very short decay under 180 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Soft rounded attack—if too sharp/clicky at `3–5 kHz`, apply a subtle high-shelf cut (`-2 to -3 dB`) in post so Foto feels light, not wearing tap shoes.

### 9. `sfx/footstep-wood.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** walk/run cycle (`elder-canopy` rope bridges & wooden platforms)
- **API Params:** `duration_seconds: 0.5`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Single isolated light footstep of a tiny nimble creature on an old weathered timber plank of a suspended wooden bridge. Soft hollow wooden tap with a whisper-faint warm timber resonance, feather-light impact, close dry foley recording, decay under 220 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Avoid loud squeaky hinge-like creaks (which sound cartoonish when repeated every step).

### 10. `sfx/footstep-crystal.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** walk/run cycle (`prism-hollow` crystal floors)
- **API Params:** `duration_seconds: 0.5`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Single isolated light footstep of a tiny delicate creature on smooth polished quartz crystal floor. Crisp gentle glassy tap with a barely audible high crystalline ping, clean dry close foley recording, short decay under 240 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Ensure the glassy ping is subtle and un-pitched enough not to create a distracting melody while running.

### 11. `sfx/footstep-cloud.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** walk/run cycle (`drifting-isles` cloud/sky surfaces)
- **API Params:** `duration_seconds: 0.6`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Single isolated feather-light footstep of a small spirit landing softly on a dense springy cloud cushion. Gentle airy puff and velvet-soft muted cushion thump, weightless and dreamy, close dry sound design, decay under 260 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Confirm soft airy transient (not harsh white-noise burst or wet sponge squish).

### 12. `sfx/jump.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** jump / double jump trigger in `updatePlayer` (Space; Foto jump clip exists, no `sfx()` call today)
- **API Params:** `duration_seconds: 0.6`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > Quick delicate upward air whoosh with a faint warm crystalline light-sparkle lift, sound of a tiny glowing light spirit hopping gently off the ground. Feather-light, breezy, ascending soft flutter, crisp onset and clean fade under 450 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Trim onset tightly (`< 10 ms` latency!) so jump feels immediately responsive. Coder can play double-jump at `playbackRate: 1.18–1.25` for instant distinction without an extra file.

### 13. `sfx/land.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('land')` in `main.js` (currently hard landing only: `!P.ground && P.vel.y < -6`)
- **API Params:** `duration_seconds: 0.5`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Soft grounded landing settle of a small nimble light spirit touching down after a jump. Gentle muffled padded thump with a tiny whisper of settled dust and faint warm light shimmer, tactile and light rather than heavy crash, clean decay under 320 ms. Dry one-shot, no music, no voices.
- **Post-Check:** Tight transient onset (`< 10 ms`), clean low-mid weight (`120–350 Hz`) without muddy sub-bass boom.

### 14. `sfx/lever.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('use')` in `main.js` interact — **split** when interact target is a lever (`elder-canopy`, etc.)
- **API Params:** `duration_seconds: 0.8`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > Tactile mechanical pull of an old carved wooden and aged bronze temple lever clicking firmly into place. Warm wooden slide, solid brass latch clunk, followed by a subtle soft golden bell-like sparkle confirming activation, clean dry recording. One-shot, no music, no voices.
- **Post-Check:** Clear two-part silhouette (pull → latch click + faint warm resonance) within `0.5–0.75 s`.

### 15. `sfx/crystal-turn.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('use')` in `main.js` interact — **split** when interact target is a crystal / prism / sun-eye (`prism-hollow`)
- **API Params:** `duration_seconds: 0.9`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > Carved quartz crystal prism rotating one notch on a smooth stone pedestal. Brief velvety stone-and-glass rotational slide settling into a crisp glassy detent click with a delicate harmonic crystal ring, mystical and precise, dry acoustics. One-shot, no music, no voices.
- **Post-Check:** Distinct immediately from `lever` (glass/stone glide + crystal click vs. wood/bronze clunk); trim to `0.55–0.85 s`.

### 16. `sfx/beam-hit.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `K.sfx('chime')` in `levels.js` when `lockLit` rises (`prism-hollow`) — **split** to a new cue name (e.g. `beam-hit`) so `levelDone()` keeps `chime` / `level-solved`
- **API Params:** `duration_seconds: 1.4`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > Focused beam of pure sunlight locking into a carved quartz crystal receptacle. Crisp luminous ignition flare followed by a bright refractive glass-harp shimmer and a warm two-note ascending crystalline harmonic bloom, clear confirmation without a long fanfare, smooth natural decay. One-shot, no music bed, no voices.
- **Post-Check:** Must sound like a **puzzle-step confirmation**, clearly shorter and simpler than `level-solved`.

### 17. `sfx/lamp-rest.ogg` *(recommended: `.mp3`)*
- **Hook:** **NEW** hook when `resting` becomes `true` at a shrine lamp in `main.js` (currently hint-only)
- **API Params:** `duration_seconds: 1.6`, `loop: false`, `prompt_influence: 0.50`
- **Final Prompt:**
  > Warm sanctuary lantern gently brightening as a small spirit settles beside it to rest. Soft hearth-flame whoosh blooming warmly inside glass, accompanied by a gentle calming warm celesta harmonic swell that settles into cozy stillness, comforting and tranquil, smooth fade-out. One-shot, no music bed, no voices.
- **Post-Check:** Zero vocal breathiness (confirm the flame whoosh reads strictly as warm fire/air, not human breathing).

### 18. `sfx/warn.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('warn')` in `main.js` danger telegraph (first time a warning key appears; **must remain audible when music is muted**)
- **API Params:** `duration_seconds: 0.9`, `loop: false`, `prompt_influence: 0.60`
- **Final Prompt:**
  > Crisp urgent yet mystical danger alert chime for a dreamy fantasy game. Three quick, clear plucked glass-bell warning pulses in a tense slightly descending minor interval, like a flickering lantern signaling imminent darkness, sharp legible attack without harsh electronic buzzer or shrillness, clean short decay. One-shot, no music, no voices.
- **Post-Check:** Must read immediately within the first `150 ms` even at moderate volume and with music muted. Keep strong `1–3 kHz` clarity so it never gets masked by `shade.mp3` or the `55 Hz` drone.

### 19. `sfx/death.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('die')` in `main.js` `die()`
- **API Params:** `duration_seconds: 1.8`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > A small luminous lantern flame and fragile crystal glow gently extinguishing into cool dark air. Soft descending hollow glass harmonic fading downward, delicate whisper of cooling embers and fine ash dispersing on a muted draft, melancholic and tender, smooth fade to silence. One-shot, no music bed, no voices.
- **Post-Check:** Ensure the initial extinguishing cue happens in the first `0.25 s` so death feels immediate, followed by a poignant `1.0–1.4 s` dissolve.

### 20. `sfx/level-solved.ogg` *(recommended: `.mp3`)*
- **Hook:** Existing `sfx('chime')` in `main.js` `levelDone()` only (after splitting Prism Hollow `lockLit` to `beam-hit`)
- **API Params:** `duration_seconds: 2.5`, `loop: false`, `prompt_influence: 0.55`
- **Final Prompt:**
  > Mystical peaceful puzzle-solved chime on pure acoustic celesta and warm tuned glass bells. A gentle rising four-note major pentatonic arpeggio resolving onto a luminous airy high octave bell shimmer, triumphant yet serene and intimate, natural resonant decay into silence. Pure instrumental one-shot, no backing music, no voices.
- **Post-Check:** Verify all four notes ring cleanly and resolve cleanly to silence within `2.0–2.4 s` without clipping on the final shimmer.

---

## 4. Deferred / Optional Follow-Up Prompts *(NOT in Batch 1)*

Do **not** generate these until Batch 1 (20 files) is complete and a second credit check confirms spare quota. Listed here because `rekindle`, `open`, `creep`, and `tick` are **already live hooks** in `sfx.js` currently playing raw oscillator beeps (see `MANIFEST-REVIEW.md` §3).

### Batch 1C — Replacing the 4 Remaining Live Synth Cues (Highest ROI After Batch 1)

| Planned file | Existing hook | Params | Prompt |
|---|---|---|---|
| `sfx/rekindle.mp3` | `sfx('rekindle')` (respawn) | `1.3 s`, `loop: false`, `pi: 0.55` | `Small lantern flame and golden light spirit gently reigniting into warmth. Crisp warm spark bloom rising into a luminous two-note ascending celesta and glass-chime shimmer, hopeful and restorative, clean natural tail. One-shot, no music bed, no voices.` |
| `sfx/open.mp3` | `sfx('open')` (Temple sun-gate opens, Drifting Isles light-bridge appears, sundial `isGo`) | `1.5 s`, `loop: false`, `pi: 0.55` | `Ancient sunlit stone sanctuary mechanism awakening with pure light. Subtle warm sliding sandstone resonance blooming into an airy ascending harmonic fifth on resonant bells and glass, clear magical opening cue, smooth decay. One-shot, no music bed, no voices.` |
| `sfx/creep.mp3` | `sfx('creep')` (shade creeping toward Foto in Vale) | `1.2 s`, `loop: false`, `pi: 0.55` | `Soft ominous shadow tide inching closer across forest ground. Low velvety rushing dark draft with a subtle descending hollow resonant hum and quiet dry rustle, uncanny and hushed without harsh noise, smooth decay. One-shot, no music, no voices.` |
| `sfx/tick.mp3` | `sfx('tick')` (sundial countdown `≤ 3.2 s` and "not yet go" time events) | `0.5 s`, `loop: false`, `pi: 0.65` | `Single crisp resonant tap of a carved sandstone and brass sundial timepiece. Clean dry mineral click with a delicate short crystalline overtone, precise and calm, decay under 160 ms. Dry one-shot, no music, no voices.` |

### Batch 2 — Future Unhooked UX Cues (Wait Until Coder Wires Hooks)

- **`sfx/climb.mp3`** (`0.5 s`, `loop: false`, `pi: 0.60`): `Single light scrabbling handhold grip of a tiny nimble creature climbing textured bark and stone. Soft dry tactile grab and subtle dust brush, brief decay under 200 ms. Dry one-shot, no music, no voices.`
- **`sfx/lamp-wait.mp3`** (`0.7 s`, `loop: false`, `pi: 0.55`): `Soft lantern shutter click and tiny gentle bell tap signaling waiting peacefully in place. Warm glass click with brief delicate shimmer, calm and subtle. Dry one-shot, no music, no voices.`
- **`sfx/ui-click.mp3`** (`0.5 s`, `loop: false`, `pi: 0.65`): `Minimalist soft wooden-and-glass interface tap for a dreamy fantasy game. Feather-light clean resonant pebble click, subtle and tactile, decay under 120 ms. Dry one-shot, no music, no voices.`
