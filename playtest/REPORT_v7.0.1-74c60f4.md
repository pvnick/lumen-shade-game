# Level 1 retest — v7.0.1 · 74c60f4

_Draft by Neon (gemini-4-neon-high) from playtest captures; spot-checked. Paths are relative to `playtest/v701-74c60f4/`._

Live retest of `v7.0.1 · 74c60f4` (main `5b4a2ee`, Worker `2213a373`) on https://lumen-shade-game.pvnick.workers.dev (Dec 2, 2026, 5:26–5:37 AM ET; all four title stamps and in-game `#ver` confirmed at ~1.4–4 s): **all six claimed fixes pass** (#3 opening corridor, (a) start camera distance, (b) landscape music/`#ver` clearance, (c) claimed `#lvlToast` pairs, (d) lamp-proximity rest prompt, and the 0.22 m umbral slab clip), the opening sprint skip is gone, audio/console are clean, and full traversal (`traverse701.mjs` S4 PASS, `minMeter=90.35`, `endF=0.967`, 0 deaths; S6 soft-lock hunt 0/5), touch mobile (all four profiles PASS, 0 deaths, `minMeter=79.65`, up from `30.05`), and collision routes (desktop/mobile PASS, 0 deaths, `minMeter` `72.7`/`73.15`, 0 clips) all pass. Two actionable items remain outside the passing claims: portrait `#lvlToast` still overlaps the Restart/Gfx/Menu buttons `[Coder]`, and the west-lane finale freebie still lets players walk to the goal in full sun `[Level Designer]`; previously known-open items (missing death panel, floating cottage, levers wording) are still present and not refiled.

## Pass / fail summary

| Check | Result | Evidence |
| --- | --- | --- |
| **#3** Opening corridor (`z` 24–52) sunlit; holding W reaches Hedgegate (`z=56`) alive | **PASS** | At `f=0.10`, `expAt(21000, 0.5, z)` for `z=4..60` is `1.0` or `2.0` (lamp/sun) with 0 samples `<0.62`. Blind W walk reaches `z=56` (`state=play`, `minMeter=100`, statuses `lamp+sun` only) (`logs/retest74.json`, `walkToHedgegate`). Visuals: `shots-annotated/L1_spine_z36_sunlit.jpg` (`SUNLIGHT` at `z=36`), `shots-annotated/L1_start_desktop_sunlit_cam.jpg`. |
| **(a)** Start camera ~7 m, no white bloom on Foto | **PASS** (distance; residual glow noted) | Camera distance is `7.41 m` (vs `7.0 m` target; was `2.38 m`) at frames 1, 30, 120, 300 on desktop, Pixel 7 p/l, and iPhone 14 p/l with no pull-in; Foto no longer fills the screen. Still bright/emissive at the shrine lamp (more so in portrait), readable with shadow by `z=36` (`shots-annotated/L1_start_desktop_sunlit_cam.jpg`, `shots-annotated/L1_portrait_camera_bloom.jpg`, `shots-annotated/L1_spine_z36_sunlit.jpg`). |
| **(b)** Music pill clears `#ver` in phone landscape | **PASS** | Official `mobile7` `hudOverlaps`: `pixel7-landscape []`, `iphone14-landscape []` (previously `music~ver` at `play_start`, `play_with_hint`, `L1_start`, `L1_mid`). Live rects stack cleanly: music `[16,64,120,34]`, `#ver` `[16,108,117,19]`. Shots: `shots-annotated/L1_p7l_official_toast.jpg`, `shots-annotated/L1_landscape_music_ver_clear.jpg`, `shots-annotated/L1_iphone14l_music_ver_clear.jpg`. |
| **(c)** `#lvlToast` clears Restart in landscape and meter/status/sundial in portrait | **PASS** (claimed pairs) | Official `mobile7`: landscape (Pixel 7 + iPhone 14) has 0 overlaps (was `tRestart~lvlToast`/`tQual~lvlToast`). Portrait `L1_start` clears `meterWrap`/`meter`/`status`/`sunDial~lvlToast`. CSS `top` is now `184px` portrait / `58px` landscape (was `~18px`). Residual portrait top-bar overlap noted below (`shots-annotated/L1_p7p_official_toast.jpg`, `shots-annotated/L1_i14p_official_toast.jpg`). |
| **(d)** `"Rest at the lamp (E) to skip"` shows only near a lamp | **PASS** | Prompt appears only within `8.1 m` of a lamp (`r=4.5`, `x=21001.4`; hits at the `8 m` ring around `z=4, 56, 120, 184, 240`). At mid-corridor `z=90`, `f=0.40`, prompt is empty (shade warning only). Shot: `shots-annotated/L1_rest_hint_near_lamp.jpg` (`z=12`, `"Dawn Shrine · 8 m"`). |
| **0.22 m umbral slab clip** | **PASS / fixed** | `0` clip rows on desktop and mobile (was `448` `UmbralBand_Slab` `dv=0.22` clips at `z~70–98`, `insideConfirmed 168/168`). Sweep total is `8770` (`8485` float-nomesh + `285` hole-drop; was `9218`). Collider: `pen=0`, `stepPop=0`, `jit=0`, `walkInto 0/17`; slope tests still `0` (flat corridor) (`collision/c7_L1.json`, `collision/c7_L1_mobile.json`). |
| **Audio / regressions** | **PASS** | `AudioContext` count `0` on idle title (draw calls `0`), `1` running after Play click. Zero `AudioContext`/autoplay console warnings, zero `pageerrors` across title, five start-viewport captures, and `?fast&norender` session (`logs/retest74.json`); `mobile7` `errs []` on all four devices. |
| **West-lane finale freebie** | **STILL HAPPENS** | Walking `x=20990`, `20993`, or `20995` from Bloom Lamp to goal at `f=0.74`, `0.78`, and `0.82` all reach `levelwon` with `minMeter=100` and `0` non-sun steps. Center `x=21000` dies (`121` non-sun); east `x=21007` wins through shade (`minMeter` `73.6–77.4`). `traverse701` S7: `bloomWest` shade fraction remains `0.002` vs `bloomEast` `0.088` (same as `a48ffc5`). |
| **Opening sprint skip** | **PASS (gone)** | No Spine shade left to skip: `W+Shift` reaches Hedgegate alive (`minMeter=100`, matching normal walk). Straight sprint into the hedges dies at `z=95.29` (`cause=shade`/umbral); naive W dies at `z=75.78` in the hedge umbral wall (`"Swallowed by an umbral wall"`), and Hedgegate Lamp respawn teaches waiting (`S2 taughtToWait=true`). |

## Still open / residual

- **Portrait `#lvlToast` overlaps Restart/Gfx/Menu `[Coder]`** (new residual, outside claim (c)): with toast CSS `top` at `184px` in portrait, official `mobile7` still reports `tQual~lvlToast` and `tRestart~lvlToast` on Pixel 7 portrait, plus `tMenu~lvlToast` on iPhone 14 portrait (`shots-annotated/L1_p7p_official_toast.jpg`, `shots-annotated/L1_i14p_official_toast.jpg`, `logs/toast74c.json`).
- **Foto shrine-lamp brightness `[Coder]`** (minor residual under (a)): Foto remains bright/emissive while standing at the shrine lamp, particularly in portrait (`shots-annotated/L1_portrait_camera_bloom.jpg`), clearing once walking into the corridor (`z=36`).
- **West-lane finale freebie `[Level Designer]`**: Bloom Lamp to goal along `x=20990–20995` stays completely sunlit (`minMeter=100`, `0` non-sun steps at `f=0.74/0.78/0.82`; `bloomWest` shade fraction `0.002` vs `bloomEast` `0.088`), bypassing the finale shade pressure. (Separately from traversal S4/S5: only the Ledge tunnel requires a wait, `clockT 56.83→131.63`; jump, Use, and levers remain unused in L1.)
- **Known-open items still present (not refiled)**: death panel not appearing; floating cottage (`285` hole-drops remain in collision sweeps); levers wording in the Hedgegate respawn hint.

## Evidence

Paths relative to `playtest/v701-74c60f4/`:

- **Logs:** `logs/retest74.json`, `logs/traverse701.json`, `logs/toast74c.json`
- **Mobile sweeps:** `mobile/*.json`
- **Collision sweeps:** `collision/c7_L1.json`, `collision/c7_L1_mobile.json`
- **Annotated screenshots (`shots-annotated/*.jpg`):**
  - `shots-annotated/L1_spine_z36_sunlit.jpg`
  - `shots-annotated/L1_start_desktop_sunlit_cam.jpg`
  - `shots-annotated/L1_portrait_camera_bloom.jpg`
  - `shots-annotated/L1_p7l_official_toast.jpg`
  - `shots-annotated/L1_landscape_music_ver_clear.jpg`
  - `shots-annotated/L1_iphone14l_music_ver_clear.jpg`
  - `shots-annotated/L1_p7p_official_toast.jpg`
  - `shots-annotated/L1_i14p_official_toast.jpg`
  - `shots-annotated/L1_rest_hint_near_lamp.jpg`
