# L1 retest facts — live v7.0.1 · 74c60f4 (main 5b4a2ee, Worker 2213a373)
Site: https://lumen-shade-game.pvnick.workers.dev
When: Dec 2, 2026, 5:26–5:37 AM America/New_York (ET)
Tester captures only; write a SHORT report draft (REPORT_v7.0.1-74c60f4.md). Do not invent numbers. Do not refile known-open items (death panel not appearing, floating cottage, levers hint) as new bugs — you may note they are still present.

## Stamp
All four title stamps and in-game #ver read `v7.0.1 · 74c60f4` at ~1.4–4 s. Confirmed.

## Claimed fixes — pass/fail with evidence

### #3 Opening corridor (z 24–52) sunlit; holding W reaches Hedgegate (z=56) alive
**PASS.** At start f=0.10, expAt(21000, 0.5, z) for z=4..60 is 1.0 or 2.0 (lamp/sun); zero samples with exp<0.62. Blind W walk: state=play, z=56, minMeter=100, statuses only lamp+sun (logs/retest74.json walkToHedgegate). Visual: shots-annotated/L1_spine_z36_sunlit.jpg (status SUNLIGHT at z=36), L1_start_desktop_sunlit_cam.jpg.

### (a) Start camera ~7 m, no white bloom on Foto
**PASS on distance; residual glow noted.** Camera dist is 7.41 m vs want 7.0 m at frames 1, 30, 120, 300 on desktop, Pixel 7 p/l, iPhone 14 p/l — no pull-in (was 2.38 m). Foto no longer fills the screen. At the shrine lamp Foto is still bright/emissive (more so in portrait); once he walks to z=36 he is clearly readable with a shadow (shots-annotated/L1_start_desktop_sunlit_cam.jpg, L1_portrait_camera_bloom.jpg, L1_spine_z36_sunlit.jpg).

### (b) Music pill no longer overlaps version stamp in phone landscape
**PASS.** Official mobile7 hudOverlaps: pixel7-landscape [] and iphone14-landscape [] (previously both had music~ver at play_start, play_with_hint, L1_start, L1_mid). Live rects: music [16,64,120,34], #ver [16,108,117,19] stacked below. Shots: shots-annotated/L1_p7l_official_toast.jpg, L1_landscape_music_ver_clear.jpg, L1_iphone14l_music_ver_clear.jpg.

### (c) #lvlToast no longer overlaps Restart in landscape, or meter/status/sundial in portrait
**PASS for the claimed pairs.** Official mobile7:
- landscape (Pixel 7 + iPhone 14): no overlaps at all (previously tRestart~lvlToast / tQual~lvlToast).
- portrait: L1_start no longer has meterWrap/meter/status/sunDial~lvlToast. Toast CSS top is now 184px portrait / 58px landscape (was ~18px).
**Residual (new, not part of the claim):** in portrait, toast still overlaps Restart/Gfx (Pixel 7: tQual~lvlToast, tRestart~lvlToast; iPhone 14 also tMenu~lvlToast). See shots-annotated/L1_p7p_official_toast.jpg and L1_i14p_official_toast.jpg. Do not call (c) a fail.

### (d) "Rest at the lamp (E) to skip" shows only near a lamp
**PASS.** Prompt appears only within 8.1 m of a lamp (lamp r=4.5, lamp x=21001.4; hits at the 8 m ring around z=4,56,120,184,240). Mid-corridor z=90, f=0.40: prompt empty (hint is shade warning only). Shot: shots-annotated/L1_rest_hint_near_lamp.jpg (z=12, "Dawn Shrine · 8 m").

### 0.22 m umbral slab clip
**PASS / fixed.** Previous L1 sweep: 448 clip rows, all UmbralBand_Slab dv=0.22 at z~70–98, insideConfirmed 168/168. This build: 0 clip rows desktop and mobile (sweep 8770 = 8485 float-nomesh + 285 hole-drop; was 9218 = those + 448 clips). collider pen=0, stepPop=0, jit=0, walkInto 0/17. Slope tests still 0 (flat corridor). Hole-drops 285 remain — floating cottage, known open, do not refile.

## Audio / regressions
- AudioContext count 0 on idle title, 1 running after Play click. Title idle draw calls=0.
- No AudioContext/autoplay console warnings and no pageerrors in title, five start-viewport captures, or the ?fast&norender movement session (retest74.json).
- mobile7 errs [] on all four devices.
- No new audio errors observed.

## West-lane finale freebie and sprint skip
- **West-lane freebie STILL HAPPENS.** Walking x=20990, 20993, or 20995 from Bloom Lamp to the goal at f=0.74, 0.78, and 0.82 all finish levelwon with minMeter=100 and 0 non-sun steps. Center x=21000 dies (121 non-sun). East x=21007 wins but through shade (minMeter 73.6–77.4). traverse701 S7: bloomWest shade fraction still 0.002 vs bloomEast 0.088 (same as a48ffc5).
- **Opening sprint skip is GONE** (no Spine shade to skip). W+Shift reaches Hedgegate alive minMeter=100 (same as a normal walk). Straight sprint into the hedges dies at z=95.29 (cause=shade / umbral). Naive W now dies later, at z=75.78 in the hedge umbral wall ("Swallowed by an umbral wall"), not in the opening; respawn at Hedgegate Lamp teaches wait. S2 taughtToWait=true. Do not refile the levers wording in that respawn hint.

## Traversal / soft-locks / mobile / collision
- traverse701.mjs (all 7 scenarios): S4 guided run PASS, goal reached, minMeter=90.35, endF=0.967, 0 deaths. Only required wait is the Ledge tunnel (clockT 56.83→131.63). S5: jump and Use still not required; 0 levers. S6 soft-lock hunt: 0/5 (night rest, 5× umbral respawn, Ledge overwait, cloud-lane respawn, corridor bounds).
- Mobile L1 (touch) all four profiles PASS, 0 deaths, minMeter=79.65 (was 30.05).
- Collision desktop and mobile: route PASS, 0 deaths, minMeter 72.7 / 73.15, 0 clips as above. Still no slopes/steps/seams in L1 (flat corridor).

## Paths (relative to playtest/v701-74c60f4/ once synced)
logs/retest74.json, logs/traverse701.json, logs/toast74c.json, mobile/*.json, collision/c7_L1.json, collision/c7_L1_mobile.json, shots-annotated/*.jpg

## Report structure required
Title: Level 1 retest — v7.0.1 · 74c60f4
Lead with a one-paragraph verdict, then a pass/fail table for #3, (a)–(d), slab clip, audio, west-lane, sprint skip.
Then short "still open / residual" (portrait toast vs Restart/Gfx; west-lane freebie; known-open death panel / cottage / levers still present).
Then evidence pointers. Keep it short (not a full fun-first redesign doc). Tag any designer note [Level Designer] and residual HUD [Coder].
