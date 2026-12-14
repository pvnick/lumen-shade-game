// Glitch-free sculpted 3D Oak Trees & 3D Pink-Flowering Bushes for Lumen (Babylon.js + TypeScript).
// Uses solid outward-facing PBR geometry + ThinInstances (2 draw calls for ALL trees, 2 for ALL bushes):
//   - Zero alpha-sorting glitches, zero torn LOD1 trunks, zero z-fighting leaf cards
//   - Weathered sage-olive foliage & antique dusty-rose / sakura pink blossoms
//   - Subtle wind sway ONLY on foliage crowns (never trunks or rocks)
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

import { clamp, hexToLinearColor3 } from '../core/math.js';
import {
  cylVD,
  icoVD,
  mergeGeos,
  translateVD,
  scaleVD,
  rotateXVD,
  rotateYVD,
  rotateZVD,
  withColor,
  vdToMesh,
} from '../engine/geometry.js';
import { addWind } from '../engine/materials.js';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintGradient(
  vd: VertexData,
  botHex: number,
  topHex: number,
  yMin: number,
  yMax: number,
  jitter = 0.06,
  rng?: () => number
): VertexData {
  const cBot = hexToLinearColor3(botHex);
  const cTop = hexToLinearColor3(topHex);
  const span = Math.max(1e-4, yMax - yMin);
  return withColor(vd, (p, n, col) => {
    const t = clamp((p.y - yMin) / span, 0, 1);
    const up = clamp(n.y * 0.28 + 0.78, 0.62, 1.06);
    Color3.LerpToRef(cBot, cTop, t, col);
    const j = rng ? 1 + (rng() - 0.5) * 2 * jitter : 1;
    col.scaleToRef(up * j, col);
  });
}

// ---------------------------------------------------------------- Phone pass item 6: richer procedural flora
// Hash-based 3D value noise (deterministic, no allocations) used to sculpt leafy clump silhouettes.
function hash3(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let acc = 0;
  for (let k = 0; k < 8; k++) {
    const dx = k & 1, dy = (k >> 1) & 1, dz = (k >> 2) & 1;
    const wgt = (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    acc += wgt * hash3(xi + dx, yi + dy, zi + dz, seed);
  }
  return acc;
}
function fbm(x: number, y: number, z: number, seed: number): number {
  return vnoise(x, y, z, seed) * 0.62 + vnoise(x * 2.1, y * 2.1, z * 2.1, seed + 7) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3, seed + 13) * 0.10;
}

/**
 * Leafy clump: an icosphere pushed out by fbm noise so the outline reads as bunched leaves, with normals
 * bent toward the parent canopy centre (soft painterly lighting, no faceted ball look).
 */
function leafClump(
  cx: number, cy: number, cz: number, rx: number, ry: number, rz: number,
  sub: number, seed: number, amp: number, freq: number,
  centre: [number, number, number], bend: number
): VertexData {
  const g = icoVD(1, sub);
  const pos = g.positions as Float32Array;
  for (let i = 0; i < pos.length; i += 3) {
    const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
    const wx = px * rx + cx, wy = py * ry + cy, wz = pz * rz + cz;
    const n = fbm(wx * freq, wy * freq, wz * freq, seed);
    const k = 1 - amp * 0.55 + amp * n * 1.1;
    pos[i] = px * rx * k + cx;
    pos[i + 1] = py * ry * k + cy;
    pos[i + 2] = pz * rz * k + cz;
  }
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const lx = pos[i] - cx, ly = pos[i + 1] - cy, lz = pos[i + 2] - cz;
    const ll = Math.hypot(lx, ly, lz) || 1;
    const gx = pos[i] - centre[0], gy = pos[i + 1] - centre[1] + 0.35, gz = pos[i + 2] - centre[2];
    const gl = Math.hypot(gx, gy, gz) || 1;
    const nx = (lx / ll) * (1 - bend) + (gx / gl) * bend;
    const ny = (ly / ll) * (1 - bend) + (gy / gl) * bend;
    const nz = (lz / ll) * (1 - bend) + (gz / gl) * bend;
    const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
    nor[i] = nx * inv;
    nor[i + 1] = ny * inv;
    nor[i + 2] = nz * inv;
  }
  g.normals = nor;
  return g;
}

/** Paint foliage: height gradient, crown-interior ambient occlusion, sun-side warmth, per-clump hue shift. */
function paintFoliage(
  vd: VertexData, low: number, mid: number, high: number, yMin: number, yMax: number,
  centre: [number, number, number], reach: number, clumpShift: number, rng: () => number
): VertexData {
  const cL = hexToLinearColor3(low), cM = hexToLinearColor3(mid), cH = hexToLinearColor3(high);
  const tmp = new Color3();
  return withColor(vd, (p, n, col) => {
    const t = clamp((p.y - yMin) / Math.max(1e-4, yMax - yMin), 0, 1);
    if (t < 0.5) Color3.LerpToRef(cL, cM, t * 2, col);
    else Color3.LerpToRef(cM, cH, (t - 0.5) * 2, col);
    // occlusion: points deep inside the crown or facing down are darker
    const d = Math.hypot(p.x - centre[0], (p.y - centre[1]) * 1.3, p.z - centre[2]) / Math.max(0.01, reach);
    const ao = clamp(0.52 + d * 0.55, 0.52, 1.0) * clamp(0.80 + n.y * 0.26, 0.6, 1.06);
    // sun-side warmth (+x/+y, matching the dawn key) and a gentle per-clump hue shift
    const warm = clamp(n.x * 0.5 + n.y * 0.5, 0, 1) * 0.10;
    tmp.set(col.r * (1 + warm + clumpShift), col.g * (1 + warm * 0.6), col.b * (1 - warm * 0.4 - clumpShift * 0.5));
    const j = 1 + (rng() - 0.5) * 0.06;
    col.set(tmp.r * ao * j, tmp.g * ao * j, tmp.b * ao * j);
  });
}

/** Sculpted oak: tapered curving trunk, root flare, forked boughs and a broad, gappy multi-clump crown. */
export function buildOakPrototype(seed: number, highDetail: boolean): { bark: VertexData; leaves: VertexData } {
  const r = mulberry32(seed);
  const barkParts: VertexData[] = [];
  const leafParts: VertexData[] = [];
  const segs = highDetail ? 8 : 6;

  // Trunk: three stacked tapered segments with a gentle S-curve
  const trunk: [number, number, number, number, number][] = [
    // rTop, rBot, height, lean x, lean z
    [0.36, 0.5, 1.7, (r() - 0.5) * 0.06, (r() - 0.5) * 0.06],
    [0.27, 0.36, 1.5, (r() - 0.5) * 0.16, (r() - 0.5) * 0.16],
    [0.18, 0.27, 1.4, (r() - 0.5) * 0.2, (r() - 0.5) * 0.2],
  ];
  let ty = -0.1, tx = 0, tz = 0;
  for (const [rt, rb, h, lx, lz] of trunk) {
    const c = cylVD(rt, rb, h, segs, false);
    translateVD(c, 0, h * 0.5, 0);
    rotateZVD(c, lx);
    rotateXVD(c, lz);
    translateVD(c, tx, ty, tz);
    barkParts.push(paintGradient(c, 0x6a5746, 0x9c8670, ty, ty + h, 0.08, r));
    tx += -Math.sin(lx) * h;
    tz += Math.sin(lz) * h;
    ty += h * 0.94;
  }
  // Root flare
  const rootCount = highDetail ? 5 : 3;
  for (let i = 0; i < rootCount; i++) {
    const ang = (i / rootCount) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const rt = cylVD(0.06, 0.24, 1.1 + r() * 0.3, 5, false);
    translateVD(rt, 0, 0.5, 0);
    rotateZVD(rt, 1.02);
    rotateYVD(rt, ang);
    translateVD(rt, Math.cos(ang) * 0.2, -0.1, Math.sin(ang) * 0.2);
    barkParts.push(paintGradient(rt, 0x5e4d3e, 0x8a7562, -0.2, 0.8, 0.06, r));
  }

  // Forked boughs and the crown clumps they carry
  const crownC: [number, number, number] = [tx * 0.5, 5.3, tz * 0.5];
  const clumps: [number, number, number, number][] = [];
  const boughCount = highDetail ? 6 : 5;
  for (let i = 0; i < boughCount; i++) {
    const ang = (i / boughCount) * Math.PI * 2 + (r() - 0.5) * 0.45;
    const tilt = 0.62 + r() * 0.36;
    const len = 1.9 + r() * 0.8;
    const by = 2.7 + r() * 1.1;
    const br = cylVD(0.06, 0.17, len, 5, false);
    translateVD(br, 0, len * 0.5, 0);
    rotateZVD(br, tilt);
    rotateYVD(br, ang);
    translateVD(br, tx * (by / 4.4), by, tz * (by / 4.4));
    barkParts.push(paintGradient(br, 0x7a6552, 0xa8927c, by, by + len, 0.06, r));
    const reach = Math.sin(tilt) * len;
    const ex = -Math.cos(ang) * reach + tx * (by / 4.4), ez = Math.sin(ang) * reach + tz * (by / 4.4), ey = by + Math.cos(tilt) * len;
    // fork: a shorter twig continuing upward/outward from 60% along the bough
    const fl = 0.9 + r() * 0.5;
    const tw = cylVD(0.03, 0.08, fl, 4, false);
    translateVD(tw, 0, fl * 0.5, 0);
    rotateZVD(tw, tilt * 0.55);
    rotateYVD(tw, ang + (r() - 0.5) * 0.9);
    const fx = -Math.cos(ang) * reach * 0.6 + tx * (by / 4.4), fz = Math.sin(ang) * reach * 0.6 + tz * (by / 4.4), fy = by + Math.cos(tilt) * len * 0.6;
    translateVD(tw, fx, fy, fz);
    barkParts.push(paintGradient(tw, 0x7a6552, 0xa8927c, fy, fy + fl, 0.05, r));
    clumps.push([ex, ey + 0.25, ez, 1.05 + r() * 0.35]);
    clumps.push([fx * 0.9 + (r() - 0.5) * 0.4, fy + fl * 0.8 + 0.2, fz * 0.9 + (r() - 0.5) * 0.4, 0.85 + r() * 0.3]);
  }
  // Upper crown fill so the canopy reads as one broad, slightly flat-topped oak dome with gaps
  const fill = highDetail ? 5 : 3;
  for (let i = 0; i < fill; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 1.2;
    clumps.push([crownC[0] + Math.cos(a) * d, 5.7 + r() * 0.7, crownC[2] + Math.sin(a) * d, 1.15 + r() * 0.35]);
  }
  clumps.push([crownC[0], 6.25, crownC[2], 1.25]);

  const sub = highDetail ? 2 : 1;
  for (let i = 0; i < clumps.length; i++) {
    const [cx, cy, cz, rad] = clumps[i];
    const g = leafClump(cx, cy, cz, rad * 1.12, rad * 0.8, rad * 1.12, sub, seed + i * 31, 0.62, 1.7, crownC, 0.45);
    const shift = (r() - 0.5) * 0.12;
    leafParts.push(paintFoliage(g, 0x4a6a40, 0x7e9c60, 0xd0dc98, 3.4, 7.4, crownC, 3.2, shift, r));
  }
  return { bark: mergeGeos(barkParts), leaves: mergeGeos(leafParts) };
}

/** Pink-flowering bush: a dense dome of leafy clumps with clustered five-petal pink blossoms and buds. */
export function buildPinkBushPrototype(seed: number, highDetail: boolean): { foliage: VertexData; flowers: VertexData } {
  const r = mulberry32(seed);
  const foliageParts: VertexData[] = [];
  const flowerParts: VertexData[] = [];
  const centre: [number, number, number] = [0, 0.42, 0];

  // Woody stems peeking out at the base
  const stemCount = highDetail ? 6 : 3;
  for (let i = 0; i < stemCount; i++) {
    const ang = (i / stemCount) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const st = cylVD(0.02, 0.05, 0.5, 4, false);
    translateVD(st, 0, 0.22, 0);
    rotateZVD(st, 0.5 + r() * 0.35);
    rotateYVD(st, ang);
    foliageParts.push(paintGradient(st, 0x3a3028, 0x56483c, 0, 0.55, 0.05, r));
  }

  // Leafy clumps on a golden-spiral dome (ellipsoid 0.74 x 0.6) + a core, so the outline is bunched, not a ball
  const n = highDetail ? 14 : 9;
  const clumps: [number, number, number, number][] = [[0, 0.5, 0, 0.5]];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const yN = 1 - (i + 0.5) / n; // 1 -> 0 (top to equator)
    const rr = Math.sqrt(1 - yN * yN);
    const a = i * ga + r() * 0.4;
    const x = Math.cos(a) * rr * 0.62, z = Math.sin(a) * rr * 0.62;
    const y = 0.3 + yN * 0.62;
    clumps.push([x, y, z, 0.27 + r() * 0.1 + (1 - yN) * 0.05]);
  }
  for (let i = 0; i < clumps.length; i++) {
    const [cx, cy, cz, rad] = clumps[i];
    const g = leafClump(cx, cy, cz, rad * 1.1, rad * 0.92, rad * 1.1, highDetail ? 2 : 1, seed + i * 17, 0.7, 5.5, centre, 0.5);
    const shift = (r() - 0.5) * 0.14;
    foliageParts.push(paintFoliage(g, 0x3c5a34, 0x5e8a4c, 0xb0cc84, 0.0, 1.3, centre, 0.85, shift, r));
  }

  // Blossom sprays: clusters of 3-4 open five-petal flowers + a bud, sitting just proud of the outer leaves
  const pinkPalette = [0xff9ec2, 0xf67ba8, 0xffc4dc, 0xf08ab4, 0xe86c9e];
  const sprays = highDetail ? 16 : 10;
  const pv = (vs: number[], ix: number[], cHex: number, tipHex: number): VertexData => {
    const vd = new VertexData();
    vd.positions = new Float32Array(vs);
    vd.indices = ix;
    const nrm: number[] = [];
    VertexData.ComputeNormals(vs, ix, nrm);
    vd.normals = new Float32Array(nrm);
    const c0 = hexToLinearColor3(cHex), c1 = hexToLinearColor3(tipHex);
    return withColor(vd, (_p, _n, col, i) => {
      Color3.LerpToRef(c0, c1, i % 4 === 0 ? 0.25 : 1, col);
    });
  };
  for (let s = 0; s < sprays; s++) {
    const yN = 0.15 + r() * 0.8;
    const a = s * ga + r() * 0.5;
    const per = highDetail ? 4 : 3;
    const pinkHex = pinkPalette[Math.floor(r() * pinkPalette.length)];
    for (let f = 0; f <= per; f++) {
      const jitA = a + (r() - 0.5) * 0.5, jitY = clamp(yN + (r() - 0.5) * 0.22, 0.08, 0.98);
      const jr = Math.sqrt(1 - jitY * jitY);
      const ox = Math.cos(jitA) * jr, oz = Math.sin(jitA) * jr;
      const fx = ox * 0.9, fy = 0.34 + jitY * 0.8, fz = oz * 0.9;
      // facing direction: outward from the bush centre
      const nx = ox, ny = jitY + 0.25, nz = oz;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const N = new Vector3(nx / nl, ny / nl, nz / nl);
      const T = Vector3.Cross(N, Math.abs(N.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).normalize();
      const B = Vector3.Cross(N, T).normalize();
      if (f === per) {
        // bud
        const bud = icoVD(0.065 + r() * 0.025, 0);
        scaleVD(bud, 1, 1.4, 1);
        translateVD(bud, fx + N.x * 0.05, fy + N.y * 0.05, fz + N.z * 0.05);
        flowerParts.push(paintGradient(bud, pinkHex, 0xffd6e6, fy - 0.05, fy + 0.08, 0.04, r));
        continue;
      }
      const size = 0.13 + r() * 0.05;
      const petals = 5;
      const rot = r() * Math.PI * 2;
      const vs: number[] = [];
      const ix: number[] = [];
      const C = new Vector3(fx, fy, fz).addInPlace(N.scale(0.02));
      for (let p = 0; p < petals; p++) {
        const pa = rot + (p / petals) * Math.PI * 2;
        const da = Math.PI / petals * 0.85;
        const dir = (ang: number, rad: number, lift: number) =>
          C.add(T.scale(Math.cos(ang) * rad)).addInPlace(B.scale(Math.sin(ang) * rad)).addInPlace(N.scale(lift));
        const p0 = C.add(N.scale(0.012));
        const p1 = dir(pa - da, size * 0.75, 0.018);
        const p2 = dir(pa, size, 0.03);
        const p3 = dir(pa + da, size * 0.75, 0.018);
        // front + back copies (separate vertices so each side gets its own normal): petals read from any angle
        let base = vs.length / 3;
        for (const v of [p0, p1, p2, p3]) vs.push(v.x, v.y, v.z);
        ix.push(base, base + 2, base + 1, base, base + 3, base + 2);
        base = vs.length / 3;
        for (const v of [p0, p1, p2, p3]) vs.push(v.x, v.y, v.z);
        ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      flowerParts.push(pv(vs, ix, 0xffe8f0, pinkHex));
      // golden centre
      const ctr = icoVD(size * 0.22, 0);
      translateVD(ctr, C.x + N.x * 0.02, C.y + N.y * 0.02, C.z + N.z * 0.02);
      flowerParts.push(paintGradient(ctr, 0xf2cb6c, 0xfff4c2, C.y - 0.03, C.y + 0.03, 0.03, r));
    }
  }
  return { foliage: mergeGeos(foliageParts), flowers: mergeGeos(flowerParts) };
}

export interface FloraPlacement {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  s?: number;
}

function applyMatrixList(mesh: Mesh, list: FloraPlacement[]): void {
  const buf = new Float32Array(list.length * 16);
  const s = new Vector3();
  const q = new Quaternion();
  const p = new Vector3();
  const m = new Matrix();
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const sc = it.s ?? 1;
    s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc);
    Quaternion.RotationYawPitchRollToRef(it.yaw || 0, 0, 0, q);
    p.set(it.x, it.y, it.z);
    Matrix.ComposeToRef(s, q, p, m);
    m.copyToArray(buf, i * 16);
  }
  mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
}

/** Instantiate all glitch-free sculpted 3D Oak Trees in just 2 draw calls (bark + foliage). */
export function buildOakTreeInstances(
  scene: Scene,
  list: FloraPlacement[],
  opts: { quality?: string; parent?: TransformNode; addShadowCaster?: (m: AbstractMesh, inc?: boolean) => void } = {}
): { group: TransformNode; calls: number; tris: number } {
  const group = new TransformNode('SotcOaks', scene);
  if (opts.parent) group.parent = opts.parent;
  if (!list.length) return { group, calls: 0, tris: 0 };

  const hi = (opts.quality || 'high') === 'high';
  const proto = buildOakPrototype(7103, hi);

  const barkMat = new PBRMaterial('SotcOakBarkMat', scene);
  barkMat.albedoColor = Color3.White();
  barkMat.emissiveColor = new Color3(0.055, 0.044, 0.034);
  barkMat.roughness = 0.92;
  barkMat.metallic = 0.0;
  barkMat.metallicF0Factor = 0.14;

  const leafMat = new PBRMaterial('SotcOakLeafMat', scene);
  leafMat.albedoColor = Color3.White();
  leafMat.emissiveColor = new Color3(0.075, 0.102, 0.058); // v8.0.15 spring-sage lift
  leafMat.roughness = 0.86;
  leafMat.metallic = 0.0;
  leafMat.metallicF0Factor = 0.16;
  if (hi) addWind(leafMat, 0.055, 'SotcOakLeaf');

  const barkMesh = vdToMesh('SotcOak_Bark', proto.bark, barkMat, scene);
  barkMesh.receiveShadows = true;
  barkMesh.alwaysSelectAsActiveMesh = true;
  barkMesh.parent = group;
  applyMatrixList(barkMesh, list);
  if (opts.addShadowCaster) opts.addShadowCaster(barkMesh, false);

  const leafMesh = vdToMesh('SotcOak_Leaves', proto.leaves, leafMat, scene);
  leafMesh.receiveShadows = true;
  leafMesh.alwaysSelectAsActiveMesh = true;
  leafMesh.parent = group;
  applyMatrixList(leafMesh, list);
  if (opts.addShadowCaster) opts.addShadowCaster(leafMesh, false);

  const perTreeTris = Math.round(((proto.bark.indices?.length || 0) + (proto.leaves.indices?.length || 0)) / 3);
  return { group, calls: 2, tris: perTreeTris * list.length };
}

/** Instantiate all dedicated 3D Pink-Flowering Bushes in just 2 draw calls (foliage + pink blossoms). */
export function buildPinkBushInstances(
  scene: Scene,
  list: FloraPlacement[],
  opts: { quality?: string; parent?: TransformNode; addShadowCaster?: (m: AbstractMesh, inc?: boolean) => void } = {}
): { group: TransformNode; calls: number; tris: number } {
  const group = new TransformNode('SotcPinkBushes', scene);
  if (opts.parent) group.parent = opts.parent;
  if (!list.length) return { group, calls: 0, tris: 0 };

  const hi = (opts.quality || 'high') === 'high';
  const proto = buildPinkBushPrototype(4419, hi);

  const folMat = new PBRMaterial('SotcBushFoliageMat', scene);
  folMat.albedoColor = Color3.White();
  folMat.emissiveColor = new Color3(0.048, 0.072, 0.038);
  folMat.roughness = 0.86;
  folMat.metallic = 0.0;
  folMat.metallicF0Factor = 0.16;
  if (hi) addWind(folMat, 0.035, 'SotcBushFoliage');

  const flwMat = new PBRMaterial('SotcBushPinkFlowerMat', scene);
  flwMat.albedoColor = Color3.White();
  flwMat.emissiveColor = new Color3(0.46, 0.18, 0.28);
  flwMat.emissiveIntensity = 0.60;
  flwMat.roughness = 0.62;
  flwMat.metallic = 0.0;
  flwMat.metallicF0Factor = 0.25;
  if (hi) addWind(flwMat, 0.035, 'SotcBushFlower');

  const folMesh = vdToMesh('SotcBush_Foliage', proto.foliage, folMat, scene);
  folMesh.receiveShadows = true;
  folMesh.alwaysSelectAsActiveMesh = true;
  folMesh.parent = group;
  applyMatrixList(folMesh, list);
  if (opts.addShadowCaster) opts.addShadowCaster(folMesh, false);

  const flwMesh = vdToMesh('SotcBush_PinkFlowers', proto.flowers, flwMat, scene);
  flwMesh.receiveShadows = true;
  flwMesh.alwaysSelectAsActiveMesh = true;
  flwMesh.parent = group;
  applyMatrixList(flwMesh, list);

  const perBushTris = Math.round(((proto.foliage.indices?.length || 0) + (proto.flowers.indices?.length || 0)) / 3);
  return { group, calls: 2, tris: perBushTris * list.length };
}
