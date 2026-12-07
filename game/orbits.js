// src/core/orbits.ts
var D2R = Math.PI / 180;
var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
var lerp = (a, b, t) => a + (b - a) * t;
function bearingElDir(azDeg, elDeg) {
  const a = azDeg * D2R;
  const e = elDeg * D2R;
  const ce = Math.cos(e);
  return [Math.cos(a) * ce, Math.sin(e), Math.sin(a) * ce];
}
function dirToBearingEl(d) {
  const az = (Math.atan2(d[2], d[0]) / D2R % 360 + 360) % 360;
  return [az, Math.asin(clamp(d[1], -1, 1)) / D2R];
}
function orbitFrame(body) {
  const node = body.node ?? 0;
  const tilt = (body.tilt ?? 0) * D2R;
  const N = bearingElDir(node, 0);
  const S = bearingElDir(node - 90, 0);
  const U = [
    Math.sin(tilt) * S[0],
    Math.cos(tilt) + Math.sin(tilt) * S[1],
    Math.sin(tilt) * S[2]
  ];
  const Pz = [
    N[1] * U[2] - N[2] * U[1],
    N[2] * U[0] - N[0] * U[2],
    N[0] * U[1] - N[1] * U[0]
  ];
  const pl = Math.hypot(Pz[0], Pz[1], Pz[2]) || 1;
  return { N, U, Pole: [Pz[0] / pl, Pz[1] / pl, Pz[2] / pl] };
}
function orbitDirAt(frame, aDeg, latDeg = 0) {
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
function worldYawDeg(world, t, period) {
  if (!world) return 0;
  const pr = world.precess;
  if (!pr) return world.yaw ?? 0;
  const P = period > 0 ? period : 1;
  const u = t / P + (pr.phase ?? 0);
  return (world.yaw ?? 0) + (pr.amp ?? 0) * Math.sin(2 * Math.PI * u) + (pr.drift ?? 0) * u;
}
function yawDir(d, yawDeg) {
  if (!yawDeg) return d;
  const r = yawDeg * D2R;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]];
}
function onGate(on, u, ramp = 0) {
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
function keysDirAt(keys, u) {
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
  const daz = (k1.az - k0.az + 540) % 360 - 180;
  const i0 = k0.i ?? 1;
  const i1 = k1.i ?? 1;
  return { dir: bearingElDir(k0.az + daz * a, lerp(k0.el, k1.el, a)), i: lerp(i0, i1, a) };
}
var LEGACY_GOOD_ORBIT = Object.freeze({
  period: "day",
  mode: "clamp",
  sweep: [0, 180],
  node: 0,
  tilt: 29.39,
  lat: 0
});
var BODY_KEYS = [
  "period",
  "phase",
  "mode",
  "ease",
  "trigger",
  "sweep",
  "node",
  "tilt",
  "lat",
  "on",
  "ramp",
  "keys",
  "intensity"
];
function bodyMotion(body, world, role) {
  const m = { type: "sunorbit", role };
  for (const k of BODY_KEYS) {
    if (body[k] !== void 0) m[k] = body[k];
  }
  if (m.period === void 0) m.period = role === "good" ? "day" : "cycle";
  if (!m.keys) m.frame = orbitFrame(m);
  if (world) m.world = world;
  return m;
}
function compileOrbit(orbit) {
  if (!orbit) return null;
  const world = orbit.world || null;
  return {
    world,
    good: orbit.good ? bodyMotion(orbit.good, world, "good") : null,
    evil: orbit.evil ? bodyMotion(orbit.evil, world, "evil") : null,
    eclipse: orbit.eclipse || null,
    look: orbit.look || null
  };
}
function evalSunOrbitU(m, u, tw, worldPeriod) {
  let dir;
  let i;
  if (m.keys) {
    ({ dir, i } = keysDirAt(m.keys, u));
  } else {
    const sw = m.sweep || [0, 360];
    dir = orbitDirAt(m.frame || orbitFrame(m), lerp(sw[0], sw[1], u), m.lat ?? 0);
    i = 1;
  }
  i *= onGate(m.on, u, m.ramp ?? 0) * (m.intensity ?? 1);
  if (m.world) {
    const wp = m.world.precess && m.world.precess.period === "day" ? worldPeriod.day : worldPeriod.cycle;
    dir = yawDir(dir, worldYawDeg(m.world, tw, wp));
  }
  return { p: [dir[0], dir[1], dir[2]], dir, u, i };
}
function sepDeg(a, b) {
  return Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / D2R;
}
function conjunctionWindows(evalAt, day, sepMax, step = 0.25, minDur = 1) {
  const out = [];
  let t0 = null;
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
function evalAntiWaveAt(pose, lx, lz, zRef = 130) {
  const s = lx * pose.sweepDir[0] + (lz - zRef) * pose.sweepDir[1];
  const lp = pose.phase - s * pose.waveK;
  const domBin = -Math.sin(lp);
  const domF8 = clamp((-8.2 * Math.sin(lp * 2 + Math.PI * 0.5) - 5.5 * Math.sin(lp)) / 10.5, -1, 1);
  const dAz = -13 * Math.cos(lp + 0.35) - 13 * Math.cos(lp);
  const dEl = -7.8 * Math.sin(lp - 0.15) - 4.2 * Math.sin(lp);
  const prox = clamp(1.15 - Math.hypot(dAz, dEl) / 15, 0, 1);
  const domEcl = Math.max(-Math.sin(lp), prox * 0.92);
  const dom = lerp(lerp(domBin, domF8, pose.wFig8), domEcl, pose.wEcl);
  const u = clamp((dom - 0.2) / (0.6 - 0.2), 0, 1);
  return u * u * (3 - 2 * u);
}
function evalBinarySuns(t, day, period = 26, startF = 0.08, pattern = "binary", progress = 0) {
  const f = clamp(day > 0 ? t / day : 0, 0, 1);
  const smoothstep = (a, b, x) => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const resolved = pattern === "auto" ? progress < 0.34 ? "binary" : progress < 0.72 ? "figure8" : "eclipse" : pattern;
  const wFig8 = pattern === "auto" ? smoothstep(0.26, 0.42, progress) : pattern === "figure8" ? 1 : 0;
  const wEcl = pattern === "auto" ? smoothstep(0.64, 0.8, progress) : pattern === "eclipse" ? 1 : 0;
  const centerAz = (66 + 48 * f) * D2R;
  const centerEl = (16.5 + 6.5 * Math.sin(Math.PI * f)) * D2R;
  const effPeriod = Math.max(18, period);
  const elapsed = t - day * startF;
  const dirOf = (az, el) => {
    const ce = Math.cos(el);
    return [Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce];
  };
  const evalAtTime = (elSec) => {
    const phase = elSec / effPeriod * (Math.PI * 2) + Math.PI * 0.5;
    const bSAz = 10 * D2R * Math.cos(phase);
    const bSEl = 7 * D2R * Math.sin(phase);
    const bAAz = -10 * D2R * Math.cos(phase);
    const bAEl = -7 * D2R * Math.sin(phase);
    const bDom = -Math.sin(phase);
    const fSAz = 11 * D2R * Math.cos(phase);
    const fSEl = 5.5 * D2R * Math.sin(phase);
    const fAAz = -15.5 * D2R * Math.sin(phase);
    const fAEl = -8.2 * D2R * Math.sin(phase * 2 + Math.PI * 0.5);
    const fDom = clamp((fAEl - fSEl) / (10.5 * D2R), -1, 1);
    const eSAz = 13 * D2R * Math.cos(phase);
    const eSEl = 4.2 * D2R * Math.sin(phase);
    const eAAz = -13 * D2R * Math.cos(phase + 0.35);
    const eAEl = -7.8 * D2R * Math.sin(phase - 0.15);
    const dAng = Math.hypot(eAAz - eSAz, eAEl - eSEl) / (15 * D2R);
    const prox = clamp(1.15 - dAng, 0, 1);
    const eDom = Math.max(-Math.sin(phase), prox * 0.92);
    const sAzOff = lerp(lerp(bSAz, fSAz, wFig8), eSAz, wEcl);
    const sElOff = lerp(lerp(bSEl, fSEl, wFig8), eSEl, wEcl);
    const aAzOff = lerp(lerp(bAAz, fAAz, wFig8), eAAz, wEcl);
    const aElOff = lerp(lerp(bAEl, fAEl, wFig8), eAEl, wEcl);
    const antiDom = lerp(lerp(bDom, fDom, wFig8), eDom, wEcl);
    const sunAz = centerAz + sAzOff;
    const sunEl = clamp(centerEl + sElOff, 6.5 * D2R, 76 * D2R);
    const antiAz = centerAz + aAzOff;
    const antiEl = clamp(centerEl + aElOff, 6.5 * D2R, 76 * D2R);
    const shade = smoothstep(0.2, 0.6, antiDom);
    return { sunAz, sunEl, antiAz, antiEl, shade, phase };
  };
  const cur = evalAtTime(elapsed);
  const lead = evalAtTime(elapsed + 3);
  const curOn = cur.shade > 0.25;
  let nextToggleSec = effPeriod * 0.5;
  for (let dt = 0.5; dt <= effPeriod; dt += 0.5) {
    const nxt = evalAtTime(elapsed + dt);
    if (nxt.shade > 0.25 !== curOn) {
      nextToggleSec = dt;
      break;
    }
  }
  const sunVec = dirOf(cur.sunAz, cur.sunEl);
  const antiVec = dirOf(cur.antiAz, cur.antiEl);
  const sweepAng = (200 - 22 * f) * D2R;
  const sweepDir = [Math.cos(sweepAng), Math.sin(sweepAng)];
  const waveK = Math.PI * 2 / 240;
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
    wEcl
  };
}
export {
  LEGACY_GOOD_ORBIT,
  bearingElDir,
  compileOrbit,
  conjunctionWindows,
  dirToBearingEl,
  evalAntiWaveAt,
  evalBinarySuns,
  evalSunOrbitU,
  keysDirAt,
  onGate,
  orbitDirAt,
  orbitFrame,
  sepDeg,
  worldYawDeg,
  yawDir
};
