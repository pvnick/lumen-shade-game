// Lumen v7 exact-volume zones: static umbral walls and moving shade/wall shapes.
// All coordinates are local XZ metres relative to def.origin; every query is pure in (p, t, sw, eclipse).
import { VALID_TELEGRAPH_KINDS } from './audio-hooks.js';
import { artModel, artBatchPart, artFitGeo, thinLeafCards, floatGeo, pinkAzaleaFlowers } from './art-hooks.js';
import { pointInTris, pointInTrisIdx, trisDist } from './fingers.js';

const TWO_PI = Math.PI * 2;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const clamp01 = v => Math.max(0, Math.min(1, v));

function wrapTime(t, ctx) {
  const cyc = ctx && ctx.cycle > 0 ? ctx.cycle : 0;
  if (!cyc) return t;
  return ((t % cyc) + cyc) % cyc;
}

function posMod(a, m) {
  return ((a % m) + m) % m;
}

function inRect(x, z, r, pad = 0) {
  if (!r) return true;
  return x >= r[0] - pad && x <= r[2] + pad && z >= r[1] - pad && z <= r[3] + pad;
}

function rectDist2D(x, z, r, pad = 0) {
  if (!r) return 0;
  const dx = x < r[0] - pad ? (r[0] - pad) - x : (x > r[2] + pad ? x - (r[2] + pad) : 0);
  const dz = z < r[1] - pad ? (r[1] - pad) - z : (z > r[3] + pad ? z - (r[3] + pad) : 0);
  return Math.hypot(dx, dz);
}

function intervalDist(v, lo, hi) {
  return v < lo ? lo - v : (v > hi ? v - hi : 0);
}

function segDist2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function pointInPoly(x, z, pts, swl = 0) {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  if (inside) return true;
  if (swl > 0) {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      if (segDist2D(x, z, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) <= swl) return true;
    }
  }
  return false;
}

function normalizeZone(spec, idx) {
  const id = spec.id || `zone_${idx}`;
  const mechObj = (spec.mech && typeof spec.mech === 'object') ? spec.mech : {};
  const mechType = !spec.mech ? 'static' : (typeof spec.mech === 'string' ? spec.mech : (mechObj.type || 'static'));
  const teleKind = (spec.telegraph && typeof spec.telegraph === 'object') ? spec.telegraph.kind : null;
  const rawAudio = spec.audioKind ?? teleKind ?? (VALID_TELEGRAPH_KINDS.has(spec.kind) ? spec.kind : null);
  const audioKind = VALID_TELEGRAPH_KINDS.has(rawAudio) ? rawAudio : null;
  const kind = (spec.kind === 'wall' || spec.kind === 'shade')
    ? spec.kind
    : (mechType === 'cloud' ? 'shade' : 'wall');
  const shape = spec.shape || {};
  const rect = spec.rect || shape.rect || mechObj.lane || mechObj.rect || null;
  const windows = Array.isArray(spec.windows) ? spec.windows : (Array.isArray(mechObj.windows) ? mechObj.windows : null);
  const isStatic = mechType === 'static' && !windows;
  return {
    id,
    kind: mechType === 'mirror' ? 'wall' : kind,
    audioKind,
    role: spec.role || null,
    mechType,
    mech: mechObj,
    shape,
    rect,
    windows,
    isStatic,
    telegraph: spec.telegraph !== undefined ? spec.telegraph : null,
    y0: spec.y0,
    y1: spec.y1,
    visY: spec.visY ?? 0,
    visual: spec.visual !== false,
    raw: spec,
  };
}

function inDayWindows(ck, windows) {
  if (!windows || !windows.length) return true;
  if (ck.night || ck.f == null) return false;
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (ck.f >= w[0] && ck.f <= w[1]) return true;
  }
  return false;
}

function gazeBaseAngle(mech, tw) {
  const period = mech.period || 16;
  const phase = mech.phase || 0;
  const u = posMod((tw + phase) / period, 1);
  const tri = 4 * Math.abs(u - 0.5) - 1;
  return posMod((mech.center ?? 0) + (mech.amp ?? 0) * tri, 360);
}

function rotorBaseAngle(mech, tw) {
  const period = mech.period || 30;
  const phase = mech.phase || 0;
  return posMod(360 * (tw + phase) / period, 360);
}

function frontReach(z, tw, sw, ck, swl) {
  const m = z.mech;
  const swList = Array.isArray(m.braziers) ? m.braziers : (Array.isArray(m.sw) ? m.sw : null);
  let baseReach;
  if (typeof m.base === 'function') {
    baseReach = m.base(sw || []);
  } else {
    let lit = 0;
    if (swList && sw) {
      for (let i = 0; i < swList.length; i++) {
        if (sw[swList[i]]) lit++;
      }
    }
    if (Array.isArray(m.base)) {
      baseReach = m.base[Math.min(lit, m.base.length - 1)] ?? 0;
    } else {
      baseReach = (m.base ?? 0) - (m.push ?? 0) * lit;
    }
  }
  const period = m.period || 24;
  const phase = m.phase || 0;
  const breath = 0.5 + 0.5 * Math.sin(TWO_PI * (tw + phase) / period);
  const eclipsePush = m.eclipsePush !== undefined ? m.eclipsePush : (m.push && typeof m.push === 'object' && m.push.eclipse !== undefined ? m.push.eclipse : swl);
  const eclipseExtra = ck.eclipse ? eclipsePush : 0;
  return baseReach
    + (m.amp ?? 0) * breath
    + (ck.night ? (m.nightPush || 0) : 0)
    + eclipseExtra;
}

function tideLevel(z, tw, ck) {
  const m = z.mech;
  const period = m.period || 20;
  const phase = m.phase || 0;
  return (m.base ?? 0)
    + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + phase) / period)
    + (ck.night ? (m.nightRise || 0) : 0)
    + (ck.eclipse ? (m.eclipseRise || 0) : 0);
}

// Pure hit test for a single normalized zone in local coordinates (lx, ly, lz).
// Returns 'wall' | 'shade' | null.
export function evalZoneHit(z, lx, ly, lz, tw, sw, ck, swell, byId, ignoreRect = false, depth = 0) {
  if (depth > 4) return null;
  if (z.windows && !inDayWindows(ck, z.windows)) return null;
  if (z.y0 != null && ly < z.y0) return null;
  if (z.y1 != null && ly > z.y1) return null;

  const s = z.shape;
  const m = z.mech;
  const swl = z.kind === 'wall' ? (swell || 0) : 0;

  switch (z.mechType) {
    case 'cloud': {
      if (ck.night && !m.atNight) return null;
      if (!ignoreRect && !inRect(lx, lz, z.rect, swl)) return null;
      const axis = m.axis || s.axis || 'x';
      const speed = m.speed ?? 2.5;
      const period = m.period || 30;
      const track = period * speed;
      if (track <= 1e-6) return null;
      const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
      const phase = m.phase || 0;
      const head = (m.from ?? 0) + dir * posMod((tw + phase) * speed, track);
      const count = m.count || 1;
      const gap = m.gap || 0;
      const len = m.len ?? 8;
      const c = axis === 'x' ? lx : lz;
      for (let k = 0; k < count; k++) {
        const h = head - dir * k * gap;
        const lo = dir > 0 ? h - len : h;
        const hi = dir > 0 ? h : h + len;
        if (c >= lo - swl && c <= hi + swl) return z.kind;
      }
      return null;
    }

    case 'mirror': {
      if (!ignoreRect && !inRect(lx, lz, z.rect, swl)) return null;
      const src = byId && byId.get(m.of);
      if (!src) return null;
      const mx = m.axis === 'x' ? 2 * (m.about ?? 0) - lx : lx;
      const mz = m.axis === 'z' ? 2 * (m.about ?? 0) - lz : lz;
      // Mirror is always a wall, so pass swell through to the mirrored footprint
      const srcClone = src.kind === 'wall' ? src : { ...src, kind: 'wall' };
      return evalZoneHit(srcClone, mx, ly, mz, tw, sw, ck, swl, byId, true, depth + 1) ? 'wall' : null;
    }

    case 'sway': {
      if (!ignoreRect && !inRect(lx, lz, z.rect, 0)) return null;
      const axis = s.axis || m.axis || 'x';
      const baseCenter = s.center ?? m.center ?? 0;
      const width = s.width ?? m.width ?? 4;
      const period = m.period || 12;
      const phase = m.phase || 0;
      const ctr = baseCenter + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + phase) / period);
      const c = axis === 'x' ? lx : lz;
      return Math.abs(c - ctr) <= width * 0.5 + swl ? z.kind : null;
    }

    case 'rotor':
    case 'gaze': {
      if (!ignoreRect && z.rect && !inRect(lx, lz, z.rect, 0)) return null;
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = s.r0 ?? m.r0 ?? 0;
      const r1 = s.r1 ?? m.r1 ?? 10;
      const dx = lx - cx, dz = lz - cz;
      const r = Math.hypot(dx, dz);
      if (r < Math.max(0, r0 - swl) || r > r1 + swl) return null;
      const ang = posMod(Math.atan2(dz, dx) * RAD2DEG, 360);
      const base = z.mechType === 'gaze' ? gazeBaseAngle(m, tw) : rotorBaseAngle(m, tw);
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const swlDeg = swl > 0 ? Math.atan2(swl, Math.max(r, 0.5)) * RAD2DEG : 0;
      for (let k = 0; k < arms; k++) {
        const a = (base + k * 360 / arms) % 360;
        let d = Math.abs(ang - a);
        d = Math.min(d, 360 - d);
        if (d <= armW * 0.5 + swlDeg) {
          if (z.mechType === 'gaze' && Array.isArray(m.pillars) && m.pillars.length) {
            for (let pi = 0; pi < m.pillars.length; pi++) {
              const [px, pz, pr] = m.pillars[pi];
              const ox = px - cx, oz = pz - cz;
              const proj = (ox * dx + oz * dz) / r;
              if (proj > 0 && proj < r) {
                const perp = Math.abs(ox * dz - oz * dx) / r;
                if (perp <= pr) return null; // shielded in pillar lee
              }
            }
          }
          return z.kind;
        }
      }
      return null;
    }

    case 'tide': {
      if (!ignoreRect && !inRect(lx, lz, z.rect, swl)) return null;
      const e = typeof s.elev === 'function' ? s.elev(lx, lz) : ly;
      if (e == null) return null;
      const lvl = tideLevel(z, tw, ck);
      return e < lvl ? z.kind : null;
    }

    case 'shutter': {
      if (!ignoreRect && !inRect(lx, lz, z.rect, 0)) return null;
      const segs = m.segs || [];
      const axis = m.axis || s.axis || 'x';
      const c = axis === 'x' ? lx : lz;
      const period = m.period || 16;
      const open = m.open ?? 7;
      const step = m.step ?? 2.86;
      const phase = m.phase || 0;
      for (let k = 0; k < segs.length; k++) {
        const [a, b] = segs[k];
        const ph = posMod(tw + phase - k * step, period);
        if (ph >= open && c >= a - swl && c <= b + swl) return z.kind;
      }
      return null;
    }

    case 'front': {
      if (!ignoreRect && !inRect(lx, lz, z.rect, 0)) return null;
      const rect = z.rect;
      if (!rect) return null;
      const axis = m.axis || s.axis || 'x';
      const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
      const reach = frontReach(z, tw, sw, ck, swl);
      if (reach <= 0) return null;
      const c = axis === 'x' ? lx : lz;
      const dist = dir > 0 ? (c - rect[axis === 'x' ? 0 : 1]) : (rect[axis === 'x' ? 2 : 3] - c);
      return dist < reach ? z.kind : null;
    }

    case 'static':
    default: {
      const st = s.type || (s.points ? 'poly' : s.w != null ? 'box' : s.width != null ? 'band' : s.armW != null ? 'sector' : s.elev ? 'height' : 'box');
      if (st === 'box') {
        const yaw = s.yaw || 0;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const px = lx - (s.x ?? 0), pz = lz - (s.z ?? 0);
        const bx = c * px - sn * pz, bz = sn * px + c * pz;
        return (Math.abs(bx) <= (s.w ?? 2) * 0.5 + swl && Math.abs(bz) <= (s.d ?? 2) * 0.5 + swl) ? z.kind : null;
      }
      if (st === 'band') {
        if (!ignoreRect && !inRect(lx, lz, z.rect, swl)) return null;
        const axis = s.axis || 'x';
        const c = axis === 'x' ? lx : lz;
        return Math.abs(c - (s.center ?? 0)) <= (s.width ?? 4) * 0.5 + swl ? z.kind : null;
      }
      if (st === 'sector' || st === 'wedge') {
        if (!ignoreRect && z.rect && !inRect(lx, lz, z.rect, 0)) return null;
        const cx = s.cx ?? 0, cz = s.cz ?? 0;
        const r0 = s.r0 ?? 0, r1 = s.r1 ?? 10;
        const dx = lx - cx, dz = lz - cz;
        const r = Math.hypot(dx, dz);
        if (r < Math.max(0, r0 - swl) || r > r1 + swl) return null;
        const ang = posMod(Math.atan2(dz, dx) * RAD2DEG, 360);
        const base = posMod(s.angle ?? s.base ?? 0, 360);
        const arms = s.arms || 1;
        const armW = s.armW ?? 30;
        const swlDeg = swl > 0 ? Math.atan2(swl, Math.max(r, 0.5)) * RAD2DEG : 0;
        for (let k = 0; k < arms; k++) {
          const a = (base + k * 360 / arms) % 360;
          let d = Math.abs(ang - a);
          d = Math.min(d, 360 - d);
          if (d <= armW * 0.5 + swlDeg) return z.kind;
        }
        return null;
      }
      if (st === 'poly') {
        return pointInPoly(lx, lz, s.points, swl) ? z.kind : null;
      }
      if (st === 'tris') {   // shade-finger hand: the exact triangles the fingers mesh draws (l1-shade-fingers)
        if (s.refresh) s.refresh();   // l1-two-sun-shade: a sun-driven shape follows the suns the engine has applied for this time
        if (!s.tris || !s.tris.length) return null;
        if (s.holes) for (const h of s.holes) if ((lx - h[0]) * (lx - h[0]) + (lz - h[1]) * (lz - h[1]) < h[2] * h[2]) return null;   // hold spots stay safe
        return (s.index ? pointInTrisIdx(s.tris, s.index, lx, lz) : pointInTris(s.tris, lx, lz)) ? z.kind : null;
      }
      if (st === 'height') {
        if (!ignoreRect && !inRect(lx, lz, z.rect, swl)) return null;
        const e = typeof s.elev === 'function' ? s.elev(lx, lz) : ly;
        if (e == null) return null;
        return e < (s.level ?? m.base ?? 0) ? z.kind : null;
      }
      return null;
    }
  }
}

function pointInPillarLee(lx, lz, cx, cz, pillars) {
  if (!Array.isArray(pillars) || !pillars.length) return { inLee: false, margin: Infinity };
  const dx = lx - cx, dz = lz - cz;
  const r = Math.hypot(dx, dz);
  if (r < 1e-5) return { inLee: false, margin: Infinity };
  let inLee = false, minMargin = Infinity;
  for (let pi = 0; pi < pillars.length; pi++) {
    const [px, pz, pr] = pillars[pi];
    const ox = px - cx, oz = pz - cz;
    const proj = (ox * dx + oz * dz) / r;
    if (proj > 0 && proj < r) {
      const perp = Math.abs(ox * dz - oz * dx) / r;
      if (perp <= pr) {
        inLee = true;
        minMargin = Math.min(minMargin, pr - perp);
      }
    }
  }
  return { inLee, margin: minMargin };
}

// Pure 2D distance (metres) from local (lx, ly, lz) to the nearest active 'wall' boundary of zone z.
// Returns 0 when inside, Infinity when z is not an active wall.
function evalZoneWallDist(z, lx, ly, lz, tw, sw, ck, swell, byId, ignoreRect = false, depth = 0) {
  if (depth > 4 || z.kind !== 'wall') return Infinity;
  if (z.windows && !inDayWindows(ck, z.windows)) return Infinity;
  if (z.y0 != null && ly < z.y0 - 2) return Infinity;
  if (z.y1 != null && ly > z.y1 + 2) return Infinity;
  if (evalZoneHit(z, lx, ly, lz, tw, sw, ck, swell, byId, ignoreRect, depth) === 'wall') return 0;

  const s = z.shape;
  const m = z.mech;
  const swl = swell || 0;

  switch (z.mechType) {
    case 'cloud': {
      if (ck.night && !m.atNight) return Infinity;
      const axis = m.axis || s.axis || 'x';
      const speed = m.speed ?? 2.5;
      const period = m.period || 30;
      const track = period * speed;
      if (track <= 1e-6) return Infinity;
      const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
      const head = (m.from ?? 0) + dir * posMod((tw + (m.phase || 0)) * speed, track);
      const count = m.count || 1;
      const gap = m.gap || 0;
      const len = m.len ?? 8;
      const c = axis === 'x' ? lx : lz;
      const perpD = (!ignoreRect && z.rect)
        ? (axis === 'x' ? intervalDist(lz, z.rect[1] - swl, z.rect[3] + swl) : intervalDist(lx, z.rect[0] - swl, z.rect[2] + swl))
        : 0;
      let best = Infinity;
      for (let k = 0; k < count; k++) {
        const h = head - dir * k * gap;
        const lo = (dir > 0 ? h - len : h) - swl;
        const hi = (dir > 0 ? h : h + len) + swl;
        const cLo = (!ignoreRect && z.rect) ? Math.max(axis === 'x' ? z.rect[0] - swl : z.rect[1] - swl, lo) : lo;
        const cHi = (!ignoreRect && z.rect) ? Math.min(axis === 'x' ? z.rect[2] + swl : z.rect[3] + swl, hi) : hi;
        if (cHi < cLo) continue;
        const dAxis = intervalDist(c, cLo, cHi);
        best = Math.min(best, Math.hypot(dAxis, perpD));
      }
      return best;
    }

    case 'mirror': {
      const src = byId && byId.get(m.of);
      if (!src) return Infinity;
      const mx = m.axis === 'x' ? 2 * (m.about ?? 0) - lx : lx;
      const mz = m.axis === 'z' ? 2 * (m.about ?? 0) - lz : lz;
      const srcClone = src.kind === 'wall' ? src : { ...src, kind: 'wall' };
      const dSrc = evalZoneWallDist(srcClone, mx, ly, mz, tw, sw, ck, swl, byId, true, depth + 1);
      const dRect = (!ignoreRect && z.rect) ? rectDist2D(lx, lz, z.rect, swl) : 0;
      return Math.max(dSrc, dRect);
    }

    case 'sway': {
      const axis = s.axis || m.axis || 'x';
      const baseCenter = s.center ?? m.center ?? 0;
      const halfW = (s.width ?? m.width ?? 4) * 0.5 + swl;
      const ctr = baseCenter + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + (m.phase || 0)) / (m.period || 12));
      const c = axis === 'x' ? lx : lz;
      const dAxis = intervalDist(c, ctr - halfW, ctr + halfW);
      const dPerp = (!ignoreRect && z.rect)
        ? (axis === 'x' ? intervalDist(lz, z.rect[1], z.rect[3]) : intervalDist(lx, z.rect[0], z.rect[2]))
        : 0;
      return Math.hypot(dAxis, dPerp);
    }

    case 'rotor':
    case 'gaze': {
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = Math.max(0, (s.r0 ?? m.r0 ?? 0) - swl);
      const r1 = (s.r1 ?? m.r1 ?? 10) + swl;
      const dx = lx - cx, dz = lz - cz;
      const r = Math.hypot(dx, dz);
      const dRad = intervalDist(r, r0, r1);
      const ang = posMod(Math.atan2(dz, dx) * RAD2DEG, 360);
      const base = z.mechType === 'gaze' ? gazeBaseAngle(m, tw) : rotorBaseAngle(m, tw);
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const swlDeg = swl > 0 ? Math.atan2(swl, Math.max(r, 0.5)) * RAD2DEG : 0;
      const halfW = armW * 0.5 + swlDeg;
      let minAng = 360;
      for (let k = 0; k < arms; k++) {
        const a = (base + k * 360 / arms) % 360;
        let d = Math.abs(ang - a);
        d = Math.min(d, 360 - d);
        if (d < minAng) minAng = d;
      }
      let dAng = Math.max(0, minAng - halfW);
      let dArc = dAng > 0 ? Math.max(r, r0) * Math.sin(Math.min(90, dAng) * DEG2RAD) : 0;
      if (z.mechType === 'gaze' && dAng === 0 && dRad === 0) {
        const lee = pointInPillarLee(lx, lz, cx, cz, m.pillars);
        if (lee.inLee) dArc = Math.max(0.25, lee.margin);
      }
      const dRect = (!ignoreRect && z.rect) ? rectDist2D(lx, lz, z.rect, 0) : 0;
      return Math.max(Math.hypot(dRad, dArc), dRect);
    }

    case 'tide': {
      const e = typeof s.elev === 'function' ? s.elev(lx, lz) : ly;
      if (e == null) return Infinity;
      const lvl = tideLevel(z, tw, ck);
      const dRect = (!ignoreRect && z.rect) ? rectDist2D(lx, lz, z.rect, swl) : 0;
      return Math.max(dRect, Math.max(0, (e - lvl) * 2));
    }

    case 'shutter': {
      const segs = m.segs || [];
      const axis = m.axis || s.axis || 'x';
      const c = axis === 'x' ? lx : lz;
      const period = m.period || 16;
      const open = m.open ?? 7;
      const step = m.step ?? 2.86;
      const phase = m.phase || 0;
      const dPerp = (!ignoreRect && z.rect)
        ? (axis === 'x' ? intervalDist(lz, z.rect[1], z.rect[3]) : intervalDist(lx, z.rect[0], z.rect[2]))
        : 0;
      let best = Infinity;
      for (let k = 0; k < segs.length; k++) {
        const ph = posMod(tw + phase - k * step, period);
        if (ph >= open) {
          const [a, b] = segs[k];
          best = Math.min(best, Math.hypot(intervalDist(c, a - swl, b + swl), dPerp));
        }
      }
      return best;
    }

    case 'front': {
      const rect = z.rect;
      if (!rect) return Infinity;
      const reach = frontReach(z, tw, sw, ck, swl);
      if (reach <= 0) return Infinity;
      const axis = m.axis || s.axis || 'x';
      const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
      let activeRect;
      if (axis === 'x') {
        const lo = dir > 0 ? rect[0] : Math.max(rect[0], rect[2] - reach);
        const hi = dir > 0 ? Math.min(rect[2], rect[0] + reach) : rect[2];
        activeRect = [lo, rect[1], hi, rect[3]];
      } else {
        const lo = dir > 0 ? rect[1] : Math.max(rect[1], rect[3] - reach);
        const hi = dir > 0 ? Math.min(rect[3], rect[1] + reach) : rect[3];
        activeRect = [rect[0], lo, rect[2], hi];
      }
      return rectDist2D(lx, lz, activeRect, 0);
    }

    case 'static':
    default: {
      const st = s.type || (s.points ? 'poly' : s.w != null ? 'box' : s.width != null ? 'band' : s.armW != null ? 'sector' : s.elev ? 'height' : 'box');
      if (st === 'box') {
        const yaw = s.yaw || 0;
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        const px = lx - (s.x ?? 0), pz = lz - (s.z ?? 0);
        const bx = c * px - sn * pz, bz = sn * px + c * pz;
        const dx = Math.max(0, Math.abs(bx) - ((s.w ?? 2) * 0.5 + swl));
        const dz = Math.max(0, Math.abs(bz) - ((s.d ?? 2) * 0.5 + swl));
        return Math.hypot(dx, dz);
      }
      if (st === 'band') {
        const axis = s.axis || 'x';
        const ctr = s.center ?? 0;
        const halfW = (s.width ?? 4) * 0.5 + swl;
        const c = axis === 'x' ? lx : lz;
        const dAxis = intervalDist(c, ctr - halfW, ctr + halfW);
        const dPerp = (!ignoreRect && z.rect)
          ? (axis === 'x' ? intervalDist(lz, z.rect[1] - swl, z.rect[3] + swl) : intervalDist(lx, z.rect[0] - swl, z.rect[2] + swl))
          : 0;
        return Math.hypot(dAxis, dPerp);
      }
      if (st === 'sector' || st === 'wedge') {
        const cx = s.cx ?? 0, cz = s.cz ?? 0;
        const r0 = Math.max(0, (s.r0 ?? 0) - swl), r1 = (s.r1 ?? 10) + swl;
        const dx = lx - cx, dz = lz - cz;
        const r = Math.hypot(dx, dz);
        const dRad = intervalDist(r, r0, r1);
        const ang = posMod(Math.atan2(dz, dx) * RAD2DEG, 360);
        const base = posMod(s.angle ?? s.base ?? 0, 360);
        const arms = s.arms || 1;
        const armW = s.armW ?? 30;
        const swlDeg = swl > 0 ? Math.atan2(swl, Math.max(r, 0.5)) * RAD2DEG : 0;
        let minAng = 360;
        for (let k = 0; k < arms; k++) {
          const a = (base + k * 360 / arms) % 360;
          let d = Math.abs(ang - a);
          d = Math.min(d, 360 - d);
          if (d < minAng) minAng = d;
        }
        const dAng = Math.max(0, minAng - (armW * 0.5 + swlDeg));
        const dArc = dAng > 0 ? Math.max(r, r0) * Math.sin(Math.min(90, dAng) * DEG2RAD) : 0;
        const dRect = (!ignoreRect && z.rect) ? rectDist2D(lx, lz, z.rect, 0) : 0;
        return Math.max(Math.hypot(dRad, dArc), dRect);
      }
      if (st === 'tris') {
        if (s.refresh) s.refresh();
        if (!s.tris || !s.tris.length) return Infinity;
        if (s.index) { const b = s.index.bbox; const dx = Math.max(b[0] - lx, 0, lx - b[2]), dz = Math.max(b[1] - lz, 0, lz - b[3]); if (dx > 6 || dz > 6) return Math.hypot(dx, dz); }
        return trisDist(s.tris, lx, lz);
      }
      if (st === 'poly' && Array.isArray(s.points) && s.points.length >= 3) {
        let best = Infinity;
        for (let i = 0, j = s.points.length - 1; i < s.points.length; j = i++) {
          best = Math.min(best, segDist2D(lx, lz, s.points[j][0], s.points[j][1], s.points[i][0], s.points[i][1]));
        }
        return Math.max(0, best - swl);
      }
      if (st === 'height') {
        const e = typeof s.elev === 'function' ? s.elev(lx, lz) : ly;
        if (e == null) return Infinity;
        const lvl = s.level ?? m.base ?? 0;
        const dRect = (!ignoreRect && z.rect) ? rectDist2D(lx, lz, z.rect, swl) : 0;
        return Math.max(dRect, Math.max(0, (e - lvl) * 2));
      }
      return Infinity;
    }
  }
}

// Build a single flat XZ mesh for sector/wedge arms (1 draw call)
function buildSectorGeo(THREE, r0, r1, arms, armW) {
  const segs = Math.max(4, Math.ceil(armW / 8));
  const half = (armW * 0.5) * DEG2RAD;
  const verts = [];
  for (let k = 0; k < arms; k++) {
    const base = (k / arms) * TWO_PI;
    for (let j = 0; j < segs; j++) {
      const a0 = base - half + (2 * half * j) / segs;
      const a1 = base - half + (2 * half * (j + 1)) / segs;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      if (r0 <= 1e-4) {
        verts.push(0, 0, 0, r1 * c0, 0, r1 * s0, r1 * c1, 0, r1 * s1);
      } else {
        verts.push(
          r0 * c0, 0, r0 * s0, r1 * c0, 0, r1 * s0, r1 * c1, 0, r1 * s1,
          r0 * c0, 0, r0 * s0, r1 * c1, 0, r1 * s1, r0 * c1, 0, r0 * s1,
        );
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}


// Art hook (def.art.zones[id].scatter): dress a zone's box with a grid of leaf-card bushes (kit Bush
// or Bush_Flowers) instead of one stretched hedge model. Dress only: cast false, no collider. Instances
// that share the same scatter node are flushed into ONE InstancedMesh per material (see flushZoneScatter),
// so a 2-material Bush_Flowers hedge is 1 leaf draw + 1 flower draw across all three L1 hedges.
//   scatter: { node, fallback, cell (m), inset, jitter, scale [min, max], upper, tint, tone [r,g,b],
//   flowerKeep { quality: 0..1 }, flowerTone, flowerEmissive, flowerUpper, thin }
// Returns the instance count, or 0 when the node (and fallback) is missing (caller uses the section model).
function scatterNode(K, sc) {
  if (sc && sc.node && K.lib && K.lib.has(sc.node)) return sc.node;
  if (sc && sc.fallback && K.lib && K.lib.has(sc.fallback)) return sc.fallback;
  return null;
}

function prepareScatterParts(K, sc, q, node) {
  const THREE = K.THREE, parts = K.lib._parts(node), out = [];
  for (const part of parts) {
    if (!part.mat || Array.isArray(part.mat)) return [];
    const isFlower = /flower/i.test(part.mat.name || '');
    let geo = floatGeo(THREE, part.geo).applyMatrix4(part.local);
    if (isFlower) geo = pinkAzaleaFlowers(THREE, geo, (sc.flowerKeep && (sc.flowerKeep[q] ?? sc.flowerKeep.all)) ?? 1);
    else { const th = sc.thin && sc.thin[q]; if (th) geo = thinLeafCards(THREE, geo, th[0], th[1]); }
    geo.computeBoundingBox();
    out.push({ geo, mat: part.mat, isFlower, box: geo.boundingBox.clone() });
  }
  let minY = Infinity; for (const p of out) if (p.box.min.y < minY) minY = p.box.min.y;
  for (const p of out) { p.geo.translate(0, -minY, 0); p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); }
  return out;
}

function placeZoneScatter(K, w, z, sc, OX, OZ, wdt, dpt, lx, lz) {
  const node = scatterNode(K, sc);
  if (!node || !K.lib._parts) return 0;
  const THREE = K.THREE, q = K.rawQuality || K.quality || 'high';
  const cell = (sc.cell && (sc.cell[q] ?? sc.cell.all)) ?? (typeof sc.cell === 'number' ? sc.cell : 2.0), inset = sc.inset ?? 0.9, jit = sc.jitter ?? 0.3;
  const [s0, s1] = sc.scale || [0.9, 1.3], [t0, t1] = sc.tint || [0.9, 1.1];
  let seed = 0x9e3779b1; for (let i = 0; i < z.id.length; i++) seed = Math.imul(seed ^ z.id.charCodeAt(i), 0x85ebca6b) >>> 0;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const spanX = Math.max(0, wdt - 2 * inset), spanZ = Math.max(0, dpt - 2 * inset);
  const nx = Math.max(1, Math.round(spanX / cell) + 1), nz = Math.max(1, Math.round(spanZ / cell) + 1);
  const items = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const ux = nx > 1 ? i / (nx - 1) - 0.5 : 0, uz = nz > 1 ? j / (nz - 1) - 0.5 : 0;
    const x = lx + ux * spanX + (rnd() - 0.5) * 2 * jit, zz = lz + uz * spanZ + (rnd() - 0.5) * 2 * jit;
    const s = s0 + rnd() * (s1 - s0);
    items.push({ x, z: zz, s, yaw: rnd() * Math.PI * 2, dy: 0, t: t0 + rnd() * (t1 - t0), flower: true, zone: z.id });
    if (sc.upper && rnd() < sc.upper) items.push({ x: x + (rnd() - 0.5) * 0.7, z: zz + (rnd() - 0.5) * 0.7, s: s * (0.7 + rnd() * 0.15), yaw: rnd() * Math.PI * 2, dy: (sc.upperLift ?? 0.6) * s, t: t0 + rnd() * (t1 - t0), flower: !!sc.flowerUpper, zone: z.id });
  }
  const share = sc.share !== false;
  const key = (share ? node : z.id) + '@' + q;
  const batch = (w._zoneScatter ??= {})[key] ??= { sc, node, q, OX, OZ, prepared: prepareScatterParts(K, sc, q, node), items: [] };
  if (!batch.prepared.length) return 0;
  batch.items.push(...items);
  z.artSkins = items.length; z.artScatter = true;
  return items.length;
}

// Flush shared scatter batches (one InstancedMesh per material). Called after every zone has queued its bushes.
function flushZoneScatter(K, w) {
  const batches = w._zoneScatter; if (!batches) return;
  const THREE = K.THREE, dummy = new THREE.Object3D(), col = new THREE.Color();
  w.zoneScatterFootprints = [];
  for (const batch of Object.values(batches)) {
    const { sc, node, prepared, items, OX, OZ } = batch;
    if (!items.length || !prepared.length) continue;
    const tc = sc.tone || [1, 1, 1], fc = sc.flowerTone || [1, 1, 1];
    // footprints for the sun-driven baseline shade (l1-fingers.js hedgeSunShade): bush radius / top from the leaf part box
    { const lb = (prepared.find(p => !p.isFlower) || prepared[0]).box, rad = 0.5 * Math.max(lb.max.x - lb.min.x, lb.max.z - lb.min.z), top = lb.max.y - lb.min.y;
      (w.zoneScatterFootprints ??= []).push(...items.map(it => ({ zone: it.zone, x: it.x, z: it.z, r: rad * it.s, h: top * it.s + it.dy - 0.1 }))); }
    for (const part of prepared) {
      const list = part.isFlower ? items.filter(it => it.flower) : items;
      if (!list.length) continue;
      let mat = part.mat;
      if (part.isFlower) {
        mat = mat.clone();
        if (sc.flowerEmissive != null) mat.emissive.setHex(sc.flowerEmissive);
        mat.userData.l1HedgeFlower = 1; mat.needsUpdate = true;
      }
      const im = new THREE.InstancedMesh(part.geo, mat, list.length);
      im.castShadow = false; im.receiveShadow = true;
      im.name = 'Art_' + node + '_scatter' + (part.isFlower ? '_flowers' : '');
      const d = K.lib._depthFor && K.lib._depthFor(mat); if (d) im.customDepthMaterial = d;
      const tone = part.isFlower ? fc : tc;
      list.forEach((it, k) => {
        const px = OX + it.x, pz = OZ + it.z, gy = w.terrain ? w.terrain.groundAt(px, pz) : (it.visY || 0);
        dummy.position.set(px, gy - 0.1 + it.dy, pz); dummy.rotation.set(0, it.yaw, 0); dummy.scale.setScalar(it.s); dummy.updateMatrix();
        im.setMatrixAt(k, dummy.matrix); col.setRGB(it.t * tone[0], it.t * tone[1], it.t * tone[2]); im.setColorAt(k, col);
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); im.frustumCulled = true;
      w.group.add(im);
    }
  }
  w._zoneScatter = null;
}

// Art hook (def.art.zones[id]): tile a section model over a zone's box (Hedge_Row on L1 hedges). The umbral
// visual and the shade/wall rules stay as authored; the model is dress only and is skipped when the node is missing.
function placeZoneArt(K, w, z, art, OX, OZ) {
  const zm = art && art.zones && art.zones[z.id];
  if (!zm) return 0;
  const s = z.shape || {};
  const r = z.rect;
  const wdt = s.w ?? (r ? r[2] - r[0] : 0);
  const dpt = s.d ?? (r ? r[3] - r[1] : 0);
  const lx = s.x ?? s.cx ?? (r ? (r[0] + r[2]) * 0.5 : 0);
  const lz = s.z ?? s.cz ?? (r ? (r[1] + r[3]) * 0.5 : 0);
  if (wdt < 0.2 || dpt < 0.2) return 0;
  const alongZ = dpt >= wdt;
  const len = alongZ ? dpt : wdt;
  const thick = alongZ ? wdt : dpt;
  const yaw = alongZ ? 0 : Math.PI / 2;
  const ms = typeof zm === 'string' ? { node: zm } : zm;
  if (ms.scatter) { const sn = placeZoneScatter(K, w, z, ms.scatter, OX, OZ, wdt, dpt, lx, lz); if (sn) return sn; }
  const H = ms.height ?? 2.4;
  const n = ms.section ? Math.max(1, Math.round(len / ms.section)) : 1;
  const pieceLen = len / n;
  // One InstancedMesh per zone node (0 extra draws vs one mesh per section clone).
  const part = !ms.yaw && (ms.fit || 'box') === 'box' ? artBatchPart(K, ms.node, ['low', 'mobile']) : null;
  if (part) {
    const im = new K.THREE.InstancedMesh(artFitGeo(K, part, [thick, H, pieceLen]), part.mat, n);
    im.castShadow = !!ms.cast;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = 'Art_' + ms.node;
    const dummy = new K.THREE.Object3D();
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n - 0.5;
      const px = OX + lx + (alongZ ? 0 : len * u);
      const pz = OZ + lz + (alongZ ? len * u : 0);
      const gy = w.terrain ? w.terrain.groundAt(px, pz) : (z.visY || 0);
      dummy.position.set(px, gy, pz);
      dummy.rotation.set(0, yaw + (ms.yaw || 0), 0);
      dummy.updateMatrix();
      im.setMatrixAt(k, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    w.group.add(im);
    z.artSkins = n;
    return n;
  }
  const pieces = [];
  for (let k = 0; k < n; k++) {
    const mdl = artModel(K, ms, [thick, H, pieceLen]);
    if (!mdl) return 0;
    const u = (k + 0.5) / n - 0.5;
    const px = OX + lx + (alongZ ? 0 : len * u);
    const pz = OZ + lz + (alongZ ? len * u : 0);
    const gy = w.terrain ? w.terrain.groundAt(px, pz) : (z.visY || 0);
    mdl.position.set(px, gy, pz);
    mdl.rotation.y = yaw + (ms.yaw || 0);
    pieces.push(mdl);
  }
  for (const m of pieces) w.group.add(m);
  z.artSkins = pieces.length;
  return pieces.length;
}

export function createZones(K, w, zoneSpecs, origin, ctx, umbralWallBoxes = [], art = null) {
  const { THREE } = K;
  const [OX, OZ] = origin;
  const list = [];
  const byId = new Map();
  let swDep = false;

  for (let i = 0; i < (zoneSpecs || []).length; i++) {
    const z = normalizeZone(zoneSpecs[i], i);
    if (w.terrain && zoneSpecs[i] && zoneSpecs[i].visY == null) {
      const s = z.shape || {};
      const r = z.rect;
      const lx = s.x ?? s.cx ?? (r ? (r[0] + r[2]) * 0.5 : 0);
      const lz = s.z ?? s.cz ?? (r ? (r[1] + r[3]) * 0.5 : 0);
      z.visY = w.terrain.groundAt(OX + lx, OZ + lz);
      z._terrainY = true;
    }
    list.push(z);
    byId.set(z.id, z);
    if (z.mechType === 'front' && ((Array.isArray(z.mech.braziers) && z.mech.braziers.length > 0) || (Array.isArray(z.mech.sw) && z.mech.sw.length > 0) || typeof z.mech.base === 'function')) {
      swDep = true;
    }
  }

  // Shared cheap placeholder materials (dark translucent slabs)
  const wallMat = new THREE.MeshBasicMaterial({
    color: 0x1a082c,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shadeMat = new THREE.MeshBasicMaterial({
    color: 0x16182c,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // per-level fallback plane colours (def.umbralLook.shade / .wall): L1 shade is grey-green, not violet-navy
  const lookC = w.def && w.def.umbralLook;
  if (lookC && lookC.shade != null) shadeMat.color.setHex(lookC.shade);
  if (lookC && lookC.shadeOpacity != null) shadeMat.opacity = lookC.shadeOpacity;
  if (lookC && lookC.wall != null) wallMat.color.setHex(lookC.wall);

  const unitQuadGeo = new THREE.PlaneGeometry(1, 1);
  unitQuadGeo.rotateX(-Math.PI / 2);
  const dummy = new THREE.Object3D();
  // Per-level umbral look (l1-shade-fingers): w.def.umbralLook = { ink, rim, veil, motes } re-skins every band on this
  // level (no purple curtain); other levels keep the shared V7FX look.
  const fxRaw = K.v7fx || null;
  const look = w.def && w.def.umbralLook;
  const fx = (fxRaw && look) ? Object.create(fxRaw, { umbralBand: { value: (rects, o = {}) => fxRaw.umbralBand(rects, { ...o, veil: look.veil ?? o.veil, motes: look.motes ?? o.motes, palette: look }) } }) : fxRaw;
  const staticWallItems = [];
  const umbralVisuals = [];
  const clipWarnings = [];
  const recordVis = (id, cx, cz, bw, bd, yaw, kind) => {
    umbralVisuals.push({ id, x: cx - OX, z: cz - OZ, w: bw, d: bd, yaw: yaw || 0, kind });
  };

  // Build visuals per zone: real V7FX when available, cheap fallback otherwise
  for (const z of list) {
    if (!z.visual) continue;
    if (z.shape && z.shape.type === 'tris') { z.visKind = 'fingers'; continue; }   // drawn by fingers.js from the same triangles
    const mat = z.kind === 'wall' ? wallMat : shadeMat;
    const s = z.shape;
    const m = z.mech;
    const visY = z.visY + (z.kind === 'wall' ? 0.09 : 0.06);

    if (z.mechType === 'cloud' || z.mechType === 'mirror') {
      const src = z.mechType === 'mirror' ? byId.get(m.of) : z;
      const count = Math.max(1, (src && src.mech && src.mech.count) || 1);
      if (z.mechType === 'mirror' && fx) {
        const sm = src ? src.mech : m;
        const r = z.rect || [-20, -20, 20, 20];
        const axis = sm.axis || (src && src.shape && src.shape.axis) || 'x';
        const len = sm.len ?? 8;
        const span = axis === 'x' ? Math.max(2, r[3] - r[1]) : Math.max(2, r[2] - r[0]);
        const bw = axis === 'x' ? len : span;
        const bd = axis === 'x' ? span : len;
        const grp = new THREE.Group();
        const items = [];
        for (let k = 0; k < count; k++) {
          const holder = new THREE.Group();
          const band = fx.umbralBand([[0, 0, bw, bd]], { y: z.visY, h: 0.12, veil: 1.4, motes: true });
          holder.add(band.object);
          const twin = fx.blackTwin({ r: Math.max(2.2, Math.min(len, span) * 0.42), seed: 3 + k * 7 });
          twin.object.position.y = 5.5;
          holder.add(twin.object);
          grp.add(holder);
          items.push({ holder, band, twin });
        }
        w.group.add(grp);
        z.mesh = grp;
        z.fxItems = items;
        z.visKind = 'mirror-fx';
      } else {
        const im = new THREE.InstancedMesh(unitQuadGeo, mat, count);
        im.frustumCulled = false;
        im.renderOrder = 1;
        w.group.add(im);
        z.mesh = im;
        z.visKind = z.mechType;
      }
    } else if (z.mechType === 'shutter') {
      const segs = m.segs || [];
      const count = Math.max(1, segs.length);
      if (fx && z.kind === 'wall' && segs.length) {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = m.axis || s.axis || 'x';
        const grp = new THREE.Group();
        const bands = [];
        const spans = [];
        for (let k = 0; k < segs.length; k++) {
          const [a, b] = segs[k];
          const mid = (a + b) * 0.5;
          const segLen = Math.max(0.5, b - a);
          const cx = axis === 'x' ? OX + mid : OX + (r[0] + r[2]) * 0.5;
          const cz = axis === 'x' ? OZ + (r[1] + r[3]) * 0.5 : OZ + mid;
          const bw = axis === 'x' ? segLen : Math.max(0.5, r[2] - r[0]);
          const bd = axis === 'x' ? Math.max(0.5, r[3] - r[1]) : segLen;
          const band = fx.umbralBand([[cx, cz, bw, bd]], { y: z.visY, h: 0.12, veil: 1.1, motes: false });
          grp.add(band.object);
          bands.push(band);
          if (K.lib && K.lib.has('Louvre_Span')) {
            const sp = K.lib.clone('Louvre_Span');
            sp.position.set(cx, z.visY + 4.0, cz);
            if (axis === 'x') {
              sp.rotation.y = Math.PI / 2;
              sp.scale.set(Math.max(0.5, bd / 4.32), 1, Math.max(0.5, segLen / 4.4));
            } else {
              sp.scale.set(Math.max(0.5, bw / 4.32), 1, Math.max(0.5, segLen / 4.4));
            }
            grp.add(sp);
            spans.push(sp);
          }
        }
        w.group.add(grp);
        z.mesh = grp;
        z.fxBands = bands;
        z.fxLouvre = spans.length === segs.length
          ? fx.louvreRow({ mech: m, spans, bands, leakDrop: 4.0 })
          : null;
        z.visKind = 'shutter-fx';
      } else {
        const im = new THREE.InstancedMesh(unitQuadGeo, mat, count);
        im.frustumCulled = false;
        im.renderOrder = 1;
        w.group.add(im);
        z.mesh = im;
        z.visKind = 'shutter';
      }
    } else if (z.mechType === 'front') {
      if (fx && z.kind === 'wall' && z.rect) {
        const r = z.rect;
        const axis = m.axis || s.axis || 'x';
        const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
        const width = axis === 'x' ? Math.max(2, r[3] - r[1]) : Math.max(2, r[2] - r[0]);
        const depth = axis === 'x' ? Math.max(4, r[2] - r[0]) : Math.max(4, r[3] - r[1]);
        const fFx = fx.front({ width, depth, lead: Math.min(8, Math.max(3, (m.amp || 4) * 0.9)), y: z.visY });
        if (axis === 'x') fFx.object.rotation.y = dir > 0 ? 0 : Math.PI;
        else fFx.object.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        w.group.add(fFx.object);
        z.mesh = fFx.object;
        z.fxObj = fFx;
        z.visKind = 'front-fx';
      } else {
        const mesh = new THREE.Mesh(unitQuadGeo, mat);
        mesh.position.y = visY;
        mesh.renderOrder = 1;
        w.group.add(mesh);
        z.mesh = mesh;
        z.visKind = 'front';
      }
    } else if (z.mechType === 'sway') {
      if (fx && z.kind === 'wall') {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = s.axis || m.axis || 'x';
        const bw = axis === 'x' ? (s.width ?? m.width ?? 4) : Math.max(0.5, r[2] - r[0]);
        const bd = axis === 'x' ? Math.max(0.5, r[3] - r[1]) : (s.width ?? m.width ?? 4);
        const band = fx.umbralBand([[0, 0, bw, bd]], { y: z.visY, h: 0.12, veil: 1.5, motes: true });
        w.group.add(band.object);
        const lf = fx.leafFall();
        w.group.add(lf.object);
        z.mesh = band.object;
        z.fxObj = band;
        z.fxLeaf = lf;
        z.visKind = 'sway-fx';
      } else {
        const mesh = new THREE.Mesh(unitQuadGeo, mat);
        mesh.position.y = visY;
        mesh.renderOrder = 1;
        w.group.add(mesh);
        z.mesh = mesh;
        z.visKind = 'sway';
      }
    } else if (z.mechType === 'gaze' && fx && z.kind === 'wall') {
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = s.r0 ?? m.r0 ?? 0;
      const r1 = s.r1 ?? m.r1 ?? 10;
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const gFx = fx.gaze({
        mech: { cx, cz, r0, r1, arms, armW, center: m.center ?? 0, amp: m.amp ?? 0, period: m.period || 16, phase: m.phase || 0, pillars: m.pillars || [] },
        origin,
        rect: z.rect || [cx - r1, cz - r1, cx + r1, cz + r1],
        from: z.raw.from ?? m.from,
        lead: (typeof z.telegraph === 'object' && z.telegraph && z.telegraph.lead) || 2.75,
        y: z.visY + 0.04,
      });
      w.group.add(gFx.object);
      z.mesh = gFx.object;
      z.fxObj = gFx;
      z.visKind = 'gaze-fx';
    } else if (z.mechType === 'rotor' && fx && z.kind === 'wall') {
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = s.r0 ?? m.r0 ?? 0;
      const r1 = s.r1 ?? m.r1 ?? 10;
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const per = m.period || 30;
      const sFx = fx.sectorDecal({ r0, r1, arms, width: armW, lead: Math.min(45, 360 * 2.75 / per), dir: -1, y: z.visY + 0.03 });
      sFx.object.position.set(OX + cx, z.visY + 0.03, OZ + cz);
      w.group.add(sFx.object);
      z.mesh = sFx.object;
      z.fxObj = sFx;
      z.visKind = 'rotor-fx';
    } else if (z.mechType === 'rotor' || z.mechType === 'gaze' || s.type === 'sector' || s.type === 'wedge') {
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = s.r0 ?? m.r0 ?? 0;
      const r1 = s.r1 ?? m.r1 ?? 10;
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const geo = buildSectorGeo(THREE, r0, r1, arms, armW);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(OX + cx, visY, OZ + cz);
      mesh.rotation.y = -((s.angle ?? s.base ?? 0) * DEG2RAD);
      mesh.renderOrder = 1;
      w.group.add(mesh);
      z.mesh = mesh;
      z.visKind = 'sector';
      z.baseR1 = r1;
    } else if (z.mechType === 'tide' || s.type === 'height') {
      const r = z.rect || [-10, -10, 10, 10];
      if (fx && z.kind === 'wall') {
        const tFx = fx.tide([Math.max(1, r[2] - r[0]), Math.max(1, r[3] - r[1])], { y: s.level ?? m.base ?? 0 });
        tFx.object.position.set(OX + (r[0] + r[2]) * 0.5, s.level ?? m.base ?? 0, OZ + (r[1] + r[3]) * 0.5);
        w.group.add(tFx.object);
        z.mesh = tFx.object;
        z.fxObj = tFx;
        z.visKind = 'tide-fx';
      } else {
        const mesh = new THREE.Mesh(unitQuadGeo, mat);
        mesh.scale.set(r[2] - r[0], 1, r[3] - r[1]);
        mesh.position.set(OX + (r[0] + r[2]) * 0.5, s.level ?? m.base ?? 0, OZ + (r[1] + r[3]) * 0.5);
        mesh.renderOrder = 1;
        w.group.add(mesh);
        z.mesh = mesh;
        z.visKind = 'tide';
      }
    } else if (s.type === 'poly' && Array.isArray(s.points) && s.points.length >= 3) {
      const sh = new THREE.Shape();
      sh.moveTo(s.points[0][0], -s.points[0][1]);
      for (let i = 1; i < s.points.length; i++) sh.lineTo(s.points[i][0], -s.points[i][1]);
      sh.closePath();
      const geo = new THREE.ShapeGeometry(sh);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(OX, visY, OZ);
      mesh.renderOrder = 1;
      w.group.add(mesh);
      z.mesh = mesh;
      z.visKind = 'poly';
    } else if (s.type === 'band') {
      if (fx && z.kind === 'wall') {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = s.axis || 'x';
        const cx = axis === 'x' ? OX + (s.center ?? 0) : OX + (r[0] + r[2]) * 0.5;
        const cz = axis === 'x' ? OZ + (r[1] + r[3]) * 0.5 : OZ + (s.center ?? 0);
        const bw = axis === 'x' ? (s.width ?? 4) : Math.max(0.5, r[2] - r[0]);
        const bd = axis === 'x' ? Math.max(0.5, r[3] - r[1]) : (s.width ?? 4);
        if (!z.windows && z.visY === 0) {
          staticWallItems.push({ id: z.id, rect: [cx, cz, bw, bd, 0] });
        } else {
          const band = fx.umbralBand([[cx, cz, bw, bd]], { y: z.visY, h: 0.12, veil: 1.5, motes: true });
          w.group.add(band.object);
          z.mesh = band.object;
          z.fxObj = band;
          z.visKind = 'window-band-fx';
          recordVis(z.id, cx, cz, bw, bd, 0, 'window');
        }
      } else {
        const mesh = new THREE.Mesh(unitQuadGeo, mat);
        mesh.position.y = visY;
        mesh.renderOrder = 1;
        w.group.add(mesh);
        z.mesh = mesh;
        z.visKind = 'static-band';
      }
    } else {
      // static box
      if (fx && z.kind === 'wall') {
        const cx = OX + (s.x ?? 0), cz = OZ + (s.z ?? 0);
        const bw = s.w ?? 2, bd = s.d ?? 2, yaw = s.yaw || 0;
        if (!z.windows) {
          if (z._terrainY) staticWallItems.push({ id: z.id, rect: [cx, cz, bw, bd, yaw, z.visY, 0.12] });
          else if (z.visY === 0) staticWallItems.push({ id: z.id, rect: [cx, cz, bw, bd, yaw] });
          else staticWallItems.push({ id: z.id, rect: [cx, cz, bw, bd, yaw, z.visY, 0.12] });
        } else if (z.windows.length === 1 && z.id === 'act3RidgeGate') {
          // act3RidgeGate only: merge into the shared umbralBand (0 extra draw calls). act3LateGate stays
          // on the existing window-band-fx + setOn path (it is a much larger 30x38 m rect).
          // Visibility is the rect's win0..win1, driven by setF(ck.f) from inDayWindows' inclusive rule.
          const [w0, w1] = z.windows[0];
          staticWallItems.push({ id: z.id, rect: [cx, cz, bw, bd, yaw, z.visY, 0.12, w0, w1] });
          z.visKind = 'merged-window-band';
        } else {
          const band = fx.umbralBand([[cx, cz, bw, bd, yaw]], { y: z.visY, h: 0.12, veil: 1.5, motes: true, groundAt: z._terrainY && w.terrain ? (x, zz) => w.terrain.groundAt(x, zz) : null });
          w.group.add(band.object);
          z.mesh = band.object;
          z.fxObj = band;
          z.visKind = 'window-band-fx';
          recordVis(z.id, cx, cz, bw, bd, yaw, 'window');
        }
      } else {
        const mesh = new THREE.Mesh(unitQuadGeo, mat);
        mesh.position.set(OX + (s.x ?? 0), visY, OZ + (s.z ?? 0));
        mesh.rotation.y = s.yaw || 0;
        mesh.scale.set(s.w ?? 2, 1, s.d ?? 2);
        mesh.renderOrder = 1;
        w.group.add(mesh);
        z.mesh = mesh;
        z.visKind = 'static-box';
      }
    }
  }

  // Visual-only: don't paint static umbral slabs/veils through water or gap volumes
  // or down the banks of a later terrain cut (e.g. L1 driftHedgeW, laid out east of
  // the pre-729c9c4 narrow ditch, now crossing the full-lane sluice bed). Gameplay
  // zone volumes are unchanged. After subtracting water/gap footprints, keep only
  // the parts of each rect that still sit near the original plateau.
  const waterAabbs = [];
  for (const b of (w.def && w.def.colBoxes) || []) {
    if (!(b.water || b.gap)) continue;
    const pad = 0.05;
    waterAabbs.push([
      OX + b.x - b.w * 0.5 - pad, OZ + (b.z ?? 0) - b.d * 0.5 - pad,
      OX + b.x + b.w * 0.5 + pad, OZ + (b.z ?? 0) + b.d * 0.5 + pad,
    ]);
  }
  const aabbCut = (ax0, az0, ax1, az1, bx0, bz0, bx1, bz1) => {
    const ix0 = Math.max(ax0, bx0), iz0 = Math.max(az0, bz0);
    const ix1 = Math.min(ax1, bx1), iz1 = Math.min(az1, bz1);
    if (ix1 <= ix0 || iz1 <= iz0) return [[ax0, az0, ax1, az1]];
    const out = [];
    if (az0 < iz0) out.push([ax0, az0, ax1, iz0]);
    if (iz1 < az1) out.push([ax0, iz1, ax1, az1]);
    if (ax0 < ix0) out.push([ax0, iz0, ix0, iz1]);
    if (ix1 < ax1) out.push([ix1, iz0, ax1, iz1]);
    return out;
  };
  const keepPlateauRuns = (x0, z0, x1, z1) => {
    if (!w.terrain) return [[x0, z0, x1, z1]];
    const step = 0.25, drop = 0.25;
    const zs = [];
    for (let z = z0; z < z1 - 1e-6; z += step) zs.push(z);
    zs.push(z1);
    const gyAt = (x, z) => w.terrain.groundAt(x, z);
    let plateau = -Infinity;
    const gys = zs.map(z => {
      let g = Math.max(gyAt(x0, z), gyAt((x0 + x1) * 0.5, z), gyAt(x1, z));
      if (g > plateau) plateau = g;
      return g;
    });
    // include the original corners so a rect already down in a bed doesn't keep itself
    plateau = Math.max(plateau, gyAt(x0, z0), gyAt(x1, z0), gyAt(x0, z1), gyAt(x1, z1));
    const floor = plateau - drop;
    const runs = [];
    let run0 = null;
    for (let i = 0; i < zs.length; i++) {
      if (gys[i] >= floor) {
        if (run0 == null) run0 = (i === 0) ? z0 : (zs[i - 1] + zs[i]) * 0.5;
      } else if (run0 != null) {
        const run1 = (zs[i - 1] + zs[i]) * 0.5;
        if (run1 - run0 >= 0.2) runs.push([x0, run0, x1, run1]);
        run0 = null;
      }
    }
    if (run0 != null && z1 - run0 >= 0.2) runs.push([x0, run0, x1, z1]);
    return runs;
  };
  if ((waterAabbs.length || w.terrain) && staticWallItems.length) {
    const split = [];
    for (const item of staticWallItems) {
      const r = item.rect;
      const [cx, cz, bw, bd, yaw = 0, ...rest] = r;
      if (yaw) { split.push(item); continue; }
      const x0 = cx - bw * 0.5, z0 = cz - bd * 0.5, x1 = cx + bw * 0.5, z1 = cz + bd * 0.5;
      const overlapsWater = waterAabbs.some(wtr => x0 < wtr[2] && x1 > wtr[0] && z0 < wtr[3] && z1 > wtr[1]);
      if (!overlapsWater) { split.push(item); continue; }
      let pieces = [[x0, z0, x1, z1]];
      for (const water of waterAabbs) {
        const next = [];
        for (const p of pieces) next.push(...aabbCut(p[0], p[1], p[2], p[3], water[0], water[1], water[2], water[3]));
        pieces = next;
      }
      const kept = [];
      for (const p of pieces) kept.push(...keepPlateauRuns(p[0], p[1], p[2], p[3]));
      const keptItems = [];
      for (const [kx0, kz0, kx1, kz1] of kept) {
        const ww = kx1 - kx0, dd = kz1 - kz0;
        // Drop skinny leftover slivers: a 1.5 m veil on a pad shallower than 1.5 m
        // reads as a black rectangle hanging over the new ditch (L1 driftHedgeW south lip).
        if (ww < 1.5 || dd < 1.5) continue;
        keptItems.push({ id: item.id, rect: [(kx0 + kx1) * 0.5, (kz0 + kz1) * 0.5, ww, dd, 0, ...rest] });
      }
      const origArea = bw * bd;
      const keptArea = keptItems.reduce((s, it) => s + it.rect[2] * it.rect[3], 0);
      if (keptArea + 0.25 < origArea) {
        const warn = { id: item.id, origArea: +origArea.toFixed(3), keptArea: +keptArea.toFixed(3),
          orig: { x: cx - OX, z: cz - OZ, w: bw, d: bd },
          reason: 'keepPlateauRuns clipped static lethal wall' };
        clipWarnings.push(warn);
        console.warn('[zones] keepPlateauRuns clipped static lethal wall', warn);
      }
      split.push(...keptItems);
    }
    staticWallItems.length = 0;
    staticWallItems.push(...split);
  }

  // Merge all static ground-level umbral wall rects into ONE V7FX umbralBand (3 draw calls total per level)
  let staticWallBand = null;
  const staticWallRects = staticWallItems.map(it => it.rect);
  if (fx && staticWallRects.length) {
    staticWallBand = fx.umbralBand(staticWallRects, { y: 0, h: 0.12, veil: 1.5, motes: true, groundAt: w.terrain ? (x, zz) => w.terrain.groundAt(x, zz) : null });
    w.group.add(staticWallBand.object);
    for (const it of staticWallItems) {
      const r = it.rect;
      recordVis(it.id, r[0], r[1], r[2], r[3], r[4] || 0, 'slab');
    }
    if (staticWallBand.setF) staticWallBand.setF(w.startF ?? 0);
  }

  function clockAt(t, eclipse) {
    const tw = wrapTime(t, ctx);
    const night = tw >= ctx.day;
    return { tw, night, f: night ? null : tw / ctx.day, eclipse: !!eclipse };
  }

  function query(p, t, sw, eclipse = false, swell = 0) {
    const ck = clockAt(t, eclipse);
    const lx = p.x - OX, ly = p.y, lz = p.z - OZ;
    const swl = eclipse ? swell : 0;
    let hit = null;
    let staticWall = false;
    let zoneId = null;

    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      const h = evalZoneHit(z, lx, ly, lz, ck.tw, sw, ck, swl, byId);
      if (!h) continue;
      if (h === 'wall') {
        hit = 'wall';
        if (z.isStatic) staticWall = true;
        if (!zoneId || z.isStatic) zoneId = z.id;
      } else if (!hit) {
        hit = 'shade';
        zoneId = z.id;
      }
    }

    // Umbral static def.walls entries (swell outward during eclipse)
    if (umbralWallBoxes.length) {
      for (let i = 0; i < umbralWallBoxes.length; i++) {
        const b = umbralWallBoxes[i];
        if (ly < b.y0 - 0.2 || ly > b.y1 + 0.5) continue;
        const px = p.x - b.x, pz = p.z - b.z;
        const bx = b.c * px - b.s * pz, bz = b.s * px + b.c * pz;
        if (Math.abs(bx) <= b.hw + swl && Math.abs(bz) <= b.hd + swl) {
          hit = 'wall';
          staticWall = true;
          if (!zoneId) zoneId = b.id || 'umbral_wall';
          break;
        }
      }
    }

    return hit ? { hit, staticWall, zoneId } : null;
  }

  function updateVisuals(t, sw, eclipse = false, swell = 0) {
    const ck = clockAt(t, eclipse);
    const tw = ck.tw;
    if (staticWallBand && staticWallBand.setF) staticWallBand.setF(ck.f);

    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (!z.mesh) continue;
      if (z.windows) {
        const winOn = inDayWindows(ck, z.windows);
        if (z.visKind === 'window-band-fx' && z.fxObj) {
          z.fxObj.setOn(winOn ? 1 : 0);
          continue;
        }
        z.mesh.visible = winOn;
        if (!winOn) continue;
      }
      const s = z.shape;
      const m = z.mech;
      const swl = (eclipse && z.kind === 'wall') ? swell : 0;
      const visY = z.visY + (z.kind === 'wall' ? 0.09 : 0.06);

      if (z.visKind === 'window-band-fx') {
        z.fxObj && z.fxObj.setOn(1);
      } else if (z.visKind === 'sway-fx') {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = s.axis || m.axis || 'x';
        const baseCenter = s.center ?? m.center ?? 0;
        const per = m.period || 12;
        const ph = m.phase || 0;
        const ctr = baseCenter + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + ph) / per);
        const futCtr = baseCenter + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + 2.75 + ph) / per);
        if (axis === 'x') {
          z.mesh.position.set(OX + ctr, 0, OZ + (r[1] + r[3]) * 0.5);
          if (z.fxLeaf) { z.fxLeaf.setTarget(OX + futCtr, OZ + (r[1] + r[3]) * 0.5, Math.max(2.5, (s.width ?? m.width ?? 4) * 0.5), z.visY); z.fxLeaf.setOn(Math.abs(futCtr - ctr) > 0.4 ? 0.75 : 0.25); }
        } else {
          z.mesh.position.set(OX + (r[0] + r[2]) * 0.5, 0, OZ + ctr);
          if (z.fxLeaf) { z.fxLeaf.setTarget(OX + (r[0] + r[2]) * 0.5, OZ + futCtr, Math.max(2.5, (s.width ?? m.width ?? 4) * 0.5), z.visY); z.fxLeaf.setOn(Math.abs(futCtr - ctr) > 0.4 ? 0.75 : 0.25); }
        }
      } else if (z.visKind === 'rotor-fx') {
        z.fxObj.set(-rotorBaseAngle(m, tw) * DEG2RAD);
      } else if (z.visKind === 'gaze-fx') {
        z.fxObj.update(tw);
      } else if (z.visKind === 'tide-fx') {
        if (z.mechType === 'tide') {
          const lvl = tideLevel(z, tw, ck);
          const futLvl = tideLevel(z, tw + 3.0, ck);
          const warn = clamp01((futLvl - lvl) / Math.max(0.25, m.amp || 1));
          z.fxObj.set(lvl + 0.05, warn);
        }
      } else if (z.visKind === 'shutter-fx') {
        if (z.fxLouvre) {
          z.fxLouvre.update(tw, K.sunDir);
        } else if (z.fxBands) {
          const segs = m.segs || [];
          const period = m.period || 16, open = m.open ?? 7, step = m.step ?? 2.86, phase = m.phase || 0;
          for (let k = 0; k < segs.length; k++) {
            const ph = posMod(tw + phase - k * step, period);
            z.fxBands[k].setOn(ph >= open ? 1 : 0);
          }
        }
      } else if (z.visKind === 'front-fx') {
        const r = z.rect;
        const reach = r ? frontReach(z, tw, sw, ck, swl) : 0;
        if (!r || reach <= 0.01) {
          z.mesh.visible = false;
        } else {
          z.mesh.visible = true;
          const axis = m.axis || s.axis || 'x';
          const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
          const span = axis === 'x' ? (r[2] - r[0]) : (r[3] - r[1]);
          const cl = Math.min(span, reach);
          if (axis === 'x') {
            const ex = dir > 0 ? r[0] + cl : r[2] - cl;
            z.mesh.position.set(OX + ex, 0, OZ + (r[1] + r[3]) * 0.5);
          } else {
            const ez = dir > 0 ? r[1] + cl : r[3] - cl;
            z.mesh.position.set(OX + (r[0] + r[2]) * 0.5, 0, OZ + ez);
          }
          const futReach = frontReach(z, tw + 2.75, sw, ck, swl);
          const lean = clamp01((futReach - reach) / Math.max(1, (m.amp || 4) * 0.5));
          const surge = clamp01((reach - (Array.isArray(m.base) ? m.base[0] : (m.base ?? 0))) / Math.max(1, m.amp || 4));
          z.fxObj.set(lean, surge);
        }
      } else if (z.visKind === 'mirror-fx') {
        const src = byId.get(m.of);
        const sm = src ? src.mech : m;
        const r = z.rect || [-20, -20, 20, 20];
        const count = sm.count || 1;
        const hidden = ck.night && !sm.atNight;
        const axis = sm.axis || (src && src.shape && src.shape.axis) || 'x';
        const speed = sm.speed ?? 2.5;
        const period = sm.period || 30;
        const track = period * speed;
        const dir = (sm.dir ?? 1) >= 0 ? 1 : -1;
        const head = (sm.from ?? 0) + dir * posMod((tw + (sm.phase || 0)) * speed, Math.max(1e-6, track));
        const gap = sm.gap || 0;
        const len = sm.len ?? 8;
        const mirrorSameAxis = m.axis === axis;
        const mDir = mirrorSameAxis ? -dir : dir;
        for (let k = 0; k < z.fxItems.length; k++) {
          const it = z.fxItems[k];
          let lo, hi;
          const h = head - dir * k * gap;
          lo = (dir > 0 ? h - len : h);
          hi = (dir > 0 ? h : h + len);
          if (mirrorSameAxis) {
            const nLo = 2 * (m.about ?? 0) - hi;
            const nHi = 2 * (m.about ?? 0) - lo;
            lo = nLo; hi = nHi;
          }
          const rLo = axis === 'x' ? r[0] : r[1];
          const rHi = axis === 'x' ? r[2] : r[3];
          const mid = (lo + hi) * 0.5;
          const vis = !hidden && hi > rLo && lo < rHi;
          it.holder.visible = vis;
          if (vis) {
            if (axis === 'x') {
              it.holder.position.set(OX + mid, 0, OZ + (r[1] + r[3]) * 0.5);
              it.twin.setVel(mDir * speed, 0);
            } else {
              it.holder.position.set(OX + (r[0] + r[2]) * 0.5, 0, OZ + mid);
              it.twin.setVel(0, mDir * speed);
            }
          }
        }
      } else if (z.visKind === 'static-box') {
        z.mesh.scale.set((s.w ?? 2) + swl * 2, 1, (s.d ?? 2) + swl * 2);
      } else if (z.visKind === 'static-band') {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = s.axis || 'x';
        const wSpan = (s.width ?? 4) + swl * 2;
        if (axis === 'x') {
          const dSpan = (r[3] - r[1]) + swl * 2;
          z.mesh.position.set(OX + (s.center ?? 0), visY, OZ + (r[1] + r[3]) * 0.5);
          z.mesh.scale.set(wSpan, 1, Math.max(0.01, dSpan));
        } else {
          const xSpan = (r[2] - r[0]) + swl * 2;
          z.mesh.position.set(OX + (r[0] + r[2]) * 0.5, visY, OZ + (s.center ?? 0));
          z.mesh.scale.set(Math.max(0.01, xSpan), 1, wSpan);
        }
      } else if (z.visKind === 'sway') {
        const r = z.rect || [-10, -10, 10, 10];
        const axis = s.axis || m.axis || 'x';
        const baseCenter = s.center ?? m.center ?? 0;
        const width = (s.width ?? m.width ?? 4) + swl * 2;
        const ctr = baseCenter + (m.amp ?? 0) * Math.sin(TWO_PI * (tw + (m.phase || 0)) / (m.period || 12));
        if (axis === 'x') {
          z.mesh.position.set(OX + ctr, visY, OZ + (r[1] + r[3]) * 0.5);
          z.mesh.scale.set(width, 1, Math.max(0.01, r[3] - r[1]));
        } else {
          z.mesh.position.set(OX + (r[0] + r[2]) * 0.5, visY, OZ + ctr);
          z.mesh.scale.set(Math.max(0.01, r[2] - r[0]), 1, width);
        }
      } else if (z.visKind === 'sector') {
        if (z.mechType === 'rotor') {
          z.mesh.rotation.y = -rotorBaseAngle(m, tw) * DEG2RAD;
        } else if (z.mechType === 'gaze') {
          z.mesh.rotation.y = -gazeBaseAngle(m, tw) * DEG2RAD;
        }
        const sc = z.baseR1 > 0 ? (z.baseR1 + swl) / z.baseR1 : 1;
        z.mesh.scale.set(sc, 1, sc);
      } else if (z.visKind === 'tide') {
        if (z.mechType === 'tide') {
          z.mesh.position.y = tideLevel(z, tw, ck) + 0.05;
        }
      } else if (z.visKind === 'shutter') {
        const segs = m.segs || [];
        const r = z.rect || [-10, -10, 10, 10];
        const axis = m.axis || s.axis || 'x';
        const period = m.period || 16;
        const open = m.open ?? 7;
        const step = m.step ?? 2.86;
        const phase = m.phase || 0;
        for (let k = 0; k < segs.length; k++) {
          const [a, b] = segs[k];
          const ph = posMod(tw + phase - k * step, period);
          if (ph >= open) {
            const lo = a - swl, hi = b + swl;
            if (axis === 'x') {
              dummy.position.set(OX + (lo + hi) * 0.5, visY, OZ + (r[1] + r[3]) * 0.5);
              dummy.scale.set(Math.max(0.01, hi - lo), 1, Math.max(0.01, r[3] - r[1]));
            } else {
              dummy.position.set(OX + (r[0] + r[2]) * 0.5, visY, OZ + (lo + hi) * 0.5);
              dummy.scale.set(Math.max(0.01, r[2] - r[0]), 1, Math.max(0.01, hi - lo));
            }
          } else {
            dummy.position.set(0, -1e4, 0);
            dummy.scale.set(0.001, 1, 0.001);
          }
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          z.mesh.setMatrixAt(k, dummy.matrix);
        }
        z.mesh.instanceMatrix.needsUpdate = true;
      } else if (z.visKind === 'front') {
        const r = z.rect;
        const reach = r ? frontReach(z, tw, sw, ck, swl) : 0;
        if (!r || reach <= 0.01) {
          z.mesh.visible = false;
        } else {
          z.mesh.visible = true;
          const axis = m.axis || s.axis || 'x';
          const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
          const span = axis === 'x' ? (r[2] - r[0]) : (r[3] - r[1]);
          const cl = Math.min(span, reach);
          if (axis === 'x') {
            const cx = dir > 0 ? r[0] + cl * 0.5 : r[2] - cl * 0.5;
            z.mesh.position.set(OX + cx, visY, OZ + (r[1] + r[3]) * 0.5);
            z.mesh.scale.set(cl, 1, Math.max(0.01, r[3] - r[1]));
          } else {
            const cz = dir > 0 ? r[1] + cl * 0.5 : r[3] - cl * 0.5;
            z.mesh.position.set(OX + (r[0] + r[2]) * 0.5, visY, OZ + cz);
            z.mesh.scale.set(Math.max(0.01, r[2] - r[0]), 1, cl);
          }
        }
      } else if (z.visKind === 'cloud' || z.visKind === 'mirror') {
        const src = z.visKind === 'mirror' ? byId.get(m.of) : z;
        const sm = src ? src.mech : m;
        const r = z.rect || [-20, -20, 20, 20];
        const count = sm.count || 1;
        const hidden = ck.night && !sm.atNight;
        const axis = sm.axis || (src && src.shape && src.shape.axis) || 'x';
        const speed = sm.speed ?? 2.5;
        const period = sm.period || 30;
        const track = period * speed;
        const dir = (sm.dir ?? 1) >= 0 ? 1 : -1;
        const head = (sm.from ?? 0) + dir * posMod((tw + (sm.phase || 0)) * speed, Math.max(1e-6, track));
        const gap = sm.gap || 0;
        const len = sm.len ?? 8;
        const mirrorSameAxis = z.visKind === 'mirror' && m.axis === axis;
        for (let k = 0; k < count; k++) {
          let lo, hi;
          const h = head - dir * k * gap;
          lo = (dir > 0 ? h - len : h) - swl;
          hi = (dir > 0 ? h : h + len) + swl;
          if (mirrorSameAxis) {
            const nLo = 2 * (m.about ?? 0) - hi;
            const nHi = 2 * (m.about ?? 0) - lo;
            lo = nLo; hi = nHi;
          }
          const rLo = axis === 'x' ? r[0] : r[1];
          const rHi = axis === 'x' ? r[2] : r[3];
          const cLo = Math.max(rLo, lo), cHi = Math.min(rHi, hi);
          if (hidden || cHi <= cLo) {
            dummy.position.set(0, -1e4, 0);
            dummy.scale.set(0.001, 1, 0.001);
          } else if (axis === 'x') {
            dummy.position.set(OX + (cLo + cHi) * 0.5, visY, OZ + (r[1] + r[3]) * 0.5);
            dummy.scale.set(cHi - cLo, 1, Math.max(0.01, r[3] - r[1]));
          } else {
            dummy.position.set(OX + (r[0] + r[2]) * 0.5, visY, OZ + (cLo + cHi) * 0.5);
            dummy.scale.set(Math.max(0.01, r[2] - r[0]), 1, cHi - cLo);
          }
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          z.mesh.setMatrixAt(k, dummy.matrix);
        }
        z.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  const gazeZones = list.filter(z => z.mechType === 'gaze');
  const roleZones = list.filter(z => !!z.role);

  function wallDistance(p, t, sw, eclipse = false, swell = 0) {
    const ck = clockAt(t, eclipse);
    const lx = p.x - OX, ly = p.y, lz = p.z - OZ;
    const swl = eclipse ? swell : 0;
    let best = Infinity;
    let zoneId = null;

    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (z.kind !== 'wall') continue;
      const d = evalZoneWallDist(z, lx, ly, lz, ck.tw, sw, ck, swl, byId);
      if (d < best) {
        best = d;
        zoneId = z.id;
        if (best === 0) break;
      }
    }

    if (best > 0 && umbralWallBoxes.length) {
      for (let i = 0; i < umbralWallBoxes.length; i++) {
        const b = umbralWallBoxes[i];
        if (ly < b.y0 - 1.5 || ly > b.y1 + 1.5) continue;
        const px = p.x - b.x, pz = p.z - b.z;
        const bx = b.c * px - b.s * pz, bz = b.s * px + b.c * pz;
        const dx = Math.max(0, Math.abs(bx) - (b.hw + swl));
        const dz = Math.max(0, Math.abs(bz) - (b.hd + swl));
        const d = Math.hypot(dx, dz);
        if (d < best) {
          best = d;
          zoneId = b.id || 'umbral_wall';
          if (best === 0) break;
        }
      }
    }

    return { dist: best, inside: best === 0, zoneId };
  }

  function gazeState(p, t, eclipse = false, swell = 0) {
    if (!gazeZones.length) return null;
    const ck = clockAt(t, eclipse);
    const lx = p.x - OX, lz = p.z - OZ;
    const swl = eclipse ? swell : 0;
    let best = null;

    for (let i = 0; i < gazeZones.length; i++) {
      const z = gazeZones[i];
      const s = z.shape, m = z.mech;
      const cx = s.cx ?? m.cx ?? 0;
      const cz = s.cz ?? m.cz ?? 0;
      const r0 = Math.max(0, (s.r0 ?? m.r0 ?? 0) - swl);
      const r1 = (s.r1 ?? m.r1 ?? 10) + swl;
      const dx = lx - cx, dz = lz - cz;
      const r = Math.hypot(dx, dz);
      const rDist = z.rect ? rectDist2D(lx, lz, z.rect, 0) : 0;
      const radEx = intervalDist(r, r0, r1);
      const radFactor = clamp01(1 - Math.max(radEx, rDist) / 6);
      if (radFactor <= 0) continue;

      const ang = posMod(Math.atan2(dz, dx) * RAD2DEG, 360);
      const base = gazeBaseAngle(m, ck.tw);
      const arms = s.arms || m.arms || 1;
      const armW = s.armW ?? m.armW ?? 30;
      const swlDeg = swl > 0 ? Math.atan2(swl, Math.max(r, 0.5)) * RAD2DEG : 0;
      const halfW = armW * 0.5 + swlDeg;
      let minAng = 360;
      for (let k = 0; k < arms; k++) {
        const a = (base + k * 360 / arms) % 360;
        let d = Math.abs(ang - a);
        d = Math.min(d, 360 - d);
        if (d < minAng) minAng = d;
      }
      const angSpan = Math.max(30, armW);
      const angFactor = minAng <= halfW ? 1 : clamp01(1 - (minAng - halfW) / angSpan);
      const near = radFactor * angFactor;
      const lee = pointInPillarLee(lx, lz, cx, cz, m.pillars);
      const pdx = (OX + cx) - p.x, pdz = (OZ + cz) - p.z;
      const plen = Math.hypot(pdx, pdz);
      const pan = plen > 1e-4 ? Math.max(-1, Math.min(1, pdx / plen)) : 0;

      if (!best || near > best.near || (near === best.near && lee.inLee && !best.inLee)) {
        best = { near, inLee: lee.inLee, pan, zoneId: z.id };
      }
    }

    return best || { near: 0, inLee: false, pan: 0, zoneId: null };
  }

  function zoneCenter(z, t, sw, eclipse = false, swell = 0) {
    const ck = clockAt(t, eclipse);
    const s = z.shape, m = z.mech;
    const swl = (eclipse && z.kind === 'wall') ? swell : 0;
    if (z.mechType === 'rotor' || z.mechType === 'gaze' || s.type === 'sector' || s.type === 'wedge') {
      return [OX + (s.cx ?? m.cx ?? 0), z.visY, OZ + (s.cz ?? m.cz ?? 0)];
    }
    if (z.mechType === 'sway') {
      const r = z.rect || [-10, -10, 10, 10];
      const axis = s.axis || m.axis || 'x';
      const ctr = (s.center ?? m.center ?? 0) + (m.amp ?? 0) * Math.sin(TWO_PI * (ck.tw + (m.phase || 0)) / (m.period || 12));
      return axis === 'x'
        ? [OX + ctr, z.visY, OZ + (r[1] + r[3]) * 0.5]
        : [OX + (r[0] + r[2]) * 0.5, z.visY, OZ + ctr];
    }
    if (z.mechType === 'front' && z.rect) {
      const r = z.rect;
      const axis = m.axis || s.axis || 'x';
      const dir = (m.dir ?? 1) >= 0 ? 1 : -1;
      const reach = Math.max(0, frontReach(z, ck.tw, sw, ck, swl));
      return axis === 'x'
        ? [OX + (dir > 0 ? r[0] + reach : r[2] - reach), z.visY, OZ + (r[1] + r[3]) * 0.5]
        : [OX + (r[0] + r[2]) * 0.5, z.visY, OZ + (dir > 0 ? r[1] + reach : r[3] - reach)];
    }
    if (z.rect) {
      return [OX + (z.rect[0] + z.rect[2]) * 0.5, z.visY, OZ + (z.rect[1] + z.rect[3]) * 0.5];
    }
    if (s.x != null || s.z != null) {
      return [OX + (s.x ?? 0), z.visY, OZ + (s.z ?? 0)];
    }
    return [OX, z.visY, OZ];
  }

  function roleAt(p) {
    if (!roleZones.length) return null;
    const lx = p.x - OX, lz = p.z - OZ;
    for (let i = 0; i < roleZones.length; i++) {
      const z = roleZones[i];
      if (z.rect && inRect(lx, lz, z.rect, 0)) return z.role;
    }
    return null;
  }

  if (art && art.zones) {
    for (const z of list) placeZoneArt(K, w, z, art, OX, OZ);
    flushZoneScatter(K, w);
  }

  return {
    list,
    byId,
    umbralVisuals,
    clipWarnings,
    swDep,
    query,
    wallDistance,
    gazeState,
    zoneCenter,
    roleAt,
    hasGaze: gazeZones.length > 0,
    updateVisuals,
    evalZoneHit: (id, p, t, sw, eclipse = false, swell = 0) => {
      const z = byId.get(id);
      if (!z) return null;
      const ck = clockAt(t, eclipse);
      return evalZoneHit(z, p.x - OX, p.y, p.z - OZ, ck.tw, sw, ck, eclipse ? swell : 0, byId);
    },
  };
}
