// Lumen grounded terrain generator, heightfield sampler, mesh builder, and slope-aware 5-surface PBR splat material.
// Pure Babylon.js 9.x + TypeScript port of game/assets/terrain/terrain-gen.js.
//
// ENGINE TERRAIN FORMAT (binding):
//   terrain: {
//     origin: [x0, z0],                       // world metres, min corner
//     size: [nx, nz],                         // cell counts
//     res: 2,                                 // metres per cell
//     heights: Float32Array((nx+1)*(nz+1)),   // row-major by z then x: heights[iz*(nx+1)+ix] at (x0+ix*res, z0+iz*res)
//     surface: Uint8Array(nx*nz),             // surface id per cell, row-major by z then x
//   }
//
// TRIANGULATION CONVENTION (exact match between visual mesh and sampleHeight/sampleNormal):
//   Each cell (ix, iz) has corners:
//     v00 = (ix, iz), v10 = (ix+1, iz), v01 = (ix, iz+1), v11 = (ix+1, iz+1)
//   Split along the v00 -> v11 diagonal (CCW, Y-up, Right-Handed):
//     Tri A (fz >= fx): (v00, v01, v11)
//     Tri B (fx >  fz): (v00, v11, v10)
//   Visual terrain vertices sit at exact heightfield samples with NO y offset.

import { Color3, Vector2, Vector3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Material } from '@babylonjs/core/Materials/material';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, hexToColor3, hexToLinearColor3 } from '../core/math.js';
import type { QualityTier, RectXZ, Vec2Tuple, Vec3Tuple } from '../types/index.js';

export const SURFACE = Object.freeze({
  MEADOW: 0,     // meadow_grass: sunlit valley turf
  PATH: 1,       // meadow_path: warm worn earth footpath
  FLAGSTONE: 2,  // path_flagstone: shrine / lamp / sanctuary stonework
  BANK: 3,       // bank_earth: steep >35 deg earthen/stone banks
  MOSS: 4,       // moss_clover: cool lush hollows and sheltered pockets
});

export type SurfaceId = (typeof SURFACE)[keyof typeof SURFACE];

export const SURFACE_NAMES = Object.freeze([
  'meadow_grass',
  'meadow_path',
  'path_flagstone',
  'bank_earth',
  'moss_clover',
] as const);

export interface BiomePreset {
  id: string;
  bankHeight: number;
  bankVariation: number;
  lipWidth: number;
  valleyRoll: number;
  hillRise: number;
  skirtOuter: number;
  skirtRise: number;
  tileScale: number;
  pathTileScale: number;
  bankTileScale: number;
  albedoLift: number;
  meadowTint: number;
  pathTint: number;
  flagTint: number;
  bankTint: number;
  mossTint: number;
  skirtNearColor: number;
  skirtFarColor: number;
  slopeFlatWalk: number;
  slopeFlatSteep: number;
  [k: string]: any;
}

export type BiomeInput = string | Partial<BiomePreset>;

export const BIOME_PRESETS: Record<string, BiomePreset> = {
  'dawn-meadow': {
    id: 'dawn-meadow',
    bankHeight: 2.35,        // m (>35 deg over 2 m step: atan(2.35/2) = 49.6 deg)
    bankVariation: 0.45,     // organic bank crest ripple
    lipWidth: 2.0,           // flat/rounded shoulder width at top of bank (m)
    valleyRoll: 1.35,        // gentle valley meadow undulation
    hillRise: 9.5,           // outer valley hill rise toward rim (m)
    skirtOuter: 420,         // far skirt radius out past fogFar (m)
    skirtRise: 22,           // distant rolling hills height on skirt (m)
    tileScale: 0.14,         // world metres -> UV (~7.1 m per tile, zero moire)
    pathTileScale: 0.17,     // ~5.9 m per tile on path/flagstone
    bankTileScale: 0.18,     // ~5.5 m per tile on steep banks
    albedoLift: 1.14,        // sun-bleached steppe calibration
    meadowTint: 0xe2dec4,    // sun-bleached dry sage-ochre steppe grass
    pathTint: 0xede4d0,      // dusty pale sandy trail
    flagTint: 0xe6e1d6,      // chalky ancient weathered shrine limestone
    bankTint: 0xcfc7bc,      // weathered pale slate-ochre cliff earth
    mossTint: 0xc9d4c2,      // muted misty lichen-sage hollows
    skirtNearColor: 0x9ea38a,
    skirtFarColor: 0xd0d0c8,
    slopeFlatWalk: 0.78,     // normal->up blend on walkable slopes (<=35 deg) so lit slopes never drop to shade tier
    slopeFlatSteep: 0.48,    // normal->up blend on steep banks
  },
};

export interface GroundedTerrain {
  origin: Vec2Tuple;
  localOrigin: Vec2Tuple;
  levelOrigin: Vec2Tuple;
  size: Vec2Tuple;
  worldSize: Vec2Tuple;
  nX: number;
  nZ: number;
  res: number;
  heights: Float32Array;
  surface: Uint8Array;
  triangulation: 'v00-v11';
  _isWorldOrigin: boolean;
  groundAt: (x: number, z: number) => number;
  groundAtBilinear: (x: number, z: number) => number;
  normalAt: <T extends { set: (x: number, y: number, z: number) => T }>(
    x: number,
    z: number,
    out?: T
  ) => T | Vec3Tuple;
  surfaceAt: (x: number, z: number) => number;
}

export interface TerrainHeightSource {
  origin: Vec2Tuple;
  size: Vec2Tuple;
  res: number;
  heights: Float32Array;
  surface: Uint8Array;
  levelOrigin?: Vec2Tuple;
}

export type GroundTextureKey = 'meadow' | 'path' | 'flagstone' | 'bank' | 'moss';

export interface GroundTextureSet {
  meadow: BaseTexture;
  path: BaseTexture;
  flagstone: BaseTexture;
  bank: BaseTexture;
  moss: BaseTexture;
  _onUpdate?: (k: GroundTextureKey, tex: BaseTexture) => void;
}

export interface TerrainSplatUniforms {
  uTexMeadow: { value: BaseTexture };
  uTexPath: { value: BaseTexture };
  uTexFlag: { value: BaseTexture };
  uTexBank: { value: BaseTexture };
  uTexMoss: { value: BaseTexture };
  uTile: { value: Vector3 };
  uColMeadow: { value: Color3 };
  uColPath: { value: Color3 };
  uColFlag: { value: Color3 };
  uColBank: { value: Color3 };
  uColMoss: { value: Color3 };
  uLift: { value: number };
  uSlopeFlat: { value: Vector2 };
}

export interface BuildTerrainMeshOpts {
  biome?: BiomeInput;
  material?: PBRMaterial;
  textures?: GroundTextureSet | null;
  quality?: QualityTier | string;
  seed?: number;
}

export interface BuiltTerrainMesh {
  terrainMesh: Mesh;
  skirtMesh: Mesh;
  material: PBRMaterial;
  stats: {
    terrainTris: number;
    skirtTris: number;
    drawCalls: number;
  };
}

function resolveBiomePreset(biome: BiomeInput = 'dawn-meadow'): BiomePreset {
  return typeof biome === 'string'
    ? (BIOME_PRESETS[biome] || BIOME_PRESETS['dawn-meadow'])
    : { ...BIOME_PRESETS['dawn-meadow'], ...biome };
}

// ---------------------------------------------------------------- deterministic seeded noise
function hash2(ix: number, iz: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}

export function fbm2(x: number, z: number, seed = 101, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += smooth2(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function pointInPoly(x: number, z: number, poly: ReadonlyArray<readonly number[]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegmentSq(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  const cx = ax + dx * t;
  const cz = az + dz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function distToPoly(x: number, z: number, poly: ReadonlyArray<readonly number[]>): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    best = Math.min(best, distToSegmentSq(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]));
  }
  return Math.sqrt(best);
}

// ---------------------------------------------------------------- heightfield normalization & sampling (exact v00->v11 triangulation)
// Accepts either cell-count schema ({ origin:[wx0,wz0], size:[nx,nz], res, heights })
// OR LD's L1.json schema ({ origin:[lx0,lz0], size:[wM,dM], res, nX, nZ, heights, surface:'grass' }) + levelOrigin [OX,OZ].
export function normalizeTerrain(raw: any, levelOrigin: Vec2Tuple = [0, 0]): GroundedTerrain {
  const res: number = raw.res ?? 2;
  const [OX, OZ] = levelOrigin || [0, 0];
  let nx: number;
  let nz: number;
  if (typeof raw.nX === 'number' && typeof raw.nZ === 'number') {
    nx = raw.nX - 1;
    nz = raw.nZ - 1;
  } else if (raw.size && raw.heights) {
    // Disambiguate size=[nx,nz] (cells) vs size=[w,d] (metres) using exact heights.length
    const [s0, s1] = raw.size;
    if ((s0 + 1) * (s1 + 1) === raw.heights.length) {
      nx = s0;
      nz = s1;
    } else if ((Math.round(s0 / res) + 1) * (Math.round(s1 / res) + 1) === raw.heights.length) {
      nx = Math.round(s0 / res);
      nz = Math.round(s1 / res);
    } else {
      nx = s0;
      nz = s1;
    }
  } else {
    throw new Error('normalizeTerrain: missing size/nX/nZ or heights');
  }

  // If raw.origin is local (typical when nX/nZ present or raw.isLocal) offset by levelOrigin
  const rawOx: number = raw.origin?.[0] ?? 0;
  const rawOz: number = raw.origin?.[1] ?? 0;
  const alreadyWorld = raw._isWorldOrigin || (Math.abs(OX) > 100 && Math.abs(rawOx - OX) < 500);
  const wx0 = alreadyWorld ? rawOx : OX + rawOx;
  const wz0 = alreadyWorld ? rawOz : OZ + rawOz;

  const heights = raw.heights instanceof Float32Array ? raw.heights : Float32Array.from(raw.heights);
  const surface =
    raw.surface instanceof Uint8Array && raw.surface.length === nx * nz ? raw.surface : new Uint8Array(nx * nz);

  const terrain: GroundedTerrain = {
    origin: [wx0, wz0],
    localOrigin: [rawOx, rawOz],
    levelOrigin: [OX, OZ],
    size: [nx, nz],
    worldSize: [nx * res, nz * res],
    nX: nx + 1,
    nZ: nz + 1,
    res,
    heights,
    surface,
    triangulation: 'v00-v11',
    _isWorldOrigin: true,
    groundAt: (x: number, z: number) => sampleHeight(terrain, x, z),
    groundAtBilinear: (x: number, z: number) => sampleHeightBilinear(terrain, x, z),
    normalAt: (x: number, z: number, out?: any) => sampleNormal(terrain, x, z, out),
    surfaceAt: (x: number, z: number) => sampleSurface(terrain, x, z),
  };
  return terrain;
}

export function sampleHeight(terrain: TerrainHeightSource, x: number, z: number): number {
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const gx = clamp((x - x0) / res, 0, nx);
  const gz = clamp((z - z0) / res, 0, nz);
  const ix = Math.min(Math.floor(gx), nx - 1);
  const iz = Math.min(Math.floor(gz), nz - 1);
  const fx = gx - ix;
  const fz = gz - iz;
  const stride = nx + 1;
  const h = terrain.heights;
  const h00 = h[iz * stride + ix];
  const h10 = h[iz * stride + ix + 1];
  const h01 = h[(iz + 1) * stride + ix];
  const h11 = h[(iz + 1) * stride + ix + 1];
  // Exact barycentric interpolation on the v00 -> v11 split (matches buildTerrainMesh to 0.000 m):
  // Tri A (fz >= fx): (v00, v01, v11)
  // Tri B (fx >  fz): (v00, v11, v10)
  if (fz >= fx) {
    return h00 + (h11 - h01) * fx + (h01 - h00) * fz;
  }
  return h00 + (h10 - h00) * fx + (h11 - h10) * fz;
}

// Reference bilinear sampler (identical to sampleHeight on all planar basins & axis-aligned ramps).
export function sampleHeightBilinear(terrain: TerrainHeightSource, x: number, z: number): number {
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const gx = clamp((x - x0) / res, 0, nx);
  const gz = clamp((z - z0) / res, 0, nz);
  const ix = Math.min(Math.floor(gx), nx - 1);
  const iz = Math.min(Math.floor(gz), nz - 1);
  const fx = gx - ix;
  const fz = gz - iz;
  const stride = nx + 1;
  const h = terrain.heights;
  const h00 = h[iz * stride + ix];
  const h10 = h[iz * stride + ix + 1];
  const h01 = h[(iz + 1) * stride + ix];
  const h11 = h[(iz + 1) * stride + ix + 1];
  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
}

export function sampleNormal<T extends { set: (x: number, y: number, z: number) => T }>(
  terrain: TerrainHeightSource,
  x: number,
  z: number,
  out: T
): T;
export function sampleNormal(terrain: TerrainHeightSource, x: number, z: number): Vec3Tuple;
export function sampleNormal<T extends { set: (x: number, y: number, z: number) => T }>(
  terrain: TerrainHeightSource,
  x: number,
  z: number,
  out?: T
): T | Vec3Tuple {
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const gx = clamp((x - x0) / res, 0, nx);
  const gz = clamp((z - z0) / res, 0, nz);
  const ix = Math.min(Math.floor(gx), nx - 1);
  const iz = Math.min(Math.floor(gz), nz - 1);
  const fx = gx - ix;
  const fz = gz - iz;
  const stride = nx + 1;
  const h = terrain.heights;
  const h00 = h[iz * stride + ix];
  const h10 = h[iz * stride + ix + 1];
  const h01 = h[(iz + 1) * stride + ix];
  const h11 = h[(iz + 1) * stride + ix + 1];
  let dhdx: number;
  let dhdz: number;
  if (fz >= fx) {
    dhdx = (h11 - h01) / res;
    dhdz = (h01 - h00) / res;
  } else {
    dhdx = (h10 - h00) / res;
    dhdz = (h11 - h10) / res;
  }
  const nxv = -dhdx;
  const nyv = 1;
  const nzv = -dhdz;
  const inv = 1 / Math.hypot(nxv, nyv, nzv);
  if (out && typeof out.set === 'function') return out.set(nxv * inv, nyv * inv, nzv * inv);
  return [nxv * inv, nyv * inv, nzv * inv];
}

export function sampleSurface(terrain: TerrainHeightSource, x: number, z: number): number {
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const ix = clamp(Math.floor((x - x0) / terrain.res), 0, nx - 1);
  const iz = clamp(Math.floor((z - z0) / terrain.res), 0, nz - 1);
  return terrain.surface[iz * nx + ix];
}

// ---------------------------------------------------------------- heightfield generator from v7 grid (+ optional LD spec)
export function heightfieldFromGrid(def: any, biome: BiomeInput = 'dawn-meadow', opts: any = {}) {
  const preset = resolveBiomePreset(biome);

  const ld = opts.ldSpec || null;
  const seed: number = opts.seed ?? ld?.seed ?? 1071;
  const CELL: number = opts.cell ?? 4;
  const res: number = opts.res ?? 2;

  const rows: string[] = def.rows || [];
  const NX = rows[0]?.length || 1;
  const NZ = rows.length || 1;
  const zc = (NZ - 1) / 2;
  const [OX, OZ]: Vec2Tuple = def.origin || [0, 0];
  const pitChars: string = def.pitChars || '';
  const roofChars: string = def.roofChars ?? 'r^';

  const lx = (cz: number) => (cz - zc) * CELL;
  const lz = (cx: number) => cx * CELL;
  const at = (cx: number, cz: number) => (cz >= 0 && cz < NZ && cx >= 0 && cx < NX ? rows[cz][cx] : '#');
  const walk = (c: string) => c !== '#';
  const solidFloor = (c: string) => walk(c) && !pitChars.includes(c);

  // Collect walkable cells, lamps, W zones, roof cells, start, goal
  const walkCells: { cx: number; cz: number; ch: string; wx: number; wz: number }[] = [];
  const lamps: { x: number; z: number; r: number; kind: string; cx: number; cz: number }[] = [];
  const wZones: RectXZ[] = [];
  const roofCells: { cx: number; cz: number; wx: number; wz: number }[] = [];
  let startPos: Vec2Tuple | null = null;
  let goalPos: Vec2Tuple | null = null;

  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      const ch = at(cx, cz);
      const wx = OX + lx(cz);
      const wz = OZ + lz(cx);
      if (solidFloor(ch)) {
        walkCells.push({ cx, cz, ch, wx, wz });
      }
      if (ch === 'S' || ch === 'L') {
        lamps.push({ x: wx + 1.4, z: wz, r: 4.5, kind: ch === 'S' ? 'shrine' : 'post', cx, cz });
      }
      if (ch === 'S') startPos = [wx, wz];
      if (ch === 'G') goalPos = [wx, wz];
      if (ch === 'W') {
        wZones.push([wx - CELL / 2, wz - CELL / 2, wx + CELL / 2, wz + CELL / 2]);
      }
      if (roofChars.includes(ch)) {
        roofCells.push({ cx, cz, wx, wz });
      }
    }
  }

  // Playable extents in world space
  let minWX = Infinity;
  let maxWX = -Infinity;
  let minWZ = Infinity;
  let maxWZ = -Infinity;
  for (const c of walkCells) {
    minWX = Math.min(minWX, c.wx - CELL / 2);
    maxWX = Math.max(maxWX, c.wx + CELL / 2);
    minWZ = Math.min(minWZ, c.wz - CELL / 2);
    maxWZ = Math.max(maxWZ, c.wz + CELL / 2);
  }
  if (!walkCells.length) {
    minWX = OX - 10;
    maxWX = OX + 10;
    minWZ = OZ;
    maxWZ = OZ + 40;
  }

  // Pad generously around playable area, snapped to exact multiples of `res`
  const padX: number = opts.padX ?? 42;
  const padZ0: number = opts.padZ0 ?? 30;
  const padZ1: number = opts.padZ1 ?? 38;
  const snapDown = (v: number) => Math.floor(v / res) * res;
  const snapUp = (v: number) => Math.ceil(v / res) * res;

  const x0 = snapDown(minWX - padX);
  const x1 = snapUp(maxWX + padX);
  const z0 = snapDown(minWZ - padZ0);
  const z1 = snapUp(maxWZ + padZ1);
  const nx = Math.round((x1 - x0) / res);
  const nz = Math.round((z1 - z0) / res);
  const stride = nx + 1;

  const heights = new Float32Array((nx + 1) * (nz + 1));
  const surface = new Uint8Array(nx * nz);

  // Extra wall footprints (e.g. L1 Spine wall): keep flat y=0 under wall base so walls sit cleanly
  const wallBases: RectXZ[] = [];
  for (const ew of def.extraWalls || []) {
    const halfT = (ew.thick ?? 2) * 0.5 + 0.35;
    for (const seg of ew.segments || []) {
      const [ax, az, bx, bz] = seg;
      wallBases.push([
        OX + Math.min(ax, bx) - halfT,
        OZ + Math.min(az, bz) - 0.5,
        OX + Math.max(ax, bx) + halfT,
        OZ + Math.max(az, bz) + 0.5,
      ]);
    }
  }

  // Open-west tunnel overlook (if tunnelOpenWest, keep west bank low so evening sun visually floods the tunnel)
  const openViews: any[] = [...(opts.openViews || []), ...(ld?.openViews || [])];
  if (def.tunnelOpenWest && roofCells.length) {
    let rz0 = Infinity;
    let rz1 = -Infinity;
    let rxMin = Infinity;
    for (const rc of roofCells) {
      rz0 = Math.min(rz0, rc.wz - CELL / 2);
      rz1 = Math.max(rz1, rc.wz + CELL / 2);
      rxMin = Math.min(rxMin, rc.wx - CELL / 2);
    }
    openViews.push({
      x0,
      x1: rxMin - 0.1,
      z0: rz0 - 8,
      z1: rz1 + 8,
      maxHeight: 0.35,
      dip: -0.65,
      feather: 8,
    });
  }

  // Fast grid-based distance from any world (wx, wz) to nearest walkable 4x4 cell
  const halfC = CELL / 2;
  const distToWalkable = (wx: number, wz: number): number => {
    const fcx = (wz - OZ) / CELL;
    const fcz = (wx - OX) / CELL;
    const cxMin = Math.max(0, Math.floor(fcx) - 10);
    const cxMax = Math.min(NX - 1, Math.ceil(fcx) + 10);
    const czMin = Math.max(0, Math.floor(fcz) - 6);
    const czMax = Math.min(NZ - 1, Math.ceil(fcz) + 6);
    let minD2 = Infinity;
    for (let cx = cxMin; cx <= cxMax; cx++) {
      const cwz = OZ + lz(cx);
      const dz = Math.max(0, Math.abs(wz - cwz) - halfC);
      if (dz * dz >= minD2) continue;
      for (let cz = czMin; cz <= czMax; cz++) {
        if (!solidFloor(at(cx, cz))) continue;
        const cwx = OX + lx(cz);
        const dx = Math.max(0, Math.abs(wx - cwx) - halfC);
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
    if (minD2 === Infinity) {
      for (let i = 0; i < walkCells.length; i++) {
        const c = walkCells[i];
        const dx = Math.max(0, Math.abs(wx - c.wx) - halfC);
        const dz = Math.max(0, Math.abs(wz - c.wz) - halfC);
        const d2 = dx * dx + dz * dz;
        if (d2 < minD2) minD2 = d2;
      }
    }
    return Math.sqrt(minD2);
  };

  // Compute vertex heights
  const distVert = new Float32Array((nx + 1) * (nz + 1));
  const halfSpanX = (x1 - x0) * 0.5;
  const centerX = (x0 + x1) * 0.5;

  for (let iz = 0; iz <= nz; iz++) {
    const wz = z0 + iz * res;
    for (let ix = 0; ix <= nx; ix++) {
      const wx = x0 + ix * res;
      const vi = iz * stride + ix;
      const d = distToWalkable(wx, wz);
      distVert[vi] = d;

      // Exact y = 0 on every walkable non-pit cell and its boundary vertices
      if (d <= 0.001) {
        heights[vi] = 0;
        continue;
      }

      // Keep wall bases (e.g., Spine wall) flat at y = 0 so they never clip with terrain
      let onWallBase = false;
      for (let wbi = 0; wbi < wallBases.length; wbi++) {
        const b = wallBases[wbi];
        if (wx >= b[0] && wx <= b[2] && wz >= b[1] && wz <= b[3]) {
          onWallBase = true;
          break;
        }
      }
      if (onWallBase) {
        heights[vi] = 0;
        continue;
      }

      // Deterministic multi-scale organic valley noise
      const nFine = fbm2(wx * 0.055, wz * 0.055, seed + 13, 3) - 0.5;
      const nMed = fbm2(wx * 0.024, wz * 0.024, seed + 41, 3) - 0.5;
      const nMacro = fbm2(wx * 0.011, wz * 0.011, seed + 89, 2) - 0.5;

      // 1) Steep natural bank (>35 deg): rises from 0 at d=0 to bankH (~2.1-2.6 m) at d=2.0 m
      const bankTarget = preset.bankHeight + nFine * preset.bankVariation * 2.0 + nMed * 0.35;
      const bankRise = smoothstep(0.0, 2.0, d) * bankTarget;

      // 2) Soft flat lip from d=2..4 m so props/hedgerows sit neatly on the bank shoulder
      // 3) Beyond d=4 m, gentle valley meadow terrace that rolls out into soft hills
      const pastLip = smoothstep(3.8, 12.0, d);
      const valleyDip = -0.35 * smoothstep(4.5, 11.0, d) * (1 - smoothstep(14.0, 28.0, d));
      const valleyUndul = pastLip * (nMed * preset.valleyRoll * 2.0 + nMacro * 2.4);

      // Soft hill rise toward valley edges (east/west foothills + north sanctuary amphitheatre)
      const edgeX = clamp((Math.abs(wx - centerX) - 16) / Math.max(1, halfSpanX - 16), 0, 1);
      const northRim = goalPos ? smoothstep(goalPos[1] + 6, z1, wz) : 0;
      const southRim = startPos ? smoothstep(startPos[1] - 12, z0, wz) : 0;
      const rim = Math.max(edgeX * edgeX, northRim * northRim * 0.85, southRim * southRim * 0.45);
      const hills = rim * (preset.hillRise + nMacro * 4.5 + nMed * 2.0);

      let h = bankRise + valleyDip + valleyUndul + hills;

      // Gently cradle the start camera behind S so there's lush ground behind Foto's heels and no wall blocking the camera
      if (startPos) {
        const sdx = Math.abs(wx - startPos[0]);
        const sdz = startPos[1] - wz; // positive behind start
        if (sdz > 0 && sdz < 16 && sdx < 10) {
          const kCam = (1 - smoothstep(3.5, 10, sdx)) * (1 - smoothstep(5, 16, sdz));
          const gentleBack = smoothstep(2.0, 14.0, sdz) * 1.4 + nFine * 0.15;
          h = h * (1 - kCam) + gentleBack * kCam;
        }
      }

      // Open-view zones (e.g. west side of evening tunnel so low sunset pours cleanly into the tunnel)
      for (let oi = 0; oi < openViews.length; oi++) {
        const ov = openViews[oi];
        const f = ov.feather ?? 6;
        const kx = smoothstep(ov.x0 - f, ov.x0, wx) * (1 - smoothstep(ov.x1, ov.x1 + f, wx));
        const kz = smoothstep(ov.z0 - f, ov.z0, wz) * (1 - smoothstep(ov.z1, ov.z1 + f, wz));
        const k = kx * kz;
        if (k > 0.001) {
          const target = (ov.dip ?? -0.5) * smoothstep(2.0, 10.0, d) + nMed * 0.55;
          const clamped = Math.min(ov.maxHeight ?? 0.4, Math.max(-1.2, target));
          h = h * (1 - k) + clamped * k;
        }
      }

      heights[vi] = +h.toFixed(4);
    }
  }

  // Apply explicit LD spec overrides (areas + point heightOverrides) if provided
  if (ld) {
    if (Array.isArray(ld.areas)) {
      for (const area of ld.areas) {
        if (!Array.isArray(area.polygon) || area.polygon.length < 3 || typeof area.height !== 'number') continue;
        const blend = area.blend ?? 4;
        for (let iz = 0; iz <= nz; iz++) {
          const wz = z0 + iz * res;
          for (let ix = 0; ix <= nx; ix++) {
            const wx = x0 + ix * res;
            const vi = iz * stride + ix;
            if (distVert[vi] <= 0.001 && area.height !== 0 && !area.overrideWalkable) continue;
            if (pointInPoly(wx, wz, area.polygon)) {
              heights[vi] = area.height;
            } else if (blend > 0) {
              const dp = distToPoly(wx, wz, area.polygon);
              if (dp < blend) {
                const k = 1 - smoothstep(0, blend, dp);
                heights[vi] = heights[vi] * (1 - k) + area.height * k;
              }
            }
          }
        }
      }
    }
    if (Array.isArray(ld.heightOverrides)) {
      for (const ov of ld.heightOverrides) {
        const r = ov.radius ?? 6;
        const bl = ov.blend ?? 4;
        for (let iz = 0; iz <= nz; iz++) {
          const wz = z0 + iz * res;
          for (let ix = 0; ix <= nx; ix++) {
            const wx = x0 + ix * res;
            const vi = iz * stride + ix;
            const dist = Math.hypot(wx - ov.x, wz - ov.z);
            if (dist < r + bl) {
              const k = 1 - smoothstep(r, r + bl, dist);
              heights[vi] = heights[vi] * (1 - k) + ov.height * k;
            }
          }
        }
      }
    }
  }

  // Assign surface IDs per heightfield cell
  const parseSurface = (s: number | string): number => {
    if (typeof s === 'number') return clamp(s | 0, 0, 4);
    const idx = (SURFACE_NAMES as readonly string[]).indexOf(s);
    return idx >= 0 ? idx : SURFACE.MEADOW;
  };

  for (let iz = 0; iz < nz; iz++) {
    const wz = z0 + (iz + 0.5) * res;
    for (let ix = 0; ix < nx; ix++) {
      const wx = x0 + (ix + 0.5) * res;
      const ci = iz * nx + ix;

      const h00 = heights[iz * stride + ix];
      const h10 = heights[iz * stride + ix + 1];
      const h01 = heights[(iz + 1) * stride + ix];
      const h11 = heights[(iz + 1) * stride + ix + 1];
      const maxDiff = Math.max(
        Math.abs(h10 - h00),
        Math.abs(h01 - h00),
        Math.abs(h11 - h10),
        Math.abs(h11 - h01)
      );
      const slopeTan = maxDiff / res; // tan(35 deg) = 0.70

      // Check which grid cell this heightfield cell center falls in
      const gcx = Math.round((wz - OZ) / CELL);
      const gcz = Math.round((wx - OX) / CELL);
      const inGrid = gcx >= 0 && gcx < NX && gcz >= 0 && gcz < NZ;
      const ch = inGrid ? at(gcx, gcz) : '#';

      if (solidFloor(ch)) {
        // Walkable ground: flagstone at shrines/lamps/tunnel/goal, worn earth path elsewhere
        let nearLampPlaza = false;
        for (let li = 0; li < lamps.length; li++) {
          const lp = lamps[li];
          const dx = wx - (lp.x - 1.4);
          const dz = wz - lp.z;
          if (dx * dx + dz * dz <= 3.4 * 3.4) {
            nearLampPlaza = true;
            break;
          }
        }
        const nearGoal = goalPos && Math.hypot(wx - goalPos[0], wz - goalPos[1]) <= 6.2;
        if (nearLampPlaza || nearGoal || roofChars.includes(ch)) {
          surface[ci] = SURFACE.FLAGSTONE;
        } else {
          // Wide meadow clearings (r2_hedges / r5_bloom): central worn path + soft grassy fringes
          const distCenter = Math.abs(wx - OX);
          if (distCenter > 5.8 && ch === '.') {
            surface[ci] = SURFACE.MEADOW;
          } else {
            surface[ci] = SURFACE.PATH;
          }
        }
      } else if (slopeTan > 0.52) {
        surface[ci] = SURFACE.BANK;
      } else {
        // Valley meadow with organic moss hollows in low/sheltered pockets
        const nMoss = fbm2(wx * 0.045, wz * 0.045, seed + 313, 3);
        const hAvg = 0.25 * (h00 + h10 + h01 + h11);
        if (nMoss > 0.62 && hAvg < 4.8) {
          surface[ci] = SURFACE.MOSS;
        } else {
          surface[ci] = SURFACE.MEADOW;
        }
      }

      // LD area surface overrides
      if (ld && Array.isArray(ld.areas)) {
        for (const area of ld.areas) {
          if (area.surface != null && Array.isArray(area.polygon) && pointInPoly(wx, wz, area.polygon)) {
            surface[ci] = parseSurface(area.surface);
          }
        }
      }
    }
  }

  // Playable bounds polygon (clockwise outer envelope of walkable area, or LD override)
  const bounds: Vec2Tuple[] =
    ld && Array.isArray(ld.bounds) && ld.bounds.length >= 3
      ? ld.bounds
      : [
          [minWX, minWZ],
          [maxWX, minWZ],
          [maxWX, maxWZ],
          [minWX, maxWZ],
        ];

  // Metadata: room footprints, path spline, and bank-lip edge markers
  const footprints = (def.rooms || []).map((rm: any) => {
    const r: RectXZ = rm.cellRect
      ? [
          OX + lx(rm.cellRect[1]) - halfC,
          OZ + lz(rm.cellRect[0]) - halfC,
          OX + lx(rm.cellRect[3]) + halfC,
          OZ + lz(rm.cellRect[2]) + halfC,
        ]
      : rm.rect
        ? [OX + rm.rect[0], OZ + rm.rect[1], OX + rm.rect[2], OZ + rm.rect[3]]
        : [minWX, minWZ, maxWX, maxWZ];
    return {
      id: rm.id,
      role: rm.role || 'default',
      biome: preset.id,
      rect: r,
      polygon: [
        [r[0], r[1]],
        [r[2], r[1]],
        [r[2], r[3]],
        [r[0], r[3]],
      ] as Vec2Tuple[],
    };
  });

  // Path spline along walkable corridor spine (one point per 2 grid columns)
  const pathSpline: Vec3Tuple[] = [];
  if (ld && Array.isArray(ld.pathSplines) && ld.pathSplines[0]?.points?.length) {
    for (const p of ld.pathSplines[0].points) pathSpline.push([p[0], p[1] ?? 0, p[2]]);
  } else {
    for (let cx = 0; cx < NX; cx += 2) {
      let sx = 0;
      let cnt = 0;
      for (let cz = 0; cz < NZ; cz++) {
        if (solidFloor(at(cx, cz))) {
          sx += OX + lx(cz);
          cnt++;
        }
      }
      if (cnt > 0) {
        const px = sx / cnt;
        const pz = OZ + lz(cx);
        pathSpline.push([+px.toFixed(2), 0, +pz.toFixed(2)]);
      }
    }
    if (goalPos) pathSpline.push([goalPos[0], 0, goalPos[1]]);
  }

  // Edge markers on '#' cells directly bordering walkable floor (for hedging/edging stones/fences)
  const edgeMarkers: { x: number; y: number; z: number; nx: number; nz: number; roomId: string | null }[] = [];
  const dirs: Vec2Tuple[] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let cx = 0; cx < NX; cx++) {
    for (let cz = 0; cz < NZ; cz++) {
      if (at(cx, cz) !== '#') continue;
      let ox = 0;
      let oz = 0;
      let hits = 0;
      for (const [dcx, dcz] of dirs) {
        if (solidFloor(at(cx + dcx, cz + dcz))) {
          ox -= dcz; // outward from walkable toward '#'
          oz -= dcx;
          hits++;
        }
      }
      if (hits > 0) {
        const len = Math.hypot(ox, oz) || 1;
        const wx = OX + lx(cz);
        const wz = OZ + lz(cx);
        const wy = sampleHeight({ origin: [x0, z0], size: [nx, nz], res, heights, surface }, wx, wz);
        let roomId: string | null = null;
        for (const fp of footprints) {
          if (wz >= fp.rect[1] - CELL && wz <= fp.rect[3] + CELL) {
            roomId = fp.id;
            break;
          }
        }
        edgeMarkers.push({
          x: wx,
          y: +wy.toFixed(3),
          z: wz,
          nx: +(ox / len).toFixed(3),
          nz: +(oz / len).toFixed(3),
          roomId,
        });
      }
    }
  }

  const terrain = normalizeTerrain(
    { origin: [x0, z0], size: [nx, nz], res, heights, surface, _isWorldOrigin: true },
    [OX, OZ]
  );
  const meta = {
    biome: preset.id,
    triangulation: 'v00-v11' as const,
    surfaceIds: { ...SURFACE },
    footprints,
    pathSpline,
    edgeMarkers,
    lamps,
    wZones,
    startPos,
    goalPos,
    playableRect: [minWX, minWZ, maxWX, maxWZ] as RectXZ,
  };

  return { terrain, bounds, meta };
}

// ---------------------------------------------------------------- exact terrain from LD JSON spec (e.g. L1.json)
// Preserves spec.terrain.heights verbatim (zero height edits, exact 5,781 vertices for L1).
// Derives the 5-surface Uint8Array splat map, playable bounds, edge markers, steep-bank dressing slots,
// and sight-line corridors directly from L1.json's areas/paths/rooms/nav/lamps/zones/walls.
export function terrainFromSpec(spec: any, biome: BiomeInput = 'dawn-meadow', opts: any = {}) {
  const preset = resolveBiomePreset(biome);

  const seed: number = opts.seed ?? 1071;
  const [OX, OZ]: Vec2Tuple = spec.origin || [0, 0];
  const terrain = normalizeTerrain(spec.terrain, [OX, OZ]);
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const stride = nx + 1;
  const heights = terrain.heights;
  const surface = terrain.surface;

  // Convert local bounds.walkable polygon to world XZ
  const localWalk = Array.isArray(spec.bounds?.walkable)
    ? spec.bounds.walkable
    : Array.isArray(spec.bounds)
      ? spec.bounds
      : null;
  const bounds: Vec2Tuple[] = localWalk
    ? localWalk.map((p: number[]) => [OX + p[0], OZ + p[1]] as Vec2Tuple)
    : [
        [x0 + 12, z0 + 10],
        [x0 + nx * res - 12, z0 + 10],
        [x0 + nx * res - 12, z0 + nz * res - 10],
        [x0 + 12, z0 + nz * res - 10],
      ];

  let minWX = Infinity;
  let maxWX = -Infinity;
  let minWZ = Infinity;
  let maxWZ = -Infinity;
  for (const [bx, bz] of bounds) {
    minWX = Math.min(minWX, bx);
    maxWX = Math.max(maxWX, bx);
    minWZ = Math.min(minWZ, bz);
    maxWZ = Math.max(maxWZ, bz);
  }

  // Collect world-space lamps (startLamp + lamps)
  const lamps: { x: number; z: number; r: number; kind: string; name: string; start?: boolean; goal?: boolean }[] = [];
  if (spec.startLamp) {
    lamps.push({
      x: OX + spec.startLamp.x,
      z: OZ + spec.startLamp.z,
      r: spec.startLamp.r ?? 4.5,
      kind: spec.startLamp.kind || 'shrine',
      name: spec.startLamp.name || 'Dawn Shrine',
      start: true,
    });
  }
  let goalPos: Vec2Tuple | null = null;
  for (const lp of spec.lamps || []) {
    const entry = {
      x: OX + lp.x,
      z: OZ + lp.z,
      r: lp.r ?? 4.5,
      kind: lp.kind || 'post',
      name: lp.name || 'Lamp',
      goal: !!lp.goal,
    };
    lamps.push(entry);
    if (lp.goal) goalPos = [entry.x, entry.z];
  }
  const startPos: Vec2Tuple = spec.spawn
    ? [OX + spec.spawn.x, OZ + spec.spawn.z]
    : lamps[0]
      ? [lamps[0].x, lamps[0].z]
      : [OX, OZ + 11.2];
  if (!goalPos && lamps.length) {
    const last = lamps[lamps.length - 1];
    goalPos = [last.x, last.z];
  }

  // Collect umbral W zones (world XZ rects [x0,z0,x1,z1])
  const wZones: RectXZ[] = [];
  for (const zn of spec.zones || []) {
    const sh = zn.shape;
    if (!sh) continue;
    if (sh.type === 'box') {
      const cx = OX + sh.x;
      const cz = OZ + sh.z;
      wZones.push([cx - sh.w * 0.5, cz - sh.d * 0.5, cx + sh.w * 0.5, cz + sh.d * 0.5]);
    }
  }

  // Collect wall segments in world XZ (excluding deep-ridge westEscarpment for surface/clear checks)
  const wallSegs: {
    id: string;
    occlude: boolean;
    height: number;
    thick: number;
    ax: number;
    az: number;
    bx: number;
    bz: number;
  }[] = [];
  for (const wl of spec.walls || []) {
    for (const seg of wl.segments || []) {
      wallSegs.push({
        id: wl.id,
        occlude: wl.occlude !== false,
        height: wl.height ?? 3,
        thick: wl.thick ?? 1.6,
        ax: OX + seg[0],
        az: OZ + seg[1],
        bx: OX + seg[2],
        bz: OZ + seg[3],
      });
    }
  }

  // Interactable pads (world XZ)
  const acts = (spec.acts || []).map((a: any) => ({
    ...a,
    wx: OX + a.x,
    wz: OZ + a.z,
  }));

  // Build world-space path spline (use opts.pathSpline local coords if provided, else derive from L1.json waypoints/nav)
  const defaultLocalSpline: Vec2Tuple[] = opts.pathSpline || [
    [0, 10],     // Dawn Shrine
    [0, 35.5],   // Meadow Brook south
    [0, 38.8],   // Meadow Brook north
    [0, 47.0],   // Fallen Oak Log 1
    [1.8, 59.5], // Pasture Latch
    [0, 62.0],   // Pasture Gate
    [0, 71.0],   // Cairn Eave shadow
    [0, 82.0],   // Stile Lamp
    [-2.5, 96],  // Spine west sunlit lane
    [-2.5, 118],
    [0, 135.0],  // Spinegate Lamp
    [5.0, 144],  // Umbral Intro east bypass
    [0, 152.0],  // Cloud intro wait
    [5.5, 163],  // Inked Crossing east weave
    [0, 167.0],  // Oak Log 2
    [-5.5, 171], // Inked Crossing west weave
    [0, 178.0],  // Hedgewatch Lamp
    [-1.5, 184], // Sluice Drift approach
    [0, 198.0],  // Sluice Gate
    [0, 210.0],  // Crestwatch Lamp
    [4.2, 220],  // Two-Sun Basin east lane
    [0, 229.0],  // Lee Monolith sanctuary
    [-4.2, 238], // Two-Sun Basin west lane
    [0, 246.0],  // Bloom Knoll hop
    [0, 254.0],  // First Bloom shrine
  ];
  const pathSpline: Vec3Tuple[] = defaultLocalSpline.map(([lx, lz]) => {
    const wx = OX + lx;
    const wz = OZ + lz;
    return [wx, +sampleHeight(terrain, wx, wz).toFixed(3), wz];
  });

  // Optional side spur path to Sluice Bell (-7.5, 192) & Brook/Knoll walk-out ramps
  const spurSegs: Vec2Tuple[][] = [
    [
      [OX - 1.5, OZ + 184],
      [OX - 7.5, OZ + 186.5],
      [OX - 7.5, OZ + 192],
      [OX - 4.0, OZ + 195.5],
      [OX, OZ + 198],
    ],
    [
      [OX + 2.5, OZ + 242],
      [OX + 6.5, OZ + 244],
      [OX + 4.5, OZ + 248],
      [OX, OZ + 251],
    ],
  ];

  const distToPath = (wx: number, wz: number): number => {
    let bestSq = Infinity;
    for (let i = 0; i < pathSpline.length - 1; i++) {
      const a = pathSpline[i];
      const b = pathSpline[i + 1];
      const d2 = distToSegmentSq(wx, wz, a[0], a[2], b[0], b[2]);
      if (d2 < bestSq) bestSq = d2;
    }
    for (const spur of spurSegs) {
      for (let i = 0; i < spur.length - 1; i++) {
        const d2 = distToSegmentSq(wx, wz, spur[i][0], spur[i][1], spur[i + 1][0], spur[i + 1][1]);
        if (d2 < bestSq) bestSq = d2;
      }
    }
    return Math.sqrt(bestSq);
  };

  // Assign 5-surface splat IDs per heightfield cell directly from L1.json geometry & slopes
  const steepBanks: { x: number; y: number; z: number; slopeTan: number }[] = [];
  for (let iz = 0; iz < nz; iz++) {
    const wz = z0 + (iz + 0.5) * res;
    const lz = wz - OZ;
    for (let ix = 0; ix < nx; ix++) {
      const wx = x0 + (ix + 0.5) * res;
      const lx = wx - OX;
      const ci = iz * nx + ix;

      const h00 = heights[iz * stride + ix];
      const h10 = heights[iz * stride + ix + 1];
      const h01 = heights[(iz + 1) * stride + ix];
      const h11 = heights[(iz + 1) * stride + ix + 1];
      const hAvg = 0.25 * (h00 + h10 + h01 + h11);
      const maxDiff = Math.max(
        Math.abs(h10 - h00),
        Math.abs(h01 - h00),
        Math.abs(h11 - h10),
        Math.abs(h11 - h01)
      );
      const slopeTan = maxDiff / res; // tan(20 deg) = 0.364, tan(30 deg) = 0.577

      // 1) Lamp plazas, Bloom Knoll shrine terrace, Lee Monolith sanctuary & interactable pads -> FLAGSTONE
      let isFlag = false;
      for (let li = 0; li < lamps.length; li++) {
        const lp = lamps[li];
        const rad = lp.goal ? 6.2 : lp.start ? 4.4 : 3.4;
        const dx = wx - lp.x;
        const dz = wz - lp.z;
        if (dx * dx + dz * dz <= rad * rad) {
          isFlag = true;
          break;
        }
      }
      if (!isFlag) {
        for (const a of acts) {
          if (Math.hypot(wx - a.wx, wz - a.wz) <= 2.3) {
            isFlag = true;
            break;
          }
        }
      }
      // Mid-basin Lee Sanctuary pad at (0, 229) & Bloom Knoll front step terrace
      if (!isFlag && Math.hypot(lx - 0, lz - 229) <= 2.6) isFlag = true;
      if (!isFlag && lz >= 246 && lz <= 258 && Math.abs(lx) <= 6.2 && hAvg >= 4.2) isFlag = true;

      // 2) Brook bed & Sluice Ditch bed -> MOSS (cool lush wet hollow contrasting warm path)
      const inBrook = lz >= 35.5 && lz <= 38.6 && Math.abs(lx) <= 10.5 && hAvg < 0.68;
      const inDitch = lz >= 188.5 && lz <= 191.6 && lx >= -12.5 && lx <= -4.5 && hAvg < 2.65;

      // 3) Steep escarpment / valley banks / cliff lips -> BANK
      const isSteep = slopeTan > 0.38;
      const inWalkable = pointInPoly(wx, wz, bounds);
      const dBound = distToPoly(wx, wz, bounds);

      if (isFlag && !isSteep) {
        surface[ci] = SURFACE.FLAGSTONE;
      } else if (inBrook || inDitch) {
        surface[ci] = SURFACE.MOSS;
      } else if (isSteep) {
        surface[ci] = SURFACE.BANK;
        if (!inWalkable && slopeTan > 0.44 && dBound < 14 && (ix + iz) % 2 === 0) {
          steepBanks.push({ x: wx, y: +hAvg.toFixed(3), z: wz, slopeTan: +slopeTan.toFixed(3) });
        }
      } else if (inWalkable) {
        // Walkable valley floor: crisp warm worn footpath + soft sunlit meadow shoulders
        const dPath = distToPath(wx, wz);
        const pathW = lz >= 86 && lz <= 136 ? 2.15 : 2.35;
        if (dPath <= pathW) {
          surface[ci] = SURFACE.PATH;
        } else if (lz >= 206 && lz <= 246 && fbm2(wx * 0.08, wz * 0.08, seed + 61, 2) > 0.64) {
          // Rocky basalt-meadow hints in Act 3 Two-Sun Basin
          surface[ci] = SURFACE.BANK;
        } else {
          surface[ci] = SURFACE.MEADOW;
        }
      } else {
        // Outer valley hills & meadows: lush grass with mossy hollows in sheltered pockets
        const nMoss = fbm2(wx * 0.048, wz * 0.048, seed + 313, 3);
        if (nMoss > 0.63 && hAvg < 6.5) {
          surface[ci] = SURFACE.MOSS;
        } else {
          surface[ci] = SURFACE.MEADOW;
        }
      }
    }
  }

  // Sample edge markers along bounds.walkable perimeter (outward normal pointing away from playable interior)
  const edgeMarkers: { x: number; y: number; z: number; nx: number; nz: number; lip: number }[] = [];
  for (let i = 0; i < bounds.length; i++) {
    const a = bounds[i];
    const b = bounds[(i + 1) % bounds.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(segLen / 4));
    // Candidate outward normal (test which side is outside polygon)
    const tx = (b[0] - a[0]) / (segLen || 1);
    const tz = (b[1] - a[1]) / (segLen || 1);
    let nxOut = tz;
    let nzOut = -tx;
    const mx = 0.5 * (a[0] + b[0]);
    const mz = 0.5 * (a[1] + b[1]);
    if (pointInPoly(mx + nxOut * 1.0, mz + nzOut * 1.0, bounds)) {
      nxOut = -nxOut;
      nzOut = -nzOut;
    }
    for (let s = 0; s < steps; s++) {
      const u = (s + 0.5) / steps;
      const wx = a[0] + (b[0] - a[0]) * u;
      const wz = a[1] + (b[1] - a[1]) * u;
      const wy = sampleHeight(terrain, wx, wz);
      edgeMarkers.push({
        x: +wx.toFixed(2),
        y: +wy.toFixed(3),
        z: +wz.toFixed(2),
        nx: +nxOut.toFixed(3),
        nz: +nzOut.toFixed(3),
        lip: spec.bounds?.lips ?? 0.5,
      });
    }
  }

  const footprints = (spec.rooms || []).map((rm: any) => {
    const r: RectXZ = rm.rect
      ? [OX + rm.rect[0], OZ + rm.rect[1], OX + rm.rect[2], OZ + rm.rect[3]]
      : [minWX, minWZ, maxWX, maxWZ];
    return {
      id: rm.id,
      role: rm.role || 'default',
      counterSunMode: rm.counterSunMode || 'hidden',
      biome: preset.id,
      rect: r,
      polygon: [
        [r[0], r[1]],
        [r[2], r[1]],
        [r[2], r[3]],
        [r[0], r[3]],
      ] as Vec2Tuple[],
    };
  });

  // First Bloom golden beacon sight lines (must remain unobstructed by dressing/groundcover)
  const bloomTarget: Vec3Tuple = goalPos
    ? [goalPos[0], sampleHeight(terrain, goalPos[0], goalPos[1]) + 3.5, goalPos[1]]
    : [OX, 8.0, OZ + 254];
  const sightLines = [10, 82, 210].map((lz) => ({
    from: [OX, sampleHeight(terrain, OX, OZ + lz) + 1.6, OZ + lz] as Vec3Tuple,
    to: bloomTarget,
    corridorHalfWidth: 4.5,
  }));

  const meta = {
    biome: preset.id,
    source: 'ld-json' as const,
    levelId: spec.id || 'v7-first-light',
    triangulation: 'v00-v11' as const,
    surfaceIds: { ...SURFACE },
    footprints,
    pathSpline,
    edgeMarkers,
    steepBanks,
    walkablePoly: bounds,
    lamps,
    acts,
    wZones,
    wallSegs,
    startPos,
    goalPos,
    sightLines,
    playableRect: [minWX, minWZ, maxWX, maxWZ] as RectXZ,
    cliffLip: spec.bounds?.lips ?? 0.5,
  };

  return { terrain, bounds, meta };
}

// ---------------------------------------------------------------- procedural fallback textures (64x64 RawTexture + async WebP load)
function makeFallbackTex(scene: Scene, hex: number, grain = 12, aniso = 4): RawTexture {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  const c = hexToColor3(hex);
  const r0 = Math.round(c.r * 255);
  const g0 = Math.round(c.g * 255);
  const b0 = Math.round(c.b * 255);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = (hash2(x, y, hex & 0xffff) - 0.5) * grain * 2;
      const i = (y * S + x) * 4;
      data[i] = clamp(Math.round(r0 + n), 0, 255);
      data[i + 1] = clamp(Math.round(g0 + n), 0, 255);
      data[i + 2] = clamp(Math.round(b0 + n), 0, 255);
      data[i + 3] = 255;
    }
  }
  const t = RawTexture.CreateRGBATexture(data, S, S, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = `terrainFallback_${hex.toString(16)}`;
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = aniso;
  t.gammaSpace = true;
  return t;
}

export function loadGroundTextures(
  scene: Scene,
  baseUrl = 'assets/worlds/tex/',
  quality: QualityTier | string = 'high'
): GroundTextureSet {
  const aniso = quality === 'high' ? 4 : 2;
  const fallbacks: Record<GroundTextureKey, number> = {
    meadow: 0x99b878,
    path: 0xc9b998,
    flagstone: 0xc2beb2,
    bank: 0x9d8d84,
    moss: 0x7ea888,
  };
  const files: Record<GroundTextureKey, string> = {
    meadow: 'meadow_grass.webp',
    path: 'meadow_path.webp',
    flagstone: 'path_flagstone.webp',
    bank: 'bank_earth.webp',
    moss: 'moss_clover.webp',
  };

  const keys: GroundTextureKey[] = ['meadow', 'path', 'flagstone', 'bank', 'moss'];
  const out = {} as GroundTextureSet;

  for (const k of keys) {
    const fb = makeFallbackTex(scene, fallbacks[k], 14, aniso);
    out[k] = fb;
    try {
      const url = `${baseUrl}${files[k]}`;
      const loaded = new Texture(
        url,
        scene,
        false, // generate mipmaps
        true,  // invertY
        Texture.TRILINEAR_SAMPLINGMODE,
        () => {
          loaded.wrapU = Texture.WRAP_ADDRESSMODE;
          loaded.wrapV = Texture.WRAP_ADDRESSMODE;
          loaded.anisotropicFilteringLevel = aniso;
          loaded.gammaSpace = true;
          out[k] = loaded;
          if (out._onUpdate) out._onUpdate(k, loaded);
        },
        () => {
          // Keep 64x64 procedural fallback silently if offline or missing file
          loaded.dispose();
        }
      );
      loaded.wrapU = Texture.WRAP_ADDRESSMODE;
      loaded.wrapV = Texture.WRAP_ADDRESSMODE;
      loaded.anisotropicFilteringLevel = aniso;
      loaded.gammaSpace = true;
    } catch (_) {
      // Keep fallback silently
    }
  }
  return out;
}

// ---------------------------------------------------------------- slope-aware 5-surface PBR splat MaterialPluginBase
// Runs at priority 150 (before EvilTint / Rim / Wind plugins) so v7fx.evilTint.patch(mat)
// composes cleanly on top of the splatted ground albedo, while Babylon PBR automatically
// provides directional sun, hemisphere sky, point lamps, shadow maps, fog, and ACES tone mapping.
export class TerrainSplatPlugin extends MaterialPluginBase {
  uniforms: TerrainSplatUniforms;

  constructor(material: Material, uniforms?: TerrainSplatUniforms) {
    super(material, 'LumenTerrainSplat', 150, { LUMEN_TERRAIN_SPLAT: true });
    this.uniforms = uniforms as TerrainSplatUniforms;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    (target as TerrainSplatPlugin).uniforms = this.uniforms;
  }

  override getClassName(): string {
    return 'LumenTerrainSplatPlugin';
  }

  override getAttributes(attributes: string[]): void {
    attributes.push('aSplat', 'aSlope');
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('uTexMeadow', 'uTexPath', 'uTexFlag', 'uTexBank', 'uTexMoss');
  }

  override hasTexture(texture: BaseTexture): boolean {
    const u = this.uniforms;
    return (
      u.uTexMeadow.value === texture ||
      u.uTexPath.value === texture ||
      u.uTexFlag.value === texture ||
      u.uTexBank.value === texture ||
      u.uTexMoss.value === texture
    );
  }

  override getActiveTextures(activeTextures: BaseTexture[]): void {
    const u = this.uniforms;
    activeTextures.push(
      u.uTexMeadow.value,
      u.uTexPath.value,
      u.uTexFlag.value,
      u.uTexBank.value,
      u.uTexMoss.value
    );
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uTile', size: 3, type: 'vec3' },
        { name: 'uColMeadow', size: 3, type: 'vec3' },
        { name: 'uColPath', size: 3, type: 'vec3' },
        { name: 'uColFlag', size: 3, type: 'vec3' },
        { name: 'uColBank', size: 3, type: 'vec3' },
        { name: 'uColMoss', size: 3, type: 'vec3' },
        { name: 'uLift', size: 1, type: 'float' },
        { name: 'uSlopeFlat', size: 2, type: 'vec2' },
      ],
      fragment: /* glsl */ `
        #ifdef LUMEN_TERRAIN_SPLAT
          uniform vec3 uTile;
          uniform vec3 uColMeadow;
          uniform vec3 uColPath;
          uniform vec3 uColFlag;
          uniform vec3 uColBank;
          uniform vec3 uColMoss;
          uniform float uLift;
          uniform vec2 uSlopeFlat;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer, scene: Scene): void {
    const u = this.uniforms;
    uniformBuffer.updateVector3('uTile', u.uTile.value);
    uniformBuffer.updateColor3('uColMeadow', u.uColMeadow.value);
    uniformBuffer.updateColor3('uColPath', u.uColPath.value);
    uniformBuffer.updateColor3('uColFlag', u.uColFlag.value);
    uniformBuffer.updateColor3('uColBank', u.uColBank.value);
    uniformBuffer.updateColor3('uColMoss', u.uColMoss.value);
    uniformBuffer.updateFloat('uLift', u.uLift.value);
    uniformBuffer.updateFloat2('uSlopeFlat', u.uSlopeFlat.value.x, u.uSlopeFlat.value.y);

    if (scene.texturesEnabled) {
      uniformBuffer.setTexture('uTexMeadow', u.uTexMeadow.value);
      uniformBuffer.setTexture('uTexPath', u.uTexPath.value);
      uniformBuffer.setTexture('uTexFlag', u.uTexFlag.value);
      uniformBuffer.setTexture('uTexBank', u.uTexBank.value);
      uniformBuffer.setTexture('uTexMoss', u.uTexMoss.value);
    }
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: /* glsl */ `
          #ifdef LUMEN_TERRAIN_SPLAT
            attribute vec4 aSplat;
            attribute float aSlope;
            varying vec4 vSplat;
            varying float vSlope;
          #endif
        `,
        CUSTOM_VERTEX_MAIN_END: /* glsl */ `
          #ifdef LUMEN_TERRAIN_SPLAT
            vSplat = aSplat;
            vSlope = aSlope;
          #endif
        `,
      };
    }

    if (shaderType === 'fragment') {
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
          #ifdef LUMEN_TERRAIN_SPLAT
            uniform sampler2D uTexMeadow;
            uniform sampler2D uTexPath;
            uniform sampler2D uTexFlag;
            uniform sampler2D uTexBank;
            uniform sampler2D uTexMoss;
            varying vec4 vSplat;
            varying float vSlope;

            float ltHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float ltNoise(vec2 p) {
              vec2 i = floor(p), f = fract(p);
              f = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(ltHash(i), ltHash(i + vec2(1.0, 0.0)), f.x),
                mix(ltHash(i + vec2(0.0, 1.0)), ltHash(i + vec2(1.0, 1.0)), f.x),
                f.y
              );
            }
          #endif
        `,
        CUSTOM_FRAGMENT_UPDATE_ALBEDO: /* glsl */ `
          #ifdef LUMEN_TERRAIN_SPLAT
            {
              vec2 wp = vPositionW.xz;
              // Subtle macro painterly variation (low contrast so sunlit/shade tiers stay tight)
              float macro = ltNoise(wp * 0.032) * 0.10 - 0.05;

              vec2 uvM = wp * uTile.x;
              vec2 uvP = wp * uTile.y;

              // Triplanar / steep-slope UV fix for banks so vertical cuts never stretch
              #ifdef NORMAL
                vec3 wn = abs(normalize(vNormalW));
              #else
                vec3 wn = vec3(0.0, 1.0, 0.0);
              #endif
              vec2 uvBankSide = (wn.x > wn.z)
                ? vec2(vPositionW.z, vPositionW.y) * uTile.z
                : vec2(vPositionW.x, vPositionW.y) * uTile.z;
              vec2 uvBankTop = wp * uTile.z;
              float sideMix = smoothstep(0.16, 0.45, vSlope);

              vec3 cMeadow = toLinearSpace(texture2D(uTexMeadow, uvM).rgb) * uColMeadow;
              vec3 cPath   = toLinearSpace(texture2D(uTexPath,   uvP).rgb) * uColPath;
              vec3 cFlag   = toLinearSpace(texture2D(uTexFlag,   uvP * 0.92).rgb) * uColFlag;
              vec3 cBank   = mix(
                toLinearSpace(texture2D(uTexBank, uvBankTop).rgb),
                toLinearSpace(texture2D(uTexBank, uvBankSide).rgb),
                sideMix
              ) * uColBank;
              vec3 cMoss   = toLinearSpace(texture2D(uTexMoss,   uvM * 1.15).rgb) * uColMoss;

              // Splat weights: aSplat = (path, flagstone, bank, moss), meadow = remainder
              float wPath = vSplat.x;
              float wFlag = vSplat.y;
              float wBank = max(vSplat.z, smoothstep(0.24, 0.46, vSlope) * (1.0 - wFlag));
              float wMoss = vSplat.w * (1.0 - wBank * 0.7);
              float wSum = wPath + wFlag + wBank + wMoss;
              float wMeadow = max(0.0, 1.0 - wSum);
              float invTot = 1.0 / max(1e-4, wMeadow + wSum);

              vec3 col = (cMeadow * wMeadow + cPath * wPath + cFlag * wFlag + cBank * wBank + cMoss * wMoss) * invTot;
              // Keep walkable path subtly warmer & cleaner against surrounding meadow
              col *= (uLift + macro * (1.0 - wPath * 0.5));
              surfaceAlbedo *= col;
              float _ltLuma = dot(col, vec3(0.299, 0.587, 0.114));
              float _ltRelief = mix(0.24, 0.52, clamp(wFlag * 1.15 + wBank * 0.75, 0.0, 1.0));
              vec3 _ltDx = dFdx(vPositionW);
              vec3 _ltDy = dFdy(vPositionW);
              float _ltDhx = dFdx(_ltLuma);
              float _ltDhy = dFdy(_ltLuma);
              vec3 _ltSurfGrad = (_ltDx * _ltDhx + _ltDy * _ltDhy) / max(1e-4, dot(_ltDx, _ltDx) + dot(_ltDy, _ltDy));
              vec3 _ltBumpN = normalize(vec3(-_ltSurfGrad.x * _ltRelief, 1.0, -_ltSurfGrad.z * _ltRelief));
              // Store subtle bump & surface glossiness via fragment locals for BEFORE_LIGHTS
              surfaceAlbedo = surfaceAlbedo * (0.97 + 0.06 * _ltLuma);
              // Subtle ambient darkening in flagstone joints / steep crevices
              float _ltCrevice = mix(1.0, smoothstep(0.08, 0.42, _ltLuma) * 0.22 + 0.78, wFlag * 0.85);
              surfaceAlbedo *= _ltCrevice;
            }
          #endif
        `,
        CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
          #ifdef LUMEN_TERRAIN_SPLAT
            // Slope-aware shading + micro-bump relief so ancient flagstones & rocky banks catch grazing sun
            {
              float flatK = mix(uSlopeFlat.x, uSlopeFlat.y, smoothstep(0.20, 0.45, vSlope));
              vec3 baseN = normalize(mix(normalW, vec3(0.0, 1.0, 0.0), flatK));
              float _ltL2 = dot(surfaceAlbedo, vec3(0.299, 0.587, 0.114));
              float _ltW = clamp(vSplat.y * 1.15 + vSplat.z * 0.8 + smoothstep(0.22, 0.45, vSlope) * 0.5, 0.18, 1.0);
              vec3 _ltGx = dFdx(vPositionW);
              vec3 _ltGy = dFdy(vPositionW);
              float _ltBx = dFdx(_ltL2);
              float _ltBy = dFdy(_ltL2);
              vec3 _ltB = (_ltGx * _ltBx + _ltGy * _ltBy) / max(1e-4, dot(_ltGx, _ltGx) + dot(_ltGy, _ltGy));
              // Sub-pixel camera motion flips this screen-derivative bump on thin lit cracks (grout shimmer, Gate III,
              // Sentinel b62cb8f 4.05%/0.93%). Soft-saturate the tilt so crack edges keep their relief but can no longer
              // swing the normal (and the sun's diffuse/specular) by tens of degrees between frames.
              vec2 _ltTilt = vec2(_ltB.x, _ltB.z) * (0.38 * _ltW);
              _ltTilt /= (1.0 + length(_ltTilt) / 0.3);
              normalW = normalize(baseN - vec3(_ltTilt.x, 0.0, _ltTilt.y));
            }
          #endif
        `,
      };
    }

    return null;
  }
}

RegisterClass('BABYLON.LumenTerrainSplatPlugin', TerrainSplatPlugin);

// ---------------------------------------------------------------- slope-aware 5-surface ground material
export function makeGroundMaterial(
  scene: Scene,
  tex?: GroundTextureSet | null,
  biome: BiomeInput = 'dawn-meadow',
  quality: QualityTier | string = 'high'
): PBRMaterial {
  const preset = resolveBiomePreset(biome);
  const aniso = quality === 'high' ? 4 : 2;

  const tMeadow = tex?.meadow || makeFallbackTex(scene, 0x99b878, 12, aniso);
  const tPath = tex?.path || makeFallbackTex(scene, 0xc9b998, 12, aniso);
  const tFlag = tex?.flagstone || makeFallbackTex(scene, 0xc2beb2, 12, aniso);
  const tBank = tex?.bank || makeFallbackTex(scene, 0x9d8d84, 12, aniso);
  const tMoss = tex?.moss || makeFallbackTex(scene, 0x7ea888, 12, aniso);

  const uniforms: TerrainSplatUniforms = {
    uTexMeadow: { value: tMeadow },
    uTexPath: { value: tPath },
    uTexFlag: { value: tFlag },
    uTexBank: { value: tBank },
    uTexMoss: { value: tMoss },
    uTile: { value: new Vector3(preset.tileScale, preset.pathTileScale, preset.bankTileScale) },
    uColMeadow: { value: hexToLinearColor3(preset.meadowTint) },
    uColPath: { value: hexToLinearColor3(preset.pathTint) },
    uColFlag: { value: hexToLinearColor3(preset.flagTint) },
    uColBank: { value: hexToLinearColor3(preset.bankTint) },
    uColMoss: { value: hexToLinearColor3(preset.mossTint) },
    uLift: { value: preset.albedoLift ?? 1.06 },
    uSlopeFlat: { value: new Vector2(preset.slopeFlatWalk ?? 0.68, preset.slopeFlatSteep ?? 0.42) },
  };

  // Wire async texture upgrades directly into plugin uniforms
  if (tex && typeof tex === 'object') {
    const prevUp = tex._onUpdate;
    tex._onUpdate = (k: GroundTextureKey, newTex: BaseTexture) => {
      if (prevUp) prevUp(k, newTex);
      if (k === 'meadow') uniforms.uTexMeadow.value = newTex;
      else if (k === 'path') uniforms.uTexPath.value = newTex;
      else if (k === 'flagstone') uniforms.uTexFlag.value = newTex;
      else if (k === 'bank') uniforms.uTexBank.value = newTex;
      else if (k === 'moss') uniforms.uTexMoss.value = newTex;
    };
  }

  const mat = new PBRMaterial(`lumenTerrainMat_${preset.id}_${quality}`, scene);
  mat.albedoColor = Color3.White();
  mat.roughness = 0.92;
  mat.metallic = 0.0;
  mat.metallicF0Factor = 0.16;
  mat.fogEnabled = true;
  // buildTerrainMesh emits right-handed CCW triangles (v00, v01, v11) and (v00, v11, v10) with +Y normals
  mat.sideOrientation = Material.CounterClockWiseSideOrientation;

  const plugin = new TerrainSplatPlugin(mat, uniforms);
  mat.metadata = mat.metadata || {};
  mat.metadata.terrainUniforms = uniforms;
  mat.metadata.terrainPlugin = plugin;
  // Compatibility alias for code inspecting userData.terrainUniforms
  (mat as any).userData = mat.metadata;

  return mat;
}

// ---------------------------------------------------------------- exact heightfield mesh + far skirt ring
export function buildTerrainMesh(
  scene: Scene,
  terrain: GroundedTerrain,
  opts: BuildTerrainMeshOpts = {}
): BuiltTerrainMesh {
  const preset = resolveBiomePreset(opts.biome);

  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const stride = nx + 1;
  const vCount = (nx + 1) * (nz + 1);

  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const splats = new Float32Array(vCount * 4);
  const slopes = new Float32Array(vCount);

  // Fill positions & UVs at exact heightfield samples (NO y offset)
  for (let iz = 0; iz <= nz; iz++) {
    const wz = z0 + iz * res;
    for (let ix = 0; ix <= nx; ix++) {
      const wx = x0 + ix * res;
      const vi = iz * stride + ix;
      positions[vi * 3] = wx;
      positions[vi * 3 + 1] = terrain.heights[vi];
      positions[vi * 3 + 2] = wz;
      uvs[vi * 2] = wx * preset.tileScale;
      uvs[vi * 2 + 1] = wz * preset.tileScale;
    }
  }

  // Compute per-vertex splat weights by averaging incident cells (smooth transitions, crisp corridors)
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      let wp = 0;
      let wf = 0;
      let wb = 0;
      let wm = 0;
      let cnt = 0;
      for (let dz = -1; dz <= 0; dz++) {
        const cz = iz + dz;
        if (cz < 0 || cz >= nz) continue;
        for (let dx = -1; dx <= 0; dx++) {
          const cx = ix + dx;
          if (cx < 0 || cx >= nx) continue;
          const sid = terrain.surface[cz * nx + cx];
          if (sid === SURFACE.PATH) wp++;
          else if (sid === SURFACE.FLAGSTONE) wf++;
          else if (sid === SURFACE.BANK) wb++;
          else if (sid === SURFACE.MOSS) wm++;
          cnt++;
        }
      }
      const inv = cnt > 0 ? 1 / cnt : 1;
      const vi = iz * stride + ix;
      splats[vi * 4] = wp * inv;
      splats[vi * 4 + 1] = wf * inv;
      splats[vi * 4 + 2] = wb * inv;
      splats[vi * 4 + 3] = wm * inv;
    }
  }

  // Exact v00 -> v11 triangulation indices (CCW, Y-up, Right-Handed)
  const indices = new Uint32Array(nx * nz * 6);
  let ptr = 0;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const v00 = iz * stride + ix;
      const v10 = v00 + 1;
      const v01 = v00 + stride;
      const v11 = v01 + 1;
      // Tri A: (v00, v01, v11)
      indices[ptr++] = v00;
      indices[ptr++] = v01;
      indices[ptr++] = v11;
      // Tri B: (v00, v11, v10)
      indices[ptr++] = v00;
      indices[ptr++] = v11;
      indices[ptr++] = v10;
    }
  }

  // Compute smooth right-handed vertex normals
  VertexData.ComputeNormals(positions, indices, normals, { useRightHandedSystem: true });

  // Derive aSlope from vertex normals (1 - ny, where 35 deg -> 1 - 0.819 = 0.181, 45 deg -> 0.293)
  for (let i = 0; i < vCount; i++) {
    slopes[i] = clamp(1 - normals[i * 3 + 1], 0, 1);
  }

  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.indices = indices;

  const material = opts.material || makeGroundMaterial(scene, opts.textures, preset, opts.quality || 'high');
  const terrainMesh = new Mesh('GroundedTerrain', scene);
  vd.applyToMesh(terrainMesh, false);

  const engine = scene.getEngine();
  terrainMesh.setVerticesBuffer(new VertexBuffer(engine, splats, 'aSplat', false, false, 4, false, 0, 4));
  terrainMesh.setVerticesBuffer(new VertexBuffer(engine, slopes, 'aSlope', false, false, 1, false, 0, 1));
  terrainMesh.material = material;
  terrainMesh.sideOrientation = Material.CounterClockWiseSideOrientation;
  terrainMesh.receiveShadows = true;
  terrainMesh.isPickable = false;
  terrainMesh.refreshBoundingInfo();

  // Build far skirt ring (visual only, low-res, zero voids from any camera angle including mobile portrait)
  const skirtMesh = buildSkirtRing(scene, terrain, preset, opts.seed ?? 1071);

  return {
    terrainMesh,
    skirtMesh,
    material,
    stats: {
      terrainTris: nx * nz * 2,
      skirtTris: Math.round(skirtMesh.getTotalIndices() / 3),
      drawCalls: 2,
    },
  };
}

// Convenience alias matching legacy naming expectations

export function buildSkirtRing(
  scene: Scene,
  terrain: TerrainHeightSource,
  preset: BiomeInput = 'dawn-meadow',
  seed = 1071
): Mesh {
  const p = resolveBiomePreset(preset);
  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const res = terrain.res;
  const x1 = x0 + nx * res;
  const z1 = z0 + nz * res;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;
  const [, OZ] = terrain.levelOrigin || [cx, z0 + 10];

  // Sample exact perimeter of the heightfield rectangle (step = 1 = 2 m, 100% watertight at notched escarpments)
  const step = 1;
  const perim: Vec3Tuple[] = [];
  for (let ix = 0; ix < nx; ix += step) perim.push([x0 + ix * res, z0, terrain.heights[ix]]);
  for (let iz = 0; iz < nz; iz += step) perim.push([x1, z0 + iz * res, terrain.heights[iz * (nx + 1) + nx]]);
  for (let ix = nx; ix > 0; ix -= step) perim.push([x0 + ix * res, z1, terrain.heights[nz * (nx + 1) + ix]]);
  for (let iz = nz; iz > 0; iz -= step) perim.push([x0, z0 + iz * res, terrain.heights[iz * (nx + 1)]]);

  const N = perim.length;
  // Concentric rings expanding from exact perimeter out past fogFar (440 m)
  const rings = [
    { add: 0, rise: 0.0, tCol: 0.0 },
    { add: 32, rise: 3.0, tCol: 0.22 },
    { add: 105, rise: 8.0, tCol: 0.55 },
    { add: 235, rise: p.skirtRise ?? 18, tCol: 0.84 },
    { add: p.skirtOuter ?? 440, rise: (p.skirtRise ?? 18) * 0.6, tCol: 1.0 },
  ];
  const R = rings.length;
  const pos = new Float32Array(R * N * 3);
  const nor = new Float32Array(R * N * 3);
  // 4-float RGBA vertex colors (Babylon.js VertexBuffer.ColorKind requirement), in linear space for PBRMaterial
  const col = new Float32Array(R * N * 4);
  const cNear = hexToLinearColor3(p.skirtNearColor ?? 0xaec49c);
  const cFar = hexToLinearColor3(p.skirtFarColor ?? 0xb8c8c0);
  const cTmp = new Color3();

  for (let r = 0; r < R; r++) {
    const rg = rings[r];
    for (let i = 0; i < N; i++) {
      const [px, pz, py] = perim[i];
      const dx = px - cx;
      const dz = pz - cz;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len;
      const uz = dz / len;
      const edgePush = r === 0 ? 0.08 : 0;
      const wx = px + ux * (rg.add + edgePush);
      const wz = pz + uz * (rg.add + edgePush);
      const lz = pz - OZ;

      // Keep east Act 1 flank low (dawn sunrise view) and west Act 3 burn notches open (Counter-Sun low-west visibility)
      let riseScale = 1.0;
      if (px > cx && lz < 76) riseScale = 0.35;
      if (px < cx && lz > 200) riseScale = 0.45;

      const n = r === 0 ? 0 : (fbm2(wx * 0.0085, wz * 0.0085, seed + 503, 2) - 0.42) * (rg.rise * 0.8 * riseScale);
      // Tuck inner ring slightly below & outward from heightfield edge so it seals cleanly with zero z-fighting
      const wy = r === 0 ? py - 0.14 : py + rg.rise * riseScale + n;
      const vi = r * N + i;
      pos[vi * 3] = wx;
      pos[vi * 3 + 1] = wy;
      pos[vi * 3 + 2] = wz;
      // Upward-biased normals so distant skirt hills match sunlit meadow brightness smoothly
      nor[vi * 3] = 0;
      nor[vi * 3 + 1] = 1;
      nor[vi * 3 + 2] = 0;

      Color3.LerpToRef(cNear, cFar, rg.tCol, cTmp);
      const shadeVar = 0.96 + 0.08 * fbm2(wx * 0.012, wz * 0.012, seed + 701, 2);
      col[vi * 4] = clamp(cTmp.r * shadeVar, 0, 1);
      col[vi * 4 + 1] = clamp(cTmp.g * shadeVar, 0, 1);
      col[vi * 4 + 2] = clamp(cTmp.b * shadeVar, 0, 1);
      col[vi * 4 + 3] = 1.0;
    }
  }

  const idx = new Uint32Array((R - 1) * N * 6);
  let ptr = 0;
  for (let r = 0; r < R - 1; r++) {
    for (let i = 0; i < N; i++) {
      const iNext = (i + 1) % N;
      const a = r * N + i;
      const b = r * N + iNext;
      const c = (r + 1) * N + i;
      const d = (r + 1) * N + iNext;
      // Perimeter walks clockwise in XZ, so outward is to the left -> CCW upward normal: (a, b, d), (a, d, c)
      idx[ptr++] = a;
      idx[ptr++] = b;
      idx[ptr++] = d;
      idx[ptr++] = a;
      idx[ptr++] = d;
      idx[ptr++] = c;
    }
  }

  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nor;
  vd.colors = col;
  vd.indices = idx;

  // Matte fogged PBRMaterial with upward normals & linear vertex colors so distant skirt hills
  // match the PBR terrain's sunlit meadow brightness seamlessly across the seam.
  const mat = new PBRMaterial(`terrainSkirtMat_${p.id}`, scene);
  mat.albedoColor = Color3.White();
  mat.roughness = 0.92;
  mat.metallic = 0.0;
  mat.metallicF0Factor = 0.16;
  mat.fogEnabled = true;
  // buildTerrainMesh emits right-handed CCW triangles (v00, v01, v11) and (v00, v11, v10) with +Y normals
  mat.sideOrientation = Material.CounterClockWiseSideOrientation;
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;

  const mesh = new Mesh('TerrainFarSkirt', scene);
  vd.applyToMesh(mesh, false);
  mesh.material = mat;
  mesh.useVertexColors = true;
  mesh.receiveShadows = false;
  mesh.isPickable = false;
  mesh.refreshBoundingInfo();
  return mesh;
}
