# Level format

Each level is one folder under `levels/<name>/`. The folder is the **only source of truth** for that level (Level 1 is
`levels/first-light/`; the design repo's old `L1.json` is **not authoritative**, do not copy it back). Edit the folder,
then run `npm run verify`.

| File | What it holds |
|---|---|
| `level.ts` | The entry point: `export default defineLevel({ data, heights, variants, orbits, physics, behaviours, hooks })`. Orbits and physics blocks, named behaviour builders, flavour hooks. Typed from the Zod schema, so editors autocomplete every field. |
| `level.json` | Layout and puzzle logic: timing, switches, terrain settings, bounds, lamps, colliders, walls, movers, trials (with their switch logic), interactables, **navigation**, **gates**, sun look and effect, sundial marks, rooms, events, tutorial triggers, art hooks, dressing-plan inputs. |
| `heights.json` | The exact terrain height grid: `rows[z][x]`, `nZ` rows of `nX` integers, in steps of 0.001 m. |
| `variants.json` | Optional preview `?variant=a|b|c` slots: small overrides of `day`, `night`, `startF` and the light `rules`. |

Schema: `src/levels/schema.ts` (Zod v4 API via `zod/v4`). `scripts/validate-levels.mjs` (in `npm run verify`) checks every
folder: the JSON against the schema, cross-references (`checkLevelRefs`), the level.ts orbits and physics blocks, orbit
sanity and per-trial light windows (`checkLevelOrbits`), and runs a self-test that a set of broken edits is rejected.
The game imports schema types only, so Zod never ships to players.

## The hard rule: finishability is data

Everything that decides whether a level can be finished is declarative data the solver and the softlock check read:
switches, which switches open which gate (`gates[]`), nav nodes, walk/jump/gated edges and blockers (`navigation`), and
the gate-line barriers (`gates[].barrier`, `gateBarrier`). **No gating in callbacks.** Hooks and behaviours get a read-only
context and no way to set switches.

## level.ts

```ts
export default defineLevel({
  data: data as unknown as LevelFile,
  heights: heights as HeightsFile,
  variants: variants as unknown as VariantsFile,
  orbits: {
    sun: { preset: 'binaryAuto', period: 26 },
    antiSun: { preset: 'westernGaze', period: 20, elevationDeg: 20, swingDeg: 34, unlitLeg: 0.25 },
  },
  physics: { light: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40, drainMul: 1.5 } },
  behaviours: { sluiceBell: buildSluiceBell },
  hooks: {},
});
```

`resolveLevel()` (`src/levels/define.ts`) turns this into what the engine reads (`rules`, `drainMul`, `suns`, heights) and
registers the level's physics and hooks by level id. When the format landed, Level 1 resolved to exactly the values
it had before (proved by `dump-l1-resolved` / `compare-l1-dumps` against 287680a, byte-identical on default, a, b, c).
Later deliberate tuning: spineWall height 4 -> 6 m (walls[] and dressing.walls) and east-lane spine nav anchors
(spine_e1..e4), so a no-wait sprint dies with the real per-act suns.

### Hooks (flavour only)

`onTrialSolved(trialId, ctx)` (a gate's `gameNeeds` all came on), `onFotoDies(ctx, cause)`, `onEnterRoom(roomId, ctx)` (level.json
`rooms[]`), `onSkyEvent(eventId, ctx)` (a level.json trigger or event fired: sky changes, cutscene beats), `hint(ctx)`,
and `orbits` (custom orbit functions). `onTrialSolved` fires once per trial per run. A throwing hook is logged and ignored. `ctx` has
the level id, time, a frozen copy of the switches, and `sfx` where the engine has one. `hint` is declared for authors but not called
by the engine yet (Level 1 has no hooks).

### Named behaviours

Code a level names by id: `interactables[].behaviour` (e.g. `sluiceBell`) must be registered in level.ts `behaviours`
(the validator checks). Orbit behaviours are presets of the orbit data (`binaryAuto`, `westernGaze`). Engine-named kinds:
mover motions `keys` / `path`, triggers `{ sw }` / `{ allSw }`, tutorial demos `walk` / `jump` / `use` / `beacon`, theme
`first-light`.

## Navigation and gates (level.json)

- `navigation.start` / `goal`: local (x, z) of the solver's start and goal nodes.
- `navigation.anchors[]`: named nodes `{ name, at: [x, z], act? }`; `act: { sw, kind: 'set' | 'toggle', v, label }` is what Foto does there.
- `navigation.lattice`: walkable grid `{ x: [min, max], z: [min, max], step, inBoundsPad, anchorClear, link, sampleStep }`;
  lattice nodes skip blocked points and points within `anchorClear` of an anchor; nodes within `link` m are linked unless a blocker cuts the line.
- `navigation.blockers[]`: segments `{ from, to, radius, note }` walk links may not cross (walls, fences, logs, water).
- `navigation.jumps` / `links`: explicit jump and walk edges between named nodes.
- `gates[]`: `{ id, trial, nav: [a, b], solverNeeds?, gameNeeds, barrier: { lz, halfOpen } }` (`solverNeeds` defaults to `gameNeeds`). The solver's gated edge
  needs `solverNeeds`; the game's gate mover, gate orbs and gate-line barrier use `gameNeeds`. The validator requires
  `gameNeeds` == the mover's `trigger.allSw` == the trial's gate orbs, and `gameNeeds` inside `solverNeeds` (the solver may be
  stricter than the game, never looser). Every `solverNeeds` switch needs a navigation anchor `act` that sets it, and a
  jump or gated edge always replaces a lattice walk edge between the same two nodes (a gate can't be walked round).
- `gateBarrier`: `{ halfWidth, height, depth }` of the invisible gate-line colliders.

Built by `src/levels/nav.ts` (`buildNav`, `buildGateBarriers`).

### Known mismatch: gate switches (kept on purpose)

| Gate | `solverNeeds` | `gameNeeds` (mover, orbs, barrier) |
|---|---|---|
| Gate I (pastureGate) | 0 | 0 |
| Gate II (sluiceGate) | 1 + 2 + 3 (bell, shutter, receptor) | 1 + 3 (the two orbs) |
| Gate III (sanctumGate) | 4 + 5 + 6 | 4 + 6 (the two orbs) |

Any fix changes one list and must re-run the solver (default and every variant), gate-bypass and the softlock check.

## Modular trials (level.json trials[].logic)

`logic: { sets, reads, imports?, unlocks }`. Every switch is set by exactly one trial. A trial's receptors, mirrors and
shutters may only set switches in its `sets`; its gate orbs and bell conduits may only read switches in its `reads`. Reading a
switch another trial sets must be declared as a hand-off: `imports: [{ trial, sw: [...] }]`; the validator rejects undeclared
cross-trial reads. `unlocks` names the gate (or the trial it hands off to). An interactable's `sw` belongs to the trial that
sets it, and its `pairSw` must be read by that trial.

## Orbits (level.ts orbits)

`orbits: { sun, antiSun? }`. Each body is a preset or full params (`src/levels/orbits-data.ts`). Common fields:
`period` (s, > 0), `phase` (cycle fraction), `direction` (1 or -1), `easing` (`linear` | `smooth`).

| kind | fields |
|---|---|
| `binary` | the Sun/Anti-Sun pair dancing round a shared centre: `pattern` (`auto` escalates binary -> figure8 -> eclipse down the valley), `azimuthDeg: [start, sweep]` (66, 48), `elevationDeg` (16.5) + `swingDeg` (6.5 at midday), `tiltDeg` (dance plane), `minElevationDeg` / `maxElevationDeg` (6.5 / 76). Period >= 18 s. |
| `swing` | pendulum: `azimuthDeg` (centre, 180 = west), `elevationDeg`, `swingDeg` (<= 80: key directions interpolate linearly), `tiltDeg` (tilts the swing plane about the ray to its centre), `unlitLeg` (0, or 0.01..0.99: unlit lead-in of each leg), `mode` (`pingpong` default / `loop`) |
| `path` | a full sky path sampled into keys: `arc { azimuthDeg, spanDeg, elevationDeg, riseDeg }`, `ellipse { azimuthDeg, elevationDeg, radiusDeg: [az, el], tiltDeg }`, `tiltedCircle { azimuthDeg, elevationDeg, radiusDeg, tiltDeg }` (circle round a pole at the centre tipped `tiltDeg` toward the zenith); `litLegs: [[from, to], ...]` in cycle time (lit and unlit legs), `samples`. Arcs default to `pingpong`, closed shapes to `loop`. |
| `custom` | escape hatch: `fn` names `hooks.orbits[fn] = (u) => ({ azDeg, elDeg, i? })`; sampled into keys (non-finite output or `i` outside 0..1 is rejected) |

Presets: `{ preset: 'binaryAuto', period }` = `{ kind: 'binary', pattern: 'auto', period }`;
`{ preset: 'westernGaze', period, elevationDeg, swingDeg, unlitLeg }` = a west-centred pingpong `swing`.
The binary pair's `phase` defaults to 0.25 cycle (the shipped offset). `antiSun` can't be binary: the pair is set on `sun`
and places both bodies. Level 1 uses both presets. Note: while the binary pair is on, the engine places both suns from the pair; the Anti-Sun's
westernGaze motion is still compiled into `suns.evil.motion` exactly as before (it is what non-binary code paths read).

Validation: the schema rejects a period of 0 or less and a binary period under the engine's 18 s clamp; the sun must
rise above the horizon; and each trial must get a light window of at least 2 s at its place in the valley (sun for
sun receptors, Anti-Sun dominance for eclipse receptors), computed by the same orbit code the game runs. The solver
is still the full proof.

## Physics (level.ts physics)

Deep-merged over `PHYSICS_BASE` (`src/levels/physics.ts`), which holds the values the game shipped with. Leave out what you don't change.

| block | fields (base) |
|---|---|
| `light` | `shade` 14, `night` 14, `dapple` 3, `sun` 30, `wall` 50, `evil` 40 (drain / refill per second), `drainMul` 1.5 |
| `thresholds` | `sunAbove` 0.62, `dappleAbove` 0.26 (light value -> sun / dapple / shade), `shadedAtOrBelow` 0.52 (Anti-Sun burns instead of shades) |
| `antiSun` | `burnRate` 27, `openRate` 14 (per unit Anti-Sun strength) |
| `movement` | `walkSpeed` 5.8, `sprintMul` 9/5.8, `accel` 18, `decel` 24, `jumpImpulse` 8.6, `doubleJumpMul` 7.8/8.6, `gravityMul` 1, `gravity { apex 16.5, riseHeld 21.5, riseCut 35, fall 30.5 }`, `coyoteMs` 140, `jumpBufferMs` 140, `airControl` 10.5, `airDrag` 3.5 |

Movement values that are also Feel Tuner sliders (`TUNE`) are written into TUNE when the level loads, only where the level
differs from the shipped default and the slider is untouched. The solver reads the same thresholds and light rules.
Variants still override `rules` (the light block) per slot.

## Add a new level

1. Copy `levels/_template/` to `levels/<name>/` and change `id`, `name` and the texts in level.json.
2. Terrain: set `terrain.nX/nZ/res/size` and fill heights.json (integer mm, `nZ` rows of `nX`).
3. Switches: one `switches[]` entry per switch. Trials: components with `swIdx`, and `logic { sets, reads, unlocks }`.
4. Gates: a gate mover with `trigger.allSw`, the matching trial `gate.orbs`, and a `gates[]` entry with `solverNeeds`, `gameNeeds`, nav endpoints and barrier.
5. Navigation: start, goal, anchors (with `act` where Foto flips a switch), lattice, blockers, jumps, links.
6. level.ts: orbits (preset or params), physics (only what differs), behaviours for any `interactables[].behaviour`, flavour hooks.
7. `npm run check:levels` until it passes, then wire the level into `src/worlds/levels-v7.ts` / the level registry and run the solver.

## Heights

Integers in millimetres, not a PNG (a browser reads PNGs through an 8-bit canvas; Level 1 has 441 distinct heights).
`n / 1000` is the correctly rounded double for each old decimal, so heights are bit-identical (Float32 and Float64).

## Dressing plan inputs

`level.json dressing` holds what the art layer's dressing plan reads (spawn, lamps, acts, walls, zones, rooms, waterEdges),
carried from the old L1.json (spineWall height kept in sync with walls[]). **Not gameplay**: changing it moves dressing, not colliders.

## Variants

`variants.json` is what the game reads for `?variant=a|b|c` (preview builds only). `npm run solve:l1:variants` runs every
`levels/level1_variants/cand-*.json` and writes the top 3 survivors here.

## Parity tools

- `node scripts/dump-l1-resolved.mjs --out=<dir>`: after a build, dumps resolved Level 1 for default, a, b, c: the def after
  variants, world values, nav map with truth tables for every gate (all 128 switch states), gate barriers, colliders,
  lamps, interactables, dressing meta, art spec, a `groundAt` grid, the solver plan, raw height arrays, and the resolved
  orbits and physics as the runtime sees them: both suns every 0.5 s over day + night (switches off / on), light -> rate
  decisions over a grid of places, times and switch states, and the meter drain rule per status.
- `node scripts/compare-l1-dumps.mjs <before> <after>`: every JSON byte-identical, every height array bit-identical.

## No-softlock check (reachable states)

`npm run verify` runs `scripts/solver-l1.mjs`: Beatable and Rushing Fails are single solver runs; No Softlocks uses the
reachable-state checker (`src/core/reachability.ts`, `__game.reach`). `--legacy-softlock` runs the old enumeration
(checkpoint x every switch state along the plan x 3 fixed sun phases) for comparison.

1. **Reachable states**: BFS over (segment Foto stands in, switch state) from (0, `swInit`), over the data alone: Foto
   can use any anchor `act` in its segment and cross a gate line either way while that gate is open (its `solverNeeds`),
   so switches turned off behind Foto (toggles, `set v: 0`) are followed. Segments are cut along z at the gate lines,
   which the gate barriers span (the gate-bypass check proves nothing crosses a closed one). Level 1: 16 distinct
   switch states, 40 (segment, state) pairs (Foto can open a gate, set switches past it and walk back), not 2^7.
2. **Per trial, chained at sanctuaries**: from each checkpoint (start and every Golden Lamp) the search must reach the
   first lamp past the next gate (the goal for the last segment) alive. Lamps refill Foto and let him wait out any
   phase, and every arrival state there is a reachable state of that segment, which is checked from that lamp, so all
   legs passing chains to "the goal is reachable from everywhere". Cutting at lamps rather than at the gate keeps the
   meter honest across a gate.
3. **Symmetry pruning**: in the solver's model switches only act through gated edges when `swAffectsLight` is off (if
   it is on, pruning is disabled). States that agree on the switches of the gates a leg must cross, plus any earlier
   gate whose switches vary in that segment, are interchangeable: one representative per class.
4. **Sun-window buckets**: start times come from the level's orbits through the same orbit code the game runs
   (`orbits-data.ts skyAt` -> `evalBinarySuns`; the Anti-Sun via the game's spatial wave test
   `evalAntiWaveAt(pose, x, z) > suns.evil.threshold` at the checkpoint): in each third of the day, the first moment a
   sun-lit and an Anti-Sun-dominant window is open (windows spanning into a third count), plus dawn, late dusk
   (15 s before nightfall) and nightfall, deduped within 1 s.

Fail-closed checks: gates sharing a barrier line, a gate nav pair that does not straddle its line, a segment that is
never reached, and a search that hits `maxExpansions` (tagged in the failure) all fail the check.

Sun model in the solver: Level 1's binary suns move with the player's valley position (`movers.ts binaryProgress` reads
the player's z, and `evalBinarySuns` blends the binary / figure-8 / eclipse acts by it). The solver walks a virtual
player, so `solveLevel` (and `naiveCheck`) put it at the sampled z (`K.P.pos.z`; `solveLevel` in `SUN_Z_STEP` = 1 m steps, `naiveCheck` at each ~1 m path sample; restored afterwards)
before setting the suns: every sample sees the same sun the game would show there. All verify gates (Beatable,
Rushing Fails, No Softlocks) use this model. `sunModel: 'spawn'` (every sample at the spawn's sun) is a diagnostic
option only, for comparing against the old approximation; no gate uses it.

Known limits: segments are 1-D (z) cuts, fine while gate barriers span the valley. Keys-orbit levels get the game's
evil window / threshold / horizon fade in the bucket test, but no keys level uses the checker yet. Clouds are not
bucketed (the solver models them; legs start at lamps). `solveLevel` leaves the last sampled sky state applied (as it
always did); the game re-applies the live sky on its next tick.

## Design note: exporting the puzzle to an SMT solver (not built)

The data is shaped so the finishability question can be exported as constraints for an SMT solver such as Z3:

- **State**: one boolean per switch per step (`sw[i][k]`), Foto's nav node per step (an integer over `navigation` nodes), and a
  time bucket per step (the sun windows from `orbits`, computed by the same orbit code; see `windows()` in orbits-data.ts).
- **Transitions**: move along an edge (walk/jump always; a gated edge only if `AND(sw[n][k] for n in solverNeeds)`); or act at an
  anchor (`set`: `sw[a.sw][k+1] = v`; `toggle`: negate), with every other switch unchanged (frame axioms).
- **Light**: a receptor act is allowed only in a time bucket where its polarity's window is open at that place; the meter is a
  linear integer/real budget per step from `physics.light` rates and edge lengths.
- **Modularity**: `trials[].logic` gives each trial its own switch set, so each trial is a small sub-problem, chained by `unlocks` /
  `imports`.
- **Queries**: Beatable = goal reachable within K steps; softlock = exists a reachable state from which the goal is unreachable
  (bounded model checking, or IC3/PDR via Z3's Spacer on the same transition relation).

Nothing in hooks can change these constraints, which is what makes the export sound.
