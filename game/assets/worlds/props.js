// Lumen — procedural low-poly props that replace engine primitives (Art; three.js r170, THREE via K).
// Dreamy pastel, soft-chunky, flat-ish shading through vertex colour; no textures beyond the kit's own stone/wood maps.
//
//   gateGeo(K, 'farm'|'sluice', [w,h,d])  timber five-bar gate / plank sluice shutter, fitted INSIDE the mover's box
//   cloudGeo(K, { sy, quality })            unit-radius cumulus built on the engine's own puff layout (shadow ~ gameplay shade)
//   latchGeos(K)                            { post, handle } for the Pasture Latch (same pivots as the old cylinder/box)
//   wallGeo(K, w, args, quality)            the movers.js mazeWalls hook: dry-stone fences, hewn-block shade walls, logs, slabs.
//                                           Every piece stays inside the collider box; returns null to keep the plain box.
//   upgradeL1Props(K, w, quality)           one-shot swap of gate/cloud/latch visuals once attachV7 has built them.
//
// All geometry carries position/normal/uv/color so K.mergeGeos and the walls' shared material keep working.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// tiny deterministic RNG per prop so models are stable across loads
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// sRGB hex -> linear rgb triple (vertex colours are linear)
function lin(THREE, hex, mul = 1) { const c = new THREE.Color(hex); return [c.r * mul, c.g * mul, c.b * mul]; }
function paint(THREE, g, rgb) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = rgb[0]; a[i * 3 + 1] = rgb[1]; a[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function ensureUv(THREE, g) { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }
function box(K, w, h, d, x, y, z, rgb, o = {}) {
  const { THREE } = K; const g = K.boxGeo(w, h, d, o.uvS ?? 2.5);
  if (o.uvSt) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.uvSt[0], uv.getY(i) * o.uvSt[1]); }
  if (o.uvOff) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + o.uvOff[0], uv.getY(i) + o.uvOff[1]); }
  if (o.rz) g.rotateZ(o.rz); if (o.rx) g.rotateX(o.rx); if (o.ry) g.rotateY(o.ry);
  g.translate(x, y, z); return paint(THREE, g, rgb);
}
function tris(g) { return (g.index ? g.index.count : g.attributes.position.count) / 3; }

// ---------------------------------------------------------------- gates
export function gateGeo(K, kind, size) {
  const { THREE } = K; const [W, H, D] = size; const parts = []; const r = rng(hashStr(kind));
  const y0 = -H / 2;
  if (kind === 'sluice') {
    // plank shutter: vertical boards, two iron bands, a head beam and a weed line at the foot
    const board = 0xb59a8c, n = 9, bw = (W - 0.06) / n, bd = Math.min(0.2, D * 0.3);
    for (let i = 0; i < n; i++) {
      const v = 0.86 + r() * 0.22, hj = r() * 0.06;
      parts.push(box(K, bw - 0.035, H - 0.32 - hj, bd, -W / 2 + 0.03 + bw * (i + 0.5), y0 + (H - 0.32 - hj) / 2, 0,
        lin(THREE, board, v), { uvS: 1.2, uvOff: [r(), r()] }));
    }
    const iron = lin(THREE, 0x4a4256);
    for (const yy of [0.28, 0.66]) parts.push(box(K, W - 0.02, 0.13, bd + 0.06, 0, y0 + H * yy, 0, iron));
    parts.push(box(K, W, 0.26, Math.min(D, bd + 0.16), 0, H / 2 - 0.13, 0, lin(THREE, 0x8f7a74)));        // head beam
    for (const sx of [-1, 1]) parts.push(box(K, 0.16, 0.3, D, sx * (W / 2 - 0.08), H / 2 - 0.3, 0, iron));   // beam shoes (full slot depth)
    for (const sx of [-1, 1]) parts.push(box(K, 0.18, 0.16, D, sx * (W / 2 - 0.09), y0 + 0.08, 0, iron));    // sill shoes
    parts.push(box(K, W - 0.04, 0.34, bd + 0.02, 0, y0 + 0.2, 0, lin(THREE, 0x6f9a7a)));                 // weed/algae line
    for (let i = 0; i < 6; i++) parts.push(box(K, 0.06, 0.06, bd + 0.08, -W / 2 + 0.4 + i * (W - 0.8) / 5, y0 + H * 0.28, 0, lin(THREE, 0x6a6276))); // rivets
  } else {
    // five-bar field gate: hanging + shutting stiles, five rails, diagonal brace, mid strut, iron hinge straps, latch
    const wood = 0xb08a66, dark = 0x8f6c50, iron = lin(THREE, 0x3f3848);
    const st = 0.2, sd = Math.min(D, 0.2);
    parts.push(box(K, st, H, sd, -W / 2 + st / 2, 0, 0, lin(THREE, dark, 0.95)));
    parts.push(box(K, st * 0.85, H - 0.18, sd * 0.9, W / 2 - st * 0.42, -0.09, 0, lin(THREE, dark, 1.05)));
    const railW = W - st * 1.8, rx = -W / 2 + st + railW / 2 - 0.02;
    const ys = [0.2, 0.42, 0.62, 0.8, 0.95];
    ys.forEach((f, i) => { const top = i === ys.length - 1; const rh = top ? 0.17 : 0.12;
      parts.push(box(K, railW, rh, top ? 0.13 : 0.085, rx, y0 + (H - 0.1) * f, 0, lin(THREE, wood, 0.9 + r() * 0.2), { uvS: 1.5, uvOff: [r(), r()] })); });
    const bx0 = -W / 2 + st, by0 = y0 + (H - 0.1) * 0.2, bx1 = W / 2 - st, by1 = y0 + (H - 0.1) * 0.95;
    const bl = Math.hypot(bx1 - bx0, by1 - by0), ang = Math.atan2(by1 - by0, bx1 - bx0);
    parts.push(box(K, bl, 0.11, 0.07, (bx0 + bx1) / 2, (by0 + by1) / 2, 0.075, lin(THREE, wood, 0.85), { rz: ang, uvS: 1.5 }));
    parts.push(box(K, 0.1, (H - 0.1) * 0.75, 0.07, -0.25, y0 + (H - 0.1) * 0.575, -0.075, lin(THREE, wood, 0.92)));
    for (const f of [0.42, 0.95]) parts.push(box(K, 0.9, 0.06, 0.1, -W / 2 + 0.55, y0 + (H - 0.1) * f, 0, iron));
    parts.push(box(K, 0.08, 0.22, 0.16, W / 2 - 0.25, y0 + (H - 0.1) * 0.8, 0, lin(THREE, 0xd7a94e)));   // brass latch (readable)
    for (const sx of [-1, 1]) parts.push(box(K, 0.3, 0.14, D, sx * (W / 2 - 0.15), y0 + 0.07, 0, lin(THREE, 0xa49cb2)));   // stone sill blocks (full slot depth)
  }
  const g = K.mergeGeos(parts); g.computeBoundingSphere(); g.userData.tris = tris(g); return g;
}

// ---------------------------------------------------------------- clouds
// Built on movers.js buildCloudPuffs' layout so the visible shadow matches the gameplay shade puffs.
export function cloudGeo(K, o = {}) {
  const { THREE } = K; const sy = o.sy ?? 0.35, puffs = Math.max(1, o.puffs ?? 5), hi = o.quality !== 'low';   // mobile uses the full body: clouds pass overhead and read faceted when coarse
  const defs = [{ ox: 0, oy: 0, oz: 0, pr: 0.72 }]; const ring = puffs - 1;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + 0.35, dist = 0.46 + 0.08 * (i % 2), pr = 0.48 + 0.1 * ((i + 1) % 2);
    defs.push({ ox: Math.cos(a) * dist, oy: ((i % 2) ? 0.1 : -0.06) * sy, oz: Math.sin(a) * dist, pr });
  }
  // cumulus crown: small puffs riding the top of the big ones (inside the footprint -> no shadow change)
  const crown = [[0.18, 0.5, 0.1, 0.36], [-0.28, 0.42, -0.12, 0.3], [0.05, 0.4, -0.34, 0.28], [-0.1, 0.44, 0.32, 0.27]];
  // shade-recolour (Dec 3): neutral warm-white top and a pale grey-green belly (was lilac), so the L1 cloud never reads violet
  const top = lin(THREE, 0xffffff), belly = lin(THREE, 0xdde3da), rim = lin(THREE, 0xfff3e6);
  const yS = sy * 1.4, floor = -0.16;      // flat-ish base, like a fair-weather cumulus
  const parts = [];
  // UV spheres, not icospheres: a round silhouette instead of a 10-sided one (the old 80-tri bodies read as hard-edged octagons
  // seen from below). The base is squashed smoothly (0.35, was a 0.18 crease) so the underside is a soft dome, not a flat plate.
  const add = (cx, cy, cz, pr, seg, rings) => {
    const g = new THREE.SphereGeometry(pr, seg, rings); g.scale(1, yS, 1);
    const P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {      // smooth ellipsoid normals (soft, not faceted)
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = x, ny = y / (yS * yS), nz = z, l = Math.hypot(nx, ny, nz) || 1;
      N.setXYZ(i, nx / l, ny / l, nz / l); P.setXYZ(i, x + cx, y + cy, z + cz);
    }
    for (let i = 0; i < P.count; i++) {
      let y = P.getY(i);
      if (y < floor) { P.setY(i, floor + (y - floor) * 0.35); N.setXYZ(i, N.getX(i) * 0.55, N.getY(i) * 0.6 - 0.4, N.getZ(i) * 0.55); const l = Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) || 1; N.setXYZ(i, N.getX(i) / l, N.getY(i) / l, N.getZ(i) / l); y = P.getY(i); }
      const t = clamp((y - floor) / (0.55 * yS + 0.2), 0, 1), e = clamp(1 - Math.abs(N.getY(i)), 0, 1) * 0.35;
      for (let k = 0; k < 3; k++) C[i * 3 + k] = belly[k] + (top[k] - belly[k]) * Math.pow(t, 0.7) + (rim[k] - top[k]) * e * t;
    }
    N.needsUpdate = true; g.setAttribute('color', new THREE.BufferAttribute(C, 3)); ensureUv(THREE, g);
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  // high/mobile: 5 x 144 + 4 x 42 = 888 tris; low (LOD1): 5 x 64 + 4 x 20 = 400 (was 480 / 180: octagon silhouettes)
  for (const d of defs) add(d.ox, d.oy, d.oz, d.pr, hi ? 12 : 8, hi ? 7 : 5);
  for (const c of crown) add(c[0], c[1] * yS, c[2], c[3], hi ? 7 : 5, hi ? 4 : 3);
  const g = K.mergeGeos(parts); g.computeBoundingSphere(); g.userData.tris = tris(g); return g;
}

// ---------------------------------------------------------------- Pasture Latch
export function latchGeos(K) {
  const { THREE } = K; const post = [], handle = [];
  post.push(box(K, 0.2, 1.12, 0.2, 0, 0, 0, lin(THREE, 0xffffff, 1.0), { uvS: 0.8 }));
  const cap = new THREE.ConeGeometry(0.2, 0.16, 4, 1); cap.rotateY(Math.PI / 4); cap.translate(0, 0.64, 0); ensureUv(THREE, cap); paint(THREE, cap, lin(THREE, 0xffffff, 1.15)); post.push(cap);
  post.push(box(K, 0.26, 0.09, 0.26, 0, 0.36, 0, lin(THREE, 0x8a7c96, 1.2)));            // iron collar the lever pivots in
  post.push(box(K, 0.3, 0.12, 0.3, 0, -0.52, 0, lin(THREE, 0xffffff, 0.8)));             // foot
  handle.push(box(K, 0.07, 0.62, 0.07, 0, -0.04, 0, [1, 1, 1]));
  const knob = new THREE.IcosahedronGeometry(0.075, 1); knob.translate(0, 0.3, 0); ensureUv(THREE, knob); paint(THREE, knob, [1.15, 1.1, 1.0]); handle.push(knob.toNonIndexed());
  handle.push(box(K, 0.12, 0.06, 0.12, 0, -0.33, 0, [0.7, 0.62, 0.55]));
  return { post: K.mergeGeos(post), handle: K.mergeGeos(handle) };
}

// ---------------------------------------------------------------- walls hook (movers.js mazeWalls)
// args: { spec, segIndex, w (thickness, local x), h (segH, local y, centred), d (length, local z), y0, cx, cz, yaw } (world)
// Colours here are multipliers around 1.0: mazeWalls tints them by the wall's own colour.
function stoneCourses(K, W, H, D, q, o, seed, base) {
  const { THREE } = K; const r = rng(seed); const parts = [];
  const low = q === 'low';
  const len = low ? o.lenLow : o.len, ch = low ? o.chLow : o.ch;
  const gap = o.gap ?? 0.06, inset = o.inset ?? 0.03;
  const mul = (m, wv = 0) => [base[0] * m * (1 + wv), base[1] * m, base[2] * m * (1 - wv * 0.5)];
  // dark core so the joints read as shadowed mortar (inset a hair so the stones own the silhouette)
  parts.push(box(K, W - 0.08, H - 0.02, D - 0.04, 0, -0.01, 0, mul(0.38)));
  let y = -H / 2;
  const topY = H / 2;
  let row = 0;
  while (y < topY - 0.02) {
    let hRow = ch[0] + r() * (ch[1] - ch[0]);
    if (topY - (y + hRow) < ch[0] * 0.6) hRow = topY - y;          // last course fills to the exact collider top
    let z = -D / 2 + (row % 2 ? -len[0] * 0.5 * r() : 0);
    while (z < D / 2 - 0.01) {
      let l = len[0] + r() * (len[1] - len[0]); let z0 = Math.max(z, -D / 2), z1 = Math.min(z + l, D / 2);
      if (D / 2 - z1 < len[0] * 0.4) z1 = D / 2;
      const sl = z1 - z0 - gap; if (sl > 0.08) {
        const tIn = r() * inset, sh = hRow - gap - (y + hRow >= topY - 1e-4 ? r() * 0.05 : 0);
        const v = 0.72 + r() * 0.56, warm = (r() - 0.5) * 0.12;
        parts.push(box(K, W - 2 * tIn, sh, sl, (r() - 0.5) * tIn, y + gap / 2 + sh / 2, (z0 + z1) / 2,
          mul(v, warm), { uvOff: [r() * 3, r() * 3], uvS: o.uvS ?? 2.0 }));
      }
      z = z1;
    }
    y += hRow; row++;
  }
  return parts;
}
// Fence_Meadow (ORBIT-L1): 2.4 m close-boarded paling on a low stone footing, posts every ~2.1 m.
//   per 2.1 m section: high ~170 tris (<= 400), low ~96 (<= 150). Fills the collider box to its exact top.
function palingFence(K, W, H, D, q, a, seed) {
  const { THREE } = K; const r = rng(seed); const parts = []; const low = q === 'low' || q === 'mobile';
  const nSec = Math.max(1, Math.round(D / 2.1)), sec = D / nSec, nPal = low ? 5 : 9;
  const wood = lin(THREE, 0xc7a88a), post = lin(THREE, 0x9c7c62), rail = lin(THREE, 0xb08f72), stone = lin(THREE, 0xb9b1c4);
  const topY = H / 2, botY = -H / 2;
  const gLocal = (zl) => a.ground ? a.ground(zl) - (a.y0 + H / 2) : botY + 0.5;
  for (let i = 0; i < nSec; i++) {
    const z0 = -D / 2 + i * sec, zc = z0 + sec / 2;
    const g = Math.min(gLocal(zc), gLocal(z0 + 0.1), gLocal(z0 + sec - 0.1));
    const footTop = clamp(g + 0.5, botY + 0.3, topY - 1.0);
    const fh = footTop - botY;
    const sv = 0.85 + r() * 0.3;
    parts.push(box(K, W, fh, sec - (a.fullEnds ? 0 : 0.04), 0, botY + fh / 2, zc, stone.map(c => c * sv), { uvOff: [r() * 3, r() * 3], uvS: 1.4 }));
    if (!low) { const sv2 = 0.8 + r() * 0.3; parts.push(box(K, W - 0.02, 0.14, sec * 0.55, 0, footTop - 0.05, zc + (r() - 0.5) * sec * 0.3, stone.map(c => c * sv2), { uvS: 1.2 })); }
    // post at the section start (last section also closes)
    const ph = topY - footTop;
    for (const pz of (i === nSec - 1 ? [z0 + 0.09, z0 + sec - 0.09] : [z0 + 0.09])) parts.push(box(K, 0.2, ph, 0.18, 0, footTop + ph / 2, pz, post, { uvSt: [0.08, 0.05] }));
    for (const ry of (low ? [0.55] : [0.25, 0.8])) parts.push(box(K, 0.08, 0.12, sec - 0.12, -W / 2 + 0.06, footTop + ph * ry, zc, rail, { uvSt: [0.05, 0.3] }));
    const pw = (sec - 0.24) / nPal;
    for (let k = 0; k < nPal; k++) {
      const v = 0.82 + r() * 0.3, hj = r() * 0.07, phk = ph - hj;
      parts.push(box(K, 0.07, phk, pw - 0.035, 0.03, footTop + phk / 2, z0 + 0.15 + pw * (k + 0.5), wood.map(c => c * v), { uvSt: [0.06, 0.05], uvOff: [r(), r()] }));
    }
  }
  return parts;
}
function logParts(K, W, H, D, q, a, seed, base) {
  const { THREE } = K; const r = rng(seed); const parts = []; const radial = q === 'low' ? 7 : q === 'mobile' ? 8 : 11;
  const rad = Math.min(W, 0.8) * 0.48; const n = D > 12 ? 2 : 1; const segL = D / n;
  for (let i = 0; i < n; i++) {
    const r0 = rad * (0.92 + r() * 0.1), r1 = r0 * (0.82 + r() * 0.08), L = segL - 0.08;
    const cy = H / 2 - r0, cz = -D / 2 + segL * (i + 0.5), cx = (r() - 0.5) * Math.max(0, W - 2 * r0) * 0.6;
    const g = new THREE.CylinderGeometry(r1, r0, L, radial, 1, false); g.rotateX(Math.PI / 2);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2.2, uv.getY(k) * L / 9);
    const P = g.attributes.position, C = new Float32Array(P.count * 3), N = g.attributes.normal;
    for (let k = 0; k < P.count; k++) {
      const cap = Math.abs(N.getZ(k)) > 0.9; const ring = Math.hypot(P.getX(k), P.getY(k));
      const v = cap ? 1.9 - 0.5 * (ring / r0) : 0.85 + 0.25 * (0.5 + 0.5 * Math.sin(k * 2.3));
      C[k * 3] = base[0] * v * (cap ? 1.05 : 1); C[k * 3 + 1] = base[1] * v * (cap ? 0.98 : 1); C[k * 3 + 2] = base[2] * v * (cap ? 0.85 : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.translate(cx, cy, cz); parts.push(g);
    // chocks under the ends where the bank falls away (inside the collider box)
    if (a.ground) {
      for (const e of [-1, 1]) {
        const zz = cz + e * (L / 2 - 0.5), gy = a.ground(zz) - (a.y0 + H / 2);       // ground height in local y
        const gapH = (cy - r0) - gy; if (gapH > 0.12) parts.push(box(K, Math.min(W, 0.9), gapH + 0.25, 0.7, cx, gy - 0.1 + (gapH + 0.25) / 2, zz, lin(THREE, 0xa7a0b4)));
      }
    }
  }
  return parts;
}
function slabParts(K, W, H, D, q, seed, base) {
  const r = rng(seed); const parts = []; const len = q === 'low' ? [1.6, 2.4] : [0.9, 1.6];
  parts.push(box(K, W - 0.06, H - 0.04, D - 0.04, 0, -0.02, 0, base.map(c => c * 0.5)));
  let z = -D / 2;
  while (z < D / 2 - 0.01) {
    let z1 = Math.min(D / 2, z + len[0] + r() * (len[1] - len[0])); if (D / 2 - z1 < 0.5) z1 = D / 2;
    const top = r() * 0.03, v = 0.88 + r() * 0.26, wIn = r() * 0.05;
    parts.push(box(K, W - wIn * 2, H - top, z1 - z - 0.05, 0, -top / 2, (z + z1) / 2, [base[0] * v, base[1] * v * 0.99, base[2] * v * 1.02], { uvOff: [r() * 3, r() * 3], uvS: 1.6 }));
    z = z1;
  }
  return parts;
}
export const WALL_STYLES = {
  fences:        { style: 'paling' },
  cairnEave:     { style: 'blocks', len: [1.0, 1.8], lenLow: [1.6, 2.6], ch: [0.55, 0.8], chLow: [0.8, 1.2] },
  spineWall:     { style: 'blocks', len: [1.1, 2.0], lenLow: [1.8, 3.0], ch: [0.6, 0.9], chLow: [1.0, 1.4] },
  eastRidgeWall: { style: 'blocks', len: [1.4, 2.6], lenLow: [2.4, 3.6], ch: [0.8, 1.2], chLow: [1.3, 1.9] },
  leeMonolith:   { style: 'blocks', len: [1.2, 2.2], lenLow: [2.0, 3.0], ch: [0.7, 1.1], chLow: [1.2, 1.8] },
  jumpLogs:      { style: 'log' },
  spineStepA:    { style: 'slab' }, spineStepB: { style: 'slab' }, spineStepC: { style: 'slab' },
  // westEscarpment: kept as the plain box (buried in the west ridge; never worth 30k tris)
};
export function makeWallHook(K, w, quality) {
  quality = quality === 'high' ? 'high' : 'low';   // Mobile walls use the Low cut (static, seen at walking distance)
  const stats = { pieces: 0, tris: 0, byId: {} };
  const hook = (a) => {
    const id = a.spec && a.spec.id; const st = WALL_STYLES[id]; if (!st) return null;
    const seed = hashStr(id + ':' + (a.segIndex ?? 0));
    if (w.terrain && a.cx != null) { const sx = Math.sin(a.yaw || 0), cz = Math.cos(a.yaw || 0); a.ground = (zl) => w.terrain.groundAt(a.cx + sx * zl, a.cz + cz * zl); }
    let parts;
    // absolute linear colours from the wall's own data colour (mazeWalls skips its flat tint for userData.artAbsolute)
    const base = lin(K.THREE, a.spec.color ?? 0xb8aea0, st.lift ?? 1.25);
    if (st.style === 'log') parts = logParts(K, a.w, a.h, a.d, quality, a, seed, lin(K.THREE, a.spec.color ?? 0x6d4e37, 1.15));
    else if (st.style === 'slab') parts = slabParts(K, a.w, a.h, a.d, quality, seed, base);
    else if (st.style === 'paling') parts = palingFence(K, a.w, a.h, a.d, quality, a, seed);
    else parts = stoneCourses(K, a.w, a.h, a.d, quality, st, seed, base);
    const g = K.mergeGeos(parts); g.userData.artAbsolute = true; const t = tris(g);
    stats.pieces += parts.length; stats.tris += t; stats.byId[id] = (stats.byId[id] || 0) + t;
    return g;
  };
  hook.stats = stats;
  return hook;
}

// ---------------------------------------------------------------- one-shot visual upgrade after attachV7
export function upgradeL1Props(K, w, quality) {
  const { THREE } = K; const out = { gates: [], clouds: 0, latch: false, tris: {} };
  const movers = (w.v7 && w.v7.movers) || [];
  let woodMat = null;
  for (const m of movers) {
    if (m.kind === 'wall' && m.mesh && m.mesh.isMesh && (m.id === 'pastureGate' || m.id === 'sluiceGate') && !m.artModel) {
      const size = m.target.size || [4, 2, 0.6];
      const g = gateGeo(K, m.id === 'sluiceGate' ? 'sluice' : 'farm', size);
      if (!woodMat) woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.86, map: K.tex.wood || null });
      const tint = new THREE.Color(m.target.color ?? 0x8e867c);
      // keep the level's colour identity (pasture brown / sluice violet-grey) but lift it toward pastel
      const mat = woodMat.clone(); mat.color.copy(tint).lerp(new THREE.Color(1, 1, 1), 0.55);
      m.mesh.geometry.dispose(); m.mesh.geometry = g; m.mesh.material = mat;
      out.gates.push(m.id); out.tris[m.id] = g.userData.tris;
    }
  }
  const ims = new Set(movers.filter(m => m.cloudInst).map(m => m.cloudInst.im));
  for (const im of ims) {
    if (im.userData && im.userData.artNode) continue;   // a Cloud_Puff GLB is batched by the engine hook
    const g = cloudGeo(K, { sy: 0.35, puffs: 5, quality });
    const old = im.material;
    im.geometry.dispose(); im.geometry = g;
    im.material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, emissive: old.emissive ? old.emissive.clone() : 0x9aa8c0,
      emissiveIntensity: old.emissiveIntensity ?? 0.3, flatShading: false });
    out.clouds += im.count; out.tris.cloud = g.userData.tris;
  }
  if (w._pastureHandle && w._pastureHandle.parent) {
    const lg = latchGeos(K); const post = w._pastureHandle.parent.children.find(c => c !== w._pastureHandle && c.isMesh);
    if (post) { post.geometry.dispose(); post.geometry = lg.post; if (post.material && !post.material.vertexColors) { post.material = post.material.clone(); post.material.vertexColors = true; } }
    w._pastureHandle.geometry.dispose(); w._pastureHandle.geometry = lg.handle;
    const hm = w._pastureHandle.material.clone(); hm.vertexColors = true; w._pastureHandle.material = hm;
    out.latch = true; out.tris.latch = tris(lg.post) + tris(lg.handle);
  }
  out.tint = softenEvilTint(K, w.v7 && w.v7.evilSun && w.v7.evilSun.tintMesh);
  return out;
}

// ---------------------------------------------------------------- dressing riding the walls' merged mesh (0 extra draw calls)
// Hedge_Row along the outside of the ink hedges, ink reeds + flat stones around every static ink pit (breaks the hard
// rectangle), bank stones + reeds along the brook and sluice ditch. Decorative: cast:false, occlude:false, no collider.
// zones: L1 def.zones (local coords); waters: [{x,z,w,d}] local; origin [OX,OZ]. Returns () => [geometry...] in world space.
function blob(K, rx, ry, rz, det, x, y, z, rgbTop, rgbBot) {
  const { THREE } = K; const g = new THREE.IcosahedronGeometry(1, det); const P = g.attributes.position, N = g.attributes.normal;
  const C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i), py = P.getY(i), pz = P.getZ(i); const l = Math.hypot(px / rx, py / ry, pz / rz) || 1;
    N.setXYZ(i, px / (rx * l), py / (ry * l), pz / (rz * l));
    const t = clamp(py * 0.5 + 0.5, 0, 1); for (let k = 0; k < 3; k++) C[i * 3 + k] = rgbBot[k] + (rgbTop[k] - rgbBot[k]) * t;
    P.setXYZ(i, px * rx + x, py * ry + y, pz * rz + z);
  }
  g.normalizeNormals(); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); ensureUv(THREE, g);
  // squash the stone/leaf texture into a fine mottle
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
  return g;
}
function reed(K, x, y, z, h, rgb, lean, yaw) {
  const { THREE } = K; const g = new THREE.ConeGeometry(0.05, h, 3, 1, true); g.translate(0, h / 2, 0);
  g.rotateZ(lean); g.rotateY(yaw); g.translate(x, y, z); ensureUv(THREE, g); return paint(THREE, g, rgb);
}
// ---------------------------------------------------------------- water edges (L1.json waterEdges): foam, stones, reeds
// Valid x intervals of [x0, x1] once the keepClear zone [c0, c1] (widened by `pad` on each side) is removed.
function clearIntervals(x0, x1, keep, pad) {
  if (!keep) return [[x0, x1]];
  const a = keep[0] - pad, b = keep[1] + pad, out = [];
  if (a > x0) out.push([x0, Math.min(a, x1)]);
  if (b < x1) out.push([Math.max(b, x0), x1]);
  return out;
}
// Rock_A / Rock_B kit stones along both faces: [{node, x, y, z, yaw, sx, sy, sz}] in WORLD coordinates for buildMergedDressing
// (shared "Rocks" material bucket: 0 extra draw calls, cast:false, no collider). Footprints never enter keepClear (centres are
// pushed out by the stone's half width, or the stone is dropped), y snaps to the heightfield (groundAt) minimum under the footprint.
const ROCK_HALF = { Rock_A: [1.61, 1.49], Rock_B: [1.52, 1.24] };   // unit-scale footprint half extents (x, z) of the kit nodes
const ROCK_H = { Rock_A: 2.26, Rock_B: 1.9 };                        // unit-scale heights
export function waterEdgeStones(edges, origin, sampleH, quality, seed = 0x5707e) {
  const [OX, OZ] = origin; const r = rng(seed); const out = [];
  for (const e of edges) {
    const st = e.stones; if (!st) continue;
    const kit = st.kit && st.kit.length ? st.kit : ['Rock_A', 'Rock_B'], sc = st.scale || [0.45, 0.7], jit = st.jitter ?? 0.35;
    for (const row of st.rows || []) {
      for (let x = st.x0; x <= st.x1 + 1e-6; x += st.step) {
        const node = kit[Math.floor(r() * kit.length) % kit.length], s = sc[0] + r() * (sc[1] - sc[0]);
        const hx = ROCK_HALF[node][0] * s * 0.82, hz = ROCK_HALF[node][1] * s * 0.82;   // 0.82: rocks taper, effective footprint
        let px = x + (r() * 2 - 1) * jit, pz = row.z + (r() * 2 - 1) * jit;
        if (st.keepClear && px + hx > st.keepClear[0] && px - hx < st.keepClear[1]) {      // footprint would enter the clear zone
          const c = (st.keepClear[0] + st.keepClear[1]) / 2, side = px < c ? -1 : 1;
          const nx = side < 0 ? st.keepClear[0] - hx - 0.05 : st.keepClear[1] + hx + 0.05;
          if (Math.abs(nx - px) > 0.8) continue; px = nx;
        }
        if (px < st.x0 - 0.5 || px > st.x1 + 0.5) continue;
        const yaw = r() * Math.PI * 2, hCap = (st.maxH ?? 0.7) * (0.65 + r() * 0.35);   // low-profile: the water must stay readable from 12+ m (hazard visible 2.5-3 s ahead)
        let hMin = 1e9; for (const [ox, oz] of [[0, 0], [hx, 0], [-hx, 0], [0, hz], [0, -hz]]) hMin = Math.min(hMin, sampleH(OX + px + ox, OZ + pz + oz));
        out.push({ node, x: OX + px, y: hMin - 0.06, z: OZ + pz, yaw, sx: s, sy: Math.min(s, hCap / ROCK_H[node]), sz: s });
      }
    }
  }
  return out;
}
// Grass_Tall reeds. High = the whole kit tuft (27 blades); Mobile every 2nd blade; Low every 3rd (same model, fewer blades).
// Baked into the no-cast walls mesh with collapsed UVs + painted vertex colours (the shared stone map only tints them).
let _tallBlades = null;
function tallBlades(K) {
  if (_tallBlades && _tallBlades.lib === K.lib) return _tallBlades;
  const p = K.lib && K.lib.has && K.lib.has('Grass_Tall') && K.lib._parts ? K.lib._parts('Grass_Tall')[0] : null;
  if (!p) return (_tallBlades = { lib: K.lib, comps: null });
  const g = p.geo, P = g.attributes.position, I = g.index, nv = P.count, par = Array.from({ length: nv }, (_, i) => i);
  const f = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const cnt = I ? I.count : nv;
  for (let i = 0; i < cnt; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; par[f(a)] = f(b); par[f(b)] = f(c); }
  const roots = new Map(); for (let i = 0; i < nv; i++) { const k = f(i); if (!roots.has(k)) roots.set(k, roots.size); }
  const comp = new Int32Array(nv); for (let i = 0; i < nv; i++) comp[i] = roots.get(f(i));
  return (_tallBlades = { lib: K.lib, comp, n: roots.size, p });
}
function waterEdgeReeds(K, e, quality, OX, OZ, gAt, r) {
  const { THREE } = K, rd = e.reeds; if (!rd || !rd.count) return [];
  const st = e.stones || {}, x0 = st.x0 ?? -9, x1 = st.x1 ?? 9, zs = rd.z || [], T = tallBlades(K), out = [];
  const iv = clearIntervals(x0, x1, st.keepClear, 0.45), total = iv.reduce((a, b) => a + (b[1] - b[0]), 0);
  const keepEvery = quality === 'high' ? 1 : quality === 'low' ? 3 : 2;
  const lo = lin(THREE, 0x4f7f3e), hi = lin(THREE, 0xb2d68a);
  for (let i = 0; i < rd.count; i++) {
    let u = ((i + 0.15 + r() * 0.7) / rd.count) * total, x = x0;
    for (const [a, b] of iv) { if (u <= b - a) { x = a + u; break; } u -= b - a; }
    const z = zs[i % Math.max(1, zs.length)] + (r() - 0.5) * 0.24, s = 0.5 + r() * 0.22, yaw = r() * 6.283, gy = gAt(x, z) - 0.03;
    let g;
    if (T.comps === null) {   // pack not loaded: procedural fallback tuft
      g = reed(K, OX + x, gy, OZ + z, 0.55 * s * 2, lo.map((c, k) => (c + hi[k]) * 0.5), 0.2, yaw);
    } else {
      const src = T.p.geo, SP = src.attributes.position, SN = src.attributes.normal, I = src.index;
      const M = new THREE.Matrix4().compose(new THREE.Vector3(OX + x, gy, OZ + z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s * (0.9 + r() * 0.3), s)).multiply(T.p.local);
      const keepV = new Uint8Array(SP.count), seed = Math.floor(r() * keepEvery);
      for (let v = 0; v < SP.count; v++) keepV[v] = (T.comp[v] + seed) % keepEvery === 0 ? 1 : 0;
      const remap = new Int32Array(SP.count).fill(-1); let nvOut = 0; for (let v = 0; v < SP.count; v++) if (keepV[v]) remap[v] = nvOut++;
      const pos = new Float32Array(nvOut * 3), nor = new Float32Array(nvOut * 3), col = new Float32Array(nvOut * 3), uv = new Float32Array(nvOut * 2), tv = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M);
      const tint = 0.85 + r() * 0.3;
      for (let v = 0; v < SP.count; v++) {
        const o = remap[v]; if (o < 0) continue;
        tv.fromBufferAttribute(SP, v).applyMatrix4(M); pos[o * 3] = tv.x; pos[o * 3 + 1] = tv.y; pos[o * 3 + 2] = tv.z;
        tv.fromBufferAttribute(SN, v).applyMatrix3(nm).normalize(); tv.multiplyScalar(0.35); tv.y += 0.65; tv.normalize(); nor[o * 3] = tv.x; nor[o * 3 + 1] = tv.y; nor[o * 3 + 2] = tv.z;
        const t = Math.min(1, Math.max(0, (pos[o * 3 + 1] - gy) / (1.7 * s)));
        for (let k = 0; k < 3; k++) col[o * 3 + k] = (lo[k] + (hi[k] - lo[k]) * t) * tint;
        uv[o * 2] = 0.5; uv[o * 2 + 1] = 0.5;
      }
      const idx = []; const cnt = I ? I.count : SP.count;
      for (let i2 = 0; i2 < cnt; i2 += 3) { const a = I ? I.getX(i2) : i2, b = I ? I.getX(i2 + 1) : i2 + 1, c = I ? I.getX(i2 + 2) : i2 + 2; if (keepV[a]) idx.push(remap[a], remap[b], remap[c]); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    }
    out.push(g);
  }
  return out;
}
export function makeWallExtras(K, w, quality, { zones = [], waters = [], edges = [], origin = [0, 0] } = {}) {
  const { THREE } = K; const [OX, OZ] = origin; const hi = quality === 'high', low = quality === 'low';
  const stats = { hedgeTris: 0, inkTris: 0, bankTris: 0 };
  const gAt = (lx, lz) => (w.terrain ? w.terrain.groundAt(OX + lx, OZ + lz) : 0);
  const fn = () => {
    const out = []; const r = rng(0x1eaf);
    const leafTop = lin(THREE, 0x7fae6a), leafBot = lin(THREE, 0x3e3a5a), inkReed = lin(THREE, 0x2a1c3a), inkStone = lin(THREE, 0x4a3e5c);
    const hedgeRow = (x0, z0, x1, z1) => {     // ORBIT-L1 Hedge_Row: high <= 1500, low <= 500 per row
      const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.9)); let t0 = 0;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, x = x0 + (x1 - x0) * u + (r() - 0.5) * 0.25, z = z0 + (z1 - z0) * u + (r() - 0.5) * 0.25, gy = gAt(x, z);
        const g = blob(K, 0.75 + r() * 0.2, 0.8 + r() * 0.25, 0.75 + r() * 0.2, hi ? 1 : 0, OX + x, gy + 0.65, OZ + z, leafTop.map(c => c * (0.9 + r() * 0.2)), leafBot);
        out.push(g); t0 += tris(g);
        if (hi || i % 2 === 0) { const g2 = blob(K, 0.42, 0.4, 0.42, 0, OX + x + (r() - 0.5) * 0.4, gy + 1.35 + r() * 0.15, OZ + z + (r() - 0.5) * 0.4, leafTop.map(c => c * 1.12), leafTop); out.push(g2); t0 += tris(g2); }
      }
      stats.hedgeTris += t0;
    };
    const inkEdge = (x0, z0, x1, z1, outward) => {   // reeds + flat stones, just outside the pit edge
      const L = Math.hypot(x1 - x0, z1 - z0), pitch = hi ? 0.8 : low ? 2.0 : 1.3, n = Math.max(1, Math.round(L / pitch));
      const nx = outward[0], nz = outward[1];
      for (let i = 0; i < n; i++) {
        const u = (i + r()) / n, off = 0.08 + r() * 0.4, x = x0 + (x1 - x0) * u + nx * off, z = z0 + (z1 - z0) * u + nz * off, gy = gAt(x, z);
        const k = hi ? 3 : 2;
        for (let j = 0; j < k; j++) { const g = reed(K, OX + x + (r() - 0.5) * 0.3, gy - 0.05, OZ + z + (r() - 0.5) * 0.3, 0.3 + r() * 0.6, inkReed.map(c => c * (0.8 + r() * 0.5)), (r() - 0.5) * 0.5, r() * 6.28); out.push(g); stats.inkTris += tris(g); }
        if (r() < (hi ? 0.45 : 0.2)) { const g = blob(K, 0.3 + r() * 0.2, 0.09, 0.25 + r() * 0.15, 0, OX + x, gy + 0.02, OZ + z, inkStone, inkStone.map(c => c * 0.6)); out.push(g); stats.inkTris += tris(g); }
      }
    };
    for (const z of zones) {
      if (z.kind !== 'wall' || z.mech !== 'static' || !z.shape || z.shape.type !== 'box') continue;
      if (z.id === 'act3RidgeGate') continue;   // ART-L1.md v7.1.4: no dressing on the ridge-gate footprint
      const { x, z: zc, w: zw, d: zd } = z.shape, hx = zw / 2, hz = zd / 2;
      const isHedge = /hedge/i.test(z.id);
      if (isHedge) {
        // Kit bushes just outside the box, same for hedgeS / hedgeN / driftHedgeW (ART-L1.md v7.1.3).
        // driftHedgeW now sits entirely on the south-bank plateau (x -11..-5, z 178..183); do not split around the ditch
        // or place dressing on the veil footprint. The west/east row stands 0.7 m outside the box, inkEdge rings the faces.
        const side = x < 0 ? -1 : 1, hxOut = x + side * (hx + 0.7);
        hedgeRow(hxOut, zc - hz, hxOut, zc + hz);
      }
      inkEdge(x - hx, zc - hz, x + hx, zc - hz, [0, -1]); inkEdge(x - hx, zc + hz, x + hx, zc + hz, [0, 1]);
      inkEdge(x - hx, zc - hz, x - hx, zc + hz, [-1, 0]); inkEdge(x + hx, zc - hz, x + hx, zc + hz, [1, 0]);
    }
    // Water-edge reeds (L1.json waterEdges.reeds): Grass_Tall tufts baked into this no-cast walls mesh (0 extra calls), visual only
    for (const e of edges) { const g = waterEdgeReeds(K, e, quality, OX, OZ, gAt, r); for (const rg of g) { out.push(rg); stats.bankTris += tris(rg); } }
    return out;
  };
  fn.stats = stats;
  return fn;
}

// ---------------------------------------------------------------- water surface (replaces the flat ribbon look; 1 draw call)
export function buildWater(K, waters, origin, quality, edges = []) {
  const { THREE } = K; const [OX, OZ] = origin; const parts = [];
  const dw = (edges[0] && edges[0].deepWater) || {};
  const deep = lin(THREE, dw.color ? new THREE.Color(dw.color).getHex() : 0x2f7d93), lite = lin(THREE, 0x4a96a8), foamC = lin(THREE, dw.edgeColor ? new THREE.Color(dw.edgeColor).getHex() : 0xc8f0f0);
  const opacity = dw.opacity ?? 0.9, anim = quality === 'high' ? 1 : 0;
  for (const wt of waters) {
    const nx = Math.max(4, Math.round(wt.w / (quality === 'high' ? 0.8 : 1.6))), nz = 4;
    const g = new THREE.PlaneGeometry(wt.w, wt.d, nx, nz); g.rotateX(-Math.PI / 2); g.translate(OX + wt.x, wt.y, OZ + wt.z);
    const P = g.attributes.position, C = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const e = Math.abs(P.getZ(i) - (OZ + wt.z)) / (wt.d / 2), f = Math.abs(P.getX(i) - (OX + wt.x)) / (wt.w / 2);
      const t = 0.22 * Math.pow(Math.max(e, f * f * f), 2);   // a touch lighter toward the rim: deep centre, hard foam edge
      for (let k = 0; k < 3; k++) C[i * 3 + k] = deep[k] + (lite[k] - deep[k]) * t;
    }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); parts.push(g);
  }
  // Foam bands (waterEdges.foamBand): 0.45 m strips on each face, same mesh = same draw call. uv.y >= 2 marks foam
  // (uv.x = metres along the band, uv.y = 2 + 0..1 across); the shader gives them a ragged, softly faded look.
  let foamTris = 0;
  for (const e of edges) for (const fb of e.foamBand || []) {
    const len = fb.x1 - fb.x0, wd = fb.width ?? 0.45, g = new THREE.PlaneGeometry(len, wd, Math.max(2, Math.round(len / 1.5)), 1);
    g.rotateX(-Math.PI / 2); g.translate(OX + (fb.x0 + fb.x1) / 2, (e.surfaceY ?? 0) + 0.012, OZ + fb.z);
    const P = g.attributes.position, U = g.attributes.uv, C = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { U.setXY(i, P.getX(i) - OX, 2 + (P.getZ(i) - (OZ + fb.z) + wd / 2) / wd); C[i * 3] = foamC[0]; C[i * 3 + 1] = foamC[1]; C[i * 3 + 2] = foamC[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); parts.push(g); foamTris += tris(g);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.18, metalness: 0.08, transparent: true, opacity, depthWrite: false });
  const U = { uT: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = 'uniform float uT;\nvarying vec3 vWp;\nvarying vec2 vFu;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vFu = uv;
      vec4 wq = modelMatrix * vec4(transformed, 1.0); vWp = wq.xyz;
      transformed.y += sin(wq.x * 1.7 + uT * 1.9) * 0.015 + sin(wq.z * 3.1 - uT * 1.3) * 0.01;`);
    sh.fragmentShader = 'uniform float uT;\nvarying vec3 vWp;\nvarying vec2 vFu;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 q = vWp.xz; float a = sin(q.x * 2.3 + uT * 1.6 + sin(q.y * 3.0)) + sin(q.y * 4.1 - uT * 1.1 + q.x * 0.7);
        vec3 pn = normalize(vec3(cos(q.x * 2.3 + uT * 1.6) * 0.09, 1.0, cos(q.y * 4.1 - uT * 1.1) * 0.09));
        normal = normalize((viewMatrix * vec4(pn, 0.0)).xyz); }`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
      if (vFu.y > 1.5) {   // foam band: ragged, slow scroll on High only (static on Low / Mobile)
        float v = vFu.y - 2.0, sc = uT * ${(0.35 * anim).toFixed(2)};
        float n = 0.5 + 0.28 * sin(vFu.x * 4.7 + sc + sin(v * 6.0)) + 0.22 * sin(vFu.x * 11.9 - sc * 1.7 + v * 4.0);
        float edge = smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.7, 1.0, v));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.80, 0.95, 0.95), 0.55);
        gl_FragColor.a = clamp(edge * (0.62 + 0.5 * n), 0.0, 0.97);
      } else {
        vec2 q = vWp.xz * 1.3; float s = sin(q.x * 3.0 + uT * 2.0) * sin(q.y * 5.0 - uT * 1.4); gl_FragColor.rgb += vec3(0.10, 0.12, 0.12) * smoothstep(0.82, 1.0, s);
      }`);
  };
  mat.customProgramCacheKey = () => 'l1water-foam-' + anim;
  const mesh = new THREE.Mesh(K.mergeGeos(parts), mat); mesh.name = 'L1Water'; mesh.castShadow = false; mesh.receiveShadow = true; mesh.renderOrder = 1;
  return { mesh, update: (t) => { U.uT.value = t; }, tris: tris(mesh.geometry), foamTris };
}

// ---------------------------------------------------------------- violet burn tint: soft mottled wash instead of a tile grid
export function softenEvilTint(K, tintMesh) {
  const { THREE } = K; if (!tintMesh || tintMesh.userData.artSoft) return false;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const img = g.createImageData(128, 128); const r = rng(0xb82460);
  const nz = []; for (let i = 0; i < 64; i++) nz.push([r() * 128, r() * 128, 6 + r() * 18, r()]);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const dx = (x - 63.5) / 64, dy = (y - 63.5) / 64, d = Math.hypot(dx, dy);
    let m = 0; for (const [px, py, pr, pv] of nz) { const e = Math.hypot(x - px, y - py) / pr; if (e < 1) m += (1 - e) * (1 - e) * (0.4 + pv); }
    const fall = Math.max(0, 1 - d); const a = Math.min(1, fall * fall * (0.55 + 0.6 * Math.min(1, m)));
    const o = (y * 128 + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(a * 255); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(3.6, 3.6); geo.rotateX(-Math.PI / 2);      // overlaps the 2 m cell pitch -> continuous wash
  const old = tintMesh.material;
  tintMesh.geometry.dispose(); tintMesh.geometry = geo;
  // a dark violet wash (the ground darkens where it burns: 'wrong', not a pink carpet); the hatch telegraph stays in the shader
  tintMesh.material = new THREE.MeshBasicMaterial({ color: 0x3e0f5c, alphaMap: tex, transparent: true, opacity: 0.5,
    depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  tintMesh.userData.artSoft = true; return true;
}

// ---------------------------------------------------------------- standalone pack models (GLB export; +Y up, metres, base at y = 0)
const toBase = (g) => { g.computeBoundingBox(); g.translate(0, -g.boundingBox.min.y, 0); g.computeBoundingBox(); g.computeBoundingSphere(); return g; };
export function fenceSectionGeo(K, q = 'high') {          // Fence_Meadow: X 0.7 thick, Y 2.4, Z 2.1 (length along Z)
  const parts = palingFence(K, 0.7, 2.4, 2.1, q, { y0: 0, ground: () => 0, fullEnds: true }, 0xfe11ce);
  return toBase(K.mergeGeos(parts));
}
export function logGeo(K, q = 'high', L = 4.0) {           // Log_Oak: X 1.2 (with branch stubs), Y 0.8, Z L (stretched by the slot)
  const { THREE } = K; const radial = q === 'low' ? 7 : 12; const r0 = 0.4, r1 = 0.35, parts = [];
  const g = new THREE.CylinderGeometry(r1, r0, L, radial, q === 'low' ? 1 : 3, false); g.rotateX(Math.PI / 2);
  const P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3);
  const bark = lin(THREE, 0x7a5a42), end = lin(THREE, 0xe0c49a), moss = lin(THREE, 0x8aa86a);
  for (let k = 0; k < P.count; k++) {
    const cap = Math.abs(N.getZ(k)) > 0.9, ring = Math.hypot(P.getX(k), P.getY(k)) / r0;
    const up = P.getY(k) / r0, v = 0.82 + 0.3 * (0.5 + 0.5 * Math.sin(k * 2.3));
    for (let c = 0; c < 3; c++) C[k * 3 + c] = cap ? end[c] * (1.05 - 0.35 * ring) : (up > 0.55 ? moss[c] * 0.6 + bark[c] * 0.4 * v : bark[c] * v);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.translate(0, r0, 0); parts.push(g);
  for (const [sx, z] of [[1, -L * 0.18], [-1, L * 0.22]]) {   // two short branch stubs reach the 1.2 m slot width
    const st = new THREE.CylinderGeometry(0.07, 0.12, 0.34, 6, 1, false); st.rotateZ(sx * Math.PI / 2 * 0.85);
    st.translate(sx * 0.43, r0 + 0.08, z); ensureUv(THREE, st); paint(THREE, st, bark.map(c => c * 0.9)); parts.push(st);
  }
  return toBase(K.mergeGeos(parts));
}
export function hedgeRowGeo(K, q = 'high', L = 4.0) {     // Hedge_Row: X 1.0, Y ~1.6, Z L
  const { THREE } = K; const r = rng(0x4ed6e); const parts = []; const hi = q !== 'low';
  const top = lin(THREE, 0x86b56e), bot = lin(THREE, 0x3e3a5a);
  const n = Math.round(L / 0.8);
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + (i + 0.5) * L / n;
    parts.push(blob(K, 0.48, 0.62 + r() * 0.12, 0.5, hi ? 1 : 0, (r() - 0.5) * 0.06, 0.62, z, top.map(c => c * (0.9 + r() * 0.2)), bot));
    if (hi) parts.push(blob(K, 0.3, 0.3, 0.32, 1, (r() - 0.5) * 0.2, 1.22 + r() * 0.1, z + (r() - 0.5) * 0.3, top.map(c => c * 1.12), top));
    if (hi && i % 2 === 0) parts.push(blob(K, 0.22, 0.2, 0.22, 0, (r() < 0.5 ? -1 : 1) * 0.36, 0.25, z, bot.map(c => c * 1.4), bot));
  }
  return toBase(K.mergeGeos(parts));
}
export function cloudBankGeo(K, q = 'high') {            // Cloud_Bank: distant sky dressing, ~60 x 9 x 18 m (long axis X)
  const { THREE } = K; const r = rng(0xc10d); const parts = []; const n = q === 'low' ? 16 : 14, det = q === 'low' ? 0 : 1;
  const top = lin(THREE, 0xffffff), belly = lin(THREE, 0xcfc6e6);
  for (let i = 0; i < n; i++) {
    const x = -27 + 54 * (i + r() * 0.6) / n, big = 5 + r() * 4;
    parts.push(blob(K, big * 1.3, big * 0.55, big, det, x, big * 0.45, (r() - 0.5) * 6, top, belly));
  }
  return toBase(K.mergeGeos(parts));
}
export function cloudPuffGeo(K, q = 'high') { return toBase(cloudGeo(K, { sy: 0.35, puffs: 5, quality: q })); }
export function gatePackGeo(K, kind) { return toBase(gateGeo(K, kind, kind === 'sluice' ? [4.4, 2.8, 0.8] : [4.2, 2.2, 0.6])); }
