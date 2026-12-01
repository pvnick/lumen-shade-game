Review of [sheet_cottages.jpg](file:///workspace/lumen-playtest/ac6da95/review/sheet_cottages.jpg):

### 1. Clipping & Overhang Collisions (Fail — 5 of 9 tiles broken)
The 0.7–1.3 m eaves and ~8 m roofs blow past the village’s spacing and break world/camera clearance:
- **#2, #6, #8:** Severe wall/eave clipping. Standard front framing lands **inside** adjacent/overlapping cottage geometry (#2 has an angled roof/eave slab and window frame cutting across Foto’s ears in `DEEP SHADE`; #6 sits inside a hollow house looking through windows at Foto and the cliff/water; #8 is buried inside a plaster wall looking out an arched window).
- **#5:** A large tree trunk impales the wooden fence and rises right into/against Cottage 7’s front terracotta eave.
- **#7:** A massive foreground tree trunk and a dark horizontal wall/stall slab completely block the cottage front.
- **#9:** The left fence terminates directly into the cottage’s front-left corner/eave, and a bush sits in the doorway (Foto is standing inside it).
- **#3:** Flanking eaves pinch tightly against Cottage 5 (no obvious mesh intersection here, but very cramped). Only **#1** and **#4** read cleanly.

### 2. Scale vs. Foto & Doors (Mostly Good, Slight Inconsistency)
- **Foto vs. buildings:** Good storybook proportion—Foto is ~1/3–1/4 door height (#1, #4, #9), selling the small-spirit fantasy while staying readable.
- **Issues:** The ~8 m roofs feel top-heavy in dense clusters, eating camera headroom and sunlight angles. Also, #4 has a clear solid arched wooden door, whereas #1/#3/#5/#9 use flush paned window-doors with no stoop or threshold, weakening doorway readability.

### 3. Village Life, Guidance & Mobile Readiness (Weak)
- **Pretty shells, dead flow:** The timber, plaster, terracotta roofs, barrels, and ivy (#3) look charming, but the village neither feels lived-in nor guides the player north. Only #1 shows a dirt path; elsewhere cottages sit on uniform grass with fences/trees obstructing front yards (#5, #7, #9) and no visible street **lamps**, lit windows, or market landmarks creating a readable sun/lamp route.
- **Fun & phone blockers:** Camera traps inside eaves/walls (#2, #6, #8) cause unfair `DEEP SHADE` hits and will be miserable with touch cameras on small phone screens. Add strict camera-collision spring-arm pull-in, enforce a clear pad around every doorway/eave, purge colliding trees/fences, and replace tiny desktop-only hints (`Q to switch`, bottom-right) with phone-readable UI.
