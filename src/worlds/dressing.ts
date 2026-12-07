// Lumen set-dressing cluster presets, ground-snapped placement helper, and material-bucketed mesh merger.
// Ported to Babylon.js 9.x + TypeScript.
// Strictly uses kit nodes from ASSET_TABLE.md (and for L1, strictly ART-L1.md's kit list:
// Tree_Oak_A/B, Tree_Oak_A/B_LOD1, Rock_A/B/C, Cottage_Small, Cottage_Long).
// Island_A/B are retired and never referenced.
//
// Safety rules (ART-L1.md + CODER-L1.md):
//   - Never placed inside walkable corridors, never inside W hazard zones, never inside lamp wards (4.5 m)
//   - Always cast: false, occlude: false so dressing NEVER casts deceptive shade onto puzzles
//   - Every prop snapped to exact heightfield via sampleHeight(x, z) with slope sink so zero props float
//   - Uses _LOD1 trees and consolidated rock nodes on mobile/low to stay well under draw-call budgets

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

import { hexToColor3 } from '../core/math.js';
import type { AssetLib } from '../engine/assets.js';
import type { QualityTier } from '../types/index.js';
import { buildOakTreeInstances, type FloraPlacement } from './flora.js';

export interface ClusterItem {
  node: string;
  lod1?: string;
  lowNode?: string;
  dx?: number;
  dz?: number;
  yaw?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  sJit?: number;
  sink?: number;
  exactYaw?: boolean;
  highOnly?: boolean;
  radius?: number;
}

export interface ClusterPreset {
  id: string;
  items: ClusterItem[];
}

export const CLUSTER_PRESETS: Record<string, ClusterPreset> = {
  // Single hero / landmark nodes for exact ART-L1.md placements
  'cottage-small': {
    id: 'cottage-small',
    items: [
      { node: 'Cottage_Small', dx: 0, dz: 0, yaw: 0, s: 1.05, sJit: 0, sink: 0.35, exactYaw: true },
      { node: 'Rock_A', dx: 3.4, dz: -2.4, s: 0.45, sJit: 0.1, sink: 0.25 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: -4.6, dz: 3.0, s: 1.12, sJit: 0.08, sink: 0.32 },
    ],
  },
  'cottage-long': {
    id: 'cottage-long',
    items: [
      { node: 'Cottage_Long', dx: 0, dz: 0, yaw: 0, s: 1.02, sJit: 0, sink: 0.38, exactYaw: true },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -4.2, dz: -2.8, s: 0.48, sJit: 0.1, sink: 0.26 },
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 4.8, dz: 3.2, s: 1.10, sJit: 0.08, sink: 0.32 },
    ],
  },
  'oak-ridge-pair': {
    // Ridge oak silhouettes (Act 1 & Act 2 crests — far from corridor, always LOD1 to save ~50k tris on High)
    id: 'oak-ridge-pair',
    items: [
      { node: 'Tree_Oak_A_LOD1', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.12, sink: 0.34 },
      { node: 'Tree_Oak_B_LOD1', lod1: 'Tree_Oak_B_LOD1', dx: 3.6, dz: 4.2, s: 1.08, sJit: 0.12, sink: 0.34 },
      { node: 'Rock_B', dx: -1.8, dz: 2.0, s: 0.52, sJit: 0.12, sink: 0.26 },
    ],
  },
  'oak-silhouette-b': {
    // Sparse Act 2 Tree_Oak_B silhouetted against rising Counter-Sun on west/east ridge crests
    id: 'oak-silhouette-b',
    items: [
      { node: 'Tree_Oak_B_LOD1', lod1: 'Tree_Oak_B_LOD1', dx: 0.0, dz: 0.0, s: 1.24, sJit: 0.10, sink: 0.36 },
      { node: 'Rock_B', dx: 2.0, dz: -1.2, s: 0.56, sJit: 0.12, sink: 0.28 },
    ],
  },
  'bloom-flank-oak': {
    // Heroic Tree_Oak_A framing First Bloom at (±11, 256)
    id: 'bloom-flank-oak',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.26, sJit: 0.04, sink: 0.28 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 1.8, dz: -1.4, s: 0.48, sJit: 0.08, sink: 0.24 },
    ],
  },
  'creek-rocks': {
    // Rock_A/B framing Meadow Brook banks and cairnEave (ART-L1.md Act 1)
    id: 'creek-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.55, sJit: 0.12, sink: 0.24 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 1.8, dz: 0.7, s: 0.42, sJit: 0.12, sink: 0.22 },
      { node: 'Rock_A', dx: -1.6, dz: -0.5, s: 0.36, sJit: 0.10, sink: 0.20 },
    ],
  },
  'spine-rocks': {
    // Rock_B/C clad along spineWall and West Escarpment (ART-L1.md Act 2)
    id: 'spine-rocks',
    items: [
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 0.0, dz: -2.2, s: 0.68, sJit: 0.12, sink: 0.32 },
      { node: 'Rock_C', lowNode: 'Rock_B', dx: 0.4, dz: 1.4, s: 0.76, sJit: 0.12, sink: 0.35 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -0.3, dz: 4.5, s: 0.58, sJit: 0.12, sink: 0.30, highOnly: true },
    ],
  },
  'wall-base-rocks': {
    // Low embedded rock plinths tucked tightly along gameplay wall slab bases (cast:false, never alters silhouette/shade)
    // Uses Rock_B (244 tris) to keep triangle count lean while embedding bare wall slabs into terrain
    id: 'wall-base-rocks',
    items: [
      { node: 'Rock_B', dx: 0.0, dz: -2.2, sx: 0.56, sy: 0.30, sz: 0.68, sJit: 0.10, sink: 0.22 },
      { node: 'Rock_B', dx: 0.1, dz: 2.2, sx: 0.52, sy: 0.28, sz: 0.64, sJit: 0.10, sink: 0.22 },
    ],
  },
  'monolith-rocks': {
    // Rock_C clusters at eastRidgeWall, leeMonolith, and Act 3 western burn notches (ART-L1.md Act 3)
    id: 'monolith-rocks',
    items: [
      { node: 'Rock_C', dx: 0.0, dz: 0.0, s: 0.92, sJit: 0.12, sink: 0.38 },
      { node: 'Rock_C', lowNode: 'Rock_B', dx: 1.8, dz: 2.2, s: 0.68, sJit: 0.12, sink: 0.34 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -1.6, dz: -1.8, s: 0.55, sJit: 0.12, sink: 0.30, highOnly: true },
    ],
  },
  'cliff-lip-rocks': {
    // Low 0.5 m bevelled rock accents tucked along steep rim turns & Bloom Knoll lip (Rock_B = 244 tris)
    id: 'cliff-lip-rocks',
    items: [
      { node: 'Rock_B', dx: 0.0, dz: -1.8, sx: 0.42, sy: 0.24, sz: 0.44, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_B', dx: 0.2, dz: 0.5, sx: 0.38, sy: 0.22, sz: 0.40, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_B', dx: -0.1, dz: 2.4, sx: 0.35, sy: 0.20, sz: 0.38, sJit: 0.08, sink: 0.18, highOnly: true },
    ],
  },
  // Reusable presets for L2-L8
  'oak-grove': {
    id: 'oak-grove',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.14, sink: 0.32 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: 4.8, dz: 2.6, s: 1.10, sJit: 0.14, sink: 0.32 },
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: -4.2, dz: 3.4, s: 0.96, sJit: 0.12, sink: 0.32 },
      { node: 'Rock_A', dx: 1.4, dz: 2.4, s: 0.55, sJit: 0.15, sink: 0.25 },
    ],
  },
  'meadow-rocks': {
    id: 'meadow-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.72, sJit: 0.15, sink: 0.30 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 2.1, dz: 0.9, s: 0.52, sJit: 0.15, sink: 0.26 },
    ],
  },
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlacedDressingItem {
  node: string;
  x: number;
  y: number;
  z: number;
  yaw?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

export interface PlaceClusterOptions {
  quality?: QualityTier;
  yaw?: number;
  scale?: number;
  allowInside?: boolean;
  isBlocked?: (x: number, z: number, radius: number) => boolean;
}

// Place a cluster preset snapped to heightfield.
// `target` can be either the game's K context (uses K.artInst + K.lib) or a callback fn(nodeName, transform, options).
export function placeCluster(
  target: any,
  presetOrName: string | ClusterPreset,
  x: number,
  z: number,
  seed = 1,
  sampleHeight: (x: number, z: number) => number = () => 0,
  opts: PlaceClusterOptions = {}
): PlacedDressingItem[] {
  const preset = typeof presetOrName === 'string' ? CLUSTER_PRESETS[presetOrName] : presetOrName;
  if (!preset || !Array.isArray(preset.items)) return [];

  const quality: QualityTier = opts.quality || (target && target.rawQuality) || (target && target.quality) || 'high';
  const isLow = quality !== 'high';
  const yawBase = opts.yaw ?? 0;
  const scaleMul = opts.scale ?? 1.0;
  const rng = mulberry32((seed | 0) * 7919 + Math.round(x * 3) * 31 + Math.round(z * 3));
  const cosY = Math.cos(yawBase);
  const sinY = Math.sin(yawBase);
  const placed: PlacedDressingItem[] = [];

  const emit = (nodeName: string, tr: Omit<PlacedDressingItem, 'node'>, o: Record<string, any>): boolean => {
    if (typeof target === 'function') {
      target(nodeName, tr, o);
    } else if (target && typeof target.artInst === 'function') {
      if (target.lib && !target.lib.has(nodeName)) return false;
      target.artInst(nodeName, tr, o);
    }
    return true;
  };

  for (const it of preset.items) {
    if (it.highOnly && isLow) continue;

    const ox = (it.dx || 0) * scaleMul;
    const oz = (it.dz || 0) * scaleMul;
    const px = x + ox * cosY + oz * sinY;
    const pz = z - ox * sinY + oz * cosY;

    if (opts.isBlocked && !opts.allowInside && opts.isBlocked(px, pz, it.radius ?? 0.8)) continue;

    // Sample minimum of footprint corners for cottages/large rocks so zero corners float on slopes
    let py = sampleHeight(px, pz);
    if (it.node.startsWith('Cottage_')) {
      const r = 2.4;
      const hMin = Math.min(
        py,
        sampleHeight(px - r, pz - r),
        sampleHeight(px + r, pz - r),
        sampleHeight(px - r, pz + r),
        sampleHeight(px + r, pz + r)
      );
      py = hMin + 0.12;
    }
    py -= (it.sink ?? 0.18);

    const jitter = it.sJit ? (1 + (rng() - 0.5) * 2 * it.sJit) : 1;
    const s = (it.s ?? 1) * scaleMul * jitter;
    const yaw = it.exactYaw
      ? yawBase + (it.yaw ?? 0)
      : yawBase + (it.yaw ?? 0) + (rng() - 0.5) * 2.4;

    let useNode = it.node;
    let lodOpts: Record<string, any> = {};
    if (isLow) {
      if (it.lod1) useNode = it.lod1;
      else if (it.lowNode) useNode = it.lowNode;
    } else if (it.lod1) {
      lodOpts = { lod1: it.lod1, lodDist: 65 };
    }

    const tr: Omit<PlacedDressingItem, 'node'> = {
      x: +px.toFixed(3),
      y: +py.toFixed(3),
      z: +pz.toFixed(3),
      yaw: +yaw.toFixed(3),
    };
    if (it.sx != null) {
      tr.sx = +(it.sx * scaleMul * jitter).toFixed(3);
      tr.sy = +((it.sy ?? it.sx) * scaleMul * jitter).toFixed(3);
      tr.sz = +((it.sz ?? it.sx) * scaleMul * jitter).toFixed(3);
    } else {
      tr.s = +s.toFixed(3);
    }

    // cast: false, occlude: false ALWAYS for set dressing (ART-L1.md)
    const ok = emit(useNode, tr, { ...lodOpts, cast: false, occlude: false });
    if (ok) placed.push({ node: useNode, ...tr });
  }

  return placed;
}

// Warm painterly dawn-meadow palette for merged Low/Mobile cottages (fixes GLB metallic=1 dark/purple bug)
export const COTTAGE_PALETTE: Readonly<Record<string, [number, number, number]>> = {
  MI_Plaster:       [0.88, 0.82, 0.72], // warm sunlit cream plaster
  MI_WoodTrim:      [0.58, 0.42, 0.29], // warm honey-oak timber
  MI_WoodTrim_Wear: [0.52, 0.38, 0.27], // weathered oak beams
  MI_RoundTiles:    [0.64, 0.38, 0.31], // warm terracotta-clay roof tiles
  MI_RockTrim:      [0.72, 0.69, 0.63], // sunlit limestone plinth
  MI_Brick:         [0.68, 0.40, 0.33], // warm hearth brick
  MI_WindowGlass:   [0.96, 0.85, 0.58], // warm dawn-lit window pane
  MI_Vine:          [0.42, 0.60, 0.32], // meadow ivy
};

interface MergeBucketItem {
  pos: ArrayLike<number>;
  nor: ArrayLike<number> | null;
  uv: ArrayLike<number> | null;
  col: ArrayLike<number> | null;
  idx: ArrayLike<number> | null;
  mat4: Matrix;
  tint: [number, number, number] | null;
}

interface MergeBucket {
  name: string;
  mat: Material;
  wantUv: boolean;
  wantColor: boolean;
  items: MergeBucketItem[];
}

function mergeBucketsToGeo(items: MergeBucketItem[], wantUv: boolean, wantColor: boolean): VertexData {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const it of items) {
    const n = it.pos.length / 3;
    totalVerts += n;
    totalIdx += it.idx ? it.idx.length : n;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = wantUv ? new Float32Array(totalVerts * 2) : null;
  // Babylon.js always requires 4-float RGBA vertex colors
  const colors = wantColor ? new Float32Array(totalVerts * 4) : null;
  const indices = new Uint32Array(totalIdx);

  const vTmp = new Vector3();
  const nTmp = new Vector3();
  const invMat = new Matrix();
  const normMat = new Matrix();
  let vOff = 0;
  let iOff = 0;

  for (const it of items) {
    const { pos, nor, uv, col, idx, mat4, tint } = it;
    const n = pos.length / 3;
    const det = mat4.determinant();
    const flipWinding = det < 0;
    mat4.invertToRef(invMat);
    invMat.transposeToRef(normMat);

    const colStride = col ? (col.length === n * 4 ? 4 : 3) : 0;

    for (let k = 0; k < n; k++) {
      vTmp.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
      Vector3.TransformCoordinatesToRef(vTmp, mat4, vTmp);
      const o3 = (vOff + k) * 3;
      positions[o3] = vTmp.x;
      positions[o3 + 1] = vTmp.y;
      positions[o3 + 2] = vTmp.z;

      if (nor) {
        nTmp.set(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
        Vector3.TransformNormalToRef(nTmp, normMat, nTmp);
        if (nTmp.lengthSquared() > 1e-10) nTmp.normalize();
        else nTmp.set(0, 1, 0);
        if (flipWinding) nTmp.scaleInPlace(-1);
      } else {
        nTmp.set(0, 1, 0);
      }
      normals[o3] = nTmp.x;
      normals[o3 + 1] = nTmp.y;
      normals[o3 + 2] = nTmp.z;

      if (uvs) {
        const o2 = (vOff + k) * 2;
        if (uv) {
          uvs[o2] = uv[k * 2];
          uvs[o2 + 1] = uv[k * 2 + 1];
        } else {
          uvs[o2] = 0;
          uvs[o2 + 1] = 0;
        }
      }
      if (colors) {
        const o4 = (vOff + k) * 4;
        if (tint) {
          colors[o4] = tint[0];
          colors[o4 + 1] = tint[1];
          colors[o4 + 2] = tint[2];
          colors[o4 + 3] = 1.0;
        } else if (col && colStride > 0) {
          colors[o4] = col[k * colStride];
          colors[o4 + 1] = col[k * colStride + 1];
          colors[o4 + 2] = col[k * colStride + 2];
          colors[o4 + 3] = colStride === 4 ? col[k * colStride + 3] : 1.0;
        } else {
          colors[o4] = 1.0;
          colors[o4 + 1] = 1.0;
          colors[o4 + 2] = 1.0;
          colors[o4 + 3] = 1.0;
        }
      }
    }

    if (idx) {
      if (flipWinding) {
        for (let k = 0; k < idx.length; k += 3) {
          indices[iOff + k] = idx[k] + vOff;
          indices[iOff + k + 1] = idx[k + 2] + vOff;
          indices[iOff + k + 2] = idx[k + 1] + vOff;
        }
      } else {
        for (let k = 0; k < idx.length; k++) {
          indices[iOff + k] = idx[k] + vOff;
        }
      }
      iOff += idx.length;
    } else {
      if (flipWinding) {
        for (let k = 0; k < n; k += 3) {
          indices[iOff + k] = vOff + k;
          indices[iOff + k + 1] = vOff + k + 2;
          indices[iOff + k + 2] = vOff + k + 1;
        }
      } else {
        for (let k = 0; k < n; k++) {
          indices[iOff + k] = vOff + k;
        }
      }
      iOff += n;
    }
    vOff += n;
  }

  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  if (uvs) vd.uvs = uvs;
  if (colors) vd.colors = colors;
  vd.indices = indices;
  return vd;
}

export interface MergedDressingResult {
  group: TransformNode;
  stats: {
    calls: number;
    tris: number;
    meshes: number;
  };
}

// Merge placed static kit dressing by shared material into minimal draw calls:
//   - All Rock_A/B/C share 1 material -> 1 draw call
//   - All Tree_Oak_A/B(_LOD1) share 2 materials (bark + leaves) -> 2 draw calls
//   - Cottage_Small + Cottage_Long -> 1 vertex-colored warm mesh on Low/Mobile (fixes metallic=1 dark/purple look,
//     cutting 14 calls -> 1 call), or shared-material merged meshes with metallic=0 on High (14 -> 8 calls).
// All meshes strictly never cast shadows (no misleading puzzle shadows).
export interface ShadeCasterEntry {
  x: number;
  z: number;
  r: number;
  h: number;
  kind?: string;
}

export function buildMergedDressing(
  scene: Scene,
  lib: AssetLib | any,
  placedList: PlacedDressingItem[],
  opts: {
    quality?: QualityTier;
    addShadowCaster?: (m: AbstractMesh, inc?: boolean) => void;
    shadeCasters?: ShadeCasterEntry[];
  } = {}
): MergedDressingResult {
  const quality: QualityTier = opts.quality || 'high';
  const isLowOrMob = quality !== 'high';
  const sc = scene || lib?.scene;
  const group = new TransformNode(`DressingMerged_${quality}`, sc);

  if (!lib || typeof lib._parts !== 'function' || !placedList?.length) {
    return { group, stats: { calls: 0, tris: 0, meshes: 0 } };
  }

  const buckets = new Map<string | number, MergeBucket>();
  const fixedMatCache = new Map<number, Material>();

  const getCottageFixedMat = (srcMat: Material): Material => {
    const key = srcMat.uniqueId;
    const existing = fixedMatCache.get(key);
    if (existing) return existing;
    const cloned = srcMat.clone(`${srcMat.name}_cottageFix`) || srcMat;
    const pbr = cloned as PBRMaterial;
    // Fix GLB metallic=1 on MI_Plaster / MI_RockTrim which caused black/purple cottages with no envMap
    if ('metallic' in pbr) {
      pbr.metallic = 0.0;
      pbr.roughness = Math.max(0.78, pbr.roughness ?? 0.9);
      pbr.metallicF0Factor = 0.25;
      if (srcMat.name === 'MI_Plaster' || srcMat.name === 'MI_RockTrim') {
        pbr.albedoColor = hexToColor3(0xfff6ea);
      } else if (srcMat.name === 'MI_RoundTiles') {
        pbr.albedoColor = hexToColor3(0xe8c4b4);
      } else if (srcMat.name === 'MI_WoodTrim' || srcMat.name === 'MI_WoodTrim_Wear') {
        pbr.albedoColor = hexToColor3(0xecd4bc);
      }
    }
    fixedMatCache.set(key, cloned);
    return cloned;
  };

  let cottageFlatMat: PBRMaterial | null = null;
  const oakPlacements: FloraPlacement[] = [];
  const sVec = new Vector3();
  const qTmp = new Quaternion();
  const pVec = new Vector3();
  const instMat = new Matrix();

  for (const pl of placedList) {
    // Route all Tree_Oak_* nodes to glitch-free sculpted 3D SotC oaks (zero alpha-card flicker or torn LOD1 trunks)
    if (pl.node.startsWith('Tree_Oak')) {
      const scVal = (pl.s ?? 1) * 1.12;
      oakPlacements.push({
        x: pl.x,
        y: pl.y - 0.15,
        z: pl.z,
        yaw: pl.yaw || 0,
        sx: (pl.sx != null ? pl.sx : pl.s ?? 1) * 1.12,
        sy: (pl.sy != null ? pl.sy : pl.sx != null ? pl.sx : pl.s ?? 1) * 1.12,
        sz: (pl.sz != null ? pl.sz : pl.sx != null ? pl.sx : pl.s ?? 1) * 1.12,
        s: scVal,
      });
      if (opts.shadeCasters) {
        opts.shadeCasters.push({ x: pl.x, z: pl.z, r: 2.1 * scVal, h: 6.2 * scVal, kind: 'tree' });
      }
      continue;
    }
    if (!lib.has(pl.node)) continue;
    const parts = lib._parts(pl.node);
    if (!parts || !parts.length) continue;

    const scVal = pl.s ?? 1;
    if (opts.shadeCasters) {
      if (pl.node.startsWith('Cottage_')) {
        opts.shadeCasters.push({ x: pl.x, z: pl.z, r: 3.4 * scVal, h: 4.8 * scVal, kind: 'cottage' });
      } else if (pl.node.startsWith('Rock_')) {
        const rs = pl.sx != null ? Math.max(pl.sx, pl.sz ?? pl.sx) : scVal;
        const rh = pl.sy != null ? pl.sy : scVal;
        opts.shadeCasters.push({ x: pl.x, z: pl.z, r: 1.05 * rs, h: 1.25 * rh, kind: 'rock' });
      }
    }
    sVec.set(
      pl.sx != null ? pl.sx : scVal,
      pl.sx != null ? (pl.sy ?? pl.sx) : scVal,
      pl.sx != null ? (pl.sz ?? pl.sx) : scVal
    );
    Quaternion.RotationYawPitchRollToRef(pl.yaw || 0, 0, 0, qTmp);
    pVec.set(pl.x, pl.y, pl.z);
    Matrix.ComposeToRef(sVec, qTmp, pVec, instMat);

    const isCottage = pl.node.startsWith('Cottage_');

    for (const part of parts) {
      const g: VertexData = part.geo;
      const pos = g.positions;
      if (!pos || !pos.length) continue;
      // Babylon row-vector convention: apply part.local FIRST, then instMat
      const worldMat = part.local ? part.local.multiply(instMat) : instMat.clone();

      if (isCottage && isLowOrMob) {
        if (!cottageFlatMat) {
          cottageFlatMat = new PBRMaterial('Dressing_CottagesMat', sc);
          cottageFlatMat.albedoColor = Color3.White();
          cottageFlatMat.roughness = 0.90;
          cottageFlatMat.metallic = 0.0;
          cottageFlatMat.metallicF0Factor = 0.25;
          cottageFlatMat.backFaceCulling = false;
          cottageFlatMat.twoSidedLighting = true;
        }
        const bKey = '__cottage_merged__';
        let b = buckets.get(bKey);
        if (!b) {
          b = { name: 'Dressing_Cottages', mat: cottageFlatMat, wantUv: false, wantColor: true, items: [] };
          buckets.set(bKey, b);
        }
        // Palette values are authored as sRGB; vertex colors in PBR are linear, so convert (fixes washed-out peach roofs/walls)
        const pal = COTTAGE_PALETTE[part.mat?.name] || [0.78, 0.72, 0.64];
        const tint: [number, number, number] = [
          Math.pow(pal[0], 2.2),
          Math.pow(pal[1], 2.2),
          Math.pow(pal[2], 2.2),
        ];
        b.items.push({
          pos,
          nor: g.normals || null,
          uv: null,
          col: null,
          idx: g.indices || null,
          mat4: worldMat,
          tint,
        });
      } else {
        const useMat: Material = isCottage ? getCottageFixedMat(part.mat) : part.mat;
        const bKey = useMat.uniqueId;
        let b = buckets.get(bKey);
        if (!b) {
          const matLabel = (useMat.name || pl.node).replace(/[^a-zA-Z0-9_]/g, '');
          b = {
            name: `Dressing_${matLabel}`,
            mat: useMat,
            wantUv: !!g.uvs,
            wantColor: !!g.colors,
            items: [],
          };
          buckets.set(bKey, b);
        }
        if (g.uvs) b.wantUv = true;
        if (g.colors) b.wantColor = true;
        b.items.push({
          pos,
          nor: g.normals || null,
          uv: g.uvs || null,
          col: g.colors || null,
          idx: g.indices || null,
          mat4: worldMat,
          tint: null,
        });
      }
    }
  }

  let totalCalls = 0;
  let totalTris = 0;
  if (oakPlacements.length) {
    const oaks = buildOakTreeInstances(sc, oakPlacements, {
      quality,
      parent: group,
      addShadowCaster: opts.addShadowCaster,
    });
    totalCalls += oaks.calls;
    totalTris += oaks.tris;
  }
  for (const b of buckets.values()) {
    if (!b.items.length) continue;
    const vd = mergeBucketsToGeo(b.items, b.wantUv, b.wantColor);
    const mesh = new Mesh(b.name, sc);
    vd.applyToMesh(mesh, false);
    mesh.material = b.mat;
    // GLB geometry is right-handed CCW; preserve outward-facing winding on merged dressing meshes
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.overrideMaterialSideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.parent = group;
    if (opts.addShadowCaster) opts.addShadowCaster(mesh, false);
    totalCalls += 1;
    totalTris += vd.indices
      ? Math.round(vd.indices.length / 3)
      : Math.round((vd.positions?.length || 0) / 9);
  }

  return {
    group,
    stats: {
      calls: totalCalls,
      tris: totalTris,
      meshes: totalCalls,
    },
  };
}
