# Rule: Level 1 Design & Mandatory 3-Check Solver Gate

- **Active Scope:** Modify Level 1 (dawn-meadow tutorial) specs and data only unless authorized.
- **Puzzle Primitives:** Foto's pathing/movement, sun timing, static & moving shade, lamps, crystals, and terrain geometry.
- **Mandatory 3-Check Solver Gate:** Every change to Level 1 data, movement tunables, or sun/shade timings MUST pass the repo solver on all three invariants before completion:
  1. **Beatable:** Valid solution exists start-to-exit.
  2. **Rushing Fails:** Brute-force sprinting without engaging the taught mechanic/timing fails.
  3. **No Softlocks:** No reachable state leaves Foto permanently trapped.
- **Bitter-Lesson Variant Search:** When exploring new puzzle layouts or timings, generate 6–8 candidate JSON files under `levels/level1_variants/`, run the solver automatically across all of them to prune failures, and expose the top 3 distinct passing layouts via `?variant=a|b|c` on the preview site.
- **Feel Preservation:** When baking in user-exported Feel Tuner JSON, never silently revert Foto's jump/movement feel to satisfy the solver—adjust terrain/sun timing instead, or report the conflict.
