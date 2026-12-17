// Overhaul Fix Cycle 1 (Level 2 only): look-C dressing for the last greybox/primitive pieces Sentinel flagged.
// Everything here is visual only: no colliders, no occluders, no lights (the 8-lamp cap holds), nothing pickable, and the
// gameplay meshes (movers, gate arches, receptors) keep their exact boxes, motion and shadow-casting geometry.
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
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { EngineKit } from '../types/index.js';

export interface OHBox { id: string; x: number; z: number; w: number; h: number; d: number; yaw?: number; surface?: string }
type GAt = (x: number, z: number) => number;

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// palette: [hex, emissive share]. Names start with VillageOH_ so texturizeVillage gives them triplanar stone/timber/tile.
const PAL: Record<string, [string, number]> = {
  stone: ['#a89c8a', 0.22], carved: ['#e4d9c4', 0.26], moss: ['#6f8f55', 0.22], timber: ['#7a5a40', 0.2], tile: ['#c46a4a', 0.2],
  plasterA: ['#ecd2a4', 0.3], plasterB: ['#e9c7b8', 0.3], plasterC: ['#d3dcc2', 0.3], plasterD: ['#cfd9e2', 0.3], plasterE: ['#f2e6cf', 0.3],
  iron: ['#4c5157', 0.14], sign: ['#8a5a3a', 0.22], signB: ['#4f6e5c', 0.22], glass: ['#3e4650', 0.1], shutter: ['#6f8f7f', 0.22], shutterB: ['#7d8fa8', 0.22], door: ['#6b4a35', 0.2], flowerP: ['#ef8fb0', 0.42], flowerG: ['#f2cd5c', 0.42], flowerR: ['#e0604c', 0.38], leaf: ['#5f8f4c', 0.26],
};

function triPrism(name: string, scene: Scene, base: number, height: number, depth: number): Mesh {
  // gable triangle in the x/y plane (apex up), extruded along z, flat shaded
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

/** Static look-C dressing built once with the level: gabled market/cottage/mill roofs, Weaver's Row facades,
 *  carved stone gate arches and stone-and-timber switch shrines. */
export function buildVillageOverhaul(scene: Scene, K: EngineKit, OX: number, OZ: number, gAt: GAt, boxes: OHBox[]): void {
  const bins: Record<string, Mesh[]> = {}, casters: Record<string, Mesh[]> = {};
  let n = 0;
  const R = rng(20261217);
  const add = (k: string, m: Mesh, cast = false) => { ((cast ? casters : bins)[k] ||= []).push(m); m.isPickable = false; return m; };
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0, cast = false) => {
    const m = MeshBuilder.CreateBox('oh' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m, cast);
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

  // ---------------------------------------------------------------- 3c. gabled timber-and-terracotta roofs (no more pyramids)
  // Ridge runs along z (the lane), so the lane reads gable ends with barge boards. Slabs + gables cast like the old cone.
  for (const id of ['mill', 'cottageA', 'cottageB', 'stallW', 'stallE']) {
    const b = by[id]; if (!b) continue;
    const top = gAt(b.x, b.z) + b.h, span = b.w, half = span / 2, eave = id.startsWith('stall') ? 0.75 : 0.55, gov = 0.4;
    const rise = half * (id === 'mill' ? 0.95 : 0.78), th = Math.atan2(rise, half), hr = half + eave, slab = hr / Math.cos(th), L = b.d + 2 * gov;
    for (const s of [-1, 1]) {
      const cx = s * hr / 2, cy = top + rise - (hr / 2) * Math.tan(th) + 0.09;
      box('tile', b.x + cx, cy, b.z, slab, 0.18, L, 0, 0, -s * th, true);
      // rafter tails under the eave
      for (let zz = -b.d / 2; zz <= b.d / 2 + 1e-3; zz += b.d / Math.max(2, Math.round(b.d / 0.9))) box('timber', b.x + s * (half + eave * 0.55), top - 0.05, b.z + zz, eave * 1.1, 0.12, 0.12, 0, 0, -s * th);
      // fascia board along the eave
      box('timber', b.x + s * (hr - 0.02), top + rise - hr * Math.tan(th) + 0.02, b.z, 0.1, 0.26, L);
    }
    box('tile', b.x, top + rise + 0.12, b.z, 0.32, 0.22, L + 0.05); // ridge cap
    for (const e of [-1, 1]) {
      const g = triPrism('oh' + n++, scene, span, rise, 0.16); g.position.set(OX + b.x, top, OZ + b.z + e * (b.d / 2 + 0.06)); add(id.startsWith('stall') ? 'timber' : 'plasterE', g, true);
      // barge boards and king post on each gable
      for (const s of [-1, 1]) box('timber', b.x + s * hr / 2 * 0.98, top + rise - (hr / 2) * Math.tan(th) + 0.02, b.z + e * (b.d / 2 + gov - 0.02), slab, 0.24, 0.1, 0, 0, -s * th);
      box('timber', b.x, top + rise * 0.45, b.z + e * (b.d / 2 + 0.15), 0.16, rise * 0.9, 0.08);
      box('timber', b.x, top + 0.06, b.z + e * (b.d / 2 + 0.15), span + 0.2, 0.16, 0.1);
    }
    if (id.startsWith('stall')) { const y0 = gAt(b.x, b.z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('timber', b.x + sx * (half + eave * 0.85), (y0 + top) / 2, b.z + sz * (b.d / 2 + 0.2), 0.18, top - y0, 0.18); } // eave posts
  }

  // ---------------------------------------------------------------- 3d. Weaver's Row: varied half-timbered bays
  {
    const b = by.rowHousesE;
    if (b) {
      const y0 = gAt(b.x, b.z), fx = b.x - b.w / 2, houses = 6, hw = b.d / houses;
      const plasters = ['plasterA', 'plasterB', 'plasterC', 'plasterD', 'plasterE', 'plasterA'];
      const roofRise = [2.4, 3.6, 1.8, 3.2, 2.6, 3.9], ridgeDepth = [6, 5, 7, 5.5, 6.5, 5];
      for (let i = 0; i < houses; i++) {
        const zc = b.z - b.d / 2 + hw * (i + 0.5), pw = hw - 0.5, shift = i % 2 ? 0.0 : 0.0;
        // upper floors in their own colour, jettied 0.35 m over the ground floor on carved timber corbels
        const jet = i % 3 === 1 ? 0.0 : 0.35;
        box(plasters[i], fx - 0.04 - jet / 2, y0 + 4.5 + (b.h - 4.5) / 2, zc + shift, 0.08 + jet, b.h - 4.5 - 0.1, pw);
        box(plasters[(i + 3) % 6], fx - 0.04, y0 + 0.95, zc, 0.06, 1.5, pw);
        if (jet > 0) { box('timber', fx - jet - 0.06, y0 + 4.45, zc, 0.22, 0.32, pw + 0.2); for (let k = -2; k <= 2; k++) box('timber', fx - jet / 2 - 0.05, y0 + 4.05, zc + k * pw / 4.6, jet + 0.08, 0.5, 0.18, 0, 0, 0.6); }
        // cross-braced timber frame on the upper floors (K and X braces vary per house)
        const ox = fx - jet - 0.1;
        for (const [ya, yb] of [[4.6, 8.8], [8.8, b.h - 0.2]]) {
          const hgt = yb - ya, ym = y0 + (ya + yb) / 2;
          for (const zz of [-pw / 2 + 0.12, pw / 2 - 0.12]) box('timber', ox, ym, zc + zz, 0.14, hgt, 0.22);
          box('timber', ox, y0 + yb - 0.1, zc, 0.14, 0.2, pw);
          const bay = pw / 2 - 1.1, ang = Math.atan2(hgt, bay * 0.9);
          if (i % 2 === 0) { for (const s of [-1, 1]) box('timber', ox, ym, zc + s * (pw / 2 - bay / 2 - 0.1), 0.12, Math.hypot(hgt, bay) * 0.98, 0.16, s * (Math.PI / 2 - ang), 0, 0); }
          else { for (const s of [-1, 1]) box('timber', ox, ym, zc + s * 0.2 * pw, 0.12, hgt * 1.02, 0.16, s * 0.42, 0, 0); }
        }
        // window boxes with flowers under the ground- and first-floor windows
        for (const [u, v] of [[1.6, 2.0], [-1.6, 6.4], [1.6, 6.4]] as [number, number][]) {
          if ((i + (v > 3 ? 1 : 0)) % 2 && v > 3 && u < 0) continue;
          const wz = zc + u, wy = y0 + v - 0.95, wo = v > 3 ? jet : 0;
          box('timber', fx - wo - 0.24, wy, wz, 0.36, 0.3, 1.3);
          for (let k = 0; k < 6; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf', 'leaf', 'flowerP'][(k + i) % 6], fx - wo - 0.26 + (R() - 0.5) * 0.15, wy + 0.22 + R() * 0.08, wz - 0.55 + k * 0.22, 0.16 + R() * 0.06, 0.8);
          for (let k = 0; k < 3; k++) blob('leaf', fx - wo - 0.42, wy - 0.05 - k * 0.12, wz - 0.4 + k * 0.4, 0.1, 1.6); // trailing ivy
        }
        // hanging shop signs on wrought-iron brackets (perpendicular to the wall, high above Foto)
        if (i % 2 === 0) {
          const sz = zc - pw / 2 + 0.9;
          box('iron', fx - 0.65, y0 + 3.55, sz, 1.3, 0.07, 0.07);
          box('iron', fx - 0.3, y0 + 3.25, sz, 0.07, 0.6, 0.07, 0, 0, -0.75);
          box(i % 4 === 0 ? 'sign' : 'signB', fx - 0.85, y0 + 3.0, sz, 0.85, 0.62, 0.07);
          box('carved', fx - 0.85, y0 + 3.0, sz, 0.55, 0.3, 0.09);
          for (const s of [-1, 1]) box('iron', fx - 0.85 + s * 0.32, y0 + 3.4, sz, 0.03, 0.22, 0.03);
        }
        // stepped gabled rooflines: each house gets its own gable height and ridge running back from the lane
        const rr = roofRise[i], top = y0 + b.h, dep = ridgeDepth[i], half = pw / 2 + 0.25, th = Math.atan2(rr, half), slab = (half + 0.35) / Math.cos(th);
        const gx = fx + dep / 2 - 0.3;
        const g = triPrism('oh' + n++, scene, pw + 0.5, rr, 0.24); g.rotation.y = Math.PI / 2; g.position.set(OX + fx - 0.18, top, OZ + zc); add(plasters[i], g);
        for (const s of [-1, 1]) {
          box('tile', gx, top + rr / 2 - 0.06, zc + s * (half + 0.35) / 2, dep, 0.16, slab, s * th, 0, 0);
          box('timber', fx - 0.32, top + rr / 2 + 0.05, zc + s * (half / 2), 0.12, 0.22, (half) / Math.cos(th) + 0.3, s * th, 0, 0);
        }
        box('tile', gx, top + rr + 0.12, zc, dep, 0.2, 0.3);
        if (i % 2 === 1) { box('stone', fx + dep * 0.6, top + rr * 0.6 + 0.9, zc + pw * 0.22, 0.7, 2.2, 0.7); box('stone', fx + dep * 0.6, top + rr * 0.6 + 2.05, zc + pw * 0.22, 0.86, 0.14, 0.86); }
        // party-wall pilaster between houses (stone quoins)
        if (i > 0) for (let q = 0; q < 7; q++) box('stone', fx - 0.08, y0 + 0.4 + q * 2.0, zc - hw / 2, 0.18, 0.7, q % 2 ? 0.5 : 0.7);
      }
    }
    // the square-facing south end of the row (Sentinel's bell-tower view): three bays of windows, floor beams, a door,
    // window boxes and stepped gables, instead of one 27 x 14 m flat wall
    if (b) {
      const y0 = gAt(b.x, b.z), fz = b.z - b.d / 2, bays = 3, bw = b.w / bays;
      const cols = ['plasterB', 'plasterD', 'plasterA'];
      for (let i = 0; i < bays; i++) {
        const xc = b.x - b.w / 2 + bw * (i + 0.5);
        box(cols[i], xc, y0 + 4.5 + (b.h - 4.5) / 2, fz - 0.04, bw - 0.4, b.h - 4.6, 0.06);
        box(cols[(i + 1) % 3], xc, y0 + 2.2, fz - 0.04, bw - 0.4, 4.3, 0.06);
        for (const s of [-1, 1]) box('timber', xc + s * (bw / 2 - 0.12), y0 + b.h / 2, fz - 0.1, 0.26, b.h, 0.14);
        for (const v of [4.45, 8.8, b.h - 0.15]) box('timber', xc, y0 + v, fz - 0.1, bw, 0.22, 0.14);
        for (const v of [6.5, 10.9]) for (const u of [-2.4, 0, 2.4]) {
          if (u === 0 && v > 10) continue;
          const wx = xc + u, wy = y0 + v;
          box('carved', wx, wy, fz - 0.07, 1.3, 1.5, 0.06); box('glass', wx, wy, fz - 0.1, 1.0, 1.2, 0.06); box('timber', wx, wy, fz - 0.13, 0.08, 1.2, 0.04);
          for (const s of [-1, 1]) box(i % 2 ? 'shutterB' : 'shutter', wx + s * 0.8, wy, fz - 0.12, 0.42, 1.25, 0.06);
          box('timber', wx, wy - 0.95, fz - 0.22, 1.3, 0.28, 0.34);
          for (let k = 0; k < 5; k++) blob(['flowerP', 'flowerR', 'leaf', 'flowerG', 'leaf'][(k + i) % 5], wx - 0.5 + k * 0.25, wy - 0.75, fz - 0.24, 0.15, 0.8);
        }
        // ground floor: a door in the middle bay, a shop window either side
        if (i === 1) { box('carved', xc, y0 + 1.2, fz - 0.07, 1.6, 2.5, 0.06); box('door', xc, y0 + 1.1, fz - 0.11, 1.2, 2.2, 0.06); box('timber', xc, y0 + 2.4, fz - 0.15, 1.8, 0.2, 0.18); }
        else { box('carved', xc, y0 + 2.0, fz - 0.07, 3.0, 1.7, 0.06); box('glass', xc, y0 + 2.0, fz - 0.1, 2.6, 1.4, 0.06); for (const u of [-0.65, 0.65]) box('timber', xc + u, y0 + 2.0, fz - 0.13, 0.08, 1.4, 0.04); box('timber', xc, y0 + 1.05, fz - 0.25, 3.0, 0.3, 0.4); }
        // stepped gable on each bay
        const gr = [2.6, 3.8, 2.0][i], gg = triPrism('oh' + n++, scene, bw - 0.2, gr, 0.3); gg.position.set(OX + xc, y0 + b.h, OZ + fz + 0.1); add(cols[i], gg);
        for (const s of [-1, 1]) { const th = Math.atan2(gr, bw / 2); box('timber', xc + s * bw / 4, y0 + b.h + gr / 2 + 0.05, fz - 0.08, (bw / 2) / Math.cos(th) + 0.2, 0.24, 0.12, 0, 0, -s * th); }
        if (i !== 1) { box('stone', xc + bw * 0.25, y0 + b.h + 1.2, fz + 1.2, 0.8, 2.4, 0.8); box('stone', xc + bw * 0.25, y0 + b.h + 2.45, fz + 1.2, 0.96, 0.14, 0.96); }
      }
      for (let q = 0; q < 7; q++) for (const xe of [b.x - b.w / 2, b.x + b.w / 2]) box('stone', xe, y0 + 0.4 + q * 2.0, fz - 0.06, q % 2 ? 0.5 : 0.7, 0.7, 0.2); // corner quoins
      // Cycle 2: north end face (+z, seen looking back from the orchard/Great Tree) gets matching 3 half-timbered bays + gables
      const nz = b.z + b.d / 2;
      for (let i = 0; i < 3; i++) {
        const xc = b.x - b.w / 2 + bw * (i + 0.5);
        box(cols[(i + 1) % 3], xc, y0 + 4.4 + (b.h - 4.4) / 2, nz + 0.05, bw - 0.25, b.h - 4.4, 0.1);
        box('timber', xc - bw / 2 + 0.12, y0 + b.h / 2, nz + 0.1, 0.24, b.h, 0.12);
        for (const v of [4.4, 8.8, b.h - 0.15]) box('timber', xc, y0 + v, nz + 0.1, bw, 0.22, 0.12);
        for (const v of [6.6, 11.0]) for (const u of [-2.0, 2.0]) {
          box('glass', xc + u, y0 + v, nz + 0.12, 1.3, 1.5, 0.06);
          for (const s of [-1, 1]) box(i % 2 ? 'shutter' : 'shutterB', xc + u + s * 0.92, y0 + v, nz + 0.14, 0.52, 1.5, 0.06);
          if (v < 8) {
            box('timber', xc + u, y0 + v - 0.92, nz + 0.24, 1.35, 0.26, 0.34);
            for (let k = 0; k < 4; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf'][(k + i) % 4], xc + u - 0.4 + k * 0.27, y0 + v - 0.72, nz + 0.26, 0.15, 0.8);
          }
        }
        const gr = [2.2, 3.4, 2.6][i], gg = triPrism('oh' + n++, scene, bw - 0.2, gr, 0.3); gg.position.set(OX + xc, y0 + b.h, OZ + nz - 0.1); add(cols[(i + 1) % 3], gg);
        for (const s of [-1, 1]) { const th = Math.atan2(gr, bw / 2); box('timber', xc + s * bw / 4, y0 + b.h + gr / 2 + 0.05, nz + 0.08, (bw / 2) / Math.cos(th) + 0.2, 0.24, 0.12, 0, 0, -s * th); }
      }
    }
    // Cycle 2: Weaver's Row right facade (orchardWallW east lane face, x = wb.x + wb.w/2): varied half-timbered bays,
    // stone foundation plinth to lane ground, shutters, flower boxes, and hanging shop signs matching the left facade.
    const wb = by.orchardWallW;
    if (wb) {
      const wx = wb.x + wb.w / 2, y0 = gAt(wb.x, wb.z), topY = y0 + wb.h;
      const bays = 6, hw = wb.d / bays;
      const plasters = ['plasterC', 'plasterE', 'plasterA', 'plasterD', 'plasterB', 'plasterC'];
      for (let i = 0; i < bays; i++) {
        const zc = wb.z - wb.d / 2 + hw * (i + 0.5), pw = hw - 0.45;
        const laneY = gAt(wx + 0.4, zc);
        // grounded stone masonry plinth from lane level up to the wall base so the right facade never floats
        const plinthH = Math.max(0.6, y0 - laneY + 0.55);
        box('stone', wx - 0.12, laneY + plinthH / 2 - 0.15, zc, 0.48, plinthH + 0.3, hw + 0.04);
        box('carved', wx + 0.14, y0 + 0.45, zc, 0.24, 0.18, hw + 0.06);
        // varied plaster bay panel + dark timber framing & diagonal braces
        box(plasters[i], wx + 0.05, y0 + wb.h / 2, zc, 0.12, wb.h - 0.2, pw);
        for (const zz of [-pw / 2 + 0.1, pw / 2 - 0.1]) box('timber', wx + 0.12, y0 + wb.h / 2, zc + zz, 0.16, wb.h, 0.22);
        for (const vy of [0.55, wb.h - 0.18]) box('timber', wx + 0.12, y0 + vy, zc, 0.16, 0.2, pw + 0.12);
        for (const s of [-1, 1]) box('timber', wx + 0.12, y0 + wb.h * 0.52, zc + s * (pw * 0.34), 0.12, wb.h * 0.78, 0.14, s * 0.38, 0, 0);
        // shuttered window + flower box on each bay
        for (const u of [-1.4, 1.4]) {
          const wz = zc + u, wy = y0 + wb.h * 0.56;
          box('glass', wx + 0.13, wy, wz, 0.06, 1.3, 1.15);
          for (const s of [-1, 1]) box(i % 2 ? 'shutter' : 'shutterB', wx + 0.15, wy, wz + s * 0.82, 0.06, 1.3, 0.46);
          box('timber', wx + 0.24, wy - 0.78, wz, 0.34, 0.26, 1.25);
          for (let k = 0; k < 5; k++) blob(['flowerP', 'flowerG', 'flowerR', 'leaf', 'leaf'][(k + i) % 5], wx + 0.26 + (R() - 0.5) * 0.12, wy - 0.58 + R() * 0.06, wz - 0.45 + k * 0.22, 0.15, 0.8);
          for (let k = 0; k < 2; k++) blob('leaf', wx + 0.38, wy - 0.92 - k * 0.18, wz - 0.2 + k * 0.4, 0.1, 1.5);
        }
        // hanging shop sign on wrought-iron bracket (alternating bays, high above Foto)
        if (i % 2 === 1) {
          const sz = zc - pw / 2 + 0.8;
          box('iron', wx + 0.62, topY - 0.55, sz, 1.2, 0.07, 0.07);
          box('iron', wx + 0.28, topY - 0.82, sz, 0.07, 0.55, 0.07, 0, 0, 0.75);
          box(i % 4 === 1 ? 'sign' : 'signB', wx + 0.75, topY - 1.12, sz, 0.88, 0.64, 0.08);
          box('iron', wx + 0.75, topY - 0.78, sz, 0.92, 0.06, 0.1);
        }
        // ivy & blossoms spilling over the coping
        for (let k = 0; k < 3; k++) blob('leaf', wx + 0.16, topY - 0.15 - k * 0.45 * R(), zc + (R() - 0.5) * 3.5, 0.32 + R() * 0.2, 1.2);
        if (i % 2 === 0) blob(i % 4 === 0 ? 'flowerP' : 'flowerG', wx + 0.24, topY - 0.08, zc + 0.5, 0.18, 0.8);
      }
    }
  }

  // ---------------------------------------------------------------- 3b. carved stone gate arches
  // Built around the gate-arch primitives (their boxes are hidden but keep their bounds): mossy plinths, stepped capitals,
  // a segmental voussoir arch with a keystone and a cornice. Gates carrying an orb (or high on the tree) skip the ring.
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
    const ground = Math.min(...pils.map((p) => p.y));
    for (const p of pils) {
      const gy = Math.min(p.y, gAt(p.x, p.z));
      box('stone', p.x, gy + 0.36, p.z, 1.35, 0.72 + (p.y - gy), 1.35);
      box('carved', p.x, p.y + 0.8, p.z, 1.18, 0.16, 1.18);
      box('carved', p.x, lbot - 0.1, p.z, 1.25, 0.2, 1.25);
      box('carved', p.x, lbot - 0.3, p.z, 1.02, 0.2, 1.02);
      for (let k = 0; k < 4; k++) { const a = k * 1.57 + R() * 0.6; blob('moss', p.x + Math.cos(a) * 0.7, gy + 0.12 + R() * 0.5, p.z + Math.sin(a) * 0.7, 0.28 + R() * 0.12, 0.55); }
    }
    void ground;
    const hasOrb = !!scene.getMeshByName('OrbCradle_' + g) || scene.meshes.some((m) => /^Orb(Cradle)?_/.test(m.name) && m.parent === tn);
    const high = g === 'canopyGate';
    const cxw = lc.x - OX, czw = lc.z - OZ, halfSpan = (alongX ? le.x : le.z) - 0.35;
    const capY = (y: number) => y;
    if (!hasOrb && !high) {
      // keep everything below the overhead moving sails (bottom 6.5 m above their ground) with margin
      const maxTop = lt + 1.55;
      const rise = 0.7, ringT = 0.55, c2 = halfSpan, Rr = (c2 * c2 + rise * rise) / (2 * rise), phi = Math.asin(Math.min(0.99, c2 / Rr)), cyy = lt + rise - Rr;
      const NB = 9;
      box('stone', cxw, lt + rise / 2, czw, alongX ? 2 * c2 : 0.42, rise, alongX ? 0.42 : 2 * c2); // spandrel masonry
      for (let i = 0; i < NB; i++) {
        const a = -phi + (2 * phi) * (i + 0.5) / NB, key = i === (NB - 1) / 2, t = key ? ringT + 0.22 : ringT;
        const rm = Rr + t / 2, u = Math.sin(a) * rm, y = cyy + Math.cos(a) * rm, w = (2 * phi * Rr / NB) * 0.93 * (key ? 1.15 : 1);
        if (y + t / 2 > maxTop) continue;
        box(key ? 'carved' : (i % 2 ? 'carved' : 'stone'), cxw + (alongX ? u : 0), y, czw + (alongX ? 0 : u), alongX ? w : (key ? 0.72 : 0.6), t, alongX ? (key ? 0.72 : 0.6) : w, alongX ? 0 : a, 0, alongX ? -a : 0);
      }
      box('carved', cxw, Math.min(maxTop - 0.1, lt + rise + ringT + 0.1), czw, alongX ? 2 * c2 + 1.3 : 0.68, 0.18, alongX ? 0.68 : 2 * c2 + 1.3);
    } else {
      // orb/tree gates: a carved cornice band on the lintel ends only (the orb cradle and the climb stay clear)
      for (const s of [-1, 1]) box('carved', cxw + (alongX ? s * (halfSpan + 0.1) : 0), lt + 0.1, czw + (alongX ? 0 : s * (halfSpan + 0.1)), alongX ? 1.2 : 0.7, 0.2, alongX ? 0.7 : 1.2);
    }
    void capY;
  }

  // ---------------------------------------------------------------- 3a. stone-and-timber switch shrines (receptors)
  for (const tn of scene.transformNodes.filter((t) => t.name.startsWith('Receptor_'))) {
    const id = tn.name.slice('Receptor_'.length);
    const ped = scene.getMeshByName('RecPed_' + id); if (!ped) continue; ped.computeWorldMatrix(true);
    const pb = ped.getBoundingInfo().boundingBox, px = pb.centerWorld.x - OX, pz = pb.centerWorld.z - OZ, py = pb.minimumWorld.y;
    const gy = Math.min(py, gAt(px, pz));
    box('stone', px, gy + 0.16 + (py - gy) / 2, pz, 2.3, 0.32 + (py - gy), 2.3);
    box('carved', px, py + 0.34, pz, 2.0, 0.08, 2.0);
    for (let k = 0; k < 5; k++) { const a = k * 1.25 + R(); blob('moss', px + Math.cos(a) * 1.15, gy + 0.18, pz + Math.sin(a) * 1.15, 0.25 + R() * 0.1, 0.5); }
    const top = scene.getMeshByName('RecHoodTop_' + id), back = scene.getMeshByName('RecHoodBack_' + id);
    if (top && back) {
      top.computeWorldMatrix(true); back.computeWorldMatrix(true);
      const tb = top.getBoundingInfo().boundingBox, bb = back.getBoundingInfo().boundingBox;
      const ty = tb.maximumWorld.y, tw = tb.extendSizeWorld, tcx = tb.centerWorld.x - OX, tcz = tb.centerWorld.z - OZ;
      const bcx = bb.centerWorld.x - OX, bcz = bb.centerWorld.z - OZ, be = bb.extendSizeWorld;
      const backAlongZ = be.x < be.z; // back wall plane
      // carved pilasters at the two back corners, with capitals and bases
      for (const s of [-1, 1]) {
        const qx = backAlongZ ? bcx : bcx + s * (be.x - 0.1), qz = backAlongZ ? bcz + s * (be.z - 0.1) : bcz;
        box('carved', qx, (py + ty) / 2, qz, 0.34, ty - py, 0.34);
        box('carved', qx, ty - 0.12, qz, 0.48, 0.16, 0.48); box('stone', qx, py + 0.45, qz, 0.46, 0.26, 0.46);
      }
      // pitched shingled cap with timber barge boards and a ridge (ridge parallel to the back wall)
      const span = (backAlongZ ? tw.x : tw.z) * 2 + 0.5, len = (backAlongZ ? tw.z : tw.x) * 2 + 0.5, half = span / 2, rise = 0.75, th = Math.atan2(rise, half), slab = (half + 0.1) / Math.cos(th);
      for (const s of [-1, 1]) {
        const off = s * (half + 0.1) / 2;
        box('tile', tcx + (backAlongZ ? off : 0), ty + rise / 2 + 0.06, tcz + (backAlongZ ? 0 : off), backAlongZ ? slab : len, 0.12, backAlongZ ? len : slab, backAlongZ ? 0 : s * th, 0, backAlongZ ? -s * th : 0);
      }
      box('timber', tcx, ty + rise + 0.08, tcz, backAlongZ ? 0.18 : len + 0.1, 0.16, backAlongZ ? len + 0.1 : 0.18);
      for (const e of [-1, 1]) {
        const gg = triPrism('oh' + n++, scene, span - 0.2, rise, 0.1);
        if (backAlongZ) gg.position.set(OX + tcx, ty + 0.02, OZ + tcz + e * (len / 2 - 0.08)); else { gg.rotation.y = Math.PI / 2; gg.position.set(OX + tcx + e * (len / 2 - 0.08), ty + 0.02, OZ + tcz); }
        add('timber', gg);
      }
      box('timber', tcx, ty + 0.02, tcz, tw.x * 2 + 0.3, 0.14, tw.z * 2 + 0.3);
    }
  }

  const mats = new Map<string, StandardMaterial>();
  const mat = (k: string) => {
    let m = mats.get(k); if (m) return m;
    const [hex, e] = PAL[k] ?? ['#ff00ff', 0.3];
    m = new StandardMaterial('VillageOH_' + k, scene); const c = Color3.FromHexString(hex);
    m.diffuseColor = c.scale(0.85); m.emissiveColor = c.scale(e); m.specularColor = Color3.Black(); m.backFaceCulling = false;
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

/** Village skin swap for the Level 1 puzzle kit (GLB arches, receptor booths, mirror bases) once it has loaded and merged:
 *  cream/ivory -> carved limestone, gold -> antique bronze, the violet receptor kit -> weathered timber and shingle.
 *  Only the static merged meshes in THIS scene are touched; the shared loader and the Level 1 kit are unchanged. */
export function createVillageSkinMats(scene: Scene): Record<string, StandardMaterial> {
  const mk = (n: string, hex: string, e: number) => { const m = new StandardMaterial('VillageSkin_' + n, scene); const c = Color3.FromHexString(hex); m.diffuseColor = c; m.emissiveColor = c.scale(e); m.specularColor = Color3.Black(); return m; };
  return { carved: mk('carved', '#e6dcc8', 0.24), stone: mk('stone', '#c2b49c', 0.22), bronze: mk('bronze', '#a8844c', 0.26), timber: mk('timber', '#8a6648', 0.2), slate: mk('slate', '#9a5a44', 0.2) };
}
export function reskinVillagePropKit(scene: Scene, skin: Record<string, StandardMaterial>): number {
  let n = 0;
  for (const m of scene.meshes) {
    if (!m.name.startsWith('PropSkinStatic_')) continue;
    const pm = m.material; if (!(pm instanceof PBRMaterial)) continue;
    const a = pm.albedoColor, mx = Math.max(a.r, a.g, a.b);
    const purple = a.b > a.g + 0.03 && a.r > a.g; // violet receptor kit (and its eclipse tint)
    const target = purple ? (mx < 0.45 ? skin.slate : skin.timber) : a.r < 0.5 && a.g < 0.4 ? skin.timber
      : a.b < 0.5 && a.r > 0.85 ? skin.bronze : a.b > 0.7 ? skin.carved : skin.stone;
    m.material = target; n++;
  }
  return n;
}

/** Moving wall (millSailA/B): the floating slab becomes a striped linen sun-sail stretched on a timber yard, hoisted on
 *  ropes. The slab keeps its exact geometry, motion, occluder and shadow; the frame rides on it as non-casting children. */
export function dressMovingSails(scene: Scene, cloth: BaseTexture, planks: BaseTexture, ids = ['mover_millSailA', 'mover_millSailB'], hoist = true): number {
  let done = 0;
  const cm = (scene.getMaterialByName('VillageSail_cloth') as StandardMaterial | null) ?? new StandardMaterial('VillageSail_cloth', scene); cm.diffuseTexture = cloth; cm.diffuseColor = new Color3(1, 0.97, 0.92); cm.emissiveColor = new Color3(0.36, 0.31, 0.26); cm.specularColor = Color3.Black(); cm.backFaceCulling = false;
  const wm = (scene.getMaterialByName('VillageSail_wood') as StandardMaterial | null) ?? new StandardMaterial('VillageSail_wood', scene); wm.diffuseTexture = planks; wm.diffuseColor = new Color3(0.78, 0.66, 0.54); wm.emissiveColor = new Color3(0.12, 0.08, 0.05); wm.specularColor = Color3.Black();
  const rm = (scene.getMaterialByName('VillageSail_rope') as StandardMaterial | null) ?? new StandardMaterial('VillageSail_rope', scene); rm.diffuseColor = new Color3(0.72, 0.62, 0.45); rm.emissiveColor = new Color3(0.2, 0.17, 0.12); rm.specularColor = Color3.Black();
  for (const id of ids) {
    const s = scene.getMeshByName(id) as Mesh | null; if (!s || !s.getTotalVertices()) continue;
    s.computeWorldMatrix(true);
    const bi = s.getBoundingInfo().boundingBox, ex = bi.extendSize, sc = s.scaling;
    const hx = ex.x * Math.abs(sc.x), hy = ex.y * Math.abs(sc.y), hz = ex.z * Math.abs(sc.z);
    s.material = cm;
    const parts: Mesh[] = [], ropes: Mesh[] = [];
    const b = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) => { const m = MeshBuilder.CreateBox(id + '_f', { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); parts.push(m); return m; };
    for (const sz of [-1, 1]) b(2 * hx + 0.5, 2 * hy + 0.22, 0.26, 0, 0, sz * (hz + 0.1));
    for (const sx of [-1, 1]) b(0.26, 2 * hy + 0.22, 2 * hz + 0.46, sx * (hx + 0.1), 0, 0);
    const nb = Math.max(3, Math.round(2 * hx / 1.5));
    for (let i = 1; i < nb; i++) b(0.14, 0.16, 2 * hz, -hx + (2 * hx) * i / nb, -hy - 0.07, 0);
    // carved yard (spar) above the sail on two king posts, with diagonal braces
    if (hoist) b(2 * hx + 1.2, 0.3, 0.3, 0, hy + 1.1, 0);
    if (hoist) for (const sx of [-0.55, 0.55]) { b(0.2, 1.0, 0.2, sx * hx, hy + 0.55, 0); b(0.12, 1.25, 0.12, sx * hx + Math.sign(sx) * 0.42, hy + 0.55, 0, 0, Math.sign(sx) * 0.75); }
    // hoist ropes rising out of frame from the yard ends and the four corners
    for (const [x0, z0] of (hoist ? [[-hx - 0.4, 0], [hx + 0.4, 0], [-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]] : []) as [number, number][]) {
      const top = new Vector3(x0 * 0.7, hy + 9, z0 * 0.3), bot = new Vector3(x0, x0 && Math.abs(x0) > hx ? hy + 1.1 : hy, z0);
      const len = Vector3.Distance(top, bot), r = MeshBuilder.CreateCylinder(id + '_r', { diameter: 0.07, height: len, tessellation: 5 }, scene);
      const mid = top.add(bot).scale(0.5), dir = top.subtract(bot).normalize(); r.position.copyFrom(mid);
      const ax = Vector3.Cross(Vector3.Up(), dir); r.rotationQuaternion = ax.lengthSquared() < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(ax.normalize(), Math.acos(Math.max(-1, Math.min(1, dir.y)))); ropes.push(r);
    }
    for (const [list, mt, nm] of [[parts, wm, '_Frame'], [ropes, rm, '_Ropes']] as [Mesh[], StandardMaterial, string][]) {
      const mg = Mesh.MergeMeshes(list, true, true); if (!mg) continue;
      mg.name = id + nm; mg.material = mt; mg.isPickable = false; mg.receiveShadows = true; mg.parent = s;
      mg.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1)); mg.position.copyFrom(bi.center);
    }
    done++;
  }
  return done;
}

/** Look-C shadow floor for the village: shadows stay crisp and dark but never crush to 0,0,0. The sun shadow keeps ~22%
 *  of its light (darkness 0.22) and the sky fill gets a cool indigo-blue tint, so cobbles and grass
 *  still read inside every building shadow. Lamp rings are untouched (the lamp no-shadow plugin still clears them). */
export const VILLAGE_SHADOW_DARKNESS = 0.22;
export function villageShadowFloor(K: EngineKit): void {
  const sg = (K as any).shadowGen; if (sg && sg.darkness !== VILLAGE_SHADOW_DARKNESS) sg.darkness = VILLAGE_SHADOW_DARKNESS;
  const hemi = K.scene.getLightByName('hemi') as any;
  if (hemi && hemi.diffuse) { Color3.LerpToRef(hemi.diffuse, new Color3(0.56, 0.62, 0.96), 0.55, hemi.diffuse); hemi.intensity *= 1.12; }
}

/** Pre-warm shaders so new village materials never compile on a gameplay frame (Sentinel D5 spawn hitches). */
export function prewarmVillage(scene: Scene, only?: (m: AbstractMesh) => boolean): void {
  const seen = new Set<unknown>();
  for (const m of scene.meshes) {
    const mt = m.material; if (!mt || seen.has(mt) || !m.getTotalVertices || !m.getTotalVertices() || (only && !only(m))) continue;
    seen.add(mt);
    try { void mt.forceCompilationAsync(m, { useInstances: (m as any).hasThinInstances || false }).catch(() => {}); } catch { /* best effort */ }
  }
}
