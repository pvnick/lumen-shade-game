// Level file schema (Zod's v4 API via the zod/v4 subpath of zod 3.25, imported as zod/v4: its types infer correctly with this repo's strictNullChecks: false). One source of truth for the shape of levels/<level>/level.json, heights.json and
// variants.json: the TypeScript types below are inferred from these schemas, and scripts/validate-levels.mjs
// (run by npm run verify) checks every level folder against them plus the cross-reference rules in
// checkLevelRefs(). The game bundle imports only the inferred types (type-only), so Zod never ships to players.
// Format notes: docs/LEVEL_FORMAT.md.
import { z } from 'zod/v4';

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
  .object({ x: num, z: num, kind: z.enum(['post', 'shrine']), name: z.string().min(1), goal: z.boolean().optional(), r: num.optional() })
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

// ---------------------------------------------------------------- suns (evil-sun motion is a named behaviour)
/** Named behaviour "westernGaze": the counter-sun's pendulum low over the western horizon (resolved in src/levels/behaviours.ts). */
const WesternGaze = z
  .object({ behaviour: z.literal('westernGaze'), period: num.positive(), elevationDeg: num, swingDeg: num, unlitLeg: num.min(0.01).max(1) })
  .strict();
const Suns = z
  .object({
    binary: z.boolean(),
    binaryPeriod: num,
    binaryPattern: z.string(),
    good: z.object({ intensity: num, effect: z.literal('charge') }).strict(),
    evil: z
      .object({
        color: int, intensity: num, effect: z.literal('drain'), rate: num, threshold: num,
        window: V2, motion: WesternGaze, telegraph: z.object({ lead: num }).strict(),
      })
      .strict(),
  })
  .strict();

// ---------------------------------------------------------------- sundial, rooms, events, triggers
const Mark = z.object({ f: num, label: z.string(), color: z.string(), go: z.boolean() }).strict();
const Room = z
  .object({ id: z.string(), rect: Rect, role: z.string(), counterSunMode: z.enum(['hidden', 'faint', 'smudge', 'full']), from: num.optional() })
  .strict();
type When = { f?: number; zMin?: number; zMax?: number; goal?: string; or?: When[] };
const When: z.ZodType<When> = z.lazy(() =>
  z.object({ f: num.optional(), zMin: num.optional(), zMax: num.optional(), goal: z.string().optional(), or: z.array(When).optional() }).strict()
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
const TrialNum = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const Trial = z
  .object({
    id: z.string(),
    trialNum: TrialNum,
    name: z.string(),
    gate: z
      .object({
        id: z.string(), trialNum: TrialNum, name: z.string(),
        lx: num, lz: num, width: num, height: num.optional(),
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

// ---------------------------------------------------------------- the level file
const Rules = z.object({ shade: num, night: num, dapple: num, sun: num, wall: num, evil: num }).strict();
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
    drainMul: num.positive(),
    rules: Rules,
    /** theme id resolved in code (e.g. "first-light" -> L1_THEME) */
    theme: z.enum(['first-light']),
    /** one entry per puzzle switch; swInit starts them all at 0 */
    switches: z.array(z.object({ sw: swIdx, name: z.string() }).strict()).min(1),
    terrain: TerrainSchema,
    bounds: z.object({ walkable: z.array(V2).min(3), lips: num }).strict(),
    startLamp: StartLamp,
    lamps: z.array(Lamp),
    goal: z.object({ x: num, z: num, r: num.positive() }).strict(),
    colBoxes: z.array(ColBox),
    groundBoxes: z.array(GroundBox),
    walls: z.array(Wall),
    zones: z.array(z.never()),
    movers: z.array(Mover),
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
    for (const m of t.mirrors || []) {
      sw('mirror ' + m.id, m.swIdx);
      if (!recIds.has(m.targetReceptorId)) out.push('mirror ' + m.id + ': targetReceptorId "' + m.targetReceptorId + '" not in trial ' + t.id);
      if (m.initialIdx >= m.yawAngles.length || m.solutionIdx >= m.yawAngles.length) out.push('mirror ' + m.id + ': yaw index out of range');
    }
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
