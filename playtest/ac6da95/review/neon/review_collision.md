Review of [sheet_collision.jpg](file:///workspace/lumen-playtest/ac6da95/review/sheet_collision.jpg):

### 1. Ranked Issues (Trust & Fun Impact)

1. **#3 Goal island false-grass drop-off — High**
   Falling to your death through solid-looking grass at the *goal* destroys player trust instantly—worse on imprecise phone thumbsticks.
   **Fix `[Coder]`/`[Level Designer]`**: Expand colliders to match the visible island rim, or trim the overhanging grass skirt to physics bounds.
2. **#4 Tutorial terrain slab burying Foto — High**
   A green hill punches straight through the stone corridor in the opening minute, swallowing Foto completely. Awful first impression.
   **Fix `[Level Designer]`**: Lower/sculpt terrain beneath the corridor floor or mask terrain under architectural footprints.
3. **#5 & #9 Canopy burial & `Rock_C` walk-in (Deep Shade) — High**
   Foto clips inside uncollided canopy meshes (`#5`) and hollow backface-culled `Rock_C` (`#9`) while taking lethal Deep Shade drain—disorienting and unfair.
   **Fix `[Coder]`/`[Art]`**: Add primitive colliders to `Rock_C` and canopy trunks/roots; prevent camera raycasts from entering prop interiors.
4. **#1–#2 Drifting Isles ground shimmer — High**
   Widespread z-fighting right under Foto's feet screams "broken build" and worsens on mobile GPUs.
   **Fix `[Coder]`**: Set procedural island-top physics boxes to `visible = false` (never render collision proxies over art meshes).
5. **#8 Temple sundial sand 0.3 m above physics — Med**
   Foto wades shin-deep through the court, breaking grounding and muddying exact sunlight/shade edge reads.
   **Fix `[Level Designer]`**: Align visual floor/sand mesh Y-elevation with the physics plane.
6. **#6 & #7 Vale rock & plank clipping — Low**
   Walking through boulders (`#6`) and sinking into planks (`#7`) undercuts world solidity and the new surface footsteps.
   **Fix `[Level Designer]`/`[Art]`**: Add colliders to medium rocks and make ground planks walkable or flush.

---

### 2. #1–#2 Ground Flicker Verdict

**Yes—players will clearly read this as distracting ground flicker.** `#2` shows large magenta bands right across the foreground path, not hidden at edges. Cause: the procedural island-top box is still rendered within 0.5 mm of the new `Island_A`/`B` art surface, so depth-buffer precision flips which mesh wins per pixel on every camera orbit. Coarser mobile depth buffers will strobe even harder.

---

### 3. Anything Else Broken

- **HUD collisions (`#1`, `#2`, `#8`)**: Bottom-center hints overlap bottom-right telemetry/controls.
- **Not phone-ready (`#1`–`#9`)**: Desktop-only key prompts (`Q`, `R`, `L`), tiny `Music 60%` slider, and microscopic sundial text (`#1`, `#3`) fail touch ergonomics and mobile legibility.
- **Bloom erases Foto (`#1`)**: Overexposed sunlit grass washes out white-glowing Foto; clamp bloom or add a subtle contact shadow.
