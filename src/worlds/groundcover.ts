// Lumen instanced groundcover scatter (grass tufts, Grass_Short, Grass_Tall, wildflowers, pebbles, clover).
// Ported to Babylon.js 9.x + TypeScript using ThinInstances & MaterialPluginBase.
//
// Rules enforced (ART-L1.md + CODER-L1.md):
//   - Never casts shadows (never casts misleading shade on puzzles)
//   - receiveShadows = true ONLY on 'high'
//   - NEVER on walkable PATH / FLAGSTONE cells, NEVER on 'W' hazard cells or within 1.7 m,
//     NEVER inside lamp rings (4.5 m), NEVER colliding with gameplay walls or interactables
//   - Act-aware density for L1: lush meadow & brook in Act 1, thinning near umbral hedges in Act 2, sparse in Act 3
//   - Deterministic seeded placement snapped to exact heightfield via sampleHeight/sampleNormal

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Material } from '@babylonjs/core/Materials/material';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';

import { clamp, hexToColor3, srgbToLinearChannel } from '../core/math.js';
import { dodecaVD, scaleVD, computeNormalsVD } from '../engine/geometry.js';
import type { AssetLib } from '../engine/assets.js';
import type { QualityTier } from '../types/index.js';
import { SURFACE, sampleHeight, sampleNormal, sampleSurface } from './terrain-gen.js';

export interface GroundcoverLayerSpec {
  id: string;
  packNode: string | null;
  cap: number;
  minScale: number;
  maxScale: number;
  maxSlope: number;
  edgeBias?: boolean;
  act1Bias?: boolean;
  mossBias?: boolean;
}

export interface GroundcoverBudget {
  cutoff: number;
  wind: boolean;
  receiveShadow: boolean;
  layers: readonly GroundcoverLayerSpec[];
}

export const GROUNDCOVER_BUDGETS: Readonly<Record<QualityTier, GroundcoverBudget>> = Object.freeze({
  low: {
    cutoff: 52,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 160, minScale: 0.85, maxScale: 1.35, maxSlope: 0.38 },
    ],
  },
  mobile: {
    cutoff: 78,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 340, minScale: 0.85, maxScale: 1.40, maxSlope: 0.40 },
      { id: 'pebble', packNode: 'Pebble_A', cap: 56, minScale: 0.9, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
    ],
  },
  high: {
    cutoff: 115,
    wind: true,
    receiveShadow: true,
    layers: [
      { id: 'tuft', packNode: null, cap: 760, minScale: 0.85, maxScale: 1.50, maxSlope: 0.42 },
      { id: 'grass_short', packNode: 'Grass_Short', cap: 140, minScale: 0.72, maxScale: 1.15, maxSlope: 0.34 },
      { id: 'grass_tall', packNode: 'Grass_Tall', cap: 85, minScale: 0.65, maxScale: 1.00, maxSlope: 0.32, act1Bias: true },
      { id: 'clover', packNode: 'Clover', cap: 70, minScale: 0.78, maxScale: 1.20, maxSlope: 0.34, mossBias: true },
      { id: 'pebble', packNode: 'Pebble_A', cap: 76, minScale: 0.85, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
    ],
  },
});

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function quatFromUnitVectorsToRef(from: Vector3, to: Vector3, out: Quaternion): Quaternion {
  const r = Vector3.Dot(from, to) + 1;
  if (r < 1e-6) {
    if (Math.abs(from.x) > Math.abs(from.z)) {
      out.set(-from.y, from.x, 0, 0);
    } else {
      out.set(0, -from.z, from.y, 0);
    }
  } else {
    out.set(
      from.y * to.z - from.z * to.y,
      from.z * to.x - from.x * to.z,
      from.x * to.y - from.y * to.x,
      r
    );
  }
  return out.normalize();
}

function hue2rgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToLinearRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 1) + 1) % 1;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l <= 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return [srgbToLinearChannel(r), srgbToLinearChannel(g), srgbToLinearChannel(b)];
}

// Graceful 4-blade tapered spring-meadow grass tuft (8 tiny tris total, double-faced FrontSide with UP normals
// so directional light NEVER turns backfaces black). 4-component RGBA vertex colors for Babylon.js.
function makeCrossedTuftGeometry(): VertexData {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uvs: number[] = [];
  const idx: number[] = [];
  // Sun-bleached golden-sage steppe blades (Shadow-of-the-Colossus aesthetic)
  const cBot: [number, number, number, number] = [0.46, 0.48, 0.34, 1.0];
  const cTip: [number, number, number, number] = [0.80, 0.78, 0.56, 1.0];

  const blades = [
    { ang: 0.15, w: 0.11, h: 0.44, lean: 0.12, ox: -0.04, oz: 0.02 },
    { ang: 1.72, w: 0.10, h: 0.38, lean: 0.10, ox: 0.05, oz: -0.03 },
    { ang: 3.25, w: 0.11, h: 0.48, lean: 0.14, ox: 0.02, oz: 0.05 },
    { ang: 4.82, w: 0.09, h: 0.33, lean: 0.09, ox: -0.05, oz: -0.04 },
  ];

  for (const bl of blades) {
    const ca = Math.cos(bl.ang);
    const sa = Math.sin(bl.ang);
    const dx = -sa * bl.w * 0.5;
    const dz = ca * bl.w * 0.5;
    const tipX = bl.ox + ca * bl.lean;
    const tipZ = bl.oz + sa * bl.lean;
    // Front face & back face both get normal (0, 1, 0) so grass stays softly lit from every viewing angle
    const b = pos.length / 3;
    pos.push(
      bl.ox - dx, 0, bl.oz - dz,
      bl.ox + dx, 0, bl.oz + dz,
      tipX, bl.h, tipZ
    );
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(...cBot, ...cBot, ...cTip);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 1);
  }

  const vd = new VertexData();
  vd.positions = new Float32Array(pos);
  vd.normals = new Float32Array(nor);
  vd.colors = new Float32Array(col);
  vd.uvs = new Float32Array(uvs);
  vd.indices = new Uint32Array(idx);
  return vd;
}

// First-class Babylon MaterialPluginBase for groundcover wind sway + camera distance fade
export class GroundcoverTuftPlugin extends MaterialPluginBase {
  windEnabled: boolean;
  windRef: { value: number };
  cutoff: number;

  constructor(material: Material, wind = false, windRef: { value: number } = { value: 0 }, cutoff = 0) {
    super(material, 'LumenGcTuft', 200, {
      LUMEN_GC_TUFT: true,
      LUMEN_GC_WIND: wind,
    });
    this.windEnabled = wind;
    this.windRef = windRef;
    this.cutoff = cutoff;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    const t = target as GroundcoverTuftPlugin;
    t.windEnabled = this.windEnabled;
    t.windRef = this.windRef;
    t.cutoff = this.cutoff;
  }

  override getClassName(): string {
    return 'LumenGcTuftPlugin';
  }

  override prepareDefines(defines: MaterialDefines): void {
    defines['LUMEN_GC_TUFT'] = true;
    defines['LUMEN_GC_WIND'] = this.windEnabled;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uGcWind', size: 1, type: 'float' },
        { name: 'uGcCut', size: 1, type: 'float' },
      ],
      vertex: /* glsl */ `
        #ifdef LUMEN_GC_TUFT
          uniform float uGcWind;
          uniform float uGcCut;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uGcWind', this.windRef.value);
    uniformBuffer.updateFloat('uGcCut', this.cutoff);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: /* glsl */ `
          #ifdef LUMEN_GC_TUFT
            vec3 _gcInstP = vec3(finalWorld[3].x, finalWorld[3].y, finalWorld[3].z);
            vec3 _gcPos = positionUpdated;
            #ifdef LUMEN_GC_WIND
              float _gcPh = _gcInstP.x * 0.37 + _gcInstP.z * 0.29;
              float _gcSway = sin(uGcWind * 1.85 + _gcPh) * 0.085 * smoothstep(0.05, 0.55, positionUpdated.y);
              _gcPos.x += _gcSway;
              _gcPos.z += _gcSway * 0.55;
            #endif
            float _gcDCam = length(_gcInstP - vEyePosition.xyz);
            float _gcVis = uGcCut > 0.0 ? (1.0 - smoothstep(uGcCut * 0.78, uGcCut, _gcDCam)) : 1.0;
            _gcPos *= _gcVis;
            worldPos = finalWorld * vec4(_gcPos, 1.0);
            vPositionW = vec3(worldPos);
          #endif
        `,
      };
    }
    return null;
  }
}

RegisterClass('BABYLON.LumenGcTuftPlugin', GroundcoverTuftPlugin);

function makeTuftMaterial(
  scene: Scene,
  wind: boolean,
  windUniform: { value: number } | undefined,
  cutoff: number
): { mat: PBRMaterial; uWind: { value: number } } {
  const uWind = windUniform || { value: 0 };
  const mat = new PBRMaterial(`GC_TuftMat_${wind ? 'w' : 's'}_${Math.round(cutoff)}`, scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = 0.96;
  mat.metallicF0Factor = 0.05;
  mat.backFaceCulling = true;

  if (wind || cutoff > 0) {
    (mat as any)._lumenGcPlugin = new GroundcoverTuftPlugin(mat, wind, uWind, cutoff);
  }
  return { mat, uWind };
}

function makePebbleFallback(scene: Scene): { geometry: VertexData; material: PBRMaterial } {
  const g = dodecaVD(0.22);
  scaleVD(g, 1.2, 0.42, 0.95);
  computeNormalsVD(g);
  const mat = new PBRMaterial('GC_PebbleFallbackMat', scene);
  mat.albedoColor = hexToColor3(0xc2bcb0);
  mat.metallic = 0.0;
  mat.roughness = 0.95;
  mat.metallicF0Factor = 0.08;
  return { geometry: g, material: mat };
}

export interface ExtractedPackGeo {
  geometry: VertexData;
  material: Material;
  local?: Matrix;
}

// Extract single-part VertexData + material from an AssetLib node if available
export function extractPackGeometry(lib: AssetLib | any, nodeName: string): ExtractedPackGeo | null {
  if (!lib || !lib.has || !lib.has(nodeName)) return null;
  try {
    const parts = typeof lib._parts === 'function' ? lib._parts(nodeName) : null;
    if (parts && parts.length > 0) {
      const p = parts[0];
      return { geometry: p.geo, material: p.mat, local: p.local };
    }
    const src = lib.nodes && lib.nodes.get(nodeName);
    if (!src) return null;
    const meshes: Mesh[] = [];
    if (src instanceof Mesh && src.getTotalVertices() > 0) meshes.push(src);
    if (typeof src.getChildMeshes === 'function') {
      for (const ch of src.getChildMeshes(false)) {
        if (ch instanceof Mesh && ch.getTotalVertices() > 0) meshes.push(ch);
      }
    }
    for (const m of meshes) {
      if (m.material) {
        const vd = VertexData.ExtractFromMesh(m, true, true);
        return { geometry: vd, material: m.material };
      }
    }
    return null;
  } catch (_) {
    return null;
  }
}

RegisterClass('BABYLON.LumenGcTuftPlugin', GroundcoverTuftPlugin);

export interface GroundcoverOptions {
  quality?: QualityTier;
  seed?: number;
  densityScale?: number;
  lib?: AssetLib | any;
  windUniform?: { value: number };
  getGeometry?: (nodeName: string) => ExtractedPackGeo | null;
}

export interface GroundcoverTypeStats {
  packNode: string;
  instances: number;
  tris: number;
  calls: number;
}

export interface GroundcoverResult {
  group: TransformNode;
  update: (dt: number) => void;
  stats: {
    quality: QualityTier;
    calls: number;
    tris: number;
    instances: number;
    cutoff: number;
    byType: Record<string, GroundcoverTypeStats>;
  };
}

export function buildGroundcover(
  scene: Scene,
  terrain: any,
  meta: any,
  opts: GroundcoverOptions = {}
): GroundcoverResult {
  const quality: QualityTier = opts.quality || 'high';
  const budget = GROUNDCOVER_BUDGETS[quality] || GROUNDCOVER_BUDGETS.high;
  const seed = opts.seed ?? 4201;
  const rng = mulberry32(seed);
  const densityScale = opts.densityScale ?? 1.0;

  const getGeometry = opts.getGeometry || ((name: string) => extractPackGeometry(opts.lib, name));

  const group = new TransformNode(`Groundcover_${quality}`, scene);

  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const x1 = x0 + nx * terrain.res;
  const z1 = z0 + nz * terrain.res;
  const [OX, OZ] = terrain.levelOrigin || [(x0 + x1) * 0.5, z0 + 10];
  const playRect = meta?.playableRect || [x0 + 16, z0 + 10, x1 - 16, z1 - 10];
  const lamps = meta?.lamps || [];
  const wZones = meta?.wZones || [];
  const wallSegs = meta?.wallSegs || [];
  const acts = meta?.acts || [];
  const edgeMarkers = meta?.edgeMarkers || [];
  const isLdSpec = meta?.source === 'ld-json';

  // Safety filter: never on path/flagstone, never on/near W hazard zones, never in lamp rings,
  // never inside gameplay wall footprints, never blocking First Bloom central sight axis with tall grass.
  const isSafe = (x: number, z: number, layer: GroundcoverLayerSpec): boolean => {
    const maxSlope = layer.maxSlope ?? 0.40;
    if (x < x0 + 2 || x > x1 - 2 || z < z0 + 2 || z > z1 - 2) return false;
    const surf = sampleSurface(terrain, x, z);
    if (surf === SURFACE.PATH || surf === SURFACE.FLAGSTONE) return false;

    // Legacy grid fallback: protect flat y=0 corridors when not using ld-json
    if (!isLdSpec) {
      const y = sampleHeight(terrain, x, z);
      if (
        y <= 0.04 &&
        x >= playRect[0] - 0.5 && x <= playRect[2] + 0.5 &&
        z >= playRect[1] - 0.5 && z <= playRect[3] + 0.5
      ) {
        return false;
      }
    }

    const n = sampleNormal(terrain, x, z);
    if (1 - n[1] > maxSlope) return false;

    // Keep tall grass off the central First Bloom sight-line corridor (|lx| < 4.8)
    const lx = x - OX;
    const lz = z - OZ;
    if (layer.id === 'grass_tall' && Math.abs(lx) < 4.8) return false;

    // Keep strict margin around umbral W zones (and thin grass smoothly nearby in Act 2-3)
    for (let i = 0; i < wZones.length; i++) {
      const r = wZones[i];
      if (x >= r[0] - 1.7 && x <= r[2] + 1.7 && z >= r[1] - 1.7 && z <= r[3] + 1.7) return false;
      if (layer.id !== 'pebble' && x >= r[0] - 4.2 && x <= r[2] + 4.2 && z >= r[1] - 4.2 && z <= r[3] + 4.2) {
        if (rng() < 0.72) return false; // grass thins near umbral hedges (ART-L1.md)
      }
    }
    // Keep lamp wards clean
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const dx = x - l.x;
      const dz = z - l.z;
      const rad = (l.r ?? 4.5) + 0.35;
      if (dx * dx + dz * dz < rad * rad) return false;
    }
    // Keep interactable pads clean
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i];
      if (Math.hypot(x - a.wx, z - a.wz) < 2.2) return false;
    }
    // Keep gameplay wall segments clear
    for (let i = 0; i < wallSegs.length; i++) {
      const ws = wallSegs[i];
      if (ws.id === 'westEscarpment') continue;
      const pad = (ws.thick ?? 1.6) * 0.5 + 1.1;
      if (distToSegSq(x, z, ws.ax, ws.az, ws.bx, ws.bz) < pad * pad) return false;
    }

    // Act-based density shaping for L1 (ART-L1.md):
    // Act 1 (z=0..86): dense meadow & brook; Act 2 (86..206): medium/thinning; Act 3 (206..264): sparse rocky
    if (isLdSpec && layer.id !== 'pebble') {
      if (layer.act1Bias && lz > 95 && rng() < 0.78) return false;
      if (lz > 206 && rng() < 0.58) return false;
      else if (lz > 136 && rng() < 0.34) return false;
    }
    return true;
  };

  const tuftGeo = makeCrossedTuftGeometry();
  const { mat: tuftMat, uWind } = makeTuftMaterial(scene, budget.wind, opts.windUniform, budget.cutoff);

  const M = new Matrix();
  const finalM = new Matrix();
  const Q = new Quaternion();
  const QYaw = new Quaternion();
  const QTilt = new Quaternion();
  const P = new Vector3();
  const S = new Vector3();
  const UP = new Vector3(0, 1, 0);
  const N = new Vector3();

  const statsByType: Record<string, GroundcoverTypeStats> = {};
  let totalCalls = 0;
  let totalTris = 0;
  let totalInstances = 0;

  for (const layer of budget.layers) {
    const targetCap = Math.max(0, Math.round(layer.cap * densityScale));
    if (targetCap === 0) continue;

    let geo: VertexData | null = null;
    let mat: Material | null = null;
    let localMat: Matrix | null = null;
    if (layer.packNode) {
      const res = getGeometry(layer.packNode);
      if (res && res.geometry && res.material) {
        geo = res.geometry;
        mat = res.material;
        localMat = res.local || null;
      } else if (layer.id === 'pebble') {
        const fb = makePebbleFallback(scene);
        geo = fb.geometry;
        mat = fb.material;
      } else {
        geo = tuftGeo;
        mat = tuftMat;
      }
    } else {
      geo = tuftGeo;
      mat = tuftMat;
    }

    const placements: {
      x: number;
      y: number;
      z: number;
      n: [number, number, number];
      sc: number;
      yaw: number;
      surf: number;
    }[] = [];
    const maxAttempts = targetCap * 14;

    // Focus scatter inside the scenic corridor-visible valley (within 24 m of playable rect)
    const minX = Math.max(x0 + 3, playRect[0] - 24);
    const maxX = Math.min(x1 - 3, playRect[2] + 24);
    const minZ = Math.max(z0 + 3, playRect[1] - 8);
    const maxZ = Math.min(z1 - 3, playRect[3] + 10);

    for (let a = 0; a < maxAttempts && placements.length < targetCap; a++) {
      let x: number;
      let z: number;
      if (layer.edgeBias && edgeMarkers.length > 0 && rng() < 0.72) {
        const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
        const jitter = (rng() - 0.5) * 3.2;
        const push = (rng() - 0.25) * 2.2;
        x = em.x + em.nx * push - em.nz * jitter;
        z = em.z + em.nz * push + em.nx * jitter;
      } else if (layer.act1Bias && rng() < 0.65) {
        // Dense meadow & brook margins in Act 1
        x = OX + (rng() * 2 - 1) * 22;
        z = OZ + 2 + rng() * 82;
      } else if (edgeMarkers.length > 0 && rng() < 0.52) {
        const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
        const spread = -3.0 + rng() * 16.0;
        const along = (rng() - 0.5) * 8.0;
        x = em.x + em.nx * spread - em.nz * along;
        z = em.z + em.nz * spread + em.nx * along;
      } else {
        x = minX + rng() * (maxX - minX);
        z = minZ + rng() * (maxZ - minZ);
      }

      if (!isSafe(x, z, layer)) continue;
      const surf = sampleSurface(terrain, x, z);
      if (layer.mossBias && surf !== SURFACE.MOSS && rng() < 0.62) continue;
      if (layer.id === 'grass_tall' && surf === SURFACE.BANK) continue;

      const y = sampleHeight(terrain, x, z);
      const n = sampleNormal(terrain, x, z);
      const sc = layer.minScale + rng() * (layer.maxScale - layer.minScale);
      const yaw = rng() * Math.PI * 2;
      placements.push({ x, y, z, n, sc, yaw, surf });
    }

    if (!placements.length || !geo || !mat) continue;

    const mesh = new Mesh(`GC_${layer.id}`, scene);
    geo.applyToMesh(mesh, false);
    mesh.material = mat;
    if (layer.packNode && geo !== tuftGeo && mat.sideOrientation === Material.CounterClockWiseSideOrientation) {
      mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      mesh.overrideMaterialSideOrientation = Material.CounterClockWiseSideOrientation;
    }
    mesh.receiveShadows = budget.receiveShadow;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true; // equivalent to frustumCulled = false for valley-wide ThinInstances
    mesh.parent = group;

    const matsBuf = new Float32Array(placements.length * 16);
    const wantInstColor = !layer.packNode;
    const colsBuf = wantInstColor ? new Float32Array(placements.length * 4) : null;

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const sink = layer.id === 'pebble' ? 0.04 : 0.06;
      P.set(p.x, p.y - sink, p.z);
      N.set(p.n[0] * 0.35, 1, p.n[2] * 0.35).normalize();
      quatFromUnitVectorsToRef(UP, N, QTilt);
      Quaternion.RotationAxisToRef(UP, p.yaw, QYaw);
      QTilt.multiplyToRef(QYaw, Q);
      S.set(p.sc, p.sc * (0.85 + rng() * 0.3), p.sc);
      Matrix.ComposeToRef(S, Q, P, M);
      if (localMat) {
        // Babylon row-vector convention: localMat applied first, then M
        localMat.multiplyToRef(M, finalM);
        finalM.copyToArray(matsBuf, i * 16);
      } else {
        M.copyToArray(matsBuf, i * 16);
      }

      if (colsBuf) {
        const rgb = p.surf === SURFACE.MOSS
          ? hslToLinearRgb(0.28 + rng() * 0.04, 0.16, 0.68 + rng() * 0.08)
          : hslToLinearRgb(0.17 + rng() * 0.05, 0.22, 0.76 + rng() * 0.10);
        colsBuf[i * 4] = rgb[0];
        colsBuf[i * 4 + 1] = rgb[1];
        colsBuf[i * 4 + 2] = rgb[2];
        colsBuf[i * 4 + 3] = 1.0;
      }
    }

    mesh.thinInstanceSetBuffer('matrix', matsBuf, 16, true);
    if (colsBuf) mesh.thinInstanceSetBuffer('color', colsBuf, 4, true);
    mesh.thinInstanceRefreshBoundingInfo(true);

    const triPer = geo.indices
      ? geo.indices.length / 3
      : (geo.positions ? geo.positions.length / 9 : 0);
    const layerTris = Math.round(triPer * placements.length);
    statsByType[layer.id] = {
      packNode: layer.packNode || 'crossed-quad',
      instances: placements.length,
      tris: layerTris,
      calls: 1,
    };
    totalCalls += 1;
    totalTris += layerTris;
    totalInstances += placements.length;
  }

  return {
    group,
    update(dt: number) {
      if (budget.wind && !opts.windUniform) uWind.value += dt;
    },
    stats: {
      quality,
      calls: totalCalls,
      tris: totalTris,
      instances: totalInstances,
      cutoff: budget.cutoff,
      byType: statsByType,
    },
  };
}
