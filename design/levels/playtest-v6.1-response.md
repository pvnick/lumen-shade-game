# Level design response to the v6.1 playtest report

Source: `b3d8394:playtest/REPORT_v6.1.md`, read-only. The playtest branch was not checked out or changed.
Base build: `b405bee`. All solver runs used a scratch copy of the game in `lumen-design-notes/sandbox-variants/`, switched
by URL flags. `/workspace/shade-game` was not touched. The flags, harness and logs are in `design/levels/variants/`.

Binding rules for everything here: **warn before danger · fast and fair failure · teach alone before combining · one clear
catch per puzzle · false light always readable as false.** Predator and mimicry dressing must never hide or blur any
readability cue listed below. The dark can *look* like a hunter, but the rules stay exactly as predictable.

## 1. Dead waiting

### 1a. The Drifting Isles: a second lamp on the Shadow Fin island

- **Change:** add `h.lamp(10.5, 12, 44.5, 'shrine', 'Fin Lee Lamp', [1.4, 0])` after the Skyhearth lamp in `L4.build`.
  It sits on the low island (C) in the lee of the Shadow Fin, 1.5 m from node `Cc` and 2.5 m from `Cw`. It is clear of
  the fin (x 17–19.5) and the rope-bridge heads.
- **Why:** today Foto waits up to 4 times at 1× with no lamp after the one-way drop (`Ane`, `Cw`, `Cw`, `Cc`, `Cn`). The
  lamp turns that into one 12× time-lapse wait. It is also a checkpoint after the drop, which is the playtester's other
  suggestion (in place of cutting drain to 14–16/s).
- **Story dressing:** a ward the dark circles but can't enter. It's the first place on the Isles where Foto is safe below
  the clouds.

| Isles (solver, 2-cycle horizon) | Baseline b405bee | With Fin Lee Lamp |
|---|---|---|
| Default solve | 66.1 s game, minM 77 | **65.7 s, minM 100** |
| Waits on the route | 7 waits, mostly at 1× with no lamp | **1 lamp wait (12×) at `Cc`, then short at `Cn`** |
| Margin 15 / 25 | pass / pass | **pass / pass** (minM 100) |
| Rush, rush sprint | fail / fail | **fail / fail** |
| Soft-lock audit | — | **36 runs (3 checkpoints × 12 times), 0 soft-locks**, longest 168 s |

The catch is unchanged: the second bridge only forms once the sun clears the Shadow Fin (f ≈ 0.475). The lamp just lets
the player wait for it in comfort.

### 1b. Temple of the Sundial: overlapping gate windows

- **Change in `L3`:** `HALF` goes from 0.06 to **0.12**. The North (noon) stone moves from f 0.50 to **0.42**, and the
  East (evening) stone from 0.70 to **0.62**. The West stone stays at 0.31.
- **Windows:** West 0.19–0.43, North 0.30–0.54 (still needs the dawn lever), East 0.50–0.74.
  West∩North = 0.30–0.43 and North∩East = 0.50–0.54, so the best route chains gate to gate instead of parking at a shut
  gate.
- Events, sundial marks and the hour-stone placement (`Math.PI * g.f`) are all derived from `GATES`, so the stones and
  marks move with the data. Art should check that the moved stones still sit cleanly on the court floor.
- `startOK` stays at f 0.10–0.30. That's still correct and conservative, since the west window is now wider.

| Temple (solver) | Baseline b405bee | HALF 0.10 only | HALF 0.12 only | **Chosen: HALF 0.12, N 0.42, E 0.62** |
|---|---|---|---|---|
| Default solve | 80.7 s, minM 70 | 73.9 s, minM 61 | 71.0 s, minM 71 | **59.0 s, minM 68** |
| Margin 15 / 25 | pass / pass | pass / pass | pass / pass | **pass / pass** |
| Rush / sprint / from f 0.10, 0.20, 0.30 | all fail | all fail | all fail | **all fail** |
| Soft-lock audit | 28 runs, 0 | 28 runs, 0 | 28 runs, 0 | **28 runs, 0** (longest 167 s) |

(Audit: 2 checkpoints × 2 lever states × 12 times. Maze-start samples outside `startOK` are skipped, because the game
moves those respawns to the next morning.)

The route is 27% shorter. What waiting is left (about 15 s at the noon gate after the lever) should be covered by
Coder's "hold E in any sunlit spot to skip to the next mark" from the report, which auto-stops 3 s early. The puzzle's
catch is unchanged: pull the dawn lever while the west gate is open, then follow the gnomon.

## 2. Intro cards: a title plus one hook line

Teach the rest in the world: one opening camera glance at the moving shadow, gnomon or beam, and hints only after
20–30 s with no progress. Clock and drain stay frozen until the first input (Coder, report item 2).

| Level | Card hook line |
|---|---|
| Tutorial: First Light | *Where the sun touches, Foto lives. Where it doesn't, something feeds.* |
| The Sunlit Vale | *Every shrine in the Vale has gone dark. Carry the light from lamp to lamp.* |
| Elder Canopy | *The forest floor drinks whatever falls. Keep to the high boughs.* |
| Prism Hollow | *One sunbeam, two doors. It cannot hold both.* |
| Temple of the Sundial | *The gnomon's shadow opens each gate in turn. Read the hour before you walk.* |
| The Drifting Isles | *A bridge lives only while its anchor sees the sun. Watch the clouds.* |
| D1 The Hourpipe Gallery | *The pipes pour sunlight one hour at a time. Move when the next one wakes.* |
| D2 Gloamcap Hollow | *By day the Gloam starves the light. At dusk the moonpetals open. Trust only the silver.* |
| D3 The Rimeglass Crevasse | *Aim the sleeping sun-eye before you leave. When it wakes, you will be gone.* |

Each line names the one catch and stays in the Counter-Sun voice (the dark feeds, light is what's true). None names a
philosophy or explains the rules in full. The longer text in each def's `intro` becomes the **20–30 s stuck hint**.

## 3. Prism Hollow redesign: "One sunbeam, two doors"

**Problem:** only 1 of 16 crystal settings ever opened the door, so play was cycling F until it worked.

**Redesign:** two ways into the Heart chamber, each behind its own crystal door, each held by its own sun-lock. The one
beam can serve only one of them:

```
###########   z=13
###GGGGG###   12  G  Heart chamber (open roof, lit: see art.md)
#REGGGGG###   11  R  west sun-lock, E west crystal door ("Long Way" door)
#.###D#####   10  D  east crystal door ("Short Way" door)
#.###.#####    9
#.###.#####    8  x=1: the LONG WAY (12 cells; lit by the beam when routed up it)
#.###.#####    7  x=5: the SHORT WAY (dark shaft, 5 cells; no skylight)
#.###.#####    6  (the old skylight well at (1,6) is kept)
#.###.#####    5
#Q...P...R#    4  Q foot prism (new), P prism, R east sun-lock (holds D)
#####.#####    3
#L...K..###    2  K sun-eye, L Prism Gate Shrine (moss-lit hall)
#S......###    1  S start
###########
```

- **Hold the door (Short Way):** eye N, prism P **E** onto lock R. Door D holds for the whole high-sun window
  (f 0.325–0.677). The shaft to it is dark: a short sprint that costs about a third of Foto's light. This works with
  **Q in any of 4 facings**.
- **Light the route (Long Way):** eye N, P **W**, foot prism Q **N**. The beam runs up the whole west passage, lighting
  it, and ends on lock R2, which holds door E. It's safer per step but longer, and it takes one more crystal turn.
- **Valid settings: 5 of 64** (eye × P × Q), up from 1 of 16. There are two genuinely different plans.
- **Wrong choices read clearly in the world:** P **N** lights the Short Way shaft but leaves door D shut and its lock
  dark. P W with Q in the wrong facing visibly dead-ends the beam on a wall.
- **Sightline (report item 3):** from the moss hall, the sun-eye, P and lock R sit in one line along row 4. Each door
  frame glows only while its own lock is lit, so cause and effect is visible from the crystal.
- **Catch (one):** one sunbeam cannot both light your way and hold your door. Choose.

| Prism (solver, 2-cycle horizon) | Baseline b405bee | **Redesign** | Long Way forced (lock R removed) | Short Way forced (Q removed) |
|---|---|---|---|---|
| Default | 59.6 s, minM 3 | **35.1 s, minM 34** (Short Way) | 40.0 s, minM 3 | 35.1 s, minM 34 |
| Margin 15 | 60.1 s, minM 26 | **35.1 s, minM 34** | 40.6 s, minM 18 | 35.1 s, minM 34 |
| Margin 25 | 60.1 s, minM 26 | **35.1 s, minM 34** | 41.1 s, minM 38 | 35.1 s, minM 34 |
| Rush / rush sprint | fail / fail | **fail / fail** | fail / fail | fail / fail |
| No crystal turns (act:false) | fail | **fail** | fail | fail |
| Soft-lock audit | — | see below | — | — |

Tradeoff in numbers: the Short Way is about 5–6 s faster and spends about a third of the meter in the dark shaft. The
Long Way is slower, needs an extra turn, and can finish with more light (minM 38 at margin 25). The "forced" variants
show that each plan solves on its own.

**Soft-lock audit of the redesign:** see `variants/var-prism3-audit.log` (2 checkpoints × all 64 crystal states ×
2 start times: f 0.00 night and f 0.45 midday). The result is in the commit message and the Coder list (C8).

**Earlier attempt, kept for the record (`var=prism2`, rejected):** a head prism at the tunnel top re-aimed the tunnel beam
onto a lock under the door. It solved (38.6 s) and had more than one setting, but the beam lit the route *and* held the
door at once, so there was no real tradeoff.
