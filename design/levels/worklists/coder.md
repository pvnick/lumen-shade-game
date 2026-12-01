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

---

## v6.1 playtest items (from `b3d8394:playtest/REPORT_v6.1.md`). Full design: `design/levels/playtest-v6.1-response.md`

The same fairness rules apply: warn before danger · fast and fair failure · teach alone before combining · one clear
catch per puzzle · false light always readable as false. No predator or mimicry effect may cover, tint over or delay any
readability cue in art.md (R1–R5) or sound.md (P1–P3). Paul's go-ahead is still needed before any merge to `main` or
deploy. The flags and logs for every number below are in `design/levels/variants/`. They're a sandbox patch of
`b405bee`, applied with `?var=` URL flags. Implement them as plain data, not flags.

### C7. Dead waiting (P1)

**Drifting Isles (`L4.build`):** add `h.lamp(10.5, 12, 44.5, 'shrine', 'Fin Lee Lamp', [1.4, 0]);` after the Skyhearth
lamp. Nothing else changes.

- Accept when the solver default and margin 15/25 all pass, with default minM ≥ 15 (measured: 100).
- Rush and rush sprint fail.
- The audit (3 checkpoints × 12 times) finds 0 soft-locks (measured: 0, longest 168 s).
- The replayed optimal route has at most 1 wait at 1× (measured: 1 lamp wait at 12×, then a short wait at `Cn`).

**Temple of the Sundial (`L3`):** set `HALF = 0.12`, `GATES.n.f = 0.42` and `GATES.e.f = 0.62` (West stays at 0.31).
Keep `startOK` at 0.10–0.30.

- Accept when the default solve is ≤ 62 s game time (measured: 59.0 s, was 80.7) with minM ≥ 15 (measured: 68).
- Margin 15/25 pass.
- Rush fails from the default start and from f 0.10, 0.20 and 0.30.
- The audit (2 checkpoints × 2 lever states × 12 times, respecting `startOK`) finds 0 soft-locks (measured: 0).
- The hour stones and sundial marks render at the new f values.

**Report item 1, Coder half (recommended alongside):** holding E in any sunlit spot fast-forwards to the next mark, with a
time-lapse shadow sweep, and auto-stops 3 s before the window. That covers the remaining wait of about 15 s at the
Temple noon gate.

**Report item 2:** freeze the clock and drain until the first input, and dismiss the card on any key. This fixes B2
(Isles death and Temple drain during the card).

### C8. Prism Hollow redesign, "One sunbeam, two doors" (P1)

Map (north at top). It replaces `L2`'s `MAP`:

```
'###########',
'###GGGGG###',
'#REGGGGG###',
'#.###D#####',
'#.###.#####',
'#.###.#####',
'#.###.#####',
'#.###.#####',
'#.###.#####',
'#Q...P...R#',
'#####.#####',
'#L...K..###',
'#S......###',
'###########',
```

- **New cells:**
  - `Q` is a turnable foot prism: switch 2, `swInit` facing S, act `{ sw: 2, kind: 'cycle', n: 4, label: 'turn the foot prism' }`.
  - The second `R` at (1,11) is the west sun-lock.
  - `E` is the west crystal door, gated by `w.door2Open`.
- **Beam trace:**
  - Prisms are generic: P uses sw[1] and Q uses sw[2].
  - The beam stops at `#`, `D`, `E` and `K`.
  - `R` on row 4 sets `lockLit`, which drives door D. The R at (1,11) sets `lock2Lit`, which drives door E.
  - Don't read `w.doorOpen` inside the trace. This keeps `apply()` pure (fixes review #18).
- **Beam meshes:** use 4 or more, so a 3-bend beam renders.
- **`swInit`:** `[3, 0, 2]`.
- **Door E needs the full door treatment of D:** a `switchable` collider, a sliding mesh, a glowing frame, the 3 s
  close telegraph and `reset()`.
- **Also fix B3 for both doors:** drive the collider from the mesh position (solid while the mesh is more than 50%
  down), not from the `doorOpen` flip.
- **Lit goal chamber:** the Heart chamber counts as lit in `def.light` (`return 1` for G cells). That fixes B8, the win
  panel showing DEEP SHADE.
- **Sightline:** the sun-eye, P and lock R are in one line on row 4. Each door frame glows only while its own lock is lit
  (in the same frame as the lock core). That's the cause and effect a player can read from the crystal.
- **Optional (report item 3):** a ghost-beam preview at a crystal. Holding F shows a faint dotted line along where the
  beam *would* go after the next turn.

**Acceptance (solver runs in the scratch harness; reproduce in `shade-game-tests`):**

- **Default:** solves. Measured: 35.1 s, minM 34.
- **Margin 15 and 25:** pass, with minM ≥ 15. Measured: 34 and 34.
- **Rush, rush sprint, act:false:** all three fail.
- **Two plans:** remove lock R and the level still solves (Long Way, measured 40.6 s at margin 15). Remove Q and it
  still solves (Short Way, measured 35.1 s).
- **Settings:** at least 2 distinct valid crystal settings (eye N + P E with any Q = 4; eye N + P W + Q N = 1).
- **Soft-lock audit:** 2 checkpoints × all 64 crystal states × night/midday finds 0 soft-locks. The scratch result is in
  `variants/var-prism3-audit.log`.

### C9. Intro cards (P1)

Replace each card with a title plus the one line below. Move today's `intro` text into the hint that fires after 20–30 s
with no progress.

- First Light: *Where the sun touches, Foto lives. Where it doesn't, something feeds.*
- Vale: *Every shrine in the Vale has gone dark. Carry the light from lamp to lamp.*
- Elder Canopy: *The forest floor drinks whatever falls. Keep to the high boughs.*
- Prism Hollow: *One sunbeam, two doors. It cannot hold both.*
- Temple: *The gnomon's shadow opens each gate in turn. Read the hour before you walk.*
- Isles: *A bridge lives only while its anchor sees the sun. Watch the clouds.*
- Hourpipe: *The pipes pour sunlight one hour at a time. Move when the next one wakes.*
- Gloamcap: *By day the Gloam starves the light. At dusk the moonpetals open. Trust only the silver.*
- Rimeglass: *Aim the sleeping sun-eye before you leave. When it wakes, you will be gone.*

Add one opening camera glance per maze (about 1.5 s, before the first input) at its moving element: the gnomon shadow
(Temple), the Shadow Fin and anchor (Isles), the sun-eye to P to lock line (Prism), the first sun-pipe (Hourpipe), and
the sun-eye (Rimeglass).

- **Accept when** no card is longer than about 15 words and no level can drain or kill Foto before the first input.
