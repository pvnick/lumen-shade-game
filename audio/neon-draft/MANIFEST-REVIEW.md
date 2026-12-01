# Lumen — Manifest Critique & Revised File List

*Draft prepared in `/workspace/lumen-audio/neon-draft/MANIFEST-REVIEW.md` (does not overwrite `PLAN.md`, `MANIFEST.md`, or `manifest.json`).*  
*Reviewed against `/workspace/lumen-audio/PLAN.md`, `MANIFEST.md`, and `manifest.json`.*

---

## 1. Executive Summary

The existing manifest gets the **scope and hook audit right**: all six `LEVELS[].id` worlds are covered, no music tracks are squeezed into Batch 1, loudness targets (`-20 LUFS` ambience / `-16 LUFS` SFX) are sensible, and the `use` / `chime` split bugs are accurately identified.

However, reviewing the manifest against the browser target, the audited mixer math in `PLAN.md §2`, and Coder's upcoming integration work turns up **two high-impact fixes** and **five medium/low improvements** before generation begins:

| Priority | Finding | Action Recommended |
|---|---|---|
| **High** | **`.ogg` container breaks or degrades on Safari / iOS** | Switch delivery format from `.ogg` to **`.mp3`** (matches shipped `day.mp3` / `night.mp3` / `shade.mp3`; universal `decodeAudioData` support) |
| **High** | **SFX gains in `MANIFEST.md` are ~3–6 dB too loud for footsteps** due to `music` master defaulting to `0.6² = 0.36` (`-8.9 dB`) while `sfx` bus is unattenuated at `0.9` (`-0.9 dB`) | Recalibrate Batch 1B gains (footsteps `0.14–0.22`, movement/interact `0.26–0.38`, alerts/milestones `0.45–0.55`) |
| **Medium** | **4 live hooked cues stay raw synth beeps** (`rekindle`, `open`, `creep`, `tick`) while 7 Batch-1 SFX await brand-new gameplay hooks | Keep agreed 20-file Batch 1, but add a prioritized 4-file **Batch 1C** right after to eliminate stylistic whiplash (e.g., lush `death` → raw sine-beep `rekindle`) |
| **Medium** | **`manifest.json` isn't yet loader-ready** (`"volume": "see PLAN.md"`, missing `cue` key, missing `channels`, `pitch_jitter`, `hook_status`) | Upgrade schema with machine-readable playback & verification fields |
| **Medium** | **Worker bundle & standalone HTML budget not tallied** | Track combined Batch 1 size (~`1.9–2.1 MB` total as MP3) and specify `lumen-standalone.html` embed rules |
| **Medium** | **Ambience crossfade & mute coupling unspecified** | Document `1.5–2.0 s` world crossfade and confirm music-mute behavior |
| **Low** | **Single-file footsteps risk machine-gun repetition** + **first-pass prompt traps** | Add Web Audio pitch/gain/filter jitter (and optional 3-slice post trick); adopt revised prompts from `PROMPTS.md` |

---

## 2. Detailed Critique

### 2.1 High — Delivery Format: `.ogg` vs. `.mp3` in Browsers

`MANIFEST.md` and `manifest.json` specify `.ogg` (`Opus in Ogg`) for all 20 planned files, even though the three shipped music loops are `.mp3` (`audio/day.mp3`, `night.mp3`, `shade.mp3`).

- **The Risk:** WebKit / Safari (especially iOS Safari and older macOS releases) has historically lacked or inconsistently supported `Ogg/Opus` in Web Audio `decodeAudioData()`. Shipping `.ogg`-only assets in a three.js browser game risks silent SFX and ambience for every iOS player.
- **The Fix:** Encode final delivery files as **`.mp3` (LAME, 48 kHz)**—96 kbps stereo for ambience loops, 64–96 kbps mono for SFX—while archiving lossless WAV masters in `raw/`.
- **Loop-Seam Note for MP3:** `PLAN.md §1` rightly observed that MP3 encoder padding slightly degrades loop seams (`-33` to `-40 dBFS` jump vs. `-45` to `-49 dBFS` on WAV). Mitigation:
  1. Apply a `0.6–0.8 s` equal-power crossfade on the WAV master before encoding.
  2. Encode with LAME gapless headers (standard ffmpeg `libmp3lame`), and if any browser still shows a tiny edge seam on `AudioBufferSourceNode`, allow `audio.js` to set `loopStart = 0.025` / `loopEnd = buffer.duration - 0.025` on MP3 ambience loops.
- **Size Check:** At 96 kbps stereo, a 24 s MP3 ambience is **~288 KB** (9% of the 3 MB limit). At 64–96 kbps mono, a 0.5–2.5 s SFX MP3 is **~4–30 KB**.

---

### 2.2 High — Gain-Staging Imbalance (Music Master `0.36` vs. SFX Bus `0.9`)

Checking the exact numbers audited in `PLAN.md §1–2` reveals a hidden mix trap:

- **Music path at default HUD volume (`0.6`):**
  - `music` master gain = `volume * volume` = `0.6 * 0.6` = **`0.36` (`-8.87 dB`)**.
  - `day.mp3` (`-17.6 LUFS`) × `0.9` (`-0.92 dB`) × `0.36` (`-8.87 dB`) ≈ **`-27.4 LUFS`** in sunlight (`-36.5 LUFS` in deep shade).
  - `night.mp3` (`-20.1 LUFS`) × `1.0` × `0.36` (`-8.87 dB`) ≈ **`-29.0 LUFS`**.
  - **Planned Ambience (`-20 LUFS`)** on music `bus` at `0.30–0.40` (`-10.5` to `-8.0 dB`) × `0.36` (`-8.87 dB`) ≈ **`-36.9` to `-39.3 LUFS`** → sits a tasteful **9–12 dB beneath** `day.mp3`/`night.mp3`. *(Good!)*
- **SFX path (bypasses music master; straight to destination at `0.9` = `-0.92 dB`):**
  - **Planned Footsteps (`-16 LUFS`)** at current `MANIFEST.md` gains (`0.30–0.45` = `-10.5` to `-6.9 dB`) × `0.9` (`-0.92 dB`) ≈ **`-23.9` to `-27.4 LUFS`**.
  - That makes `footstep-stone` (`-23.9 LUFS`) **3.5 dB louder than the entire daytime soundtrack** and **5.1 dB louder than the night soundtrack**! Constant footsteps louder than music will ruin Lumen's dreamy feel.
  - Meanwhile, `warn` at `0.55` (`-5.2 dB`) × `0.9` ≈ **`-22.1 LUFS`** (~5.3 dB above day music)—which *is* appropriate for an urgent danger telegraph that must cut through even when music is muted.

**Recommended Recalibrated Gains (for `-16 LUFS` SFX on `0.9` SFX bus):**
- **Footsteps (`grass`, `stone`, `wood`, `crystal`, `cloud`):** **`0.14–0.22`** → effective `-30.1` to `-34.0 LUFS` (gentle, tactile, sitting naturally beneath music).
- **Movement & Interact (`jump`, `land`, `lever`, `crystal-turn`, `lamp-rest`):** **`0.26–0.38`** → effective `-25.3` to `-28.6 LUFS` (clear and responsive without jolting).
- **Alerts & Milestones (`warn`, `death`, `beam-hit`, `level-solved`):** **`0.45–0.55`** → effective `-22.1` to `-23.9 LUFS` (unmistakable over both music and shade).

*(Longer-term note for Coder: if the player pushes the music slider from `0.6` to `1.0`, music rises by `+8.9 dB` while SFX stay fixed because volume is music-only. Eventually a separate SFX volume slider—with a minimum safety floor on `warn`—is worth adding.)*

---

### 2.3 Medium — Hook Coverage Gap: 4 Live Synth Beeps Left Behind

Comparing the 9 existing `sfx()` cues in `PLAN.md §2` against Batch 1B:

| Integration Tier | Cues / Assets | Engine Work Needed |
|---|---|---|
| **Drop-in replacements (4)** | `warn`, `die` (`death`), `land`, `chime` (`level-solved`) | Buffer loader in `sfx.js` only |
| **1-line hook splits (3 files / 2 cues)** | `use` → `lever` + `crystal-turn`; Prism Hollow `K.sfx('chime')` (`lockLit`) → `beam-hit` | Minor branch in `main.js` / `levels.js` |
| **Brand-new gameplay hooks (13 files)** | 6 world `ambience` loops; 5 surface `footstep-*`; `jump`; `lamp-rest` | Surface detection + stride cadence + jump/rest calls + ambience bus |
| **Still raw oscillators (4 live hooks!)** | **`rekindle`**, **`open`**, **`creep`**, **`tick`** | Already hooked today, not in Batch 1 |

**Why this matters:** Once Batch 1 ships, Foto will die to a lush melancholic `death.mp3` and then immediately respawn to a raw `392→784 Hz` sine/triangle beep (`rekindle`), or solve Prism Hollow beams with crystalline audio and then hear a raw `523 + 784 Hz` sine beep when the Temple sun-gate opens (`open`).

**Recommendation:** Keep the agreed 20 files as **Batch 1A (6 ambience)** + **Batch 1B (14 SFX)** so nothing conflicts with the current plan, and immediately schedule those 4 existing hooks (`rekindle`, `open`, `creep`, `tick`) as **Batch 1C** as soon as credits allow—before any new unhooked UX SFX (`climb`, `lamp-wait`, `ui-click`) or Phase 2 music.

---

### 2.4 Medium — `manifest.json` Schema Issues

Concrete gaps in the current `/workspace/lumen-audio/manifest.json`:

1. **`"volume": "see PLAN.md"` on all 14 SFX items:** A machine-readable manifest shouldn't defer numeric parameters to prose. Replace with numeric `"gain"` (default) and optional `"gain_range"`.
2. **Missing `"cue"` identifier:** Several planned filenames don't match existing `sfx(name)` call sites (`die` → `death`, `chime` → `level-solved`, split `use` → `lever` / `crystal-turn`, split `lockLit` `chime` → `beam-hit`). Adding an explicit `"cue"` field gives `sfx.js` a single source of truth.
3. **Missing `"pitch_jitter"`:** Randomizing playback rate (`[0.90, 1.10]`) makes footsteps, `jump`, and `land` feel organic—but applying pitch randomization to tonal cues (`level-solved`, `beam-hit`, `warn`, `lamp-rest`) would randomly detune them. Specifying `"pitch_jitter": [1.0, 1.0]` explicitly protects musical cues.
4. **Missing `"hook_status"`, `"batch"`, `"channels"`, `"bitrate_kbps"`, `"cooldown_ms"`, `"true_peak_dbfs"`, `"md5"`:** Adding these turns `manifest.json` into both a Coder config and a post-processing QA ledger matching the audit quality of `PLAN.md §1`.
5. **Redundant ambience `"hook"` text:** All six ambience entries repeat the identical 140-character string listing all six worlds. Shorten to `"NEW: ambience bus keyed by LEVELS[].id"`.
6. **Hard-landing threshold clarity:** `sfx('land')` currently triggers only when `!P.ground && P.vel.y < -6`. Keep that fact documented; optionally note that Coder can later add velocity-scaled gain (`0.14` for soft hops, `0.34` for hard drops) using the same `sfx/land.mp3` asset.

---

### 2.5 Medium — Cloudflare Worker & Standalone HTML Budget

- **Cloudflare Workers (3 MB free-plan limit):**
  - Shipped music uses three separate service-bound Workers (`lumen-audio-day` 1.39 MB, `lumen-audio-night` 1.37 MB, `lumen-audio-shade` 0.56 MB).
  - **Entire Batch 1 as MP3** (6 ambience @ ~280 KB ≈ `1.68 MB` + 14 SFX @ ~15 KB avg ≈ `0.21 MB`) totals **~1.9–2.1 MB**—meaning every file is far below 3 MB, and the **entire 20-file batch even fits inside a single new Worker** (e.g., `lumen-audio-env`) with ~30% headroom to spare.
- **Standalone HTML (`lumen-standalone.html`, currently ~5 MB):**
  - Base64-embedding all 20 Batch-1 files adds ~`2.6–2.8 MB` (bringing standalone to ~`7.7 MB`).
  - **Recommendation:** In `lumen-standalone.html`, definitely embed all Batch 1B SFX (~`280 KB` base64—negligible) and decide explicitly whether to embed ambience at 64 kbps (`~1.5 MB` base64) or keep ambience web-hosted only.

---

### 2.6 Medium — Ambience Bus Routing, Crossfade & Mute Behavior

Routing the new `ambience` source into the existing music `bus` (`lp` 18 kHz → 650 Hz, duck to `0.35` in shade) is the cleanest design. Two details should be added to the Coder spec:

1. **Level-transition crossfade (`1.5–2.0 s`):** Switching `LEVELS[].id` should smoothly ramp out the previous world's ambience and fade in the new world's ambience so transitions never click.
2. **Mute coupling:** Feeding `ambience` into `music` master means pressing **M** (`music.toggleMute()`) mutes both music and world ambience, while `sfx` (`warn`, `die`, footsteps, puzzle cues) stays audible. This is clean and predictable—just document it explicitly so nobody assumes ambience bypasses mute.

---

### 2.7 Low — Footstep Variety & Prompt Hygiene

- **Footstep anti-repetition:** A single file per surface played on every stride can sound robotic during long runs.
  - *Baseline (zero extra credits):* Coder applies `playbackRate` jitter (`[0.90, 1.12]`), slight gain jitter (`±1.5 dB`), and optional subtle biquad filter frequency jitter (`±15%`) per step.
  - *Optional single-call trick:* If a single step still feels repetitive on `grass` or `stone`, one `2.0 s` generation of 3 spaced steps can be sliced in post into `-1`, `-2`, `-3` variants for the same credit cost. Keep 1 canonical file per surface in the manifest unless playtesting proves variants are needed.
- **Prompt revisions:** See [`PROMPTS.md`](file:///workspace/lumen-audio/neon-draft/PROMPTS.md) for removal of vocal/hallucination triggers (`sigh`, `choir-like`, `crowd`, `birds`, `animals screaming`, `dying/gory`, `soft pad`).

---

## 3. Recommended Revised File List

### Shipped Global Music *(unchanged — keep live as-is in Batch 1)*

| File | Cue / Role | World | Ch / Rate | Measured LUFS | Bytes | Notes |
|---|---|---|---|---|---|---|
| `audio/day.mp3` | Global day loop | all | 2 ch / 96 kbps | `-17.6` | 1,392,812 | Shipped live; music bus `dayAmt * 0.9` |
| `audio/night.mp3` | Global night loop | all | 2 ch / 96 kbps | `-20.1` | 1,366,316 | Shipped live; music bus `(1 - dayAmt) * 1.0` |
| `audio/shade.mp3` | Global shade loop (`v3a`) | all | 1 ch / 56 kbps | `-22.5` | 560,516 | Shipped live; master (bypasses `lp`) |

---

### Batch 1A — World Ambience Loops *(6 files — generate first)*

*Format changed from `.ogg` → **`.mp3`** (48 kHz, stereo, 96 kbps, `loop: true`, target `-20 LUFS`, true peak `≤ -1.0 dBFS`). Routed to NEW `ambience` node on existing music `bus` (`1.5–2.0 s` crossfade between worlds).*

| File | `LEVELS[].id` | Hook Status | Target Dur | Gain (recal.) | Est. Size |
|---|---|---|---|---|---|
| `ambience/vale.mp3` | `vale` | `new` | 22 s | `0.35` | ~264 KB |
| `ambience/first-light.mp3` | `first-light` | `new` | 22 s | `0.30` | ~264 KB |
| `ambience/elder-canopy.mp3` | `elder-canopy` | `new` | 24 s | `0.38` | ~288 KB |
| `ambience/prism-hollow.mp3` | `prism-hollow` | `new` | 24 s | `0.34` | ~288 KB |
| `ambience/sundial-temple.mp3` | `sundial-temple` | `new` | 22 s | `0.35` | ~264 KB |
| `ambience/drifting-isles.mp3` | `drifting-isles` | `new` | 24 s | `0.36` | ~288 KB |

*Batch 1A Subtotal: ~**1.66 MB** across 6 files (max single file ~288 KB = 9.2% of 3 MiB).*

---

### Batch 1B — Core SFX One-Shots *(14 files — generate after Batch 1A)*

*Format changed from `.ogg` → **`.mp3`** (48 kHz, mono, 64–96 kbps, `loop: false`, target `-16 LUFS`, true peak `≤ -1.0 dBFS`). Routed to existing `sfx` bus (`0.9` direct to destination; immune to music mute).*

| File | `cue` key | Hook Status | Trigger / Audit Mapping | Dur (trimmed) | Gain (recal.) | Pitch Jitter | Cooldown | Est. Size |
|---|---|---|---|---|---|---|---|---|
| `sfx/footstep-grass.mp3` | `footstep-grass` | `new` | Walk cycle: `vale`, `first-light`, forest | 0.25 s | `0.18` | `0.90–1.12` | 180 ms | ~4 KB |
| `sfx/footstep-stone.mp3` | `footstep-stone` | `new` | Walk cycle: `sundial-temple`, stone paths | 0.22 s | `0.20` | `0.90–1.12` | 180 ms | ~4 KB |
| `sfx/footstep-wood.mp3` | `footstep-wood` | `new` | Walk cycle: `elder-canopy` bridges/planks | 0.25 s | `0.22` | `0.90–1.10` | 180 ms | ~4 KB |
| `sfx/footstep-crystal.mp3` | `footstep-crystal` | `new` | Walk cycle: `prism-hollow` crystal floors | 0.26 s | `0.18` | `0.92–1.08` | 180 ms | ~5 KB |
| `sfx/footstep-cloud.mp3` | `footstep-cloud` | `new` | Walk cycle: `drifting-isles` sky surfaces | 0.30 s | `0.15` | `0.92–1.10` | 180 ms | ~5 KB |
| `sfx/jump.mp3` | `jump` | `new` | Space jump (`1.18–1.25` rate for double jump) | 0.45 s | `0.28` | `0.95–1.05` | 120 ms | ~7 KB |
| `sfx/land.mp3` | `land` | `existing` | Existing `sfx('land')` (`vel.y < -6`) | 0.32 s | `0.32` | `0.92–1.08` | 120 ms | ~5 KB |
| `sfx/lever.mp3` | `lever` | `split-existing` | Split from `sfx('use')` for levers | 0.70 s | `0.36` | `0.96–1.04` | 150 ms | ~11 KB |
| `sfx/crystal-turn.mp3` | `crystal-turn` | `split-existing` | Split from `sfx('use')` for crystals/prisms | 0.80 s | `0.36` | `0.97–1.03` | 150 ms | ~12 KB |
| `sfx/beam-hit.mp3` | `beam-hit` | `split-existing` | Split from `K.sfx('chime')` on `lockLit` (`prism-hollow`) | 1.30 s | `0.46` | `1.00–1.00` | 250 ms | ~18 KB |
| `sfx/lamp-rest.mp3` | `lamp-rest` | `new` | New hook when `resting` turns `true` at lamp | 1.50 s | `0.34` | `1.00–1.00` | 500 ms | ~20 KB |
| `sfx/warn.mp3` | `warn` | `existing` | Existing `sfx('warn')` danger telegraph *(must cut through mute)* | 0.85 s | `0.55` | `1.00–1.00` | 400 ms | ~12 KB |
| `sfx/death.mp3` | `die` | `existing` | Existing `sfx('die')` in `die()` | 1.70 s | `0.50` | `1.00–1.00` | 500 ms | ~22 KB |
| `sfx/level-solved.mp3` | `chime` | `existing` | Existing `sfx('chime')` in `levelDone()` only | 2.30 s | `0.48` | `1.00–1.00` | 800 ms | ~29 KB |

*Batch 1B Subtotal: ~**158 KB** across 14 files.*  
***Total Batch 1 (20 files): ~1.82 MB** (comfortably fits in a single Cloudflare Worker under the 3 MB limit).*

---

### Recommended Batch 1C — Remaining Live Synth Cues *(4 files — post-credit-check, before new UX SFX or music)*

Replacing these four completes 100% of `sfx.js`'s existing live hooks with zero new gameplay plumbing required:

| File | `cue` key | Hook Status | Trigger (already live today) | Dur | Gain | Pitch Jitter | Est. Size |
|---|---|---|---|---|---|---|---|
| `sfx/rekindle.mp3` | `rekindle` | `existing` | Respawn | 1.20 s | `0.40` | `1.00–1.00` | ~16 KB |
| `sfx/open.mp3` | `open` | `existing` | Temple sun-gate / Drifting Isles bridge / sundial `isGo` | 1.40 s | `0.44` | `1.00–1.00` | ~19 KB |
| `sfx/creep.mp3` | `creep` | `existing` | Shade creeping toward Foto (Vale) | 1.10 s | `0.42` | `0.97–1.03` | ~15 KB |
| `sfx/tick.mp3` | `tick` | `existing` | Sundial countdown (`≤ 3.2 s`) & "not yet go" | 0.22 s | `0.34` | `0.98–1.02` | ~4 KB |

*Batch 1C Subtotal: ~**54 KB** across 4 files.*

---

## 4. Recommended `manifest.json` Schema Upgrade

When `manifest.json` is next updated (do not overwrite yet; shown as reference template), replace `"volume": "see PLAN.md"` and free-text hooks with explicit fields that `audio.js`, `sfx.js`, and post-processing scripts can consume directly:

```json
{
  "file": "ambience/vale.mp3",
  "batch": "1A-ambience",
  "cue": "ambience:vale",
  "world": "vale",
  "purpose": "Vale village and forest ambient bed",
  "hook_status": "new",
  "hook": "NEW: ambience bus keyed by LEVELS[].id (1.5-2.0s crossfade)",
  "bus": "music-bus",
  "loop": true,
  "channels": 2,
  "codec": "mp3",
  "bitrate_kbps": 96,
  "gain": 0.35,
  "pitch_jitter": [1.0, 1.0],
  "target_duration_s": [20, 25],
  "target_lufs": -20,
  "bytes": null,
  "duration_s": null,
  "lufs": null,
  "true_peak_dbfs": null,
  "md5": null,
  "status": "pending",
  "generate": {
    "model": "elevenlabs:text_to_sound_v2",
    "duration_seconds": 22,
    "loop": true,
    "prompt_influence": 0.45
  },
  "prompt": "..."
}
```

```json
{
  "file": "sfx/death.mp3",
  "batch": "1B-core-sfx",
  "cue": "die",
  "world": "all",
  "purpose": "Foto luminescence extinguished in shade",
  "hook_status": "existing",
  "hook": "existing sfx('die') in main.js die()",
  "bus": "sfx-bus",
  "loop": false,
  "channels": 1,
  "codec": "mp3",
  "bitrate_kbps": 96,
  "gain": 0.50,
  "pitch_jitter": [1.0, 1.0],
  "cooldown_ms": 500,
  "target_duration_s": [1.2, 1.8],
  "target_lufs": -16,
  "bytes": null,
  "duration_s": null,
  "lufs": null,
  "true_peak_dbfs": null,
  "md5": null,
  "status": "pending",
  "generate": {
    "model": "elevenlabs:text_to_sound_v2",
    "duration_seconds": 1.8,
    "loop": false,
    "prompt_influence": 0.55
  },
  "prompt": "..."
}
```
