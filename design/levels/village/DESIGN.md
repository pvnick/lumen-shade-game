<!-- M1 draft. Generated with Neon (gemini-4-neon-high) from Paul's brief + CoS direction + design/levels/research/fun-level-design.md (archive tag), then edited by Lumen Maker. -->

> **Maker notes (read first; these override the body where they conflict)**
> 1. **Physics are the engine's, not the draft's.** All timing in this doc must be re-proved by the solver against
>    `PHYSICS_BASE` (src/levels/physics.ts) plus the level's `physics` block. Starting point for the village:
>    `light { shade 14, night 14, dapple 3, sun 30, wall 50, evil 40, drainMul 1.5 }` (Level 1's), and the base movement
>    values (walk 5.8 m/s, sprint 9 m/s, jumpImpulse 8.6, double jump). The draft's own numbers (run 6.0, shade -28/s, ...) are
>    placeholders for relative pacing only.
> 2. **Per-act orbits need engine work.** defineLevel takes one `sun` (+ `antiSun`) per level today; only `binaryAuto`
>    escalates by z. The per-act plan in section 5 needs a new `orbits.acts[]` (z-banded orbit segments, crossfade at an
>    act's entry lamp) in schema.ts, the runtime and solver.ts (the sky follows the virtual player's z, as binaryAuto already
>    does). Fallback for M1: one `binary` pair with pattern `auto`, re-banded to the village's act z ranges.
> 3. **Clouds** need a solver-visible moving-shade primitive (section 6.2). M1 fallback (6.3): clouds are visual only,
>    and P5 gates on the Anti-Sun window instead.
> 4. Story canon: NARRATIVE.md (repo root) governs this level. Canon held: Foto is the player; villager spirits are silent; the Anti-Sun is a black disc with a neon-magenta ring; no shadow
>    inside any lamp's 4.5 m radius (contact shadows included); the climb stays in the treetops, and the Sky Temple is
>    only glimpsed far above.

# Village Level Design — *Lumen* (Level 2: *Hearth & Canopy*)

**Status:** M1 Design & Greybox Spec (local only — do not push to live)

---

## 1. Logline & Emotional Arc

**Logline:** Foto leaves the dawn meadow and passes through a hushed village the shade has half swallowed (dark corners full of still, darkened creatures, frightened living ones pressed into the lamplight), finding a safe way through its light puzzles before climbing the Great Tree at its heart into the sunlit canopy, where the distant Sky Temple first comes into view far above. He saves no one here; that waits for the end of the game.

**Emotional Arc (5 beats):**
1. **Threshold (Act 1):** Familiar meadow warmth gives way to rhythmic river-mill shade—cautious curiosity.
2. **Through the Hush (Act 2):** Threading cottages, greenhouse and market by their light, watched by frightened living creatures from the lamp rings and passing darkened ones in the shade: quiet unease and growing mastery.
3. **The Turning Square (Act 3):** The bell tower's giant sundial shadow sweeps the central plaza—focused, clockwork awe.
4. **The Magenta Squall (Act 4):** Drifting clouds and a retrograde figure-8 Anti-Sun choke the north orchard—tight, breathless tension.
5. **Canopy Release (Act 5):** Climbing dappled boughs above the eclipse to the treetop sanctuary—exhilaration, relief, and distant longing for the Sky Temple above.

---

## 2. Top-Down ASCII Map

- **Scale:** `x = -60..+60 m` (`61 cols`, `2 m/col`), `z = 0..340 m` (`35 rows`, `10 m/row`, North = up).
- **Elevation (`y`):** `y = 0 m` (`z = 0..282`), climbing `y = 0 -> 26 m` on the Great Tree spiral (`z = 282..334`).
- **Legend:** `L1..L11` Golden Lamps (`4.5 m` r) | `G1..G6` Gates | `P1..P6` Puzzles | `S#` Switches / `R#` Receptors | `C1..C4` Cloud Lanes (`>>>`/`<<<`) | `v` Silent creatures (section 8) | `t` Mixed Trees / Orchard | `~` River | `=` Laundry / Bridge / Walkways | `#` Buildings.

```text
   x: -60       -40       -20        0        +20       +40       +60
       +---------+---------+---------+---------+---------+---------+
z=340 |              ^ (Sky Temple glimpsed far above) ^           |
z=330 |                         [G6] L11 (y=26m)                   |
z=320 |>>>> C4 >>>>> S6a===#TREEHOUSE#====L10(y=18) >>>> C4 >>>>>>>|
z=310 |  t    t      L9===[GREAT TREE]===P6===t    t    t    t     |
z=300 |  t    t        =====(0,314)===S6b=====t    t    t    t     |
z=290 |     t   t         ===CANOPY RAMP===      t   t             |
z=280 |                   ====[G5] L8=====                         |
z=270 |>>>> C3 >>>>>   S5b       .       S5c   >>>> C3 >>>>>>>>>>>>|
z=260 |<<<< C2 <<<<<  t   t     P5     t   t   <<<< C2 <<<<<<<<<<<<|
z=250 |   t   t   t          L7 (S5a)          t   t   t           |
z=240 |>>>> C1 >>>>>  t   t      .     t   t   >>>> C1 >>>>>>>>>>>>|
z=230 |                         L6                                 |
z=220 |              ######### [G4] #########                      |
z=210 |             /   v       P4       v   \                     |
z=200 |            | S4a   [BELL TOWER]   S4b |  (sundial sweep)   |
z=190 |             \   v    (0,198)     v   /                     |
z=180 |                    \    .    /                             |
z=170 |                    [G3] L5                                 |
z=160 |           [AWN] S3c  .       .  [AWN]                      |
z=150 |           [AWN] S3b  (o)P3   .  [AWN]  (o)=Sun Fountain    |
z=140 |           [AWN]      .  S3a     [AWN]                      |
z=130 |                    [G2] L4                                 |
z=120 |       ####COTTAGE_B## R2 .    +---GLASS----+               |
z=110 |       #  v    (shaded)   . P2 | GREENHOUSE |   t   t       |
z=100 |       ####COTTAGE_A## S2a.    |    S2b     |   t   t       |
z=90  |            v             .    +------------+   t           |
z=80  |                         L3                                 |
z=70  |          S1b  ======= [G1] =======  (laundry)              |
z=60  |      [WINDMILL]  P1     .     S1a      t   t   t           |
z=50  |      (-20,58)          L2              t   t   t           |
z=40  |~~~~~~~~~~~~~~~~~~~~[=BRIDGE=]~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~|
z=30  |                 +------[ ]------+                          |
z=20  |                 | FENCED MEADOW |                          |
z=10  |                 |      L1       |                          |
z=0   |                 +---------------+                          |
       +---------+---------+---------+---------+---------+---------+
   x: -60       -40       -20        0        +20       +40       +60
```

---

## 3. Beats Table

| Act | Place | `z` range (`y`) | What Foto does | What he feels |
|---|---|---|---|---|
| **1. Dawn Threshold** | Fenced Meadow, River Bridge, Windmill Terrace | `0..76 m` (`y=0`) | Exits Level 1 meadow across stone bridge to `L2`; reads chopping windmill sails, hoists laundry (`S1a`), rides moving sun wedge to `S1b`, opens `G1`, reaches lit lamp `L3`. | Warm familiarity shifting into crisp rhythmic focus. |
| **2A. Hearth Lanes** | Thatched Cottages & Glass Greenhouse | `76..128 m` (`y=0`) | Discovers glass greenhouse transmits full sun; opens cottage shutter (`S2a`), aims greenhouse mirror (`S2b`) through north glass to light dark alley & hit `R2`, opens `G2`, reaches lit lamp `L4`. | Clever delight ("glass is safe!"); frightened creatures in the L4 ring flinch as he arrives. |
| **2B. Shaded Market** | Village Market & Sun Fountain | `128..170 m` (`y=0`) | Pulls awning cleat (`S3a`) to reach sunlit fountain; sequences coupled seesaw awnings (`S3b` -> `S3c`) across oblique midday shadows to open `G3`, reaches lit lamp `L5`. | Playful spatial mastery; village feels alive again. |
| **3. Clockwork Square** | Bell-Tower Plaza | `170..226 m` (`y=0`) | Watches the `32 s` 360° spire shadow sweep the square from `L5`; runs clockwise with the sunlit sector to `S4a` (opens tower arch light), cuts through to `S4b`, opens `G4` (S4b is also the beam that later opens the root door G5), passes the dark Hush Lamp and its huddled darkened creatures, reaches lit lamp `L6`. | Centered awe, then a hush at the memorial. |
| **4. Magenta Squall** | Cloud-Lane Orchard | `226..282 m` (`y=0`) | Crosses solo cloud lane `C1` to pull the orchard sun-vane `S5a` (mid-orchard lamp `L7` is already lit: a rest point, not a reward), then times counter-drifting clouds `C2`/`C3` against the `28 s` figure-8 Anti-Sun burn to tag `S5b` & `S5c`, opening `G5` to `L8`. | High-stakes urgency, punctuated by relief inside `L7`. |
| **5. Canopy Ascent** | Great Tree Spiral & Treehouse Walkways | `282..334 m` (`y=0->26`) | Climbs dappled lower boughs (`-8/s`) to `L9`; parts overhanging fern canopies (`S6a`, `S6b`) between `36 s` eclipse darks and `C4` cloud passes to reach `L10`, `G6`, and treetop `L11`. | Exhilarating climb, quiet triumph, wonder at the Sky Temple far above. |

---

## 4. Puzzle List (P1–P6) & Fun Rubric

### Rubric Definition (1–5 per axis, max 25; derived from S1–S19)
- **CL — Non-Verbal Clarity** (S1, S3, S6, S12, S14): mechanic visible in motion from safe lamp; zero text needed; "always see the button."
- **TT — Teach–Twist Craft** (S1, S2, S3, S7, S8): one rule taught safely alone, then twisted without rule bloat.
- **FF — Flow & Forgiveness** (S9, S10, S11, S13, S18, S19): <= 2 moving-shade systems, fair recovery margins, mobile-friendly arcs.
- **RP — Risk & Pacing** (S10, S16, S17): rushing fails cleanly; waiting/observing rewards; distinct pulse vs. rest.
- **WI — World Integration** (S6, S12, S13, S14): architecture/nature *is* the puzzle; distinct visual identity; silent creatures that show the cost of the shade (no rescue payoff; NARRATIVE.md).

---

### P1 — Mill-Blade Cadence
- **Location:** Windmill & Laundry Terrace (`z = 52..74`, `x = -22..18`; between `L2 (0, 52)` and `L3 (0, 78)`).
- **Taught idea:** Periodic rotating shadow bands. From `L2`, Foto watches 4 windmill sails (`r = 14 m`, `12 s` rev = `3.0 s` chop: `1.8 s` sun / `1.2 s` shade) sweep the terrace and hops `16 m` east between blades to pull Laundry Winch `S1a (16, 62)`.
- **Twist:** Hoisting `S1a` lifts the eastern sheet to create a mid-terrace sun pocket, but the western laundry line (`z = 67..71`) stays fixed; Foto must now **walk diagonally *with* a moving sunlit sail wedge** across the gaps to reach West Vane Lever `S1b (-14, 68)`.
- **Switches / Gate:** `S1a` (monotonic hoist), `S1b` (monotonic latch). Opens `G1 (0, 74)` (`solverNeeds: ["S1a", "S1b"]`, `gameNeeds: ["S1b"]`).
- **Rushing-fails reason:** Direct sprint `L2 -> S1b` without hoisting `S1a` crosses `23.5 m` of continuous laundry + sail shade (`3.92 s × 28/s = 110 > 100` -> dies `2.5 m` short); direct north sprint hits closed `G1` in `22 m` shade.
- **Softlock-safety note:** `L2` is `16 m` from `S1a` across sunlit millstones (`< 2.7 s`); both switches are monotonic latches and never remove light.
- **Rubric:** CL `5` | TT `4` | FF `5` | RP `4` | WI `5` — **Total: 23 / 25** *(Watchpoint: tune sail angular speed so mobile virtual-stick players don't clip the trailing blade edge.)*

### P2 — Greenhouse Bounce
- **Location:** Thatched Cottages & Glass Greenhouse (`z = 82..126`, `x = -28..34`; between `L3 (0, 78)` and `L4 (0, 130)`).
- **Taught idea:** Greenhouse glass lets full sun pass (`+38/s` inside glass walls while adjacent cottages cast `-34/s` gable shadow). Foto opens Cottage A's east shutter `S2a (-8, 96)`, sending a morning beam through the greenhouse's west glass wall to illuminate its central plinth.
- **Twist:** The north alley (`z = 104..126`) is fully buried in Cottage B's gable shade. Foto enters the sunlit greenhouse, rotates Mirror `S2b (22, 108)` from `SOUTH` to `NORTH`, bouncing the shutter beam *out through the north glass wall* across the alley onto dormer Receptor `R2 (-6, 122)`, creating a sunlit bridge to `G2`.
- **Switches / Gate:** `S2a` (monotonic shutter), `S2b` (2-state mirror toggle). Opens `G2 (0, 126)` (`solverNeeds: ["S2a", "S2b"]`, `gameNeeds: ["S2a", "S2b"]`).
- **Rushing-fails reason:** Straight north sprint through the cottage alley (`z = 86..126`, `40 m` of `-34/s` wall shade) kills Foto at `z = 104` (`2.94 s`), `22 m` short of closed `G2`.
- **Softlock-safety note:** Greenhouse stays fully sunlit across all Act 2 `litLegs`; `S2b` is freely toggleable inside safety; `L3` remains reachable south (`18 m` open lane).
- **Rubric:** CL `5` | TT `5` | FF `5` | RP `3` | WI `5` — **Total: 23 / 25** *(Watchpoint: RP is `3` by design—this is a reflective rest beat after P1's timing test.)*

### P3 — Market Awning Pulley
- **Location:** Village Market (`z = 130..168`, `x = -28..28`; between `L4 (0, 130)` and `L5 (0, 172)`).
- **Taught idea:** Retractable market awnings. Pulling South Cleat `S3a (8, 138)` retracts Stall 1's striped awning, flooding the south lane with sun so Foto reaches the open sunlit Central Fountain `(0, 150)`.
- **Twist:** North stalls use a **coupled seesaw rope pulley** (`S3b (-10, 152)`): retracting the West Awning extends the East Awning simultaneously. Because Act 2's `arc` sun casts oblique shadows east-to-west, Foto flips `S3b` from the fountain rim, sprints up the newly lit West Stall to pull North Arch Cleat `S3c (-14, 162)` (retracting the north canopy and latching both lanes open).
- **Switches / Gate:** `S3a` (monotonic), `S3b` (reversible 2-state pulley), `S3c` (monotonic). Opens `G3 (0, 168)` (`solverNeeds: ["S3a", "S3b", "S3c"]`, `gameNeeds: ["S3c"]`).
- **Rushing-fails reason:** No-wait sprint north under extended awnings (`32 m` continuous `-28/s` shade = `5.33 s`, `149` drain) kills Foto near `(0, 152)`. Skipping `S3b` leaves `22 m` of west awning shade (`103` drain -> lethal before `S3c`).
- **Softlock-safety note:** Central Fountain `(0, 150)` is a permanent `6 m` sunlit island directly adjacent to `S3b`; toggling `S3b` can never trap Foto away from light or `L4`.
- **Rubric:** CL `4` | TT `5` | FF `4` | RP `4` | WI `5` — **Total: 22 / 25** *(Watchpoint: visible overhead rope-and-pulley line between West and East awnings is mandatory so coupled behavior reads without text.)*

### P4 — Bell-Tower Sundial

> **Override (Paul, 7:36 PM): see section 8.4. The twist opens the sun-sealed root door (G5); nothing is relit.**

- **Location:** Bell-Tower Square (`z = 172..224`, `x = -26..26`; tower at `(0, 198)`, between `L5 (0, 172)` and `L6 (0, 226)`).
- **Taught idea:** Full 360° sweeping spire shadow (`26 m` long, `6.5 m` wide, `32 s` clockwise rotation via `tiltedCircle`). From `L5` (just outside the `24 m` south shadow reach), Foto watches one sweep, then walks clockwise inside the sunlit sector to hit West Chime Pedestal `S4a (-18, 198)`.
- **Twist:** Hitting `S4a` opens the bell tower's east-west ground-arch louvers, projecting a **fixed cross-beam through the tower core**. Instead of racing the needle all the way around the shaded north arcade, Foto cuts *through* the newly sunlit tower archway directly behind the passing shadow to strike East Chime `S4b (18, 198)` and exit `G4`.
- **Switches / Gate:** `S4a` (monotonic louver latch), `S4b` (monotonic bell latch). Opens `G4 (0, 222)` (`solverNeeds: ["S4a", "S4b"]`, `gameNeeds: ["S4a", "S4b"]`).
- **Rushing-fails reason:** At `t = 0`, the spire shadow sweeps SW across the south-west entry; sprinting immediately into the oncoming `6.5 m` needle + perimeter arcade shade accumulates `> 4.1 s` of `-28/s` shade (`115` drain -> death), and `G4` stays shut. Waiting `4 s` at `L5` yields a `20 s` sunlit window.
- **Softlock-safety note:** `L5` is outside the south shadow radius; both switches are monotonic; the `32 s` rotation guarantees a `24 s` sunlit window at every pedestal every cycle.
- **Rubric:** CL `5` | TT `5` | FF `4` | RP `5` | WI `5` — **Total: 24 / 25**

### P5 — Cloud-Gap Orchard & Magenta Sky
- **Location:** North Orchard Terrace (`z = 226..280`, `x = -42..42`; between `L6 (0, 226)` and `L8 (0, 282)`, with lit rest lamp `L7 (0, 249)`).
- **Taught idea:** Drifting cloud shade crossed through sunlit gaps. Right north of `L6`, solo Cloud Lane `C1` (`z = 234..246`, W→E, `14 s` period, `15 m` cloud / `27 m` sunlit gap) teaches waiting for a bright gap to sprint `23 m` to the central brazier `S5a (0, 249)`, igniting **Golden Lamp `L7`**.
- **Twist:** North of `L7`, two counter-drifting lanes (`C2` E→W, `C3` W→E, `14 s` period, `7 s` phase offset) overlap with the returning **Figure-8 Anti-Sun** (`28 s` period, `6 s` magenta `evil` surge at `t = 11..17 s`, `-45.4/s`). Foto shelters at `L7` during the magenta crossing, then threads aligned `C2`/`C3` gaps to tag Orchard Seals `S5b (-14, 275)` and `S5c (14, 275)`.
- **Switches / Gate:** `S5a` (orchard sun-vane), `S5b` & `S5c` (monotonic root seals). Opens the Orchard Gate `G4b (0, 262)` (the root door `G5 (0, 280)` belongs to P4, see 8.4) (`solverNeeds: ["S5a", "S5b", "S5c"]`, `gameNeeds: ["S5b", "S5c"]`).
- **Rushing-fails reason:** No-wait sprint north at `t = 0` hits `C1`'s cloud bank (`x = 0` occluded `t = 0..5 s`), then enters the `t = 11..17 s` Anti-Sun magenta surge (`-45.4/s`, lethal in `2.2 s`) in open orchard before either root seal is tagged.
- **Softlock-safety note:** Once `S5a` reaches lit lamp `L7`, Foto has a permanent `4.5 m` sanctuary mid-orchard; all lanes (`14 s`) divide the orbit (`28 s`), so every aligned crossing window repeats cleanly every `28 s`.
- **Rubric:** CL `4` | TT `5` | FF `3` | RP `5` | WI `4` — **Total: 21 / 25** *(Watchpoint: FF is `3` — keep `C2`/`C3` gap widths `>= 31 m` and ground shadow contrast sharp so mobile players read cloud edges 2 seconds ahead.)*

### P6 — Dappled Canopy Ascent
- **Location:** Great Tree Spiral & Treehouse Walkways (`z = 282..334`, `x = -24..24`, `y = 0 -> 26 m`; `L8 (0, 282)` -> `L9 (-16, 306, y=10)` -> `L10 (18, 318, y=18)` -> `L11 (0, 332, y=26)`).
- **Taught idea:** **Dappled canopy light** (`-8/s` slow drain). The lower spiral (`L8 -> L9`, `34 m`) teaches forward momentum across leaf-dappled walkways using 3 bright leaf-gap sunpools (`+38/s`) to stay topped off.
- **Twist:** Upper treehouse walkways (`L9 -> L10 -> G6`) face a `36 s` **Eclipse** orbit (`7 s` eclipse darkness at `t = 24..31 s`) plus high Cloud Lane `C4` (`18 s` period). Foto sprints between eclipse phases to pull two fern-canopy pulleys (`S6a (-18, 322, y=14)`, `S6b (16, 304, y=21)`), parting dense boughs to turn fatal `-28/s` deep-canopy shade into permanent sunlit shafts up to `G6`.
- **Switches / Gate:** `S6a` (monotonic bough-part), `S6b` (monotonic bough-part + gate counterweight). Opens `G6 (0, 328, y=24)` (`solverNeeds: ["S6a", "S6b"]`, `gameNeeds: ["S6b"]`).
- **Rushing-fails reason:** Unpaused climb (`~105 m` = `17.5 s` plus switch detours) runs into unparted upper bough shade (`-28/s`) + `C4` cloud pass (`t = 8..14 s`) and dies during the `t = 24..31 s` eclipse (`-42/s`) short of `L10`/`G6`.
- **Softlock-safety note:** `L8`, `L9`, `L10` are spaced `<= 28 m` (`< 4.7 s` run) inside each `29 s` lit eclipse window; `S6a`/`S6b` permanently upgrade shade to `sun`.
- **Rubric:** CL `4` | TT `4` | FF `4` | RP `5` | WI `5` — **Total: 22 / 25** *(Watchpoint: S19 noted Low/Mobile darker Canopy — enforce high-value leaf-gap decal contrast and warm rim-lighting on walkway edges.)*

---

### P6 revised (Dec 16 2026): Canopy Climb to the Crown

> Supersedes the P6 location and lamps above (the orchard now fills z 282-330 and the level is at the 8-light cap).

Status: decided Dec 16 2026 (design control delegated by Paul): the canopy crown is the level goal (the level ends in the trees, the sky temple glimpsed far above); the climb has no lamp (sunpools and sunlit boughs are the rest points); raised walkways per the elevation check below.

#### Where it sits now
- P5 ends at the goal shrine ring, (0, 330), behind the great tree's greybox roots (two 10 m blocks at x ±11, z 318).
- DESIGN.md put the climb at z 282–334 with four lamps (L8–L11). That no longer fits:
  - z 282–330 is now the cloud-gap orchard plus the goal shrine.
  - The level is at the **8-light cap** (Courtyard, Mill, Market, Square, Row, Root, goal shrine, Dawn Shrine). **P6 can add no lamp lights.**
- So P6 moves north of the shrine, z 332–380, and climbs the great tree from the shrine ring.

#### Beat
Foto leaves the shrine ring and climbs a spiral of root-and-branch walkways around the great tree, from y 0 up to the canopy crown.
The false violet sun is low and the canopy is thick, so the light comes only through gaps in the leaves.

### Teach: dappled light (lower spiral, y 0 → 9, z 332–352)
- Under the leaves the walkway is **dapple** (slow drain, -4.5/s at the village rules), not shade. Foto can linger, but the meter still falls.
- Three **leaf-gap sunpools** on the spiral refill him (+sun). The lesson: keep moving from sunpool to sunpool; dapple is survivable but never free.
- Darkened creatures lie on the shaded outer bark, where they fell short. Birds cross only the sunpools' air.

### Twist: the eclipse and the parted boughs (upper walkways, y 9 → 22, z 352–376)
- Act 7's **eclipse** orbit (36 s, about 7 s of darkness) turns every dapple and sunpool dark at once.
- Two **bough pulleys** hang over the walkway. Each is a **sun seal** (the P5 mechanism, shared rule in src/core/sun-act.ts):
  Foto stands under it for 1.2 s of unbroken sun, and it parts the bough above, turning that stretch from deep shade into a permanent sunlit shaft.
- A parted shaft stays bright through the eclipse's edges but not through its core, so the pulleys shorten the dark stretches instead of removing them.
- Both pulleys open the **Canopy Gate** at the crown. Beyond it is the light that leads on toward the sky temple.

### Rushing fails
A no-wait climb runs the dapple stretches and reaches the upper walkway as the eclipse core arrives, with no parted shaft and no ring ahead.

### Softlock safety
- The shrine ring (0, 330) is the only lamp ring. Sunpools are the mid-climb refills.
- Pulleys latch for good (monotonic).
- Eclipse period 36 s and cloud period 18 s divide evenly, so every lit window repeats.

#### Greybox plan (primitives only)
1. **Walkways:** stacked flat boxes (root planks, 2.4 m wide) in a spiral around a trunk cylinder at (0, 356), rising 0.6 m per segment.
   Needs walkable raised surfaces. Check first whether the solver and physics support platforms or ramps above the terrain.
   If not, this is the main engine task for P6.
2. **Dapple:** zones of type dapple over the walkway segments, or leaf occluders overhead that thin the sun to dapple.
3. **Sunpools:** three bright discs where gaps in the leaf occluders let full sun through.
4. **Bough pulleys:** two sun seals (trial 6? trialNum is capped at 5, so reuse or extend the cap), with root-vein conduits to the Canopy Gate.
5. **Canopy Gate:** a gate mover like the Orchard Gate, with its line sealed by nav blockers.
6. **Goal:** move the level goal to the crown, or keep the shrine as the end of P5 and add the crown as the new goal. This is a design choice for Paul.
7. **Lights:** no new lamps. The shrine ring at (0, 330) stays the last lamp.
8. **Creatures:** living ones only in sunpools, darkened ones on the shaded bark, birds only over sunpools.

#### Decisions (Dec 16)
- Crown = level goal; the goal lamp moves to the crown (still 8 lights).
- No lamp on the climb.
- Elevation: the engine and solver already walk box tops and ramps and sample light at the walk height; what was missing was nav height. Added additively (anchors, goal and lamps take an up height; sandbox only, Level 1 data has none). The M2 greybox is a staged ascent of solid root terraces joined by single hops (1.2 m, under Foto's ~1.8 m jump).

#### Former open questions
- May the crown be the new level goal, with the shrine at (0, 330) kept as the last ring?
- Is a climb with no lamp on the way up acceptable, given the sunpools?
- Platforms/ramps: if the engine lacks raised walkways, is a sloped root ramp acceptable as the greybox?

#### Proof plan
Fast probe, then the full village solver with 3 shards (beatable, rushing fails, no softlocks), then verify with Level 1 identical, then a Neon grade of 20 or more.

---

## 5. Orbit Plan Per Act

Orbit transitions crossfade smoothly over `2.5 s` as Foto passes each act's entrance Golden Lamp (`L3`, `L5`, `L6`, `L8`), guaranteeing the player is inside a `4.5 m` sanctuary during every transition.

| Act (`z` band) | `kind` | Concrete Parameters | Gameplay Purpose |
|---|---|---|---|
| **Act 1** (`0..76`) | `swing` | `period: 36`, `azimuth: 105`, `elevation: 34`, `swingDeg: 22`, `tilt: 8`, `unlitLeg: false`, `mode: "pingpong"`, `direction: 1` | Warm ESE dawn sun with gentle sway; keeps windmill sails as the sole fast-moving shadow in P1. |
| **Act 2** (`76..170`) | `path` | `shape: "arc"`, `period: 48`, `azimuthStart: 120`, `azimuthEnd: 240`, `elevationPeak: 54`, `tilt: 12`, `direction: 1`, `litLegs: [[0.0, 1.0]]` | High midday arc pours light cleanly through the greenhouse glass roof (P2) and swings market awning shadows east-to-west across the stalls (P3). |
| **Act 3** (`170..226`) | `path` | `shape: "tiltedCircle"`, `period: 32`, `azimuth: 180`, `elevation: 38`, `tilt: 26`, `direction: 1` (CW), `litLegs: [[0.0, 1.0]]` | Full 360° sky circle turns the `28 m` Bell Tower into a literal sundial; `tilt: 26°` keeps the sun higher in the north so the southern shadow stops at `24 m` (leaving `L5` at `26 m` always safe). |
| **Act 4** (`226..282`) | `binary` | `pattern: "figure8"`, `period: 28`, `azimuth: 210`, `elevation: 36`, `direction: -1` (retrograde Anti-Sun), `evilWindow: [11, 17]`, `drainMul: 1.08` | Escalates with Level 1's returning Anti-Sun in a retrograde figure-8 loop; `28 s` period is an exact `2×` multiple of the `14 s` cloud lanes (`C1..C3`). |
| **Act 5** (`282..334`) | `binary` | `pattern: "eclipse"`, `period: 36`, `azimuth: 255`, `elevation: 28`, `direction: 1`, `eclipseWindow: [24, 31]` | Warm low sunset slanting through the Great Tree boughs; `7 s` periodic eclipse forces intentional sanctuary hops (`L8 -> L9 -> L10 -> L11`) synced `2:1` with `C4` (`18 s`). |

*Constraint check:* All `binary` periods are `>= 18 s` (`28 s`, `36 s`).

---

## 6. Cloud Shade Design & Solver Model

### 6.1 Cloud Lane Specification
Clouds are flat-bottomed pastel low-poly clusters at `y = 22 m` (Act 4) and `y = 34 m` (Act 5), projecting sharp soft-edged ground/walkway shade (`-28/s`) directly below (`shadowOffset` locked to sun azimuth clamped within `±4 m` so ground shadows stay readable over their lane).

| Lane | Act / Puzzle | `z` band (`m`) | Altitude `y` | Dir & Speed `vx` | Cloud Span | Sunlit Gap | Wavelength | Period | `phase0` (`t=0` center) | Orbit Sync |
|---|---|---|---|---|---|---|---|---|---|---|
| `C1` | Act 4 / P5 (Teach) | `234..246` | `22 m` | W→E `+3.0 m/s` | `15 m` | `27 m` | `42 m` | `14.0 s` | `x = -4 m` (occludes `x=0` at `t=0..5 s`) | `1/2` of `28 s` |
| `C2` | Act 4 / P5 (Twist) | `252..262` | `22 m` | E→W `-3.5 m/s` | `18 m` | `31 m` | `49 m` | `14.0 s` | `x = +12 m` | `1/2` of `28 s` |
| `C3` | Act 4 / P5 (Twist) | `264..274` | `22 m` | W→E `+3.5 m/s` | `18 m` | `31 m` | `49 m` | `14.0 s` | `x = -12 m` (`7 s` offset vs `C2`) | `1/2` of `28 s` |
| `C4` | Act 5 / P6 (Twist) | `304..326` (`y>=16`) | `34 m` | W→E `+3.0 m/s` | `16 m` | `38 m` | `54 m` | `18.0 s` | `x = -24 m` (hits center `t=8..14 s`) | `1/2` of `36 s` |

### 6.2 Declarative Solver Expression
Express clouds in the level template as deterministic periodic `movingShadeZones` so the solver models them without physics simulation:

```json
{
  "id": "C1",
  "act": 4,
  "zMin": 234, "zMax": 246, "yMin": -1, "yMax": 20,
  "vx": 3.0, "span": 15.0, "wavelength": 42.0, "phase0": -11.5,
  "drain": "shade"
}
```

- **Occlusion predicate at `(x, z, y, t)`:**
  `isCloudShaded(lane, x, z, y, t) := (z in [zMin, zMax]) && (y in [yMin, yMax]) && (posMod(x - vx * t - phase0, wavelength) < span)`.
- **Exact periodicity guarantee:** Because `period = wavelength / |vx|` strictly divides the active act's orbit period (`LCM(14, 28) = 28 s` in Act 4; `LCM(18, 36) = 36 s` in Act 5), the solver's time-expanded navigation lattice only wraps over one exact `LCM` cycle (`dt = 0.5 s` -> `56` slices in Act 4, `72` slices in Act 5). This allows exact proofs of **Beatable**, **Rushing Fails**, and **No Softlocks** (BFS over `(anchor, switchMask, phaseSlice)`).

### 6.3 M1 Fallback (If `movingShadeZones` Is Not Yet in Solver)
If the M1 solver cannot yet evaluate translating `movingShadeZones`:
1. Set level flag `cloudsAffectSolver: false` in M1; keep overhead cloud meshes visual-only with **shadow casting disabled** in Babylon (zero invisible-shadow desync).
2. Substitute **stationary periodic shade strips** on the exact same `z` bands (`C1..C4`) expressed as timed `blockers` / `custom` phase masks on the existing `14 s` (`5 s` shaded / `9 s` lit) and `18 s` (`5.5 s` shaded / `12.5 s` lit) cycles, rendered in greybox as flat pulsing dark-lavender ground ribbons (`"M1 cloud proxy"`).
3. Verify `Beatable`, `Rushing Fails`, and `No Softlocks` against the proxy strips in M1; swap to true `movingShadeZones` in M2 with identical `period`, duty cycle, and `phase0` so puzzle pacing stays unchanged.

---

## 7. M1 Greybox Build Plan (Primitives Only) & Risks

### 7.1 Primitive Kit & Color Coding
Build strictly with Babylon.js primitives (`CreateBox`, `CreateCylinder`, `CreateSphere`, `CreateDisc`, `CreateGround`) and flat unlit/matte `StandardMaterial` color keys:
- **Terrain & Meadow (`z=0..32`):** Flat `CreateGround` (`140 × 360 m`), thin brown boxes for Level 1 meadow fence, blue strip box for River (`z=38..48`), beige box + railings for Bridge.
- **Lamps (`L1..L11`):** Gold cylinder post (`h=3.2 m`) + glowing gold ground disc (`r=4.5 m`, emissive yellow when lit, dim bronze when unlit).
- **Gates (`G1..G6`) & Switches (`S1a..S6b`):** Tall coral boxes (`w=8 m, h=4 m`, retract downward on open); bright cyan pad/lever boxes with floating emissive indicator pips connected to targets by thin guide rails.
- **Buildings:**
  - *Windmill (`P1`):* Tapered cylinder (`h=16 m`) + 4 thin rotated box sails (`14 m × 2.2 m`) on an animated `TransformNode`; laundry = white box sheets between cylinder poles.
  - *Cottages & Greenhouse (`P2`):* Cream boxes + triangular prism roofs for cottages; **translucent mint boxes (`alpha = 0.35`, `castShadows = false`)** for Greenhouse; reflective silver box for Mirror `S2b`.
  - *Market (`P3`):* Four corner poles + striped coral/cream flat awning boxes that scale/retract along `z` + visible taut rope cylinder linking West/East seesaw awnings.
  - *Bell Tower (`P4`):* Tall central box (`8 × 8 × 28 m`) with `4 m` cut-out arch at base (`y=0..4`) closed by two animated louver boxes (`S4a`).
  - *Great Tree & Walkways (`P6`):* Central tapered trunk cylinder (`r=7 m, h=34 m`), wide green disc canopy clusters (`alpha` cutout / perforated ring meshes for `dapple`), brown plank box ramps spiraling `y=0 -> 26 m` around trunk (`slope <= 16°`), flat box treehouse platforms at `L9`/`L10`/`L11`, distant floating white pyramid silhouette at `(0, 420, y=130)` for the Sky Temple vista.
- **Villagers:** Small matte pastel capsule/sphere silhouettes (`h=1.3 m`, no halos, no text) placeholders only: see section 8. No villager reveals and no reactions to lamps lighting; nothing is revived before the sky temple (NARRATIVE.md).

### 7.2 M1 Execution Sequence (Local Branch Only)
1. **Declarative Level Data (`levels/village/level.json`):** Author `anchors`, `acts`, `orbits`, `switches`, `gates` (`solverNeeds`/`gameNeeds`), `blockers`, `jumps`, `lattice`, and `movingShadeZones` (or M1 proxy strips).
2. **Solver Verification Gate:** Run solver CI locally before building extra props; confirm all 3 proofs pass (`Beatable = true`, `RushingFails = true`, `NoSoftlocks = true`) for every act and full-level run.
3. **Greybox Geometry Pass:** Wire primitive meshes to the exact declarative coordinates from `level.json` (single source of truth—no hand-drifted mesh positions).
4. **Act-by-Act Playtest (Desktop + Mobile Low Preset):** Measure minimum light margin per puzzle (target `>= 25` on intended line, `0` on rush line) and verify shadow visibility on Mobile/Low quality (S19).
5. **Save & Report:** Commit to local design branch only; **do not push to live**.

### 7.3 Key Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Mobile/Low Canopy too dark (S19)** | Unfair deaths in P6 dapple/shade transitions. | Guarantee `>= 35%` luminance contrast between `dapple`, `shade`, and `sun` decals on Low tier; add subtle warm ground-ring cues on leaf-gap sunpools. |
| **Cloud vs. Orbit phase drift** | Unwinnable or unsolvable gaps in P5/P6. | Lock all cloud periods as exact divisors of act orbit period (`14 s | 28 s`, `18 s | 36 s`) driven from a single `levelTime` clock. |
| **Bell-Tower shadow clips `L5` or moves too fast** | Cheap hits on plaza entry or uncatchable dial chase. | Set `tiltedCircle` `tilt = 26°` so south shadow terminates at `24 m` (`L5` sits at `26 m`); at `r = 18 m`, `32 s` period = `3.5 m/s` vs. Foto's `6.0 m/s` (generous overtake margin). |
| **Coupled awning pulley (`P3`) reads as broken** | Player pulls `S3b`, sees East close, gets confused without text. | Render a thick contrasting overhead rope + spinning pulley wheel visibly linking West & East awnings; frame both stalls in camera from the Sun Fountain. |
| **Spiral Great Tree camera occlusion (`P6`)** | Trunk hides Foto or upcoming shade gaps during climb. | Keep walkway radius `r = 11..18 m` outside trunk (`r = 7 m`), widen outer camera pull-back in Act 5, and place `L9`/`L10` on protruding bough overlooks. |
| **Greenhouse glass shadow leak (`P2`)** | Babylon shadow generator accidentally casts shade from glass walls. | Explicitly exclude greenhouse glass meshes from `ShadowGenerator.addShadowCaster` and unit-check `lightAt(22, 108) == sun` in solver/runtime parity test. |


---

## 8. Creatures (Paul, Dec 15 2026, 7:32-7:36 PM): the darkened, the frightened, and the Hush Lamp

Paul: "There should be darkened creatures scattered about in the darkness, and scared alive creatures around the lamp posts.
One lamp post should be darkened (it went out) and it should have a cluster of darkened creatures that were huddled there."
"Darkened means they look dead btw."

**Story frame (Paul, 7:36 PM): the village is a passage, not a rescue.** Foto is travelling through. The puzzles are about getting
through safely, not about saving the village. Nothing is revived or relit as a reward in this level. The darkened creatures come back only at
the end of the game, when Foto reaches the sky temple and gives himself to rekindle the flame.

All creatures are silent, like every spirit. None of them is a hazard, and none of them is in the solver: they are flavour only, with no nav blockers,
`isPickable = false` and a radius under 0.4 m.

### 8.1 Darkened creatures (shade-claimed, look dead)
- **Where:** scattered through the shaded areas: Cottage B's gable shade (z 104-126), the north arcade behind the bell tower
  (z 205-218), the orchard cloud lanes (z 234-274), and the trunk hollows (z 282-292). About 14 of them, in groups of 1-3, never inside a lit lamp's 4.5 m ring.
- **Look:** lifeless, but gentle enough for the dreamy tone. They are drained of colour (desaturated grey-lavender `#8E8A94`), with no glow (emissive 0)
  and no particles. They are completely still: curled, slumped on their side, or tucked nose-to-tail where they fell. Small soft forms
  (0.3-0.6 m), so they read as "the light went out of them", not as threat or gore. They make no sound and don't move.
- **Greybox placeholder:** a grey squashed sphere (body) plus a smaller head sphere tilted down, lying on its side.
  Mesh name `Creature_Dark_N`, material `CreatureDark` (diffuse #8E8A94, specular 0, emissive 0).

### 8.2 Frightened living creatures (around the lit lamps)
- **Where:** pressed into the light of every lit lamp: 3-5 per lamp, inside the ring (r 1.2-3.8 m), facing out at the dark.
- **Look and behaviour:** soft pastel colour with a faint warm rim glow (never indigo). Huddled. They **watch Foto** (heads turn to track him),
  **flinch** as he passes within 3 m (a 0.3 s squash), and they never leave the light (8.5). They make no sound, and there is no rescue beat.
- **Lamp rule:** no shadow of any kind inside the ring, contact shadows included (lamp no-shadow plugin + look-polish clamp).
- **Greybox placeholder:** a pastel sphere plus a head sphere, `Creature_Live_N`, upright, with a head yaw toward Foto.

### 8.3 The Hush Lamp (a memorial, stays dark)
- A lamp post on the bell-tower square's north side **(0, 230)** that went out before Foto arrived. It stays cold and grey for the whole level:
  no glow, no ring, no refill, **not a checkpoint and not a switch**. Around its base, **7 darkened creatures** lie curled toward the post where
  they huddled as it failed. It is a quiet memorial that foreshadows what is at stake, and is only resolved at the end of the game.
- The draft's L6 checkpoint is the **Row Lamp (0, 208)**, a normal lit lamp at the south mouth of Weaver's Row (section 9), so Act 4 still has its rest and rekindle point. The Hush Lamp stands inside the row, where its creatures fell short of the light.
- **Lit lamps** stay what they are in Level 1: rest and rekindle points, not puzzle rewards.
- Engine work: the switch-lit lamp (`litBy`) is **dropped**. Nothing needs it.

### 8.4 P4 twist (override)
P4's bell-tower beam no longer relights anything. In the twist, Foto turns the tower's top mirror (S4b) so the cross-beam strikes the **sun-sealed root
door** in the great tree (G5, z 280). The door opens onto the canopy climb. Gate G5 in data: `gates[] { id: 'rootDoor', trial: 'P4',
solverNeeds: [S4a, S4b], gameNeeds: [S4b] }`, so the solver proves it Beatable, Rushing Fails and No Softlocks like every gate.

### 8.5 World rule (Paul, 7:37 PM): "Remember that nobody can survive long in the shadows or the shade."
- **Living creatures never leave the light.** They stay inside lit lamp rings and sunlit patches, watch Foto go, and flinch at the shade's edge.
  They never follow him (this replaces the "trail him" idea in 8.2).
- **Darkened creatures lie where they fell short of the light:** just outside lamp rings (5-7 m from a post), along the routes between lights,
  and in the Hush Lamp cluster.
- **Nothing alive idles in shade anywhere:** no ambient critters and no birds. Birds fly through sunlit air only.
- Foto already obeys the rule through the drain.
- **Test:** every `Creature_Live` placement in level data must be inside a lit lamp's ring (r <= 4.5 m * 0.85) or a declared sunlit patch
  (`dressing.sunPatches`). Every `Creature_Dark` placement must be outside every lit ring. This check runs in `check:levels`.

## 9. M1 greybox timing beat: Weaver's Row (Dec 15 2026, run 3)

The M1 greybox has no clouds or per-act orbits yet, so the solver's **Rushing Fails** check needed one honest timing beat built
from what exists: buildings that cast real shade under the level's sun.

- **Layout:** a 6 m lane (`x = -3..3`, `z = 214..262`) between the tall east row-houses (`rowHousesE`, 14 m) and the low west
  orchard wall (`orchardWallW`, 3.2 m). The **Row Lamp (0, 208)** sits at the south mouth; the **Root Lamp (0, 268)** at the north end.
  The dark **Hush Lamp (0, 230)** and its 7 curled creatures lie inside the row.
- **Taught idea:** the morning sun stands low in the north-east, so the row-houses throw the whole lane into shade. From the Row Lamp,
  Foto watches the shadow line and goes when the sun swings over the roofs and the lane lights up. 48 m of shade is lethal on foot or sprinting.
- **Why it reads:** the creatures that tried to cross early lie in the lane. No text needed.
- **Solver (`scripts/solver-l1.mjs --level=village`):** Beatable with one wait at the Row Lamp; walk-no-wait, sprint-no-wait and
  no-mechanics all fail; softlocks are checked from every checkpoint. Buildings now occlude the sun in both game and solver
  (before this they only cast render shadows).
- **Later:** P4/P5 replace this with the bell-tower sundial and cloud lanes once per-act orbits and moving cloud shade are in the solver.
- **Nav:** each building blocks along its long side with parallel capsules tiling its short side (0.6 m pad), so no blocker reaches
  past its box, and the great-tree trunks leave an 8 m root path on `x = 0`.

