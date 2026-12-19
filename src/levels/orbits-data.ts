// Declarative orbits for the Sun and the Anti-Sun (levels/<name>/level.ts orbits). Pure math, no Babylon:
// used by the game (compiled into the engine's suns data), the validator (sanity + per-trial sun windows) and the
// solver's sun-window buckets. Named behaviours (binaryAuto, westernGaze) are presets that expand to these params.
// Sky convention (as src/core/orbits.ts): azimuth degrees, 0 = east (+X), 90 = north (+Z), 180 = west (-X).
import { evalAntiWaveAt, evalBinaryActsAt, evalBinarySuns, type BinaryOrbitOpts } from '../core/orbits.js';

export type OrbitEasing = 'linear' | 'smooth';
export type OrbitMode = 'pingpong' | 'loop';
/** [from, to] fractions of one orbit cycle (0..1) */
export type Leg = [number, number];

interface OrbitCommon {
  /** seconds per cycle (> 0) */
  period: number;
  /** phase offset, fraction of a cycle (binary pair: default 0.25, the shipped offset) */
  phase?: number;
  /** 1 = forward, -1 = run the path backwards */
  direction?: 1 | -1;
  /** speed easing between keys */
  easing?: OrbitEasing;
}

/** The binary pair: the Sun and Anti-Sun dance round a shared centre (src/core/orbits.ts evalBinarySuns). */
export interface BinaryOrbit extends Omit<OrbitCommon, 'easing'>, Omit<BinaryOrbitOpts, 'phase' | 'direction'> {
  kind: 'binary';
  pattern: 'auto' | 'binary' | 'figure8' | 'eclipse';
}

/** A pendulum: centre azimuth +/- swingDeg at a fixed elevation, optionally tilted, with an unlit lead-in per leg. */
export interface SwingOrbit extends OrbitCommon {
  kind: 'swing';
  /** centre of the swing (default 180 = west) */
  azimuthDeg?: number;
  elevationDeg: number;
  swingDeg: number;
  /** tilt of the swing plane about its centre direction (degrees, default 0) */
  tiltDeg?: number;
  /** fraction at the start of each leg where the body gives no light */
  unlitLeg?: number;
  mode?: OrbitMode;
}

/** A full sky path, sampled into keys. */
export interface PathOrbit extends OrbitCommon {
  kind: 'path';
  path:
    | { shape: 'arc'; azimuthDeg: number; spanDeg: number; elevationDeg: number; riseDeg: number }
    | { shape: 'ellipse'; azimuthDeg: number; elevationDeg: number; radiusDeg: [number, number]; tiltDeg?: number }
    | { shape: 'tiltedCircle'; azimuthDeg: number; elevationDeg: number; radiusDeg: number; tiltDeg?: number };
  /** legs of the cycle where the body gives light (default: the whole cycle) */
  litLegs?: Leg[];
  samples?: number;
  mode?: OrbitMode;
}

/** Escape hatch: a level.ts hook (hooks.orbits[fn]) gives the sky position per cycle fraction; sampled into keys. */
export interface CustomOrbit extends OrbitCommon {
  kind: 'custom';
  fn: string;
  samples?: number;
  mode?: OrbitMode;
}

/**
 * Per-act sky: a binary pair per act, chosen by Foto's local z (the act whose fromZ is the largest one <= z).
 * Additive: levels without it keep their single orbit. Each act sets its own pattern (binary / figure8 / eclipse),
 * period, centre path and direction (-1 = retrograde), so the Sun and the Anti-Sun dance differently per act.
 */
export interface ActsOrbit {
  kind: 'acts';
  acts: { fromZ: number; name?: string; orbit: BinaryOrbit | { preset: 'binaryAuto'; period: number } }[];
}
export type OrbitParams = BinaryOrbit | SwingOrbit | PathOrbit | CustomOrbit | ActsOrbit;

/** Named presets (the behaviours levels used before orbit data existed). */
export type OrbitPreset =
  | { preset: 'binaryAuto'; period: number }
  | { preset: 'westernGaze'; period: number; elevationDeg: number; swingDeg: number; unlitLeg: number };

export type OrbitInput = OrbitParams | OrbitPreset;
export interface LevelOrbits {
  sun: OrbitInput;
  antiSun?: OrbitInput;
}
export type CustomOrbitFn = (u: number) => { azDeg: number; elDeg: number; i?: number };

/** Expand a preset into full orbit params (non-presets pass through). */
export function expandOrbit(o: OrbitInput): OrbitParams {
  if ('preset' in o) {
    if (o.preset === 'binaryAuto') return { kind: 'binary', pattern: 'auto', period: o.period };
    if (o.preset === 'westernGaze') {
      return { kind: 'swing', period: o.period, azimuthDeg: 180, elevationDeg: o.elevationDeg, swingDeg: o.swingDeg, unlitLeg: o.unlitLeg, mode: 'pingpong' };
    }
  }
  return o as OrbitParams;
}

type V3 = [number, number, number];
const D2R = Math.PI / 180;
const dirAzEl = (azDeg: number, elDeg: number): V3 => {
  const a = azDeg * D2R, e = elDeg * D2R;
  return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
};
const elOf = (d: V3) => Math.asin(Math.max(-1, Math.min(1, d[1] / Math.hypot(d[0], d[1], d[2])))) / D2R;
/** rotate v about unit axis k by angle (Rodrigues) */
function rotAxis(v: V3, k: V3, ang: number): V3 {
  const c = Math.cos(ang), s = Math.sin(ang);
  const dot = v[0] * k[0] + v[1] * k[1] + v[2] * k[2];
  const cr: V3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return [0, 1, 2].map((i) => v[i] * c + cr[i] * s + k[i] * dot * (1 - c)) as V3;
}

export interface KeysMotion {
  type: 'keys';
  period: number;
  unit: 'f';
  mode: OrbitMode;
  phase?: number;
  ease?: OrbitEasing;
  keys: { at: number; p: V3; i: number }[];
}

/** Swing -> engine keys motion. Defaults (azimuth 180, no tilt, direction 1, no phase) give westernGaze bit for bit. */
function compileSwing(o: SwingOrbit): KeysMotion {
  const el = (o.elevationDeg * Math.PI) / 180;
  const A0 = (o.swingDeg * Math.PI) / 180;
  const A = o.direction === -1 ? -A0 : A0;
  const az0 = o.azimuthDeg ?? 180;
  const yaw = (az0 - 180) * D2R;
  const tilt = (o.tiltDeg ?? 0) * D2R;
  // tilt turns the swing plane about the ray to the swing's centre (only computed when tilted, so westernGaze stays exact)
  const dir = (a: number): V3 => {
    let d: V3 = [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
    if (yaw) d = [d[0] * Math.cos(yaw) - d[2] * Math.sin(yaw), d[1], d[0] * Math.sin(yaw) + d[2] * Math.cos(yaw)];
    if (tilt) d = rotAxis(d, dirAzEl(az0, o.elevationDeg), tilt);
    return d;
  };
  const uo = o.unlitLeg ?? 0; // schema: 0 or 0.01..0.99, so uo - 0.01 is never negative
  const keys =
    uo > 0
      ? [
          { at: 0, p: dir(-A), i: 0 },
          { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 },
          { at: uo, p: dir(-A + 2 * A * uo), i: 1 },
          { at: 1, p: dir(A), i: 1 },
        ]
      : [
          { at: 0, p: dir(-A), i: 1 },
          { at: 1, p: dir(A), i: 1 },
        ];
  return withCommon({ type: 'keys', period: o.period, unit: 'f', mode: o.mode ?? 'pingpong', keys }, o);
}

function withCommon(m: KeysMotion, o: OrbitCommon): KeysMotion {
  if (o.phase) m.phase = o.phase;
  if (o.easing === 'smooth') m.ease = 'smooth';
  return m;
}

const inLegs = (u: number, legs: Leg[] | undefined) => !legs || legs.some(([a, b]) => u >= a && u <= b);

function pathPoint(o: PathOrbit, u: number): V3 {
  const p = o.path;
  if (p.shape === 'arc') return dirAzEl(p.azimuthDeg - p.spanDeg / 2 + p.spanDeg * u, p.elevationDeg + p.riseDeg * Math.sin(Math.PI * u));
  const th = 2 * Math.PI * u;
  if (p.shape === 'ellipse') {
    let da = p.radiusDeg[0] * Math.cos(th), de = p.radiusDeg[1] * Math.sin(th);
    const t = (p.tiltDeg ?? 0) * D2R;
    if (t) [da, de] = [da * Math.cos(t) - de * Math.sin(t), da * Math.sin(t) + de * Math.cos(t)];
    return dirAzEl(p.azimuthDeg + da, p.elevationDeg + de);
  }
  // tiltedCircle: a circle of angular radius radiusDeg on the sky round a pole at the centre direction tipped by tiltDeg
  // toward the zenith (tilt 0: round the centre; the circle's plane tilts as the pole does)
  const C0 = dirAzEl(p.azimuthDeg, p.elevationDeg);
  const side: V3 = [-Math.sin(p.azimuthDeg * D2R), 0, Math.cos(p.azimuthDeg * D2R)];
  const C = p.tiltDeg ? rotAxis(C0, side, (p.tiltDeg ?? 0) * D2R) : C0;
  const up: V3 = Math.abs(C[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  const U0: V3 = [up[1] * C[2] - up[2] * C[1], up[2] * C[0] - up[0] * C[2], up[0] * C[1] - up[1] * C[0]];
  const n = Math.hypot(...U0);
  const U: V3 = [U0[0] / n, U0[1] / n, U0[2] / n];
  const V: V3 = [C[1] * U[2] - C[2] * U[1], C[2] * U[0] - C[0] * U[2], C[0] * U[1] - C[1] * U[0]];
  const r = p.radiusDeg * D2R;
  return [0, 1, 2].map((i) => Math.cos(r) * C[i] + Math.sin(r) * (Math.cos(th) * U[i] + Math.sin(th) * V[i])) as V3;
}

/** Sample a path into keys. at(pathU) gives the position; lit legs are in cycle time (not reversed by direction). */
function sampleToKeys(
  o: OrbitCommon & { samples?: number; mode?: OrbitMode },
  at: (u: number) => { p: V3; i: number },
  legs?: Leg[],
  defaultMode: OrbitMode = 'loop'
): KeysMotion {
  const n = Math.max(4, o.samples ?? 24);
  const us = new Set<number>();
  for (let k = 0; k <= n; k++) us.add(k / n);
  for (const [a, b] of legs || []) for (const x of [a - 0.001, a, b, b + 0.001]) if (x >= 0 && x <= 1) us.add(x);
  const keys = [...us].sort((a, b) => a - b).map((u) => {
    const uu = o.direction === -1 ? 1 - u : u;
    const s = at(uu);
    return { at: u, p: s.p, i: legs ? (inLegs(u, legs) ? 1 : 0) : s.i };
  });
  return withCommon({ type: 'keys', period: o.period, unit: 'f', mode: o.mode ?? defaultMode, keys }, o);
}

export interface CompiledOrbit {
  params: OrbitParams;
  /** engine keys motion (swing / path / custom) */
  motion: KeysMotion | null;
  /** binary pair settings (binary; for acts, the first act's) */
  binary: CompiledBinary | null;
  /** per-act binary pairs by local z (acts orbits only), sorted by fromZ */
  acts?: { fromZ: number; name?: string; binary: CompiledBinary }[];
}
export type CompiledBinary = { period: number; pattern: BinaryOrbit['pattern']; opts: BinaryOrbitOpts | null };

/** The binary pair in force at local z (acts orbits), else the orbit's own pair. */
export function binaryAtZ(c: CompiledOrbit, lz: number): CompiledBinary | null {
  if (!c.acts || !c.acts.length) return c.binary;
  let b = c.acts[0].binary;
  for (const a of c.acts) if (lz >= a.fromZ) b = a.binary;
  return b;
}

export function compileOrbit(input: OrbitInput, custom: Record<string, CustomOrbitFn> = {}): CompiledOrbit {
  const o = expandOrbit(input);
  if (o.kind === 'acts') {
    const acts = o.acts
      .map((a) => {
        const c = compileOrbit(a.orbit as OrbitInput, custom);
        if (!c.binary) throw new Error('acts orbit: every act must be a binary pair');
        return { fromZ: a.fromZ, name: a.name, binary: c.binary };
      })
      .sort((a, b) => a.fromZ - b.fromZ);
    if (!acts.length) throw new Error('acts orbit: needs at least one act');
    return { params: o, motion: null, binary: acts[0].binary, acts };
  }
  if (o.kind === 'binary') {
    const opts: BinaryOrbitOpts = {};
    if (o.azimuthDeg) opts.azimuthDeg = o.azimuthDeg;
    if (o.elevationDeg !== undefined) opts.elevationDeg = o.elevationDeg;
    if (o.swingDeg !== undefined) opts.swingDeg = o.swingDeg;
    if (o.phase !== undefined) opts.phase = o.phase;
    if (o.direction === -1) opts.direction = -1;
    if (o.tiltDeg) opts.tiltDeg = o.tiltDeg;
    if (o.minElevationDeg !== undefined) opts.minElevationDeg = o.minElevationDeg;
    if (o.maxElevationDeg !== undefined) opts.maxElevationDeg = o.maxElevationDeg;
    return { params: o, motion: null, binary: { period: o.period, pattern: o.pattern, opts: Object.keys(opts).length ? opts : null } };
  }
  if (o.kind === 'swing') return { params: o, motion: compileSwing(o), binary: null };
  if (o.kind === 'path') {
    // an arc is open, so it swings back and forth by default; ellipses and circles loop
    return { params: o, motion: sampleToKeys(o, (u) => ({ p: pathPoint(o, u), i: 1 }), o.litLegs, o.path.shape === 'arc' ? 'pingpong' : 'loop'), binary: null };
  }
  const fn = custom[o.fn];
  if (!fn) throw new Error('custom orbit "' + o.fn + '" has no hooks.orbits entry');
  return {
    params: o,
    motion: sampleToKeys(o, (u) => {
      const s = fn(u);
      const i = s.i ?? 1;
      if (!Number.isFinite(s.azDeg) || !Number.isFinite(s.elDeg) || !(i >= 0 && i <= 1)) {
        throw new Error('custom orbit "' + o.fn + '" returned an invalid sample at u=' + u + ' (azDeg/elDeg must be finite, i in 0..1)');
      }
      return { p: dirAzEl(s.azDeg, s.elDeg), i };
    }),
    binary: null,
  };
}

// ---------------------------------------------------------------- sampling (validator, solver sun windows)
function keysAt(m: KeysMotion, u: number): { p: V3; i: number } {
  const k = m.keys;
  if (u <= k[0].at) return { p: k[0].p, i: k[0].i };
  for (let j = 0; j < k.length - 1; j++) {
    if (u <= k[j + 1].at) {
      const span = k[j + 1].at - k[j].at;
      let a = span > 1e-8 ? (u - k[j].at) / span : 0;
      if (m.ease === 'smooth') a = a * a * (3 - 2 * a);
      return { p: [0, 1, 2].map((i) => k[j].p[i] + (k[j + 1].p[i] - k[j].p[i]) * a) as V3, i: k[j].i + (k[j + 1].i - k[j].i) * a };
    }
  }
  const L = k[k.length - 1];
  return { p: L.p, i: L.i };
}

/** Cycle fraction for a keys motion at time t (same formula as the engine's computeU in src/mechanics/movers.ts). */
function cycleU(m: KeysMotion, t: number): number {
  const c = (((t / m.period + (m.phase || 0)) % 1) + 1) % 1;
  if (m.mode === 'pingpong') return c <= 0.5 ? c * 2 : (1 - c) * 2;
  return c;
}

export interface SkyAt {
  sunEl: number;
  /** sun gives light (above the horizon, not out-shone by the Anti-Sun) */
  sunLit: boolean;
  antiEl: number | null;
  /** Anti-Sun dominates (binary: antiShade > 0.25; keys: lit and above the horizon) */
  antiDominant: boolean;
}

export interface SkyContext {
  day: number;
  startF: number;
  sun: CompiledOrbit;
  anti: CompiledOrbit | null;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Both bodies at level time t, for a player at valley progress 0..1 (binary auto pattern), by the game's own math. */
export interface SkyPlace {
  /** local valley coordinates of the place (level origin removed) */
  lx: number;
  lz: number;
  /** the level's suns.evil.threshold */
  threshold: number;
  /** suns.evil.intensity and suns.evil.window (fractions of the day); keys orbits only. Default 1 and [0, 1] */
  evilIntensity?: number;
  evilWindow?: [number, number];
}

/**
 * When `at` is given, Anti-Sun dominance is the game's own test: binary orbits use the spatial wave at that place
 * (src/mechanics/movers.ts evilAt: evalAntiWaveAt(pose, lx, lz) > suns.evil.threshold, only by day); keys orbits use the
 * evil window, intensity and horizon fade. Without it, the valley-wide approximation the validator uses.
 */
export function skyAt(ctx: SkyContext, t: number, progress: number, at?: SkyPlace): SkyAt {
  if (ctx.sun.binary) {
    // acts: the pair in force where the place is (or at the valley progress, 254 m per unit, like the engine)
    const lz = at ? at.lz : progress * 254;
    const b = binaryAtZ(ctx.sun, lz)!;
    const pose = ctx.sun.acts
      ? evalBinaryActsAt(ctx.sun.acts.map((a) => ({ fromZ: a.fromZ, ...a.binary })), lz, t, ctx.day, ctx.startF, progress)
      : evalBinarySuns(t, ctx.day, b.period, ctx.startF, b.pattern, progress, b.opts);
    const sunEl = elOf(pose.sun);
    const antiDominant = at ? t < ctx.day && evalAntiWaveAt(pose, at.lx, at.lz) > at.threshold : pose.antiShade > 0.25;
    return { sunEl, sunLit: sunEl > 0 && !antiDominant && t < ctx.day, antiEl: elOf(pose.anti), antiDominant };
  }
  const s = keysAt(ctx.sun.motion!, cycleU(ctx.sun.motion!, t));
  const sunEl = elOf(s.p);
  let antiEl: number | null = null;
  let antiDominant = false;
  if (ctx.anti && ctx.anti.motion) {
    const a = keysAt(ctx.anti.motion, cycleU(ctx.anti.motion, t));
    antiEl = elOf(a.p);
    antiDominant = a.i > 0 && antiEl > 0 && t < ctx.day;
    if (at) {
      // the game's own test for a keys Anti-Sun (src/mechanics/movers.ts evalSunsAt + evilAt): inside suns.evil.window, with
      // intensity * pose.i scaled by smooth(0.04, 0.14, direction.y), it must beat suns.evil.threshold to drain.
      const f = t / ctx.day;
      const w = at.evilWindow || [0, 1];
      const dy = a.p[1] / (Math.hypot(a.p[0], a.p[1], a.p[2]) || 1);
      const e = smoothstep(0.04, 0.14, dy) * (at.evilIntensity ?? 1) * a.i;
      antiDominant = t < ctx.day && f >= w[0] && f <= w[1] && e > at.threshold;
      return { sunEl, sunLit: sunEl > 0 && s.i > 0 && t < ctx.day && !antiDominant, antiEl, antiDominant };
    }
  }
  return { sunEl, sunLit: sunEl > 0 && s.i > 0 && t < ctx.day && !antiDominant, antiEl, antiDominant };
}

/** Max elevation of a compiled orbit over its cycle (binary: over the day at progress 0, 0.5 and 1). */
export function maxElevation(c: CompiledOrbit, day: number, startF: number): number {
  let best = -90;
  if (c.binary) {
    for (const b of c.acts ? c.acts.map((a) => a.binary) : [c.binary]) {
      for (const pr of [0, 0.5, 1]) {
        for (let t = 0; t < day; t += 0.5) best = Math.max(best, elOf(evalBinarySuns(t, day, b.period, startF, b.pattern, pr, b.opts).sun));
      }
    }
    return best;
  }
  for (let k = 0; k <= 200; k++) {
    const s = keysAt(c.motion!, k / 200);
    if (s.i > 0) best = Math.max(best, elOf(s.p));
  }
  return best;
}

/** Sorted [start, end) second intervals within the day where pred holds, sampled every dt. */
export function windows(ctx: SkyContext, progress: number, pred: (s: SkyAt) => boolean, dt = 0.25, at?: SkyPlace): [number, number][] {
  const out: [number, number][] = [];
  let open = -1;
  for (let t = 0; t <= ctx.day; t += dt) {
    const on = t < ctx.day && pred(skyAt(ctx, t, progress, at));
    if (on && open < 0) open = t;
    if (!on && open >= 0) {
      out.push([open, t]);
      open = -1;
    }
  }
  if (open >= 0) out.push([open, ctx.day]);
  return out;
}
