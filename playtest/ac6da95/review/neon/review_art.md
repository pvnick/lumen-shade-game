Review of [sheet_art_states.jpg](file:///workspace/lumen-playtest/ac6da95/review/sheet_art_states.jpg) (ac6da95, High):

### 1. Sun vs Dapple vs Shade Readability
New art + aggressive bloom **hurts** readability everywhere except L0—especially on small, glare-prone phone screens.
- **L0 Vale (#1–#3):** **Helps sun vs shade**, fails dapple. Cottage shadows read crisply on grass (#1 vs #3), but dapple (#2) is a razor-thin shadow border indistinguishable from shade (#3).
- **L2 Canopy (#4–#6):** **Broken.** Sun (#4) and dapple (#5) are whiteouts; only shade (#6) reads clearly.
- **L3 Prism Hollow (#7–#9):** **Inverted.** Sun (#7) and dapple (#8) look identically dim purple, while shade (#9) blasts bright cyan floor spots that scream "safe light."
- **L4 Sundial (#10–#12):** **Hurts.** #10 is wall-occluded; #11 (dapple) and #12 (shade) sit on identical thin zebra stripes that shimmer on phones and make safe footing guesswork.
- **L5 Isles (#13):** **Unreadable.** Blown-out pale stone erases light boundaries.

### 2. Bloom & Blow-Out Problems
- **Foto near-camera flashbang (#4, #7, #8):** Tight geometry shoves Foto into the lens, flooding 40–60% of the screen in white glare and hiding the ground you must read.
- **Pale leaves/stone blow-out (#5, #13):** Mint canopy blobs (#5) and white stone (#13) trigger bloom, bleaching `SUNLIGHT`/`DAPPLED LIGHT` HUD labels and bottom hints—fatal on mobile.
- **Lit-looking shade (#3, #9):** Foto's bright halo (#3) and glowing floor discs (#9) wash out dark ground.

### 3. Top 3 Fixes (Fun, Readability & Phones)
1. **Raise bloom threshold + fade near-camera meshes [Coder]:** Stop pale leaves/stone from blooming, clamp Foto's glow radius, and dither objects/Foto near the lens—fixes #4, #5, #7, #8, #13 immediately.
2. **Color-code light states & widen patterns [Art][Coder]:** Warm gold sun, distinct warm-dappled pattern, cool deep-blue shade; remove deceptive cyan floor glows in L3 shade (#9) and widen L4 louver gaps (#11–#12) for touch play.
3. **Fix camera collision & phone HUD legibility [Coder]:** Keep camera out of walls/eaves (#1, #10, #13), add dark backing pills behind HUD/hints, and fix bottom text collision (#4–#13).

### 4. Broken / Placeholder Issues
- **Camera clipping:** Cottage wall blocks #1; camera embeds in low-res sandstone (#10) and pale blocks (#13).
- **Placeholder look:** Smooth mint-sphere canopy blobs (#5), untextured L5 stone (#13), flat opaque cottage windows and sharp dirt-to-grass polygon seams (#14–#15).
- **Floating/clipping props:** Blue crystal shards float left in #9; canopy blobs clip bridge rails (#5); left cottage eaves crowd/clip the fence (#14).
