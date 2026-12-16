// Per-level physics: one block per level (levels/<name>/level.ts physics), deep-merged over PHYSICS_BASE.
// PHYSICS_BASE holds today's shipped values (Level 1's rules, TUNE_DEFAULTS movement, the light thresholds and the
// asymmetric gravity), so a level that leaves a field out plays exactly like Level 1 for that field.
// Pure data + tiny helpers: safe for the game bundle, the solver and scripts/validate-levels.mjs.

export interface LightPhysics {
  /** meter drain per second in full shade (day) */
  shade: number;
  /** meter drain per second at night */
  night: number;
  /** meter drain per second in dappled light */
  dapple: number;
  /** meter refill per second in sun */
  sun: number;
  /** drain per second inside a wall zone */
  wall: number;
  /** Anti-Sun drain rate (suns.evil.rate falls back to this) */
  evil: number;
  /** global drain multiplier (LevelDef.drainMul) */
  drainMul: number;
}

export interface ThresholdPhysics {
  /** light value above which Foto is "in sun" (refills) */
  sunAbove: number;
  /** light value above which Foto is "dappled" (slow drain); at or below it is shade */
  dappleAbove: number;
  /** light value at or below which the Anti-Sun burns instead of shading (binary suns) */
  shadedAtOrBelow: number;
}

export interface AntiSunPhysics {
  /** extra drain per second per unit Anti-Sun strength where Foto is already in shade (burn) */
  burnRate: number;
  /** drain per second per unit Anti-Sun strength over open ground */
  openRate: number;
}

export interface MovementPhysics {
  walkSpeed: number;
  /** sprint speed = walkSpeed * sprintMul */
  sprintMul: number;
  accel: number;
  decel: number;
  jumpImpulse: number;
  /** double-jump launch = jumpImpulse * doubleJumpMul */
  doubleJumpMul: number;
  gravityMul: number;
  /** asymmetric gravity (m/s^2): near the apex, rising with jump held, rising after release, falling */
  gravity: { apex: number; riseHeld: number; riseCut: number; fall: number };
  coyoteMs: number;
  jumpBufferMs: number;
  airControl: number;
  airDrag: number;
}

export interface LevelPhysics {
  movement: MovementPhysics;
  light: LightPhysics;
  thresholds: ThresholdPhysics;
  antiSun: AntiSunPhysics;
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
export type LevelPhysicsInput = DeepPartial<LevelPhysics>;

/** Shared base: every number here is the value the game shipped with before per-level physics existed. */
export const PHYSICS_BASE: Readonly<LevelPhysics> = Object.freeze({
  movement: Object.freeze({
    walkSpeed: 5.8,
    sprintMul: 9.0 / 5.8,
    accel: 18,
    decel: 24,
    jumpImpulse: 8.6,
    doubleJumpMul: 7.8 / 8.6,
    gravityMul: 1,
    gravity: Object.freeze({ apex: 16.5, riseHeld: 21.5, riseCut: 35.0, fall: 30.5 }),
    coyoteMs: 140,
    jumpBufferMs: 140,
    airControl: 10.5,
    airDrag: 3.5,
  }),
  light: Object.freeze({ shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40, drainMul: 1.5 }),
  thresholds: Object.freeze({ sunAbove: 0.62, dappleAbove: 0.26, shadedAtOrBelow: 0.52 }),
  antiSun: Object.freeze({ burnRate: 27, openRate: 14 }),
}) as LevelPhysics;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function merge<T>(base: T, over: unknown): T {
  if (!isObj(over)) return (over === undefined ? structuredClone(base) : over) as T;
  const out: any = structuredClone(base);
  for (const k of Object.keys(over)) {
    if (over[k] === undefined) continue;
    out[k] = isObj(out[k]) ? merge(out[k], over[k]) : over[k];
  }
  return out;
}

/** Deep-merge a level's physics block over the base. */
export function resolvePhysics(input: LevelPhysicsInput | undefined): LevelPhysics {
  return merge(PHYSICS_BASE as LevelPhysics, input || {});
}

/** The engine's LevelDef.rules object (same key order as before per-level physics). */
export function rulesOf(p: LevelPhysics) {
  const L = p.light;
  return { shade: L.shade, night: L.night, dapple: L.dapple, sun: L.sun, wall: L.wall, evil: L.evil };
}

// ---------------------------------------------------------------- active level (read every frame by the engine)
const byLevel = new Map<string, LevelPhysics>();
let active: LevelPhysics = PHYSICS_BASE as LevelPhysics;

export function registerLevelPhysics(levelId: string, p: LevelPhysics): void {
  byLevel.set(levelId, p);
}
/** Physics for a level id (base when the level has no block). */
export function levelPhysics(levelId: string | undefined): LevelPhysics {
  return (levelId && byLevel.get(levelId)) || (PHYSICS_BASE as LevelPhysics);
}
export function activePhysics(): LevelPhysics {
  return active;
}

/** TUNE keys a level's movement block can set (the rest of movement is read from activePhysics()). */
export const TUNE_MOVEMENT_KEYS = ['walkSpeed', 'accel', 'decel', 'jumpImpulse', 'gravityMul', 'coyoteMs', 'jumpBufferMs', 'airControl', 'airDrag'] as const;
let applied: Partial<Record<(typeof TUNE_MOVEMENT_KEYS)[number], number>> = {};

/**
 * Make a level's physics active. Movement values that live in TUNE (the preview Feel Tuner's table) are written
 * into it only where the level differs from TUNE_DEFAULTS and the tuner has not moved that slider; the previous
 * level's writes are undone first. A level that keeps the base movement (Level 1) writes nothing.
 */
export function activateLevelPhysics(
  levelId: string | undefined,
  tune: Record<string, number>,
  tuneDefaults: Readonly<Record<string, number>>
): LevelPhysics {
  for (const k of Object.keys(applied) as (keyof typeof applied)[]) {
    if (tune[k] === applied[k]) tune[k] = tuneDefaults[k];
  }
  applied = {};
  active = levelPhysics(levelId);
  for (const k of TUNE_MOVEMENT_KEYS) {
    const v = active.movement[k];
    if (v !== tuneDefaults[k] && tune[k] === tuneDefaults[k]) {
      tune[k] = v;
      applied[k] = v;
    }
  }
  return active;
}
