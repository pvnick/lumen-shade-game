// defineLevel(): the one entry point of a level folder (levels/<name>/level.ts). A level is
//   data        level.json: layout, trials, navigation, gates (everything the solver + softlock check read)
//   heights     heights.json (integer mm)
//   variants    variants.json (preview ?variant= slots, optional)
//   orbits      where the Sun and Anti-Sun move (declarative; presets binaryAuto / westernGaze)
//   physics     per-level physics block, deep-merged over PHYSICS_BASE
//   behaviours  named behaviour builders that level.json names by id (e.g. sluiceBell)
//   hooks       flavour only: onTrialSolved, onFotoDies, onEnterRoom, onSkyEvent, hint, custom orbit functions
// HARD RULE: nothing that decides whether a level can be finished may live in a hook or behaviour. Switch-to-gate
// rules, nav/jump edges and gate barriers are data (docs/LEVEL_FORMAT.md). Hooks get no way to set switches.
import type { z } from 'zod/v4';
import type { HeightsFile, LevelFile, OrbitsSchema, PhysicsSchema, VariantsFile } from './schema.js';
import { compileOrbit, type CompiledOrbit, type CustomOrbitFn, type OrbitInput } from './orbits-data.js';
import { registerLevelPhysics, resolvePhysics, rulesOf, type LevelPhysics, type LevelPhysicsInput } from './physics.js';

const hooksById = new Map<string, LevelHooks>();
const resolvedById = new Map<string, ResolvedLevel>();

/** Read-only view a hook gets: where things are, never a way to change switches or gates. */
export interface HookCtx {
  readonly levelId: string;
  readonly t: number;
  readonly sw: readonly number[];
  /** play a sound effect by id (flavour) */
  sfx?(id: string): void;
  /** show a short hint line (flavour) */
  hint?(text: string, sec?: number): void;
}

export interface LevelHooks {
  /** a trial's gate switches (gates[].gameNeeds) all came on */
  onTrialSolved?(trialId: string, ctx: HookCtx): void;
  onFotoDies?(ctx: HookCtx, cause?: string): void;
  /** Foto walked into one of level.json rooms[] */
  onEnterRoom?(roomId: string, ctx: HookCtx): void;
  /** a level.json trigger or event fired (sky changes, cutscene beats) */
  onSkyEvent?(eventId: string, ctx: HookCtx): void;
  /** optional hint text for where Foto is (null = none). Declared for level authors; not called by the engine yet. */
  hint?(ctx: HookCtx): string | null;
  /** custom orbit functions for orbits { kind: 'custom', fn } (the escape hatch) */
  orbits?: Record<string, CustomOrbitFn>;
}

export type LevelOrbitsInput = z.input<typeof OrbitsSchema>;
export type LevelPhysicsBlock = z.input<typeof PhysicsSchema>;

export interface LevelSpec<B extends Record<string, unknown> = Record<string, unknown>> {
  data: LevelFile;
  heights: HeightsFile;
  variants?: VariantsFile;
  orbits: LevelOrbitsInput;
  physics?: LevelPhysicsBlock;
  behaviours?: B;
  hooks?: LevelHooks;
}

/** Identity at runtime; gives level authors full types and autocomplete from the Zod schema. */
export function defineLevel<B extends Record<string, unknown>>(spec: LevelSpec<B>): LevelSpec<B> {
  return spec;
}

export interface ResolvedLevel<B extends Record<string, unknown> = Record<string, unknown>> {
  spec: LevelSpec<B>;
  heights: number[];
  physics: LevelPhysics;
  rules: ReturnType<typeof rulesOf>;
  drainMul: number;
  sun: CompiledOrbit;
  antiSun: CompiledOrbit | null;
  /** the engine's LevelDef.suns object */
  suns: Record<string, any>;
}

/** Turn a level spec into the values the engine reads (and register its physics and hooks by level id). */
export function resolveLevel<B extends Record<string, unknown>>(spec: LevelSpec<B>): ResolvedLevel<B> {
  const L = spec.data;
  const custom = spec.hooks?.orbits || {};
  const sun = compileOrbit(spec.orbits.sun as OrbitInput, custom);
  const antiSun = spec.orbits.antiSun ? compileOrbit(spec.orbits.antiSun as OrbitInput, custom) : null;
  const physics = resolvePhysics(spec.physics as LevelPhysicsInput);
  const S = L.suns;
  const E = S.evil;
  const suns: Record<string, any> = {};
  if (sun.binary) {
    suns.binary = true;
    suns.binaryPeriod = sun.binary.period;
    suns.binaryPattern = sun.binary.pattern;
    if (sun.binary.opts) suns.binaryOrbit = sun.binary.opts;
    if (sun.acts) suns.binaryActs = sun.acts.map((a) => ({ fromZ: a.fromZ, period: a.binary.period, pattern: a.binary.pattern, opts: a.binary.opts }));
  }
  suns.good = sun.motion ? { ...S.good, motion: sun.motion } : { ...S.good };
  suns.evil = {
    color: E.color,
    intensity: E.intensity,
    effect: E.effect,
    rate: E.rate,
    threshold: E.threshold,
    window: E.window,
    ...(antiSun && antiSun.motion ? { motion: antiSun.motion } : {}),
    telegraph: E.telegraph,
  };
  registerLevelPhysics(L.id, physics);
  if (spec.hooks) hooksById.set(L.id, spec.hooks);
  else hooksById.delete(L.id);
  const out: ResolvedLevel<B> = {
    spec,
    heights: spec.heights.rows.flat().map((n) => n / 1000),
    physics,
    rules: rulesOf(physics),
    drainMul: physics.light.drainMul,
    sun,
    antiSun,
    suns,
  };
  resolvedById.set(L.id, out as unknown as ResolvedLevel);
  return out;
}

/** The resolved level for a level id (null for levels without a level folder). */
export function levelResolved(levelId: string | undefined): ResolvedLevel | null {
  return (levelId && resolvedById.get(levelId)) || null;
}

/** Flavour hooks for a level id (empty when it has none). */
export function levelHooks(levelId: string | undefined): LevelHooks {
  return (levelId && hooksById.get(levelId)) || {};
}
/** Frozen copy of the switch array for a hook context (hooks must never change switches). */
export function swSnapshot(sw: readonly number[] | undefined): readonly number[] {
  return Object.freeze((sw || []).slice());
}
/** Run a flavour hook; a throwing hook is logged and never breaks play. */
export function runHook<K extends Exclude<keyof LevelHooks, 'orbits'>>(levelId: string | undefined, name: K, ...args: Parameters<NonNullable<LevelHooks[K]>>): void {
  if (!levelId) return;
  const fn = levelHooks(levelId)[name] as ((...a: unknown[]) => unknown) | undefined;
  if (!fn) return;
  try {
    fn(...args);
  } catch (e) {
    console.warn('[level hook ' + String(name) + ']', e);
  }
}
