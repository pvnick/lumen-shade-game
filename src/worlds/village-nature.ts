// M3 pass 2: organic environment (visual only). Great Tree roots/ribs/walkway dressing/canopy, village + orchard trees,
// bushes, tufts, wildflowers, brook reeds and mossy rocks, draped cobble lanes and the Hush Lamp plaza.
// Nothing here is a collider, nothing casts shadows, nothing is pickable, no light is added. Everything receives shadows,
// so shade still reads on paths and foliage. Pieces merge per material; the small scatter uses thin instances.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';

export interface NatureBox { id: string; x: number; z: number; w: number; h: number; d: number }
export interface NatureCtx {
  OX: number; OZ: number; gAt: (x: number, z: number) => number;
  boxes: NatureBox[]; lamps: { x: number; z: number }[]; hush: [number, number];
  sunpool: { x: number; z: number; r: number }; skyTemple?: { x: number; y: number; z: number };
  seals: [number, number][];
  // Phase C: Level 1's instanced oaks and pink-flowering bushes are placed by the caller from these lists (world coords)
  oaks?: { x: number; y: number; z: number; yaw?: number; s?: number }[];
  bushes?: { x: number; y: number; z: number; yaw?: number; s?: number }[];
}

const PAL: Record<string, [string, number]> = {
  bark: ['#8e6848', 0.18], trunkBark: ['#e8c298', 0.24], barkDeep: ['#6a4c34', 0.14], barkMoss: ['#4a683e', 0.16], leafDeep: ['#3f6b45', 0.2], leafA: ['#86b46e', 0.34], leafB: ['#64975f', 0.3], leafC: ['#a6c983', 0.36],
  cypress: ['#4f7d58', 0.26], orchardLeaf: ['#93b56c', 0.34], fruit: ['#e9b765', 0.42], blossom: ['#f3dcc0', 0.42],
  plank: ['#9b7757', 0.26], rope: ['#c2a87e', 0.32], vine: ['#6f9a58', 0.3], moss: ['#7f9a62', 0.28], rock: ['#a49d90', 0.26],
  reed: ['#b3bd7c', 0.32], grassBlade: ['#7fa553', 0.22], fpink: ['#ec93b6', 0.4], fgold: ['#f2cd5c', 0.42], hedge: ['#6c9a5c', 0.28], kerb: ['#b8ab96', 0.3], flagDark: ['#8f877c', 0.22],
};

// small seeded RNG so the dressing is identical every load (screenshots + Sentinel diffs stay stable)
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function buildVillageNature(scene: Scene, c: NatureCtx): Mesh[] {
  const { OX, OZ, gAt } = c;
  const R = rng(20261216);
  const bins: Record<string, Mesh[]> = {};
  let n = 0;
  const add = (k: string, m: Mesh) => { (bins[k] ||= []).push(m); return m; };
  const blob = (k: string, x: number, y: number, z: number, r: number, sy = 1, sub = 1) => {
    // Phase C: smooth, lumpy foliage/stone puffs instead of faceted low-poly icospheres
    const m = MeshBuilder.CreateIcoSphere('vn' + n++, { radius: r, subdivisions: Math.min(3, sub + 1), flat: false, updatable: true }, scene);
    const p = m.getVerticesData('position')!, ph = R() * 10;
    for (let i = 0; i < p.length; i += 3) {
      const ux = p[i] / r, uy = p[i + 1] / r, uz = p[i + 2] / r;
      const f = 1 + 0.13 * Math.sin(ux * 3.1 + ph) * Math.sin(uy * 2.7 + ph * 1.3) * Math.sin(uz * 3.3 + ph * 0.7) + 0.07 * Math.sin((ux + uy + uz) * 5 + ph);
      p[i] *= f; p[i + 1] *= f; p[i + 2] *= f;
    }
    // icosphere corners are unshared, so use radial (soft) normals rather than per-face ones
    const nr: number[] = []; for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; nr.push(p[i] / l, p[i + 1] / l, p[i + 2] / l); } m.setVerticesData('position', p); m.setVerticesData('normal', nr);
    m.position.set(OX + x, y, OZ + z); m.scaling.y = sy; m.rotation.y = R() * 6.28; return add(k, m);
  };
  const cyl = (k: string, x: number, y: number, z: number, dB: number, dT: number, h: number, tess = 7) => {
    const m = MeshBuilder.CreateCylinder('vn' + n++, { diameterBottom: dB, diameterTop: dT, height: h, tessellation: tess }, scene);
    m.position.set(OX + x, y, OZ + z); return add(k, m);
  };
  // a limb from a to b (local coords, absolute y)
  const limb = (k: string, a: Vector3, b: Vector3, dA: number, dB: number, tess = 6) => {
    const d = b.subtract(a), len = d.length();
    const m = MeshBuilder.CreateCylinder('vn' + n++, { diameterBottom: dA, diameterTop: dB, height: len, tessellation: tess }, scene);
    const mid = a.add(b).scale(0.5); m.position.set(OX + mid.x, mid.y, OZ + mid.z);
    const up = new Vector3(0, 1, 0), dir = d.normalize(), axis = Vector3.Cross(up, dir), ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(up, dir))));
    m.rotationQuaternion = axis.lengthSquared() < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), ang);
    return add(k, m);
  };
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => {
    const m = MeshBuilder.CreateBox('vn' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.y = ry; return add(k, m);
  };
  const near = (x: number, z: number, px: number, pz: number, r: number) => (x - px) ** 2 + (z - pz) ** 2 < r * r;
  const inBox = (x: number, z: number, pad: number) => c.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);
  const nearLamp = (x: number, z: number, r: number) => c.lamps.some((l) => near(x, z, l.x, l.z, r)) || near(x, z, c.hush[0], c.hush[1], r);

  // ---------- Great Tree ----------
  const trunk = c.boxes.find((b) => b.id === 'greatTreeTrunk');
  const terraces = c.boxes.filter((b) => /^rootTerrace/.test(b.id));
  if (trunk) {
    const tx = trunk.x, tz = trunk.z, g0 = gAt(tx, tz), H = trunk.h;
    // flared root buttresses between the terraces, gripping the slope
    // gnarled roots: each one a tapering, kinked chain of segments with knuckle knots, mossy where it meets the ground
    const root = (a0: number, r0: number, y0: number, reach: number, d0: number, segs: number, k: string) => {
      let p = new Vector3(tx + Math.cos(a0) * r0, y0, tz + Math.sin(a0) * r0), d = d0;
      for (let s = 1; s <= segs; s++) {
        const f = s / segs, a = a0 + Math.sin(s * 1.7 + a0 * 3) * 0.16, rr = r0 + (reach - r0) * f;
        const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr;
        const y = gAt(x, z) - 0.12 + (y0 - gAt(x, z)) * (1 - f) * (1 - f) * 0.85;
        const q = new Vector3(x, y, z), dn = Math.max(0.16, d * (0.58 + 0.08 * Math.sin(s * 2.3)));
        limb(k, p, q, d, dn, 6);
        if (s < segs) blob('barkDeep', q.x, q.y, q.z, dn * 0.62, 0.8, 0);
        p = q; d = dn;
      }
      blob('barkMoss', p.x, p.y + 0.05, p.z, 0.55, 0.35, 0);
    };
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (Math.PI / 4), ca = Math.cos(a), sa = Math.sin(a);
      const ox = tx + ca * 7.2, oz = tz + sa * 7.2;
      if (near(ox, oz, c.sunpool.x, c.sunpool.z, c.sunpool.r + 3)) continue;
      root(a, 2.2, g0 + 2.4, 7.4, 1.25, 4, 'bark');
      root(a + 0.27, 2.5, g0 + 1.1, 5.4, 0.75, 3, 'barkDeep');
      blob('barkMoss', tx + ca * 2.9, g0 + 0.25, tz + sa * 2.9, 0.9, 0.4, 0);
    }
    // Overhaul cycle 1 (Sentinel D2): ONE continuous lathe trunk instead of stacked cylinders + straight ribs. Over the
    // terrace band it holds 3.62-3.72 m (the 5 m collider's corners stay hidden and the terrace decks stay clear), then it
    // tapers, twists and leans into the boughs. Seven buttress flutes spiral up it; walnut bark is vertex coloured with
    // dark fissures, warm ridges and moss on the shaded side, and the bark grain comes from the triplanar texture.
    {
      const Ht = H + 9.5, band = H + 0.8, NY = 44, NA = 56, pos: number[] = [], col: number[] = [], idx: number[] = [];
      for (let j = 0; j <= NY; j++) {
        const y = -0.4 + (Ht + 0.4) * j / NY, u = Math.max(0, (y - band) / (Ht - band));
        // Cycle 2: deeper warm-walnut bark flutes & gnarled ridge contrast (radius capped <= 3.72 m on terrace band so terraces 1-7 stay clear)
        const base = 3.58 - 1.54 * Math.pow(u, 0.9), amp = 0.075 + 0.095 * u, tw = 0.065 * y, lx = 0.8 * u * u, lz = -0.45 * u * u;
        for (let i = 0; i <= NA; i++) {
          const a = (i / NA) * Math.PI * 2, fl = Math.cos(7 * (a - tw)), fis = Math.sin(a * 23 + y * 0.95) * Math.sin(a * 13 - y * 1.7);
          const rr = Math.min(3.72, base * (1 + amp * fl) + 0.055 * fis + 0.05 * Math.sin(y * 2.1 + a * 3));
          pos.push(OX + tx + lx + Math.cos(a) * rr, g0 + y, OZ + tz + lz + Math.sin(a) * rr);
          const k = 0.5 + 0.5 * fl, ridge = Math.pow(k, 0.85), dk = 0.54 + 0.56 * ridge - 0.24 * Math.max(0, fis);
          const moss = Math.max(0, Math.sin(a + 1.2)) * Math.max(0, 1 - y / 6.5) * 0.48;
          col.push(Math.min(1, 0.88 * dk * (1 - moss) + 0.42 * moss), Math.min(1, 0.67 * dk * (1 - moss) + 0.56 * moss), Math.min(1, 0.46 * dk * (1 - moss) + 0.28 * moss), 1);
        }
      }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a0 = j * (NA + 1) + i, a1 = a0 + 1, b0 = a0 + NA + 1, b1 = b0 + 1; idx.push(a0, a1, b0, a1, b1, b0); }
      const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
      if (nrm[0] * (pos[0] - OX - tx) + nrm[2] * (pos[2] - OZ - tz) < 0) { for (let q = 0; q < idx.length; q += 3) { const s0 = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = s0; } for (let q = 0; q < nrm.length; q++) nrm[q] = -nrm[q]; }
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col;
      const tm = new Mesh('vn' + n++, scene); vd.applyToMesh(tm); add('trunkBark', tm);
      blob('barkDeep', tx + 0.8, g0 + Ht - 0.2, tz - 0.45, 2.1, 0.7, 1);
    }
    const top = new Vector3(tx, g0 + H + 6.4, tz);
    // sky-temple sightline from the Canopy Crown: keep foliage out of that cone
    const crown = terraces.find((t) => t.id === 'rootTerrace8') ?? terraces[terraces.length - 1];
    const eye = crown ? new Vector3(crown.x, gAt(crown.x, crown.z) + crown.h + 1.2, crown.z) : top;
    const st = c.skyTemple ? new Vector3(c.skyTemple.x, c.skyTemple.y, c.skyTemple.z) : null;
    const stDir = st ? st.subtract(eye).normalize() : null;
    const clearOfSightlines = (p: Vector3, r: number) => {
      if (crown && Math.hypot(p.x - crown.x, p.z - crown.z) < 4.2 + r) return false; // nothing hangs over the crown platform
      if (stDir) { const v = p.subtract(eye); const along = Vector3.Dot(v, stDir); if (along > 0) { const perp = v.subtract(stDir.scale(along)).length(); if (perp < r + 2 + along * 0.35) return false; } }
      return true;
    };
    const L = ['leafA', 'leafB', 'leafC'];
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 2.2, len = 7 + R() * 4, rise = 4 + R() * 4;
      const end = new Vector3(tx + Math.cos(a) * len, top.y + rise, tz + Math.sin(a) * len);
      if (!clearOfSightlines(end, 3.5)) continue;
      { const st0 = top.add(new Vector3(0, -1.5 + R() * 2.5, 0)), knee = st0.add(end.subtract(st0).scale(0.45)).add(new Vector3(0, -0.9 - R() * 0.8, 0));
        limb('bark', st0, knee, 1.7, 1.0, 7); blob('barkDeep', knee.x, knee.y, knee.z, 0.55, 0.9, 0); limb('bark', knee, end, 1.0, 0.36, 6); }
      for (let k = 0; k < 4; k++) {
        const p = end.add(new Vector3((R() - 0.5) * 4, (R() - 0.2) * 2.4, (R() - 0.5) * 4)), rr = 2.2 + R() * 1.6;
        if (clearOfSightlines(p, rr)) blob(L[(i + k) % 3], p.x, p.y, p.z, rr, 0.72);
      }
    }
    // a high crown mass behind (south-west of) the trunk so the tree has a silhouette, clear of the temple cone
    for (let k = 0; k < 10; k++) {
      const a = Math.PI * (0.55 + R() * 0.9), rr2 = 3 + R() * 6;
      const p = new Vector3(tx + Math.cos(a) * rr2, top.y + 5 + R() * 6, tz + Math.sin(a) * rr2), rr = 2.6 + R() * 1.8;
      if (clearOfSightlines(p, rr)) blob(L[k % 3], p.x, p.y, p.z, rr, 0.7);
    }
    // deep-forest under-canopy: darker, denser clusters layered beneath the bright crown (seal + temple sightlines kept clear)
    const clearOfSeals = (p: Vector3, r: number) => !c.seals.some(([sx, sz]) => Math.hypot(p.x - sx, p.z - sz) < r + 2.5);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.399 + 0.4, rr2 = 4 + R() * 6;
      const p = new Vector3(tx + Math.cos(a) * rr2, top.y + 1.5 + R() * 5, tz + Math.sin(a) * rr2), rr = 2.0 + R() * 1.6;
      if (clearOfSightlines(p, rr) && clearOfSeals(p, rr)) blob(k % 3 ? 'leafDeep' : 'leafB', p.x, p.y, p.z, rr, 0.68);
    }
    // walkway dressing on every terrace: plank decking, brackets, outer posts + rope rail, vine sprigs
    for (const t of terraces) {
      const yTop = gAt(t.x, t.z) + t.h, ax = t.x - tx, az = t.z - tz, ang = Math.atan2(az, ax);
      // Phase C: each climb terrace is wrapped in a fluted bark root-knuckle column (visual only; the box collider and
      // its walkable top are unchanged; the column stops just under the plank deck) with a mossy lip
      {
        const g = gAt(t.x, t.z), CH = yTop - 0.03 - (g - 0.3), col = MeshBuilder.CreateCylinder('vn' + n++, { diameterBottom: 6.9, diameterTop: 6.0, height: CH, tessellation: 16, subdivisions: Math.max(2, Math.round(CH)), updatable: true }, scene);
        const p = col.getVerticesData('position')!, ph = R() * 6;
        const inx = (tx - t.x) / 6, inz = (tz - t.z) / 6; for (let i = 0; i < p.length; i += 3) { const yy = p[i + 1] / CH + 0.5, a2 = Math.atan2(p[i + 2], p[i]); const f = 1 + 0.1 * Math.sin(a2 * 5 + ph + yy * 2.2) + 0.05 * Math.sin(a2 * 11 - yy * 5) + 0.3 * Math.max(0, 0.3 - yy) * (1 + Math.sin(a2 * 3 + ph)); p[i] *= f; p[i + 2] *= f; const lean = 0.35 * yy * yy; p[i] += inx * lean; p[i + 2] += inz * lean; }
        const nr: number[] = []; VertexData.ComputeNormals(p, col.getIndices()!, nr); col.setVerticesData('position', p); col.setVerticesData('normal', nr);
        const cc: number[] = []; for (let i = 0; i < p.length; i += 3) { const yy = p[i + 1] / CH + 0.5, a2 = Math.atan2(p[i + 2], p[i]); const rk = 0.5 + 0.5 * Math.sin(a2 * 5 + ph + yy * 2.2), dk = 0.56 + 0.46 * rk, ms = Math.max(0, 0.35 - yy) * 0.9; cc.push(Math.min(1, 0.88 * dk * (1 - ms) + 0.42 * ms), Math.min(1, 0.68 * dk * (1 - ms) + 0.58 * ms), Math.min(1, 0.48 * dk * (1 - ms) + 0.3 * ms), 1); }
        col.removeVerticesData('uv'); col.setVerticesData('color', cc);
        col.position.set(OX + t.x, (g - 0.3) + CH / 2, OZ + t.z); add('trunkBark', col);
        for (let k = 0; k < 5; k++) { const a3 = R() * 6.28; blob('barkMoss', t.x + Math.cos(a3) * 3.0, yTop - 0.25, t.z + Math.sin(a3) * 3.0, 0.45 + R() * 0.25, 0.4, 0); }
      }
      for (let s = -2; s <= 2; s++) box('plank', t.x, yTop + 0.04, t.z, 4.5, 0.07, 0.78, -ang + Math.PI / 2 + 0).position.addInPlace(new Vector3(Math.cos(ang + Math.PI / 2) * s * 0.88, 0, Math.sin(ang + Math.PI / 2) * s * 0.88));
      const ox = tx + Math.cos(ang) * 8.1, oz = tz + Math.sin(ang) * 8.1;
      if (t.h > 1.5) limb('barkDeep', new Vector3(tx + Math.cos(ang) * 2.6, yTop - 1.8, tz + Math.sin(ang) * 2.6), new Vector3(tx + Math.cos(ang) * 6.6, yTop - 0.1, tz + Math.sin(ang) * 6.6), 0.36, 0.26, 5);
      const pa = ang + Math.PI / 2, ex = Math.cos(pa) * 2.1, ez = Math.sin(pa) * 2.1;
      for (const s of [-1, 0, 1]) cyl('plank', ox + ex * s, yTop + 0.5, oz + ez * s, 0.14, 0.12, 1.0, 5);
      limb('rope', new Vector3(ox - ex, yTop + 0.9, oz - ez), new Vector3(ox + ex, yTop + 0.9, oz + ez), 0.07, 0.07, 4);
      for (let v = 0; v < 4; v++) { const f = -0.8 + v * 0.55; blob('vine', ox + ex * f, yTop + 0.75 - (v % 2) * 0.25, oz + ez * f, 0.2, 0.8, 0); }
    }
  }

  // ---------- village trees ----------
  const broad = (x: number, z: number, s: number) => {
    // Phase C: Level 1's sculpted multi-cluster oak (instanced by the caller)
    (c.oaks ??= []).push({ x: OX + x, y: gAt(x, z) - 0.25, z: OZ + z, yaw: R() * 6.28, s: 0.95 * s });
  };
  const cypress = (x: number, z: number, s: number) => {
    const y = gAt(x, z);
    cyl('barkDeep', x, y + 0.6, z, 0.4, 0.3, 1.2, 6);
    // columnar cypress built from stacked lumpy puffs (no cone)
    blob('cypress', x, y + 2.4 * s, z, 1.15 * s, 1.5, 1); blob('cypress', x, y + 4.2 * s, z, 0.95 * s, 1.5, 1); blob('cypress', x, y + 5.7 * s, z, 0.6 * s, 1.5, 1);
  };
  const orchard = (x: number, z: number) => {
    const y = gAt(x, z), lean = (R() - 0.5) * 0.8;
    limb('bark', new Vector3(x, y - 0.1, z), new Vector3(x + lean, y + 2.0, z + lean * 0.5), 0.55, 0.35, 6);
    for (let k = 0; k < 3; k++) limb('bark', new Vector3(x + lean, y + 1.9, z + lean * 0.5), new Vector3(x + lean + Math.cos(k * 2.1) * 1.3, y + 2.9, z + Math.sin(k * 2.1) * 1.3), 0.3, 0.14, 5);
    for (let k = 0; k < 4; k++) {
      const px = x + lean + (R() - 0.5) * 2.4, pz = z + (R() - 0.5) * 2.4, py = y + 3.1 + R() * 0.8;
      blob(k === 3 ? 'blossom' : 'orchardLeaf', px, py, pz, 1.1 + R() * 0.4, 0.75);
      if (k < 3) blob('fruit', px + 0.8, py - 0.4, pz + 0.3, 0.14, 1, 0);
    }
  };
  // Richer hillside oak framing along outer valley slopes (instanced L1 oaks, well outside walkable lanes & sightlines)
  for (const [x, z, s] of [
    [-25, 72, 1.1], [26, 76, 1], [-27, 116, 1.15], [27, 98, 1], [27, 126, 1.05], [21, 141, 0.95], [-21, 162, 1], [-26, 190, 1.1],
    [-22, 18, 1.0], [22, 22, 1.05], [-24, 44, 1.1], [24, 48, 1.0], [-28, 60, 1.15], [28, 64, 1.1],
    [-31, 88, 1.2], [30, 84, 1.1], [-30, 138, 1.15], [29, 152, 1.05], [-28, 174, 1.15], [28, 176, 1.05],
    [-32, 212, 1.2], [32, 208, 1.1], [-33, 248, 1.15], [34, 244, 1.1], [-28, 286, 1.1], [28, 294, 1.05],
    [-30, 316, 1.15], [30, 322, 1.1],
  ] as [number, number, number][]) if (!inBox(x, z, 2.5)) broad(x, z, s);
  for (const [x, z] of [[-27, 86], [-27, 96], [24, 188], [26, 180], [-26, 202], [-20, 318], [22, 318], [-25, 334], [25, 346], [-14, 330]] as [number, number][]) cypress(x, z, 1 + R() * 0.25);
  // P5 Cloud-Gap Orchard: gnarled fruit trees flanking the lane, well clear of the seals and the cloud-gap lane
  for (const z of [282, 289, 302]) for (const x of [-17, -23, 17, 23]) if (!c.seals.some(([sx, sz]) => near(x, z, sx, sz, 5))) orchard(x + (R() - 0.5), z + (R() - 0.5) * 1.5);
  for (const z of [266, 274]) for (const x of [-20, 20]) orchard(x, z);

  // Smooth rounded organic river cobble helper (CreateSphere ellipsoid, never jagged icosahedron shards)
  const cobbleStone = (x: number, z: number, rx: number, ry: number, rz: number, mossy = true) => {
    const y = gAt(x, z);
    const m = MeshBuilder.CreateSphere('vn' + n++, { diameter: 2, segments: 8 }, scene);
    m.scaling.set(rx, ry, rz);
    m.rotation.y = R() * 6.283;
    m.position.set(OX + x, y + ry * 0.35 - 0.04, OZ + z);
    add('rock', m);
    if (mossy && R() < 0.65) {
      const ms = MeshBuilder.CreateSphere('vn' + n++, { diameter: 2, segments: 6 }, scene);
      ms.scaling.set(rx * 0.72, ry * 0.35, rz * 0.72);
      ms.position.set(OX + x, y + ry * 0.85 - 0.04, OZ + z);
      add('moss', ms);
    }
  };

  // ---------- meadow brook (z=35.4..38.6): flowing blue-teal water ribbon + mossy banks + rounded river cobbles + reeds ----------
  {
    const nx = 36, nz = 8, x0 = -11.5, x1 = 11.5, z0 = 35.4, z1 = 38.6;
    const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let iz = 0; iz <= nz; iz++) {
      const vz = iz / nz, z = z0 + (z1 - z0) * vz;
      const edge = Math.abs(vz - 0.5) * 2; // 0 center, 1 bank
      for (let ix = 0; ix <= nx; ix++) {
        const vx = ix / nx, x = x0 + (x1 - x0) * vx;
        const wob = 0.025 * Math.sin(x * 1.1 + vz * 4.0);
        const gy = gAt(x, z) + 0.09 + (1 - edge * edge) * 0.04 + wob;
        pos.push(OX + x, gy, OZ + z);
        uv.push(vx * 6, vz);
        // Luminous blue-teal center transitioning to sunlit turquoise and soft pale foam at the banks
        const foam = edge > 0.78 ? (edge - 0.78) / 0.22 : 0;
        const r = 0.12 + 0.16 * edge + foam * 0.58;
        const g = 0.54 + 0.18 * edge + foam * 0.26;
        const b = 0.68 + 0.16 * edge + foam * 0.14;
        col.push(r, g, b, 1);
      }
    }
    const stride = nx + 1;
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const a = iz * stride + ix, b = a + 1, c0 = a + stride, d = c0 + 1;
      idx.push(a, c0, b, b, c0, d);
    }
    const wm = new Mesh('VillageBrook_Water', scene);
    const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col; vd.uvs = uv;
    const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm); vd.normals = nrm; vd.applyToMesh(wm);
    const wmat = new StandardMaterial('VillageBrook_Water_mat', scene);
    wmat.diffuseColor = new Color3(0.85, 0.96, 1.0);
    wmat.emissiveColor = new Color3(0.16, 0.34, 0.42);
    wmat.specularColor = new Color3(0.65, 0.85, 0.92);
    wmat.specularPower = 36;
    wmat.alpha = 0.92;
    wmat.backFaceCulling = false;
    wm.useVertexColors = true; wm.material = wmat; wm.isPickable = false; wm.receiveShadows = true; wm.freezeWorldMatrix();
  }
  // reeds & smooth river cobbles along both brook banks (strictly outside the x=-2.5..+2.5 footbridge)
  for (const bz of [35.1, 38.9]) for (let i = 0; i < 18; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (2.8 + R() * 7.8), z = bz + (R() - 0.5) * 0.5;
    for (let k = 0; k < 3; k++) cyl('reed', x + (R() - 0.5) * 0.3, gAt(x, z) + 0.6, z + (R() - 0.5) * 0.3, 0.05, 0.015, 1.2 + R() * 0.7, 4);
  }
  for (let i = 0; i < 22; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (2.65 + R() * 8.0), z = 37 + (R() < 0.5 ? -1.75 : 1.75) + (R() - 0.5) * 0.45;
    cobbleStone(x, z, 0.28 + R() * 0.26, 0.14 + R() * 0.1, 0.24 + R() * 0.2, true);
  }

  // ---------- hedges + bushes ----------
  // Phase C: opening meadow + outer valley hillside slopes get Level 1's pink-flowering bushes
  const bush = (x: number, z: number, s: number) => (c.bushes ??= []).push({ x: OX + x, y: gAt(x, z) - 0.04, z: OZ + z, yaw: R() * 6.28, s });
  for (let z = 4; z < 32; z += 1.9) for (const x of [-11.2, 11.2]) if (!nearLamp(x, z, 5.5)) bush(x + (R() - 0.5) * 0.4, z, 0.8 + R() * 0.3);
  for (let z = 41; z < 56; z += 1.9) for (const x of [-9.3, 9.3]) if (!nearLamp(x, z, 5.5)) bush(x, z, 0.75 + R() * 0.25);
  for (const [x, z] of [[-6.5, 10], [7, 16], [-8, 24], [5.5, 48]] as [number, number][]) if (!nearLamp(x, z, 5.5)) bush(x, z, 0.9 + R() * 0.3);
  // Extra hillside pink-bush clusters framing the mill, market, square, and orchard slopes (outside walkable lanes)
  for (const [x, z, s] of [
    [-19, 68, 1.0], [18, 70, 0.95], [-21, 80, 1.05], [20, 86, 1.0], [-20, 134, 1.0], [19, 136, 0.95],
    [-18, 156, 1.0], [18, 158, 1.0], [-20, 178, 1.1], [21, 182, 1.0], [-22, 198, 1.05], [22, 204, 1.0],
    [-22, 276, 1.0], [22, 278, 1.0], [-21, 296, 1.05], [21, 298, 1.0], [-18, 314, 1.0], [19, 316, 1.0],
    [-16, 26, 0.95], [16, 28, 0.95], [-17, 50, 0.95], [17, 52, 0.95],
  ] as [number, number, number][]) if (!inBox(x, z, 1.4) && !nearLamp(x, z, 5.5)) bush(x, z, s);

  // tall reeds + smooth rounded organic mossy river cobbles ringing the Sunpool (no angular icosahedron shards!)
  { const sp = c.sunpool; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + R() * 0.25, rr = sp.r + 0.55 + R() * 0.95, x = sp.x + Math.cos(a) * rr, z = sp.z + Math.sin(a) * rr; if (nearLamp(x, z, 4.6)) continue;
    if (i % 3 === 0) for (let k = 0; k < 4; k++) cyl('reed', x + (R() - 0.5) * 0.35, gAt(x, z) + 0.7, z + (R() - 0.5) * 0.35, 0.05, 0.015, 1.3 + R() * 0.7, 4);
    else cobbleStone(x, z, 0.24 + R() * 0.22, 0.12 + R() * 0.09, 0.2 + R() * 0.18, true); } }
  // hedge along the orchard wall top (not the lane side)
  for (let z = 216; z < 261; z += 1.8) if (!near(-4, z, c.hush[0], c.hush[1], 7)) blob('hedge', -6.2, gAt(-16.5, z) + 3.2 + 0.3, z, 0.8, 0.6);

  // ---------- Hush Lamp Memorial Plaza: weathered/cracked flagstones + kerb + moss + fallen leaves/petals (strictly dark/somber) ----------
  {
    const [hx, hz] = c.hush;
    drapeDisc(scene, 'HushPlaza_Flags', OX, OZ, gAt, hx, hz, 4.3, 0.035, [0.64, 0.62, 0.59], [0.51, 0.49, 0.47], R, add);
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, x = hx + Math.cos(a) * 4.45, z = hz + Math.sin(a) * 4.45; box('kerb', x, gAt(x, z) + 0.08, z, 0.95, 0.22, 0.34, -a + Math.PI / 2); if (i % 4 === 1) blob('moss', x, gAt(x, z) + 0.2, z, 0.25, 0.4, 0); }
    // Subtle moss seams & weathered crack strips across the memorial flagstones
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + R() * 0.3, rr = 1.2 + R() * 2.6, x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr;
      box('moss', x, gAt(x, z) + 0.045, z, 0.45 + R() * 0.4, 0.02, 0.09, R() * Math.PI);
    }
    // Fallen autumn/dry leaves & pale petals resting flat around the memorial plinth and huddled darkened creatures
    for (let i = 0; i < 48; i++) {
      const a = R() * Math.PI * 2, rr = 0.65 + R() * 3.2, x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr;
      const k = i % 3 === 0 ? 'palePetal' : 'dryLeaf';
      box(k, x, gAt(x, z) + 0.05, z, 0.14 + R() * 0.1, 0.015, 0.09 + R() * 0.07, R() * Math.PI);
    }
  }

  // ---------- cobble lanes (draped strips; cut inside every lamp ring; tapered stepping stones before Pasture Gate z=62) ----------
  const lanes: [number, number][][] = [
    [[0, 61.5], [0, 222]], [[0, 238], [0, 320]],
    [[-1, 96], [-15, 93]], [[1, 112], [12, 111]], [[0, 150], [-7, 150]], [[0, 150], [7, 150]], [[1, 200], [11, 200]],
  ];
  for (const ln of lanes) drapeStrip(scene, OX, OZ, gAt, ln, 2.4, (x, z) => nearLamp(x, z, 5.0) || inBox(x, z, -0.2), R, add);
  // Natural stepping-stone taper approaching Pasture Gate (z=56.5..61.4) so there is no abrupt rectangular cobble edge
  for (const [sx, sz, sw, sd, ry] of [
    [-0.55, 60.8, 0.85, 0.62, 0.12], [0.55, 60.5, 0.8, 0.58, -0.15], [0.0, 59.7, 0.9, 0.65, 0.08],
    [-0.48, 58.9, 0.72, 0.55, -0.2], [0.42, 58.4, 0.68, 0.52, 0.22], [-0.15, 57.5, 0.62, 0.48, 0.1],
  ] as [number, number, number, number, number][]) {
    if (!nearLamp(sx, sz, 4.9)) box('kerb', sx, gAt(sx, sz) + 0.03, sz, sw, 0.05, sd, ry);
  }

  // ---------- scatter (thin instances): grass/fern tufts + wildflowers ----------
  const tufts: Matrix[] = [], flowers: Matrix[] = [];
  for (let i = 0; i < 1500; i++) {
    const x = -29 + R() * 58, z = 2 + R() * 350;
    if (z < 62 && Math.abs(x) > 11) continue; if (Math.abs(x) < 2.2) continue;
    if (inBox(x, z, 0.8) || nearLamp(x, z, 5.2) || near(x, z, c.sunpool.x, c.sunpool.z, c.sunpool.r + 1.5) || c.seals.some(([sx, sz]) => near(x, z, sx, sz, 2.5))) continue;
    if (trunk && near(x, z, trunk.x, trunk.z, 9)) continue;
    // Strip ALL grass tufts & wildflowers from the brook ribbon AND the footbridge footprint
    if (Math.abs(z - 37) < 2.6 && Math.abs(x) < 12.5) continue;
    if (Math.abs(x) < 3.4 && z >= 33.2 && z <= 40.8) continue;
    const s = 0.6 + R() * 0.7;
    const m = Matrix.Compose(new Vector3(s, s * (0.8 + R() * 0.6), s), Quaternion.RotationAxis(Vector3.Up(), R() * 6.28), new Vector3(OX + x, gAt(x, z) - 0.03, OZ + z));
    if (R() < 0.32 && ((z > 66 && z < 92) || z < 60 || (z > 262 && z < 340))) flowers.push(m); else tufts.push(m);
  }
  const out: Mesh[] = [];
  const mat = (k: string) => { const [hex, e] = PAL[k] ?? ['#ff00ff', 0.3]; const m = new StandardMaterial('VillageNature_' + k, scene); const col = Color3.FromHexString(hex); m.diffuseColor = col.scale(k.startsWith('bark') ? 0.4 : 0.8); /* weathered walnut bark stays dark in full sun */ m.emissiveColor = col.scale(e); m.specularColor = Color3.Black(); return m; };
  // Phase C: a clump of 9 bent grass blades (normals lean up so it shades like the meadow) replaces the old cone spike
  const tuft = new Mesh('VillageNature_tufts', scene);
  { const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let b = 0; b < 9; b++) {
      const a = (b / 9) * 6.283 + 0.5 * (b % 2), lean = 0.14 + 0.08 * (b % 3), h = 0.38 + 0.1 * ((b * 7) % 3), w = 0.045, ca = Math.cos(a), sa = Math.sin(a), px = -sa * w, pz = ca * w, o = 0.06 * ((b % 3) - 1), base = pos.length / 3;
      pos.push(o * ca + px, 0, o * sa + pz, o * ca - px, 0, o * sa - pz, ca * (lean * 0.45 + o) + px * 0.6, h * 0.55, sa * (lean * 0.45 + o) + pz * 0.6, ca * (lean * 0.45 + o) - px * 0.6, h * 0.55, sa * (lean * 0.45 + o) - pz * 0.6, ca * (lean + o), h, sa * (lean + o));
      for (let v = 0; v < 5; v++) nor.push(ca * 0.3, 0.92, sa * 0.3);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
    }
    const vd = new VertexData(); const col: number[] = []; for (let b = 0; b < 9; b++) { const j = 0.9 + 0.2 * ((b * 5) % 3) / 2; col.push(0.17 * j, 0.36 * j, 0.11 * j, 1, 0.17 * j, 0.36 * j, 0.11 * j, 1, 0.33 * j, 0.55 * j, 0.17 * j, 1, 0.33 * j, 0.55 * j, 0.17 * j, 1, 0.78 * j, 0.68 * j, 0.3 * j, 1); }
    vd.positions = pos; vd.normals = nor; vd.indices = idx; vd.colors = col; vd.applyToMesh(tuft); }
  { const tm = mat('grassBlade'); tm.backFaceCulling = false; tm.diffuseColor = new Color3(0.95, 0.95, 0.9); tm.emissiveColor = new Color3(0.07, 0.1, 0.035); tuft.material = tm; tuft.useVertexColors = true; } tuft.isPickable = false; tuft.receiveShadows = true; tuft.thinInstanceAdd(tufts); tuft.freezeWorldMatrix(); out.push(tuft);
  // Phase C: wildflowers in three colours (cream, pink, gold): rounded blooms on short stems, thin instances
  const fsets: Matrix[][] = [[], [], []]; flowers.forEach((m, i) => fsets[i % 3].push(m));
  (['blossom', 'fpink', 'fgold'] as const).forEach((k, i) => {
    if (!fsets[i].length) return;
    const head = MeshBuilder.CreateIcoSphere('vnf', { radius: 0.1, subdivisions: 1 }, scene); head.scaling.y = 0.55; head.position.y = 0.3; head.bakeCurrentTransformIntoVertices();
    const stem = MeshBuilder.CreateCylinder('vns', { diameter: 0.025, height: 0.3, tessellation: 3 }, scene); stem.position.y = 0.15; stem.bakeCurrentTransformIntoVertices();
    const fl = Mesh.MergeMeshes([head, stem], true, true)!; fl.name = 'VillageNature_flowers_' + k;
    const fm = mat(k); fm.emissiveColor = Color3.FromHexString(PAL[k][0]).scale(0.42); fl.material = fm; fl.isPickable = false; fl.receiveShadows = true; fl.thinInstanceAdd(fsets[i]); fl.freezeWorldMatrix(); out.push(fl);
  });

  for (const [k, ms] of Object.entries(bins)) {
    const merged = Mesh.MergeMeshes(ms, true, true);
    if (!merged) continue;
    merged.name = 'VillageNature_' + k; merged.material = k === 'cobble' || k === 'flags' ? merged.material : mat(k);
    merged.isPickable = false; merged.receiveShadows = true; merged.freezeWorldMatrix();
    out.push(merged);
  }
  return out;
}

// vertex-coloured, terrain-draped cobble strip along a polyline; quads failing keep() are skipped
function drapeStrip(scene: Scene, OX: number, OZ: number, gAt: (x: number, z: number) => number, pts: [number, number][], width: number,
  skip: (x: number, z: number) => boolean, R: () => number, add: (k: string, m: Mesh) => Mesh) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], across = 4;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / 0.7));
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let i = 0; i < steps; i++) for (let j = 0; j < across; j++) {
      const t0 = i / steps, t1 = (i + 1) / steps, u0 = (j / across - 0.5) * width, u1 = ((j + 1) / across - 0.5) * width;
      const cx = ax + (bx - ax) * (t0 + t1) / 2 + nx * (u0 + u1) / 2, cz = az + (bz - az) * (t0 + t1) / 2 + nz * (u0 + u1) / 2;
      if (skip(cx, cz)) continue;
      const edge = j === 0 || j === across - 1, v = 0.64 + R() * 0.16 - (edge ? 0.06 : 0);
      const base = pos.length / 3;
      for (const [t, u] of [[t0, u0], [t0, u1], [t1, u0], [t1, u1]]) {
        const x = ax + (bx - ax) * t + nx * u, z = az + (bz - az) * t + nz * u;
        pos.push(OX + x, gAt(x, z) + 0.035, OZ + z); col.push(v * 1.02, v * 0.97, v * 0.88, 1);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  if (!idx.length) return;
  const m = new Mesh('vnLane', scene); const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
  const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals); vd.normals = normals; vd.applyToMesh(m);
  const mt = new StandardMaterial('VillageNature_cobble', scene); mt.diffuseColor = new Color3(0.9, 0.86, 0.78); mt.emissiveColor = new Color3(0.06, 0.055, 0.045); mt.specularColor = Color3.Black(); mt.zOffset = -1; mt.backFaceCulling = false;
  m.useVertexColors = true; m.material = mt; add('cobble', m);
}

function drapeDisc(scene: Scene, name: string, OX: number, OZ: number, gAt: (x: number, z: number) => number, cx: number, cz: number, r: number, lift: number,
  cA: number[], cB: number[], R: () => number, add: (k: string, m: Mesh) => Mesh) {
  const NR = 6, NA = 28, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const r0 = (i / NR) * r, r1 = ((i + 1) / NR) * r, a0 = (j / NA) * Math.PI * 2, a1 = ((j + 1) / NA) * Math.PI * 2;
    const c = R() < 0.5 ? cA : cB, k = 0.9 + R() * 0.15, base = pos.length / 3;
    for (const [rr, aa] of [[r0, a0], [r0, a1], [r1, a0], [r1, a1]]) { const x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr; pos.push(OX + x, gAt(x, z) + lift, OZ + z); col.push(c[0] * k, c[1] * k, c[2] * k, 1); }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const m = new Mesh(name, scene); const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
  const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals); vd.normals = normals; vd.applyToMesh(m);
  const mt = new StandardMaterial(name + '_mat', scene); mt.diffuseColor = new Color3(0.85, 0.83, 0.8); mt.emissiveColor = new Color3(0.14, 0.14, 0.13); mt.specularColor = Color3.Black(); mt.zOffset = -1; mt.backFaceCulling = false;
  m.useVertexColors = true; m.material = mt; add('flags', m);
}
