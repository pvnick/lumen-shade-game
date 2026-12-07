// Glitch-free sculpted 3D Oak Trees & 3D Pink-Flowering Bushes for Lumen (Babylon.js + TypeScript).
// Uses solid outward-facing PBR geometry + ThinInstances (2 draw calls for ALL trees, 2 for ALL bushes):
//   - Zero alpha-sorting glitches, zero torn LOD1 trunks, zero z-fighting leaf cards
//   - Weathered Shadow-of-the-Colossus sage-olive foliage & antique dusty-rose / sakura pink blossoms
//   - Subtle wind sway ONLY on foliage crowns (never trunks or rocks)
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

import { clamp, lerp, hexToLinearColor3 } from '../core/math.js';
import {
  cylVD,
  icoVD,
  coneVD,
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

/** Build a solid gnarled 3D oak trunk + spreading boughs + buttress roots and a lush multi-lobe crown. */
function buildOakPrototype(seed: number, highDetail: boolean): { bark: VertexData; leaves: VertexData } {
  const r = mulberry32(seed);
  const barkParts: VertexData[] = [];
  const leafParts: VertexData[] = [];
  const segs = highDetail ? 7 : 5;

  // Lower trunk (flared base -> mid trunk)
  const t1 = cylVD(0.32, 0.52, 2.6, segs, false);
  translateVD(t1, 0, 1.25, 0);
  rotateZVD(t1, (r() - 0.5) * 0.08);
  barkParts.push(paintGradient(t1, 0x7e6a56, 0xa8927a, 0, 2.6, 0.08, r));

  // Upper trunk (gentle lean)
  const leanX = (r() - 0.5) * 0.14;
  const leanZ = (r() - 0.5) * 0.14;
  const t2 = cylVD(0.20, 0.33, 2.2, segs, false);
  translateVD(t2, 0, 1.05, 0);
  rotateZVD(t2, leanX);
  rotateXVD(t2, leanZ);
  translateVD(t2, 0, 2.35, 0);
  barkParts.push(paintGradient(t2, 0x927d68, 0xb8a38b, 2.2, 4.6, 0.07, r));

  // Flared buttress roots gripping the earth
  const rootCount = highDetail ? 4 : 3;
  for (let i = 0; i < rootCount; i++) {
    const ang = (i / rootCount) * Math.PI * 2 + (r() - 0.5) * 0.4;
    const rt = cylVD(0.08, 0.24, 1.25, 5, false);
    translateVD(rt, 0, 0.55, 0);
    rotateZVD(rt, 0.95);
    rotateYVD(rt, ang);
    translateVD(rt, Math.cos(ang) * 0.18, -0.08, Math.sin(ang) * 0.18);
    barkParts.push(paintGradient(rt, 0x74624f, 0x99846e, -0.2, 0.9, 0.06, r));
  }

  // Spreading boughs + sculpted painterly crown lobes (zero alpha cards -> zero flicker/glitches!)
  const boughCount = highDetail ? 5 : 4;
  const crownTips: [number, number, number, number][] = [];
  for (let i = 0; i < boughCount; i++) {
    const ang = (i / boughCount) * Math.PI * 2 + (r() - 0.5) * 0.38;
    const tilt = 0.52 + r() * 0.32;
    const len = 1.85 + r() * 0.75;
    const by = 3.2 + r() * 0.9;
    const br = cylVD(0.07, 0.17, len, 5, false);
    translateVD(br, 0, len * 0.5, 0);
    rotateZVD(br, tilt);
    rotateYVD(br, ang);
    translateVD(br, 0, by, 0);
    barkParts.push(paintGradient(br, 0x8a7662, 0xb29d86, by, by + len, 0.06, r));

    const reach = Math.sin(tilt) * len;
    const tipX = -Math.cos(ang) * reach;
    const tipZ = Math.sin(ang) * reach;
    const tipY = by + Math.cos(tilt) * len;
    crownTips.push([tipX, tipY + 0.35, tipZ, 1.35 + r() * 0.45]);
  }
  // Central upper crown dome
  crownTips.push([0, 5.55, 0, 1.85]);
  crownTips.push([(r() - 0.5) * 0.8, 5.95, (r() - 0.5) * 0.8, 1.45]);

  // Sculpted matte SotC sage-olive foliage lobes with sunlit ochre tips & cool shadowed bottoms
  const subdiv = highDetail ? 2 : 1;
  for (const [cx, cy, cz, rad] of crownTips) {
    const lobe = icoVD(rad, subdiv);
    // Softly flatten and organically roughen each canopy puff
    const pos = lobe.positions as Float32Array;
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
      const wobble = 0.88 + 0.22 * Math.sin(px * 2.7 + seed) * Math.cos(pz * 2.5 - py * 1.9);
      pos[i] = px * wobble * 1.12;
      pos[i + 1] = py * wobble * 0.76;
      pos[i + 2] = pz * wobble * 1.12;
    }
    translateVD(lobe, cx, cy, cz);
    // Smooth outward spherical normals from crown center for soft painterly lighting
    const nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      const nx = pos[i] * 0.65;
      const ny = (pos[i + 1] - 4.2) * 0.95 + 0.55;
      const nz = pos[i + 2] * 0.65;
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      nor[i] = nx * inv;
      nor[i + 1] = ny * inv;
      nor[i + 2] = nz * inv;
    }
    lobe.normals = nor;
    leafParts.push(paintGradient(lobe, 0x6e8c56, 0xc2d48e, 3.6, 7.2, 0.07, r));
  }

  return { bark: mergeGeos(barkParts), leaves: mergeGeos(leafParts) };
}

/** Build a dedicated 3D flowering bush model: woody stems + sculpted shrub foliage + clusters of 3D pink blossoms. */
function buildPinkBushPrototype(seed: number, highDetail: boolean): { foliage: VertexData; flowers: VertexData } {
  const r = mulberry32(seed);
  const foliageParts: VertexData[] = [];
  const flowerParts: VertexData[] = [];

  // Woody stems visible near the base
  const stemCount = highDetail ? 5 : 3;
  for (let i = 0; i < stemCount; i++) {
    const ang = (i / stemCount) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const st = cylVD(0.025, 0.055, 0.55, 4, false);
    translateVD(st, 0, 0.25, 0);
    rotateZVD(st, 0.45 + r() * 0.35);
    rotateYVD(st, ang);
    foliageParts.push(paintGradient(st, 0x3a3028, 0x56483c, 0, 0.6, 0.05, r));
  }

  // Multi-lobed 3D leafy shrub clusters (outer sunlit sage-emerald + deep shaded shrub interior)
  const lobes: [number, number, number, number, number][] = [
    [0.0, 0.58, 0.0, 0.72, 0.62],
    [0.52, 0.44, 0.24, 0.54, 0.46],
    [-0.50, 0.46, 0.28, 0.56, 0.48],
    [0.24, 0.42, -0.52, 0.54, 0.45],
    [-0.30, 0.44, -0.46, 0.52, 0.46],
    [0.05, 0.88, -0.05, 0.46, 0.40],
  ];
  if (highDetail) {
    lobes.push(
      [0.64, 0.30, -0.26, 0.40, 0.34],
      [-0.62, 0.32, -0.22, 0.42, 0.35]
    );
  }

  const sub = highDetail ? 1 : 1;
  for (const [lx, ly, lz, rx, ry] of lobes) {
    const g = icoVD(1, sub);
    const pos = g.positions as Float32Array;
    for (let i = 0; i < pos.length; i += 3) {
      const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
      const jag = 0.86 + 0.24 * Math.sin(px * 4.3 + lx * 5) * Math.cos(pz * 3.9 + py * 3.1);
      pos[i] = px * rx * jag + lx;
      pos[i + 1] = py * ry * jag + ly;
      pos[i + 2] = pz * rx * jag + lz;
    }
    const nor = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      const nx = pos[i];
      const ny = Math.max(0.15, pos[i + 1] - 0.15);
      const nz = pos[i + 2];
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      nor[i] = nx * inv;
      nor[i + 1] = ny * inv;
      nor[i + 2] = nz * inv;
    }
    g.normals = nor;
    foliageParts.push(paintGradient(g, 0x5c804e, 0xa8c87e, 0.05, 1.25, 0.08, r));
  }

  // Vibrant 3D pink blossom clusters perched across the sunlit outer sides & crown of the shrub!
  const pinkPalette = [0xff9ec2, 0xf67ba8, 0xffd0e2, 0xf08ab4];
  const flowerCount = highDetail ? 26 : 15;
  for (let i = 0; i < flowerCount; i++) {
    const lobe = lobes[i % lobes.length];
    const theta = (i / flowerCount) * Math.PI * 2 + (r() - 0.5) * 0.65;
    const phi = 0.28 + r() * 1.15; // upper AND side surfaces so pink blossoms face the camera too!
    const fx = lobe[0] + Math.sin(phi) * Math.cos(theta) * lobe[3] * 1.02;
    const fy = lobe[1] + Math.cos(phi) * lobe[4] * 1.02;
    const fz = lobe[2] + Math.sin(phi) * Math.sin(theta) * lobe[3] * 1.02;
    if (fy < 0.20) continue;

    const blossomSize = 0.15 + r() * 0.08;
    const pinkHex = pinkPalette[Math.floor(r() * pinkPalette.length)];
    // 5-petal cup blossom (sculpted low-poly rosette + warm cream-gold center)
    const petals = highDetail ? 5 : 4;
    const yaw0 = r() * Math.PI * 2;
    const tiltX = (r() - 0.5) * 0.85;
    const tiltZ = (r() - 0.5) * 0.85;
    for (let p = 0; p < petals; p++) {
      const pa = yaw0 + (p / petals) * Math.PI * 2;
      const pet = icoVD(blossomSize * 0.56, 0);
      scaleVD(pet, 1.25, 0.42, 0.90);
      translateVD(pet, blossomSize * 0.44, 0.02, 0);
      rotateYVD(pet, pa);
      rotateXVD(pet, tiltX);
      rotateZVD(pet, tiltZ);
      translateVD(pet, fx, fy, fz);
      flowerParts.push(paintGradient(pet, pinkHex, 0xffe6f0, fy - 0.05, fy + 0.09, 0.05, r));
    }
    // Warm golden-cream pollen center
    const ctr = coneVD(blossomSize * 0.26, blossomSize * 0.24, 5);
    translateVD(ctr, fx, fy + 0.03, fz);
    flowerParts.push(paintGradient(ctr, 0xf2cb6c, 0xfff4c2, fy, fy + 0.06, 0.03, r));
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
  leafMat.emissiveColor = new Color3(0.065, 0.088, 0.046);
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
