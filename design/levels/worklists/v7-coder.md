# v7 Coder work list (from Level Designer)

**Nothing merges to main and nothing deploys without Paul's explicit go-ahead.** Work on a feature branch. Previews are fine
once Paul asks for one. This list supersedes the unsent v6 lists (87c1569). The spec is `design/levels/v7/proposal.md`. The
draft harness is `design/levels/v7/sim/`: a simulation, not the game. Use it to see the intended rhythms, then verify with the
in-game solver.

## Phase 0: Playtester v6.3 fixes (small, can ship first with Paul's OK)
- **C-P1 Same rules on every preset.** `sunExposure()` uses `SAMPLES` (6 points) for game rules on every quality. Keep
  `SAMPLES_FAST` only for visual effects, if anything. If the cost shows on phones, evaluate the 6-sample exposure at 10 Hz
  and interpolate. Prototyped in a scratch copy: on L2 mobile the margin-25 plan then matches high (no Co2 wait). Acceptance:
  for every level, in-game `solve()` default and margin-25 give the same waits on high, mobile and low.
- **C-P2 Canopy edges.** Add a 0.3 m lip collider on bough walkway edges. Solver wait nodes must sit ≥ 1.5 m inside walkable
  edges; move Co2 inward.
- **C-P3 Canopy floor.** Remove the timed `floorGloomT >= 1.5 → die('fell')`. Instead, the floor below y 2.0 drains at 2× the
  level's open-shade rate. Add root ladders (climbable) back up within 8 m of any spot on the floor. Death only when the meter
  empties.
- **C-P4 Sun-skip.** (a) A skip started at a lamp continues through shade (like lamp wait). (b) Before offering a non-lamp
  skip, scan exposure at the spot in 1 s steps until the next window. Offer it only if the spot stays sun; otherwise show
  "Rest at the lamp to skip" with an arrow to the nearest lamp. (c) Add a lamp at the Temple's Hour-stone and at the Isles'
  Fin Lee (in v7 these exist anyway).
- **C-P5 Time-based warning.** The low-light warning fires when time-to-dark at the current drain is ≤ 4 s, and at once on
  entering an umbral wall. It replaces `meter < 40`.

## Phase 1: Core v7 rules
- **C1 Remove the prologue.** Drop LEVELS[0] (The Sunlit Vale) from the level list and select screen. Update `levelNames`:
  no "Prologue:" entry; First Light becomes "1. First Light" (it may keep a "Tutorial" subtitle). Keep the Vale's builder code
  in place, unused, until Paul confirms; its meadow props are reused in First Light. Check saves and URL `level=N`: map old
  indices to the new ones, or reset progress with a note.
- **C2 Start at a lamp.** Each level's spawn sits inside its start lamp's ring (≤ 1.5 m), facing the first room. The intro hold
  happens at the lamp. Add a dev assert: start-to-lamp distance ≤ 1.5 m.
- **C3 Umbral walls.** A new shade kind with its own drain (`wall: 50`/s) and half-speed drag inside static walls (none in
  moving ones). Per-level open-shade rates are in the proposal §3 (12–16). Moonlight/crystal +12, dapple −3, sun +30,
  lamp +40. Walls are authored as volumes (boxes/polylines) that the exposure test reads directly, not as raycast shadows.
  That way the rule is exact and the same on every preset.
- **C4 Lamps are absolute.** Inside a lamp ring the status is always `lamp`, whatever moving shade, eclipse or swell is
  doing.

## Phase 2: Moving-shade framework
**Status at 9:21 AM:** much of this exists on `v7-engine` @ 03f6f5d (movers with path/orbit/keys/arc/static motion, two suns, clouds, maze walls, drainMul, startLamp). See the Q&A at the end of this list for decisions and the remaining gaps (umbral drain zones, eclipse telegraph, switch-driven front).
One `movers` system. Every mover has: a shape (band, sector, wedge or box); a clock (period, phase, using the level's day clock
so lamp fast-forward speeds it up too); a kind (`wall` or `shade`); and a **telegraph hook** that fires 2.5–3 s before the
shape reaches any walkable cell (it drives Art's visual and Sound's cue). Types and harness parameters (`v7/sim/levels-v7.mjs`):
- `cloud` (trains: count, gap, speed ≤ 3 m/s) — exists; extend it to trains and to light-bridge anchors.
- `sway` (band oscillating across a walkway: amplitude, width, period).
- `rotor` (sectors around a hub: r0, r1, arms, arm width in degrees, period).
- `gaze` (a wedge from an off-map pivot, constant-speed back-and-forth sweep; pillars inside its rect cast a lee).
- `tide` (a dark level that rises over cells below a height: base, amplitude, period, night rise).
- `shutter` (louvre wave: segments open in sequence: period, open, step).
- `front` (tug-of-war: position = base − push × braziers lit + amplitude × breath(t); eclipse push).
- `mirror` (black twin of a cloud, mirrored about an axis, always `wall`).
- `eclipse` (a window of the day: sun → dapple everywhere, wall movers and static walls grow by 4 m; lamps unaffected).
- Gates and acts: light-bridges (alive while the anchor is lit), drifting islets (a walkable platform on a period),
  hour-gates, doors fed by prism beams, braziers (permanent once lit), levers.

## Phase 3: Levels (one at a time; each one gets an in-game preview before the next)
Build in this order, so each preview shows something new: **L1 First Light → L5 Temple (eclipse) → L6 Hourpipe (front)
→ L2 Canopy → L7 Isles → L3 Gloamcap → L4 Prism → L8 Rimeglass.** Layouts, lamp names, rooms, windows and timings are in
proposal §5 and `levels-v7.mjs`. Props are from `ASSET_TABLE.md`. Keep the existing collider fixes: **Canopy Rock_A radius
1.45** (Tree D climb open) and **Isles Rock_A radius 1.15** (Island B bridge mouth clear). The v7 layouts assume both.

## Phase 4: Solver, audit, acceptance (must pass before Paul sees a preview)
- Extend `game/solver.js` for wall drain + drag, movers sampled at 0.5 s, eclipse and swell, braziers/levers as switch state,
  and bridge/islet/gate availability.
- For **every level on high, mobile and low**: default, margin-15 and margin-25 solve; rush and rush-sprint have no plan;
  no-act has no plan where acts exist; the naive route fails. The audit runs from every lamp, every switch state and 8 start
  times: **0 soft-locks**. Report minM and solve time per preset; compare with proposal §8.1.
- Per room, from its lamp: solo solve exists; a blind dash fails in ≥ 30 % of arrival moments, or the naive route fails
  (rubric F4).
- Phone check: 60 fps with the eclipse post effect and the wall material on the mobile preset.

## Not in scope
No change to Foto's controls or the camera rig, beyond keeping each room's next lamp in view (proposal F10).

## Answers to Coder's v7-engine questions (9:21 AM, v7-engine @ 03f6f5d)

I read `docs/MOVERS.md`, ran the engine's own `solveLevel` on a draft v7 First Light and a two-suns terrace probe in a local
lab copy (the branch is untouched), and used the fairness rules: warn before danger, readable on Mobile/Low, margins
verified by the solver. The numbers are in proposal §8.4.

1. **Real ferry platforms, or timed slabs?** **Timed slabs sliding into a gap, with a dwell, for v7.** Every v7 crossing
   (light-bridges, drifting islets, the Isles bridges) is designed as a slab that docks, waits at least 3 s, and leaves. Gate
   it with `near(...)` and `gateAll`, as in the sandbox. Reason: the solver can't plan rides, and an unverified ride breaks
   rule F12 (no soft-locks). A docked slab is also easier to read on a phone than a moving one. Revisit ferries only once
   the solver can plan riding.
2. **Switch-triggered movers follow the level clock, not the pull moment. OK?** **Yes, OK, with one rule:** a triggered
   mover must be safe and readable at any phase when it switches on. Either it only moves in shade-neutral ways, or its cycle
   is short (≤ 12 s) with a visible telegraph. Then pulling a lever at a "bad" moment costs at most one cycle of waiting,
   never a death. Braziers in v7 are permanent "set" switches that move a front's base position, so they're unaffected.
   Reason: determinism keeps the solver and the audit valid, which matters more than a "starts when pulled" feel.
3. **Evil sun: on top of the normal rules, cancel good light, or its own HUD status?** **Keep it on top of the normal rules
   (current), and add a HUD status.** On top is what the levels need. In good sun it nets 30 − rate: a "burn" you can still
   outlast. In shade it stacks on the shade drain, which is the moving umbral wall the proposal asks for (at rate 40 and
   drainMul 1.5: 21 + 40 = 61/s). Cancelling good light hides the rule. Add a distinct HUD/status state "burning" (red rim on
   the meter), separate from 'shade', so players learn the two dangers apart. Keep death cause 'shade', but use a different
   death line.
4. **Should warnings and countdowns cover the evil sun?** **Yes, always.** The time-based warning (C-P5) must use the total
   drain, evil included. Shade-creep/telegraphs must preview approaching evil exposure 2.5–3 s ahead, the same as good-sun
   shade. Without that, the evil sun breaks "warn before danger" (F8).
5. **Evil-sun shadows only on High; phones get no cue. A cheap cue?** **Yes. And the rule itself must not depend on quality.**
   (a) Phones: tint the ground red-violet where evil exposure > threshold, using the existing exposure samples on a coarse
   grid (~2 m, updated at 4–5 Hz). Add a red rim on Foto's light ring and a sound cue (Sound list S2) when Foto enters it.
   (b) `evilAt` and `sunExposure` still use 2 samples on mobile/low (`SAMPLES_LOW` / `SAMPLES_FAST`). That is the v6.3
   Canopy bug (C-P1), now for both suns. Game rules must use the same samples on every preset.
6. **startLamp on every level, and when to remove the prologue?** **startLamp on every level, starting with the first v7
   level that lands.** Each level's start lamp is named in proposal §2/§5. Remove the prologue **in the same release as v7
   First Light**, because First Light absorbs the Vale's beats (lamp waits, walls, clouds, a climb or tunnel). Until then the
   Vale stays as it is. Both changes ship only after Paul's explicit go-ahead.
7. **Which drainMul and evil drain rate?** **drainMul 1.5 for L1–L4, at most 1.5 everywhere until a level's own solver
   runs prove more is fair. Evil sun rate 40 (threshold 0.26) as the default, 45–50 only in the finale, never 62.**
   Evidence from the real engine:
   - First Light at drainMul 1.0 has no catch: sprint-rush passes and the naive walk reaches the goal.
   - At 1.5 the careful plan keeps minM 30 on high and 27 on mobile and low; rush, sprint-rush and naive all fail; the audit
     finds 0 soft-locks.
   - At 1.75 there is no plan at all, and 20 of 24 audit starts soft-lock.
   - On the terrace probe, evil 62 + drainMul 1.5 forces a 193 s plan that waits for the evil sun to set. That is harsh, as
     you said. Evil 40 gives a burn that a short crossing survives (minM 70), so its catches must come from longer exposed
     stretches, not a higher rate.
   Per-level values go in each level's def and must pass margin-25 on high, mobile and low before Paul sees a preview.

### What the engine still needs for the v7 proposal
- **Umbral walls (per-zone drain):** v7 asks for wall bands that drain 50/s and slow Foto. Today `walls` block and cast
  ordinary shade. Options: (a) a `drainZone` target kind (box volume, rate, drag) read by the rule and the solver; or (b) use
  the evil sun plus shade stacking for moving walls, and solid walls for static ones (what the First Light port does).
  Static walls that block are fine for v7. Moving walls need (a) or the evil-sun route.
- **Eclipse:** a keyframed good-sun intensity dip (`suns.good.motion` with an `i` channel) plus wall-mover swell keyframes.
  The schema already allows this; it needs a telegraph hook.
- **Tug-of-war front:** a `wall` or `occluder` mover whose path depends on switch state (braziers lit). Use
  `trigger`/keys per brazier count, or a `motion` that reads `sw`. Please confirm `evalMotion` can take a base offset from
  `sw`.
