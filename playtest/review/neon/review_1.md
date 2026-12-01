### 1. What a Player Experiences
In [sheet_L1_route.jpg](file:///workspace/lumen-playtest/review/stills/sheet_L1_route.jpg), the player starts blind for **7+ seconds** (#1–#4) behind a full-screen wall of text that spoils the entire puzzle before they even see Foto. When it finally clears, they hold `W` down a plain stone hallway (#5–#6), reach a lamp where three prompts shout "press E" at once (#7), watch shadows swing during a 4.5 s wait (#8), briefly brush `DEEP SHADE` without real consequence (#9), and walk down an identical corridor (#10–#11) until a modal abruptly interrupts before they even see the "First Bloom" open (#12). It feels like following GPS directions, not learning to read the sun.

### 2. Top 3 Fun Problems
1. **Backseat tutoring kills the "aha!" moment.** The intro (#1–#4) and bottom hints (#2–#3, #7–#10) dictate every step plus exact countdowns (`in 63 s`), robbing the player of feeling clever.
   - **[Coder]** Dismiss the title card immediately on movement; strip directional GPS hints and second-by-second countdowns so players observe the moving shadow and deduce waiting at the lamp themselves.
2. **21.5 s of dull corridor autopilot.** Most of the level is holding forward down two long, uniform stone troughs (#5–#6, #10–#11) with zero steering decisions or landmarks.
   - **[Level Designer]** Cut corridor length by ~40% and add a tight shadow choke or gentle curve so players actively hug the sunlit strip instead of zoning out.
3. **Zero payoff at the finish.** The First Bloom isn't visible at 8 m (#11), and the victory dialog slams over the screen at 2 m (#12) before anything visually blooms.
   - **[Art]** Make the First Bloom a tall, glowing landmark visible early over/between walls, and hold the victory modal for 1.5–2 s while it visibly unfurls in a burst of light.

### 3. Moments of Delight Worth Amplifying
- **Time-lapse shadow sweep (#7–#8):** Watching the east corridor go dark behind you while the west opens feels genuinely clever—amplify with a swelling sun-chime and golden flash as the route unlocks.
- **Foto dimming in shade (#9):** The cool blue shift and shedding particles make light loss tactile; crisp sun-vs-shade grass edges (#5–#6, #10–#11) read great even on Low.

### 4. Visually Broken or Confusing
- **Text collisions:** Bottom-center hints overlap the bottom-right HUD (`First Bloom: X m · R: restart`) across #2–#3 and #7–#11.
- **Stuck intro overlay (#1–#4):** Covering the viewport for 7+ seconds while Foto moves looks broken.
- **Prompt spam (#7):** Three separate UI messages simultaneously tell you to press `E`.
- **Low-contrast sundial (#1–#6):** The thin white arc and `E`/`W` labels wash out against bright stone walls.
