### 1. What a Player Experiences
You start walking blind behind a 5+ second text wall (`#1`–`#2`, [sheet_L2_route.jpg](file:///workspace/lumen-playtest/review/stills/sheet_L2_route.jpg)) that spoils the entire shadow-swing puzzle. Next comes ~40 seconds of zero-stakes walking down flat boardwalks at 100% luminescence (`#3`–`#9`), a 3-second lamp wait (`#6`, [L2_lamp.png](file:///workspace/lumen-playtest/review/stills/L2_lamp.png)) buried under three simultaneous "Press E" prompts, one brief light dip (`#10`–`#11`), and an abrupt win popup (`#12`). Slip off a bridge and you suffer 8.4 seconds of helpless drain before smoking out ([L2_dark_beat.png](file:///workspace/lumen-playtest/review/stills/L2_dark_beat.png)) and rekindling ([L2_rekindle.png](file:///workspace/lumen-playtest/review/stills/L2_rekindle.png)). It feels like a narrated walking tour, not a survival puzzle.

### 2. Top 3 Fun Problems & Fixes
1. **Dead walking & zero tension (49 s walking, 100% bar until `#10`).** Long straight catwalks offer no risk or timing choices until the final 10 seconds.
   - **[Level Designer]:** Cut bridge lengths ~35% and add 2–3 moving shade gaps on the east run so players manage light from the first 15 seconds.
2. **Puzzle spoiled instead of solved.** `#1`–`#2` explain the west-to-east shadow swing verbatim, and the top-right countdown (`#6`, [L2_lamp.png](file:///workspace/lumen-playtest/review/stills/L2_lamp.png)) hands you the exact wait time—killing the "aha!" moment.
   - **[Level Designer] / [Coder]:** Replace the intro paragraph with a 2 s title card, cut the `"west bridges in X s"` spoiler text, and angle the opening vista so players *see* the Elder wall's shadow sweeping the bridges.
3. **8.4 s helpless floor death.** Falling with no recovery is pure dead punishment time.
   - **[Coder] / [Sound]:** Snap floor falls to a 1.5 s gloom-engulfment fade + low-pass sting (or add climbable vine ramps if the floor is meant to be recoverable).

### 3. Moments of Delight to Amplify
- **Foto's diegetic state:** Bright bloom ([L2_sun.png](file:///workspace/lumen-playtest/review/stills/L2_sun.png)), shedding amber sparks ([L2_shade.png](file:///workspace/lumen-playtest/review/stills/L2_shade.png)), and dissolving smoke (`#10`, [L2_dark_beat.png](file:///workspace/lumen-playtest/review/stills/L2_dark_beat.png)) are charming—pair with a dynamic audio shimmer/fade.
- **Bioluminescent atmosphere:** Cyan trunk spirals and the warm diamond lantern ([L2_rekindle.png](file:///workspace/lumen-playtest/review/stills/L2_rekindle.png)) look great; amplify sun-shifts with dramatic volumetric god-rays slicing the canopy.

### 4. Visually Broken or Confusing
- **White void floor:** On High graphics ([L2_sun.png](file:///workspace/lumen-playtest/review/stills/L2_sun.png), [L2_lamp.png](file:///workspace/lumen-playtest/review/stills/L2_lamp.png), [L2_dark_beat.png](file:///workspace/lumen-playtest/review/stills/L2_dark_beat.png), [L2_rekindle.png](file:///workspace/lumen-playtest/review/stills/L2_rekindle.png)) and `#1`/`#2`/`#6`, the "dark gloom" floor renders solid flat white—broken and contradictory.
- **Wrong death status:** [L2_dark_beat.png](file:///workspace/lumen-playtest/review/stills/L2_dark_beat.png) reads `SUNLIGHT` at 0 luminescence mid-death.
- **Floating lamp ring:** Yellow radius decals project into mid-air off platforms ([L2_lamp.png](file:///workspace/lumen-playtest/review/stills/L2_lamp.png), [L2_rekindle.png](file:///workspace/lumen-playtest/review/stills/L2_rekindle.png)).
- **Muddy sun vs. shade:** Bridges lack crisp sunlit/shadow boundaries ([L2_sun.png](file:///workspace/lumen-playtest/review/stills/L2_sun.png) vs. [L2_shade.png](file:///workspace/lumen-playtest/review/stills/L2_shade.png), `#10`–`#11`).
- **HUD collisions:** Bottom hints overlap bottom-right text (`#6`, `#7`, `#11`, [L2_rekindle.png](file:///workspace/lumen-playtest/review/stills/L2_rekindle.png)), "Press E" repeats 3×, and the permanent `Music 60%` slider clutters gameplay.
