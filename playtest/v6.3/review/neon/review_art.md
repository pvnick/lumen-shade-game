Review of [sheet_art_states.jpg](file:///workspace/lumen-playtest/v6.3/review/sheet_art_states.jpg) (High quality):

### 1. Sun vs. Dappled vs. Shade Readability
**Fail.** Players cannot reliably tell light states at a glance—especially on phones.
- **L0 (#1–#3):** Sun (#1) vs. shade (#3) reads, though #3's full-screen purple wash flattens lit areas. #2 ("dapple") has no dappled pattern and reports `SUNLIGHT` while Foto sits in house shadow.
- **L2 (#4–#6, #14):** Unreadable. Sun (#4), dapple (#5), and start (#14) blow out into blinding white flares; only shade (#6) is legible.
- **L3 (#7–#9):** Broken. All three report `DAPPLED LIGHT`; #7 and #8 are identical dark walls, and #9 ("shade") looks brighter than #7 ("sun").
- **L4 (#10–#12):** Broken. All three report `DEEP SHADE`; #10 is jammed inside a wall, and #11/#12 are identical frames.
- **L1 (#15) & L5 (#13):** L1 has a clear sun/shade edge; L5 is so overexposed that light states won't read cleanly.

### 2. Bloom & Blow-Out Problems
- **Foto's glow (#4, #5, #7–#9, #13–#15):** Heavy emissive bloom clips to solid white, swallowing Foto's silhouette and nearby platform edges—fatal during jumps.
- **Canopy foliage (#4, #5, #14):** Pale cyan leaves catch bloom and merge with Foto's flare into an unplayable whiteout (#5, #14).
- **L5 overexposure (#13):** Sky, grass, and white clouds clip to white, washing out the entire HUD and bottom hint.

### 3. Top 3 Fixes
1. **`[Tech Art / Lighting]` Clamp bloom & author real dapple:** Raise bloom threshold, cap Foto/foliage emissive luminance, and add distinct ground dapple patterns + warm/cool contrast so sun, dapple, and shade read without HUD text (#4, #5, #13, #14).
2. **`[Gameplay / Level]` Fix light-state sampling:** Repair miscalibrated light probes/volumes in L0 (#2), L3 (#7–#9), and L4 (#10–#12) where states stay stuck or contradict visuals.
3. **`[Camera / UI]` Fix camera occlusion & HUD legibility:** Add spring-arm collision (#10 wall clip; #4/#7/#8 jammed behind Foto), put dark scrims behind HUD text (#13), and separate colliding bottom strings (#4–#14).

### 4. Broken or Placeholder-Looking Elements
- **Camera inside geometry (#10):** Rock surface fills 100% of frame; Foto is invisible.
- **Text overlap (#4–#9, #11–#12, #14):** Bottom-center hint overwrites bottom-right level/distance text.
- **Placeholder trees (#4, #5, #14):** Smooth, untextured cyan sphere blobs read as greybox primitives.
- **Unreadable HUD (#13):** White text over blown-out bright terrain has zero contrast.
- **Keyboard-only prompts (#4, #13, #15):** `Hold E`, `Q`, `R`, `L` strings must swap to touch prompts on phones.
- **Harsh louvre stripes (#11–#12):** High-frequency zebra bars will alias/shimmer on mobile screens and fail to read as dapple.
