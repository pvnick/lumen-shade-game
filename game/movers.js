// Lumen v7 engine: deterministic movers, two suns, drifting clouds, maze walls, zones, drain multiplier, start lamp.
// Every mover pose is a pure function of (t = level clock seconds, sw = switch array).
import { createZones, evalZoneHit } from './zones.js';
import { callAudioHook, VALID_TELEGRAPH_KINDS } from './audio-hooks.js';
import { createTriggerSystem } from './triggers.js';
import { moverModelSpec, artModel, artBatchPart, artFitGeo, softCloudMat } from './art-hooks.js';
import { compileOrbit, evalSunOrbitU, conjunctionWindows, sepDeg, dirToBearingEl, bearingElDir, LEGACY_GOOD_ORBIT } from './orbits.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = u => u * u * (3 - 2 * u);

function wrapTime(t, ctx) {
  const cyc = ctx && ctx.cycle > 0 ? ctx.cycle : 0;
  if (!cyc) return t;
  return ((t % cyc) + cyc) % cyc;
}

function resolvePeriod(period, ctx) {
  if (period === 'day') return (ctx && ctx.day) || 120;
  if (period === 'cycle') return (ctx && ctx.cycle) || (((ctx && ctx.day) || 120) + ((ctx && ctx.night) || 30));
  return (typeof period === 'number' && period > 0) ? period : 1;
}

function triggerActive(tr, sw) {
  if (!tr) return true;
  const val = sw && tr.sw != null ? sw[tr.sw] : 0;
  const on = tr.on !== undefined ? tr.on : 1;
  let active = Array.isArray(on) ? on.includes(val) : (val === on);
  if (tr.invert) active = !active;
  return active;
}

function computeU(t, period, phase, mode, ease, tr, sw, applyEase) {
  if (tr && !triggerActive(tr, sw)) {
    const rest = clamp(tr.rest ?? 0, 0, 1);
    return applyEase && ease === 'smooth' ? smoothstep(rest) : rest;
  }
  const ph = phase || 0;
  const md = mode || 'loop';
  let u;
  if (md === 'once' || md === 'clamp') {
    u = clamp(t / period + ph, 0, 1);
  } else if (md === 'pingpong') {
    const c = (((t / period + ph) % 1) + 1) % 1;
    u = c <= 0.5 ? c * 2 : (1 - c) * 2;
  } else {
    u = (((t / period + ph) % 1) + 1) % 1;
  }
  return applyEase && ease === 'smooth' ? smoothstep(u) : u;
}

function evalPath(m, tw, sw, ctx) {
  const pts0 = m.points && m.points.length ? m.points : [[0, 0, 0]];
  const pts = (m.closed && pts0.length > 1) ? [...pts0, pts0[0]] : pts0;
  const P = resolvePeriod(m.period, ctx);
  const tr = m.trigger;
  const active = triggerActive(tr, sw);
  const md = m.mode || 'loop';
  let backward = false;
  if (active && md === 'pingpong') {
    const c = (((tw / P + (m.phase || 0)) % 1) + 1) % 1;
    backward = c > 0.5;
  }
  const u = computeU(tw, P, m.phase, md, m.ease, tr, sw, true);
  if (pts.length === 1) {
    return { p: [pts[0][0], pts[0][1], pts[0][2]], yaw: typeof m.yaw === 'number' ? m.yaw : 0, u };
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const total = cum[cum.length - 1];
  if (total < 1e-8) {
    return { p: [pts[0][0], pts[0][1], pts[0][2]], yaw: typeof m.yaw === 'number' ? m.yaw : 0, u };
  }
  const targetD = u * total;
  let seg = pts.length - 2;
  for (let i = 0; i < pts.length - 1; i++) {
    if (targetD <= cum[i + 1] || i === pts.length - 2) { seg = i; break; }
  }
  const segLen = cum[seg + 1] - cum[seg];
  const f = segLen > 1e-8 ? clamp((targetD - cum[seg]) / segLen, 0, 1) : 0;
  const A = pts[seg], B = pts[seg + 1];
  const p = [lerp(A[0], B[0], f), lerp(A[1], B[1], f), lerp(A[2], B[2], f)];
  let yaw = 0;
  if (typeof m.yaw === 'number') {
    yaw = m.yaw;
  } else if (m.faceAlong || m.yaw === 'along') {
    const dx = (B[0] - A[0]) * (backward ? -1 : 1);
    const dz = (B[2] - A[2]) * (backward ? -1 : 1);
    yaw = Math.atan2(dx, dz);
  }
  return { p, yaw, u };
}

function evalOrbit(m, tw, sw, ctx) {
  const P = resolvePeriod(m.period, ctx);
  const u = computeU(tw, P, m.phase, m.mode || 'loop', m.ease, m.trigger, sw, true);
  const dir = m.dir === -1 ? -1 : 1;
  const ang = u * Math.PI * 2 * dir;
  const c = m.center || [0, 0, 0];
  const r = m.radius ?? 1;
  const axis = m.axis || 'y';
  let p, tx = 0, tz = 1;
  if (axis === 'x') {
    p = [c[0], c[1] + Math.cos(ang) * r, c[2] + Math.sin(ang) * r];
    tx = 0; tz = Math.cos(ang) * dir;
  } else if (axis === 'z') {
    p = [c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r, c[2]];
    tx = -Math.sin(ang) * dir; tz = 0;
  } else {
    p = [c[0] + Math.cos(ang) * r, c[1], c[2] + Math.sin(ang) * r];
    tx = -Math.sin(ang) * dir; tz = Math.cos(ang) * dir;
  }
  const yaw = m.faceAlong ? Math.atan2(tx, tz) : (typeof m.yaw === 'number' ? m.yaw : 0);
  return { p, yaw, u };
}

// three-body sky (game/orbits.js, docs/ORBITS.md): a sun body on a tilted orbit / small circle / keyed sky path
function evalSunOrbit(m, tw, sw, ctx) {
  const P = resolvePeriod(m.period, ctx);
  const u = computeU(tw, P, m.phase, m.mode || 'loop', m.ease, m.trigger, sw, true);
  const day = (ctx && ctx.day) || 120;
  return evalSunOrbitU(m, u, tw, { day, cycle: (ctx && ctx.cycle) || day + ((ctx && ctx.night) || 30) });
}

function evalKeys(m, tw, sw, ctx) {
  const keys = m.keys || [];
  if (!keys.length) return { p: [0, 0, 0], yaw: 0, u: 0 };
  const lastAt = keys[keys.length - 1].at ?? 1;
  const P = m.period !== undefined ? resolvePeriod(m.period, ctx) : (lastAt > 0 ? lastAt : 1);
  const isFrac = m.unit ? m.unit === 'f' : (P > 1 && lastAt <= 1);
  const u = computeU(tw, P, m.phase, m.mode || 'loop', 'linear', m.trigger, sw, false);
  const s = isFrac ? u : u * P;

  let k0 = keys[0], k1 = keys[keys.length - 1];
  if (s <= keys[0].at) {
    k0 = k1 = keys[0];
  } else if (s >= keys[keys.length - 1].at) {
    k0 = k1 = keys[keys.length - 1];
  } else {
    for (let i = 0; i < keys.length - 1; i++) {
      if (s >= keys[i].at && s <= keys[i + 1].at) {
        k0 = keys[i]; k1 = keys[i + 1];
        break;
      }
    }
  }
  const span = k1.at - k0.at;
  let a = span > 1e-8 ? clamp((s - k0.at) / span, 0, 1) : 0;
  if (m.ease === 'smooth') a = smoothstep(a);

  const out = { p: [0, 0, 0], yaw: 0, u };
  const chNames = new Set();
  for (const k of keys) for (const nm of Object.keys(k)) if (nm !== 'at') chNames.add(nm);
  for (const ch of chNames) {
    const v0 = k0[ch], v1 = k1[ch];
    if (Array.isArray(v0) && Array.isArray(v1)) {
      const len = Math.min(v0.length, v1.length);
      const arr = new Array(len);
      for (let i = 0; i < len; i++) arr[i] = lerp(v0[i], v1[i], a);
      out[ch] = arr;
    } else if (typeof v0 === 'number' && typeof v1 === 'number') {
      out[ch] = lerp(v0, v1, a);
    } else if (v0 !== undefined) {
      out[ch] = Array.isArray(v0) ? v0.slice() : v0;
    } else if (v1 !== undefined) {
      out[ch] = Array.isArray(v1) ? v1.slice() : v1;
    }
  }
  return out;
}

function evalArc(m, tw, sw, ctx) {
  const day = (ctx && ctx.day) || 120;
  const win = m.window || [0, 1];
  const f0 = win[0], f1 = win[1];
  const az = m.az || [0, 180];
  const maxEl = m.el ?? 55;
  let s, active;
  if (m.trigger && !triggerActive(m.trigger, sw)) {
    s = clamp(m.trigger.rest ?? 0, 0, 1);
    active = true;
  } else {
    const f = tw / day;
    active = tw < day && f >= f0 && f <= f1;
    s = clamp((f - f0) / Math.max(1e-6, f1 - f0), 0, 1);
  }
  const azRad = lerp(az[0], az[1], s) * Math.PI / 180;
  const elRad = active ? (maxEl * Math.sin(Math.PI * s) * Math.PI / 180) : -0.25;
  const cosEl = Math.cos(elRad);
  const dir = [Math.cos(azRad) * cosEl, Math.sin(elRad), -Math.sin(azRad) * cosEl];
  return { p: dir.slice(), dir, yaw: azRad, u: s, i: active ? (m.intensity ?? 1) : 0 };
}

function applySwOffset(out, swOffset, sw) {
  if (!swOffset || !sw) return out;
  const items = Array.isArray(swOffset) ? swOffset : [swOffset];
  let ox = 0, oy = 0, oz = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const per = item.per || [0, 0, 0];
    const idxs = Array.isArray(item.sw) ? item.sw : (item.sw != null ? [item.sw] : []);
    let cnt = 0;
    for (let j = 0; j < idxs.length; j++) {
      if (sw[idxs[j]]) cnt++;
    }
    ox += cnt * (per[0] || 0);
    oy += cnt * (per[1] || 0);
    oz += cnt * (per[2] || 0);
  }
  if (ox || oy || oz) {
    out.p = [out.p[0] + ox, out.p[1] + oy, out.p[2] + oz];
  }
  return out;
}

export function evalMotion(m, t, sw, ctx) {
  if (!m) return { p: [0, 0, 0], yaw: 0, u: 0 };
  const tw = wrapTime(t, ctx);
  let out;
  switch (m.type) {
    case 'path': out = evalPath(m, tw, sw, ctx); break;
    case 'orbit': out = evalOrbit(m, tw, sw, ctx); break;
    case 'keys': out = evalKeys(m, tw, sw, ctx); break;
    case 'arc': out = evalArc(m, tw, sw, ctx); break;
    case 'sunorbit': out = evalSunOrbit(m, tw, sw, ctx); break;
    case 'static':
    default: {
      const p = m.p ? [m.p[0], m.p[1], m.p[2]] : [0, 0, 0];
      out = { p, yaw: m.yaw ?? 0, u: 0 };
      break;
    }
  }
  return m.swOffset ? applySwOffset(out, m.swOffset, sw) : out;
}

// 2D segment vs AABB intersection in box-local coordinates
function segIntersectsBox2D(ax, az, bx, bz, hw, hd) {
  const dx = bx - ax, dz = bz - az;
  let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-8) {
    if (ax < -hw || ax > hw) return false;
  } else {
    let a = (-hw - ax) / dx, b = (hw - ax) / dx;
    if (a > b) { const tmp = a; a = b; b = tmp; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-8) {
    if (az < -hd || az > hd) return false;
  } else {
    let a = (-hd - az) / dz, b = (hd - az) / dz;
    if (a > b) { const tmp = a; a = b; b = tmp; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return t0 <= t1;
}

function segDist2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-8 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export function clearMover(mover, ax, az, bx, bz, pad = 0.4) {
  if (!mover || !mover.pose) return true;
  const mx = mover.pose.p[0], mz = mover.pose.p[2];
  if (mover.footprint === 'box') {
    const c = mover.curC, s = mover.curS;
    const apx = ax - mx, apz = az - mz;
    const bpx = bx - mx, bpz = bz - mz;
    const aLx = c * apx - s * apz, aLz = s * apx + c * apz;
    const bLx = c * bpx - s * bpz, bLz = s * bpx + c * bpz;
    return !segIntersectsBox2D(aLx, aLz, bLx, bLz, mover.hw + pad, mover.hd + pad);
  }
  if (mover.footprint === 'sph') {
    return segDist2D(mx, mz, ax, az, bx, bz) > (mover.r + pad);
  }
  return true;
}

export function nearMover(mover, x, z, r, opts) {
  if (!mover || !mover.pose) return false;
  if (Math.hypot(mover.pose.p[0] - x, mover.pose.p[2] - z) > r) return false;
  if (opts && opts.y !== undefined) {
    const py = mover.pose.p[1];
    if (Array.isArray(opts.y)) {
      if (py < opts.y[0] || py > opts.y[1]) return false;
    } else if (typeof opts.y === 'number') {
      const tol = opts.yTol ?? 1.0;
      if (Math.abs(py - opts.y) > tol) return false;
    }
  }
  return true;
}

// Maze walls helper: oriented colBoxes + merged mesh(es) by castShadow bucket using vertex colors
export function mazeWalls(K, w, spec, origin = [0, 0], art = null) {
  if (!spec) return null;
  const specs = Array.isArray(spec) ? spec : [spec];
  const [OX, OZ] = origin;
  const { THREE } = K;
  const castGeos = [], noCastGeos = [];
  const artWallBatches = new Map();   // node -> { part, cast, list: [{ x, y, z, yaw, sx, sy, sz }] }
  const tmpCol = new THREE.Color();
  const tintGeo = (g, hex) => {
    if (g.userData && g.userData.artAbsolute) return g;   // Art wall model (w.artWallGeo) carries its own vertex colours
    tmpCol.setHex(hex);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = tmpCol.r;
      cols[i * 3 + 1] = tmpCol.g;
      cols[i * 3 + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  };
  for (const sp of specs) {
    const H = sp.height ?? 3.2;
    const thick = sp.thick ?? 0.8;
    const hasExplicitY = sp.y != null;
    const baseY = sp.y ?? 0;
    const occlude = sp.occlude !== false;
    const cast = sp.castShadow ?? occlude;
    const tr = sp.t ?? 0;
    const colHex = sp.color ?? 0xb8aea0;
    const bucket = cast ? castGeos : noCastGeos;
    let segI = 0;
    for (const seg of sp.segments || []) {
      const [x1, z1, x2, z2] = seg;
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const yaw = Math.atan2(dx, dz);
      const cx = OX + (x1 + x2) * 0.5, cz = OZ + (z1 + z2) * 0.5;
      let y0 = baseY, segH = H;
      if (!hasExplicitY && w.terrain) {
        const h1 = w.terrain.groundAt(OX + x1, OZ + z1);
        const hm = w.terrain.groundAt(cx, cz);
        const h2 = w.terrain.groundAt(OX + x2, OZ + z2);
        const minY = Math.min(h1, hm, h2) - 0.5;
        const maxY = Math.max(h1, hm, h2);
        y0 = minY;
        segH = (maxY - minY) + H;
      }
      K.colBox(cx, y0, cz, thick, segH, len, yaw, { occlude, t: tr });
      // Art hook (def.art.walls[id]): skin the segment with a model, tiled every `section` m (or one stretched piece);
      // the collider above is the rule and stays as authored
      const wm = art && art.walls && sp.id ? art.walls[sp.id] : null;
      let skinned = false;
      if (wm) {
        const ms = typeof wm === 'string' ? { node: wm } : wm;
        const n = ms.section ? Math.max(1, Math.round(len / ms.section)) : 1;
        const part = !ms.yaw && (ms.fit || 'box') === 'box' ? artBatchPart(K, ms.node, ['low', 'mobile']) : null;
        if (part) {
          // batched: every piece of every segment using this node -> ONE InstancedMesh per node (1 draw call, not 1 per piece)
          let ab = artWallBatches.get(ms.node);
          if (!ab) artWallBatches.set(ms.node, ab = { part, cast: !!ms.cast, list: [] });
          const d = part.box.getSize(new THREE.Vector3());
          for (let k = 0; k < n; k++) {
            const u = (k + 0.5) / n - 0.5, px = cx + Math.sin(yaw) * len * u, pz = cz + Math.cos(yaw) * len * u;
            const gy = w.terrain && !hasExplicitY ? w.terrain.groundAt(px, pz) : baseY;
            ab.list.push({ x: px, y: gy, z: pz, yaw, sx: thick / d.x, sy: H / d.y, sz: (len / n) / d.z });
          }
          skinned = true;
        } else {
          const pieces = [];
          for (let k = 0; k < n; k++) {
            const mdl = artModel(K, ms, [thick, H, len / n]);
            if (!mdl) break;
            const u = (k + 0.5) / n - 0.5, px = cx + Math.sin(yaw) * len * u, pz = cz + Math.cos(yaw) * len * u;
            const gy = w.terrain && !hasExplicitY ? w.terrain.groundAt(px, pz) : baseY;
            mdl.position.set(px, gy, pz); mdl.rotation.y = yaw;
            pieces.push(mdl);
          }
          if (pieces.length === n) { for (const m of pieces) w.group.add(m); skinned = true; }
        }
      }
      if (sp.umbral) {
        (w._umbralWalls ||= []).push({ id: sp.id || 'umbral_wall', x: cx, z: cz, y0, y1: y0 + segH, hw: thick * 0.5, hd: len * 0.5, c: Math.cos(yaw), s: Math.sin(yaw) });
      }
      if (skinned) { segI++; continue; }
      // Art hook: a modelled wall that stays inside this exact box (collider/occluder above are unchanged)
      const g = (w.artWallGeo && w.artWallGeo({ spec: sp, segIndex: segI++, w: thick, h: segH, d: len, y0, cx, cz, yaw })) || K.boxGeo(thick, segH, len, 2.5);
      if (yaw) g.rotateY(yaw);
      g.translate(cx, y0 + segH * 0.5, cz);
      bucket.push(tintGeo(g, colHex));
    }
    for (const rect of sp.rects || []) {
      const [rx, rz, rw, rd, ryaw = 0] = rect;
      const cx = OX + rx, cz = OZ + rz;
      let y0 = baseY, segH = H;
      if (!hasExplicitY && w.terrain) {
        const hm = w.terrain.groundAt(cx, cz);
        const hMin = Math.min(
          hm,
          w.terrain.groundAt(cx - rw * 0.5, cz - rd * 0.5),
          w.terrain.groundAt(cx + rw * 0.5, cz - rd * 0.5),
          w.terrain.groundAt(cx - rw * 0.5, cz + rd * 0.5),
          w.terrain.groundAt(cx + rw * 0.5, cz + rd * 0.5),
        ) - 0.5;
        y0 = hMin;
        segH = (hm - hMin) + H;
      }
      K.colBox(cx, y0, cz, rw, segH, rd, ryaw, { occlude, t: tr });
      if (sp.umbral) {
        (w._umbralWalls ||= []).push({ id: sp.id || 'umbral_wall', x: cx, z: cz, y0, y1: y0 + segH, hw: rw * 0.5, hd: rd * 0.5, c: Math.cos(ryaw), s: Math.sin(ryaw) });
      }
      const g = (w.artWallGeo && w.artWallGeo({ spec: sp, segIndex: segI++, w: rw, h: segH, d: rd, y0, cx, cz, yaw: ryaw })) || K.boxGeo(rw, segH, rd, 2.5);
      if (ryaw) g.rotateY(ryaw);
      g.translate(cx, y0 + segH * 0.5, cz);
      bucket.push(tintGeo(g, colHex));
    }
  }
  // Art dressing that shares the no-cast walls mesh (hedges, ink-pit reeds, bank stones): cast:false, no collider, 0 extra calls
  if (w.artWallExtra) for (const g of (w.artWallExtra() || [])) noCastGeos.push(g);
  const meshes = [];
  if (artWallBatches.size) {
    // static walls: a model carrying vertex colours + UVs is baked into the walls' own merged mesh (0 extra draw calls;
    // it takes the walls' material, so author wood with collapsed UVs). Anything else gets ONE InstancedMesh per node.
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const [node, ab] of artWallBatches) {
      const b = ab.part.box, c = b.getCenter(new THREE.Vector3());
      const geo = ab.part.geo.clone().translate(-c.x, -b.min.y, -c.z);   // footprint centre on the origin, base at y = 0
      const A = geo.attributes;
      if (A.normal && A.uv && A.color && A.color.itemSize === 3) {
        const into = ab.cast ? castGeos : noCastGeos;
        for (const t of ab.list) {
          P.set(t.x, t.y, t.z); Q.setFromAxisAngle(Y, t.yaw); S.set(t.sx, t.sy, t.sz);
          into.push(geo.clone().applyMatrix4(M.compose(P, Q, S)));
        }
        continue;
      }
      const im = new THREE.InstancedMesh(geo, ab.part.mat, ab.list.length);
      ab.list.forEach((t, i) => { P.set(t.x, t.y, t.z); Q.setFromAxisAngle(Y, t.yaw); S.set(t.sx, t.sy, t.sz); im.setMatrixAt(i, M.compose(P, Q, S)); });
      im.castShadow = ab.cast; im.receiveShadow = true; im.name = 'Art_' + node + '_inst';
      im.computeBoundingSphere();
      w.group.add(im);
      meshes.push(im);
    }
  }
  const makeMat = () => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      map: K.tex.stone,
      normalMap: K.tex.stoneN,
    });
    if (K.v7EvilTint) K.v7EvilTint.patch(m);
    return m;
  };
  let sharedMat = null;
  for (const [geos, cast] of [[castGeos, true], [noCastGeos, false]]) {
    if (!geos.length) continue;
    if (!sharedMat) sharedMat = makeMat();
    const merged = new THREE.Mesh(K.mergeGeos(geos), sharedMat);
    merged.castShadow = cast;
    merged.receiveShadow = true;
    merged.name = cast ? 'MazeWalls_Cast' : 'MazeWalls_NoCast';
    w.group.add(merged);
    meshes.push(merged);
  }
  return meshes.length === 1 ? meshes[0] : meshes;
}

const SAMPLES_HIGH = [[0, 0.55, 0], [0.3, 0.35, 0], [-0.3, 0.35, 0], [0, 0.35, 0.3], [0, 0.35, -0.3], [0, 0.9, 0]];
const SAMPLES_LOW = [[0, 0.55, 0], [0, 0.9, 0]];

function transmitAlong(K, ox, oy, oz, dx, dy, dz) {
  let T = 1;
  if (K.terrain && K.terrain.occlude && K.terrain.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
  const occList = K.occ;
  for (let i = 0; i < occList.length; i++) {
    const o = occList[i];
    const hit = o.type === 'box'
      ? K.rayBox(o, ox, oy, oz, dx, dy, dz) >= 0
      : K.raySph(o, ox, oy, oz, dx, dy, dz);
    if (hit) {
      T *= o.t;
      if (T < 0.01) return 0;
    }
  }
  return T;
}

function buildCloudPuffs(K, tg) {
  const r = tg.r ?? 4;
  const sy = tg.sy ?? 0.35;
  const count = Math.max(1, tg.puffs ?? 5);
  const defs = [{ ox: 0, oy: 0, oz: 0, pr: r * 0.72 }];
  const ring = count - 1;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + 0.35;
    const dist = r * (0.46 + 0.08 * (i % 2));
    const pr = r * (0.48 + 0.1 * ((i + 1) % 2));
    const oy = ((i % 2) ? 0.1 : -0.06) * r * sy;
    defs.push({ ox: Math.cos(a) * dist, oy, oz: Math.sin(a) * dist, pr });
  }
  const { THREE } = K;
  const geos = [];
  for (const d of defs) {
    const g = new THREE.IcosahedronGeometry(d.pr, 1);
    g.scale(1, sy * 1.4, 1);
    g.translate(d.ox, d.oy, d.oz);
    geos.push(g);
  }
  const mat = new THREE.MeshStandardMaterial({
    color: tg.color ?? 0xffffff,
    roughness: 1,
    emissive: 0x9aa8c0,
    emissiveIntensity: 0.3,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(K.mergeGeos(geos), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return { defs, mesh, sy };
}

function dirFromPose(pose, motion) {
  if (pose.dir && pose.dir.length >= 3) {
    const [x, y, z] = pose.dir;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
  const c = (motion && motion.center) || [0, 0, 0];
  const dx = pose.p[0] - c[0], dy = pose.p[1] - c[1], dz = pose.p[2] - c[2];
  const l = Math.hypot(dx, dy, dz) || 1;
  return [dx / l, dy / l, dz / l];
}

export function resolveLevelParam(param, levels, sandboxLevels) {
  if (param == null || param === '') return null;
  if (/^\d+$/.test(param)) {
    const n = parseInt(param, 10);
    return (n >= 0 && n < levels.length) ? n : null;
  }
  const existing = levels.findIndex(d => d && d.id === param);
  if (existing >= 0) return existing;
  if (Array.isArray(sandboxLevels)) {
    const sb = sandboxLevels.find(d => d && d.id === param);
    if (sb) {
      levels.push(sb);
      return levels.length - 1;
    }
  }
  return null;
}

export function attachV7(K, w) {
  const def = w.def;
  if (!def) return null;
  const hasV7 = !!(def.movers || def.suns || def.walls || def.colBoxes || def.startLamp || (def.drainMul != null) || def.clouds || def.zones || def.eclipse || def.braziers || def.rooms || def.orbit || def.moonpetals || def.moonpetalPools || def.triggers || def.terrain);
  if (!hasV7) return null;

  const { THREE, V3 } = K;
  const origin = def.origin || [0, 0];
  const [OX, OZ] = origin;
  const ctx = { day: w.day, night: w.night, cycle: w.day + w.night };

  // 1. Drain multiplier (copy rules so def.rules is never mutated; wall stays unscaled, default 50)
  const drainMul = def.drainMul ?? 1;
  w.rules = {
    ...w.rules,
    shade: w.rules.shade * drainMul,
    night: w.rules.night * drainMul,
    dapple: w.rules.dapple * drainMul,
    wall: w.rules.wall ?? 50,
  };

  // 2. Start lamp (coordinates form OR { lamp: 'Existing Lamp Name' } reference form)
  let startCheck = null;
  function inferStartFace(sx, sz) {
    if (w.nav && Array.isArray(w.nav.nodes) && w.nav.nodes.length > 1) {
      let target = null;
      const stIdx = w.nav.start ?? 0;
      if (Array.isArray(w.nav.edges)) {
        for (const e of w.nav.edges) {
          const other = e.a === stIdx ? e.b : (e.b === stIdx ? e.a : -1);
          if (other >= 0 && w.nav.nodes[other]) { target = w.nav.nodes[other].p; break; }
        }
      }
      if (!target) target = w.nav.nodes[1].p;
      if (target) {
        const dx = target[0] - sx, dz = target[2] - sz;
        if (Math.hypot(dx, dz) > 0.1) return Math.atan2(dx, dz);
      }
    }
    return 0;
  }

  if (def.startLamp) {
    const sl = typeof def.startLamp === 'string' ? { lamp: def.startLamp } : def.startLamp;
    const offset = sl.offset || [0, 1.2];
    let lampEntry = null;
    if (sl.lamp) {
      lampEntry = K.lamps.find(l => l.name === sl.lamp)
        || K.lamps.find(l => l.name && l.name.toLowerCase() === sl.lamp.toLowerCase())
        || null;
      if (!lampEntry) {
        console.warn(`Lumen v7 startCheck: level "${def.id}" startLamp "${sl.lamp}" not found in w.lamps`);
      }
    } else {
      const sy = sl.y != null ? sl.y : (w.terrain ? w.terrain.groundAt(OX + sl.x, OZ + sl.z) : 0);
      K.lamp(OX + sl.x, sy, OZ + sl.z, sl.kind || 'shrine', sl.name || 'Start Lamp');
      lampEntry = K.lamps[K.lamps.length - 1];
    }

    if (lampEntry) {
      lampEntry.respawn = offset;
      w.startLamp = lampEntry;
      const sx = lampEntry.pos.x + offset[0];
      const sz = lampEntry.pos.z + offset[1];
      const sy = w.terrain ? w.terrain.groundAt(sx, sz) : lampEntry.pos.y;
      const face = typeof sl.face === 'number' ? sl.face : inferStartFace(sx, sz);
      if (!def.start || sl.snap) {
        def.start = [sx, sy, sz, face];
      }
      const st = def.start;
      const dist = Math.hypot(st[0] - lampEntry.pos.x, (st[1] ?? sy) - lampEntry.pos.y, st[2] - lampEntry.pos.z);
      const ok = dist <= 1.5 + 1e-6;
      const inRing = dist < lampEntry.r;
      let warned = false;
      if (!ok) {
        warned = true;
        console.warn(`Lumen v7 startCheck: level "${def.id}" start is ${dist.toFixed(2)} m from startLamp "${lampEntry.name}" (> 1.5 m)`);
      }
      startCheck = { ok, dist: +dist.toFixed(3), maxDist: 1.5, lamp: lampEntry.name, inRing, warned };
    } else {
      startCheck = { ok: false, dist: Infinity, maxDist: 1.5, lamp: null, inRing: false, warned: true };
    }
  }

  // 2b. Collision-only volumes (L1 brook/sluice water, etc.): no mesh, no occluder
  if (def.colBoxes) {
    for (const b of def.colBoxes) {
      K.colBox(OX + b.x, b.y, OZ + b.z, b.w, b.h, b.d, b.yaw || 0, {
        occlude: !!b.occlude, noCam: !!b.noCam, lip: !!b.lip, surface: b.surface,
        water: !!b.water, gap: !!b.gap, id: b.id,
      });
    }
  }

  // 3. Static maze walls
  if (def.walls) {
    mazeWalls(K, w, def.walls, origin, def.art || null);
  }

  // 4. Two suns setup
  // 4a. Orbit (three-body sky): compile def.orbit into the two sun motions; every other sun field stays as authored
  const orbitSpec = compileOrbit(def.orbit);
  const sunsSpec = { ...(def.suns || {}) };
  if (orbitSpec) {
    if (orbitSpec.good) sunsSpec.good = { ...(sunsSpec.good || {}), motion: orbitSpec.good };
    if (orbitSpec.evil) sunsSpec.evil = { ...(sunsSpec.evil || {}), motion: orbitSpec.evil };
  }
  const goodSpec = sunsSpec.good || null;
  const evilSpec = sunsSpec.evil || null;
  // Drain suns default to the inverse look; the old additive disc is opt-out (`look: { kind: 'legacy' }` or `'additive'`).
  // L2–L8 currently opt out (V72_INVERSE_DRAIN_ON_L2_L8 in levels-v7.js) so they still look like v7.1.
  const evilLook = (evilSpec && evilSpec.look) || (orbitSpec && orbitSpec.look && orbitSpec.look.evil ? { kind: orbitSpec.look.evil } : null);
  const lookKind = (evilLook && evilLook.kind)
    || (evilSpec && (evilSpec.effect || 'drain') === 'drain' ? 'inverse' : null);
  const antiLook = lookKind === 'inverse';
  const goodState = {
    color: goodSpec && goodSpec.color !== undefined ? new THREE.Color(goodSpec.color) : null,
    intensity: goodSpec && goodSpec.intensity !== undefined ? goodSpec.intensity : 1,
    motion: goodSpec ? goodSpec.motion || null : null,
    drivenByMover: false,
    dir: new V3(0, 1, 0),
    active: true,
  };
  let evilState = null;
  function ensureEvil(spec) {
    if (evilState) return evilState;
    const sp = spec || {};
    const colorHex = sp.color !== undefined ? sp.color : 0xff3a2a;
    const color = new THREE.Color(colorHex);
    const light = new THREE.DirectionalLight(colorHex, 0);
    const castSh = (sp.shadows ?? true) && K.quality === 'high';
    light.castShadow = castSh;
    if (castSh) {
      light.shadow.mapSize.set(1024, 1024);
      Object.assign(light.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 240 });
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.05;
    }
    w.group.add(light, light.target);

    const discMat = new THREE.SpriteMaterial({
      map: K.glowTex,
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const disc = new THREE.Sprite(discMat);
    disc.scale.setScalar(54);
    disc.frustumCulled = false;
    disc.renderOrder = -1;
    w.group.add(disc);

    const coreMat = new THREE.SpriteMaterial({
      map: K.glowTex,
      color: 0xffb8a8,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const core = new THREE.Sprite(coreMat);
    core.scale.setScalar(20);
    core.frustumCulled = false;
    core.renderOrder = -1;
    w.group.add(core);

    // Red-violet ground tint cue around Foto where evil exposure > threshold (ONE draw call, all presets)
    const MAX_TINT = 196;
    const tintGeo = new THREE.PlaneGeometry(1.92, 1.92);
    tintGeo.rotateX(-Math.PI / 2);
    const tintMat = new THREE.MeshBasicMaterial({
      color: 0xb82460,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const tintMesh = new THREE.InstancedMesh(tintGeo, tintMat, MAX_TINT);
    tintMesh.count = 0;
    tintMesh.visible = false;
    tintMesh.frustumCulled = false;
    tintMesh.renderOrder = 2;
    w.group.add(tintMesh);

    const rawSectors = sp.sector ? (Array.isArray(sp.sector) ? sp.sector : [sp.sector]) : null;
    const sectors = rawSectors
      ? rawSectors.map(sc => ({
          pivot: sc.pivot ? [sc.pivot[0], sc.pivot[1]] : [0, 0],
          halfAngle: sc.halfAngle ?? sc.armW * 0.5 ?? 20,
          rect: sc.rect ? sc.rect.slice() : null,
          r0: sc.r0 ?? 0,
          r1: sc.r1 ?? Infinity,
          pillars: Array.isArray(sc.pillars) ? sc.pillars.map(p => [p[0], p[1], p[2]]) : null,
          from: typeof sc.from === 'number' ? sc.from : null,
        }))
      : null;

    evilState = {
      color,
      intensity: sp.intensity ?? 1,
      effect: sp.effect || 'drain',
      rate: sp.rate ?? w.rules.evil ?? 40,
      threshold: sp.threshold ?? 0.26,
      motion: sp.motion || null,
      window: sp.window || (sp.motion && sp.motion.window) || [0, 1],
      trigger: sp.trigger || null,
      sector: sp.sector || null,
      sectors,
      drivenByMover: false,
      dir: new V3(-1, -0.25, 0).normalize(),
      active: false,
      curIntensity: 0,
      light,
      disc,
      core,
      tintMesh,
      tintMax: MAX_TINT,
      tintAcc: 0,
      tintCount: 0,
    };
    return evilState;
  }
  if (evilSpec) ensureEvil(evilSpec);
  // v7.2.3: the inverse bad sun used to be a NEGATIVE directional light (-1.25, green-heavy). It clamped lit ground to black
  // (18% of the Crestwatch view near-black) and popped over 3 frames at each 20 s window edge. It is now a post-process violet
  // shade (GradeShader uAnti, main.js) that cannot go below the lit colour x violet, eased over ANTI_EASE seconds of game time.
  const ANTI_SHADE = (evilLook && evilLook.antiShade) ?? 1;
  const ANTI_EASE = (evilLook && evilLook.antiEase) ?? 1.5;
  // antiSun: what the sky shader draws for an inverse bad sun. k = strength before the room/event visibility ladder
  // (main.js multiplies by hidden 0 / faint ~0.2 / smudge 0.45 / full 1, LD ORBIT-L1.md).
  const antiSun = { dir: new V3(-1, 0.3, 0).normalize(), k: 0, active: false, parked: false, enabled: antiLook && !!evilState,
    color: new THREE.Color(evilState ? evilState.color : 0xb828ff), rest: (evilLook && evilLook.rest) ?? 0.55, bloom: !!(evilLook && evilLook.bloom),
    shade: 0, shadeTarget: 0 };   // shade: 0..1 violet grade amount (eased), shadeTarget: where it is heading (set in sky())
  if (antiSun.enabled) {
    // no scene light for the inverse sun: the shade is drawn by GradeShader; the existing violet burn tint (0xb82460) still
    // marks exposed cells. The light stays in the graph (ensureEvil) but is hidden, shadowless and at 0 for good.
    evilState.light.visible = false;
    evilState.light.castShadow = false;
  }

  // 5. Movers (including def.clouds shorthand)
  const rawMovers = (def.movers || []).slice();
  if (Array.isArray(def.clouds)) {
    def.clouds.forEach((cl, idx) => {
      rawMovers.push({
        id: cl.id || `cloud_${idx}`,
        motion: cl.motion,
        target: { kind: 'cloud', r: cl.r, sy: cl.sy, t: cl.t, puffs: cl.puffs, color: cl.color },
      });
    });
  }

  const movers = [];
  const byId = new Map();
  const lightMovers = [];
  const drainZoneMovers = [];
  const enabledByMovers = [];
  let triggeredOccludes = false;
  let sharedDrainMat = null;
  const lightMatCache = new Map();
  const cloudBatches = new Map(); // key -> { sy, puffs, color, list: [{ m, r, tg }] }

  for (let i = 0; i < rawMovers.length; i++) {
    const spec = rawMovers[i];
    const id = spec.id || `mover_${i}`;
    const tg = spec.target || { kind: 'mesh' };
    const kind = tg.kind || 'mesh';
    const teleKind = (spec.telegraph && typeof spec.telegraph === 'object') ? spec.telegraph.kind : null;
    const rawAudioKind = spec.audioKind ?? teleKind ?? (VALID_TELEGRAPH_KINDS.has(spec.kind) ? spec.kind : null);
    const audioKind = VALID_TELEGRAPH_KINDS.has(rawAudioKind) ? rawAudioKind : null;
    const rawEnabledBy = tg.enabledBy || spec.enabledBy || null;
    const enabledBy = rawEnabledBy ? {
      exposureAt: Array.isArray(rawEnabledBy.exposureAt) ? rawEnabledBy.exposureAt.slice() : null,
      min: rawEnabledBy.min ?? 0.62,
      trigger: rawEnabledBy.trigger || null,
    } : null;
    const m = {
      id,
      kind,
      audioKind,
      motion: spec.motion || { type: 'static', p: [0, 0, 0] },
      target: tg,
      telegraph: spec.telegraph !== undefined ? spec.telegraph : null,
      enabledBy,
      enabled: true,
      pose: { p: [0, 0, 0], yaw: 0, u: 0 },
      world: [OX, 0, OZ],
      curC: 1,
      curS: 0,
      footprint: null,
      hw: 0,
      hd: 0,
      h: 0,
      r: 0,
      colObj: null,
      occObj: null,
      occList: null,
      puffDefs: null,
      mesh: null,
      pointLight: null,
      lightCfg: null,
      drainCfg: null,
      livePrev: null,
    };

    if (kind === 'wall' || kind === 'platform') {
      const [sw, sh, sd] = tg.size || [2, 3, 1];
      const collide = tg.collide !== false;
      const occlude = kind === 'platform' ? (tg.occlude === true) : (tg.occlude !== false);
      const thin = kind === 'platform' ? (tg.thin !== false) : !!tg.thin;
      m.footprint = 'box';
      m.hw = sw * 0.5;
      m.hd = sd * 0.5;
      m.h = sh;
      if (collide) {
        m.colObj = { x: OX, z: OZ, y0: 0, y1: sh, hw: m.hw, hd: m.hd, c: 1, s: 0, thin, surface: tg.surface || 'stone' };
        w.boxes.push(m.colObj);
      }
      if (occlude) {
        m.occObj = { type: 'box', x: OX, z: OZ, y0: 0, y1: sh, hw: m.hw, hd: m.hd, c: 1, s: 0, t: tg.t ?? 0 };
        w.occ.push(m.occObj);
        if (m.motion.trigger || m.motion.swOffset) triggeredOccludes = true;
      }
      // Art hook (game/art-hooks.js): a named model skins the box (gate, doors, props); collider/occluder unchanged
      const artMdl = artModel(K, moverModelSpec(def, spec), [sw, sh, sd], { base: 'center' });
      if (artMdl) {
        w.group.add(artMdl);
        m.mesh = artMdl;
        m.artModel = artMdl.name;
      } else {
      const mat = new THREE.MeshStandardMaterial({
        color: tg.color ?? (kind === 'platform' ? 0xc4a472 : 0x8e867c),
        roughness: 0.9,
        map: kind === 'platform' ? K.tex.wood : K.tex.stone,
        normalMap: kind === 'platform' ? undefined : K.tex.stoneN,
      });
      const meshObj = new THREE.Mesh(K.boxGeo(sw, sh, sd, 2.5), mat);
      meshObj.castShadow = true;
      meshObj.receiveShadow = true;
      w.group.add(meshObj);
      m.mesh = meshObj;
      }
    } else if (kind === 'cloud') {
      const r = tg.r ?? 4;
      const sy = tg.sy ?? 0.35;
      const puffs = Math.max(1, tg.puffs ?? 5);
      const col = tg.color ?? 0xffffff;
      const defs = [{ ox: 0, oy: 0, oz: 0, pr: r * 0.72 }];
      const ring = puffs - 1;
      for (let i = 0; i < ring; i++) {
        const a = (i / ring) * Math.PI * 2 + 0.35;
        const dist = r * (0.46 + 0.08 * (i % 2));
        const pr = r * (0.48 + 0.1 * ((i + 1) % 2));
        const oy = ((i % 2) ? 0.1 : -0.06) * r * sy;
        defs.push({ ox: Math.cos(a) * dist, oy, oz: Math.sin(a) * dist, pr });
      }
      m.footprint = 'sph';
      m.r = r;
      m.puffDefs = defs;
      m.occList = [];
      const tr = tg.t ?? 0.15;
      for (const d of defs) {
        const o = { type: 'sph', x: OX + d.ox, y: d.oy, z: OZ + d.oz, r: d.pr, sy, t: tr };
        w.occ.push(o);
        m.occList.push(o);
      }
      // Art hook: a named cloud model replaces the procedural puffs (the occluding puff spheres stay the rule)
      const cloudMs = moverModelSpec(def, spec);
      const cloudPart = cloudMs && !cloudMs.yaw && (cloudMs.fit || 'box') === 'box' ? artBatchPart(K, cloudMs.node) : null;
      const cloudMdl = cloudPart ? null : artModel(K, cloudMs, [r * 2, r * sy * 2, r * 2], { base: 'center' });
      if (cloudPart) {
        // batched like the procedural puffs: ONE InstancedMesh per model (+1 shadow pass); casts by default, since the
        // visible cloud shadow is what tells the player where the (unchanged) occluding puffs are
        const key = `art|${cloudMs.node}|${sy}|${cloudMs.cast ?? true}`;
        let cb = cloudBatches.get(key);
        if (!cb) cloudBatches.set(key, cb = { sy, puffs, color: col, list: [], art: { part: cloudPart, node: cloudMs.node, cast: cloudMs.cast ?? true, soft: cloudMs.soft } });
        cb.list.push({ m, r, tg });
        m.artModel = 'Art_' + cloudMs.node;
      } else if (cloudMdl) {
        w.group.add(cloudMdl);
        m.mesh = cloudMdl;
        m.artModel = cloudMdl.name;
      } else {
        const key = `${puffs}|${sy}|${col}`;
        let cb = cloudBatches.get(key);
        if (!cb) cloudBatches.set(key, cb = { sy, puffs, color: col, list: [] });
        cb.list.push({ m, r, tg });
      }
      if (m.motion.trigger || m.motion.swOffset) triggeredOccludes = true;
    } else if (kind === 'occluder') {
      const shape = tg.shape || 'box';
      const tr = tg.t ?? 0;
      if (shape === 'sph') {
        m.footprint = 'sph';
        m.r = tg.r ?? 2;
        m.occObj = { type: 'sph', x: OX, y: 0, z: OZ, r: m.r, sy: tg.sy ?? 1, t: tr };
        w.occ.push(m.occObj);
      } else {
        const [sw, sh, sd] = tg.size || [2, 3, 2];
        m.footprint = 'box';
        m.hw = sw * 0.5;
        m.hd = sd * 0.5;
        m.h = sh;
        m.occObj = { type: 'box', x: OX, z: OZ, y0: 0, y1: sh, hw: m.hw, hd: m.hd, c: 1, s: 0, t: tr };
        w.occ.push(m.occObj);
      }
      if (m.motion.trigger || m.motion.swOffset) triggeredOccludes = true;
    } else if (kind === 'light') {
      const isBox = tg.shape === 'box' || (Array.isArray(tg.size) && tg.r === undefined);
      const value = tg.value ?? 0.75;
      const safe = !!tg.safe;
      const rate = typeof tg.rate === 'number' ? tg.rate : null;
      const openF = typeof tg.openF === 'number' ? tg.openF : null;
      const sunYMax = typeof tg.sunYMax === 'number' ? tg.sunYMax : null;
      if (isBox) {
        const [sw, sh, sd] = tg.size || [4, 1, 4];
        m.footprint = 'box';
        m.hw = sw * 0.5;
        m.hd = sd * 0.5;
        m.h = sh;
      } else {
        m.footprint = 'sph';
        m.r = tg.r ?? 3.0;
      }
      m.lightCfg = { value, safe, rate, openF, sunYMax, yMin: tg.yMin ?? -5 };
      if (tg.visual !== false) {
        const col = tg.color ?? (value >= 0.62 ? 0xffe49a : 0x98d4ff);
        let lmat = lightMatCache.get(col);
        if (!lmat) {
          lmat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
          lightMatCache.set(col, lmat);
        }
        const geo = isBox
          ? new THREE.PlaneGeometry(m.hw * 2, m.hd * 2)
          : new THREE.CircleGeometry(m.r, 18);
        geo.rotateX(-Math.PI / 2);
        const meshObj = new THREE.Mesh(geo, lmat);
        meshObj.renderOrder = 1;
        w.group.add(meshObj);
        m.mesh = meshObj;
      }
      if (tg.pointLight) {
        const maxR = m.footprint === 'sph' ? +(m.r * 1.3).toFixed(4) : Math.max(m.hw, m.hd) * 1.3;
        const lr = typeof tg.lightRange === 'number' ? Math.min(tg.lightRange, maxR) : maxR;
        const pl = new THREE.PointLight(tg.color ?? 0x9fd8ff, 0, lr, 2);
        w.group.add(pl);
        m.pointLight = pl;
        m.lightCfg.intensity = tg.intensity ?? 5;
      }
      lightMovers.push(m);
      if (m.motion.trigger || m.motion.swOffset) triggeredOccludes = true;
    } else if (kind === 'drainZone') {
      const isSph = tg.shape === 'sph' || (tg.r !== undefined && !Array.isArray(tg.size));
      if (isSph) {
        m.footprint = 'sph';
        m.r = tg.r ?? 2;
      } else {
        const [sw, sh, sd] = tg.size || [4, 1.4, 4];
        m.footprint = 'box';
        m.hw = sw * 0.5;
        m.hd = sd * 0.5;
        m.h = sh;
      }
      const isStatic = m.motion.type === 'static' && !m.motion.trigger && !m.motion.swOffset;
      const baseRate = tg.rate ?? (w.rules.wall ?? 50);
      const rate = tg.scaleWithDrainMul ? baseRate * drainMul : baseRate;
      const drag = tg.drag ?? (isStatic ? 0.5 : 1);
      m.drainCfg = { rate, drag, isStatic, yMin: tg.yMin ?? -5, swellable: tg.swell !== false };
      if (tg.visual !== false) {
        if (!sharedDrainMat) {
          sharedDrainMat = new THREE.MeshBasicMaterial({ color: 0x1a082c, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
        }
        const geo = isSph
          ? new THREE.CircleGeometry(m.r, 18)
          : new THREE.PlaneGeometry(m.hw * 2, m.hd * 2);
        geo.rotateX(-Math.PI / 2);
        const meshObj = new THREE.Mesh(geo, sharedDrainMat);
        meshObj.renderOrder = 1;
        w.group.add(meshObj);
        m.mesh = meshObj;
      }
      drainZoneMovers.push(m);
      if (m.motion.trigger || m.motion.swOffset) triggeredOccludes = true;
    } else if (kind === 'sun') {
      const which = tg.sun === 'good' ? 'good' : 'evil';
      if (which === 'good') goodState.drivenByMover = true;
      else { ensureEvil(evilSpec); evilState.drivenByMover = true; }
      if (m.motion.trigger) triggeredOccludes = true;
    } else if (kind === 'mesh') {
      const [sw, sh, sd] = tg.size || [1, 1, 1];
      m.h = sh;
      let geo;
      if (tg.shape === 'sph' || tg.shape === 'sphere') geo = new THREE.SphereGeometry(tg.r ?? sw * 0.5, 12, 10);
      else if (tg.shape === 'cyl') geo = new THREE.CylinderGeometry(tg.r ?? sw * 0.5, tg.r ?? sw * 0.5, sh, 12);
      else geo = K.boxGeo(sw, sh, sd, 2.5);
      const meshObj = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: tg.color ?? 0xd8d0c0, roughness: 0.85 }));
      meshObj.castShadow = tg.cast !== false;
      meshObj.receiveShadow = tg.receive !== false;
      w.group.add(meshObj);
      m.mesh = meshObj;
    }

    if (enabledBy) {
      enabledByMovers.push(m);
      if (enabledBy.trigger) triggeredOccludes = true;
    }

    movers.push(m);
    byId.set(id, m);
  }

  // Finalize cloud visuals: batch >=2 matching clouds into ONE InstancedMesh (1 draw call + 1 shadow pass)
  const _cPos = new THREE.Vector3(), _cQuat = new THREE.Quaternion(), _cScale = new THREE.Vector3(), _cUp = new THREE.Vector3(0, 1, 0), _cMat = new THREE.Matrix4();
  for (const cb of cloudBatches.values()) {
    if (cb.art) {
      const im = new THREE.InstancedMesh(artFitGeo(K, cb.art.part, [2, cb.sy * 2, 2], 'center'), (cb.art.soft === true || (cb.art.soft !== false && cb.art.node === 'Cloud_Puff')) ? softCloudMat(K, cb.art.part.mat) : cb.art.part.mat, cb.list.length);   // soft rim + camera fade: no hard flat slab
      im.castShadow = cb.art.cast;
      im.receiveShadow = false;
      im.frustumCulled = false;
      im.name = 'Clouds_Art_' + cb.art.node;
      im.userData.artNode = cb.art.node;
      w.group.add(im);
      cb.list.forEach(({ m, r }, idx) => {
        m.mesh = new THREE.Object3D();
        m.cloudInst = { im, idx, scale: r };
      });
    } else if (cb.list.length === 1) {
      const { m, tg } = cb.list[0];
      const built = buildCloudPuffs(K, tg);
      w.group.add(built.mesh);
      m.mesh = built.mesh;
    } else {
      const unitBuilt = buildCloudPuffs(K, { r: 1, sy: cb.sy, puffs: cb.puffs, color: cb.color });
      const im = new THREE.InstancedMesh(unitBuilt.mesh.geometry, unitBuilt.mesh.material, cb.list.length);
      im.castShadow = true;
      im.receiveShadow = false;
      im.frustumCulled = false;
      im.name = 'Clouds_Inst';
      w.group.add(im);
      cb.list.forEach(({ m, r }, idx) => {
        m.mesh = new THREE.Object3D(); // lightweight pose proxy (0 draw calls) so tests reading m.mesh.position stay compatible
        m.cloudInst = { im, idx, scale: r };
      });
    }
  }

  // 5b. Exact-volume zones (umbral walls + moving shade shapes)
  const umbralWalls = w._umbralWalls || [];
  const zones = ((def.zones && def.zones.length) || umbralWalls.length)
    ? createZones(K, w, def.zones || [], origin, ctx, umbralWalls, def.art || null)
    : null;
  if (zones && zones.swDep) def.swAffectsLight = true;

  if (triggeredOccludes) def.swAffectsLight = true;

  let curT = w.startF * w.day;
  let curSw = def.swInit ? def.swInit(w) : [];

  // 5c. Eclipse configuration + auto-generated w.events + telegraph hook
  let eclipseDef = def.eclipse;
  if (!eclipseDef && orbitSpec && orbitSpec.eclipse && orbitSpec.good && orbitSpec.evil) {
    const oe = orbitSpec.eclipse;
    const wins = conjunctionWindows(t => ({
      good: dirFromPose(evalMotion(orbitSpec.good, t, [], ctx), orbitSpec.good),
      evil: dirFromPose(evalMotion(orbitSpec.evil, t, [], ctx), orbitSpec.evil),
    }), w.day, oe.sepDeg ?? 8, oe.step ?? 0.25, oe.minDur ?? 1);
    if (wins.length) eclipseDef = { windows: wins, swell: oe.swell ?? 4, dim: oe.dim || 'dapple', lead: oe.lead ?? 2.75 };
  }
  const eclipseSpec = eclipseDef
    ? (Array.isArray(eclipseDef)
        ? { windows: eclipseDef, swell: 4, dim: 'dapple', lead: 2.75 }
        : {
            windows: eclipseDef.windows || [],
            swell: eclipseDef.swell ?? 4,
            dim: eclipseDef.dim || 'dapple',
            lead: eclipseDef.lead ?? 2.75,
          })
    : null;
  const eclipseSwell = eclipseSpec ? eclipseSpec.swell : 0;
  const eclipseCap = eclipseSpec && eclipseSpec.dim === 'shade' ? 0.15 : 0.55;

  function eclipseAt(t = curT) {
    if (!eclipseSpec || !eclipseSpec.windows.length) return false;
    const tw = wrapTime(t, ctx);
    if (tw >= w.day) return false;
    const f = tw / w.day;
    for (let i = 0; i < eclipseSpec.windows.length; i++) {
      const win = eclipseSpec.windows[i];
      if (f >= win[0] && f <= win[1]) return true;
    }
    return false;
  }

  if (eclipseSpec && eclipseSpec.windows.length) {
    const baseEvs = Array.isArray(w.events)
      ? w.events.slice()
      : (Array.isArray(def.events) ? def.events.map(e => ({ ...e })) : []);
    for (const [f0, f1] of eclipseSpec.windows) {
      baseEvs.push({ f: f0, go: false, text: 'Eclipse begins', v7Audio: true });
      baseEvs.push({ f: f1, go: true, text: 'Eclipse ends', v7Audio: true });
    }
    w.events = baseEvs;
  }

  const telegraphListeners = [];
  const eclipseTeleFired = new Set();
  const activeTeleKeys = new Set();
  const audioTeleKeys = new Set();
  const activeTeleLast = new Map();
  const audioTeleLast = new Map();
  let prevV7WarnKeys = new Set();
  const shutterRattled = new Map();
  const swayPrevU = new Map();
  const tidePrevU = new Map();
  const v7Warns = [];
  let teleAcc = 0;
  let teleSimT = 0;
  let teleLastClockT = null;
  let evilCreepActive = false;
  const teleTmpPt = new V3();
  const TELE_FRACS = [0.2, 0.4, 0.6, 0.8, 1.0];

  function unitDirFromFoto(tx, ty, tz) {
    const P = K.P;
    const dx = tx - P.pos.x, dy = ty - P.pos.y, dz = tz - P.pos.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return null;
    return [+(dx / len).toFixed(4), +(dy / len).toFixed(4), +(dz / len).toFixed(4)];
  }

  function emitMoverTelegraph(type, dir, eta, kind) {
    if (kind !== undefined && kind !== null) callAudioHook('onMoverTelegraph', type, dir, eta, kind);
    else callAudioHook('onMoverTelegraph', type, dir, eta);
  }

  function eclipseProgress(t = curT) {
    if (!eclipseSpec || !eclipseSpec.windows.length) return 0;
    const tw = wrapTime(t, ctx);
    const lead = Math.max(eclipseSpec.lead || 2.75, 3.0);
    const tail = 2.0;
    let best = 0;
    for (let i = 0; i < eclipseSpec.windows.length; i++) {
      const [f0, f1] = eclipseSpec.windows[i];
      const t0 = f0 * w.day, t1 = f1 * w.day;
      const dur = Math.max(0.5, t1 - t0);
      const gap = ((t0 - tw) % ctx.cycle + ctx.cycle) % ctx.cycle;
      if (gap > 0 && gap <= lead) {
        best = Math.max(best, 0.65 * (1 - gap / lead));
        continue;
      }
      if (tw >= t0 && tw <= t1 && tw < w.day) {
        const rampIn = Math.min(1.0, dur * 0.2);
        const rampOut = Math.min(1.0, dur * 0.2);
        let v = 1;
        if (tw - t0 < rampIn) v = 0.65 + 0.35 * ((tw - t0) / rampIn);
        else if (t1 - tw < rampOut) v = 0.5 + 0.5 * ((t1 - tw) / rampOut);
        best = Math.max(best, v);
        continue;
      }
      const after = ((tw - t1) % ctx.cycle + ctx.cycle) % ctx.cycle;
      if (after > 0 && after <= tail) {
        best = Math.max(best, 0.5 * (1 - after / tail));
      }
    }
    return clamp(best, 0, 1);
  }

  function crossedFrac(prev, cur, mark) {
    if (prev === cur) return false;
    if (prev < cur) return prev < mark && cur >= mark;
    if ((1 - prev) + cur < 0.35) return prev < mark || cur >= mark;
    return false;
  }

  function defaultZoneAudioKind(z) {
    switch (z.mechType) {
      case 'cloud': return (z.mech && z.mech.count > 1) ? 'train' : 'cloud';
      case 'mirror': return 'blacktwin';
      case 'sway': return 'bough-hiss';
      case 'tide': return 'tide-swell';
      case 'rotor': return 'orrery';
      case 'shutter': return 'louvre';
      case 'front': return 'front';
      default: return undefined;
    }
  }

  function rectDistXZ(px, pz, r) {
    if (!r) return 0;
    const lx = px - OX, lz = pz - OZ;
    const dx = lx < r[0] ? r[0] - lx : (lx > r[2] ? lx - r[2] : 0);
    const dz = lz < r[1] ? r[1] - lz : (lz > r[3] ? lz - r[3] : 0);
    return Math.hypot(dx, dz);
  }

  function onTelegraph(fn) {
    if (typeof fn === 'function') telegraphListeners.push(fn);
    return () => {
      const idx = telegraphListeners.indexOf(fn);
      if (idx >= 0) telegraphListeners.splice(idx, 1);
    };
  }
  function emitTelegraph(ev) {
    for (let i = 0; i < telegraphListeners.length; i++) {
      try { telegraphListeners[i](ev); } catch (e) {}
    }
  }
  function checkEclipseTelegraph(t, dt) {
    if (!eclipseSpec || !eclipseSpec.windows.length) return;
    const tw = wrapTime(t, ctx);
    const lead = eclipseSpec.lead;
    for (let i = 0; i < eclipseSpec.windows.length; i++) {
      const [f0, f1] = eclipseSpec.windows[i];
      const tStart = f0 * w.day;
      const gap = ((tStart - tw) % ctx.cycle + ctx.cycle) % ctx.cycle;
      if (gap > 0 && gap <= lead) {
        if (!eclipseTeleFired.has(i)) {
          eclipseTeleFired.add(i);
          const inSec = +gap.toFixed(2);
          emitTelegraph({ kind: 'eclipse', id: `eclipse_${i}`, inSec, f0, f1, text: 'Eclipse begins' });
          if (dt > 0) emitMoverTelegraph('eclipse', null, inSec);
        }
      } else if (gap > lead + 1) {
        eclipseTeleFired.delete(i);
      }
    }
  }

  function moverCoversPoint(m, pt, t, sw) {
    const pose = evalMotion(m.motion, t, sw, ctx);
    let lx = pose.p[0], lz = pose.p[2];
    const plx = pt.x - OX, plz = pt.z - OZ;
    if (m.kind === 'cloud' && K.sunDir.y > 0.08) {
      const dy = Math.max(0, pose.p[1] - pt.y);
      lx -= (K.sunDir.x / K.sunDir.y) * dy;
      lz -= (K.sunDir.z / K.sunDir.y) * dy;
    }
    if (m.footprint === 'box') {
      const yaw = (m.target.yaw ?? 0) + (pose.yaw ?? 0);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const px = plx - lx, pz = plz - lz;
      const bx = c * px - s * pz, bz = s * px + c * pz;
      return Math.abs(bx) <= m.hw + 0.5 && Math.abs(bz) <= m.hd + 0.5;
    }
    if (m.footprint === 'sph') {
      return Math.hypot(plx - lx, plz - lz) <= m.r + 0.5;
    }
    return false;
  }

  function buildTeleSamples() {
    const P = K.P;
    const pts = [[P.pos.x, P.pos.y, P.pos.z]];
    if (w.nav && Array.isArray(w.nav.nodes)) {
      for (let i = 0; i < w.nav.nodes.length; i++) {
        const np = w.nav.nodes[i].p;
        if (Math.hypot(np[0] - P.pos.x, np[2] - P.pos.z) <= 10.5) {
          pts.push([np[0], np[1], np[2]]);
        }
      }
    }
    for (let ring = 0; ring < 2; ring++) {
      const r = ring === 0 ? 4.5 : 9.0;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        pts.push([P.pos.x + Math.cos(a) * r, P.pos.y, P.pos.z + Math.sin(a) * r]);
      }
    }
    return pts;
  }

  const shutterZones = zones ? zones.list.filter(z => z.mechType === 'shutter') : [];

  function updateShutterTelegraphs(dt, t) {
    if (dt <= 0 || !shutterZones.length) return;
    const tw = wrapTime(t, ctx);
    const P = K.P;
    for (let zi = 0; zi < shutterZones.length; zi++) {
      const z = shutterZones[zi];
      if (z.telegraph === false) continue;
      const near = rectDistXZ(P.pos.x, P.pos.z, z.rect) <= 24;
      const segs = z.mech.segs || [];
      const axis = z.mech.axis || z.shape.axis || 'x';
      const period = z.mech.period || 16;
      const open = z.mech.open ?? 7;
      const step = z.mech.step ?? 2.86;
      const phase = z.mech.phase || 0;
      const r = z.rect || [-10, -10, 10, 10];
      for (let k = 0; k < segs.length; k++) {
        const ph = ((tw + phase - k * step) % period + period) % period;
        const closed = ph >= open;
        const toOpen = closed ? (period - ph) : 0;
        const key = `${z.id}:${k}`;
        if (!closed || toOpen > 1.05) {
          shutterRattled.set(key, false);
        }
        if (closed && toOpen <= 1.0 && !shutterRattled.get(key)) {
          shutterRattled.set(key, true);
          if (near) {
            const [a, b] = segs[k];
            const mid = (a + b) * 0.5;
            const sx = axis === 'x' ? OX + mid : OX + (r[0] + r[2]) * 0.5;
            const sz = axis === 'x' ? OZ + (r[1] + r[3]) * 0.5 : OZ + mid;
            const dir = unitDirFromFoto(sx, z.visY, sz);
            emitMoverTelegraph('wall', dir, 1.0, z.audioKind || 'louvre');
            emitTelegraph({ kind: 'louvre', id: z.id, span: k, inSec: 1.0, text: 'Louvre opening' });
          }
        }
      }
    }
  }

  function updateMovingTelegraphs(dt, t) {
    if (dt <= 0) return;
    const hasDynZones = !!(zones && zones.list.some(z => !z.isStatic && z.telegraph !== false));
    const hasDynMovers = movers.some(m => m.telegraph !== false && m.motion.type !== 'static' && (m.kind === 'wall' || m.kind === 'cloud' || m.kind === 'platform' || m.kind === 'occluder'));
    if (!hasDynZones && !hasDynMovers) return;
    teleSimT += dt;
    teleAcc -= dt;
    if (teleAcc > 0) return;
    teleAcc = 0.22; // ~4.5 Hz

    // Reset per-approach cooldowns on manual clock jumps (not normal cycle wrap)
    if (teleLastClockT !== null) {
      const dClock = Math.abs(t - teleLastClockT);
      const wrapDelta = Math.min(dClock, Math.abs(dClock - ctx.cycle));
      if (wrapDelta > 8) {
        activeTeleKeys.clear();
        audioTeleKeys.clear();
        activeTeleLast.clear();
        audioTeleLast.clear();
        prevV7WarnKeys.clear();
      }
    }
    teleLastClockT = t;

    v7Warns.length = 0;
    const curV7WarnKeys = new Set();
    const seenNow = new Set();
    const audioSeenNow = new Set();
    const pts = buildTeleSamples();
    const eclNow = eclipseAt(t);
    const swlNow = eclNow ? eclipseSwell : 0;
    const tw = wrapTime(t, ctx);
    const P = K.P;

    if (hasDynZones) {
      for (let zi = 0; zi < zones.list.length; zi++) {
        const z = zones.list[zi];
        if (z.isStatic || z.telegraph === false) continue;

        // Shutter / louvre 1.00 s pre-open telegraph runs per-frame in updateShutterTelegraphs
        if (z.mechType === 'shutter' && !z.telegraph) continue;

        // Sway / bough end-of-swing creak at u = 0.25 and 0.75
        if (z.mechType === 'sway') {
          const period = z.mech.period || 12;
          const u = (((tw + (z.mech.phase || 0)) / period) % 1 + 1) % 1;
          const prevU = swayPrevU.get(z.id);
          swayPrevU.set(z.id, u);
          if (prevU !== undefined && rectDistXZ(P.pos.x, P.pos.z, z.rect) <= 20) {
            if (crossedFrac(prevU, u, 0.25) || crossedFrac(prevU, u, 0.75)) {
              const ctr = zones.zoneCenter(z, t, w.sw, eclNow, swlNow);
              emitMoverTelegraph('wall', unitDirFromFoto(ctr[0], ctr[1], ctr[2]), 0, 'bough-creak');
            }
          }
        }

        // Tide ebb as tide crests past peak (u = 0.25)
        if (z.mechType === 'tide') {
          const period = z.mech.period || 20;
          const u = (((tw + (z.mech.phase || 0)) / period) % 1 + 1) % 1;
          const prevU = tidePrevU.get(z.id);
          tidePrevU.set(z.id, u);
          if (prevU !== undefined && rectDistXZ(P.pos.x, P.pos.z, z.rect) <= 24) {
            if (crossedFrac(prevU, u, 0.25)) {
              const ctr = zones.zoneCenter(z, t, w.sw, eclNow, swlNow);
              emitMoverTelegraph('wall', unitDirFromFoto(ctr[0], ctr[1], ctr[2]), 0, 'tide-ebb');
            }
          }
        }

        // Gaze uses continuous setGaze unless explicitly opting into telegraph
        if (z.mechType === 'gaze' && !z.telegraph) continue;

        const lead = (typeof z.telegraph === 'object' && z.telegraph && z.telegraph.lead)
          || (z.mechType === 'tide' ? 3.0 : 2.75);
        const holdWindow = lead + 1.5;
        let anyNow = false;
        const uncovered = [];
        for (let pi = 0; pi < pts.length; pi++) {
          const pp = pts[pi];
          teleTmpPt.set(pp[0], pp[1], pp[2]);
          if (K.nearLamp(teleTmpPt)) continue;
          if (zones.evalZoneHit(z.id, teleTmpPt, t, w.sw, eclNow, swlNow)) {
            anyNow = true;
          } else {
            uncovered.push(pp);
          }
        }
        let hitPt = null, inSec = lead;
        if (uncovered.length) {
          for (let fi = 0; fi < TELE_FRACS.length && !hitPt; fi++) {
            const frac = TELE_FRACS[fi];
            const tF = t + lead * frac;
            const eclF = eclipseAt(tF), swlF = eclF ? eclipseSwell : 0;
            for (let pi = 0; pi < uncovered.length; pi++) {
              const pp = uncovered[pi];
              teleTmpPt.set(pp[0], pp[1], pp[2]);
              if (zones.evalZoneHit(z.id, teleTmpPt, tF, w.sw, eclF, swlF)) {
                hitPt = pp;
                inSec = +(lead * frac).toFixed(2);
                break;
              }
            }
          }
        }
        if (hitPt) {
          if (z.telegraph) {
            seenNow.add(z.id);
            const tKind = z.kind === 'wall' ? 'wall' : 'shade';
            const text = (typeof z.telegraph === 'object' && z.telegraph.text)
              || (tKind === 'wall' ? 'Umbral wall approaching' : 'Moving shade approaching');
            const warnKey = `v7_tele_${z.id}`;
            const lastT = activeTeleLast.get(z.id) ?? -1e9;
            const canFire = !activeTeleKeys.has(z.id) && (teleSimT - lastT >= holdWindow);
            if (canFire) {
              activeTeleKeys.add(z.id);
              activeTeleLast.set(z.id, teleSimT);
              emitTelegraph({ kind: tKind, id: z.id, inSec, text, pos: hitPt.slice() });
            } else {
              activeTeleKeys.add(z.id);
            }
            if ((canFire || prevV7WarnKeys.has(warnKey)) && !curV7WarnKeys.has(warnKey)) {
              curV7WarnKeys.add(warnKey);
              v7Warns.push({ key: warnKey, text });
            }
          }
          if (z.mechType !== 'shutter') {
            audioSeenNow.add(z.id);
            const lastAudioT = audioTeleLast.get(z.id) ?? -1e9;
            if (!audioTeleKeys.has(z.id) && (teleSimT - lastAudioT >= holdWindow)) {
              audioTeleKeys.add(z.id);
              audioTeleLast.set(z.id, teleSimT);
              const type = z.mechType === 'cloud' ? 'cloud' : 'wall';
              const aKind = z.audioKind || defaultZoneAudioKind(z);
              const ctr = zones.zoneCenter(z, t, w.sw, eclNow, swlNow);
              const dir = unitDirFromFoto(hitPt[0], hitPt[1], hitPt[2]) || unitDirFromFoto(ctr[0], ctr[1], ctr[2]);
              emitMoverTelegraph(type, dir, inSec, aKind);
            } else {
              audioTeleKeys.add(z.id);
            }
          }
        } else if (anyNow) {
          // Zone is still covering nearby space: keep existing latches armed until it clears
          if (activeTeleKeys.has(z.id)) seenNow.add(z.id);
          if (audioTeleKeys.has(z.id)) audioSeenNow.add(z.id);
        }
      }
    }

    if (hasDynMovers) {
      for (let mi = 0; mi < movers.length; mi++) {
        const m = movers[mi];
        if (m.telegraph === false || m.motion.type === 'static') continue;

        if (m.kind === 'platform') {
          const lead = (typeof m.telegraph === 'object' && m.telegraph && m.telegraph.lead) || 2.75;
          const pNow = evalMotion(m.motion, t, w.sw, ctx).p;
          const pMid = evalMotion(m.motion, t + lead * 0.5, w.sw, ctx).p;
          const pFut = evalMotion(m.motion, t + lead, w.sw, ctx).p;
          const dNow = Math.hypot((OX + pNow[0]) - P.pos.x, (OZ + pNow[2]) - P.pos.z);
          const dMid = Math.hypot((OX + pMid[0]) - P.pos.x, (OZ + pMid[2]) - P.pos.z);
          const dFut = Math.hypot((OX + pFut[0]) - P.pos.x, (OZ + pFut[2]) - P.pos.z);
          const reachR = Math.max(m.hw, m.hd) + 6.5;
          const horizDock = dNow > reachR * 0.65 && ((dMid <= reachR && dMid < dNow - 1.0) || (dFut <= reachR && dFut < dNow - 1.0));
          const vertRise = dFut <= reachR && pNow[1] < P.pos.y - 1.2 && (pMid[1] >= P.pos.y - 1.2 || pFut[1] >= P.pos.y - 1.2);
          if (horizDock || vertRise) {
            const key = `plat_${m.id}`;
            audioSeenNow.add(key);
            if (!audioTeleKeys.has(key)) {
              audioTeleKeys.add(key);
              const inSec = ((dMid <= reachR && dMid < dNow - 1.0) || (vertRise && pMid[1] >= P.pos.y - 1.2))
                ? +(lead * 0.5).toFixed(2) : +lead.toFixed(2);
              const dir = unitDirFromFoto(OX + pFut[0], pFut[1], OZ + pFut[2]);
              const aKind = m.audioKind === 'bridge' ? 'bridge-appear'
                : m.audioKind === 'hourgate' ? 'hourgate-open'
                : (m.audioKind || undefined);
              emitMoverTelegraph('platform', dir, inSec, aKind);
            }
          }
          if (m.audioKind === 'bridge' || m.audioKind === 'hourgate' || m.audioKind === 'pool') {
            const lLead = m.audioKind === 'bridge' ? 1.5 : m.audioKind === 'hourgate' ? 3.0 : 2.75;
            const pLv = evalMotion(m.motion, t + lLead, w.sw, ctx).p;
            const dLv = Math.hypot((OX + pLv[0]) - P.pos.x, (OZ + pLv[2]) - P.pos.z);
            const leaving = dNow <= reachR && (dLv > reachR + 1.0 || pLv[1] < P.pos.y - 1.5);
            if (leaving) {
              const key = `plat_lv_${m.id}`;
              audioSeenNow.add(key);
              if (!audioTeleKeys.has(key)) {
                audioTeleKeys.add(key);
                const dir = unitDirFromFoto(OX + pNow[0], pNow[1], OZ + pNow[2]);
                const lKind = m.audioKind === 'bridge' ? 'bridge-fade'
                  : m.audioKind === 'hourgate' ? 'hourgate-close' : 'pool-leave';
                emitMoverTelegraph('platform', dir, lLead, lKind);
              }
            }
          }
          continue;
        }

        if (m.kind !== 'wall' && m.kind !== 'cloud' && m.kind !== 'occluder') continue;
        const lead = (typeof m.telegraph === 'object' && m.telegraph && m.telegraph.lead) || 2.75;
        const holdWindow = lead + 1.5;
        let anyNow = false;
        const uncovered = [];
        for (let pi = 0; pi < pts.length; pi++) {
          const pp = pts[pi];
          teleTmpPt.set(pp[0], pp[1], pp[2]);
          if (K.nearLamp(teleTmpPt)) continue;
          if (moverCoversPoint(m, teleTmpPt, t, w.sw)) {
            anyNow = true;
          } else {
            uncovered.push(pp);
          }
        }
        let hitPt = null, inSec = lead;
        if (uncovered.length) {
          for (let fi = 0; fi < TELE_FRACS.length && !hitPt; fi++) {
            const frac = TELE_FRACS[fi];
            const tF = t + lead * frac;
            for (let pi = 0; pi < uncovered.length; pi++) {
              const pp = uncovered[pi];
              teleTmpPt.set(pp[0], pp[1], pp[2]);
              if (moverCoversPoint(m, teleTmpPt, tF, w.sw)) {
                hitPt = pp;
                inSec = +(lead * frac).toFixed(2);
                break;
              }
            }
          }
        }
        if (hitPt) {
          if (m.telegraph) {
            seenNow.add(m.id);
            const tKind = m.kind === 'wall' ? 'wall' : 'shade';
            const text = (typeof m.telegraph === 'object' && m.telegraph.text)
              || (tKind === 'wall' ? 'Moving wall approaching' : 'Moving shade approaching');
            const warnKey = `v7_tele_${m.id}`;
            const lastT = activeTeleLast.get(m.id) ?? -1e9;
            const canFire = !activeTeleKeys.has(m.id) && (teleSimT - lastT >= holdWindow);
            if (canFire) {
              activeTeleKeys.add(m.id);
              activeTeleLast.set(m.id, teleSimT);
              emitTelegraph({ kind: tKind, id: m.id, inSec, text, pos: hitPt.slice() });
            } else {
              activeTeleKeys.add(m.id);
            }
            if ((canFire || prevV7WarnKeys.has(warnKey)) && !curV7WarnKeys.has(warnKey)) {
              curV7WarnKeys.add(warnKey);
              v7Warns.push({ key: warnKey, text });
            }
          }
          audioSeenNow.add(m.id);
          const lastAudioT = audioTeleLast.get(m.id) ?? -1e9;
          if (!audioTeleKeys.has(m.id) && (teleSimT - lastAudioT >= holdWindow)) {
            audioTeleKeys.add(m.id);
            audioTeleLast.set(m.id, teleSimT);
            const type = m.kind === 'cloud' ? 'cloud' : 'wall';
            const aKind = m.audioKind || (m.kind === 'cloud' ? 'cloud' : undefined);
            const dir = unitDirFromFoto(hitPt[0], hitPt[1], hitPt[2]) || unitDirFromFoto(m.world[0], m.world[1], m.world[2]);
            emitMoverTelegraph(type, dir, inSec, aKind);
          } else {
            audioTeleKeys.add(m.id);
          }
        } else if (anyNow) {
          if (activeTeleKeys.has(m.id)) seenNow.add(m.id);
          if (audioTeleKeys.has(m.id)) audioSeenNow.add(m.id);
        }
      }
    }

    prevV7WarnKeys = curV7WarnKeys;
    for (const k of [...activeTeleKeys]) {
      if (!seenNow.has(k)) activeTeleKeys.delete(k);
    }
    for (const k of [...audioTeleKeys]) {
      if (!audioSeenNow.has(k)) audioTeleKeys.delete(k);
    }
  }

  function syncWarns() {
    if (!v7Warns.length && (!w.warns || !w.warns.length)) return;
    const base = Array.isArray(w.warns) ? w.warns.filter(x => !x.key || !x.key.startsWith('v7_tele_')) : [];
    const seenKeys = new Set(base.map(x => x.key).filter(Boolean));
    for (let i = 0; i < v7Warns.length; i++) {
      const vw = v7Warns[i];
      if (vw.key && seenKeys.has(vw.key)) continue;
      if (vw.key) seenKeys.add(vw.key);
      base.push(vw);
    }
    w.warns = base;
  }

  function noteEvilCreep(leadSec) {
    if (!evilCreepActive) {
      evilCreepActive = true;
      const inSec = +(leadSec ?? 2.5).toFixed(2);
      emitTelegraph({ kind: 'evil', id: 'evil_sun', inSec, text: 'Counter-Sun approaching' });
      const dir = evilState
        ? [+evilState.dir.x.toFixed(4), +evilState.dir.y.toFixed(4), +evilState.dir.z.toFixed(4)]
        : null;
      emitMoverTelegraph('evil', dir, inSec);
    }
  }
  function clearEvilCreep() {
    evilCreepActive = false;
  }

  // 5d. Braziers (permanent switch interactables)
  const braziers = [];
  let brazierPedGeo = null, brazierPedMat = null, brazierFlameGeo = null, brazierFlameMat = null, brazierGlowMat = null;
  function syncBraziers(swArr) {
    for (let i = 0; i < braziers.length; i++) {
      const b = braziers[i];
      const lit = !!(swArr && swArr[b.sw]);
      if (b.fx) {
        if (lit && !b.fx.lit) b.fx.light();
      } else {
        b.flame.visible = lit;
        b.glow.visible = lit;
      }
    }
  }
  function brazier(spec) {
    const id = spec.id || `brazier_${braziers.length}`;
    const bx = spec.x ?? 0, bz = spec.z ?? 0;
    const wx = OX + bx, wz = OZ + bz;
    const by = spec.y != null ? spec.y : (w.terrain ? w.terrain.groundAt(wx, wz) : 0);
    const swIdx = spec.sw ?? 0;
    const bName = spec.name || 'Sun Brazier';
    const grp = new THREE.Group();
    grp.position.set(wx, by, wz);
    let flame = null, glow = null, bFx = null;
    if (K.lib && K.lib.has('Sun_Brazier') && K.v7fx) {
      const mdl = K.lib.clone('Sun_Brazier');
      bFx = K.v7fx.brazier(mdl);
      if (w.sw && w.sw[swIdx]) bFx.light();
      grp.add(mdl);
    } else {
      if (!brazierPedGeo) {
        brazierPedGeo = new THREE.CylinderGeometry(0.45, 0.32, 0.9, 8);
        brazierPedMat = new THREE.MeshStandardMaterial({ color: 0x4a423a, roughness: 0.7, metalness: 0.45 });
        brazierFlameGeo = new THREE.ConeGeometry(0.28, 0.72, 7);
        brazierFlameMat = new THREE.MeshBasicMaterial({ color: 0xffb840 });
        brazierGlowMat = new THREE.SpriteMaterial({
          map: K.glowTex, color: 0xffb848, transparent: true, opacity: 0.85,
          depthWrite: false, blending: THREE.AdditiveBlending,
        });
      }
      const ped = new THREE.Mesh(brazierPedGeo, brazierPedMat);
      ped.position.y = 0.45;
      ped.castShadow = true;
      ped.receiveShadow = true;
      grp.add(ped);
      flame = new THREE.Mesh(brazierFlameGeo, brazierFlameMat);
      flame.position.y = 1.15;
      flame.visible = !!(w.sw && w.sw[swIdx]);
      grp.add(flame);
      glow = new THREE.Sprite(brazierGlowMat);
      glow.position.y = 1.25;
      glow.scale.setScalar(2.4);
      glow.visible = flame.visible;
      grp.add(glow);
    }
    w.group.add(grp);

    let justLit = false;
    const inter = {
      id,
      pos: new V3(wx, by, wz),
      r: spec.r ?? 2.4,
      sfx: spec.sfx || 'none',   // the brazier whoomp comes from setBrazierChord; rekindle is the death-respawn cue
      label: () => (w.sw && w.sw[swIdx]) ? `${bName} (lit)` : `light ${bName}`,
      use: () => {
        if (!w.sw) w.sw = [];
        if (!w.sw[swIdx]) {
          w.sw[swIdx] = 1;
          justLit = true;
          syncBraziers(w.sw);
          apply(curT, w.sw);
        } else {
          justLit = false;
        }
      },
      say: () => {
        if (typeof spec.say === 'function') return spec.say(w, justLit);
        if (typeof spec.say === 'string') return spec.say;
        return justLit ? `${bName} flares to life!` : `${bName} is already burning bright.`;
      },
    };
    w.inter.push(inter);
    const rec = { id, sw: swIdx, name: bName, group: grp, flame, glow, fx: bFx, inter };
    braziers.push(rec);
    return rec;
  }
  if (Array.isArray(def.braziers)) {
    for (const bs of def.braziers) brazier(bs);
  }

  // 5d-2. Moonpetal pools (Gloamcap: +12/s safe zone at dusk/night strictly inside r, PointLight distance <= 1.3*r)
  const moonpetals = [];
  function moonpetal(spec) {
    const arr = Array.isArray(spec);
    const id = (!arr && spec.id) || `moonpetal_${moonpetals.length}`;
    const lx = arr ? (spec[0] ?? 0) : (spec.x ?? 0);
    const lz = arr ? (spec[1] ?? 0) : (spec.z ?? 0);
    const wx = OX + lx, wz = OZ + lz;
    const py = (!arr && spec.y != null) ? spec.y : (w.terrain ? w.terrain.groundAt(wx, wz) : 0);
    const r = (arr ? spec[2] : spec.r) ?? 3.0;
    const maxLightRange = +(r * 1.3).toFixed(4);
    const rawRange = !arr && typeof spec.lightRange === 'number' ? spec.lightRange : maxLightRange;
    const lightRange = Math.min(rawRange, maxLightRange);
    const openF = (!arr && typeof spec.openF === 'number') ? spec.openF : 0.93;
    const rate = (!arr && typeof spec.rate === 'number') ? spec.rate : 12;
    const intensity = (!arr && typeof spec.intensity === 'number') ? spec.intensity : 6;

    let pointLight = null;
    if (!arr && spec.light && typeof spec.light === 'object' && spec.light.isLight) {
      pointLight = spec.light;
      pointLight.distance = Math.min(pointLight.distance > 0 ? pointLight.distance : lightRange, maxLightRange);
    } else if (arr || spec.light !== false) {
      pointLight = new THREE.PointLight((!arr && spec.color !== undefined) ? spec.color : 0x9fd8ff, 0, lightRange, 2);
      pointLight.position.set(wx, py + 1.2, wz);
      w.group.add(pointLight);
    }

    let poolFx = null;
    let petalModel = null;
    if (K.v7fx) {
      poolFx = K.v7fx.moonpetalPool({ r, lightRange, y: py + 0.07 });
      poolFx.object.position.set(wx, py + 0.07, wz);
      w.group.add(poolFx.object);
      if (K.lib && K.lib.has('Moonpetal')) {
        petalModel = K.lib.clone('Moonpetal');
        petalModel.position.set(wx, py, wz);
        petalModel.scale.setScalar(2.2);
        w.group.add(petalModel);
        K.v7fx.moonpetal(petalModel, 0);
      }
    }

    const rec = {
      id,
      x: wx,
      z: wz,
      y: py,
      local: [lx, lz],
      r,
      lightRange,
      maxLightRange,
      openF,
      rate,
      intensity,
      pointLight,
      poolFx,
      petalModel,
    };
    moonpetals.push(rec);
    return rec;
  }
  const rawMoonpetals = def.moonpetals || def.moonpetalPools;
  if (Array.isArray(rawMoonpetals)) {
    for (const ms of rawMoonpetals) moonpetal(ms);
  }

  function petalAt(p, t = curT) {
    if (!moonpetals.length) return null;
    const tw = wrapTime(t, ctx);
    for (let i = 0; i < moonpetals.length; i++) {
      const mp = moonpetals[i];
      if (tw < mp.openF * w.day) continue;
      if (Math.hypot(p.x - mp.x, p.z - mp.z) <= mp.r) return mp;
    }
    return null;
  }

  function syncMoonpetals(t) {
    if (!moonpetals.length) return;
    const tw = wrapTime(t, ctx);
    for (let i = 0; i < moonpetals.length; i++) {
      const mp = moonpetals[i];
      const open = tw >= mp.openF * w.day ? 1 : clamp((tw - (mp.openF - 0.04) * w.day) / Math.max(1, 0.04 * w.day), 0, 1);
      if (mp.pointLight) {
        if (mp.pointLight.distance > mp.maxLightRange || mp.pointLight.distance === 0) {
          mp.pointLight.distance = mp.maxLightRange;
        }
        mp.pointLight.intensity = tw >= mp.openF * w.day ? mp.intensity : 0;
      }
      if (mp.poolFx) mp.poolFx.set(open);
      if (mp.petalModel && K.v7fx) K.v7fx.moonpetal(mp.petalModel, open);
    }
  }

  // 5d-2b. Generic triggers, diegetic tutorial prompts, narrative def.events, and scripted evil-sun rise
  const hasTriggers = Array.isArray(def.triggers)
    || (Array.isArray(def.events) && def.events.some(e => e && (e.when || e.fx || e.onTrigger || e.area)));
  const triggers = hasTriggers ? createTriggerSystem(K, w, origin, K.prompts || null) : null;
  const triggerHooks = {
    onEvilRiseTelegraph(lead, text) {
      const inSec = +(lead ?? 2.75).toFixed(2);
      emitTelegraph({ kind: 'evil', id: 'evil_sun_rise', inSec, text: text || 'Counter-Sun rising' });
      const dir = evilState
        ? [+evilState.dir.x.toFixed(4), +evilState.dir.y.toFixed(4), +evilState.dir.z.toFixed(4)]
        : [-1, 0.3, 0];
      emitMoverTelegraph('evil', dir, inSec);
    },
  };

  function evalSunsAt(t, sw) {
    const tw = wrapTime(t, ctx);
    const isDay = tw < w.day;
    const f = isDay ? tw / w.day : 1;

    if (goodState.motion && !goodState.drivenByMover) {
      const pose = evalMotion(goodState.motion, tw, sw, ctx);
      const d = dirFromPose(pose, goodState.motion);
      goodState.dir.set(d[0], d[1], d[2]);
      goodState.active = isDay && (pose.i === undefined || pose.i > 0);
    }

    if (evilState && evilState.motion && !evilState.drivenByMover) {
      const pose = evalMotion(evilState.motion, tw, sw, ctx);
      const d = dirFromPose(pose, evilState.motion);
      evilState.dir.set(d[0], d[1], d[2]);
      const win = evilState.window;
      const trigOk = !evilState.trigger || triggerActive(evilState.trigger, sw);
      const riseTriggered = !!(triggers && triggers.evilRiseState.triggered);
      const inWin = isDay && ((f >= win[0] && f <= win[1]) || (riseTriggered && f <= win[1]));
      evilState.inWin = trigOk && inWin;
      const pi = pose.i !== undefined ? pose.i : 1;
      evilState.active = trigOk && inWin && pi > 0;
      evilState.curIntensity = evilState.active ? evilState.intensity * pi : 0;
      // keepCounterSunHorizon + faint: park low-west (az 180, el 20) and force drain/anti-light OFF even inside the window.
      // Do not zero intensity from the live room/event mode — that is visual-only (and the solver queries
      // future points while Foto / the event latch may still be in Act 1 'faint'). Act 1 already has
      // intensity 0 from window [0.24, 0.96]; windows stay unchanged.
      if (antiLook && triggers && triggers.evilRiseState.keepHorizon) {
        const park = bearingElDir(180, 20);
        evilState.dir.set(park[0], park[1], park[2]);
        evilState.inWin = false;
        evilState.active = false;
        evilState.curIntensity = 0;
      }
    }
  }

  function applyMover(m, t, sw) {
    const pose = evalMotion(m.motion, t, sw, ctx);
    m.pose = pose;
    const lx = pose.p[0], ly = pose.p[1], lz = pose.p[2];
    const wx = OX + lx, wz = OZ + lz;
    const yaw = (m.target.yaw ?? 0) + (pose.yaw ?? 0);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    m.world[0] = wx; m.world[1] = ly; m.world[2] = wz;
    m.curC = c; m.curS = s;

    if (m.colObj) {
      m.colObj.x = wx; m.colObj.z = wz;
      m.colObj.y0 = ly; m.colObj.y1 = ly + m.h;
      m.colObj.c = c; m.colObj.s = s;
    }
    if (m.occObj) {
      if (m.occObj.type === 'sph') {
        m.occObj.x = wx; m.occObj.y = ly; m.occObj.z = wz;
      } else {
        m.occObj.x = wx; m.occObj.z = wz;
        m.occObj.y0 = ly; m.occObj.y1 = ly + m.h;
        m.occObj.c = c; m.occObj.s = s;
      }
    }
    if (m.occList && m.puffDefs) {
      for (let i = 0; i < m.occList.length; i++) {
        const d = m.puffDefs[i], o = m.occList[i];
        o.x = wx + c * d.ox + s * d.oz;
        o.y = ly + d.oy;
        o.z = wz - s * d.ox + c * d.oz;
      }
    }
    if (m.mesh) {
      if (m.kind === 'light') {
        const cfg = m.lightCfg;
        const tw = wrapTime(t, ctx);
        const on = ly > cfg.yMin
          && (pose.i === undefined || pose.i > 0)
          && (cfg.openF == null || tw >= cfg.openF * w.day)
          && (cfg.sunYMax == null || K.sunDir.y <= cfg.sunYMax);
        m.mesh.visible = on;
        m.mesh.position.set(wx, ly + 0.08, wz);
        m.mesh.rotation.y = yaw;
        if (m.pointLight) {
          m.pointLight.position.set(wx, ly + 1.2, wz);
          m.pointLight.intensity = on ? (cfg.intensity ?? 5) : 0;
        }
      } else if (m.kind === 'drainZone') {
        const cfg = m.drainCfg;
        const on = ly > cfg.yMin && (pose.i === undefined || pose.i > 0);
        m.mesh.visible = on;
        m.mesh.position.set(wx, ly + 0.09, wz);
        m.mesh.rotation.y = yaw;
        if (on && cfg.swellable) {
          const swl = eclipseAt(t) ? eclipseSwell : 0;
          if (m.footprint === 'sph') {
            const sc = m.r > 0 ? (m.r + swl) / m.r : 1;
            m.mesh.scale.set(sc, 1, sc);
          } else {
            const sx = m.hw > 0 ? (m.hw + swl) / m.hw : 1;
            const sz = m.hd > 0 ? (m.hd + swl) / m.hd : 1;
            m.mesh.scale.set(sx, 1, sz);
          }
        }
      } else {
        const my = (m.kind === 'wall' || m.kind === 'platform' || (m.kind === 'mesh' && m.target.shape !== 'sph' && m.target.shape !== 'sphere'))
          ? ly + m.h * 0.5
          : ly;
        m.mesh.position.set(wx, my, wz);
        m.mesh.rotation.y = yaw;
        if (m.cloudInst) {
          const ci = m.cloudInst;
          const sc = m.enabled === false ? 0 : ci.scale;
          _cPos.set(wx, my, wz);
          _cQuat.setFromAxisAngle(_cUp, yaw);
          _cScale.set(sc, sc, sc);
          _cMat.compose(_cPos, _cQuat, _cScale);
          ci.im.setMatrixAt(ci.idx, _cMat);
          ci.im.instanceMatrix.needsUpdate = true;
        }
      }
    }
    if (m.kind === 'sun') {
      const d = dirFromPose(pose, m.motion);
      const pi = pose.i !== undefined ? pose.i : 1;
      const tw = wrapTime(t, ctx);
      const isDay = tw < w.day;
      if (m.target.sun === 'good') {
        goodState.dir.set(d[0], d[1], d[2]);
        goodState.active = isDay && pi > 0;
      } else if (evilState) {
        evilState.dir.set(d[0], d[1], d[2]);
        const f = isDay ? tw / w.day : 1;
        const win = evilState.window;
        evilState.active = isDay && f >= win[0] && f <= win[1] && pi > 0;
        evilState.curIntensity = evilState.active ? evilState.intensity * pi : 0;
      }
    }
  }

  const ebTmpPt = new V3();
  function evalEnabledBy(t, sw, updateVisual = true) {
    if (!enabledByMovers.length) return;
    const tw = wrapTime(t, ctx);
    const isDay = tw < w.day;
    const ecl = eclipseAt(tw);
    const gInt = light ? light.goodIntensity : goodState.intensity;
    for (let i = 0; i < enabledByMovers.length; i++) {
      const m = enabledByMovers[i];
      const eb = m.enabledBy;
      let on = true;
      if (eb.trigger && !triggerActive(eb.trigger, sw)) {
        on = false;
      } else if (eb.exposureAt) {
        const ea = eb.exposureAt;
        const ax = ea[0] ?? 0;
        const ay = ea.length >= 3 ? (ea[1] ?? 0) : 0;
        const az = ea.length >= 3 ? (ea[2] ?? 0) : (ea[1] ?? 0);
        ebTmpPt.set(OX + ax, ay, OZ + az);
        let g = isDay ? K.sunExposure(ebTmpPt) * gInt : 0;
        if (ecl) g = Math.min(g, eclipseCap);
        const zHit = zoneAt(ebTmpPt, tw, sw);
        if (zHit && (zHit.hit === 'shade' || zHit.hit === 'wall')) g = 0;
        const li = lightInfoAt(ebTmpPt, tw);
        if (li) g = Math.max(g, li.value);
        if (def.light) g = Math.max(g, def.light(w, K, ebTmpPt));
        on = g > eb.min;
      }
      m.enabled = on;
      if (m.colObj) {
        if (on) {
          m.colObj.y0 = m.world[1];
          m.colObj.y1 = m.world[1] + m.h;
        } else {
          m.colObj.y0 = -80;
          m.colObj.y1 = -79;
        }
      }
      if (updateVisual && m.mesh) {
        m.mesh.visible = on;
        if (m.cloudInst) {
          const ci = m.cloudInst;
          const sc = on ? ci.scale : 0;
          _cPos.copy(m.mesh.position);
          _cQuat.setFromAxisAngle(_cUp, m.mesh.rotation.y);
          _cScale.set(sc, sc, sc);
          _cMat.compose(_cPos, _cQuat, _cScale);
          ci.im.setMatrixAt(ci.idx, _cMat);
          ci.im.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }

  function apply(t, sw = w.sw) {
    curT = t;
    curSw = sw || w.sw;
    evalSunsAt(t, curSw);
    for (let i = 0; i < movers.length; i++) {
      applyMover(movers[i], t, curSw);
    }
    if (goodState.motion || goodState.drivenByMover) {
      const tw = wrapTime(t, ctx);
      if (tw < w.day) K.sunDir.copy(goodState.dir);
    }
    evalEnabledBy(t, curSw, true);
    if (zones) {
      const ecl = eclipseAt(t);
      zones.updateVisuals(t, curSw, ecl, ecl ? eclipseSwell : 0);
    }
    if (braziers.length) syncBraziers(curSw);
    if (moonpetals.length) syncMoonpetals(t);
  }

  const tintDummy = new THREE.Object3D();
  const tintTmpPt = new V3();
  const tintUp = new V3(0, 1, 0);
  const tintNorm = new V3(0, 1, 0);
  function updateEvilTint(dt) {
    if (!evilState || !evilState.tintMesh) return;
    const tm = evilState.tintMesh;
    if (evilState.effect !== 'drain' || !evilState.active || evilState.curIntensity <= 0) {
      tm.count = 0;
      tm.visible = false;
      evilState.tintCount = 0;
      return;
    }
    evilState.tintAcc -= dt;
    if (evilState.tintAcc > 0) return;
    evilState.tintAcc = 0.22; // ~4.5 Hz
    const P = K.P;
    const gx0 = Math.round(P.pos.x * 0.5) * 2;
    const gz0 = Math.round(P.pos.z * 0.5) * 2;
    let count = 0;
    for (let ix = -7; ix <= 7; ix++) {
      for (let iz = -7; iz <= 7; iz++) {
        if (ix * ix + iz * iz > 49) continue; // ~14 m radius
        if (count >= evilState.tintMax) break;
        const wx = gx0 + ix * 2, wz = gz0 + iz * 2;
        let gy;
        if (w.terrain) {
          const th = w.terrain.groundAt(wx, wz);
          gy = K.findGround ? Math.max(th, K.findGround(wx, wz, th + 2.5)) : th;
          if (Math.abs(gy - P.pos.y) > 7) continue;
        } else {
          gy = K.findGround ? K.findGround(wx, wz, P.pos.y + 2) : P.pos.y;
          if (gy < P.pos.y - 4) continue;
        }
        tintTmpPt.set(wx, gy, wz);
        if (K.nearLamp(tintTmpPt)) continue;
        const ev = evilAt(tintTmpPt, true); // cheap 2-point visual sample on mobile/low
        if (ev > evilState.threshold) {
          tintDummy.position.set(wx, gy + (w.terrain ? 0.11 : 0.07), wz);
          if (w.terrain) {
            const tn = w.terrain.normalAt(wx, wz);
            tintNorm.set(tn.x, tn.y, tn.z);
            tintDummy.quaternion.setFromUnitVectors(tintUp, tintNorm);
          } else {
            tintDummy.rotation.set(0, 0, 0);
          }
          tintDummy.scale.set(1, 1, 1);
          tintDummy.updateMatrix();
          tm.setMatrixAt(count++, tintDummy.matrix);
        }
      }
    }
    tm.count = count;
    tm.visible = count > 0;
    evilState.tintCount = count;
    if (count > 0) tm.instanceMatrix.needsUpdate = true;
  }

  function postHUD({ ui, status: v7St, state, deathCause, meterEl, inGoal }) {
    if (state === 'play' && !inGoal && v7St === 'burning') {
      ui.status.textContent = '🔥 BURNING';
      ui.status.style.color = '#ff5244';
      if (meterEl) {
        meterEl.style.boxShadow = '0 0 0 2px #ff4438, 0 0 12px rgba(255,68,56,0.75)';
        meterEl.style.borderColor = '#ff4438';
      }
    } else if (state === 'play' && !inGoal && v7St === 'umbral') {
      ui.status.textContent = '▮ UMBRAL WALL';
      ui.status.style.color = '#b86cff';
      if (meterEl) {
        meterEl.style.boxShadow = '0 0 0 2px #9e52ff, 0 0 12px rgba(158,82,255,0.65)';
        meterEl.style.borderColor = '#9e52ff';
      }
    } else if (meterEl) {
      meterEl.style.boxShadow = '';
      meterEl.style.borderColor = '';
    }
    if (state === 'dead' && deathCause === 'shade' && w.v7 && w.v7.lastDeathKind) {
      ui.prompt.textContent = w.v7.lastDeathKind === 'burning'
        ? 'Burned by the Counter-Sun'
        : 'Swallowed by an umbral wall';
    }
  }

  function tick(dt, t) {
    const P = K.P;
    curT = t;
    curSw = w.sw;
    if (antiSun.enabled && dt > 0) {   // ease the violet shade in and out (no pop at the 20 s window edges)
      const k = dt / ANTI_EASE;
      antiSun.shade += Math.max(-k, Math.min(k, antiSun.shadeTarget - antiSun.shade));
    }
    // Apply at live clock t, capturing platform carry deltas from previous live tick
    evalSunsAt(t, w.sw);
    for (let i = 0; i < movers.length; i++) {
      const m = movers[i];
      const prev = m.kind === 'platform' ? m.livePrev : null;
      applyMover(m, t, w.sw);
      if (m.kind === 'platform') {
        const cur = {
          x: m.world[0],
          z: m.world[2],
          top: m.world[1] + m.h,
          c: m.curC,
          s: m.curS,
          t,
        };
        if (prev && dt > 0 && P.ground) {
          let td = t - prev.t;
          if (td < -ctx.cycle * 0.5) td += ctx.cycle;
          if (Math.abs(td) < 1.5 && Math.abs(P.pos.y - prev.top) < 0.3) {
            const px = P.pos.x - prev.x, pz = P.pos.z - prev.z;
            const lx = prev.c * px - prev.s * pz;
            const lz = prev.s * px + prev.c * pz;
            if (Math.abs(lx) <= m.hw + 0.12 && Math.abs(lz) <= m.hd + 0.12) {
              P.pos.x = cur.x + cur.c * lx + cur.s * lz;
              P.pos.z = cur.z - cur.s * lx + cur.c * lz;
              P.pos.y += cur.top - prev.top;
            }
          }
        }
        m.livePrev = cur;
      }
    }
    evalEnabledBy(t, w.sw, true);
    if (zones) {
      const ecl = eclipseAt(t);
      zones.updateVisuals(t, w.sw, ecl, ecl ? eclipseSwell : 0);
    }
    if (braziers.length) syncBraziers(w.sw);
    if (moonpetals.length) syncMoonpetals(t);
    if (triggers && dt > 0) triggers.tick(dt, t, P, K.nearLamp(P.pos), false, triggerHooks);
    checkEclipseTelegraph(t, dt);
    updateShutterTelegraphs(dt, t);
    updateMovingTelegraphs(dt, t);
    updateEvilTint(dt);
  }

  function sunAt(t, sunDir, isDay) {
    curT = t;
    if (goodState.motion || goodState.drivenByMover) {
      if (goodState.motion && !goodState.drivenByMover) {
        const pose = evalMotion(goodState.motion, t, w.sw, ctx);
        const d = dirFromPose(pose, goodState.motion);
        goodState.dir.set(d[0], d[1], d[2]);
      } else {
        for (const m of movers) {
          if (m.kind === 'sun' && m.target.sun === 'good') {
            const pose = evalMotion(m.motion, t, w.sw, ctx);
            const d = dirFromPose(pose, m.motion);
            goodState.dir.set(d[0], d[1], d[2]);
          }
        }
      }
      if (isDay) sunDir.copy(goodState.dir);
    }
    if (evilState) evalSunsAt(t, w.sw);
  }

  const eclipseTint = new THREE.Color(0x8878b8);
  function sky(o) {
    if (goodSpec && o && o.sun) {
      if (goodState.color) o.sun.color.multiply(goodState.color);
      if (goodSpec.intensity !== undefined) o.sun.intensity *= goodState.intensity;
    }
    const eclNow = eclipseAt(o && o.t !== undefined ? o.t : curT);
    if (eclNow && o && o.sun) {
      o.sun.intensity *= 0.28;
      o.sun.color.lerp(eclipseTint, 0.55);
    }
    if (evilState) {
      const P = K.P;
      const d = evilState.dir;
      const up = K.smooth(0.02, 0.15, d.y);
      const on = evilState.active && o.isDay && up > 0;
      // inverse look: no light, see antiSun.shade (graded in main.js). Legacy look: the old positive red sun light.
      evilState.light.intensity = (on && !antiLook) ? 2.6 * up * evilState.curIntensity : 0;
      antiSun.shadeTarget = (antiLook && on) ? ANTI_SHADE * up * Math.min(1, evilState.curIntensity) : 0;
      const eTgtY = w.terrain ? P.pos.y : 0;
      evilState.light.target.position.set(P.pos.x, eTgtY, P.pos.z);
      evilState.light.position.set(P.pos.x + d.x * 110, eTgtY + d.y * 110, P.pos.z + d.z * 110);
      if (antiLook) {
        // Visual all day, including outside the drain window (Act 1 'faint'). The room/event ladder in main.js
        // scales it (hidden 0, faint ~0.2, smudge 0.45, full 1). Gameplay intensity stays 0 in faint/hidden
        // and after keepHorizon (evalSunsAt already parked the dir and zeroed drain).
        const fade = K.smooth(-0.06, 0.06, d.y);
        const keep = !!(triggers && triggers.evilRiseState.keepHorizon);
        antiSun.parked = keep;
        antiSun.dir.copy(d);
        const vis = evilState.active ? 0.55 + 0.45 * Math.min(1, evilState.curIntensity) : antiSun.rest;
        antiSun.k = o.isDay ? fade * vis : 0;
        antiSun.active = !!(evilState.active && o.isDay);
        if (keep || !evilState.active) { antiSun.active = false; antiSun.shadeTarget = 0; }
        evilState.disc.visible = false;
        evilState.core.visible = false;
      }
      const showDisc = !antiLook && evilState.active && o.isDay && d.y > -0.04;
      if (!antiLook) {
        evilState.disc.visible = showDisc;
        evilState.core.visible = showDisc;
      }
      if (showDisc) {
        const cp = K.camera.position;
        evilState.disc.position.set(cp.x + d.x * 380, cp.y + d.y * 380, cp.z + d.z * 380);
        evilState.core.position.set(cp.x + d.x * 375, cp.y + d.y * 375, cp.z + d.z * 375);
        const fade = K.smooth(-0.04, 0.12, d.y);
        evilState.disc.material.opacity = 0.9 * fade;
        evilState.core.material.opacity = 0.9 * fade;
      }
    }
  }

  function pointInEvilSectors(p) {
    if (!evilState || !evilState.sectors || !evilState.sectors.length) return true;
    const d = evilState.dir;
    const bx = -d.x, bz = -d.z;
    const bl = Math.hypot(bx, bz);
    if (bl < 1e-5) return false;
    const lx = p.x - OX, lz = p.z - OZ;
    for (let i = 0; i < evilState.sectors.length; i++) {
      const sc = evilState.sectors[i];
      if (sc.rect && (lx < sc.rect[0] || lx > sc.rect[2] || lz < sc.rect[1] || lz > sc.rect[3])) continue;
      const vx = lx - sc.pivot[0], vz = lz - sc.pivot[1];
      const dist = Math.hypot(vx, vz);
      if (dist < sc.r0 || dist > sc.r1) continue;
      if (dist > 1e-4) {
        const cosA = clamp((vx * bx + vz * bz) / (dist * bl), -1, 1);
        const angDeg = Math.acos(cosA) * 180 / Math.PI;
        if (angDeg > sc.halfAngle) continue;
      }
      if (sc.pillars && sc.pillars.length && dist > 1e-4) {
        let shielded = false;
        for (let pi = 0; pi < sc.pillars.length; pi++) {
          const [px, pz, pr] = sc.pillars[pi];
          const ox = px - sc.pivot[0], oz = pz - sc.pivot[1];
          const proj = (ox * vx + oz * vz) / dist;
          if (proj > 0 && proj < dist) {
            const perp = Math.abs(ox * vz - oz * vx) / dist;
            if (perp <= pr) { shielded = true; break; }
          }
        }
        if (shielded) continue;
      }
      return true;
    }
    return false;
  }

  function evilSectorGazeState(p) {
    if (!evilState || !evilState.sectors || !evilState.sectors.length || !evilState.active || evilState.curIntensity <= 0) {
      return { near: 0, inLee: false, pan: 0 };
    }
    const d = evilState.dir;
    const bx = -d.x, bz = -d.z;
    const bl = Math.hypot(bx, bz);
    if (bl < 1e-5) return { near: 0, inLee: false, pan: 0 };
    const lx = p.x - OX, lz = p.z - OZ;
    let best = { near: 0, inLee: false, pan: 0 };
    for (let i = 0; i < evilState.sectors.length; i++) {
      const sc = evilState.sectors[i];
      let rDist = 0;
      if (sc.rect) {
        const rx = lx < sc.rect[0] ? sc.rect[0] - lx : (lx > sc.rect[2] ? lx - sc.rect[2] : 0);
        const rz = lz < sc.rect[1] ? sc.rect[1] - lz : (lz > sc.rect[3] ? lz - sc.rect[3] : 0);
        rDist = Math.hypot(rx, rz);
      }
      const vx = lx - sc.pivot[0], vz = lz - sc.pivot[1];
      const dist = Math.hypot(vx, vz);
      const radEx = dist < sc.r0 ? sc.r0 - dist : (dist > sc.r1 ? dist - sc.r1 : 0);
      const radFactor = clamp(1 - Math.max(radEx, rDist) / 6, 0, 1);
      if (radFactor <= 0) continue;
      const cosA = dist > 1e-4 ? clamp((vx * bx + vz * bz) / (dist * bl), -1, 1) : 1;
      const angDeg = Math.acos(cosA) * 180 / Math.PI;
      const angSpan = Math.max(30, sc.halfAngle * 2);
      const angFactor = angDeg <= sc.halfAngle ? 1 : clamp(1 - (angDeg - sc.halfAngle) / angSpan, 0, 1);
      const near = radFactor * angFactor;
      let inLee = false;
      if (near > 0 && evilAt(p, true) <= evilState.threshold && angDeg <= sc.halfAngle) inLee = true;
      const pdx = (OX + sc.pivot[0]) - p.x, pdz = (OZ + sc.pivot[1]) - p.z;
      const plen = Math.hypot(pdx, pdz);
      const pan = plen > 1e-4 ? clamp(pdx / plen, -1, 1) : 0;
      if (near > best.near) best = { near, inLee, pan };
    }
    return best;
  }

  function evilAt(p, fast = false) {
    if (!evilState || !evilState.active || evilState.curIntensity <= 0) return 0;
    const d = evilState.dir;
    const up = K.smooth(0.04, 0.14, d.y);
    if (up <= 0) return 0;
    if (evilState.sectors && !pointInEvilSectors(p)) return 0;
    const smp = (fast && K.quality !== 'high') ? SAMPLES_LOW : SAMPLES_HIGH;
    let s = 0;
    for (let i = 0; i < smp.length; i++) {
      const [ox, oy, oz] = smp[i];
      s += transmitAlong(K, p.x + ox, p.y + oy, p.z + oz, d.x, d.y, d.z);
    }
    return (s / smp.length) * up * evilState.curIntensity;
  }

  function rateExtra(e) {
    if (!evilState || evilState.effect !== 'drain') return 0;
    return e > evilState.threshold ? -(evilState.rate * e) : 0;
  }

  function evalAt(p) {
    const good = K.sunExposure(p) * goodState.intensity;
    const evil = evilAt(p);
    return { good: (evilState && evilState.effect === 'charge') ? Math.max(good, evil) : good, evil };
  }

  const light = (evilState || goodState.intensity !== 1) ? {
    evalAt,
    evilAt,
    rateExtra,
    goodIntensity: goodState.intensity,
    evil: evilState,
  } : null;

  // If evil sun has effect:'charge', also expose it via def.light so base sun exposure sees it as a second good sun
  if (evilState && evilState.effect === 'charge' && !def._v7ChargeWrapped) {
    def._v7ChargeWrapped = true;
    const origLight = def.light;
    def.light = (w2, K2, p) => {
      const base = origLight ? origLight(w2, K2, p) : 0;
      return Math.max(base, w2.v7 && w2.v7.light ? w2.v7.light.evilAt(p) : 0);
    };
  }

  function at(id) {
    const m = byId.get(id);
    if (!m) return null;
    return {
      ...m.pose,
      p: m.pose.p.slice(),
      world: m.world.slice(),
      kind: m.kind,
    };
  }

  function clear(id, ax, az, bx, bz, pad = 0.4) {
    return clearMover(byId.get(id), ax, az, bx, bz, pad);
  }

  function near(id, x, z, r, opts) {
    return nearMover(byId.get(id), x, z, r, opts);
  }

  function enabled(id) {
    const m = byId.get(id);
    if (!m) return false;
    return m.enabledBy ? !!m.enabled : true;
  }

  function lightInfoAt(p, t = curT) {
    const tw = wrapTime(t, ctx);
    let best = null;
    const mp = petalAt(p, tw);
    if (mp) {
      best = { value: 0.75, safe: true, rate: mp.rate, id: mp.id };
    }
    for (let i = 0; i < lightMovers.length; i++) {
      const m = lightMovers[i];
      const cfg = m.lightCfg;
      if (m.pose.p[1] <= cfg.yMin) continue;
      if (m.pose.i !== undefined && m.pose.i <= 0) continue;
      if (cfg.openF != null && tw < cfg.openF * w.day) continue;
      if (cfg.sunYMax != null && K.sunDir.y > cfg.sunYMax) continue;
      let hit = false;
      if (m.footprint === 'sph') {
        hit = Math.hypot(p.x - m.world[0], p.z - m.world[2]) <= m.r;
      } else {
        const px = p.x - m.world[0], pz = p.z - m.world[2];
        const bx = m.curC * px - m.curS * pz, bz = m.curS * px + m.curC * pz;
        hit = Math.abs(bx) <= m.hw && Math.abs(bz) <= m.hd;
      }
      if (!hit) continue;
      if (!best || (cfg.safe && !best.safe) || (cfg.safe === best.safe && cfg.value > best.value)) {
        best = { value: cfg.value, safe: cfg.safe, rate: cfg.rate, id: m.id };
      }
    }
    return best;
  }

  function lightAt(p, t = curT) {
    const info = lightInfoAt(p, t);
    return info ? info.value : 0;
  }

  function drainZoneAt(p, t = curT) {
    if (!drainZoneMovers.length) return null;
    const swl = eclipseAt(t) ? eclipseSwell : 0;
    let best = null;
    for (let i = 0; i < drainZoneMovers.length; i++) {
      const m = drainZoneMovers[i];
      const cfg = m.drainCfg;
      if (m.pose.p[1] <= cfg.yMin) continue;
      if (m.pose.i !== undefined && m.pose.i <= 0) continue;
      const pad = cfg.swellable ? swl : 0;
      let hit = false;
      if (m.footprint === 'sph') {
        hit = Math.hypot(p.x - m.world[0], p.z - m.world[2]) <= m.r + pad;
      } else {
        const px = p.x - m.world[0], pz = p.z - m.world[2];
        const bx = m.curC * px - m.curS * pz, bz = m.curS * px + m.curC * pz;
        hit = Math.abs(bx) <= m.hw + pad && Math.abs(bz) <= m.hd + pad;
      }
      if (!hit) continue;
      if (!best || cfg.rate > best.rate || (cfg.rate === best.rate && cfg.drag < best.drag)) {
        best = { hit: 'wall', staticWall: cfg.isStatic, rate: cfg.rate, drag: cfg.drag, zoneId: m.id };
      }
    }
    return best;
  }

  function zoneAt(p, t = curT, sw = curSw) {
    const ecl = eclipseAt(t);
    const z1 = zones ? zones.query(p, t, sw, ecl, ecl ? eclipseSwell : 0) : null;
    const z2 = drainZoneMovers.length ? drainZoneAt(p, t) : null;
    if (!z1) return z2;
    if (!z2) return z1;
    if (z1.hit === 'wall') {
      const r1 = z1.rate ?? (w.rules.wall ?? 50);
      const d1 = z1.drag ?? (z1.staticWall ? 0.5 : 1);
      return {
        hit: 'wall',
        staticWall: z1.staticWall || z2.staticWall,
        rate: Math.max(r1, z2.rate),
        drag: Math.min(d1, z2.drag),
        zoneId: z2.rate > r1 ? z2.zoneId : z1.zoneId,
      };
    }
    return z2;
  }

  function speedMul(p, t = curT, sw = curSw) {
    if ((!zones && !drainZoneMovers.length) || K.nearLamp(p)) return 1;
    const li = lightInfoAt(p, t);
    if (li && li.safe) return 1;
    const z = zoneAt(p, t, sw);
    if (!z) return 1;
    if (typeof z.drag === 'number') return z.drag;
    return z.staticWall ? 0.5 : 1;
  }

  function evalRate(p, t = curT, sw = curSw) {
    if (K.nearLamp(p)) return { rate: 40, drag: 1, zone: null, evil: 0, evilExtra: 0, good: 2, eclipse: false };
    const tw = wrapTime(t, ctx);
    const isDay = tw < w.day;
    const ecl = eclipseAt(tw);
    const li = lightInfoAt(p, tw);
    if (li && li.safe) {
      const ev = (isDay && evilState) ? evilAt(p) : 0;
      const ex = rateExtra(ev);
      const safeRate = li.rate != null
        ? li.rate
        : (li.value > 0.62 ? w.rules.sun : li.value > 0.26 ? -w.rules.dapple : -(isDay ? w.rules.shade : w.rules.night));
      return {
        rate: safeRate + ex,
        drag: 1,
        zone: null,
        evil: ev,
        evilExtra: ex,
        good: li.value,
        eclipse: ecl,
      };
    }
    const z = zoneAt(p, tw, sw);
    const gInt = light ? light.goodIntensity : goodState.intensity;
    let g = isDay ? K.sunExposure(p) * gInt : 0;
    if (ecl) g = Math.min(g, eclipseCap);
    if (z && z.hit === 'shade') g = 0;
    if (li) g = Math.max(g, li.value);
    if (def.light) g = Math.max(g, def.light(w, K, p));
    let baseRate;
    if (z && z.hit === 'wall') baseRate = -(z.rate ?? w.rules.wall ?? 50);
    else if (li && li.rate != null && li.value >= g) baseRate = li.rate;
    else if (g > 0.62) baseRate = w.rules.sun;
    else if (g > 0.26) baseRate = -w.rules.dapple;
    else baseRate = -(isDay ? w.rules.shade : w.rules.night);
    const ev = (isDay && evilState) ? evilAt(p) : 0;
    const ex = rateExtra(ev);
    const drag = z ? (typeof z.drag === 'number' ? z.drag : (z.staticWall ? 0.5 : 1)) : 1;
    return {
      rate: baseRate + ex,
      drag,
      zone: z,
      evil: ev,
      evilExtra: ex,
      good: g,
      eclipse: ecl,
    };
  }

  // 5d-3. Pure future-time exposure query (Art v7 pass 2): expAt(x, z, t) -> { good, evil }
  // Evaluates world (x, z) at ground y (via K.findGround or w.floorY) at level time t (e.g. clockT + 2.75),
  // using the exact 6-sample rule on every preset, without disturbing live pose, sunDir, or visual meshes.
  const expTmpPt = new V3();
  const dynamicMovers = movers.filter(m =>
    (m.motion.type !== 'static' || m.motion.swOffset || m.enabledBy)
    && (m.occObj || m.occList || m.colObj || m.kind === 'sun' || m.kind === 'mesh' || m.kind === 'light' || m.kind === 'drainZone')
  );
  const moverSnaps = dynamicMovers.map(m => ({
    m,
    pose: null,
    enabled: m.enabled,
    wx: 0, wy: 0, wz: 0,
    curC: 1, curS: 0,
    col: m.colObj ? { x: 0, z: 0, y0: 0, y1: 0, c: 1, s: 0 } : null,
    occ: m.occObj ? (m.occObj.type === 'sph' ? { x: 0, y: 0, z: 0 } : { x: 0, z: 0, y0: 0, y1: 0, c: 1, s: 0 }) : null,
    puffs: m.occList ? m.occList.map(() => ({ x: 0, y: 0, z: 0 })) : null,
  }));

  function applyMoverPoseOnly(m, t, sw) {
    const pose = evalMotion(m.motion, t, sw, ctx);
    m.pose = pose;
    const lx = pose.p[0], ly = pose.p[1], lz = pose.p[2];
    const wx = OX + lx, wz = OZ + lz;
    const yaw = (m.target.yaw ?? 0) + (pose.yaw ?? 0);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    m.world[0] = wx; m.world[1] = ly; m.world[2] = wz;
    m.curC = c; m.curS = s;

    if (m.colObj) {
      m.colObj.x = wx; m.colObj.z = wz;
      m.colObj.y0 = ly; m.colObj.y1 = ly + m.h;
      m.colObj.c = c; m.colObj.s = s;
    }
    if (m.occObj) {
      if (m.occObj.type === 'sph') {
        m.occObj.x = wx; m.occObj.y = ly; m.occObj.z = wz;
      } else {
        m.occObj.x = wx; m.occObj.z = wz;
        m.occObj.y0 = ly; m.occObj.y1 = ly + m.h;
        m.occObj.c = c; m.occObj.s = s;
      }
    }
    if (m.occList && m.puffDefs) {
      for (let i = 0; i < m.occList.length; i++) {
        const d = m.puffDefs[i], o = m.occList[i];
        o.x = wx + c * d.ox + s * d.oz;
        o.y = ly + d.oy;
        o.z = wz - s * d.ox + c * d.oz;
      }
    }
    if (m.kind === 'sun') {
      const d = dirFromPose(pose, m.motion);
      const pi = pose.i !== undefined ? pose.i : 1;
      const tw = wrapTime(t, ctx);
      const isDay = tw < w.day;
      if (m.target.sun === 'good') {
        goodState.dir.set(d[0], d[1], d[2]);
        goodState.active = isDay && pi > 0;
      } else if (evilState) {
        evilState.dir.set(d[0], d[1], d[2]);
        const f = isDay ? tw / w.day : 1;
        const win = evilState.window;
        evilState.active = isDay && f >= win[0] && f <= win[1] && pi > 0;
        evilState.curIntensity = evilState.active ? evilState.intensity * pi : 0;
      }
    }
  }

  function expAt(x, z, t = curT, sw = curSw) {
    const useT = t === undefined ? curT : t;
    const useSw = sw || curSw;
    const tw = wrapTime(useT, ctx);
    const isDay = tw < w.day;
    const f = isDay ? tw / w.day : 1;

    const sCurT = curT, sCurSw = curSw;
    const sSunX = K.sunDir.x, sSunY = K.sunDir.y, sSunZ = K.sunDir.z;
    const sGoodX = goodState.dir.x, sGoodY = goodState.dir.y, sGoodZ = goodState.dir.z;
    const sGoodAct = goodState.active;
    const sEvilX = evilState ? evilState.dir.x : 0;
    const sEvilY = evilState ? evilState.dir.y : 0;
    const sEvilZ = evilState ? evilState.dir.z : 0;
    const sEvilAct = evilState ? evilState.active : false;
    const sEvilInt = evilState ? evilState.curIntensity : 0;

    for (let i = 0; i < moverSnaps.length; i++) {
      const sn = moverSnaps[i], m = sn.m;
      sn.pose = m.pose;
      sn.enabled = m.enabled;
      sn.wx = m.world[0]; sn.wy = m.world[1]; sn.wz = m.world[2];
      sn.curC = m.curC; sn.curS = m.curS;
      if (sn.col) {
        sn.col.x = m.colObj.x; sn.col.z = m.colObj.z;
        sn.col.y0 = m.colObj.y0; sn.col.y1 = m.colObj.y1;
        sn.col.c = m.colObj.c; sn.col.s = m.colObj.s;
      }
      if (sn.occ) {
        if (m.occObj.type === 'sph') {
          sn.occ.x = m.occObj.x; sn.occ.y = m.occObj.y; sn.occ.z = m.occObj.z;
        } else {
          sn.occ.x = m.occObj.x; sn.occ.z = m.occObj.z;
          sn.occ.y0 = m.occObj.y0; sn.occ.y1 = m.occObj.y1;
          sn.occ.c = m.occObj.c; sn.occ.s = m.occObj.s;
        }
      }
      if (sn.puffs) {
        for (let j = 0; j < sn.puffs.length; j++) {
          sn.puffs[j].x = m.occList[j].x;
          sn.puffs[j].y = m.occList[j].y;
          sn.puffs[j].z = m.occList[j].z;
        }
      }
    }

    const origApply = def._v7OrigApply;
    const callOrig = typeof origApply === 'function' && origApply.length > 0;

    try {
      curT = tw;
      curSw = useSw;

      if (isDay) {
        const a = Math.PI * clamp(f, 0, 1);
        K.sunDir.set(Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49).normalize();
      } else {
        K.sunDir.set(-1, -0.25, 0).normalize();
      }

      evalSunsAt(tw, useSw);
      for (let i = 0; i < moverSnaps.length; i++) {
        applyMoverPoseOnly(moverSnaps[i].m, tw, useSw);
      }
      if ((goodState.motion || goodState.drivenByMover) && isDay) {
        K.sunDir.copy(goodState.dir);
      }
      evalEnabledBy(tw, useSw, false);
      if (callOrig) origApply(w, K, tw, true, useSw);

      let gy;
      if (w.terrain) {
        const th = w.terrain.groundAt(x, z);
        gy = K.findGround ? Math.max(th, K.findGround(x, z, th + 2.5)) : th;
      } else {
        const maxY = (K.P ? K.P.pos.y : 0) + 2;
        gy = K.findGround ? K.findGround(x, z, maxY) : (w.floorY ?? 0);
      }
      expTmpPt.set(x, gy, z);

      if (K.nearLamp(expTmpPt)) {
        return { good: 2, evil: 0 };
      }

      const ecl = eclipseAt(tw);
      const li = lightInfoAt(expTmpPt, tw);
      const zHit = !(li && li.safe) ? zoneAt(expTmpPt, tw, useSw) : null;
      const gInt = light ? light.goodIntensity : goodState.intensity;
      let good = (isDay && goodState.active) ? K.sunExposure(expTmpPt) * gInt : 0;
      if (ecl) good = Math.min(good, eclipseCap);
      if (zHit && zHit.hit === 'shade') good = 0;
      if (li) good = Math.max(good, li.value);
      if (def.light) good = Math.max(good, def.light(w, K, expTmpPt));

      const evil = (isDay && evilState) ? evilAt(expTmpPt, false) : 0;
      if (evilState && evilState.effect === 'charge') good = Math.max(good, evil);

      return { good, evil };
    } finally {
      curT = sCurT;
      curSw = sCurSw;
      K.sunDir.set(sSunX, sSunY, sSunZ);
      goodState.dir.set(sGoodX, sGoodY, sGoodZ);
      goodState.active = sGoodAct;
      if (evilState) {
        evilState.dir.set(sEvilX, sEvilY, sEvilZ);
        evilState.active = sEvilAct;
        evilState.curIntensity = sEvilInt;
      }
      for (let i = 0; i < moverSnaps.length; i++) {
        const sn = moverSnaps[i], m = sn.m;
        m.pose = sn.pose;
        m.enabled = sn.enabled;
        m.world[0] = sn.wx; m.world[1] = sn.wy; m.world[2] = sn.wz;
        m.curC = sn.curC; m.curS = sn.curS;
        if (sn.col) {
          m.colObj.x = sn.col.x; m.colObj.z = sn.col.z;
          m.colObj.y0 = sn.col.y0; m.colObj.y1 = sn.col.y1;
          m.colObj.c = sn.col.c; m.colObj.s = sn.col.s;
        }
        if (sn.occ) {
          if (m.occObj.type === 'sph') {
            m.occObj.x = sn.occ.x; m.occObj.y = sn.occ.y; m.occObj.z = sn.occ.z;
          } else {
            m.occObj.x = sn.occ.x; m.occObj.z = sn.occ.z;
            m.occObj.y0 = sn.occ.y0; m.occObj.y1 = sn.occ.y1;
            m.occObj.c = sn.occ.c; m.occObj.s = sn.occ.s;
          }
        }
        if (sn.puffs) {
          for (let j = 0; j < sn.puffs.length; j++) {
            m.occList[j].x = sn.puffs[j].x;
            m.occList[j].y = sn.puffs[j].y;
            m.occList[j].z = sn.puffs[j].z;
          }
        }
      }
      if (callOrig) origApply(w, K, sCurT, true, sCurSw);
    }
  }

  // 5d-4. Art FX level-data surface (w.v7.fx): lamps, per-room Counter-Sun `from`, shutters, gazes, eclipse windows in s, moonpetals
  const fxRooms = Array.isArray(def.rooms)
    ? def.rooms.map((rm, idx) => {
        const r = rm && rm.rect ? rm.rect.slice() : null;
        const from = (rm && typeof rm.from === 'number')
          ? rm.from
          : (rm && rm.counterSun && typeof rm.counterSun.from === 'number' ? rm.counterSun.from : null);
        return {
          id: (rm && rm.id) || `room_${idx}`,
          rect: r,
          worldRect: r ? [OX + r[0], OZ + r[1], OX + r[2], OZ + r[3]] : null,
          role: (rm && (rm.role === 'rest' || rm.role === 'combine')) ? rm.role : 'default',
          from,
          travel: (rm && Array.isArray(rm.travel)) ? rm.travel.slice() : null,
          counterSunMode: (rm && (rm.counterSunMode ?? rm.counterSun?.mode)) ?? null,
        };
      })
    : [];

  function roomAt(xOrP, zOpt) {
    if (!fxRooms.length) return null;
    const wx = (typeof xOrP === 'object' && xOrP) ? xOrP.x : xOrP;
    const wz = (typeof xOrP === 'object' && xOrP) ? xOrP.z : zOpt;
    const lx = wx - OX, lz = wz - OZ;
    for (let i = 0; i < fxRooms.length; i++) {
      const rm = fxRooms[i];
      const r = rm.rect;
      if (r && lx >= r[0] && lx <= r[2] && lz >= r[1] && lz <= r[3]) return rm;
    }
    return null;
  }

  const fxShutters = shutterZones.map(z => {
    const m = z.mech || {};
    const segs = Array.isArray(m.segs) ? m.segs.map(s => [s[0], s[1]]) : [];
    const period = m.period || 16;
    const open = m.open ?? 7;
    const step = m.step ?? 2.86;
    const phase = m.phase || 0;
    const opens = segs.map((_, k) => {
      if (open >= period) return [0, period];
      const tOpen = (((k * step - phase) % period) + period) % period;
      const tClose = (((tOpen + open) % period) + period) % period;
      return [+tOpen.toFixed(4), +tClose.toFixed(4)];
    });
    return {
      id: z.id,
      axis: m.axis || z.shape.axis || 'x',
      rect: z.rect ? z.rect.slice() : null,
      origin: origin.slice(),
      mech: { segs, period, open, step, phase },
      opens,
    };
  });

  const gazeZones = zones ? zones.list.filter(z => z.mechType === 'gaze') : [];
  const fxGazes = gazeZones.map(z => {
    const s = z.shape || {}, m = z.mech || {};
    const cx = s.cx ?? m.cx ?? 0;
    const cz = s.cz ?? m.cz ?? 0;
    const r0 = s.r0 ?? m.r0 ?? 0;
    const r1 = s.r1 ?? m.r1 ?? 10;
    const arms = s.arms || m.arms || 1;
    const armW = s.armW ?? m.armW ?? 30;
    const rect = z.rect ? z.rect.slice() : null;
    let rcx = 0, rcz = 0;
    let defaultFrom = 0;
    if (rect) {
      rcx = (rect[0] + rect[2]) * 0.5;
      rcz = (rect[1] + rect[3]) * 0.5;
      defaultFrom = +(Math.atan2(cz - rcz, cx - rcx) * 180 / Math.PI).toFixed(2);
    }
    const matchedRoom = rect ? roomAt(OX + rcx, OZ + rcz) : null;
    const from = (typeof z.raw.from === 'number') ? z.raw.from
      : (typeof m.from === 'number') ? m.from
      : (matchedRoom && typeof matchedRoom.from === 'number') ? matchedRoom.from
      : defaultFrom;
    return {
      id: z.id,
      origin: origin.slice(),
      rect,
      from,
      lead: (typeof z.telegraph === 'object' && z.telegraph && z.telegraph.lead) || 2.75,
      mech: {
        cx, cz, r0, r1, arms, armW,
        center: m.center ?? 0,
        amp: m.amp ?? 0,
        period: m.period || 16,
        phase: m.phase || 0,
        pillars: Array.isArray(m.pillars) ? m.pillars.map(p => [p[0], p[1], p[2]]) : [],
      },
    };
  });
  if (!fxGazes.length && evilState && evilState.sectors && evilState.sectors.length) {
    evilState.sectors.forEach((sc, idx) => {
      const rect = sc.rect ? sc.rect.slice() : null;
      let defaultFrom = 180;
      if (rect) {
        const rcx = (rect[0] + rect[2]) * 0.5, rcz = (rect[1] + rect[3]) * 0.5;
        defaultFrom = +(Math.atan2(sc.pivot[1] - rcz, sc.pivot[0] - rcx) * 180 / Math.PI).toFixed(2);
      }
      const matchedRoom = rect ? roomAt(OX + (rect[0] + rect[2]) * 0.5, OZ + (rect[1] + rect[3]) * 0.5) : null;
      const from = (typeof sc.from === 'number') ? sc.from
        : (matchedRoom && typeof matchedRoom.from === 'number') ? matchedRoom.from
        : defaultFrom;
      fxGazes.push({
        id: `evil_sector_${idx}`,
        origin: origin.slice(),
        rect,
        from,
        lead: 2.75,
        mech: {
          cx: sc.pivot[0],
          cz: sc.pivot[1],
          r0: sc.r0,
          r1: isFinite(sc.r1) ? sc.r1 : 120,
          arms: 1,
          armW: sc.halfAngle * 2,
          center: 0,
          amp: 44,
          period: (evilState.motion && evilState.motion.period) || 16,
          phase: (evilState.motion && evilState.motion.phase) || 0,
          pillars: sc.pillars ? sc.pillars.map(p => [p[0], p[1], p[2]]) : [],
        },
      });
    });
  }

  const fxEclipseWindows = eclipseSpec
    ? eclipseSpec.windows.map(([f0, f1]) => [+(f0 * w.day).toFixed(4), +(f1 * w.day).toFixed(4)])
    : [];

  const fx = {
    origin: origin.slice(),
    get lamps() { return w.lamps; },
    rooms: fxRooms,
    roomAt,
    shutters: fxShutters,
    gazes: fxGazes,
    gaze: fxGazes[0] || null,
    eclipse: eclipseSpec ? {
      windows: fxEclipseWindows,
      windowsF: eclipseSpec.windows.map(([f0, f1]) => [f0, f1]),
      swell: eclipseSwell,
      dim: eclipseSpec.dim,
      lead: eclipseSpec.lead,
    } : null,
    eclipseWindows: fxEclipseWindows,
    get moonpetals() { return moonpetals; },
    evil: evilState ? {
      threshold: evilState.threshold,
      rate: evilState.rate,
      effect: evilState.effect,
      window: evilState.window.slice(),
      windowSec: [+(evilState.window[0] * w.day).toFixed(4), +(evilState.window[1] * w.day).toFixed(4)],
    } : null,
    expAt,
  };

  // 5e. Live audio hooks (called from live loop only; never from solver)
  const audioState = {
    init: false,
    prevLamp: null,
    lastLampArriveT: -1e9,
    burning: false,
    ff: false,
    role: null,
    braziers: 0,
    umbralProx: 0,
    umbralInside: false,
    eclipse: 0,
    gazeNear: 0,
    gazeLee: false,
    gazePan: 0,
    ttd: Infinity,
    contAcc: 0,
    rimeRelit: false,
    orbitMode: 'hidden',
    orbitInt: 0,
    orbitAz: 180,
    orbitU: 0,
    orbitPulseArmed: false,
    lastF: null,
  };

  function countLitBraziers(swArr) {
    if (!swArr || !swArr.length) return 0;
    const seen = new Set();
    let count = 0;
    for (let i = 0; i < braziers.length; i++) {
      const idx = braziers[i].sw;
      if (!seen.has(idx)) { seen.add(idx); if (swArr[idx]) count++; }
    }
    if (zones) {
      for (let i = 0; i < zones.list.length; i++) {
        const z = zones.list[i];
        const bList = z.mechType === 'front' ? (Array.isArray(z.mech.braziers) ? z.mech.braziers : (Array.isArray(z.mech.sw) ? z.mech.sw : null)) : null;
        if (bList) {
          for (let j = 0; j < bList.length; j++) {
            const idx = bList[j];
            if (!seen.has(idx)) { seen.add(idx); if (swArr[idx]) count++; }
          }
        }
      }
    }
    return count;
  }

  function resolveRoomRole(p, lampNear, waiting, resting) {
    if (lampNear || waiting || resting) return 'rest';
    const lx = p.x - OX, lz = p.z - OZ;
    if (Array.isArray(def.rooms)) {
      for (let i = 0; i < def.rooms.length; i++) {
        const rm = def.rooms[i];
        const r = rm && rm.rect;
        if (r && lx >= r[0] && lx <= r[2] && lz >= r[1] && lz <= r[3]) {
          return (rm.role === 'rest' || rm.role === 'combine') ? rm.role : 'default';
        }
      }
    }
    if (zones && zones.roleAt) {
      const zr = zones.roleAt(p);
      if (zr === 'rest' || zr === 'combine') return zr;
    }
    return 'default';
  }

  function silenceAudioBeds() {
    if (audioState.burning) { audioState.burning = false; callAudioHook('setBurning', false); }
    if (audioState.ff) { audioState.ff = false; callAudioHook('setFastForward', false); }
    if (isFinite(audioState.ttd)) { audioState.ttd = Infinity; callAudioHook('setTimeToDark', Infinity); }
    if (audioState.umbralProx > 0 || audioState.umbralInside) {
      audioState.umbralProx = 0; audioState.umbralInside = false;
      callAudioHook('setUmbral', 0, false);
    }
    if (audioState.gazeNear > 0 || audioState.gazeLee) {
      audioState.gazeNear = 0; audioState.gazeLee = false; audioState.gazePan = 0;
      callAudioHook('setGaze', 0, false);
    }
    if (audioState.eclipse > 0) { audioState.eclipse = 0; callAudioHook('setEclipse', 0); }
    if (audioState.orbitMode !== 'hidden' || audioState.orbitInt > 0) {
      audioState.orbitMode = 'hidden'; audioState.orbitInt = 0; audioState.orbitAz = 180; audioState.orbitU = 0;
      audioState.orbitPulseArmed = false; audioState.lastF = null;
      callAudioHook('setOrbit', 'hidden', 0, 180, 0);
    }
  }

  function updateAudio({ dt, animT, t, state, introHold, lampNear, resting, waiting, sunSkip, inGoal, meter, drainPerSec, v7Status, sw, lampRestPressed }) {
    const P = K.P;
    const activePlay = state === 'play' && !introHold;

    // 1. Lamp arrival (debounced ~2 s; never fires on initial spawn inside startLamp)
    if (!audioState.init && activePlay) {
      audioState.init = true;
      audioState.prevLamp = lampNear || null;
    } else if (activePlay) {
      if (lampNear && lampNear !== audioState.prevLamp) {
        if (animT - audioState.lastLampArriveT >= 2.0) {
          audioState.lastLampArriveT = animT;
          callAudioHook('onLampArrive');
        }
      }
      audioState.prevLamp = lampNear || null;
      if (lampRestPressed) callAudioHook('onLampRest');
    }

    // 2. Discrete setters (call only on change)
    const burnOn = activePlay && v7Status === 'burning';
    if (burnOn !== audioState.burning) {
      audioState.burning = burnOn;
      callAudioHook('setBurning', burnOn);
    }

    const ffOn = activePlay && !!(waiting || sunSkip);
    if (ffOn !== audioState.ff) {
      audioState.ff = ffOn;
      callAudioHook('setFastForward', ffOn);
    }

    const bCount = countLitBraziers(sw);
    if (bCount !== audioState.braziers) {
      audioState.braziers = bCount;
      callAudioHook('setBrazierChord', bCount);
    }

    if (activePlay) {
      const nextRole = resolveRoomRole(P.pos, lampNear, waiting, resting);
      if (nextRole !== audioState.role) {
        audioState.role = nextRole;
        callAudioHook('setRoomRole', nextRole);
      }
    }

    // 3. Continuous setters (~10 Hz throttle; immediate on boolean/edge transitions)
    audioState.contAcc -= Math.max(0, dt || 0);
    const contDue = audioState.contAcc <= 0;
    if (contDue) audioState.contAcc = 0.1; // ~10 Hz

    const ecl = eclipseAt(t);
    const swl = ecl ? eclipseSwell : 0;

    // 3a. setUmbral(proximity 0..1, inside bool)
    if (zones || audioState.umbralProx > 0 || audioState.umbralInside) {
      const wd = (activePlay && zones) ? zones.wallDistance(P.pos, t, sw, ecl, swl) : { dist: Infinity, inside: false };
      const inPetal = activePlay && !!petalAt(P.pos, t);
      const inside = activePlay && !lampNear && !resting && !inPetal && wd.inside;
      const prox = inside ? 1 : (activePlay && isFinite(wd.dist) ? +clamp(1 - wd.dist / 6, 0, 1).toFixed(3) : 0);
      const insideFlipped = inside !== audioState.umbralInside;
      const proxChanged = Math.abs(prox - audioState.umbralProx) >= 0.02
        || (prox === 0 && audioState.umbralProx !== 0)
        || (prox === 1 && audioState.umbralProx !== 1);
      if (insideFlipped || (contDue && proxChanged)) {
        audioState.umbralProx = prox;
        audioState.umbralInside = inside;
        callAudioHook('setUmbral', prox, inside);
      }
    }

    // 3b. setEclipse(t 0..1)
    if ((eclipseSpec && eclipseSpec.windows.length) || audioState.eclipse > 0) {
      const ep = activePlay ? +eclipseProgress(t).toFixed(3) : 0;
      const epChanged = Math.abs(ep - audioState.eclipse) >= 0.02
        || (ep === 0 && audioState.eclipse !== 0)
        || (ep === 1 && audioState.eclipse !== 1);
      if (contDue && epChanged) {
        audioState.eclipse = ep;
        callAudioHook('setEclipse', ep);
      }
    }

    // 3c. setGaze(near 0..1, inLee bool) + optional setGazePan(pan)
    const hasSectorGaze = !!(evilState && evilState.sectors && evilState.sectors.length);
    if ((zones && zones.hasGaze) || hasSectorGaze || audioState.gazeNear > 0 || audioState.gazeLee) {
      const gs = (activePlay && !lampNear)
        ? ((zones && zones.hasGaze)
            ? zones.gazeState(P.pos, t, ecl, swl)
            : (hasSectorGaze ? evilSectorGazeState(P.pos) : { near: 0, inLee: false, pan: 0 }))
        : { near: 0, inLee: false, pan: 0 };
      const near = +clamp(gs.near, 0, 1).toFixed(3);
      const inLee = !!gs.inLee;
      const pan = +clamp(gs.pan, -1, 1).toFixed(3);
      const leeFlipped = inLee !== audioState.gazeLee;
      const nearChanged = Math.abs(near - audioState.gazeNear) >= 0.02
        || (near === 0 && audioState.gazeNear !== 0)
        || (near === 1 && audioState.gazeNear !== 1);
      if (leeFlipped || (contDue && nearChanged)) {
        audioState.gazeNear = near;
        audioState.gazeLee = inLee;
        callAudioHook('setGaze', near, inLee);
      }
      if (contDue && near > 0 && Math.abs(pan - audioState.gazePan) >= 0.05) {
        audioState.gazePan = pan;
        callAudioHook('setGazePan', pan);
      }
    }

    // 3d. L1 orbit-phase: setOrbit(mode, intensity, az, u) at ~10 Hz, plus a 'gaze-pulse' telegraph
    // 2.75 s before an intensity rise in 'full' (Act 3). Act 2 ('smudge') sends the state but no pulse.
    if (evilState || audioState.orbitMode !== 'hidden' || audioState.orbitInt > 0) {
      let mode = 'hidden', intensity = 0, az = 180, u = 0;
      if (activePlay) {
        const ov = triggers ? triggers.counterSunOverride : null;
        if (ov === 'hidden' || ov === 'faint' || ov === 'smudge' || ov === 'full') mode = ov;
        else {
          const rm = roomAt(P.pos);
          const m = rm && rm.counterSunMode;
          mode = (m === 'hidden' || m === 'faint' || m === 'smudge' || m === 'full') ? m : (evilState && evilState.active ? 'full' : 'hidden');
        }
        // v7.2 orbit: on inverse-look levels follow the ladder the sky is actually showing (main.js updateSky)
        if (antiSun.enabled && (antiSun.mode === 'hidden' || antiSun.mode === 'faint' || antiSun.mode === 'smudge' || antiSun.mode === 'full')) mode = antiSun.mode;
        if (evilState) {
          intensity = +clamp(evilState.curIntensity, 0, 1).toFixed(3);
          const d = evilState.dir;
          az = +dirToBearingEl([d.x, d.y, d.z])[0].toFixed(1);   // orbit convention: 0=east, 90=north, 180=west
          if (evilState.motion) {
            const pose = evalMotion(evilState.motion, t, sw, ctx);
            u = +(pose.u || 0).toFixed(3);
          }
        }
      } else if (antiSun.enabled && (antiSun.parked || (triggers && triggers.evilRiseState.keepHorizon))) {
        // levelwon: still tell audio the disc is faint, parked, and non-draining (do not leave the Act 3 drain bed running)
        mode = 'faint';
        intensity = 0;
        if (evilState) az = +dirToBearingEl([evilState.dir.x, evilState.dir.y, evilState.dir.z])[0].toFixed(1);
      }
      const modeFlipped = mode !== audioState.orbitMode;
      const intChanged = Math.abs(intensity - audioState.orbitInt) >= 0.02
        || (intensity === 0 && audioState.orbitInt !== 0)
        || (intensity === 1 && audioState.orbitInt !== 1);
      const azChanged = Math.abs(az - audioState.orbitAz) >= 2;
      const uChanged = Math.abs(u - audioState.orbitU) >= 0.02;
      if (modeFlipped || (contDue && (intChanged || azChanged || uChanged))) {
        audioState.orbitMode = mode;
        audioState.orbitInt = intensity;
        audioState.orbitAz = az;
        audioState.orbitU = u;
        callAudioHook('setOrbit', mode, intensity, az, u);
        antiSun.audio = { mode, intensity, az, u };
      }
      // Act 3 only: one western-gaze pulse, 2.75 s (or def.suns.evil.telegraph.lead) before i 0→1
      if (activePlay && mode === 'full' && evilState && evilState.motion) {
        const lead = (evilSpec && evilSpec.telegraph && evilSpec.telegraph.lead) || 2.75;
        const twLead = wrapTime(t + lead, ctx);
        const isDayL = twLead < w.day;
        const fL = isDayL ? twLead / w.day : 1;
        const win = evilState.window || [0, 1];
        const riseL = !!(triggers && triggers.evilRiseState.triggered);
        const inWinL = isDayL && ((fL >= win[0] && fL <= win[1]) || (riseL && fL <= win[1]));
        const poseL = evalMotion(evilState.motion, twLead, sw, ctx);
        const piL = poseL.i !== undefined ? poseL.i : 1;
        const iLead = (inWinL && piL > 0) ? (evilState.intensity || 1) * piL : 0;
        if (intensity < 0.5 && iLead >= 0.5 && !audioState.orbitPulseArmed) {
          audioState.orbitPulseArmed = true;
          const dL = dirFromPose(poseL, evilState.motion);
          emitMoverTelegraph('evil', [+dL[0].toFixed(4), +dL[1].toFixed(4), +dL[2].toFixed(4)], lead, 'gaze-pulse');
        }
        if (intensity >= 0.5) audioState.orbitPulseArmed = false;
      } else if (mode !== 'full') {
        audioState.orbitPulseArmed = false;
      }
    }

    // 3e. onSundialMark(label, f): fire once when the clock crosses a def.marks f (L1 East Ridge is f 0.47)
    if (activePlay && Array.isArray(def.marks) && def.marks.length && w.day > 0) {
      const cyc = w.day + (w.night || 0);
      const cf = cyc > 0 ? (wrapTime(t, ctx) / w.day) : 0;
      const prevF = audioState.lastF;
      if (prevF != null && cf >= prevF) {
        for (let i = 0; i < def.marks.length; i++) {
          const mk = def.marks[i];
          if (typeof mk.f === 'number' && prevF < mk.f && cf >= mk.f) callAudioHook('onSundialMark', mk.label || '', mk.f);
        }
      }
      audioState.lastF = cf;
    } else if (!activePlay) {
      audioState.lastF = null;
    }

    // 3f. setTimeToDark(seconds | Infinity)
    const ttd = (activePlay && !lampNear && !resting && !inGoal && drainPerSec > 0)
      ? +Math.max(0, meter / drainPerSec).toFixed(2)
      : Infinity;
    const finChanged = isFinite(ttd) !== isFinite(audioState.ttd);
    const crossedWarn = isFinite(ttd) && ttd <= 4 && (!isFinite(audioState.ttd) || audioState.ttd > 4);
    const ttdChanged = isFinite(ttd) && isFinite(audioState.ttd) && Math.abs(ttd - audioState.ttd) >= 0.1;
    if (finChanged || crossedWarn || (contDue && ttdChanged)) {
      audioState.ttd = ttd;
      callAudioHook('setTimeToDark', ttd);
    }
  }

  function relightRimeLantern() {
    audioState.rimeRelit = true;
    callAudioHook('onRimeLanternRelight');
  }

  function onLevelDone() {
    silenceAudioBeds();
    if (triggers) triggers.onGoalReached(curT, K.P, K.nearLamp(K.P.pos), triggerHooks);
    if (def.rimeLantern && !audioState.rimeRelit) {
      relightRimeLantern();
    } else if (!audioState.rimeRelit && !def.rimeLantern) {
      callAudioHook('onLevelResolved');
    }
  }

  function setSurgeTension(amount) {
    callAudioHook('setSurgeTension', clamp(+amount || 0, 0, 1));
  }

  function debug() {
    return {
      origin: origin.slice(),
      drainMul,
      rules: { ...w.rules },
      startLamp: w.startLamp ? w.startLamp.name : null,
      startCheck,
      movers: movers.map(m => ({ id: m.id, kind: m.kind, p: m.pose.p.slice(), world: m.world.slice(), yaw: m.pose.yaw, u: m.pose.u })),
      zones: zones ? zones.list.map(z => ({ id: z.id, kind: z.kind, mech: z.mechType, static: z.isStatic })) : [],
      braziers: braziers.map(b => ({ id: b.id, sw: b.sw, name: b.name, lit: !!(w.sw && w.sw[b.sw]) })),
      eclipse: eclipseSpec ? { windows: eclipseSpec.windows, swell: eclipseSwell, dim: eclipseSpec.dim, active: eclipseAt(curT) } : null,
      evilSun: evilState ? {
        active: evilState.active,
        dir: [evilState.dir.x, evilState.dir.y, evilState.dir.z],
        effect: evilState.effect,
        rate: evilState.rate,
        threshold: evilState.threshold,
        intensity: evilState.curIntensity,
        tintCount: evilState.tintCount,
        tintVisible: !!(evilState.tintMesh && evilState.tintMesh.visible),
      } : null,
    };
  }

  const legacyGood = compileOrbit({ good: LEGACY_GOOD_ORBIT }).good;
  // orbitAt(t): both suns at level clock t (pure; does not touch live state). Used by __game.v7.orbitAt and tests.
  function orbitAt(t = curT, sw = w.sw) {
    const tw = wrapTime(t, ctx);
    const gm = goodState.motion || legacyGood;
    const g = dirFromPose(evalMotion(gm, tw, sw, ctx), gm);
    let e = null, ei = 0;
    if (evilState && evilState.motion) {
      const pe = evalMotion(evilState.motion, tw, sw, ctx);
      e = dirFromPose(pe, evilState.motion); ei = pe.i ?? 1;
    }
    const r4 = v => v.map(x => +x.toFixed(4));
    const be = v => dirToBearingEl(v).map(x => +x.toFixed(2));   // azimuth 0 E / 90 N / 180 W / 270 S, elevation
    return { t: tw, f: +(tw / w.day).toFixed(4), isDay: tw < w.day, orbit: !!orbitSpec, good: r4(g), goodAzEl: be(g), evil: e ? r4(e) : null, evilAzEl: e ? be(e) : null,
      evilI: +(+ei).toFixed(3), sepDeg: e ? +sepDeg(g, e).toFixed(2) : null, eclipse: eclipseAt(t) };
  }
  const orbit = { spec: orbitSpec, def: def.orbit || null, at: orbitAt, antiSun };
  w.v7 = { movers, zones, orbit, orbitAt, antiSun, braziers, brazier, moonpetals, moonpetal, petalAt, lightAt, lightInfoAt, enabled, light, apply, tick, sunAt, sky, at, clear, near, zoneAt, speedMul, evalRate, expAt, fx, eclipseAt, eclipseProgress, eclipseCap, onTelegraph, emitTelegraph, emitMoverTelegraph, syncWarns, noteEvilCreep, clearEvilCreep, postHUD, updateAudio, relightRimeLantern, onLevelDone, setSurgeTension, triggers, evalTriggersForSolver: triggers ? triggers.evalForSolver : null, get counterSunOverride() { return triggers ? triggers.counterSunOverride : null; }, get evilSun() { return evilState; }, get goodSun() { return goodState; }, lastDeathKind: null, startCheck, debug };

  // Wrap def lifecycle methods ONCE per def (and supply defaults for pure-data levels)
  if (!def._v7Wrapped) {
    def._v7Wrapped = true;
    if (!def.swInit) {
      const maxSw = braziers.reduce((acc, b) => Math.max(acc, b.sw + 1), 0);
      def.swInit = () => new Array(maxSw).fill(0);
    }
    const origApply = def.apply;
    def._v7OrigApply = origApply || null;
    def.apply = (w2, K2, t, quiet, sw) => {
      if (w2.v7) w2.v7.apply(t, sw ?? w2.sw);
      if (origApply) origApply(w2, K2, t, quiet, sw);
    };
    const origTick = def.tick;
    def.tick = (w2, K2, dt, t, wallDt) => {
      if (w2.v7) w2.v7.tick(dt, t);
      if (origTick) origTick(w2, K2, dt, t, wallDt);
      if (w2.v7 && w2.v7.syncWarns) w2.v7.syncWarns();
    };
    const origReset = def.reset;
    def.reset = (w2, K2) => {
      if (origReset) origReset(w2, K2);
      else w2.sw = def.swInit(w2).slice();
      if (w2.v7) {
        for (const m of w2.v7.movers) m.livePrev = null;
        if (w2.v7._resetState) w2.v7._resetState();
        w2.v7.apply(w2.startF * w2.day, w2.sw);
      }
    };
  }
  w.v7._resetState = () => {
    eclipseTeleFired.clear();
    activeTeleKeys.clear();
    audioTeleKeys.clear();
    activeTeleLast.clear();
    audioTeleLast.clear();
    prevV7WarnKeys.clear();
    shutterRattled.clear();
    swayPrevU.clear();
    tidePrevU.clear();
    v7Warns.length = 0;
    teleAcc = 0;
    teleSimT = 0;
    teleLastClockT = null;
    evilCreepActive = false;
    if (triggers) triggers.reset();
    silenceAudioBeds();
    if (audioState.braziers > 0) { audioState.braziers = 0; callAudioHook('setBrazierChord', 0); }
    audioState.init = false;
    audioState.prevLamp = null;
    audioState.lastLampArriveT = -1e9;
    audioState.role = null;
    audioState.contAcc = 0;
    audioState.rimeRelit = false;
    audioState.orbitPulseArmed = false;
    audioState.lastF = null;
    if (evilState) {
      evilState.tintAcc = 0;
      evilState.tintCount = 0;
      if (evilState.tintMesh) { evilState.tintMesh.count = 0; evilState.tintMesh.visible = false; }
    }
    w.v7.lastDeathKind = null;
  };

  // Initial pose at startF
  apply(w.startF * w.day, def.swInit ? def.swInit(w) : []);
  return w.v7;
}

export function makeExpAt(w) {
  if (w && w.v7 && typeof w.v7.expAt === 'function') {
    return (x, z, t, sw) => w.v7.expAt(x, z, t, sw);
  }
  return () => ({ good: 0, evil: 0 });
}
