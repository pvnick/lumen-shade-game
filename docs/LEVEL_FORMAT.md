# Level format (Level 1, Phase 1)

Level 1 ("First Light") data lives in one folder, `levels/first-light/`. The folder is the **only source of truth**
for Level 1 data. The design repo's `design/levels/v7/grounded/L1.json` (origin/design/levels) is **no longer
authoritative**: do not copy it back in. Edit the level folder, then run `npm run verify`.

| File | What it holds |
|---|---|
| `level.json` | Everything else: timing and drain rules, switches, terrain settings, bounds, lamps, colliders, walls, movers, trials, interactables, suns, sundial marks, rooms, events, tutorial triggers, art model hooks, and the dressing-plan inputs. |
| `heights.json` | The exact terrain height grid: `rows[z][x]`, `nZ` rows of `nX` integers, in steps of 0.001 m (`"unit": 0.001`). |
| `variants.json` | Preview `?variant=a|b|c` slots: small overrides of `day`, `night`, `startF` and `rules`. |

Schema: `src/levels/schema.ts` (Zod's v4 API, imported as `zod/v4` from zod 3.25). The TypeScript types (`LevelFile`, `HeightsFile`,
`VariantsFile`) are inferred from it. `scripts/validate-levels.mjs` (`npm run check:levels`, and the step right after the branch guard in
`npm run verify`) checks every `levels/*/level.json` folder against the schema and the cross-reference rules in
`checkLevelRefs()`: switch indices in range, unique ids, mirror targets in the same trial, trial gates that are
movers, one goal lamp, and a heights grid that matches the terrain size. Objects are strict, so a misspelt key fails (except the free-form dressing `acts`, `zones` and `waterEdges`).
The game imports the JSON with type-only schema imports, so Zod is not in the player bundle.

## Heights

Heights are integers in millimetres, not a PNG. A browser reads a PNG through an 8-bit canvas, and Level 1 uses 441
distinct heights, so a PNG would need two-channel packing and could not be edited by hand. The loader
(`src/levels/first-light.ts`) turns each integer back into metres with `n / 1000`, which is the correctly rounded
double for the old decimal. The heights are bit-identical to the old `L1-data.ts` values (checked as Float32 and
Float64).

## Named behaviours

Code a level needs is named in `level.json` by id and lives in TypeScript:

- mover motion types `keys` and `path`, and switch triggers `{ sw }` / `{ allSw }` (engine, `src/v7/movers.ts`)
- `suns.evil.motion.behaviour: "westernGaze"`: the counter-sun's pendulum over the western horizon (`src/levels/behaviours.ts`)
- `interactables[].behaviour: "sluiceBell"`: the Trial II bell (`src/worlds/L1/l1-bell.ts`)
- tutorial trigger demo kinds `walk`, `jump`, `use`, `beacon`
- `theme: "first-light"`: resolves to `L1_THEME` in `first-light.world.ts`

Still in code on purpose (Phase 1): the nav builder (anchors, blockers, jump and gate edges) and the three gate-line
barriers in `src/worlds/levels-v7.ts`, and the art layer in `src/worlds/L1/`.

## Dressing plan inputs

`level.json` `dressing` holds what the art layer's dressing plan reads (`terrainFromSpec`: groundcover and
set-dressing keep-clear areas, path markers, room footprints, water edges): `spawn`, `lamps`, `acts`, `walls`,
`zones`, `rooms`, `waterEdges`. They were carried over verbatim from the old L1.json, so the dressing stays the
same, and they are **not gameplay**. Some differ from the gameplay lists on purpose (for example `dressing.lamps`
lists 5 lamps, `dressing.walls` still has `leeMonolith`, `dressing.zones` keeps the old umbral zones as keep-clear
areas). Changing them moves dressing, not colliders.

## Known mismatch: gate switches

**Kept on purpose. Phase 1 does not change it.** The code comment is at the gated nav edges in
`src/worlds/levels-v7.ts` ("GATE SWITCH MISMATCH").

| Gate | Solver gate edge (`levels-v7.ts` nav) | Gate mover (`level.json` movers) and gate-line barrier |
|---|---|---|
| Gate I (pastureGate) | sw 0 | sw 0 |
| Gate II (sluiceGate) | sw 1 + 2 + 3 (bell, shutter, receptor) | sw 1 + 3 (the two orbs) |
| Gate III (sanctumGate) | sw 4 + 5 + 6 | sw 4 + 6 (the two orbs) |

The solver is stricter than the game for Gates II and III. Any fix has to change one side and re-run the solver
(default and every variant), gate-bypass and the softlock check.

## Variants

`variants.json` is what the game reads for `?variant=a|b|c` (preview builds only). `npm run solve:l1:variants`
runs every `levels/level1_variants/cand-*.json`, writes the top 3 survivors to `variants.json`, and writes the
search report to `levels/level1_variants/exposed.json`.

## Parity tools

- `node scripts/dump-l1-resolved.mjs --out=<dir>`: after a build, dumps the resolved Level 1 for default, a, b and c.
  The dump has the level def after variants, world values, the solver nav map with truth tables for every gate
  (all 128 switch states), gate barriers, colliders, lamps, interactables, dressing meta, the art spec, a
  `groundAt` grid, the solver plan, and the raw height arrays.
- `node scripts/compare-l1-dumps.mjs <before> <after>`: every JSON must be byte-identical and every height array
  bit-identical.
