### 1. What a Player Experiences ([sheet_L3_route.jpg](file:///workspace/lumen-playtest/review/stills/sheet_L3_route.jpg))
- **#1–#2:** Starts under a massive 7-line rulebook overlay that lingers as you walk, colliding directly with gameplay prompts.
- **#3–#7:** You reach the sun-eye too early, drain in dappled light, backtrack to recharge (`#4`), then stand idle watching a countdown (`13 s → 7 s → 2 s`) with no lamp to fast-forward.
- **#8–#9:** The beam ignites—you sprint down a glowing light-bridge through dark tunnels and turn one prism.
- **#10–#12:** You abandon beams entirely and brute-force sprint 33 m through `DEEP SHADE` straight into the victory modal (`0:59`). Solving feels accidental, not clever.

### 2. Top 3 Fun Problems
1. **Blind 1-of-16 guesswork & shade-tanking undercut the puzzle (`#9–#12`).** Tight tunnel cameras hide the sun-lock and crystal door, turning 16 combinations into blind trial-and-error, while the final dark tunnel can just be sprinted through.
   - **[Level Designer]** Open the core into a vaulted cavern where sun-eye, prisms, sun-lock, and door share a clear sightline; trim filler hallways and make the final shade gap lethal unless bridged/unlocked with light.
2. **Unskippable dead waiting (`#5–#7`).** Standing still for 8–13 s watching `"Sun reaches the sun-eye in 13 s"` punishes fast players and kills pacing.
   - **[Level Designer]** Put a wait-lamp (`E`) right beside the sun-eye so players actively fast-forward time, or start the level clock closer to sun-eye alignment.
3. **Homework-style text dump steals discovery (`#1–#2`).** Explaining every rule upfront kills the urge to experiment.
   - **[Coder]** Cut the intro to title + one-line hook, dismiss immediately on movement, and teach via diegetic prism beam previews and lock reactions.

### 3. Moments of Delight Worth Amplifying
- **Walking the sunbeam (`#8`):** Sprinting along a razor-sharp light beam splitting a pitch-black crystal cavern is genuinely magical. Amplify with a harmonic chime on ignition, refracted rainbow caustics along the tunnel, and a clear payoff glimpse of the crystal door opening.

### 4. Visually Broken or Confusing
- **Text collisions everywhere:** Intro copy crashes into prompts (`#2`), and bottom-center hints constantly overlap the bottom-right footer (`#1–#3`, `#10–#12`).
- **Muddy light readability:** Floor "moss" reads as floating white hexagons (`#3–#4`); `#7` shows `SUNLIGHT` while the sundial still counts down `2 s`.
- **Jarring victory state (`#12`):** The win modal pops over `DEEP SHADE` and `"The shade is drinking Foto's light."`
