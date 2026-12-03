// Lumen L1 shade fingers (prototype, branch l1-shade-fingers).
// The ordinary shadow of a tree / rock / wall stretches into long tapering fingers that curl inward toward Foto.
// ONE triangle list per hand is both the drawn mesh and the drain test (pointInTris), so "what is drawn is what
// drains" holds by construction. Every vertex and every sample across a finger's width is checked against the same
// obstacle set (walls, fences, logs, hedges, trunks, rocks, water, lamp wards, sun patches, hold spots, steep
// terrain); a finger ends (with a tip) before it would touch one, so fingers never pass through objects.
// All coordinates are level-local XZ metres (world = local + origin).

const TAU = Math.PI * 2;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = u => u * u * (3 - 2 * u);

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

// Obstacles: { t:'c', x, z, r, id } circle | { t:'s', ax, az, bx, bz, h, id } thick segment | { t:'b', x, z, hw, hd, yaw, id } box
export function makeObstacles(list, groundAt = null, maxStep = 0.55) {
  const blockedObj = (o, x, z, pad) => {
    if (o.t === 'c') return Math.hypot(x - o.x, z - o.z) < o.r + pad;
    if (o.t === 's') return segDist(x, z, o.ax, o.az, o.bx, o.bz) < o.h + pad;
    const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), px = x - o.x, pz = z - o.z;
    const bx = c * px - s * pz, bz = s * px + c * pz;
    return Math.abs(bx) < o.hw + pad && Math.abs(bz) < o.hd + pad;
  };
  return {
    list,
    groundAt,
    maxStep,
    hitId(x, z, pad = 0.1, ignore = null) {
      for (const o of list) {
        if (ignore && o.id && ignore.includes(o.id)) continue;
        if (blockedObj(o, x, z, pad)) return o.id || o.t;
      }
      return null;
    },
    blocked(x, z, pad = 0.1, ignore = null) { return this.hitId(x, z, pad, ignore) !== null; },
    // terrain: a finger stays flat on the ground; it ends at a ledge / steep rise instead of climbing it
    steep(x0, z0, x1, z1) {
      if (!groundAt) return false;
      return Math.abs(groundAt(x1, z1) - groundAt(x0, z0)) > maxStep * Math.max(0.2, Math.hypot(x1 - x0, z1 - z0)) / 0.45;
    },
  };
}

// Out buffer: tris (x,z per vertex, 3 verts per tri), edge (per vertex: 0 at the outline, 1 on the spine), shade (telegraph 0..1)
export function makeOut() { return { tris: [], edge: [], shade: [], tips: [], lay: [], L: 0 }; }

function pushTri(out, ax, az, ea, bx, bz, eb, cx, cz, ec, sh) {
  // skip degenerate tris (zero area) so the drawn and the tested set stay identical and well-formed
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  out.tris.push(ax, az, bx, bz, cx, cz);
  out.edge.push(ea, eb, ec);
  out.shade.push(sh, sh, sh);
  const L = out.L || 0; out.lay && out.lay.push(L, L, L);
}

// Star-shaped lobe (palm / closing pool): rays from (cx, cz), starting at r0 (outside the trunk), marched until an
// obstacle, a ledge or rmax(phi). r0 = 0 gives a full fan (pool under Foto).
function buildLobe(out, cx, cz, rmaxFn, obst, ignore, sh, M = 30, r0 = 0) {
  out.L = (out.L || 0) + 1;
  const step = 0.22;
  const march = (phi) => {
    const rmax = rmaxFn(phi), dx = Math.cos(phi), dz = Math.sin(phi);
    let r = r0, px = cx + dx * r0, pz = cz + dz * r0;
    if (obst.blocked(px, pz, 0.1, ignore)) return -1;
    while (r < rmax) {
      const nr = Math.min(rmax, r + step), nx = cx + dx * nr, nz = cz + dz * nr;
      if (obst.blocked(nx, nz, 0.1, ignore) || obst.steep(px, pz, nx, nz)) break;
      r = nr; px = nx; pz = nz;
    }
    return r;
  };
  if (r0 <= 0 && obst.blocked(cx, cz, 0.1, ignore)) return;
  const R = [];
  for (let j = 0; j < M; j++) {
    const phi = j / M * TAU;
    // take the min with the half-angle neighbours so no obstacle can hide between two rays
    const a = march(phi), b = march(phi + Math.PI / M), c = march(phi - Math.PI / M);
    R.push((a < 0 || b < 0 || c < 0) ? -1 : Math.min(a, b, c));
  }
  const P = (phi, r) => [cx + Math.cos(phi) * r, cz + Math.sin(phi) * r];
  for (let j = 0; j < M; j++) {
    const k = (j + 1) % M, a0 = j / M * TAU, a1 = (j + 1) / M * TAU;
    const ra = R[j], rb = R[k];
    if (ra < 0 || rb < 0) continue;
    if (ra - r0 < 0.05 && rb - r0 < 0.05) continue;
    const ma = r0 + (ra - r0) * 0.5, mb = r0 + (rb - r0) * 0.5;
    const [ox0, oz0] = P(a0, ra), [ox1, oz1] = P(a1, rb), [mx0, mz0] = P(a0, ma), [mx1, mz1] = P(a1, mb);
    if (r0 <= 0) {
      pushTri(out, cx, cz, 1, mx0, mz0, 1, mx1, mz1, 1, sh);
    } else {
      const [ix0, iz0] = P(a0, r0), [ix1, iz1] = P(a1, r0);
      pushTri(out, ix0, iz0, 1, mx0, mz0, 1, mx1, mz1, 1, sh);
      pushTri(out, ix0, iz0, 1, mx1, mz1, 1, ix1, iz1, 1, sh);
    }
    pushTri(out, mx0, mz0, 1, ox0, oz0, 0, ox1, oz1, 0, sh);
    pushTri(out, mx0, mz0, 1, ox1, oz1, 0, mx1, mz1, 1, sh);
  }
}

// One finger: a curling, tapering strip (3 columns: left edge, spine, right edge) from (sx, sz) heading a.
// curl (rad) bends the heading toward the tip (u^2.2), so outer fingers hook inward like a grasping hand.
function buildFinger(out, sx, sz, a, len, w0, curl, obst, ignore, sh) {
  out.L = (out.L || 0) + 1;
  const ds = 0.42;
  const N = Math.max(2, Math.ceil(len / ds));
  const across = (x, z, h, w) => {
    const nx = -Math.sin(h), nz = Math.cos(h);
    return [x + nx * w * 0.5, z + nz * w * 0.5, x - nx * w * 0.5, z - nz * w * 0.5, nx, nz];
  };
  const free = (x, z, h, w) => {
    const nx = -Math.sin(h), nz = Math.cos(h);
    for (const f of [-0.5, -0.25, 0, 0.25, 0.5]) if (obst.blocked(x + nx * w * f, z + nz * w * f, 0.1, ignore)) return false;
    return true;
  };
  const width = u => w0 * Math.sqrt(Math.max(0, 1 - Math.pow(u, 1.7))) * (1 - 0.3 * u) * (1 + 0.12 * Math.sin(u * Math.PI * 2.2));
  let x = sx, z = sz, h = a;
  if (!free(x, z, h, width(0))) return false;
  let [lx, lz, rx, rz] = across(x, z, h, width(0));
  for (let k = 1; k <= N; k++) {
    const u = k / N, du = len / N;
    const nh = a + curl * Math.pow(u, 2.2);
    const nx = x + Math.cos(nh) * du, nz = z + Math.sin(nh) * du;
    const wk = k === N ? 0 : width(u);
    const okStep = free(nx, nz, nh, wk) && !obst.steep(x, z, nx, nz);
    if (!okStep || k === N) {
      // close with a tip: as far as the free space allows (0.32 m max)
      let tx = x + Math.cos(nh) * 0.32, tz = z + Math.sin(nh) * 0.32;
      if (!okStep && (obst.blocked(tx, tz, 0.1, ignore) || obst.steep(x, z, tx, tz))) { tx = x + Math.cos(nh) * 0.08; tz = z + Math.sin(nh) * 0.08; if (obst.blocked(tx, tz, 0.1, ignore)) { tx = x; tz = z; } }
      if (k === N && okStep) { tx = nx; tz = nz; }
      pushTri(out, lx, lz, 0, x, z, 1, tx, tz, 0.2, sh);
      pushTri(out, x, z, 1, rx, rz, 0, tx, tz, 0.2, sh);
      out.tips.push(tx, tz);
      return true;
    }
    const [nlx, nlz, nrx, nrz] = across(nx, nz, nh, wk);
    pushTri(out, lx, lz, 0, x, z, 1, nx, nz, 1, sh);
    pushTri(out, lx, lz, 0, nx, nz, 1, nlx, nlz, 0, sh);
    pushTri(out, x, z, 1, rx, rz, 0, nrx, nrz, 0, sh);
    pushTri(out, x, z, 1, nrx, nrz, 0, nx, nz, 1, sh);
    x = nx; z = nz; h = nh; lx = nlx; lz = nlz; rx = nrx; rz = nrz;
  }
  return true;
}

// A hand: palm lobe (the ordinary shadow) + fingers fanned around dir. H = { cx, cz, palmR, elong, dir, ignore, fingers:[{a, len, w, curl}], pool }
export function buildHand(out, H, obst) {
  const sh = H.shade ?? 0;
  const elong = H.elong ?? 0.35;
  buildLobe(out, H.cx, H.cz, phi => H.palmR * (1 + elong * Math.pow(Math.max(0, Math.cos(phi - H.dir)), 2)), obst, H.ignore || null, sh, 30, H.r0 || 0);
  for (const f of H.fingers) {
    const sr = H.palmR * (0.62 + elong * 0.5 * Math.pow(Math.max(0, Math.cos(f.a - H.dir)), 2));
    // start inside the palm so the finger is continuous with the shadow; must be on free ground
    let sx = H.cx + Math.cos(f.a) * sr, sz = H.cz + Math.sin(f.a) * sr;
    buildFinger(out, sx, sz, f.a, f.len, f.w, f.curl || 0, obst, f.ignore || null, f.shade ?? sh);
  }
  if (H.pool && H.pool.r > 0.05) buildLobe(out, H.pool.x, H.pool.z, () => H.pool.r, obst, null, H.pool.shade ?? sh, 22);
  return out;
}

// ------------------------------------------------------------------ round-5 hand (concept-20 / 21 / L1-D)
// ONE soft shadow flowing out of the tree: an egg-shaped palm that starts at the trunk (no hole, no ring) and widens
// toward the knuckle line, then FIVE long fingers whose bases touch (webbing, no spider-leg splay), each tapering to
// a ROUNDED tip and curling inward like a hand about to grab. A finger that would meet an obstacle is re-fitted to a
// shorter length (tip still rounded) instead of being cut off flat or into a spike.
const tipWidth = (u, full = 1) => {   // width factor along a finger: broad where it leaves the pool, tapering to a soft point (concept-20)
  if (u >= 1) return 0;
  if (full !== 1) u = Math.pow(u, full);   // full > 1: the finger stays broad for longer before the claw taper (closed hand); < 1: pointier
  return Math.pow(1 - Math.pow(u, 1.35), 0.85) * (1 + 0.08 * Math.sin(u * Math.PI));
};
function fingerPath(sx, sz, a, len, curl, ds) {
  const N = Math.max(3, Math.ceil(len / ds)), pts = [];
  let x = sx, z = sz;
  pts.push([x, z, a, 0]);
  for (let k = 1; k <= N; k++) {
    const u = k / N, h = a + curl * Math.pow(u, 2.0);
    x += Math.cos(h) * len / N; z += Math.sin(h) * len / N;
    pts.push([x, z, h, u]);
  }
  return pts;
}
function fingerFree(pts, w0, obst, ignore, full = 1) {
  // returns the arc fraction (0..1] that is free of obstacles / ledges across the finger's whole width
  for (let k = 0; k < pts.length; k++) {
    const [x, z, h, u] = pts[k], w = w0 * tipWidth(u, full), nx = -Math.sin(h), nz = Math.cos(h);
    for (const f of [-0.5, -0.25, 0, 0.25, 0.5]) if (obst.blocked(x + nx * w * f, z + nz * w * f, 0.1, ignore)) return k === 0 ? 0 : pts[k - 1][3];
    if (k > 0 && obst.steep(pts[k - 1][0], pts[k - 1][1], x, z)) return pts[k - 1][3];
  }
  return 1;
}
function buildFinger2(out, sx, sz, a, len, w0, curl, obst, ignore, sh, tight = false, full = 1, rcap = false) {
  const ds = 0.3;
  let L = len, pts = null;
  if (tight) {
    // cutscene: stretch to the exact free length (bisection, 3 cm) so the tip meets the edge of the light instead of
    // stopping a fraction of a step short; lo is always a free length, so the result never enters an obstacle
    pts = fingerPath(sx, sz, a, L, curl, ds);
    if (fingerFree(pts, w0, obst, ignore, full) < 1) {
      let lo = 0.5, hi = L;
      if (fingerFree(fingerPath(sx, sz, a, lo, curl, ds), w0, obst, ignore, full) < 1) return false;
      for (let it = 0; it < 12 && hi - lo > 0.01; it++) {
        const mid = (lo + hi) / 2;
        if (fingerFree(fingerPath(sx, sz, a, mid, curl, ds), w0, obst, ignore, full) >= 1) lo = mid; else hi = mid;
      }
      L = lo; pts = fingerPath(sx, sz, a, L, curl, ds);
    }
  } else for (let it = 0; it < 8; it++) {
    pts = fingerPath(sx, sz, a, L, curl, ds);
    const f = fingerFree(pts, w0, obst, ignore, full);
    if (f >= 1) break;
    if (f <= 0) return false;
    L = Math.max(0.5, L * f - 0.1);
    if (it === 7) { pts = fingerPath(sx, sz, a, L, curl, ds); if (fingerFree(pts, w0, obst, ignore, full) < 1) return false; }
  }
  out.L = (out.L || 0) + 1;
  const col = (p) => { const [x, z, h, u] = p, w = w0 * tipWidth(u, full), nx = -Math.sin(h), nz = Math.cos(h); return [x + nx * w / 2, z + nz * w / 2, x - nx * w / 2, z - nz * w / 2]; };
  let [lx, lz, rx, rz] = col(pts[0]);
  for (let k = 1; k < pts.length; k++) {
    const [x0, z0] = pts[k - 1], [x, z] = pts[k];
    if (k === pts.length - 1 && rcap) {
      // closed hand: a real round end (half-ellipse, as wide as the finger is there) instead of one long triangle that
      // ends in a point (those read as teeth under Foto)
      const h = pts[k][2], nx = -Math.sin(h), nz = Math.cos(h), hw = Math.hypot(lx - rx, lz - rz) / 2, CAP = 6;
      let px = x0, pz = z0;
      for (let j = 1; j <= CAP; j++) {
        const q = j / CAP, cx = x0 + (x - x0) * q, cz = z0 + (z - z0) * q, w = hw * Math.sqrt(Math.max(0, 1 - q * q));
        const nlx = cx + nx * w, nlz = cz + nz * w, nrx = cx - nx * w, nrz = cz - nz * w;
        pushTri(out, lx, lz, 0, px, pz, 1, cx, cz, 1, sh);
        pushTri(out, lx, lz, 0, cx, cz, 1, nlx, nlz, 0, sh);
        pushTri(out, px, pz, 1, rx, rz, 0, nrx, nrz, 0, sh);
        pushTri(out, px, pz, 1, nrx, nrz, 0, cx, cz, 1, sh);
        lx = nlx; lz = nlz; rx = nrx; rz = nrz; px = cx; pz = cz;
      }
      out.tips.push(x, z);
      break;
    }
    if (k === pts.length - 1) {   // rounded cap ends in a point of zero width: one fan triangle pair
      pushTri(out, lx, lz, 0, x0, z0, 1, x, z, 0, sh);
      pushTri(out, x0, z0, 1, rx, rz, 0, x, z, 0, sh);
      out.tips.push(x, z);
      break;
    }
    const [nlx, nlz, nrx, nrz] = col(pts[k]);
    pushTri(out, lx, lz, 0, x0, z0, 1, x, z, 1, sh);
    pushTri(out, lx, lz, 0, x, z, 1, nlx, nlz, 0, sh);
    pushTri(out, x0, z0, 1, rx, rz, 0, nrx, nrz, 0, sh);
    pushTri(out, x0, z0, 1, nrx, nrz, 0, x, z, 1, sh);
    lx = nlx; lz = nlz; rx = nrx; rz = nrz;
  }
  return true;
}

// Hand params P = { cx, cz, dir, palmLen, palmW, back, splay, fw, lens[5], curl, midCurl, ws?[5], ignore, shade }
export function handFingers(P) {
  const F = [];
  for (let i = 0; i < 5; i++) {
    const t = i / 2 - 1, at = Math.abs(t);                        // -1 .. 1 across the hand
    const off = t * P.palmW * 0.62;                               // bases overlap inside the pool (one shadow, no legs)
    const fwd = P.palmLen * (0.62 - 0.32 * t * t);                // outer fingers (claws) leave the pool further back
    const c = Math.cos(P.dir), s = Math.sin(P.dir);
    const bx = P.cx + c * fwd - s * off, bz = P.cz + s * fwd + c * off;
    const a = P.dir + t * P.splay * (at > 0.9 ? 1.3 : 1);         // outer fingers sweep wide, then hook back in
    const curl = -Math.sign(t) * Math.pow(at, 1.4) * P.curl * ((P.cm && P.cm[i]) ?? 1) + (i === 2 ? (P.midCurl || 0) : 0);   // cm: optional per-finger curl multipliers
    const w = (P.ws && P.ws[i]) || P.fw * (1 - 0.14 * at);
    F.push({ bx, bz, a, len: P.lens[i], w, curl });
  }
  return F;
}
// Closed-hand finger: a quadratic curve from its base to an explicit end point (so each fingertip can be placed
// exactly: the five tips fan out just beneath Foto as separate round lobes). bow = sideways bulge of the curve (m, away
// from the hand's axis). Re-fitted shorter (toward the base) if the ground / an obstacle gets in the way.
function bezPath(bx, bz, ex, ez, bow, latSign, dir, N = 16) {
  const dx = ex - bx, dz = ez - bz, L = Math.hypot(dx, dz) || 1;
  let nx = -dz / L, nz = dx / L;
  // bow > 0 bulges away from the hand's axis (latSign = which side of the axis the base is on), < 0 toward it
  const out = (nx * -Math.sin(dir) + nz * Math.cos(dir)) * latSign < 0 ? -1 : 1; nx *= out; nz *= out;
  const cx = (bx + ex) / 2 + nx * bow * 2, cz = (bz + ez) / 2 + nz * bow * 2;   // control point; the curve bulges by ~bow
  const pts = []; let px = bx, pz = bz;
  for (let k = 0; k <= N; k++) {
    const u = k / N, x = (1 - u) * (1 - u) * bx + 2 * u * (1 - u) * cx + u * u * ex, z = (1 - u) * (1 - u) * bz + 2 * u * (1 - u) * cz + u * u * ez;
    const h = k === 0 ? Math.atan2(2 * (cz - bz), 2 * (cx - bx)) : Math.atan2(z - pz, x - px);
    pts.push([x, z, h, u]); px = x; pz = z;
  }
  return pts;
}
function buildFingerBez(out, f, e, bow, latSign, dir, w0, obst, ignore, sh, full) {
  let pts = null, k = 1;
  for (let it = 0; it < 7; it++) {
    pts = bezPath(f.bx, f.bz, f.bx + (e[0] - f.bx) * k, f.bz + (e[1] - f.bz) * k, bow * k, latSign, dir);
    const fr = fingerFree(pts, w0, obst, ignore, full);
    if (fr >= 1) break;
    if (fr <= 0) return false;
    k = Math.max(0.25, k * fr - 0.05); if (it === 6) return false;
  }
  out.L = (out.L || 0) + 1;
  const col = (p) => { const [x, z, h, u] = p, w = w0 * tipWidth(u, full), nx = -Math.sin(h), nz = Math.cos(h); return [x + nx * w / 2, z + nz * w / 2, x - nx * w / 2, z - nz * w / 2]; };
  let [lx, lz, rx, rz] = col(pts[0]);
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1], [x, z] = pts[i];
    if (i === pts.length - 1) {   // round end (half-ellipse as wide as the finger there)
      const h = pts[i][2], nx = -Math.sin(h), nz = Math.cos(h), hw = Math.hypot(lx - rx, lz - rz) / 2, CAP = 6, len = Math.hypot(x - x0, z - z0);
      let px = x0, pz = z0;
      for (let j = 1; j <= CAP; j++) {
        const q = j / CAP, cx = x0 + (x - x0) * q, cz = z0 + (z - z0) * q, w = hw * Math.sqrt(Math.max(0, 1 - q * q));
        const nlx = cx + nx * w, nlz = cz + nz * w, nrx = cx - nx * w, nrz = cz - nz * w;
        pushTri(out, lx, lz, 0, px, pz, 1, cx, cz, 1, sh); pushTri(out, lx, lz, 0, cx, cz, 1, nlx, nlz, 0, sh);
        pushTri(out, px, pz, 1, rx, rz, 0, nrx, nrz, 0, sh); pushTri(out, px, pz, 1, nrx, nrz, 0, cx, cz, 1, sh);
        lx = nlx; lz = nlz; rx = nrx; rz = nrz; px = cx; pz = cz;
      }
      out.tips.push(x, z);
      break;
    }
    const [nlx, nlz, nrx, nrz] = col(pts[i]);
    pushTri(out, lx, lz, 0, x0, z0, 1, x, z, 1, sh); pushTri(out, lx, lz, 0, x, z, 1, nlx, nlz, 0, sh);
    pushTri(out, x0, z0, 1, rx, rz, 0, nrx, nrz, 0, sh); pushTri(out, x0, z0, 1, nrx, nrz, 0, x, z, 1, sh);
    lx = nlx; lz = nlz; rx = nrx; rz = nrz;
  }
  return true;
}
export function buildHand2(out, P, obst) {
  if (P.none) return out;   // l1-two-sun-shade: a hand with no resting shade of its own (the hedges: their normal shade is the sun-driven baseline)
  const sh = P.shade ?? 0;
  const a = P.palmLen, b = P.palmW, back = P.back ?? 0.9;
  buildLobe(out, P.cx, P.cz, (phi) => {
    const th = phi - P.dir, c = Math.cos(th), s = Math.sin(th);
    const ax = c >= 0 ? a : back, bw = c >= 0 ? b * (1 - 0.12 * c) : b * 0.7;
    return 1 / Math.sqrt((c / ax) * (c / ax) + (s / bw) * (s / bw));
  }, obst, P.ignore || null, sh, 36, 0);
  if (P.bez) { handFingers(P).forEach((f, i) => { const T = P.bez.tips[i]; if (T) buildFingerBez(out, f, T, P.bez.bows[i], i === 2 ? 0 : (i < 2 ? -1 : 1), P.dir, f.w, obst, P.ignore || null, sh, P.full || 1); }); unionEdges(out); return out; }
  for (const f of handFingers(P)) if (f.len > 0.3) buildFinger2(out, f.bx, f.bz, f.a, f.len, f.w, f.curl, obst, P.ignore || null, sh, !!P.tight, P.full || 1, !!P.rcap);
  unionEdges(out);
  return out;
}
// The pool and the five fingers overlap; each piece fades its own rim, which drew seams and stripes inside the hand
// (separate legs). Only the outline of the UNION should be soft: any rim vertex that lies inside another piece is
// interior, so it gets full strength. Grid-accelerated (runs every frame while a hand moves).
function unionEdges(out) {
  const T = out.tris, E = out.edge, Ly = out.lay, n = T.length / 6;
  if (!n) return;
  const cell = 0.75, grid = new Map();
  let x0 = Infinity, z0 = Infinity;
  for (let i = 0; i < T.length; i += 2) { if (T[i] < x0) x0 = T[i]; if (T[i + 1] < z0) z0 = T[i + 1]; }
  const key = (cx, cz) => cx * 73856 + cz;
  for (let t = 0; t < n; t++) {
    const o = t * 6;
    const ax = Math.min(T[o], T[o + 2], T[o + 4]), bx = Math.max(T[o], T[o + 2], T[o + 4]);
    const az = Math.min(T[o + 1], T[o + 3], T[o + 5]), bz = Math.max(T[o + 1], T[o + 3], T[o + 5]);
    for (let cx = Math.floor((ax - x0) / cell); cx <= Math.floor((bx - x0) / cell); cx++)
      for (let cz = Math.floor((az - z0) / cell); cz <= Math.floor((bz - z0) / cell); cz++) {
        const k = key(cx, cz); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(t);
      }
  }
  const inside = (o, x, z) => {
    const ax = T[o], az = T[o + 1], bx = T[o + 2], bz = T[o + 3], cx = T[o + 4], cz = T[o + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    const neg = d1 < -1e-7 || d2 < -1e-7 || d3 < -1e-7, pos = d1 > 1e-7 || d2 > 1e-7 || d3 > 1e-7;
    return !(neg && pos);
  };
  for (let v = 0; v < n * 3; v++) {
    if (E[v] >= 1) continue;
    const x = T[v * 2], z = T[v * 2 + 1], my = Ly[v];
    const a = grid.get(key(Math.floor((x - x0) / cell), Math.floor((z - z0) / cell)));
    if (!a) continue;
    for (const t of a) if (Ly[t * 3] !== my && inside(t * 6, x, z)) { E[v] = 1; break; }
  }
}
// The end point + sideways bulge of each curl-hand finger, in the form the closed-hand builder takes (so a curl hand can
// morph into / out of the closed hand without a jump).
export function curlSpec(P) {
  const tips = [], bows = [];
  handFingers(P).forEach((f, i) => {
    const pts = fingerPath(f.bx, f.bz, f.a, f.len, f.curl, 0.3), e = pts[pts.length - 1], m = pts[Math.floor(pts.length / 2)];
    const dx = e[0] - f.bx, dz = e[1] - f.bz, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const off = (m[0] - (f.bx + e[0]) / 2) * nx + (m[1] - (f.bz + e[1]) / 2) * nz;      // signed (left normal)
    const latSign = i === 2 ? 0 : (i < 2 ? -1 : 1), out = (nx * -Math.sin(P.dir) + nz * Math.cos(P.dir)) * latSign < 0 ? -1 : 1;
    tips.push([e[0], e[1]]); bows.push(off * out);
  });
  return { tips, bows };
}
// Fingertip targets in Foto's frame (a = metres past his feet along oak -> Foto, t = across, left finger first) -> world
export function bezTips(dir, tgt, at, bows) {
  const ux = Math.cos(dir), uz = Math.sin(dir);
  return { tips: at.map(([a, t]) => [tgt[0] + ux * a - uz * t, tgt[1] + uz * a + ux * t]), bows };
}
function lerpBez(A, B, k) { return { tips: A.tips.map((t, i) => [t[0] + (B.tips[i][0] - t[0]) * k, t[1] + (B.tips[i][1] - t[1]) * k]), bows: A.bows.map((v, i) => v + (B.bows[i] - v) * k) }; }
export function lerpHand(A, B, k) {
  const L = (x, y) => x + (y - x) * k;
  let dd = B.dir - A.dir; while (dd > Math.PI) dd -= 2 * Math.PI; while (dd < -Math.PI) dd += 2 * Math.PI;
  return { ...A, none: !!(A.none && k <= 0), grab: null, dir: A.dir + dd * k, palmLen: L(A.palmLen, B.palmLen), palmW: L(A.palmW, B.palmW), back: L(A.back ?? 0.9, B.back ?? 0.9), splay: L(A.splay, B.splay), fw: L(A.fw, B.fw),
    curl: L(A.curl, B.curl), midCurl: L(A.midCurl || 0, B.midCurl || 0), lens: A.lens.map((v, i) => L(v, B.lens[i])),
    full: L(A.full || 1, B.full || 1), cm: (A.cm || B.cm) ? [0, 1, 2, 3, 4].map(i => L((A.cm && A.cm[i]) ?? 1, (B.cm && B.cm[i]) ?? 1)) : null,
    tight: !!(A.tight || B.tight), rcap: !!(A.rcap || B.rcap), bez: (A.bez || B.bez) ? ((k > 0.985 && !B.bez) || (k <= 0 && !A.bez) ? null : lerpBez(A.bez || curlSpec(A), B.bez || curlSpec(B), k)) : null, stop: B.stop || A.stop || null,
    ws: (A.ws || B.ws) ? [0, 1, 2, 3, 4].map(i => L((A.ws && A.ws[i]) || A.fw * (1 - 0.16 * Math.abs(i / 2 - 1)), (B.ws && B.ws[i]) || B.fw * (1 - 0.16 * Math.abs(i / 2 - 1)))) : null };
}

// Fan helper: n fingers spread ±spread around dir; outer fingers curl inward (toward dir).
export function fan(dir, n, spread, lens, w, curlOuter, opts = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const a = dir + t * spread;
    const len = Array.isArray(lens) ? lens[i] : lens * (1 - 0.18 * t * t);
    const curl = -Math.sign(t) * curlOuter * Math.pow(Math.abs(t), 0.8) + (opts.twist || 0);
    out.push({ a, len, w: (Array.isArray(w) ? w[i] : w * (1 - 0.15 * Math.abs(t))), curl });
  }
  return out;
}

export function trisBBox(tris) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < tris.length; i += 2) {
    const x = tris[i], z = tris[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return [x0, z0, x1, z1];
}

// Exact point-in-triangle-list test (inclusive edges). This is THE drain test for every finger.
export function pointInTris(tris, x, z, bbox = null) {
  if (bbox && (x < bbox[0] || x > bbox[2] || z < bbox[1] || z > bbox[3])) return false;
  for (let i = 0; i < tris.length; i += 6) {
    const ax = tris[i], az = tris[i + 1], bx = tris[i + 2], bz = tris[i + 3], cx = tris[i + 4], cz = tris[i + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
    const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
    const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(neg && pos)) return true;
  }
  return false;
}

// Uniform-grid index over a triangle list (1 m cells): same triangles, faster lookup for the solver.
export function indexTris(tris, cell = 1) {
  const bbox = trisBBox(tris);
  const nx = Math.max(1, Math.ceil((bbox[2] - bbox[0]) / cell) + 1), nz = Math.max(1, Math.ceil((bbox[3] - bbox[1]) / cell) + 1);
  const cells = new Array(nx * nz);
  for (let i = 0; i < tris.length; i += 6) {
    const x0 = Math.min(tris[i], tris[i + 2], tris[i + 4]), x1 = Math.max(tris[i], tris[i + 2], tris[i + 4]);
    const z0 = Math.min(tris[i + 1], tris[i + 3], tris[i + 5]), z1 = Math.max(tris[i + 1], tris[i + 3], tris[i + 5]);
    for (let cx = Math.floor((x0 - bbox[0]) / cell); cx <= Math.floor((x1 - bbox[0]) / cell); cx++)
      for (let cz = Math.floor((z0 - bbox[1]) / cell); cz <= Math.floor((z1 - bbox[1]) / cell); cz++)
        (cells[cz * nx + cx] ||= []).push(i);
  }
  return { bbox, cell, nx, nz, cells };
}
export function pointInTrisIdx(tris, idx, x, z) {
  const b = idx.bbox;
  if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
  const c = idx.cells[Math.floor((z - b[1]) / idx.cell) * idx.nx + Math.floor((x - b[0]) / idx.cell)];
  if (!c) return false;
  for (const i of c) {
    const ax = tris[i], az = tris[i + 1], bx = tris[i + 2], bz = tris[i + 3], cx = tris[i + 4], cz = tris[i + 5];
    const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz);
    const d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz);
    const d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
    if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
  }
  return false;
}

export function trisDist(tris, x, z) {
  if (pointInTris(tris, x, z)) return 0;
  let best = Infinity;
  for (let i = 0; i < tris.length; i += 6) {
    for (let e = 0; e < 3; e++) {
      const a = i + e * 2, b = i + ((e + 1) % 3) * 2;
      const d = segDist(x, z, tris[a], tris[a + 1], tris[b], tris[b + 1]);
      if (d < best) best = d;
    }
  }
  return best;
}

// ------------------------------------------------------------------ runtime (THREE): one mesh, one draw call
// Linger timings (seconds) — generous: walking past never triggers; a reacting player always gets out.
export const FINGER_TIMING = Object.freeze({ linger: 3.0, stir: 2.4, close: 0.7, hold: 2.0, retract: 1.2, cooldown: 3.5 });

export function createShadeFingers(K, w, cfg) {
  const { THREE } = K;
  const [OX, OZ] = cfg.origin;
  const obst = cfg.obstacles;
  const T = cfg.timing || FINGER_TIMING;
  const gAt = (lx, lz) => K.groundAt(OX + lx, OZ + lz);

  // Every hand is ONE live triangle list: it is drawn from that list AND it is the zone shape the drain tests
  // ({ type: 'tris' } in def.zones / w.v7.zones). When a hand moves (grab / cutscene) the same list is rewritten in
  // both places, so drawn == drain at every frame, at rest and while grabbing.
  // cfg.sources: [{ id, zone, rest: handParams, linger, reachR, holdOK }], cfg.parts: { [zone]: { tris, edge, shade, lay } }
  const sources = cfg.sources.map(s => ({ ...s, st: 'idle', t: 0, p: 0, lingerT: 0, aim: null, target: null,
    geo: null, ypos: null, cur: s.rest, from: null, restGeo: cfg.parts[s.zone] }));

  const MAXV = 30000;
  const pos = new Float32Array(MAXV * 3), edge = new Float32Array(MAXV), shade = new Float32Array(MAXV);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3); posAttr.setUsage(THREE.DynamicDrawUsage);
  const edgeAttr = new THREE.BufferAttribute(edge, 1); edgeAttr.setUsage(THREE.DynamicDrawUsage);
  const shadeAttr = new THREE.BufferAttribute(shade, 1); shadeAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr); geo.setAttribute('aEdge', edgeAttr); geo.setAttribute('aShade', shadeAttr);
  const uni = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uCol: { value: new THREE.Color(cfg.color ?? 0x2b3a31) }, uDeep: { value: new THREE.Color(cfg.deep ?? 0x16211b) },
    uA: { value: cfg.alpha ?? 0.62 }, uTime: { value: 0 }, uEdge: { value: 0.55 },
  }]);
  const baseA = uni.uA.value;
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, fog: true, transparent: true, depthWrite: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: /* glsl */`
      attribute float aEdge; attribute float aShade; varying float vEdge; varying float vShade; varying vec2 vXZ;
      #include <fog_pars_vertex>
      void main(){ vEdge = aEdge; vShade = aShade; vec4 wp = modelMatrix * vec4(position, 1.0); vXZ = wp.xz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform vec3 uDeep; uniform float uA; uniform float uTime; uniform float uEdge; varying float vEdge; varying float vShade; varying vec2 vXZ;
      #include <fog_pars_fragment>
      void main(){
        float pulse = vShade * (0.55 + 0.45 * sin(uTime * 6.0 - length(vXZ) * 0.9));
        vec3 c = mix(uCol, uDeep, clamp(pulse, 0.0, 1.0));
        // a soft shadow: barely lighter at the outline, one even tone inside (no rim band, no black core)
        float a = uA * mix(uEdge, 1.0, smoothstep(0.0, 0.7, vEdge)) + 0.12 * clamp(pulse, 0.0, 1.0);
        gl_FragColor = vec4(c, clamp(a, 0.0, 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ShadeFingers'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = false; mesh.receiveShadow = false;
  w.group.add(mesh);

  // Wisps (Stile cutscene only, never in the closed state): a faint thread of light drawn from Foto toward the reach
  const NW = 24;
  const wispGeo = new THREE.BufferGeometry();
  const wispPos = new Float32Array(NW * 3);
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({ color: 0xd8f6ff, size: 0.12, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const wisps = new THREE.Points(wispGeo, wispMat); wisps.frustumCulled = false; wisps.name = 'ShadeFingers_Wisps'; wisps.visible = false;
  w.group.add(wisps);
  const wispSeed = Array.from({ length: NW }, () => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1, 0.35 + Math.random() * 0.4]);

  // zone shape objects this runtime keeps in sync (def zone + live v7 zone may be the same object)
  const zoneShapes = (s) => {
    const out = new Set();
    const dz = (cfg.defZones || []).find(z => z.id === s.zone); if (dz && dz.shape) out.add(dz.shape);
    const lz = w.v7 && w.v7.zones && w.v7.zones.list && w.v7.zones.list.find(z => z.id === s.zone); if (lz && lz.shape) out.add(lz.shape);
    return out;
  };
  function setGeo(s, g) {
    s.geo = g;
    // a cached rest hand (g.memo) keeps its heights / index, so swapping rest poses back and forth (solver queries at
    // different times) costs nothing after the first build
    let M = g.memo;
    if (!M) {
      const n = g.tris.length / 2, yp = new Float32Array(n);
      for (let i = 0; i < n; i++) yp[i] = gAt(g.tris[i * 2], g.tris[i * 2 + 1]);
      const ft = Float32Array.from(g.tris);
      M = { yp, bbox: g.tris.length ? trisBBox(g.tris) : null, ft, idx: g.tris.length ? indexTris(ft) : null };
      if (g.keep) g.memo = M;
    }
    s.ypos = M.yp; s.bbox = M.bbox; s.ftris = M.ft;
    for (const sh of zoneShapes(s)) { sh.type = 'tris'; sh.tris = M.ft; sh.index = M.idx; if (s.refreshFn) sh.refresh = s.refreshFn; }
  }

  // l1-two-sun-shade: a sun-driven rest pose. cfg.restFor(s) -> { key, pose } | null reads the suns the engine has applied
  // (the live frame, or the time a solver / telegraph query is asking about). A new key swaps the rest hand (built by the
  // same buildHand2, cached per key) into the drawn list AND the zone, so drawn == drain at every sun position. A hand that
  // is reaching / closing / holding / letting go keeps the rest it started from until it is back at rest.
  let restDirty = false;
  const restCache = new Map();
  function refreshRest(s) {
    if (!cfg.restFor || (cine && cine.src === s)) return false;
    if (s.st !== 'idle' && s.st !== 'cool') return false;
    const r = cfg.restFor(s);
    if (!r || r.key === s.restKey) return false;
    let m = restCache.get(s.id); if (!m) restCache.set(s.id, m = new Map());
    let g = m.get(r.key);
    if (!g) { g = makeOut(); buildHand2(g, r.pose, obst); g.keep = true; if (m.size > 800) m.clear(); m.set(r.key, g); }
    s.rest = r.pose; s.restKey = r.key; s.restGeo = g; s.cur = s.rest;
    setGeo(s, g); restDirty = true;
    return true;
  }
  if (cfg.restFor) for (const s of sources) s.refreshFn = () => refreshRest(s);
  for (const s of sources) setGeo(s, s.restGeo);   // authored rest until the first refresh (tick or a zone query)

  let count = 0;
  // No stencil in the post chain: overlaps are resolved with depth (every lobe / finger a few mm lower than the one
  // before it, depthWrite on), so each pixel of shade is darkened exactly once.
  function flush() {
    let v = 0;
    for (const s of sources) {
      const g = s.geo, yp = s.ypos;
      for (let i = 0; i < g.tris.length / 2 && v < MAXV; i++, v++) {
        const yo = 0.07 - 0.0025 * Math.min(12, (g.lay && g.lay[i]) || 0);
        pos[v * 3] = OX + g.tris[i * 2]; pos[v * 3 + 1] = yp[i] + yo; pos[v * 3 + 2] = OZ + g.tris[i * 2 + 1];
        edge[v] = g.edge[i] ?? 1; shade[v] = g.shade[i] ?? 0;
      }
    }
    count = v;
    geo.setDrawRange(0, count);
    posAttr.needsUpdate = true; edgeAttr.needsUpdate = true; shadeAttr.needsUpdate = true;
  }
  flush();

  const holdSpots = cfg.holdSpots || [];   // [[x, z, r]] — linger never accumulates here
  const inHold = (x, z) => holdSpots.some(h => Math.hypot(x - h[0], z - h[1]) < h[2]);
  let armed = false, hintShown = false;
  let cine = null;

  // ---- grab poses (hand params), all built by the same buildHand2 from the source's rest hand
  const baseDist = (R) => R.palmLen * 0.78;
  function stirPose(s, tgt) {
    const R = s.rest.grab || s.rest, dx = tgt[0] - R.cx, dz = tgt[1] - R.cz, d = Math.hypot(dx, dz), dir = Math.atan2(dz, dx);
    const reach = Math.max(1.2, d - baseDist(R));
    // the hand opens around Foto: index / ring fingers pass beside him, the middle finger stops short of him
    const splay = Math.min(R.maxSplay ?? 1.15, Math.max(R.splay, 2 * Math.asin(Math.min(0.95, 1.15 / reach))));   // maxSplay: l1-two-sun-shade hedge hands (narrow corridor), unset for every oak
    const pass = reach + 1.3, short = Math.max(1.0, reach - 1.0);
    const lens = [0, 1, 2, 3, 4].map(i => i === 2 ? short : Math.max(pass * (i === 0 || i === 4 ? 0.85 : 1), i === 2 ? 0 : R.lens[i] * 0.85));
    return { ...R, dir, splay, lens, fw: Math.max(R.fw * 1.18, 0.2 * pass), curl: Math.max(R.curl, 0.55), midCurl: 0, shade: 0.9 };
  }
  function closePose(s, tgt) {
    const R = s.rest.grab || s.rest, dx = tgt[0] - R.cx, dz = tgt[1] - R.cz, d = Math.hypot(dx, dz), dir = Math.atan2(dz, dx);
    const reach = Math.max(1.2, d - baseDist(R));
    // The closed hand (concept L1-D): the SAME five fingers, no separate pool. They fan out of the palm with lit grass
    // between them, then every finger curls in toward the spot Foto stands on: the middle finger runs to him, index / ring
    // swing wide and hook back in over him, the outer two sweep widest and hook in below. The tips converge and overlap
    // right around / just below Foto, so the ground he stands on is under one continuous shadow. Nothing runs on past him.
    // (constants tuned with a top-down raster over four hands and Foto at 4-7.5 m: five fingers readable, the 0.9 m disc around Foto covered)
    const k = Math.min(1.15, Math.max(0.97, R.fw / 1.55));
    const lens = [reach + 3.14, reach + 1.63, reach + 0.99, reach + 1.63, reach + 3.14];
    // The five fingertips are placed explicitly (Foto's frame, metres: a past his feet, t across): mid finger to his feet,
    // inner two beside him, outer two curling in from the sides. Each finger ends in its own round lobe, so the outline
    // reads as five fingers closing just beneath him, with narrow slits between them and no tail past his feet.
    return { ...R, dir, splay: 0.364, lens, ws: [1.1, 0.8, 0.9, 0.8, 1.1].map(v => v * k), fw: R.fw, full: 10, cm: [0.742, 0.974, 1, 0.974, 0.742],
      curl: 3.06, midCurl: 0, palmLen: R.palmLen + 0.146, palmW: R.palmW * 1.023, shade: 0.35,
      bez: bezTips(dir, tgt, [[0.1, -1.1], [0.2, -0.62], [0.35, 0], [0.2, 0.62], [0.1, 1.1]], [1.0, 0.3, 0, 0.3, 1.0]) };
  }
  // cutscene reach (concept L1-B): five distinct fingers stretch across the grass toward Foto, tips stopping just short
  function cinePose(s, tgt) {
    // concept L1-B: one broad pool at the oak flowing into five tapering claw fingers (same family as the spine reach),
    // aimed down the oak -> Foto line. Every finger is given more length than the ground allows; the tight fit stops each
    // one exactly at the edge of the lamp's light.
    const R = s.rest.grab || s.rest, dx = tgt[0] - R.cx, dz = tgt[1] - R.cz, d = Math.hypot(dx, dz), dir = Math.atan2(dz, dx);
    const reach = Math.max(1.2, d - baseDist(R));
    const lens = [0.9, 0.97, 1.0, 0.97, 0.9].map(k => (reach + 2.5) * k);
    // five DISTINCT claws: narrower than the gameplay reach, more splay, so lit grass shows between them; they stay broad
    // out of the pool and taper to a point (full 0.77: pointier)
    const fw = Math.max(R.fw * 0.82, 0.1 * reach);
    return { ...R, dir, splay: 0.6, lens, fw, ws: [0.85, 1.0, 1.1, 1.0, 0.85].map(k => k * fw), full: 0.77, curl: 1.0, midCurl: 0, palmLen: R.palmLen + 0.5, palmW: R.palmW * 1.15, back: R.back * 1.2, shade: 0.9, tight: true, stop: (() => { const a = ringEdgeAlong(R, dir); return a == null ? null : { a, d: dir }; })() };
  }
  // Cutscene obstacle set: the lamp-safety 'hold' circles (r 4.8, a gameplay margin) are swapped for the VISIBLE edge of
  // each lamp's light (the golden ring decal, r = lamp.r) + 5 cm, so a cutscene finger runs right up to the light and
  // stops there. Never inside it. (Gameplay hands keep the wider hold circles.)
  // distance from the hand centre along dir to the visible edge of the first lamp ring on that line (null if none)
  function ringEdgeAlong(R, dir) {
    const rings = (typeof cfg.lightRings === 'function' ? cfg.lightRings() : cfg.lightRings) || [];
    const ux = Math.cos(dir), uz = Math.sin(dir);
    let best = null;
    for (const r of rings) {
      const px = R.cx - r[0], pz = R.cz - r[1], b = px * ux + pz * uz, c = px * px + pz * pz - r[2] * r[2], disc = b * b - c;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0 && (best == null || t < best)) best = t;
    }
    return best;
  }
  let cineObstSet = null, stopSets = new Map();
  // the cutscene claws all stop on the line of the ring's near edge (a slab across the oak -> Foto direction), so the hand
  // reaches the light as one front and no finger runs on past it beside the lamp
  function cineObstStop(R, dir, along) {
    const key = along.toFixed(2) + '/' + dir.toFixed(3);
    let set = stopSets.get(key);
    if (!set) {
      const base = cineObst(), ux = Math.cos(dir), uz = Math.sin(dir), hw = 60;
      const cxs = R.cx + ux * (along + hw + 0.1), czs = R.cz + uz * (along + hw + 0.1);   // blocked() widens a box by 0.1 m: its near face sits at `along`
      set = makeObstacles(base.list.concat([{ t: 'b', x: cxs, z: czs, hw, hd: hw, yaw: -dir, id: 'cineStop' }]), base.groundAt, base.maxStep);
      stopSets.set(key, set);
    }
    return set;
  }
  function cineObst() {
    if (cineObstSet) return cineObstSet;
    const rings = (typeof cfg.lightRings === 'function' ? cfg.lightRings() : cfg.lightRings) || [];
    const list = obst.list.filter(o => !(o.id === 'hold' && rings.some(r => Math.hypot(o.x - r[0], o.z - r[1]) < 0.5)))
      .concat(rings.map(r => ({ t: 'c', x: r[0], z: r[1], r: r[2] + 0.05 - 0.1, id: 'lampLight' })));   // blocked() adds a 0.1 m pad
    cineObstSet = makeObstacles(list, obst.groundAt, obst.maxStep);
    return cineObstSet;
  }
  function build(P) { const o = makeOut(); buildHand2(o, P, P.tight ? (P.stop ? cineObstStop(P, P.stop.d, P.stop.a) : cineObst()) : obst); return o; }
  function shapeFor(s, P) {
    const lx = P.pos.x - OX, lz = P.pos.z - OZ;
    let pose;
    if (s.st === 'stir') pose = lerpHand(s.rest, (cine && cine.src === s ? cinePose : stirPose)(s, s.aim), ease(clamp01(s.p)));
    else if (s.st === 'close') {
      const A = stirPose(s, s.target), B = closePose(s, s.target);
      pose = lerpHand(A, B, ease(clamp01(s.p)));
      // the fat part of the hand (finger widths, palm) fills in a little behind the fingers, so Foto goes into shade when the
      // hand closes over him, as before
      const q = lerpHand(A, B, Math.pow(ease(clamp01(s.p)), 1.5));
      pose.ws = q.ws; pose.full = q.full; pose.palmW = q.palmW;
      const g6 = lerpHand(A, B, Math.pow(ease(clamp01(s.p)), 0.52));
      pose.lens = g6.lens; pose.bez = g6.bez;
    }
    else if (s.st === 'hold') pose = closePose(s, s.target);
    else if (s.st === 'retract') {
      const A = s.from || s.rest;
      pose = lerpHand(A, s.rest, ease(clamp01(s.p)));
      // the closed hand is longer / more curled than the old one: its grip lets go a little ahead of the draw-back, so Foto is
      // released at the same moment as before (drain timing unchanged)
      // (a far Foto lets go a little later than a near one: the long reach keeps the same drain window as before)
      const dT = s.target ? Math.hypot(s.target[0] - s.rest.cx, s.target[1] - s.rest.cz) : 6.2;
      const r = lerpHand(A, s.rest, ease(clamp01(s.p * Math.min(1.85, 1.5 - 0.664 * (dT - 6.04)))));
      pose.lens = r.lens; pose.palmLen = r.palmLen; pose.palmW = r.palmW; pose.curl = r.curl; pose.splay = r.splay; pose.ws = r.ws; pose.full = r.full; pose.cm = r.cm; pose.bez = r.bez;
    }
    else pose = s.rest;
    s.cur = pose;
    let g = (pose === s.rest) ? s.restGeo : build(pose);
    if (s.st === 'stir' && !pointInTris(s.restGeo.tris, lx, lz) && pointInTris(g.tris, lx, lz)) {
      // safety: a stirring hand never touches Foto (the warning never drains); pull the reach back until it clears him
      for (let k = 0.85; k > 0; k -= 0.15) {
        const q = lerpHand(s.rest, pose, k); g = build(q); s.cur = q;
        if (!pointInTris(g.tris, lx, lz)) break;
        g = s.restGeo; s.cur = s.rest;
      }
    }
    setGeo(s, g);
  }

  let lastOpts = {};
  let lastPos = null, fotoSpeed = 0;
  const IDLE_SPEED = 0.6;   // m/s: below this (about 10% stick) Foto counts as standing still
  function setState(s, st) {
    const prev = s.st;
    if (st === 'retract') s.from = s.cur;
    s.st = st; s.t = 0; s.p = 0;
    // release fires when the hand lets go (hold ended) or Foto escapes during the stir
    if (st === 'retract' && prev !== 'retract' && lastOpts.onRelease) lastOpts.onRelease(s);
  }

  function tick(dt, P, opts = {}) {
    lastOpts = opts;
    uni.uTime.value += dt;
    const lx = P.pos.x - OX, lz = P.pos.z - OZ;
    // Foto's horizontal speed (smoothed over ~0.15 s): linger only builds while he is idling, never while he walks past
    if (dt > 0) {
      let inst = lastPos ? Math.hypot(lx - lastPos[0], lz - lastPos[1]) / dt : 0;
      if (inst > 20) inst = 0;   // a teleport / respawn, not a walk
      fotoSpeed += (inst - fotoSpeed) * Math.min(1, dt / 0.15);
      lastPos = [lx, lz];
    }
    const idling = fotoSpeed < IDLE_SPEED;
    if (!armed && opts.arm) armed = true;
    let dirty = restDirty; restDirty = false;
    if (cfg.restFor) for (const s of sources) if (refreshRest(s)) dirty = true;
    for (const s of sources) {
      if (cine && cine.src === s) continue;
      if (s.linger === false) continue;
      const prevSt = s.st;
      const dPalm = Math.hypot(lx - s.rest.cx, lz - s.rest.cz);
      const near = dPalm < s.palmR + (s.reachR ?? 5);
      const safe = opts.lamp || inHold(lx, lz) || opts.resting || !opts.alive;
      // evilUp is the caller's "bad sun has appeared" flag (L1: ev.active && !antiSun.parked). It only
      // gates starting a new linger / stir. An in-flight stir, close, hold or retract runs to finish.
      const canLinger = armed && opts.alive && !safe && opts.evilUp !== false;
      s.t += dt;
      if (s.st === 'idle') {
        if (canLinger && near && idling) s.lingerT = (s.lingerT || 0) + dt; else s.lingerT = Math.max(0, (s.lingerT || 0) - dt * 1.5);   // moving (or away, or safe, or the bad sun is down) decays the timer, so stop-and-go never adds up
        if (s.lingerT >= T.linger) { s.lingerT = 0; s.aim = [lx, lz]; setState(s, 'stir'); if (opts.onStir) opts.onStir(s, !hintShown); hintShown = true; }
      } else if (s.st === 'stir') {
        s.p = s.t / T.stir;
        s.aim[0] += (lx - s.aim[0]) * Math.min(1, dt * 2.5); s.aim[1] += (lz - s.aim[1]) * Math.min(1, dt * 2.5);
        if (!near || safe) setState(s, 'retract');
        else if (s.t >= T.stir) { s.target = [lx, lz]; setState(s, 'close'); if (opts.onClose) opts.onClose(s); }
      } else if (s.st === 'close') {
        s.p = s.t / T.close;
        if (s.t >= T.close) setState(s, 'hold');
      } else if (s.st === 'hold') {
        if (s.t >= T.hold) setState(s, 'retract');
      } else if (s.st === 'retract') {
        s.p = s.t / T.retract;
        if (s.t >= T.retract) { s.target = null; setState(s, 'cool'); }
      } else if (s.st === 'cool') {
        if (s.t >= T.cooldown) setState(s, 'idle');
      }
      const moving = s.st === 'stir' || s.st === 'close' || s.st === 'retract' || (s.st === 'hold' && prevSt !== 'hold');
      if (moving || prevSt !== s.st) { shapeFor(s, P); dirty = true; }
    }
    if (cine) { tickCine(dt, P); dirty = true; }
    if (dirty) flush();
  }

  // Which hand covers (lx, lz) right now: the same live lists the zones hold (kept for main.js / tests).
  // is Foto under a closing / closed hand right now (cosmetic: main.js dims his glow toward 'in shade')
  function grabbed(lx, lz) {
    for (const s of sources) if ((s.st === 'close' || s.st === 'hold') && s.geo.tris.length && pointInTris(s.geo.tris, lx, lz, s.bbox)) return true;
    return false;
  }
  function dynHit(lx, lz) {
    for (const s of sources) if (s.st !== 'idle' && s.st !== 'cool' && s.geo.tris.length && pointInTris(s.geo.tris, lx, lz, s.bbox)) return s.id;
    return null;
  }

  // Rendered shadow strength at (lx, lz): the same alpha the shader gives the top-most layer there (the decal is depth
  // resolved, so overlapping fingers darken each pixel once). 0 where no live hand covers the point. Read-only, for tests.
  function alphaAt(lx, lz) {
    const sm = (e) => { const t = Math.min(1, Math.max(0, e / 0.7)); return t * t * (3 - 2 * t); };
    let best = -1, bl = 99;
    for (const s of sources) {
      if (s.st === 'idle' || s.st === 'cool') continue;
      const g = s.geo, T = g.tris;
      for (let i = 0; i < T.length / 6; i++) {
        const ax = T[i * 6], az = T[i * 6 + 1], bx = T[i * 6 + 2], bz = T[i * 6 + 3], cx = T[i * 6 + 4], cz = T[i * 6 + 5];
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-12) continue;
        const u = ((bz - cz) * (lx - cx) + (cx - bx) * (lz - cz)) / d, v = ((cz - az) * (lx - cx) + (ax - cx) * (lz - cz)) / d, w = 1 - u - v;
        if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
        const lay = (g.lay && g.lay[i * 3]) || 0;
        const e = u * (g.edge[i * 3] ?? 1) + v * (g.edge[i * 3 + 1] ?? 1) + w * (g.edge[i * 3 + 2] ?? 1);
        const al = uni.uA.value * (uni.uEdge.value + (1 - uni.uEdge.value) * sm(e));
        if (lay < bl || (lay === bl && al > best)) { bl = lay; best = al; }
      }
    }
    return Math.max(0, best);
  }
  const alphaFull = () => uni.uA.value;

  // ---------------- Stile cutscene reach (scripted: same builder, same zone, same drain test)
  function startCine(srcId, foto) {
    const s = sources.find(q => q.id === srcId);
    if (!s) return null;
    s.lingerT = 0;
    cine = { src: s, t: 0, foto: [foto[0], foto[1]], reach: 0 };
    s.st = 'stir'; s.aim = [foto[0], foto[1]]; s.t = 0; s.p = 0;
    wisps.visible = true;
    return cine;
  }
  function setCineReach(k) { if (cine) cine.reach = clamp01(k); }
  function endCine() {
    uni.uA.value = baseA; uni.uEdge.value = 0.55;
    if (!cine) return;
    const s = cine.src;
    setState(s, 'retract');
    cine = null; wisps.visible = false; wispMat.opacity = 0;
  }
  function tickCine(dt, P) {
    const s = cine.src;
    uni.uA.value = Math.min(0.86, baseA * 1.2); uni.uEdge.value = 0.88;   // cutscene shadow: a little darker, crisper outline
    cine.t += dt;
    s.st = 'stir'; s.p = cine.reach; s.aim = [cine.foto[0], cine.foto[1]];
    shapeFor(s, P);
    const tips = s.geo.tips || [];
    const fx = P.pos.x, fy = P.pos.y + 0.5, fz = P.pos.z;
    let tx = fx, tz = fz;
    if (tips.length) { let best = Infinity; for (let i = 0; i < tips.length; i += 2) { const d = Math.hypot(OX + tips[i] - fx, OZ + tips[i + 1] - fz); if (d < best) { best = d; tx = OX + tips[i]; tz = OZ + tips[i + 1]; } } }
    const ty = K.groundAt(tx, tz) + 0.1;
    const k = clamp01((cine.reach - 0.45) / 0.3);
    wispMat.opacity = 0.7 * k;
    for (let i = 0; i < NW; i++) {
      const [ph, ox, oz, sp] = wispSeed[i];
      const u = (ph + cine.t * sp) % 1;
      const sway = Math.sin(u * Math.PI) * 0.3;
      wispPos[i * 3] = fx + (tx - fx) * u + ox * sway;
      wispPos[i * 3 + 1] = fy + (ty - fy) * u + Math.sin(u * Math.PI) * 0.25;
      wispPos[i * 3 + 2] = fz + (tz - fz) * u + oz * sway;
    }
    wispGeo.attributes.position.needsUpdate = true;
  }

  function reset() {
    lastPos = null; fotoSpeed = 0;
    for (const s of sources) { s.st = 'idle'; s.t = 0; s.p = 0; s.lingerT = 0; s.target = null; s.aim = null; s.from = null; s.cur = s.rest; s.restKey = null; if (!refreshRest(s)) setGeo(s, s.restGeo); }
    armed = false; cine = null; wisps.visible = false; uni.uA.value = baseA; uni.uEdge.value = 0.55; flush();
  }

  return {
    mesh, sources, obstacles: obst, tick, dynHit, alphaAt, alphaFull, grabbed, reset, startCine, setCineReach, endCine,
    get armed() { return armed; }, arm() { armed = true; },
    get drawCount() { return count; },
    // test hooks: the exact triangles drawn right now (local XZ), straight from the GPU buffer, and per-hand lists
    drawnTris() {
      const out = [];
      for (let v = 0; v < count; v++) out.push(pos[v * 3] - OX, pos[v * 3 + 2] - OZ);
      return out;
    },
    parts() { return sources.map(s => ({ id: s.zone, src: s.id, tris: s.ftris, moving: s.st !== 'idle' && s.st !== 'cool' })); },
    rest(id) { const s = sources.find(q => q.id === id); return s ? { key: s.restKey || null, dir: s.rest.dir, cx: s.rest.cx, cz: s.rest.cz, lens: s.rest.lens.slice(), palmLen: s.rest.palmLen, tris: s.restGeo.tris.length / 6, tips: (s.restGeo.tips || []).length / 2 } : null; },
    refreshRest() { let n = 0; for (const s of sources) if (refreshRest(s)) n++; if (n) flush(); return n; },
    state() { return sources.map(s => ({ id: s.id, st: s.st, t: +s.t.toFixed(2), linger: +(s.lingerT || 0).toFixed(2), tris: s.geo.tris.length / 6 })); },
  };
}
