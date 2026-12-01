# Coder work list: Lumen Coder (design/levels, approved story: the Counter-Sun)

**Gate: Paul's explicit go-ahead is required before anything merges to `main` or deploys to the live Worker.** Work on a
feature branch. Don't touch `design/levels` (design only) or another bot's branch.

Sources:
- `design/levels/levels-draft.js`: the three mazes as real `levels.js` defs, wrapped in `makeDrafts(H)`.
- `design/levels/draft-solver-check.mjs`: the harness.
- `design/levels/draft-solver-results*.log`: solver output.
- `design/levels/maze-proposals-v1.md`: the design.
- `design/levels/baseline-audit.md`: the baseline audit.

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


## C1. Add the three mazes (P1)

- Paste D1 Hourpipe Gallery, D2 Gloamcap Hollow and D3 Rimeglass Crevasse from `levels-draft.js` into `levels.js`. Drop the
  `makeDrafts` wrapper; the helpers it receives are the existing private helpers in `levels.js`. Append them to
  `LEVELS`.
- Menu order (`MENU_ORDER`): First Light, Vale, Elder, **Gloamcap**, Prism, Temple, **Hourpipe**, Isles, **Rimeglass**.
  Existing indices are unchanged.
- Placeholder geometry is in the drafts. Swap in Art's GLBs when they land (art.md P1), **without moving any collider or
  occluder** unless the solver checks below are re-run.
- Solver status at handoff (sandbox copy of v6.1 `b405bee`; the game's own `solveLevel` / `naiveCheck`): see the table in
  `maze-proposals-v1.md` §5.

**Acceptance criteria, per maze, with the same harness as `draft-solver-check.mjs` or `lv.mjs` / `audit.mjs`:**
- Default solve succeeds with a 2-cycle horizon.
- `margin: 25` succeeds.
- `wait:false` fails at walk speed and at speed 9.
- D2 with `tEnd` = 0.985 day fails (night is required).
- D3 with `act:false` fails. D3 starting from the Mid-Shelf Lamp at f 0.30 with the eye unaimed still solves.
- Soft-lock audit: 0 fails across every checkpoint × switch state × at least 12 start times.
- `tests/replay.mjs` (real physics) completes each maze on the solver plan.
- `tests/missed.mjs`: miss a window, die, re-plan, finish.
- No page errors.

## C2. Solver and test hardening (P1)

- **Horizon:** the default `solveLevel` `tEnd` should become `t0 + 2·(day+night)`, or take a per-level
  `def.solveHorizon`, so that D2's night solution passes in `lv.mjs`.
- **Margin gate:** `lv.mjs` / CI fails if the default plan's `minMeter < 15` **or** the `margin: 25` plan fails.
  Known cases:
  - Prism Hollow's default minM is 3 (baseline audit).
  - D1's default minM is 7 and D2's is 3. Both have `margin: 25` plans that hold at 28% and 45%.
  - Tuning has to keep the anti-cheese checks failing. D1's shade drain must stay at 24: at 22, skipping a pool becomes
    survivable.
- **Stable Prism missed-window test:** make `missed.mjs` on Prism Hollow deterministic. Fixed seed, fixed start f, an
  anti-oscillation tie-break in the plan, and a wall-clock timeout. It must pass 10 runs out of 10.
- Optional: a `gateAll` option on `buildNavGrid` (D3 sets it after the build today). Assertions and exit codes in all
  tests (NEON #15).

## C3. Counter-Sun progress (P2)

- A skybox Counter-Sun (art.md A1) is drawn opposite the real sun's arc. Its size is a function of the number of solved
  hearts in `lumenSolved2` (9 steps → gone).
- It's **purely visual**: it is **not** an occluder, not in `occ`, not read by `sunExposure`, `transmit` or the solver.
- **Acceptance:**
  - Solver results are identical before and after the change.
  - The size changes after `levelDone`.
  - It's gone after the final heart.

## C4. Predator effects: cosmetic only (P2)

**Hard rule:** none of these may change shade positions, exposure, drain rates, lamp radii, checkpoints, nav or timing.

- **Stalking creep:** the creep motes keep their exact spawn points (true future-shade cells) and the 2.5 s lead. Each mote
  may only *animate in place*: lean or stretch toward Foto, capped at 0.5 m offset.
- **Feeding threads** (art.md A8) on Foto, with density = f(actual drain/s). Off in sun and inside ward rings.
- **Ward recoil FX** at lamp rings (A7). **Mirror-shade** (A9) only while the meter is falling.
- **Husks (A4):** allowed only in cells that are shade for the whole day. Add a build-time or debug check using `scanDay`
  per husk position. Warn or fail if a husk sits on ground that is sunlit at any point in the day.
- **Shadow-lamps, mock-petals, counter-pipes, black twins:** decor meshes only. Not in `w.lamps`, no `inter`, no E prompt,
  no `def.light` contribution.
- **Purification on `levelDone`:** the black twin falls, the waystone glyph flips upright, and the gold sweep plays.
- **Acceptance:**
  - Solver, naive and audit output is byte-identical with the effects on vs off (a toggle).
  - The `expAt` probe values are unchanged.
  - The creep mote count and positions match the current ones within the 0.5 m lean cap.

## C5. Hooks for Sound (P2)

- Expose the current drain rate (per second) and an `inWard` flag to `audio.js`, so the breathing (S1) and feeding (S2)
  cues are driven by the truth.
- Fire recoil (S3) when Foto enters a ward ring while the meter was falling. Fire the relit chord (S5) on `levelDone`,
  then mute S1, S2 and S4 for that level.

## C6. Not now

No geometry or rules changes to existing levels beyond dressing. No new mechanics.
