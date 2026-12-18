// Overhaul & Storybook Polish Pass (Level 2 only): handcrafted footbridge, smoothly sloped flanking gate walls,
// double timber-and-iron gates, terraced garden & Weaver's Row walls, framed market awnings, volumetric bright
// horizontal cumulus clouds, calibrated Anti-Sun violet-indigo shadow floor, and merged village props.
// Level 1 never imports this file.
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { EngineKit } from '../types/index.js';
import { cloudGeo } from './props.js';

export interface OHBox { id: string; x: number; z: number; w: number; h: number; d: number; yaw?: number; surface?: string }
type GAt = (x: number, z: number) => number;

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Warm Cotswold village palette calibrated so sunlit stone NEVER clips to pure white.
const PAL: Record<string, [string, number]> = {
  stone: ['#9b8e7b', 0.20],
  carved: ['#c9baa0', 0.22],
  moss: ['#6c8f52', 0.24],
  timber: ['#78583e', 0.20],
  tile: ['#be6646', 0.20],
  plasterA: ['#e8ce9f', 0.26],
  plasterB: ['#e5c3b3', 0.26],
  plasterC: ['#ced7bc', 0.26],
  plasterD: ['#cad4de', 0.26],
  plasterE: ['#ece0c8', 0.26],
  iron: ['#464c52', 0.14],
  sign: ['#88583a', 0.22],
  signB: ['#4e6e5c', 0.22],
  glass: ['#3e4650', 0.12],
  shutter: ['#6d8e7e', 0.22],
  shutterB: ['#798ba4', 0.22],
  door: ['#6b4a35', 0.20],
  flowerP: ['#ef8fb0', 0.42],
  flowerG: ['#f2cd5c', 0.42],
  flowerR: ['#e0604c', 0.38],
  leaf: ['#5e8f4c', 0.28],
};

function triPrism(name: string, scene: Scene, base: number, height: number, depth: number): Mesh {
  const b = base / 2, d = depth / 2;
  const P = [[-b, 0], [b, 0], [0, height]];
  const pos: number[] = [], idx: number[] = [];
  const quad = (a: number[], bb: number[], c: number[], e: number[]) => { const o = pos.length / 3; pos.push(...a, ...bb, ...c, ...e); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  { const o = pos.length / 3; pos.push(P[0][0], P[0][1], -d, P[2][0], P[2][1], -d, P[1][0], P[1][1], -d); idx.push(o, o + 1, o + 2); }
  { const o = pos.length / 3; pos.push(P[0][0], P[0][1], d, P[1][0], P[1][1], d, P[2][0], P[2][1], d); idx.push(o, o + 1, o + 2); }
  for (let i = 0; i < 3; i++) { const p0 = P[i], p1 = P[(i + 1) % 3]; quad([p0[0], p0[1], -d], [p1[0], p1[1], -d], [p1[0], p1[1], d], [p0[0], p0[1], d]); }
  const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
  const uv: number[] = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] + pos[i + 2], pos[i + 1]);
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv;
  const m = new Mesh(name, scene); vd.applyToMesh(m);
  return m;
}

/** Footbridge deck height curve along z=34.2..39.8 (smooth arch clearing the sparkling brook at z=37). */
export function footbridgeDeckY(z: number, gAt: GAt): number {
  const z0 = 34.2, z1 = 39.8;
  const t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0)));
  const y0 = gAt(0, z0) + 0.08, y1 = gAt(0, z1) + 0.08;
  return y0 * (1 - t) + y1 * t + 0.34 * Math.sin(t * Math.PI);
}

/** Flanking wall extents for ground gates (pastureGate uses buildL1Fence at z=62). Shared by visuals + solid colliders. */
export const GATE_FLANK_RUNS: { id: string; z: number; segs: [number, number][] }[] = [
  { id: 'greenhouseGate', z: 124, segs: [[-26, -2.4], [2.4, 26]] },
  { id: 'marketGate', z: 166, segs: [[-26, -2.4], [2.4, 26]] },
  { id: 'rootDoor', z: 279.5, segs: [[-24, -2.4], [2.4, 24]] },
  { id: 'orchardGate', z: 306, segs: [[-24, -2.4], [2.4, 24]] },
];

export function buildVillageOverhaul(scene: Scene, K: EngineKit, OX: number, OZ: number, gAt: GAt, boxes: OHBox[]): void {
  const bins: Record<string, Mesh[]> = {}, casters: Record<string, Mesh[]> = {};
  let n = 0;
  const R = rng(20261217);
  const add = (k: string, m: Mesh, cast = false) => { ((cast ? casters : bins)[k] ||= []).push(m); m.isPickable = false; return m; };
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0, cast = false) => {
    const m = MeshBuilder.CreateBox('oh' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m, cast);
  };
  const cyl = (k: string, x: number, y: number, z: number, dia: number, h: number, tess = 8, rx = 0, ry = 0, rz = 0) => {
    const m = MeshBuilder.CreateCylinder('oh' + n++, { diameter: dia, height: h, tessellation: tess }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m);
  };
  const blob = (k: string, x: number, y: number, z: number, r: number, sy = 1) => {
    const m = MeshBuilder.CreateIcoSphere('oh' + n++, { radius: r, subdivisions: 2, flat: false, updatable: true }, scene);
    const p = m.getVerticesData('position')!, ph = R() * 9;
    for (let i = 0; i < p.length; i += 3) { const f = 1 + 0.14 * Math.sin(p[i] / r * 3.1 + ph) * Math.sin(p[i + 1] / r * 2.7 + ph) * Math.sin(p[i + 2] / r * 3.3 + ph); p[i] *= f; p[i + 1] *= f; p[i + 2] *= f; }
    const nr: number[] = []; for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; nr.push(p[i] / l, p[i + 1] / l, p[i + 2] / l); }
    m.setVerticesData('position', p); m.setVerticesData('normal', nr);
    m.position.set(OX + x, y, OZ + z); m.scaling.y = sy; return add(k, m);
  };
  const by = Object.fromEntries(boxes.map((b) => [b.id, b]));

  // ---------------------------------------------------------------- 1. Handcrafted Meadow Footbridge (z=34.2..39.8)
  {
    const z0 = 34.2, z1 = 39.8, planks = 18, step = (z1 - z0) / planks;
    for (let i = 0; i < planks; i++) {
      const zc = z0 + (i + 0.5) * step;
      const yc = footbridgeDeckY(zc, gAt);
      const slope = Math.atan2(footbridgeDeckY(zc + 0.15, gAt) - footbridgeDeckY(zc - 0.15, gAt), 0.3);
      box('timber', 0, yc - 0.05, zc, 3.65, 0.12, step * 0.88, -slope, 0, 0);
    }
    // 3 longitudinal timber stringer beams + inner walkway timber guard curbs
    for (const sx of [-1.45, 0, 1.45]) {
      for (let i = 0; i < 6; i++) {
        const za = z0 + (z1 - z0) * (i / 6), zb = z0 + (z1 - z0) * ((i + 1) / 6), zc = (za + zb) * 0.5;
        const ya = footbridgeDeckY(za, gAt) - 0.18, yb = footbridgeDeckY(zb, gAt) - 0.18;
        box('timber', sx, (ya + yb) * 0.5, zc, 0.22, 0.22, Math.hypot(zb - za, yb - ya) + 0.08, -Math.atan2(yb - ya, zb - za), 0, 0);
      }
    }
    for (const az of [34.45, 39.55]) {
      const dy = footbridgeDeckY(az, gAt), gy = gAt(0, az) - 0.8;
      box('stone', 0, (dy - 0.12 + gy) * 0.5, az, 4.4, Math.max(0.5, dy - 0.12 - gy), 0.85);
    }
    // Solid stone side parapets along LEFT (x=-2.05) and RIGHT (x=+2.05) with curved arch coping & corner flower-planter piers
    for (const sx of [-2.05, 2.05]) {
      for (let i = 0; i < 6; i++) {
        const za = z0 + (z1 - z0) * (i / 6), zb = z0 + (z1 - z0) * ((i + 1) / 6), zc = (za + zb) * 0.5;
        const yA = footbridgeDeckY(za, gAt) + 0.88, yB = footbridgeDeckY(zb, gAt) + 0.88;
        const yTop = (yA + yB) * 0.5;
        const yBot = gAt(sx, zc) - 0.7;
        const h = Math.max(0.9, yTop - yBot);
        const sl = Math.atan2(yB - yA, zb - za);
        box('stone', sx, yBot + h * 0.5, zc, 0.50, h, (zb - za) + 0.08);
        box('carved', sx, yTop + 0.07, zc, 0.64, 0.15, Math.hypot(zb - za, yB - yA) + 0.08, -sl, 0, 0);
        // Subtle hanging moss & ivy over outer parapet wall
        if (i === 2 || i === 3) {
          blob('moss', sx + (sx > 0 ? 0.28 : -0.28), yTop - 0.18, zc, 0.24, 0.7);
          blob('leaf', sx + (sx > 0 ? 0.30 : -0.30), yTop - 0.42, zc + 0.2, 0.20, 1.1);
        }
      }
      // Corner carved stone piers topped with warm flower planters
      for (const pz of [z0 - 0.08, z1 + 0.08]) {
        const yTop = footbridgeDeckY(pz, gAt) + 1.06, yBot = gAt(sx, pz) - 0.75;
        box('stone', sx, (yTop + yBot) * 0.5, pz, 0.74, yTop - yBot, 0.74);
        box('carved', sx, yTop + 0.08, pz, 0.88, 0.16, 0.88);
        box('timber', sx, yTop + 0.26, pz, 0.58, 0.22, 0.58);
        blob('leaf', sx, yTop + 0.44, pz, 0.28, 0.65);
        blob(pz < 37 ? 'flowerP' : 'flowerG', sx + (sx > 0 ? -0.1 : 0.1), yTop + 0.54, pz, 0.16, 0.75);
        blob('flowerP', sx + (sx > 0 ? 0.12 : -0.12), yTop + 0.50, pz + 0.1, 0.14, 0.75);
      }
    }
  }

  // ---------------------------------------------------------------- 2. Smoothly Sloped Flanking Stone-and-Timber Gate Walls
  for (const gf of GATE_FLANK_RUNS) {
    for (const [xa, xb] of gf.segs) {
      const len = xb - xa, segs = Math.max(2, Math.round(len / 3.0)), step = len / segs;
      for (let i = 0; i < segs; i++) {
        const x0 = xa + i * step, x1 = x0 + step, xc = (x0 + x1) * 0.5;
        const g0 = gAt(x0, gf.z), g1 = gAt(x1, gf.z), gc = gAt(xc, gf.z);
        const top0 = g0 + 1.45, top1 = g1 + 1.45, topMid = (top0 + top1) * 0.5;
        const gyMin = Math.min(g0, g1, gc) - 1.1;
        const h = Math.max(1.6, topMid - gyMin);
        const sl = Math.atan2(top1 - top0, step);
        const diagLen = Math.hypot(step, top1 - top0);
        // Grounded stone masonry base + smoothly sloped carved coping cap & weathered timber top rail
        box('stone', xc, gyMin + h * 0.5, gf.z, step + 0.12, h, 0.54);
        box('carved', xc, topMid + 0.08, gf.z, diagLen + 0.14, 0.16, 0.66, 0, 0, sl);
        box('timber', xc, topMid + 0.50, gf.z, diagLen + 0.08, 0.15, 0.18, 0, 0, sl);
        box('timber', x0, top0 + 0.34, gf.z, 0.24, 0.72, 0.24);
        // Stone pier & mossy base every 3rd segment so long valley walls feel architectural and rhythmic
        if (i > 0 && i % 3 === 0) {
          box('stone', x0, gyMin + (top0 + 0.18 - gyMin) * 0.5, gf.z, 0.76, (top0 + 0.18) - gyMin, 0.76);
          box('carved', x0, top0 + 0.26, gf.z, 0.88, 0.16, 0.88);
          blob('moss', x0, g0 + 0.12, gf.z - 0.42, 0.26, 0.55);
        }
        if (i % 2 === 1) {
          blob('leaf', xc, topMid + 0.02, gf.z - 0.34, 0.24, 0.85);
          if (i % 4 === 1) blob('flowerP', xc + 0.15, topMid + 0.12, gf.z - 0.38, 0.13, 0.75);
        }
      }
      box('timber', xb, gAt(xb, gf.z) + 1.79, gf.z, 0.24, 0.72, 0.24);
    }
  }

  // ---------------------------------------------------------------- 3. Gabled Timber-and-Terracotta Roofs (mobile z-fighting safe)
  for (const id of ['mill', 'cottageA', 'cottageB', 'stallW', 'stallE']) {
    const b = by[id]; if (!b) continue;
    const top = gAt(b.x, b.z) + b.h, span = b.w, half = span / 2, eave = id.startsWith('stall') ? 0.75 : 0.55, gov = 0.44;
    const rise = half * (id === 'mill' ? 0.95 : 0.78), th = Math.atan2(rise, half), hr = half + eave, slab = hr / Math.cos(th), L = b.d + 2 * gov;
    for (const s of [-1, 1]) {
      const cx = s * hr / 2, cy = top + rise - (hr / 2) * Math.tan(th) + 0.2;
      box('tile', b.x + cx, cy, b.z, slab, 0.22, L, 0, 0, -s * th, true);
      for (let zz = -b.d / 2; zz <= b.d / 2 + 1e-3; zz += b.d / Math.max(2, Math.round(b.d / 0.9))) box('timber', b.x + s * (half + eave * 0.55), top - 0.12, b.z + zz, eave * 1.05, 0.12, 0.12, 0, 0, -s * th);
      box('timber', b.x + s * (hr + 0.04), top + rise - hr * Math.tan(th) - 0.02, b.z, 0.1, 0.26, L - 0.06);
    }
    box('tile', b.x, top + rise + 0.26, b.z, 0.36, 0.24, L + 0.06);
    for (const e of [-1, 1]) {
      const g = triPrism('oh' + n++, scene, span - 0.08, rise - 0.04, 0.16); g.position.set(OX + b.x, top, OZ + b.z + e * (b.d / 2 + 0.08)); add(id.startsWith('stall') ? 'timber' : 'plasterE', g, true);
      for (const s of [-1, 1]) box('timber', b.x + s * hr / 2 * 0.98, top + rise - (hr / 2) * Math.tan(th) + 0.06, b.z + e * (b.d / 2 + gov + 0.04), slab, 0.22, 0.1, 0, 0, -s * th);
      box('timber', b.x, top + rise * 0.45, b.z + e * (b.d / 2 + 0.22), 0.16, rise * 0.86, 0.08);
      box('timber', b.x, top + 0.06, b.z + e * (b.d / 2 + 0.22), span + 0.2, 0.16, 0.1);
    }
    if (id.startsWith('stall')) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = b.x + sx * (half + eave * 0.85), pz = b.z + sz * (b.d / 2 + 0.2), gy = gAt(px, pz) - 0.3;
        box('timber', px, (gy + top) / 2, pz, 0.18, top - gy, 0.18);
      }
      // Festive floral garland swags tucked along stall gable eaves
      const sideS = b.x < 0 ? 1 : -1;
      for (let k = 0; k < 5; k++) {
        const gz = b.z - b.d * 0.38 + k * (b.d * 0.19);
        blob('leaf', b.x + sideS * (half + 0.18), top - 0.08 - Math.sin((k / 4) * Math.PI) * 0.18, gz, 0.16, 0.8);
        if (k % 2 === 1) blob(k === 1 ? 'flowerP' : 'flowerG', b.x + sideS * (half + 0.24), top - 0.14, gz, 0.12, 0.75);
      }
    }
  }

  // ---------------------------------------------------------------- 4. Weaver's Row: varied half-timbered bays + storybook garden retaining wall
  {
    const b = by.rowHousesE;
    if (b) {
      const y0 = gAt(b.x, b.z), fx = b.x - b.w / 2, houses = 6, hw = b.d / houses;
      const plasters = ['plasterA', 'plasterB', 'plasterC', 'plasterD', 'plasterE', 'plasterA'];
      const roofRise = [2.4, 3.6, 1.8, 3.2, 2.6, 3.9], ridgeDepth = [6, 5, 7, 5.5, 6.5, 5];
      for (let i = 0; i < houses; i++) {
        const zc = b.z - b.d / 2 + hw * (i + 0.5), pw = hw - 0.5;
        const jet = i % 3 === 1 ? 0.0 : 0.35;
        const laneY = gAt(fx - 0.4, zc);
        const pH = Math.max(1.2, (y0 + 1.0) - (laneY - 0.8));
        box('stone', fx - 0.06, (laneY - 0.8) + pH * 0.5, zc, 0.32, pH, hw + 0.04);
        box(plasters[i], fx - 0.08 - jet / 2, y0 + 4.5 + (b.h - 4.5) / 2, zc, 0.10 + jet, b.h - 4.5 - 0.1, pw);
        box(plasters[(i + 3) % 6], fx - 0.08, y0 + 2.55, zc, 0.08, 3.6, pw);
        if (jet > 0) { box('timber', fx - jet - 0.1, y0 + 4.45, zc, 0.22, 0.32, pw + 0.2); for (let k = -2; k <= 2; k++) box('timber', fx - jet / 2 - 0.08, y0 + 4.05, zc + k * pw / 4.6, jet + 0.1, 0.5, 0.18, 0, 0, 0.6); }
        const ox = fx - jet - 0.17;
        for (const [ya, yb] of [[4.6, 8.8], [8.8, b.h - 0.2]]) {
          const hgt = yb - ya, ym = y0 + (ya + yb) / 2;
          for (const zz of [-pw / 2 + 0.12, pw / 2 - 0.12]) box('timber', ox, ym, zc + zz, 0.14, hgt, 0.22);
          box('timber', ox, y0 + yb - 0.1, zc, 0.14, 0.2, pw);
          const bay = pw / 2 - 1.1, ang = Math.atan2(hgt, bay * 0.9);
          if (i % 2 === 0) { for (const s of [-1, 1]) box('timber', ox, ym, zc + s * (pw / 2 - bay / 2 - 0.1), 0.12, Math.hypot(hgt, bay) * 0.98, 0.16, s * (Math.PI / 2 - ang), 0, 0); }
          else { for (const s of [-1, 1]) box('timber', ox, ym, zc + s * 0.2 * pw, 0.12, hgt * 1.02, 0.16, s * 0.42, 0, 0); }
        }
        const gFace = fx - 0.14;
        box('carved', gFace - 0.03, y0 + 1.2, zc - 1.6, 0.06, 2.4, 1.48);
        box('door', gFace - 0.08, y0 + 1.1, zc - 1.6, 0.05, 2.1, 1.14);
        box('timber', gFace - 0.12, y0 + 2.32, zc - 1.6, 0.16, 0.2, 1.66);
        for (const [u, v, isUpper] of [[1.6, 2.0, false], [-1.6, 6.4, true], [1.6, 6.4, true], [-1.6, 10.8, true], [1.6, 10.8, true]] as [number, number, boolean][]) {
          const wz = zc + u, wy = y0 + v, wf = isUpper ? (fx - jet - 0.14) : gFace;
          box('carved', wf - 0.04, wy, wz, 0.06, 1.48, 1.28);
          box('glass', wf - 0.09, wy, wz, 0.04, 1.16, 0.96);
          box('timber', wf - 0.12, wy, wz, 0.03, 1.16, 0.08);
          for (const s of [-1, 1]) box((i + (isUpper ? 1 : 0)) % 2 ? 'shutter' : 'shutterB', wf - 0.08, wy, wz + s * 0.88, 0.05, 1.24, 0.42);
          if (v < 8) {
            box('timber', wf - 0.18, wy - 0.92, wz, 0.34, 0.28, 1.32);
            for (let k = 0; k < 5; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf', 'leaf'][(k + i) % 5], wf - 0.2 + (R() - 0.5) * 0.12, wy - 0.72 + R() * 0.06, wz - 0.5 + k * 0.25, 0.15 + R() * 0.04, 0.8);
          }
        }
        if (i % 2 === 0) {
          const sz = zc - pw / 2 + 0.9;
          box('iron', fx - 0.7, y0 + 3.55, sz, 1.3, 0.07, 0.07);
          box('iron', fx - 0.35, y0 + 3.25, sz, 0.07, 0.6, 0.07, 0, 0, -0.75);
          box(i % 4 === 0 ? 'sign' : 'signB', fx - 0.9, y0 + 3.0, sz, 0.85, 0.62, 0.07);
          box('carved', fx - 0.9, y0 + 3.0, sz, 0.55, 0.3, 0.11);
          for (const s of [-1, 1]) box('iron', fx - 0.9 + s * 0.32, y0 + 3.4, sz, 0.03, 0.22, 0.03);
        }
        const rr = roofRise[i], top = y0 + b.h, dep = ridgeDepth[i], half = pw / 2 + 0.25, th = Math.atan2(rr, half), slab = (half + 0.35) / Math.cos(th);
        const gx = fx + dep / 2 - 0.3;
        const g = triPrism('oh' + n++, scene, pw + 0.5, rr, 0.24); g.rotation.y = Math.PI / 2; g.position.set(OX + fx - 0.2, top, OZ + zc); add(plasters[i], g);
        for (const s of [-1, 1]) {
          box('tile', gx, top + rr / 2 + 0.08, zc + s * (half + 0.35) / 2, dep, 0.18, slab, s * th, 0, 0);
          box('timber', fx - 0.36, top + rr / 2 + 0.02, zc + s * (half / 2), 0.12, 0.22, (half) / Math.cos(th) + 0.3, s * th, 0, 0);
        }
        box('tile', gx, top + rr + 0.24, zc, dep, 0.22, 0.32);
        if (i % 2 === 1) { box('stone', fx + dep * 0.6, top + rr * 0.6 + 0.9, zc + pw * 0.22, 0.7, 2.2, 0.7); box('stone', fx + dep * 0.6, top + rr * 0.6 + 2.05, zc + pw * 0.22, 0.86, 0.14, 0.86); }
        if (i > 0) for (let q = 0; q < 7; q++) box('stone', fx - 0.12, y0 + 0.4 + q * 2.0, zc - hw / 2, 0.2, 0.7, q % 2 ? 0.5 : 0.7);
      }
      // South & north ends of Weaver's Row
      const fz = b.z - b.d / 2, bays = 3, bw = b.w / bays;
      const cols = ['plasterB', 'plasterD', 'plasterA'];
      for (let i = 0; i < bays; i++) {
        const xc = b.x - b.w / 2 + bw * (i + 0.5);
        box(cols[i], xc, y0 + 4.5 + (b.h - 4.5) / 2, fz - 0.07, bw - 0.4, b.h - 4.6, 0.06);
        box(cols[(i + 1) % 3], xc, y0 + 2.2, fz - 0.07, bw - 0.4, 4.3, 0.06);
        for (const s of [-1, 1]) box('timber', xc + s * (bw / 2 - 0.12), y0 + b.h / 2, fz - 0.14, 0.26, b.h, 0.12);
        for (const v of [4.45, 8.8, b.h - 0.15]) box('timber', xc, y0 + v, fz - 0.14, bw, 0.22, 0.12);
        for (const v of [6.5, 10.9]) for (const u of [-2.4, 0, 2.4]) {
          if (u === 0 && v > 10) continue;
          const wx = xc + u, wy = y0 + v;
          box('carved', wx, wy, fz - 0.14, 1.32, 1.52, 0.06); box('glass', wx, wy, fz - 0.19, 1.0, 1.2, 0.04); box('timber', wx, wy, fz - 0.22, 0.08, 1.2, 0.03);
          for (const s of [-1, 1]) box(i % 2 ? 'shutterB' : 'shutter', wx + s * 0.88, wy, fz - 0.18, 0.42, 1.25, 0.05);
          box('timber', wx, wy - 0.95, fz - 0.28, 1.34, 0.28, 0.34);
          for (let k = 0; k < 5; k++) blob(['flowerP', 'flowerR', 'leaf', 'flowerG', 'leaf'][(k + i) % 5], wx - 0.5 + k * 0.25, wy - 0.75, fz - 0.3, 0.15, 0.8);
        }
        if (i === 1) { box('carved', xc, y0 + 1.2, fz - 0.14, 1.6, 2.5, 0.06); box('door', xc, y0 + 1.1, fz - 0.19, 1.2, 2.2, 0.05); box('timber', xc, y0 + 2.4, fz - 0.23, 1.8, 0.2, 0.18); }
        else { box('carved', xc, y0 + 2.0, fz - 0.14, 3.0, 1.7, 0.06); box('glass', xc, y0 + 2.0, fz - 0.19, 2.6, 1.4, 0.04); for (const u of [-0.65, 0.65]) box('timber', xc + u, y0 + 2.0, fz - 0.22, 0.08, 1.4, 0.03); box('timber', xc, y0 + 1.05, fz - 0.3, 3.0, 0.3, 0.4); }
        const gr = [2.6, 3.8, 2.0][i], gg = triPrism('oh' + n++, scene, bw - 0.2, gr, 0.3); gg.position.set(OX + xc, y0 + b.h, OZ + fz + 0.1); add(cols[i], gg);
        for (const s of [-1, 1]) { const th = Math.atan2(gr, bw / 2); box('timber', xc + s * bw / 4, y0 + b.h + gr / 2 + 0.05, fz - 0.12, (bw / 2) / Math.cos(th) + 0.2, 0.24, 0.12, 0, 0, -s * th); }
        if (i !== 1) { box('stone', xc + bw * 0.25, y0 + b.h + 1.2, fz + 1.2, 0.8, 2.4, 0.8); box('stone', xc + bw * 0.25, y0 + b.h + 2.45, fz + 1.2, 0.96, 0.14, 0.96); }
      }
      for (let q = 0; q < 7; q++) for (const xe of [b.x - b.w / 2, b.x + b.w / 2]) box('stone', xe, y0 + 0.4 + q * 2.0, fz - 0.1, q % 2 ? 0.5 : 0.7, 0.7, 0.22);
      const nz = b.z + b.d / 2;
      for (let i = 0; i < 3; i++) {
        const xc = b.x - b.w / 2 + bw * (i + 0.5);
        box(cols[(i + 1) % 3], xc, y0 + 4.4 + (b.h - 4.4) / 2, nz + 0.08, bw - 0.25, b.h - 4.4, 0.08);
        box('timber', xc - bw / 2 + 0.12, y0 + b.h / 2, nz + 0.15, 0.24, b.h, 0.12);
        for (const v of [4.4, 8.8, b.h - 0.15]) box('timber', xc, y0 + v, nz + 0.15, bw, 0.22, 0.12);
        for (const v of [6.6, 11.0]) for (const u of [-2.0, 2.0]) {
          box('carved', xc + u, y0 + v, nz + 0.15, 1.48, 1.66, 0.06);
          box('glass', xc + u, y0 + v, nz + 0.20, 1.2, 1.4, 0.04);
          for (const s of [-1, 1]) box(i % 2 ? 'shutter' : 'shutterB', xc + u + s * 0.96, y0 + v, nz + 0.19, 0.46, 1.45, 0.05);
          if (v < 8) {
            box('timber', xc + u, y0 + v - 0.96, nz + 0.28, 1.38, 0.26, 0.34);
            for (let k = 0; k < 4; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf'][(k + i) % 4], xc + u - 0.4 + k * 0.27, y0 + v - 0.76, nz + 0.3, 0.15, 0.8);
          }
        }
        const gr = [2.2, 3.4, 2.6][i], gg = triPrism('oh' + n++, scene, bw - 0.2, gr, 0.3); gg.position.set(OX + xc, y0 + b.h, OZ + nz - 0.1); add(cols[(i + 1) % 3], gg);
        for (const s of [-1, 1]) { const th = Math.atan2(gr, bw / 2); box('timber', xc + s * bw / 4, y0 + b.h + gr / 2 + 0.05, nz + 0.12, (bw / 2) / Math.cos(th) + 0.2, 0.24, 0.12, 0, 0, -s * th); }
      }
    }

    // Weaver's Row right facade (orchardWallW east lane face) dressed with pilasters, timber garden trellises,
    // cascading ivy & mossy arches so the tall stone plinth feels like a cozy storybook European alley!
    const wb = by.orchardWallW;
    if (wb) {
      const wx = wb.x + wb.w / 2, y0 = gAt(wb.x, wb.z), topY = y0 + wb.h, southZ = wb.z - wb.d / 2;
      const bays = 6, hw = wb.d / bays;
      const plasters = ['plasterC', 'plasterE', 'plasterA', 'plasterD', 'plasterB', 'plasterC'];
      for (let i = 0; i < bays; i++) {
        const zc = southZ + hw * (i + 0.5), pw = hw - 0.45;
        const laneY = gAt(wx + 0.4, zc);
        const plinthBot = laneY - 0.9;
        const plinthTop = y0 + 0.45;
        const plinthH = Math.max(0.9, plinthTop - plinthBot);
        box('stone', wx - 0.08, plinthBot + plinthH * 0.5, zc, 0.6, plinthH, hw + 0.06);
        box('carved', wx + 0.16, plinthTop, zc, 0.28, 0.20, hw + 0.08);
        // Pilaster buttresses dividing each bay along the lower retaining wall
        box('carved', wx + 0.24, laneY + (plinthTop - laneY) * 0.5, zc - hw * 0.5, 0.34, Math.max(0.8, plinthTop - laneY + 0.4), 0.52);
        // Timber lattice garden trellis & climbing ivy / roses breaking up the lower stone masonry!
        const trH = Math.min(2.2, Math.max(1.1, plinthTop - laneY - 0.35));
        const trY = laneY + trH * 0.5 + 0.12;
        for (const dz of [-1.25, 0, 1.25]) box('timber', wx + 0.26, trY, zc + dz, 0.07, trH, 0.09);
        for (const fh of [0.28, 0.62, 0.94]) box('timber', wx + 0.26, laneY + 0.12 + trH * fh, zc, 0.07, 0.08, 2.7);
        // Climbing ivy & roses weaving across the lower trellis
        for (let k = 0; k < 4; k++) {
          const iz = zc - 1.1 + k * 0.72, iy = laneY + 0.45 + (k % 2) * 0.65 + R() * 0.3;
          blob('leaf', wx + 0.30, iy, iz, 0.24 + R() * 0.08, 1.05);
          if (k % 2 === i % 2) blob(i % 2 ? 'flowerP' : 'flowerG', wx + 0.36, iy + 0.08, iz, 0.13, 0.8);
        }
        // Soft moss cushions along the bottom seam where stone wall meets the lane
        for (const dz of [-2.2, 0.2, 2.4]) blob('moss', wx + 0.28, gAt(wx + 0.3, zc + dz) + 0.10, zc + dz, 0.28, 0.48);

        box(plasters[i], wx + 0.08, y0 + wb.h / 2, zc, 0.08, wb.h - 0.2, pw);
        for (const zz of [-pw / 2 + 0.1, pw / 2 - 0.1]) box('timber', wx + 0.16, y0 + wb.h / 2, zc + zz, 0.14, wb.h, 0.22);
        for (const vy of [0.55, wb.h - 0.18]) box('timber', wx + 0.16, y0 + vy, zc, 0.14, 0.2, pw + 0.12);
        for (const s of [-1, 1]) box('timber', wx + 0.16, y0 + wb.h * 0.52, zc + s * (pw * 0.34), 0.12, wb.h * 0.78, 0.14, s * 0.38, 0, 0);
        for (const u of [-1.4, 1.4]) {
          const wz = zc + u, wy = y0 + wb.h * 0.56;
          box('carved', wx + 0.16, wy, wz, 0.06, 1.44, 1.32);
          box('glass', wx + 0.21, wy, wz, 0.04, 1.18, 1.02);
          box('timber', wx + 0.24, wy, wz, 0.03, 1.18, 0.08);
          for (const s of [-1, 1]) box(i % 2 ? 'shutter' : 'shutterB', wx + 0.2, wy, wz + s * 0.88, 0.05, 1.24, 0.44);
          box('timber', wx + 0.3, wy - 0.8, wz, 0.34, 0.26, 1.28);
          for (let k = 0; k < 5; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf', 'leaf'][(k + i) % 5], wx + 0.32 + (R() - 0.5) * 0.12, wy - 0.6 + R() * 0.06, wz - 0.45 + k * 0.22, 0.15, 0.8);
          for (let k = 0; k < 2; k++) blob('leaf', wx + 0.44, wy - 0.94 - k * 0.18, wz - 0.2 + k * 0.4, 0.1, 1.5);
        }
        if (i % 2 === 1) {
          const sz = zc - pw / 2 + 0.8;
          box('iron', wx + 0.68, topY - 0.55, sz, 1.2, 0.07, 0.07);
          box('iron', wx + 0.34, topY - 0.82, sz, 0.07, 0.55, 0.07, 0, 0, 0.75);
          box(i % 4 === 1 ? 'sign' : 'signB', wx + 0.8, topY - 1.12, sz, 0.88, 0.64, 0.08);
          box('iron', wx + 0.8, topY - 0.78, sz, 0.92, 0.06, 0.1);
        }
        for (let k = 0; k < 3; k++) blob('leaf', wx + 0.22, topY - 0.15 - k * 0.45 * R(), zc + (R() - 0.5) * 3.5, 0.32 + R() * 0.2, 1.2);
        if (i % 2 === 0) blob(i % 4 === 0 ? 'flowerP' : 'flowerG', wx + 0.28, topY - 0.08, zc + 0.5, 0.18, 0.8);
      }

      // South return face of orchardWallW (z=214): transform from blank grey masonry bunker into a charming
      // stepped terraced garden wall with wooden rose trellises, terracotta coping tiles, urns & climbing greenery!
      const cGround = Math.min(gAt(wx, southZ), gAt(wx + 0.5, southZ), gAt(wx - 1.0, southZ)) - 1.4;
      const cH = (topY + 0.25) - cGround;
      box('stone', wx - 0.2, cGround + cH * 0.5, southZ - 0.1, 1.15, cH, 1.15);
      box('carved', wx - 0.2, topY + 0.34, southZ - 0.1, 1.38, 0.2, 1.38);
      box('tile', wx - 0.2, topY + 0.54, southZ - 0.1, 1.1, 0.22, 1.1);
      for (let q = 0; q < 5; q++) box('carved', wx + 0.36, cGround + 1.5 + q * 1.15, southZ - 0.1, 0.18, 0.48, q % 2 ? 0.9 : 1.1);
      for (let s = 0; s < 5; s++) {
        const xa = wx - 0.6 - s * 2.6, xb = xa - 2.6, xc = (xa + xb) * 0.5;
        const gMin = Math.min(gAt(xa, southZ), gAt(xb, southZ), gAt(xc, southZ)) - 1.6;
        const gLoc = gAt(xc, southZ - 0.8);
        const wTop = Math.max(topY + 0.05, Math.max(gAt(xa, southZ), gAt(xb, southZ)) + 1.4);
        const wh = Math.max(1.8, wTop - gMin);
        box('stone', xc, gMin + wh * 0.5, southZ - 0.25, 2.68, wh, 1.1);
        box('carved', xc, wTop + 0.10, southZ - 0.25, 2.74, 0.20, 1.28);
        // Slanted terracotta wall coping cap along the top
        box('tile', xc, wTop + 0.26, southZ - 0.25, 2.76, 0.16, 1.12);
        // Stepped stone buttress pier + timber garden trellis & climbing roses on each bay!
        if (s % 2 === 0) {
          const bH = wh * 0.72;
          box('stone', xc, gMin + bH * 0.5, southZ - 0.95, 0.88, bH, 0.65);
          box('carved', xc, gMin + bH + 0.08, southZ - 0.95, 0.98, 0.16, 0.75);
          // Flowering stone garden urn perched atop each buttress
          cyl('carved', xc, gMin + bH + 0.36, southZ - 0.95, 0.52, 0.44, 8);
          blob('leaf', xc, gMin + bH + 0.72, southZ - 0.95, 0.36, 0.75);
          blob(s === 2 ? 'flowerG' : 'flowerP', xc + 0.12, gMin + bH + 0.90, southZ - 0.95, 0.18, 0.8);
        } else {
          // Timber rose trellis inset between buttresses
          const trH = Math.min(2.6, Math.max(1.2, wTop - gLoc - 0.4));
          const trY = gLoc + trH * 0.5 + 0.2;
          for (const dx of [-0.75, 0, 0.75]) box('timber', xc + dx, trY, southZ - 0.86, 0.09, trH, 0.09);
          for (const fh of [0.25, 0.55, 0.85]) box('timber', xc, gLoc + 0.2 + trH * fh, southZ - 0.86, 1.8, 0.09, 0.09);
          for (let k = 0; k < 5; k++) {
            const lx = xc - 0.65 + k * 0.32, ly = gLoc + 0.55 + (k % 3) * 0.62;
            blob('leaf', lx, ly, southZ - 0.92, 0.26, 0.9);
            if (k % 2 === 0) blob(k === 2 ? 'flowerG' : 'flowerP', lx, ly + 0.08, southZ - 0.98, 0.15, 0.75);
          }
        }
        // Cascading hilltop greenery along the upper terrace coping
        blob('leaf', xc, wTop + 0.32, southZ - 0.55, 0.42, 0.7);
        blob('moss', xc, gLoc + 0.12, southZ - 0.9, 0.34, 0.55);
      }
    }
  }

  // ---------------------------------------------------------------- 5. Carved Stone Gate Arches (elevated canopyGate fixed!)
  for (const tn of scene.transformNodes.filter((t) => t.name.startsWith('TrialArch_'))) {
    const g = tn.name.slice('TrialArch_'.length);
    const lin = scene.getMeshByName('ArchLintel_' + g); if (!lin) continue;
    lin.computeWorldMatrix(true);
    const lb = lin.getBoundingInfo().boundingBox, lc = lb.centerWorld, le = lb.extendSizeWorld;
    const alongX = le.x >= le.z, lt = lc.y + le.y, lbot = lc.y - le.y;
    const pils: { x: number; y: number; z: number }[] = [];
    for (const side of [-1, 1]) {
      const p = scene.getMeshByName('ArchPillar_' + g + '_' + side); if (!p) continue; p.computeWorldMatrix(true);
      const pb = p.getBoundingInfo().boundingBox; pils.push({ x: pb.centerWorld.x - OX, y: pb.minimumWorld.y, z: pb.centerWorld.z - OZ });
    }
    if (pils.length < 2) continue;
    const high = g === 'canopyGate';
    for (const p of pils) {
      if (high) {
        // Elevated canopy gate: warm carved timber plinths seated cleanly on the terrace bough (NEVER extrude a 9 m stone chimney to ground!)
        box('timber', p.x, p.y + 0.18, p.z, 1.05, 0.45, 1.05);
        box('timber', p.x, lbot - 0.10, p.z, 0.95, 0.20, 0.95);
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + R(); blob('leaf', p.x + Math.cos(a) * 0.55, p.y + 0.35 + k * 0.25, p.z + Math.sin(a) * 0.55, 0.24, 0.65); }
      } else {
        const gy = Math.min(p.y, gAt(p.x, p.z)) - 0.6;
        const ph = (p.y + 0.75) - gy;
        box('stone', p.x, gy + ph * 0.5, p.z, 1.38, ph, 1.38);
        box('carved', p.x, p.y + 0.82, p.z, 1.2, 0.16, 1.2);
        box('carved', p.x, lbot - 0.1, p.z, 1.26, 0.2, 1.26);
        box('carved', p.x, lbot - 0.3, p.z, 1.04, 0.2, 1.04);
        for (let k = 0; k < 4; k++) { const a = k * 1.57 + R() * 0.6; blob('moss', p.x + Math.cos(a) * 0.72, gAt(p.x, p.z) + 0.12 + R() * 0.4, p.z + Math.sin(a) * 0.72, 0.28 + R() * 0.12, 0.55); }
      }
    }
    const hasOrb = !!scene.getMeshByName('OrbCradle_' + g) || scene.meshes.some((m) => /^Orb(Cradle)?_/.test(m.name) && m.parent === tn);
    const cxw = lc.x - OX, czw = lc.z - OZ, halfSpan = (alongX ? le.x : le.z) - 0.35;
    if (!hasOrb && !high) {
      const maxTop = lt + 1.55;
      const rise = 0.7, ringT = 0.55, c2 = halfSpan, Rr = (c2 * c2 + rise * rise) / (2 * rise), phi = Math.asin(Math.min(0.99, c2 / Rr)), cyy = lt + rise - Rr;
      const NB = 9;
      box('stone', cxw, lt + rise / 2, czw, alongX ? 2 * c2 : 0.42, rise, alongX ? 0.42 : 2 * c2);
      for (let i = 0; i < NB; i++) {
        const a = -phi + (2 * phi) * (i + 0.5) / NB, key = i === (NB - 1) / 2, t = key ? ringT + 0.22 : ringT;
        const rm = Rr + t / 2, u = Math.sin(a) * rm, y = cyy + Math.cos(a) * rm, w = (2 * phi * Rr / NB) * 0.93 * (key ? 1.15 : 1);
        if (y + t / 2 > maxTop) continue;
        box(key ? 'carved' : (i % 2 ? 'carved' : 'stone'), cxw + (alongX ? u : 0), y, czw + (alongX ? 0 : u), alongX ? w : (key ? 0.72 : 0.6), t, alongX ? (key ? 0.72 : 0.6) : w, alongX ? 0 : a, 0, alongX ? -a : 0);
      }
      box('carved', cxw, Math.min(maxTop - 0.1, lt + rise + ringT + 0.1), czw, alongX ? 2 * c2 + 1.3 : 0.68, 0.18, alongX ? 0.68 : 2 * c2 + 1.3);
    } else if (!high) {
      for (const s of [-1, 1]) box('carved', cxw + (alongX ? s * (halfSpan + 0.1) : 0), lt + 0.1, czw + (alongX ? 0 : s * (halfSpan + 0.1)), alongX ? 1.2 : 0.7, 0.2, alongX ? 0.7 : 1.2);
    }
  }

  // ---------------------------------------------------------------- 6. Stone-and-Timber Switch Shrines (Receptors) & Orchard Sun Seals
  for (const tn of scene.transformNodes.filter((t) => t.name.startsWith('Receptor_'))) {
    const id = tn.name.slice('Receptor_'.length);
    const ped = scene.getMeshByName('RecPed_' + id); if (!ped) continue; ped.computeWorldMatrix(true);
    const pb = ped.getBoundingInfo().boundingBox, px = pb.centerWorld.x - OX, pz = pb.centerWorld.z - OZ, py = pb.minimumWorld.y;
    const gy = Math.min(py, gAt(px, pz)) - 0.5;
    box('stone', px, gy + (py + 0.32 - gy) * 0.5, pz, 2.34, Math.max(0.8, py + 0.32 - gy), 2.34);
    box('carved', px, py + 0.35, pz, 2.02, 0.08, 2.02);
    for (let k = 0; k < 5; k++) { const a = k * 1.25 + R(); blob('moss', px + Math.cos(a) * 1.15, gAt(px, pz) + 0.18, pz + Math.sin(a) * 1.15, 0.25 + R() * 0.1, 0.5); }
    const top = scene.getMeshByName('RecHoodTop_' + id), back = scene.getMeshByName('RecHoodBack_' + id);
    if (top && back) {
      top.computeWorldMatrix(true); back.computeWorldMatrix(true);
      const tb = top.getBoundingInfo().boundingBox, bb = back.getBoundingInfo().boundingBox;
      const ty = tb.maximumWorld.y, tw = tb.extendSizeWorld, tcx = tb.centerWorld.x - OX, tcz = tb.centerWorld.z - OZ;
      const bcx = bb.centerWorld.x - OX, bcz = bb.centerWorld.z - OZ, be = bb.extendSizeWorld;
      const backAlongZ = be.x < be.z;
      for (const s of [-1, 1]) {
        const qx = backAlongZ ? bcx : bcx + s * (be.x - 0.1), qz = backAlongZ ? bcz + s * (be.z - 0.1) : bcz;
        box('carved', qx, (py + ty) / 2, qz, 0.34, ty - py, 0.34);
        box('carved', qx, ty - 0.12, qz, 0.48, 0.16, 0.48); box('stone', qx, py + 0.45, qz, 0.46, 0.26, 0.46);
      }
      const span = (backAlongZ ? tw.x : tw.z) * 2 + 0.5, len = (backAlongZ ? tw.z : tw.x) * 2 + 0.5, half = span / 2, rise = 0.75, th = Math.atan2(rise, half), slab = (half + 0.1) / Math.cos(th);
      for (const s of [-1, 1]) {
        const off = s * (half + 0.1) / 2;
        box('tile', tcx + (backAlongZ ? off : 0), ty + rise / 2 + 0.14, tcz + (backAlongZ ? 0 : off), backAlongZ ? slab : len, 0.14, backAlongZ ? len : slab, backAlongZ ? 0 : s * th, 0, backAlongZ ? -s * th : 0);
      }
      box('timber', tcx, ty + rise + 0.16, tcz, backAlongZ ? 0.18 : len + 0.1, 0.16, backAlongZ ? len + 0.1 : 0.18);
      for (const e of [-1, 1]) {
        const gg = triPrism('oh' + n++, scene, span - 0.2, rise, 0.1);
        if (backAlongZ) gg.position.set(OX + tcx, ty + 0.02, OZ + tcz + e * (len / 2 - 0.08)); else { gg.rotation.y = Math.PI / 2; gg.position.set(OX + tcx + e * (len / 2 - 0.08), ty + 0.02, OZ + tcz); }
        add('timber', gg);
      }
      box('timber', tcx, ty + 0.02, tcz, tw.x * 2 + 0.3, 0.14, tw.z * 2 + 0.3);
    }
  }
  // Weathered carved stone curbing rings cradling the Orchard Sun Seals (-10, 296) and (10, 296)
  for (const [sx, sz] of [[-10, 296], [10, 296]] as [number, number][]) {
    const sy = gAt(sx, sz);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, rx = sx + Math.cos(a) * 1.55, rz = sz + Math.sin(a) * 1.55;
      box(k % 2 ? 'carved' : 'stone', rx, gAt(rx, rz) + 0.06, rz, 0.72, 0.22, 0.32, 0, -a + Math.PI / 2, 0);
      if (k % 3 === 0) blob('moss', rx, gAt(rx, rz) + 0.16, rz, 0.22, 0.45);
    }
    cyl('stone', sx, sy - 0.08, sz, 2.75, 0.24, 10);
  }

  // ---------------------------------------------------------------- 7. Village Life & Environmental Storytelling Props (0 extra draw calls!)
  const barrel = (x: number, z: number, sc = 1) => {
    const y = gAt(x, z);
    cyl('timber', x, y + 0.44 * sc, z, 0.56 * sc, 0.88 * sc, 10);
    for (const dy of [0.16, 0.44, 0.72]) cyl('iron', x, y + dy * sc, z, 0.59 * sc, 0.05 * sc, 10);
  };
  const crate = (x: number, z: number, s = 0.68, ry = 0.2) => {
    const y = gAt(x, z);
    box('timber', x, y + s * 0.5, z, s, s, s, 0, ry, 0);
    box('iron', x, y + s * 0.5, z, s + 0.04, 0.06, s + 0.04, 0, ry, 0);
  };
  const bench = (x: number, z: number, ry = 0) => {
    const y = gAt(x, z);
    box('timber', x, y + 0.46, z, 1.55, 0.10, 0.48, 0, ry, 0);
    box('timber', x, y + 0.80, z, 1.55, 0.24, 0.09, 0, ry, 0);
    for (const dx of [-0.62, 0.62]) {
      const lx = x + dx * Math.cos(ry), lz = z - dx * Math.sin(ry);
      box('stone', lx, y + 0.22, lz, 0.18, 0.44, 0.44, 0, ry, 0);
    }
  };
  const signpost = (x: number, z: number, ry = 0.3) => {
    const y = gAt(x, z);
    cyl('timber', x, y + 1.15, z, 0.16, 2.3, 6);
    box('sign', x + Math.cos(ry) * 0.38, y + 2.02, z - Math.sin(ry) * 0.38, 0.92, 0.24, 0.06, 0, ry, 0);
    box('signB', x - Math.cos(ry + 0.4) * 0.34, y + 1.72, z + Math.sin(ry + 0.4) * 0.34, 0.82, 0.22, 0.06, 0, ry + 0.4, 0);
    blob('moss', x, y + 0.12, z, 0.22, 0.5);
  };

  // Entry Meadow & Brook milestones + cozy garden bench overlooking the brook
  signpost(-3.8, 31.8, 0.35);
  bench(5.2, 30.8, -0.45);
  // Mill & cottages props (west side)
  barrel(-9.4, 101.2, 1.0); barrel(-9.2, 102.0, 0.92); crate(-9.5, 107.2, 0.72, 0.28);
  barrel(-9.3, 117.0, 0.98); crate(-9.4, 122.8, 0.68, -0.2);
  bench(-9.5, 112.0, Math.PI / 2);
  // Market stalls props (flanking stallW x=-10, stallE x=10, z=146..154)
  barrel(-7.2, 147.2, 0.95); crate(-7.1, 148.1, 0.65, 0.35); crate(-7.3, 152.5, 0.72, -0.15);
  barrel(7.2, 147.4, 1.0); barrel(7.4, 148.2, 0.88); crate(7.1, 152.8, 0.68, 0.22);
  // Bell-tower square garden props
  barrel(10.8, 197.2, 0.95); crate(10.9, 198.1, 0.66, 0.18);
  bench(9.5, 192.5, -0.8);
  signpost(-4.8, 184.5, -0.4);
  // Flower boxes on cottageA & cottageB lane-facing ground windows (+x face)
  for (const id of ['cottageA', 'cottageB']) {
    const cb = by[id]; if (!cb) continue;
    const fx = cb.x + cb.w / 2 + 0.26, cy = gAt(cb.x, cb.z);
    for (const dz of [-2.35, 2.35]) {
      const fz = cb.z + dz, fy = cy + 0.82;
      if (fy < gAt(fx, fz) + 0.2) continue;
      box('timber', fx, fy, fz, 0.34, 0.26, 1.28);
      for (let k = 0; k < 4; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf'][k % 4], fx + 0.04, fy + 0.2, fz - 0.4 + k * 0.26, 0.15, 0.8);
    }
    box('iron', fx + 0.1, cy + 2.45, cb.z + 1.05, 0.55, 0.06, 0.06);
    box('iron', fx + 0.32, cy + 2.25, cb.z + 1.05, 0.18, 0.34, 0.18);
  }

  const mats = new Map<string, StandardMaterial>();
  const mat = (k: string) => {
    let m = mats.get(k); if (m) return m;
    const [hex, e] = PAL[k] ?? ['#b8a890', 0.24];
    m = new StandardMaterial('VillageOH_' + k, scene); const c = Color3.FromHexString(hex);
    m.diffuseColor = c.scale(0.80); m.emissiveColor = c.scale(e); m.specularColor = Color3.Black(); m.backFaceCulling = false;
    mats.set(k, m); return m;
  };
  for (const [set, cast] of [[bins, false], [casters, true]] as [Record<string, Mesh[]>, boolean][]) {
    for (const [k, ms] of Object.entries(set)) {
      const merged = ms.length > 1 ? Mesh.MergeMeshes(ms, true, true) : ms[0];
      if (!merged) continue;
      merged.name = 'VillageOH_' + k + (cast ? '_cast' : ''); merged.material = mat(k); merged.isPickable = false; merged.receiveShadows = true; merged.freezeWorldMatrix();
      if (cast) K.addShadowCaster?.(merged, false);
    }
  }
}

/** Village-only stone/timber/bronze skin materials for the Level 1 puzzle kit (warm weathered Cotswold stone). */
export function createVillageSkinMats(scene: Scene): Record<string, StandardMaterial> {
  const mk = (name: string, hex: string, e: number) => {
    const m = new StandardMaterial(name, scene); const c = Color3.FromHexString(hex);
    m.diffuseColor = c.scale(0.78); m.emissiveColor = c.scale(e); m.specularColor = Color3.Black(); m.backFaceCulling = false;
    return m;
  };
  return {
    stone: mk('VillageOH_stone_kit', '#968975', 0.22),
    carved: mk('VillageOH_carved_kit', '#c4b49a', 0.24),
    timber: mk('VillageOH_timber_kit', '#76563d', 0.22),
    bronze: mk('VillageOH_bronze_kit', '#b6904c', 0.26),
    slate: mk('VillageOH_slate_kit', '#746f6a', 0.20),
  };
}

export function reskinVillagePropKit(scene: Scene, skin: Record<string, StandardMaterial>): number {
  let n = 0;
  for (const m of scene.meshes) {
    if (!m.name.startsWith('PropSkinStatic_')) continue;
    const pm = m.material; if (!(pm instanceof PBRMaterial)) continue;
    const a = pm.albedoColor, mx = Math.max(a.r, a.g, a.b);
    const purple = a.b > a.g + 0.03 && a.r > a.g;
    const target = purple ? (mx < 0.45 ? skin.slate : skin.timber) : a.r < 0.5 && a.g < 0.4 ? skin.timber
      : a.b < 0.5 && a.r > 0.85 ? skin.bronze : a.b > 0.7 ? skin.carved : skin.stone;
    m.material = target; n++;
  }
  return n;
}

/** v.27+: a child cloud never writes/reads the shadow map itself (the hidden caster mesh keeps the exact shadow). */
function keepOutOfShadowMap(K: EngineKit, child: Mesh): void {
  const list: AbstractMesh[] | undefined = (K as any).shadowGen?.getShadowMap?.()?.renderList;
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--) if (list[i] === child) list.splice(i, 1);
}

/** Wide, flat-bottomed, voluminous storybook cumulus in WORLD metres:
 *  Soft warm-cream sunlit crown (#fffef8) transitioning gently to a luminous sky-pearl base (#dde7f5)
 *  so clouds read with dreamy 3D volume instead of flat cardboard cutouts (ZERO dark purple undersides!). */
function flatCumulus(scene: Scene, name: string, hw: number, hd: number, hc: number, seed = 7): Mesh {
  const R = rng(seed);
  const parts: Mesh[] = [];
  const puff = (x: number, y: number, z: number, rx: number, ry: number, rz: number, crownBoost = 0) => {
    const m = MeshBuilder.CreateSphere(name + '_p', { diameter: 2, segments: 10 }, scene);
    m.scaling.set(rx, ry, rz); m.position.set(x, y, z);
    const pos = m.getVerticesData('position')!;
    const nn = pos.length / 3, col: number[] = [];
    for (let i = 0; i < nn; i++) {
      // Local sphere y in [-1..+1]: gentle warm sunlit top -> bright luminous sky-pearl underside
      const wy = Math.max(0, Math.min(1, pos[i * 3 + 1] * 0.5 + 0.5 + crownBoost));
      const r = 0.85 + 0.15 * wy;
      const g = 0.89 + 0.105 * wy;
      const b = 0.96 + 0.025 * wy;
      col.push(r, g, b, 1);
    }
    m.setVerticesData('color', col);
    parts.push(m);
  };
  // Wide flat base belt of overlapping soft puffs
  const nx = 5;
  for (let i = 0; i < nx; i++) {
    const u = -0.78 + (1.56 * i) / (nx - 1);
    const edgeS = 1 - 0.25 * Math.abs(u);
    for (const v of [-0.42, 0.42]) {
      puff(u * hw, hc * 0.28, v * hd, hw * 0.30 * edgeS, hc * 0.28 * edgeS, hd * 0.54, -0.08);
    }
  }
  // Asymmetric billowing cumulus crown domes
  const crownOffsets = [
    [-0.45, 0.56, 0.28, 0.36],
    [0.04, 0.72, 0.36, 0.44],
    [0.48, 0.52, 0.27, 0.32],
    [-0.18, 0.62, 0.26, 0.36],
  ];
  for (const [u, yy, sx, sy] of crownOffsets) {
    puff((u + (R() - 0.5) * 0.08) * hw, hc * yy, (R() - 0.5) * hd * 0.32, hw * sx, hc * sy, hd * 0.48, 0.18);
  }
  puff(0, hc * 0.36, 0, hw * 0.64, hc * 0.36, hd * 0.68, 0.02);
  const m = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!;
  m.name = name; m.useVertexColors = true;
  return m;
}

export function brightCloudMaterial(scene: Scene, name: string): StandardMaterial {
  let cm = scene.getMaterialByName(name) as StandardMaterial | null;
  if (!cm) {
    cm = new StandardMaterial(name, scene);
    cm.diffuseColor = new Color3(1.0, 0.99, 0.96);
    cm.specularColor = Color3.Black();
    cm.backFaceCulling = false;
    cm.fogEnabled = false;
    cm.disableLighting = true;
    cm.emissiveColor = new Color3(0.99, 0.985, 0.97);
  }
  return cm;
}

/** Wide, flat-bottomed, softly shaded white-cream cumulus clouds for moving shade lanes (millSailA/B). */
export function dressMovingClouds(scene: Scene, K: EngineKit, ids = ['mover_millSailA', 'mover_millSailB']): number {
  let done = 0;
  const cm = brightCloudMaterial(scene, 'VillageMoverCloudMat');
  for (let idx = 0; idx < ids.length; idx++) {
    const id = ids[idx];
    const s = scene.getMeshByName(id) as Mesh | null;
    if (!s || !s.getTotalVertices() || (s as any)._cloudDressed) continue;
    (s as any)._cloudDressed = true;
    const vd = cloudGeo(K, { sy: 0.42, puffs: 7, quality: K.quality });
    const pos = vd.positions as Float32Array | number[];
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] *= 0.52;
      pos[i + 1] = pos[i + 1] * 2.4 + 1.8;
      pos[i + 2] *= 0.52;
    }
    vd.applyToMesh(s, false);
    s.useVertexColors = true;
    s.isVisible = false; // analytical v7cloudOnly casts the exact lamp-safe ground shadow band
    keepOutOfShadowMap(K, s);
    const sc = s.scaling;
    // Distinct natural horizontal widths & slight vertical staggering so millSailA/B never stack into a mushroom silhouette
    const hw = idx === 0 ? 4.8 : 4.2, hd = idx === 0 ? 2.4 : 2.1, hc = idx === 0 ? 2.6 : 2.3;
    const c = flatCumulus(scene, id + '_Cloud', hw, hd, hc, id.length * 37 + idx * 113);
    c.material = cm; c.isPickable = false; c.receiveShadows = false; c.parent = s;
    c.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1));
    c.position.set(idx === 0 ? -0.4 : 0.6, idx === 0 ? 6.8 : 8.6, 0);
    keepOutOfShadowMap(K, c);
    done++;
  }
  return done;
}

/** Instanced village clouds (squareCloud, orchardCloudC1/C2): bright white-cream with soft sunlit top-to-pearl-base volume. */
export function brightenVillageClouds(scene: Scene, K: EngineKit, w: any): number {
  void K;
  const movers = ((w.v7?.movers || []) as any[]).filter((m) => m.cloudInst && m.cloudInst.im);
  const ims = new Set<Mesh>(movers.map((m) => m.cloudInst.im));
  const cm = brightCloudMaterial(scene, 'VillageCloudBrightMat');
  let done = 0;
  for (const im of ims) {
    im.material = cm; im.receiveShadows = false;
    const pos = im.getVerticesData('position');
    if (pos) {
      let yMin = 1e9, yMax = -1e9;
      for (let i = 1; i < pos.length; i += 3) { if (pos[i] < yMin) yMin = pos[i]; if (pos[i] > yMax) yMax = pos[i]; }
      const span = Math.max(0.01, yMax - yMin);
      const col = new Float32Array((pos.length / 3) * 4);
      for (let i = 0; i < pos.length / 3; i++) {
        const wy = Math.max(0, Math.min(1, (pos[i * 3 + 1] - yMin) / span));
        col[i * 4] = 0.85 + 0.15 * wy;
        col[i * 4 + 1] = 0.89 + 0.105 * wy;
        col[i * 4 + 2] = 0.96 + 0.025 * wy;
        col[i * 4 + 3] = 1;
      }
      im.setVerticesData('color', col);
      im.useVertexColors = true;
      if (!(im as any)._vLifted) {
        (im as any)._vLifted = true;
        for (let i = 1; i < pos.length; i += 3) pos[i] += 0.9;
        im.updateVerticesData('position', pos);
        im.refreshBoundingInfo();
        done++;
      }
    }
  }
  return done;
}

/** Dress coupled market awnings (awningSouth/North) as framed warm timber & scalloped linen canopies (ZERO floating boards!). */
export function dressMarketAwnings(scene: Scene, cloth: BaseTexture, ids = ['mover_awningSouth', 'mover_awningNorth']): number {
  let done = 0;
  let cm = scene.getMaterialByName('VillageAwning_cloth') as StandardMaterial | null;
  if (!cm) {
    cm = new StandardMaterial('VillageAwning_cloth', scene);
    cm.diffuseTexture = cloth;
    cm.diffuseColor = new Color3(0.95, 0.88, 0.78);
    cm.emissiveColor = new Color3(0.28, 0.23, 0.18);
    cm.specularColor = Color3.Black();
    cm.backFaceCulling = false;
  }
  let tm = scene.getMaterialByName('VillageAwning_timber') as StandardMaterial | null;
  if (!tm) {
    tm = new StandardMaterial('VillageAwning_timber', scene);
    tm.diffuseColor = new Color3(0.46, 0.33, 0.22);
    tm.emissiveColor = new Color3(0.11, 0.08, 0.05);
    tm.specularColor = Color3.Black();
  }
  for (const id of ids) {
    const s = scene.getMeshByName(id) as Mesh | null;
    if (!s || !s.getTotalVertices() || (s as any)._awningDressed) continue;
    (s as any)._awningDressed = true;
    s.material = cm;
    s.computeWorldMatrix(true);
    const bi = s.getBoundingInfo().boundingBox, sc = s.scaling;
    const hx = bi.extendSize.x * Math.abs(sc.x), hy = bi.extendSize.y * Math.abs(sc.y), hz = bi.extendSize.z * Math.abs(sc.z);
    // Slim warm oak fascia trim + crisp hanging striped cloth valance around all 4 awning edges
    const woods: Mesh[] = [], valances: Mesh[] = [];
    for (const sx of [-1, 1]) {
      const b = MeshBuilder.CreateBox(id + '_tx', { width: 0.12, height: 0.10, depth: hz * 2 + 0.14 }, scene);
      b.position.set(sx * (hx + 0.02), hy * 0.35, 0); woods.push(b);
      const val = MeshBuilder.CreateBox(id + '_vx', { width: 0.05, height: 0.36, depth: hz * 2 }, scene);
      val.position.set(sx * (hx + 0.02), -hy - 0.15, 0); valances.push(val);
    }
    for (const sz of [-1, 1]) {
      const b = MeshBuilder.CreateBox(id + '_tz', { width: hx * 2 + 0.14, height: 0.10, depth: 0.12 }, scene);
      b.position.set(0, hy * 0.35, sz * (hz + 0.02)); woods.push(b);
      const val = MeshBuilder.CreateBox(id + '_vz', { width: hx * 2, height: 0.36, depth: 0.05 }, scene);
      val.position.set(0, -hy - 0.15, sz * (hz + 0.02)); valances.push(val);
    }
    for (const [list, mt, suf] of [[woods, tm, '_Frame'], [valances, cm, '_Valance']] as [Mesh[], StandardMaterial, string][]) {
      const mg = Mesh.MergeMeshes(list, true, true); if (!mg) continue;
      mg.name = id + suf; mg.material = mt; mg.isPickable = false; mg.receiveShadows = true; mg.parent = s;
      mg.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1));
      mg.position.copyFrom(bi.center);
    }
    done++;
  }
  return done;
}

/** Dress all 5 ground gate movers as unmistakable double timber-and-iron gate doors / portcullis inside each stone arch. */
export function dressVillageGates(scene: Scene, planks: BaseTexture, ids = ['mover_pastureGate', 'mover_greenhouseGate', 'mover_marketGate', 'mover_rootDoor', 'mover_orchardGate']): number {
  let done = 0;
  const wm = (scene.getMaterialByName('VillageGate_wood') as StandardMaterial | null) ?? new StandardMaterial('VillageGate_wood', scene);
  wm.diffuseTexture = planks; wm.diffuseColor = new Color3(0.64, 0.48, 0.34); wm.emissiveColor = new Color3(0.14, 0.10, 0.07); wm.specularColor = Color3.Black();
  const im = (scene.getMaterialByName('VillageGate_iron') as StandardMaterial | null) ?? new StandardMaterial('VillageGate_iron', scene);
  im.diffuseColor = new Color3(0.28, 0.30, 0.34); im.emissiveColor = new Color3(0.06, 0.07, 0.08); im.specularColor = Color3.Black();

  for (const id of ids) {
    const g = scene.getMeshByName(id) as Mesh | null;
    if (!g || !g.getTotalVertices() || (g as any)._gateDressed) continue;
    (g as any)._gateDressed = true;
    g.computeWorldMatrix(true);
    const bi = g.getBoundingInfo().boundingBox, sc = g.scaling;
    const hx = bi.extendSize.x * Math.abs(sc.x), hy = bi.extendSize.y * Math.abs(sc.y);
    g.material = wm;
    const woodParts: Mesh[] = [], ironParts: Mesh[] = [];
    const mk = (list: Mesh[], w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
      const m = MeshBuilder.CreateBox(id + '_p', { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z); m.rotation.z = rz; list.push(m); return m;
    };
    const fullH = Math.max(2.6, hy * 2 + 0.5);
    for (const s of [-1, 1]) {
      mk(woodParts, 0.24, fullH, 0.36, s * (hx - 0.12), 0.25, 0);
      mk(woodParts, 0.18, fullH, 0.36, s * 0.1, 0.25, 0);
      mk(woodParts, hx * 0.9, 0.18, 0.38, s * hx * 0.5, 0.25, 0, s * 0.65);
      for (const yy of [-0.55, 0.35, 1.15]) mk(ironParts, hx * 0.92, 0.12, 0.42, s * hx * 0.5, yy, 0);
    }
    for (const yy of [-hy + 0.15, 0.25, fullH * 0.5 + 0.15]) mk(woodParts, hx * 2 + 0.08, 0.22, 0.38, 0, yy, 0);
    for (let k = -4; k <= 4; k++) mk(ironParts, 0.07, 0.72, 0.07, k * (hx / 4.5), fullH * 0.5 + 0.52, 0);
    for (const [list, mt, suf] of [[woodParts, wm, '_Wood'], [ironParts, im, '_Iron']] as [Mesh[], StandardMaterial, string][]) {
      const mg = Mesh.MergeMeshes(list, true, true); if (!mg) continue;
      mg.name = id + suf; mg.material = mt; mg.isPickable = false; mg.receiveShadows = true; mg.parent = g;
      mg.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1));
      mg.position.copyFrom(bi.center);
    }
    done++;
  }
  return done;
}

/** Calibrated Look-C + Anti-Sun shadow floor:
 *  - Daytime: crisp readable shadows with cool storybook sky-blue fill, darkness 0.24 (0 pure-black rows).
 *  - Anti-Sun shade: unmistakable dark violet-indigo twilight atmosphere with lifted indigo shadow floor
 *    (zero pure-black rows!) while 4.5 m golden lamp rings glow cleanly with 0 shadow intrusion. */
export const VILLAGE_SHADOW_DARKNESS = 0.22;
const DAY_HEMI_TINT = new Color3(0.60, 0.68, 0.96);
const ANTI_HEMI_TINT = new Color3(0.50, 0.40, 0.82);
const ANTI_SUN_TINT = new Color3(0.62, 0.50, 0.88);
const ANTI_FOG_TINT = new Color3(0.24, 0.20, 0.42);

/** Steeper early-onset curve for Level 2 Anti-Sun twilight:
 *  0 at antiShade=0 (sunlight untouched), ~0.70..0.82 by antiShade=0.25..0.30, smoothly reaching 1.0 at peak. */
export function villageAntiCurve(antiShade: number): number {
  const sh = Math.max(0, Math.min(1, antiShade));
  const u = Math.min(1, sh / 0.35);
  return 0.86 * (u * u * (3 - 2 * u)) + 0.14 * sh;
}

export function villageShadowFloor(K: EngineKit, antiShade = 0): void {
  const sg = (K as any).shadowGen; if (sg && sg.darkness !== VILLAGE_SHADOW_DARKNESS) sg.darkness = VILLAGE_SHADOW_DARKNESS;
  const hemi = K.scene.getLightByName('hemi') as any;
  const sun = K.scene.getLightByName('sun') as any;
  const sh = Math.max(0, Math.min(1, antiShade));
  const shV = villageAntiCurve(sh);
  // Compensate smoothly for post-process uAnti exposure/vignette darkening from sh=0.3 -> 1.0 so min row luma stays >= 14 everywhere.
  const floorLift = shV * (1 + 0.52 * sh);
  (K.scene as any)._villageAntiShade = sh;
  (K.scene as any)._villageAntiCurve = shV;
  if (hemi && hemi.diffuse) {
    Color3.LerpToRef(hemi.diffuse, DAY_HEMI_TINT, 0.50 * (1 - shV), hemi.diffuse);
    if (shV > 0.001) {
      Color3.LerpToRef(hemi.diffuse, ANTI_HEMI_TINT, 0.86 * shV, hemi.diffuse);
      hemi.intensity *= (1.14 * (1 - shV) + (1.24 + 0.52 * sh) * shV);
      if (hemi.groundColor) {
        hemi.groundColor.set(
          0.38 * (1 - shV) + (0.32 + 0.10 * sh) * shV,
          0.35 * (1 - shV) + (0.26 + 0.08 * sh) * shV,
          0.28 * (1 - shV) + (0.48 + 0.12 * sh) * shV
        );
      }
    } else {
      hemi.intensity *= 1.14;
      if (hemi.groundColor) hemi.groundColor.set(0.38, 0.35, 0.28);
    }
  }
  if (sun && shV > 0.001) {
    sun.intensity *= (1 - 0.72 * shV);
    if (sun.diffuse) Color3.LerpToRef(sun.diffuse, ANTI_SUN_TINT, 0.78 * shV, sun.diffuse);
    if (sun.specular && sun.diffuse) sun.specular.copyFrom(sun.diffuse);
  }
  if (K.scene.fogColor && shV > 0.001) {
    Color3.LerpToRef(K.scene.fogColor, ANTI_FOG_TINT, 0.72 * shV, K.scene.fogColor);
  }
  const shiftEm = (name: string, rT: number, gT: number, bT: number, fadeBase = 0.86) => {
    const mt = K.scene.getMaterialByName(name) as StandardMaterial | null;
    if (!mt) return;
    const base: Color3 = (mt as any)._vAntiBase ??= mt.emissiveColor.clone();
    const keep = 1 - fadeBase * shV;
    mt.emissiveColor.set(base.r * keep + rT * floorLift, base.g * keep + gT * floorLift, base.b * keep + bT * floorLift);
  };
  shiftEm('VillageGround_mat', 0.228, 0.188, 0.285, 0.88);
  shiftEm('VillageTerrainSkirt_mat', 0.238, 0.198, 0.298, 0.90);
  shiftEm('VillageNature_cobble', 0.215, 0.178, 0.272, 0.88);
  shiftEm('HushPlaza_Flags_mat', 0.215, 0.178, 0.272, 0.88);
  shiftEm('VillageNature_grassBlade', 0.195, 0.160, 0.245, 0.88);
  shiftEm('VillageGate_wood', 0.220, 0.185, 0.285, 0.55);
  shiftEm('VillageGate_iron', 0.180, 0.155, 0.245, 0.55);
}

/** Pre-warm shaders so new village materials never compile on a gameplay frame. */
export function prewarmVillage(scene: Scene, only?: (m: AbstractMesh) => boolean): void {
  const seen = new Set<unknown>();
  for (const m of scene.meshes) {
    const mt = m.material; if (!mt || seen.has(mt) || !m.getTotalVertices || !m.getTotalVertices() || (only && !only(m))) continue;
    seen.add(mt);
    try { void mt.forceCompilationAsync(m, { useInstances: (m as any).hasThinInstances || false }).catch(() => {}); } catch { /* best effort */ }
  }
}
