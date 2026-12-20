// Level file schema (Zod's v4 API via the zod/v4 subpath of zod 3.25, imported as zod/v4: its types infer correctly with this repo's strictNullChecks: false). One source of truth for the shape of levels/<level>/level.json, heights.json and
// variants.json: the TypeScript types below are inferred from these schemas, and scripts/validate-levels.mjs
// (run by npm run verify) checks every level folder against them plus the cross-reference rules in
// checkLevelRefs(). The game bundle imports only the inferred types (type-only), so Zod never ships to players.
// Format notes: docs/LEVEL_FORMAT.md.
import { z } from 'zod/v4';
import { compileOrbit, maxElevation, windows, type CustomOrbitFn, type SkyContext } from './orbits-data.js';
import { PHYSICS_BASE } from './physics.js';

const num = z.number().finite();
const int = z.number().int();
const swIdx = int.min(0);
const V2 = z.tuple([num, num]);
const V3 = z.tuple([num, num, num]);
const Rect = z.tuple([num, num, num, num]);
const Seg = z.tuple([num, num, num, num]);

// ---------------------------------------------------------------- terrain
export const TerrainSchema = z
  .object({
    origin: V2,
    size: V2,
    res: num.positive(),
    nX: int.min(2),
    nZ: int.min(2),
    /** file name of the exact height grid, relative to the level folder */
    heights: z.string().regex(/^[\w.-]+\.json$/),
    surface: z.string(),
    maxSlopeDeg: num,
    stepHeight: num,
    triangulation: z.enum(['v00-v11', 'v01-v10']),
    mesh: z.boolean(),
    surfaces: z.array(z.object({ rect: Rect, surface: z.string() }).strict()),
  })
  .strict();

/** Exact height grid: rows[z][x] in integer steps of 0.001 m ("unit"), so every height round-trips bit-exactly. */
export const HeightsSchema = z
  .object({
    unit: z.literal(0.001),
    nX: int.min(2),
    nZ: int.min(2),
    rows: z.array(z.array(int.min(-100000).max(100000))),
  })
  .strict()
  .superRefine((h, ctx) => {
    if (h.rows.length !== h.nZ) ctx.addIssue({ code: 'custom', message: 'rows.length ' + h.rows.length + ' != nZ ' + h.nZ });
    h.rows.forEach((r, i) => {
      if (r.length !== h.nX) ctx.addIssue({ code: 'custom', path: ['rows', i], message: 'row length ' + r.length + ' != nX ' + h.nX });
    });
  });

// ---------------------------------------------------------------- placed things
const Lamp = z
  .object({ x: num, z: num, up: num.min(0).optional(), kind: z.enum(['post', 'shrine']), name: z.string().min(1), goal: z.boolean().optional(), r: num.optional() })
  .strict();
const StartLamp = z
  .object({ x: num, z: num, kind: z.enum(['post', 'shrine']), name: z.string().min(1), face: num.optional(), offset: V2.optional() })
  .strict();
const ColBox = z
  .object({
    id: z.string(),
    x: num, y: num, z: num, w: num, h: num, d: num, yaw: num,
    occlude: z.boolean().optional(), noCam: z.boolean().optional(), surface: z.string().optional(),
    water: z.boolean().optional(), gap: z.boolean().optional(),
  })
  .strict();
/** collider box whose base snaps to the terrain at (x, z) */
const GroundBox = z
  .object({ id: z.string(), x: num, z: num, w: num, h: num, d: num, yaw: num, occlude: z.boolean().optional(), surface: z.string().optional() })
  .strict();
const Wall = z
  .object({
    id: z.string(),
    height: num, thick: num, color: int,
    occlude: z.boolean().optional(), castShadow: z.boolean().optional(), y: num.optional(),
    segments: z.array(Seg).min(1),
  })
  .strict();

// ---------------------------------------------------------------- movers (named motion types: keys | path)
const SwitchTrigger = z.union([
  z.object({ sw: swIdx, on: num, rest: num }).strict(),
  z.object({ allSw: z.array(swIdx).min(1), on: num, rest: num }).strict(),
]);
const KeysMotion = z
  .object({
    type: z.literal('keys'),
    period: num, unit: z.enum(['f', 's']).optional(), mode: z.enum(['clamp', 'loop', 'pingpong']),
    trigger: SwitchTrigger.optional(),
    keys: z.array(z.object({ at: num, p: V3, i: num.optional() }).strict()).min(2),
  })
  .strict();
const PathMotion = z
  .object({
    type: z.literal('path'),
    points: z.array(V3).min(2), period: num, phase: num,
    mode: z.enum(['clamp', 'loop', 'pingpong']), ease: z.enum(['linear', 'smooth']).optional(),
  })
  .strict();
const MoverTarget = z.union([
  z.object({ kind: z.literal('wall'), size: V3, occlude: z.boolean().optional(), color: int.optional() }).strict(),
  z.object({ kind: z.literal('cloud'), r: num, sy: num, t: num, puffs: int }).strict(),
  /** sandbox levels: a safe light pool (no shader light; src/mechanics/movers.ts kind 'light'), e.g. the village sunpool's night glow */
  z.object({ kind: z.literal('light'), r: num.positive(), value: num.optional(), safe: z.boolean().optional(), rate: num.optional(), visual: z.boolean().optional() }).strict(),
]);
const Mover = z
  .object({
    id: z.string(),
    audioKind: z.string().optional(),
    telegraph: z.object({ lead: num }).strict().optional(),
    motion: z.union([KeysMotion, PathMotion]),
    target: MoverTarget,
  })
  .strict();

// ---------------------------------------------------------------- suns (look and effect; where they move is level.ts orbits)
const Suns = z
  .object({
    good: z.object({ intensity: num, effect: z.literal('charge') }).strict(),
    evil: z
      .object({
        color: int, intensity: num, effect: z.literal('drain'), rate: num, threshold: num,
        window: V2, telegraph: z.object({ lead: num }).strict(),
      })
      .strict(),
  })
  .strict();

// ---------------------------------------------------------------- solver navigation + gates (everything that decides finishability)
const NavAct = z.object({
  sw: swIdx, kind: z.enum(['set', 'toggle']), v: int, label: z.string(),
  dur: num.optional(), needsSun: z.boolean().optional(), needsEclipse: z.boolean().optional(),
  needsSw: z.array(swIdx).min(1).optional(),
}).strict();
export const NavigationSchema = z
  .object({
    /** local (x, z) of the solver's start and goal nodes */
    start: V2,
    goal: V2,
    /** goal node height above the terrain (raised goal deck; default 0) */
    goalUp: num.min(0).optional(),
    /** named nodes; an act is what Foto does there (sets a switch) */
    // up: height of the walk surface above the terrain (raised decks in sandbox levels; absent = on the terrain, as in Level 1)
    anchors: z.array(z.object({ name: z.string().regex(/^[a-z][\w]*$/), at: V2, up: num.min(0).optional(), act: NavAct.optional() }).strict()),
    /** walkable lattice: x/z ranges and step (m), terrain inBounds pad, anchor keep-clear radius, walk-link length, blocker sample step */
    lattice: z
      .object({ x: V2, z: V2, step: num.positive(), inBoundsPad: num.min(0), anchorClear: num.min(0), link: num.positive(), sampleStep: num.positive() })
      .strict(),
    /** segments walk links may not cross (walls, fences, logs, water) */
    blockers: z.array(z.object({ from: V2, to: V2, radius: num.positive(), note: z.string().optional() }).strict()),
    /** jump edges between two named nodes */
    jumps: z.array(z.tuple([z.string(), z.string()])),
    /** extra walk links between two named nodes */
    links: z.array(z.tuple([z.string(), z.string()])),
  })
  .strict();
export const GateSchema = z
  .object({
    /** the gate mover id (also trials[].gate.id) */
    id: z.string(),
    /** trial that unlocks it */
    trial: z.string(),
    /** solver gated edge between two named nav nodes */
    nav: z.tuple([z.string(), z.string()]),
    /** switches the solver's gated edge needs (default: gameNeeds) */
    solverNeeds: z.array(swIdx).min(1).optional(),
    /** switches the game's gate opens on (gate mover trigger.allSw, gate orbs, gate-line barrier) */
    gameNeeds: z.array(swIdx).min(1),
    /** invisible gate-line barrier: local z of the line and half width of the opening */
    barrier: z
      .object({
        lz: num, halfOpen: num.positive(),
        /** optional local segment (sandbox levels): centre x, half width and deck height; default: the full-width line on the terrain */
        lx: num.optional(), halfWidth: num.positive().optional(), up: num.min(0).optional(),
      })
      .strict(),
    /** solver edge kind for the gated edge (default walk; jump for a gated hop between raised decks) */
    kind: z.enum(['walk', 'jump']).optional(),
  })
  .strict();
export const GateBarrierSchema = z.object({ halfWidth: num.positive(), height: num.positive(), depth: num.positive() }).strict();
/** A trial's declared switch logic: what it sets, what it reads, and what it unlocks. */
const TrialLogic = z
  .object({
    sets: z.array(swIdx),
    reads: z.array(swIdx),
    /** reads of switches another trial sets: must be declared here (hand-off) */
    imports: z.array(z.object({ trial: z.string(), sw: z.array(swIdx).min(1) }).strict()).optional(),
    /** gate id this trial opens, or a hand-off target trial id */
    unlocks: z.string(),
  })
  .strict();

// ---------------------------------------------------------------- sundial, rooms, events, triggers
const Mark = z.object({ f: num, label: z.string(), color: z.string(), go: z.boolean() }).strict();
const Room = z
  .object({ id: z.string(), rect: Rect, role: z.string(), counterSunMode: z.enum(['hidden', 'faint', 'smudge', 'full']), from: num.optional() })
  .strict();
type When = { f?: number; zMin?: number; zMax?: number; xMin?: number; xMax?: number; goal?: string; or?: When[] };
const When: z.ZodType<When> = z.lazy(() =>
  z
    .object({
      f: num.optional(),
      zMin: num.optional(),
      zMax: num.optional(),
      xMin: num.optional(),
      xMax: num.optional(),
      goal: z.string().optional(),
      or: z.array(When).optional(),
    })
    .strict()
);
const EventFx = z
  .object({
    birds: num.optional(), birdsFade: num.optional(), dread: num.optional(), dreadFade: num.optional(),
    counterSunMode: z.enum(['hidden', 'faint', 'smudge', 'full']).optional(), announce: z.boolean().optional(),
    lampHint: z.string().optional(), bloomPulse: z.boolean().optional(), keepCounterSunHorizon: z.boolean().optional(),
    audio: z.string().optional(),
  })
  .strict();
const LevelEvent = z.object({ id: z.string(), once: z.boolean(), when: When, fx: EventFx }).strict();
/** trigger prompt demo kinds are named behaviours of the tutorial prompt system */
const Demo = z.union([
  z.object({ kind: z.enum(['walk', 'jump', 'use']), from: V2 }).strict(),
  z.object({ kind: z.literal('beacon') }).strict(),
]);
const Trigger = z
  .object({
    id: z.string(),
    once: z.boolean(),
    when: When,
    prompt: z
      .object({
        title: z.string(), body: z.string(), short: z.string(), at: V2, demo: Demo,
        tone: z.enum(['info', 'good', 'warn']), dur: num.positive(),
      })
      .strict(),
  })
  .strict();

// ---------------------------------------------------------------- interactables (named behaviours) and trials
/** Named behaviour "sluiceBell": rings, sets sw, and names the pair switch in its line (src/worlds/L1/l1-bell.ts). */
const Interactable = z
  .object({ id: z.string(), behaviour: z.literal('sluiceBell'), x: num, z: num, r: num.positive(), sw: swIdx, pairSw: swIdx })
  .strict();
const Polarity = z.enum(['sun', 'eclipse']);
const TrialNum = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]); // village: up to six trials
const Trial = z
  .object({
    id: z.string(),
    trialNum: TrialNum,
    name: z.string(),
    logic: TrialLogic,
    gate: z
      .object({
        id: z.string(), trialNum: TrialNum, name: z.string(),
        lx: num, lz: num, width: num, height: num.optional(), up: num.min(0).optional(),
        orbs: z.array(z.object({ id: z.string(), polarity: Polarity, swIdx }).strict()).min(1),
      })
      .strict(),
    shutters: z
      .array(
        z
          .object({
            id: z.string(), name: z.string(), swIdx, lx: num, lz: num, w: num, h: num, d: num,
            slideOffset: V3, leverLx: num, leverLz: num, conduitPoints: z.array(V2).optional(),
          })
          .strict()
      )
      .optional(),
    receptors: z
      .array(
        z
          .object({
            id: z.string(), name: z.string(), polarity: Polarity, lx: num, lz: num, swIdx,
            hoodOpenDir: z.enum(['+x', '-x', '-z', '+z']).optional(), conduitPoints: z.array(V2),
          })
          .strict()
      )
      .optional(),
    mirrors: z
      .array(
        z
          .object({
            id: z.string(), name: z.string(), polarity: Polarity, lx: num, lz: num, yawAngles: z.array(num).min(1),
            initialIdx: int.min(0), solutionIdx: int.min(0), targetReceptorId: z.string(), maxRange: num.optional(), swIdx,
          })
          .strict()
      )
      .optional(),
    bellConduits: z.array(z.object({ id: z.string(), swIdx, polarity: Polarity, points: z.array(V2) }).strict()).optional(),
    // sun seals: charged by standing on them in unbroken sun (src/core/sun-act.ts, shared with the solver's needsSun acts)
    sunSeals: z
      .array(z.object({ id: z.string(), name: z.string(), swIdx, lx: num, lz: num, chargeSec: num.positive(), radius: num.positive().optional(), up: num.min(0).optional(), conduitPoints: z.array(V2).min(2), conduitUp: z.array(num.min(0)).optional() }).strict())
      .optional(),
  })
  .strict();

// ---------------------------------------------------------------- art model hooks
const ArtNode = z.union([
  z.string(),
  z.object({ node: z.string(), cast: z.boolean().optional(), section: num.optional(), fit: z.string().optional(), slots: z.array(V3).optional() }).strict(),
]);
const Art = z
  .object({
    models: z.record(z.string(), ArtNode),
    walls: z.record(z.string(), ArtNode),
    zones: z.record(z.string(), ArtNode),
    sky: z.record(z.string(), ArtNode),
    swap: z.record(z.string(), z.string()),
    organicTint: z.boolean(),
  })
  .strict();

// ---------------------------------------------------------------- dressing plan inputs (art layer only)
/**
 * Inputs to the art layer's dressing plan (terrainFromSpec: groundcover / set-dressing keep-clear areas, path
 * markers, room footprints, water edges). Carried verbatim from the old design-repo L1.json so the dressing
 * stays identical. Not gameplay: nothing here makes a lamp, collider, zone or switch.
 */
const Dressing = z
  .object({
    spawn: z.object({ x: num, y: num, z: num, face: num }).strict(),
    lamps: z.array(Lamp),
    acts: z.array(z.object({ id: z.string(), x: num, z: num }).passthrough()),
    walls: z.array(Wall),
    zones: z.array(z.object({ id: z.string(), kind: z.string() }).passthrough()),
    rooms: z.array(Room),
    waterEdges: z.array(z.object({ id: z.string(), colBox: z.string() }).passthrough()),
  })
  .strict();

const ShadeZone = z.union([
  z
    .object({
      id: z.string().min(1),
      kind: z.literal('shade'),
      mech: z
        .object({
          type: z.literal('rotor'),
          period: num.positive(),
          phase: num.optional(),
        })
        .strict(),
      shape: z
        .object({
          cx: num,
          cz: num,
          r0: num.min(0),
          r1: num.positive(),
          arms: int.min(1),
          armW: num.positive(),
        })
        .strict(),
      rect: Rect.optional(),
      visual: z.boolean().optional(),
      visY: num.optional(),
    })
    .strict(),
  z
    .object({
      id: z.string().min(1),
      kind: z.literal('shade'),
      rect: Rect,
      mech: z
        .object({
          type: z.literal('shutter'),
          axis: z.enum(['x', 'z']),
          period: num.positive(),
          open: num.min(0),
          step: num.optional(),
          phase: num.optional(),
          segs: z.array(V2).min(1),
        })
        .strict(),
      shape: z.object({ axis: z.enum(['x', 'z']).optional() }).strict().optional(),
      visual: z.boolean().optional(),
      visY: num.optional(),
    })
    .strict(),
]);

// ---------------------------------------------------------------- the level file
export const Rules = z.object({ shade: num, night: num, dapple: num, sun: num, wall: num, evil: num }).strict();
export const LevelSchema = z
  .object({
    format: z.literal(1),
    id: z.string().min(1),
    name: z.string().min(1),
    sub: z.string(),
    goalName: z.string(),
    intro: z.string(),
    outro: z.string(),
    origin: V2,
    day: num.positive(),
    night: num.positive(),
    startF: num.min(0).max(1),
    floorY: num,
    killY: num,
    /** theme id resolved in code (e.g. "first-light" -> L1_THEME) */
    theme: z.enum(['first-light']),
    /** one entry per puzzle switch; swInit starts them all at 0 */
    switches: z.array(z.object({ sw: swIdx, name: z.string() }).strict()).min(1),
    terrain: TerrainSchema,
    bounds: z.object({ walkable: z.array(V2).min(3), lips: num }).strict(),
    startLamp: StartLamp,
    lamps: z.array(Lamp),
    /** sandbox levels: non-lamp rest points (sunpools) that save Foto's place; no light, no ring, not counted as lamps */
    /** sandbox levels: the distant sky temple glimpsed high above (visual only) */
    skyTemple: z.object({ x: num, z: num, y: num, size: num.positive(), alpha: num.min(0).max(1), color: z.tuple([num, num, num]) }).strict().optional(),
    restPoints: z.array(z.object({ name: z.string().min(1), x: num, z: num, up: num.min(0).optional(), r: num.positive(), respawn: V2.optional() }).strict()).optional(),
    goal: z.object({ x: num, z: num, up: num.min(0).optional(), r: num.positive() }).strict(),
    colBoxes: z.array(ColBox),
    groundBoxes: z.array(GroundBox),
    walls: z.array(Wall),
    zones: z.array(ShadeZone),
    movers: z.array(Mover),
    navigation: NavigationSchema,
    gates: z.array(GateSchema).min(1),
    gateBarrier: GateBarrierSchema,
    interactables: z.array(Interactable),
    trials: z.array(Trial),
    art: Art,
    suns: Suns,
    marks: z.array(Mark),
    rooms: z.array(Room),
    events: z.array(LevelEvent),
    triggers: z.array(Trigger),
    dressing: Dressing,
  })
  .strict();

// ---------------------------------------------------------------- level.ts blocks: orbits and physics
const Dir = z.union([z.literal(1), z.literal(-1)]);
const Easing = z.enum(['linear', 'smooth']);
const Mode = z.enum(['pingpong', 'loop']);
const Leg = z.tuple([num.min(0).max(1), num.min(0).max(1)]).refine(([a, b]) => a < b, 'a lit leg is [from, to] with from < to');
const orbitCommon = { period: num.positive(), phase: num.optional(), direction: Dir.optional(), easing: Easing.optional() };
const BinaryOrbitSchema = z
  .object({
    kind: z.literal('binary'), pattern: z.enum(['auto', 'binary', 'figure8', 'eclipse']),
    period: num.positive(), phase: num.optional(), direction: Dir.optional(),
    azimuthDeg: V2.optional(), elevationDeg: num.optional(), swingDeg: num.optional(), tiltDeg: num.optional(),
    minElevationDeg: num.min(-90).max(90).optional(), maxElevationDeg: num.min(-90).max(90).optional(),
  })
  .strict();
/** Per-act sky: one binary pair per act, picked by Foto's local z (src/levels/orbits-data.ts binaryAtZ). */
const ActsOrbitSchema = z
  .object({
    kind: z.literal('acts'),
    acts: z
      .array(z.object({ fromZ: num, name: z.string().optional(), orbit: z.union([BinaryOrbitSchema, z.object({ preset: z.literal('binaryAuto'), period: num.positive() }).strict()]) }).strict())
      .min(1),
  })
  .strict();
export const OrbitSchema = z.union([
  ActsOrbitSchema,
  z.object({ preset: z.literal('binaryAuto'), period: num.positive() }).strict(),
  z
    .object({ preset: z.literal('westernGaze'), period: num.positive(), elevationDeg: num.min(-90).max(90), swingDeg: num.positive().max(80), unlitLeg: num.min(0.01).max(0.99) })
    .strict(),
  z
    .object({
      kind: z.literal('binary'), pattern: z.enum(['auto', 'binary', 'figure8', 'eclipse']),
      period: num.positive(), phase: num.optional(), direction: Dir.optional(),
      azimuthDeg: V2.optional(), elevationDeg: num.optional(), swingDeg: num.optional(), tiltDeg: num.optional(),
      minElevationDeg: num.min(-90).max(90).optional(), maxElevationDeg: num.min(-90).max(90).optional(),
    })
    .strict()
    .refine((o) => (o.minElevationDeg ?? 6.5) <= (o.maxElevationDeg ?? 76), 'minElevationDeg must be <= maxElevationDeg'),
  z
    .object({
      kind: z.literal('swing'), ...orbitCommon, azimuthDeg: num.optional(), elevationDeg: num.min(-90).max(90),
      /** <= 80: the engine interpolates key directions linearly, so wider swings would sag toward the centre */
      swingDeg: num.positive().max(80),
      tiltDeg: num.optional(), mode: Mode.optional(),
      /** 0 (always lit) or 0.01..0.99 */
      unlitLeg: num.min(0).max(0.99).refine((u) => u === 0 || u >= 0.01, 'unlitLeg must be 0 or >= 0.01').optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('path'), ...orbitCommon,
      path: z.union([
        z.object({ shape: z.literal('arc'), azimuthDeg: num, spanDeg: num, elevationDeg: num, riseDeg: num }).strict(),
        z.object({ shape: z.literal('ellipse'), azimuthDeg: num, elevationDeg: num, radiusDeg: z.tuple([num.positive(), num.positive()]), tiltDeg: num.optional() }).strict(),
        z.object({ shape: z.literal('tiltedCircle'), azimuthDeg: num, elevationDeg: num, radiusDeg: num.positive().max(89), tiltDeg: num.optional() }).strict(),
      ]),
      litLegs: z.array(Leg).min(1).optional(), samples: int.min(4).max(256).optional(), mode: Mode.optional(),
    })
    .strict(),
  z.object({ kind: z.literal('custom'), ...orbitCommon, fn: z.string().min(1), samples: int.min(4).max(256).optional(), mode: Mode.optional() }).strict(),
]);
/** The Anti-Sun has no binary form of its own (the binary pair is set on the sun and places both bodies). */
const AntiSunOrbit = OrbitSchema.refine((o) => !('kind' in o && (o.kind === 'binary' || o.kind === 'acts')) && !('preset' in o && o.preset === 'binaryAuto'), {
  message: 'antiSun cannot be binary: put the binary pair on orbits.sun',
});
export const OrbitsSchema = z.object({ sun: OrbitSchema, antiSun: AntiSunOrbit.optional() }).strict();
const pos = num.positive();
export const PhysicsSchema = z
  .object({
    movement: z
      .object({
        walkSpeed: pos, sprintMul: pos, accel: pos, decel: pos, jumpImpulse: pos, doubleJumpMul: pos, gravityMul: pos,
        gravity: z.object({ apex: pos, riseHeld: pos, riseCut: pos, fall: pos }).partial().strict(),
        coyoteMs: num.min(0), jumpBufferMs: num.min(0), airControl: pos, airDrag: num.min(0),
      })
      .partial()
      .strict(),
    light: z.object({ shade: num.min(0), night: num.min(0), dapple: num.min(0), sun: pos, wall: num.min(0), evil: num.min(0), drainMul: pos }).partial().strict(),
    thresholds: z.object({ sunAbove: num.min(0).max(1), dappleAbove: num.min(0).max(1), shadedAtOrBelow: num.min(0).max(1) }).partial().strict(),
    antiSun: z.object({ burnRate: num.min(0), openRate: num.min(0) }).partial().strict(),
  })
  .partial()
  .strict()
  .superRefine((p, ctx) => {
    // compare the resolved values (a partial override is merged over PHYSICS_BASE)
    const t = p.thresholds || {};
    if ((t.dappleAbove ?? PHYSICS_BASE.thresholds.dappleAbove) >= (t.sunAbove ?? PHYSICS_BASE.thresholds.sunAbove)) {
      ctx.addIssue({ code: 'custom', path: ['thresholds'], message: 'dappleAbove must be below sunAbove (after merging over PHYSICS_BASE)' });
    }
  });

/** Shortest light window (seconds) a trial needs under the level's orbit for the sanity check. */
export const MIN_TRIAL_WINDOW_S = 2;

/**
 * Orbit sanity + per-trial sun windows, by the game's own orbit code (src/levels/orbits-data.ts, src/core/orbits.ts).
 * A trial whose receptors need the sun (or the Anti-Sun, for eclipse receptors) must get a lit window of at least
 * MIN_TRIAL_WINDOW_S seconds during the day at its place in the valley. The solver is still the real proof.
 */
export function checkLevelOrbits(
  L: LevelFile,
  orbits: z.infer<typeof OrbitsSchema>,
  customFns: Record<string, CustomOrbitFn> = {}
): { problems: string[]; windows: Record<string, Record<string, number>> } {
  const problems: string[] = [];
  const info: Record<string, Record<string, number>> = {};
  let ctx: SkyContext;
  try {
    ctx = {
      day: L.day,
      startF: L.startF,
      sun: compileOrbit(orbits.sun as any, customFns),
      anti: orbits.antiSun ? compileOrbit(orbits.antiSun as any, customFns) : null,
    };
  } catch (e: any) {
    return { problems: ['orbits: ' + e.message], windows: info };
  }
  if (ctx.sun.binary && ctx.sun.binary.period < 18) problems.push('orbits.sun: binary period must be >= 18 s (the engine clamps shorter periods)');
  const maxEl = maxElevation(ctx.sun, L.day, L.startF);
  if (!(maxEl > 0)) problems.push('orbits.sun: the sun never rises above the horizon (max elevation ' + maxEl.toFixed(1) + ' deg)');
  if (ctx.anti && !ctx.sun.binary && maxElevation(ctx.anti, L.day, L.startF) <= 0) problems.push('orbits.antiSun: never rises above the horizon while lit');
  const zGoal = L.navigation.goal[1] || 254;
  for (const t of L.trials) {
    const recs = t.receptors || [];
    const zs = recs.map((r) => r.lz);
    const progress = Math.max(0, Math.min(1, (zs.length ? Math.min(...zs) : t.gate.lz) / zGoal));
    const need = new Set(recs.map((r) => r.polarity));
    const row: Record<string, number> = {};
    for (const pol of need) {
      const ws = windows(ctx, progress, pol === 'sun' ? (s) => s.sunLit : (s) => s.antiDominant);
      const longest = ws.reduce((m, [a, b]) => Math.max(m, b - a), 0);
      row[pol] = +longest.toFixed(2);
      if (longest < MIN_TRIAL_WINDOW_S) {
        problems.push('trial ' + t.id + ': no ' + pol + ' window of ' + MIN_TRIAL_WINDOW_S + ' s under the level orbit (longest ' + longest.toFixed(2) + ' s)');
      }
    }
    info[t.id] = row;
  }
  return { problems, windows: info };
}

/** Preview ?variant= slots: small overrides of the level's timing and drain rules. */
export const VariantSchema = z
  .object({
    id: z.string(),
    label: z.string(),
    note: z.string().optional(),
    overrides: z
      .object({
        day: num.positive().optional(),
        night: num.positive().optional(),
        startF: num.min(0).max(1).optional(),
        rules: Rules.partial().optional(),
      })
      .strict(),
    solver: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export const VariantsSchema = z.object({ a: VariantSchema.optional(), b: VariantSchema.optional(), c: VariantSchema.optional() }).strict();

export type LevelFile = z.infer<typeof LevelSchema>;
export type NavigationData = z.infer<typeof NavigationSchema>;
export type GateData = z.infer<typeof GateSchema>;
export type GateBarrierData = z.infer<typeof GateBarrierSchema>;
export type HeightsFile = z.infer<typeof HeightsSchema>;
export type VariantFile = z.infer<typeof VariantSchema>;
export type VariantsFile = z.infer<typeof VariantsSchema>;

/** Cross-reference rules Zod's shape checks can't express. Returns human-readable problems (empty = valid). */
export function checkLevelRefs(L: LevelFile, H: HeightsFile | null): string[] {
  const out: string[] = [];
  const nsw = L.switches.length;
  L.switches.forEach((s, i) => {
    if (s.sw !== i) out.push('switches[' + i + '].sw must be ' + i);
  });
  const sw = (where: string, i: number) => {
    if (i >= nsw) out.push(where + ': switch ' + i + ' >= switches (' + nsw + ')');
  };
  const dup = (what: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) out.push('duplicate ' + what + ' "' + id + '"');
      seen.add(id);
    }
  };
  dup('mover id', L.movers.map((m) => m.id));
  dup('wall id', L.walls.map((w) => w.id));
  dup('trigger id', L.triggers.map((t) => t.id));
  dup('event id', L.events.map((e) => e.id));
  dup('trigger/event id (the trigger runner keeps one fired set for both)', [...L.triggers.map((t) => t.id), ...L.events.map((e) => e.id)]);
  dup('lamp name', [L.startLamp.name, ...L.lamps.map((l) => l.name)]);
  dup('trial id', L.trials.map((t) => t.id));
  if (L.terrain.heights !== 'heights.json') out.push('terrain.heights must be "heights.json" (src/levels/first-light.ts imports that file)');
  for (const it of L.interactables) if (it.sw === it.pairSw) out.push('interactable ' + it.id + ': sw and pairSw must differ');
  const goals = L.lamps.filter((l) => l.goal);
  if (goals.length !== 1) out.push('exactly one lamp must have goal: true (found ' + goals.length + ')');
  for (const m of L.movers) {
    const tr = m.motion.type === 'keys' ? m.motion.trigger : undefined;
    if (tr && 'sw' in tr) sw('mover ' + m.id, tr.sw);
    if (tr && 'allSw' in tr) tr.allSw.forEach((i) => sw('mover ' + m.id, i));
  }
  for (const it of L.interactables) {
    sw('interactable ' + it.id, it.sw);
    sw('interactable ' + it.id, it.pairSw);
  }
  const moverIds = new Set(L.movers.map((m) => m.id));
  for (const t of L.trials) {
    if (!moverIds.has(t.gate.id)) out.push('trial ' + t.id + ': gate "' + t.gate.id + '" is not a mover');
    t.gate.orbs.forEach((o) => sw('trial ' + t.id + ' orb ' + o.id, o.swIdx));
    const recIds = new Set((t.receptors || []).map((r) => r.id));
    for (const r of t.receptors || []) sw('receptor ' + r.id, r.swIdx);
    for (const s of t.shutters || []) sw('shutter ' + s.id, s.swIdx);
    for (const b of t.bellConduits || []) sw('bell conduit ' + b.id, b.swIdx);
    for (const s of t.sunSeals || []) sw('sun seal ' + s.id, s.swIdx);
    for (const m of t.mirrors || []) {
      sw('mirror ' + m.id, m.swIdx);
      if (!recIds.has(m.targetReceptorId)) out.push('mirror ' + m.id + ': targetReceptorId "' + m.targetReceptorId + '" not in trial ' + t.id);
      if (m.initialIdx >= m.yawAngles.length || m.solutionIdx >= m.yawAngles.length) out.push('mirror ' + m.id + ': yaw index out of range');
    }
  }
  // ---- navigation names
  const navNames = new Set(['start', 'goal']);
  for (const a of L.navigation.anchors) {
    if (navNames.has(a.name)) out.push('navigation anchor "' + a.name + '" is duplicated or reserved');
    navNames.add(a.name);
    if (a.act) {
      sw('navigation anchor ' + a.name, a.act.sw);
      if (a.act.needsSw) a.act.needsSw.forEach((i) => sw('navigation anchor ' + a.name + ' needsSw', i));
    }
  }
  const navRef = (where: string, n: string) => {
    if (!navNames.has(n)) out.push(where + ': "' + n + '" is not a navigation node');
  };
  for (const pair of L.navigation.jumps) for (const n of pair as string[]) navRef('jump', n);
  for (const pair of L.navigation.links) for (const n of pair as string[]) navRef('link', n);
  for (const [a, b] of [...L.navigation.jumps, ...L.navigation.links, ...L.gates.map((g) => g.nav)] as [string, string][]) {
    if (a === b) out.push('nav edge ' + a + ' -> ' + b + ' is a self-loop');
  }
  const la = L.navigation.lattice;
  if (la.x[0] > la.x[1] || la.z[0] > la.z[1]) out.push('navigation.lattice: ranges must be [min, max]');

  // ---- gates: declared switch rules, checked against the gate movers and orbs
  const trialById = new Map(L.trials.map((t) => [t.id, t]));
  const sameSet = (a: number[], b: number[]) => {
    const x = [...a].sort((p, q) => p - q), y = [...b].sort((p, q) => p - q);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  };
  dup('gate id', L.gates.map((g) => g.id));
  const actSetters = new Set(L.navigation.anchors.filter((a) => a.act).map((a) => a.act!.sw));
  for (const g of L.gates) {
    const solverNeeds = g.solverNeeds ?? g.gameNeeds;
    navRef('gate ' + g.id, g.nav[0]);
    navRef('gate ' + g.id, g.nav[1]);
    [...solverNeeds, ...g.gameNeeds].forEach((i) => sw('gate ' + g.id, i));
    if (new Set(solverNeeds).size !== solverNeeds.length || new Set(g.gameNeeds).size !== g.gameNeeds.length) out.push('gate ' + g.id + ': duplicate switch in its needs');
    if (g.barrier.halfWidth !== undefined && g.barrier.halfOpen >= g.barrier.halfWidth) out.push('gate ' + g.id + ': barrier.halfOpen must be < barrier.halfWidth');
    if (g.barrier.halfOpen >= L.gateBarrier.halfWidth) out.push('gate ' + g.id + ': barrier.halfOpen must be < gateBarrier.halfWidth');
    for (const i of solverNeeds) if (!actSetters.has(i)) out.push('gate ' + g.id + ': no navigation anchor act sets switch ' + i + ' (the solver could never open it)');
    for (const i of g.gameNeeds) {
      if (!solverNeeds.includes(i)) out.push('gate ' + g.id + ': gameNeeds switch ' + i + ' missing from solverNeeds (the solver may only be stricter than the game)');
    }
    const mv = L.movers.find((m) => m.id === g.id);
    const tr = mv && mv.motion.type === 'keys' ? mv.motion.trigger : undefined;
    const moverSw = tr ? ('allSw' in tr ? tr.allSw : [tr.sw]) : null;
    if (!moverSw) out.push('gate ' + g.id + ': no gate mover with a switch trigger');
    else if (!sameSet(moverSw, g.gameNeeds)) out.push('gate ' + g.id + ': mover trigger switches [' + moverSw + '] != gameNeeds [' + g.gameNeeds + ']');
    const t = trialById.get(g.trial);
    if (!t) out.push('gate ' + g.id + ': trial "' + g.trial + '" not found');
    else {
      if (t.gate.id !== g.id) out.push('gate ' + g.id + ': trial ' + t.id + ' gate is "' + t.gate.id + '"');
      if (!sameSet(t.gate.orbs.map((o) => o.swIdx), g.gameNeeds)) out.push('gate ' + g.id + ': gate orbs != gameNeeds');
      if (t.logic.unlocks !== g.id) out.push('gate ' + g.id + ': trial ' + t.id + ' logic.unlocks is "' + t.logic.unlocks + '"');
      for (const i of solverNeeds) if (!t.logic.reads.includes(i)) out.push('gate ' + g.id + ': needs switch ' + i + ' that trial ' + t.id + ' does not read');
    }
  }

  // ---- modular trials: every switch has one owning trial; reading another trial's switch must be declared
  const owner = new Map<number, string>();
  for (const t of L.trials) {
    for (const i of t.logic.sets) {
      sw('trial ' + t.id + ' logic.sets', i);
      if (owner.has(i)) out.push('switch ' + i + ' is set by both ' + owner.get(i) + ' and ' + t.id);
      owner.set(i, t.id);
    }
  }
  for (let i = 0; i < nsw; i++) if (!owner.has(i)) out.push('switch ' + i + ' is not set by any trial');
  const gateIds = new Set(L.gates.map((g) => g.id));
  for (const t of L.trials) {
    const lg = t.logic;
    if (!gateIds.has(lg.unlocks) && !trialById.has(lg.unlocks)) out.push('trial ' + t.id + ': unlocks "' + lg.unlocks + '" is neither a gate nor a trial');
    const imported = new Set<number>();
    for (const im of lg.imports || []) {
      if (im.trial === t.id) out.push('trial ' + t.id + ': imports from itself');
      for (const i of im.sw) {
        if (owner.get(i) !== im.trial) out.push('trial ' + t.id + ': imports switch ' + i + ' from ' + im.trial + ' but ' + (owner.get(i) || 'no trial') + ' sets it');
        imported.add(i);
      }
    }
    for (const i of lg.reads) {
      if (owner.get(i) !== t.id && !imported.has(i)) out.push('trial ' + t.id + ': reads switch ' + i + ' of trial ' + owner.get(i) + ' without declaring it in logic.imports');
    }
    const writes = [...(t.receptors || []), ...(t.mirrors || []), ...(t.shutters || []), ...(t.sunSeals || [])].map((c) => c.swIdx);
    // the game's seal rule and the solver's act must agree: a needsSun 'set' act on the seal, held for chargeSec
    for (const s of t.sunSeals || []) {
      const acts = L.navigation.anchors.filter((a) => a.act && a.act.sw === s.swIdx);
      const ok = acts.some((a) => a.act!.kind === 'set' && a.act!.needsSun === true && (a.act!.dur ?? 0) >= s.chargeSec &&
        Math.hypot(a.at[0] - s.lx, a.at[1] - s.lz) <= (s.radius ?? 1.6));
      if (!ok) out.push('trial ' + t.id + ': sun seal ' + s.id + ' needs a navigation act on it (set, needsSun, dur >= chargeSec ' + s.chargeSec + ')');
    }
    for (const i of writes) if (!lg.sets.includes(i)) out.push('trial ' + t.id + ': a component sets switch ' + i + ' not in logic.sets');
    const writers = new Set([...writes, ...L.interactables.map((it) => it.sw)]);
    for (const i of lg.sets) if (!writers.has(i)) out.push('trial ' + t.id + ': logic.sets switch ' + i + ' is written by none of its components or interactables');
    const reads = [...t.gate.orbs.map((o) => o.swIdx), ...(t.bellConduits || []).map((b) => b.swIdx)];
    for (const i of reads) if (!lg.reads.includes(i)) out.push('trial ' + t.id + ': a component reads switch ' + i + ' not in logic.reads');
  }
  for (const a of L.navigation.anchors) {
    if (a.act && !owner.has(a.act.sw)) out.push('navigation anchor ' + a.name + ': act switch ' + a.act.sw + ' is set by no trial');
    if (a.act?.needsSw) {
      for (const i of a.act.needsSw) {
        if (!actSetters.has(i)) out.push('navigation anchor ' + a.name + ': needsSw switch ' + i + ' has no navigation anchor act that sets it');
      }
    }
  }
  for (const it of L.interactables) {
    const t = trialById.get(owner.get(it.sw) || '');
    if (!t) continue;
    if (!t.logic.reads.includes(it.pairSw) && !t.logic.sets.includes(it.pairSw)) out.push('interactable ' + it.id + ': pairSw ' + it.pairSw + ' is not read by its trial ' + t.id);
  }

  const T = L.terrain;
  if (Math.abs(T.size[0] - (T.nX - 1) * T.res) > 1e-9 || Math.abs(T.size[1] - (T.nZ - 1) * T.res) > 1e-9) {
    out.push('terrain.size must equal (nX - 1, nZ - 1) * res');
  }
  if (H && (H.nX !== T.nX || H.nZ !== T.nZ)) out.push('heights grid ' + H.nX + 'x' + H.nZ + ' != terrain ' + T.nX + 'x' + T.nZ);
  const wallIds = new Set(L.walls.map((w) => w.id));
  for (const k of Object.keys(L.art.walls)) if (!wallIds.has(k)) out.push('art.walls.' + k + ' names no wall');
  return out;
}
