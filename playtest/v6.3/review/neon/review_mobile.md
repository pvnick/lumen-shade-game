Review of [sheet_mobile.jpg](file:///workspace/lumen-playtest/v6.3/review/sheet_mobile.jpg):

### 1) Ranked Mobile Blockers & Annoyances
1. **[Coder] P0 — Touch layer stays active on top of modals (#3–#12):** The stick sits directly over `Close` (#5, #6), action buttons (`Use`/`Sprint`/`Rest`/`Jump`) bury `4. The Drifting Isles` (#5, #6), and `Restart`/`Gfx`/`Menu` stamp across modal headers (`TUTORIAL` #3/#10, `LEVEL 4` #9) and borders (#4–#8, #11–#12). Hide the entire touch layer whenever any modal is open.
2. **[Coder] P0 — Portrait Levels modal clipped off-screen (#5):** The card overflows vertically, cutting off the title (`Mazes of Light`) and starting mid-sentence (`each maze.`). Make it a bounded, scrollable sheet respecting safe areas.
3. **[Coder] P1 — World/hints run under unopened intro cards (#9):** `A cloud is coming! The first light-bridge is about to fade!` fires while `TAP ANYWHERE TO BEGIN` is still up. Pause simulation and hint triggers until dismissed.
4. **[Coder] P1 — Keyboard prompts leaked onto phones (#3–#5, #7, #10):** See section 2.
5. **[Art][Coder] P2 — Unreadable light HUD on bright skies (#9):** Top-left luminescence bar/status and mid-screen hints have no dark scrim and wash out against bright clouds/foliage.
6. **[Coder] P2 — Restart re-opens the intro wall (#10):** Tapping `Restart` forces the full tutorial card again instead of instant retry.
7. **[Art][Coder] P3 — Tiny landscape modal typography (#2, #4, #6, #8, #11, #12):** Card text and `Play`/`Levels` buttons shrink too small for comfortable thumb taps in landscape.

### 2) Keyboard-Only Copy Remaining
Yes, three places still show PC keys on phones:
- **`hold E in the sun to skip`** in the top-right sundial sub-text (**#3, #4, #5, #10**; should say `hold Rest`).
- **`tap E to wait`** in the *First Light* intro body (**#3, #4, #10**; should say `tap Rest`).
- **`Press Enter for the next level`** on the *Prism Hollow solved* card (**#7**; drop or replace with `Tap Next`).

### 3) HUD Readability, Touch Overlaps & Safe Areas
- **Readability:** Top-left HUD (`LUMINESCENCE`, `SUNLIGHT`, `Graphics: Mobile`) and hint text vanish over bright Isles skies/water (#9). Add a translucent dark backdrop.
- **Overlaps:** Touch controls collide with modals (#3–#12), the bottom objective line (`...Menu for levels`) sits under the stick/`Rest`/`Jump` cluster (#3, #7, #9, #10), and the sundial countdown crowds `Graphics: Mobile` (#3, #5, #10).
- **Safe areas:** Title/intro cards hug top and bottom edges (#1, #2, #8) and bottom footer text sits right in the home-indicator zone (#3, #9, #10).

### 4) Anything Broken
- **#5:** Portrait Levels list top-clipped; `Close` and Level 4 physically blocked by touch controls (also blocked in **#6**).
- **#9:** Level/cloud warning triggers before the player taps to begin.
- **#3–#12:** Touch overlay z-index sits above UI modals instead of hiding on overlay states.
