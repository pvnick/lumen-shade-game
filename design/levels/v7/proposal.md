# Lumen v7: level redesign proposal

Status: **DRAFT for Paul's review.** Supersedes the unsent v6 work lists (commit 87c1569). Nothing here is built.
Nothing merges to main or deploys without Paul's explicit go-ahead.

Paul's direction (Dec 1, 8:29 AM ET): every level starts with Foto at a lamp. Levels get longer, with more puzzles. Shade gets
bolder, like maze walls that drain faster. Shade moves more: keep the clouds and add the evil sun against the good sun, plus
other ideas. The prologue goes. At 8:38 AM he added: research what makes level design fun. That research is in
`../research/fun-level-design.md`. Its 15-check rubric (F1–F15) is applied to every level in §8.

What builds on what: this keeps the Counter-Sun journey (`../journey.md`) and the D1–D3 mazes (`../maze-proposals-v1.md`:
Hourpipe, Gloamcap, Rimeglass, now levels 6, 3 and 8). It also answers the v6.1 response and Playtester v6.3.

**How it was checked (please read).** Every number below comes from a **draft 2D simulation harness**
(`sim/engine.mjs` + `sim/levels-v7.mjs`), not the game. The harness uses 1 cell = 4 m, walks at 5.6 m/s and uses the same light
rules as `game/solver.js`, plus the v7 additions. **Only the draft First Light and a two-suns terrace probe have run on the real v7 engine (§8.4).** Everything else in §8.1–8.2
is harness. Before the engine arrived, two things were run
in-game, on v6.3 `main` (b8fa6db) in a scratch copy:
(a) a baseline of today's five levels with the in-game solver and audit on high, mobile and low;
(b) a prototype of the Canopy exposure fix (§7).
After Coder builds the levels, the in-game solver and audit (`audit.mjs`) must be re-run on all three presets before Paul sees a
preview.

---

## 1. The new order at a glance

The prologue (LEVELS[0], "Prologue: The Sunlit Vale") is removed. Its beats (free roaming, lamps as wards, climbing, and how the
sun moves) move into the new level 1. Eight levels follow, each a chain of 4–5 rooms, with a lamp at the start of every room.

| # | Level | Start lamp (Foto spawns in its ring) | Rooms | What it teaches | Counter-Sun beat |
|---|---|---|---|---|---|
| 1 | **First Light** (expanded tutorial) | Dawn Shrine (Lamp_Shrine), west end | 5 | sun and shade, lamp wait, **umbral walls**, clouds, climbing | the first walls of dark appear |
| 2 | **The Elder Canopy** | Rootlamp, at the root ring | 4 | **swaying boughs**, sun swinging sides, lever | dark hides in the wind |
| 3 | **Gloamcap Hollow** (D2) | Threshold Ward | 4 | **tide of dark**, moonpetals at night | dark rises like water |
| 4 | **Prism Hollow** | Prism Gate Shrine | 4 | crystal pools, **orrery ribs**, one beam with two doors | dark cannot make light, only block it |
| 5 | **Temple of the Sundial** | Dawn Porch Lamp | 5 | **louvre wave**, hour-gates, **eclipse** | the Counter-Sun shows its face |
| 6 | **The Hourpipe Gallery** (D1) | Gallery Mouth Lamp | 4 | marching pools, **tug-of-war front + braziers** | the two suns pull against each other |
| 7 | **The Drifting Isles** | Skyhearth | 4 | light-bridge, drifting islets, **black-twin cloud** | the dark copies what light makes |
| 8 | **The Rimeglass Crevasse** (D3) | Rime Gate Lamp | 4 | **the gaze sweep**; finale combines it all | Foto relights the Rime Lantern |

In the harness each level takes 68–136 s for the careful player (the margin-25 plan; the mobile proxy is the slowest), with 4–6 lamp-to-lamp stretches. Today's
levels take 60–84 s for the solver, with 1–2 lamps.

## 2. Every level starts at a lamp

- **Spawn inside the start lamp's ring** (≤ 1.5 m from the lamp, facing the first room), with the intro hold at the lamp. In
  v6.3 the spawn sits 37.6 m from the lamp in First Light and 37.9 m in the Temple, and 6–7 m in the other three (in-game
  baseline).
- **One lamp per room**, at the room's entrance. That gives fast, fair failure (respawn at the room's lamp) and a safe place to
  watch a room's rhythm before trying it (rubric F7, F10).
- **The opening stays a puzzle.** Starting at a lamp only makes the first seconds safe. Each level's first room has a catch you
  can see from the lamp: dawn shadow on the Spine (L1), the boughs (L2), the tide (L3), the ribs (L4), the porch shadow
  (L5), the pipes (L6), the cloud over the bridge anchor (L7), the gaze (L8). In the harness, a blind dash from the start lamp
  dies in 30–60 % of arrival moments, or the obvious route dies or meets a shut gate (§8). The one exception is L4's first room,
  which is a deliberate rest beat.
- **Lamps are absolute wards.** The harness checks every lamp at every half-second of the cycle on the strictest preset. No
  moving wall, eclipse swell or front ever covers a lamp.

## 3. Bolder shade: umbral walls

Today's levels have one kind of shade, with an open-shade drain of 8–24 per second depending on the level (First Light 24,
Canopy 12, Prism 8, Temple 10, Isles 22; sun +30, dapple −2.5 to −3, lamp +40). v7 splits shade into two kinds:

| Kind | Drain per second | Movement | Reads as |
|---|---|---|---|
| Open shade (ordinary shadow) | **12–16** (L1 14, L2 14, L3 16 by day / 12 at night, L4 12, L5 12, L6 14, L7 16, L8 16) | normal | soft shadow, today's look |
| **Umbral wall, static** | **50** | **drags Foto to half speed** inside | a wall: inky, hard-edged, slightly raised, with a cold rim |
| **Umbral wall, moving** (boughs, ribs, front, tide, louvres, black twin, gaze) | **50** | no drag (so you can always step out) | the same wall material, in motion |
| Dapple / moonlight / crystal pool | −3 / +12 / +12 | normal | warm light specks / silver / blue glow |

What that means in play:
- **Crossing a wall is lethal; clipping one is not.** A full meter lasts 2 s in a wall. A 2-cell (8 m) static band takes about
  2.9 s to cross at half speed, so you can't cross it. Brushing an edge for half a second costs about 25 %.
- **Open shade is gentler than today** in L1 and the Isles (14–16 instead of 24/22), because the walls now carry the threat.
  The levels feel like mazes: walls you route around, and corridors you can afford to linger in.
- **The low-light warning must be time-based** (≥ 4 s before dark), not "meter < 40". At 50/s, 40 % lasts 0.8 s. See the
  Coder list.
- **Eclipse:** for a few seconds the Counter-Sun crosses the sun, the sun becomes dapple everywhere, and every umbral wall
  swells by one cell (4 m), closing lanes. Lamps keep their rings.

## 4. More moving shade: mechanics, telegraphs, timing

Rules for every moving shade (from the research, F8 and F13):
- It shows itself 2.5–3 s before it can touch Foto, by sight and by sound.
- Its rhythm is ≤ 30 s, so watching from a lamp is quick.
- Shade that follows Foto (fronts, clouds) is slower than a walking Foto on a phone (< 3.8 m/s).
- Shade Foto crosses (boughs, ribs, gaze, louvres) may be faster, but it keeps a steady visible beat, and the sunlit gap is
  ≥ 1 cell wide.

| Mechanic | What it is | Telegraph (Art + Sound) | Timing in the harness | Taught in | Reused in |
|---|---|---|---|---|---|
| Clouds (kept, extended) | cloud shadows (single clouds and trains) slide across the ground | the cloud is visible in the sky; its shadow edge is crisp; a soft wind swell | 2.5–3 m/s; trains of 2 with gaps; periods 30–45 s (the L1 teaching cloud is 110 s, see §9) | L1 Cloud Meadow | L1 R5, L3 R1, L7 R1/R3 |
| **Umbral walls** | static wall bands (§3) | wall material plus a low proximity hum | static | L1 Hedge of Dusk | every level |
| **Swaying boughs** | Elder boughs swing their wall-shadow across the walkway | the bough creaks and leans before each swing; leaf hiss | 12 s rhythm, peak 5.2 m/s (Heartwood: 9–10 s, 6.3–7 m/s) | L2 Rootlamp Ring | L2 R3–R4 |
| Sun swing | a huge trunk's shadow flips sides at noon | the sun's arc on the HUD; the shadow edge visibly moving | west side shaded until f 0.47, east side from f 0.55 | L2 Elder Wall | L2 R4, L5 |
| **Tide of dark** | the dark pools in the flats and breathes in and out; tide-stones stay above; higher at night | ripples and a rising hum 3 s before the swell; wet glints on the stones | 20 s period; base 0.8, amplitude 1.2, +0.8 at night | L3 Tide Flats | L3 R4 |
| Moonpetals | cap-roofed corridors are deadly by day; petals glow at night (+12) | petals open at dusk with a chime | night only (or f > 0.93) | L3 The Gloam | L3 R4 |
| **Orrery ribs** | a turning crystal crown overhead; its two black ribs sweep wall sectors across a round hall | the crown's rotation is visible; the ribs sweep a dark sector across the floor; a low grinding tick | 1 turn per 30 s; 2 ribs of 80°; 4.7 m/s at the rim | L4 Orrery Hall | L4 R4 |
| **Louvre wave** | stone louvres open span by span down a gallery | the next span's louvres rattle 1 s before opening; light floods in | each span open 7 s of 16, one span every 2.86 s (Altar: 6 of 12) | L5 Louvre Gallery | L5 R5, L6 R4 |
| Hour-gates | gates open in set windows of the day | obelisk shadow points at the gate's mark | W 0.19–0.43, N 0.30–0.54, E 0.50–0.74, evening 0.70–0.86 | L5 Court of Hours | L5 R5 |
| **Eclipse** (the Counter-Sun's first act) | the black sun crosses the good sun: everything dims, walls swell one cell | the black disc edges toward the sun over 3+ s; the sky cools; music drops to one low note | L5 f 0.58–0.63 (8 s); L8 f 0.53–0.57 (6.4 s) | L5 Eclipse Court | L8 R4 |
| **Tug-of-war front** (the two suns' conflict) | the Counter-Sun's dark front holds ground and surges/ebbs; each sun-brazier Foto lights shoves it back for good | the front's edge boils and leans forward before a surge; a drum pulse on each surge; a bright "whoomp" on each brazier | 24 s breath, amplitude 4–6 cells, peak 2.1–3.1 m/s; each brazier moves it back 5.34 cells (L6) / 6 cells (L8) | L6 Terrace of the Two Suns | L6 R3–R4, L8 R3–R4 |
| Marching pools | sun-pipes pour pools one after another | the pipe glows and hisses before pouring | pools at f 0.20 / 0.26 / 0.32 (each 0.12 long), later 0.54 / 0.60 / 0.66 / 0.72 | L6 Gallery Mouth | L6 R3–R4 |
| Light-bridge | the bridge exists while its anchor crystal is sunlit | the anchor dims and the planks flicker 1.5 s before fading | follows the cloud over the anchor (8-cell cloud, 30 s; train of 7-cell clouds, 40 s) | L7 Skyhearth | L7 R3, L8 R2 |
| Drifting islets | three islets bob into the gap in a wave | the islet rises with a rumble; the moss lights up when it's in reach | 12 s period, 2 s apart | L7 Drift | (finale terrain) |
| **Black-twin cloud** | the Counter-Sun copies a white cloud: its black twin moves in mirror, and its shadow is a wall | the white cloud is the tell; the twin trails smoke | mirror of a 30 s cloud | L7 Mirror Storm | L8 (front + gaze) |
| **The gaze** | the Counter-Sun's gaze sweeps a wall-wedge back and forth; ice pillars cast a lee | a violet glare line slides ahead of the wedge; a rising whine as it nears | constant 9.8–11.4°/s; 18 / 14 / 16 s cycles | L8 Mirror Shelf | L8 R2–R3 |

**Ideas considered and parked** (Neon brainstorm, `neon/out.md`; no 429): carousel prisms, the gear-driven gnomon,
scissoring shafts, sky-barge overhangs, breathing cap-domes, calving ice-veils and gale-swayed boughs. The last became the
L2 sway. **Impostor beams** (fake light) were **rejected**: they break readability (F9). The Counter-Sun only copies,
blocks and takes; it never deceives with false light. Neon's catch for the tug-of-war front was useful: resting at a lamp
speeds up time, so it also brings the next surge sooner. That is why the braziers stay lit for good once lit.

## 5. The levels

Legend for the maps (harness cells, 1 cell = 4 m, north at the top): `#` rock or void, `.` open ground (sunlit by day unless
shaded), `W` umbral wall band, `r` roofed shade, `d` dapple alcove, `m` moonpetal, `p` crystal pool, `^` climb (3× time),
`S` start lamp, `L` lamp, `G` goal, `a`–`d` lever/prism/brazier, `=` `+` light-bridges, `1 2 3` drifting islets,
`U V X Y` hour-gates, `D E H` doors. Moving shades are not drawn on the maps. All maps are in `runs/layouts.md`.

Story is implied, never stated: light makes things; the dark only blocks, copies and takes, and its hunger grows as the journey
nears the Counter-Sun. Lines of text stay in-world (shrine inscriptions, lamp names).

### L1 First Light (expanded tutorial, absorbs the Vale)
*Story:* Foto wakes at the Dawn Shrine. Overnight, hedges of solid dark have grown across the vale. The dark has never stood
up like this before.
*Terrain/props:* meadow and village edge from the Vale: Tree_Oak_A/B, Cottage_Small silhouettes, Fence, Grass_Tall,
Flowers_A/B, Bush_Flowers. Umbral hedges are Bush/Bush_Flowers wrapped in the wall material. Stepping_Stones and Rock_A/B
on the meadow. The Sun-Ledge is a Rock_C stack with Vine_Hang_A. Lamps: Lamp_Shrine (Dawn Shrine), Lamp_Post (others).
```
   0         1         2         3         4         5         6         7
 1 ###############...WW..........###############################................#
 2 ###############...WW...WW.....#.................#############................#
 3 #S............L...WW...WW.....L.................Lrrrr^^^....L.WWWWWW..WWWWWW.G
 4 ###############...WW...WW.....#.................#############................#
 5 ###############........WW.....###############################................#
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Dawn Shrine (start) | sun and shade, lamp wait | The Spine passage lies in dawn shadow until f 0.27 | Rest at the shrine; go when the sun clears the Spine |
| R2 Hedge of Dusk (Hedgegate Lamp) | **umbral walls** | Two hedges cut the straight line; their open ends alternate | Walk around: south of the first, north of the second |
| R3 Cloud Meadow (Meadow Stone) | **clouds** | A long cloud drifts toward Foto down the meadow | Let it pass over the Meadow Stone, then walk out behind it |
| R4 Sun-Ledge (Ledge Lamp) | **climb** (the Vale's beat) | The climb is sunlit only at f 0.58–0.85, and climbing is slow | Wait at the Ledge Lamp; start climbing in the sun |
| R5 First Bloom (Bloom Lamp) | combine: walls + clouds | Two lanes split by a hedge, a cloud in each | Read both clouds; take the clear lane and switch at the gap |
*Sun-mote (optional, F14):* on the north edge of the Hedge room, between the bands.

### L2 The Elder Canopy
*Story:* in the old forest the dark rides the wind in the boughs. *Props:* Tree_Elder_A/B/C, Mushroom_Shelf steps,
Lantern_Wall lamps on trunks, Lever_Base dressed as the root-bell, Bridge_Plank/Post/Rope spans, Fern, Vine_Hang_B. Keep the
v6.3 Rock_A collider radius **1.45** so Tree D's climb stays open (Coder FYI). Heartwood's climb uses the same tree.
```
   0         1         2         3         4         5         6         7
 1 ###################.##########........####a#############################
 2 ###################.##########.######.####d#############################
 3 #S................L.##########L######.L.......====....L................G
 4 ###################.##########.#########################################
 5 ###################............#########################################
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Rootlamp Ring (start) | **swaying boughs** | Three boughs sway wall-shade across the bridge, 12 s rhythm | Watch from the lamp; cross each bough as it swings away |
| R2 The Elder Wall (East Bough Lantern; Noon Bough Lantern mid-room) | sun swing + lamp wait | The trunk shades the west span all morning and the east span all afternoon | Go up the east side, wait at the Noon lantern, cross at noon (f 0.47–0.55) |
| R3 Root-bell (Root-bell Lamp) | **lever** | The Heartwood bridge is up | Ring the root-bell in the dappled alcove first |
| R4 Heartwood (Heartwood Lamp) | combine | The afternoon shadow closes the middle span from f 0.62 while two boughs sway | Go early and in rhythm |
*Sun-mote:* top of Tree D's climb.

### L3 Gloamcap Hollow (D2)
*Story:* at dusk the dark pools and rises like water. The night itself is kind: the moonpetals glow. The hunger is only in the
dark. *Props:* Tree_Gloom, Mushroom, Mushroom_Shelf, Stepping_Stones as tide-stones, Flowers_B with an emissive variant as
moonpetals, Rock_B, Lamp_Shrine wards.
```
   0         1         2         3         4         5         6         7
 2 ##....WW..........########################################################
 3 #S....WW...WW.....L.................LrrmrrmrrmrrmrrmrrmrLrrmrrrmrrrmrrrmrG
 4 ##.........WW.....########################################################
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Threshold Meadow (start, f 0.58) | reinforce: walls + clouds | Staggered hedges and a cloud train | Weave around the hedges between clouds |
| R2 Tide Flats (Tide Stone Lamp) | **tide of dark** | The dark breathes in and out over the flats every 20 s | Stand on the tide-stones; cross each flat on the ebb |
| R3 The Gloam (Gloam Ward) | **moonpetals** | The cap-roofed Gloam is deadly by day | Wait for dusk at the ward; go petal to petal at night |
| R4 Moonpool (Moonpool Lamp) | combine | The tide runs higher at night; petals sit on the stones | Stone to stone on the ebb, by moonlight |
*Sun-mote:* a petal off the main line in the Gloam.

### L4 Prism Hollow
*Story:* underground, light has to be carried and aimed. The dark can only get in the way. *Props:* Crystal_Cluster_A/B/C,
Prism_Base + Prism_Head, Anchor_Base + Anchor_Crystal (the sun-eye), Column/Column_Broken (crown supports), Arch
(doors), Wall_Block.
```
   0         1         2         3         4         5         6
 0 ######################.....########################################
 2 ####################.........#######rrrrrrrrrrrrrEr################
 5 #SrrprrprrprrprrL................L.a.#############.L..brrrrrH.....G
 8 ####################.........#######rrrrrrrDrrrrrrr################
10 ######################.....########################################
```
(Rows 1, 3–4, 6–7 and 9 are in `runs/layouts.md`; the hall is a circle of radius 5.6 cells.)
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Crystal Mouth (start) | **crystal pools**; **rest beat** | none (a deliberate rest) | Hop pool to pool |
| R2 Orrery Hall (Orrery Lamp) | **orrery ribs** | Two black ribs sweep wall sectors across the hall, 1 turn per 30 s | Walk in right behind a rib |
| R3 One Sunbeam, Two Doors (Beam Lamp) | **beam/prism** | While the sun-eye is lit (f 0.42–0.66), one beam: the Long Way (lit, door E) or the east lock (door D, dark Short Way) | Pick the Long Way, or set the lock and run the short shaft |
| R4 Heart Prism (Heart Lamp) | combine | Door H opens only while the eye is lit and no rib crosses the beam | Set the heart prism; go in the gap between ribs |
*Sun-mote:* a crystal pool in the hall's south bay.

### L5 Temple of the Sundial
*Story:* the keepers of the hours built a temple to the good sun. Here the Counter-Sun first shows its face: the eclipse.
*Props:* Sundial + Gnomon (the court), Column + Arch (louvre gallery), Obelisk (hour-gates), Altar (Sun Altar), Rubble,
Wall_Block, Banner.
```
   0         1         2         3         4         5         6         7         8
 1 #########################################################...............################
 2 #########################################################.WWWWWWWWWWWWW.################
 3 #S..............L.................L...U.....V..L..X.....L...............L.Y............G
 4 #########################################################.WWWWWWWWWWWWW.################
 5 #########################################################...............################
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Dawn Porch (start) | reinforce: lamp wait | The colonnade is in dawn shadow until f 0.28 | Wait at the porch lamp |
| R2 Louvre Gallery (Louvre Lamp) | **louvre wave** | Louvres open span by span, one every 2.9 s, each open 7 s of 16 | Walk with the wave |
| R3 Court of Hours (Noon Shrine; **Hour-stone Lamp** mid-room) | **hour-gates** | Three gates with overlapping windows | Through W and N, wait at the Hour-stone Lamp, then E |
| R4 Eclipse Court (Eclipse Ward) | **eclipse** | At f 0.58–0.63 the walls swell one cell and close the lanes | Wait out the eclipse at the ward, then cross |
| R5 Sun Altar (Altar Steps Lamp) | combine | The evening gate (f 0.70–0.86) opens onto a faster louvre wave | Time the gate, then walk with the wave |
*Sun-mote:* on the gnomon's shadow tip in the Court of Hours.

### L6 The Hourpipe Gallery (D1)
*Story:* the two suns pull against each other. Each brazier Foto lights wins ground back for good. *Props:* Wall_Block +
Arch pipe gallery, Crystal_Cluster_B amber pools, Altar dressed as sun-braziers (new flame VFX), Barrel/Crate clutter.
```
   0         1         2         3         4         5         6         7
 1 #####################..a.......c......####################################
 3 #SrrrrrrrrrrrrrrrrrrL.................LrrrrrrrrrrrrrrrrrrrLrrrrr........rG
 5 #####################......b..........####################################
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Gallery Mouth (start) | **marching pools** | Pools pour one after another (f 0.20 / 0.26 / 0.32) | March with the light |
| R2 Terrace of the Two Suns (Terrace Lamp) | **tug-of-war front + braziers** | The front holds the far terrace and surges every 24 s | Light braziers a, b, c in order on the ebb; each one shoves the front back |
| R3 Pools and Front (Pipe-Front Lamp) | combine | Pools march east while the front lunges in from behind | Leave with the first pool, not before |
| R4 Amber Heart (Amber Steps Lamp) | combine | Last pool, then a louvre wave, with the front still breathing | Pool, then wave |
*Sun-mote:* behind brazier b, inside the front's reach.

### L7 The Drifting Isles
*Story:* in the open sky the Counter-Sun tries to copy what light makes. Its black clouds mirror the white ones, but only as
holes. *Props:* Island_A/B (+LOD1), Bridge_Plank/Post/Rope, Anchor_Base + Anchor_Crystal, Lamp_Shrine (Skyhearth). Keep the
v6.3 Rock_A collider radius **1.15** so the Island B bridge mouth stays clear (Coder FYI). The Fin Lee bridge mouth uses that
island.
```
   0         1         2         3         4         5         6         7
 2 #######.###################################.##########.....................
 3 #S......=====.....L...112233........L.......++++++....L####.####.###.####G
 5 ######################################################....................
```
(Mirror Storm map, as tuned: one ledge in row 5 with lee pockets at x 59, 64 and 68; row 1 is open sky.)
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Skyhearth (start) | **light-bridge** | The bridge lives while its anchor is sunlit; a cloud crosses the anchor | Cross right after the cloud clears the anchor |
| R2 Drift (Drift Lamp) | **drifting islets** | Three islets bob into the gap in a 12 s wave | Step on as each islet arrives |
| R3 Fin Lee (**Fin Lee Lamp**) | reinforce: bridge + clouds | The long bridge's anchor sits under a cloud train | Wait at the Fin Lee Lamp for the gap |
| R4 Mirror Storm (Storm Lamp) | **black-twin cloud** | The white cloud sails over the sky; its black twin crawls west along the only ledge as a wall | Read the white; duck into a cliff pocket while the black passes |
*Sun-mote:* on the far islet at the top of its bob.

### L8 The Rimeglass Crevasse (D3, finale)
*Story:* the Counter-Sun's gaze. Foto lights the braziers, outlasts the last eclipse and relights the Rime Lantern. The dark
goes back to being only absence. *Props:* Crystal_Cluster_C as ice pillars, Rock_C, Prism_Base/Head, Anchor_Base/Crystal,
Obelisk, Lamp_Shrine as the Rime Lantern, braziers as in L6.
```
   0         1         2         3         4         5         6         7
 2 ##..............#...##########################################################
 3 ##..................#####################...b.......d.......#................#
 4 ##..#....#....#...#.#####################...................#.WWWWWWWWWWWWWW.#
 5 #S..................L..a....======......L...................L................G
 6 ##..................#####################...................#.WWWWWWWWWWWWWW.#
 7 ##.....#....#.......#####################.......c...........#................#
 8 ##..................##########################################################
```
| Room (lamp) | Teaches / uses | The catch | Intended solution |
|---|---|---|---|
| R1 Mirror Shelf (start) | **the gaze** | The gaze sweeps the shelf back and forth (18 s cycle) as a wall wedge | Move pillar to pillar in each pillar's lee, between sweeps |
| R2 Beam and Bridge (Mid-Shelf Lamp) | combine: beam + bridge + gaze | The bridge lives only if the prism feeds its anchor while the eye is lit (f 0.30–0.55) | Turn the prism first; cross in the window, between sweeps |
| R3 Tug at the Rim (Rim Lamp) | combine: front + braziers + gaze | The front holds the rim while the gaze sweeps | Light b, c, d on the ebbs, using the pillars |
| R4 Rime Lantern (Lantern Steps Lamp) | finale | The pulsing front has a catch at any arrival; the last eclipse (f 0.53–0.57) still swells the lanes and surges the front | Reach the Lantern before the peak, or wait it out at the steps |
*Sun-mote:* in the lee of the last pillar, closest to the gaze's pivot.

## 6. Story order (rubric F15)

1 → 2: walls first, then walls that move. 2 → 3: wind-driven motion, then rhythm you stand through (tide). 3 → 4: night
helps, then light you carry. 4 → 5: aiming light, then timing it (hours), and the first eclipse. 5 → 6: the Counter-Sun is
seen, so now it pushes, and Foto pushes back. 6 → 7: after brute force, imitation (the black twin). 7 → 8: everything at once,
under the gaze. Each level teaches exactly what the next level reuses (see the "Reused in" column in §4).

## 7. Playtester v6.3 fixes

All five fixes are in the Coder list (C-P1 to C-P5).

| # | Problem (REPORT_v6.3) | Root cause | Fix |
|---|---|---|---|
| P1 | The Canopy is darker on Mobile/Low | `sunExposure` uses 6 samples on high but 2 (`SAMPLES_FAST`) on mobile/low, so the **rules** differ by preset | Game rules use the same 6-sample exposure on every preset. Visual quality can differ, but rules can't. If cost matters, compute it at 10 Hz and interpolate. **Prototype run in-game** (scratch copy of b8fa6db, L2, mobile): the margin-25 plan becomes identical to high (waits A>B@f0.40 and Cc2@f0.555; minM 41; sun-skip held 39 s), compared with v6.3 mobile (waits A>B@f0.42 and **Co2@f0.533**; minM 37; held 36.25 s). The edge wait node disappears. |
| P2 | The route drifts off an edge | the mobile plan waits at Co2, a node on the bough's lip | Wait nodes ≥ 1.5 m inside any walkable edge; a 0.3 m lip collider on Canopy bough edges. In v7 every intended wait is at a lamp. |
| P3 | The Canopy floor kills in 1.4 s | `floorGloomT >= 1.5 → die('fell')` | Replace the instant fall with a gloom floor: open-shade drain ×2 (28/s), so death comes from the meter, never a timer. Root ladders back up within 8 m. That's ≥ 3.5 s from a full meter, and the time-based warning (P5) fires first. |
| P4 | Sun-skip stops after 0.5–2.7 s (Isles, Temple) | non-lamp skip ends as soon as the spot leaves sun | (a) Skipping at a lamp continues through shade (already true for lamp wait). (b) Every level starts at a lamp and every room has one, including the Temple's **Hour-stone Lamp** and the Isles' **Fin Lee Lamp**. (c) Non-lamp skip is only offered if a forward scan (1 s steps to the next window) shows the spot stays sunlit. Otherwise the prompt points to the nearest lamp. In-game baseline: the skip held **0 s** at the Temple start and **1.75 s** at the Isles start, matching the report. |
| P5 | (new with walls) the warning comes too late | warning at meter < 40 | Warn by time to dark at the current drain (≥ 4 s, or immediately on entering a wall). |

## 8. Results and rubric scorecard

### 8.1 Harness results per level and preset
Presets: **high** (5.6 m/s, sprint 9, penumbra counts as dapple). **low** (same speeds; moving shadows padded by one cell;
penumbra counts as shade). **mobile** (like low, plus 85 % speed: 4.76 m/s, sprint 7.65; a conservative proxy for the
2-sample exposure plus touch imprecision). The audit runs from every lamp, in every switch state, at 8 start times, with a
2-cycle horizon. "Rush" means leaving at once with no waiting, walking or sprinting. "minM" is the lowest light on the plan.

| Level | Preset | careful plan (margin-25): time / minM | fastest plan (default): time / minM | rush / sprint-rush | audit runs / soft-locks |
|---|---|---|---|---|---|
| L1 First Light | high | 100.1 s / **35** | 99.1 s / 13 | fails / fails | 40 / **0** |
| L1 First Light | low | 100.1 s / **35** | 99.1 s / 13 | fails / fails | 40 / **0** |
| L1 First Light | mobile | 135.7 s / **35** | 104 s / 9 | fails / fails | 40 / **0** |
| L2 The Elder Canopy | high | 88.6 s / **46** | 87.6 s / 11 | fails / fails | 80 / **0** |
| L2 The Elder Canopy | low | 88.6 s / **39** | 87.6 s / 11 | fails / fails | 80 / **0** |
| L2 The Elder Canopy | mobile | 94.2 s / **37** | 94.2 s / 22 | fails / fails | 80 / **0** |
| L3 Gloamcap Hollow | high | 88.3 s / **33** | 88.3 s / 6 | fails / fails | 32 / **0** |
| L3 Gloamcap Hollow | low | 88.3 s / **33** | 88.3 s / 6 | fails / fails | 32 / **0** |
| L3 Gloamcap Hollow | mobile | 95.2 s / **32** | 92.2 s / 10 | fails / fails | 32 / **0** |
| L4 Prism Hollow | high | 68.3 s / **36** | 66.3 s / 10 | fails / fails | 128 / **0** |
| L4 Prism Hollow | low | 68.3 s / **36** | 66.3 s / 10 | fails / fails | 128 / **0** |
| L4 Prism Hollow | mobile | 75 s / **33** | 74.7 s / 12 | fails / fails | 128 / **0** |
| L5 Temple of the Sundial | high | 102.9 s / **35** | 101.9 s / 10 | fails / fails | 48 / **0** |
| L5 Temple of the Sundial | low | 102.9 s / **35** | 101.9 s / 10 | fails / fails | 48 / **0** |
| L5 Temple of the Sundial | mobile | 104 s / **33** | 104 s / 4 | fails / fails | 48 / **0** |
| L6 The Hourpipe Gallery | high | 92.1 s / **31** | 89.2 s / 14 | fails / fails | 256 / **0** |
| L6 The Hourpipe Gallery | low | 92.1 s / **31** | 89.2 s / 14 | fails / fails | 256 / **0** |
| L6 The Hourpipe Gallery | mobile | 94.5 s / **34** | 94.4 s / 7 | fails / fails | 256 / **0** |
| L7 The Drifting Isles | high | 77.7 s / **37** | 77.6 s / 11 | fails / fails | 32 / **0** |
| L7 The Drifting Isles | low | 85.3 s / **34** | 80.6 s / 16 | fails / fails | 32 / **0** |
| L7 The Drifting Isles | mobile | 104.3 s / **39** | 102.3 s / 29 | fails / fails | 32 / **0** |
| L8 The Rimeglass Crevasse | high | 90.8 s / **31** | 89.5 s / 22 | fails / fails | 640 / **0** |
| L8 The Rimeglass Crevasse | low | 90.8 s / **35** | 89.8 s / 14 | fails / fails | 640 / **0** |
| L8 The Rimeglass Crevasse | mobile | 99.4 s / **32** | 92.5 s / 8 | fails / fails | 640 / **0** |


Per-room detail (solo solve from each room's lamp, blind-go %, what makes the catch bite) is in `runs/scorecard.md`.

### 8.2 Rubric scorecard (F1–F15 from `../research/fun-level-design.md`)
✔ = passes. **A** = automatic harness check. **D** = design review. **P** = needs the built level and a playtest.

✔ = passes, ✘ = fails, ◐ = partial or needs the built level. Times exclude skippable waits (at a lamp, or in full sun with the v7 sun-skip rule), because fast-forward runs time at 12×. F7 uses the longest active stretch between two lamps.

#### L1 First Light
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ one idea per room (wait, walls, cloud, climb, combine) |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 20.2 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: ward-wait 9×, umbral-walls 4×, clouds 5×, climb 0× |
| F4 the catch bites (A) | ✔ high/low/mobile: Dawn Shrine: 50%/50%/50%; Hedge of Dusk: route/route/route; Cloud Meadow: 53%/63%/75%; Sun-Ledge: route/route/83%; First Bloom: route/route/63% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 35 / 35 / 35 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 20.2 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ cloud 3 m/s; walls static |
| F9 walls read as walls (P) | ◐ hedges = wall material on Bush props (Art A1), needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ straight 78-cell valley; each lamp sees the next |
| F11 rest beats (D) | ✔ R1 and R3 are calm; peak only in R5 |
| F12 no soft-locks (A) | ✔ 40 / 40 / 40 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 35; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: Hedge room north edge |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F2/F3 (teach each piece alone, then R5 combines walls + clouds, the 4-beat rhythm); F7 (a lamp every room replaces the Vale's long walk); F5 (the Spine dawn shadow means even the first dash fails).

#### L2 The Elder Canopy
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ yes; Heartwood combines 2 systems (sway + swing) |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 25.2 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: sway 2×, sun-swing 1×, lever 0× |
| F4 the catch bites (A) | ✔ high/low/mobile: Rootlamp Ring: 35%/35%/35%; The Elder Wall: 73%/73%/53%; Root-bell: gate/gate/gate; Heartwood: 63%/63%/75% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 46 / 39 / 37 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 17.4 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ boughs 5.2-7 m/s peak are crossing hazards on a 9-12 s beat with a creak telegraph |
| F9 walls read as walls (P) | ◐ bough shadows in wall material, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ risk: canopy occludes; Art keeps lamp sightlines clear |
| F11 rest beats (D) | ✔ R3 Root-bell is a calm lever beat |
| F12 no soft-locks (A) | ✔ 80 / 80 / 80 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 37; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: Tree D climb top |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F13 (fixes the v6.3 phone unfairness at the root: same exposure rules everywhere); F4 (boughs tuned until a blind dash dies 35% of the time); F7 (lamp per room replaces the 1.5 s floor death).

#### L3 Gloamcap Hollow
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ yes |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 23.2 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: tide 1×, night-petals 1× |
| F4 the catch bites (A) | ✔ high/low/mobile: Threshold Meadow: route/route/route; Tide Flats: 83%/83%/90%; The Gloam: route/route/route; Moonpool: 100%/100%/100% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 33 / 33 / 32 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 26.3 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ tide 20 s breath with ripple + hum; cloud 2.5 m/s |
| F9 walls read as walls (P) | ◐ tide in wall material; tide-stones rimmed, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ flats in one view |
| F11 rest beats (D) | ✔ night wait at the Gloam Ward is the rest |
| F12 no soft-locks (A) | ✔ 32 / 32 / 32 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 32; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: off-line petal in the Gloam |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F11 and kishotenketsu (night arrives as the twist: what killed by day saves by night); F8 (tide shows its breath before Foto commits).

#### L4 Prism Hollow
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ yes; Two Doors is a choice, not two systems |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 21.8 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: crystal-pools 1×, rotor 1×, beam 2× |
| F4 the catch bites (A) | ✔ high/low/mobile: Orrery Hall: route/route/40%; One Sunbeam, Two Doors: 35%/35%/gate; Heart Prism: 38%/38%/40% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 36 / 36 / 33 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 21.8 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ ribs 4.7 m/s at the rim, 30 s turn, visible crown |
| F9 walls read as walls (P) | ◐ rib sectors in wall material, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ round hall, hub visible |
| F11 rest beats (D) | ✔ R1 Crystal Mouth is the deliberate rest beat |
| F12 no soft-locks (A) | ✔ 128 / 128 / 128 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 33; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: south-bay pool |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F11 (a rest room after Gloamcap's night); the "aha" principle (one beam, two doors: the player chooses and sees the consequence); F4 via route catch.

#### L5 Temple of the Sundial
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ yes |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 20.2 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: shutters 2×, hour-gates 1×, eclipse 1× |
| F4 the catch bites (A) | ✔ high/low/mobile: Dawn Porch: route/route/route; Louvre Gallery: 60%/60%/70%; Court of Hours: 90%/90%/85%; Eclipse Court: 30%/30%/route; Sun Altar: 70%/70%/75% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 35 / 35 / 33 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 15.1 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ louvre rattle 1 s ahead; eclipse disc 3 s ahead |
| F9 walls read as walls (P) | ◐ swell visibly "inhales", needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ temple axis is straight |
| F11 rest beats (D) | ✔ Dawn Porch reinforce beat |
| F12 no soft-locks (A) | ✔ 48 / 48 / 48 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 33; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: gnomon shadow tip |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F15 (the Counter-Sun shows itself here, mid-journey); F2 (eclipse taught alone in its own court, with a ward to watch from); F12 (the long audit worst case of 349 s is driven by waiting for the evening gate, never a dead end).

#### L6 The Hourpipe Gallery
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ R2 teaches front + braziers as one idea (the tug) |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 27 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: marching-pools 2×, tug-front 4×, braziers 1× |
| F4 the catch bites (A) | ✔ high/low/mobile: Gallery Mouth: 48%/48%/53%; Terrace of the Two Suns: route/route/route; Pools and Front: 93%/93%/100%; Amber Heart: 53%/53%/63% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 31 / 31 / 34 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 27 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ front 2.1-3.1 m/s, slower than walking on a phone |
| F9 walls read as walls (P) | ◐ front edge boils, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ terrace in one view |
| F11 rest beats (D) | ✔ Gallery Mouth march is calm |
| F12 no soft-locks (A) | ✔ 256 / 256 / 256 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 34; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: behind brazier b |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* risk/reward (braziers sit in the front's reach, so each light is a decision); F8 (fronts never outrun Foto); Paul's "evil sun vs good sun" direction made literal.

#### L7 The Drifting Isles
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ yes |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 21 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ◐ combine room: yes; reuse later: light-bridge 2×, drift-isles 0×, mirror-cloud 0× |
| F4 the catch bites (A) | ✔ high/low/mobile: Skyhearth: 50%/53%/50%; Drift: 68%/88%/85%; Fin Lee: 58%/68%/73%; Mirror Storm: 60%/75%/85% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 37 / 34 / 39 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 21 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ cloud 2-3 m/s; islets 12 s rumble |
| F9 walls read as walls (P) | ◐ black twin smoke-trailed, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ open sky, long views |
| F11 rest beats (D) | ✔ Fin Lee lamp wait |
| F12 no soft-locks (A) | ✔ 32 / 32 / 32 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 39; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: far islet top |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* kishotenketsu twist (the white cloud you learned becomes the tell for its black twin); F13 (Fin Lee Lamp fixes the v6.3 sun-skip failure).

#### L8 The Rimeglass Crevasse
| Check | Result |
|---|---|
| F1 one catch per room (D) | ✔ combine rooms use up to 3 systems (finale only) |
| F2 teach alone, ≤ 30 s (A) | ✔ longest teach room 16 s active (skippable waits excluded) across presets |
| F3 reinforce, then twist (A) | ✔ combine room: yes; reuse later: gaze 2× |
| F4 the catch bites (A) | ✔ high/low/mobile: Mirror Shelf: 30%/35%/48%; Beam and Bridge: 40%/40%/35%; Tug at the Rim: 68%/88%/85%; Rime Lantern: 73%/60%/60% |
| F5 rushing fails (A) | ✔ rush and sprint-rush have no plan on all presets |
| F6 margins ≥ 25 (A) | ✔ careful-plan minM 31 / 35 / 32 |
| F7 fast fair failure (A + Coder) | ✔ longest lamp-to-lamp stretch 20.7 s active; time-based warning is C-P5 |
| F8 warn before danger (A + Art/Sound) | ✔ gaze 9.8-11.4 deg/s constant with glare-line telegraph; R4 front 3.6 m/s, still under a walking Foto on mobile |
| F9 walls read as walls (P) | ◐ gaze wedge in wall material, needs the greyscale phone test |
| F10 little world in view (D/P) | ◐ risk: wide shelf; pillars must not block the next lamp |
| F11 rest beats (D) | ✔ R2 bridge timing is gentler than R3 |
| F12 no soft-locks (A) | ✔ 640 / 640 / 640 audit runs, 0 soft-locks |
| F13 touch-fair (A + Coder) | ✔ mobile preset (85% speed, padded shadows) solves with minM 32; same rules on every preset is C-P1 |
| F14 optional risk (D) | ✔ sun-mote: last pillar lee |
| F15 story order (D) | ✔ see §6 |

*Principles that drove this level:* F3 (the finale reuses beam, bridge, front, braziers and eclipse); F6 (margins of 31-35 on every preset despite the finale); the story ends with light winning.



**Scorecard summary.** Every automatic check passes on every level and preset except F3. The design-review checks pass,
and F9 and F10 need the built levels. **F3 is partial on L1–L7.** Several mechanics are reused only once (sun-swing, tide,
moonpetals, crystal pools, ribs, hour-gates, eclipse, braziers), and four never come back: the climb, the lever, the
drifting islets and the black twin. Proposed fixes for v7.1 (not yet simulated):
- the climb returns at Tree D in Heartwood (L2) and as an ice step in Rimeglass (L8);
- a lever (pipe valve) in the Hourpipe (L6);
- drifting islets and a black twin on the approach to the Rime Lantern (L8 R4);
- the tide under the Hourpipe pools (L6 R3);
- ribs over the Amber Heart (L6 R4).

### 8.3 Baseline: v6.3 in-game, for comparison (in-game solver and audit, b8fa6db)
| Level (v6.3) | high: default s / minM / m25 minM | low | mobile | audit soft-locks (all) | start to nearest lamp |
|---|---|---|---|---|---|
| First Light | 83 / 21 / 43 | 83 / 10 / 31 | 83 / 10 / 31 | 0 | 37.6 m |
| Elder Canopy | 78.3 / 34 / 41 | 78.9 / 32 / 37 (waits at **Co2**) | same as low | 0 | 6.2 m |
| Prism Hollow | 59.6 / **3** / 26 | 59.1 / 9 / 36 | same as low | 0 | 7 m |
| Temple | 80.7 / 70 / 70 | 80.7 / 66 / 66 | same as low | 0 | 37.9 m |
| Drifting Isles | 66.1 / 77 / 77 | 65.7 / 76 / 76 | same as low | 0 | 6.3 m |
Rush and rush-sprint fail on every v6.3 level and preset. Audits: 8 start times per lamp and switch state, except the high
preset for the Temple and Isles (2 start times). The high-preset Prism Hollow audit hung twice in the headless browser and
did not finish; its solver runs did. Logs: `runs/baseline63-*.log`.

## 8.4 First runs on the real v7 engine (v7-engine @ 03f6f5d)

Coder's v7 engine landed at 9:21 AM. I authored two draft levels against its schema (`engine-port/levels-v7-port.js`). A
generic converter turns a harness map into floor slabs, maze walls (`def.walls` rects from the `W` bands), roofs, lamps, a
`startLamp` and a nav graph (one node per cell). On top of that come hand-placed cloud movers, a "Spine" ridge and the two
suns. They ran on a **local lab copy** of the branch: the branch is untouched, and the levels are added to the URL-only
sandbox list. The **game's own `solveLevel`** and the same audit as §8.3 ran on them (`v7port-run.mjs`).

| Real-engine run | Preset | careful (margin-25) s / minM | default s / minM | rush / sprint-rush | naive | audit (6 lamps × 4 times) |
|---|---|---|---|---|---|---|
| v7 First Light, drainMul 1.0 | high | 84.9 / 28 | 82.9 / 6 | fails / **PASSES** | **reaches goal** | 24 runs, 0 soft-locks |
| v7 First Light, **drainMul 1.5** | high | 118.9 / **30** | 117.1 / 7 | fails / fails | dies at the Spine | 24 runs, **0** |
| v7 First Light, **drainMul 1.5** | mobile | 120.3 / **27** | 118.9 / 9 | fails / fails | dies at the Spine | 24 runs, **0** |
| v7 First Light, **drainMul 1.5** | low | 120.3 / **27** | 118.9 / 9 | fails / fails | dies at the Spine | 24 runs, **0** |
| v7 First Light, drainMul 1.75 | high | no plan | no plan | — | — | 20 of 24 soft-locked |
| Two-suns terrace, evil 22, drainMul 1.0 | high | 20 / 100 | 20 / 100 | passes / passes | reaches goal | 16, 0 |
| Two-suns terrace, evil 40, drainMul 1.5 | high | 20 / 70 | 20 / 70 | passes / passes | reaches goal | 16, 0 |
| Two-suns terrace, evil 62, drainMul 1.5 | high | **192.9** / 31 (waits for the evil sun to set) | 46.3 / 8 | fails / passes | reaches goal | 16, 0 |

What this shows:
- **drainMul 1.5 is the sweet spot for First Light.** The intended plan works on all three presets: wait at the Dawn Shrine
  until f ≈ 0.25, cross, then wait at the Ledge Lamp for the evening sun into the tunnel (f ≈ 0.71). Rushing fails, and so does
  the naive walk. At 1.0, sprinting straight through works and the naive walk reaches the goal (no catch). At 1.75 it's
  unsolvable.
- **Differences from the harness.** The real sun put the end of the Spine's dawn shadow at about f 0.27–0.30 with a 3 m ridge
  (8 m held it until noon). The tunnel replacing the Sun-Ledge climb is lit by the low western sun only after f ≈ 0.72
  (harness: 0.58–0.85). The real level is slower than the harness (119 s vs 103 s careful plan), mainly from the later tunnel
  window.
- **Evil-sun rate:** in full good sun Foto gains +30. So an evil rate of 22 is harmless, 40 gives a gentle burn, and 62 gives
  −32/s in double sun (the terrace's careful plan then waits ~150 s for the evil sun to set). In good-sun shade the evil drain
  stacks on the open-shade drain (21 + 40 = 61/s), which already behaves like the harness's umbral walls. The terrace test map
  is too short to have a catch at evil 40 (lamps every 11 cells); it was a rate probe, not a finished room.
- **Levels 2–8 on the real engine:** later ported; see §8.5. The engine still has no per-zone "umbral wall" drain, so walls
  currently block Foto and cast ordinary shade. See the Coder Q&A in `worklists/v7-coder.md` for what is needed.

### 8.5 Levels 2-8 on the real v7 engine

The game's solver tested Levels 2–8 on a local lab v7 engine (drainMul 1.5) across high, mobile, and low presets. All
audits found zero soft-locks, with the longest lamp-to-lamp stretch at 11–20 s.

Careful plans cleared every level: L2 87 s (44% min light), L3 62 s (36%; 31% mobile/low), L4 72 s (39%), L5 96 s
(49%), L6 92 s (40%), L7 73 s (36%), and L8 81 s (35% high; 33% mobile/low). Rushing fails everywhere. Sprint-rushing
and naive walking fail everywhere except L2, surviving the morning shade bands.

One key caveat explains that softer catch. The engine lacks the 50/s "umbral wall" drain, so moving walls, tides, and
fronts use ordinary shade (21–24/s). The eclipse is stubbed as a dimming veil with no warning cue. Brazier fronts use
one band per brazier (exact if lit in order). Light-bridges toggle in level code. The Counter-Sun's gaze is a low
western evil sun (rate 45) sweeping with a gap, with rime walls and ice pillars as cover. Art rules hold: a petal's 3 m
safe radius beats the tide, and lamp rings cut overlapping wall bands.

The per-preset table is in `runs/port2/RESULTS.md`. Logs: `runs/port2/v7-l2-*.log` through `v7-l8-*.log`.

## 9. Honesty notes and open risks

- **Simulated, not built.** The v7 numbers come from a 2D grid model. It doesn't model colliders below the cell size (the
  1.45 m and 1.15 m Rock_A radii), camera angles, the 3D exposure raycasts or jump arcs. The real test is the in-game solver
  and audit after Coder builds the levels, on all three presets.
- **The mobile preset is a proxy** (85 % speed, padded shadows), not a phone. P1 makes the rules match, which should make it
  pessimistic.
- **Moving walls drain 50/s.** Boughs (5.2–7 m/s peak), ribs (4.7 m/s at the rim) and the gaze are faster than walking.
  They are crossing hazards with a visible beat, never chasers. If playtests find them harsh, the first knob is moving-wall
  drain 50 → 35.
- **Some catches bite by route, not by timing.** Several rooms have a low blind-go % but the obvious route dies or meets a
  shut gate (for example L4 Orrery Hall on high, and L4 Two Doors on mobile, where the obvious Short Way door is shut). The
  scorecard shows which.
- **Tuning done during verification:** L5's first hour-gate now closes at f 0.48 instead of 0.43. At 85 % speed the mobile
  proxy missed it by about a second, and the careful plan then had to wait a whole day (298 s). Now it takes 104 s. L8's Tug
  at the Rim gained a mid-room **Brazier Ring Lamp**, because the mobile lamp-to-lamp stretch was 45 s; it's now 12 s, and the
  catch still bites (blind-go dies 68–88 %). L7's Mirror Storm became a single ledge with cliff pockets, because the old
  north lane let a blind run walk past the black twin. L8's Rime Lantern front was retuned from base −2 / amp 5 / period 22
  to base 0 / amp 8 / period 28 (eclipsePush stays 6), because a slower mobile plan arrived after the eclipse and then rush,
  sprint and a naive walk all survived. The catch now bites on every preset (blind-go 73% / 60% / 60%); careful plans stay
  fair (min light 31 / 35 / 32, lamp-to-goal under 35 s, peak 3.6 m/s).
- **The L1 teaching cloud** loops every 110 s, beyond the 30 s rhythm guideline. It's a single slow cloud, deliberately easy to
  read, and the Meadow Stone lamp's fast-forward covers the wait.
- **Eclipse + wall swell** is new rendering work (a post effect plus a wall-mesh offset) and must hold 60 fps on phones.
- **Scope:** eight levels, three of them new (Gloamcap, Hourpipe, Rimeglass), plus a moving-shade framework. The Coder list
  phases this so each phase can be previewed on its own.

## 10. Files

- `v7/proposal.md` (this file); `v7/runs/scorecard.md` (full per-room tables); `v7/runs/layouts.md` (all maps);
  `v7/runs/*.log` (harness and in-game baseline logs); `v7/runs/speeds.txt`.
- `v7/sim/` the harness: `engine.mjs`, `levels-v7.mjs`, `run-all.mjs`, `scorecard.mjs`, `layouts.mjs`, `dbg.mjs`.
  Run `node run-all.mjs 1,2,3,4,5,6,7,8 high,low,mobile 8`.
- `v7/ingame/baseline63.mjs` (the in-game runner for §7 and §8.3), `v7/ingame/v7port-run.mjs` and `v7port-probe.mjs` (real-engine runs and light maps, §8.4–8.5).
- `v7/engine-port/levels-v7-port.js` (draft levels in the v7-engine schema), `v7/runs/port-*.log`.
- `worklists/v7-coder.md`, `worklists/v7-art.md`, `worklists/v7-sound.md`.
- `research/fun-level-design.md` (sources and rubric), `research/neon-rubric-*.{md,txt}`, `v7/neon/` (mechanics brainstorm).
