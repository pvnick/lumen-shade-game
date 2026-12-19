// Level 2 ("The Hushed Village") — cohesive 4-act light-escort & optical puzzle domain module.
// Data-first specs drive the carryable lantern, 4 wordless living creatures, 3 permanent shade-alcove
// ash-grey creatures, grounded village silhouettes, Act 1 Reclamation Beacon, Act 2 Light-Solid Bridge
// over the scenic brook, Act 3 Shade-Cart & Gate Shutter, and Act 4 Light Shrine with food bowls & Great Tree.
// Reuses Level 1's shared materials, shadows, colliders, and dynamic LampEntry safe-light pools
// (zero procedural canvas textures, zero custom shaders, zero fx.ts forks).

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, lerp, hexToColor3, C, rand, rr } from '../core/math.js';
import {
  applyThinInstances,
  boxGeo,
  coneVD,
  cylVD,
  octaVD,
  planeVD,
  ringVD,
  rotateXVD,
  sphereVD,
  vdToMesh,
} from '../engine/geometry.js';
import type {
  BoxCollider,
  BoxOccluder,
  EngineKit,
  Interactable,
  LampEntry,
  Vec2Tuple,
  WorldInstance,
} from '../types/index.js';

// ========================================================================= 1. Data Shape

export type EscortCreatureState =
  | 'at_post'
  | 'following'
  | 'waiting_at_lantern'
  | 'at_shrine'
  | 'darkened';

export interface EscortCreatureDebug {
  id: string;
  name: string;
  state: EscortCreatureState;
  pos: [number, number];
  inLight: boolean;
}

export interface EscortPuzzleDebug {
  act1ShutterOpen: boolean;
  act1MirrorAimed: boolean;
  act1BeaconLit: boolean;
  act2ShutterOpen: boolean;
  act2MirrorAimed: boolean;
  act2BridgeSolid: boolean;
  act3CartCleared: boolean;
  act3ShutterOpen: boolean;
}

export interface EscortDebugState {
  lantern: {
    carried: boolean;
    pos: [number, number];
  };
  creatures: EscortCreatureDebug[];
  puzzles: EscortPuzzleDebug;
  rescuedCount: number;
  followingCount: number;
  waitingCount: number;
  darkenedCount: number;
  livingCount: number;
  shadeViolations: number;
  allAtShrine: boolean;
}

export interface VillageEscortHandle {
  group: TransformNode;
  tick: (
    dt: number,
    clockT: number,
    animT: number,
    sunExpFn: (p: Vector3) => number,
    antiShade: number,
    isDay: boolean
  ) => void;
  reset: () => void;
  lightAt: (p: Vector3) => number;
  speedMul: () => number;
  nearestHint: (p: Vector3) => string;
  getState: () => EscortDebugState;
  trigger: (id: string) => boolean;
}

interface LivingCreatureSpec {
  readonly id: string;
  readonly name: string;
  readonly post: Vec2Tuple;
  readonly spawn: Vec2Tuple;
  readonly bowl: Vec2Tuple;
  readonly bowlStand: Vec2Tuple;
  readonly coatHex: number;
  readonly followAngle: number;
  readonly followDist: number;
}

interface StaticPostSpec {
  readonly pos: Vec2Tuple;
  readonly r: number;
}

interface DarkAlcoveSpec {
  readonly pos: Vec2Tuple;
  readonly side: -1 | 1;
}

type BuildingKind = 'cottage' | 'hall' | 'tower' | 'workshop' | 'storehouse' | 'wall';

interface BuildingPart {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly h: number;
}

interface BuildingSpec {
  readonly id: string;
  readonly kind: BuildingKind;
  readonly parts: readonly BuildingPart[];
  readonly yaw?: number;
  readonly plasterHex: number;
  readonly roofHex: number;
}

interface ShadeRectSpec {
  readonly id: string;
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
}

interface ZoneHintSpec {
  readonly zMin: number;
  readonly zMax: number;
  readonly text: () => string;
}

// Canonical 4-act village coordinates (local XZ; world = [OX + lx, OZ + lz])
const LANTERN_HOOK_POS: Vec2Tuple = [1.6, 6.0];
const LANTERN_POOL_R = 4.5;
const LANTERN_CARRY_SPEED_MUL = 0.78;
const UNLIT_DARKEN_SEC = 0.35;
const SMOKE_PUFFS_PER_CREATURE = 6;
const SMOKE_PUFF_DUR = 1.6;
const DARKENED_HINT_TEXT = 'A companion was lost to the shade — restart the level to try again.';

const ACT1_SHUTTER_POS: Vec2Tuple = [-4.5, 54.0];
const ACT1_LEVER_POS: Vec2Tuple = [-6.2, 52.0];
const ACT1_MIRROR_POS: Vec2Tuple = [4.5, 56.0];
const ACT1_BEACON_POS: Vec2Tuple = [0.0, 68.0];
const ACT1_BEACON_R = 11.0;

const ACT2_SHUTTER_POS: Vec2Tuple = [5.8, 101.0];
const ACT2_LEVER_POS: Vec2Tuple = [6.4, 99.0];
const ACT2_MIRROR_POS: Vec2Tuple = [4.6, 104.5];
const ACT2_CRYSTAL_POS: Vec2Tuple = [0.0, 107.5];
const BRIDGE_HALF_W = 2.6;
const BRIDGE_Z0 = 107.5;
const BRIDGE_Z1 = 122.5;
const BRIDGE_DECK_Y = 0.05;

const ACT3_CART_Z = 168.0;
const ACT3_CART_STOP0_X = 0.0;
const ACT3_CART_STOP1_X = -8.5;
const ACT3_GATE_Z = 198.0;
const ACT3_LEVER_POS: Vec2Tuple = [-4.8, 194.0];

const SHRINE_POS: Vec2Tuple = [0.0, 230.0];
const SHRINE_SAFE_R = 9.5;
const GREAT_TREE_POS: Vec2Tuple = [0.0, 243.0];

const STATIC_POSTS: readonly StaticPostSpec[] = [
  { pos: [0.0, 4.0], r: 4.6 },
  { pos: [-19.0, 20.0], r: 4.6 },
  { pos: [22.0, 37.0], r: 4.6 },
  { pos: [-20.0, 96.0], r: 4.6 },
  { pos: [-14.0, 152.0], r: 4.6 },
  { pos: [20.0, 178.0], r: 4.6 },
];

const LIVING_CREATURE_SPECS: readonly LivingCreatureSpec[] = [
  {
    id: 'pip',
    name: 'Pip',
    post: [-19.0, 20.0],
    spawn: [-18.0, 20.0],
    bowl: [-2.0, 228.0],
    bowlStand: [-2.55, 227.45],
    coatHex: 0xf6dfaa,
    followAngle: 2.65,
    followDist: 1.85,
  },
  {
    id: 'bramble',
    name: 'Bramble',
    post: [22.0, 37.0],
    spawn: [21.0, 37.0],
    bowl: [2.0, 228.0],
    bowlStand: [2.55, 227.45],
    coatHex: 0xe2a86e,
    followAngle: -2.65,
    followDist: 2.05,
  },
  {
    id: 'clover',
    name: 'Clover',
    post: [-20.0, 96.0],
    spawn: [-19.0, 96.0],
    bowl: [-2.0, 232.0],
    bowlStand: [-2.55, 232.55],
    coatHex: 0xcadca0,
    followAngle: 2.25,
    followDist: 2.45,
  },
  {
    id: 'fern',
    name: 'Fern',
    post: [20.0, 178.0],
    spawn: [19.0, 178.0],
    bowl: [2.0, 232.0],
    bowlStand: [2.55, 232.55],
    coatHex: 0xf0c28e,
    followAngle: -2.25,
    followDist: 2.65,
  },
];

// 3 permanent shaded side alcoves in dead-end pockets holding still, ash-grey darkened creatures
const DARK_ALCOVES: readonly DarkAlcoveSpec[] = [
  { pos: [-30.0, 30.0], side: -1 },
  { pos: [30.0, 90.0], side: 1 },
  { pos: [-30.0, 150.0], side: -1 },
];

// Permanently shaded side alleys & dead-end pockets (crossable by Foto; creatures need lantern pool)
const SHADE_RECTS: readonly ShadeRectSpec[] = [
  { id: 'shade_act1_west_alley', x0: -27.2, z0: 50.0, x1: -17.8, z1: 64.5 },
  { id: 'shade_act1_east_alley', x0: 17.8, z0: 51.5, x1: 25.6, z1: 65.5 },
  { id: 'shade_mkt_west_alley', x0: -28.0, z0: 162.0, x1: -18.4, z1: 173.5 },
  { id: 'shade_mkt_west_rail', x0: -12.0, z0: 163.5, x1: -7.0, z1: 172.5 },
  { id: 'shade_mkt_east_alley', x0: 14.2, z0: 162.5, x1: 25.6, z1: 172.0 },
  { id: 'shade_alcove_south_west', x0: -33.6, z0: 27.5, x1: -27.5, z1: 32.5 },
  { id: 'shade_alcove_brook_east', x0: 27.5, z0: 87.5, x1: 33.6, z1: 92.5 },
  { id: 'shade_alcove_mkt_west', x0: -33.6, z0: 147.5, x1: -27.5, z1: 152.5 },
];

// Open village maze architecture: varied cottages, halls, towers, L-shaped workshops, storehouses & stone walls.
// Keeps x in [-3.5, 3.5] open for the Great Tree sightline and >= 5.2 m passages between every solid block.
const BUILDING_SPECS: readonly BuildingSpec[] = [
  // District 1: Entry Plaza & West Alley (Pip at -19, 20)
  {
    id: 'b_entry_west_store',
    kind: 'storehouse',
    parts: [{ x: -30.0, z: 9.0, w: 8.0, d: 7.6, h: 4.3 }],
    plasterHex: 0xbcb19d,
    roofHex: 0x553b30,
  },
  {
    id: 'b_entry_west_cot',
    kind: 'cottage',
    parts: [{ x: -12.2, z: 12.0, w: 5.6, d: 6.8, h: 3.4 }],
    plasterHex: 0xc9beaa,
    roofHex: 0x624436,
  },
  {
    id: 'b_entry_nw_wall',
    kind: 'wall',
    parts: [{ x: -30.5, z: 21.5, w: 7.0, d: 1.0, h: 1.1 }],
    plasterHex: 0x8d887e,
    roofHex: 0x5a5752,
  },
  {
    id: 'b_entry_east_store',
    kind: 'storehouse',
    parts: [{ x: 14.0, z: 14.0, w: 8.4, d: 6.4, h: 4.6 }],
    plasterHex: 0xc4b8a2,
    roofHex: 0x593e32,
  },
  {
    id: 'b_entry_east_cot',
    kind: 'cottage',
    parts: [{ x: 29.8, z: 20.0, w: 8.4, d: 7.2, h: 3.3 }],
    plasterHex: 0xd0c4ae,
    roofHex: 0x684838,
  },

  // District 2: South District, Cross Street & East Courtyard (Bramble at 22, 37)
  {
    id: 'b_south_west_workshop',
    kind: 'workshop',
    parts: [
      { x: -12.5, z: 29.5, w: 5.6, d: 6.8, h: 3.8 },
      { x: -17.3, z: 28.0, w: 4.4, d: 3.8, h: 3.2 },
    ],
    plasterHex: 0xc2b6a0,
    roofHex: 0x5d4133,
  },
  {
    id: 'b_south_mid_east_cot',
    kind: 'cottage',
    parts: [{ x: 9.0, z: 27.5, w: 7.4, d: 6.2, h: 3.6 }],
    plasterHex: 0xcbc0aa,
    roofHex: 0x644535,
  },
  {
    id: 'b_east_courtyard_wall',
    kind: 'wall',
    parts: [{ x: 21.5, z: 29.5, w: 6.4, d: 0.9, h: 1.1 }],
    plasterHex: 0x8d887e,
    roofHex: 0x5a5752,
  },
  {
    id: 'b_bell_tower',
    kind: 'tower',
    parts: [{ x: -25.8, z: 44.0, w: 5.4, d: 5.4, h: 13.5 }],
    plasterHex: 0xc6bba8,
    roofHex: 0x4e3932,
  },
  {
    id: 'b_east_courtyard_north',
    kind: 'cottage',
    parts: [{ x: 25.2, z: 43.8, w: 6.4, d: 4.8, h: 3.6 }],
    plasterHex: 0xbeb3a0,
    roofHex: 0x573d31,
  },

  // District 3: Act 1 Town Square & Shaded Flanking Alleys
  {
    id: 'b_sq_west_hall',
    kind: 'hall',
    parts: [{ x: -14.0, z: 57.0, w: 7.6, d: 15.0, h: 4.8 }],
    plasterHex: 0xcac0ac,
    roofHex: 0x614435,
  },
  {
    id: 'b_sq_farwest_store',
    kind: 'storehouse',
    parts: [{ x: -30.6, z: 58.0, w: 6.8, d: 12.0, h: 4.6 }],
    plasterHex: 0xbab09d,
    roofHex: 0x533a2f,
  },
  {
    id: 'b_sq_east_workshop',
    kind: 'workshop',
    parts: [
      { x: 14.0, z: 57.0, w: 7.6, d: 14.4, h: 4.2 },
      { x: 15.0, z: 66.5, w: 5.6, d: 5.0, h: 3.4 },
    ],
    plasterHex: 0xc5b9a4,
    roofHex: 0x5d4134,
  },
  {
    id: 'b_sq_fareast_store',
    kind: 'storehouse',
    parts: [{ x: 29.8, z: 59.5, w: 8.4, d: 12.0, h: 4.5 }],
    plasterHex: 0xbdb29e,
    roofHex: 0x563c30,
  },

  // District 4: North Square & Riverside Mill Courtyard (Clover at -20, 96)
  {
    id: 'b_northsq_west_cot',
    kind: 'cottage',
    parts: [{ x: -13.0, z: 79.0, w: 6.8, d: 6.0, h: 3.5 }],
    plasterHex: 0xcec3ae,
    roofHex: 0x654636,
  },
  {
    id: 'b_riverside_mill',
    kind: 'workshop',
    parts: [
      { x: -30.2, z: 93.5, w: 7.6, d: 10.4, h: 5.0 },
      { x: -25.4, z: 86.5, w: 6.8, d: 4.8, h: 3.6 },
    ],
    plasterHex: 0xc2b6a1,
    roofHex: 0x5a3f32,
  },
  {
    id: 'b_riverside_mill_wall',
    kind: 'wall',
    parts: [{ x: -10.0, z: 90.5, w: 7.2, d: 0.9, h: 1.1 }],
    plasterHex: 0x8d887e,
    roofHex: 0x5a5752,
  },
  {
    id: 'b_east_bank_cottage',
    kind: 'cottage',
    parts: [{ x: 16.5, z: 82.5, w: 6.6, d: 6.2, h: 3.5 }],
    plasterHex: 0xc7bba6,
    roofHex: 0x5f4234,
  },
  {
    id: 'b_east_bank_store',
    kind: 'storehouse',
    parts: [{ x: 22.0, z: 98.0, w: 7.6, d: 6.4, h: 4.2 }],
    plasterHex: 0xc0b49f,
    roofHex: 0x583e31,
  },

  // District 5: Market District & North Market Courtyard (Fern at 20, 178)
  {
    id: 'b_mkt_south_west_cot',
    kind: 'cottage',
    parts: [{ x: -13.5, z: 135.5, w: 6.8, d: 6.4, h: 3.5 }],
    plasterHex: 0xc9beaa,
    roofHex: 0x624436,
  },
  {
    id: 'b_mkt_south_east_store',
    kind: 'storehouse',
    parts: [{ x: 11.0, z: 136.5, w: 8.2, d: 6.8, h: 4.4 }],
    plasterHex: 0xbcb19d,
    roofHex: 0x553b30,
  },
  {
    id: 'b_mkt_east_tower',
    kind: 'tower',
    parts: [{ x: 25.8, z: 137.0, w: 5.4, d: 5.4, h: 11.5 }],
    plasterHex: 0xc4b9a6,
    roofHex: 0x4f3b33,
  },
  {
    id: 'b_mkt_hall',
    kind: 'hall',
    parts: [{ x: 13.0, z: 153.5, w: 11.0, d: 9.6, h: 5.2 }],
    plasterHex: 0xd0c4ae,
    roofHex: 0x684838,
  },
  {
    id: 'b_mkt_west_workshop',
    kind: 'workshop',
    parts: [
      { x: -15.2, z: 167.5, w: 6.4, d: 12.6, h: 4.2 },
      { x: -19.8, z: 171.8, w: 4.0, d: 4.0, h: 3.4 },
    ],
    plasterHex: 0xc2b6a0,
    roofHex: 0x5a3f32,
  },
  {
    id: 'b_mkt_farwest_store',
    kind: 'storehouse',
    parts: [{ x: -31.0, z: 167.5, w: 6.0, d: 12.0, h: 4.5 }],
    plasterHex: 0xbab09d,
    roofHex: 0x543b2f,
  },
  {
    id: 'b_mkt_east_cartblock',
    kind: 'cottage',
    parts: [{ x: 10.6, z: 167.5, w: 7.2, d: 7.6, h: 3.8 }],
    plasterHex: 0xcbc0aa,
    roofHex: 0x614436,
  },
  {
    id: 'b_mkt_fareast_store',
    kind: 'storehouse',
    parts: [{ x: 29.8, z: 165.0, w: 8.4, d: 13.0, h: 4.6 }],
    plasterHex: 0xbeb3a0,
    roofHex: 0x573d31,
  },
  {
    id: 'b_mkt_north_west_cot',
    kind: 'cottage',
    parts: [{ x: -16.5, z: 185.0, w: 7.4, d: 6.6, h: 3.6 }],
    plasterHex: 0xc7bba6,
    roofHex: 0x5f4234,
  },
  {
    id: 'b_mkt_north_east_cot',
    kind: 'cottage',
    parts: [{ x: 24.0, z: 189.0, w: 7.6, d: 5.6, h: 3.6 }],
    plasterHex: 0xcdc2ad,
    roofHex: 0x654636,
  },
  {
    id: 'b_mkt_fern_wall',
    kind: 'wall',
    parts: [{ x: 11.5, z: 181.0, w: 0.9, d: 6.2, h: 1.1 }],
    plasterHex: 0x8d887e,
    roofHex: 0x5a5752,
  },

  // Act 3 Town Wall sealing z = 198 outside the central Forest Gate opening (x = -4..4)
  {
    id: 'b_gate_wall_west',
    kind: 'wall',
    parts: [{ x: -19.2, z: 198.0, w: 29.6, d: 1.2, h: 3.8 }],
    plasterHex: 0x7e7d76,
    roofHex: 0x4b4e58,
  },
  {
    id: 'b_gate_wall_east',
    kind: 'wall',
    parts: [{ x: 19.2, z: 198.0, w: 29.6, d: 1.2, h: 3.8 }],
    plasterHex: 0x7e7d76,
    roofHex: 0x4b4e58,
  },
];

// ========================================================================= 2. Factory

export function createVillageEscort(
  K: EngineKit,
  w: WorldInstance,
  origin: [number, number],
  gAt: (lx: number, lz: number) => number
): VillageEscortHandle {
  const scene: Scene = K.scene;
  const [OX, OZ] = origin;
  const group = new TransformNode('VillageEscort', scene);
  group.parent = w.group;

  // Shared materials (zero bespoke procedural textures)
  const stoneMat = K.M(0x7e7d76, { roughness: 0.9, metalness: 0.04 });
  const darkStoneMat = K.M(0x4b4e58, { roughness: 0.88, metalness: 0.08 });
  const bronzeMat = K.M(0x9e8048, { roughness: 0.42, metalness: 0.66 });
  const steelMat = K.M(0x616874, { roughness: 0.46, metalness: 0.72 });
  const woodMat = K.M(0x6b4d35, { roughness: 0.86, metalness: 0.04 });
  const darkWoodMat = K.M(0x433024, { roughness: 0.9, metalness: 0.03 });
  const sailMat = K.M(0x373446, { roughness: 0.92, metalness: 0.04 });
  const barkMat = K.M(0x523b2a, { roughness: 0.94, metalness: 0.02 });
  const pineLeafMat = K.M(0x3a643d, { roughness: 0.84, metalness: 0.02 });
  const crownLeafMat = K.M(0x4a7b44, { roughness: 0.8, metalness: 0.02 });
  const sunCrownMat = K.M(0x7c9c4a, { roughness: 0.76, metalness: 0.02, emissive: 0x263210, emissiveIntensity: 0.18 });
  const ashCreatureMat = K.M(0x565961, { roughness: 0.95, metalness: 0.02 });
  const darkenedCreatureMat = K.M(new Color3(0.32, 0.33, 0.36), {
    roughness: 0.96,
    metalness: 0.02,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const smokeMat = new StandardMaterial('VillageDarkenSmokeMat', scene);
  smokeMat.diffuseColor = hexToColor3(0x23242b);
  smokeMat.emissiveColor = hexToColor3(0x16171d);
  smokeMat.specularColor = new Color3(0, 0, 0);
  smokeMat.alpha = 0.72;
  smokeMat.disableDepthWrite = true;
  smokeMat.alphaMode = Constants.ALPHA_COMBINE;
  const eyeMat = K.M(0x181a20, { roughness: 0.35, metalness: 0.1 });
  const bowlWoodMat = K.M(0x7c5739, { roughness: 0.82, metalness: 0.06 });
  const mossRockMat = K.M(0x636b64, { roughness: 0.92, metalness: 0.03 });
  const shutterWindowMat = K.M(0x342f39, { roughness: 0.9, metalness: 0.05 });

  function makeEmissiveMat(name: string, hex: number, alpha = 1, additive = false): StandardMaterial {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = hexToColor3(hex);
    if (alpha < 1 || additive) {
      m.alpha = alpha;
      m.disableDepthWrite = true;
      m.backFaceCulling = false;
      m.alphaMode = additive ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
    }
    return m;
  }

  function makeLampEntry(name: string, wx: number, wy: number, wz: number, r: number): LampEntry {
    const g = new TransformNode(`VillageLamp_${name}`, scene);
    g.position.set(wx, wy, wz);
    g.parent = group;
    const lightStub = { intensity: 0, range: 10, setEnabled() {} } as any;
    const entry: LampEntry = {
      pos: new Vector3(wx, wy, wz),
      r,
      group: g,
      light: lightStub,
      name,
    };
    w.lamps.push(entry);
    return entry;
  }

  function makeGroundHalo(
    name: string,
    r: number,
    hex: number,
    parent: TransformNode,
    alpha = 0.42
  ): { mesh: Mesh; mat: StandardMaterial } {
    const rvd = ringVD(Math.max(0.25, r - 0.24), r, 40);
    rotateXVD(rvd, -Math.PI / 2);
    const mat = makeEmissiveMat(name + '_mat', hex, alpha, false);
    mat.zOffset = -2;
    const mesh = vdToMesh(name, rvd, mat, scene);
    mesh.isPickable = false;
    mesh.position.y = 0.06;
    mesh.parent = parent;
    return { mesh, mat };
  }

  function makeShadeSheet(
    name: string,
    cx: number,
    cz: number,
    wSpan: number,
    dSpan: number
  ): { mesh: Mesh; mat: StandardMaterial } {
    const mat = makeEmissiveMat(name + '_mat', 0x1a152e, 0.46, false);
    mat.zOffset = -2;
    const pvd = planeVD(wSpan, dSpan, true);
    rotateXVD(pvd, Math.PI / 2);
    const mesh = vdToMesh(name, pvd, mat, scene);
    mesh.isPickable = false;
    mesh.position.set(OX + cx, gAt(cx, cz) + 0.045, OZ + cz);
    mesh.parent = group;
    return { mesh, mat };
  }

  function emitSparkBurst(wx: number, wy: number, wz: number, count = 16): void {
    const c0 = C(3.2, 2.5, 0.9);
    const c1 = C(2.1, 1.4, 0.5);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const sp = rr(0.7, 2.6);
      K.embers.emit(wx, wy, wz, Math.cos(a) * sp, rr(0.5, 2.2), Math.sin(a) * sp, rr(0.4, 0.85), 0.1, 0.02, 1, c0, c1);
    }
  }

  function buildLever(
    id: string,
    lx: number,
    lz: number,
    getLabel: () => string,
    onToggle: () => void
  ): { setOn: (on: boolean) => void; inter: Interactable } {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = gAt(lx, lz);
    const lGrp = new TransformNode(`VLever_${id}`, scene);
    lGrp.position.set(wx, wy, wz);
    lGrp.parent = group;

    const base = vdToMesh(`VLeverBase_${id}`, boxGeo(0.72, 0.34, 0.72), darkStoneMat, scene);
    base.position.y = 0.07;
    base.receiveShadows = true;
    base.parent = lGrp;
    K.addShadowCaster(base, false);

    const post = vdToMesh(`VLeverPost_${id}`, boxGeo(0.42, 0.92, 0.42), stoneMat, scene);
    post.position.y = 0.56;
    post.receiveShadows = true;
    post.parent = lGrp;
    K.addShadowCaster(post, false);

    const handle = vdToMesh(`VLeverHandle_${id}`, boxGeo(0.1, 0.74, 0.1), bronzeMat, scene);
    handle.position.set(0, 1.14, 0);
    handle.rotation.z = -0.44;
    handle.parent = lGrp;

    const knob = vdToMesh(`VLeverKnob_${id}`, octaVD(0.14), makeEmissiveMat(`VLeverKnobMat_${id}`, 0xffc864), scene);
    knob.position.set(0, 0.38, 0);
    knob.parent = handle;

    K.colBox(wx, wy, wz, 0.68, 1.25, 0.68, 0, { occlude: false, noCam: true, surface: 'stone' });

    const inter: Interactable = {
      pos: new Vector3(wx, wy + 0.85, wz),
      r: 2.4,
      label: getLabel,
      use: onToggle,
    };
    w.inter.push(inter);

    return {
      inter,
      setOn(on: boolean) {
        handle.rotation.z = on ? 0.44 : -0.44;
      },
    };
  }

  function buildMirrorPedestal(
    id: string,
    lx: number,
    lz: number,
    initialYaw: number,
    getLabel: () => string,
    onRotate: () => void
  ): {
    wx: number;
    wy: number;
    wz: number;
    beamY: number;
    setPose: (yaw: number, active: boolean, length: number, pitchRad?: number) => void;
    inter: Interactable;
  } {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = gAt(lx, lz);
    const mGrp = new TransformNode(`VMirror_${id}`, scene);
    mGrp.position.set(wx, wy, wz);
    mGrp.parent = group;

    // Grounded base sunk slightly below gAt so it sits solidly even on gentle bank transitions
    const plinth = vdToMesh(`VMirrorPlinth_${id}`, cylVD(0.56, 0.68, 0.55, 8), darkStoneMat, scene);
    plinth.position.y = 0.04;
    plinth.receiveShadows = true;
    plinth.parent = mGrp;
    K.addShadowCaster(plinth, false);

    const ped = vdToMesh(`VMirrorPed_${id}`, cylVD(0.42, 0.52, 0.96, 8), stoneMat, scene);
    ped.position.y = 0.62;
    ped.receiveShadows = true;
    ped.parent = mGrp;
    K.addShadowCaster(ped, false);

    const gimbal = new TransformNode(`VMirrorGimbal_${id}`, scene);
    gimbal.position.set(0, 1.44, 0);
    gimbal.rotation.y = initialYaw;
    gimbal.parent = mGrp;

    const frame = vdToMesh(`VMirrorFrame_${id}`, boxGeo(0.96, 0.96, 0.16), bronzeMat, scene);
    frame.parent = gimbal;
    K.addShadowCaster(frame, false);

    const glass = vdToMesh(`VMirrorGlass_${id}`, boxGeo(0.76, 0.76, 0.2), makeEmissiveMat(`VMirrorGlassMat_${id}`, 0xffe082), scene);
    glass.parent = gimbal;

    const beamMat = makeEmissiveMat(`VMirrorBeamMat_${id}`, 0xffd25a, 0.62, true);
    const beamPivot = new TransformNode(`VMirrorBeamPivot_${id}`, scene);
    beamPivot.parent = gimbal;
    const beamMesh = vdToMesh(`VMirrorBeam_${id}`, boxGeo(0.24, 0.24, 1.0), beamMat, scene);
    beamMesh.isPickable = false;
    beamMesh.parent = beamPivot;
    beamMesh.setEnabled(false);

    K.colCyl(wx, wz, 0.64, wy - 0.3, wy + 1.85, { noCam: true, surface: 'stone' });

    const inter: Interactable = {
      pos: new Vector3(wx, wy + 1.0, wz),
      r: 2.5,
      label: getLabel,
      use: onRotate,
    };
    w.inter.push(inter);

    const beamY = wy + 1.44;
    return {
      wx,
      wy,
      wz,
      beamY,
      inter,
      setPose(yaw: number, active: boolean, length: number, pitchRad = 0) {
        gimbal.rotation.y = yaw;
        beamPivot.rotation.x = pitchRad;
        beamMesh.setEnabled(active && length > 0.1);
        if (active && length > 0.1) {
          beamMesh.scaling.set(1, 1, length);
          beamMesh.position.set(0, 0, length * 0.5);
        }
      },
    };
  }

  let lampsDirty = true;
  let lastLampSyncX = 1e9;
  let lastLampSyncZ = 1e9;

  // ========================================================================= 3. Village Architecture & Landmarks

  function makeGablePrismVD(span: number, h: number, run: number, ridgeAlongZ: boolean): VertexData {
    const hs = span * 0.5;
    const hr = run * 0.5;
    const pos: number[] = [];
    const nrm: number[] = [];
    const idx: number[] = [];
    const addTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], n: [number, number, number]) => {
      const base = pos.length / 3;
      pos.push(...a, ...b, ...c);
      nrm.push(...n, ...n, ...n);
      idx.push(base, base + 1, base + 2);
    };
    if (ridgeAlongZ) {
      // +Z and -Z triangular gable end walls closing the pitched roof cleanly
      addTri([-hs, 0, hr], [hs, 0, hr], [0, h, hr], [0, 0, 1]);
      addTri([hs, 0, hr], [-hs, 0, hr], [0, h, hr], [0, 0, -1]);
      addTri([hs, 0, -hr], [-hs, 0, -hr], [0, h, -hr], [0, 0, -1]);
      addTri([-hs, 0, -hr], [hs, 0, -hr], [0, h, -hr], [0, 0, 1]);
    } else {
      addTri([hr, 0, hs], [hr, 0, -hs], [hr, h, 0], [1, 0, 0]);
      addTri([hr, 0, -hs], [hr, 0, hs], [hr, h, 0], [-1, 0, 0]);
      addTri([-hr, 0, -hs], [-hr, 0, hs], [-hr, h, 0], [-1, 0, 0]);
      addTri([-hr, 0, hs], [-hr, 0, -hs], [-hr, h, 0], [1, 0, 0]);
    }
    const vd = new VertexData();
    vd.positions = pos;
    vd.normals = nrm;
    vd.indices = idx;
    return vd;
  }

  // 3a. Open village maze architecture (cottages, halls, towers, L-workshops, storehouses & stone walls)
  const plasterCache = new Map<number, any>();
  const roofCache = new Map<number, any>();
  const getPlasterMat = (hex: number) => {
    let m = plasterCache.get(hex);
    if (!m) {
      m = K.M(hex, { roughness: 0.92, metalness: 0.02 });
      plasterCache.set(hex, m);
    }
    return m;
  };
  const getRoofMat = (hex: number) => {
    let m = roofCache.get(hex);
    if (!m) {
      m = K.M(hex, { roughness: 0.88, metalness: 0.04 });
      roofCache.set(hex, m);
    }
    return m;
  };

  for (let bi = 0; bi < BUILDING_SPECS.length; bi++) {
    const b = BUILDING_SPECS[bi];
    const pMat = getPlasterMat(b.plasterHex);
    const rMat = getRoofMat(b.roofHex);
    const yaw = b.yaw ?? 0;

    for (let pi = 0; pi < b.parts.length; pi++) {
      const pt = b.parts[pi];
      const tag = `${b.id}_${pi}`;
      const wx = OX + pt.x;
      const wz = OZ + pt.z;
      const wy = gAt(pt.x, pt.z);
      const bGrp = new TransformNode(`Bldg_${tag}`, scene);
      bGrp.position.set(wx, wy, wz);
      bGrp.rotation.y = yaw;
      bGrp.parent = group;

      // Grounded stone plinth foundation sinking -0.25 m into gAt
      const plinthH = b.kind === 'wall' ? 0.5 : 0.65;
      const plinth = vdToMesh(`BPlinth_${tag}`, boxGeo(pt.w + 0.22, plinthH, pt.d + 0.22), darkStoneMat, scene);
      plinth.position.y = plinthH * 0.5 - 0.25;
      plinth.receiveShadows = true;
      plinth.parent = bGrp;

      if (b.kind === 'wall') {
        const body = vdToMesh(`BWall_${tag}`, boxGeo(pt.w, pt.h, pt.d), pt.h >= 2.5 ? stoneMat : pMat, scene);
        body.position.y = pt.h * 0.5;
        body.receiveShadows = true;
        body.parent = bGrp;
        K.addShadowCaster(body, false);

        const coping = vdToMesh(`BWallCap_${tag}`, boxGeo(pt.w + 0.2, 0.18, pt.d + 0.2), darkStoneMat, scene);
        coping.position.y = pt.h + 0.08;
        coping.receiveShadows = true;
        coping.parent = bGrp;
        K.addShadowCaster(coping, false);

        K.colBox(wx, wy - 0.25, wz, pt.w + 0.15, pt.h + 0.45, pt.d + 0.15, yaw, {
          occlude: false,
          noCam: false,
          surface: 'stone',
        });
        continue;
      }

      const baseTop = 0.35;
      if (b.kind === 'tower') {
        const shaftH = pt.h - 2.6;
        const shaft = vdToMesh(`BTowerShaft_${tag}`, boxGeo(pt.w, shaftH, pt.d), pMat, scene);
        shaft.position.y = baseTop + shaftH * 0.5;
        shaft.receiveShadows = true;
        shaft.parent = bGrp;
        K.addShadowCaster(shaft, false);

        // Dark stone mid-stringcourse & belfry sill
        for (const bandY of [baseTop + shaftH * 0.5, baseTop + shaftH]) {
          const band = vdToMesh(`BTowerBand_${tag}_${bandY.toFixed(1)}`, boxGeo(pt.w + 0.35, 0.32, pt.d + 0.35), darkStoneMat, scene);
          band.position.y = bandY;
          band.receiveShadows = true;
          band.parent = bGrp;
          K.addShadowCaster(band, false);
        }

        // Open belfry stage with 4 corner piers & bronze bell silhouette
        const belfryH = 2.4;
        const belfryY = baseTop + shaftH + belfryH * 0.5;
        const pierOffX = pt.w * 0.38;
        const pierOffZ = pt.d * 0.38;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const pier = vdToMesh(`BTowerPier_${tag}_${sx}_${sz}`, boxGeo(0.75, belfryH, 0.75), darkStoneMat, scene);
            pier.position.set(sx * pierOffX, belfryY, sz * pierOffZ);
            pier.receiveShadows = true;
            pier.parent = bGrp;
            K.addShadowCaster(pier, false);
          }
        }
        const bell = vdToMesh(`BTowerBell_${tag}`, coneVD(0.68, 1.15, 8), bronzeMat, scene);
        bell.position.set(0, belfryY + 0.1, 0);
        bell.parent = bGrp;

        // Steep spire cap
        const spireH = 3.4;
        const spire = vdToMesh(`BTowerCap_${tag}`, coneVD(Math.max(pt.w, pt.d) * 0.78, spireH, 4), rMat, scene);
        spire.position.set(0, baseTop + shaftH + belfryH + spireH * 0.5 - 0.05, 0);
        spire.rotation.y = Math.PI * 0.25;
        spire.receiveShadows = true;
        spire.parent = bGrp;
        K.addShadowCaster(spire, false);

        // Tall narrow slit windows on shaft
        for (const side of [-1, 1]) {
          const slit = vdToMesh(`BTowerSlit_${tag}_${side}`, boxGeo(0.1, 1.6, 0.45), shutterWindowMat, scene);
          slit.position.set(side * (pt.w * 0.5 + 0.03), baseTop + shaftH * 0.72, 0);
          slit.parent = bGrp;
        }

        K.colBox(wx, wy - 0.25, wz, pt.w + 0.2, pt.h + 1.5, pt.d + 0.2, yaw, {
          occlude: false,
          noCam: false,
          surface: 'stone',
        });
        continue;
      }

      // Cottage, hall, workshop, storehouse: grounded box body + watertight pitched/hipped roof
      const body = vdToMesh(`BBody_${tag}`, boxGeo(pt.w, pt.h, pt.d), pMat, scene);
      body.position.y = baseTop + pt.h * 0.5;
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      const ridgeAlongZ = pt.d >= pt.w;
      const span = ridgeAlongZ ? pt.w : pt.d;
      const run = ridgeAlongZ ? pt.d : pt.w;
      const wallTop = baseTop + pt.h;

      if (b.kind === 'storehouse') {
        const hipH = Math.min(2.2, span * 0.28);
        const hip = vdToMesh(`BRoofHip_${tag}`, coneVD(0.74, hipH, 4), rMat, scene);
        hip.scaling.set(pt.w + 0.45, 1, pt.d + 0.45);
        hip.rotation.y = Math.PI * 0.25;
        hip.position.y = wallTop + hipH * 0.5 - 0.04;
        hip.receiveShadows = true;
        hip.parent = bGrp;
        K.addShadowCaster(hip, false);
      } else {
        const slopeAngle = b.kind === 'hall' ? 0.52 : 0.5;
        const triH = span * 0.5 * Math.tan(slopeAngle);
        const halfSlopeLen = (span * 0.5) / Math.cos(slopeAngle) + 0.42;
        const roofRun = run + 0.45;
        const roofThick = 0.22;
        const eaveCenterY = wallTop + triH * 0.5 + 0.02;
        const ridgeY = wallTop + triH + 0.1;

        // Solid plaster gable end triangles closing the attic under the pitched roof
        const gable = vdToMesh(`BGable_${tag}`, makeGablePrismVD(span - 0.04, triH + 0.05, run - 0.04, ridgeAlongZ), pMat, scene);
        gable.position.y = wallTop;
        gable.receiveShadows = true;
        gable.parent = bGrp;
        K.addShadowCaster(gable, false);

        for (const s of [-1, 1]) {
          const slope = vdToMesh(
            `BRoof_${tag}_${s}`,
            ridgeAlongZ ? boxGeo(halfSlopeLen, roofThick, roofRun) : boxGeo(roofRun, roofThick, halfSlopeLen),
            rMat,
            scene
          );
          if (ridgeAlongZ) {
            slope.position.set(s * (span * 0.26), eaveCenterY, 0);
            slope.rotation.z = -s * slopeAngle;
          } else {
            slope.position.set(0, eaveCenterY, s * (span * 0.26));
            slope.rotation.x = s * slopeAngle;
          }
          slope.receiveShadows = true;
          slope.parent = bGrp;
          K.addShadowCaster(slope, false);
        }

        const ridge = vdToMesh(
          `BRidge_${tag}`,
          ridgeAlongZ ? boxGeo(0.24, 0.24, roofRun) : boxGeo(roofRun, 0.24, 0.24),
          darkWoodMat,
          scene
        );
        ridge.position.set(0, ridgeY, 0);
        ridge.parent = bGrp;

        // Chimney (cottage, workshop part 0, hall twin chimneys)
        if (b.kind === 'cottage' || (b.kind === 'workshop' && pi === 0)) {
          const chim = vdToMesh(`BChim_${tag}`, boxGeo(0.58, 1.4, 0.58), stoneMat, scene);
          chim.position.set(pt.x < 0 ? -0.45 : 0.45, ridgeY + 0.35, pt.d * 0.2);
          chim.parent = bGrp;
        } else if (b.kind === 'hall') {
          for (const czOff of [-pt.d * 0.28, pt.d * 0.28]) {
            const chim = vdToMesh(`BHallChim_${tag}_${czOff.toFixed(1)}`, boxGeo(0.68, 1.55, 0.68), stoneMat, scene);
            chim.position.set(pt.x < 0 ? -0.6 : 0.6, ridgeY + 0.45, czOff);
            chim.parent = bGrp;
          }
        }
      }

      // Shuttered dark windows on the two long faces (hushed village mood)
      const winCount = b.kind === 'hall' ? 3 : b.kind === 'storehouse' ? 1 : 2;
      const winY = b.kind === 'storehouse' ? baseTop + pt.h * 0.72 : 1.75;
      const winH = b.kind === 'storehouse' ? 0.55 : 0.85;
      const winW = b.kind === 'hall' ? 0.82 : 0.68;
      for (const side of [-1, 1]) {
        for (let wi = 0; wi < winCount; wi++) {
          const frac = winCount === 1 ? 0 : lerp(-0.28, 0.28, wi / (winCount - 1));
          const win = vdToMesh(
            `BWin_${tag}_${side}_${wi}`,
            ridgeAlongZ ? boxGeo(0.08, winH, winW) : boxGeo(winW, winH, 0.08),
            shutterWindowMat,
            scene
          );
          if (ridgeAlongZ) win.position.set(side * (pt.w * 0.5 + 0.03), winY, pt.d * frac);
          else win.position.set(pt.w * frac, winY, side * (pt.d * 0.5 + 0.03));
          win.parent = bGrp;
        }
      }

      K.colBox(wx, wy - 0.25, wz, pt.w + 0.2, pt.h + 1.4, pt.d + 0.2, yaw, {
        occlude: false,
        noCam: false,
        surface: 'stone',
      });
    }
  }

  // Visual shade sheets for all permanently shaded side alleys & dead-end pockets
  for (let i = 0; i < SHADE_RECTS.length; i++) {
    const sr = SHADE_RECTS[i];
    makeShadeSheet(sr.id, (sr.x0 + sr.x1) * 0.5, (sr.z0 + sr.z1) * 0.5, sr.x1 - sr.x0, sr.z1 - sr.z0);
  }

  // 3b. 3 permanent shade alcoves with still, ash-grey darkened creatures (never revived, never animated)
  for (let i = 0; i < DARK_ALCOVES.length; i++) {
    const a = DARK_ALCOVES[i];
    const [ax, az] = a.pos;
    const wx = OX + ax;
    const wz = OZ + az;
    const wy = gAt(ax, az);
    const aGrp = new TransformNode(`DarkAlcove_${i}`, scene);
    aGrp.position.set(wx, wy, wz);
    aGrp.parent = group;

    // Grounded timber lean-to shade canopy (real permanent BoxOccluder)
    for (const sz of [-1.25, 1.25]) {
      const post = vdToMesh(`AlcovePost_${i}_${sz}`, boxGeo(0.22, 2.5, 0.22), darkWoodMat, scene);
      post.position.set(-a.side * 0.9, 1.2, sz);
      post.receiveShadows = true;
      post.parent = aGrp;
      K.addShadowCaster(post, false);
    }
    const roof = vdToMesh(`AlcoveRoof_${i}`, boxGeo(2.5, 0.22, 2.9), darkWoodMat, scene);
    roof.position.set(0, 2.48, 0);
    roof.receiveShadows = true;
    roof.parent = aGrp;
    K.addShadowCaster(roof, false);

    w.occ.push({
      type: 'box',
      x: wx,
      z: wz,
      y0: wy + 2.32,
      y1: wy + 2.62,
      hw: 1.35,
      hd: 1.5,
      c: 1,
      s: 0,
      t: 0,
    });

    // Still, curled ash-grey darkened creature (grounded, zero animation, zero glow)
    const fig = new TransformNode(`DarkCreature_${i}`, scene);
    fig.position.set(a.side * 0.2, 0, 0);
    fig.rotation.y = a.side < 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
    fig.parent = aGrp;

    const cBody = vdToMesh(`DarkBody_${i}`, sphereVD(0.32, 10), ashCreatureMat, scene);
    cBody.scaling.set(1.15, 0.72, 1.25);
    cBody.position.set(0, 0.21, 0);
    cBody.receiveShadows = true;
    cBody.parent = fig;

    const cHead = vdToMesh(`DarkHead_${i}`, sphereVD(0.2, 10), ashCreatureMat, scene);
    cHead.position.set(0, 0.26, 0.28);
    cHead.receiveShadows = true;
    cHead.parent = fig;

    for (const ex of [-0.12, 0.12]) {
      const ear = vdToMesh(`DarkEar_${i}_${ex}`, coneVD(0.06, 0.2, 6), ashCreatureMat, scene);
      ear.position.set(ex, 0.33, 0.24);
      ear.rotation.z = ex < 0 ? 0.75 : -0.75;
      ear.rotation.x = 0.3;
      ear.parent = fig;
    }
  }

  // 3c. Act 2 Scenic Brook shimmering water plane + grounded riverside boulders + stone bridge abutments
  const brookWaterMat = makeEmissiveMat('BrookWaterMat', 0x4ca8c4, 0.58, false);
  const brookWaterVD = planeVD(75.0, 17.0, true);
  rotateXVD(brookWaterVD, Math.PI / 2);
  const brookWater = vdToMesh('BrookWaterPlane', brookWaterVD, brookWaterMat, scene);
  brookWater.position.set(OX, -1.35, OZ + 115.0);
  brookWater.isPickable = false;
  brookWater.parent = group;

  // Grounded mossy boulders along both wider brook banks (leaving x: -7..7 clear for step-out ramp & bridge)
  const riverRocks: readonly [number, number, number][] = [
    [-31.5, 108.5, 1.15],
    [-25.5, 114.5, 1.25],
    [-28.5, 121.0, 1.0],
    [-18.0, 109.0, 1.05],
    [-19.5, 120.5, 1.1],
    [-10.2, 108.5, 0.95],
    [-11.5, 115.0, 1.15],
    [-9.2, 121.0, 0.85],
    [9.4, 109.0, 1.05],
    [11.4, 116.0, 1.2],
    [9.0, 121.5, 0.9],
    [18.5, 108.5, 1.1],
    [20.0, 121.0, 1.0],
    [26.5, 113.5, 1.3],
    [31.0, 109.0, 1.05],
    [29.5, 120.5, 1.15],
  ];
  for (let i = 0; i < riverRocks.length; i++) {
    const [rx, rz, rs] = riverRocks[i];
    const ry = gAt(rx, rz);
    const rk = vdToMesh(`RiverRock_${i}`, sphereVD(rs, 8), mossRockMat, scene);
    rk.scaling.set(1.25, 0.62, 1.05);
    rk.position.set(OX + rx, ry + rs * 0.22, OZ + rz);
    rk.receiveShadows = true;
    rk.parent = group;
    K.addShadowCaster(rk, false);
  }

  // Grounded stone south & north bridge abutments connecting terrain cleanly to the bridge deck at y = 0.05
  for (const [tag, az0, az1] of [
    ['South', 105.0, 107.6],
    ['North', 122.4, 125.0],
  ] as const) {
    const azMid = (az0 + az1) * 0.5;
    const ad = az1 - az0;
    const abut = vdToMesh(`BridgeAbut_${tag}`, boxGeo(BRIDGE_HALF_W * 2 + 0.4, 2.24, ad), stoneMat, scene);
    abut.position.set(OX, -1.08, OZ + azMid);
    abut.receiveShadows = true;
    abut.parent = group;
    K.addShadowCaster(abut, false);
    K.colBox(OX, -2.2, OZ + azMid, BRIDGE_HALF_W * 2 + 0.4, 2.24, ad, 0, {
      occlude: false,
      noCam: true,
      surface: 'stone',
    });
  }

  // Grounded stone bridge entrance portal (z = 107.5) & exit piers (z = 122.5)
  for (const px of [-2.85, 2.85]) {
    const sPier = vdToMesh(`BridgePortalPierS_${px}`, boxGeo(0.62, 7.6, 0.62), darkStoneMat, scene);
    sPier.position.set(OX + px, 1.6, OZ + BRIDGE_Z0);
    sPier.receiveShadows = true;
    sPier.parent = group;
    K.addShadowCaster(sPier, false);
    K.colBox(OX + px, -2.2, OZ + BRIDGE_Z0, 0.64, 7.6, 0.64, 0, { occlude: false, noCam: true, surface: 'stone' });

    const nPier = vdToMesh(`BridgePortalPierN_${px}`, boxGeo(0.58, 3.3, 0.58), darkStoneMat, scene);
    nPier.position.set(OX + px, -0.55, OZ + BRIDGE_Z1);
    nPier.receiveShadows = true;
    nPier.parent = group;
    K.addShadowCaster(nPier, false);
    K.colBox(OX + px, -2.2, OZ + BRIDGE_Z1, 0.6, 3.3, 0.6, 0, { occlude: false, noCam: true, surface: 'stone' });
  }
  const bridgeLintel = vdToMesh('BridgePortalLintel', boxGeo(6.4, 0.36, 0.62), stoneMat, scene);
  bridgeLintel.position.set(OX, 5.42, OZ + BRIDGE_Z0);
  bridgeLintel.receiveShadows = true;
  bridgeLintel.parent = group;
  K.addShadowCaster(bridgeLintel, false);

  // Bridge Crystal receptor mounted in the archway keystone at (0, 2.35, 107.5) + flush floor rune at (0, 0.08, 107.5)
  const bridgeCrystalMat = makeEmissiveMat('BridgeCrystalMat', 0x456085);
  const bridgeCrystal = vdToMesh('BridgeCrystal', octaVD(0.36), bridgeCrystalMat, scene);
  bridgeCrystal.position.set(OX + ACT2_CRYSTAL_POS[0], 4.95, OZ + ACT2_CRYSTAL_POS[1]);
  bridgeCrystal.parent = group;

  const bridgeRuneMat = makeEmissiveMat('BridgeRuneMat', 0x456085, 0.85, false);
  bridgeRuneMat.zOffset = -2;
  const bridgeRune = vdToMesh('BridgeThresholdRune', cylVD(0.55, 0.62, 0.04, 16), bridgeRuneMat, scene);
  bridgeRune.position.set(OX + ACT2_CRYSTAL_POS[0], 0.07, OZ + ACT2_CRYSTAL_POS[1]);
  bridgeRune.parent = group;

  // Grounded riverbed bridge support piers & bronze rail stanchions (zero floating bridge rails!)
  const bridgeRailRibbonMats: StandardMaterial[] = [];
  for (const rz of [111.5, 118.5]) {
    for (const rx of [-2.55, 2.55]) {
      const pier = vdToMesh(`BridgeRiverPier_${rz}_${rx}`, cylVD(0.24, 0.34, 2.15, 8), darkStoneMat, scene);
      pier.position.set(OX + rx, -1.02, OZ + rz);
      pier.receiveShadows = true;
      pier.parent = group;
      K.addShadowCaster(pier, false);

      const post = vdToMesh(`BridgeRailPost_${rz}_${rx}`, cylVD(0.08, 0.1, 0.85, 8), bronzeMat, scene);
      post.position.set(OX + rx, 0.48, OZ + rz);
      post.parent = group;
    }
  }
  for (const rx of [-2.55, 2.55]) {
    const rMat = makeEmissiveMat(`BridgeRailRibbonMat_${rx}`, 0x8fb8d6, 0.25, false);
    const ribbon = vdToMesh(`BridgeRailRibbon_${rx}`, boxGeo(0.08, 0.1, BRIDGE_Z1 - BRIDGE_Z0), rMat, scene);
    ribbon.position.set(OX + rx, 0.82, OZ + (BRIDGE_Z0 + BRIDGE_Z1) * 0.5);
    ribbon.parent = group;
    bridgeRailRibbonMats.push(rMat);
  }

  // 3d. Act 4 Light Shrine sanctuary halo, 4 grounded food bowls, Forest Edge trees, and Great Tree landmark
  const shrineWy = gAt(SHRINE_POS[0], SHRINE_POS[1]);
  const shrineGrp = new TransformNode('ShrineTerraceGrp', scene);
  shrineGrp.position.set(OX + SHRINE_POS[0], shrineWy, OZ + SHRINE_POS[1]);
  shrineGrp.parent = group;
  const shrineHalo = makeGroundHalo('ShrineSanctuaryHalo', 8.8, 0xffd268, shrineGrp, 0.44);

  const berryMat = makeEmissiveMat('FoodBowlBerriesMat', 0xffc84e);
  for (let i = 0; i < LIVING_CREATURE_SPECS.length; i++) {
    const [bx, bz] = LIVING_CREATURE_SPECS[i].bowl;
    const by = gAt(bx, bz);
    const bGrp = new TransformNode(`FoodBowl_${i}`, scene);
    bGrp.position.set(OX + bx, by, OZ + bz);
    bGrp.parent = group;

    const rim = vdToMesh(`FoodBowlRim_${i}`, cylVD(0.46, 0.34, 0.24, 12), bowlWoodMat, scene);
    rim.position.y = 0.1;
    rim.receiveShadows = true;
    rim.parent = bGrp;
    K.addShadowCaster(rim, false);

    const grain = vdToMesh(`FoodBowlGrain_${i}`, sphereVD(0.32, 10), berryMat, scene);
    grain.scaling.set(1.0, 0.45, 1.0);
    grain.position.y = 0.2;
    grain.parent = bGrp;

    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + i;
      const berry = vdToMesh(`FoodBerry_${i}_${k}`, sphereVD(0.09, 6), berryMat, scene);
      berry.position.set(Math.cos(a) * 0.14, 0.29, Math.sin(a) * 0.14);
      berry.parent = bGrp;
    }
  }

  // Flanking Forest Edge trees (z: 234..254, x: -32..-6 and 6..32) batched via ThinInstances
  const forestCoords: readonly [number, number, number][] = [
    [-31.5, 235.0, 1.1],
    [-26.5, 237.5, 1.02],
    [-21.5, 235.0, 1.15],
    [-16.5, 237.0, 1.05],
    [-11.8, 234.5, 1.05],
    [-8.4, 236.0, 0.95],
    [-6.2, 238.5, 0.92],
    [-30.5, 242.5, 1.2],
    [-24.0, 243.0, 1.12],
    [-18.0, 242.0, 1.18],
    [-11.4, 241.0, 1.15],
    [-7.8, 243.5, 1.1],
    [-31.0, 249.5, 1.18],
    [-25.5, 248.5, 1.22],
    [-19.5, 250.0, 1.14],
    [-14.5, 247.5, 1.16],
    [-10.6, 247.5, 1.2],
    [-6.6, 250.5, 1.05],
    [-28.0, 253.5, 1.16],
    [-17.0, 253.0, 1.12],
    [-11.2, 253.0, 1.15],
    [6.2, 238.5, 0.92],
    [8.4, 236.0, 0.96],
    [11.8, 234.5, 1.0],
    [16.5, 237.0, 1.08],
    [21.5, 235.0, 1.14],
    [26.5, 237.5, 1.04],
    [31.5, 235.0, 1.12],
    [7.8, 243.5, 1.08],
    [11.4, 241.0, 1.18],
    [18.0, 242.0, 1.16],
    [24.0, 243.0, 1.1],
    [30.5, 242.5, 1.22],
    [6.6, 250.5, 1.06],
    [10.6, 247.5, 1.22],
    [14.5, 247.5, 1.14],
    [19.5, 250.0, 1.16],
    [25.5, 248.5, 1.2],
    [31.0, 249.5, 1.18],
    [11.2, 253.0, 1.14],
    [17.0, 253.0, 1.12],
    [28.0, 253.5, 1.18],
  ];
  const fTrunkMesh = vdToMesh('ForestEdgeTrunks', cylVD(0.28, 0.42, 4.4, 8), barkMat, scene);
  fTrunkMesh.receiveShadows = true;
  fTrunkMesh.parent = group;
  K.addShadowCaster(fTrunkMesh, false);

  const fCanopyLowMesh = vdToMesh('ForestEdgeCanopyLow', coneVD(2.1, 4.8, 9), pineLeafMat, scene);
  fCanopyLowMesh.receiveShadows = true;
  fCanopyLowMesh.parent = group;
  K.addShadowCaster(fCanopyLowMesh, false);

  const fCanopyTopMesh = vdToMesh('ForestEdgeCanopyTop', coneVD(1.5, 3.8, 9), crownLeafMat, scene);
  fCanopyTopMesh.receiveShadows = true;
  fCanopyTopMesh.parent = group;
  K.addShadowCaster(fCanopyTopMesh, false);

  const trunkInsts: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = [];
  const lowInsts: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = [];
  const topInsts: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number }[] = [];
  for (let i = 0; i < forestCoords.length; i++) {
    const [fx, fz, sc] = forestCoords[i];
    const fy = gAt(fx, fz);
    const yaw = i * 1.17;
    trunkInsts.push({ x: OX + fx, y: fy + 2.0 * sc - 0.25, z: OZ + fz, sx: sc, sy: sc, sz: sc, yaw });
    lowInsts.push({ x: OX + fx, y: fy + 5.2 * sc, z: OZ + fz, sx: sc, sy: sc, sz: sc, yaw });
    topInsts.push({ x: OX + fx, y: fy + 7.8 * sc, z: OZ + fz, sx: sc, sy: sc, sz: sc, yaw });
    if (fz <= 247 && Math.abs(fx) <= 33.5) {
      K.colCyl(OX + fx, OZ + fz, 0.45 * sc, fy, fy + 4.0 * sc, { noCam: true, surface: 'wood' });
    }
  }
  applyThinInstances(fTrunkMesh, trunkInsts);
  applyThinInstances(fCanopyLowMesh, lowInsts);
  applyThinInstances(fCanopyTopMesh, topInsts);

  // Towering grounded Great Tree landmark at (0, 243) — rises ~24 m above terrace, visible from Entry Plaza!
  const gtWy = gAt(GREAT_TREE_POS[0], GREAT_TREE_POS[1]);
  const gtWx = OX + GREAT_TREE_POS[0];
  const gtWz = OZ + GREAT_TREE_POS[1];
  const gtGrp = new TransformNode('GreatTreeLandmark', scene);
  gtGrp.position.set(gtWx, gtWy, gtWz);
  gtGrp.parent = group;

  const gtTrunk = vdToMesh('GreatTreeTrunk', cylVD(1.25, 2.25, 15.2, 12), barkMat, scene);
  gtTrunk.position.y = 7.3;
  gtTrunk.receiveShadows = true;
  gtTrunk.parent = gtGrp;
  K.addShadowCaster(gtTrunk, false);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const buttress = vdToMesh(`GreatTreeRoot_${i}`, boxGeo(0.95, 4.4, 2.6), barkMat, scene);
    buttress.position.set(Math.sin(a) * 2.1, 1.15, Math.cos(a) * 2.1);
    buttress.rotation.y = a;
    buttress.rotation.x = 0.52;
    buttress.receiveShadows = true;
    buttress.parent = gtGrp;
    K.addShadowCaster(buttress, false);
  }

  // Tiered sunlit canopy rising to ~24 m
  const gtCanopySpecs: readonly [number, number, number, number, number, number, boolean][] = [
    [0, 15.5, 0, 7.6, 3.6, 7.2, false],
    [-4.2, 14.2, -1.6, 4.8, 2.9, 4.6, false],
    [4.4, 14.4, -1.2, 4.8, 2.9, 4.6, false],
    [0, 18.8, -0.4, 6.4, 3.4, 6.0, false],
    [0, 21.8, 0, 4.6, 2.9, 4.4, true],
  ];
  for (let i = 0; i < gtCanopySpecs.length; i++) {
    const [cx, cy, cz, sx, sy, sz, sunTop] = gtCanopySpecs[i];
    const crown = vdToMesh(`GreatTreeCrown_${i}`, sphereVD(1.0, 12), sunTop ? sunCrownMat : crownLeafMat, scene);
    crown.scaling.set(sx, sy, sz);
    crown.position.set(cx, cy, cz);
    crown.receiveShadows = true;
    crown.parent = gtGrp;
    K.addShadowCaster(crown, false);
  }
  K.colCyl(gtWx, gtWz, 2.15, gtWy - 0.4, gtWy + 14.0, { noCam: true, surface: 'wood' });

  // ========================================================================= 4. Carryable Lantern (Entry Plaza)

  const hookWx = OX + LANTERN_HOOK_POS[0];
  const hookWz = OZ + LANTERN_HOOK_POS[1];
  const hookWy = gAt(LANTERN_HOOK_POS[0], LANTERN_HOOK_POS[1]);

  // Grounded hook post at (1.6, 6.0)
  const hookGrp = new TransformNode('LanternHookPost', scene);
  hookGrp.position.set(hookWx, hookWy, hookWz);
  hookGrp.parent = group;

  const hookBase = vdToMesh('LanternHookBase', cylVD(0.32, 0.42, 0.24, 8), darkStoneMat, scene);
  hookBase.position.y = 0.1;
  hookBase.receiveShadows = true;
  hookBase.parent = hookGrp;
  K.addShadowCaster(hookBase, false);

  const hookPole = vdToMesh('LanternHookPole', cylVD(0.08, 0.11, 1.65, 8), woodMat, scene);
  hookPole.position.y = 0.88;
  hookPole.parent = hookGrp;
  K.addShadowCaster(hookPole, false);

  const hookArm = vdToMesh('LanternHookArm', boxGeo(0.55, 0.08, 0.08), bronzeMat, scene);
  hookArm.position.set(-0.22, 1.66, 0);
  hookArm.parent = hookGrp;
  K.colCyl(hookWx, hookWz, 0.28, hookWy, hookWy + 1.65, { noCam: true, surface: 'wood' });

  // Portable Lantern mesh
  const lanGrp = new TransformNode('VillageLanternGrp', scene);
  lanGrp.position.set(hookWx - 0.35, hookWy + 1.02, hookWz);
  lanGrp.parent = group;

  const lanFoot = vdToMesh('VillageLanFoot', cylVD(0.22, 0.26, 0.08, 10), bronzeMat, scene);
  lanFoot.position.y = 0.04;
  lanFoot.parent = lanGrp;

  const lanCore = vdToMesh('VillageLanCore', octaVD(0.24), makeEmissiveMat('VillageLanCoreMat', 0xffd466), scene);
  lanCore.position.y = 0.34;
  lanCore.parent = lanGrp;

  const lanCap = vdToMesh('VillageLanCap', coneVD(0.24, 0.18, 8), bronzeMat, scene);
  lanCap.position.y = 0.62;
  lanCap.parent = lanGrp;

  const lanHalo = makeGroundHalo('VillageLanHalo', LANTERN_POOL_R, 0xffcc60, lanGrp, 0.38);
  lanHalo.mesh.position.y = hookWy - (hookWy + 1.02) + 0.06;
  const lanLamp = makeLampEntry('Carryable Lantern', hookWx, hookWy, hookWz, LANTERN_POOL_R);

  const lantern = {
    carried: false,
    onHook: true,
    wx: hookWx,
    wy: hookWy,
    wz: hookWz,
    meshY: hookWy + 1.02,
  };

  function toggleLantern(): void {
    if (!lantern.carried) {
      lantern.carried = true;
      lantern.onHook = false;
      if (K.sfx) K.sfx('switch');
      lampsDirty = true;
    } else {
      lantern.carried = false;
      lantern.onHook = false;
      const p = K.P.pos;
      const lx = clamp(p.x - OX, -33.0, 33.0);
      const lz = clamp(p.z - OZ, -3.0, 246.0);
      const gy = surfaceYAt(lx, lz);
      lantern.wx = OX + lx;
      lantern.wz = OZ + lz;
      lantern.wy = gy;
      lantern.meshY = gy;
      lanGrp.position.set(lantern.wx, lantern.meshY, lantern.wz);
      lanHalo.mesh.position.y = 0.06;
      lanLamp.pos.set(lantern.wx, gy, lantern.wz);
      lanLamp.group.position.set(lantern.wx, gy, lantern.wz);
      lanInter.pos.set(lantern.wx, gy + 0.65, lantern.wz);
      if (K.sfx) K.sfx('switch');
      lampsDirty = true;
    }
  }

  const lanInter: Interactable = {
    pos: new Vector3(hookWx, hookWy + 0.9, hookWz),
    r: 2.5,
    label: () => (lantern.carried ? 'Set Down Lantern' : 'Pick Up Lantern'),
    use: toggleLantern,
  };
  w.inter.push(lanInter);

  // ========================================================================= 5. Act 1 — Town Square & Reclamation Beacon

  let act1ShutterOpen = false;
  let act1MirrorIdx = 0;
  let act1BeaconLit = false;

  // Grounded Act 1 overhead shutter pergola spanning z: 50..64 across the lane (with frame at (-4.5, 54))
  const act1ShutterGrp = new TransformNode('Act1ShutterGrp', scene);
  act1ShutterGrp.position.set(OX, gAt(0, 57), OZ + 57.0);
  act1ShutterGrp.parent = group;

  for (const sx of [-8.4, 8.4]) {
    for (const sz of [50.0, 57.0, 64.0]) {
      const py = gAt(sx, sz);
      const post = vdToMesh(`Act1ShutterPost_${sx}_${sz}`, boxGeo(0.42, 4.0, 0.42), darkStoneMat, scene);
      post.position.set(OX + sx, py + 1.92, OZ + sz);
      post.receiveShadows = true;
      post.parent = group;
      K.addShadowCaster(post, false);
      K.colBox(OX + sx, py, OZ + sz, 0.44, 4.0, 0.44, 0, { occlude: false, noCam: true, surface: 'stone' });
    }
    const rail = vdToMesh(`Act1ShutterRail_${sx}`, boxGeo(0.32, 0.28, 14.6), stoneMat, scene);
    rail.position.set(OX + sx, gAt(sx, 57) + 3.85, OZ + 57.0);
    rail.parent = group;
  }

  // Grounded shutter winch pylon at (-4.5, 54) tying the lever to the overhead shade shutter
  const act1WinchWy = gAt(ACT1_SHUTTER_POS[0], ACT1_SHUTTER_POS[1]);
  const act1Winch = vdToMesh('Act1ShutterWinch', boxGeo(0.7, 3.85, 0.7), darkStoneMat, scene);
  act1Winch.position.set(OX + ACT1_SHUTTER_POS[0], act1WinchWy + 1.9, OZ + ACT1_SHUTTER_POS[1]);
  act1Winch.receiveShadows = true;
  act1Winch.parent = group;
  K.addShadowCaster(act1Winch, false);
  K.colBox(OX + ACT1_SHUTTER_POS[0], act1WinchWy, OZ + ACT1_SHUTTER_POS[1], 0.72, 3.85, 0.72, 0, {
    occlude: false,
    noCam: true,
    surface: 'stone',
  });

  // Two opposing sliding roof blades covering z: 50..64, x: -8.2..8.2 when closed
  const act1BladeW = 8.2;
  const act1BladeL = vdToMesh('Act1ShutterBladeL', boxGeo(act1BladeW, 0.24, 14.0), darkWoodMat, scene);
  const act1BladeR = vdToMesh('Act1ShutterBladeR', boxGeo(act1BladeW, 0.24, 14.0), darkWoodMat, scene);
  for (const b of [act1BladeL, act1BladeR]) {
    b.receiveShadows = true;
    b.parent = act1ShutterGrp;
    K.addShadowCaster(b, false);
  }
  const act1Occ: BoxOccluder = {
    type: 'box',
    x: OX,
    z: OZ + 57.0,
    y0: 3.7,
    y1: 4.1,
    hw: 8.3,
    hd: 7.0,
    c: 1,
    s: 0,
    t: 0,
  };
  w.occ.push(act1Occ);
  const act1ShadeSheet = makeShadeSheet('Act1ShadeBand', 0, 57.0, 20.4, 14.0);
  let act1OpenFrac = 0;

  // Grounded Reclamation Beacon at (0, 68)
  const b1Wx = OX + ACT1_BEACON_POS[0];
  const b1Wz = OZ + ACT1_BEACON_POS[1];
  const b1Wy = gAt(ACT1_BEACON_POS[0], ACT1_BEACON_POS[1]);
  const beaconGrp = new TransformNode('Act1ReclamationBeacon', scene);
  beaconGrp.position.set(b1Wx, b1Wy, b1Wz);
  beaconGrp.parent = group;

  const b1Base = vdToMesh('BeaconBase', cylVD(0.95, 1.18, 0.42, 8), darkStoneMat, scene);
  b1Base.position.y = 0.18;
  b1Base.receiveShadows = true;
  b1Base.parent = beaconGrp;
  K.addShadowCaster(b1Base, false);

  const b1Ped = vdToMesh('BeaconPed', cylVD(0.68, 0.84, 0.92, 8), stoneMat, scene);
  b1Ped.position.y = 0.82;
  b1Ped.receiveShadows = true;
  b1Ped.parent = beaconGrp;
  K.addShadowCaster(b1Ped, false);

  const b1Bowl = vdToMesh('BeaconBowl', cylVD(0.92, 0.62, 0.48, 8), bronzeMat, scene);
  b1Bowl.position.y = 1.48;
  b1Bowl.receiveShadows = true;
  b1Bowl.parent = beaconGrp;
  K.addShadowCaster(b1Bowl, false);

  const b1Flame = vdToMesh('BeaconFlame', octaVD(0.54), makeEmissiveMat('BeaconFlameMat', 0xffc44d), scene);
  b1Flame.position.y = 2.15;
  b1Flame.setEnabled(false);
  b1Flame.parent = beaconGrp;

  const b1Halo = makeGroundHalo('BeaconHavenHalo', ACT1_BEACON_R, 0xffca5a, beaconGrp, 0.42);
  b1Halo.mesh.setEnabled(false);
  K.colCyl(b1Wx, b1Wz, 0.95, b1Wy, b1Wy + 2.2, { noCam: true, surface: 'stone' });
  const beaconLamp = makeLampEntry('Reclamation Beacon', b1Wx, b1Wy, b1Wz, 0);

  function igniteAct1Beacon(): void {
    if (act1BeaconLit) return;
    act1BeaconLit = true;
    b1Flame.setEnabled(true);
    b1Halo.mesh.setEnabled(true);
    beaconLamp.r = ACT1_BEACON_R;
    lampsDirty = true;
    if (K.sfx) K.sfx('open');
    emitSparkBurst(b1Wx, b1Wy + 2.15, b1Wz, 28);
  }

  function syncAct1Logic(): void {
    if (act1ShutterOpen && act1MirrorIdx === 1) {
      igniteAct1Beacon();
    }
  }

  const act1Lever = buildLever(
    'act1_shutter',
    ACT1_LEVER_POS[0],
    ACT1_LEVER_POS[1],
    () => (act1ShutterOpen ? 'Close Act 1 Shadow Shutter' : 'Open Act 1 Shadow Shutter'),
    () => {
      act1ShutterOpen = !act1ShutterOpen;
      act1Lever.setOn(act1ShutterOpen);
      if (K.sfx) K.sfx('switch');
      syncAct1Logic();
    }
  );

  // Act 1 Prism Mirror at (4.5, 56) — 3 yaw detents; detent 1 aims directly at (0, 68)
  const act1AimYaw = Math.atan2(ACT1_BEACON_POS[0] - ACT1_MIRROR_POS[0], ACT1_BEACON_POS[1] - ACT1_MIRROR_POS[1]);
  const act1YawAngles: readonly [number, number, number] = [act1AimYaw - 0.72, act1AimYaw, act1AimYaw + 0.72];
  let act1CurYaw = act1YawAngles[0];
  const act1BeamDist = Math.hypot(ACT1_BEACON_POS[0] - ACT1_MIRROR_POS[0], ACT1_BEACON_POS[1] - ACT1_MIRROR_POS[1]);

  const act1Mirror = buildMirrorPedestal(
    'act1_mirror',
    ACT1_MIRROR_POS[0],
    ACT1_MIRROR_POS[1],
    act1YawAngles[0],
    () => `Rotate Act 1 Prism Mirror (${act1MirrorIdx + 1}/3)`,
    () => {
      act1MirrorIdx = (act1MirrorIdx + 1) % 3;
      if (K.sfx) K.sfx('switch');
      syncAct1Logic();
    }
  );

  function applyAct1ShutterVisuals(): void {
    const off = act1OpenFrac * 5.2;
    act1BladeL.position.set(-act1BladeW * 0.5 - off, 3.92, 0);
    act1BladeR.position.set(act1BladeW * 0.5 + off, 3.92, 0);
    const shaded = !act1ShutterOpen && !act1BeaconLit;
    act1Occ.y0 = shaded ? 3.7 : -1e4;
    act1Occ.y1 = shaded ? 4.1 : -1e4 + 0.5;
    act1ShadeSheet.mesh.setEnabled(shaded);
  }
  applyAct1ShutterVisuals();

  // ========================================================================= 6. Act 2 — Bridge Shutter, Mirror & Light-Solid Bridge

  let act2ShutterOpen = false;
  let act2MirrorIdx = 0;
  let act2BridgeSolid = false;

  // Grounded Act 2 overhead shutter pergola at (5.8, 101) shading the bridge mirror at (4.6, 104.5)
  const act2ShutterGrp = new TransformNode('Act2ShutterGrp', scene);
  act2ShutterGrp.position.set(OX + ACT2_SHUTTER_POS[0], gAt(ACT2_SHUTTER_POS[0], ACT2_SHUTTER_POS[1]), OZ + ACT2_SHUTTER_POS[1]);
  act2ShutterGrp.parent = group;

  for (const px of [3.2, 7.6]) {
    for (const pz of [99.6, 105.6]) {
      const py = gAt(px, pz);
      const post = vdToMesh(`Act2ShutterPost_${px}_${pz}`, boxGeo(0.32, 3.8, 0.32), darkStoneMat, scene);
      post.position.set(OX + px, py + 1.85, OZ + pz);
      post.receiveShadows = true;
      post.parent = group;
      K.addShadowCaster(post, false);
      K.colBox(OX + px, py, OZ + pz, 0.34, 3.8, 0.34, 0, { occlude: false, noCam: true, surface: 'stone' });
    }
  }
  const act2Blade = vdToMesh('Act2ShutterBlade', boxGeo(4.8, 0.24, 6.4), darkWoodMat, scene);
  act2Blade.receiveShadows = true;
  act2Blade.parent = group;
  K.addShadowCaster(act2Blade, false);

  const act2Occ: BoxOccluder = {
    type: 'box',
    x: OX + 5.4,
    z: OZ + 102.6,
    y0: 3.6,
    y1: 3.95,
    hw: 2.4,
    hd: 3.2,
    c: 1,
    s: 0,
    t: 0,
  };
  w.occ.push(act2Occ);
  let act2OpenFrac = 0;

  // Light-Solid Bridge deck (x: -2.6..2.6, z: 107.5..122.5, y = 0.05)
  const bridgeMat = makeEmissiveMat('LightSolidBridgeMat', 0x90bcd8, 0.22, false);
  const bridgeDeck = vdToMesh('LightSolidBridgeDeck', boxGeo(BRIDGE_HALF_W * 2, 0.2, BRIDGE_Z1 - BRIDGE_Z0), bridgeMat, scene);
  bridgeDeck.position.set(OX, BRIDGE_DECK_Y - 0.1, OZ + (BRIDGE_Z0 + BRIDGE_Z1) * 0.5);
  bridgeDeck.parent = group;

  // Disabled when unlit (y0 = -1e4, y1 = -1e4 + 1 -> ZERO invisible collider!)
  const bridgeCol: BoxCollider = K.colBox(
    OX,
    -1e4,
    OZ + (BRIDGE_Z0 + BRIDGE_Z1) * 0.5,
    BRIDGE_HALF_W * 2,
    1.0,
    BRIDGE_Z1 - BRIDGE_Z0,
    0,
    { occlude: false, noCam: true, surface: 'stone' }
  );

  function syncAct2Bridge(playCue = false): void {
    const nextSolid = act2ShutterOpen && act2MirrorIdx === 1;
    const becameSolid = nextSolid && !act2BridgeSolid;
    act2BridgeSolid = nextSolid;
    if (act2BridgeSolid) {
      bridgeCol.y0 = -0.35;
      bridgeCol.y1 = 0.06;
      bridgeMat.alpha = 0.94;
      bridgeMat.emissiveColor.set(1.48, 1.18, 0.42);
      bridgeCrystalMat.emissiveColor.set(1.6, 1.32, 0.46);
      bridgeRuneMat.emissiveColor.set(1.5, 1.24, 0.44);
      for (const rm of bridgeRailRibbonMats) {
        rm.alpha = 0.88;
        rm.emissiveColor.set(1.45, 1.18, 0.42);
      }
      if (becameSolid && playCue) {
        if (K.sfx) K.sfx('open');
        emitSparkBurst(OX, 2.3, OZ + BRIDGE_Z0, 22);
      }
    } else {
      bridgeCol.y0 = -1e4;
      bridgeCol.y1 = -1e4 + 1;
      bridgeMat.alpha = 0.22;
      bridgeMat.emissiveColor.set(0.56, 0.74, 0.88);
      bridgeCrystalMat.emissiveColor.set(0.28, 0.38, 0.54);
      bridgeRuneMat.emissiveColor.set(0.28, 0.38, 0.54);
      for (const rm of bridgeRailRibbonMats) {
        rm.alpha = 0.22;
        rm.emissiveColor.set(0.5, 0.68, 0.82);
      }
    }
  }

  const act2Lever = buildLever(
    'act2_shutter',
    ACT2_LEVER_POS[0],
    ACT2_LEVER_POS[1],
    () => (act2ShutterOpen ? 'Close Act 2 Bridge Shutter' : 'Open Act 2 Bridge Shutter'),
    () => {
      act2ShutterOpen = !act2ShutterOpen;
      act2Lever.setOn(act2ShutterOpen);
      if (K.sfx) K.sfx('switch');
      syncAct2Bridge(true);
    }
  );

  // Act 2 Bridge Mirror at (4.6, 104.5) — 3 yaw detents; detent 1 aims directly at (0, 107.5)
  const act2AimYaw = Math.atan2(ACT2_CRYSTAL_POS[0] - ACT2_MIRROR_POS[0], ACT2_CRYSTAL_POS[1] - ACT2_MIRROR_POS[1]);
  const act2YawAngles: readonly [number, number, number] = [act2AimYaw - 0.72, act2AimYaw, act2AimYaw + 0.72];
  let act2CurYaw = act2YawAngles[0];
  const act2Mirror = buildMirrorPedestal(
    'act2_mirror',
    ACT2_MIRROR_POS[0],
    ACT2_MIRROR_POS[1],
    act2YawAngles[0],
    () => `Rotate Act 2 Bridge Mirror (${act2MirrorIdx + 1}/3)`,
    () => {
      act2MirrorIdx = (act2MirrorIdx + 1) % 3;
      if (K.sfx) K.sfx('switch');
      syncAct2Bridge(true);
    }
  );
  const act2HorizDist = Math.hypot(ACT2_CRYSTAL_POS[0] - ACT2_MIRROR_POS[0], ACT2_CRYSTAL_POS[1] - ACT2_MIRROR_POS[1]);
  const act2Dy = 2.32 - act2Mirror.beamY;
  const act2BeamLen = Math.hypot(act2HorizDist, act2Dy);
  const act2BeamPitch = -Math.atan2(act2Dy, act2HorizDist);

  function applyAct2ShutterVisuals(): void {
    const bx = 5.4 + act2OpenFrac * 4.4;
    const by = gAt(5.4, 102.6) + 3.76;
    act2Blade.position.set(OX + bx, by, OZ + 102.6);
    act2Occ.x = OX + bx;
    act2Occ.y0 = act2ShutterOpen ? -1e4 : by - 0.16;
    act2Occ.y1 = act2ShutterOpen ? -1e4 + 0.5 : by + 0.18;
  }
  applyAct2ShutterVisuals();
  syncAct2Bridge(false);

  // ========================================================================= 7. Act 3 — Shade-Cart & Gate Shutter

  let act3CartCleared = false;
  let act3CartX = ACT3_CART_STOP0_X;
  let act3ShutterOpen = false;
  let act3ShutterOpenFrac = 0;

  // Grounded cross-street rails at z = 168 (x from -10.2 to +2.2)
  const railX0 = -10.2;
  const railX1 = 2.2;
  const railLen = railX1 - railX0;
  const railMidX = (railX0 + railX1) * 0.5;
  const railWy = gAt(railMidX, ACT3_CART_Z);

  const nTies = 13;
  for (let i = 0; i < nTies; i++) {
    const tx = lerp(railX0 + 0.25, railX1 - 0.25, i / (nTies - 1));
    const ty = gAt(tx, ACT3_CART_Z);
    const tie = vdToMesh(`CartRailTie_${i}`, boxGeo(0.24, 0.08, 1.85), woodMat, scene);
    tie.position.set(OX + tx, ty + 0.03, OZ + ACT3_CART_Z);
    tie.receiveShadows = true;
    tie.parent = group;
  }
  for (const rzOff of [-0.66, 0.66]) {
    const rail = vdToMesh(`CartRailBar_${rzOff}`, boxGeo(railLen, 0.1, 0.1), bronzeMat, scene);
    rail.position.set(OX + railMidX, railWy + 0.1, OZ + ACT3_CART_Z + rzOff);
    rail.receiveShadows = true;
    rail.parent = group;
  }
  for (const bx of [railX0, railX1]) {
    const by = gAt(bx, ACT3_CART_Z);
    const bump = vdToMesh(`CartRailBump_${bx}`, boxGeo(0.32, 0.36, 1.9), darkStoneMat, scene);
    bump.position.set(OX + bx, by + 0.16, OZ + ACT3_CART_Z);
    bump.receiveShadows = true;
    bump.parent = group;
  }

  // Grounded Shade-Cart with tall timber shade-sail
  const cartGrp = new TransformNode('Act3ShadeCartGrp', scene);
  cartGrp.position.set(OX + act3CartX, gAt(act3CartX, ACT3_CART_Z), OZ + ACT3_CART_Z);
  cartGrp.parent = group;

  for (const wxOff of [-0.72, 0.72]) {
    for (const wzOff of [-0.66, 0.66]) {
      const wh = vdToMesh(`CartWheel_${wxOff}_${wzOff}`, cylVD(0.2, 0.2, 0.12, 12), steelMat, scene);
      wh.rotation.x = Math.PI * 0.5;
      wh.position.set(wxOff, 0.23, wzOff);
      wh.parent = cartGrp;
    }
  }
  const cartDeck = vdToMesh('CartDeck', boxGeo(2.2, 0.26, 1.85), woodMat, scene);
  cartDeck.position.y = 0.45;
  cartDeck.receiveShadows = true;
  cartDeck.parent = cartGrp;
  K.addShadowCaster(cartDeck, false);

  const cartMast = vdToMesh('CartMast', boxGeo(0.24, 3.6, 0.24), darkWoodMat, scene);
  cartMast.position.y = 2.25;
  cartMast.parent = cartGrp;
  K.addShadowCaster(cartMast, false);

  const cartSpar = vdToMesh('CartSpar', boxGeo(4.4, 0.18, 0.18), darkWoodMat, scene);
  cartSpar.position.y = 3.85;
  cartSpar.parent = cartGrp;

  const cartSail = vdToMesh('CartShadeSail', boxGeo(4.2, 0.14, 7.6), sailMat, scene);
  cartSail.position.set(0, 3.92, 0);
  cartSail.receiveShadows = true;
  cartSail.parent = cartGrp;
  K.addShadowCaster(cartSail, false);

  const cartCol = K.colBox(OX + act3CartX, gAt(act3CartX, ACT3_CART_Z), OZ + ACT3_CART_Z, 2.3, 2.5, 1.9, 0, {
    occlude: false,
    noCam: true,
    surface: 'wood',
  });
  const cartOcc: BoxOccluder = {
    type: 'box',
    x: OX + act3CartX,
    z: OZ + ACT3_CART_Z,
    y0: 3.7,
    y1: 4.15,
    hw: 7.0,
    hd: 4.5,
    c: 1,
    s: 0,
    t: 0,
  };
  w.occ.push(cartOcc);
  const cartShadeSheet = makeShadeSheet('Act3CartShadeBand', 0, ACT3_CART_Z, 14.0, 9.0);

  const cartInter: Interactable = {
    pos: new Vector3(OX + act3CartX, gAt(act3CartX, ACT3_CART_Z) + 0.95, OZ + ACT3_CART_Z),
    r: 3.0,
    label: () => (act3CartCleared ? 'Pull Shade-Cart Back' : 'Push Shade-Cart Clear'),
    use: () => {
      act3CartCleared = !act3CartCleared;
      if (K.sfx) K.sfx('switch');
    },
  };
  w.inter.push(cartInter);

  function syncCartVisuals(): void {
    const cy = gAt(act3CartX, ACT3_CART_Z);
    const wx = OX + act3CartX;
    cartGrp.position.set(wx, cy, OZ + ACT3_CART_Z);
    cartCol.x = wx;
    cartCol.y0 = cy;
    cartCol.y1 = cy + 2.5;
    cartInter.pos.set(wx, cy + 0.95, OZ + ACT3_CART_Z);

    const clearFrac = clamp((ACT3_CART_STOP0_X - act3CartX) / (ACT3_CART_STOP0_X - ACT3_CART_STOP1_X), 0, 1);
    cartOcc.x = wx;
    cartOcc.hw = lerp(7.0, 2.1, clearFrac);
    cartOcc.y0 = cy + 3.7;
    cartOcc.y1 = cy + 4.15;

    cartShadeSheet.mesh.position.x = wx;
    cartShadeSheet.mesh.scaling.x = lerp(1.0, 0.3, clearFrac);
    cartShadeSheet.mat.alpha = lerp(0.46, 0.28, clearFrac);
  }
  syncCartVisuals();

  // Grounded Act 3 Gate Shutter spanning (0, 198) with lever at (-4.8, 194)
  const gateWy = gAt(0, ACT3_GATE_Z);
  for (const sx of [-4.0, 4.0]) {
    const py = gAt(sx, ACT3_GATE_Z);
    const pier = vdToMesh(`Act3GatePier_${sx}`, boxGeo(0.9, 4.1, 0.9), darkStoneMat, scene);
    pier.position.set(OX + sx, py + 2.0, OZ + ACT3_GATE_Z);
    pier.receiveShadows = true;
    pier.parent = group;
    K.addShadowCaster(pier, false);
    K.colBox(OX + sx, py, OZ + ACT3_GATE_Z, 0.92, 4.1, 0.92, 0, { occlude: false, noCam: true, surface: 'stone' });
  }
  const gateLintel = vdToMesh('Act3GateLintel', boxGeo(9.2, 0.45, 0.95), stoneMat, scene);
  gateLintel.position.set(OX, gateWy + 4.0, OZ + ACT3_GATE_Z);
  gateLintel.receiveShadows = true;
  gateLintel.parent = group;
  K.addShadowCaster(gateLintel, false);

  // Overhead shade pergola covering z: 193..205 while closed
  for (const sx of [-8.4, 8.4]) {
    for (const sz of [193.0, 205.0]) {
      const py = gAt(sx, sz);
      const post = vdToMesh(`Act3CanopyPost_${sx}_${sz}`, boxGeo(0.38, 4.1, 0.38), darkStoneMat, scene);
      post.position.set(OX + sx, py + 2.0, OZ + sz);
      post.receiveShadows = true;
      post.parent = group;
      K.addShadowCaster(post, false);
      K.colBox(OX + sx, py, OZ + sz, 0.4, 4.1, 0.4, 0, { occlude: false, noCam: true, surface: 'stone' });
    }
  }
  const act3BladeL = vdToMesh('Act3ShutterBladeL', boxGeo(8.2, 0.24, 12.2), darkWoodMat, scene);
  const act3BladeR = vdToMesh('Act3ShutterBladeR', boxGeo(8.2, 0.24, 12.2), darkWoodMat, scene);
  for (const b of [act3BladeL, act3BladeR]) {
    b.receiveShadows = true;
    b.parent = group;
    K.addShadowCaster(b, false);
  }
  const act3Occ: BoxOccluder = {
    type: 'box',
    x: OX,
    z: OZ + 199.0,
    y0: gateWy + 3.9,
    y1: gateWy + 4.25,
    hw: 8.4,
    hd: 6.2,
    c: 1,
    s: 0,
    t: 0,
  };
  w.occ.push(act3Occ);
  const act3ShadeSheet = makeShadeSheet('Act3GateShadeBand', 0, 199.0, 16.4, 12.2);

  function syncAct3GateSwitch(): void {
    if (w.sw) w.sw[0] = act3ShutterOpen ? 1 : 0;
  }

  function applyAct3ShutterVisuals(): void {
    const off = act3ShutterOpenFrac * 5.2;
    const by = gateWy + 4.12;
    act3BladeL.position.set(OX - 4.1 - off, by, OZ + 199.0);
    act3BladeR.position.set(OX + 4.1 + off, by, OZ + 199.0);
    act3Occ.y0 = act3ShutterOpen ? -1e4 : gateWy + 3.9;
    act3Occ.y1 = act3ShutterOpen ? -1e4 + 0.5 : gateWy + 4.25;
    act3ShadeSheet.mesh.setEnabled(!act3ShutterOpen);
  }

  const act3Lever = buildLever(
    'act3_shutter',
    ACT3_LEVER_POS[0],
    ACT3_LEVER_POS[1],
    () => (act3ShutterOpen ? 'Close Act 3 Gate Shutter' : 'Open Act 3 Gate Shutter'),
    () => {
      act3ShutterOpen = !act3ShutterOpen;
      act3Lever.setOn(act3ShutterOpen);
      syncAct3GateSwitch();
      if (K.sfx) K.sfx(act3ShutterOpen ? 'open' : 'switch');
      if (act3ShutterOpen) emitSparkBurst(OX, gateWy + 2.5, OZ + ACT3_GATE_Z, 20);
    }
  );
  applyAct3ShutterVisuals();

  // ========================================================================= 8. Ground Surface & Strict Light-Boundary Math

  /** Walkable Y at local (lx, lz) accounting for stone bridge abutments & solid Light-Solid Bridge deck. */
  function surfaceYAt(lx: number, lz: number): number {
    if (act2BridgeSolid && Math.abs(lx) <= BRIDGE_HALF_W + 0.15 && lz >= BRIDGE_Z0 - 0.3 && lz <= BRIDGE_Z1 + 0.3) {
      return BRIDGE_DECK_Y + 0.01;
    }
    if (Math.abs(lx) <= BRIDGE_HALF_W + 0.2 && ((lz >= 105.0 && lz <= 107.6) || (lz >= 122.4 && lz <= 125.0))) {
      return Math.max(gAt(lx, lz), 0.04);
    }
    return gAt(lx, lz);
  }

  /** True when local (lx, lz) falls inside any solid building footprint (with creature clearance pad). */
  function isInsideBuilding(lx: number, lz: number, pad = 0.55): boolean {
    for (let i = 0; i < BUILDING_SPECS.length; i++) {
      const parts = BUILDING_SPECS[i].parts;
      for (let j = 0; j < parts.length; j++) {
        const pt = parts[j];
        if (Math.abs(lx - pt.x) <= pt.w * 0.5 + pad && Math.abs(lz - pt.z) <= pt.d * 0.5 + pad) {
          return true;
        }
      }
    }
    return false;
  }

  function isInShadeRect(lx: number, lz: number): boolean {
    for (let i = 0; i < SHADE_RECTS.length; i++) {
      const sr = SHADE_RECTS[i];
      if (lx >= sr.x0 && lx <= sr.x1 && lz >= sr.z0 && lz <= sr.z1) return true;
    }
    return false;
  }

  /**
   * Strict Light-Boundary Check:
   * Safe light pools (shrine, lit beacon, static posts, carried/parked lantern) are checked before
   * authored shade alleys (SHADE_RECTS), permanent alcoves, and active puzzle shade bands.
   */
  function isLitForCreature(wx: number, wz: number): boolean {
    const lx = wx - OX;
    const lz = wz - OZ;

    // Never allow creatures into the deep brook riverbed (z: 107.2..122.8) unless crossing the lit solid bridge deck
    if (lz > 107.2 && lz < 122.8) {
      return act2BridgeSolid && Math.abs(lx) <= BRIDGE_HALF_W - 0.1;
    }

    // 1. Light Shrine terrace sanctuary (always lit)
    if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) <= SHRINE_SAFE_R) return true;

    // 2. Lit Reclamation Beacon haven (11 m warm safe-light radius)
    if (act1BeaconLit && Math.hypot(lx - ACT1_BEACON_POS[0], lz - ACT1_BEACON_POS[1]) <= ACT1_BEACON_R) return true;

    // 3. Static light post rings
    for (let i = 0; i < STATIC_POSTS.length; i++) {
      const sp = STATIC_POSTS[i];
      if (Math.hypot(lx - sp.pos[0], lz - sp.pos[1]) <= sp.r) return true;
    }

    // 4. Carryable Lantern safe pool (active whether carried or parked)
    if (Math.hypot(wx - lantern.wx, wz - lantern.wz) <= LANTERN_POOL_R) return true;

    // 5. Authored shade blocks creatures unless covered by a safe light pool above
    // Permanent darkened side alcoves
    for (let i = 0; i < DARK_ALCOVES.length; i++) {
      const [ax, az] = DARK_ALCOVES[i].pos;
      if (Math.abs(lx - ax) <= 1.65 && Math.abs(lz - az) <= 1.85) return false;
    }
    // Permanently shaded side alleys & dead-end pockets
    if (isInShadeRect(lx, lz)) return false;
    // Act 1 closed shutter shade band (z: 50..64 across square between hall & workshop)
    if (!act1ShutterOpen && !act1BeaconLit && lz >= 50.0 && lz <= 64.0 && Math.abs(lx) <= 10.4) return false;
    // Act 3 Shade-Cart shade band (z: 163.5..172.5 across lane when at stop 0)
    const clearFrac = clamp((ACT3_CART_STOP0_X - act3CartX) / (ACT3_CART_STOP0_X - ACT3_CART_STOP1_X), 0, 1);
    const cartShadeHW = lerp(7.0, 2.1, clearFrac);
    if (lz >= 163.5 && lz <= 172.5 && Math.abs(lx - act3CartX) <= cartShadeHW) return false;
    // Act 3 closed Gate Shutter shade band (z: 193..205 across gatehouse)
    if (!act3ShutterOpen && lz >= 193.0 && lz <= 205.0 && Math.abs(lx) <= 8.5) return false;

    // Otherwise open sunlit village street, plaza, or courtyard
    return true;
  }

  function canCreatureStandAt(wx: number, wz: number): boolean {
    return isLitForCreature(wx, wz) && !isInsideBuilding(wx - OX, wz - OZ, 0.55);
  }

  // ========================================================================= 9. Living Creatures & Pooled Darkening Smoke

  interface SmokePuffRuntime {
    mesh: Mesh;
    active: boolean;
    age: number;
    dur: number;
    x0: number;
    y0: number;
    z0: number;
    vx: number;
    vz: number;
    rise: number;
    baseScale: number;
  }

  const smokePool: SmokePuffRuntime[] = [];
  const smokePoolCount = LIVING_CREATURE_SPECS.length * SMOKE_PUFFS_PER_CREATURE;
  for (let i = 0; i < smokePoolCount; i++) {
    const mesh = vdToMesh(`VillageSmokePuff_${i}`, sphereVD(0.22, 6), smokeMat, scene);
    mesh.isPickable = false;
    mesh.setEnabled(false);
    mesh.visibility = 0;
    mesh.parent = group;
    smokePool.push({
      mesh,
      active: false,
      age: 0,
      dur: SMOKE_PUFF_DUR,
      x0: 0,
      y0: 0,
      z0: 0,
      vx: 0,
      vz: 0,
      rise: 1.2,
      baseScale: 0.8,
    });
  }

  function spawnSmokePuffs(wx: number, wy: number, wz: number): void {
    let spawned = 0;
    for (let i = 0; i < smokePool.length && spawned < SMOKE_PUFFS_PER_CREATURE; i++) {
      const sp = smokePool[i];
      if (sp.active) continue;
      const a = (spawned / SMOKE_PUFFS_PER_CREATURE) * Math.PI * 2 + rr(-0.35, 0.35);
      const rad = rr(0.08, 0.26);
      sp.active = true;
      sp.age = 0;
      sp.dur = SMOKE_PUFF_DUR + rr(-0.12, 0.15);
      sp.x0 = wx + Math.cos(a) * rad;
      sp.y0 = wy + rr(0.22, 0.42);
      sp.z0 = wz + Math.sin(a) * rad;
      sp.vx = Math.cos(a) * rr(0.12, 0.28);
      sp.vz = Math.sin(a) * rr(0.12, 0.28);
      sp.rise = rr(1.05, 1.35);
      sp.baseScale = rr(0.75, 1.0);
      sp.mesh.position.set(sp.x0, sp.y0, sp.z0);
      sp.mesh.scaling.set(sp.baseScale, sp.baseScale, sp.baseScale);
      sp.mesh.visibility = 1;
      sp.mesh.setEnabled(true);
      spawned++;
    }
  }

  function updateSmokePuffs(dt: number): void {
    for (let i = 0; i < smokePool.length; i++) {
      const sp = smokePool[i];
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.dur) {
        sp.active = false;
        sp.mesh.visibility = 0;
        sp.mesh.setEnabled(false);
        continue;
      }
      const frac = sp.age / sp.dur;
      const sc = sp.baseScale * (1 + 1.15 * frac);
      sp.mesh.position.set(sp.x0 + sp.vx * sp.age, sp.y0 + sp.rise * frac, sp.z0 + sp.vz * sp.age);
      sp.mesh.scaling.set(sc, sc * 0.92, sc);
      const fade = 1 - frac;
      sp.mesh.visibility = fade * fade;
    }
  }

  function clearSmokePuffs(): void {
    for (let i = 0; i < smokePool.length; i++) {
      const sp = smokePool[i];
      sp.active = false;
      sp.age = 0;
      sp.mesh.visibility = 0;
      sp.mesh.setEnabled(false);
    }
  }

  interface LivingCreatureRuntime {
    spec: LivingCreatureSpec;
    root: TransformNode;
    bodyGrp: TransformNode;
    torso: Mesh;
    head: Mesh;
    earL: Mesh;
    earR: Mesh;
    tail: Mesh;
    coatMat: any;
    glowTuftMat: StandardMaterial;
    wx: number;
    wz: number;
    yaw: number;
    state: EscortCreatureState;
    inLight: boolean;
    unlitSec: number;
    hopPhase: number;
    reliedOnCarriedLantern: boolean;
  }

  const creatures: LivingCreatureRuntime[] = [];
  let shadeViolations = 0;

  for (let i = 0; i < LIVING_CREATURE_SPECS.length; i++) {
    const spec = LIVING_CREATURE_SPECS[i];
    const wx = OX + spec.spawn[0];
    const wz = OZ + spec.spawn[1];
    const wy = surfaceYAt(spec.spawn[0], spec.spawn[1]);

    const cRoot = new TransformNode(`Creature_${spec.id}`, scene);
    cRoot.position.set(wx, wy, wz);
    cRoot.parent = group;

    const bodyGrp = new TransformNode(`CreatureBody_${spec.id}`, scene);
    bodyGrp.parent = cRoot;

    const coatMat = K.M(spec.coatHex, { roughness: 0.72, metalness: 0.04, emissive: spec.coatHex, emissiveIntensity: 0.14 });
    const glowTuftMat = makeEmissiveMat(`CreatureTuftMat_${spec.id}`, 0xffe49e);

    const torso = vdToMesh(`CreatureTorso_${spec.id}`, sphereVD(0.32, 10), coatMat, scene);
    torso.scaling.set(0.95, 0.88, 1.12);
    torso.position.set(0, 0.3, 0);
    torso.receiveShadows = true;
    torso.parent = bodyGrp;
    K.addShadowCaster(torso, false);

    const head = vdToMesh(`CreatureHead_${spec.id}`, sphereVD(0.22, 10), coatMat, scene);
    head.position.set(0, 0.56, 0.22);
    head.receiveShadows = true;
    head.parent = bodyGrp;
    K.addShadowCaster(head, false);

    for (const ex of [-0.085, 0.085]) {
      const eye = vdToMesh(`CreatureEye_${spec.id}_${ex}`, sphereVD(0.042, 6), eyeMat, scene);
      eye.position.set(ex, 0.6, 0.4);
      eye.parent = bodyGrp;
    }

    const earL = vdToMesh(`CreatureEarL_${spec.id}`, coneVD(0.068, 0.24, 6), coatMat, scene);
    earL.position.set(-0.12, 0.78, 0.18);
    earL.rotation.z = 0.24;
    earL.parent = bodyGrp;

    const earR = vdToMesh(`CreatureEarR_${spec.id}`, coneVD(0.068, 0.24, 6), coatMat, scene);
    earR.position.set(0.12, 0.78, 0.18);
    earR.rotation.z = -0.24;
    earR.parent = bodyGrp;

    const tail = vdToMesh(`CreatureTail_${spec.id}`, sphereVD(0.11, 8), glowTuftMat, scene);
    tail.position.set(0, 0.34, -0.34);
    tail.parent = bodyGrp;

    creatures.push({
      spec,
      root: cRoot,
      bodyGrp,
      torso,
      head,
      earL,
      earR,
      tail,
      coatMat,
      glowTuftMat,
      wx,
      wz,
      yaw: 0,
      state: 'at_post',
      inLight: true,
      unlitSec: 0,
      hopPhase: i * 1.4,
      reliedOnCarriedLantern: false,
    });
  }

  /** Permanently darken a living creature caught in shade: smoke puffs, ash-grey coat, slumped & still. */
  function darkenCreature(c: LivingCreatureRuntime): void {
    if (c.state === 'darkened') return;
    c.state = 'darkened';
    c.reliedOnCarriedLantern = false;
    c.torso.material = darkenedCreatureMat;
    c.head.material = darkenedCreatureMat;
    c.earL.material = darkenedCreatureMat;
    c.earR.material = darkenedCreatureMat;
    c.tail.material = darkenedCreatureMat;

    const cy = surfaceYAt(c.wx - OX, c.wz - OZ);
    c.root.position.set(c.wx, cy, c.wz);
    c.bodyGrp.position.set(0, -0.1, 0);
    c.bodyGrp.rotation.set(0.24, 0, 0.32);
    c.earL.rotation.set(0.35, 0, 0.85);
    c.earR.rotation.set(0.35, 0, -0.85);

    spawnSmokePuffs(c.wx, cy, c.wz);
  }

  /** Try moving a creature from (wx, wz) toward (tx, tz) strictly staying inside lit, open ground. */
  function stepCreatureSafely(c: LivingCreatureRuntime, tx: number, tz: number, maxStep: number): number {
    const dx = tx - c.wx;
    const dz = tz - c.wz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) return 0;

    const step = Math.min(dist, maxStep);
    const ux = dx / dist;
    const uz = dz / dist;
    const nx = c.wx + ux * step;
    const nz = c.wz + uz * step;

    if (canCreatureStandAt(nx, nz)) {
      c.wx = nx;
      c.wz = nz;
      c.yaw = Math.atan2(ux, uz);
      return step;
    }
    // Slide along Z or X cleanly along the light/wall edge
    if (Math.abs(dz) > 0.02 && canCreatureStandAt(c.wx, nz)) {
      const movedZ = Math.abs(nz - c.wz);
      c.wz = nz;
      c.yaw = Math.atan2(0, uz);
      return movedZ;
    }
    if (Math.abs(dx) > 0.02 && canCreatureStandAt(nx, c.wz)) {
      const movedX = Math.abs(nx - c.wx);
      c.wx = nx;
      c.yaw = Math.atan2(ux, 0);
      return movedX;
    }
    // Binary search right up to the exact light/wall boundary so creature stops cleanly at edge of shade
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 6; iter++) {
      const mid = (lo + hi) * 0.5;
      if (canCreatureStandAt(c.wx + ux * step * mid, c.wz + uz * step * mid)) lo = mid;
      else hi = mid;
    }
    if (lo > 0.02) {
      c.wx += ux * step * lo;
      c.wz += uz * step * lo;
      c.yaw = Math.atan2(ux, uz);
      return step * lo;
    }
    // Turn curiously toward target while waiting safely at the shade edge
    c.yaw = Math.atan2(ux, uz);
    return 0;
  }

  // ========================================================================= 10. Contextual Hints

  const zoneHints: readonly ZoneHintSpec[] = [
    {
      zMin: -4,
      zMax: 25,
      text: () =>
        !lantern.carried
          ? '[E] Pick up the Carryable Lantern at the Entry Plaza — creatures only follow while you carry the lantern.'
          : 'Follow the West Alley into the courtyard with the lantern to invite Pip from the lamp post.',
    },
    {
      zMin: 25,
      zMax: 80,
      text: () =>
        act1BeaconLit
          ? 'Reclamation Beacon lit! Check the East Courtyard for Bramble, then lead north toward the brook.'
          : !act1ShutterOpen
            ? 'Act 1: Search the East Courtyard off the cross street, pull the west lever [E], and aim the Prism Mirror at the Beacon.'
            : 'Act 1: Rotate the east Prism Mirror [E] to aim golden light into the Reclamation Beacon.',
    },
    {
      zMin: 80,
      zMax: 145,
      text: () =>
        act2BridgeSolid
          ? 'Light-Solid Bridge solidified! Cross the brook with your companions.'
          : !act2ShutterOpen
            ? 'Act 2: Carry the lantern west to the Riverside Mill courtyard for Clover, then pull the east lever [E].'
            : 'Act 2: Rotate the Bridge Mirror [E] into the archway crystal to solidify the Light-Solid Bridge.',
    },
    {
      zMin: 145,
      zMax: 205,
      text: () =>
        !act3CartCleared
          ? 'Act 3: Push the Shade-Cart [E] aside on its rails, or guide companions through a side alley with the lantern.'
          : !act3ShutterOpen
            ? 'Act 3: Carry the lantern into the North Market courtyard for Fern, then pull the west lever [E] to open the Gate.'
            : 'Forest Gate open! Lead everyone north up the terrace to the Light Shrine.',
    },
    {
      zMin: 205,
      zMax: 250,
      text: () => 'Act 4: Step into the Light Shrine beneath the Great Tree with all four companions.',
    },
  ];

  // ========================================================================= 11. Dynamic Lamp Sync & Main Tick

  function syncDynamicLamps(): void {
    if (!K.fxKit || !K.fxKit.setLamps) return;
    const px = K.P ? K.P.pos.x : OX;
    const pz = K.P ? K.P.pos.z : OZ;
    if (!lampsDirty && Math.hypot(px - lastLampSyncX, pz - lastLampSyncZ) < 2.0) return;
    lampsDirty = false;
    lastLampSyncX = px;
    lastLampSyncZ = pz;
    const activeLamps = (w.lamps || []).filter((l) => l.r > 0.01);
    K.fxKit.setLamps(activeLamps, px, pz);
  }

  let prevLanWx = lantern.wx;
  let prevLanWz = lantern.wz;

  function tick(
    dt: number,
    _clockT: number,
    animT: number,
    _sunExpFn: (p: Vector3) => number,
    _antiShade: number,
    isDay: boolean
  ): void {
    const p = K.P.pos;
    const pFace = K.P.face || 0;

    // 1. Update Carryable Lantern + [E] Focus Guard (NEVER steal focus from nearby mirror/shutter/cart!)
    lanCore.rotation.y = animT * 1.8;
    if (lantern.carried) {
      const hx = p.x + Math.sin(pFace + 0.7) * 0.55;
      const hz = p.z + Math.cos(pFace + 0.7) * 0.55;
      const hy = p.y + 0.72 + Math.sin(animT * 5) * 0.04;
      const gy = surfaceYAt(p.x - OX, p.z - OZ);
      lantern.wx = p.x;
      lantern.wy = gy;
      lantern.wz = p.z;
      lantern.meshY = hy;
      lanGrp.position.set(hx, hy, hz);
      lanHalo.mesh.position.y = gy - hy + 0.06;
      lanLamp.pos.set(p.x, gy, p.z);
      lanLamp.group.position.set(p.x, gy, p.z);

      // [E] focus guard: suppress lantern drop whenever Foto is near ANY other interactable
      let nearOther = false;
      for (let i = 0; i < w.inter.length; i++) {
        const it = w.inter[i];
        if (it === lanInter) continue;
        const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z);
        if (d < (it.r || 2.2) + 0.5 && Math.abs(p.y - it.pos.y) < 2.6) {
          nearOther = true;
          break;
        }
      }
      if (nearOther) {
        lanInter.pos.set(p.x, -1e4, p.z);
      } else {
        lanInter.pos.set(p.x, p.y + 0.7, p.z);
      }
      lampsDirty = true;
    } else {
      const gy = surfaceYAt(lantern.wx - OX, lantern.wz - OZ);
      lanHalo.mesh.position.y = lantern.onHook ? gy - lantern.meshY + 0.06 : 0.06;
    }

    const lanternJumpDist = Math.hypot(lantern.wx - prevLanWx, lantern.wz - prevLanWz);
    prevLanWx = lantern.wx;
    prevLanWz = lantern.wz;

    // 2. Act 1 Shutter, Mirror & Reclamation Beacon
    const act1TargetFrac = act1ShutterOpen ? 1 : 0;
    act1OpenFrac += (act1TargetFrac - act1OpenFrac) * Math.min(1, dt * 6.5);
    if (Math.abs(act1TargetFrac - act1OpenFrac) < 0.005) act1OpenFrac = act1TargetFrac;
    applyAct1ShutterVisuals();

    const act1TargetYaw = act1YawAngles[act1MirrorIdx];
    act1CurYaw += (act1TargetYaw - act1CurYaw) * Math.min(1, dt * 10);
    const act1MirrorLit = isDay && act1ShutterOpen;
    act1Mirror.setPose(act1CurYaw, act1MirrorLit, act1MirrorIdx === 1 ? act1BeamDist : 11.5);
    if (act1ShutterOpen && act1MirrorIdx === 1) igniteAct1Beacon();
    if (act1BeaconLit) {
      b1Flame.rotation.y = animT * 2.1;
      b1Flame.scaling.y = 1 + 0.14 * Math.sin(animT * 8.5);
      b1Halo.mat.alpha = 0.36 + 0.08 * Math.sin(animT * 2.6);
    }

    // 3. Act 2 Brook shimmer, Bridge Shutter, Mirror & Light-Solid Bridge
    brookWaterMat.alpha = 0.54 + 0.06 * Math.sin(animT * 2.1);
    const act2TargetFrac = act2ShutterOpen ? 1 : 0;
    act2OpenFrac += (act2TargetFrac - act2OpenFrac) * Math.min(1, dt * 6.5);
    if (Math.abs(act2TargetFrac - act2OpenFrac) < 0.005) act2OpenFrac = act2TargetFrac;
    applyAct2ShutterVisuals();

    const act2TargetYaw = act2YawAngles[act2MirrorIdx];
    act2CurYaw += (act2TargetYaw - act2CurYaw) * Math.min(1, dt * 10);
    const act2MirrorLit = isDay && act2ShutterOpen;
    act2Mirror.setPose(
      act2CurYaw,
      act2MirrorLit,
      act2MirrorIdx === 1 ? act2BeamLen : 6.0,
      act2MirrorIdx === 1 ? act2BeamPitch : 0
    );
    syncAct2Bridge(false);
    bridgeCrystal.rotation.y = animT * (act2BridgeSolid ? 2.2 : 0.6);

    // 4. Act 3 Shade-Cart & Gate Shutter
    const cartTargetX = act3CartCleared ? ACT3_CART_STOP1_X : ACT3_CART_STOP0_X;
    act3CartX += (cartTargetX - act3CartX) * Math.min(1, dt * 5.2);
    if (Math.abs(cartTargetX - act3CartX) < 0.01) act3CartX = cartTargetX;
    syncCartVisuals();

    const act3TargetFrac = act3ShutterOpen ? 1 : 0;
    act3ShutterOpenFrac += (act3TargetFrac - act3ShutterOpenFrac) * Math.min(1, dt * 6.0);
    if (Math.abs(act3TargetFrac - act3ShutterOpenFrac) < 0.005) act3ShutterOpenFrac = act3TargetFrac;
    applyAct3ShutterVisuals();
    syncAct3GateSwitch();

    // 5. Act 4 Shrine Halo shimmer
    shrineHalo.mat.alpha = 0.38 + 0.1 * Math.sin(animT * 2.4);

    // 5b. Pooled darkening smoke puffs
    updateSmokePuffs(dt);

    // 6. Living Creatures AI + Lantern-Gated Recruitment + Smoke-and-Darken Shade Failure
    const playerLocalZ = p.z - OZ;
    const playerNearShrine =
      playerLocalZ >= 220.0 || Math.hypot(p.x - (OX + SHRINE_POS[0]), p.z - (OZ + SHRINE_POS[1])) <= 10.0;

    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];

      // Darkened creatures are permanently frozen, slumped, ash-grey, and excluded from shadeViolations
      if (c.state === 'darkened') {
        c.inLight = isLitForCreature(c.wx, c.wz);
        continue;
      }

      // If a debug teleport instantaneously jumped Foto > 4 m while carrying the lantern,
      // keep creatures that were riding inside the carried lantern ring together with the lantern
      if (lantern.carried && c.state === 'following' && c.reliedOnCarriedLantern && lanternJumpDist > 4.0) {
        const pullAngle = c.spec.followAngle;
        const candX = lantern.wx + Math.sin(pullAngle) * 1.4;
        const candZ = lantern.wz + Math.cos(pullAngle) * 1.4;
        if (canCreatureStandAt(candX, candZ)) {
          c.wx = candX;
          c.wz = candZ;
        }
      }

      const distToFoto = Math.hypot(p.x - c.wx, p.z - c.wz);
      const distToLantern = Math.hypot(lantern.wx - c.wx, lantern.wz - c.wz);

      // State transitions
      if (c.state === 'at_post') {
        // Lantern-gated recruitment: ONLY leave post when Foto carries the lantern and its pool reaches the creature
        if (lantern.carried && distToLantern <= LANTERN_POOL_R && distToFoto <= 5.5) {
          c.state = 'following';
          if (K.sfx) K.sfx('mote');
          emitSparkBurst(c.wx, surfaceYAt(c.wx - OX, c.wz - OZ) + 0.6, c.wz, 10);
        }
      } else if (c.state === 'following') {
        if (
          playerNearShrine &&
          (distToFoto <= 18.0 || Math.hypot(c.wx - (OX + SHRINE_POS[0]), c.wz - (OZ + SHRINE_POS[1])) <= 18.0)
        ) {
          c.state = 'at_shrine';
          if (K.sfx) K.sfx('mote');
        } else if (!lantern.carried) {
          c.state = 'waiting_at_lantern';
        }
      } else if (c.state === 'waiting_at_lantern') {
        if (playerNearShrine && distToFoto <= 14.0) {
          c.state = 'at_shrine';
        } else if (lantern.carried && distToFoto <= 6.8) {
          c.state = 'following';
        }
      }

      // Movement & wordless animation
      let moved = 0;
      if (c.state === 'at_post') {
        c.yaw = Math.atan2(p.x - c.wx, p.z - c.wz);
        c.earL.rotation.z = 0.28 + 0.05 * Math.sin(animT * 2.5 + i);
        c.earR.rotation.z = -0.28 - 0.05 * Math.sin(animT * 2.5 + i);
      } else if (c.state === 'following') {
        const onBridgeZone = playerLocalZ >= 104.0 && playerLocalZ <= 126.0;
        const cLocalX = c.wx - OX;
        const cLocalZ = c.wz - OZ;
        let tx: number;
        let tz: number;
        if (act2BridgeSolid && playerLocalZ > 107.5 && cLocalZ < 107.4 && Math.abs(cLocalX) > 2.0) {
          // Funnel smoothly onto the south bridge apron before crossing
          tx = OX;
          tz = OZ + 106.8;
        } else if (act2BridgeSolid && playerLocalZ < 122.5 && cLocalZ > 122.6 && Math.abs(cLocalX) > 2.0) {
          // Funnel smoothly onto the north bridge apron if returning south
          tx = OX;
          tz = OZ + 123.2;
        } else if (onBridgeZone || (cLocalZ >= 107.0 && cLocalZ <= 123.0)) {
          // Single-file / tight pair formation down the center of the Light-Solid Bridge
          const laneOff = i % 2 === 0 ? -0.65 : 0.65;
          const lagZ = 1.6 + i * 0.9;
          tx = OX + clamp(p.x - OX + laneOff * 0.5, -1.8, 1.8);
          tz = p.z - lagZ;
        } else {
          const ang = pFace + c.spec.followAngle;
          tx = p.x + Math.sin(ang) * c.spec.followDist;
          tz = p.z + Math.cos(ang) * c.spec.followDist;
        }
        // Keep tight pace inside carried lantern ring even if Foto sprints
        const speed = lantern.carried ? (distToLantern > 2.6 ? 9.8 : 6.4) : distToFoto > 4.5 ? 6.6 : 5.4;
        moved = stepCreatureSafely(c, tx, tz, speed * dt);
        c.earL.rotation.z = 0.16;
        c.earR.rotation.z = -0.16;
      } else if (c.state === 'waiting_at_lantern') {
        if (!lantern.carried) {
          const waitAng = (i / LIVING_CREATURE_SPECS.length) * Math.PI * 2 + 0.4;
          const tx = lantern.wx + Math.cos(waitAng) * 1.45;
          const tz = lantern.wz + Math.sin(waitAng) * 1.45;
          moved = stepCreatureSafely(c, tx, tz, 4.2 * dt);
        }
        if (moved < 0.005) c.yaw = Math.atan2(p.x - c.wx, p.z - c.wz);
        c.earL.rotation.z = 0.42;
        c.earR.rotation.z = -0.42;
      } else if (c.state === 'at_shrine') {
        const tx = OX + c.spec.bowlStand[0];
        const tz = OZ + c.spec.bowlStand[1];
        moved = stepCreatureSafely(c, tx, tz, 6.2 * dt);
        if (moved < 0.01) {
          // Face happily toward own food bowl
          c.yaw = Math.atan2(OX + c.spec.bowl[0] - c.wx, OZ + c.spec.bowl[1] - c.wz);
        }
        c.earL.rotation.z = 0.14;
        c.earR.rotation.z = -0.14;
      }

      // Track whether creature is currently inside a carried-lantern safe bubble over an active shade area
      const lx = c.wx - OX;
      const lz = c.wz - OZ;
      const inActiveShadeBand =
        isInShadeRect(lx, lz) ||
        (!act1ShutterOpen && !act1BeaconLit && lz >= 50.0 && lz <= 64.0 && Math.abs(lx) <= 10.4) ||
        (!act3CartCleared && lz >= 163.5 && lz <= 172.5 && Math.abs(lx) <= 7.0) ||
        (!act3ShutterOpen && lz >= 193.0 && lz <= 205.0 && Math.abs(lx) <= 8.5);
      c.reliedOnCarriedLantern = lantern.carried && inActiveShadeBand;

      // Grounding + gentle hop/bob animation
      const cy = surfaceYAt(lx, lz);
      c.root.position.set(c.wx, cy, c.wz);
      c.root.rotation.y = c.yaw;
      if (moved > 0.004) {
        c.hopPhase += dt * 13.0;
        c.bodyGrp.position.y = Math.abs(Math.sin(c.hopPhase)) * 0.14;
      } else if (c.state === 'at_shrine') {
        c.bodyGrp.position.y = Math.abs(Math.sin(animT * 3.8 + i)) * 0.05;
      } else {
        c.bodyGrp.position.y = 0.02 * Math.sin(animT * 2.4 + i);
      }

      // Per-tick shade check & smoke-and-darken shade failure (>= 0.35 s continuously unlit)
      c.inLight = isLitForCreature(c.wx, c.wz);
      if (c.state !== 'at_shrine') {
        if (!c.inLight) {
          c.unlitSec += dt;
          if (c.unlitSec >= UNLIT_DARKEN_SEC) {
            darkenCreature(c);
          } else {
            shadeViolations++;
          }
        } else {
          c.unlitSec = 0;
        }
      } else {
        c.unlitSec = 0;
      }
    }

    syncDynamicLamps();
  }

  function reset(): void {
    // Reset lantern to hook post
    lantern.carried = false;
    lantern.onHook = true;
    lantern.wx = hookWx;
    lantern.wy = hookWy;
    lantern.wz = hookWz;
    lantern.meshY = hookWy + 1.02;
    lanGrp.position.set(hookWx - 0.35, lantern.meshY, hookWz);
    lanHalo.mesh.position.y = hookWy - lantern.meshY + 0.06;
    lanLamp.pos.set(hookWx, hookWy, hookWz);
    lanLamp.group.position.set(hookWx, hookWy, hookWz);
    lanInter.pos.set(hookWx, hookWy + 0.9, hookWz);
    prevLanWx = hookWx;
    prevLanWz = hookWz;

    // Reset Act 1
    act1ShutterOpen = false;
    act1OpenFrac = 0;
    act1MirrorIdx = 0;
    act1CurYaw = act1YawAngles[0];
    act1BeaconLit = false;
    act1Lever.setOn(false);
    b1Flame.setEnabled(false);
    b1Halo.mesh.setEnabled(false);
    beaconLamp.r = 0;
    act1Mirror.setPose(act1CurYaw, false, 0);
    applyAct1ShutterVisuals();

    // Reset Act 2
    act2ShutterOpen = false;
    act2OpenFrac = 0;
    act2MirrorIdx = 0;
    act2CurYaw = act2YawAngles[0];
    act2BridgeSolid = false;
    act2Lever.setOn(false);
    act2Mirror.setPose(act2CurYaw, false, 0);
    applyAct2ShutterVisuals();
    syncAct2Bridge(false);

    // Reset Act 3
    act3CartCleared = false;
    act3CartX = ACT3_CART_STOP0_X;
    syncCartVisuals();
    act3ShutterOpen = false;
    act3ShutterOpenFrac = 0;
    act3Lever.setOn(false);
    syncAct3GateSwitch();
    applyAct3ShutterVisuals();

    // Reset creatures, materials, pose, smoke puffs & violations
    shadeViolations = 0;
    clearSmokePuffs();
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      c.wx = OX + c.spec.spawn[0];
      c.wz = OZ + c.spec.spawn[1];
      c.yaw = 0;
      c.state = 'at_post';
      c.inLight = true;
      c.unlitSec = 0;
      c.reliedOnCarriedLantern = false;
      c.torso.material = c.coatMat;
      c.head.material = c.coatMat;
      c.earL.material = c.coatMat;
      c.earR.material = c.coatMat;
      c.tail.material = c.glowTuftMat;
      c.root.position.set(c.wx, surfaceYAt(c.spec.spawn[0], c.spec.spawn[1]), c.wz);
      c.root.rotation.y = 0;
      c.bodyGrp.position.set(0, 0, 0);
      c.bodyGrp.rotation.set(0, 0, 0);
      c.earL.rotation.set(0, 0, 0.24);
      c.earR.rotation.set(0, 0, -0.24);
    }

    lampsDirty = true;
    syncDynamicLamps();
  }

  function lightAt(p: Vector3): number {
    const lx = p.x - OX;
    const lz = p.z - OZ;
    // Lit Light-Solid Bridge provides walkable golden light across the brook
    if (act2BridgeSolid && Math.abs(lx) <= BRIDGE_HALF_W + 0.4 && lz >= BRIDGE_Z0 - 0.5 && lz <= BRIDGE_Z1 + 0.5) {
      return 0.95;
    }
    // Lit Reclamation Beacon warm safe haven
    if (act1BeaconLit && Math.hypot(lx - ACT1_BEACON_POS[0], lz - ACT1_BEACON_POS[1]) <= ACT1_BEACON_R) {
      return 0.95;
    }
    // Light Shrine terrace
    if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) <= SHRINE_SAFE_R) {
      return 0.95;
    }
    return 0;
  }

  function speedMul(): number {
    return lantern.carried ? LANTERN_CARRY_SPEED_MUL : 1;
  }

  function nearestHint(p: Vector3): string {
    for (let i = 0; i < creatures.length; i++) {
      if (creatures[i].state === 'darkened') return DARKENED_HINT_TEXT;
    }
    const lz = p.z - OZ;
    for (let i = 0; i < zoneHints.length; i++) {
      const zh = zoneHints[i];
      if (lz >= zh.zMin && lz < zh.zMax) return zh.text();
    }
    return '';
  }

  function getState(): EscortDebugState {
    let rescuedCount = 0;
    let followingCount = 0;
    let waitingCount = 0;
    let darkenedCount = 0;
    const cList: EscortCreatureDebug[] = creatures.map((c) => {
      if (c.state === 'at_shrine') rescuedCount++;
      else if (c.state === 'following') followingCount++;
      else if (c.state === 'waiting_at_lantern') waitingCount++;
      else if (c.state === 'darkened') darkenedCount++;
      return {
        id: c.spec.id,
        name: c.spec.name,
        state: c.state,
        pos: [+(c.wx - OX).toFixed(2), +(c.wz - OZ).toFixed(2)],
        inLight: c.inLight,
      };
    });
    return {
      lantern: {
        carried: lantern.carried,
        pos: [+(lantern.wx - OX).toFixed(2), +(lantern.wz - OZ).toFixed(2)],
      },
      creatures: cList,
      puzzles: {
        act1ShutterOpen,
        act1MirrorAimed: act1MirrorIdx === 1,
        act1BeaconLit,
        act2ShutterOpen,
        act2MirrorAimed: act2MirrorIdx === 1,
        act2BridgeSolid,
        act3CartCleared,
        act3ShutterOpen,
      },
      rescuedCount,
      followingCount,
      waitingCount,
      darkenedCount,
      livingCount: creatures.length - darkenedCount,
      shadeViolations,
      allAtShrine: rescuedCount === creatures.length,
    };
  }

  function trigger(id: string): boolean {
    const key = String(id || '').trim().toLowerCase();
    switch (key) {
      case 'lantern':
        toggleLantern();
        return true;
      case 'act1_shutter':
        act1Lever.inter.use();
        act1OpenFrac = act1ShutterOpen ? 1 : 0;
        applyAct1ShutterVisuals();
        syncDynamicLamps();
        return true;
      case 'act1_mirror':
        act1Mirror.inter.use();
        act1CurYaw = act1YawAngles[act1MirrorIdx];
        syncDynamicLamps();
        return true;
      case 'act2_shutter':
        act2Lever.inter.use();
        act2OpenFrac = act2ShutterOpen ? 1 : 0;
        applyAct2ShutterVisuals();
        return true;
      case 'act2_mirror':
        act2Mirror.inter.use();
        act2CurYaw = act2YawAngles[act2MirrorIdx];
        return true;
      case 'act3_cart':
        cartInter.use();
        act3CartX = act3CartCleared ? ACT3_CART_STOP1_X : ACT3_CART_STOP0_X;
        syncCartVisuals();
        return true;
      case 'act3_shutter':
        act3Lever.inter.use();
        act3ShutterOpenFrac = act3ShutterOpen ? 1 : 0;
        applyAct3ShutterVisuals();
        return true;
      default:
        return false;
    }
  }

  return {
    group,
    tick,
    reset,
    lightAt,
    speedMul,
    nearestHint,
    getState,
    trigger,
  };
}
