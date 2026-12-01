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

**The catch:** the dark is the key, or in story terms, *even at night, the light is still the sun's*. The Gloam can only
be crossed at night, the one time a sun-creature would never choose. The moonpetals hold the sun's light through the night
(see §7).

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

Logs: `draft-solver-results.log` (D1) and `draft-solver-results-78.log` (D2 with startF 0.60, D3 with the final spire
geometry). "secs" is game time from the start to the goal.

| Check | D1 Hourpipe | D2 Gloamcap | D3 Rimeglass |
|---|---|---|---|
| Default solve (2-cycle horizon) | ok, 80.5 s, ends f 0.623, minM 7 | ok, 73.4 s, ends day 2 f≈0.07 (after the night), minM 3 | ok, 91.8 s, ends f 0.674, minM 48 |
| `margin: 25` plan | ok, minM **28** | ok, minM **45** | ok, minM **48** |
| Rush (`wait:false`), walk / sprint 9 m/s | **fail / fail** | **fail / fail** | **fail / fail** |
| Extra anti-cheese | rush from the moment pipe 1 pours: **fail** | day-only horizon (`tEnd` 0.985 day): **fail**, so night is required | `act:false`: **fail** |
| "Forgot" case | n/a | n/a | eye unaimed, from the Mid-Shelf Lamp at f 0.30: still solves (recrosses A before it fades; 260 s) |
| Naive (`naiveCheck`) | the shortest route dies in the dark | the shortest route dies in the dark | "no route: the way is shut at the start" |
| Soft-lock audit | **36 runs, 0 soft-locks** (worst 233 s) | **36 runs, 0 soft-locks** (worst 220 s) | **288 runs (3 checkpoints × 16 switch states × 6 times), 0 soft-locks** (worst 242 s) |
| Solver cost | ~1.2k expansions, <60 ms | ~3k expansions, ~0.2 s | ~70k expansions, ~2.5 s |
| Not modelled by the solver | none | none (night is modelled; needs `tEnd`) | falling is modelled only as "no edge" (bridge gate with `gateAll`). Real physics replay (`replay.mjs`) not run yet |

Not yet done:
- Real-physics replays (`tests/replay.mjs`, `missed.mjs`) for the three drafts. These need the level wired in and are
  Coder's integration step.
- Visual screenshots. The draft art is placeholder geometry.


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

*Revised 11:37 and 11:41 PM ET to follow Paul's direction. Darkness has risen to stand as light's equal, and that is wrong:
light is rightfully supreme. "Darkness was always understood to be the absence of light. But the corruption has infected
the realm, turning darkness into a hungry predator." Foto restores the true order.*

### Premise: the Counter-Sun

**Darkness used to be nothing.** It was only the place where light wasn't: a pause, a resting place, never a thing with a
will. Light rules, and the dark was its absence.

Then something rose that should not be. Opposite the sun, a **Counter-Sun** climbed into the sky: a black disc with a
violet rim, the dark crowned as the sun's *equal*. Under that false balance the absence became a **presence**, and the
presence is **hungry**. The dark now hunts, imitates light to lure, and **feeds** on life and glow. That is the drain
mechanic: **when shade drains Foto, the dark is feeding on him.** Lamps are wards it fears like a beast fears fire.

The **Sun-Road** was the true order's spine: a chain of sun-shrines from the summit down to the Vale, each holding a
sun-heart. Under the Counter-Sun the shrines went dark one by one. Where each one failed, the dark set up a mock shrine,
and its hunger spread through the land around it. The Vale's Beacon is down to its last ember.

Foto is kindled at the lowest shrine. He climbs the Road and relights each sun-heart (each level's goal). A relit heart
**tips the false balance back**:
- the Counter-Sun shrinks in that level's sky;
- the mock shrines go out;
- the shade there falls still and **becomes mere absence again**. It stops hunting.

At the summit, the **Rime Lantern** is the Road's source. When it burns, the Counter-Sun is gone: one sun again, and a
night that is only night, empty and harmless.

The premise is never spoken in labels. It's carried by imagery: a **false balance**, a dark that **copies** light, a dark
that **hunts**, and **things that should not be**.

### The imagery of the false equal

Every item below is dressing and presentation. None of it adds a hidden hazard.

- **The Counter-Sun** on the skybox, opposite the real sun's arc. It's largest in early levels and shrinks with each relit
  heart. It casts nothing: Foto's light is ruled by the real sun only.
- **Shadow-lamps:** mock wards the dark builds beside dead shrines. Black iron, a violet-black flame that burns
  *downward*, and an **inverted** sun-glyph on the base.
- **Inverted sun-glyphs:** the Road's sun-and-flower crest carved upside-down, rays pointing inward, on walls the dark has
  claimed.
- **Mirror-shade:** in deep shade, a dim violet silhouette of Foto walks a step behind him, copying his glow as a dark
  outline. It's a cosmetic reflection only, and it fades instantly in sunlight.
- **Scales out of true:** balance-scales and twin pillars, one gold and one black, set level. Purified, the gold pan sinks
  and the black pillar cracks.
- **The dark as a predator.** All of this is presentation layered on the real, unchanged rules:
  - **Stalking creep:** the violet shade-creep motes lean and stretch *toward* Foto like reaching claws, and drift a
    little in his direction while he stands still nearby.
  - **Drained husks:** grey, hollowed plants and moth-wings left where the shade has fed. They're placed only in
    **permanent** shade, the areas that are dark all day (Elder fern gloom, the Gloam by day, the Hourpipe gaps, the
    crevasse rims), so a husk always means "this is shade" and never sits on a timed sunny path.
  - **Recoil from wards:** at each lamp's warm ring the dark visibly pulls back. Violet tendrils curl away from the edge
    and smoke off, like a beast from fire.
  - **Feeding feedback on Foto:** while the meter falls, thin violet threads draw glow off his fur toward the shade, and
    their density follows the actual drain rate. In sun they snap off.
  - **Eyes in the gloom (rare, decor only):** a pair of faint violet glints deep in permanent shade, which blink out
    when light touches them. They're never on or near the critical path.
- **Things that should not be:** flowers that face *away* from the sun; ferns that grow toward shade; shadows that point
  the wrong way for a beat before snapping true. That last one is decor only, away from any route.

### Fairness rules for the dark's mimicry

These rules are binding for every level.

1. **A false light never helps or hurts by itself.** Shadow-lamps are **not** lamps in code. They aren't in `w.lamps`,
   give no E prompt, and set no checkpoint. Standing near one is exactly as dark as the shade around it, so the meter
   tells the truth instantly.
2. **False is readable before it can matter.** Three cues that can't be confused:
   - Colour: **violet-black is never safe, warm gold or white is always safe**.
   - Shape: the flame burns down and the glyph is inverted.
   - Behaviour: no warm ring on the ground, and the meter doesn't rise.

   Shadow-lamps are never placed where the player has to choose a ward under time pressure. They stand only by dead
   shrines, in the open, and away from the critical path.
3. **The real telegraphs stay exactly as in v6:**
   - Shade-creep motes 2.5 s ahead. Now drawn as violet tendrils, same timing and sound.
   - Bridge and gate flicker ~2.3–3 s ahead.
   - Event countdowns and E-wait auto-stop.

   The mimicry never imitates a telegraph. Nothing flickers like a fading bridge unless a bridge is fading.
4. **Mirror-shade only ever appears where Foto is already losing light.** It confirms the meter and never contradicts it.
5. **The hunter look never changes the hunter's rules.** Where the shade is still comes only from the sun raycast, and the
   drain still comes only from `rules`. The stalking creep is purely cosmetic:
   - it's still spawned exactly at the true future-shade points, with the same 2.5 s lead;
   - "leaning toward Foto" is an animation of each mote in place, capped at about 0.5 m, so it never marks a cell as dark
     that won't be dark.

   Feeding threads, breathing and eyes only ever *confirm* what the meter already says. There's no chase AI and no
   hidden damage.

**Sound:** the existing shade layer (low-pass, ducking, drone) becomes the hungry dark's voice.
- **Breathing:** a slow, low, wet inhale/exhale inside the drone whose rate follows the actual drain. It quickens with
  deeper shade and night, and stops the moment Foto is in sun or at a ward. It's honest feedback, not a jump-scare.
- **Feeding:** a faint gnawing grain while the meter falls below about 30%, a second cue on top of the existing warning
  ducking.
- **Recoil:** a hiss-and-retreat when Foto reaches a ward ring.
- **Mimicry:** a *reversed* echo of Foto's own glow chime inside the drone.
- **Relit heart:** a clean major chord that resolves the drone. In that level the breathing and the echo fall silent for
  good, because the dark there is only absence again.

### Gloamcap Hollow: the last true light in the dark

Moonlight is **sunlight held in the night**, the sun's own light still ruling after it sets. That's the proof that the
dark was never light's equal. Under the Elder Canopy, the **moonpetals** are the last flowers that still drink it. The
Counter-Sun's shade owns the hollow by day (the Gloam drains 18/s), and at night it expects the hollow to be its own. But
at dusk the moonpetals open and shine with the sun's borrowed light, which is **true light** holding out in the dark.

- The catch, *"the dark is the key"*, now reads: *"even at night, the light is still the sun's."*
- Foto doesn't walk "with" the dark. He walks the moonpetals' path *through* it.
- The **Moon Chalice** at the end gathers that held sunlight, and its silver beam joins the Road.

At night the dark prowls the Gloam and **recoils** from every open moonpetal's ring, so the safe path reads as a trail of
light the hunter can't enter. Fairness: the moonpetals glow **silver-white with a gold core**, never violet. Around them the dark has planted
**mock-petals**: black, closed, and turned away. They stand off the trail and give no light, and the meter shows that
at once.

The mechanics don't change. Intro card:

> *"By day the shade under the caps is the deepest Foto has seen. But at dusk the moonpetals open, and they shine with
> the sun's light, held through the night. Wait at the Threshold ward; go when they open; stay petal to petal. Trust only
> the silver."*

### The journey, level by level

| # | Level | Story beat | Mechanic beat: why after the last | Entry (what Foto sees or carries) | Exit lure (what draws him on) |
|---|---|---|---|---|---|
| 1 | **First Light** (tutorial) | Foto is kindled at the Dawn Shrine. A small Counter-Sun hangs low opposite the dawn | Light heals, shade drains; the sun moves; wait at a ward (E) | Dawn; a newborn glow; one inverted glyph under the west path's roof | The First Bloom flares and the glyph cracks. Below, the Vale's Beacon gutters beside a black twin, a shadow-lamp |
| 2 | **The Sunlit Vale** (prologue) | A village living by the false balance: cottages with one gold shutter and one black, shadow-lamps on half the posts | Free roam at scale: wards, climbing, the sun | Morning; the dimming Beacon and its black twin | The Beacon flares and its twin goes out. A beam strikes into the Elder forest, where the Counter-Sun's shade is deepest |
| 3 | **Elder Canopy** | The Elders' great shadow-wall has been taught to move like a second sun's shade | First lever; the shadow-wall swings at noon | Morning; rope bridges; ferns growing *toward* the gloom; the Beacon-beam at the Heartwood | The Heartbloom opens and the ferns turn back to the light. Below the roots, a silver glow holds out |
| 4 | **Gloamcap Hollow** (NEW) | The last true light in the night: the moonpetals | Night crossing; only ward-waiting is reused | Late afternoon; a Heartbloom petal drifts down with Foto; mock-petals turned away | The Moon Chalice fills. At dawn its silver runs into a crystal fissure where the mesa's crystals have been turned to black glass |
| 5 | **Prism Hollow** | Crystals that should bend sunlight have been mirrored dark: half the prisms are black twins | Steering light: sun-eye, prisms, beam lock | Dawn; the Chalice's silver at the cave mouth | The Heart Prism fires up through the mesa and burns a true, upright sun-glyph into the temple floor |
| 6 | **Temple of the Sundial** | The temple keeps two gnomons now, one gold and one black, and the black one casts no shadow. The hours have been made "equal" | Scheduling: hour-gates and louvres | Morning; Foto rises into the Court of Hours | The Sun Altar lights, the black gnomon falls, and the true shadow points at a stair in the amber cliff |
| 7 | **Hourpipe Gallery** (NEW) | Every sun-pipe has a black counter-pipe beside it that pours nothing | Pacing: hours as a moving path. A breather after Temple | Morning; the true shadow's arrow on the gallery mouth | The Amber Heart drinks the last pool and the counter-pipes shatter. Above the cliff, the first sky-isle hangs moored by a light-bridge |
| 8 | **Drifting Isles** | The storm bank is the Counter-Sun's court. Black clouds drift in perfect step with the white ones | Standing on light: light-bridges, clouds, falling | Morning; the Amber ray ending at the Skyhearth; the Counter-Sun huge over the summit | The Zenith Bloom splits the storm bank. Its beam strikes the summit glacier, where a sun-eye sleeps in the ice |
| 9 | **The Rimeglass Crevasse** (NEW) | The source. The Counter-Sun stands at its zenith over the glacier, and the ice mirrors it everywhere | Planning around light: L5's beams feed L8's bridges | Late morning; the Zenith beam frozen into the ridge | The Rime Lantern burns and the Counter-Sun goes out. The ending runs down the Road, each shrine flaring and each black twin falling. One sun; night is only night |

**Why the inserts sit where they do:** unchanged from v1.
- **Gloamcap at 4:** night is taught early and alone, it's the way down from the canopy, and it gives Prism its next-dawn
  start.
- **Hourpipe at 7:** a gentler pacing level after the hardest one, and the climb to the clouds.
- **Rimeglass at 9:** it combines beams and bridges, so it comes after both, and it's the summit.

The order of existing levels doesn't change.

### Dressing, telegraphs and sound per level

These are proposals only. Nothing has been sent to Art, Coder or Sound.

Predator dressing runs everywhere: stalking creep, husks in permanent shade, recoil at wards, feeding threads. The table adds the
per-level touches.

| Level | Imagery of the false equal and the hungry dark (Art) | Telegraph tie-in (Coder, timing unchanged) | Sound |
|---|---|---|---|
| First Light | Inverted glyph under the west roof; flowers facing away from the sun; a few husked vines under the west roof | Creep motes as violet tendrils | Reversed-chime echo in the shade drone |
| Vale | Gold/black shutters; shadow-lamps on posts; the Beacon's black twin | None new. Shadow-lamps have no E prompt and no ring | Same |
| Elder Canopy | Ferns leaning toward shade; husked ferns and eyes in the gloom far below; ash bark on the shadow sides | Unchanged | Gloom drone below the bridges |
| Gloamcap | Silver-gold moonpetals vs black, turned-away mock-petals off the trail; husked caps; at night the dark recoils from each petal's ring | Petal close: strobe, 3 s, unchanged | Clean bell for petals; drone for the Gloam |
| Prism Hollow | Black twin crystals beside the true ones (decor, not interactable) | Interactables keep their gold arrow; black twins have none | Crystal ring when cleansed |
| Temple | The black gnomon (no shadow); scales set level | Gate flicker unchanged; the hour stones stay gold | Stone grind |
| Hourpipe | Black counter-pipes that never pour; husks in the gaps between pools; the dark lunges in after each dry pool | Only true pipes pre-glow (gold); counter-pipes never glow | Pipe pour vs a hollow silence |
| Drifting Isles | Black clouds mirroring the white | Bridge-fade flicker unchanged (orange) | Storm with reversed echoes |
| Rimeglass | Mirror-ice reflecting the Counter-Sun; frost veins; eyes deep in the crevasses | Bridge flicker unchanged; the socket glows gold when fed | Ice crackle |

**Connecting props and vistas:**
1. **The shrinking Counter-Sun:** one skybox element whose size is driven by the number of solved hearts. It's the
   game's whole progress bar, written in the sky.
2. **Sun-heart motes:** a gold mote per relit heart orbits Foto in later levels.
3. **Black twins fall:** every goal has a dark mock-twin nearby that collapses on `levelDone`.
4. **Next-shrine vista:** each maze shows the next level's landmark in the exit direction.
5. **Wards vs shadow-lamps:** one shared true-ward silhouette (`Lamp_Shrine`), always gold with a warm ground ring, next
   to its readable counterfeit.
6. **Waystones:** an upright sun-glyph where the order holds, an inverted one where the dark has claimed. Each flips
   upright when its heart is relit.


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
2. **Journey brainstorm** (`neon-journey-*.txt`), run before Paul's 11:35–11:36 PM direction. The Counter-Sun
   rewrite of §7 is mine. I adopted the "relay of sun-shrines" premise, the orbiting relic motes,
   and the visible-Isles skyline. I changed the order and the season arc (see §7).

All level geometry, timings, code and solver checks are mine. I didn't use Neon's output as code.

## 9. Work lists per team: PROPOSALS ONLY, pending Paul's approval (nothing has been sent)

**Art (Lumen Art Bot)**
- D1 Hourpipe:
  - New: amber or honey-glass rock dreamtex tile; `SunPipe` (tilted fluted crystal tube + brass collar); Amber Heart goal
    gem; black counter-pipe variant.
  - Optional: brass hour-ring floor inlay.
  - Existing: `Lamp_Shrine` ×2, `Crystal_Cluster_A/B`, `Column`, `Column_Broken`, `Rubble`, `Wall_Block`.
- D2 Gloamcap:
  - New: `Gloamcap_A/B` giant mushrooms (12–16 m caps); `Moonpetal` (bud → open chalice, silver-white with a gold core);
    black turned-away mock-petal; Moon Chalice goal.
  - Optional: spore or bioluminescent-moss tile; night moths.
  - Existing: `Bush`, `Bush_Flowers`, `Grass_Tall`, `Fern`, `Clover`, `Rock_A/B/C`, `Stepping_Stones`, `Mushroom`,
    `Mushroom_Shelf`, `Tree_Gloom`, `Vine_Hang_A/B`, `Lamp_Post`, `Lamp_Shrine`.
- D3 Rimeglass:
  - New: ice/snow dreamtex tile; `Ice_Shelf`, `Ice_Ridge`, `Ice_Spire`; `Frost_Socket` (beam receiver); Rime Lantern goal.
  - Optional: icicle curtains.
  - Existing: `Prism_Base` + `Prism_Head` (sun-eye and prism), `Anchor_Base` + `Anchor_Crystal`, `Lamp_Shrine` ×2.
- Journey (all levels):
  - Drained-husk variants of the existing foliage (`Fern`, `Bush`, `Flowers_A`, `Mushroom`).
  - Violet eye-glint sprite.
  - Ward-ring recoil smoke.
  - Counter-Sun skybox disc (black, violet rim).
  - Shadow-lamp (black iron, downward violet flame, inverted glyph).
  - Sun-glyph waystone (upright and inverted states).
  - A black twin for each goal (collapse-ready).
  - Gold/black scales and twin pillars.
  - The black gnomon (Temple), black twin crystals (Prism), black clouds (Isles).
  - Per-biome trims for the true ward.

**Coder (Lumen Coder)**
- Paste D1–D3 from `levels-draft.js` into `levels.js` and add them to `LEVELS`.
- Proposed menu order: First Light, Vale, Elder, **Gloamcap**, Prism, Temple, **Hourpipe**, Isles, **Rimeglass**.
- Solver and tests: a 2-cycle default `tEnd` (or a per-level override) so D2's night solve passes in `lv.mjs`. Optionally
  let `buildNavGrid` take a `gateAll` option.
- Run `replay.mjs` and `missed.mjs` (real physics) on all three. These aren't done yet.
- Optional: shade-creep preview at night (it's gated by `clockT < DAY` today).
- Journey hooks:
  - Counter-Sun size driven by the solved count.
  - Sun-heart motes on Foto.
  - Purification on `levelDone`: black twin falls, glyphs flip, the Counter-Sun shrinks.
  - Exit-vista camera tilt.
  - Shadow-lamps are decor only: not in `w.lamps`, no E prompt.
  - Mirror-shade cosmetic silhouette, only while the meter is falling.
  - Stalking creep animation: lean toward Foto, capped at about 0.5 m, with spawn points and lead unchanged.
  - Feeding threads scaled to the real drain rate.
  - Recoil FX at ward rings.
  - Husks only in permanent shade (a build-time check against the day scan).

**Sound (Lumen Sound)**
- D1: "pipe pour" (warm swell) and "pipe dry" (falling glass). Optional amber drone.
- D2: "bloom open" (glass bell chord), "bloom close" (reverse swell), night ambience (crickets + low hum).
- D3: "bridge crystallize", "bridge thaw" (crackle), beam hum loop, shelf wind.
- Journey:
  - A reversed echo of Foto's glow chime inside the shade drone (the dark copying him).
  - A breathing layer whose rate follows the drain rate.
  - A feeding gnaw below about 30% light.
  - A ward-recoil hiss.
  - A per-level "heart relit" stinger that resolves the drone, one step higher per shrine.
- Reuse the existing `warn`, `tick`, `open`, `use` and `chime` cues for every telegraph.

## 10. Open questions for Paul / Chief Of Staff

1. Order: insert the new mazes at 4, 7 and 9 as proposed (no existing level moves), or append them after Drifting Isles
   for now?
2. D2 needs a night solve. Should the solver's default horizon become 2 cycles for every level? It's harmless for the
   others.
3. Baseline-audit primers (Sluice Gate lever primer, Sundial Cloister gate primer): should those be the next proposals,
   since Gloamcap now covers the night primer?
4. Should the Counter-Sun's size and the sun-heart motes (§7) be driven by save state (`lumenSolved2`), or be fixed per level?
