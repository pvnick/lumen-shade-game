# Lumen: three new mazes, plus a journey through-line (proposal v1)

*Lumen Level Designer, Mon Nov 30, 2026 (ET). For Lumen Chief Of Staff, then Paul.*
*Base: v6.1 (`b405bee`); `game/levels.js` and `game/solver.js` there match `/workspace/shade-game` byte for byte.
Nothing in `/workspace/shade-game` was edited.*

**Files** (also on branch `design/levels`, folder `design/levels/`):
- `maze-proposals-v1.md`: this doc.
- `levels-draft.js`: draft level data for all three mazes, in the real `levels.js` def format.
- `draft-solver-check.mjs`: the solver and soft-lock harness.
- `draft-solver-results*.log`: solver output.
- `baseline-audit.md`: baseline audit of the six current levels, written by the separate audit run.
- `neon-*-prompt.txt` / `neon-*-out.txt`: the Neon brainstorms.

---

## 0. Ground rules

These are the design lessons Paul set, and where they're written down in the repo. I searched the workspace and found no
separate "design lessons" document. The written versions are the v6 notes in `shade-game/README.md` (v6 and v6.1 sections)
and `lumen-review/README.md` (v6 section), plus the code comments in `main.js` `updateTelegraphs()`.

| Lesson | Where it's written | How these mazes keep it |
|---|---|---|
| **Warn before danger** | README v6 "Telegraphs": bridges flicker about 2.3 s ahead, gates about 3 s ahead, violet shade-creep 2.5 s ahead, sundial countdowns | Every hazard here is a timed light source. Each one uses the existing hooks: `events` with an explicit `go` flag (NEON #8 fix), `w.warns` flicker, and the creep lookahead, which already reads `def.light` |
| **Fast, fair failure** | README v6 "Fast, fair failure" (1.1 s respawn at the last lamp); v6.1 "Respawn never resets progress" | Two lamps per maze, at the start and the midpoint, so a death costs at most half the maze. The switches and clock are kept on respawn |
| **Teach a mechanic alone before combining** | README v6 tutorial note (First Light teaches E-waiting alone) | D1 and D2 each add **one** new light source and nothing else. D3 only combines mechanics that L2 and L4 already taught |
| **One clear catch per puzzle** | Paul's brief; the intro cards follow it ("One beam cannot do everything") | Each maze has a one-line catch, written below and in its intro card |

The baseline audit's gap list (section 7) is relevant here. **D2 makes night required**, which no current level does.
**D3 is the first level where crystals drive a bridge.**

## 1. Summary

| | D1 **The Hourpipe Gallery** | D2 **Gloamcap Hollow** | D3 **The Rimeglass Crevasse** |
|---|---|---|---|
| Terrain | Amber cliff gallery under a solid stone roof, bored by crystal sun-pipes | A sinkhole roofed by giant moon-pale mushroom caps, with a sunny Ring Meadow above | Glacier shelves over bottomless crevasses, ice ridges, rimeglass crystals |
| Role | New mechanic, taught alone: **pacing** | New mechanic, taught alone: **night as a resource** | **Combination**: L2 sun-eye/prism beams + L4 light-bridges |
| The catch | *The light marches. March with it, not ahead of it.* | *The dark is the key: the moonpetals only open at night.* | *Aim the sun-eye now. When it wakes, you'll be on the other side.* |
| Sun timing | Six pools in sequence, f 0.20–0.72 | Day meadow, then the night window f 0.93 → 0.03 | Anchor A mornings only (f 0.035–0.355); sun-eye afternoons only (f ≈ 0.65–0.97) |
| Proposed slot | Level 7, after Temple | Level 4, after Elder Canopy | Level 9, finale after Drifting Isles |
| New engine code? | None: def.light plus events | None: def.light plus events (tooling needs `tEnd`; see §5) | None: L2 beam trace plus L4 bridge pattern |

All three are solvable. In each, rushing fails and the soft-lock audit finds no soft-locks. Full numbers are in §5.

---

## 2. D1: The Hourpipe Gallery

**Terrain:** a long gallery cut into a honey-amber cliff, roofed in solid stone (deep shade, shade drain 24/s).
Six crystal **sun-pipes** bore through the roof at different tilts, each aimed at one hour of the sun's arc. A pipe pours
a pool of sunlight onto the floor (one 5 m cell) only while the sun stands in its sight-line. That's the sun's roll angle
φ = atan2(sunDir.y, sunDir.x), taken in a window.

**Curve:** level 7, after Temple of the Sundial. Temple taught reading the hours to *open* things. This level asks the
player to *move with* the hours. There are no levers or crystals, so the new skill stands alone. It's also a breather
after Temple's three-gate gauntlet.

**The catch:** the light marches, so march with it. Get too far ahead and the dark between pools drains you. Linger too
long and your pool runs dry.

**Layout** (north at the top; `CELL` = 5 m; one-cell corridor, 105 m long):
```
#########################
#S.0..1..2.L.3..4..5..G##
#########################
 S  start, Gallery Mouth Lamp     0-5  sun-pipe pools (pipe k pours f = 0.20+0.08k ... 0.32+0.08k)
 L  Half-Hour Lamp (checkpoint)   G    Amber Heart (goal)     # amber rock; whole gallery roofed
```
**Pool timing** (fraction of the day): 1: 0.20–0.32, 2: 0.28–0.40, 3: 0.36–0.48, 4: 0.44–0.56, 5: 0.52–0.64, 6: 0.60–0.72.
Each pool overlaps the next by about 6.4 s. Neighbouring pools are 15 m apart, about 10 m of it dark: −43 light to
cross, then +30/s once inside the next pool. Two pools apart is 30 m, about 25 m dark: −107, which is fatal from full light.

**Intended solution** (solver, `margin 25`):
1. Wait at the Gallery Mouth Lamp (E) until pipe 1 glows and then pours (f ≈ 0.20).
2. Step into pool 1 (f 0.20–0.27), then each next pool as it pours: pool 2 at f ≈ 0.28, pool 3 at f ≈ 0.36.
3. At pool 3 the Half-Hour Lamp is one gap away. Stand under it until pool 4 pours (f ≈ 0.44).
4. Pools 4 → 5 → 6 → the Amber Heart. Arrival at f 0.623, 80.5 s of game time. Lowest light 28%.

**Why rushing fails:** with every pool dark, the corridor is lethal (105 m at 24/s). The solver with no waiting fails at
both walk and sprint speed, and so does a rush started right as pipe 1 pours (f 0.21). Skipping a pool is fatal, as worked
out above. Lagging a pool behind means the next one has dried too.

**Telegraphs:**
- About 3 s before a pipe pours, its tube pre-glows and pulses, and its floor ring turns amber.
- 2.5 s before a pool runs dry, the tube strobes and a warning fires ("Sun-pipe N is running dry").
- The existing violet shade-creep also previews pool loss, because main.js samples `def.light` at t + 2.5 s.
- Sundial marks 1–6 show the pour times. The countdown ("Sun-pipe 4 pours in 6 s") stops E-waiting by itself, since
  the events carry `go` flags.

**Soft-lock check:** 36 audit runs (3 checkpoints × 12 start times across the full cycle), 0 soft-locks. The worst case
is 233 s of game time (about 20 s real at ×12) when you miss the day and wait for the next dawn.

**Neon twist I didn't take, and why:** Neon suggested a lever in a side niche that you'd have to sprint to from a pool's
leading edge. That's a second mechanic, so it breaks "teach alone". Keep it for a later remix level.

**Art and props:**

| Need | Status |
|---|---|
| Amber rock walls and roof, gallery floor | **NEW**: amber or honey-glass rock tile (dreamtex style). Stand-in today: `K.tex.stone` tinted amber |
| Sun-pipe: tilted fluted crystal tube through the roof, with a brass collar | **NEW** model (`SunPipe`, about 1 × 4 m, emissive core) |
| Light shaft and floor pool ring | Code-made today (additive cylinder plus ring). Optional **NEW** brass hour-ring floor inlay |
| Lamps | **EXISTS**: `Lamp_Shrine` ×2 |
| Amber Heart goal | **NEW** (faceted amber gem on a plinth). Stand-in today: icosahedron |
| Decor | **EXISTS**: `Crystal_Cluster_A/B`, `Column`, `Column_Broken`, `Rubble`, `Wall_Block`. **NEW**: carved sun-chevron reliefs (optional) |

**Code (Coder):** paste the def; nothing else is needed. Optional: give the event and warn system a way to name the next
pool by position, so a hint can point at it.

**Sound:** **NEW** "pipe pour" (warm swell, about 0.6 s) and "pipe dry" (falling glass tone). Reuse `warn` and `tick`.
Optional: low amber drone for the gallery ambience.

---

## 3. D2: Gloamcap Hollow

**Terrain:** a mossy sinkhole whose floor, the **Gloam**, lies under a solid roof of colossal moon-pale mushroom caps. No
sun ever reaches it. Around the rim, the **Ring Meadow** is open sky with knee-high hedges. **Moonpetals** line the Gloam:
from dusk (f 0.93) through the night until just after dawn (f 0.03), each one glows in a 3 m pool of light that counts as
full sun (`def.light` = 1). Night air outside a petal drains like shade (18/s).

**Curve:** level 4, right after Elder Canopy, before Prism Hollow. The only skill it asks for besides the new idea is
E-waiting at a lamp, which First Light taught. So night is taught on its own and early, which closes the audit's
"night is never required" gap. It also sets up the later levels, where waiting overnight is the fallback for every missed
window. `startF` is 0.60 (late afternoon), so the meadow walk runs into dusk and the wait is short.

**The catch:** the dark is the key. The Gloam can only be crossed at night, which is the one time a sun-creature would
never choose to go.

**Layout:**
```
###############
#G.m..m..m..m.#   <- the Gloam (roofed by gloamcaps), row 2
#############.#
#.m..m..m..m.m#   <- the Gloam, row 1
#m#############
#L............#   <- Ring Meadow (open sky, 1 m hedges)
#############.#
#S............#   <- Ring Meadow
###############
 S start + Meadow Gate Lantern   L Threshold Lamp   m moonpetal   G Moon Chalice (goal)
```

**Intended solution** (solver, `margin 25`):
1. From the start (f 0.60), walk the sunny Ring Meadow east, north, and west to the Threshold Lamp (about 130 m).
2. Wait there with E. The countdown "The moonpetals open in N s" stops the wait at f 0.93.
3. Go petal to petal through both Gloam rows to the Moon Chalice, about 130 m and 23 s, finishing well before dawn.

Solver figures: see §5. The day-1 night crossing ends around day 2, f 0.06–0.07 of the cycle.

**Why rushing fails:**
- By day the Gloam is a 130 m dark tunnel at 18/s. That's fatal: the solver fails both rushes, and fails with a
  day-only horizon (`tEnd` = 0.985 day).
- At night the meadow is lethal without a lamp, so the player has to be at the Threshold Lamp when the petals open.
- Entering late is caught by the dawn: the petals close at f 0.03.

**Telegraphs:**
- For about 5 s before f 0.93 the buds swell and glimmer.
- Event "The moonpetals open" (`go: true`) stops E-waiting and plays `open`.
- About 3 s before dawn, every petal strobes and a warning fires: "Dawn is coming: the moonpetals are closing!"
- The intro card says it plainly. The first time Foto steps into the Gloam by day, a hint fires: "The Gloam is lightless
  by day. Wait at the Threshold Lamp."
- Note: main.js only runs the creep preview while `clockT < DAY`, so the night closing is telegraphed by the `w.warns`
  flicker instead.

**Soft-lock check:** 3 checkpoints × 12 start times, 0 soft-locks (§5). Every night repeats the window, and both lamps
let Foto survive the day and the night.

**Art and props:**

| Need | Status |
|---|---|
| Giant gloamcap mushrooms (about 12–16 m caps on pale stems) | **NEW** (`Gloamcap_A/B`). The existing `Mushroom` and `Mushroom_Shelf` are 0.5–1.4 m, so they work only as scatter |
| Moonpetal: closed bud, open chalice, glow core; open/close blend shape or clip | **NEW** (`Moonpetal`, about 1 m) |
| Moon Chalice goal | **NEW**. Stand-in: open cylinder |
| Ring Meadow hedges and sinkhole rim | **EXISTS**: `Bush`, `Bush_Flowers`, `Grass_Tall`, `Fern`, `Clover`, `Rock_A/B/C`, `Stepping_Stones`; meadow tufts in code |
| Lamps | **EXISTS**: `Lamp_Post` (Meadow Gate Lantern), `Lamp_Shrine` (Threshold Lamp) |
| Gloam floor | **EXISTS**: `moss_soil` dreamtex. **NEW**: spore-bed or bioluminescent-moss tile (optional) |
| Decor | **EXISTS**: `Mushroom`, `Mushroom_Shelf`, `Tree_Gloom`, `Vine_Hang_A/B`. **NEW**: drifting night moths (optional particles) |

**Code (Coder):**
- No new mechanic: paste the def.
- Tooling: `tests/lv.mjs` and the default `solveLevel` horizon (`tEnd` = 0.985 day) can't see a night solution. For this
  level, pass `tEnd: t0 + 2*(day+night)`, which is what audit.mjs and my harness do. Or make the solver default to a
  2-cycle horizon.
- Optional: run the shade-creep preview at night too. It's guarded by `clockT < DAY` today.

**Sound:**
- **NEW** "bloom open" (soft glassy bell chord) and "bloom close" (reverse swell).
- **NEW** night ambience layer: crickets and a low hum.
- Reuse `warn` and `tick` for the dawn warning.

---

## 4. D3: The Rimeglass Crevasse

**Terrain:** blue glacier shelves over bottomless crevasses (falling kills, `killY` −5), with tall rimeglass ice ridges
and spires.
- **Light-bridge A** (start shelf → middle shelf) is held by **sun-anchor Q**. An ice ridge to Q's south-west hides it
  from late morning on, and a western spire blocks the evening sun.
- **Light-bridge B** (middle shelf → goal) has no anchor of its own. Only a **beam** on its frost socket R holds it.
- The only beam comes from the **sun-eye K**, which stands on the **start shelf**. Its own ridge (south-east) and a dawn
  spire keep it dull until the afternoon. Its beam reaches R only through the **prism P** on the middle shelf.

**Curve:** level 9, the finale after Drifting Isles. It combines exactly two taught systems: L2 (sun-eye wakes at an
hour; turn crystals; a beam is walkable light and powers a lock) and L4 (a light-bridge exists while its anchor is lit,
and fades under your feet with a warning). There's no new mechanic. It also closes the audit's "crystals never interact
with bridges" gap.

**The catch:** set it now, it fires later. Aim the sun-eye before you cross. When it wakes, you'll be on the other side.

**Layout** (`~` = crevasse, `^` = ice ridge):
```
~~~~~~~~~~~~
~~~~G..~~~~~   goal shelf: G = Rime Lantern
~~~~...~~~~~
~~~~~b~~~~~~   light-bridge B (beam-fed via socket R)
~~~~~b~~~~~~
~~.L....~~~~   middle shelf: L = Mid-Shelf Lamp
~~....P.R~~~   P = prism (turnable), R = frost socket of bridge B
~~~~a~~~~~~~   light-bridge A (sun-anchor Q)
~~~~a~~~~~~~
~~.Q.....~~~   start shelf: Q = sun-anchor of bridge A
~^^^.....~~~   ridge hiding Q from late-morning and noon sun
~~.lS.K..~~~   l = Rimehearth lamp, S = start, K = sun-eye (turnable)
~~~~~~^^^~~~   ridge hiding K until afternoon   (+ two off-grid spires: dawn east of K, evening west of Q)
```
Beam path when solved: K faces north → over the crevasse → P faces east → R. Bridge B forms.

**Intended solution** (solver, `margin 25`):
1. From the start (f 0.10), turn the sun-eye once with F: west → **north**. It's dull now, so nothing visible happens.
   The hint says so ("Turn it now: you will not be here when it wakes").
2. Cross bridge A while anchor Q sees the sun (f 0.035–0.355).
3. On the middle shelf, turn the prism once: north → **east**, toward socket R.
4. Wait at the Mid-Shelf Lamp. At f ≈ 0.647 the sun-eye wakes, the beam goes K → P → R, and bridge B forms.
5. Cross to the Rime Lantern. Arrival at f 0.674, 91.8 s. Light stays at 100% the whole way.

**The forgiving path:** suppose the player forgets to aim the eye. Starting from the Mid-Shelf Lamp at f 0.30 with the eye
unaimed, the solver turns the prism, recrosses bridge A before it fades at 0.355, aims the eye, and still finishes. If
the player only notices after A has faded, they wait one night at a lamp (bridge A comes back every morning). Mistakes
cost time, never progress.

**Why rushing fails:**
- With no waiting, bridge B is never up in the morning, so the solver fails at walk and sprint speed.
- Without turning crystals (`act: false`) it fails.
- The naive run finds "the way is shut at the start".
- Waiting on the far side does nothing unless the eye was aimed, and the hint calls that out.

**Telegraphs:**
- Sundial marks A (bridge A forms) and ☀ (sun-eye wakes), from `scanDay`.
- Events with `go` flags: "Light-bridge A fades" and "The sun-eye wakes". The wait stops by itself when the eye wakes.
- Both bridges flicker orange and warn 2.3 s before fading (L4 pattern, lookahead through `apply(t+2.3)`).
- The eye and prism heads show their facing (L2 arrow).
- The socket glows only while it's lit.

**Soft-lock check:** 3 checkpoints × 16 switch states (eye × prism facings) × 12 start times = 576 runs (§5).

**Art and props:**

| Need | Status |
|---|---|
| Sun-eye and prism | **EXISTS**: `Prism_Base` + `Prism_Head` (both), recoloured ice-gold and ice-cyan |
| Sun-anchor Q | **EXISTS**: `Anchor_Base` + `Anchor_Crystal` |
| Frost socket R (beam receiver on a pylon) | **NEW** (`Frost_Socket`), or a variant of `Anchor_Base` with a ring |
| Glacier shelves (cut ice blocks with snow tops), ice ridges and spires | **NEW** (`Ice_Shelf` tile, `Ice_Ridge`, `Ice_Spire`) plus a **NEW** dreamtex `ice` / `snow` tile |
| Crevasse depths | Code (dark plane). **NEW**: icicle curtain at shelf edges (optional) |
| Light-bridges and beam | Code-made (L4 deck, L2 beamMesh) |
| Lamps | **EXISTS**: `Lamp_Shrine` ×2 |
| Rime Lantern goal | **NEW** (frosted lantern crystal). Stand-in: octahedron |

**Code (Coder):** paste the def. It reuses the L2 beam trace (kept pure: no door read during the trace, so NEON #18
can't recur) and the L4 bridge pattern.
- In the gate edges, `gateAll` is set after `buildNavGrid`. It would be nice to let `buildNavGrid` accept a `gateAll`
  option directly.
- Balance: the default plan keeps 100% light. That's fine for a thinking puzzle.

**Sound:** **NEW** "bridge crystallize" (icy shimmer, rising), "bridge thaw" (falling crackle), beam hum loop, and wind
ambience on the shelves. Reuse `use` and `chime` for the crystals and socket.

---

## 5. Solver verification

**How it was run:** I copied v6.1 to `lumen-design-notes/sandbox-game/`. The only change there is two lines appended to
`levels.js`, which push the drafts onto `LEVELS` as indices 6, 7, 8. Then I ran `draft-solver-check.mjs` (headless
Chrome, the game's own `solveLevel` and `naiveCheck`). The harness mirrors `lv.mjs` (default, margin 25, rush, rush
sprint, naive) and `audit.mjs` (every checkpoint × every switch state × 12 start times over the day+night cycle, 2-cycle
horizon, waiting through nights allowed). All solves use a 2-cycle horizon so night counts.

*(Results table being finalized; raw logs: draft-solver-results.log (D1), draft-solver-results-78.log (D2, D3).)*

## 6. Known issues (NEON_REVIEW) and how these designs avoid them

- **#1, checkpoint = lamps[0]:** each maze's first lamp is at the start, so even the old bug couldn't skip ahead.
- **#3, respawn off a ledge:** every lamp has an explicit `respawn` offset onto floor cells. D3's offsets land on shelf
  cells, not the crevasse. The audit's lamp→node mapping confirms each offset resolves to a nav node.
- **#4, moss short-circuiting beams:** D3's `light()` checks beams only, and D1/D2 have one light source each. No
  early-return masking.
- **#5, orphaned gate occluders:** no switchable occluders. The bridges use `occlude: false`.
- **#8, regex event direction:** every event has an explicit `go`.
- **#16/#17, stale state and incomplete reset:** `reset()` clears every mutable flag (bridge `a` and `wasOn`, segs,
  hints). Events live on `w` for D3.
- **#18, impure apply:** every `apply()` is a pure function of (t, sw).
- **#20, solver mutates live state:** the harness only calls solve on a fresh page per level.
- **Audit item, Prism minM 3:** D1's earliest-arrival plan dips to 7%, and D2's to about 3%. Both come from the
  earliest-arrival search hugging the timing edge; their `margin: 25` plans hold 28%. If the team adopts the audit's
  "default minM ≥ 15" gate, I'd tune D2 first (bloom radius or spacing). D1's drain should stay at 24, because at 22
  a two-pool skip becomes survivable.

## 7. Journey and sequence

**Premise: the Sun-Road relay.** Long ago, a chain of sun-shrines carried the light from the summit of the world down to
the Vale. One by one the shrines went dark. The Sun Beacon in the Vale now flickers at its last ember. Foto was kindled at
the Dawn Shrine, on the lowest step of the Road. He climbs the Sun-Road upward, relighting each shrine's heart (each
level's goal). His aim is the **Rime Lantern** on the summit glacier, the source. When it is lit, the whole chain blazes
back down to the Vale. Every goal is a relay node, so every level ends by sending a beam *up* toward the next.

Every level's goal is already a "heart" or "bloom" (Heartbloom, Heart Prism, Sun Altar, Zenith Bloom), and the lamps are
the Road's waystations, so the premise fits the shipped levels without rewriting them.

**Geography:** one continuous climb. Hillside cradle → village vale → giant forest canopy → down through the roots into the
sinkhole → under the mesa → onto the mesa top → up its amber cliff → above the cloud sea → the summit glacier.

**Time arc:** one great day and night across the journey. Dawn (First Light), morning (Vale, Canopy), dusk and night
(Gloamcap), the next dawn underground (Prism), the full day on the mesa (Temple), the afternoon climb (Hourpipe), the high
morning above the clouds (Isles), and the cold afternoon at the summit (Rimeglass). The mechanics follow the same arc:
first *read* the sun, then *wait* for it, *use* the dark, *steer* the light, *schedule* it, *pace* it, *stand on* it, and
finally *plan around* it.

| # | Level | Story beat: why here | Mechanic beat: why after the last | Entry (what Foto sees or carries) | Exit lure (what draws him on) |
|---|---|---|---|---|---|
| 1 | **First Light** (tutorial) | Foto is kindled at the Dawn Shrine, the Road's first step | Light good, shade bad; the sun moves; wait at a lamp (E) | Dawn; a newborn glow in a vine-roofed hillside walk | The First Bloom opens. Below, the Vale's Sun Beacon flickers weakly |
| 2 | **The Sunlit Vale** (prologue) | He goes down to the village to reach the failing Beacon | Free roam: lamps, climbing, the moving sun at scale | Morning; cottages, giant trees, the dim Beacon | The Beacon flares just enough to throw a thin beam into the Elder forest. The Road begins there |
| 3 | **Elder Canopy** | The Road climbs into the canopy toward the Heartwood | The first lever. The whole forest's shadow swings at noon | Morning; rope bridges, and the Beacon-beam ending in the Heartwood | The Heartbloom opens at dusk. Its petals point *down*: a moon-pale glow under the roots |
| 4 | **Gloamcap Hollow** (NEW) | The next shrine is under the forest, in the sinkhole the roots hold up | Night becomes a resource. Only lamp-waiting is reused | Late afternoon; the canopy's roots overhead; a Heartbloom petal drifts down with him | The Moon Chalice fills at night. At dawn its light runs into a crystal fissure in the mesa wall |
| 5 | **Prism Hollow** | The fissure leads under the mesa to the Heart Prism | Steering light: a sun-eye, prisms, a beam lock. A beam is walkable light, like the petals' | Dawn; a cave mouth lit by the Chalice's blue glow, then the first skylight well | The Heart Prism fires a beam up through the mesa roof. A sun is engraved where it lands, on the temple floor above |
| 6 | **Temple of the Sundial** | The beam marks the temple on the mesa top | Scheduling: hour-gates and louvres. Plan a whole day | Morning; Foto climbs out of a floor-shaft into the Court of Hours | The Sun Altar lights. The gnomon's shadow points at a stair cut into the amber cliff behind the temple |
| 7 | **Hourpipe Gallery** (NEW) | The temple's back stair climbs the cliff through the old pipe-gallery | Pacing: hours as a moving path. A breather after Temple | Morning; the gnomon-shadow arrow on the gallery mouth; cloud islands visible far above through the pipes | The Amber Heart catches the last pool and lights a skyward ray. At the cliff top, the first floating isle is moored by a light-bridge |
| 8 | **Drifting Isles** | Above the cliff, the Road crosses the cloud sea | Standing on light: light-bridges and clouds. A falling death | Morning; the Amber ray ending at the Skyhearth; the glacier peak behind the clouds | The Zenith Bloom opens. Its beam strikes the summit glacier, and an ice ridge glints with a sleeping sun-eye |
| 9 | **The Rimeglass Crevasse** (NEW) | The summit glacier and the source, the Rime Lantern | Planning around light: L5's beams feed L8's bridges | Late morning; the Zenith beam frozen into the ridge ice | Lighting the Rime Lantern sends the relay back down through every shrine. The ending shows the Vale Beacon blazing |

**Why the inserts sit where they do:**
- **Gloamcap at 4:** it's the simplest new idea (only waiting is reused), so it belongs early. Geographically it's the only
  sensible way down from the canopy into the mesa caves. Its night gives a natural "next dawn" start for Prism Hollow.
- **Hourpipe at 7:** it keeps Temple's hour-reading but removes gates, which eases the curve after the hardest level.
  It's also the physical climb from the mesa top to the clouds.
- **Rimeglass at 9:** it combines Prism's beams with the Isles' bridges, so it has to come after both. As the summit, it
  is the natural ending.

There's no reorder of existing levels: the menu becomes `[1, 0, 2, G, 3, 4, H, 5, R]`, with the new indices wherever
Coder appends them.

**Make the flow felt: connecting props and vistas.**

1. **Relic motes** (Art + Coder): each solved goal adds a small mote that orbits Foto in later levels, and he carries them
   into the next level:
   - leaf-green (Heartbloom)
   - moon-cyan (Chalice)
   - prism-white (Heart Prism)
   - gold (Sun Altar)
   - amber (Amber Heart)
   - zenith-pink (Zenith Bloom)

   Code: a per-save list from `lumenSolved2` adds sprites to Foto.
2. **Relay beams on the skybox** (Coder): each solved level adds a thin vertical beam far off in its direction, visible
   from later levels. The `theme` could take a `relayBeams` list.
3. **Next-level vista** (Art + Coder):
   - Each maze places the next level's landmark on its horizon: the Isles silhouette from Hourpipe's cliff, the Elder wall
     from the Vale.
   - Cheapest version: one billboard or low-poly landmark per level, placed beyond `bounds` in the exit direction.
4. **Exit lures** (Coder): `outro` card text plus a short camera tilt toward the exit vista on `levelDone`. For example,
   on Temple's outro the camera follows the gnomon shadow to the cliff stair.
5. **Sun-Road waystones** (Art): a shared carved sun-and-flower disc at every maze entrance, dressed per biome (moss,
   quartz, sandstone, amber, ice), so the player recognizes "the Road" everywhere.
6. **Shared lamp silhouette** (Art): one lamp design (the existing `Lamp_Shrine`) with a per-biome trim: vines, a cap,
   quartz, a sandstone collar, amber, frost.
7. **Start times that carry over** (Coder, data only):
   - Gloamcap startF 0.60 (already in the draft).
   - Prism stays 0.12, which reads as the dawn after Gloamcap's night.
   - Rimeglass 0.10, after the Zenith morning.

   No timing changes are needed for existing levels.
8. **Sound** (Sound): a relay "beam-up" stinger on every level completion, pitched one step higher per shrine, so the
   climb is heard too.


## 8. How Neon was used

Gemini Neon (`agy --model=gemini-4-neon-high --print`, run in `lumen-design-notes/`, told not to touch any files) was used
twice, for brainstorming only.

1. **Critique of my three draft concepts** (`neon-brainstorm-*.txt`). Here's what I adopted:
   - D1: a mid-gallery lamp and pre-glow cues.
   - D2: a "twilight relay" timing, so the level starts late afternoon and the wait is short.
   - D3: making the "rehearse" path legitimate. The Rimehearth lamp beside the eye lets you aim it live on a later
     afternoon.

   Here's what I rejected:
   - D1's lever niche (a second mechanic).
   - Placing Rimeglass *before* Drifting Isles. That breaks teach-alone, because light-bridges must be taught first.

   Its alternative pitch, *Stillwater Cloister* (low sun reflected off basins), is noted as a future idea.
2. **Journey brainstorm** (`neon-journey-*.txt`). I adopted the "relay of sun-shrines" premise, the orbiting relic motes,
   and the visible-Isles skyline. I changed the order and the season arc (see §7).

All level geometry, timings, code and solver checks are mine. I didn't use Neon's output as code.

## 9. Open questions for Paul / Chief Of Staff

1. Order: insert the new mazes at 4, 7 and 9 as proposed (no existing level moves), or append them after Drifting Isles
   for now?
2. D2 needs a night solve. Should the solver's default horizon become 2 cycles for every level? It's harmless for the
   others.
3. Baseline-audit primers (Sluice Gate lever primer, Sundial Cloister gate primer): should those be the next proposals,
   since Gloamcap now covers the night primer?
4. Should relic motes (§7) be carried state in the save, or just cosmetic per level?
