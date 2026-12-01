# Lumen v6.1 baseline level audit

Read-only audit of the working source at `/workspace/shade-game` (live: https://lumen-shade-game.pvnick.workers.dev).  
No repo files were modified. Scratch output lives in `/workspace/lumen-design-notes/`.  
Solver and official tests were re-run against `http://localhost:8765/` (already serving this copy) on **Monday, Nov 30, 2026, 10:50–10:56 PM ET**.

## 1. Source and git

- `/workspace/shade-game` is present and is the v6.1 working tree (`README.md` titles “Lumen v6.1: no soft-locks, day cycles, dreamy textures”). It is **not a git repository** (no `.git`).
- The public GitHub API for `github.com/pvnick/lumen-shade-game` returned 404 (likely private); this audit did not clone, commit, or push.
- A separate checkout exists at `/workspace/lumen-repo` (remote `origin` = that GitHub URL). Its last commit is `129fa0a` **Lumen v6: danger telegraphs, fast respawn, tutorial**, dated **Mon Nov 30, 2026, 9:38:53 PM ET**. `levels.js`, `solver.js`, and `main.js` in that checkout differ from `/workspace/shade-game`. This audit describes the **v6.1 working copy**, which is ahead of that commit.

## 2. Level data format

Levels are **JavaScript defs**, not a data file. All puzzle mazes live in `levels.js`. The Vale prologue is built in `main.js` as world `W0`; `LEVELS[0]` is metadata only.

```js
export const LEVELS = [
  { id: 'vale', name: 'The Sunlit Vale', sub: 'The original journey to the Sun Beacon' },
  LT, L1, L2, L3, L4,   // First Light, Elder Canopy, Prism Hollow, Temple, Drifting Isles
];
```

Index in `LEVELS` is the `?level=` / `__game.enter(i)` / `__game.solve(i)` index. The start-screen menu order is `[1, 0, 2, 3, 4, 5]` (tutorial, Vale, then mazes 1–4). Display names: “Prologue: The Sunlit Vale”, “Tutorial: First Light”, then “1. The Elder Canopy” … “4. The Drifting Isles”.

Each maze def (an IIFE) typically has:

| Field | Role |
|---|---|
| `id`, `name`, `sub`, `goalName`, `intro`, `outro` | Identity and cards |
| `day`, `night`, `startF` | 160 s day / 40 s night on every maze; start fraction of the day |
| `rules` | `{ shade, night, dapple, sun }` meter rates (per second) |
| `theme`, `marks`, `events` | Sky/fog; sundial hour marks; timed HUD events |
| `start` `[x,y,z,yaw]`, `bounds`, `floorY?`, `killY?` | Spawn and world limits |
| `swInit()`, `swAffectsLight?` | Switch vector (levers, crystal facings) |
| `build(K, w)` | Geometry, lamps, colliders, occluders, `w.nav`, interactables |
| `apply(w, K, t, instant, sw)` | **Pure** world logic from `(time, switches)` — doors, beams, bridges, clouds |
| `reset`, `tick`, `light?`, `startOK?` | Reset, per-frame hints/telegraphs, extra light (beams/moss), entrance time window |

**Nav graphs** (required by the solver):

- Grid mazes (First Light, Prism, Temple): ASCII `MAP` (`#` walls; letters for start/goal/lamp/lever/crystals/gates), `CELL = 5`, `buildNavGrid()` — one node per floor cell, 4-neighbour walk edges, optional `acts` and `doorGate`.
- Elder Canopy and Drifting Isles: hand-built graphs (walk / climb / drop; `gate`, `gateName`, `gateAll` for bridges that can fade underfoot; `one: true` for one-way edges).

Worlds are built lazily at `x = 1000 · i`. Sun rises in the east (`+x`), arcs through the southern sky (`-z`), sets in the west. `f` is the fraction of the day (0 dawn, 0.5 noon, 1 dusk). After dusk the 40 s night drains like deep shade (`rules.night = rules.shade` on mazes); only lamps are safe. Timed windows recur each day.

## 3. How to run the solver and tests

The solver (`solver.js`) is an in-browser earliest-arrival search over `(node, switch state, 0.5 s time bucket)` with Pareto labels `(time, luminescence)`. It uses the game’s own sun-exposure rays, lamp radii, drain/refill rates, gates, and `def.apply` / `def.light`. Time wraps modulo the day+night cycle. Default walk speed is 5.6 m/s (climb 4.2). Default horizon is `tEnd = day * 0.985` (end of the first day, not through the night). Default floor is `margin` 0.5 (almost dark).

**In the browser console** (game loaded):

```js
__game.solve(i, opts)   // i = LEVELS index (1–5 for mazes)
__game.naive(i)
```

Useful `opts`: `margin` (never let the meter fall below N), `wait: false` (rush; first arrival only, no loitering), `act: false` (no levers/crystals), `ban: ['NodeName']`, `tEnd`, `t0`, `start` (nav node index), `sw0`, `m0`, `speed`, `waitStep`, `maxExpansions`.

**From the shell** (puppeteer-core + headless Chrome/SwiftShader; run in `/workspace/shade-game-tests`, which links `node_modules` → `/tmp/tnpm/node_modules`):

```bash
# serve the game (already up on 8765 in this environment)
python3 -m http.server 8765   # from /workspace/shade-game

node lv.mjs <level> solve[,shot] [url]   # default + margin 25 must solve;
                                         # rush, no-act, and route bans must fail
node audit.mjs [1,2,3,4,5] [N=20] [url]  # soft-lock: every lamp/start × switch × N times of day
node missed.mjs <level> [url] [overstay] # miss a window, die, replan, finish with real physics
node replay.mjs <level> [margin] [url]   # drive the margin-25 plan with real controls
node flows.mjs [url]                     # v6.1 regression flows (checkpoints, lamps, Vale rest, …)
```

`lv.mjs` level indices are 1–5 (it does not test the Vale). Extra assertions: First Light must fail with `tEnd: 0.55 * 160` (west path not open yet); Elder/Prism/Temple must fail with `act: false`; Isles must fail with `ban: ['Ane']` (forces the storm path) and with `ban: ['Aw'], tEnd: 0.4 * 160` (too early for the eastern drop route).

**What the solver checks**

- **Solvable:** a path from start (or a checkpoint) to the goal that never drops the meter to `margin`.
- **Rushing fails:** `wait: false` (even at speed 9) and `naiveCheck`’s sprint along the shortest geometric route.
- **Required interactions:** `act: false` when a lever or crystal is mandatory.
- **Soft-locks:** `audit.mjs` asks whether every checkpoint × switch state × time of day can still reach the goal within two more cycles (waiting through night allowed). `def.startOK` moves a lamp-less entrance respawn to the next legal dawn if the current hour cannot finish.

The Vale has **no nav graph**. `__game.solve(0)` throws (`Cannot read properties of undefined (reading 'nodes')`).

## 4. Level catalog (menu / intended play order)

Drain rates below are per second. Times are solver clock (day fraction `f`, seconds of day). `minM` is the lowest luminescence on the plan.

### 0 — Prologue: The Sunlit Vale (`vale`)

| | |
|---|---|
| Size | Bounds 100 × 242 m (`[-50, 50, -88, 154]`). Start `(0, 0, -77)`, goal Sun Beacon at `(0, 0, 140)` (~217 m north). |
| Time / rules | Day **240 s**, night **70 s**, start `f=0.13`. Shade 10, night 7, dapple 2.5, sun 30. |
| Lamps (7) | Village Gate, Market Square, Forest Edge Shrine, Canopy Lantern (platform respawn), Hollow Shrine, Ruin Gate Shrine, Heart of the Ruins. |
| Mechanics | Open-world light management; lamps as checkpoints; **rest at a lamp until dawn** (Vale-only); climbable giant trees and canopy bridges (one **fallen** — drop, cross, climb the next trunk); sunken ruins whose corridors change with the sun; optional long trip through deep-shade flanking woods. No levers/crystals/gates as formal switch state. |
| Teaches | The core fantasy at landscape scale: stay in the light, use lamps, read the moving sun, and handle 3D traversal. First introduction to climbing and a multi-region journey. |
| Solver | **None** (no `w.nav`). Not covered by `lv.mjs` / `audit.mjs`. |

### 1 — Tutorial: First Light (`first-light`) — `LEVELS[1]`

| | |
|---|---|
| Size | 7 × 11 cell grid, CELL 5 m; bounds ~34 × 54 m. 21 nav nodes, 20 walk edges. |
| Time / rules | Day 160 / night 40, start `f=0.08`. Shade **24**, night 24, dapple 3, sun 30 (harshest shade drain in the game — tanking the dark path is impossible). `startOK`: `f` in 0.05–0.40. |
| Lamps | Dawn Shrine (hall between the two paths). |
| Mechanics | A tall stone spine with two covered side paths. East-path roof is open on the east (lit at dawn, falls into shade at **f=0.43**). West-path roof is open on the west (comes into sun at **f=0.5725**). One lamp; press **E** to wait. No switches. Staged hints walk the player through the lesson. Goal: First Bloom. |
| Teaches | Sun vs shade, the moving sun, and waiting at a lamp. The only “new player” maze. |

**Solver (fresh run, 10:50 PM ET)**

| Check | Result |
|---|---|
| Default | **Solvable.** Arrive t=95.8 s, f=0.599, minM **21**, 1534 expansions, 98 ms. Go to the lamp, wait until f=0.543, then take the west path (meter dips to 21 just as the path starts to light, then recovers to 91 at the goal). |
| `margin: 25` | **Solvable.** t=96.7 s, f=0.604, minM **43**. Same idea; waits a few seconds longer. Plan includes some back-and-forth on the east path (solver artifact). |
| `wait: false` / speed 9 | **Fails** (as required). |
| `tEnd: 88` (f=0.55, before the west path opens) | **Fails** (as required). |
| Naive rush | Shortest path 95 m, 4 walls in a straight line. Rush “goes dark at (1,2) after 10 s (f=0.14)” — the west path is still in shade. |

### 2 — 1. The Elder Canopy (`elder-canopy`) — `LEVELS[2]`

| | |
|---|---|
| Size | Bounds ~88 × 122 m. 8 giant platform trees (A–H). 122 nodes, 336 edges (walk / climb / drop). |
| Time / rules | Day 160 / night 40, start `f=0.12`. Shade 12, night 12, dapple 2.5, sun 30. Events: east bridges fall into shade at f=0.42; west bridges come into the sun at f=0.58. |
| Lamps | Rootlamp (start tree A), East Bough Lantern (tree F). |
| Mechanics | **Elder wall** (colossal trees) casts a shade that lies west in the morning and swings east in the afternoon. Rope bridges between platforms. Heartwood (goal tree H) is thorned — not climbable. The old east bridge G–H has fallen. The D–H **branch-bridge is a drawbridge**, raised until the **root-bell lever** on far tree G is pulled (`F`, one toggle). Floor is deep gloom; trunks A–G are climbable (one-way up from the south, drop off corners). Goal: Heartbloom. |
| Teaches | Combines the tutorial’s “wait for the sun to swing” with a lever, a moving shade wall, and 3D canopy traversal. The floor is a risky alternative, not the intended route. |

**Solver**

| Check | Result |
|---|---|
| Default | **Solvable.** t=97.5 s, f=0.61, minM **34**, ~23.5k expansions, ~3.0 s. Path stays on platforms: run the sunlit east side to G, pull the lever (f=0.21), return to A>B, wait until f=0.50, then cross the west/north canopy to the drawbridge and Heartbloom (finish at 90%). |
| `margin: 25` | **Solvable.** t=98.1 s, f=0.613, minM **41**. Extra short wait at Cc2 (f=0.543–0.555) while crossing into afternoon shade. |
| `wait: false` / speed 9 | **Fails.** |
| `act: false` | **Fails** (~27k expansions, ~5.4 s) — the drawbridge never comes down. |
| Naive rush | “No route: the way is shut at the start.” Pretending the bridge is already down, rush “goes dark at H>D after 10 s (f=0.18)” — morning shade on the west approach. |

### 3 — 2. Prism Hollow (`prism-hollow`) — `LEVELS[3]`

| | |
|---|---|
| Size | 11 × 14 cell grid, CELL 5 m; ~55 × 70 m. 44 nodes, 53 edges. |
| Time / rules | Day 160 / night 40, start `f=0.12`. Shade **8**, night 8, dapple 3, sun 30 (slow dark-tunnel drain; you are meant to walk in beams / moss, not sprint the gloom). `swAffectsLight: true`. Sun-eye is lit from **f=0.325** (and later leaves). |
| Lamps | Prism Gate Shrine (entry hall). |
| Mechanics | Roofed crystal cavern; sun only through **skylight wells**. A **sun-eye** (4 facings, `F` to cycle) catches the well when the sun is high enough; a **prism** (4 facings) bends the beam. A beam is walkable light (`def.light`). A **sun-lock** the beam strikes opens the crystal door, **only while the beam holds**. Entry-hall **glowing moss** is dappled light (0.45 — slow drain, not deep shade). Goal: Heart Prism. |
| Teaches | Player-aimed light (crystals), beams as paths, and a door that is a timed window *you* help create. First (and only) use of `swAffectsLight`. |

**Solver**

| Check | Result |
|---|---|
| Default | **Solvable, but nearly lethal.** t=78.8 s, f=0.492, minM **3**, ~33k expansions, ~3.8 s. Turn sun-eye and prism early, wait for the well, then commit down the beam/lock corridor and finish with 3% light. |
| `margin: 25` | **Solvable.** t=79.3 s, f=0.495, minM **26**. Turns the prism first, waits at (1,7) before the last dash. This is the plan a human should follow. |
| `wait: false` / speed 9 / `act: false` | All **fail** (crystals and waiting are required). |
| Naive rush | Way shut at the start. Rush hits “door shut at (5,10)D (f=0.19)”. |

This is the sharpest **execution spike** in the set: the earliest-arrival path is a near-death run, even though a minM 26 plan exists only half a second later.

### 4 — 3. Temple of the Sundial (`sundial-temple`) — `LEVELS[4]`

| | |
|---|---|
| Size | 19 × 10 cell grid, CELL 5 m; ~95 × 50 m. 68 nodes, 102 edges. Gnomon cell is blocked in the nav (`O` → `#`). |
| Time / rules | Day 160 / night 40, start `f=0.16`. Shade 10, night 10, dapple 2.5, sun 30. `startOK`: `f` in 0.10–0.30 (must still be able to catch the west gate this morning). |
| Lamps | Noon Shrine (north wing). |
| Mechanics | Three **sun-gates** open only while the gnomon’s shadow lies on their hour stone (±0.06 day ≈ **19 s**): West/dawn **f=0.31**, North/noon **f=0.50**, East/evening **f=0.70**. The North gate is also sealed until the **dawn lever** in the dark West Keep is pulled. The Court of Hours has **east-facing louvres** — light only until late morning (phi test; court falls into shade after ~f=0.43). Goal: Sun Altar. |
| Teaches | Planning a whole day around hard timed doors, a lever in the dark, and a space that is safe only in the morning. Sundial HUD hour marks are first-class here. |

**Solver**

| Check | Result |
|---|---|
| Default and `margin: 25` | **Same safe plan.** t=106.3 s, f=0.665, minM **70**, ~6–7k expansions, ~0.9 s. Wait for the west gate (f=0.256), enter the Keep, pull the lever (f=0.282), cross the court, wait out the failing louvres (to f=0.43), pass the noon gate, wait for the east gate (f=0.642), walk to the altar (finish at 73%). |
| `wait: false` / speed 9 / `act: false` | All **fail**. |
| Naive rush | Way shut. Rush hits “North (noon) gate shut at (10,6)n (f=0.18)”. |

Comfortable meter; difficulty is scheduling, not survival.

### 5 — 4. The Drifting Isles (`drifting-isles`) — `LEVELS[5]`

| | |
|---|---|
| Size | Bounds 140 × 170 m. 7 isles at two heights (20 m and 12 m). 22 nodes, 22 edges. `killY: 4` — falling into the cloud sea is death. |
| Time / rules | Day 160 / night 40, start `f=0.12`. Shade **22**, night 22, dapple 3, sun 30 (almost as harsh as the tutorial; the western storm path is unaffordable). Second light-bridge forms when the sun clears the Shadow Fin at **f=0.475**. |
| Lamps | Skyhearth (start isle). |
| Mechanics | **Light-bridges** are solid only while their **sun-anchor** crystal is in sunlight (`gateAll: true` — they can fade underfoot). Drifting analytic **clouds** occlude the first anchor. A **Shadow Fin** hides the second anchor from the eastern sun until afternoon. The western way sits under a permanent **storm bank** (long, fully dark). The eastern way starts with a **one-way drop** (Ane → Cw). No switches. Goal: Zenith Bloom. |
| Teaches | Timing routes that can vanish under you, irreversible drops, reading clouds and a shadow-caster, and a tempting false path. Climax of “the world is the clock.” |

**Solver**

| Check | Result |
|---|---|
| Default and `margin: 25` | **Same plan.** t=85.3 s, f=0.533, minM **77**, ~1.2k expansions, ~40 ms. Wait out the first cloud at the start lamp / Sn, cross light-bridge 1, wait at Ane, drop to the low isles, wait for the Fin to clear (f=0.477), cross light-bridge 2, climb to the Zenith isle. Meter stays high (the 77% dip is a short pre-bridge wait in the open). Some Cw↔Cc shuffle is a solver artifact. |
| `wait: false` / speed 9 | **Fails** (3 expansions) — the first bridge is not up yet. |
| `ban: ['Ane']` | **Fails** — the western storm path is not a hidden budget route; it is a trap. |
| `ban: ['Aw'], tEnd: 64` | **Fails** — too early for the eastern drop / second bridge. |
| Naive | Shortest geometric route is the western isles (135 m) with no straight-line walls. Rush actually takes the eastern drop and hits “light-bridge 2 shut at Ds (f=0.16)”. |

## 5. Difficulty curve

Intended loop: **teach (First Light) → reinforce in the open (Vale) → combine (Elder) → new verb (Prism) → day-planning (Temple) → climax timing (Isles).**

That shape is mostly right, with a few gaps and one spike.

**What works**

- First Light is a clean single-idea tutorial. The brutal shade 24 rate forces the lesson. Rush and early-finish tests prove the west path is not a shortcut.
- Elder reuses “wait for the sun to swing west” at a larger scale and adds one lever. Shade 12 makes the gloom floor a warning, not a soft alternate win. Lever and wait are both mandatory (`act: false` / `wait: false` fail).
- Temple is the fairest “hard” maze: minM 70, three readable windows, a dark-keep lever, and morning-only court light. It is about planning, not a tight meter.
- Isles has a generous meter (minM 77) if you wait, and a deliberately unwinnable western trap. `gateAll` light-bridges and the one-way drop are a good finale.
- Every maze is solvable in one day from the designed start. Rushing without waiting always fails, even at sprint speed. That is the right design contract for this game.

**Gaps and spikes**

- **Jump into Elder if the Vale is skipped.** Menu order puts Vale after the tutorial, but Play starts at the first unsolved maze and Vale is optional. Elder immediately combines levers, climbing, a moving shade wall, and a large 3D graph. There is no small “pull one lever in the sun” primer.
- **Prism Hollow is the execution spike.** Earliest-arrival minM is 3%. A safe plan exists (minM 26) but is not what the default solver reports, and it is easy to leave a beam window too early. Shade is actually the *gentlest* of the mazes (8) — the danger is the last dark/beam corridor, not the global rate.
- **No timed-gate primer before Temple.** First Light’s paths are shade windows, not hard doors. Temple is the first “the door is closed, period.”
- **Night is implemented but never taught as a puzzle.** v6.1 loops day (160) + night (40), and missed-window recovery depends on it, but every default plan finishes on day 1 before dusk (`tEndF` 0.49–0.67). The default solver horizon (`day * 0.985`) will not even search into night unless `tEnd` is raised. A forced dusk-to-dawn level does not exist.
- **Climb is unused after Elder** (Vale also uses it). Later mazes are flat or use a single drop.
- **Crystals never combine** with timed hard-gates or light-bridges. `swAffectsLight` is Prism-only.
- **Multiple mid-route lamps** are unique to Elder (2) and the Vale (7). Every other maze has a single shrine, usually at the start or in a side hall.
- **Rest-until-dawn** is Vale-only; mazes use E-wait (×12), including through the night.
- **Dapple** is mostly ambient tree shade plus Prism’s entry moss. It is not a designed “you can linger here, but not forever” space outside Prism.

**Unused or under-used tools** (available in the engine, barely in the curriculum): night as a required phase; climb in later mazes; combining beam + gate + bridge; more than two cycle-crystals; a Vale nav graph; hint-friendly (non-oscillating) solver plans.

## 6. Problems found

1. **Prism earliest-arrival path is almost unfair (minM 3).** `lv.mjs` accepts it because it only requires `ok: true` for `{}` and `margin: 25`. Consider treating default minM below ~15 as a level bug, or making `margin: 25` the plan shown to design / hint tools.

2. **Prism missed-window physics replay is flaky.** `tests/missed.mjs 3` (overstay the last wait, die, rekindle at Prism Gate Shrine at f≈0.646, replan, drive with real physics):
   - A prior run at **10:27 PM ET** (`/tmp/missed2.txt`) **failed**: solver produced a replan, then Foto went dark at f=0.755 during `act>(5,4)P`.
   - A fresh re-run at **10:55 PM ET** **passed**: same respawn, switches kept, replan waited through the night and finished at f=0.498 with ~47% light.
   - Same scenario, two outcomes. Worth tightening (beam timing vs. physics, or making the crystal reachable in lamplight / moss so a late-day replan is executable).

3. **Soft-lock audit coverage is incomplete for Prism, and the harness is fragile.** Prior `audit.mjs` runs on this machine (**10:00–10:36 PM ET**, typically N=8):
   - First Light, Temple, Isles, Elder: **0 soft-locks** (after `startOK` was in place). Longest waits to goal: First Light 146 s (Dawn Shrine at f=0.94, i.e. through night); Elder 223 s; Temple 181 s; Isles 160 s.
   - An earlier First Light pass (before/without correct `startOK` handling) reported 5 false soft-locks from the entrance at f=0.00 / 0.50 / 0.63 / 0.75 / 0.88 — those disappeared once entrance respawns jump to the next legal dawn.
   - **Prism was never finished** in those full-suite runs: Chrome’s target closed after the long Elder batch (~3 minutes, 48–60 solves). A Prism-only audit (`audit.mjs 3 5`) was started at **10:55 PM ET** and is logged at `/workspace/lumen-design-notes/audit-prism.log` (still running at the time this file was written).

4. **Solver plans are not hint-friendly.** Margin/default paths often include zero-progress walks (First Light pacing the east path; Elder bouncing A>B; Isles shuffling Cw↔Cc). Fine for a solvability proof, poor as a “what should the player do” guide.

5. **The Vale cannot be solved or soft-lock-audited.** `__game.solve(0)` throws. There is no automated check that the fallen-bridge set piece, ruins, or lamp chain remain completable as the day turns.

6. **Default solver horizon hides night-crossing plans.** `tEnd` defaults to 98.5% of the first day. Two-cycle searches (`tEnd: 400`) still returned the same day-1 plans from the designed starts — which is good — but the default API will not discover an overnight recovery path unless the caller sets `tEnd`.

7. **`audit.mjs` is heavy.** Elder is ~3–3.5 s per query; Prism is similar and has 16 switch states (4 × 4 facings). A full N=20 Prism audit is hundreds of solves. The official script has no per-call timeout beyond Puppeteer’s; long runs have crashed Chrome here.

8. **Working tree vs repo.** The playable v6.1 design (night cycle, `startOK`, dreamy textures, this solver) is not the last commit in `/workspace/lumen-repo` (still v6). Anyone auditing or designing off `main` will see the wrong baseline.

Official tests re-run at **10:53 PM ET**: `lv.mjs` levels 1–5 all **RESULT PASS**; `flows.mjs` **RESULT PASS** (no start-of-maze false checkpoints, all lamp respawns on ground, Vale dusk-rest, Elder event flags, solved-screen menu).

## 7. Suggestions for next work

These are concrete follow-ups, not a commitment to build them in this order. Ideas 1–5 were pressure-tested against the gaps above (including a short Gemini pass used only for brainstorming; no files were edited).

1. **The Sluice Gate — lever primer, between First Light/Vale and Elder.** A small flat court: one lamp, one lever, one drawbridge, and a lever-opened sun-shutter over the exit walk. Teaches **F** without climbing or a moving forest wall. Solver contract: `act: false` and `wait: false` fail; `margin: 25` minM ≥ 50%.

2. **The Sundial Cloister — timed-gate primer, between Prism and Temple.** One hard sun-gate with a long window (~f=0.38 ± 0.08), a central lamp, and a diegetic floor-shaft that hits the seal when the gate opens. Teaches the sundial and flicker telegraphs before the three-gate gauntlet. Add a test that starting just after the window still solves by waiting through night to day 2.

3. **The Nightwatch Terrace — mandatory night crossing, after Temple (or just after Isles).** Start at dusk (`startF ≈ 0.68`). Foto must reach a mid-route lamp before night (night drain = shade), wait the 40 s night, and use a lever that stays unlocked for a dawn path on day 2. **Solver contract:** `tEnd: day * 0.985` must fail; a two-cycle search must succeed on day 2. This is the missing v6.1 lesson.

4. **The Cloudlock Causeway — synthesis after Isles.** One prism sitting *in* a lamp’s radius (so a missed window is recoverable), used twice: morning beam to a lever, afternoon beam through cloud gaps into a Temple-style sun-gate. Fills “crystals never meet timed gates / clouds.” Require ≥ 2 `act` steps; missed-window physics replay from the lamp must pass overnight.

5. **The Refraction Spire — capstone, after the above.** Climb returns; a sun-eye + prism chain powers a `gateAll` light-bridge that also feeds a noon sun-gate. Target `margin: 25` minM ≥ 30% (do not repeat Prism’s 3% earliest-arrival cliff). `ban` on climb nodes must fail.

6. **Engine / test hardening (do this even if no new maze ships immediately).**
   - Fix or quarantine Prism’s minM-3 default plan (raise last-corridor light, or fail `lv.mjs` when default minM < 15).
   - Stabilize `missed.mjs` on Prism; add a hint-mode / anti-oscillation tie-break so plans can be used as hints.
   - Add a sparse Vale nav graph (~lamps, climbs, fallen bridge, ruin corridors, beacon) so the prologue gets `margin` + soft-lock coverage.
   - Make `audit.mjs` runnable per-level with a checkpoint and a Chrome-safe timeout; finish the Prism N-sample audit and keep the log next to this file.

### Proposed curriculum if those mazes are added

1. First Light → 2. Sunlit Vale → 3. Sluice Gate (new) → 4. Elder Canopy → 5. Prism Hollow (after a minM fix) → 6. Sundial Cloister (new) → 7. Temple of the Sundial → 8. Nightwatch Terrace (new) → 9. Drifting Isles → 10. Cloudlock Causeway (new) → 11. Refraction Spire (new).

## 8. Scratch files

| Path | Contents |
|---|---|
| `/workspace/lumen-design-notes/solver-run.json` | Full world metadata + plans from the 10:50 PM ET run |
| `/workspace/lumen-design-notes/plans-compact.txt` | Compressed plans |
| `/workspace/lumen-design-notes/solver-run.log` | Console log of that run |
| `/workspace/lumen-design-notes/official-tests.log` | `lv.mjs` 1–5 and `flows.mjs`, all PASS (10:53 PM ET) |
| `/workspace/lumen-design-notes/missed-prism.log` | Fresh `missed.mjs 3` PASS (10:55 PM ET) |
| `/workspace/lumen-design-notes/audit-prism.log` | Prism-only `audit.mjs 3 5` (started 10:55 PM ET) |
| `/workspace/shade-game-tests/v6-solver-results.txt` | Earlier v6 snapshot (same pass/fail pattern; expansion counts differ slightly) |
