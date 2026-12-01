# Art work list: Lumen Art Bot (design/levels, approved story: the Counter-Sun)

Source: `design/levels/maze-proposals-v1.md` (sections 2–4 and 7). "EXISTS" means the asset is listed in
`lumen-assets/ASSET_TABLE.md`.
Priority: **P1** is needed to ship the three mazes, **P2** is needed for the story to read, **P3** is polish.

## Binding fairness rules (these apply to every item below)
1. **Warn before danger.** Every hazard has a readable warning first:
   - shade-creep 2.5 s ahead
   - bridge and gate flicker about 2.3–3 s ahead
   - sundial event countdowns, with E-waiting stopping by itself
   - pre-glow before a light source turns on

   Nothing hurts Foto without one of these.
2. **Fast, fair failure.** Respawn at the last lamp in about 1.1 s, with switches and the clock kept. Every maze has a lamp
   at its start and one at its midpoint.
3. **Teach alone before combining.** Hourpipe and Gloamcap each add one new light source and nothing else. Rimeglass only
   combines mechanics that Prism Hollow and Drifting Isles already taught.
4. **One clear catch per puzzle:**
   - Hourpipe: *march with the light.*
   - Gloamcap: *even at night, the light is still the sun's.*
   - Rimeglass: *aim the sun-eye now; when it wakes you'll be on the other side.*
5. **False light is always readable as false**, before it can matter.
   - Violet-black is never safe. Warm gold or white is always safe.
   - Shadow-lamps, mock-petals, counter-pipes and black twins are decor only. No E prompt, no checkpoint, no light, and
     never on the critical path under time pressure.
   - The predator look (stalking creep, feeding threads, breathing, eyes) only **confirms** what the light meter already
     says. It never changes where shade is or how fast it drains.

*Story frame (approved by Paul at 11:57 PM ET): the Counter-Sun. Darkness used to be only the absence of light. Now a
black Counter-Sun stands opposite the sun, claiming to be its equal, and under it the dark has become a hungry predator
that feeds on life. That feeding is the drain. Foto relights the sun-hearts of the Sun-Road, the Counter-Sun shrinks with
each one, and the dark falls back into plain, harmless absence. The full doc is `design/levels/maze-proposals-v1.md`,
section 7.*


## Journey and story items (all levels)

| # | Item | What it is | Where it's used | Mood and readability | Status | Priority |
|---|---|---|---|---|---|---|
| A1 | **Counter-Sun** skybox disc | A black disc with a thin violet rim and a faint inward-pulling corona. It casts no light or shadow | Every maze's sky, opposite the real sun's arc. It shrinks as hearts are relit (one size per solved count, 0–9) | Wrong and still. A sun that *drinks* light. It must never be mistaken for the real sun: no bloom and no warm tones | NEW | P2 |
| A2 | **Shadow-lamp** | A mock ward: black iron, a violet-black flame burning *downward*, an inverted sun-glyph on the base, and **no warm ground ring** | Beside dead shrines in the Vale (on posts) and near each maze's black-twin goal. Never on the critical path | It must read as false at a glance: shape (downward flame), colour (violet-black) and the missing ring. Compare it with `Lamp_Shrine`'s warm gold and ring | NEW (built from the `Lamp_Post` / `Lamp_Shrine` silhouettes) | P2 |
| A3 | **Sun-glyph waystone**, upright and inverted | A carved sun-and-flower disc. Upright (gold-veined) where the order holds; inverted, rays inward and violet-veined, where the dark has claimed | At every maze entrance, plus wall reliefs. It flips upright when the heart is relit | Upright = safe/true, inverted = claimed. Two clearly different states | NEW | P2 |
| A4 | **Drained husks** | Grey, hollowed, curled versions of foliage with ash edges | **Only** in permanent shade: Elder gloom, the Gloam by day, Hourpipe gaps, crevasse rims. Never on a timed sunny path | A husk always means "the dark feeds here". It's a static hint that matches the real shade | NEW variants of the EXISTING `Fern`, `Bush`, `Flowers_A`, `Mushroom`, `Grass_Tall` | P2 |
| A5 | **Black twin** of each goal | A dark, cracked copy of each goal (Heartbloom, Heart Prism, Sun Altar, Zenith Bloom, Amber Heart, Moon Chalice, Rime Lantern) that collapses when the real one is lit | Next to each goal, off-path | Clearly "the counterfeit": matte, violet rim, turned away from the sun | NEW (one shared crack/dissolve treatment over the goal shapes) | P3 |
| A6 | **Eyes in the gloom** | A pair of faint violet glints that blink out when light touches them | Deep permanent shade only, far from routes (Elder floor, crevasse depths) | Sparse and subtle. Never near a path, never gold | NEW sprite | P3 |
| A7 | **Ward recoil smoke** | Violet tendrils curling away and smoking off at a lamp's warm ring | The edge of every lamp ring | The dark fears the ward like a beast fears fire. Reinforces "the ring is safe" | NEW FX sprite/texture | P2 |
| A8 | **Feeding threads** | Thin violet threads drawing glow off Foto's fur toward the shade | On Foto while his meter falls | Honest: density follows the real drain rate. They snap off in sun | NEW FX texture | P2 |
| A9 | **Mirror-shade** | A dim violet outline of Foto one step behind him, copying his glow | Deep shade only, while the meter is falling | It confirms the drain. Never shown while Foto is safe | NEW (an outline/tint pass on the existing `foto.glb`) | P3 |
| A10 | **Scales out of true** | Balance-scales and twin pillars, one gold and one black, set level. Purified: the gold pan sinks and the black pillar cracks | The Vale, Temple, and each goal plaza | "A false balance", shown through imagery | NEW | P3 |
| A11 | **Per-biome ward trims** | Trims on the true ward (`Lamp_Shrine`): vines, cap, quartz, sandstone collar, amber, frost | All mazes | Always gold flame plus a warm ring, the opposite of A2 | EXISTS base `Lamp_Shrine` / `Lamp_Post`; trims NEW | P3 |
| A12 | **Sun-heart motes** | A small gold (or silver, for the Chalice) mote orbiting Foto per relit heart | On Foto in later levels | Progress you can see | NEW sprite | P3 |

## D1 The Hourpipe Gallery (amber cliff gallery)

| # | Item | What it is / where | Mood and readability | Status | Priority |
|---|---|---|---|---|---|
| H1 | Amber or honey-glass rock tile (dreamtex style, seamless 1024) | Walls, roof and floor | Warm and enclosed. The gaps between pools should read as dark *violet-black*, the pools as gold | NEW | P1 |
| H2 | `SunPipe` | A tilted fluted crystal tube (about 1 × 4 m) with a brass collar and an emissive core, aimed at its hour. 6 per level | It must visibly **pre-glow** about 3 s before pouring. Code drives the emissive value | NEW | P1 |
| H3 | Black **counter-pipe** | A dead black tube beside each true pipe. It never glows | Decor only. Never gold, never pre-glows | NEW (a variant of H2) | P2 |
| H4 | Amber Heart (goal) | A faceted amber gem on a plinth | Warm, the brightest thing in the level | NEW | P1 |
| H5 | Brass hour-ring floor inlay | Under each pool | Marks where pools fall | NEW | P3 |
| H6 | Decor | `Crystal_Cluster_A/B`, `Column`, `Column_Broken`, `Rubble`, `Wall_Block`, `Lamp_Shrine` ×2 | — | EXISTS | P1 |

## D2 Gloamcap Hollow (giant-mushroom sinkhole; moonpetals = the sun's light held through the night)

| # | Item | What it is / where | Mood and readability | Status | Priority |
|---|---|---|---|---|---|
| G1 | `Gloamcap_A/B` | Giant moon-pale mushrooms (12–16 m caps on pale stems) roofing the Gloam | Huge, soft, oppressive by day | NEW (the existing `Mushroom` / `Mushroom_Shelf` are 0.5–1.4 m: scatter only) | P1 |
| G2 | `Moonpetal` | About 1 m. Closed bud → open chalice (blend shape or 2 states), **silver-white with a gold core**, never violet | It must read as true light: the trail the dark recoils from | NEW | P1 |
| G3 | **Mock-petal** | A black, closed, turned-away petal off the trail | Decor only. It gives no light and must never be confused with G2 | NEW (a variant of G2) | P2 |
| G4 | Moon Chalice (goal) | A silver chalice brimming with light | The level's payoff | NEW | P1 |
| G5 | Ring Meadow dressing | Hedges and rim: `Bush`, `Bush_Flowers`, `Grass_Tall`, `Fern`, `Clover`, `Rock_A/B/C`, `Stepping_Stones` | Sunny and safe | EXISTS | P1 |
| G6 | Lamps | `Lamp_Post` (Meadow Gate Lantern), `Lamp_Shrine` (Threshold Lamp) | — | EXISTS | P1 |
| G7 | Gloam floor | The `moss_soil` dreamtex. Optional bioluminescent-spore tile | — | EXISTS / NEW optional | P3 |
| G8 | Husked caps and stems, night moths | Husks in the Gloam (permanent shade). Moths near open petals | — | NEW | P3 |

## D3 The Rimeglass Crevasse (summit glacier)

| # | Item | What it is / where | Mood and readability | Status | Priority |
|---|---|---|---|---|---|
| R1 | Ice/snow dreamtex tile | Shelves | Crisp blue-white | NEW | P1 |
| R2 | `Ice_Shelf`, `Ice_Ridge`, `Ice_Spire` | Cut glacier blocks with snow tops; tall translucent ridges (8 m) and spires (9–30 m) | The ridges *are* the puzzle (they shade the anchor and the eye), so they must read as solid and opaque to sun | NEW | P1 |
| R3 | Sun-eye and prism | `Prism_Base` + `Prism_Head`, recoloured ice-gold and ice-cyan, with a facing arrow | Interactables keep their gold arrow | EXISTS | P1 |
| R4 | Sun-anchor Q | `Anchor_Base` + `Anchor_Crystal` | — | EXISTS | P1 |
| R5 | `Frost_Socket` | The beam receiver on a pylon for bridge B. Glows gold only when fed | It must be obviously "where the beam has to land" | NEW (or a variant of `Anchor_Base` with a ring) | P1 |
| R6 | Rime Lantern (goal) | A frosted lantern crystal, the source of the Road | The finale's brightest light | NEW | P1 |
| R7 | Icicle curtains, mirror-ice reflecting the Counter-Sun | Shelf edges | — | NEW | P3 |
| R8 | Lamps | `Lamp_Shrine` ×2 | — | EXISTS | P1 |

**Not in scope until asked:** changes to existing levels' geometry. Existing levels only get dressing (A1–A12).
