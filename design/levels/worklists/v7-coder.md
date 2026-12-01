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

### What the engine still needs for the v7 proposal (updated while porting L2–L8 onto 03f6f5d)
How each gap is stubbed today is in `v7/engine-port/levels-v7-port.js`. The stubs are faithful about *where and when* shade
falls. Each item says what a stub cannot do. Proposed APIs follow the MOVERS.md style.

1. **Drain zones (umbral walls: 50/s plus a slow).** Needed by L2 boughs and trunk shadows, L3 tide, L4 crown ribs, L5 porch,
   louvres and eclipse swell, L6 fronts and louvres, L7 black isle and black twin, L8 fronts and swell.
   API: mover target `{ kind: 'drainZone', shape: 'box'|'sph', size: [w, h, d] | r, rate: 50, drag: 0.6, scaleWithDrainMul: false }`
   and `w.v7.zoneAt(p) -> { rate, drag } | null`. Used by the live rate (`-zone.rate` unless in a lamp ring; speed × drag) and by
   `solveLevel`'s `rateAt` and edge time (`dt / drag`). A lamp ring and any light source flagged `safe` win over it (art
   decisions a and b).
   Stub today: an invisible `occluder` box around Foto's sample points. It reads as open shade (14–16 × 1.5 = 21–24/s) and
   doesn't slow Foto. Effect: catches are softer than in the harness. In L2, the sprint-rush and the naive walk survive the
   morning bands.
2. **Eclipse with a telegraph.** Needed by L5 (f 0.58–0.63) and L8 (f 0.53–0.57).
   API: `suns.good.eclipse: { windows: [[f0, f1]], dim: 0.45, telegraph: 6 }`. `evalSunsAt` multiplies the good sun's intensity
   by `dim` inside a window. Add `w.v7.eclipseAt(t) -> { active, lead }` so HUD and sound can warn `telegraph` seconds ahead,
   and the solver can read it too. Wall swell already works with keyed `wall`/`drainZone` movers.
   Stub today: a level-wide occluder veil (t 0.45) keyed over 'cycle', so the sun reads as dapple, plus keyed swell zones.
   No telegraph and no dimming of the sky.
3. **Brazier-driven tug-of-war front.** Needed by L6 R2 and L8 R3, plus the plain breathing fronts in L6 R3/R4 and L8 R4.
   API: `{ kind: 'front', rect: [x0, z0, x1, z1], axis: 'z', dir: ±1, base: [12, 6.66, 1.32, -4] (reach by number of braziers
   lit, in cells), sw: [0, 1, 2], amp, period, phase, push: { eclipse: 6 }, drain: 'zone'|'shade' }`. Each apply, the engine
   sizes one box from the rect edge: reach = base[count lit] + amp · (0.5 + 0.5 sin). Nothing spills past the rect.
   Stub today: one held band per brazier (its `trigger` is that brazier) plus one pulse zone per breathing column.
   - This matches the harness exactly when braziers are lit in order. Out of order, each brazier removes its own band
     instead of "one band per brazier lit".
   - A rigid sliding box can't do this: it spills past the end of the rect into the next room. I hit that bug in the port
     and fixed it.
4. **One-way acts in the solver.** Braziers, the root-bell and prisms are one-way in live play (`use` sets 1), but
   `solveLevel` only knows `toggle` and `cycle`. API: `act: { sw, kind: 'set', v: 1 }` (solver: `sw[a.sw] = a.v`). Today they
   are `toggle` in the nav, so the audit also covers un-lighting a brazier. That is conservative.
5. **Light sources as data.** Needed for petals (3 m safe radius, night), crystal pools, beam-lit halls and sun-pipe pools.
   API: mover target `{ kind: 'light', r: 3, value: 0.75, safe: true }` (keys or a trigger say when it is on), read by a
   built-in `w.v7.lightAt(p)` that is maxed into exposure both live and in the solver.
   Stub today: a hand-written `def.light` that reads hidden `mesh` "flag" movers through `w.v7.at(id)`.
6. **Light-bridges (a platform that exists while its anchor is in sun).** Needed by L7 Skyhearth and Fin Lee.
   API: a platform option `enabledBy: { exposureAt: [x, z], min: 0.62 }`, evaluated in `apply` (the collider moves away when
   off), plus `w.v7.enabled(id)` for nav gates.
   Stub today: `def.tick` toggles a `colBox`, and the nav gate calls `K.sunExposure(anchor)`.
7. **The evil-sun gaze as a sector, not the whole sky.** The harness gaze is a band sweeping from a pivot. The engine's evil
   sun lights everything it can see. API: `suns.evil.sector: { pivot: [x, z], halfAngle, rect }`; `evilAt` returns 0 outside.
   Stub today (L8): the evil sun sits low in the west (22°) and sweeps ±44° every 16 s, with an `i`-channel gap (off 35 % of
   each sweep). Rime walls west of the bridge run and the rim give a lee, and ice pillars give cover.
8. **`near()` ignores height.** Bobbing islets and sinking bridges move in y, so `w.v7.near` is always true for them. Add an
   optional y band (`near(id, x, z, r, { y: [lo, hi] })`) or document `at(id).p[1]`, which the port uses now.
9. **Same light samples on every preset.** `sunExposure` and `evilAt` use SAMPLES_LOW on mobile and low. Most ported levels
   give identical results on the three presets, because the zones fully enclose Foto, but L3's real cloud shadows already
   differ (careful minM 36 on high vs 31 on mobile/low). Thin real shadows (a pillar's lee, cloud edges) will differ more. Ask: one sample set for gameplay on every preset, with fewer samples only for visuals.
