// Lumen v7.2 orbit engine: the three-body sky (good sun, bad sun, Foto's world). Pure, deterministic math only.
// A level's `orbit` def is compiled into the two sun motions (motion.type 'sunorbit', evaluated by movers.evalMotion),
// so the sky visuals, the exposure raycasts, the evil-sun drain, the solver (K.setSunAt) and the playtest hooks
// (?fast / __game.step / ?norender) all read the SAME direction for the same level clock t. See docs/ORBITS.md.
//
// Sky convention = the engine / Level Designer convention (LD ORBIT-L1.md, v7fx.bearingDir): azimuth in degrees,
// 0 = east (+X), 90 = north (+Z, the way Foto travels), 180 = west (-X), 270 = south (-Z). Elevation 0 = horizon, 90 = zenith.

const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// unit vector for an azimuth + elevation
export function bearingElDir(azDeg, elDeg) {
  const a = azDeg * D2R, e = elDeg * D2R, ce = Math.cos(e);
  return [Math.cos(a) * ce, Math.sin(e), Math.sin(a) * ce];
}
export function dirToBearingEl(d) {
  const az = ((Math.atan2(d[2], d[0]) / D2R) % 360 + 360) % 360;
  return [az, Math.asin(clamp(d[1], -1, 1)) / D2R];
}

// Orbit frame for one body. node = azimuth where orbit angle a = 0 sits on the horizon; the plane is tilted by `tilt`
// from vertical toward azimuth node-90 (tilt 0: passes through the zenith; 90: lies flat on the horizon, and a positive
// angle then turns the body toward node-90); `lat` lifts the body off the plane toward the pole (a small circle, e.g. a
// sun that circles at constant elevation).
export function orbitFrame(body) {
  const node = body.node ?? 0, tilt = (body.tilt ?? 0) * D2R;
  const N = bearingElDir(node, 0);
  const S = bearingElDir(node - 90, 0);
  const U = [Math.cos(tilt) * 0 + Math.sin(tilt) * S[0], Math.cos(tilt) + Math.sin(tilt) * S[1], Math.sin(tilt) * S[2]];
  // pole = N x U
  const Pz = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]];
  const pl = Math.hypot(Pz[0], Pz[1], Pz[2]) || 1;
  return { N, U, Pole: [Pz[0] / pl, Pz[1] / pl, Pz[2] / pl] };
}

// direction of a body at orbit angle aDeg (frame from orbitFrame)
export function orbitDirAt(frame, aDeg, latDeg = 0) {
  const a = aDeg * D2R, l = latDeg * D2R, cl = Math.cos(l), sl = Math.sin(l), ca = Math.cos(a), sa = Math.sin(a);
  const { N, U, Pole } = frame;
  const x = cl * (ca * N[0] + sa * U[0]) + sl * Pole[0];
  const y = cl * (ca * N[1] + sa * U[1]) + sl * Pole[1];
  const z = cl * (ca * N[2] + sa * U[2]) + sl * Pole[2];
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

// Foto's world: the third body. Its wobble (precession) turns the whole sky about the vertical by
// amp * sin(2 pi (t / period + phase)) degrees, plus a steady drift of `drift` degrees per period (+ = azimuth grows).
export function worldYawDeg(world, t, period) {
  if (!world) return 0;
  const pr = world.precess;
  if (!pr) return world.yaw ?? 0;
  const P = period > 0 ? period : 1;
  const u = t / P + (pr.phase ?? 0);
  return (world.yaw ?? 0) + (pr.amp ?? 0) * Math.sin(2 * Math.PI * u) + (pr.drift ?? 0) * u;
}
export function yawDir(d, yawDeg) {
  if (!yawDeg) return d;
  // azimuth + yaw (azimuth = atan2(z, x))
  const r = yawDeg * D2R, c = Math.cos(r), s = Math.sin(r);
  return [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]];
}

// intensity gate from `on` windows (in u, the body's 0..1 orbit progress) with a linear ramp; no windows = always 1
export function onGate(on, u, ramp = 0) {
  if (!on || !on.length) return 1;
  let best = 0;
  for (const [u0, u1] of on) {
    if (u < u0 || u > u1) continue;
    const kin = ramp > 0 && u0 > 0 ? (u - u0) / ramp : 1, kout = ramp > 0 && u1 < 1 ? (u1 - u) / ramp : 1;
    const k = clamp(Math.min(kin, kout), 0, 1);
    if (k > best) best = k;
  }
  return best;
}

// keyframed path alternative: keys [{ at (u), az, el, i? }], az interpolated along the shortest arc
export function keysDirAt(keys, u) {
  if (!keys.length) return { dir: [0, 1, 0], i: 1 };
  let k0 = keys[0], k1 = keys[keys.length - 1];
  if (u <= k0.at) k1 = k0; else if (u >= k1.at) k0 = k1;
  else for (let i = 0; i < keys.length - 1; i++) if (u >= keys[i].at && u <= keys[i + 1].at) { k0 = keys[i]; k1 = keys[i + 1]; break; }
  const sp = k1.at - k0.at, a = sp > 1e-9 ? clamp((u - k0.at) / sp, 0, 1) : 0;
  const daz = ((k1.az - k0.az + 540) % 360) - 180;
  const i0 = k0.i ?? 1, i1 = k1.i ?? 1;
  return { dir: bearingElDir(k0.az + daz * a, lerp(k0.el, k1.el, a)), i: lerp(i0, i1, a) };
}

// The built-in day arc (main.js setSunAt, used whenever suns.good.motion is null, e.g. L1's Dawn Hearth): rises due
// east, apex tilted ~29.4 deg toward the south, sets due west, over one day. As data so later levels can start from it.
export const LEGACY_GOOD_ORBIT = Object.freeze({ period: 'day', mode: 'clamp', sweep: [0, 180], node: 0, tilt: 29.39, lat: 0 });

const BODY_KEYS = ['period', 'phase', 'mode', 'ease', 'trigger', 'sweep', 'node', 'tilt', 'lat', 'on', 'ramp', 'keys', 'intensity'];
function bodyMotion(body, world, role) {
  const m = { type: 'sunorbit', role };
  for (const k of BODY_KEYS) if (body[k] !== undefined) m[k] = body[k];
  if (m.period === undefined) m.period = role === 'good' ? 'day' : 'cycle';
  if (!m.keys) m.frame = orbitFrame(m);
  if (world) m.world = world;
  return m;
}

// compileOrbit(def.orbit) -> { good: motion|null, evil: motion|null, world, eclipse, look }
export function compileOrbit(orbit) {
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

// evaluator used by movers.evalMotion for type 'sunorbit'. u = orbit progress 0..1 (computeU from movers.js)
export function evalSunOrbitU(m, u, tw, worldPeriod) {
  let dir, i;
  if (m.keys) ({ dir, i } = keysDirAt(m.keys, u));
  else {
    const sw = m.sweep || [0, 360];
    dir = orbitDirAt(m.frame || orbitFrame(m), lerp(sw[0], sw[1], u), m.lat ?? 0);
    i = 1;
  }
  i *= onGate(m.on, u, m.ramp ?? 0) * (m.intensity ?? 1);
  if (m.world) dir = yawDir(dir, worldYawDeg(m.world, tw, m.world.precess && m.world.precess.period === 'day' ? worldPeriod.day : worldPeriod.cycle));
  return { p: dir.slice(), dir, u, i };
}

export function sepDeg(a, b) {
  return Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / D2R;
}

// Conjunctions: sample the day at `step` seconds; returns [[f0, f1], ...] day-fraction windows where the two suns
// are closer than sepDeg and the good sun is up. Fed to the existing eclipse rule (def.eclipse) so its telegraphs,
// swell and dim apply unchanged. evalAt(t) -> { good: dir, evil: dir }.
export function conjunctionWindows(evalAt, day, sepMax, step = 0.25, minDur = 1) {
  const out = []; let t0 = null;
  for (let t = 0; t <= day + 1e-9; t += step) {
    const s = evalAt(t);
    const hit = s.good[1] > 0.02 && sepDeg(s.good, s.evil) <= sepMax;
    if (hit && t0 === null) t0 = t;
    if ((!hit || t + step > day) && t0 !== null) { const t1 = hit ? t : t - step; if (t1 - t0 >= minDur) out.push([+(t0 / day).toFixed(4), +(t1 / day).toFixed(4)]); t0 = null; }
  }
  return out;
}
