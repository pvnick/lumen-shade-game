// Lumen — procedural low-poly props that replace engine primitives (Babylon.js 9.x + TypeScript).
// Dreamy pastel, soft-chunky, flat-ish shading through vertex color; no textures beyond the kit's own stone/wood maps.
//
//   gateGeo(K, 'farm'|'sluice', [w,h,d])  timber five-bar gate / plank sluice shutter, fitted INSIDE the mover's box
//   cloudGeo(K, { sy, quality })            unit-radius cumulus built on the engine's own puff layout (shadow ~ gameplay shade)
//   latchGeos(K)                            { post, handle } for the Pasture Latch (same pivots as the old cylinder/box)
//   makeWallHook(K, w, quality)             the movers.js mazeWalls hook: dry-stone fences, hewn-block shade walls, logs, slabs.
//                                           Every piece stays inside the collider box; returns null to keep the plain box.
//   upgradeL1Props(K, w, quality)           one-shot swap of gate/cloud/latch visuals once attachV7 has built them.
//   waterEdgeStones / makeWallExtras / buildWater / softenEvilTint / pack geometry builders.
//
// All geometry carries position/normal/uv/color (4-float RGBA!) so K.mergeGeos and the walls' shared material keep working.

import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Material } from '@babylonjs/core/Materials/material';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { MaterialDefines } from '@babylonjs/core/Materials/materialDefines';

import { clamp, hexToColor3, hexToLinearColor3, srgbToLinearChannel } from '../core/math.js';
import {
  boxGeo as defaultBoxGeo,
  mergeGeos as defaultMergeGeos,
  coneVD,
  icoVD,
  scaleVD,
  translateVD,
  rotateXVD,
  rotateYVD,
  rotateZVD,
} from '../engine/geometry.js';
import type { EngineKit, QualityTier, Vec3Tuple, WorldInstance } from '../types/index.js';

type RGB = [number, number, number];

// Tiny deterministic RNG per prop so models are stable across loads
function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// sRGB hex -> linear rgb triple (Babylon PBR vertex colors are linear)
function lin(hex: number, mul = 1): RGB {
  const c = hexToLinearColor3(hex);
  return [c.r * mul, c.g * mul, c.b * mul];
}

function parseColorToLinear(val: string | number | undefined, fallbackHex: number): RGB {
  if (typeof val === 'number') return lin(val);
  if (typeof val === 'string' && val.length > 0) {
    const c = Color3.FromHexString(val.startsWith('#') ? val : '#' + val);
    return [srgbToLinearChannel(c.r), srgbToLinearChannel(c.g), srgbToLinearChannel(c.b)];
  }
  return lin(fallbackHex);
}

// Always 4-component RGBA vertex colors for Babylon.js
function paint(g: VertexData, rgb: RGB): VertexData {
  const n = (g.positions?.length || 0) / 3;
  const a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    a[i * 4] = rgb[0];
    a[i * 4 + 1] = rgb[1];
    a[i * 4 + 2] = rgb[2];
    a[i * 4 + 3] = 1.0;
  }
  g.colors = a;
  return g;
}

function ensureUv(g: VertexData): VertexData {
  if (!g.uvs) {
    g.uvs = new Float32Array(((g.positions?.length || 0) / 3) * 2);
  }
  return g;
}

function setUserData(g: VertexData, data: Record<string, any>): VertexData {
  const anyG = g as any;
  anyG.userData = { ...(anyG.userData || {}), ...data };
  return g;
}

function tris(g: VertexData): number {
  return (g.indices ? g.indices.length : (g.positions ? g.positions.length / 3 : 0)) / 3;
}

interface BoxOpts {
  uvS?: number;
  uvSt?: [number, number];
  uvOff?: [number, number];
  rx?: number;
  ry?: number;
  rz?: number;
}

function box(
  K: Partial<EngineKit>,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rgb: RGB,
  o: BoxOpts = {}
): VertexData {
  const mkBox = (K && K.boxGeo) || defaultBoxGeo;
  const g = mkBox(w, h, d, o.uvS ?? 2.5);
  if (o.uvSt || o.uvOff) {
    const uv = g.uvs instanceof Float32Array ? g.uvs : new Float32Array(g.uvs || []);
    const count = uv.length / 2;
    if (o.uvSt) {
      for (let i = 0; i < count; i++) {
        uv[i * 2] *= o.uvSt[0];
        uv[i * 2 + 1] *= o.uvSt[1];
      }
    }
    if (o.uvOff) {
      for (let i = 0; i < count; i++) {
        uv[i * 2] += o.uvOff[0];
        uv[i * 2 + 1] += o.uvOff[1];
      }
    }
    g.uvs = uv;
  }
  if (o.rz) rotateZVD(g, o.rz);
  if (o.rx) rotateXVD(g, o.rx);
  if (o.ry) rotateYVD(g, o.ry);
  translateVD(g, x, y, z);
  return paint(g, rgb);
}

// Horizontal subdivided XZ plane at y = 0, normal (0, 1, 0), CCW Y-up winding for right-handed Babylon.
function planeGridVD(w: number, d: number, nx: number, nz: number): VertexData {
  const cols = nx + 1;
  const rows = nz + 1;
  const nv = cols * rows;
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const idx = new Uint32Array(nx * nz * 6);

  let vi = 0;
  for (let iz = 0; iz <= nz; iz++) {
    const fz = iz / nz;
    const z = (fz - 0.5) * d;
    for (let ix = 0; ix <= nx; ix++) {
      const fx = ix / nx;
      const x = (fx - 0.5) * w;
      pos[vi * 3] = x;
      pos[vi * 3 + 1] = 0;
      pos[vi * 3 + 2] = z;
      nor[vi * 3] = 0;
      nor[vi * 3 + 1] = 1;
      nor[vi * 3 + 2] = 0;
      uv[vi * 2] = fx;
      uv[vi * 2 + 1] = 1 - fz;
      vi++;
    }
  }

  let ii = 0;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * cols + ix;
      const b = (iz + 1) * cols + ix;
      const c = (iz + 1) * cols + ix + 1;
      const dd = iz * cols + ix + 1;
      idx[ii++] = a;
      idx[ii++] = b;
      idx[ii++] = c;
      idx[ii++] = a;
      idx[ii++] = c;
      idx[ii++] = dd;
    }
  }

  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nor;
  vd.uvs = uv;
  vd.indices = idx;
  return vd;
}

// ---------------------------------------------------------------- gates
export function gateGeo(K: Partial<EngineKit>, kind: 'farm' | 'sluice' | string, size: Vec3Tuple): VertexData {
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const [W, H, D] = size;
  const parts: VertexData[] = [];
  const r = rng(hashStr(kind));
  const y0 = -H / 2;

  if (kind === 'sluice') {
    // Plank shutter: vertical boards, two iron bands, a head beam and a weed line at the foot
    const board = 0xb59a8c;
    const n = 9;
    const bw = (W - 0.06) / n;
    const bd = Math.min(0.2, D * 0.3);
    for (let i = 0; i < n; i++) {
      const v = 0.86 + r() * 0.22;
      const hj = r() * 0.06;
      parts.push(
        box(K, bw - 0.035, H - 0.32 - hj, bd, -W / 2 + 0.03 + bw * (i + 0.5), y0 + (H - 0.32 - hj) / 2, 0,
          lin(board, v), { uvS: 1.2, uvOff: [r(), r()] })
      );
    }
    const iron = lin(0x4a4256);
    for (const yy of [0.28, 0.66]) {
      parts.push(box(K, W - 0.02, 0.13, bd + 0.06, 0, y0 + H * yy, 0, iron));
    }
    parts.push(box(K, W, 0.26, Math.min(D, bd + 0.16), 0, H / 2 - 0.13, 0, lin(0x8f7a74))); // head beam
    for (const sx of [-1, 1]) {
      parts.push(box(K, 0.16, 0.3, D, sx * (W / 2 - 0.08), H / 2 - 0.3, 0, iron)); // beam shoes (full slot depth)
    }
    for (const sx of [-1, 1]) {
      parts.push(box(K, 0.18, 0.16, D, sx * (W / 2 - 0.09), y0 + 0.08, 0, iron)); // sill shoes
    }
    parts.push(box(K, W - 0.04, 0.34, bd + 0.02, 0, y0 + 0.2, 0, lin(0x6f9a7a))); // weed/algae line
    for (let i = 0; i < 6; i++) {
      parts.push(box(K, 0.06, 0.06, bd + 0.08, -W / 2 + 0.4 + (i * (W - 0.8)) / 5, y0 + H * 0.28, 0, lin(0x6a6276))); // rivets
    }
  } else {
    // Five-bar field gate: hanging + shutting stiles, five rails, diagonal brace, mid strut, iron hinge straps, latch
    const wood = 0xb08a66;
    const dark = 0x8f6c50;
    const iron = lin(0x3f3848);
    const st = 0.2;
    const sd = Math.min(D, 0.2);
    parts.push(box(K, st, H, sd, -W / 2 + st / 2, 0, 0, lin(dark, 0.95)));
    parts.push(box(K, st * 0.85, H - 0.18, sd * 0.9, W / 2 - st * 0.42, -0.09, 0, lin(dark, 1.05)));
    const railW = W - st * 1.8;
    const rx = -W / 2 + st + railW / 2 - 0.02;
    const ys = [0.2, 0.42, 0.62, 0.8, 0.95];
    ys.forEach((f, i) => {
      const top = i === ys.length - 1;
      const rh = top ? 0.17 : 0.12;
      parts.push(
        box(K, railW, rh, top ? 0.13 : 0.085, rx, y0 + (H - 0.1) * f, 0,
          lin(wood, 0.9 + r() * 0.2), { uvS: 1.5, uvOff: [r(), r()] })
      );
    });
    const bx0 = -W / 2 + st;
    const by0 = y0 + (H - 0.1) * 0.2;
    const bx1 = W / 2 - st;
    const by1 = y0 + (H - 0.1) * 0.95;
    const bl = Math.hypot(bx1 - bx0, by1 - by0);
    const ang = Math.atan2(by1 - by0, bx1 - bx0);
    parts.push(box(K, bl, 0.11, 0.07, (bx0 + bx1) / 2, (by0 + by1) / 2, 0.075, lin(wood, 0.85), { rz: ang, uvS: 1.5 }));
    parts.push(box(K, 0.1, (H - 0.1) * 0.75, 0.07, -0.25, y0 + (H - 0.1) * 0.575, -0.075, lin(wood, 0.92)));
    for (const f of [0.42, 0.95]) {
      parts.push(box(K, 0.9, 0.06, 0.1, -W / 2 + 0.55, y0 + (H - 0.1) * f, 0, iron));
    }
    parts.push(box(K, 0.08, 0.22, 0.16, W / 2 - 0.25, y0 + (H - 0.1) * 0.8, 0, lin(0xd7a94e))); // brass latch (readable)
    for (const sx of [-1, 1]) {
      parts.push(box(K, 0.3, 0.14, D, sx * (W / 2 - 0.15), y0 + 0.07, 0, lin(0xa49cb2))); // stone sill blocks (full slot depth)
    }
  }

  const g = merge(parts);
  return setUserData(g, { tris: tris(g) });
}

// ---------------------------------------------------------------- clouds
// Built on movers.js buildCloudPuffs' layout so the visible shadow matches the gameplay shade puffs.
export function cloudGeo(
  K: Partial<EngineKit>,
  o: { sy?: number; puffs?: number; quality?: QualityTier | string } = {}
): VertexData {
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const sy = o.sy ?? 0.35;
  const puffs = Math.max(1, o.puffs ?? 5);
  const hi = o.quality !== 'low'; // mobile uses the 480-tri body: clouds pass overhead, 180 reads faceted
  const defs = [{ ox: 0, oy: 0, oz: 0, pr: 0.72 }];
  const ring = puffs - 1;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 + 0.35;
    const dist = 0.46 + 0.08 * (i % 2);
    const pr = 0.48 + 0.1 * ((i + 1) % 2);
    defs.push({ ox: Math.cos(a) * dist, oy: (i % 2 ? 0.1 : -0.06) * sy, oz: Math.sin(a) * dist, pr });
  }
  // Cumulus crown: small puffs riding the top of the big ones (inside the footprint -> no shadow change)
  const crown: [number, number, number, number][] = [
    [0.18, 0.5, 0.1, 0.36],
    [-0.28, 0.42, -0.12, 0.3],
    [0.05, 0.4, -0.34, 0.28],
    [-0.1, 0.44, 0.32, 0.27],
  ];
  const top = lin(0xffffff);
  const belly = lin(0xd2cbe8);
  const rim = lin(0xfff1e4);
  const yS = sy * 1.4;
  const floor = -0.16; // flat-ish base, like a fair-weather cumulus
  const parts: VertexData[] = [];

  const add = (cx: number, cy: number, cz: number, pr: number, det: number) => {
    const g = icoVD(pr, det); // det=0 -> 20 tris, det=1 -> 80 tris
    scaleVD(g, 1, yS, 1);
    const P = g.positions instanceof Float32Array ? g.positions : new Float32Array(g.positions!);
    const count = P.length / 3;
    const N = new Float32Array(count * 3);
    const C = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      // Smooth ellipsoid normals even at detail 0 (soft, not faceted)
      const x = P[i * 3];
      const y = P[i * 3 + 1];
      const z = P[i * 3 + 2];
      const nx = x;
      const ny = y / (yS * yS);
      const nz = z;
      const l = Math.hypot(nx, ny, nz) || 1;
      N[i * 3] = nx / l;
      N[i * 3 + 1] = ny / l;
      N[i * 3 + 2] = nz / l;
      P[i * 3] = x + cx;
      P[i * 3 + 1] = y + cy;
      P[i * 3 + 2] = z + cz;
    }
    for (let i = 0; i < count; i++) {
      let y = P[i * 3 + 1];
      if (y < floor) {
        P[i * 3 + 1] = floor + (y - floor) * 0.18;
        const nx = N[i * 3] * 0.3;
        const ny = -1;
        const nz = N[i * 3 + 2] * 0.3;
        const nl = Math.hypot(nx, ny, nz) || 1;
        N[i * 3] = nx / nl;
        N[i * 3 + 1] = ny / nl;
        N[i * 3 + 2] = nz / nl;
        y = P[i * 3 + 1];
      }
      const t = clamp((y - floor) / (0.55 * yS + 0.2), 0, 1);
      const e = clamp(1 - Math.abs(N[i * 3 + 1]), 0, 1) * 0.35;
      const tp = Math.pow(t, 0.7);
      for (let k = 0; k < 3; k++) {
        C[i * 4 + k] = belly[k] + (top[k] - belly[k]) * tp + (rim[k] - top[k]) * e * t;
      }
      C[i * 4 + 3] = 1.0;
    }
    g.positions = P;
    g.normals = N;
    g.colors = C;
    ensureUv(g);
    parts.push(g);
  };

  // High/mobile: 5 x 80 + 4 x 20 = 480 tris (<= 600); low (LOD1): 5 x 20 + 4 x 20 = 180 (<= 200)
  for (const d of defs) add(d.ox, d.oy, d.oz, d.pr, hi ? 1 : 0);
  for (const c of crown) add(c[0], c[1] * yS, c[2], c[3], 0);
  const g = merge(parts);
  return setUserData(g, { tris: tris(g) });
}

// ---------------------------------------------------------------- Pasture Latch
export function latchGeos(K: Partial<EngineKit>): { post: VertexData; handle: VertexData } {
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const post: VertexData[] = [];
  const handle: VertexData[] = [];

  post.push(box(K, 0.2, 1.12, 0.2, 0, 0, 0, lin(0xffffff, 1.0), { uvS: 0.8 }));
  const cap = coneVD(0.2, 0.16, 4);
  rotateYVD(cap, Math.PI / 4);
  translateVD(cap, 0, 0.64, 0);
  ensureUv(cap);
  paint(cap, lin(0xffffff, 1.15));
  post.push(cap);
  post.push(box(K, 0.26, 0.09, 0.26, 0, 0.36, 0, lin(0x8a7c96, 1.2))); // iron collar the lever pivots in
  post.push(box(K, 0.3, 0.12, 0.3, 0, -0.52, 0, lin(0xffffff, 0.8))); // foot

  handle.push(box(K, 0.07, 0.62, 0.07, 0, -0.04, 0, [1, 1, 1]));
  const knob = icoVD(0.075, 1);
  translateVD(knob, 0, 0.3, 0);
  ensureUv(knob);
  paint(knob, [1.15, 1.1, 1.0]);
  handle.push(knob);
  handle.push(box(K, 0.12, 0.06, 0.12, 0, -0.33, 0, [0.7, 0.62, 0.55]));

  return { post: merge(post), handle: merge(handle) };
}

// ---------------------------------------------------------------- walls hook (movers.js mazeWalls)
// args: { spec, segIndex, w (thickness, local x), h (segH, local y, centred), d (length, local z), y0, cx, cz, yaw } (world)
interface WallStyleSpec {
  style: 'paling' | 'blocks' | 'log' | 'slab';
  len?: [number, number];
  lenLow?: [number, number];
  ch?: [number, number];
  chLow?: [number, number];
  gap?: number;
  inset?: number;
  uvS?: number;
  lift?: number;
}

function stoneCourses(
  K: Partial<EngineKit>,
  W: number,
  H: number,
  D: number,
  q: string,
  o: WallStyleSpec,
  seed: number,
  base: RGB
): VertexData[] {
  const r = rng(seed);
  const parts: VertexData[] = [];
  const low = q === 'low';
  const len = (low ? o.lenLow : o.len)!;
  const ch = (low ? o.chLow : o.ch)!;
  const gap = o.gap ?? 0.06;
  const inset = o.inset ?? 0.03;
  const mul = (m: number, wv = 0): RGB => [base[0] * m * (1 + wv), base[1] * m, base[2] * m * (1 - wv * 0.5)];

  // Dark core inset cleanly behind stone faces so mortar joints read crisply with zero z-fighting
  const coreW = Math.max(0.08, W - 0.22);
  const coreH = Math.max(0.08, H - 0.14);
  const coreD = Math.max(0.08, D - 0.18);
  parts.push(box(K, coreW, coreH, coreD, 0, -0.04, 0, mul(0.38)));
  let y = -H / 2;
  const topY = H / 2;
  let row = 0;
  while (y < topY - 0.02) {
    let hRow = ch[0] + r() * (ch[1] - ch[0]);
    if (topY - (y + hRow) < ch[0] * 0.6) hRow = topY - y; // last course fills to the exact collider top
    let z = -D / 2 + (row % 2 ? -len[0] * 0.5 * r() : 0);
    while (z < D / 2 - 0.01) {
      const l = len[0] + r() * (len[1] - len[0]);
      const z0 = Math.max(z, -D / 2);
      let z1 = Math.min(z + l, D / 2);
      if (D / 2 - z1 < len[0] * 0.4) z1 = D / 2;
      const sl = z1 - z0 - gap;
      if (sl > 0.08) {
        const tIn = r() * inset;
        const sh = hRow - gap - (y + hRow >= topY - 1e-4 ? r() * 0.05 : 0);
        const v = 0.72 + r() * 0.56;
        const warm = (r() - 0.5) * 0.12;
        parts.push(
          box(K, W - 2 * tIn, sh, sl, (r() - 0.5) * tIn, y + gap / 2 + sh / 2, (z0 + z1) / 2,
            mul(v, warm), { uvOff: [r() * 3, r() * 3], uvS: o.uvS ?? 2.0 })
        );
      }
      z = z1;
    }
    y += hRow;
    row++;
  }
  return parts;
}

// Fence_Meadow (ORBIT-L1): 2.4 m close-boarded paling on a low stone footing, posts every ~2.1 m.
//   per 2.1 m section: high ~170 tris (<= 400), low ~96 (<= 150). Fills the collider box to its exact top.
function palingFence(
  K: Partial<EngineKit>,
  W: number,
  H: number,
  D: number,
  q: string,
  a: { y0?: number; ground?: (zl: number) => number; fullEnds?: boolean },
  seed: number
): VertexData[] {
  const r = rng(seed);
  const parts: VertexData[] = [];
  const low = q === 'low' || q === 'mobile';
  const nSec = Math.max(1, Math.round(D / 2.1));
  const sec = D / nSec;
  const nPal = low ? 5 : 9;
  const wood = lin(0xc7a88a);
  const post = lin(0x9c7c62);
  const rail = lin(0xb08f72);
  const stone = lin(0xb9b1c4);
  const topY = H / 2;
  const botY = -H / 2;
  const gLocal = (zl: number) => (a.ground ? a.ground(zl) - ((a.y0 ?? 0) + H / 2) : botY + 0.5);

  for (let i = 0; i < nSec; i++) {
    const z0 = -D / 2 + i * sec;
    const zc = z0 + sec / 2;
    const g = Math.min(gLocal(zc), gLocal(z0 + 0.1), gLocal(z0 + sec - 0.1));
    const footTop = clamp(g + 0.5, botY + 0.3, topY - 1.0);
    const fh = footTop - botY;
    const sv = 0.85 + r() * 0.3;
    parts.push(
      box(K, W, fh, sec - (a.fullEnds ? 0 : 0.04), 0, botY + fh / 2, zc,
        [stone[0] * sv, stone[1] * sv, stone[2] * sv], { uvOff: [r() * 3, r() * 3], uvS: 1.4 })
    );
    if (!low) {
      const sv2 = 0.8 + r() * 0.3;
      parts.push(
        box(K, W + 0.04, 0.14, sec * 0.55, 0, footTop + 0.02, zc + (r() - 0.5) * sec * 0.3,
          [stone[0] * sv2, stone[1] * sv2, stone[2] * sv2], { uvS: 1.2 })
      );
    }
    // Post at the section start (last section also closes)
    const ph = topY - footTop;
    const postZs = i === nSec - 1 ? [z0 + 0.09, z0 + sec - 0.09] : [z0 + 0.09];
    for (const pz of postZs) {
      parts.push(box(K, 0.2, ph, 0.18, 0, footTop + ph / 2, pz, post, { uvSt: [0.08, 0.05] }));
    }
    for (const ry of low ? [0.55] : [0.25, 0.8]) {
      parts.push(box(K, 0.08, 0.12, sec - 0.12, -W / 2 + 0.06, footTop + ph * ry, zc, rail, { uvSt: [0.05, 0.3] }));
    }
    const pw = (sec - 0.24) / nPal;
    for (let k = 0; k < nPal; k++) {
      const v = 0.82 + r() * 0.3;
      const hj = r() * 0.07;
      const phk = ph - hj;
      parts.push(
        box(K, 0.07, phk, pw - 0.035, 0.03, footTop + phk / 2, z0 + 0.15 + pw * (k + 0.5),
          [wood[0] * v, wood[1] * v, wood[2] * v], { uvSt: [0.06, 0.05], uvOff: [r(), r()] })
      );
    }
  }
  return parts;
}

function logParts(
  K: Partial<EngineKit>,
  W: number,
  H: number,
  D: number,
  q: string,
  a: { y0?: number; ground?: (zl: number) => number },
  seed: number,
  base: RGB
): VertexData[] {
  const r = rng(seed);
  const parts: VertexData[] = [];
  const radial = q === 'low' ? 7 : q === 'mobile' ? 8 : 11;
  const rad = Math.min(W, 0.8) * 0.48;
  const n = D > 12 ? 2 : 1;
  const segL = D / n;

  for (let i = 0; i < n; i++) {
    const r0 = rad * (0.92 + r() * 0.1);
    const r1 = r0 * (0.82 + r() * 0.08);
    const L = segL - 0.08;
    const cy = H / 2 - r0;
    const cz = -D / 2 + segL * (i + 0.5);
    const cx = (r() - 0.5) * Math.max(0, W - 2 * r0) * 0.6;
    const g = CreateCylinderVertexData({
      diameterTop: r1 * 2,
      diameterBottom: r0 * 2,
      height: L,
      tessellation: radial,
      subdivisions: 1,
      sideOrientation: Mesh.FRONTSIDE,
    });
    rotateXVD(g, Math.PI / 2);

    const uv = g.uvs instanceof Float32Array ? g.uvs : new Float32Array(g.uvs || []);
    const uvCount = uv.length / 2;
    for (let k = 0; k < uvCount; k++) {
      uv[k * 2] *= 2.2;
      uv[k * 2 + 1] *= L / 9;
    }
    g.uvs = uv;

    const P = g.positions!;
    const N = g.normals!;
    const vCount = P.length / 3;
    const C = new Float32Array(vCount * 4);
    for (let k = 0; k < vCount; k++) {
      const cap = Math.abs(N[k * 3 + 2]) > 0.9;
      const ring = Math.hypot(P[k * 3], P[k * 3 + 1]);
      const v = cap ? 1.9 - 0.5 * (ring / r0) : 0.85 + 0.25 * (0.5 + 0.5 * Math.sin(k * 2.3));
      C[k * 4] = base[0] * v * (cap ? 1.05 : 1);
      C[k * 4 + 1] = base[1] * v * (cap ? 0.98 : 1);
      C[k * 4 + 2] = base[2] * v * (cap ? 0.85 : 1);
      C[k * 4 + 3] = 1.0;
    }
    g.colors = C;
    translateVD(g, cx, cy, cz);
    parts.push(g);

    // Chocks under the ends where the bank falls away (inside the collider box)
    if (a.ground) {
      for (const e of [-1, 1]) {
        const zz = cz + e * (L / 2 - 0.5);
        const gy = a.ground(zz) - ((a.y0 ?? 0) + H / 2);
        const gapH = cy - r0 - gy;
        if (gapH > 0.12) {
          parts.push(box(K, Math.min(W, 0.9), gapH + 0.25, 0.7, cx, gy - 0.1 + (gapH + 0.25) / 2, zz, lin(0xa7a0b4)));
        }
      }
    }
  }
  return parts;
}

function slabParts(
  K: Partial<EngineKit>,
  W: number,
  H: number,
  D: number,
  q: string,
  seed: number,
  base: RGB
): VertexData[] {
  const r = rng(seed);
  const parts: VertexData[] = [];
  const len = q === 'low' ? [1.6, 2.4] : [0.9, 1.6];
  const coreW = Math.max(0.08, W - 0.18);
  const coreH = Math.max(0.08, H - 0.10);
  const coreD = Math.max(0.08, D - 0.16);
  parts.push(box(K, coreW, coreH, coreD, 0, -0.04, 0, [base[0] * 0.5, base[1] * 0.5, base[2] * 0.5]));
  let z = -D / 2;
  while (z < D / 2 - 0.01) {
    let z1 = Math.min(D / 2, z + len[0] + r() * (len[1] - len[0]));
    if (D / 2 - z1 < 0.5) z1 = D / 2;
    const top = r() * 0.03;
    const v = 0.88 + r() * 0.26;
    const wIn = r() * 0.05;
    parts.push(
      box(K, W - wIn * 2, H - top, z1 - z - 0.05, 0, -top / 2, (z + z1) / 2,
        [base[0] * v, base[1] * v * 0.99, base[2] * v * 1.02], { uvOff: [r() * 3, r() * 3], uvS: 1.6 })
    );
    z = z1;
  }
  return parts;
}

export const WALL_STYLES: Record<string, WallStyleSpec> = {
  fences:        { style: 'paling' },
  cairnEave:     { style: 'blocks', lift: 1.48, len: [1.0, 1.8], lenLow: [1.6, 2.6], ch: [0.55, 0.8], chLow: [0.8, 1.2] },
  spineWall:     { style: 'blocks', lift: 1.48, len: [1.1, 2.0], lenLow: [1.8, 3.0], ch: [0.6, 0.9], chLow: [1.0, 1.4] },
  eastRidgeWall: { style: 'blocks', lift: 1.45, len: [1.4, 2.6], lenLow: [2.4, 3.6], ch: [0.8, 1.2], chLow: [1.3, 1.9] },
  leeMonolith:   { style: 'blocks', lift: 1.45, len: [1.2, 2.2], lenLow: [2.0, 3.0], ch: [0.7, 1.1], chLow: [1.2, 1.8] },
  jumpLogs:      { style: 'log' },
  spineStepA:    { style: 'slab', lift: 1.38 },
  spineStepB:    { style: 'slab', lift: 1.38 },
  spineStepC:    { style: 'slab', lift: 1.38 },
};

export interface WallHookStats {
  pieces: number;
  tris: number;
  byId: Record<string, number>;
}

export interface WallHookFn {
  (a: any): VertexData | null;
  stats: WallHookStats;
}

export function makeWallHook(K: EngineKit, w: WorldInstance, quality: QualityTier | string): WallHookFn {
  const q = quality === 'high' ? 'high' : 'low'; // Mobile walls use the Low cut (static, seen at walking distance)
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const stats: WallHookStats = { pieces: 0, tris: 0, byId: {} };

  const hook = ((a: any): VertexData | null => {
    const id = a.spec && a.spec.id;
    const st = WALL_STYLES[id];
    if (!st) return null;
    const seed = hashStr(id + ':' + (a.segIndex ?? 0));
    if (w.terrain && a.cx != null) {
      const sx = Math.sin(a.yaw || 0);
      const cz = Math.cos(a.yaw || 0);
      a.ground = (zl: number) => w.terrain.groundAt(a.cx + sx * zl, a.cz + cz * zl);
    }
    let parts: VertexData[];
    // Absolute linear colors from the wall's own data color (mazeWalls skips its flat tint for userData.artAbsolute)
    const base = lin(a.spec.color ?? 0xb8aea0, st.lift ?? 1.25);
    if (st.style === 'log') {
      parts = logParts(K, a.w, a.h, a.d, q, a, seed, lin(a.spec.color ?? 0x6d4e37, 1.15));
    } else if (st.style === 'slab') {
      parts = slabParts(K, a.w, a.h, a.d, q, seed, base);
    } else if (st.style === 'paling') {
      parts = palingFence(K, a.w, a.h, a.d, q, a, seed);
    } else {
      parts = stoneCourses(K, a.w, a.h, a.d, q, st, seed, base);
    }
    const g = merge(parts);
    setUserData(g, { artAbsolute: true });
    const t = tris(g);
    stats.pieces += parts.length;
    stats.tris += t;
    stats.byId[id] = (stats.byId[id] || 0) + t;
    return g;
  }) as WallHookFn;

  hook.stats = stats;
  return hook;
}

// ---------------------------------------------------------------- one-shot visual upgrade after attachV7
export function upgradeL1Props(K: EngineKit, w: WorldInstance, quality: QualityTier | string) {
  const out: { gates: string[]; clouds: number; latch: boolean; tris: Record<string, number>; tint?: boolean } = {
    gates: [],
    clouds: 0,
    latch: false,
    tris: {},
  };
  const movers = (w.v7 && w.v7.movers) || [];
  let woodMat: PBRMaterial | null = null;

  for (const m of movers) {
    if (
      m.kind === 'wall' &&
      m.mesh &&
      m.mesh instanceof Mesh &&
      (m.id === 'pastureGate' || m.id === 'sluiceGate') &&
      !m.artModel
    ) {
      const size: Vec3Tuple = m.target?.size || [4, 2, 0.6];
      const g = gateGeo(K, m.id === 'sluiceGate' ? 'sluice' : 'farm', size);
      if (!woodMat) {
        woodMat = new PBRMaterial('L1GateWoodBase', K.scene);
        woodMat.albedoColor = Color3.White();
        woodMat.roughness = 0.86;
        woodMat.metallic = 0.0;
        woodMat.metallicF0Factor = 0.25;
        if (K.tex?.wood) woodMat.albedoTexture = K.tex.wood;
      }
      const tint = hexToColor3(m.target?.color ?? 0x8e867c);
      // Keep the level's color identity (pasture brown / sluice violet-grey) but lift it toward pastel
      const mat = woodMat.clone(`L1Gate_${m.id}`);
      Color3.LerpToRef(tint, Color3.White(), 0.55, mat.albedoColor);
      g.applyToMesh(m.mesh, false);
      m.mesh.useVertexColors = true;
      m.mesh.material = mat;
      out.gates.push(m.id);
      out.tris[m.id] = (g as any).userData?.tris ?? tris(g);
    }
  }

  const ims = new Set<Mesh>(movers.filter((m: any) => m.cloudInst && m.cloudInst.im).map((m: any) => m.cloudInst.im));
  for (const im of ims) {
    if ((im.metadata && im.metadata.artNode) || ((im as any).userData && (im as any).userData.artNode)) continue;
    const g = cloudGeo(K, { sy: 0.35, puffs: 5, quality });
    const old = im.material as PBRMaterial | null;
    g.applyToMesh(im, false);
    im.useVertexColors = true;
    const cloudMat = new PBRMaterial('L1CloudUpgradeMat', K.scene);
    cloudMat.albedoColor = Color3.White();
    cloudMat.roughness = 1.0;
    cloudMat.metallic = 0.0;
    cloudMat.metallicF0Factor = 0.05;
    cloudMat.emissiveColor = old && old.emissiveColor ? old.emissiveColor.clone() : hexToColor3(0x9aa8c0);
    cloudMat.emissiveIntensity = old?.emissiveIntensity ?? 0.3;
    im.material = cloudMat;
    out.clouds += im.thinInstanceCount || (im as any).count || 0;
    out.tris.cloud = (g as any).userData?.tris ?? tris(g);
  }

  if (w._pastureHandle && w._pastureHandle.parent) {
    const lg = latchGeos(K);
    const parent = w._pastureHandle.parent;
    const childMeshes: Mesh[] = typeof parent.getChildMeshes === 'function' ? parent.getChildMeshes(true) : [];
    const post = childMeshes.find((c) => c !== w._pastureHandle && c instanceof Mesh);
    if (post) {
      lg.post.applyToMesh(post, false);
      post.useVertexColors = true;
    }
    lg.handle.applyToMesh(w._pastureHandle, false);
    w._pastureHandle.useVertexColors = true;
    out.latch = true;
    out.tris.latch = tris(lg.post) + tris(lg.handle);
  }

  out.tint = softenEvilTint(K, w.v7 && w.v7.evilSun && w.v7.evilSun.tintMesh);
  return out;
}

// ---------------------------------------------------------------- dressing riding the walls' merged mesh (0 extra draw calls)
function blob(
  rx: number,
  ry: number,
  rz: number,
  det: number,
  x: number,
  y: number,
  z: number,
  rgbTop: RGB,
  rgbBot: RGB
): VertexData {
  const g = icoVD(1, det);
  const P = g.positions instanceof Float32Array ? g.positions : new Float32Array(g.positions!);
  const count = P.length / 3;
  const N = new Float32Array(count * 3);
  const C = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const px = P[i * 3];
    const py = P[i * 3 + 1];
    const pz = P[i * 3 + 2];
    const l = Math.hypot(px / rx, py / ry, pz / rz) || 1;
    const nx = px / (rx * l);
    const ny = py / (ry * l);
    const nz = pz / (rz * l);
    const nl = Math.hypot(nx, ny, nz) || 1;
    N[i * 3] = nx / nl;
    N[i * 3 + 1] = ny / nl;
    N[i * 3 + 2] = nz / nl;
    const t = clamp(py * 0.5 + 0.5, 0, 1);
    for (let k = 0; k < 3; k++) {
      C[i * 4 + k] = rgbBot[k] + (rgbTop[k] - rgbBot[k]) * t;
    }
    C[i * 4 + 3] = 1.0;
    P[i * 3] = px * rx + x;
    P[i * 3 + 1] = py * ry + y;
    P[i * 3 + 2] = pz * rz + z;
  }

  g.positions = P;
  g.normals = N;
  g.colors = C;
  ensureUv(g);
  const uv = g.uvs instanceof Float32Array ? g.uvs : new Float32Array(g.uvs!);
  for (let i = 0; i < uv.length; i++) uv[i] *= 3;
  g.uvs = uv;
  return g;
}

// 3-sided open-ended tapered reed cone (3 tris, matches Three.js ConeGeometry(0.05, h, 3, 1, true))
function reed(x: number, y: number, z: number, h: number, rgb: RGB, lean: number, yaw: number): VertexData {
  const rad = 0.05;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const slopeN = rad / Math.hypot(rad, h);
  const sideN = h / Math.hypot(rad, h);

  for (let i = 0; i < 3; i++) {
    const a0 = (i / 3) * Math.PI * 2;
    const a1 = ((i + 1) / 3) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const nx = Math.cos(am) * sideN;
    const ny = slopeN;
    const nz = Math.sin(am) * sideN;
    const b = i * 3;
    pos.push(
      Math.cos(a0) * rad, 0, Math.sin(a0) * rad,
      0, h, 0,
      Math.cos(a1) * rad, 0, Math.sin(a1) * rad
    );
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(i / 3, 0, (i + 0.5) / 3, 1, (i + 1) / 3, 0);
    // Babylon RH FRONTSIDE (ClockWiseSideOrientation) expects CW winding to match blob()/box() when merged
    idx.push(b, b + 2, b + 1);
  }

  const g = new VertexData();
  g.positions = new Float32Array(pos);
  g.normals = new Float32Array(nor);
  g.uvs = new Float32Array(uv);
  g.indices = new Uint32Array(idx);
  rotateZVD(g, lean);
  rotateYVD(g, yaw);
  translateVD(g, x, y, z);
  return paint(g, rgb);
}

// ---------------------------------------------------------------- water edges (L1.json waterEdges): foam, stones, reeds
function clearIntervals(x0: number, x1: number, keep: [number, number] | undefined, pad: number): [number, number][] {
  if (!keep) return [[x0, x1]];
  const a = keep[0] - pad;
  const b = keep[1] + pad;
  const out: [number, number][] = [];
  if (a > x0) out.push([x0, Math.min(a, x1)]);
  if (b < x1) out.push([Math.max(b, x0), x1]);
  return out;
}

// Rock_A / Rock_B kit stones along both faces: [{node, x, y, z, yaw, sx, sy, sz}] in WORLD coordinates for buildMergedDressing
const ROCK_HALF: Record<string, [number, number]> = { Rock_A: [1.61, 1.49], Rock_B: [1.52, 1.24] };
const ROCK_H: Record<string, number> = { Rock_A: 2.26, Rock_B: 1.9 };

export interface WaterEdgeStonePlacement {
  node: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
}

export function waterEdgeStones(
  edges: any[],
  origin: [number, number],
  sampleH: (x: number, z: number) => number,
  _quality?: QualityTier | string,
  seed = 0x5707e
): WaterEdgeStonePlacement[] {
  const [OX, OZ] = origin;
  const r = rng(seed);
  const out: WaterEdgeStonePlacement[] = [];
  for (const e of edges) {
    const st = e.stones;
    if (!st) continue;
    const kit: string[] = st.kit && st.kit.length ? st.kit : ['Rock_A', 'Rock_B'];
    const sc: [number, number] = st.scale || [0.45, 0.7];
    const jit = st.jitter ?? 0.35;
    for (const row of st.rows || []) {
      for (let x = st.x0; x <= st.x1 + 1e-6; x += st.step) {
        const node = kit[Math.floor(r() * kit.length) % kit.length];
        const s = sc[0] + r() * (sc[1] - sc[0]);
        const half = ROCK_HALF[node] || ROCK_HALF.Rock_A;
        const rockH = ROCK_H[node] || ROCK_H.Rock_A;
        const hx = half[0] * s * 0.82;
        const hz = half[1] * s * 0.82;
        let px = x + (r() * 2 - 1) * jit;
        const pz = row.z + (r() * 2 - 1) * jit;
        if (st.keepClear && px + hx > st.keepClear[0] && px - hx < st.keepClear[1]) {
          const c = (st.keepClear[0] + st.keepClear[1]) / 2;
          const side = px < c ? -1 : 1;
          const nx = side < 0 ? st.keepClear[0] - hx - 0.05 : st.keepClear[1] + hx + 0.05;
          if (Math.abs(nx - px) > 0.8) continue;
          px = nx;
        }
        if (px < st.x0 - 0.5 || px > st.x1 + 0.5) continue;
        const yaw = r() * Math.PI * 2;
        const hCap = (st.maxH ?? 0.7) * (0.65 + r() * 0.35);
        let hMin = 1e9;
        for (const [ox, oz] of [[0, 0], [hx, 0], [-hx, 0], [0, hz], [0, -hz]] as const) {
          hMin = Math.min(hMin, sampleH(OX + px + ox, OZ + pz + oz));
        }
        out.push({ node, x: OX + px, y: hMin - 0.06, z: OZ + pz, yaw, sx: s, sy: Math.min(s, hCap / rockH), sz: s });
      }
    }
  }
  return out;
}

// Grass_Tall reeds. High = whole kit tuft (27 blades); Mobile every 2nd blade; Low every 3rd.
interface TallBladesCache {
  lib: any;
  comp?: Int32Array;
  comps?: null;
  n?: number;
  p?: { geo: VertexData; local?: Matrix };
}

let _tallBlades: TallBladesCache | null = null;

function tallBlades(K: EngineKit): TallBladesCache {
  if (_tallBlades && _tallBlades.lib === K.lib) return _tallBlades;
  const p = K.lib && K.lib.has && K.lib.has('Grass_Tall') && K.lib._parts ? K.lib._parts('Grass_Tall')[0] : null;
  if (!p) return (_tallBlades = { lib: K.lib, comps: null });
  const g: VertexData = p.geo;
  const P = g.positions!;
  const I = g.indices;
  const nv = P.length / 3;
  const par = Array.from({ length: nv }, (_, i) => i);
  const f = (a: number): number => {
    while (par[a] !== a) {
      par[a] = par[par[a]];
      a = par[a];
    }
    return a;
  };
  const cnt = I ? I.length : nv;
  for (let i = 0; i < cnt; i += 3) {
    const a = I ? I[i] : i;
    const b = I ? I[i + 1] : i + 1;
    const c = I ? I[i + 2] : i + 2;
    par[f(a)] = f(b);
    par[f(b)] = f(c);
  }
  const roots = new Map<number, number>();
  for (let i = 0; i < nv; i++) {
    const k = f(i);
    if (!roots.has(k)) roots.set(k, roots.size);
  }
  const comp = new Int32Array(nv);
  for (let i = 0; i < nv; i++) comp[i] = roots.get(f(i))!;
  return (_tallBlades = { lib: K.lib, comp, n: roots.size, p });
}

function waterEdgeReeds(
  K: EngineKit,
  e: any,
  quality: QualityTier | string,
  OX: number,
  OZ: number,
  gAt: (lx: number, lz: number) => number,
  r: () => number
): VertexData[] {
  const rd = e.reeds;
  if (!rd || !rd.count) return [];
  const st = e.stones || {};
  const x0 = st.x0 ?? -9;
  const x1 = st.x1 ?? 9;
  const zs: number[] = rd.z || [];
  const T = tallBlades(K);
  const out: VertexData[] = [];
  const iv = clearIntervals(x0, x1, st.keepClear, 0.45);
  const total = iv.reduce((a, b) => a + (b[1] - b[0]), 0);
  const keepEvery = quality === 'high' ? 1 : quality === 'low' ? 3 : 2;
  const lo = lin(0x4f7f3e);
  const hi = lin(0xb2d68a);

  const sVec = new Vector3();
  const qTmp = new Quaternion();
  const pVec = new Vector3();
  const instM = new Matrix();
  const invM = new Matrix();
  const normM = new Matrix();
  const tv = new Vector3();
  const UP = new Vector3(0, 1, 0);

  for (let i = 0; i < rd.count; i++) {
    let u = ((i + 0.15 + r() * 0.7) / rd.count) * total;
    let x = x0;
    for (const [a, b] of iv) {
      if (u <= b - a) {
        x = a + u;
        break;
      }
      u -= b - a;
    }
    const z = zs[i % Math.max(1, zs.length)] + (r() - 0.5) * 0.24;
    const s = 0.5 + r() * 0.22;
    const yaw = r() * 6.283;
    const gy = gAt(x, z) - 0.03;
    let g: VertexData;

    if (T.comps === null || !T.p || !T.comp) {
      // Pack not loaded: procedural fallback tuft
      g = reed(OX + x, gy, OZ + z, 0.55 * s * 2, [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5], 0.2, yaw);
    } else {
      const src = T.p.geo;
      const SP = src.positions!;
      const SN = src.normals;
      const I = src.indices;
      const nv = SP.length / 3;

      sVec.set(s, s * (0.9 + r() * 0.3), s);
      Quaternion.RotationAxisToRef(UP, yaw, qTmp);
      pVec.set(OX + x, gy, OZ + z);
      Matrix.ComposeToRef(sVec, qTmp, pVec, instM);
      // Babylon row-vector convention: apply T.p.local FIRST, then instM
      const M = T.p.local ? T.p.local.multiply(instM) : instM;
      M.invertToRef(invM);
      invM.transposeToRef(normM);

      const keepV = new Uint8Array(nv);
      const seed = Math.floor(r() * keepEvery);
      for (let v = 0; v < nv; v++) keepV[v] = (T.comp[v] + seed) % keepEvery === 0 ? 1 : 0;
      const remap = new Int32Array(nv).fill(-1);
      let nvOut = 0;
      for (let v = 0; v < nv; v++) if (keepV[v]) remap[v] = nvOut++;

      const pos = new Float32Array(nvOut * 3);
      const nor = new Float32Array(nvOut * 3);
      const col = new Float32Array(nvOut * 4);
      const uv = new Float32Array(nvOut * 2);
      const tint = 0.85 + r() * 0.3;

      for (let v = 0; v < nv; v++) {
        const o = remap[v];
        if (o < 0) continue;
        tv.set(SP[v * 3], SP[v * 3 + 1], SP[v * 3 + 2]);
        Vector3.TransformCoordinatesToRef(tv, M, tv);
        pos[o * 3] = tv.x;
        pos[o * 3 + 1] = tv.y;
        pos[o * 3 + 2] = tv.z;

        if (SN) {
          tv.set(SN[v * 3], SN[v * 3 + 1], SN[v * 3 + 2]);
          Vector3.TransformNormalToRef(tv, normM, tv);
          if (tv.lengthSquared() > 1e-10) tv.normalize();
          else tv.set(0, 1, 0);
        } else {
          tv.set(0, 1, 0);
        }
        tv.scaleInPlace(0.35);
        tv.y += 0.65;
        tv.normalize();
        nor[o * 3] = tv.x;
        nor[o * 3 + 1] = tv.y;
        nor[o * 3 + 2] = tv.z;

        const t = Math.min(1, Math.max(0, (pos[o * 3 + 1] - gy) / (1.7 * s)));
        for (let k = 0; k < 3; k++) {
          col[o * 4 + k] = (lo[k] + (hi[k] - lo[k]) * t) * tint;
        }
        col[o * 4 + 3] = 1.0;
        uv[o * 2] = 0.5;
        uv[o * 2 + 1] = 0.5;
      }

      const idx: number[] = [];
      const cnt = I ? I.length : nv;
      for (let i2 = 0; i2 < cnt; i2 += 3) {
        const a = I ? I[i2] : i2;
        const b = I ? I[i2 + 1] : i2 + 1;
        const c = I ? I[i2 + 2] : i2 + 2;
        // GLB Grass_Tall is CCW; flip to CW so it matches blob()/box() when merged into the CW walls mesh
        if (keepV[a] && keepV[b] && keepV[c]) idx.push(remap[a], remap[c], remap[b]);
      }

      g = new VertexData();
      g.positions = pos;
      g.normals = nor;
      g.uvs = uv;
      g.colors = col;
      g.indices = new Uint32Array(idx);
    }
    out.push(g);
  }
  return out;
}

export interface WallExtrasStats {
  hedgeTris: number;
  inkTris: number;
  bankTris: number;
}

export interface WallExtrasFn {
  (): VertexData[];
  stats: WallExtrasStats;
}

export function makeWallExtras(
  K: EngineKit,
  w: WorldInstance,
  quality: QualityTier | string,
  {
    zones = [],
    waters: _waters = [],
    edges = [],
    origin = [0, 0] as [number, number],
  }: { zones?: any[]; waters?: any[]; edges?: any[]; origin?: [number, number] } = {}
): WallExtrasFn {
  const [OX, OZ] = origin;
  const hi = quality === 'high';
  const low = quality === 'low';
  const stats: WallExtrasStats = { hedgeTris: 0, inkTris: 0, bankTris: 0 };
  const gAt = (lx: number, lz: number) => (w.terrain ? w.terrain.groundAt(OX + lx, OZ + lz) : 0);

  const fn = ((): VertexData[] => {
    const out: VertexData[] = [];
    const r = rng(0x1eaf);
    const leafTop = lin(0x7fae6a);
    const leafBot = lin(0x3e3a5a);
    const inkReed = lin(0x2a1c3a);
    const inkStone = lin(0x4a3e5c);

    const hedgeRow = (x0: number, z0: number, x1: number, z1: number) => {
      // ORBIT-L1 Hedge_Row: high <= 1500, low <= 500 per row
      const L = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(2, Math.round(L / 0.9));
      let t0 = 0;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const x = x0 + (x1 - x0) * u + (r() - 0.5) * 0.25;
        const z = z0 + (z1 - z0) * u + (r() - 0.5) * 0.25;
        const gy = gAt(x, z);
        const topVar = 0.9 + r() * 0.2;
        const g = blob(
          0.75 + r() * 0.2,
          0.8 + r() * 0.25,
          0.75 + r() * 0.2,
          hi ? 1 : 0,
          OX + x,
          gy + 0.65,
          OZ + z,
          [leafTop[0] * topVar, leafTop[1] * topVar, leafTop[2] * topVar],
          leafBot
        );
        out.push(g);
        t0 += tris(g);
        if (hi || i % 2 === 0) {
          const g2 = blob(
            0.42,
            0.4,
            0.42,
            0,
            OX + x + (r() - 0.5) * 0.4,
            gy + 1.35 + r() * 0.15,
            OZ + z + (r() - 0.5) * 0.4,
            [leafTop[0] * 1.12, leafTop[1] * 1.12, leafTop[2] * 1.12],
            leafTop
          );
          out.push(g2);
          t0 += tris(g2);
        }
      }
      stats.hedgeTris += t0;
    };

    const inkEdge = (x0: number, z0: number, x1: number, z1: number, outward: [number, number]) => {
      // Reeds + flat stones, just outside the pit edge
      const L = Math.hypot(x1 - x0, z1 - z0);
      const pitch = hi ? 0.8 : low ? 2.0 : 1.3;
      const n = Math.max(1, Math.round(L / pitch));
      const nx = outward[0];
      const nz = outward[1];
      for (let i = 0; i < n; i++) {
        const u = (i + r()) / n;
        const off = 0.08 + r() * 0.4;
        const x = x0 + (x1 - x0) * u + nx * off;
        const z = z0 + (z1 - z0) * u + nz * off;
        const gy = gAt(x, z);
        const k = hi ? 3 : 2;
        for (let j = 0; j < k; j++) {
          const rv = 0.8 + r() * 0.5;
          const g = reed(
            OX + x + (r() - 0.5) * 0.3,
            gy - 0.05,
            OZ + z + (r() - 0.5) * 0.3,
            0.3 + r() * 0.6,
            [inkReed[0] * rv, inkReed[1] * rv, inkReed[2] * rv],
            (r() - 0.5) * 0.5,
            r() * 6.28
          );
          out.push(g);
          stats.inkTris += tris(g);
        }
        if (r() < (hi ? 0.45 : 0.2)) {
          const g = blob(
            0.3 + r() * 0.2,
            0.09,
            0.25 + r() * 0.15,
            0,
            OX + x,
            gy + 0.02,
            OZ + z,
            inkStone,
            [inkStone[0] * 0.6, inkStone[1] * 0.6, inkStone[2] * 0.6]
          );
          out.push(g);
          stats.inkTris += tris(g);
        }
      }
    };

    // Umbral walls & ink-spike fringes removed; pink-flowering 3D bushes are built in flora.ts.
    // Water-edge reeds (L1.json waterEdges.reeds): Grass_Tall tufts baked into this no-cast walls mesh (0 extra calls)
    for (const e of edges) {
      const g = waterEdgeReeds(K, e, quality, OX, OZ, gAt, r);
      for (const rg of g) {
        out.push(rg);
        stats.bankTris += tris(rg);
      }
    }
    return out;
  }) as WallExtrasFn;

  fn.stats = stats;
  return fn;
}

// ---------------------------------------------------------------- water surface (replaces flat ribbon look; 1 draw call)
export class WaterRipplePlugin extends MaterialPluginBase {
  timeRef: { value: number };
  anim: number;

  constructor(material: Material, timeRef: { value: number } = { value: 0 }, anim = 1) {
    super(material, 'LumenWater', 200, { LUMEN_WATER: true });
    this.timeRef = timeRef;
    this.anim = anim;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    const t = target as WaterRipplePlugin;
    t.timeRef = this.timeRef;
    t.anim = this.anim;
  }

  override getClassName(): string {
    return 'LumenWaterPlugin';
  }

  override prepareDefines(defines: MaterialDefines): void {
    defines['LUMEN_WATER'] = true;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uWaterT', size: 1, type: 'float' },
        { name: 'uWaterAnim', size: 1, type: 'float' },
      ],
      vertex: /* glsl */ `
        #ifdef LUMEN_WATER
          uniform float uWaterT;
          uniform float uWaterAnim;
        #endif
      `,
      fragment: /* glsl */ `
        #ifdef LUMEN_WATER
          uniform float uWaterT;
          uniform float uWaterAnim;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uWaterT', this.timeRef.value);
    uniformBuffer.updateFloat('uWaterAnim', this.anim);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: /* glsl */ `
          #ifdef LUMEN_WATER
            varying vec2 vWaterFu;
          #endif
        `,
        CUSTOM_VERTEX_UPDATE_WORLDPOS: /* glsl */ `
          #ifdef LUMEN_WATER
            #ifdef UV1
              vWaterFu = uvUpdated;
            #else
              vWaterFu = vec2(0.0);
            #endif
            worldPos.y += sin(worldPos.x * 1.7 + uWaterT * 1.9) * 0.015 + sin(worldPos.z * 3.1 - uWaterT * 1.3) * 0.01;
            vPositionW = vec3(worldPos);
          #endif
        `,
      };
    }
    if (shaderType === 'fragment') {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
          #ifdef LUMEN_WATER
            varying vec2 vWaterFu;
          #endif
        `,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
          #ifdef LUMEN_WATER
            {
              vec2 _wq = vPositionW.xz;
              float _wx = cos(_wq.x * 2.4 + uWaterT * 1.7) * 0.065
                        + cos((_wq.x + _wq.y) * 5.2 - uWaterT * 2.3) * 0.035;
              float _wz = cos(_wq.y * 4.2 - uWaterT * 1.2) * 0.065
                        + sin((_wq.x - _wq.y) * 4.8 + uWaterT * 1.9) * 0.035;
              normalW = normalize(vec3(_wx, 1.0, _wz));
            }
          #endif
        `,
        CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: /* glsl */ `
          #ifdef LUMEN_WATER
            if (vWaterFu.y > 1.5) {
              float _wv = vWaterFu.y - 2.0;
              float _wsc = uWaterT * 0.35 * uWaterAnim;
              float _wn = 0.5 + 0.28 * sin(vWaterFu.x * 4.7 + _wsc + sin(_wv * 6.0))
                            + 0.22 * sin(vWaterFu.x * 11.9 - _wsc * 1.7 + _wv * 4.0);
              float _wedge = smoothstep(0.0, 0.3, _wv) * (1.0 - smoothstep(0.7, 1.0, _wv));
              finalColor.rgb = mix(finalColor.rgb, vec3(0.86, 0.90, 0.88), 0.62);
              finalColor.a = clamp(_wedge * (0.58 + 0.48 * _wn), 0.0, 0.94);
            } else {
              // Dreamy SotC sky Fresnel reflection + sunlit ripple glints
              vec3 _wV = normalize(vEyePosition.xyz - vPositionW);
              float _wFr = pow(1.0 - max(dot(normalW, _wV), 0.0), 2.8);
              vec3 _wSky = vec3(0.84, 0.85, 0.80);
              finalColor.rgb = mix(finalColor.rgb, _wSky, clamp(_wFr * 0.62, 0.0, 0.68));
              vec2 _wq2 = vPositionW.xz * 1.45;
              float _ws = sin(_wq2.x * 3.1 + uWaterT * 2.1) * sin(_wq2.y * 5.2 - uWaterT * 1.5);
              finalColor.rgb += vec3(0.22, 0.21, 0.17) * smoothstep(0.78, 1.0, _ws);
            }
          #endif
        `,
      };
    }
    return null;
  }
}

RegisterClass('BABYLON.LumenWaterPlugin', WaterRipplePlugin);

export interface BuiltWaterResult {
  mesh: Mesh;
  update: (t: number) => void;
  tris: number;
  foamTris: number;
}

export function buildWater(
  K: EngineKit,
  waters: { x: number; y: number; z: number; w: number; d: number }[],
  origin: [number, number],
  quality: QualityTier | string,
  edges: any[] = []
): BuiltWaterResult {
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const [OX, OZ] = origin;
  const parts: VertexData[] = [];
  const dw = (edges[0] && edges[0].deepWater) || {};
  const deep = parseColorToLinear(dw.color, 0x2f7d93);
  const lite = lin(0x4a96a8);
  const foamC = parseColorToLinear(dw.edgeColor, 0xc8f0f0);
  const opacity = dw.opacity ?? 0.9;
  const anim = quality === 'high' ? 1 : 0;

  for (const wt of waters) {
    const nx = Math.max(4, Math.round(wt.w / (quality === 'high' ? 0.8 : 1.6)));
    const nz = 4;
    const g = planeGridVD(wt.w, wt.d, nx, nz);
    translateVD(g, OX + wt.x, wt.y, OZ + wt.z);
    const P = g.positions!;
    const vCount = P.length / 3;
    const C = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      const e = Math.abs(P[i * 3 + 2] - (OZ + wt.z)) / (wt.d / 2);
      const f = Math.abs(P[i * 3] - (OX + wt.x)) / (wt.w / 2);
      const t = 0.22 * Math.pow(Math.max(e, f * f * f), 2);
      for (let k = 0; k < 3; k++) {
        C[i * 4 + k] = deep[k] + (lite[k] - deep[k]) * t;
      }
      C[i * 4 + 3] = 1.0;
    }
    g.colors = C;
    parts.push(g);
  }

  // Foam bands (waterEdges.foamBand): 0.45 m strips on each face, same mesh = same draw call. uv.y >= 2 marks foam
  // (uv.x = metres along the band, uv.y = 2 + 0..1 across); the shader gives them a ragged, softly faded look.
  let foamTris = 0;
  for (const e of edges) {
    for (const fb of e.foamBand || []) {
      const len = fb.x1 - fb.x0;
      const wd = fb.width ?? 0.45;
      const g = planeGridVD(len, wd, Math.max(2, Math.round(len / 1.5)), 1);
      translateVD(g, OX + (fb.x0 + fb.x1) / 2, (e.surfaceY ?? 0) + 0.048, OZ + fb.z);
      const P = g.positions!;
      const U = g.uvs instanceof Float32Array ? g.uvs : new Float32Array(g.uvs!);
      const vCount = P.length / 3;
      const C = new Float32Array(vCount * 4);
      for (let i = 0; i < vCount; i++) {
        U[i * 2] = P[i * 3] - OX;
        U[i * 2 + 1] = 2 + (P[i * 3 + 2] - (OZ + fb.z) + wd / 2) / wd;
        C[i * 4] = foamC[0];
        C[i * 4 + 1] = foamC[1];
        C[i * 4 + 2] = foamC[2];
        C[i * 4 + 3] = 1.0;
      }
      g.uvs = U;
      g.colors = C;
      parts.push(g);
      foamTris += tris(g);
    }
  }

  const timeRef = { value: 0 };
  const mat = new PBRMaterial(`L1WaterMat_${anim}`, K.scene);
  mat.albedoColor = Color3.White();
  mat.roughness = 0.09;
  mat.metallic = 0.12;
  mat.metallicF0Factor = 0.65;
  mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  mat.alpha = opacity;
  mat.disableDepthWrite = true;
  mat.zOffset = -1;
  mat.zOffsetUnits = -1;
  // planeGridVD emits right-handed CCW quads with +Y normals
  mat.sideOrientation = Material.CounterClockWiseSideOrientation;
  (mat as any)._lumenWaterPlugin = new WaterRipplePlugin(mat, timeRef, anim);

  const merged = merge(parts);
  const mesh = new Mesh('L1Water', K.scene);
  merged.applyToMesh(mesh, false);
  mesh.material = mat;
  mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  mesh.receiveShadows = true;
  mesh.isPickable = false;
  mesh.alphaIndex = 1;

  return {
    mesh,
    update: (t: number) => {
      timeRef.value = t;
    },
    tris: tris(merged),
    foamTris,
  };
}

// ---------------------------------------------------------------- violet burn tint: soft mottled wash instead of a tile grid
export function softenEvilTint(K: EngineKit, tintMesh: Mesh | null | undefined): boolean {
  if (!tintMesh) return false;
  if ((tintMesh.metadata && tintMesh.metadata.artSoft) || ((tintMesh as any).userData && (tintMesh as any).userData.artSoft)) {
    return false;
  }

  const dt = new DynamicTexture('evilTintSoftTex', 128, K.scene, true);
  const g = dt.getContext() as unknown as CanvasRenderingContext2D;
  const img = g.createImageData(128, 128);
  const r = rng(0xb82460);
  const nz: [number, number, number, number][] = [];
  for (let i = 0; i < 64; i++) nz.push([r() * 128, r() * 128, 6 + r() * 18, r()]);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const dx = (x - 63.5) / 64;
      const dy = (y - 63.5) / 64;
      const d = Math.hypot(dx, dy);
      let m = 0;
      for (const [px, py, pr, pv] of nz) {
        const e = Math.hypot(x - px, y - py) / pr;
        if (e < 1) m += (1 - e) * (1 - e) * (0.4 + pv);
      }
      const fall = Math.max(0, 1 - d);
      const a = Math.min(1, fall * fall * (0.55 + 0.6 * Math.min(1, m)));
      const byte = Math.round(a * 255);
      const o = (y * 128 + x) * 4;
      img.data[o] = byte;
      img.data[o + 1] = byte;
      img.data[o + 2] = byte;
      img.data[o + 3] = byte;
    }
  }
  g.putImageData(img, 0, 0);
  dt.update(true);
  dt.hasAlpha = true;

  // Overlaps the 2 m cell pitch -> continuous wash
  const geo = planeGridVD(3.6, 3.6, 1, 1);
  geo.applyToMesh(tintMesh, false);

  // Dark violet wash (the ground darkens where it burns: 'wrong', not a pink carpet); the hatch telegraph stays in the shader
  const mat = new StandardMaterial('evilTintSoftMat', K.scene);
  mat.disableLighting = true;
  mat.emissiveColor = hexToColor3(0x3e0f5c);
  mat.opacityTexture = dt;
  dt.getAlphaFromRGB = true;
  mat.alpha = 0.5;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  mat.zOffset = -2;
  mat.zOffsetUnits = -2;

  tintMesh.material = mat;
  tintMesh.metadata = { ...(tintMesh.metadata || {}), artSoft: true };
  if ((tintMesh as any).userData) (tintMesh as any).userData.artSoft = true;
  return true;
}

// ---------------------------------------------------------------- standalone pack models (GLB export; +Y up, metres, base at y = 0)
function toBase(g: VertexData): VertexData {
  const pos = g.positions;
  if (pos && pos.length >= 3) {
    let minY = Infinity;
    for (let i = 1; i < pos.length; i += 3) {
      if (pos[i] < minY) minY = pos[i];
    }
    if (isFinite(minY)) translateVD(g, 0, -minY, 0);
  }
  return g;
}

export function fenceSectionGeo(K: Partial<EngineKit>, q: QualityTier | string = 'high'): VertexData {
  // Fence_Meadow: X 0.7 thick, Y 2.4, Z 2.1 (length along Z)
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const parts = palingFence(K, 0.7, 2.4, 2.1, q, { y0: 0, ground: () => 0, fullEnds: true }, 0xfe11ce);
  return toBase(merge(parts));
}

export function logGeo(K: Partial<EngineKit>, q: QualityTier | string = 'high', L = 4.0): VertexData {
  // Log_Oak: X 1.2 (with branch stubs), Y 0.8, Z L (stretched by the slot)
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const radial = q === 'low' ? 7 : 12;
  const r0 = 0.4;
  const r1 = 0.35;
  const parts: VertexData[] = [];

  const g = CreateCylinderVertexData({
    diameterTop: r1 * 2,
    diameterBottom: r0 * 2,
    height: L,
    tessellation: radial,
    subdivisions: q === 'low' ? 1 : 3,
    sideOrientation: Mesh.FRONTSIDE,
  });
  rotateXVD(g, Math.PI / 2);

  const P = g.positions!;
  const N = g.normals!;
  const vCount = P.length / 3;
  const C = new Float32Array(vCount * 4);
  const bark = lin(0x7a5a42);
  const end = lin(0xe0c49a);
  const moss = lin(0x8aa86a);
  for (let k = 0; k < vCount; k++) {
    const cap = Math.abs(N[k * 3 + 2]) > 0.9;
    const ring = Math.hypot(P[k * 3], P[k * 3 + 1]) / r0;
    const up = P[k * 3 + 1] / r0;
    const v = 0.82 + 0.3 * (0.5 + 0.5 * Math.sin(k * 2.3));
    for (let c = 0; c < 3; c++) {
      C[k * 4 + c] = cap
        ? end[c] * (1.05 - 0.35 * ring)
        : up > 0.55
          ? moss[c] * 0.6 + bark[c] * 0.4 * v
          : bark[c] * v;
    }
    C[k * 4 + 3] = 1.0;
  }
  g.colors = C;
  translateVD(g, 0, r0, 0);
  parts.push(g);

  for (const [sx, z] of [[1, -L * 0.18], [-1, L * 0.22]] as const) {
    // Two short branch stubs reach the 1.2 m slot width
    const st = CreateCylinderVertexData({
      diameterTop: 0.14,
      diameterBottom: 0.24,
      height: 0.34,
      tessellation: 6,
      subdivisions: 1,
      sideOrientation: Mesh.FRONTSIDE,
    });
    rotateZVD(st, ((sx * Math.PI) / 2) * 0.85);
    translateVD(st, sx * 0.43, r0 + 0.08, z);
    ensureUv(st);
    paint(st, [bark[0] * 0.9, bark[1] * 0.9, bark[2] * 0.9]);
    parts.push(st);
  }
  return toBase(merge(parts));
}

export function hedgeRowGeo(K: Partial<EngineKit>, q: QualityTier | string = 'high', L = 4.0): VertexData {
  // Hedge_Row: X 1.0, Y ~1.6, Z L
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const r = rng(0x4ed6e);
  const parts: VertexData[] = [];
  const hi = q !== 'low';
  const top = lin(0x86b56e);
  const bot = lin(0x3e3a5a);
  const n = Math.round(L / 0.8);

  for (let i = 0; i < n; i++) {
    const z = -L / 2 + ((i + 0.5) * L) / n;
    const tv = 0.9 + r() * 0.2;
    parts.push(
      blob(0.48, 0.62 + r() * 0.12, 0.5, hi ? 1 : 0, (r() - 0.5) * 0.06, 0.62, z,
        [top[0] * tv, top[1] * tv, top[2] * tv], bot)
    );
    if (hi) {
      parts.push(
        blob(0.3, 0.3, 0.32, 1, (r() - 0.5) * 0.2, 1.22 + r() * 0.1, z + (r() - 0.5) * 0.3,
          [top[0] * 1.12, top[1] * 1.12, top[2] * 1.12], top)
      );
    }
    if (hi && i % 2 === 0) {
      parts.push(
        blob(0.22, 0.2, 0.22, 0, (r() < 0.5 ? -1 : 1) * 0.36, 0.25, z,
          [bot[0] * 1.4, bot[1] * 1.4, bot[2] * 1.4], bot)
      );
    }
  }
  return toBase(merge(parts));
}

export function cloudBankGeo(K: Partial<EngineKit>, q: QualityTier | string = 'high'): VertexData {
  // Cloud_Bank: distant sky dressing, ~60 x 9 x 18 m (long axis X)
  const merge = (K && K.mergeGeos) || defaultMergeGeos;
  const r = rng(0xc10d);
  const parts: VertexData[] = [];
  const n = q === 'low' ? 16 : 14;
  const det = q === 'low' ? 0 : 1;
  const top = lin(0xffffff);
  const belly = lin(0xcfc6e6);

  for (let i = 0; i < n; i++) {
    const x = -27 + (54 * (i + r() * 0.6)) / n;
    const big = 5 + r() * 4;
    parts.push(blob(big * 1.3, big * 0.55, big, det, x, big * 0.45, (r() - 0.5) * 6, top, belly));
  }
  return toBase(merge(parts));
}

export function cloudPuffGeo(K: Partial<EngineKit>, q: QualityTier | string = 'high'): VertexData {
  return toBase(cloudGeo(K, { sy: 0.35, puffs: 5, quality: q }));
}

export function gatePackGeo(K: Partial<EngineKit>, kind: 'farm' | 'sluice' | string): VertexData {
  return toBase(gateGeo(K, kind, kind === 'sluice' ? [4.4, 2.8, 0.8] : [4.2, 2.2, 0.6]));
}
