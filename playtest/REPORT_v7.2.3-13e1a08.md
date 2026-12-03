# Lumen · v7.2.3 · 13e1a08: G1/G2 graphics fix verification + full regression pass

**Not Neon-reviewed.** Neon is still out (quota resets around 1:50 AM ET Dec 8). I did not try it again. I wrote this report myself and used no other model (`v723/review/NEON.md`). Test window: 1:27 AM to 1:55 AM ET, Thu Dec 3 2026.

- Live: https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08 · main `f74d12c` · Worker `e39c6d00`, deployed 1:24 AM ET. I checked the stamp myself; the Worker id and deploy time are as Coder said.
- Stamp: **`v7.2.3 · 13e1a08`** shows on desktop and all 4 phone viewports. No page errors.
- Source read: worktree `/workspace/lumen-v723-clone` at `f74d12c`. The fix commits are `1d561f3` and `13e1a08`. They change only `game/main.js`, `game/movers.js`, `game/version.js` and tests. No audio, art, level-data or HUD files changed.
- Rig: same as v7.2.1 and v7.2.2.
  - Desktop 1280×720 at High quality.
  - Pixel 7 (412×915) and iPhone 14 (390×844), portrait and landscape, at Mobile quality with `isMobile` and real CDP touch.
  - Full render for every graphics shot.
  - The G1 path uses the **real in-game Next button**.
- Shade-fingers (separate preview Worker) is not in this release and was not judged.

**Headline.** **G1 and G2 are fixed on live, on desktop and on all 4 phones.**
- **G1.** After winning L1 in an inverse-sun ON window and clicking Next through L2, L3, L4 and L5:
  - No negative light is left in the scene. The old bad-sun light is still in the graph, but it is hidden, at intensity 0 and casts no shadow.
  - Every floor texture has its image on the first drawn frame (0 missing).
  - The ground matches a fresh deep link: 0.0% near-black on both.
  - Coder's texture-decode explanation and our stale-light finding were both real. **Both are fixed**: the light is zeroed in `enterWorld` and in `attachV7`, and tiles now come from a shared decoded-image cache.
- **G2.** The −1.25 negative light is gone. It is replaced by a violet post-grade on dark mid-tones, eased over about 1.5 game s.
  - Crestwatch near-black ground drops from **22–24% to 0.1–1.1%** (the light-off level).
  - The 3-frame pop is replaced by a smooth ramp: at most 3.2/255 luma per 3 frames.
  - The sky and lit meadow are not washed.
- **Nothing regressed.**
  - Replays: 16/16, times and meters identical to v7.2.1.
  - Touch: 32/32, minMeters identical.
  - Collision counts identical on desktop and mobile.
  - Audio: same 118 cue starts, S1 −91.2 dBFS, latch and ticks identical.
- **G3 (umbral tone consistency) is still open.** This build did not change it.

---

## 1. Ranked fun fixes (do these first)

| # | Tag | Fix | Why it matters |
|---|-----|-----|----------------|
| 1 | **[Art] / [Coder]** | **Aim the L1 violet grade at what the bad sun sees.** `GradeShader uAnti` is a full-screen grade gated only by luma (0.04–0.28). During an ON window it tints *every* dark mid-tone in view the same violet: stone wall faces, rocks and the safe wall shadow in the lee. It does not tint only the exposed ground. Mask it by the bad-sun shadow map, or reuse the burn-tint cells, so the lee stays clean and the exposed lane reads "bad sun here". `shots-annotated/G2_violet_grade_ON_vs_OFF_PASS.jpg` (walls and lee shadow go violet in ON). | The black ground is gone, which is the fix Paul asked for. But the grade no longer tells you *where* it is unsafe; it only tells you *when*. L1's core lesson is "stand in the lee". |
| 2 | **[Art]** | **G3: unify the umbral shade tone across levels.** Mean colour of mid-dark ground pixels (luma 35–90, desktop High): L1 Crestwatch mauve (74,58,68) OFF / (80,65,67) ON; L2 warm brown (98,74,57); L3 mauve-grey (82,71,75); L5 neutral grey (61,59,56). Choose one umbral hue (the L1/L3 mauve) and apply it to cloud and wall shadows in every level. | Paul's "inconsistent shade colors" is half of his original complaint and is still visible between levels. |
| 3 | **[Sound]** | **Add a soft swell that follows `antiSun.shade`.** Now that the L1 inverse-sun window eases in over about 1.5 s instead of slamming the screen dark, its onset is much quieter visually. A low swell tied to the same 0–1 value would keep the 20 s rhythm readable without a visual pop. | It keeps the timing tell that the harsh light used to give, without the ugliness. |
| 4 | **[Art]** | N8: make the drift hedge read as a purple umbral veil. | Unchanged. It is still a green topiary on a black panel (`shots-annotated/N8_N11_unchanged_v723.jpg`). |
| 5 | **[Art]** | N10: declutter the East Ridge dial labels. | Unchanged; no HUD code changed. |
| 6 | **[Art] / [Level Designer]** | N11: fade the leftover rim line and dark pool after the ridge gate lifts. | Unchanged (`N8_N11_unchanged_v723.jpg`, f 0.538 / 0.708). |
| 7 | **[Coder]** | A1: the 7 Art GLBs are fetched twice when Play enters L1 (15 at the title, 22 total). Log_Oak collider float flags are still 110. Optional cleanup: remove the hidden 0-intensity bad-sun DirectionalLight from L1's group, since it is dead weight. | Unchanged, low cost. |

## 2. Pass / fail

| Check | What | Result | Evidence |
|---|---|---|---|
| **Stamp** | `v7.2.3 · 13e1a08`, `?v=13e1a08` | **PASS** | Desktop and all 4 phones (`gfx/<device>/gfx723.json`, `title.png`) |
| **G1 stale light** | L1 won at f 0.548 (shade 0.84, ON) → Next → L2 → L3 → L4 → L5 | **PASS** | On every hop and all 5 devices: 0 negative lights. The old light is `b828ff`, `visible:false`, `castShadow:false`, intensity 0. `antiSun` is disabled outside L1. v7.2.2 had −1.25 `b3f9aa` here. |
| **G1 decode / black ground** | First drawn frame after Next vs fresh deep link | **PASS** | Textures missing an image: 0 on frames 1, 2 and 5 (desktop L2 16 maps, L3 10, L4 13, L5 25). Lower-half near-black 0.0% for both chain and fresh. Ground mean luma within ±4 of fresh on all devices. `G1_after_L1_Next_vs_fresh_L2_L3_L5_PASS.jpg`, `G1_phones_L2_after_L1_Next_vs_fresh_PASS.jpg` |
| **G1 menu path** | L1 ON exit → `enter(3)` / `enter(5)` | **PASS** | Same on all devices. |
| **G2 black ground** | Crestwatch sweep f 0.06 to 0.96 | **PASS** | Lower-half near-black: v7.2.3 ≤1.1% at every f (desktop) and ≤0.6% (phones). v7.2.1 as shipped: 22.0% (f 0.48), 23.6% (f 0.66), 7.9% (f 0.30). v7.2.1 with the light off: 1.0 / 0.2 / 1.0%. `G2_before_after_crestwatch_v721_vs_v723.jpg` |
| **G2 pop** | Frame-by-frame across both pulse edges (f 0.481→0.503, 0.512→0.534) | **PASS** | `antiSun.shade` ramps linearly over about 1.5 game s. The largest ground-luma step is 3.2/255 per 3 frames. There is no 3-frame flip. `G2_pulse_timeline_eased_PASS.jpg` |
| **G2 wash** | Sky and lit meadow during an ON window | **PASS** | Meadow f 0.31 ground mean 167.2 ON vs 167.4 OFF. The sky is unchanged (the remaining differences are moving clouds and the beacon). The violet stays on shade and dark mid-tones (69% of OFF-luma 30–80 pixels change, 2–20% of brighter pixels). See fun fix #1. `G2_violet_grade_ON_vs_OFF_PASS.jpg`, `G2_phones_crestwatch_ON_vs_OFF_PASS.jpg` |
| **G3** | Umbral tone between levels and between cloud and wall shadows | **OPEN (unchanged)** | Fun fix #2 |
| Completion, desktop | 8 levels × High/Mobile quality | **16/16 PASS** | Times identical to v7.2.1: 73.7 / 87.87 / 88 / 68.9 / 102.07 / 91.63 / 77.73 / 89.7 s, 0 deaths |
| Completion, touch | 8 levels × 4 viewports | **32/32 PASS** | minMeter 19.03 / 48.33 / 3.67 / 37 / 66.67 / 33.05 / 70 / 27.45, identical |
| Death panel | Space / Enter / tap / auto-rekindle | PASS | `logs/death723.log` |
| Collision, desktop and mobile | L1–L8 sweep | **PASS (no change)** | Desktop counts identical to v7.2.1 baseline (L1 inside 172 / hole-drop 508 / clip 145 / float 110). Mobile L1 205/463/125/110; L5 hole-drop 460 vs 458 (noise). All routes PASS. |
| S1 | Mute after the L1 win | **PASS** | Muted −91.2 dBFS (v7.2.2 −90.7). Bed before mute −36.9, after unmute −40.6. |
| Pasture Latch / bell | Cue timing | **PASS** | Latch at game time 31.23 s, bell at 64.50 s (v7.2.2 31.22 / 64.50). Cue set identical. |
| L1-only Clear/Go ticks | `ticks723e` | **PASS** | Identical to v7.2.2: Clear rate 1.06, Go 0.92 + eclipse-release, Crossing/Lee silent, L8 identical, 0 dropped |
| B12 / B13 / doubles / clipping | | **PASS** | 118 cue starts with the same per-cue counts as v7.2.2. Rest-linger weights music −14.5 / amb −20.4 dB (v7.2.2 −14.5 / −20.4). 0 clips, peak −7.5 dBFS. |
| mix.wav | | Not saved | Audio is unchanged: no audio files were in the diff, and the measurements are identical. |
| N8 / N10 / N11 / A1 / Log_Oak | | **Unchanged** | See fun fixes 4–7. A1: 15 GLBs at the title, 22 total (same 7 dupes). |

## 3. Bugs

No new functional, collision, audio or completion bugs were found in v7.2.3. These remain open:

**B-G3 · Medium · All levels · Umbral shade hue differs by level** [Art]
- Steps: compare cloud and wall shade on L1 Crestwatch, L2, L3 and L5 (desktop High).
- Expected: one umbral hue everywhere.
- Actual: L1 mauve, L2 warm brown, L3 mauve-grey, L5 neutral grey. The per-level mean shade RGB is listed in fun fix #2.
- Screenshots: `v723/gfx/desktop/fresh_L2_settled.jpg`, `fresh_L3_settled.jpg`, `fresh_L5_settled.jpg`, `v723/gfx/onoff/crest_f30_off.jpg`.

**B-GR1 · Low · L1 · The inverse-sun grade tints the safe lee shadow and walls too** [Art]/[Coder]
- Steps: L1, stand at the lee (z 230) at f 0.55 in an ON window.
- Expected: the violet marks bad-sun-exposed ground.
- Actual: every dark mid-tone on screen turns violet, including the lee wall shadow and wall faces.
- Screenshot: `shots-annotated/G2_violet_grade_ON_vs_OFF_PASS.jpg` (rows 1 and 3).

**N8 / N10 / N11 · Low · L1** [Art]: unchanged (`shots-annotated/N8_N11_unchanged_v723.jpg`).

**A1 · Low · L1** [Coder]: 7 GLBs fetched twice (`logs/a1b_723.json`).

**Log_Oak · Low · L1** [Coder]: 110 float flags (`collision/c7_L1.json`).

## 4. Method notes
- G1: `scripts/gfx723.mjs <device>`.
  - L1 is won by walking into the goal in an ON window, then `#nextBtn.click()`.
  - Each hop is probed on frames 1, 2 and 5 and after settling: the light list, texture image presence and pixels.
  - L2→L5 is won by teleporting to each goal, then Next again.
- G2: the ON/OFF pairs (`scripts/onoff723.mjs`) force `antiSun.shade=0` on 4 consecutive frames for the same view and f.
- Near-black means luma < 10/255 in the lower half of the frame (the ground).

## 5. Artifacts
`playtest/v723/`:
- `shots-annotated/`
- `gfx/` (desktop, the 4 phones, onoff)
- `logs/`, `mobile/`, `collision/`, `shots/`, `audio/` (logs and json only), `review/`, `scripts/`
