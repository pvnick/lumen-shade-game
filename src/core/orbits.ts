// Lumen v7.2 orbit engine: the three-body sky (good sun, bad sun, Foto's world). Pure, deterministic math only.
// Sky convention: azimuth in degrees, 0 = east (+X), 90 = north (+Z), 180 = west (-X), 270 = south (-Z).

import type { Vec3Tuple } from '../types/index.js';

const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface OrbitFrame {
  N: Vec3Tuple;
  U: Vec3Tuple;
  Pole: Vec3Tuple;
}

export interface OrbitWorldSpec {
  yaw?: number;
  precess?: {
    amp?: number;
    drift?: number;
    period?: 'day' | 'cycle' | number;
    phase?: number;
  };
}

export interface OrbitKey {
  at: number;
  az: number;
  el: number;
  i?: number;
}

export interface OrbitBodySpec {
  period?: number | 'day' | 'cycle';
  phase?: number;
  mode?: 'loop' | 'pingpong' | 'once' | 'clamp';
  ease?: 'linear' | 'smooth';
  trigger?: any;
  sweep?: [number, number];
  node?: number;
  tilt?: number;
  lat?: number;
  on?: [number, number][];
  ramp?: number;
  keys?: OrbitKey[];
  intensity?: number;
}

export interface CompiledBodyMotion extends OrbitBodySpec {
  type: 'sunorbit';
  role: 'good' | 'evil';
  frame?: OrbitFrame;
  world?: OrbitWorldSpec;
}

export interface OrbitSpec {
  world?: OrbitWorldSpec | null;
  good?: OrbitBodySpec | null;
  evil?: OrbitBodySpec | null;
  eclipse?: any;
  look?: any;
}

export interface CompiledOrbit {
  world: OrbitWorldSpec | null;
  good: CompiledBodyMotion | null;
  evil: CompiledBodyMotion | null;
  eclipse: any;
  look: any;
}

// Unit vector for an azimuth + elevation
export function bearingElDir(azDeg: number, elDeg: number): Vec3Tuple {
  const a = azDeg * D2R;
  const e = elDeg * D2R;
  const ce = Math.cos(e);
  return [Math.cos(a) * ce, Math.sin(e), Math.sin(a) * ce];
}

export function dirToBearingEl(d: Vec3Tuple | { 0: number; 1: number; 2: number }): [number, number] {
  const az = (((Math.atan2(d[2], d[0]) / D2R) % 360) + 360) % 360;
  return [az, Math.asin(clamp(d[1], -1, 1)) / D2R];
}

export function orbitFrame(body: { node?: number; tilt?: number }): OrbitFrame {
  const node = body.node ?? 0;
  const tilt = (body.tilt ?? 0) * D2R;
  const N = bearingElDir(node, 0);
  const S = bearingElDir(node - 90, 0);
  const U: Vec3Tuple = [
    Math.sin(tilt) * S[0],
    Math.cos(tilt) + Math.sin(tilt) * S[1],
    Math.sin(tilt) * S[2],
  ];
  const Pz: Vec3Tuple = [
    N[1] * U[2] - N[2] * U[1],
    N[2] * U[0] - N[0] * U[2],
    N[0] * U[1] - N[1] * U[0],
  ];
  const pl = Math.hypot(Pz[0], Pz[1], Pz[2]) || 1;
  return { N, U, Pole: [Pz[0] / pl, Pz[1] / pl, Pz[2] / pl] };
}

export function orbitDirAt(frame: OrbitFrame, aDeg: number, latDeg = 0): Vec3Tuple {
  const a = aDeg * D2R;
  const l = latDeg * D2R;
  const cl = Math.cos(l);
  const sl = Math.sin(l);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const { N, U, Pole } = frame;
  const x = cl * (ca * N[0] + sa * U[0]) + sl * Pole[0];
  const y = cl * (ca * N[1] + sa * U[1]) + sl * Pole[1];
  const z = cl * (ca * N[2] + sa * U[2]) + sl * Pole[2];
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

export function worldYawDeg(world: OrbitWorldSpec | null | undefined, t: number, period: number): number {
  if (!world) return 0;
  const pr = world.precess;
  if (!pr) return world.yaw ?? 0;
  const P = period > 0 ? period : 1;
  const u = t / P + (pr.phase ?? 0);
  return (world.yaw ?? 0) + (pr.amp ?? 0) * Math.sin(2 * Math.PI * u) + (pr.drift ?? 0) * u;
}

export function yawDir(d: Vec3Tuple, yawDeg: number): Vec3Tuple {
  if (!yawDeg) return d;
  const r = yawDeg * D2R;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]];
}

export function onGate(on: [number, number][] | null | undefined, u: number, ramp = 0): number {
  if (!on || !on.length) return 1;
  let best = 0;
  for (const [u0, u1] of on) {
    if (u < u0 || u > u1) continue;
    const kin = ramp > 0 && u0 > 0 ? (u - u0) / ramp : 1;
    const kout = ramp > 0 && u1 < 1 ? (u1 - u) / ramp : 1;
    const k = clamp(Math.min(kin, kout), 0, 1);
    if (k > best) best = k;
  }
  return best;
}

export function keysDirAt(keys: OrbitKey[], u: number): { dir: Vec3Tuple; i: number } {
  if (!keys.length) return { dir: [0, 1, 0], i: 1 };
  let k0 = keys[0];
  let k1 = keys[keys.length - 1];
  if (u <= k0.at) k1 = k0;
  else if (u >= k1.at) k0 = k1;
  else {
    for (let i = 0; i < keys.length - 1; i++) {
      if (u >= keys[i].at && u <= keys[i + 1].at) {
        k0 = keys[i];
        k1 = keys[i + 1];
        break;
      }
    }
  }
  const sp = k1.at - k0.at;
  const a = sp > 1e-9 ? clamp((u - k0.at) / sp, 0, 1) : 0;
  const daz = ((k1.az - k0.az + 540) % 360) - 180;
  const i0 = k0.i ?? 1;
  const i1 = k1.i ?? 1;
  return { dir: bearingElDir(k0.az + daz * a, lerp(k0.el, k1.el, a)), i: lerp(i0, i1, a) };
}

export const LEGACY_GOOD_ORBIT: Readonly<OrbitBodySpec> = Object.freeze({
  period: 'day',
  mode: 'clamp',
  sweep: [0, 180] as [number, number],
  node: 0,
  tilt: 29.39,
  lat: 0,
});

const BODY_KEYS: readonly (keyof OrbitBodySpec)[] = [
  'period',
  'phase',
  'mode',
  'ease',
  'trigger',
  'sweep',
  'node',
  'tilt',
  'lat',
  'on',
  'ramp',
  'keys',
  'intensity',
];

function bodyMotion(body: OrbitBodySpec, world: OrbitWorldSpec | null, role: 'good' | 'evil'): CompiledBodyMotion {
  const m: CompiledBodyMotion = { type: 'sunorbit', role };
  for (const k of BODY_KEYS) {
    if (body[k] !== undefined) (m as any)[k] = body[k];
  }
  if (m.period === undefined) m.period = role === 'good' ? 'day' : 'cycle';
  if (!m.keys) m.frame = orbitFrame(m);
  if (world) m.world = world;
  return m;
}

export function compileOrbit(orbit: OrbitSpec | null | undefined): CompiledOrbit | null {
  if (!orbit) return null;
  const world = orbit.world || null;
  return {
    world,
    good: orbit.good ? bodyMotion(orbit.good, world, 'good') : null,
    evil: orbit.evil ? bodyMotion(orbit.evil, world, 'evil') : null,
    eclipse: orbit.eclipse || null,
    look: orbit.look || null,
  };
}

export function evalSunOrbitU(
  m: CompiledBodyMotion,
  u: number,
  tw: number,
  worldPeriod: { day: number; cycle: number }
): { p: Vec3Tuple; dir: Vec3Tuple; u: number; i: number } {
  let dir: Vec3Tuple;
  let i: number;
  if (m.keys) {
    ({ dir, i } = keysDirAt(m.keys, u));
  } else {
    const sw = m.sweep || [0, 360];
    dir = orbitDirAt(m.frame || orbitFrame(m), lerp(sw[0], sw[1], u), m.lat ?? 0);
    i = 1;
  }
  i *= onGate(m.on, u, m.ramp ?? 0) * (m.intensity ?? 1);
  if (m.world) {
    const wp = m.world.precess && m.world.precess.period === 'day' ? worldPeriod.day : worldPeriod.cycle;
    dir = yawDir(dir, worldYawDeg(m.world, tw, wp));
  }
  return { p: [dir[0], dir[1], dir[2]], dir, u, i };
}

export function sepDeg(a: Vec3Tuple, b: Vec3Tuple): number {
  return Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / D2R;
}

export function conjunctionWindows(
  evalAt: (t: number) => { good: Vec3Tuple; evil: Vec3Tuple },
  day: number,
  sepMax: number,
  step = 0.25,
  minDur = 1
): [number, number][] {
  const out: [number, number][] = [];
  let t0: number | null = null;
  for (let t = 0; t <= day + 1e-9; t += step) {
    const s = evalAt(t);
    const hit = s.good[1] > 0.02 && sepDeg(s.good, s.evil) <= sepMax;
    if (hit && t0 === null) t0 = t;
    if ((!hit || t + step > day) && t0 !== null) {
      const t1 = hit ? t : t - step;
      if (t1 - t0 >= minDur) out.push([+(t0 / day).toFixed(4), +(t1 / day).toFixed(4)]);
      t0 = null;
    }
  }
  return out;
}

export type BinaryOrbitPattern = 'binary' | 'figure8' | 'eclipse' | 'auto';

export interface BinarySunsPose {
  sun: Vec3Tuple;
  anti: Vec3Tuple;
  /** 0..1 shade strength projected by the Anti-Sun across the valley (turns shade -> burn!). */
  antiShade: number;
  /** 0..1 warning telegraph ~3 s before the Anti-Sun surges into shade dominance. */
  antiSoon: number;
  phase: number;
  /** Resolved active orbital pattern name for sky visuals & HUD. */
  pattern: 'binary' | 'figure8' | 'eclipse';
  /** Normalized 0..1 progress through the current shade cycle, plus seconds until next transition. */
  nextToggleSec: number;
  /** Unit horizontal XZ sweep direction along which the Anti-Sun shade front creeps across the valley. */
  sweepDir: [number, number];
  /** Spatial wavenumber (2pi / wavelength) for the traveling Anti-Sun wavefront. */
  waveK: number;
  /** Smooth orbital-shape blend weights (0..1) so transitions across acts never jump! */
  wFig8: number;
  wEcl: number;
}

/**
 * Evaluate the continuous traveling Anti-Sun shade wavefront at any local valley point (lx, lz).
 * Uses the exact same smooth trigonometric formula on CPU physics and GPU terrain fragment shader,
 * so the purple Anti-Sun shade physically sweeps across the ground at ~13 m/s instead of popping!
 */
export function evalAntiWaveAt(
  pose: Pick<BinarySunsPose, 'phase' | 'sweepDir' | 'waveK' | 'wFig8' | 'wEcl'>,
  lx: number,
  lz: number,
  zRef = 130
): number {
  const s = lx * pose.sweepDir[0] + (lz - zRef) * pose.sweepDir[1];
  const lp = pose.phase - s * pose.waveK;
  const domBin = -Math.sin(lp);
  const domF8 = clamp((-8.2 * Math.sin(lp * 2.0 + Math.PI * 0.5) - 5.5 * Math.sin(lp)) / 10.5, -1, 1);
  const dAz = -13.0 * Math.cos(lp + 0.35) - 13.0 * Math.cos(lp);
  const dEl = -7.8 * Math.sin(lp - 0.15) - 4.2 * Math.sin(lp);
  const prox = clamp(1.15 - Math.hypot(dAz, dEl) / 15.0, 0, 1);
  const domEcl = Math.max(-Math.sin(lp), prox * 0.92);
  const dom = lerp(lerp(domBin, domF8, pose.wFig8), domEcl, pose.wEcl);
  const u = clamp((dom - 0.20) / (0.60 - 0.20), 0, 1);
  return u * u * (3 - 2 * u);
}

/**
 * Level orbit data for the binary pair (levels/<name>/level.ts orbits.sun, kind "binary"). Every field is optional;
 * a missing field keeps the shipped value: azimuth 66 + 48 f, elevation 16.5 + 6.5 sin(pi f), phase 0.25 cycle,
 * direction 1, no tilt, elevation clamp 6.5..76 degrees.
 */
export interface BinaryOrbitOpts {
  /** [start, sweep]: the pair's shared centre moves from start to start + sweep degrees of azimuth over the day */
  azimuthDeg?: [number, number];
  /** centre elevation at dawn/dusk (degrees) */
  elevationDeg?: number;
  /** extra centre elevation at midday (degrees) */
  swingDeg?: number;
  /** phase offset as a fraction of one binary period */
  phase?: number;
  direction?: 1 | -1;
  /** tilt of the pair's dance plane (degrees) */
  tiltDeg?: number;
  minElevationDeg?: number;
  maxElevationDeg?: number;
}

/**
 * Multi-pattern Binary Sun system:
 *   - Regular Sun projects golden light (creating real shadows behind objects).
 *   - Anti-Sun projects dark shade across the valley AND turns existing object shadows into SEARING BURN!
 *
 * Supports 3 distinct celestial orbital patterns (plus 'auto' which escalates cleanly across the valley):
 *   1. 'binary'  — Mutual circular binary dance (steady, readable 26 s heartbeat; great for Act 1)
 *   2. 'figure8' — Lissajous 2:1 weave where the Anti-Sun sweeps east/high/west/low, pivoting cast shadows!
 *   3. 'eclipse' — Tilted intersecting ellipses with dramatic close-conjunction eclipse surges!
 */
export function evalBinarySuns(
  t: number,
  day: number,
  period = 26,
  startF = 0.08,
  pattern: BinaryOrbitPattern = 'binary',
  progress = 0,
  opts?: BinaryOrbitOpts | null
): BinarySunsPose {
  const f = clamp(day > 0 ? t / day : 0, 0, 1);
  const smoothstep = (a: number, b: number, x: number): number => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const resolved: 'binary' | 'figure8' | 'eclipse' =
    pattern === 'auto'
      ? progress < 0.34
        ? 'binary'
        : progress < 0.72
          ? 'figure8'
          : 'eclipse'
      : pattern;

  // Smooth C-infinity blend weights between Binary -> Figure-8 -> Eclipse so crossing Act borders
  // NEVER teleports either sun or snaps shadows!
  const wFig8 =
    pattern === 'auto'
      ? smoothstep(0.26, 0.42, progress)
      : pattern === 'figure8'
        ? 1
        : 0;
  const wEcl =
    pattern === 'auto'
      ? smoothstep(0.64, 0.80, progress)
      : pattern === 'eclipse'
        ? 1
        : 0;

  // Shared center sweeps smoothly across the northern sky ahead of Foto so BOTH suns stay continuously framed!
  const azStart = opts && opts.azimuthDeg ? opts.azimuthDeg[0] : 66;
  const azSweep = opts && opts.azimuthDeg ? opts.azimuthDeg[1] : 48;
  const elBase = opts && opts.elevationDeg !== undefined ? opts.elevationDeg : 16.5;
  const elSwing = opts && opts.swingDeg !== undefined ? opts.swingDeg : 6.5;
  const minEl = (opts && opts.minElevationDeg !== undefined ? opts.minElevationDeg : 6.5) * D2R;
  const maxEl = (opts && opts.maxElevationDeg !== undefined ? opts.maxElevationDeg : 76) * D2R;
  const phaseOff = opts && opts.phase !== undefined ? opts.phase * (Math.PI * 2) : Math.PI * 0.5;
  const reverse = !!(opts && opts.direction === -1);
  const tilt = opts && opts.tiltDeg ? opts.tiltDeg * D2R : 0;
  const tc = Math.cos(tilt), ts = Math.sin(tilt);
  const centerAz = (azStart + azSweep * f) * D2R;
  const centerEl = (elBase + elSwing * Math.sin(Math.PI * f)) * D2R;

  // Unified continuous period so orbital phase NEVER jumps when morphing patterns across the valley!
  const effPeriod = Math.max(18, period);
  const elapsed = t - day * startF;

  const dirOf = (az: number, el: number): Vec3Tuple => {
    const ce = Math.cos(el);
    return [Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce];
  };

  const evalAtTime = (elSec: number) => {
    const phase = ((reverse ? -elSec : elSec) / effPeriod) * (Math.PI * 2) + phaseOff;

    // 1) Classic Binary Spiral Dance
    const bSAz = 10.0 * D2R * Math.cos(phase);
    const bSEl = 7.0 * D2R * Math.sin(phase);
    const bAAz = -10.0 * D2R * Math.cos(phase);
    const bAEl = -7.0 * D2R * Math.sin(phase);
    const bDom = -Math.sin(phase);

    // 2) Lissajous Figure-8 Weave
    const fSAz = 11.0 * D2R * Math.cos(phase);
    const fSEl = 5.5 * D2R * Math.sin(phase);
    const fAAz = -15.5 * D2R * Math.sin(phase);
    const fAEl = -8.2 * D2R * Math.sin(phase * 2.0 + Math.PI * 0.5);
    const fDom = clamp((fAEl - fSEl) / (10.5 * D2R), -1, 1);

    // 3) Eclipse Conjunction Chase
    const eSAz = 13.0 * D2R * Math.cos(phase);
    const eSEl = 4.2 * D2R * Math.sin(phase);
    const eAAz = -13.0 * D2R * Math.cos(phase + 0.35);
    const eAEl = -7.8 * D2R * Math.sin(phase - 0.15);
    const dAng = Math.hypot(eAAz - eSAz, eAEl - eSEl) / (15 * D2R);
    const prox = clamp(1.15 - dAng, 0, 1);
    const eDom = Math.max(-Math.sin(phase), prox * 0.92);

    let sAzOff = lerp(lerp(bSAz, fSAz, wFig8), eSAz, wEcl);
    let sElOff = lerp(lerp(bSEl, fSEl, wFig8), eSEl, wEcl);
    let aAzOff = lerp(lerp(bAAz, fAAz, wFig8), eAAz, wEcl);
    let aElOff = lerp(lerp(bAEl, fAEl, wFig8), eAEl, wEcl);
    if (tilt) {
      // tilt the pair's dance plane about the shared centre (level orbit data; 0 for Level 1)
      [sAzOff, sElOff] = [sAzOff * tc - sElOff * ts, sAzOff * ts + sElOff * tc];
      [aAzOff, aElOff] = [aAzOff * tc - aElOff * ts, aAzOff * ts + aElOff * tc];
    }
    const antiDom = lerp(lerp(bDom, fDom, wFig8), eDom, wEcl);

    const sunAz = centerAz + sAzOff;
    const sunEl = clamp(centerEl + sElOff, minEl, maxEl);
    const antiAz = centerAz + aAzOff;
    const antiEl = clamp(centerEl + aElOff, minEl, maxEl);
    const shade = smoothstep(0.20, 0.60, antiDom);
    return { sunAz, sunEl, antiAz, antiEl, shade, phase };
  };

  const cur = evalAtTime(elapsed);
  const lead = evalAtTime(elapsed + 3.0);

  // Estimate exact seconds until next Sunlight <-> Anti-Sun Shade transition (for crisp HUD countdown!)
  const curOn = cur.shade > 0.25;
  let nextToggleSec = effPeriod * 0.5;
  for (let dt = 0.5; dt <= effPeriod; dt += 0.5) {
    const nxt = evalAtTime(elapsed + dt);
    if ((nxt.shade > 0.25) !== curOn) {
      nextToggleSec = dt;
      break;
    }
  }

  const sunVec = dirOf(cur.sunAz, cur.sunEl);
  const antiVec = dirOf(cur.antiAz, cur.antiEl);
  // Diagonal cross-valley sweep direction: Anti-Sun shade sweeps smoothly from left/east-north-east
  // across the valley floor toward right/west-south-west, rotating subtly as the suns cross the sky!
  const sweepAng = (200 - 22 * f) * D2R; // cos ≈ -0.94 (East->West), sin ≈ -0.34 (North->South)
  const sweepDir: [number, number] = [Math.cos(sweepAng), Math.sin(sweepAng)];
  // 240 m wavelength over 26 s period => ~9.2 m/s creeping purple wavefront (outrunnable at a sprint)
  const waveK = (Math.PI * 2) / 240;

  return {
    sun: sunVec,
    anti: antiVec,
    antiShade: cur.shade,
    antiSoon: lead.shade,
    phase: cur.phase,
    pattern: resolved,
    nextToggleSec,
    sweepDir,
    waveK,
    wFig8,
    wEcl,
  };
}

/** One act of a per-act sky (a level.ts orbits.sun of kind 'acts'), as the engine and the checker hold it. */
export interface BinaryActSpec {
  fromZ: number;
  period: number;
  pattern: BinaryOrbitPattern | 'auto';
  opts: BinaryOrbitOpts | null;
}
/** Half-width (m) of the sky blend band at an act border: 2 x 7 m is about 2.5 s at walking speed. */
export const ACT_BLEND_HALF_M = 7;
const nrm = (v: Vec3Tuple): Vec3Tuple => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/**
 * The binary pair at local z for a per-act sky. Inside +/-ACT_BLEND_HALF_M of a border the two acts' poses blend
 * smoothly by z (sun and Anti-Sun directions, Anti-Sun shade, shape weights); the travelling-wave parameters switch at
 * the border itself. A pure function of (t, z), so the solver models it exactly like the engine.
 */
export function evalBinaryActsAt(
  acts: BinaryActSpec[],
  lz: number,
  t: number,
  day: number,
  startF: number,
  progress: number,
  half = ACT_BLEND_HALF_M
): BinarySunsPose {
  let i = 0;
  for (let k = 0; k < acts.length; k++) if (lz >= acts[k].fromZ) i = k;
  const ev = (a: BinaryActSpec) => evalBinarySuns(t, day, a.period, startF, a.pattern, progress, a.opts);
  const cur = ev(acts[i]);
  // nearest border: the one this act starts at, or the next act's
  let other = -1;
  let wOther = 0;
  if (i > 0 && lz < acts[i].fromZ + half) {
    other = i - 1;
    const u = clamp((lz - (acts[i].fromZ - half)) / (2 * half), 0, 1);
    wOther = 1 - u * u * (3 - 2 * u);
  } else if (i + 1 < acts.length && lz > acts[i + 1].fromZ - half) {
    other = i + 1;
    const u = clamp((lz - (acts[i + 1].fromZ - half)) / (2 * half), 0, 1);
    wOther = u * u * (3 - 2 * u);
  }
  if (other < 0 || wOther <= 0) return cur;
  const o = ev(acts[other]);
  const L = (a: number, b: number) => a + (b - a) * wOther;
  return {
    ...cur,
    sun: nrm([L(cur.sun[0], o.sun[0]), L(cur.sun[1], o.sun[1]), L(cur.sun[2], o.sun[2])]),
    anti: nrm([L(cur.anti[0], o.anti[0]), L(cur.anti[1], o.anti[1]), L(cur.anti[2], o.anti[2])]),
    antiShade: L(cur.antiShade, o.antiShade),
    antiSoon: L(cur.antiSoon, o.antiSoon),
    wFig8: L(cur.wFig8, o.wFig8),
    wEcl: L(cur.wEcl, o.wEcl),
  };
}

