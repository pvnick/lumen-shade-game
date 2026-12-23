// Level 2 ("The Hushed Village") — merged A+B+C terraced village greybox & 4-beat light-escort domain module.
// Geometry data derived directly from /workspace/lumen-blueprints/level2-hushed-village/level2_hushed_village_parametric_spec.json
// (engine coords: engine_x = bp_x - 56, engine_z = bp_y - 44, engine_y = elevation; paired with scripts/gen-village-merged.mjs).
// Reuses Level 1's shared materials, shadows, colliders, and dynamic LampEntry safe-light pools
// (zero procedural canvas textures, zero custom shaders, zero fx.ts forks).

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, lerp, hexToColor3, C, rand, rr } from '../core/math.js';
import {
  applyThinInstances,
  boxGeo,
  computeNormalsVD,
  coneVD,
  cylVD,
  discVD,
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
  RampCollider,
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
  brazierLoaded: boolean;
  prism1Aimed: boolean;
  beaconLit: boolean;
  cartLanternDocked: boolean;
  cartProgress: number;
  trenchShutterOpen: boolean;
  ravineSocketLoaded: boolean;
  prism2Aimed: boolean;
  bridgeSolid: boolean;
  bridgeLocked: boolean;
  prism3Aimed: boolean;
  shortcutShutterOpen: boolean;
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

export interface EscortWorldBubble {
  id: string;
  text: string;
  at: Vec2Tuple;
  yOff: number;
  tone: string;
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
  getWorldBubble?: () => EscortWorldBubble | null;
  resolveSafeRespawn: (cp: LampEntry) => { x: number; y: number; z: number } | null;
  getState: () => EscortDebugState;
  trigger: (id: string) => boolean;
  dispose: () => void;
}

type RoofArchetype = 'gabled' | 'hipped' | 'shed' | 'courtyard_L' | 'tower_bell' | 'gatehouse';

interface BuildingSpec {
  readonly id: string;
  readonly archetype: RoofArchetype;
  readonly height: number;
  readonly baseElev: number;
  readonly angleDeg: number;
  readonly centroid: Vec2Tuple;
  readonly plasterHex: number;
  readonly roofHex: number;
  readonly poly: readonly Vec2Tuple[];
}

interface LightPostSpec {
  readonly id: string;
  readonly pos: Vec2Tuple;
  readonly r: number;
  readonly count: number;
}

interface DarkenedSpot {
  lx: number;
  lz: number;
}

interface LivingCreatureSpec {
  readonly id: string;
  readonly name: string;
  readonly postId: string;
  readonly post: Vec2Tuple;
  readonly spawn: Vec2Tuple;
  readonly bowl: Vec2Tuple;
  readonly bowlStand: Vec2Tuple;
  readonly coatHex: number;
  readonly followAngle: number;
  readonly followDist: number;
}

interface OrientedRect {
  cx: number;
  cz: number;
  w: number;
  d: number;
  yaw: number;
}

// ========================================================================= 2. Spec-Derived Constants

// Source: level2_hushed_village_parametric_spec.json (engine coordinates)
const LANTERN_HOOK_POS: Vec2Tuple = [34.0, -33.0];
const LANTERN_POOL_R = 4.5;
const LANTERN_CARRY_SPEED_MUL = 0.78;
const POST_SAFE_R = 4.6;
const BEACON_SAFE_R = 9.0;
const SHRINE_SAFE_R = 9.5;
const UNLIT_DARKEN_SEC = 0.35;
const SMOKE_PUFFS_PER_CREATURE = 4;
const SMOKE_PUFF_DUR = 1.5;
const DARKENED_HINT_TEXT = 'A companion was lost to the shade.';

const BRAZIER_POS: Vec2Tuple = [-36.0, -3.0];
const BEACON_POS: Vec2Tuple = [-43.0, 1.0];
const PRISM1_POS: Vec2Tuple = [-27.0, -7.5];

const CART_RAIL: readonly Vec2Tuple[] = [
  [26.0, -22.0],
  [27.0, -14.0],
  [28.0, -6.0],
  [29.0, 1.0],
];
const CART_GAUGE = 1.8;
const CART_START_POS: Vec2Tuple = [27.5, -11.0];
const TRENCH_SHUTTER_FROM: Vec2Tuple = [24.0, -6.0];
const TRENCH_SHUTTER_TO: Vec2Tuple = [32.0, -6.0];
const TRENCH_SENSOR_POS: Vec2Tuple = [28.0, -6.0];

const RAVINE_SOCKET_POS: Vec2Tuple = [-16.0, -2.0];
const PRISM2_POS: Vec2Tuple = [-21.0, 6.0];
const BRIDGE_START: Vec2Tuple = [-13.0, 1.0];
const BRIDGE_END: Vec2Tuple = [-6.0, 13.0];
const BRIDGE_WIDTH = 4.5;
const BRIDGE_DECK_Y0 = 3.0;
const BRIDGE_DECK_Y1 = 6.0;
const BRIDGE_RECEPTOR_POS: Vec2Tuple = [-15.94, 2.71];
// NE stone bridge-head quay on +6.0 at the bridge end, connecting to +6 West (RD14 at x = -6)
const BRIDGE_NE_QUAY: readonly [number, number, number, number] = [-9.0, 10.0, -3.5, 19.6];
// SW bank staging point NW of ravine cliff end e7k0 (s = -1.55, lat = +3.15): clear straight lines from the SW approach and onto the deck
const BRIDGE_SW_STAGE: Vec2Tuple = [-16.5, 1.25];

const PRISM3_POS: Vec2Tuple = [28.0, 23.0];
const RELAY_SENSOR_POS: Vec2Tuple = [7.5, 21.16];
const SHORTCUT_SHUTTER_FROM: Vec2Tuple = [-15.0, 18.0];
const SHORTCUT_SHUTTER_TO: Vec2Tuple = [-7.8, 19.3];

type ProgressionWall = {
  id: string;
  a: Vec2Tuple;
  b: Vec2Tuple;
  kind: 'permanent' | 'beat4';
  thickness: number;
};

const PROGRESSION_WALLS: readonly ProgressionWall[] = [
  { id: 'CLIFF_R3', a: [-46.5, 9.0], b: [-35.0, 9.0], kind: 'permanent', thickness: 1.2 },
  { id: 'CLIFF_R6', a: [23.0, 28.5], b: [34.5, 27.5], kind: 'permanent', thickness: 1.2 },
  { id: 'R7_SEAL_W', a: [-19.5, 16.0], b: [-15.0, 18.0], kind: 'permanent', thickness: 0.8 },
  { id: 'R7_SEAL_E', a: [-7.8, 19.3], b: [-11.0, 17.5], kind: 'permanent', thickness: 0.8 },
  { id: 'TRENCH_FLANK_W', a: [23.6, -13.5], b: [19.0, -16.8], kind: 'permanent', thickness: 0.8 },
  { id: 'TRENCH_FLANK_E', a: [32.4, -13.5], b: [33.6, -17.0], kind: 'permanent', thickness: 0.8 },
  { id: 'UPPER_DIVIDER', a: [7.5, 16.0], b: [7.5, 26.5], kind: 'permanent', thickness: 0.8 },
  { id: 'SHRINE_GATE_SHUTTER', a: [-33.0, 26.0], b: [-20.5, 25.0], kind: 'beat4', thickness: 0.55 },
  { id: 'SOUTH_LEDGE_SHUTTER', a: [-6.0, -11.0], b: [-6.0, -17.5], kind: 'beat4', thickness: 0.55 },
];

const HUSH_POST_POS: Vec2Tuple = [-36.0, -34.0];
const DARKENED_NEAR_ENTER_R = 5.8;
const DARKENED_NEAR_EXIT_R = 6.2;
const SHRINE_POS: Vec2Tuple = [-14.0, 36.0];
const GREAT_TREE_POS: Vec2Tuple = [-36.0, 41.0];
const FOOD_BOWLS: readonly Vec2Tuple[] = [
  [-17.2, 34.0],
  [-15.3, 38.0],
  [-12.7, 38.0],
  [-10.8, 34.0],
];

const LIGHT_POSTS: readonly LightPostSpec[] = [
  { id: 'LP1', pos: [-26.0, -30.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP2', pos: [40.0, -29.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP3', pos: [14.0, -3.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP4', pos: [48.0, -3.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP5', pos: [20.0, 19.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP6', pos: [-26.0, 22.0], r: POST_SAFE_R, count: 2 },
  { id: 'LP7', pos: [36.0, 20.0], r: POST_SAFE_R, count: 1 },
];

const BOWL_ELEV = 1.5;
const BOWL_OUTER_POLY: readonly Vec2Tuple[] = [
  [-48.0, -9.0],
  [-36.0, -11.5],
  [-24.0, -9.0],
  [-21.0, -2.0],
  [-24.0, 5.0],
  [-36.0, 7.0],
  [-47.0, 4.0],
  [-50.0, -3.0],
];
const BOWL_FLOOR_POLY: readonly Vec2Tuple[] = [
  [-46.25, -8.02],
  [-35.93, -10.17],
  [-25.61, -8.02],
  [-23.03, -2.0],
  [-25.61, 4.02],
  [-35.93, 5.74],
  [-45.39, 3.16],
  [-47.97, -2.86],
];

const VILLAGE_RAMPS: readonly { id: string; low: Vec2Tuple; high: Vec2Tuple; width: number }[] = [
  { id: 'R1', low: [-48.5, -20.0], high: [-47.0, -12.0], width: 6.0 },
  { id: 'R2', low: [-29.0, 3.0], high: [-23.0, 8.0], width: 5.5 },
  { id: 'R4', low: [36.0, 2.0], high: [34.0, 13.0], width: 6.0 },
  { id: 'R5', low: [-28.0, 25.0], high: [-23.0, 33.0], width: 6.5 },
];

// Contour-locked road network (engine local XZ) from level2_hushed_village_parametric_spec.json road_network.roads
const ROAD_NETWORK: readonly { id: string; width: number; pts: readonly Vec2Tuple[]; terrace: number | null }[] = [
  { id: 'RD01_SPAWN_ENTRY', width: 6.0, terrace: 0, pts: [[43.0, -43.5], [43.2, -42.2], [43.4, -41.0]] },
  {
    id: 'RD02_WEST_ARM',
    width: 3.2,
    terrace: 0,
    pts: [
      [21.0, -35.6],
      [18.5, -35.95],
      [15.0, -35.95],
      [12.6, -35.98],
      [10.5, -35.5],
      [6.0, -34.2],
      [0.0, -33.1],
      [-6.0, -32.3],
      [-10.0, -31.5],
      [-16.0, -31.3],
      [-24.0, -31.2],
      [-31.0, -31.2],
      [-37.0, -31.2],
      [-42.5, -30.4],
      [-46.2, -27.4],
      [-48.6, -22.8],
      [-48.5, -20.0],
    ],
  },
  {
    id: 'RD03_EAST_ARM',
    width: 6.0,
    terrace: 0,
    pts: [
      [46.0, -27.6],
      [41.0, -27.6],
      [36.0, -27.5],
      [31.5, -27.2],
      [28.5, -26.4],
      [26.2, -24.0],
    ],
  },
  {
    id: 'RD04_BOWL_ENTRY',
    width: 6.0,
    terrace: 1.5,
    pts: [
      [-47.0, -12.0],
      [-45.6, -10.4],
      [-44.8, -8.6],
      [-42.4, -7.2],
      [-39.0, -5.0],
      [-36.0, -3.0],
    ],
  },
  { id: 'RD05_BOWL_TO_R2', width: 5.5, terrace: 1.5, pts: [[-36.0, -3.0], [-33.0, -0.5], [-29.0, 3.0]] },
  {
    id: 'RD08_RIM_TO_BRIDGE_SW',
    width: 5.5,
    terrace: 3,
    pts: [
      [-23.0, 8.0],
      [-21.8, 8.6],
      [-21.0, 7.4],
      [-20.6, 5.6],
      [-19.6, 3.0],
      [-19.2, 0.0],
      [-19.0, -1.8],
      [-18.0, -2.9],
      [-17.6, -3.2],
    ],
  },
  { id: 'RD09_TRENCH_TO_MID_WEST', width: 5.5, terrace: 3, pts: [[27.6, -2.6], [27.5, -2.5], [14.0, -2.6]] },
  {
    id: 'RD10_TRENCH_TO_R4',
    width: 5.5,
    terrace: 3,
    pts: [
      [27.6, -2.6],
      [28.5, -2.0],
      [30.0, -2.0],
      [31.5, -0.5],
      [34.5, -0.5],
      [36.0, 1.0],
      [36.0, 2.0],
    ],
  },
  {
    id: 'RD11_R4_TO_LP4',
    width: 5.5,
    terrace: 3,
    pts: [
      [36.0, 2.0],
      [36.0, 1.0],
      [38.2, -1.0],
      [47.5, -2.0],
      [48.0, -2.5],
    ],
  },
  {
    id: 'RD13W_BRIDGE_PROMENADE',
    width: 5.5,
    terrace: 6,
    pts: [
      [-6.0, 22.5],
      [-9.0, 22.9],
      [-12.0, 23.1],
      [-14.0, 23.25],
      [-15.5, 23.15],
      [-16.5, 23.05],
      [-18.0, 22.7],
      [-21.0, 22.3],
      [-24.0, 22.0],
      [-26.5, 21.8],
      [-29.0, 21.4],
      [-31.0, 21.6],
      [-30.5, 22.5],
      [-28.0, 25.0],
    ],
  },
  {
    id: 'RD13_UPPER_BELL_COURT',
    width: 5.5,
    terrace: 6,
    pts: [
      [9.2, 21.35],
      [15.0, 21.3],
      [22.0, 21.8],
      [27.5, 22.6],
      [29.0, 23.5],
    ],
  },
  { id: 'RD14_QUAY_LINK', width: 4.0, terrace: 6, pts: [[-6.0, 13.0], [-6.0, 22.5]] },
  {
    id: 'RD15_R4TOP_TO_BELL',
    width: 6.0,
    terrace: 6,
    pts: [
      [34.0, 13.0],
      [33.0, 15.0],
      [32.5, 17.5],
      [31.5, 20.0],
      [29.0, 23.5],
    ],
  },
  {
    id: 'RD16_SHRINE_WEST_AMBULATORY',
    width: 5.5,
    terrace: 9,
    pts: [
      [-23.0, 33.0],
      [-21.6, 35.3],
      [-25.0, 37.0],
      [-30.0, 37.2],
      [-33.5, 35.8],
      [-35.5, 33.0],
      [-35.8, 30.6],
      [-34.8, 29.4],
      [-31.5, 29.2],
      [-27.0, 29.0],
      [-22.0, 28.8],
      [-16.0, 28.4],
      [-14.0, 28.2],
    ],
  },
  {
    id: 'RD18_LP3_TO_SOUTH_SHORTCUT',
    width: 3.2,
    terrace: 3,
    pts: [
      [14.0, -2.6],
      [17.4, -4.0],
      [19.2, -6.6],
      [19.3, -10.8],
      [17.8, -13.0],
      [14.0, -13.7],
      [8.0, -13.7],
      [2.0, -13.6],
      [-3.0, -13.6],
      [-6.0, -13.7],
      [-10.0, -13.8],
      [-14.0, -13.8],
      [-17.5, -13.8],
      [-20.0, -13.2],
      [-21.4, -11.6],
      [-21.6, -9.4],
      [-21.0, -7.2],
      [-20.0, -5.2],
      [-18.8, -3.8],
      [-17.6, -3.2],
    ],
  },
  {
    id: 'RD19_RIM_TO_PRISM1',
    width: 2.6,
    terrace: 3,
    pts: [
      [-19.5, -0.5],
      [-20.5, -2.0],
      [-21.0, -3.5],
      [-21.5, -5.0],
      [-22.0, -6.5],
      [-21.5, -8.0],
      [-22.5, -9.5],
      [-24.0, -11.0],
      [-25.5, -10.5],
      [-26.5, -9.0],
      [-27.0, -7.5],
    ],
  },
];

// Paved plazas from road_network.plazas + Hush Post roadside pull-off pad (engine local XZ)
const ROAD_PLAZAS: readonly { name: string; lift: number; poly: readonly Vec2Tuple[] }[] = [
  {
    name: 'Street_Plaza_LanternCourt',
    lift: 0.05,
    poly: [
      [20.0, -41.0],
      [51.0, -41.0],
      [53.0, -26.0],
      [36.0, -22.0],
      [20.0, -26.0],
    ],
  },
  {
    name: 'Street_Plaza_ShrineForecourt',
    lift: 0.05,
    poly: [
      [-20.0, 25.4],
      [-11.0, 25.4],
      [-7.0, 27.6],
      [-3.4, 28.4],
      [-2.6, 31.4],
      [-6.8, 30.05],
      [-20.0, 30.0],
    ],
  },
  {
    name: 'Street_HushPullOff',
    lift: 0.045,
    poly: [
      [-39.0, -35.8],
      [-33.0, -35.8],
      [-33.0, -32.6],
      [-39.0, -32.6],
    ],
  },
];

const PAVING_LAYER_MAP: Readonly<Record<string, 0 | 1 | 2>> = {
  RD16_SHRINE_WEST_AMBULATORY: 0,
  RD02_WEST_ARM: 0,
  RD10_TRENCH_TO_R4: 0,
  RD04_BOWL_ENTRY: 0,
  RD15_R4TOP_TO_BELL: 0,
  R2: 0,
  RD01_SPAWN_ENTRY: 0,
  RD03_EAST_ARM: 0,
  RD14_QUAY_LINK: 0,
  RD18_LP3_TO_SOUTH_SHORTCUT: 0,
  SunkenBowlFloorSlab: 0,
  RD13W_BRIDGE_PROMENADE: 1,
  R4: 1,
  Street_Plaza_LanternCourt: 1,
  RD05_BOWL_TO_R2: 1,
  R1: 1,
  RD08_RIM_TO_BRIDGE_SW: 1,
  RD09_TRENCH_TO_MID_WEST: 1,
  RD13_UPPER_BELL_COURT: 1,
  Street_HushPullOff: 1,
  RD11_R4_TO_LP4: 2,
  RD19_RIM_TO_PRISM1: 2,
  R5: 2,
  Street_Plaza_ShrineForecourt: 2,
};
const PAVING_LAYER_UNITS: readonly [number, number, number] = [-4, -8, -12];

const RAVINE_POLY: readonly Vec2Tuple[] = [
  [-19.0, -10.0],
  [4.0, -11.5],
  [7.0, -3.0],
  [2.0, 6.0],
  [6.0, 17.0],
  [-11.0, 19.0],
  [-17.0, 8.0],
  [-15.0, -1.0],
];

const RETAINING_WALLS: readonly { id: string; lowY: number; highY: number; pts: readonly Vec2Tuple[] }[] = [
  {
    id: 'RW_0_3',
    lowY: 0,
    highY: 3,
    pts: [
      [-60.5, -16],
      [-44, -18],
      [-30, -15],
      [-16, -19],
      [0, -15],
      [14, -18],
      [28, -14],
      [42, -17],
      [56, -13],
      [59.5, -14],
    ],
  },
  {
    id: 'RW_3_6',
    lowY: 3,
    highY: 6,
    pts: [
      [-60.8, 6],
      [-38, 4],
      [-24, 8],
      [-10, 4],
      [4, 9],
      [18, 5],
      [32, 10],
      [44, 6],
      [59, 8],
    ],
  },
  {
    id: 'RW_6_9',
    lowY: 6,
    highY: 9,
    pts: [
      [-60.5, 26],
      [-48, 24],
      [-32, 27],
      [-16, 23],
      [-2, 28],
      [12, 24],
      [26, 29],
      [40, 25],
      [54, 28],
    ],
  },
];

// Ramp rectangles for skipping retaining-wall facing strips across ramp mouths
const RAMP_KEEP_CLEARS: readonly { ax: number; az: number; bx: number; bz: number; hw: number }[] = [
  { ax: -48.5, az: -20, bx: -47, bz: -12, hw: 4.5 },
  { ax: -29, az: 3, bx: -23, bz: 8, hw: 4.2 },
  { ax: 36, az: 2, bx: 34, bz: 13, hw: 4.5 },
  { ax: -28, az: 25, bx: -23, bz: 33, hw: 4.8 },
  { ax: -20, az: 11, bx: -12, bz: 23, hw: 4.5 },
  // Trench corridor crossing RW_0_3
  { ax: 26, az: -22, bx: 29, bz: 1, hw: 6.0 },
  // RD13W_BRIDGE_PROMENADE shelf graded by TG2_PROMENADE_SHELF_NORTH_CUT (clears RW_6_9 off +6 m promenade)
  { ax: -22.5, az: 22.3, bx: -14.0, bz: 23.25, hw: 4.0 },
];

// All 30 buildings from level2_hushed_village_parametric_spec.json (B15 and B26 removed; B02..B06 staggered for organic street rhythm; B23 exact for 0.67 m Prism 3 beam clearance)
const BUILDING_SPECS: readonly BuildingSpec[] = [
  { id: 'B01', archetype: 'gatehouse', height: 9, baseElev: 0, angleDeg: -10, centroid: [51, -36], plasterHex: 0xbdb4a2, roofHex: 0x4b4648, poly: [[47, -41.39], [52.91, -42.43], [54.65, -41.21], [56.21, -32.35], [55, -30.61], [49.09, -29.57], [47.35, -30.79], [45.79, -39.65]] },
  { id: 'B02', archetype: 'gabled', height: 5, baseElev: 0, angleDeg: 7, centroid: [30, -41.7], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[23.36, -45.03], [37.25, -43.32], [36.64, -38.37], [22.75, -40.08]] },
  { id: 'B03', archetype: 'courtyard_L', height: 5.5, baseElev: 0, angleDeg: -181, centroid: [10.33, -42.88], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[17.93, -47.02], [1.93, -46.73], [2, -42.74], [11, -42.9], [11.07, -38.89], [18.07, -39.02]] },
  { id: 'B04', archetype: 'gabled', height: 4.5, baseElev: 0, angleDeg: -10, centroid: [-10, -40.4], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[-16.42, -42.31], [-4.61, -44.4], [-3.58, -38.49], [-15.39, -36.4]] },
  { id: 'B05', archetype: 'gabled', height: 6, baseElev: 0, angleDeg: 8, centroid: [-28, -43.4], plasterHex: 0xc7bba6, roofHex: 0x5d4133, poly: [[-34.51, -47.34], [-20.65, -45.4], [-21.49, -39.46], [-35.35, -41.4]] },
  { id: 'B06', archetype: 'hipped', height: 5, baseElev: 0, angleDeg: -8, centroid: [-48, -40.1], plasterHex: 0xc9beaa, roofHex: 0x624436, poly: [[-54.42, -42.73], [-42.54, -44.4], [-41.58, -37.47], [-53.46, -35.8]] },
  { id: 'B07', archetype: 'courtyard_L', height: 6, baseElev: 0, angleDeg: -6, centroid: [1.67, -25.97], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[-4.49, -20.79], [9.43, -22.26], [8.96, -26.73], [1.01, -25.9], [0.54, -30.37], [-5.43, -29.74]] },
  { id: 'B08', archetype: 'gabled', height: 5, baseElev: 0, angleDeg: 8, centroid: [-16, -25], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[-20.53, -28.67], [-10.63, -27.27], [-11.47, -21.33], [-21.37, -22.73]] },
  { id: 'B09', archetype: 'gabled', height: 4.5, baseElev: 0, angleDeg: -10, centroid: [-32, -23], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[-36.95, -25.17], [-28.09, -26.74], [-27.05, -20.83], [-35.91, -19.26]] },
  { id: 'B10', archetype: 'hipped', height: 4.5, baseElev: 0, angleDeg: 0, centroid: [-54.5, -23], plasterHex: 0xc7bba6, roofHex: 0x5d4133, poly: [[-57.5, -27.5], [-51.5, -27.5], [-51.5, -18.5], [-57.5, -18.5]] },
  { id: 'B11', archetype: 'shed', height: 3.5, baseElev: 0, angleDeg: 12, centroid: [34, -20.5], plasterHex: 0x9c8870, roofHex: 0x564334, poly: [[31.1, -23.67], [37.94, -22.22], [36.9, -17.33], [30.06, -18.78]] },
  { id: 'B12', archetype: 'gabled', height: 6, baseElev: 0, angleDeg: 5, centroid: [55, -20], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[52.4, -24.74], [58.38, -24.22], [57.6, -15.26], [51.62, -15.78]] },
  { id: 'B13', archetype: 'courtyard_L', height: 4, baseElev: 0, angleDeg: 10, centroid: [15.84, -30.03], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[12.18, -34.23], [21.04, -32.67], [20.43, -29.22], [15.51, -30.09], [14.9, -26.64], [10.96, -27.33]] },
  { id: 'B14', archetype: 'courtyard_L', height: 5.5, baseElev: 3, angleDeg: 180, centroid: [-54.17, -4], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[-50.5, -10], [-57.5, -10], [-57.5, -4], [-54.5, -4], [-54.5, 2], [-50.5, 2]] },
  { id: 'B16', archetype: 'gabled', height: 6.5, baseElev: 3, angleDeg: 4, centroid: [10, -9], plasterHex: 0xc9beaa, roofHex: 0x624436, poly: [[5.19, -11.84], [15.16, -11.15], [14.81, -6.16], [4.84, -6.85]] },
  { id: 'B17', archetype: 'courtyard_L', height: 5.5, baseElev: 3, angleDeg: 6, centroid: [39.67, -11.03], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[34.5, -16.1], [46.44, -14.85], [45.97, -10.37], [39.01, -11.1], [38.54, -6.63], [33.56, -7.15]] },
  { id: 'B18', archetype: 'gabled', height: 7, baseElev: 3, angleDeg: -4, centroid: [54, -4], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[50.69, -8.28], [56.68, -8.7], [57.31, 0.28], [51.32, 0.7]] },
  { id: 'B19', archetype: 'hipped', height: 4, baseElev: 3, angleDeg: 0, centroid: [16, 3], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[13, 0.5], [19, 0.5], [19, 5.5], [13, 5.5]] },
  { id: 'B20', archetype: 'gabled', height: 5, baseElev: 3, angleDeg: -6, centroid: [44, 4], plasterHex: 0xc7bba6, roofHex: 0x5d4133, poly: [[39.26, 1.98], [48.21, 1.04], [48.74, 6.02], [39.79, 6.96]] },
  { id: 'B21', archetype: 'gabled', height: 4, baseElev: 6, angleDeg: 5, centroid: [-54, 8], plasterHex: 0xc9beaa, roofHex: 0x624436, poly: [[-56.77, 5.25], [-50.79, 5.77], [-51.23, 10.75], [-57.21, 10.23]] },
  { id: 'B22', archetype: 'tower_bell', height: 11, baseElev: 6, angleDeg: 0, centroid: [51, 18], plasterHex: 0xbdb4a2, roofHex: 0x4b4648, poly: [[47, 14], [55, 14], [55, 22], [47, 22]] },
  { id: 'B23', archetype: 'gabled', height: 6, baseElev: 6, angleDeg: -6, centroid: [2, 14], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[-1.56, 8.84], [4.41, 8.22], [5.56, 19.16], [-0.41, 19.78]] },
  { id: 'B24', archetype: 'courtyard_L', height: 5, baseElev: 6, angleDeg: -174, centroid: [-52, 16], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[-48.49, 20.89], [-56.45, 20.06], [-55.98, 15.58], [-52, 16], [-51.53, 11.52], [-47.55, 11.94]] },
  { id: 'B25', archetype: 'shed', height: 4, baseElev: 6, angleDeg: 8, centroid: [44, 10.5], plasterHex: 0x9c8870, roofHex: 0x564334, poly: [[41.38, 7.61], [47.32, 8.44], [46.62, 13.39], [40.68, 12.56]] },
  { id: 'B27', archetype: 'gabled', height: 5, baseElev: 6, angleDeg: -8, centroid: [-32, 12], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[-35.88, 9.52], [-28.95, 8.54], [-28.12, 14.48], [-35.05, 15.46]] },
  { id: 'B28', archetype: 'courtyard_L', height: 6, baseElev: 9, angleDeg: -3, centroid: [19.67, 41.02], plasterHex: 0xd0c4ae, roofHex: 0x684838, poly: [[12.77, 36.87], [26.75, 36.14], [26.99, 40.63], [19, 41.05], [19.24, 45.55], [13.25, 45.86]] },
  { id: 'B29', archetype: 'hipped', height: 7, baseElev: 9, angleDeg: 8, centroid: [41, 36], plasterHex: 0xc2b6a0, roofHex: 0x5a3f32, poly: [[36.61, 31.34], [46.51, 32.73], [45.39, 40.66], [35.49, 39.27]] },
  { id: 'B30', archetype: 'gabled', height: 5, baseElev: 9, angleDeg: -4, centroid: [-52, 34], plasterHex: 0xc7bba6, roofHex: 0x5d4133, poly: [[-56.23, 30.79], [-48.25, 30.23], [-47.77, 37.21], [-55.75, 37.77]] },
  { id: 'B31', archetype: 'gabled', height: 4.5, baseElev: 9, angleDeg: 0, centroid: [6, 44], plasterHex: 0xc9beaa, roofHex: 0x624436, poly: [[2, 41.5], [10, 41.5], [10, 46.5], [2, 46.5]] },
  { id: 'B32', archetype: 'hipped', height: 4.5, baseElev: 6, angleDeg: 0, centroid: [52, 8], plasterHex: 0xbcb19d, roofHex: 0x553b30, poly: [[49, 5.5], [55, 5.5], [55, 10.5], [49, 10.5]] },
];

// Build 13 living creature specs (counts 2,2,2,2,2,2,1 at LP1..LP7) distributed across the 4 shrine bowls
const CREATURE_NAMES = [
  'Pip', 'Bramble', 'Clover', 'Fern', 'Mallow', 'Sorrel', 'Thistle',
  'Hazel', 'Lichen', 'Reed', 'Yarrow', 'Tansy', 'Wren',
] as const;
const CREATURE_COATS = [0xf6dfaa, 0xe2a86e, 0xcadca0, 0xf0c28e, 0xead5a8, 0xd8b482] as const;

const LIVING_CREATURE_SPECS: readonly LivingCreatureSpec[] = (() => {
  const out: LivingCreatureSpec[] = [];
  const bowlCounts = [0, 0, 0, 0];
  let idx = 0;
  for (const post of LIGHT_POSTS) {
    for (let k = 0; k < post.count; k++) {
      const spAng = k * Math.PI + 0.65;
      const spDist = post.count === 1 ? 1.15 : 1.25;
      const spawn: Vec2Tuple = [
        +(post.pos[0] + Math.cos(spAng) * spDist).toFixed(2),
        +(post.pos[1] + Math.sin(spAng) * spDist).toFixed(2),
      ];
      const bowlIdx = idx % FOOD_BOWLS.length;
      const slot = bowlCounts[bowlIdx]++;
      const bowl = FOOD_BOWLS[bowlIdx];
      // Cluster 3-4 creatures cleanly around each interior sanctuary bowl (strictly inside x:[-19.4..-8.6], z:[31.8..40.2])
      const bAng = (slot / 4) * Math.PI * 2 + 0.55 + bowlIdx * 0.4;
      const bDist = 0.82 + (slot % 2) * 0.13;
      const bowlStand: Vec2Tuple = [
        +clamp(bowl[0] + Math.cos(bAng) * bDist, -19.4, -8.6).toFixed(2),
        +clamp(bowl[1] + Math.sin(bAng) * bDist, 31.8, 40.2).toFixed(2),
      ];
      // Two tidy concentric trailing arcs inside the 4.5 m lantern ring
      const ring = idx < 6 ? 0 : 1;
      const ringSlot = ring === 0 ? idx : idx - 6;
      const ringCount = ring === 0 ? 6 : 7;
      const arcFrac = ringCount > 1 ? ringSlot / (ringCount - 1) - 0.5 : 0;
      const followAngle = Math.PI + arcFrac * 2.15;
      const followDist = ring === 0 ? 1.45 : 2.35;
      const name = CREATURE_NAMES[idx];
      out.push({
        id: name.toLowerCase(),
        name,
        postId: post.id,
        post: post.pos,
        spawn,
        bowl,
        bowlStand,
        coatHex: CREATURE_COATS[idx % CREATURE_COATS.length],
        followAngle,
        followDist,
      });
      idx++;
    }
  }
  return out;
})();

// ========================================================================= 3. Polygon & Mesh Geometry Helpers

function signedPolyArea(pts: readonly Vec2Tuple[]): number {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return a * 0.5;
}

function ensureCCW(pts: readonly Vec2Tuple[]): Vec2Tuple[] {
  const out = pts.map(([x, z]): Vec2Tuple => [x, z]);
  if (signedPolyArea(out) < 0) out.reverse();
  return out;
}

function pointInPoly(x: number, z: number, poly: readonly Vec2Tuple[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-12 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function distToPolyEdge(x: number, z: number, poly: readonly Vec2Tuple[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

/** Ear-clipping triangulation of a simple CCW polygon in XZ; returns index triples into pts. */
function triangulateCCW(pts: readonly Vec2Tuple[]): [number, number, number][] {
  const n = pts.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  const idx = Array.from({ length: n }, (_, i) => i);
  const tris: [number, number, number][] = [];
  const cross = (a: Vec2Tuple, b: Vec2Tuple, c: Vec2Tuple) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (p: Vec2Tuple, a: Vec2Tuple, b: Vec2Tuple, c: Vec2Tuple) => {
    const c1 = cross(a, b, p);
    const c2 = cross(b, c, p);
    const c3 = cross(c, a, p);
    return c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6;
  };
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n + 8) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i - 1 + idx.length) % idx.length];
      const i1 = idx[i];
      const i2 = idx[(i + 1) % idx.length];
      if (cross(pts[i0], pts[i1], pts[i2]) <= 1e-6) continue;
      let contains = false;
      for (let j = 0; j < idx.length; j++) {
        const k = idx[j];
        if (k === i0 || k === i1 || k === i2) continue;
        if (inTri(pts[k], pts[i0], pts[i1], pts[i2])) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        tris.push([i0, i1, i2]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

/** Extrude a simple polygon (local XZ relative to centroid) from y0 to y1 into a flat-shaded VertexData prism. */
function makeExtrudedPolyVD(pts: readonly Vec2Tuple[], y0: number, y1: number, topYFn?: (p: Vec2Tuple) => number): VertexData {
  const ccw = ensureCCW(pts);
  const tris = triangulateCCW(ccw);
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    nx: number,
    ny: number,
    nz: number
  ) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    // Babylon RH FRONTSIDE (ClockWiseSideOrientation) expects CW indices when viewed from outside (+n)
    idx.push(base, base + 2, base + 1);
  };

  const topAt = (p: Vec2Tuple) => (topYFn ? topYFn(p) : y1);

  // Side quads (CCW in XZ: outward normal of edge a->b is (+dz, 0, -dx))
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i];
    const b = ccw[(i + 1) % ccw.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len;
    const nz = -dx / len;
    const aTop = topAt(a);
    const bTop = topAt(b);
    // Passed in outward-CCW order; pushTri flips to CW indices for Babylon FRONTSIDE
    pushTri([a[0], y0, a[1]], [a[0], aTop, a[1]], [b[0], bTop, b[1]], nx, 0, nz);
    pushTri([a[0], y0, a[1]], [b[0], bTop, b[1]], [b[0], y0, b[1]], nx, 0, nz);
  }

  // Top & bottom caps
  for (let i = 0; i < tris.length; i++) {
    const [ia, ib, ic] = tris[i];
    const a = ccw[ia];
    const b = ccw[ib];
    const c = ccw[ic];
    const at: [number, number, number] = [a[0], topAt(a), a[1]];
    const bt: [number, number, number] = [b[0], topAt(b), b[1]];
    const ct: [number, number, number] = [c[0], topAt(c), c[1]];
    // Normal for top triangle (at, ct, bt) in RH Y-up points +Y
    const e1x = ct[0] - at[0], e1y = ct[1] - at[1], e1z = ct[2] - at[2];
    const e2x = bt[0] - at[0], e2y = bt[1] - at[1], e2z = bt[2] - at[2];
    let tnx = e1y * e2z - e1z * e2y;
    let tny = e1z * e2x - e1x * e2z;
    let tnz = e1x * e2y - e1y * e2x;
    const tl = Math.hypot(tnx, tny, tnz) || 1;
    if (tny < 0) {
      tnx = -tnx;
      tny = -tny;
      tnz = -tnz;
    }
    pushTri(at, ct, bt, tnx / tl, tny / tl, tnz / tl);
    pushTri([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y0, c[1]], 0, -1, 0);
  }

  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nrm;
  vd.indices = idx;
  return vd;
}

/** Tapered frustum cap over a convex/chamfered polygon (for octagonal gatehouse roof). */
function makeTaperedCapVD(pts: readonly Vec2Tuple[], y0: number, y1: number, scaleTop = 0.25): VertexData {
  const ccw = ensureCCW(pts);
  let cx = 0;
  let cz = 0;
  for (const p of ccw) {
    cx += p[0];
    cz += p[1];
  }
  cx /= ccw.length;
  cz /= ccw.length;
  const topPts: Vec2Tuple[] = ccw.map(([x, z]) => [cx + (x - cx) * scaleTop, cz + (z - cz) * scaleTop]);
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    nrm.push(nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l);
    idx.push(base, base + 2, base + 1);
  };
  for (let i = 0; i < ccw.length; i++) {
    const j = (i + 1) % ccw.length;
    const a: [number, number, number] = [ccw[i][0], y0, ccw[i][1]];
    const b: [number, number, number] = [ccw[j][0], y0, ccw[j][1]];
    const at: [number, number, number] = [topPts[i][0], y1, topPts[i][1]];
    const bt: [number, number, number] = [topPts[j][0], y1, topPts[j][1]];
    pushTri(a, at, bt);
    pushTri(a, bt, b);
  }
  const topTris = triangulateCCW(topPts);
  for (const [ia, ib, ic] of topTris) {
    pushTri([topPts[ia][0], y1, topPts[ia][1]], [topPts[ic][0], y1, topPts[ic][1]], [topPts[ib][0], y1, topPts[ib][1]]);
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nrm;
  vd.indices = idx;
  return vd;
}

/** True 4-sided hipped roof over local [-w/2..w/2] x [-d/2..d/2] from y=0 to y=h. */
function makeHippedRoofVD(w: number, d: number, h: number): VertexData {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const ridgeAlongZ = d >= w;
  const ridgeHalf = Math.max(0.15, Math.abs(d - w) * 0.5);
  const r0: [number, number, number] = ridgeAlongZ ? [0, h, -ridgeHalf] : [-ridgeHalf, h, 0];
  const r1: [number, number, number] = ridgeAlongZ ? [0, h, ridgeHalf] : [ridgeHalf, h, 0];
  const sw: [number, number, number] = [-hw, 0, -hd];
  const se: [number, number, number] = [hw, 0, -hd];
  const ne: [number, number, number] = [hw, 0, hd];
  const nw: [number, number, number] = [-hw, 0, hd];
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz) || 1;
    // Flip winding if face normal points down/inward
    const base = pos.length / 3;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      pos.push(...a, ...c, ...b);
    } else {
      pos.push(...a, ...b, ...c);
    }
    nrm.push(nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l);
    idx.push(base, base + 2, base + 1);
  };
  if (ridgeAlongZ) {
    pushTri(sw, se, r0);
    pushTri(ne, nw, r1);
    pushTri(se, ne, r1);
    pushTri(se, r1, r0);
    pushTri(nw, sw, r0);
    pushTri(nw, r0, r1);
  } else {
    pushTri(nw, sw, r0);
    pushTri(se, ne, r1);
    pushTri(sw, se, r1);
    pushTri(sw, r1, r0);
    pushTri(ne, nw, r0);
    pushTri(ne, r0, r1);
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.normals = nrm;
  vd.indices = idx;
  return vd;
}

function makeGableEndsVD(span: number, h: number, run: number, ridgeAlongZ: boolean): VertexData {
  const hs = span * 0.5;
  const hr = run * 0.5;
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const addTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], n: [number, number, number]) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    nrm.push(...n, ...n, ...n);
    // Input triples are CCW from +n; emit CW indices for Babylon FRONTSIDE matching normal n
    idx.push(base, base + 2, base + 1);
  };
  if (ridgeAlongZ) {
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

/** Fit oriented rectangle(s) to a building polygon in its primary_edge_angle_deg frame.
 *  Engine yaw convention (kit.ts / physics.ts / Babylon RH): local +X maps to (cos(yaw), -sin(yaw)),
 *  so for local +X along (cos(theta), sin(theta)), yaw = -theta.
 */
function fitBuildingRects(b: BuildingSpec): OrientedRect[] {
  const theta = (b.angleDeg * Math.PI) / 180;
  const ux = Math.cos(theta);
  const uz = Math.sin(theta);
  const vx = -uz;
  const vz = ux;
  const [cx0, cz0] = b.centroid;
  const toWorld = (u: number, v: number): Vec2Tuple => [cx0 + u * ux + v * vx, cz0 + u * uz + v * vz];
  const yaw = -theta;

  const loc = b.poly.map(([x, z]): Vec2Tuple => [(x - cx0) * ux + (z - cz0) * uz, (x - cx0) * vx + (z - cz0) * vz]);

  if (b.archetype === 'courtyard_L' && b.poly.length === 6) {
    // Cluster unique u and v coordinates (exact 3 u-lines and 3 v-lines in local frame)
    const uniq = (vals: number[]) => {
      const sorted = vals.slice().sort((a, c) => a - c);
      const res: number[] = [];
      for (const val of sorted) {
        if (!res.length || Math.abs(val - res[res.length - 1]) > 0.25) res.push(val);
      }
      return res;
    };
    const us = uniq(loc.map((p) => p[0]));
    const vs = uniq(loc.map((p) => p[1]));
    if (us.length === 3 && vs.length === 3) {
      const hasQuad = (ui: number, vi: number) => {
        const [wx, wz] = toWorld((us[ui] + us[ui + 1]) * 0.5, (vs[vi] + vs[vi + 1]) * 0.5);
        return pointInPoly(wx, wz, b.poly);
      };
      const q00 = hasQuad(0, 0);
      const q10 = hasQuad(1, 0);
      const q01 = hasQuad(0, 1);
      const q11 = hasQuad(1, 1);
      const makeRect = (uA: number, uB: number, vA: number, vB: number): OrientedRect => {
        const [rx, rz] = toWorld((uA + uB) * 0.5, (vA + vB) * 0.5);
        return { cx: rx, cz: rz, w: Math.abs(uB - uA), d: Math.abs(vB - vA), yaw };
      };
      // Group the full horizontal wing + vertical wing
      if (q00 && q10) {
        const wing1 = makeRect(us[0], us[2], vs[0], vs[1]);
        const wing2 = q01 ? makeRect(us[0], us[1], vs[1], vs[2]) : makeRect(us[1], us[2], vs[1], vs[2]);
        return [wing1, wing2];
      }
      if (q01 && q11) {
        const wing1 = makeRect(us[0], us[2], vs[1], vs[2]);
        const wing2 = q00 ? makeRect(us[0], us[1], vs[0], vs[1]) : makeRect(us[1], us[2], vs[0], vs[1]);
        return [wing1, wing2];
      }
    }
  }

  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [u, v] of loc) {
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const [rx, rz] = toWorld((uMin + uMax) * 0.5, (vMin + vMax) * 0.5);
  return [{ cx: rx, cz: rz, w: uMax - uMin, d: vMax - vMin, yaw }];
}

// ========================================================================= 4. Factory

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

  // Shared materials (zero procedural canvas textures, zero custom shaders)
  const stoneMat = K.M(0x7e7d76, { roughness: 0.9, metalness: 0.04 });
  const darkStoneMat = K.M(0x4b4e58, { roughness: 0.88, metalness: 0.08 });
  const cobbleMat = K.M(0x8d887e, { roughness: 0.92, metalness: 0.02 });
  cobbleMat.zOffset = -1;
  cobbleMat.zOffsetUnits = -4;
  const courtyardFlagMat = K.M(0x9a9386, { roughness: 0.9, metalness: 0.03 });
  courtyardFlagMat.zOffset = -1;
  courtyardFlagMat.zOffsetUnits = -4;
  const rampStoneMat = K.M(0xa89f90, { roughness: 0.88, metalness: 0.03 });
  rampStoneMat.zOffset = -1;
  rampStoneMat.zOffsetUnits = -4;
  const pavingLayerMats = new Map<object, Map<number, any>>();
  const pavingMatForLayer = (baseMat: any, key: string): any => {
    const layer = PAVING_LAYER_MAP[key] ?? 0;
    if (layer === 0) return baseMat;
    let byLayer = pavingLayerMats.get(baseMat);
    if (!byLayer) {
      byLayer = new Map<number, any>();
      pavingLayerMats.set(baseMat, byLayer);
    }
    let m = byLayer.get(layer);
    if (!m) {
      m = baseMat.clone(`${baseMat.name || 'Paving'}_L${layer}`);
      m.zOffset = baseMat.zOffset;
      m.zOffsetUnits = PAVING_LAYER_UNITS[layer];
      byLayer.set(layer, m);
    }
    return m;
  };
  const bronzeMat = K.M(0x9e8048, { roughness: 0.42, metalness: 0.66 });
  const cradleBrassMat = K.M(0xc49a45, {
    roughness: 0.34,
    metalness: 0.76,
    emissive: 0x4a3410,
    emissiveIntensity: 0.55,
  });
  const steelMat = K.M(0x616874, { roughness: 0.46, metalness: 0.72 });
  const woodMat = K.M(0x6b4d35, { roughness: 0.86, metalness: 0.04 });
  const darkWoodMat = K.M(0x433024, { roughness: 0.9, metalness: 0.03 });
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
    alpha = 0.48,
    innerDiscAlpha = 0.18
  ): { mesh: Mesh; mat: StandardMaterial } {
    const rvd = ringVD(Math.max(0.25, r - 0.24), r, 44);
    rotateXVD(rvd, -Math.PI / 2);
    const mat = makeEmissiveMat(name + '_mat', hex, alpha, false);
    mat.zOffset = -2;
    const mesh = vdToMesh(name, rvd, mat, scene);
    mesh.isPickable = false;
    mesh.position.y = 0.06;
    mesh.parent = parent;
    if (innerDiscAlpha > 0) {
      const dvd = discVD(Math.max(0.25, r - 0.22), 40);
      rotateXVD(dvd, -Math.PI / 2);
      const discMat = makeEmissiveMat(name + '_disc_mat', hex, innerDiscAlpha, false);
      discMat.zOffset = -2;
      const disc = vdToMesh(name + '_disc', dvd, discMat, scene);
      disc.isPickable = false;
      disc.position.y = -0.005;
      disc.parent = mesh;
    }
    return { mesh, mat };
  }

  /** Build a static terrain-conforming ground halo (subdivided ring + concentric disc) sampled at world groundAt(wx, wz) + 0.08. */
  function makeTerrainGroundHalo(
    name: string,
    r: number,
    hex: number,
    parent: TransformNode,
    wx0: number,
    wy0: number,
    wz0: number,
    alpha = 0.48,
    innerDiscAlpha = 0.18,
    opts?: {
      sampleY?: (dx: number, dz: number) => number;
      ringLift?: number;
      discLift?: number;
      zOffset?: number;
      zOffsetUnits?: number;
    }
  ): {
    mesh: Mesh;
    mat: StandardMaterial;
  } {
    const sampleY = opts?.sampleY ?? ((dx: number, dz: number) => gAt(wx0 + dx - OX, wz0 + dz - OZ));
    const ringLift = opts?.ringLift ?? 0.08;
    const discLift = opts?.discLift ?? 0.076;
    const zOffset = opts?.zOffset ?? -2;
    const segs = 48;
    const rOut = r;
    const rIn = Math.max(0.25, r - 0.24);
    const radSteps = 2; // 3 concentric circles across the ring band
    const rPos = new Float32Array((radSteps + 1) * segs * 3);
    const rIdx: number[] = [];
    let rPtr = 0;
    for (let ri = 0; ri <= radSteps; ri++) {
      const rad = lerp(rIn, rOut, ri / radSteps);
      for (let si = 0; si < segs; si++) {
        const a = (si / segs) * Math.PI * 2;
        const dx = Math.cos(a) * rad;
        const dz = Math.sin(a) * rad;
        rPos[rPtr++] = dx;
        rPos[rPtr++] = sampleY(dx, dz) + ringLift - wy0;
        rPos[rPtr++] = dz;
      }
    }
    for (let ri = 0; ri < radSteps; ri++) {
      const b0 = ri * segs;
      const b1 = (ri + 1) * segs;
      for (let si = 0; si < segs; si++) {
        const sn = (si + 1) % segs;
        rIdx.push(b0 + si, b0 + sn, b1 + sn, b0 + si, b1 + sn, b1 + si);
      }
    }
    const rvd = new VertexData();
    rvd.positions = rPos;
    rvd.indices = rIdx;
    computeNormalsVD(rvd, false);
    const mat = makeEmissiveMat(name + '_mat', hex, alpha, false);
    mat.zOffset = zOffset;
    if (opts?.zOffsetUnits !== undefined) mat.zOffsetUnits = opts.zOffsetUnits;
    const mesh = vdToMesh(name, rvd, mat, scene);
    mesh.isPickable = false;
    mesh.position.y = 0;
    mesh.parent = parent;

    if (innerDiscAlpha > 0) {
      const rDisc = Math.max(0.25, r - 0.22);
      const radRings = Math.max(6, Math.ceil(rDisc / 0.65));
      const dPos = new Float32Array((1 + radRings * segs) * 3);
      let dPtr = 0;
      dPos[dPtr++] = 0;
      dPos[dPtr++] = sampleY(0, 0) + discLift - wy0;
      dPos[dPtr++] = 0;
      const dIdx: number[] = [];
      for (let ri = 1; ri <= radRings; ri++) {
        const rad = (ri / radRings) * rDisc;
        for (let si = 0; si < segs; si++) {
          const a = (si / segs) * Math.PI * 2;
          const dx = Math.cos(a) * rad;
          const dz = Math.sin(a) * rad;
          dPos[dPtr++] = dx;
          dPos[dPtr++] = sampleY(dx, dz) + discLift - wy0;
          dPos[dPtr++] = dz;
        }
      }
      for (let si = 0; si < segs; si++) {
        const sn = (si + 1) % segs;
        dIdx.push(0, 1 + si, 1 + sn);
      }
      for (let ri = 1; ri < radRings; ri++) {
        const b0 = 1 + (ri - 1) * segs;
        const b1 = 1 + ri * segs;
        for (let si = 0; si < segs; si++) {
          const sn = (si + 1) % segs;
          dIdx.push(b0 + si, b0 + sn, b1 + sn, b0 + si, b1 + sn, b1 + si);
        }
      }
      const dvd = new VertexData();
      dvd.positions = dPos;
      dvd.indices = dIdx;
      computeNormalsVD(dvd, false);
      const discMat = makeEmissiveMat(name + '_disc_mat', hex, innerDiscAlpha, false);
      discMat.zOffset = zOffset;
      if (opts?.zOffsetUnits !== undefined) discMat.zOffsetUnits = opts.zOffsetUnits;
      const disc = vdToMesh(name + '_disc', dvd, discMat, scene);
      disc.isPickable = false;
      disc.position.y = 0;
      disc.parent = mesh;
    }

    return { mesh, mat };
  }

  /** Build a terrain-conforming emissive strip along a local-XZ polyline (visual only, no collider). */
  function buildEmissiveStrip(
    name: string,
    pts: readonly Vec2Tuple[],
    halfW: number,
    liftAt: (x: number, z: number) => number,
    mat: StandardMaterial
  ): Mesh {
    const samples: Vec2Tuple[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.45));
      const start = i === 0 ? 0 : 1;
      for (let s = start; s <= steps; s++) {
        const t = s / steps;
        samples.push([lerp(ax, bx, t), lerp(az, bz, t)]);
      }
    }
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      const [x, z] = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const rx = -tz;
      const rz = tx;
      const lx = x - rx * halfW;
      const lz = z - rz * halfW;
      const rxp = x + rx * halfW;
      const rzp = z + rz * halfW;
      pos.push(
        OX + lx, gAt(lx, lz) + liftAt(lx, lz), OZ + lz,
        OX + rxp, gAt(rxp, rzp) + liftAt(rxp, rzp), OZ + rzp
      );
      if (i < samples.length - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        idx.push(a, c, d, a, d, b);
      }
    }
    const vd = new VertexData();
    vd.positions = pos;
    vd.indices = idx;
    computeNormalsVD(vd, false);
    const mesh = vdToMesh(name, vd, mat, scene);
    mesh.isPickable = false;
    mesh.parent = group;
    return mesh;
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

  /** Thin emissive beam line between two world points (only enabled when source is active). */
  function makeBeamLine(name: string, hex = 0xffd460): {
    mesh: Mesh;
    setEndpoints: (active: boolean, ax: number, ay: number, az: number, bx: number, by: number, bz: number) => void;
  } {
    const mat = makeEmissiveMat(name + '_mat', hex, 0.72, true);
    const mesh = vdToMesh(name, boxGeo(0.18, 0.18, 1.0), mat, scene);
    mesh.isPickable = false;
    mesh.parent = group;
    mesh.setEnabled(false);
    return {
      mesh,
      setEndpoints(active, ax, ay, az, bx, by, bz) {
        const dx = bx - ax;
        const dy = by - ay;
        const dz = bz - az;
        const len = Math.hypot(dx, dy, dz);
        if (!active || len < 0.05) {
          mesh.setEnabled(false);
          return;
        }
        mesh.setEnabled(true);
        mesh.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        mesh.scaling.set(1, 1, len);
        const horiz = Math.hypot(dx, dz) || 1e-6;
        mesh.rotation.set(-Math.atan2(dy, horiz), Math.atan2(dx, dz), 0);
      },
    };
  }

  const ownedLights: PointLight[] = [];

  // Disable dynamic PointLights on LP1..LP7, Entry Gate Lamp, and owned post lights (emissive ground halos + billboards provide the warm pools).
  // Keep enabled: hemi, sun, moon, fotoLight, Light Shrine lamp light, ShrineSanctuaryPointLight, ShrineEntranceFillLight.
  function disablePostLampLights(): void {
    for (const lamp of w.lamps || []) {
      const lx = lamp.pos.x - OX;
      const lz = lamp.pos.z - OZ;
      if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) < 1.5) continue;
      if (lamp.light instanceof PointLight) {
        lamp.light.setEnabled(false);
      }
    }
    for (const pt of ownedLights) {
      pt.setEnabled(false);
    }
  }

  // Upgrade level.json lamp radii (LP1..LP7 -> 4.6 m, Light Shrine -> 9.5 m) & warm golden pools
  for (const lamp of w.lamps || []) {
    const lx = lamp.pos.x - OX;
    const lz = lamp.pos.z - OZ;
    if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) < 1.5) {
      lamp.r = SHRINE_SAFE_R;
    } else {
      for (const lp of LIGHT_POSTS) {
        if (Math.hypot(lx - lp.pos[0], lz - lp.pos[1]) < 1.5) {
          lamp.r = lp.r;
          const warmCol = hexToColor3(0xffcf7a);
          if (lamp.light instanceof PointLight) {
            lamp.light.diffuse = warmCol.clone();
            lamp.light.specular = warmCol.clone();
            lamp.light.intensity = 14;
            lamp.light.range = 13;
            lamp.light.setEnabled(false);
          } else {
            const pt = new PointLight(`VillagePostLight_${lp.id}`, new Vector3(0.5, 2.35, 0), scene);
            pt.diffuse = warmCol.clone();
            pt.specular = warmCol.clone();
            pt.intensity = 14;
            pt.range = 13;
            pt.parent = lamp.group;
            pt.setEnabled(false);
            ownedLights.push(pt);
          }
          const pool = makeTerrainGroundHalo(
            `LampPool_${lp.id}`,
            lp.r,
            0xffcf7a,
            lamp.group,
            lamp.pos.x,
            lamp.pos.y,
            lamp.pos.z,
            0.56,
            0.18
          );
          if (lp.id === 'LP6') {
            const lp6BaseY = lamp.pos.y;
            const lp6Lx = lamp.pos.x - OX;
            const lp6Lz = lamp.pos.z - OZ;
            for (const haloMesh of [pool.mesh, ...pool.mesh.getChildMeshes(true)]) {
              const rawPos = haloMesh.getVerticesData('position');
              const indices = haloMesh.getIndices();
              if (!rawPos || !indices) continue;
              const pos = new Float32Array(rawPos);
              let changed = false;
              for (let vi = 0; vi < pos.length; vi += 3) {
                const dx = pos[vi];
                const oldY = pos[vi + 1];
                const dz = pos[vi + 2];
                const gy = gAt(lp6Lx + dx, lp6Lz + dz);
                if (gy > lp6BaseY + 0.05 || gy < lp6BaseY - 0.45) {
                  let f = 1.0;
                  let newGy = gy;
                  for (
                    let step = 1;
                    step <= 99 && (newGy > lp6BaseY + 0.05 || newGy < lp6BaseY - 0.45);
                    step++
                  ) {
                    f = 1.0 - step * 0.01;
                    newGy = gAt(lp6Lx + dx * f, lp6Lz + dz * f);
                  }
                  pos[vi] = dx * f;
                  pos[vi + 1] = oldY + (newGy - gy);
                  pos[vi + 2] = dz * f;
                  changed = true;
                }
              }
              if (changed) {
                haloMesh.setVerticesData('position', pos, false);
                const normals = new Float32Array(pos.length);
                VertexData.ComputeNormals(pos, indices, normals, { useRightHandedSystem: false });
                haloMesh.setVerticesData('normal', normals, false);
                haloMesh.refreshBoundingInfo({});
              }
            }
          }
          break;
        }
      }
    }
  }
  disablePostLampLights();
  let postLightsSynced = false;

  let lampsDirty = true;
  let lastLampSyncX = 1e9;
  let lastLampSyncZ = 1e9;

  // ========================================================================= 5. 32 Spec Buildings & Retaining Walls

  function addGableRoofToRect(tag: string, r: OrientedRect, wallTop: number, roofH: number, pMat: any, rMat: any): void {
    const rGrp = new TransformNode(`BRoofGrp_${tag}`, scene);
    rGrp.position.set(OX + r.cx, wallTop, OZ + r.cz);
    rGrp.rotation.y = r.yaw;
    rGrp.parent = group;

    const ridgeAlongZ = r.d >= r.w;
    const span = ridgeAlongZ ? r.w : r.d;
    const run = ridgeAlongZ ? r.d : r.w;
    const slopeAngle = Math.atan2(roofH, span * 0.5);
    const halfSlopeLen = Math.hypot(span * 0.5, roofH) + 0.25;
    const roofRun = run + 0.35;
    const eaveCenterY = roofH * 0.5 + 0.02;

    const gable = vdToMesh(`BGable_${tag}`, makeGableEndsVD(span - 0.04, roofH + 0.04, run - 0.04, ridgeAlongZ), pMat, scene);
    gable.receiveShadows = true;
    gable.parent = rGrp;
    K.addShadowCaster(gable, false);

    for (const s of [-1, 1]) {
      const slope = vdToMesh(
        `BRoof_${tag}_${s}`,
        ridgeAlongZ ? boxGeo(halfSlopeLen, 0.2, roofRun) : boxGeo(roofRun, 0.2, halfSlopeLen),
        rMat,
        scene
      );
      if (ridgeAlongZ) {
        slope.position.set(s * (span * 0.25), eaveCenterY, 0);
        slope.rotation.z = -s * slopeAngle;
      } else {
        slope.position.set(0, eaveCenterY, s * (span * 0.25));
        slope.rotation.x = s * slopeAngle;
      }
      slope.receiveShadows = true;
      slope.parent = rGrp;
      K.addShadowCaster(slope, false);
    }

    const ridge = vdToMesh(
      `BRidge_${tag}`,
      ridgeAlongZ ? boxGeo(0.22, 0.22, roofRun) : boxGeo(roofRun, 0.22, 0.22),
      darkWoodMat,
      scene
    );
    ridge.position.set(0, roofH + 0.06, 0);
    ridge.parent = rGrp;
  }

  for (let bi = 0; bi < BUILDING_SPECS.length; bi++) {
    const b = BUILDING_SPECS[bi];
    const pMat = getPlasterMat(b.plasterHex);
    const rMat = getRoofMat(b.roofHex);
    const [cx, cz] = b.centroid;
    const localPoly: Vec2Tuple[] = b.poly.map(([x, z]) => [x - cx, z - cz]);

    // Grounding: sample gAt at all corners & centroid; anchor plinth -3.0 m below minG/baseY so zero corners float
    let minG = gAt(cx, cz);
    for (const [px, pz] of b.poly) {
      const gy = gAt(px, pz);
      if (gy < minG) minG = gy;
    }
    const baseY = b.baseElev;
    const plinthBotY = Math.min(minG, baseY) - 3.0;
    const plinthTopY = baseY + 0.38;
    const roofTopY = baseY + b.height;

    const bGrp = new TransformNode(`Bldg_${b.id}`, scene);
    bGrp.position.set(OX + cx, 0, OZ + cz);
    bGrp.parent = group;

    // Grounded stone plinth prism extending -3.0 m past minG/baseY (ensures zero floating on slopes)
    const plinth = vdToMesh(`BPlinth_${b.id}`, makeExtrudedPolyVD(localPoly, plinthBotY, plinthTopY), darkStoneMat, scene);
    plinth.receiveShadows = true;
    plinth.parent = bGrp;
    K.addShadowCaster(plinth, false);

    const rects = fitBuildingRects(b);

    if (b.archetype === 'tower_bell') {
      const r = rects[0];
      const shaftTop = baseY + 6.4;
      const belfryTop = baseY + 8.6;
      const shaft = vdToMesh(`BTowerShaft_${b.id}`, makeExtrudedPolyVD(localPoly, plinthTopY, shaftTop), pMat, scene);
      shaft.receiveShadows = true;
      shaft.parent = bGrp;
      K.addShadowCaster(shaft, false);

      const band = vdToMesh(`BTowerSill_${b.id}`, boxGeo(r.w + 0.4, 0.35, r.d + 0.4), darkStoneMat, scene);
      band.position.set(0, shaftTop, 0);
      band.receiveShadows = true;
      band.parent = bGrp;
      K.addShadowCaster(band, false);

      const belfryH = belfryTop - shaftTop;
      const offX = r.w * 0.38;
      const offZ = r.d * 0.38;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const pier = vdToMesh(`BTowerPier_${b.id}_${sx}_${sz}`, boxGeo(0.95, belfryH, 0.95), darkStoneMat, scene);
          pier.position.set(sx * offX, shaftTop + belfryH * 0.5, sz * offZ);
          pier.receiveShadows = true;
          pier.parent = bGrp;
          K.addShadowCaster(pier, false);
        }
      }
      const bell = vdToMesh(`BTowerBell_${b.id}`, coneVD(0.95, 1.45, 10), bronzeMat, scene);
      bell.position.set(0, shaftTop + belfryH * 0.55, 0);
      bell.parent = bGrp;

      const capH = roofTopY - belfryTop;
      const cap = vdToMesh(`BTowerCap_${b.id}`, coneVD(Math.max(r.w, r.d) * 0.78, capH, 4), rMat, scene);
      cap.position.set(0, belfryTop + capH * 0.5 - 0.05, 0);
      cap.rotation.y = Math.PI * 0.25;
      cap.receiveShadows = true;
      cap.parent = bGrp;
      K.addShadowCaster(cap, false);
    } else if (b.archetype === 'gatehouse') {
      const eaveY = roofTopY - 2.3;
      const body = vdToMesh(`BBody_${b.id}`, makeExtrudedPolyVD(localPoly, plinthTopY, eaveY), pMat, scene);
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      const cornice = vdToMesh(`BCornice_${b.id}`, makeExtrudedPolyVD(localPoly, eaveY - 0.25, eaveY + 0.12), darkStoneMat, scene);
      cornice.scaling.set(1.03, 1, 1.03);
      cornice.receiveShadows = true;
      cornice.parent = bGrp;

      const cap = vdToMesh(`BGateCap_${b.id}`, makeTaperedCapVD(localPoly, eaveY + 0.08, roofTopY, 0.22), rMat, scene);
      cap.scaling.set(1.04, 1, 1.04);
      cap.receiveShadows = true;
      cap.parent = bGrp;
      K.addShadowCaster(cap, false);
    } else if (b.archetype === 'shed') {
      const r = rects[0];
      const roofDrop = Math.min(1.05, b.height * 0.26);
      const lowTopY = roofTopY - roofDrop;
      const theta = (b.angleDeg * Math.PI) / 180;
      const vx = -Math.sin(theta);
      const vz = Math.cos(theta);
      const halfSpan = Math.max(0.5, r.d * 0.5);
      const body = vdToMesh(
        `BBody_${b.id}`,
        makeExtrudedPolyVD(localPoly, plinthTopY, roofTopY, ([lx, lz]) => {
          const vCoord = lx * vx + lz * vz;
          return lerp(lowTopY, roofTopY, clamp((vCoord + halfSpan) / (2 * halfSpan), 0, 1));
        }),
        pMat,
        scene
      );
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      // Single-pitch overhanging timber roof slab
      const slopeLen = Math.hypot(r.d, roofDrop) + 0.4;
      const pitch = Math.atan2(roofDrop, r.d);
      const roof = vdToMesh(`BShedRoof_${b.id}`, boxGeo(r.w + 0.35, 0.2, slopeLen), rMat, scene);
      roof.position.set(OX + r.cx, (lowTopY + roofTopY) * 0.5 + 0.08, OZ + r.cz);
      roof.rotation.y = r.yaw;
      roof.rotation.x = -pitch;
      roof.receiveShadows = true;
      roof.parent = group;
      K.addShadowCaster(roof, false);
    } else if (b.archetype === 'hipped') {
      const r = rects[0];
      const roofH = Math.min(b.height * 0.34, Math.min(r.w, r.d) * 0.32, 2.0);
      const eaveY = roofTopY - roofH;
      const body = vdToMesh(`BBody_${b.id}`, makeExtrudedPolyVD(localPoly, plinthTopY, eaveY), pMat, scene);
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      const hip = vdToMesh(`BHip_${b.id}`, makeHippedRoofVD(r.w + 0.4, r.d + 0.4, roofH), rMat, scene);
      hip.position.set(OX + r.cx, eaveY - 0.02, OZ + r.cz);
      hip.rotation.y = r.yaw;
      hip.receiveShadows = true;
      hip.parent = group;
      K.addShadowCaster(hip, false);
    } else if (b.archetype === 'courtyard_L') {
      const minWingSpan = Math.min(...rects.map((r) => Math.min(r.w, r.d)));
      const roofH = Math.min(b.height * 0.34, minWingSpan * 0.34, 1.9);
      const eaveY = roofTopY - roofH;
      const body = vdToMesh(`BBody_${b.id}`, makeExtrudedPolyVD(localPoly, plinthTopY, eaveY), pMat, scene);
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      for (let wi = 0; wi < rects.length; wi++) {
        addGableRoofToRect(`${b.id}_w${wi}`, rects[wi], eaveY, roofH, pMat, rMat);
      }
    } else {
      // gabled
      const r = rects[0];
      const span = Math.min(r.w, r.d);
      const roofH = Math.min(b.height * 0.36, span * 0.34, 2.1);
      const eaveY = roofTopY - roofH;
      const body = vdToMesh(`BBody_${b.id}`, makeExtrudedPolyVD(localPoly, plinthTopY, eaveY), pMat, scene);
      body.receiveShadows = true;
      body.parent = bGrp;
      K.addShadowCaster(body, false);

      addGableRoofToRect(b.id, r, eaveY, roofH, pMat, rMat);
    }

    // Colliders: fitted oriented box(es) matching footprint, extending from plinth bottom to roof top
    const colY0 = plinthBotY;
    const colH = roofTopY - colY0 + 0.3;
    for (let ri = 0; ri < rects.length; ri++) {
      const r = rects[ri];
      K.colBox(OX + r.cx, colY0, OZ + r.cz, r.w, colH, r.d, r.yaw, {
        occlude: false,
        noCam: false,
        surface: 'stone',
      });
    }
  }

  // Grounded stone retaining walls along the 3 terrace drop edges (skipping ramps, trench, ravine & sunken courtyard bowl)
  for (const rw of RETAINING_WALLS) {
    for (let i = 0; i < rw.pts.length - 1; i++) {
      const [ax, az] = rw.pts[i];
      const [bx, bz] = rw.pts[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const subs = Math.max(2, Math.ceil(segLen / 3.5));
      for (let k = 0; k < subs; k++) {
        const t0 = k / subs;
        const t1 = (k + 1) / subs;
        const x0 = lerp(ax, bx, t0);
        const z0 = lerp(az, bz, t0);
        const x1 = lerp(ax, bx, t1);
        const z1 = lerp(az, bz, t1);
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        if (
          pointInPoly(mx, mz, RAVINE_POLY) ||
          pointInPoly(mx, mz, BOWL_OUTER_POLY) ||
          pointInPoly(x0, z0, BOWL_OUTER_POLY) ||
          pointInPoly(x1, z1, BOWL_OUTER_POLY)
        ) {
          continue;
        }
        let skip = false;
        for (const rk of RAMP_KEEP_CLEARS) {
          if (distToSegment(mx, mz, rk.ax, rk.az, rk.bx, rk.bz) < rk.hw) {
            skip = true;
            break;
          }
        }
        if (skip) continue;
        const localMinG = Math.min(rw.lowY, gAt(x0, z0), gAt(x1, z1), gAt(mx, mz));
        const botY = localMinG - 3.0;
        const topY = rw.highY + 0.24;
        const wallH = topY - botY;
        const pieceLen = Math.hypot(x1 - x0, z1 - z0) + 0.45;
        const wallYaw = Math.atan2(x1 - x0, z1 - z0);

        const wall = vdToMesh(`RetWall_${rw.id}_${i}_${k}`, boxGeo(2.1, wallH, pieceLen), darkStoneMat, scene);
        wall.position.set(OX + mx, (botY + topY) * 0.5, OZ + mz);
        wall.rotation.y = wallYaw;
        wall.receiveShadows = true;
        wall.parent = group;

        if (
          distToSegment(mx, mz, BRIDGE_START[0], BRIDGE_START[1], BRIDGE_END[0], BRIDGE_END[1]) >=
          BRIDGE_WIDTH * 0.5 + 1.2
        ) {
          K.colBox(OX + mx, botY, OZ + mz, 2.1, topY + 1.2 - botY, pieceLen, wallYaw, {
            occlude: false,
            noCam: true,
            surface: 'stone',
          });
        }

        const cap = vdToMesh(`RetCap_${rw.id}_${i}_${k}`, boxGeo(2.35, 0.26, pieceLen + 0.08), stoneMat, scene);
        cap.position.set(OX + mx, topY + 0.13, OZ + mz);
        cap.rotation.y = wallYaw;
        cap.receiveShadows = true;
        cap.parent = group;
      }
    }
  }

  // Fitted bank-corner collider sealing the steep 6->9 m terrace bank pocket at (32.4, 26.3) between R6 east edge and RW_6_9 k=3
  K.colBox(OX + 33.4, 3.0, OZ + 26.95, 1.6, 7.44, 2.2, Math.atan2(2.8, -0.8), {
    occlude: false,
    noCam: true,
    surface: 'stone',
  });

  // ========================================================================= 5b. Ground Paving, Ravine Quarry Walls & Village Yard Walls

  /** Build a terrain-conforming stone ribbon mesh sampled <= 0.75 m along pts & conformally refined with edge skirts. */
  function buildPavedStrip(
    name: string,
    pts: readonly Vec2Tuple[],
    halfWidth: number,
    mat: any,
    curbMat?: any,
    terrace: number | null = null
  ): void {
    if (pts.length < 2) return;
    // Resample polyline at <= 0.75 m preserving vertices
    const samples: Vec2Tuple[] = [[pts[0][0], pts[0][1]]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const segLen = Math.hypot(bx - ax, bz - az);
      const nSub = Math.max(1, Math.ceil(segLen / 0.75));
      for (let k = 1; k <= nSub; k++) {
        const u = k / nSub;
        samples.push([lerp(ax, bx, u), lerp(az, bz, u)]);
      }
    }
    const nS = samples.length;
    if (nS < 2) return;

    const N_TOP = 7; // 7 lateral columns across width
    const BASE_LIFT = 0.06;
    const MAX_LIFT = 0.12;
    const TERRACE_TOL = 0.35;
    const TERRACE_STEP = 0.05;
    const skirtDrop = 0.14;
    const onTerrace = (x: number, z: number): boolean =>
      terrace === null || Math.abs(gAt(x, z) - terrace) <= TERRACE_TOL;
    // Top-surface vertices: [lx, y, lz, u, v, g] + per-vertex kept-on-terrace flag
    const verts: [number, number, number, number, number, number][] = [];
    const vertOnTerrace: boolean[] = [];
    const gridIdx: number[][] = new Array(nS);
    const leftPts: [number, number, number][] = [];
    const rightPts: [number, number, number][] = [];
    let cumDist = 0;

    for (let i = 0; i < nS; i++) {
      const [px, pz] = samples[i];
      if (i > 0) cumDist += Math.hypot(px - samples[i - 1][0], pz - samples[i - 1][1]);
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(nS - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const tLen = Math.hypot(tx, tz) || 1;
      const rx = -tz / tLen;
      const rz = tx / tLen;
      const vCoord = cumDist / 2.5;

      let leftLimit = halfWidth;
      let rightLimit = halfWidth;
      const centerOnTerrace = terrace !== null && onTerrace(px, pz);
      if (centerOnTerrace) {
        const marchSide = (sign: number): number => {
          let limit = 0;
          for (let stepIdx = 1; ; stepIdx++) {
            const d = Math.min(halfWidth, stepIdx * TERRACE_STEP);
            if (!onTerrace(px + rx * (sign * d), pz + rz * (sign * d))) break;
            limit = d;
            if (d >= halfWidth) break;
          }
          return limit;
        };
        leftLimit = marchSide(-1);
        rightLimit = marchSide(1);
      }

      const row: number[] = new Array(N_TOP);
      for (let c = 0; c < N_TOP; c++) {
        const lat = -leftLimit + ((leftLimit + rightLimit) * c) / (N_TOP - 1);
        const vx = px + rx * lat;
        const vz = pz + rz * lat;
        const g = gAt(vx, vz);
        row[c] = verts.length;
        verts.push([vx, g + BASE_LIFT, vz, c / (N_TOP - 1), vCoord, g]);
        vertOnTerrace.push(centerOnTerrace);
      }
      gridIdx[i] = row;
      const vL = verts[row[0]];
      const vR = verts[row[N_TOP - 1]];
      leftPts.push([vL[0], vL[5], vL[2]]);
      rightPts.push([vR[0], vR[5], vR[2]]);
    }

    let tris: [number, number, number][] = [];
    let leftEdges: [number, number][] = [];
    let rightEdges: [number, number][] = [];

    for (let i = 0; i < nS - 1; i++) {
      const mx = (samples[i][0] + samples[i + 1][0]) * 0.5;
      const mz = (samples[i][1] + samples[i + 1][1]) * 0.5;
      if (pointInPoly(mx, mz, RAVINE_POLY)) continue;
      leftEdges.push([gridIdx[i][0], gridIdx[i + 1][0]]);
      rightEdges.push([gridIdx[i][N_TOP - 1], gridIdx[i + 1][N_TOP - 1]]);
      for (let c = 0; c < N_TOP - 1; c++) {
        const a = gridIdx[i][c];
        const b = gridIdx[i + 1][c];
        const d = gridIdx[i + 1][c + 1];
        const e = gridIdx[i][c + 1];
        // Pick the diagonal that better hugs local terrain convexity
        const m1 = gAt((verts[a][0] + verts[d][0]) * 0.5, (verts[a][2] + verts[d][2]) * 0.5) - (verts[a][1] + verts[d][1]) * 0.5;
        const m2 = gAt((verts[b][0] + verts[e][0]) * 0.5, (verts[b][2] + verts[e][2]) * 0.5) - (verts[b][1] + verts[e][1]) * 0.5;
        if (m1 <= m2) {
          tris.push([a, b, d], [a, d, e]);
        } else {
          tris.push([a, b, e], [b, d, e]);
        }
      }
    }

    const evalTriMaxUnder = (a: number, b: number, c: number): number => {
      const va = verts[a];
      const vb = verts[b];
      const vc = verts[c];
      const allKept = terrace !== null && vertOnTerrace[a] && vertOnTerrace[b] && vertOnTerrace[c];
      let maxUnder = -99;
      for (let i = 0; i <= 4; i++) {
        for (let j = 0; j <= 4 - i; j++) {
          const k = 4 - i - j;
          const u = i * 0.25;
          const v = j * 0.25;
          const w0 = k * 0.25;
          const x = va[0] * u + vb[0] * v + vc[0] * w0;
          const y = va[1] * u + vb[1] * v + vc[1] * w0;
          const z = va[2] * u + vb[2] * v + vc[2] * w0;
          const g = gAt(x, z);
          if (allKept && Math.abs(g - terrace) > TERRACE_TOL) continue;
          const under = g - y;
          if (under > maxUnder) maxUnder = under;
        }
      }
      return maxUnder;
    };

    // Conformal red-green subdivision wherever terrain rises above a triangle (keeps every vertex hugging terrain instead of creating floating shelves)
    for (let iter = 0; iter < 5; iter++) {
      const edgeMid = new Map<string, number>();
      const edgeKey = (u: number, v: number): string => (u < v ? `${u}_${v}` : `${v}_${u}`);
      const getMid = (u: number, v: number): number => {
        const key = edgeKey(u, v);
        let m = edgeMid.get(key);
        if (m !== undefined) return m;
        const vu = verts[u];
        const vv = verts[v];
        const keepOn = vertOnTerrace[u] && vertOnTerrace[v];
        let tMid = 0.5;
        let mx = lerp(vu[0], vv[0], tMid);
        let mz = lerp(vu[2], vv[2], tMid);
        if (terrace !== null && keepOn && !onTerrace(mx, mz)) {
          for (let k = 1; k <= 20; k++) {
            const dt = k * 0.025;
            const t1 = Math.max(0, 0.5 - dt);
            if (onTerrace(lerp(vu[0], vv[0], t1), lerp(vu[2], vv[2], t1))) {
              tMid = t1;
              break;
            }
            const t2 = Math.min(1, 0.5 + dt);
            if (onTerrace(lerp(vu[0], vv[0], t2), lerp(vu[2], vv[2], t2))) {
              tMid = t2;
              break;
            }
          }
          mx = lerp(vu[0], vv[0], tMid);
          mz = lerp(vu[2], vv[2], tMid);
        }
        const g = gAt(mx, mz);
        m = verts.length;
        verts.push([mx, g + BASE_LIFT, mz, lerp(vu[3], vv[3], tMid), lerp(vu[4], vv[4], tMid), g]);
        vertOnTerrace.push(keepOn);
        edgeMid.set(key, m);
        return m;
      };
      let anySplit = false;
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        if (evalTriMaxUnder(a, b, c) > 0.0) {
          getMid(a, b);
          getMid(b, c);
          getMid(c, a);
          anySplit = true;
        }
      }
      if (!anySplit) break;

      const nextTris: [number, number, number][] = [];
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        const mab = edgeMid.get(edgeKey(a, b));
        const mbc = edgeMid.get(edgeKey(b, c));
        const mca = edgeMid.get(edgeKey(c, a));
        const cnt = (mab !== undefined ? 1 : 0) + (mbc !== undefined ? 1 : 0) + (mca !== undefined ? 1 : 0);
        if (cnt === 0) {
          nextTris.push([a, b, c]);
        } else if (cnt === 3) {
          nextTris.push([a, mab!, mca!], [mab!, b, mbc!], [mca!, mbc!, c], [mab!, mbc!, mca!]);
        } else if (cnt === 1) {
          if (mab !== undefined) nextTris.push([a, mab, c], [mab, b, c]);
          else if (mbc !== undefined) nextTris.push([a, b, mbc], [a, mbc, c]);
          else nextTris.push([a, b, mca!], [mca!, b, c]);
        } else {
          if (mab === undefined) nextTris.push([a, b, mbc!], [a, mbc!, mca!], [mca!, mbc!, c]);
          else if (mbc === undefined) nextTris.push([b, c, mca!], [b, mca!, mab], [mab, mca!, a]);
          else nextTris.push([c, a, mab], [c, mab, mbc], [mbc, mab, b]);
        }
      }
      tris = nextTris;

      const refineBoundary = (edges: [number, number][]): [number, number][] => {
        const out: [number, number][] = [];
        for (let ei = 0; ei < edges.length; ei++) {
          const [u, v] = edges[ei];
          const m = edgeMid.get(edgeKey(u, v));
          if (m !== undefined) {
            out.push([u, m], [m, v]);
          } else {
            out.push([u, v]);
          }
        }
        return out;
      };
      leftEdges = refineBoundary(leftEdges);
      rightEdges = refineBoundary(rightEdges);
    }

    // Tiny bounded ridge-clearance lift: strictly capped at gAt + MAX_LIFT (0.12 m)
    for (let pass = 0; pass < 2; pass++) {
      const bump = new Float32Array(verts.length);
      let anyBump = false;
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        const u = evalTriMaxUnder(a, b, c);
        if (u > -0.01) {
          const need = u + 0.015;
          if (need > bump[a]) bump[a] = need;
          if (need > bump[b]) bump[b] = need;
          if (need > bump[c]) bump[c] = need;
          anyBump = true;
        }
      }
      if (!anyBump) break;
      for (let vi = 0; vi < verts.length; vi++) {
        if (bump[vi] > 0) {
          verts[vi][1] = Math.min(verts[vi][5] + MAX_LIFT, verts[vi][1] + bump[vi]);
        }
      }
    }

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    for (let vi = 0; vi < verts.length; vi++) {
      const v = verts[vi];
      pos.push(OX + v[0], v[1], OZ + v[2]);
      uvs.push(v[3], v[4]);
    }
    for (let ti = 0; ti < tris.length; ti++) {
      const [a, b, c] = tris[ti];
      idx.push(a, b, c);
    }

    const pushSkirt = (edges: [number, number][], isRight: boolean): void => {
      const sign = isRight ? 1 : -1;
      const uVal = isRight ? 1 : 0;
      for (let ei = 0; ei < edges.length; ei++) {
        const vu = verts[edges[ei][0]];
        const vv = verts[edges[ei][1]];
        const dx = vv[0] - vu[0];
        const dz = vv[2] - vu[2];
        const len = Math.hypot(dx, dz) || 1;
        // Right outward vector T x Y = (-dz/len, dx/len)
        const ox = (-dz / len) * 0.03 * sign;
        const oz = (dx / len) * 0.03 * sign;
        const uxBot = vu[0] + ox;
        const uzBot = vu[2] + oz;
        const uBotY = Math.min(vu[1] - skirtDrop, gAt(uxBot, uzBot) - 0.05, vu[5] - 0.05);
        const vxBot = vv[0] + ox;
        const vzBot = vv[2] + oz;
        const vBotY = Math.min(vv[1] - skirtDrop, gAt(vxBot, vzBot) - 0.05, vv[5] - 0.05);

        const base = pos.length / 3;
        if (!isRight) {
          // Left skirt: uBot, vBot, vTop, uTop
          pos.push(
            OX + uxBot, uBotY, OZ + uzBot,
            OX + vxBot, vBotY, OZ + vzBot,
            OX + vv[0], vv[1], OZ + vv[2],
            OX + vu[0], vu[1], OZ + vu[2]
          );
          uvs.push(uVal, vu[4], uVal, vv[4], uVal, vv[4], uVal, vu[4]);
        } else {
          // Right skirt: uTop, vTop, vBot, uBot
          pos.push(
            OX + vu[0], vu[1], OZ + vu[2],
            OX + vv[0], vv[1], OZ + vv[2],
            OX + vxBot, vBotY, OZ + vzBot,
            OX + uxBot, uBotY, OZ + uzBot
          );
          uvs.push(uVal, vu[4], uVal, vv[4], uVal, vv[4], uVal, vu[4]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    pushSkirt(leftEdges, false);
    pushSkirt(rightEdges, true);

    if (idx.length > 0) {
      const vd = new VertexData();
      vd.positions = pos;
      vd.uvs = uvs;
      vd.indices = idx;
      computeNormalsVD(vd, false);
      const mesh = vdToMesh(name, vd, mat, scene);
      mesh.receiveShadows = true;
      mesh.isPickable = false;
      mesh.parent = group;
    }

    if (curbMat) {
      for (const [sideTag, edge] of [
        ['L', leftPts],
        ['R', rightPts],
      ] as const) {
        for (let i = 0; i < edge.length - 1; i++) {
          const [ax, ay, az] = edge[i];
          const [bx, by, bz] = edge[i + 1];
          const dx = bx - ax;
          const dy = by - ay;
          const dz = bz - az;
          const horiz = Math.hypot(dx, dz);
          if (horiz < 0.05) continue;
          const len3 = Math.hypot(horiz, dy);
          const curbH = 0.94; // sunk -0.60 m below ground, rises +0.34 m above ground
          const curb = vdToMesh(`${name}_Curb_${sideTag}_${i}`, boxGeo(0.32, curbH, len3 + 0.08), curbMat, scene);
          curb.position.set(OX + (ax + bx) * 0.5, (ay + by) * 0.5 - 0.13, OZ + (az + bz) * 0.5);
          curb.rotation.set(-Math.atan2(dy, horiz), Math.atan2(dx, dz), 0);
          curb.receiveShadows = true;
          curb.isPickable = false;
          curb.parent = group;
        }
      }
    }
  }

  /** Build a terrain-hugging paved polygon with conformal red-green subdivision wherever terrain varies across a triangle. */
  function buildPavedPoly(name: string, poly: readonly Vec2Tuple[], lift: number, mat: any): void {
    const ccw = ensureCCW(poly);
    let tris = triangulateCCW(ccw);
    if (tris.length === 0) return;

    const verts: [number, number, number][] = ccw.map(([x, z]) => [x, gAt(x, z) + lift, z]);

    const evalTriMaxDev = (a: number, b: number, c: number): number => {
      const va = verts[a];
      const vb = verts[b];
      const vc = verts[c];
      let maxDev = 0;
      for (let i = 0; i <= 4; i++) {
        for (let j = 0; j <= 4 - i; j++) {
          const k = 4 - i - j;
          const u = i * 0.25;
          const v = j * 0.25;
          const w0 = k * 0.25;
          const x = va[0] * u + vb[0] * v + vc[0] * w0;
          const y = va[1] * u + vb[1] * v + vc[1] * w0;
          const z = va[2] * u + vb[2] * v + vc[2] * w0;
          const dev = Math.abs(gAt(x, z) + lift - y);
          if (dev > maxDev) maxDev = dev;
        }
      }
      return maxDev;
    };

    for (let iter = 0; iter < 5; iter++) {
      const edgeMid = new Map<string, number>();
      const edgeKey = (u: number, v: number): string => (u < v ? `${u}_${v}` : `${v}_${u}`);
      const getMid = (u: number, v: number): number => {
        const key = edgeKey(u, v);
        let m = edgeMid.get(key);
        if (m !== undefined) return m;
        const vu = verts[u];
        const vv = verts[v];
        const mx = (vu[0] + vv[0]) * 0.5;
        const mz = (vu[2] + vv[2]) * 0.5;
        m = verts.length;
        verts.push([mx, gAt(mx, mz) + lift, mz]);
        edgeMid.set(key, m);
        return m;
      };
      let anySplit = false;
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        if (evalTriMaxDev(a, b, c) > 0.03) {
          getMid(a, b);
          getMid(b, c);
          getMid(c, a);
          anySplit = true;
        }
      }
      if (!anySplit) break;

      const nextTris: [number, number, number][] = [];
      for (let ti = 0; ti < tris.length; ti++) {
        const [a, b, c] = tris[ti];
        const mab = edgeMid.get(edgeKey(a, b));
        const mbc = edgeMid.get(edgeKey(b, c));
        const mca = edgeMid.get(edgeKey(c, a));
        const cnt = (mab !== undefined ? 1 : 0) + (mbc !== undefined ? 1 : 0) + (mca !== undefined ? 1 : 0);
        if (cnt === 0) {
          nextTris.push([a, b, c]);
        } else if (cnt === 3) {
          nextTris.push([a, mab!, mca!], [mab!, b, mbc!], [mca!, mbc!, c], [mab!, mbc!, mca!]);
        } else if (cnt === 1) {
          if (mab !== undefined) nextTris.push([a, mab, c], [mab, b, c]);
          else if (mbc !== undefined) nextTris.push([a, b, mbc], [a, mbc, c]);
          else nextTris.push([a, b, mca!], [mca!, b, c]);
        } else {
          if (mab === undefined) nextTris.push([a, b, mbc!], [a, mbc!, mca!], [mca!, mbc!, c]);
          else if (mbc === undefined) nextTris.push([b, c, mca!], [b, mca!, mab], [mab, mca!, a]);
          else nextTris.push([c, a, mab], [c, mab, mbc], [mbc, mab, b]);
        }
      }
      tris = nextTris;
    }

    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let vi = 0; vi < verts.length; vi++) {
      const v = verts[vi];
      pos.push(OX + v[0], v[1], OZ + v[2]);
      uvs.push(v[0] / 3.0, v[2] / 3.0);
    }
    for (let ti = 0; ti < tris.length; ti++) {
      const [a, b, c] = tris[ti];
      idx.push(a, b, c);
    }
    const vd = new VertexData();
    vd.positions = pos;
    vd.uvs = uvs;
    vd.indices = idx;
    computeNormalsVD(vd, false);
    const mesh = vdToMesh(name, vd, mat, scene);
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    mesh.parent = group;
  }

  // 1. Contour-locked cobblestone / flagstone road network, plazas & Hush Post pull-off pad
  for (const road of ROAD_NETWORK) {
    buildPavedStrip('Street_' + road.id, road.pts, road.width / 2, pavingMatForLayer(cobbleMat, road.id), undefined, road.terrace);
  }
  for (const plaza of ROAD_PLAZAS) {
    buildPavedPoly(plaza.name, plaza.poly, plaza.lift, pavingMatForLayer(cobbleMat, plaza.name));
  }

  // 2. Paved Sunken Beacon Courtyard bowl floor slab + low stone rim parapet wall
  {
    const floorCCW = ensureCCW(BOWL_FLOOR_POLY);
    const floorTris = triangulateCCW(floorCCW);
    const fPos: number[] = [];
    const fNrm: number[] = [];
    const fUv: number[] = [];
    const fIdx: number[] = [];
    const floorY = BOWL_ELEV + 0.05;
    for (let i = 0; i < floorCCW.length; i++) {
      const [fx, fz] = floorCCW[i];
      fPos.push(OX + fx, floorY, OZ + fz);
      fNrm.push(0, 1, 0);
      fUv.push(fx / 3.0, fz / 3.0);
    }
    for (const [ia, ib, ic] of floorTris) {
      // CW from +Y for RH FRONTSIDE (CCW in XZ is [ia, ic, ib] CW from +Y)
      fIdx.push(ia, ic, ib);
    }
    const bowlFloorVD = new VertexData();
    bowlFloorVD.positions = fPos;
    bowlFloorVD.normals = fNrm;
    bowlFloorVD.uvs = fUv;
    bowlFloorVD.indices = fIdx;
    const bowlFloorMesh = vdToMesh('SunkenBowlFloorSlab', bowlFloorVD, pavingMatForLayer(courtyardFlagMat, 'SunkenBowlFloorSlab'), scene);
    bowlFloorMesh.receiveShadows = true;
    bowlFloorMesh.isPickable = false;
    bowlFloorMesh.parent = group;

    // Low stone rim parapet around BOWL_OUTER_POLY (skipping R1, R2, R3, Prism 1 & east access mouths)
    const rimCCW = ensureCCW(BOWL_OUTER_POLY);
    for (let i = 0; i < rimCCW.length; i++) {
      const [ax, az] = rimCCW[i];
      const [bx, bz] = rimCCW[(i + 1) % rimCCW.length];
      const eLen = Math.hypot(bx - ax, bz - az) || 1;
      const tanX = (bx - ax) / eLen;
      const tanZ = (bz - az) / eLen;
      const outNx = tanZ;
      const outNz = -tanX;
      const subs = Math.max(2, Math.ceil(eLen / 2.6));
      for (let k = 0; k < subs; k++) {
        const x0 = lerp(ax, bx, k / subs);
        const z0 = lerp(az, bz, k / subs);
        const x1 = lerp(ax, bx, (k + 1) / subs);
        const z1 = lerp(az, bz, (k + 1) / subs);
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        if (
          distToSegment(mx, mz, -47.0, -12.0, -40.0, -6.0) < 4.5 ||
          distToSegment(mx, mz, -29.0, 3.0, -23.0, 8.0) < 4.4 ||
          distToSegment(mx, mz, -41.0, 5.2, -41.0, 8.0) < 4.0 ||
          Math.hypot(mx - -21.5, mz - -3.0) < 4.6 ||
          Math.hypot(mx - PRISM1_POS[0], mz - PRISM1_POS[1]) < 3.0
        ) {
          continue;
        }
        const rimY = Math.max(gAt(mx, mz), 2.8);
        const pBot = rimY - 1.8;
        const pTop = rimY + 0.45;
        const pLen = Math.hypot(x1 - x0, z1 - z0) + 0.14;
        const pYaw = Math.atan2(x1 - x0, z1 - z0);
        const par = vdToMesh(`BowlRimParapet_${i}_${k}`, boxGeo(0.55, pTop - pBot, pLen), stoneMat, scene);
        par.position.set(OX + mx, (pBot + pTop) * 0.5, OZ + mz);
        par.rotation.y = pYaw;
        par.receiveShadows = true;
        par.parent = group;
        let maxAdjG = gAt(mx, mz);
        const halfP = pLen * 0.5;
        for (const tOff of [-halfP - 1.2, -halfP, 0, halfP, halfP + 1.2]) {
          for (const nOff of [-2.5, -1.25, 0, 1.25, 2.5]) {
            const gy = gAt(mx + tanX * tOff + outNx * nOff, mz + tanZ * tOff + outNz * nOff);
            if (gy > maxAdjG) maxAdjG = gy;
          }
        }
        const pColTop = Math.max(pTop + 1.2, maxAdjG + 1.2);
        K.colBox(OX + mx, pBot, OZ + mz, 0.55, pColTop - pBot, pLen, pYaw, {
          occlude: false,
          noCam: true,
          surface: 'stone',
        });
      }
    }
  }

  // 3. All paved wide ramps (R1, R2, R4, R5) with low stone curbs along both sides
  for (const r of VILLAGE_RAMPS) {
    buildPavedStrip(`RampPaving_${r.id}`, [r.low, r.high], r.width * 0.5, pavingMatForLayer(rampStoneMat, r.id), stoneMat);
  }

  // 4. Stepped cut-stone quarry rock walls lining RAVINE_POLY (replaces stretched vertical grass cliffs)
  {
    const ravCCW = ensureCCW(RAVINE_POLY);
    const [nqX0, nqZ0, nqX1, nqZ1] = BRIDGE_NE_QUAY;
    for (let i = 0; i < ravCCW.length; i++) {
      const [ax, az] = ravCCW[i];
      const [bx, bz] = ravCCW[(i + 1) % ravCCW.length];
      const dx = bx - ax;
      const dz = bz - az;
      const edgeLen = Math.hypot(dx, dz) || 1;
      // Outward normal for CCW polygon in XZ: (+dz/len, -dx/len)
      const outNx = dz / edgeLen;
      const outNz = -dx / edgeLen;
      const subs = Math.max(2, Math.ceil(edgeLen / 3.5));
      for (let k = 0; k < subs; k++) {
        const x0 = lerp(ax, bx, k / subs);
        const z0 = lerp(az, bz, k / subs);
        const x1 = lerp(ax, bx, (k + 1) / subs);
        const z1 = lerp(az, bz, (k + 1) / subs);
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        // Skip only the SW bridge abutment entrance and the NE quay entrance
        if (Math.hypot(mx - BRIDGE_START[0], mz - BRIDGE_START[1]) < 3.6) continue;
        if (mx >= nqX0 && mx <= nqX1 + 0.6 && mz >= nqZ0 - 0.8 && mz <= nqZ1 + 0.8) continue;

        const outX = mx + outNx * 1.4;
        const outZ = mz + outNz * 1.4;
        const rimY = Math.max(gAt(outX, outZ), 3.0);
        const pieceLen = Math.hypot(x1 - x0, z1 - z0) + 0.75;
        const yaw = Math.atan2(x1 - x0, z1 - z0);

        const wallBot = -5.8;
        const wallTop = rimY + 0.25;
        const wx = OX + mx + outNx * 0.25;
        const wz = OZ + mz + outNz * 0.25;

        const cliff = vdToMesh(`RavineCliff_${i}_${k}`, boxGeo(2.2, wallTop - wallBot, pieceLen), darkStoneMat, scene);
        cliff.position.set(wx, (wallBot + wallTop) * 0.5, wz);
        cliff.rotation.y = yaw;
        cliff.receiveShadows = true;
        cliff.parent = group;

        const cliffLx = mx + outNx * 0.25;
        const cliffLz = mz + outNz * 0.25;
        const overlapsBridge =
          distToSegment(cliffLx, cliffLz, BRIDGE_START[0], BRIDGE_START[1], BRIDGE_END[0], BRIDGE_END[1]) <
            BRIDGE_WIDTH * 0.5 + 1.5 ||
          Math.hypot(cliffLx - BRIDGE_START[0], cliffLz - BRIDGE_START[1]) < 4.2 ||
          (cliffLx >= nqX0 - 1.2 && cliffLx <= nqX1 + 1.2 && cliffLz >= nqZ0 - 1.2 && cliffLz <= nqZ1 + 1.2);
        if (!overlapsBridge) {
          let maxAdjG = rimY;
          const tanX = dx / edgeLen;
          const tanZ = dz / edgeLen;
          const halfP = pieceLen * 0.5;
          for (const tOff of [-halfP - 1.2, -halfP, 0, halfP, halfP + 1.2]) {
            for (const nOff of [-1.1, 0, 1.4, 2.4]) {
              const gy = gAt(cliffLx + tanX * tOff + outNx * nOff, cliffLz + tanZ * tOff + outNz * nOff);
              if (gy > maxAdjG) maxAdjG = gy;
            }
          }
          const colTop = Math.max(wallTop + 1.2, maxAdjG + 1.2);
          K.colBox(wx, wallBot, wz, 2.2, colTop - wallBot, pieceLen, yaw, {
            occlude: false,
            noCam: true,
            surface: 'stone',
          });
        }

        const ledgeTop = -0.8;
        const ledge = vdToMesh(`RavineLedge_${i}_${k}`, boxGeo(3.4, ledgeTop - wallBot, pieceLen), darkStoneMat, scene);
        ledge.position.set(OX + mx - outNx * 0.4, (wallBot + ledgeTop) * 0.5, OZ + mz - outNz * 0.4);
        ledge.rotation.y = yaw;
        ledge.receiveShadows = true;
        ledge.parent = group;

        const cap = vdToMesh(`RavineCap_${i}_${k}`, boxGeo(2.45, 0.28, pieceLen + 0.08), stoneMat, scene);
        cap.position.set(wx, rimY + 0.35, wz);
        cap.rotation.y = yaw;
        cap.receiveShadows = true;
        cap.parent = group;
      }
    }
  }

  // 5. Low stone parapet curb along the terrace drop edge south/SE of LP6 [-26, 22]
  {
    const lp6CurbPts: readonly Vec2Tuple[] = [
      [-28.0, 16.5],
      [-23.2, 16.5],
      [-20.4, 20.2],
    ];
    for (let i = 0; i < lp6CurbPts.length - 1; i++) {
      const [ax, az] = lp6CurbPts[i];
      const [bx, bz] = lp6CurbPts[i + 1];
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      const segLen = Math.hypot(bx - ax, bz - az) + 0.2;
      const yaw = Math.atan2(bx - ax, bz - az);
      const baseG = Math.max(gAt(mx, mz), 5.8);
      const botY = baseG - 1.6;
      const topY = baseG + 0.62;
      const curb = vdToMesh(`LP6CliffParapet_${i}`, boxGeo(0.5, topY - botY, segLen), darkStoneMat, scene);
      curb.position.set(OX + mx, (botY + topY) * 0.5, OZ + mz);
      curb.rotation.y = yaw;
      curb.receiveShadows = true;
      curb.parent = group;
      K.colBox(OX + mx, botY, OZ + mz, 0.5, topY + 1.2 - botY, segLen, yaw, {
        occlude: false,
        noCam: true,
        surface: 'stone',
      });

      const cap = vdToMesh(`LP6CliffParapetCap_${i}`, boxGeo(0.64, 0.16, segLen + 0.08), stoneMat, scene);
      cap.position.set(OX + mx, topY + 0.08, OZ + mz);
      cap.rotation.y = yaw;
      cap.receiveShadows = true;
      cap.parent = group;
    }
  }

  // 6. Seven low stone village yard / garden boundary walls flanking east & mid-terrace streets (passages >= 5.5 m clear)
  const YARD_WALLS: readonly { id: string; a: Vec2Tuple; b: Vec2Tuple }[] = [
    { id: 'YW_B07_B13', a: [9.0, -26.4], b: [12.0, -28.0] },
    { id: 'YW_B08_B09', a: [-21.2, -23.5], b: [-27.2, -22.2] },
    { id: 'YW_B19_East', a: [19.0, 2.8], b: [24.2, 2.8] },
    { id: 'YW_B23_East', a: [5.4, 12.2], b: [11.2, 12.2] },
    { id: 'YW_B25_B32', a: [47.0, 9.8], b: [49.2, 8.6] },
    { id: 'YW_B28_B29', a: [27.0, 38.2], b: [35.6, 36.8] },
    { id: 'YW_B28_B31', a: [10.0, 43.2], b: [13.2, 42.6] },
  ];
  for (const yw of YARD_WALLS) {
    const [ax, az] = yw.a;
    const [bx, bz] = yw.b;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const len = Math.hypot(bx - ax, bz - az);
    const yaw = Math.atan2(bx - ax, bz - az);
    const minG = Math.min(gAt(ax, az), gAt(bx, bz), gAt(mx, mz));
    const maxG = Math.max(gAt(ax, az), gAt(bx, bz), gAt(mx, mz));
    const botY = minG - 2.0;
    const topY = maxG + 1.5;
    const h = topY - botY;

    const wall = vdToMesh(`YardWall_${yw.id}`, boxGeo(0.55, h, len), darkStoneMat, scene);
    wall.position.set(OX + mx, (botY + topY) * 0.5, OZ + mz);
    wall.rotation.y = yaw;
    wall.receiveShadows = true;
    wall.parent = group;
    K.addShadowCaster(wall, false);

    const cap = vdToMesh(`YardWallCap_${yw.id}`, boxGeo(0.7, 0.18, len + 0.12), stoneMat, scene);
    cap.position.set(OX + mx, topY + 0.09, OZ + mz);
    cap.rotation.y = yaw;
    cap.receiveShadows = true;
    cap.parent = group;

    K.colBox(OX + mx, botY, OZ + mz, 0.62, h + 0.25, len, yaw, {
      occlude: false,
      noCam: true,
      surface: 'stone',
    });
  }

  // ========================================================================= 6. Memorial, Shrine + 4 Bowls, Great Tree & NW Forest

  // 6a. Hush Post Memorial at (-36, -34) on +0.0, roadside south verge of RD02: darkened unlit post + 4 ash-grey darkened creatures lying on their sides
  const hushWy = gAt(HUSH_POST_POS[0], HUSH_POST_POS[1]);
  const hushGrp = new TransformNode('HushPostMemorial', scene);
  hushGrp.position.set(OX + HUSH_POST_POS[0], hushWy, OZ + HUSH_POST_POS[1]);
  hushGrp.parent = group;

  const hushPost = vdToMesh('HushPostPole', cylVD(0.08, 0.11, 2.5, 8), darkWoodMat, scene);
  hushPost.position.y = 1.2;
  hushPost.receiveShadows = true;
  hushPost.parent = hushGrp;
  K.addShadowCaster(hushPost, false);

  const hushArm = vdToMesh('HushPostArm', boxGeo(0.65, 0.09, 0.09), darkWoodMat, scene);
  hushArm.position.set(0.28, 2.4, 0);
  hushArm.parent = hushGrp;

  const hushDeadLantern = vdToMesh('HushPostDeadLantern', octaVD(0.22), darkStoneMat, scene);
  hushDeadLantern.position.set(0.55, 2.15, 0);
  hushDeadLantern.parent = hushGrp;
  K.colCyl(OX + HUSH_POST_POS[0], OZ + HUSH_POST_POS[1], 0.25, hushWy, hushWy + 2.5, { noCam: true, surface: 'wood' });

  // 4 still, ash-grey darkened creatures lying on their sides around the base on the pull-off pad (static, zero glow, never revived, never interactable)
  const hushCreatureLayouts: readonly { dx: number; dz: number; yaw: number; side: 1 | -1; roll: number }[] = [
    { dx: -1.3, dz: -0.6, yaw: 1.95, side: 1, roll: 1.48 },
    { dx: 1.2, dz: -0.7, yaw: -1.15, side: -1, roll: 1.52 },
    { dx: -0.4, dz: -1.5, yaw: 1.45, side: 1, roll: 1.46 },
    { dx: 0.9, dz: 0.9, yaw: -2.05, side: -1, roll: 1.54 },
  ];
  const hushDarkenedSpots: readonly DarkenedSpot[] = hushCreatureLayouts.map((lay) => ({
    lx: HUSH_POST_POS[0] + lay.dx,
    lz: HUSH_POST_POS[1] + lay.dz,
  }));
  for (let i = 0; i < hushCreatureLayouts.length; i++) {
    const lay = hushCreatureLayouts[i];
    const { dx, dz } = lay;
    const localY = gAt(HUSH_POST_POS[0] + dx, HUSH_POST_POS[1] + dz) - hushWy;

    const fig = new TransformNode(`HushDarkCreature_${i}`, scene);
    fig.position.set(dx, localY, dz);
    fig.rotation.y = lay.yaw;
    fig.parent = hushGrp;

    // Rolled ~84-88 deg onto side about the body's +Z axis so flank and head rest directly on the ground
    const bodyNode = new TransformNode(`HushDarkBodyNode_${i}`, scene);
    bodyNode.position.set(0, 0.25, 0);
    bodyNode.rotation.z = lay.side * lay.roll;
    bodyNode.parent = fig;

    const cBody = vdToMesh(`HushDarkBody_${i}`, sphereVD(0.32, 10), ashCreatureMat, scene);
    cBody.scaling.set(0.9, 0.82, 1.18);
    cBody.receiveShadows = true;
    cBody.parent = bodyNode;

    // Head slumped forward & resting on the ground
    const cHead = vdToMesh(`HushDarkHead_${i}`, sphereVD(0.21, 10), ashCreatureMat, scene);
    cHead.position.set(-lay.side * 0.07, 0.02, 0.42);
    cHead.receiveShadows = true;
    cHead.parent = bodyNode;

    // Flopped ears: lower ear pressed flat to ground, upper ear drooped lifelessly across head
    const earLow = vdToMesh(`HushDarkEarLow_${i}`, coneVD(0.065, 0.23, 6), ashCreatureMat, scene);
    earLow.position.set(-lay.side * 0.14, 0.16, 0.37);
    earLow.rotation.z = lay.side * 0.55;
    earLow.rotation.x = 0.48;
    earLow.receiveShadows = true;
    earLow.parent = bodyNode;

    const earHigh = vdToMesh(`HushDarkEarHigh_${i}`, coneVD(0.065, 0.23, 6), ashCreatureMat, scene);
    earHigh.position.set(lay.side * 0.05, 0.17, 0.39);
    earHigh.rotation.z = -lay.side * 1.18;
    earHigh.rotation.x = 0.38;
    earHigh.receiveShadows = true;
    earHigh.parent = bodyNode;

    // Tucked lifeless paws along the belly side & limp tail tuft
    for (const pz of [0.18, -0.18]) {
      const paw = vdToMesh(`HushDarkPaw_${i}_${pz}`, sphereVD(0.085, 6), ashCreatureMat, scene);
      paw.scaling.set(0.85, 0.72, 1.35);
      paw.position.set(-lay.side * 0.04, -0.22, pz);
      paw.receiveShadows = true;
      paw.parent = bodyNode;
    }
    const cTail = vdToMesh(`HushDarkTail_${i}`, sphereVD(0.105, 8), ashCreatureMat, scene);
    cTail.position.set(-lay.side * 0.05, -0.04, -0.39);
    cTail.receiveShadows = true;
    cTail.parent = bodyNode;
  }

  // 6b. Light Shrine — warm, well-lit open-entry sanctuary building at SHRINE_POS = [-14.0, 36.0]
  const shrineWy = gAt(SHRINE_POS[0], SHRINE_POS[1]);
  const shrineWx = OX + SHRINE_POS[0];
  const shrineWz = OZ + SHRINE_POS[1];
  const shrineGrp = new TransformNode('ShrineTerraceGrp', scene);
  shrineGrp.position.set(shrineWx, shrineWy, shrineWz);
  shrineGrp.parent = group;
  const shrineHalo = makeTerrainGroundHalo(
    'ShrineSanctuaryHalo',
    SHRINE_SAFE_R,
    0xffd268,
    shrineGrp,
    shrineWx,
    shrineWy,
    shrineWz,
    0.44,
    0.18,
    {
      sampleY: (dx, dz) => {
        const insideFloor = Math.abs(dx) <= 7.05 && Math.abs(dz) <= 5.85;
        const gy = gAt(SHRINE_POS[0] + dx, SHRINE_POS[1] + dz);
        return insideFloor ? Math.max(gy + 0.082, shrineWy + 0.088) : gy + 0.082;
      },
      ringLift: 0.006,
      discLift: 0.002,
      zOffset: -6,
      zOffsetUnits: -4,
    }
  );

  // Trim shrine halo ring + disc vertices off the south cliff slope back onto the +9 terrace lip
  for (const haloMesh of [shrineHalo.mesh, ...shrineHalo.mesh.getChildMeshes(true)]) {
    const rawPos = haloMesh.getVerticesData('position');
    const indices = haloMesh.getIndices();
    if (!rawPos || !indices) continue;
    const pos = new Float32Array(rawPos);
    let changed = false;
    for (let vi = 0; vi < pos.length; vi += 3) {
      const dx = pos[vi];
      const oldY = pos[vi + 1];
      const dz = pos[vi + 2];
      const oldGy = gAt(SHRINE_POS[0] + dx, SHRINE_POS[1] + dz);
      if (oldGy > 6.35 && oldGy < shrineWy - 0.35) {
        let f = 1.0;
        let newGy = oldGy;
        for (let step = 1; step <= 99 && newGy < shrineWy - 0.35; step++) {
          f = 1.0 - step * 0.01;
          newGy = gAt(SHRINE_POS[0] + dx * f, SHRINE_POS[1] + dz * f);
        }
        pos[vi] = dx * f;
        pos[vi + 1] = oldY + (newGy - oldGy);
        pos[vi + 2] = dz * f;
        changed = true;
      }
    }
    if (changed) {
      haloMesh.setVerticesData('position', pos, false);
      const normals = new Float32Array(pos.length);
      VertexData.ComputeNormals(pos, indices, normals, { useRightHandedSystem: false });
      haloMesh.setVerticesData('normal', normals, false);
      haloMesh.refreshBoundingInfo({});
    }
  }

  // Shrine entrance signposting from ramp top around SW corner to south doorway
  {
    const shrineBollardPts: readonly Vec2Tuple[] = [
      [-24.3, 31.6],
      [-23.6, 30.0],
      [-22.1, 28.5],
      [-20.1, 28.0],
      [-17.8, 28.1],
      [-15.6, 28.3],
    ];
    const shrineBollardGlowMat = makeEmissiveMat('ShrineBollardGlowMat', 0xffd466);
    for (let bi = 0; bi < shrineBollardPts.length; bi++) {
      const [bx, bz] = shrineBollardPts[bi];
      const gy = gAt(bx, bz);
      const wx = OX + bx;
      const wz = OZ + bz;
      const post = vdToMesh(`ShrineGuideBollard_${bi}`, cylVD(0.16, 0.16, 0.55, 10), darkStoneMat, scene);
      post.position.set(wx, gy + 0.225, wz);
      post.receiveShadows = true;
      post.isPickable = false;
      post.parent = group;

      const topY = gy + 0.5;
      const foot = vdToMesh(`ShrineGuideBollardFoot_${bi}`, cylVD(0.132, 0.156, 0.048, 10), bronzeMat, scene);
      foot.position.set(wx, topY + 0.024, wz);
      foot.receiveShadows = true;
      foot.isPickable = false;
      foot.parent = group;

      const core = vdToMesh(`ShrineGuideBollardCore_${bi}`, octaVD(0.144), shrineBollardGlowMat, scene);
      core.position.set(wx, topY + 0.204, wz);
      core.isPickable = false;
      core.parent = group;

      const cap = vdToMesh(`ShrineGuideBollardCap_${bi}`, coneVD(0.144, 0.108, 8), bronzeMat, scene);
      cap.position.set(wx, topY + 0.372, wz);
      cap.receiveShadows = true;
      cap.isPickable = false;
      cap.parent = group;
    }

    const shrineGuideTrimMat = makeEmissiveMat('ShrineGuideTrimMat', 0xffd27a, 0.75, false);
    shrineGuideTrimMat.zOffset = -2;
    shrineGuideTrimMat.zOffsetUnits = -4;
    buildEmissiveStrip(
      'ShrineGuideTrim',
      [
        [-23.2, 31.9],
        [-22.6, 30.2],
        [-21.4, 29.2],
        [-19.5, 29.0],
        [-16.5, 29.2],
        [-14.0, 29.4],
      ],
      0.11,
      () => 0.075,
      shrineGuideTrimMat
    );

    const ax = -20.9;
    const az = 34.4;
    const bx = -25.6;
    const bz = 34.0;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const minG = Math.min(gAt(ax, az), gAt(mx, mz), gAt(bx, bz));
    const maxG = Math.max(gAt(ax, az), gAt(mx, mz), gAt(bx, bz));
    const botY = minG - 0.3;
    const topY = maxG + 0.95;
    const balBody = vdToMesh('ShrineWestBalustrade', boxGeo(0.45, topY - botY, len), darkStoneMat, scene);
    balBody.position.set(OX + mx, (botY + topY) * 0.5, OZ + mz);
    balBody.rotation.y = yaw;
    balBody.receiveShadows = true;
    balBody.parent = group;
    K.addShadowCaster(balBody, false);

    const balCap = vdToMesh('ShrineWestBalustradeCap', boxGeo(0.58, 0.14, len + 0.08), stoneMat, scene);
    balCap.position.set(OX + mx, topY + 0.07, OZ + mz);
    balCap.rotation.y = yaw;
    balCap.receiveShadows = true;
    balCap.parent = group;

    K.colBox(OX + mx, botY, OZ + mz, 0.45, maxG + 2.2 - botY, len, yaw, {
      occlude: false,
      noCam: true,
      surface: 'stone',
    });
  }

  // Warm sanctuary materials (reusing K.M PBR + emissive glass)
  const shrineWallMat = K.M(0xeadcc2, {
    roughness: 0.84,
    metalness: 0.02,
    emissive: 0x6b4e24,
    emissiveIntensity: 0.2,
  });
  const shrineFloorMat = K.M(0xc8b99e, {
    roughness: 0.82,
    metalness: 0.04,
    emissive: 0x5c4420,
    emissiveIntensity: 0.16,
  });
  const shrineTrimMat = K.M(0x9c8a72, {
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x3b2c16,
    emissiveIntensity: 0.08,
  });
  K.evilTint?.patchLanternPool?.(shrineFloorMat);
  K.evilTint?.patchLanternPool?.(shrineTrimMat);
  const shrineRoofMat = K.M(0x6b4532, { roughness: 0.84, metalness: 0.04 });
  const shrineWindowMat = makeEmissiveMat('ShrineWindowGlowMat', 0xffdb84);
  shrineWindowMat.zOffsetUnits = -2;
  const shrineLanternGlowMat = makeEmissiveMat('ShrineInteriorLanternMat', 0xffe08a);

  // Grounded sub-plinth (sunk -3.0 m below shrineWy so zero corners ever float on terrace slopes) + raised floor slab (14.0 x 11.6 x 0.35 m, top at +0.08 m)
  const shrineSubPlinth = vdToMesh('ShrineSubPlinth', boxGeo(14.3, 3.2, 11.9), darkStoneMat, scene);
  shrineSubPlinth.position.set(0, -1.62, 0);
  shrineSubPlinth.receiveShadows = true;
  shrineSubPlinth.parent = shrineGrp;

  const shrineFloor = vdToMesh('ShrineFloorSlab', boxGeo(14.0, 0.35, 11.6), shrineFloorMat, scene);
  shrineFloor.position.set(0, -0.095, 0);
  shrineFloor.receiveShadows = true;
  shrineFloor.parent = shrineGrp;

  // Gentle low stone threshold step at the open south doorway (no collider — seamless walk-in)
  const shrineThreshold = vdToMesh('ShrineThresholdStep', boxGeo(6.8, 0.24, 1.05), shrineTrimMat, scene);
  shrineThreshold.position.set(0, -0.08, -6.12);
  shrineThreshold.receiveShadows = true;
  shrineThreshold.parent = shrineGrp;

  // Glowing warm mosaic / hearth ring on the interior floor around the central shrine pedestal
  const hearthOuterVD = ringVD(1.65, 2.55, 36);
  rotateXVD(hearthOuterVD, -Math.PI / 2);
  const hearthOuter = vdToMesh('ShrineHearthStoneRing', hearthOuterVD, shrineTrimMat, scene);
  hearthOuter.position.set(0, 0.092, 0);
  hearthOuter.receiveShadows = true;
  hearthOuter.parent = shrineGrp;

  const hearthGlowMat = makeEmissiveMat('ShrineHearthGlowMat', 0xffd26e, 0.86, false);
  hearthGlowMat.zOffset = -2;
  const hearthGlowVD = ringVD(1.92, 2.26, 36);
  rotateXVD(hearthGlowVD, -Math.PI / 2);
  const hearthGlow = vdToMesh('ShrineHearthGlowRing', hearthGlowVD, hearthGlowMat, scene);
  hearthGlow.isPickable = false;
  hearthGlow.position.set(0, 0.098, 0);
  hearthGlow.parent = shrineGrp;

  const hearthInnerVD = ringVD(0.95, 1.16, 28);
  rotateXVD(hearthInnerVD, -Math.PI / 2);
  const hearthInner = vdToMesh('ShrineHearthInnerRing', hearthInnerVD, hearthGlowMat, scene);
  hearthInner.isPickable = false;
  hearthInner.position.set(0, 0.098, 0);
  hearthInner.parent = shrineGrp;

  // Walls: grounded -0.4 m to eave y = 5.0 m (height 5.4 m, center y = 2.3 m), thickness 0.65 m
  const sWallH = 5.4;
  const sWallCy = 2.3;
  const sWallT = 0.65;

  const sWallW = vdToMesh('ShrineWallWest', boxGeo(sWallT, sWallH, 11.2), shrineWallMat, scene);
  sWallW.position.set(-6.55, sWallCy, 0);
  sWallW.receiveShadows = true;
  sWallW.parent = shrineGrp;
  K.addShadowCaster(sWallW, false);

  const sWallE = vdToMesh('ShrineWallEast', boxGeo(sWallT, sWallH, 11.2), shrineWallMat, scene);
  sWallE.position.set(6.55, sWallCy, 0);
  sWallE.receiveShadows = true;
  sWallE.parent = shrineGrp;
  K.addShadowCaster(sWallE, false);

  const sWallN = vdToMesh('ShrineWallNorth', boxGeo(13.6, sWallH, sWallT), shrineWallMat, scene);
  sWallN.position.set(0, sWallCy, 5.35);
  sWallN.receiveShadows = true;
  sWallN.parent = shrineGrp;
  K.addShadowCaster(sWallN, false);

  // Wide open South entrance archway (z = -5.35): left pier x:-6.8..-3.2, right pier x:+3.2..+6.8 -> 6.4 m x 4.6 m open doorway
  const sPierL = vdToMesh('ShrineSouthPierW', boxGeo(3.6, sWallH, sWallT), shrineWallMat, scene);
  sPierL.position.set(-5.0, sWallCy, -5.35);
  sPierL.receiveShadows = true;
  sPierL.parent = shrineGrp;
  K.addShadowCaster(sPierL, false);

  const sPierR = vdToMesh('ShrineSouthPierE', boxGeo(3.6, sWallH, sWallT), shrineWallMat, scene);
  sPierR.position.set(5.0, sWallCy, -5.35);
  sPierR.receiveShadows = true;
  sPierR.parent = shrineGrp;
  K.addShadowCaster(sPierR, false);

  // Clean timber-and-stone lintel beam above the 4.6 m tall open doorway
  const sLintelStone = vdToMesh('ShrineSouthLintelStone', boxGeo(13.8, 0.42, 0.88), shrineTrimMat, scene);
  sLintelStone.position.set(0, 4.81, -5.35);
  sLintelStone.receiveShadows = true;
  sLintelStone.parent = shrineGrp;
  K.addShadowCaster(sLintelStone, false);

  const sLintelTimber = vdToMesh('ShrineSouthLintelTimber', boxGeo(7.5, 0.24, 0.98), woodMat, scene);
  sLintelTimber.position.set(0, 4.72, -5.35);
  sLintelTimber.receiveShadows = true;
  sLintelTimber.parent = shrineGrp;

  // Corner pilasters & doorway jamb pilasters (timber/stone framing)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = vdToMesh(`ShrineCornerPil_${sx}_${sz}`, boxGeo(0.92, 4.92, 0.92), shrineTrimMat, scene);
      pil.position.set(sx * 6.72, 2.54, sz * 5.52);
      pil.receiveShadows = true;
      pil.parent = shrineGrp;
      K.addShadowCaster(pil, false);

      const base = vdToMesh(`ShrineCornerBase_${sx}_${sz}`, boxGeo(1.06, 0.24, 1.06), darkStoneMat, scene);
      base.position.set(sx * 6.72, 0.06, sz * 5.52);
      base.receiveShadows = true;
      base.parent = shrineGrp;

      const cap = vdToMesh(`ShrineCornerCap_${sx}_${sz}`, boxGeo(1.06, 0.26, 1.06), woodMat, scene);
      cap.position.set(sx * 6.72, 4.98, sz * 5.52);
      cap.parent = shrineGrp;
    }
    const jamb = vdToMesh(`ShrineDoorJamb_${sx}`, boxGeo(0.56, 4.92, 0.88), shrineTrimMat, scene);
    jamb.position.set(sx * 3.45, 2.54, -5.35);
    jamb.receiveShadows = true;
    jamb.parent = shrineGrp;
    K.addShadowCaster(jamb, false);
  }

  // Large warm-glowing emissive windows on West, East, and North walls (visible from both outside and inside)
  for (const side of [-1, 1]) {
    for (let wi = 0; wi < 3; wi++) {
      const wz = -3.0 + wi * 3.0;
      const pane = vdToMesh(`ShrineSideWin_${side}_${wi}`, boxGeo(0.84, 2.45, 1.65), shrineWindowMat, scene);
      pane.position.set(side * 6.55, 2.65, wz);
      pane.parent = shrineGrp;

      const sill = vdToMesh(`ShrineSideWinSill_${side}_${wi}`, boxGeo(0.88, 0.16, 1.92), woodMat, scene);
      sill.position.set(side * 6.55, 1.38, wz);
      sill.parent = shrineGrp;

      const head = vdToMesh(`ShrineSideWinHead_${side}_${wi}`, boxGeo(0.88, 0.16, 1.92), woodMat, scene);
      head.position.set(side * 6.55, 3.92, wz);
      head.parent = shrineGrp;

      const mullion = vdToMesh(`ShrineSideWinMul_${side}_${wi}`, boxGeo(0.92, 2.48, 0.12), woodMat, scene);
      mullion.position.set(side * 6.55, 2.65, wz);
      mullion.parent = shrineGrp;
    }
  }
  const northWinSpecs: readonly [number, number, number, number][] = [
    [-3.7, 2.65, 1.7, 2.45],
    [0.0, 2.85, 2.2, 2.85],
    [3.7, 2.65, 1.7, 2.45],
  ];
  for (let wi = 0; wi < northWinSpecs.length; wi++) {
    const [wx, wy, ww, wh] = northWinSpecs[wi];
    const pane = vdToMesh(`ShrineNorthWin_${wi}`, boxGeo(ww, wh, 0.84), shrineWindowMat, scene);
    pane.position.set(wx, wy, 5.35);
    pane.parent = shrineGrp;

    const sill = vdToMesh(`ShrineNorthWinSill_${wi}`, boxGeo(ww + 0.28, 0.16, 0.88), woodMat, scene);
    sill.position.set(wx, wy - wh * 0.5 - 0.06, 5.35);
    sill.parent = shrineGrp;

    const head = vdToMesh(`ShrineNorthWinHead_${wi}`, boxGeo(ww + 0.28, 0.16, 0.88), woodMat, scene);
    head.position.set(wx, wy + wh * 0.5 + 0.06, 5.35);
    head.parent = shrineGrp;

    const mullion = vdToMesh(`ShrineNorthWinMul_${wi}`, boxGeo(0.12, wh + 0.04, 0.92), woodMat, scene);
    mullion.position.set(wx, wy, 5.35);
    mullion.parent = shrineGrp;
  }

  // Vaulted / pitched roof (eaves y = 5.0 m, ridge y = 7.6 m) + North/South pitched gable pediments
  const sRoofH = 2.6;
  const sRoofEaveY = 5.0;
  const sRoofHalfSpan = 7.65;
  const sSlopeAngle = Math.atan2(sRoofH, 6.8);
  const sHalfSlopeLen = Math.hypot(sRoofHalfSpan, sRoofHalfSpan * Math.tan(sSlopeAngle)) + 0.18;
  const sRoofRun = 12.7;

  const sGables = vdToMesh('ShrineGablePediments', makeGableEndsVD(13.6, sRoofH + 0.04, 10.7, true), shrineWallMat, scene);
  sGables.position.set(0, sRoofEaveY, 0);
  sGables.receiveShadows = true;
  sGables.parent = shrineGrp;
  K.addShadowCaster(sGables, false);

  // Glowing rose / oculus window in both South and North gable pediments
  for (const gz of [-5.35, 5.35]) {
    const oculusVD = cylVD(0.82, 0.82, 0.36, 16);
    rotateXVD(oculusVD, Math.PI * 0.5);
    const oculus = vdToMesh(`ShrineGableOculus_${gz}`, oculusVD, shrineWindowMat, scene);
    oculus.position.set(0, 6.08, gz);
    oculus.parent = shrineGrp;

    const oculusRingVD = cylVD(0.95, 0.95, 0.24, 16);
    rotateXVD(oculusRingVD, Math.PI * 0.5);
    const oculusRim = vdToMesh(`ShrineGableOculusRim_${gz}`, oculusRingVD, woodMat, scene);
    oculusRim.position.set(0, 6.08, gz);
    oculusRim.parent = shrineGrp;
  }

  for (const side of [-1, 1]) {
    const slope = vdToMesh(`ShrineRoofSlope_${side}`, boxGeo(sHalfSlopeLen, 0.28, sRoofRun), shrineRoofMat, scene);
    const midX = side * (sRoofHalfSpan * 0.5);
    const midY = sRoofEaveY + sRoofH - (sRoofHalfSpan * 0.5) * Math.tan(sSlopeAngle) + 0.08;
    slope.position.set(midX, midY, 0);
    slope.rotation.z = -side * sSlopeAngle;
    slope.receiveShadows = true;
    slope.parent = shrineGrp;
    K.addShadowCaster(slope, false);
  }
  const sRidgeBeam = vdToMesh('ShrineRoofRidgeBeam', boxGeo(0.32, 0.34, sRoofRun + 0.2), darkWoodMat, scene);
  sRidgeBeam.position.set(0, sRoofEaveY + sRoofH + 0.1, 0);
  sRidgeBeam.parent = shrineGrp;

  // Exposed interior vaulted collar beams & rafters high overhead (never blocking doorway or camera)
  for (const tz of [-2.1, 0.1, 2.3]) {
    const collar = vdToMesh(`ShrineCollarBeam_${tz}`, boxGeo(9.6, 0.22, 0.24), woodMat, scene);
    collar.position.set(0, 5.45, tz);
    collar.parent = shrineGrp;
  }

  // Glowing clerestory lantern cupola along the ridge (y = 7.45..9.75)
  const cupolaGlass = vdToMesh('ShrineCupolaClerestory', boxGeo(2.05, 1.12, 6.2), shrineWindowMat, scene);
  cupolaGlass.position.set(0, 8.15, 0);
  cupolaGlass.parent = shrineGrp;

  for (const cx of [-1.05, 1.05]) {
    for (const cz of [-3.1, -1.05, 1.05, 3.1]) {
      const post = vdToMesh(`ShrineCupolaPost_${cx}_${cz}`, boxGeo(0.2, 1.32, 0.2), darkWoodMat, scene);
      post.position.set(cx, 8.1, cz);
      post.parent = shrineGrp;
    }
  }
  const cupolaCap = vdToMesh('ShrineCupolaRoof', makeHippedRoofVD(2.9, 7.2, 1.05), shrineRoofMat, scene);
  cupolaCap.position.set(0, 8.72, 0);
  cupolaCap.receiveShadows = true;
  cupolaCap.parent = shrineGrp;
  K.addShadowCaster(cupolaCap, false);

  const cupolaCrest = vdToMesh('ShrineCupolaCrest', boxGeo(0.18, 0.24, 4.4), bronzeMat, scene);
  cupolaCrest.position.set(0, 9.8, 0);
  cupolaCrest.parent = shrineGrp;

  // 4 warm emissive hanging interior lanterns / braziers under the vaulted roof beams
  const hangingCoords: readonly [number, number][] = [
    [-3.6, -2.1],
    [3.6, -2.1],
    [-3.6, 2.3],
    [3.6, 2.3],
  ];
  for (let hi = 0; hi < hangingCoords.length; hi++) {
    const [hx, hz] = hangingCoords[hi];
    const rod = vdToMesh(`ShrineHangRod_${hi}`, cylVD(0.035, 0.035, 1.45, 6), bronzeMat, scene);
    rod.position.set(hx, 4.72, hz);
    rod.parent = shrineGrp;

    const cup = vdToMesh(`ShrineHangCup_${hi}`, cylVD(0.32, 0.2, 0.22, 10), bronzeMat, scene);
    cup.position.set(hx, 3.9, hz);
    cup.parent = shrineGrp;

    const glow = vdToMesh(`ShrineHangGlow_${hi}`, octaVD(0.28), shrineLanternGlowMat, scene);
    glow.position.set(hx, 4.18, hz);
    glow.parent = shrineGrp;
  }

  // Well-lit interior PointLights (main warm gold interior light + subtle south entrance fill light)
  const shrinePointLight = new PointLight('ShrineSanctuaryPointLight', new Vector3(shrineWx, shrineWy + 3.8, shrineWz), scene);
  shrinePointLight.diffuse = new Color3(1.0, 0.84, 0.52);
  shrinePointLight.specular = new Color3(1.0, 0.84, 0.52);
  shrinePointLight.intensity = 2.4;
  shrinePointLight.range = 20;

  const shrineEntranceLight = new PointLight('ShrineEntranceFillLight', new Vector3(shrineWx, shrineWy + 3.4, OZ + 30.8), scene);
  shrineEntranceLight.diffuse = new Color3(1.0, 0.84, 0.52);
  shrineEntranceLight.specular = new Color3(1.0, 0.84, 0.52);
  shrineEntranceLight.intensity = 1.1;
  shrineEntranceLight.range = 12;

  const shrineFinishInter: Interactable = {
    pos: new Vector3(shrineWx, -1e4, shrineWz),
    r: 2.4,
    label: () => {
      let rescued = 0;
      for (let i = 0; i < creatures.length; i++) {
        if (creatures[i].state === 'at_shrine') rescued++;
      }
      return `Finish Level (${rescued}/${LIVING_CREATURE_SPECS.length} saved)`;
    },
    use: () => {
      let rescued = 0;
      let living = 0;
      for (let i = 0; i < creatures.length; i++) {
        if (creatures[i].state === 'at_shrine') rescued++;
        if (creatures[i].state !== 'darkened') living++;
      }
      if (rescued >= 1 && rescued < living && K.finishLevel) {
        K.finishLevel();
      }
    },
  };
  w.inter.push(shrineFinishInter);

  // Sanctuary colliders: ONLY solid West, East, North walls & two South flanking piers (NEVER doorway or interior floor)
  const shrineColY0 = shrineWy - 0.4;
  K.colBox(shrineWx - 6.55, shrineColY0, shrineWz, sWallT, sWallH, 11.2, 0, {
    occlude: false,
    noCam: false,
    surface: 'stone',
  });
  K.colBox(shrineWx + 6.55, shrineColY0, shrineWz, sWallT, sWallH, 11.2, 0, {
    occlude: false,
    noCam: false,
    surface: 'stone',
  });
  K.colBox(shrineWx, shrineColY0, shrineWz + 5.35, 13.6, sWallH, sWallT, 0, {
    occlude: false,
    noCam: false,
    surface: 'stone',
  });
  const sPierColD = 0.86; // matches ShrineDoorJamb depth (0.86 > wall 0.65) without narrowing the 6.4 m opening
  K.colBox(shrineWx - 5.0, shrineColY0, shrineWz - 5.35, 3.6, sWallH, sPierColD, 0, {
    occlude: false,
    noCam: false,
    surface: 'stone',
  });
  K.colBox(shrineWx + 5.0, shrineColY0, shrineWz - 5.35, 3.6, sWallH, sPierColD, 0, {
    occlude: false,
    noCam: false,
    surface: 'stone',
  });

  // 4 Food Bowls placed cleanly inside the well-lit sanctuary floor
  const berryMat = makeEmissiveMat('FoodBowlBerriesMat', 0xffc84e);
  for (let i = 0; i < FOOD_BOWLS.length; i++) {
    const [bx, bz] = FOOD_BOWLS[i];
    const by = Math.max(gAt(bx, bz), shrineWy + 0.08);
    const bGrp = new TransformNode(`FoodBowl_${i}`, scene);
    bGrp.position.set(OX + bx, by, OZ + bz);
    bGrp.parent = group;

    const rim = vdToMesh(`FoodBowlRim_${i}`, cylVD(0.46, 0.34, 0.24, 12), bowlWoodMat, scene);
    rim.position.y = 0.1;
    rim.receiveShadows = true;
    rim.parent = bGrp;
    K.addShadowCaster(rim, false);
    K.colCyl(OX + bx, OZ + bz, 0.46, by - 0.1, by + 0.32, { noCam: true, surface: 'wood' });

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

  // 6c. Monumental Great Tree at (-36, 41) on +9.0: ~65 m tall, ~59 m wide canopy towering over the village
  const gtWy = gAt(GREAT_TREE_POS[0], GREAT_TREE_POS[1]);
  const gtWx = OX + GREAT_TREE_POS[0];
  const gtWz = OZ + GREAT_TREE_POS[1];
  const gtGrp = new TransformNode('GreatTreeLandmark', scene);
  gtGrp.position.set(gtWx, gtWy, gtWz);
  gtGrp.parent = group;

  // Massive ancient trunk: base radius ~7.2 m tapering to ~4.8 m at y = 44 m (sunk -1.8 m into ground)
  const gtTrunk = vdToMesh('GreatTreeTrunk', cylVD(4.8, 7.2, 45.8, 18), barkMat, scene);
  gtTrunk.position.y = 21.1;
  gtTrunk.receiveShadows = true;
  gtTrunk.alwaysSelectAsActiveMesh = true;
  gtTrunk.parent = gtGrp;
  K.addShadowCaster(gtTrunk, false);

  // 10 sweeping grounded buttress roots reaching 7.5–10.5 m radially into the ground
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.14;
    const r0 = 4.4;
    const y0 = 10.6 + (i % 2) * 1.4;
    const r1 = 7.9 + (i % 3) * 1.15; // 7.9, 9.05, 10.2 m radial reach
    const y1 = -1.9;
    const dr = r1 - r0;
    const dy = y0 - y1;
    const rootLen = Math.hypot(dr, dy);
    const tilt = Math.atan2(dr, dy);
    const buttress = vdToMesh(`GreatTreeRoot_${i}`, cylVD(1.1, 2.35, rootLen, 8), barkMat, scene);
    const rMid = (r0 + r1) * 0.5;
    buttress.position.set(Math.sin(a) * rMid, (y0 + y1) * 0.5, Math.cos(a) * rMid);
    buttress.rotation.y = a;
    buttress.rotation.x = -tilt;
    buttress.receiveShadows = true;
    buttress.alwaysSelectAsActiveMesh = true;
    buttress.parent = gtGrp;
    K.addShadowCaster(buttress, false);
    if (rMid > 6.8) {
      const rCol = rMid + 0.45;
      K.colCyl(gtWx + Math.sin(a) * rCol, gtWz + Math.cos(a) * rCol, 1.65, gtWy - 1.0, gtWy + 5.0, {
        noCam: true,
        surface: 'wood',
      });
    }
  }

  // 6 massive angled primary boughs radiating outward at y = 30..44 m
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const r0 = 3.2;
    const y0 = 30.8 + (i % 3) * 2.8;
    const r1 = 16.0 + (i % 2) * 2.4;
    const y1 = 41.2 + (i % 3) * 1.4;
    const dr = r1 - r0;
    const dy = y1 - y0;
    const boughLen = Math.hypot(dr, dy);
    const tilt = Math.atan2(dr, dy);
    const bough = vdToMesh(`GreatTreeBough_${i}`, cylVD(1.25, 2.5, boughLen, 10), barkMat, scene);
    bough.position.set(Math.sin(a) * ((r0 + r1) * 0.5), (y0 + y1) * 0.5, Math.cos(a) * ((r0 + r1) * 0.5));
    bough.rotation.y = a;
    bough.rotation.x = tilt;
    bough.receiveShadows = true;
    bough.alwaysSelectAsActiveMesh = true;
    bough.parent = gtGrp;
    K.addShadowCaster(bough, false);
  }

  // Monumental multi-tiered canopy: ~65 m tall, ~59 m wide (radius ~29.5 m)
  const gtCanopySpecs: readonly [number, number, number, number, number, number, 'deep' | 'mid' | 'sun'][] = [
    // Deep forest green lower/outer tiers (wide silhouette)
    [-17.5, 42.0, -3.0, 12.5, 7.2, 12.0, 'deep'],
    [17.5, 42.5, -2.5, 12.5, 7.2, 12.0, 'deep'],
    [-11.5, 41.5, 14.0, 12.0, 7.0, 11.8, 'deep'],
    [12.0, 41.8, 13.5, 12.0, 7.0, 11.8, 'deep'],
    [-11.0, 41.2, -14.0, 11.8, 6.8, 11.5, 'deep'],
    [11.5, 41.6, -13.5, 11.8, 6.8, 11.5, 'deep'],
    // Rich emerald mid-canopy core & lobes
    [0, 43.8, 0, 21.0, 8.8, 20.5, 'mid'],
    [-11.0, 49.5, -4.5, 12.0, 7.2, 11.5, 'mid'],
    [11.5, 50.0, -3.5, 12.0, 7.2, 11.5, 'mid'],
    [-3.0, 50.5, 10.5, 12.5, 7.4, 12.0, 'mid'],
    [2.0, 49.2, -10.5, 12.2, 7.0, 11.8, 'mid'],
    // Warm sunlit golden-green upper crown tiers (apex at +65.0 m)
    [0, 54.5, 0, 16.5, 7.8, 16.0, 'sun'],
    [-6.5, 56.5, 3.5, 10.5, 6.2, 10.0, 'sun'],
    [6.5, 56.0, -3.0, 10.2, 6.0, 9.8, 'sun'],
    [0, 59.5, -0.5, 10.5, 5.5, 10.0, 'sun'],
  ];
  for (let i = 0; i < gtCanopySpecs.length; i++) {
    const [cx, cy, cz, sx, sy, sz, tier] = gtCanopySpecs[i];
    const cMat = tier === 'sun' ? sunCrownMat : tier === 'deep' ? pineLeafMat : crownLeafMat;
    const crown = vdToMesh(`GreatTreeCrown_${i}`, sphereVD(1.0, 12), cMat, scene);
    crown.scaling.set(sx, sy, sz);
    crown.position.set(cx, cy, cz);
    crown.receiveShadows = true;
    crown.alwaysSelectAsActiveMesh = true;
    crown.parent = gtGrp;
    K.addShadowCaster(crown, false);
  }
  // Trunk east edge is x = -29.2, leaving 8.4 m clear gap to Light Shrine west wall at x = -20.8
  K.colCyl(gtWx, gtWz, 6.8, gtWy - 1.0, gtWy + 22.0, { noCam: true, surface: 'wood' });

  // 6d. Large, deep, dense multi-layered forest + grounded forest-floor skirt (ThinInstances)
  const forestFloorMat = K.M(0x283622, { roughness: 0.96, metalness: 0.01 });

  // North forest floor slab: x:[-158..+78], z:[46..+145], top at +8.85 m (tucked under +9 village terrace)
  const northForestSlab = vdToMesh('ForestFloorNorth', boxGeo(236, 3.0, 99), forestFloorMat, scene);
  northForestSlab.position.set(OX - 40, 8.85 - 1.5, OZ + 95.5);
  northForestSlab.receiveShadows = true;
  northForestSlab.alwaysSelectAsActiveMesh = true;
  northForestSlab.parent = group;

  // Elevation function for the West forest floor apron (matches village west edge smoothly with zero pokes)
  const westSkirtY = (fx: number, fz: number): number => {
    const outerY =
      fz >= 6
        ? 8.85
        : fz >= 2
          ? lerp(clamp(gAt(-62, 2), 0, 8.85) - 0.15, 8.85, (fz - 2) / 4)
          : clamp(gAt(-62, fz), 0, 8.85) - 0.15;
    if (fx <= -67) return outerY;
    const edgeG = gAt(clamp(fx, -66, -58), clamp(fz, -54, 58)) - 0.18;
    const blend = clamp((fx - -67) / 4.5, 0, 1);
    return Math.min(outerY, lerp(outerY, edgeG, blend));
  };

  // West forest floor sloped apron: x:[-158..-58], z:[-45..+47] (meets North slab cleanly at z=46..47)
  const westCols = 14;
  const westRows = 28;
  const wfPos: number[] = [];
  const wfIdx: number[] = [];
  const wfX0 = -158;
  const wfX1 = -58;
  const wfZ0 = -45;
  const wfZ1 = 47;
  for (let rz = 0; rz <= westRows; rz++) {
    const fz = lerp(wfZ0, wfZ1, rz / westRows);
    for (let cx = 0; cx <= westCols; cx++) {
      // Concentrate column vertices near the village west border (-72..-58) for crisp edge tuck
      const u = cx / westCols;
      const fx = u < 0.5 ? lerp(wfX0, -72, u * 2) : lerp(-72, wfX1, (u - 0.5) * 2);
      const fy = fz > 45.5 ? Math.min(westSkirtY(fx, fz), 8.82) : westSkirtY(fx, fz);
      wfPos.push(OX + fx, fy, OZ + fz);
    }
  }
  const stride = westCols + 1;
  for (let rz = 0; rz < westRows; rz++) {
    for (let cx = 0; cx < westCols; cx++) {
      const v00 = rz * stride + cx;
      const v10 = v00 + 1;
      const v01 = v00 + stride;
      const v11 = v01 + 1;
      // CW when viewed from +Y (Babylon RH FRONTSIDE)
      wfIdx.push(v00, v10, v11, v00, v11, v01);
    }
  }
  const westFloorVD = new VertexData();
  westFloorVD.positions = wfPos;
  westFloorVD.indices = wfIdx;
  computeNormalsVD(westFloorVD, false);
  const westForestFloor = vdToMesh('ForestFloorWest', westFloorVD, forestFloorMat, scene);
  westForestFloor.receiveShadows = true;
  westForestFloor.alwaysSelectAsActiveMesh = true;
  westForestFloor.parent = group;

  // Deterministic dense multi-layered forest (~440 trees: tall pines + broadleaf crowns)
  interface ForestInst {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    yaw: number;
  }
  const pineTrunks: ForestInst[] = [];
  const pineLow: ForestInst[] = [];
  const pineTop: ForestInst[] = [];
  const broadTrunks: ForestInst[] = [];
  const broadLow: ForestInst[] = [];
  const broadTop: ForestInst[] = [];
  const walkablePoly = (w.def?.bounds?.walkable as Vec2Tuple[] | undefined) || null;
  const forestTrunkCols: { x: number; z: number; r: number; y0: number; y1: number }[] = [];

  for (let fz = -38; fz <= 135; fz += 7.6) {
    for (let fx = -145; fx <= 72; fx += 7.6) {
      if (fx > -52 && fz < 41) continue;
      const h1 = Math.sin(fx * 12.7 + fz * 31.1) * 43758.5453;
      const h2 = Math.sin(fx * 27.3 + fz * 19.7) * 24634.1234;
      const h3 = Math.sin(fx * 41.9 + fz * 11.3) * 19283.7654;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      const r3 = h3 - Math.floor(h3);
      const jx = fx + (r1 - 0.5) * 5.2;
      const jz = fz + (r2 - 0.5) * 5.2;
      const inNorth = jx >= -145 && jx <= 72 && jz >= 41 && jz <= 135;
      const inWest = jx >= -145 && jx <= -52 && jz >= -38 && jz <= 135;
      if (!inNorth && !inWest) continue;
      if (jx > -58 && jz < 43) continue;
      if (Math.hypot(jx - GREAT_TREE_POS[0], jz - GREAT_TREE_POS[1]) < 14.5) continue;
      if (Math.hypot(jx - SHRINE_POS[0], jz - SHRINE_POS[1]) < 13.5) continue;
      if (isInsideBuilding(jx, jz, 3.5)) continue;

      const dxOut = Math.max(0, -58 - jx);
      const dzOut = Math.max(0, jz - 43);
      const depth = Math.hypot(dxOut, dzOut);
      const tDepth = clamp(depth / 30, 0, 1);
      const sc = lerp(1.05 + r3 * 0.5, 1.7 + r3 * 1.2, tDepth);

      const inVillageTer = jx >= -64 && jx <= 64 && jz >= -52 && jz <= 56;
      const fy = inVillageTer ? gAt(jx, jz) : jz >= 46 ? 8.85 : westSkirtY(jx, jz);
      const yaw = r1 * Math.PI * 2;
      const isBroadleaf = ((Math.round(fx) * 7 + Math.round(fz) * 13) & 3) === 0;

      if (walkablePoly && (pointInPoly(jx, jz, walkablePoly) || distToPolyEdge(jx, jz, walkablePoly) <= 1.5)) {
        forestTrunkCols.push({ x: OX + jx, z: OZ + jz, r: 0.45 * sc, y0: fy - 0.5, y1: fy + 4 });
      }

      if (isBroadleaf) {
        // Broadleaf tree: trunk base at fy - 0.65 (cyl h = 5.4 -> center at fy - 0.65 + 2.7 * sc)
        const wSc = sc * (0.95 + r2 * 0.25);
        broadTrunks.push({ x: OX + jx, y: fy - 0.65 + 2.7 * sc, z: OZ + jz, sx: sc, sy: sc, sz: sc, yaw });
        broadLow.push({ x: OX + jx, y: fy + 6.4 * sc, z: OZ + jz, sx: wSc * 2.5, sy: sc * 2.1, sz: wSc * 2.5, yaw });
        broadTop.push({
          x: OX + jx + Math.sin(yaw) * 0.6 * sc,
          y: fy + 8.9 * sc,
          z: OZ + jz + Math.cos(yaw) * 0.6 * sc,
          sx: wSc * 1.85,
          sy: sc * 1.65,
          sz: wSc * 1.85,
          yaw,
        });
      } else {
        // Tall conifer pine: trunk base sunk -0.65 m below ground, 2-tier cones reaching ~11.6 * sc (20–34 m deep)
        pineTrunks.push({ x: OX + jx, y: fy - 0.65 + 2.5 * sc, z: OZ + jz, sx: sc, sy: sc, sz: sc, yaw });
        pineLow.push({ x: OX + jx, y: fy + 5.8 * sc, z: OZ + jz, sx: sc, sy: sc, sz: sc, yaw });
        pineTop.push({ x: OX + jx, y: fy + 9.0 * sc, z: OZ + jz, sx: sc, sy: sc, sz: sc, yaw });
      }
    }
  }

  if (pineTrunks.length > 0) {
    const fPineTrunk = vdToMesh('ForestPineTrunks', cylVD(0.28, 0.44, 5.0, 8), barkMat, scene);
    fPineTrunk.receiveShadows = true;
    fPineTrunk.alwaysSelectAsActiveMesh = true;
    fPineTrunk.parent = group;
    K.addShadowCaster(fPineTrunk, false);

    const fPineLow = vdToMesh('ForestPineCanopyLow', coneVD(2.35, 5.8, 8), pineLeafMat, scene);
    fPineLow.receiveShadows = true;
    fPineLow.alwaysSelectAsActiveMesh = true;
    fPineLow.parent = group;
    K.addShadowCaster(fPineLow, false);

    const fPineTop = vdToMesh('ForestPineCanopyTop', coneVD(1.65, 4.9, 8), crownLeafMat, scene);
    fPineTop.receiveShadows = true;
    fPineTop.alwaysSelectAsActiveMesh = true;
    fPineTop.parent = group;
    K.addShadowCaster(fPineTop, false);

    applyThinInstances(fPineTrunk, pineTrunks);
    applyThinInstances(fPineLow, pineLow);
    applyThinInstances(fPineTop, pineTop);
  }

  if (broadTrunks.length > 0) {
    const fBroadTrunk = vdToMesh('ForestBroadTrunks', cylVD(0.32, 0.5, 5.4, 8), barkMat, scene);
    fBroadTrunk.receiveShadows = true;
    fBroadTrunk.alwaysSelectAsActiveMesh = true;
    fBroadTrunk.parent = group;
    K.addShadowCaster(fBroadTrunk, false);

    const fBroadLow = vdToMesh('ForestBroadCanopyLow', sphereVD(1.0, 8), crownLeafMat, scene);
    fBroadLow.receiveShadows = true;
    fBroadLow.alwaysSelectAsActiveMesh = true;
    fBroadLow.parent = group;
    K.addShadowCaster(fBroadLow, false);

    const fBroadTop = vdToMesh('ForestBroadCanopyTop', sphereVD(1.0, 8), sunCrownMat, scene);
    fBroadTop.receiveShadows = true;
    fBroadTop.alwaysSelectAsActiveMesh = true;
    fBroadTop.parent = group;
    K.addShadowCaster(fBroadTop, false);

    applyThinInstances(fBroadTrunk, broadTrunks);
    applyThinInstances(fBroadLow, broadLow);
    applyThinInstances(fBroadTop, broadTop);
  }

  for (const tc of forestTrunkCols) {
    K.colCyl(tc.x, tc.z, tc.r, tc.y0, tc.y1, { noCam: true, surface: 'wood' });
  }

  // ========================================================================= 7. Carryable Lantern (Lantern Court)

  const hookWx = OX + LANTERN_HOOK_POS[0];
  const hookWz = OZ + LANTERN_HOOK_POS[1];
  const hookWy = gAt(LANTERN_HOOK_POS[0], LANTERN_HOOK_POS[1]);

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

  const lanLamp = makeLampEntry('Carryable Lantern', hookWx, hookWy, hookWz, LANTERN_POOL_R);

  type LanternHost = 'hook' | 'carried' | 'ground' | 'brazier' | 'cart' | 'ravine_socket';

  const lantern = {
    host: 'hook' as LanternHost,
    wx: hookWx,
    wy: hookWy,
    wz: hookWz,
    meshY: hookWy + 1.02,
  };

  function syncLanternHalo(_force = false): void {
    // World-XZ radial lantern pool rendered in terrain/paved/stone fragment shaders (no mesh shards, disabled on near-vertical faces)
    K.evilTint?.setLanternPool?.(lantern.wx, lantern.wy, lantern.wz, LANTERN_POOL_R, 0xffcc60, 0.38, 0.18);
  }
  syncLanternHalo(true);

  function placeLanternAt(host: LanternHost, wx: number, wy: number, wz: number, meshY: number): void {
    lantern.host = host;
    lantern.wx = wx;
    lantern.wy = wy;
    lantern.wz = wz;
    lantern.meshY = meshY;
    lanGrp.position.set(wx, meshY, wz);
    syncLanternHalo(true);
    lanLamp.pos.set(wx, wy, wz);
    lanLamp.group.position.set(wx, wy, wz);
    if (host === 'hook' || host === 'ground') {
      lanInter.pos.set(wx, wy + 0.75, wz);
    } else if (host !== 'carried') {
      // Socket / cart owns dock/undock interaction so [E] never collides
      lanInter.pos.set(wx, -1e4, wz);
    }
    lampsDirty = true;
  }

  function pickUpLantern(): void {
    lantern.host = 'carried';
    if (K.sfx) K.sfx('switch');
    lampsDirty = true;
  }

  // Forward declarations for socket sync hooks
  let syncAllPuzzles = (): void => {};

  function toggleLantern(): void {
    if (lantern.host !== 'carried') {
      pickUpLantern();
      syncAllPuzzles();
      return;
    }
    // Carrying -> check auto-snap within 1.5 m of brazier or ravine socket
    const p = K.P.pos;
    const lx = clamp(p.x - OX, -59.0, 58.0);
    const lz = clamp(p.z - OZ, -46.5, 46.5);
    if (Math.hypot(lx - BRAZIER_POS[0], lz - BRAZIER_POS[1]) <= 1.65) {
      dockLanternInBrazier();
      return;
    }
    if (Math.hypot(lx - RAVINE_SOCKET_POS[0], lz - RAVINE_SOCKET_POS[1]) <= 1.65) {
      dockLanternInRavineSocket();
      return;
    }
    const gy = surfaceYAt(lx, lz);
    placeLanternAt('ground', OX + lx, gy, OZ + lz, gy);
    if (K.sfx) K.sfx('switch');
    syncAllPuzzles();
  }

  const lanInter: Interactable = {
    pos: new Vector3(hookWx, hookWy + 0.9, hookWz),
    r: 2.5,
    label: () => (lantern.host === 'carried' ? 'Set Down Lantern' : 'Pick Up Lantern'),
    use: toggleLantern,
  };
  w.inter.push(lanInter);

  // ========================================================================= 8. Shared Puzzle Builders (Prism & Socket)

  function buildPrismMirror(
    id: string,
    pos: Vec2Tuple,
    aimTarget: Vec2Tuple,
    getLabel: () => string,
    onRotate: () => void
  ): {
    wx: number;
    wy: number;
    wz: number;
    beamY: number;
    yawAngles: readonly [number, number, number];
    gimbal: TransformNode;
    setYaw: (yaw: number) => void;
    inter: Interactable;
  } {
    const wx = OX + pos[0];
    const wz = OZ + pos[1];
    const wy = gAt(pos[0], pos[1]);
    const aimYaw = Math.atan2(aimTarget[0] - pos[0], aimTarget[1] - pos[1]);
    const yawAngles: readonly [number, number, number] = [aimYaw - 0.72, aimYaw, aimYaw + 0.72];

    const mGrp = new TransformNode(`VMirror_${id}`, scene);
    mGrp.position.set(wx, wy, wz);
    mGrp.parent = group;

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
    gimbal.rotation.y = yawAngles[0];
    gimbal.parent = mGrp;

    const frame = vdToMesh(`VMirrorFrame_${id}`, boxGeo(0.96, 0.96, 0.16), bronzeMat, scene);
    frame.parent = gimbal;
    K.addShadowCaster(frame, false);

    const glass = vdToMesh(`VMirrorGlass_${id}`, boxGeo(0.76, 0.76, 0.2), makeEmissiveMat(`VMirrorGlassMat_${id}`, 0xffe082), scene);
    glass.parent = gimbal;

    K.colCyl(wx, wz, 0.62, wy - 0.3, wy + 1.85, { noCam: true, surface: 'stone' });

    const inter: Interactable = {
      pos: new Vector3(wx, wy + 1.0, wz),
      r: 2.6,
      label: getLabel,
      use: onRotate,
    };
    w.inter.push(inter);

    return {
      wx,
      wy,
      wz,
      beamY: wy + 1.44,
      yawAngles,
      gimbal,
      setYaw(yaw: number) {
        gimbal.rotation.y = yaw;
      },
      inter,
    };
  }

  function buildBrassSocket(
    id: string,
    pos: Vec2Tuple,
    getLabel: () => string,
    onUse: () => void
  ): { wx: number; wy: number; wz: number; dishY: number; inter: Interactable } {
    const wx = OX + pos[0];
    const wz = OZ + pos[1];
    const wy = gAt(pos[0], pos[1]);
    const sGrp = new TransformNode(`VSocket_${id}`, scene);
    sGrp.position.set(wx, wy, wz);
    sGrp.parent = group;

    const base = vdToMesh(`VSocketBase_${id}`, cylVD(0.62, 0.76, 0.45, 8), darkStoneMat, scene);
    base.position.y = 0.15;
    base.receiveShadows = true;
    base.parent = sGrp;
    K.addShadowCaster(base, false);

    const bowl = vdToMesh(`VSocketBowl_${id}`, cylVD(0.56, 0.4, 0.46, 10), bronzeMat, scene);
    bowl.position.y = 0.62;
    bowl.receiveShadows = true;
    bowl.parent = sGrp;
    K.addShadowCaster(bowl, false);

    K.colCyl(wx, wz, 0.6, wy - 0.2, wy + 1.1, { noCam: true, surface: 'stone' });

    const inter: Interactable = {
      pos: new Vector3(wx, wy + 0.9, wz),
      r: 2.5,
      label: getLabel,
      use: onUse,
    };
    w.inter.push(inter);

    return { wx, wy, wz, dishY: wy + 0.86, inter };
  }

  // ========================================================================= 9. Beat 1 — Brazier, Prism 1 & Reclamation Beacon

  let prism1Idx = 0;
  let prism1CurYaw = 0;
  let beaconLit = false;

  const brazier = buildBrassSocket(
    'brazier',
    BRAZIER_POS,
    () =>
      lantern.host === 'brazier'
        ? 'Take Lantern from Brazier'
        : lantern.host === 'carried'
          ? 'Park Lantern in Brazier'
          : 'Bring Lantern to Park in Brazier',
    () => {
      if (lantern.host === 'brazier') {
        pickUpLantern();
        syncAllPuzzles();
      } else if (lantern.host === 'carried') {
        dockLanternInBrazier();
      }
    }
  );

  function dockLanternInBrazier(): void {
    placeLanternAt('brazier', brazier.wx, brazier.wy, brazier.wz, brazier.dishY);
    if (K.sfx) K.sfx('switch');
    syncAllPuzzles();
  }

  const prism1 = buildPrismMirror(
    'prism1',
    PRISM1_POS,
    BEACON_POS,
    () => `Rotate Prism 1 (${prism1Idx + 1}/3)`,
    () => {
      prism1Idx = (prism1Idx + 1) % 3;
      if (K.sfx) K.sfx('switch');
      syncAllPuzzles();
    }
  );
  prism1CurYaw = prism1.yawAngles[0];

  const beaconWx = OX + BEACON_POS[0];
  const beaconWz = OZ + BEACON_POS[1];
  const beaconWy = gAt(BEACON_POS[0], BEACON_POS[1]);
  const beaconGrp = new TransformNode('ReclamationBeacon', scene);
  beaconGrp.position.set(beaconWx, beaconWy, beaconWz);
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

  const b1Halo = makeTerrainGroundHalo(
    'BeaconHavenHalo',
    BEACON_SAFE_R,
    0xffca5a,
    beaconGrp,
    beaconWx,
    beaconWy,
    beaconWz,
    0.42
  );
  b1Halo.mesh.setEnabled(false);
  K.colCyl(beaconWx, beaconWz, 0.95, beaconWy, beaconWy + 2.2, { noCam: true, surface: 'stone' });
  const beaconLamp = makeLampEntry('Reclamation Beacon', beaconWx, beaconWy, beaconWz, 0);

  const beamBrazierToP1 = makeBeamLine('BeamBrazierToPrism1');
  const beamP1Out = makeBeamLine('BeamPrism1Out');

  function igniteBeacon(): void {
    if (beaconLit) return;
    beaconLit = true;
    if (w.sw) w.sw[3] = 1;
    b1Flame.setEnabled(true);
    b1Halo.mesh.setEnabled(true);
    beaconLamp.r = BEACON_SAFE_R;
    lampsDirty = true;
    if (K.sfx) K.sfx('open');
    emitSparkBurst(beaconWx, beaconWy + 2.15, beaconWz, 26);
  }

  // ========================================================================= 10. Beat 2 — Shade-Cart & Trench Shadow Shutter

  let cartProgress = 0; // 0 = start (27.5, -11), 1 = top (29, 1); sensor (28, -6) is at ~0.415
  let cartTargetProgress = 0;
  let trenchShutterOpen = false;
  let trenchShutterFrac = 0;

  // Build grounded rail polyline (26,-22) -> (27,-14) -> (28,-6) -> (29,1), gauge 1.8 m
  const railCumLen: number[] = [0];
  for (let i = 0; i < CART_RAIL.length - 1; i++) {
    railCumLen.push(railCumLen[i] + Math.hypot(CART_RAIL[i + 1][0] - CART_RAIL[i][0], CART_RAIL[i + 1][1] - CART_RAIL[i][1]));
  }
  const railTotalLen = railCumLen[railCumLen.length - 1];

  function evalRailAtDist(dist: number): { x: number; y: number; z: number; yaw: number } {
    const d = clamp(dist, 0, railTotalLen);
    let seg = 0;
    while (seg < CART_RAIL.length - 2 && d > railCumLen[seg + 1]) seg++;
    const segLen = railCumLen[seg + 1] - railCumLen[seg] || 1;
    const u = (d - railCumLen[seg]) / segLen;
    const [ax, az] = CART_RAIL[seg];
    const [bx, bz] = CART_RAIL[seg + 1];
    const lx = lerp(ax, bx, u);
    const lz = lerp(az, bz, u);
    return { x: lx, y: gAt(lx, lz), z: lz, yaw: Math.atan2(bx - ax, bz - az) };
  }

  // Distance along rail for start_position (27.5, -11) and sensor (28, -6)
  const cartStartDist = Math.hypot(CART_START_POS[0] - CART_RAIL[0][0], CART_START_POS[1] - CART_RAIL[0][1]);
  const cartTopDist = railTotalLen - 0.6;
  const cartSensorDist = Math.hypot(TRENCH_SENSOR_POS[0] - CART_RAIL[0][0], TRENCH_SENSOR_POS[1] - CART_RAIL[0][1]);
  const cartSensorProgress = clamp((cartSensorDist - cartStartDist) / (cartTopDist - cartStartDist), 0.1, 0.9);

  function cartPoseAt(prog: number) {
    return evalRailAtDist(lerp(cartStartDist, cartTopDist, clamp(prog, 0, 1)));
  }

  // Grounded sleepers & dual rails
  const nSleepers = Math.ceil(railTotalLen / 1.3);
  for (let i = 0; i <= nSleepers; i++) {
    const pt = evalRailAtDist((i / nSleepers) * railTotalLen);
    const tie = vdToMesh(`CartTie_${i}`, boxGeo(CART_GAUGE + 0.5, 0.08, 0.24), woodMat, scene);
    tie.position.set(OX + pt.x, pt.y + 0.03, OZ + pt.z);
    tie.rotation.y = pt.yaw;
    tie.receiveShadows = true;
    tie.parent = group;
  }
  for (let s = 0; s < CART_RAIL.length - 1; s++) {
    const [ax, az] = CART_RAIL[s];
    const [bx, bz] = CART_RAIL[s + 1];
    const ay = gAt(ax, az);
    const by = gAt(bx, bz);
    const dx = bx - ax;
    const dz = bz - az;
    const dy = by - ay;
    const horiz = Math.hypot(dx, dz) || 1;
    const len3 = Math.hypot(horiz, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      const off = side * (CART_GAUGE * 0.5);
      const bar = vdToMesh(`CartRailBar_${s}_${side}`, boxGeo(0.1, 0.1, len3 + 0.06), steelMat, scene);
      bar.position.set(OX + (ax + bx) * 0.5 + rx * off, (ay + by) * 0.5 + 0.1, OZ + (az + bz) * 0.5 + rz * off);
      bar.rotation.set(pitch, yaw, 0);
      bar.receiveShadows = true;
      bar.parent = group;
    }
  }

  // Shade-Cart with brass lantern cradle (build at local origin so rigid parts merge cleanly by material)
  const initCartPose = cartPoseAt(0);
  const cartGrp = new TransformNode('ShadeCartGrp', scene);
  cartGrp.parent = group;

  const cartSteelParts: Mesh[] = [];
  for (const wxOff of [-CART_GAUGE * 0.5, CART_GAUGE * 0.5]) {
    for (const wzOff of [-0.75, 0.75]) {
      const wh = vdToMesh(`CartWheel_${wxOff}_${wzOff}`, cylVD(0.22, 0.22, 0.12, 12), steelMat, scene);
      wh.rotation.z = Math.PI * 0.5;
      wh.position.set(wxOff, 0.24, wzOff);
      wh.parent = cartGrp;
      cartSteelParts.push(wh);
    }
  }
  const cartDeck = vdToMesh('CartDeck', boxGeo(CART_GAUGE + 0.3, 0.24, 2.2), woodMat, scene);
  cartDeck.position.y = 0.46;
  cartDeck.receiveShadows = true;
  cartDeck.parent = cartGrp;
  K.addShadowCaster(cartDeck, false);

  // Ornate wrought-iron & gleaming brass lantern cradle on the front deck (z = +0.55)
  const cartCradleBlock = vdToMesh('CartCradleBlock', boxGeo(0.96, 0.18, 0.78), darkWoodMat, scene);
  cartCradleBlock.position.set(0, 0.64, 0.55);
  cartCradleBlock.receiveShadows = true;
  cartCradleBlock.parent = cartGrp;

  for (const sx of [-0.42, 0.42]) {
    const post = vdToMesh(`CartCradleIronPost_${sx}`, cylVD(0.055, 0.065, 0.95, 8), steelMat, scene);
    post.position.set(sx, 1.15, 0.55);
    post.parent = cartGrp;
    cartSteelParts.push(post);

    const brace = vdToMesh(`CartCradleIronBrace_${sx}`, boxGeo(0.08, 0.34, 0.08), steelMat, scene);
    brace.position.set(sx * 0.72, 1.48, 0.55);
    brace.rotation.z = sx < 0 ? -0.68 : 0.68;
    brace.parent = cartGrp;
    cartSteelParts.push(brace);
  }
  const cartCradleArch = vdToMesh('CartCradleIronArch', boxGeo(0.94, 0.1, 0.1), steelMat, scene);
  cartCradleArch.position.set(0, 1.62, 0.55);
  cartCradleArch.parent = cartGrp;
  cartSteelParts.push(cartCradleArch);

  const cartCradleHook = vdToMesh('CartCradleIronHook', cylVD(0.03, 0.03, 0.24, 6), steelMat, scene);
  cartCradleHook.position.set(0, 1.48, 0.55);
  cartCradleHook.parent = cartGrp;
  cartSteelParts.push(cartCradleHook);

  const cartCradle = vdToMesh('CartLanternCradle', cylVD(0.54, 0.36, 0.32, 12), cradleBrassMat, scene);
  cartCradle.position.set(0, 0.85, 0.55);
  cartCradle.parent = cartGrp;

  const cartCradleRim = vdToMesh('CartLanternCradleRim', cylVD(0.6, 0.54, 0.1, 14), cradleBrassMat, scene);
  cartCradleRim.position.set(0, 1.02, 0.55);
  cartCradleRim.parent = cartGrp;

  const cartPushBar = vdToMesh('CartPushBar', boxGeo(1.5, 0.12, 0.12), darkWoodMat, scene);
  cartPushBar.position.set(0, 1.05, -0.95);
  cartPushBar.parent = cartGrp;

  for (const m of [...cartSteelParts, cartCradle, cartCradleRim, cartCradleBlock, cartPushBar]) {
    m.computeWorldMatrix(true);
  }
  const mergedCartSteel = Mesh.MergeMeshes(cartSteelParts, true, true, undefined, false, false);
  if (mergedCartSteel) {
    mergedCartSteel.name = 'CartSteelMerged';
    mergedCartSteel.parent = cartGrp;
    mergedCartSteel.receiveShadows = true;
    mergedCartSteel.isPickable = false;
    K.addShadowCaster(mergedCartSteel, false);
  }
  const mergedCartBrass = Mesh.MergeMeshes([cartCradle, cartCradleRim], true, true, undefined, false, false);
  if (mergedCartBrass) {
    mergedCartBrass.name = 'CartBrassMerged';
    mergedCartBrass.parent = cartGrp;
    mergedCartBrass.receiveShadows = true;
    mergedCartBrass.isPickable = false;
  }
  const mergedCartWood = Mesh.MergeMeshes([cartCradleBlock, cartPushBar], true, true, undefined, false, false);
  if (mergedCartWood) {
    mergedCartWood.name = 'CartDarkWoodMerged';
    mergedCartWood.parent = cartGrp;
    mergedCartWood.receiveShadows = true;
    mergedCartWood.isPickable = false;
  }

  cartGrp.position.set(OX + initCartPose.x, initCartPose.y, OZ + initCartPose.z);
  cartGrp.rotation.y = initCartPose.yaw;

  const cartCol = K.colBox(OX + initCartPose.x, initCartPose.y, OZ + initCartPose.z, CART_GAUGE + 0.2, 1.15, 2.2, initCartPose.yaw, {
    occlude: false,
    noCam: true,
    surface: 'wood',
  });

  const cartCradleInter: Interactable = {
    pos: new Vector3(OX + initCartPose.x, initCartPose.y + 0.9, OZ + initCartPose.z),
    r: 2.6,
    label: () =>
      lantern.host === 'cart'
        ? 'Take Lantern from Cart Cradle'
        : lantern.host === 'carried'
          ? 'Dock Lantern in Cart Cradle'
          : 'Bring Lantern to Dock in Cart',
    use: () => {
      if (lantern.host === 'cart') {
        pickUpLantern();
      } else {
        const pose = cartPoseAt(cartProgress);
        const cx = OX + pose.x + Math.sin(pose.yaw) * 0.55;
        const cz = OZ + pose.z + Math.cos(pose.yaw) * 0.55;
        placeLanternAt('cart', cx, pose.y, cz, pose.y + 0.88);
        if (K.sfx) K.sfx('switch');
      }
      syncAllPuzzles();
    },
  };
  w.inter.push(cartCradleInter);

  const cartPushInter: Interactable = {
    pos: new Vector3(OX + initCartPose.x, initCartPose.y + 0.9, OZ + initCartPose.z - 1.3),
    r: 2.5,
    label: () => {
      if (K.ctl?.touch) return cartTargetProgress < 0.5 ? 'Push Shade-Cart' : 'Pull Shade-Cart';
      return cartTargetProgress < 0.5 ? 'Push Shade-Cart Up Rail' : 'Pull Shade-Cart Back';
    },
    use: () => {
      cartTargetProgress = cartTargetProgress < 0.5 ? 1 : 0;
      if (K.sfx) K.sfx('switch');
      syncAllPuzzles();
    },
  };
  w.inter.push(cartPushInter);

  // Trench Shadow Shutter (24,-6) -> (32,-6), sensor (28,-6) & Vaulted Stone Shade Tunnel (x:[24..32], z:[-14..-4.5])
  const trSpanW = Math.hypot(TRENCH_SHUTTER_TO[0] - TRENCH_SHUTTER_FROM[0], TRENCH_SHUTTER_TO[1] - TRENCH_SHUTTER_FROM[1]);
  const trCx = (TRENCH_SHUTTER_FROM[0] + TRENCH_SHUTTER_TO[0]) * 0.5;
  const trCz = (TRENCH_SHUTTER_FROM[1] + TRENCH_SHUTTER_TO[1]) * 0.5;
  const trWy = gAt(trCx, trCz);

  // Vaulted stone shade tunnel: heavy masonry flanking walls, 4 thick arched vault ribs & overhanging vault roof slab
  {
    const trWallZ0 = -14.0;
    const trWallZ1 = -4.5;
    const trWallLen = trWallZ1 - trWallZ0;
    const trWallCz = (trWallZ0 + trWallZ1) * 0.5;
    const trFloorMin = Math.min(gAt(28, trWallZ0), gAt(28, -9.2), trWy);
    const trWallBot = trFloorMin - 3.0;
    const trWallTop = trWy + 4.3;
    const trWallH = trWallTop - trWallBot;

    for (const [sideTag, wx] of [
      ['W', 23.6],
      ['E', 32.4],
    ] as const) {
      const fWall = vdToMesh(`TrenchVaultWall_${sideTag}`, boxGeo(1.0, trWallH, trWallLen), darkStoneMat, scene);
      fWall.position.set(OX + wx, (trWallBot + trWallTop) * 0.5, OZ + trWallCz);
      fWall.receiveShadows = true;
      fWall.parent = group;
      K.addShadowCaster(fWall, false);
      K.colBox(OX + wx, trWallBot, OZ + trWallCz, 1.0, trWallH, trWallLen, 0, {
        occlude: false,
        noCam: true,
        surface: 'stone',
      });
    }

    // 4 thick arched stone vault ribs (pilasters + angled haunches + crown keystone beam)
    const ribZs = [-13.0, -10.5, -8.0, -5.8] as const;
    for (let ri = 0; ri < ribZs.length; ri++) {
      const rz = ribZs[ri];
      for (const side of [-1, 1]) {
        const px = 28.0 + side * 3.85;
        const pil = vdToMesh(`TrenchRibPil_${ri}_${side}`, boxGeo(0.75, trWallH, 0.8), stoneMat, scene);
        pil.position.set(OX + px, (trWallBot + trWallTop) * 0.5, OZ + rz);
        pil.receiveShadows = true;
        pil.parent = group;
        K.addShadowCaster(pil, false);

        const haunch = vdToMesh(`TrenchRibHaunch_${ri}_${side}`, boxGeo(2.0, 0.52, 0.78), stoneMat, scene);
        haunch.position.set(OX + 28.0 + side * 3.0, trWy + 3.65, OZ + rz);
        haunch.rotation.z = side * 0.42;
        haunch.receiveShadows = true;
        haunch.parent = group;
        K.addShadowCaster(haunch, false);
      }
      const crown = vdToMesh(`TrenchRibCrown_${ri}`, boxGeo(5.6, 0.52, 0.82), stoneMat, scene);
      crown.position.set(OX + 28.0, trWy + 4.02, OZ + rz);
      crown.receiveShadows = true;
      crown.parent = group;
      K.addShadowCaster(crown, false);

      const keystone = vdToMesh(`TrenchRibKey_${ri}`, boxGeo(0.78, 0.68, 0.94), darkStoneMat, scene);
      keystone.position.set(OX + 28.0, trWy + 4.04, OZ + rz);
      keystone.receiveShadows = true;
      keystone.parent = group;
    }

    // Continuous overhanging stone vault roof slab casting real shade across the trench rails
    const vaultRoof = vdToMesh('TrenchVaultRoof', boxGeo(9.8, 0.55, 8.4), darkStoneMat, scene);
    vaultRoof.position.set(OX + 28.0, trWy + 4.35, OZ - 9.2);
    vaultRoof.receiveShadows = true;
    vaultRoof.parent = group;
    K.addShadowCaster(vaultRoof, false);

    // Register roof as a real BoxOccluder so sunExposure & shade field darken the trench floor
    w.occ.push({
      type: 'box',
      x: OX + 28.0,
      z: OZ - 9.2,
      y0: trWy + 4.05,
      y1: trWy + 4.7,
      hw: 4.9,
      hd: 4.2,
      c: 1,
      s: 0,
      t: 0,
    });

    // Stone parapet trim along all 4 edges on top of the vault roof
    for (const [tag, px, pz, pw, pd] of [
      ['S', 28.0, -13.2, 9.8, 0.45],
      ['N', 28.0, -5.2, 9.8, 0.45],
      ['W', 23.3, -9.2, 0.45, 8.4],
      ['E', 32.7, -9.2, 0.45, 8.4],
    ] as const) {
      const trim = vdToMesh(`TrenchVaultParapet_${tag}`, boxGeo(pw, 0.62, pd), stoneMat, scene);
      trim.position.set(OX + px, trWy + 4.92, OZ + pz);
      trim.receiveShadows = true;
      trim.parent = group;
      K.addShadowCaster(trim, false);
    }
  }

  for (const [tag, px, pz] of [
    ['W', TRENCH_SHUTTER_FROM[0], TRENCH_SHUTTER_FROM[1]],
    ['E', TRENCH_SHUTTER_TO[0], TRENCH_SHUTTER_TO[1]],
  ] as const) {
    const py = gAt(px, pz);
    const pBot = py - 3.0;
    const pTop = trWy + 4.3;
    const pH = pTop - pBot;
    const pier = vdToMesh(`TrenchPier_${tag}`, boxGeo(0.75, pH, 0.75), darkStoneMat, scene);
    pier.position.set(OX + px, (pBot + pTop) * 0.5, OZ + pz);
    pier.receiveShadows = true;
    pier.parent = group;
    K.addShadowCaster(pier, false);
    K.colBox(OX + px, pBot, OZ + pz, 0.78, pH, 0.78, 0, { occlude: false, noCam: true, surface: 'stone' });
  }
  const trSensorMat = makeEmissiveMat('TrenchSensorMat', 0x4b6285);
  const trSensorGem = vdToMesh('TrenchSensorCrystal', octaVD(0.32), trSensorMat, scene);
  trSensorGem.position.set(OX + TRENCH_SENSOR_POS[0], trWy + 3.6, OZ + TRENCH_SENSOR_POS[1]);
  trSensorGem.parent = group;

  const trLintel = vdToMesh('TrenchShutterLintel', boxGeo(trSpanW + 0.8, 0.38, 0.7), stoneMat, scene);
  trLintel.position.set(OX + trCx, trWy + 3.85, OZ + trCz);
  trLintel.receiveShadows = true;
  trLintel.parent = group;

  const trGateMesh = vdToMesh('TrenchShutterBlade', boxGeo(trSpanW, 3.6, 0.5), darkWoodMat, scene);
  trGateMesh.position.set(OX + trCx, trWy + 1.8, OZ + trCz);
  trGateMesh.receiveShadows = true;
  trGateMesh.parent = group;
  K.addShadowCaster(trGateMesh, false);

  const trGateCol = K.colBox(OX + trCx, trWy - 0.3, OZ + trCz, trSpanW, 3.9, 0.6, 0, {
    occlude: false,
    noCam: true,
    surface: 'wood',
  });
  const trGateOcc: BoxOccluder = {
    type: 'box',
    x: OX + trCx,
    z: OZ + trCz,
    y0: trWy,
    y1: trWy + 3.8,
    hw: trSpanW * 0.5,
    hd: 0.45,
    c: 1,
    s: 0,
    t: 0,
  };
  w.occ.push(trGateOcc);

  const trShadeMat = makeEmissiveMat('TrenchShadeSheetMat', 0x1a152e, 0.42, false);
  trShadeMat.zOffset = -2;
  const trShadeVD = planeVD(trSpanW, 3.2, true);
  rotateXVD(trShadeVD, Math.PI / 2);
  const trShadeSheet = vdToMesh('TrenchShadeSheet', trShadeVD, trShadeMat, scene);
  trShadeSheet.isPickable = false;
  trShadeSheet.position.set(OX + trCx, trWy + 0.05, OZ + trCz);
  trShadeSheet.parent = group;

  const TRENCH_LAMP_POS: Vec2Tuple = [27.8, -8.5];
  const TRENCH_LAMP_R = 6.8;
  const trenchLamp = makeLampEntry(
    'Trench Gate',
    OX + TRENCH_LAMP_POS[0],
    gAt(TRENCH_LAMP_POS[0], TRENCH_LAMP_POS[1]),
    OZ + TRENCH_LAMP_POS[1],
    0
  );

  function syncCartAndTrench(): void {
    const pose = cartPoseAt(cartProgress);
    const wx = OX + pose.x;
    const wz = OZ + pose.z;
    cartGrp.position.set(wx, pose.y, wz);
    cartGrp.rotation.y = pose.yaw;
    cartCol.x = wx;
    cartCol.z = wz;
    cartCol.y0 = pose.y;
    cartCol.y1 = pose.y + 1.15;
    cartCol.c = Math.cos(pose.yaw);
    cartCol.s = Math.sin(pose.yaw);

    const cradleWx = wx + Math.sin(pose.yaw) * 0.55;
    const cradleWz = wz + Math.cos(pose.yaw) * 0.55;
    cartCradleInter.pos.set(cradleWx, pose.y + 0.95, cradleWz);
    cartPushInter.pos.set(wx - Math.sin(pose.yaw) * 1.4, pose.y + 0.9, wz - Math.cos(pose.yaw) * 1.4);

    if (lantern.host === 'cart') {
      lantern.wx = cradleWx;
      lantern.wy = pose.y;
      lantern.wz = cradleWz;
      lantern.meshY = pose.y + 0.88;
      lanGrp.position.set(cradleWx, lantern.meshY, cradleWz);
      syncLanternHalo();
      lanLamp.pos.set(cradleWx, pose.y, cradleWz);
      lanLamp.group.position.set(cradleWx, pose.y, cradleWz);
      lampsDirty = true;

      if (!trenchShutterOpen && cartProgress >= cartSensorProgress - 0.24) {
        trenchShutterOpen = true;
        lampsDirty = true;
        if (K.sfx) K.sfx('open');
        emitSparkBurst(OX + TRENCH_SENSOR_POS[0], trWy + 3.2, OZ + TRENCH_SENSOR_POS[1], 22);
      }
    }

    const nextTrenchLampR = trenchShutterOpen ? TRENCH_LAMP_R : 0;
    if (trenchLamp.r !== nextTrenchLampR) {
      trenchLamp.r = nextTrenchLampR;
      lampsDirty = true;
    }

    if (w.sw) w.sw[0] = trenchShutterOpen ? 1 : 0;
    const drop = trenchShutterFrac * 4.2;
    trGateMesh.position.set(OX + trCx, trWy + 1.8 - drop, OZ + trCz);
    trGateMesh.setEnabled(trenchShutterFrac < 0.98);
    trGateCol.y0 = trenchShutterOpen ? -1e4 : trWy - 0.3;
    trGateCol.y1 = trenchShutterOpen ? -1e4 + 1 : trWy + 3.6;
    trGateOcc.y0 = trenchShutterOpen ? -1e4 : trWy;
    trGateOcc.y1 = trenchShutterOpen ? -1e4 + 1 : trWy + 3.8;
    trShadeSheet.setEnabled(!trenchShutterOpen);
    trSensorMat.emissiveColor = trenchShutterOpen ? new Color3(1.5, 1.24, 0.45) : hexToColor3(0x4b6285);
  }
  syncCartAndTrench();

  // ========================================================================= 11. Beat 3 — Ravine Socket, Prism 2 & Light-Solid Bridge

  let prism2Idx = 0;
  let prism2CurYaw = 0;
  let bridgeLocked = false;
  let bridgeSolid = false;

  const ravineSocket = buildBrassSocket(
    'ravine_socket',
    RAVINE_SOCKET_POS,
    () =>
      lantern.host === 'ravine_socket'
        ? 'Take Lantern from Ravine Socket'
        : lantern.host === 'carried'
          ? 'Park Lantern in Ravine Socket'
          : 'Bring Lantern to Park in Ravine Socket',
    () => {
      if (lantern.host === 'ravine_socket') {
        pickUpLantern();
        syncAllPuzzles();
      } else if (lantern.host === 'carried') {
        dockLanternInRavineSocket();
      }
    }
  );

  function dockLanternInRavineSocket(): void {
    placeLanternAt('ravine_socket', ravineSocket.wx, ravineSocket.wy, ravineSocket.wz, ravineSocket.dishY);
    if (K.sfx) K.sfx('switch');
    syncAllPuzzles();
  }

  const prism2 = buildPrismMirror(
    'prism2',
    PRISM2_POS,
    BRIDGE_RECEPTOR_POS,
    () => `Rotate Prism 2 (${prism2Idx + 1}/3)`,
    () => {
      prism2Idx = (prism2Idx + 1) % 3;
      if (K.sfx) K.sfx('switch');
      syncAllPuzzles();
    }
  );
  prism2CurYaw = prism2.yawAngles[0];

  const beamBeaconToP2 = makeBeamLine('BeamBeaconToPrism2');
  const beamP2Out = makeBeamLine('BeamPrism2Out');

  // Diagonal Light-Solid Bridge geometry: (-13, 1) +3.0 -> (-6, 13) +6.0, width 4.5 m
  const brDx = BRIDGE_END[0] - BRIDGE_START[0]; // +7
  const brDz = BRIDGE_END[1] - BRIDGE_START[1]; // +12
  const brSpanLen = Math.hypot(brDx, brDz); // 13.892
  const brUx = brDx / brSpanLen;
  const brUz = brDz / brSpanLen;
  const brYaw = Math.atan2(brDx, brDz);

  // SW stone bank abutment connecting T3 (+3.0) at (-15.5, -0.78) to BRIDGE_START (-13, 1)
  const swAbutLen = 3.2;
  const swAbutCx = BRIDGE_START[0] - brUx * (swAbutLen * 0.5);
  const swAbutCz = BRIDGE_START[1] - brUz * (swAbutLen * 0.5);
  const swAbutMesh = vdToMesh('BridgeAbutSW', boxGeo(BRIDGE_WIDTH + 0.5, 7.2, swAbutLen), stoneMat, scene);
  swAbutMesh.position.set(OX + swAbutCx, BRIDGE_DECK_Y0 - 3.6, OZ + swAbutCz);
  swAbutMesh.rotation.y = brYaw;
  swAbutMesh.receiveShadows = true;
  swAbutMesh.parent = group;
  K.addShadowCaster(swAbutMesh, false);
  K.colBox(OX + swAbutCx, -4.2, OZ + swAbutCz, BRIDGE_WIDTH + 0.5, BRIDGE_DECK_Y0 + 4.2, swAbutLen, brYaw, {
    occlude: false,
    noCam: true,
    surface: 'stone',
  });

  // NE stone bridge-head quay (+6.0) at the bridge end, connecting to +6 West (RD14 at x = -6)
  const [nqX0, nqZ0, nqX1, nqZ1] = BRIDGE_NE_QUAY;
  const nqW = nqX1 - nqX0;
  const nqD = nqZ1 - nqZ0;
  const nqCx = (nqX0 + nqX1) * 0.5;
  const nqCz = (nqZ0 + nqZ1) * 0.5;
  const neQuayMesh = vdToMesh('BridgeNEQuay', boxGeo(nqW, 10.6, nqD), stoneMat, scene);
  neQuayMesh.position.set(OX + nqCx, BRIDGE_DECK_Y1 - 5.3, OZ + nqCz);
  neQuayMesh.receiveShadows = true;
  neQuayMesh.parent = group;
  K.addShadowCaster(neQuayMesh, false);
  K.colBox(OX + nqCx, -4.6, OZ + nqCz, nqW, BRIDGE_DECK_Y1 + 4.6, nqD, 0, {
    occlude: false,
    noCam: true,
    surface: 'stone',
  });

  // Bridge receptor crystal pedestal at (-15.94, 2.71) on the NW outer side of the SW abutment mouth (clear of the deck, clean Prism 2 sightline)
  const recWx = OX + BRIDGE_RECEPTOR_POS[0];
  const recWz = OZ + BRIDGE_RECEPTOR_POS[1];
  const recTopY = BRIDGE_DECK_Y0 + 1.4;
  const recPillarBot = -5.5;
  const recPillarTop = recTopY - 0.32;
  const recPillar = vdToMesh('BridgeReceptorPillar', cylVD(0.34, 0.44, recPillarTop - recPillarBot, 10), darkStoneMat, scene);
  recPillar.position.set(recWx, (recPillarBot + recPillarTop) * 0.5, recWz);
  recPillar.receiveShadows = true;
  recPillar.parent = group;
  K.addShadowCaster(recPillar, false);
  K.colCyl(recWx, recWz, 0.44, recPillarBot, recTopY + 0.4, { noCam: true, surface: 'stone' });

  const recCapital = vdToMesh('BridgeReceptorCapital', cylVD(0.56, 0.34, 0.24, 10), stoneMat, scene);
  recCapital.position.set(recWx, recTopY - 0.36, recWz);
  recCapital.receiveShadows = true;
  recCapital.parent = group;

  const recCradle = vdToMesh('BridgeReceptorCradle', cylVD(0.38, 0.26, 0.2, 10), bronzeMat, scene);
  recCradle.position.set(recWx, recTopY - 0.2, recWz);
  recCradle.parent = group;

  const bridgeCrystalMat = makeEmissiveMat('BridgeCrystalMat', 0x456085);
  const bridgeCrystal = vdToMesh('BridgeCrystal', octaVD(0.38), bridgeCrystalMat, scene);
  bridgeCrystal.position.set(recWx, recTopY, recWz);
  bridgeCrystal.parent = group;

  // Sloped Light-Solid Bridge deck mesh (climbs +3.0 -> +6.0 before entering NE quay, then runs flat at +6.0)
  const brRampStartX = BRIDGE_START[0];
  const brRampStartZ = BRIDGE_START[1];
  const brSlopeLen = 9.0; // deck climbs +3.0 -> +6.0 over 9.0 m, before the deck enters the NE quay footprint (capsule contact at s = 9.43)
  const brFlatEndS = brSpanLen + 1.2; // flat +6.0 deck top runs to 1.2 m past BRIDGE_END
  const brDy = BRIDGE_DECK_Y1 - BRIDGE_DECK_Y0;
  const brLen3 = Math.hypot(brSlopeLen, brDy);
  const brPitch = -Math.atan2(brDy, brSlopeLen);

  const bridgeMat = makeEmissiveMat('LightSolidBridgeMat', 0x7aadcf, 0.13, false);
  bridgeMat.disableDepthWrite = true;
  const bridgeDeck = vdToMesh('LightSolidBridgeDeck', boxGeo(BRIDGE_WIDTH, 0.24, brLen3 + 1.2), bridgeMat, scene);
  bridgeDeck.position.set(
    OX + brRampStartX + brUx * (brSlopeLen * 0.5 - 0.6),
    (BRIDGE_DECK_Y0 + BRIDGE_DECK_Y1) * 0.5 - 0.1,
    OZ + brRampStartZ + brUz * (brSlopeLen * 0.5 - 0.6)
  );
  bridgeDeck.rotation.set(brPitch, brYaw, 0);
  bridgeDeck.parent = group;

  // Thin low glowing side-guide rails along left/right edges of the bridge span
  const bridgeRailMat = makeEmissiveMat('LightSolidBridgeRailMat', 0x9ac8e8, 0.42, false);
  bridgeRailMat.disableDepthWrite = true;
  for (const side of [-1, 1]) {
    const rail = vdToMesh(`LightSolidBridgeRail_${side}`, boxGeo(0.12, 0.14, brLen3 + 1.2), bridgeRailMat, scene);
    rail.position.set(side * (BRIDGE_WIDTH * 0.5 - 0.08), 0.18, 0);
    rail.parent = bridgeDeck;
  }

  const brFlatLen = brFlatEndS - brSlopeLen;
  const brFlatMidS = (brSlopeLen + brFlatEndS) * 0.5;
  const bridgeDeckTop = vdToMesh('LightSolidBridgeDeckTop', boxGeo(BRIDGE_WIDTH, 0.24, brFlatLen), bridgeMat, scene);
  bridgeDeckTop.position.set(
    OX + brRampStartX + brUx * brFlatMidS,
    BRIDGE_DECK_Y1 - 0.12 + 0.03,
    OZ + brRampStartZ + brUz * brFlatMidS
  );
  bridgeDeckTop.rotation.set(0, brYaw, 0);
  bridgeDeckTop.parent = group;
  for (const side of [-1, 1]) {
    const railTop = vdToMesh(`LightSolidBridgeRailTop_${side}`, boxGeo(0.12, 0.14, brFlatLen), bridgeRailMat, scene);
    railTop.position.set(side * (BRIDGE_WIDTH * 0.5 - 0.08), 0.18, 0);
    railTop.parent = bridgeDeckTop;
  }

  // Dynamic sloped RampCollider in K.ramps (disabled at ay = -1e4 when unlit -> ZERO walkable surface!)
  const bridgeRamp: RampCollider = {
    ax: OX + brRampStartX,
    ay: -1e4,
    az: OZ + brRampStartZ,
    bx: OX + brRampStartX + brUx * brSlopeLen,
    by: -1e4 + brDy,
    bz: OZ + brRampStartZ + brUz * brSlopeLen,
    ux: brUx,
    uz: brUz,
    len: brSlopeLen,
    hw: BRIDGE_WIDTH * 0.5,
    dy: brDy,
    surface: 'stone',
  };
  K.ramps.push(bridgeRamp);

  // Flat top-apron collider covering the level +6.0 deck from s = brSlopeLen - 0.6 across the NE quay when solid
  const seamS0 = brSlopeLen - 0.6;
  const seamS1 = brFlatEndS;
  const seamC = (seamS0 + seamS1) * 0.5;
  const bridgeTopSeamCol = K.colBox(
    OX + brRampStartX + brUx * seamC,
    -1e4,
    OZ + brRampStartZ + brUz * seamC,
    BRIDGE_WIDTH + 0.3,
    0.5,
    seamS1 - seamS0,
    brYaw,
    { occlude: false, noCam: true, surface: 'stone' }
  );

  // Dynamic lateral side-rail colliders along both edges of the bridge span (SW & NE mouths stay open)
  const railSpanLen = brFlatEndS + 0.3;
  const railMidS = (-0.3 + brFlatEndS) * 0.5;
  const bridgeSideRailCols: BoxCollider[] = [];
  for (const side of [-1, 1]) {
    const latOff = side * (BRIDGE_WIDTH * 0.5 + 0.18);
    const railCx = OX + brRampStartX + brUx * railMidS + brUz * latOff;
    const railCz = OZ + brRampStartZ + brUz * railMidS - brUx * latOff;
    bridgeSideRailCols.push(
      K.colBox(railCx, -1e4, railCz, 0.36, 0.5, railSpanLen, brYaw, {
        occlude: false,
        noCam: true,
        surface: 'stone',
      })
    );
  }

  function syncBridgeState(playCue: boolean): void {
    if (beaconLit && prism2Idx === 1 && !bridgeLocked) {
      bridgeLocked = true;
      if (playCue) {
        if (K.sfx) K.sfx('open');
        emitSparkBurst(recWx, recTopY, recWz, 24);
      }
    }
    const nextSolid = bridgeLocked || lantern.host === 'ravine_socket';
    const becameSolid = nextSolid && !bridgeSolid;
    bridgeSolid = nextSolid;
    if (w.sw) w.sw[1] = bridgeSolid ? 1 : 0;

    if (bridgeSolid) {
      bridgeRamp.ay = BRIDGE_DECK_Y0;
      bridgeRamp.by = BRIDGE_DECK_Y1;
      bridgeTopSeamCol.y0 = BRIDGE_DECK_Y1 - 0.45;
      bridgeTopSeamCol.y1 = BRIDGE_DECK_Y1 + 0.02;
      for (let i = 0; i < bridgeSideRailCols.length; i++) {
        bridgeSideRailCols[i].y0 = BRIDGE_DECK_Y0 - 0.5;
        bridgeSideRailCols[i].y1 = BRIDGE_DECK_Y1 + 1.8;
      }
      bridgeMat.alpha = 0.94;
      bridgeMat.disableDepthWrite = false;
      bridgeMat.emissiveColor.set(1.48, 1.18, 0.42);
      bridgeRailMat.alpha = 0.96;
      bridgeRailMat.disableDepthWrite = false;
      bridgeRailMat.emissiveColor.set(1.6, 1.32, 0.52);
      bridgeCrystalMat.emissiveColor.set(1.6, 1.32, 0.46);
      if (becameSolid && playCue) {
        if (K.sfx) K.sfx('open');
        emitSparkBurst(recWx, recTopY, recWz, 18);
      }
    } else {
      bridgeRamp.ay = -1e4;
      bridgeRamp.by = -1e4 + brDy;
      bridgeTopSeamCol.y0 = -1e4;
      bridgeTopSeamCol.y1 = -1e4 + 0.5;
      for (let i = 0; i < bridgeSideRailCols.length; i++) {
        bridgeSideRailCols[i].y0 = -1e4;
        bridgeSideRailCols[i].y1 = -1e4 + 0.5;
      }
      bridgeMat.alpha = 0.13;
      bridgeMat.disableDepthWrite = true;
      bridgeMat.emissiveColor.set(0.48, 0.68, 0.86);
      bridgeRailMat.alpha = 0.42;
      bridgeRailMat.disableDepthWrite = true;
      bridgeRailMat.emissiveColor.set(0.62, 0.8, 0.94);
      bridgeCrystalMat.emissiveColor.set(0.28, 0.38, 0.54);
    }
  }

  // ========================================================================= 12. Progression Walls & Beat 4 — Prism 3, Divider Relay, Shrine Gate & South Ledge Shortcut

  let prism3Idx = 0;
  let prism3CurYaw = 0;
  let shrineGateOpen = false;
  let southShortcutOpen = false;
  let beat4ShutterFrac = 0;

  interface Beat4ShutterRuntime {
    id: string;
    col: BoxCollider;
    y0: number;
    y1: number;
    bladeMesh: Mesh;
    baseY: number;
    dropDist: number;
  }
  const beat4Shutters: Beat4ShutterRuntime[] = [];
  const relayBezelCrystalMat = makeEmissiveMat('RelayBezelCrystalMat', 0x4b6285);
  const relayBezelCrystals: Mesh[] = [];

  for (const pw of PROGRESSION_WALLS) {
    const dx = pw.b[0] - pw.a[0];
    const dz = pw.b[1] - pw.a[1];
    const spanLen = Math.hypot(dx, dz);
    const cx = (pw.a[0] + pw.b[0]) * 0.5;
    const cz = (pw.a[1] + pw.b[1]) * 0.5;
    const yaw = Math.atan2(dx, dz);
    let minG = Infinity;
    let maxG = -Infinity;
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const g = gAt(lerp(pw.a[0], pw.b[0], u), lerp(pw.a[1], pw.b[1], u));
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }
    const colBot = minG - 3.0;
    const colTop = Math.max(
      maxG + 8.5,
      pw.id === 'CLIFF_R3'
        ? 14.0
        : pw.id === 'CLIFF_R6'
          ? 17.0
          : pw.id === 'SHRINE_GATE_SHUTTER'
            ? 17.5
            : pw.id === 'SOUTH_LEDGE_SHUTTER'
              ? 14.0
              : -Infinity
    );

    if (pw.kind === 'permanent') {
      const meshLen = spanLen + 0.35;
      const meshTop =
        pw.id === 'CLIFF_R3'
          ? Math.max(maxG + 0.6, 6.24)
          : pw.id === 'CLIFF_R6'
            ? Math.max(maxG + 0.6, 9.24)
            : pw.id === 'TRENCH_FLANK_W' || pw.id === 'TRENCH_FLANK_E'
              ? Math.max(maxG + 2.2, 3.24)
              : pw.id === 'UPPER_DIVIDER'
                ? Math.max(maxG + 3.2, 9.24)
                : maxG + 2.8;

      if (pw.id === 'UPPER_DIVIDER') {
        // Visually split around z = RELAY_SENSOR_POS[1] (21.16) for the Prism 3 beam slot (1.0..1.9 m above ground);
        // collider remains one solid box so the slot is never walkable.
        const slotZ = RELAY_SENSOR_POS[1];
        const slotHalf = 0.85;
        const zLo = Math.min(pw.a[1], pw.b[1]) - 0.175;
        const zHi = Math.max(pw.a[1], pw.b[1]) + 0.175;
        const slotZ0 = slotZ - slotHalf;
        const slotZ1 = slotZ + slotHalf;
        const slotGy = gAt(pw.a[0], slotZ);
        const slotBotY = slotGy + 1.0;
        const slotTopY = slotGy + 1.9;

        const addSeg = (tag: string, y0: number, y1: number, za: number, zb: number): void => {
          const h = y1 - y0;
          const len = zb - za;
          if (h <= 0.05 || len <= 0.05) return;
          const seg = vdToMesh(`ProgWall_${pw.id}_${tag}`, boxGeo(pw.thickness, h, len), darkStoneMat, scene);
          seg.position.set(OX + pw.a[0], (y0 + y1) * 0.5, OZ + (za + zb) * 0.5);
          seg.receiveShadows = true;
          seg.parent = group;
          K.addShadowCaster(seg, false);
        };
        addSeg('S', colBot, meshTop, zLo, slotZ0);
        addSeg('N', colBot, meshTop, slotZ1, zHi);
        addSeg('Sill', colBot, slotBotY, slotZ0, slotZ1);
        addSeg('Lintel', slotTopY, meshTop, slotZ0, slotZ1);
        const cap = vdToMesh(`ProgWallCap_${pw.id}`, boxGeo(pw.thickness + 0.24, 0.26, meshLen + 0.08), stoneMat, scene);
        cap.position.set(OX + cx, meshTop + 0.13, OZ + cz);
        cap.rotation.y = yaw;
        cap.receiveShadows = true;
        cap.parent = group;

        // Brass frame + lintel relay crystal on both faces of the beam slot (visual only, no colliders)
        const barW = 0.14;
        const barDepth = 0.14;
        const slotH = slotTopY - slotBotY;
        const slotSpan = slotZ1 - slotZ0;
        for (const [sideTag, side] of [
          ['W', -1],
          ['E', 1],
        ] as const) {
          const faceX = OX + pw.a[0] + side * (pw.thickness * 0.5 + 0.05);
          const addBar = (part: string, h: number, zLen: number, y: number, z: number): void => {
            const bar = vdToMesh(`RelayBezel_${sideTag}_${part}`, boxGeo(barDepth, h, zLen), bronzeMat, scene);
            bar.position.set(faceX, y, OZ + z);
            bar.receiveShadows = true;
            bar.isPickable = false;
            bar.parent = group;
          };
          addBar('Bot', barW, slotSpan + barW * 2, slotBotY - barW * 0.5, slotZ);
          addBar('Top', barW, slotSpan + barW * 2, slotTopY + barW * 0.5, slotZ);
          addBar('S', slotH, barW, (slotBotY + slotTopY) * 0.5, slotZ0 - barW * 0.5);
          addBar('N', slotH, barW, (slotBotY + slotTopY) * 0.5, slotZ1 + barW * 0.5);

          const crys = vdToMesh(`RelayBezelCrystal_${sideTag}`, octaVD(0.12), relayBezelCrystalMat, scene);
          crys.position.set(OX + pw.a[0] + side * (pw.thickness * 0.5 + 0.12), slotTopY + 0.35, OZ + slotZ);
          crys.isPickable = false;
          crys.parent = group;
          relayBezelCrystals.push(crys);
        }
      } else {
        const wallH = meshTop - colBot;
        const wall = vdToMesh(`ProgWall_${pw.id}`, boxGeo(pw.thickness, wallH, meshLen), darkStoneMat, scene);
        wall.position.set(OX + cx, (colBot + meshTop) * 0.5, OZ + cz);
        wall.rotation.y = yaw;
        wall.receiveShadows = true;
        wall.parent = group;
        K.addShadowCaster(wall, false);

        const cap = vdToMesh(`ProgWallCap_${pw.id}`, boxGeo(pw.thickness + 0.24, 0.26, meshLen + 0.08), stoneMat, scene);
        cap.position.set(OX + cx, meshTop + 0.13, OZ + cz);
        cap.rotation.y = yaw;
        cap.receiveShadows = true;
        cap.parent = group;
      }

      K.colBox(OX + cx, colBot, OZ + cz, pw.thickness, colTop - colBot, meshLen, yaw, {
        occlude: false,
        noCam: false,
        surface: 'stone',
      });
    } else {
      // Beat 4 gated Shadow Shutter: grounded stone piers, overhead lintel, sliding darkWoodMat blade & toggleable collider
      for (const [tag, px, pz] of [
        ['A', pw.a[0], pw.a[1]],
        ['B', pw.b[0], pw.b[1]],
      ] as const) {
        const py = gAt(px, pz);
        const pBot = py - 3.0;
        const pTop = maxG + 4.2;
        const pH = pTop - pBot;
        const pier = vdToMesh(`ProgPier_${pw.id}_${tag}`, boxGeo(0.78, pH, 0.78), darkStoneMat, scene);
        pier.position.set(OX + px, (pBot + pTop) * 0.5, OZ + pz);
        pier.rotation.y = yaw;
        pier.receiveShadows = true;
        pier.parent = group;
        K.addShadowCaster(pier, false);
        K.colBox(OX + px, pBot, OZ + pz, 0.78, colTop - pBot, 0.78, yaw, { occlude: false, noCam: true, surface: 'stone' });
      }

      const lintel = vdToMesh(`ProgLintel_${pw.id}`, boxGeo(pw.thickness + 0.35, 0.45, spanLen + 1.0), stoneMat, scene);
      lintel.position.set(OX + cx, maxG + 3.95, OZ + cz);
      lintel.rotation.y = yaw;
      lintel.receiveShadows = true;
      lintel.parent = group;
      K.addShadowCaster(lintel, false);

      const bladeBot = minG - 0.5;
      const bladeTop = maxG + 3.8;
      const bladeH = bladeTop - bladeBot;
      const baseY = (bladeBot + bladeTop) * 0.5;
      const bladeMesh = vdToMesh(`ProgShutterBlade_${pw.id}`, boxGeo(pw.thickness, bladeH, spanLen), darkWoodMat, scene);
      bladeMesh.position.set(OX + cx, baseY, OZ + cz);
      bladeMesh.rotation.y = yaw;
      bladeMesh.receiveShadows = true;
      bladeMesh.parent = group;
      K.addShadowCaster(bladeMesh, false);

      const col = K.colBox(OX + cx, colBot, OZ + cz, pw.thickness, colTop - colBot, spanLen, yaw, {
        occlude: false,
        noCam: true,
        surface: 'stone',
      });
      beat4Shutters.push({
        id: pw.id,
        col,
        y0: colBot,
        y1: colTop,
        bladeMesh,
        baseY,
        dropDist: bladeH + 0.8,
      });
    }
  }

  const prism3 = buildPrismMirror(
    'prism3',
    PRISM3_POS,
    RELAY_SENSOR_POS,
    () => (shrineGateOpen ? 'Prism 3 is aligned' : `Rotate Prism 3 (${prism3Idx + 1}/3)`),
    () => {
      if (shrineGateOpen) return;
      prism3Idx = (prism3Idx + 1) % 3;
      if (K.sfx) K.sfx('switch');
      syncAllPuzzles();
    }
  );
  prism3CurYaw = prism3.yawAngles[0];
  const lp5Spec = LIGHT_POSTS.find((lp) => lp.id === 'LP5')!;
  const lp5HeadWx = OX + lp5Spec.pos[0] + 0.7;
  const lp5HeadWy = gAt(lp5Spec.pos[0], lp5Spec.pos[1]) + 2.2;
  const lp5HeadWz = OZ + lp5Spec.pos[1];
  const beamLP5ToP3 = makeBeamLine('BeamLP5ToPrism3');
  const beamP3Out = makeBeamLine('BeamPrism3Out');

  // Permanently sealed Shortcut Shadow Shutter on R7 from (-15, 18) to (-7.8, 19.3): never opens
  const scDx = SHORTCUT_SHUTTER_TO[0] - SHORTCUT_SHUTTER_FROM[0]; // +7.2
  const scDz = SHORTCUT_SHUTTER_TO[1] - SHORTCUT_SHUTTER_FROM[1]; // +1.3
  const scSpanW = Math.hypot(scDx, scDz); // 7.32
  const scCx = (SHORTCUT_SHUTTER_FROM[0] + SHORTCUT_SHUTTER_TO[0]) * 0.5; // -11.4
  const scCz = (SHORTCUT_SHUTTER_FROM[1] + SHORTCUT_SHUTTER_TO[1]) * 0.5; // 18.65
  const scWy = gAt(scCx, scCz);
  // Local +X of box runs along (scDx, scDz) -> engine yaw = -atan2(scDz, scDx)
  const scYaw = -Math.atan2(scDz, scDx);

  // Grounded stone portal for permanently sealed R7 gate: deep piers, heavy overhead lintel, threshold sill & flanking wing walls
  const scColTop = Math.max(scWy, 9.0) + 8.5;
  const scUx = scDx / scSpanW;
  const scUz = scDz / scSpanW;
  for (const [tag, px, pz, dir] of [
    ['W', SHORTCUT_SHUTTER_FROM[0], SHORTCUT_SHUTTER_FROM[1], -1],
    ['E', SHORTCUT_SHUTTER_TO[0], SHORTCUT_SHUTTER_TO[1], 1],
  ] as const) {
    const py = gAt(px, pz);
    const pBot = py - 3.0;
    const pTop = scWy + 4.3;
    const pH = pTop - pBot;
    const pier = vdToMesh(`ShortcutPier_${tag}`, boxGeo(0.82, pH, 0.82), darkStoneMat, scene);
    pier.position.set(OX + px, (pBot + pTop) * 0.5, OZ + pz);
    pier.rotation.y = scYaw;
    pier.receiveShadows = true;
    pier.parent = group;
    K.addShadowCaster(pier, false);
    K.colBox(OX + px, pBot, OZ + pz, 0.82, scColTop - pBot, 0.82, scYaw, { occlude: false, noCam: false, surface: 'stone' });

    // Flanking stone wing wall (sunk -3.0 m deep into the slope; east wing runs N-S from (-8.2, 19.3) south to (-8.2, 17.4))
    const isEast = tag === 'E';
    const wingCx = isEast ? -8.2 : px + dir * scUx * 1.55;
    const wingCz = isEast ? 18.35 : pz + dir * scUz * 1.55;
    const wingW = isEast ? 0.82 : 2.4;
    const wingD = isEast ? 1.9 : 0.82;
    const wingYaw = isEast ? 0 : scYaw;
    const wingG = Math.min(gAt(wingCx, wingCz), py);
    const wingBot = wingG - 3.0;
    const wingTop = Math.max(py, scWy) + 2.4;
    const wingH = wingTop - wingBot;
    const wing = vdToMesh(`ShortcutWingWall_${tag}`, boxGeo(wingW, wingH, wingD), darkStoneMat, scene);
    wing.position.set(OX + wingCx, (wingBot + wingTop) * 0.5, OZ + wingCz);
    wing.rotation.y = wingYaw;
    wing.receiveShadows = true;
    wing.parent = group;
    K.addShadowCaster(wing, false);
    K.colBox(OX + wingCx, wingBot, OZ + wingCz, wingW, scColTop - wingBot, wingD, wingYaw, {
      occlude: false,
      noCam: false,
      surface: 'stone',
    });

    const wingCap = vdToMesh(
      `ShortcutWingCap_${tag}`,
      boxGeo(isEast ? 0.98 : 2.54, 0.22, isEast ? 2.04 : 0.98),
      stoneMat,
      scene
    );
    wingCap.position.set(OX + wingCx, wingTop + 0.11, OZ + wingCz);
    wingCap.rotation.y = wingYaw;
    wingCap.receiveShadows = true;
    wingCap.parent = group;
  }

  const scLintel = vdToMesh('ShortcutShutterLintel', boxGeo(scSpanW + 1.4, 0.55, 0.95), stoneMat, scene);
  scLintel.position.set(OX + scCx, scWy + 4.15, OZ + scCz);
  scLintel.rotation.y = scYaw;
  scLintel.receiveShadows = true;
  scLintel.parent = group;
  K.addShadowCaster(scLintel, false);

  const scThreshold = vdToMesh('ShortcutShutterSill', boxGeo(scSpanW + 0.8, 0.36, 1.15), stoneMat, scene);
  scThreshold.position.set(OX + scCx, scWy - 0.15, OZ + scCz);
  scThreshold.rotation.y = scYaw;
  scThreshold.receiveShadows = true;
  scThreshold.parent = group;

  const scGateMesh = vdToMesh('ShortcutShutterBlade', boxGeo(scSpanW, 3.6, 0.55), darkWoodMat, scene);
  scGateMesh.position.set(OX + scCx, scWy + 1.8, OZ + scCz);
  scGateMesh.rotation.y = scYaw;
  scGateMesh.receiveShadows = true;
  scGateMesh.parent = group;
  K.addShadowCaster(scGateMesh, false);

  K.colBox(OX + scCx, scWy - 0.5, OZ + scCz, scSpanW + 0.4, scColTop - (scWy - 0.5), 0.7, scYaw, {
    occlude: false,
    noCam: false,
    surface: 'wood',
  });
  const scGateOcc: BoxOccluder = {
    type: 'box',
    x: OX + scCx,
    z: OZ + scCz,
    y0: scWy,
    y1: scWy + 3.8,
    hw: scSpanW * 0.5,
    hd: 0.45,
    c: Math.cos(scYaw),
    s: Math.sin(scYaw),
    t: 0,
  };
  w.occ.push(scGateOcc);

  // Beat 4 relay sensor on the EAST face of UPPER_DIVIDER at (7.5, 21.16), facing Prism 3 at (28, 23)
  const relayGy = gAt(RELAY_SENSOR_POS[0], RELAY_SENSOR_POS[1]);
  const relayWx = OX + RELAY_SENSOR_POS[0] + 0.45;
  const relayWy = relayGy + 1.44;
  const relayWz = OZ + RELAY_SENSOR_POS[1];
  const relayFaceYaw = Math.atan2(PRISM3_POS[0] - RELAY_SENSOR_POS[0], PRISM3_POS[1] - RELAY_SENSOR_POS[1]);

  const scSensorMount = vdToMesh('RelaySensorMount', cylVD(0.32, 0.42, 0.24, 10), bronzeMat, scene);
  scSensorMount.position.set(relayWx, relayGy + 1.08, relayWz);
  scSensorMount.parent = group;

  const scSensorMat = makeEmissiveMat('RelaySensorMat', 0x4b6285);
  const scSensorGem = vdToMesh('RelaySensorCrystal', octaVD(0.38), scSensorMat, scene);
  scSensorGem.position.set(relayWx, relayWy, relayWz);
  scSensorGem.parent = group;

  const scSensorRingMat = makeEmissiveMat('RelaySensorRingMat', 0x7cb0e8, 0.72, false);
  const scSensorRing = vdToMesh('RelaySensorRing', ringVD(0.48, 0.6, 28), scSensorRingMat, scene);
  scSensorRing.position.set(relayWx, relayWy, relayWz);
  scSensorRing.rotation.y = relayFaceYaw;
  scSensorRing.isPickable = false;
  scSensorRing.parent = group;

  const scSensorHaloMat = makeEmissiveMat('RelaySensorHaloMat', 0x6ea4e0, 0.22, true);
  const scSensorHalo = vdToMesh('RelaySensorHalo', discVD(0.48, 24), scSensorHaloMat, scene);
  scSensorHalo.position.set(relayWx, relayWy, relayWz);
  scSensorHalo.rotation.y = relayFaceYaw;
  scSensorHalo.isPickable = false;
  scSensorHalo.parent = group;

  const relayConduitMat = makeEmissiveMat('RelayConduitMat', 0x4b6285, 0.5, false);
  relayConduitMat.zOffset = -2;
  relayConduitMat.zOffsetUnits = -4;
  const relayConduitMesh = buildEmissiveStrip(
    'RelayDividerConduit',
    [
      [6.95, 21.16],
      [3.0, 21.9],
      [-6.0, 22.5],
      [-14.0, 23.2],
      [-21.0, 22.3],
      [-24.5, 22.7],
      [-26.3, 23.15],
      [-27.0, 24.4],
    ],
    0.09,
    (x) => (x <= -6.0 ? 0.09 : x >= -5.5 ? 0.035 : lerp(0.09, 0.035, (x + 6.0) / 0.5)),
    relayConduitMat
  );

  let scSensorFlareT = 0;

  function isPrism3Lit(): boolean {
    // LP5 at (20, 19) is always lit with clear LOS to Prism 3 at (28, 23).
    return true;
  }

  function syncBeat4Shutters(playCue: boolean): void {
    const p3Lit = isPrism3Lit();
    if (p3Lit && prism3Idx === 1 && !shrineGateOpen) {
      shrineGateOpen = true;
      southShortcutOpen = true;
      if (K.prompts?.state?.id === 'village_beat4_hint') K.prompts.dismiss();
      if (playCue) {
        scSensorFlareT = 1.6;
        if (K.sfx) K.sfx('open');
        const msg = 'The Shrine Gate is open — the ramp up to the Light Shrine is clear, and the south ledge shortcut is open.';
        if (K.showToast) K.showToast(msg, 4.5);
        emitSparkBurst(relayWx, relayWy, relayWz, 32);
      }
    }
    if (w.sw) {
      w.sw[2] = shrineGateOpen ? 1 : 0;
      w.sw[3] = beaconLit ? 1 : 0;
    }
    for (let i = 0; i < beat4Shutters.length; i++) {
      const sh = beat4Shutters[i];
      const isOpen = sh.id === 'SOUTH_LEDGE_SHUTTER' ? southShortcutOpen : shrineGateOpen;
      sh.col.y0 = isOpen ? -1e4 : sh.y0;
      sh.col.y1 = isOpen ? -1e4 + 1 : sh.y1;
      sh.bladeMesh.position.y = sh.baseY - beat4ShutterFrac * sh.dropDist;
      sh.bladeMesh.setEnabled(beat4ShutterFrac < 0.98);
    }
    if (scSensorFlareT <= 0) {
      scSensorMat.emissiveColor = shrineGateOpen ? new Color3(1.5, 1.24, 0.45) : hexToColor3(0x4b6285);
      scSensorRingMat.emissiveColor = shrineGateOpen ? new Color3(1.6, 1.32, 0.5) : hexToColor3(0x7cb0e8);
      scSensorRingMat.alpha = shrineGateOpen ? 0.9 : 0.68;
      scSensorHaloMat.emissiveColor = shrineGateOpen ? new Color3(1.4, 1.15, 0.42) : hexToColor3(0x6ea4e0);
      scSensorHaloMat.alpha = shrineGateOpen ? 0.36 : 0.22;
    }
    const relayStateCol = shrineGateOpen ? new Color3(1.5, 1.24, 0.45) : hexToColor3(0x4b6285);
    relayConduitMat.emissiveColor = relayStateCol;
    relayConduitMat.alpha = shrineGateOpen ? 0.85 : 0.5;
    relayBezelCrystalMat.emissiveColor = relayStateCol;
  }

  syncAllPuzzles = () => {
    if (lantern.host === 'brazier' && prism1Idx === 1) {
      igniteBeacon();
    }
    syncCartAndTrench();
    syncBridgeState(true);
    syncBeat4Shutters(true);
  };
  syncBridgeState(false);
  syncBeat4Shutters(false);

  // ========================================================================= 13. Surface Elevation, Building Hit & Strict Creature Light Math

  function isOnSolidBridgeDeck(lx: number, lz: number, extraPad = 0): boolean {
    if (!bridgeSolid) return false;
    const px = lx - brRampStartX;
    const pz = lz - brRampStartZ;
    const s = px * brUx + pz * brUz;
    const lat = Math.abs(-px * brUz + pz * brUx);
    if (s >= -2.5 && s <= brFlatEndS + 0.6 && lat <= BRIDGE_WIDTH * 0.5 + extraPad) return true;
    // NE bridge-head quay connecting bridge exit to Upper Bell-Court
    if (lx >= nqX0 - extraPad && lx <= nqX1 + extraPad && lz >= nqZ0 - 0.8 && lz <= nqZ1 + 0.5) return true;
    return false;
  }

  function surfaceYAt(lx: number, lz: number): number {
    if (bridgeSolid) {
      const px = lx - brRampStartX;
      const pz = lz - brRampStartZ;
      const s = px * brUx + pz * brUz;
      const lat = Math.abs(-px * brUz + pz * brUx);
      if (s >= -1.0 && s <= brFlatEndS && lat <= BRIDGE_WIDTH * 0.5 + 0.2) {
        return lerp(BRIDGE_DECK_Y0, BRIDGE_DECK_Y1, clamp(s / brSlopeLen, 0, 1)) + 0.02;
      }
      if (lx >= nqX0 && lx <= nqX1 && lz >= nqZ0 - 0.6 && lz <= nqZ1 + 0.4) {
        return BRIDGE_DECK_Y1 + 0.02;
      }
    }
    // SW stone abutment is always present on the west bank
    const px = lx - swAbutCx;
    const pz = lz - swAbutCz;
    const c = Math.cos(brYaw);
    const sn = Math.sin(brYaw);
    const alx = c * px - sn * pz;
    const alz = sn * px + c * pz;
    if (Math.abs(alx) <= BRIDGE_WIDTH * 0.5 + 0.25 && Math.abs(alz) <= swAbutLen * 0.5 + 0.2) {
      return Math.max(gAt(lx, lz), BRIDGE_DECK_Y0 + 0.02);
    }
    // Raised Light Shrine sanctuary floor slab (top at shrineWy + 0.08)
    if (
      Math.abs(lx - SHRINE_POS[0]) <= 6.8 &&
      Math.abs(lz - SHRINE_POS[1]) <= 5.6
    ) {
      return Math.max(gAt(lx, lz), shrineWy + 0.08);
    }
    return gAt(lx, lz);
  }

  /** Polygon point-in-poly + edge clearance test across all 32 actual building footprints. */
  function isInsideBuilding(lx: number, lz: number, pad = 0.35): boolean {
    for (let i = 0; i < BUILDING_SPECS.length; i++) {
      const b = BUILDING_SPECS[i];
      // Fast centroid reject (max building radius < 11 m)
      if (Math.abs(lx - b.centroid[0]) > 12 && Math.abs(lz - b.centroid[1]) > 12) continue;
      if (pointInPoly(lx, lz, b.poly)) return true;
      if (pad > 0 && distToPolyEdge(lx, lz, b.poly) < pad) return true;
    }
    return false;
  }

  /**
   * Strict Canon Light Check for Creatures:
   * Creatures are safe ONLY inside:
   *  1. Light Post pools (LP1..LP7, r = 4.6 m)
   *  2. Carryable Lantern pool (r = 4.5 m — carried, parked, brazier, cart-cradled, or ravine socket)
   *  3. Lit Reclamation Beacon (r = 9.0 m)
   *  4. Light Shrine sanctuary (r = 9.5 m)
   *  5. Solid lit Light-Solid Bridge deck (+ NE quay when solid)
   * Everywhere else is shade for creatures. Ravine floor is never safe except on the solid bridge.
   */
  function isLitForCreature(wx: number, wz: number): boolean {
    const lx = wx - OX;
    const lz = wz - OZ;

    // Ravine floor is NEVER safe for creatures unless on the solid lit bridge deck / NE quay
    if (pointInPoly(lx, lz, RAVINE_POLY)) {
      return isOnSolidBridgeDeck(lx, lz, -0.05);
    }

    // 1. Light Shrine sanctuary
    if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) <= SHRINE_SAFE_R) return true;

    // 2. Lit Reclamation Beacon (9.0 m halo)
    if (beaconLit && Math.hypot(lx - BEACON_POS[0], lz - BEACON_POS[1]) <= BEACON_SAFE_R) return true;

    // 2b. Lit Trench Gate sensor sanctuary (6.8 m halo once Trench Shutter opens)
    if (trenchShutterOpen && Math.hypot(lx - TRENCH_LAMP_POS[0], lz - TRENCH_LAMP_POS[1]) <= TRENCH_LAMP_R) return true;

    // 3. Static Light Posts (LP1..LP7, 4.6 m safe radius)
    for (let i = 0; i < LIGHT_POSTS.length; i++) {
      const lp = LIGHT_POSTS[i];
      if (Math.hypot(lx - lp.pos[0], lz - lp.pos[1]) <= lp.r) return true;
    }

    // 4. Carryable Lantern pool (4.5 m — hook, carried, ground, brazier, cart cradle, or ravine socket)
    if (Math.hypot(wx - lantern.wx, wz - lantern.wz) <= LANTERN_POOL_R) return true;

    // 5. Solid lit Light-Solid Bridge deck
    if (isOnSolidBridgeDeck(lx, lz, 0.1)) return true;

    // Everywhere else is shade for creatures
    return false;
  }

  function isBlockedByClosedShutter(lx: number, lz: number): boolean {
    if (!trenchShutterOpen && Math.abs(lz - trCz) < 0.7 && lx >= TRENCH_SHUTTER_FROM[0] - 0.5 && lx <= TRENCH_SHUTTER_TO[0] + 0.5) {
      return true;
    }
    // R7 shutter is permanently sealed
    if (distToSegment(lx, lz, SHORTCUT_SHUTTER_FROM[0], SHORTCUT_SHUTTER_FROM[1], SHORTCUT_SHUTTER_TO[0], SHORTCUT_SHUTTER_TO[1]) < 0.75) {
      return true;
    }
    for (let i = 0; i < PROGRESSION_WALLS.length; i++) {
      const pw = PROGRESSION_WALLS[i];
      if (pw.kind !== 'beat4') continue;
      const isOpen = pw.id === 'SOUTH_LEDGE_SHUTTER' ? southShortcutOpen : shrineGateOpen;
      if (!isOpen && distToSegment(lx, lz, pw.a[0], pw.a[1], pw.b[0], pw.b[1]) < 0.75) {
        return true;
      }
    }
    return false;
  }

  function isBlockedBySolidCollider(
    wx: number,
    wy: number,
    wz: number,
    r = 0.42,
    skipBox: any = null,
    bodyLo = 0.35,
    bodyHi = 1.5
  ): boolean {
    const yLo = wy + bodyLo;
    const yHi = wy + bodyHi;
    for (const b of w.boxes || []) {
      if (b === skipBox || b.thin || b.lip || b.gap || b.water) continue;
      if (b.y1 <= yLo || b.y0 >= yHi) continue;
      const px = wx - b.x;
      const pz = wz - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + r && Math.abs(lz) <= b.hd + r) return true;
    }
    for (const c of w.cyls || []) {
      if (c.y1 <= yLo || c.y0 >= yHi) continue;
      if (Math.hypot(wx - c.x, wz - c.z) <= c.r + r) return true;
    }
    return false;
  }

  function isCreatureBlockedByObstacle(wx: number, wz: number): boolean {
    const lx = wx - OX;
    const lz = wz - OZ;
    if (isBlockedByClosedShutter(lx, lz)) return true;
    if (isInsideBuilding(lx, lz, 0.35)) return true;
    const wy = surfaceYAt(lx, lz);
    if (isBlockedBySolidCollider(wx, wy, wz, 0.35, cartCol, 0.34, 1.05)) return true;
    return false;
  }

  function canCreatureStandAt(wx: number, wz: number): boolean {
    if (!isLitForCreature(wx, wz)) return false;
    return !isCreatureBlockedByObstacle(wx, wz);
  }

  // ========================================================================= 14. 13 Living Creatures & Pooled Darkening Smoke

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
    body: Mesh;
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
    steerSide: number;
    steerHoldT: number;
  }

  const creatures: LivingCreatureRuntime[] = [];
  let shadeViolations = 0;

  for (let i = 0; i < LIVING_CREATURE_SPECS.length; i++) {
    const spec = LIVING_CREATURE_SPECS[i];
    const wx = OX + spec.spawn[0];
    const wz = OZ + spec.spawn[1];
    const wy = surfaceYAt(spec.spawn[0], spec.spawn[1]);

    const cRoot = new TransformNode(`Creature_${spec.id}`, scene);
    cRoot.parent = group;

    const bodyGrp = new TransformNode(`CreatureBodyGrp_${spec.id}`, scene);
    bodyGrp.parent = cRoot;

    const coatMat = K.M(spec.coatHex, { roughness: 0.72, metalness: 0.04, emissive: spec.coatHex, emissiveIntensity: 0.14 });
    const glowTuftMat = makeEmissiveMat(`CreatureTuftMat_${spec.id}`, 0xffe49e);

    const torso = vdToMesh(`CreatureTorso_${spec.id}`, sphereVD(0.32, 10), coatMat, scene);
    torso.scaling.set(0.95, 0.88, 1.12);
    torso.position.set(0, 0.3, 0);
    torso.parent = bodyGrp;

    const head = vdToMesh(`CreatureHead_${spec.id}`, sphereVD(0.22, 10), coatMat, scene);
    head.position.set(0, 0.56, 0.22);
    head.parent = bodyGrp;

    const earL = vdToMesh(`CreatureEarL_${spec.id}`, coneVD(0.068, 0.24, 6), coatMat, scene);
    earL.position.set(-0.12, 0.78, 0.18);
    earL.rotation.z = 0.24;
    earL.parent = bodyGrp;

    const earR = vdToMesh(`CreatureEarR_${spec.id}`, coneVD(0.068, 0.24, 6), coatMat, scene);
    earR.position.set(0.12, 0.78, 0.18);
    earR.rotation.z = -0.24;
    earR.parent = bodyGrp;

    for (const m of [torso, head, earL, earR]) m.computeWorldMatrix(true);
    const body = Mesh.MergeMeshes([torso, head, earL, earR], true, true, undefined, false, false) || torso;
    body.name = `CreatureBody_${spec.id}`;
    body.receiveShadows = true;
    body.isPickable = false;
    body.parent = bodyGrp;
    K.addShadowCaster(body, false);

    const eyeMeshes: Mesh[] = [];
    for (const ex of [-0.085, 0.085]) {
      const eye = vdToMesh(`CreatureEye_${spec.id}_${ex}`, sphereVD(0.042, 6), eyeMat, scene);
      eye.position.set(ex, 0.6, 0.4);
      eye.parent = bodyGrp;
      eye.computeWorldMatrix(true);
      eyeMeshes.push(eye);
    }
    const eyes = Mesh.MergeMeshes(eyeMeshes, true, true, undefined, false, false);
    if (eyes) {
      eyes.name = `CreatureEyes_${spec.id}`;
      eyes.isPickable = false;
      eyes.parent = bodyGrp;
    }

    const tail = vdToMesh(`CreatureTail_${spec.id}`, sphereVD(0.11, 8), glowTuftMat, scene);
    tail.position.set(0, 0.34, -0.34);
    tail.isPickable = false;
    tail.parent = bodyGrp;

    cRoot.position.set(wx, wy, wz);

    creatures.push({
      spec,
      root: cRoot,
      bodyGrp,
      body,
      tail,
      coatMat,
      glowTuftMat,
      wx,
      wz,
      yaw: 0,
      state: 'at_post',
      inLight: true,
      unlitSec: 0,
      hopPhase: i * 1.1,
      reliedOnCarriedLantern: false,
      steerSide: 0,
      steerHoldT: 0,
    });
  }

  function darkenCreature(c: LivingCreatureRuntime): void {
    if (c.state === 'darkened') return;
    c.state = 'darkened';
    c.reliedOnCarriedLantern = false;
    c.body.material = darkenedCreatureMat;
    c.tail.material = darkenedCreatureMat;

    const cy = surfaceYAt(c.wx - OX, c.wz - OZ);
    c.root.position.set(c.wx, cy, c.wz);
    c.bodyGrp.position.set(0, -0.1, 0);
    c.bodyGrp.rotation.set(0.24, 0, 0.32);
    spawnSmokePuffs(c.wx, cy, c.wz);
  }

  const STEER_OFFSETS_DEG = [25, 50, 75, 100, 130] as const;

  function stepCreatureSafely(c: LivingCreatureRuntime, tx: number, tz: number, maxStep: number, dt = 0.016): number {
    if (c.steerHoldT > 0) {
      c.steerHoldT = Math.max(0, c.steerHoldT - dt);
      if (c.steerHoldT === 0) c.steerSide = 0;
    }

    const dx = tx - c.wx;
    const dz = tz - c.wz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.04) return 0;

    const step = Math.min(dist, maxStep);
    const ux = dx / dist;
    const uz = dz / dist;
    const nx = c.wx + ux * step;
    const nz = c.wz + uz * step;

    const currentlyLit = isLitForCreature(c.wx, c.wz);
    const curLanDist = Math.hypot(c.wx - lantern.wx, c.wz - lantern.wz);
    const candAllowed = (cx: number, cz: number): boolean => {
      if (canCreatureStandAt(cx, cz)) return true;
      // Never voluntarily step into shade if currently lit. If already transiently unlit during grace window, allow stepping closer into nearby lantern pool.
      if (currentlyLit) return false;
      if (curLanDist > LANTERN_POOL_R + 2.5) return false;
      const clx = cx - OX;
      const clz = cz - OZ;
      if (pointInPoly(clx, clz, RAVINE_POLY) && !isOnSolidBridgeDeck(clx, clz, -0.05)) return false;
      if (isCreatureBlockedByObstacle(cx, cz)) return false;
      return Math.hypot(cx - lantern.wx, cz - lantern.wz) < curLanDist - 0.002;
    };

    if (candAllowed(nx, nz)) {
      c.wx = nx;
      c.wz = nz;
      c.yaw = Math.atan2(ux, uz);
      return step;
    }

    // Intelligent angular steering around obstacles with ~0.6 s side hysteresis
    const baseAng = Math.atan2(ux, uz);
    const directBlockedBySolid = isCreatureBlockedByObstacle(nx, nz);
    let bestScore = Infinity;
    let bestX = c.wx;
    let bestZ = c.wz;
    let bestSide = 0;
    let foundSteer = false;

    for (let oi = 0; oi < STEER_OFFSETS_DEG.length; oi++) {
      const deg = STEER_OFFSETS_DEG[oi];
      if (deg > 90 && !directBlockedBySolid) continue;
      const rad = (deg * Math.PI) / 180;
      for (const side of [-1, 1]) {
        if (c.steerHoldT > 0 && c.steerSide !== 0 && side !== c.steerSide) continue;
        const ang = baseAng + side * rad;
        const sx = Math.sin(ang);
        const sz = Math.cos(ang);
        let cx = c.wx + sx * step;
        let cz = c.wz + sz * step;
        if (!candAllowed(cx, cz)) {
          cx = c.wx + sx * (step * 0.55);
          cz = c.wz + sz * (step * 0.55);
          if (!candAllowed(cx, cz)) continue;
        }
        const dCand = Math.hypot(cx - tx, cz - tz);
        if (!directBlockedBySolid && dCand >= dist - 0.002) continue;
        let score = dCand + (deg / 180) * 0.05 * step;
        if (c.steerHoldT > 0 && side === c.steerSide) score -= 0.35 * step;
        if (score < bestScore) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
          bestSide = side;
          foundSteer = true;
        }
      }
    }

    if (foundSteer) {
      const mx = bestX - c.wx;
      const mz = bestZ - c.wz;
      c.wx = bestX;
      c.wz = bestZ;
      c.yaw = Math.atan2(mx, mz);
      c.steerSide = bestSide;
      c.steerHoldT = 0.6;
      return Math.hypot(mx, mz);
    }

    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 6; iter++) {
      const mid = (lo + hi) * 0.5;
      if (candAllowed(c.wx + ux * step * mid, c.wz + uz * step * mid)) lo = mid;
      else hi = mid;
    }
    if (lo > 0.02) {
      c.wx += ux * step * lo;
      c.wz += uz * step * lo;
      c.yaw = Math.atan2(ux, uz);
      return step * lo;
    }
    c.yaw = Math.atan2(ux, uz);
    return 0;
  }

  // ========================================================================= 15. Dynamic Lamp Sync & Main Tick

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
  let prevCarried = false;
  let darkenedNearCount = 0;
  let darkenedNearAt: Vec2Tuple = [HUSH_POST_POS[0], HUSH_POST_POS[1]];

  function tick(
    dt: number,
    _clockT: number,
    animT: number,
    _sunExpFn: (p: Vector3) => number,
    _antiShade: number,
    _isDay: boolean
  ): void {
    if (!postLightsSynced) {
      postLightsSynced = true;
      disablePostLampLights();
    }
    const p = K.P.pos;
    const pFace = K.P.face || 0;
    const carried = lantern.host === 'carried';

    // 1. Update Carryable Lantern + [E] Focus Guard
    lanCore.rotation.y = animT * 1.8;
    if (carried) {
      const hx = p.x + Math.sin(pFace + 0.7) * 0.55;
      const hz = p.z + Math.cos(pFace + 0.7) * 0.55;
      const hy = p.y + 0.72 + Math.sin(animT * 5) * 0.04;
      const gy = surfaceYAt(p.x - OX, p.z - OZ);
      lantern.wx = p.x;
      lantern.wy = gy;
      lantern.wz = p.z;
      lantern.meshY = hy;
      lanGrp.position.set(hx, hy, hz);
      syncLanternHalo();
      lanLamp.pos.set(p.x, gy, p.z);
      lanLamp.group.position.set(p.x, gy, p.z);

      // Focus guard: never steal [E] from nearby prisms, sockets, or cart
      let nearOther = false;
      for (let i = 0; i < w.inter.length; i++) {
        const it = w.inter[i];
        if (it === lanInter) continue;
        const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z);
        if (d < (it.r || 2.4) + 0.55 && Math.abs(p.y - it.pos.y) < 3.0) {
          nearOther = true;
          break;
        }
      }
      lanInter.pos.set(p.x, nearOther ? -1e4 : p.y + 0.7, p.z);
      lampsDirty = true;
    } else if (lantern.host === 'hook' || lantern.host === 'ground') {
      syncLanternHalo();
    }

    const oldLanWx = prevLanWx;
    const oldLanWz = prevLanWz;
    const lanternJumpDist = Math.hypot(lantern.wx - prevLanWx, lantern.wz - prevLanWz);
    prevLanWx = lantern.wx;
    prevLanWz = lantern.wz;

    // 2. Beat 1 — Brazier, Prism 1 & Reclamation Beacon
    const p1TargetYaw = prism1.yawAngles[prism1Idx];
    prism1CurYaw += (p1TargetYaw - prism1CurYaw) * Math.min(1, dt * 10);
    prism1.setYaw(prism1CurYaw);

    const brazierLoaded = lantern.host === 'brazier';
    beamBrazierToP1.setEndpoints(brazierLoaded, brazier.wx, brazier.dishY + 0.35, brazier.wz, prism1.wx, prism1.beamY, prism1.wz);
    if (brazierLoaded) {
      if (prism1Idx === 1) {
        beamP1Out.setEndpoints(true, prism1.wx, prism1.beamY, prism1.wz, beaconWx, beaconWy + 1.85, beaconWz);
        igniteBeacon();
      } else {
        const outLen = 14.0;
        beamP1Out.setEndpoints(
          true,
          prism1.wx,
          prism1.beamY,
          prism1.wz,
          prism1.wx + Math.sin(prism1CurYaw) * outLen,
          prism1.beamY,
          prism1.wz + Math.cos(prism1CurYaw) * outLen
        );
      }
    } else {
      beamP1Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    }
    if (beaconLit) {
      b1Flame.rotation.y = animT * 2.1;
      b1Flame.scaling.y = 1 + 0.14 * Math.sin(animT * 8.5);
      b1Halo.mat.alpha = 0.36 + 0.08 * Math.sin(animT * 2.6);
    }

    // 3. Beat 2 — Shade-Cart & Trench Shadow Shutter
    const cartSpeed = 0.22;
    const cartClosedStop = 0.29; // cart leading edge stays ~0.29 m south of closed TrenchShutterBlade (z = -6.25)
    if (Math.abs(cartTargetProgress - cartProgress) > 0.002) {
      const dir = Math.sign(cartTargetProgress - cartProgress);
      let nextProg = clamp(cartProgress + dir * cartSpeed * dt, 0, 1);
      if ((dir > 0 && nextProg > cartTargetProgress) || (dir < 0 && nextProg < cartTargetProgress)) {
        nextProg = cartTargetProgress;
      }
      // Never allow the cart to intersect the shutter blade while it is still closed or dropping
      if (dir > 0 && trenchShutterFrac < 0.92 && nextProg > cartClosedStop) {
        nextProg = Math.min(nextProg, cartClosedStop);
      }
      cartProgress = nextProg;
    }
    const trTargetFrac = trenchShutterOpen ? 1 : 0;
    if (trTargetFrac > trenchShutterFrac) {
      trenchShutterFrac = Math.min(trTargetFrac, trenchShutterFrac + dt * 4.5);
    } else {
      trenchShutterFrac += (trTargetFrac - trenchShutterFrac) * Math.min(1, dt * 6.0);
    }
    if (Math.abs(trTargetFrac - trenchShutterFrac) < 0.005) trenchShutterFrac = trTargetFrac;
    syncCartAndTrench();

    // 4. Beat 3 — Ravine Socket, Prism 2 & Light-Solid Bridge
    const p2TargetYaw = prism2.yawAngles[prism2Idx];
    prism2CurYaw += (p2TargetYaw - prism2CurYaw) * Math.min(1, dt * 10);
    prism2.setYaw(prism2CurYaw);

    beamBeaconToP2.setEndpoints(beaconLit, beaconWx, beaconWy + 1.85, beaconWz, prism2.wx, prism2.beamY, prism2.wz);
    if (beaconLit) {
      if (prism2Idx === 1) {
        beamP2Out.setEndpoints(true, prism2.wx, prism2.beamY, prism2.wz, recWx, recTopY, recWz);
      } else {
        const outLen = 11.0;
        beamP2Out.setEndpoints(
          true,
          prism2.wx,
          prism2.beamY,
          prism2.wz,
          prism2.wx + Math.sin(prism2CurYaw) * outLen,
          prism2.beamY,
          prism2.wz + Math.cos(prism2CurYaw) * outLen
        );
      }
    } else {
      beamP2Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    }
    syncBridgeState(false);
    bridgeCrystal.rotation.y = animT * (bridgeSolid ? 2.2 : 0.6);

    // 5. Beat 4 — Prism 3, Divider Relay, Shrine Gate & South Ledge Shortcut
    const p3TargetYaw = prism3.yawAngles[prism3Idx];
    prism3CurYaw += (p3TargetYaw - prism3CurYaw) * Math.min(1, dt * 10);
    prism3.setYaw(prism3CurYaw);

    const p3Lit = isPrism3Lit();
    beamLP5ToP3.setEndpoints(p3Lit, lp5HeadWx, lp5HeadWy, lp5HeadWz, prism3.wx, prism3.beamY, prism3.wz);
    if (p3Lit) {
      if (prism3Idx === 1) {
        beamP3Out.setEndpoints(true, prism3.wx, prism3.beamY, prism3.wz, relayWx, relayWy, relayWz);
      } else {
        const outLen = 16.0;
        beamP3Out.setEndpoints(
          true,
          prism3.wx,
          prism3.beamY,
          prism3.wz,
          prism3.wx + Math.sin(prism3CurYaw) * outLen,
          prism3.beamY,
          prism3.wz + Math.cos(prism3CurYaw) * outLen
        );
      }
    } else {
      beamP3Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    }
    const beat4TargetFrac = shrineGateOpen ? 1 : 0;
    beat4ShutterFrac += (beat4TargetFrac - beat4ShutterFrac) * Math.min(1, dt * 6.0);
    if (Math.abs(beat4TargetFrac - beat4ShutterFrac) < 0.005) beat4ShutterFrac = beat4TargetFrac;
    if (scSensorFlareT > 0) {
      scSensorFlareT = Math.max(0, scSensorFlareT - dt);
      const flare = scSensorFlareT / 1.6;
      const sc = 1 + 0.36 * flare;
      scSensorGem.scaling.set(sc, sc, sc);
      scSensorRing.scaling.set(1 + 0.55 * flare, 1 + 0.55 * flare, 1);
      scSensorHalo.scaling.set(1 + 0.75 * flare, 1 + 0.75 * flare, 1);
      scSensorMat.emissiveColor = new Color3(1.5 + 1.5 * flare, 1.24 + 1.26 * flare, 0.45 + 0.65 * flare);
      scSensorRingMat.emissiveColor = new Color3(1.6 + 1.4 * flare, 1.32 + 1.18 * flare, 0.5 + 0.6 * flare);
      scSensorRingMat.alpha = Math.min(1, 0.9 + 0.1 * flare);
      scSensorHaloMat.emissiveColor = new Color3(1.4 + 1.4 * flare, 1.15 + 1.15 * flare, 0.42 + 0.58 * flare);
      scSensorHaloMat.alpha = 0.36 + 0.44 * flare;
    } else {
      const pulse = 1 + 0.04 * Math.sin(animT * 2.8);
      scSensorGem.scaling.set(1, 1, 1);
      scSensorRing.scaling.set(pulse, pulse, 1);
      scSensorHalo.scaling.set(pulse, pulse, 1);
    }
    syncBeat4Shutters(false);
    scSensorGem.rotation.y = animT * (shrineGateOpen ? 2.2 : 0.6);

    // 6. Shrine Halo, Smoke Puffs & Darkened Creature proximity (hysteresis 5.8 m enter / 6.2 m leave)
    shrineHalo.mat.alpha = 0.38 + 0.1 * Math.sin(animT * 2.4);
    updateSmokePuffs(dt);
    const pLx = p.x - OX;
    const pLz = p.z - OZ;
    const nearR = darkenedNearCount > 0 ? DARKENED_NEAR_EXIT_R : DARKENED_NEAR_ENTER_R;
    let nearCount = 0;
    let sumLx = 0;
    let sumLz = 0;
    const totalDarkenedSources = hushDarkenedSpots.length + creatures.length;
    for (let i = 0; i < totalDarkenedSources; i++) {
      let lx: number;
      let lz: number;
      if (i < hushDarkenedSpots.length) {
        lx = hushDarkenedSpots[i].lx;
        lz = hushDarkenedSpots[i].lz;
      } else {
        const c = creatures[i - hushDarkenedSpots.length];
        if (c.state !== 'darkened') continue;
        lx = c.wx - OX;
        lz = c.wz - OZ;
      }
      if (Math.hypot(pLx - lx, pLz - lz) <= nearR) {
        nearCount++;
        sumLx += lx;
        sumLz += lz;
      }
    }
    darkenedNearCount = nearCount;
    if (nearCount > 0) {
      darkenedNearAt = [sumLx / nearCount, sumLz / nearCount];
    }
    if (shrineGateOpen && K.prompts?.state?.id === 'village_beat4_hint') {
      K.prompts.dismiss();
    }

    // 7. 13 Living Creatures AI + Strict Light Canon + Diagonal Bridge Funnel
    const playerNearShrine = Math.hypot(pLx - SHRINE_POS[0], pLz - SHRINE_POS[1]) <= 11.5;

    // Project player onto diagonal bridge axis for funneling
    const pBrS = (pLx - brRampStartX) * brUx + (pLz - brRampStartZ) * brUz;
    const pBrLat = Math.abs(-(pLx - brRampStartX) * brUz + (pLz - brRampStartZ) * brUx);
    const playerNearBridge = bridgeSolid && pBrS >= -4.0 && pBrS <= brSpanLen + 9.0 && pBrLat <= 6.5;

    let tickRescued = 0;
    let tickLiving = 0;
    let tickFollowing = 0;
    let droppedOffThisTick = false;

    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];

      // Darkened creatures stay permanently frozen & excluded from shadeViolations
      if (c.state === 'darkened') {
        c.inLight = isLitForCreature(c.wx, c.wz);
        continue;
      }

      const stateBefore = c.state;

      // Debug teleport follow when carrying the lantern or pushing cart via instant trigger across > 4 m jump
      if (carried && c.state === 'following' && c.reliedOnCarriedLantern && lanternJumpDist > 4.0) {
        const pullAng = c.spec.followAngle;
        const candX = lantern.wx + Math.sin(pullAng) * Math.min(2.2, c.spec.followDist);
        const candZ = lantern.wz + Math.cos(pullAng) * Math.min(2.2, c.spec.followDist);
        if (canCreatureStandAt(candX, candZ)) {
          c.wx = candX;
          c.wz = candZ;
        }
      } else if (
        lantern.host === 'cart' &&
        c.state === 'waiting_at_lantern' &&
        lanternJumpDist > 4.0 &&
        Math.hypot(oldLanWx - c.wx, oldLanWz - c.wz) <= LANTERN_POOL_R + 0.5
      ) {
        const waitAng = (i / LIVING_CREATURE_SPECS.length) * Math.PI * 2 + 0.4;
        const waitRad = i % 2 === 0 ? 1.45 : 2.1;
        const candX = lantern.wx + Math.cos(waitAng) * waitRad;
        const candZ = lantern.wz + Math.sin(waitAng) * waitRad;
        if (canCreatureStandAt(candX, candZ)) {
          c.wx = candX;
          c.wz = candZ;
        } else if (canCreatureStandAt(lantern.wx, lantern.wz)) {
          c.wx = lantern.wx;
          c.wz = lantern.wz;
        }
      }

      const distToFoto = Math.hypot(p.x - c.wx, p.z - c.wz);
      const distToLantern = Math.hypot(lantern.wx - c.wx, lantern.wz - c.wz);

      // State transitions
      if (c.state === 'at_post') {
        // Strict canon: leave post ONLY while Foto actively carries the lantern and its pool reaches them
        if (carried && distToLantern <= LANTERN_POOL_R && distToFoto <= 5.5) {
          c.state = 'following';
          if (K.sfx) K.sfx('mote');
          emitSparkBurst(c.wx, surfaceYAt(c.wx - OX, c.wz - OZ) + 0.6, c.wz, 8);
        }
      } else if (c.state === 'following') {
        if (
          playerNearShrine &&
          (distToFoto <= 18.0 || Math.hypot(c.wx - (OX + SHRINE_POS[0]), c.wz - (OZ + SHRINE_POS[1])) <= 18.0)
        ) {
          c.state = 'at_shrine';
          if (K.sfx) K.sfx('mote');
        } else if (!carried) {
          c.state = 'waiting_at_lantern';
        }
      } else if (c.state === 'waiting_at_lantern') {
        const wasAtPickedLantern =
          !prevCarried && lanternJumpDist <= 4.0 && Math.hypot(oldLanWx - c.wx, oldLanWz - c.wz) <= LANTERN_POOL_R + 1.0;
        if (playerNearShrine && distToFoto <= 14.0) {
          c.state = 'at_shrine';
        } else if (carried && (distToLantern <= LANTERN_POOL_R + 1.0 || wasAtPickedLantern)) {
          c.state = 'following';
        }
      }

      // Movement & wordless animation
      let moved = 0;
      if (c.state === 'at_post') {
        c.yaw = Math.atan2(p.x - c.wx, p.z - c.wz);
      } else if (c.state === 'following') {
        const cLx = c.wx - OX;
        const cLz = c.wz - OZ;
        const cBrS = (cLx - brRampStartX) * brUx + (cLz - brRampStartZ) * brUz;
        const cOnBridge = isOnSolidBridgeDeck(cLx, cLz, 0.2);

        let tx: number;
        let tz: number;
        if (playerNearBridge || cOnBridge) {
          // Funnel cleanly along diagonal bridge axis (-13,1)->(-6,13) and the RD14 exit lane (x = -6, z 13..22.5)
          const laneOff = ((i % 3) - 1) * 0.72;
          if (
            !cOnBridge &&
            cBrS < -0.5 &&
            pBrS > cBrS &&
            Math.hypot(cLx - BRIDGE_SW_STAGE[0], cLz - BRIDGE_SW_STAGE[1]) > 0.9
          ) {
            // Still on the SW bank and Foto is ahead toward the NE: go around the north end of ravine cliff e7k0 via the staging point
            tx = OX + BRIDGE_SW_STAGE[0];
            tz = OZ + BRIDGE_SW_STAGE[1];
          } else if (pBrS > brSpanLen - 0.5 && cBrS >= brSpanLen - 2.0) {
            // Guide smoothly north along the RD14 exit lane (x = -6) onto +6 West
            tx = OX - 6.0 + laneOff * 0.35;
            tz = p.z - 0.9 - (i % 4) * 0.45;
          } else if (pBrS < 0.0 && pBrS <= cBrS) {
            // NE -> SW return, Foto is on/past the SW exit: never aim along the axis behind the SW mouth (that lands inside ravine cliff e7k0)
            if (cOnBridge && cBrS > 1.2) {
              // Still on the bridge, far from the SW mouth: funnel down the bridge centerline toward the SW mouth (never s < 0)
              const targetS = clamp(pBrS + 0.6 + (i % 4) * 0.35, 0.0, brSpanLen);
              tx = OX + brRampStartX + brUx * targetS;
              tz = OZ + brRampStartZ + brUz * targetS;
            } else if (!cOnBridge && cBrS <= -1.0) {
              // Already past the SW mouth on the SW bank: follow Foto directly
              const ang = pFace + c.spec.followAngle;
              tx = p.x + Math.sin(ang) * c.spec.followDist;
              tz = p.z + Math.cos(ang) * c.spec.followDist;
              if (!canCreatureStandAt(tx, tz)) {
                tx = lantern.wx;
                tz = lantern.wz;
              }
            } else {
              // At/near the SW mouth (incl. stopped on the SW abutment, s >= -2.5 counts as on bridge): go around the NW side of e7k0 via the staging point
              tx = OX + BRIDGE_SW_STAGE[0];
              tz = OZ + BRIDGE_SW_STAGE[1];
            }
          } else {
            const targetS = clamp(pBrS - 1.1 - (i % 5) * 0.45, -5.0, brSpanLen + 0.4);
            tx = OX + brRampStartX + brUx * targetS - brUz * laneOff;
            tz = OZ + brRampStartZ + brUz * targetS + brUx * laneOff;
          }
        } else {
          const ang = pFace + c.spec.followAngle;
          tx = p.x + Math.sin(ang) * c.spec.followDist;
          tz = p.z + Math.cos(ang) * c.spec.followDist;
          if (!canCreatureStandAt(tx, tz)) {
            tx = lantern.wx;
            tz = lantern.wz;
          }
        }
        const speed = carried ? (distToLantern > 2.4 ? 10.2 : 6.8) : 5.6;
        moved = stepCreatureSafely(c, tx, tz, speed * dt, dt);
      } else if (c.state === 'waiting_at_lantern') {
        // Stay huddled safely inside the parked / brazier / cart-carried / beacon light ring
        const inBeacon = beaconLit && Math.hypot(c.wx - beaconWx, c.wz - beaconWz) <= BEACON_SAFE_R - 0.5;
        if (!inBeacon || distToLantern <= LANTERN_POOL_R + 1.5) {
          const waitAng = (i / LIVING_CREATURE_SPECS.length) * Math.PI * 2 + 0.4;
          const waitRad = i % 2 === 0 ? 1.25 : 2.1;
          let tx = lantern.wx + Math.cos(waitAng) * waitRad;
          let tz = lantern.wz + Math.sin(waitAng) * waitRad;
          if (!canCreatureStandAt(tx, tz)) {
            tx = lantern.wx;
            tz = lantern.wz;
          }
          const spd = lantern.host === 'cart' ? (distToLantern > 2.4 ? 9.5 : 7.0) : 4.6;
          moved = stepCreatureSafely(c, tx, tz, spd * dt, dt);
        }
        if (moved < 0.005) c.yaw = Math.atan2(p.x - c.wx, p.z - c.wz);
      } else if (c.state === 'at_shrine') {
        const cLx = c.wx - OX;
        const cLz = c.wz - OZ;
        const doorX = SHRINE_POS[0];
        const doorOutZ = SHRINE_POS[1] - 6.2; // 29.8, cleanly south of the south piers (z = 30.22..31.08)
        const doorInZ = SHRINE_POS[1] - 3.8; // 32.2, cleanly inside the south doorway interior
        const inShrineInterior =
          cLx > SHRINE_POS[0] - 6.1 &&
          cLx < SHRINE_POS[0] + 6.1 &&
          cLz >= SHRINE_POS[1] - 4.4 &&
          cLz <= SHRINE_POS[1] + 5.0;

        // Clear waypoint chain: (rear/side corner if needed) -> outside south door -> inside south door -> interior bowl
        let tx = OX + c.spec.bowlStand[0];
        let tz = OZ + c.spec.bowlStand[1];
        if (!inShrineInterior) {
          if (cLz < SHRINE_POS[1] - 4.4 && Math.abs(cLx - doorX) <= 2.3) {
            // Aligned with the 6.4 m open south doorway -> step inside
            tx = OX + doorX;
            tz = OZ + doorInZ;
          } else if (cLz > SHRINE_POS[1] + 5.0 && Math.abs(cLx - doorX) < 7.2) {
            // Behind the north wall -> route around nearer rear corner (stays within SHRINE_SAFE_R)
            tx = OX + (cLx <= doorX ? SHRINE_POS[0] - 7.2 : SHRINE_POS[0] + 7.2);
            tz = OZ + SHRINE_POS[1] + 5.9;
          } else if (cLz >= SHRINE_POS[1] - 6.2) {
            // Beside west/east wall -> route to nearer south front corner (stays within SHRINE_SAFE_R)
            tx = OX + (cLx <= doorX ? SHRINE_POS[0] - 6.8 : SHRINE_POS[0] + 6.8);
            tz = OZ + SHRINE_POS[1] - 6.4;
          } else {
            // South of the shrine -> converge on outside south door waypoint
            tx = OX + doorX;
            tz = OZ + doorOutZ;
          }
        }
        moved = stepCreatureSafely(c, tx, tz, 6.2 * dt, dt);
        if (moved < 0.01) {
          c.yaw = Math.atan2(OX + c.spec.bowl[0] - c.wx, OZ + c.spec.bowl[1] - c.wz);
        }
      }

      c.reliedOnCarriedLantern = carried && c.state === 'following';

      const lx = c.wx - OX;
      const lz = c.wz - OZ;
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

      // Per-tick shade check & smoke-and-darken shade failure
      c.inLight = isLitForCreature(c.wx, c.wz);
      let darkenedNow = false;
      if (c.state !== 'at_shrine') {
        if (!c.inLight) {
          c.unlitSec += dt;
          if (c.unlitSec >= UNLIT_DARKEN_SEC) {
            darkenCreature(c);
            darkenedNow = true;
          } else {
            shadeViolations++;
          }
        } else {
          c.unlitSec = 0;
        }
      } else {
        c.unlitSec = 0;
      }

      if (!darkenedNow) tickLiving++;
      if (c.state === 'at_shrine') {
        tickRescued++;
        if (stateBefore !== 'at_shrine') droppedOffThisTick = true;
      } else if (c.state === 'following') {
        tickFollowing++;
      }
    }

    // Shrine hearth interact prompt when >= 1 rescued and living companions remain outside (never triggers accidentally on drop-off)
    const canPartialFinish = tickRescued >= 1 && tickRescued < tickLiving && tickFollowing === 0 && !droppedOffThisTick;
    shrineFinishInter.pos.set(shrineWx, canPartialFinish ? shrineWy + 0.9 : -1e4, shrineWz);

    prevCarried = carried;
    syncDynamicLamps();
  }

  // ========================================================================= 16. Reset, Light, Hints & Debug API

  function reset(): void {
    // Lantern back to hook post
    placeLanternAt('hook', hookWx, hookWy, hookWz, hookWy + 1.02);
    lanGrp.position.set(hookWx - 0.35, hookWy + 1.02, hookWz);
    syncLanternHalo(true);
    lanInter.pos.set(hookWx, hookWy + 0.9, hookWz);
    prevLanWx = hookWx;
    prevLanWz = hookWz;
    prevCarried = false;
    darkenedNearCount = 0;
    darkenedNearAt = [HUSH_POST_POS[0], HUSH_POST_POS[1]];

    // Beat 1 reset
    prism1Idx = 0;
    prism1CurYaw = prism1.yawAngles[0];
    prism1.setYaw(prism1CurYaw);
    beaconLit = false;
    b1Flame.setEnabled(false);
    b1Halo.mesh.setEnabled(false);
    beaconLamp.r = 0;
    beamBrazierToP1.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    beamP1Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);

    // Beat 2 reset
    cartProgress = 0;
    cartTargetProgress = 0;
    trenchShutterOpen = false;
    trenchShutterFrac = 0;
    trenchLamp.r = 0;
    lampsDirty = true;
    syncCartAndTrench();

    // Beat 3 reset
    prism2Idx = 0;
    prism2CurYaw = prism2.yawAngles[0];
    prism2.setYaw(prism2CurYaw);
    bridgeLocked = false;
    bridgeSolid = false;
    beamBeaconToP2.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    beamP2Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    syncBridgeState(false);

    // Beat 4 reset
    prism3Idx = 0;
    prism3CurYaw = prism3.yawAngles[0];
    prism3.setYaw(prism3CurYaw);
    shrineGateOpen = false;
    southShortcutOpen = false;
    beat4ShutterFrac = 0;
    scSensorFlareT = 0;
    scSensorGem.scaling.set(1, 1, 1);
    scSensorRing.scaling.set(1, 1, 1);
    scSensorHalo.scaling.set(1, 1, 1);
    beamLP5ToP3.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    beamP3Out.setEndpoints(false, 0, 0, 0, 0, 0, 0);
    if (w.sw) {
      w.sw[2] = 0;
      w.sw[3] = 0;
    }
    syncBeat4Shutters(false);

    // Reset all 13 living creatures (including any darkened) & smoke puffs
    shrineFinishInter.pos.set(shrineWx, -1e4, shrineWz);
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
      c.steerSide = 0;
      c.steerHoldT = 0;
      c.body.material = c.coatMat;
      c.tail.material = c.glowTuftMat;
      c.root.position.set(c.wx, surfaceYAt(c.spec.spawn[0], c.spec.spawn[1]), c.wz);
      c.root.rotation.y = 0;
      c.bodyGrp.position.set(0, 0, 0);
      c.bodyGrp.rotation.set(0, 0, 0);
    }

    lampsDirty = true;
    postLightsSynced = true;
    disablePostLampLights();
    syncDynamicLamps();
  }

  function lightAt(p: Vector3): number {
    const lx = p.x - OX;
    const lz = p.z - OZ;
    if (isOnSolidBridgeDeck(lx, lz, 0.4)) return 0.95;
    if (beaconLit && Math.hypot(lx - BEACON_POS[0], lz - BEACON_POS[1]) <= BEACON_SAFE_R) return 0.95;
    if (Math.hypot(lx - SHRINE_POS[0], lz - SHRINE_POS[1]) <= SHRINE_SAFE_R) return 0.95;
    return 0;
  }

  function speedMul(): number {
    return lantern.host === 'carried' ? LANTERN_CARRY_SPEED_MUL : 1;
  }

  function getWorldBubble(): EscortWorldBubble | null {
    if (darkenedNearCount === 0) return null;
    const text =
      darkenedNearCount === 1
        ? 'It is darkened. There is nothing you can do for it now.'
        : 'They are darkened. There is nothing you can do for them now.';
    return {
      id: 'darkened_proximity',
      text,
      at: darkenedNearAt,
      yOff: 1.6,
      tone: 'info',
    };
  }

  function nearestHint(p: Vector3): string {
    for (let i = 0; i < creatures.length; i++) {
      if (creatures[i].state === 'darkened') return DARKENED_HINT_TEXT;
    }
    const L = K.ctl;
    const isTouch = !!L?.touch;
    const useInline = isTouch ? `(${L.act} ${L.use})` : `[${L?.use || 'F'}]`;
    const lx = p.x - OX;
    const lz = p.z - OZ;
    if (lz < -16) {
      return lantern.host === 'hook'
        ? isTouch
          ? `${L.act} ${L.use}: pick up the Carryable Lantern in Lantern Court.`
          : `[${L?.use || 'F'}] Pick up the Carryable Lantern in Lantern Court.`
        : 'Lead creatures along the lower loop to the Sunken Beacon Courtyard or the East Shade-Cart Trench.';
    }
    if (lz < 6) {
      if (lx < 0) {
        return beaconLit
          ? 'Reclamation Beacon lit! Bounce its beam through Prism 2 to lock the Light-Solid Bridge.'
          : `Park the lantern in the courtyard brazier ${useInline}, climb the ramp to the rim, and aim Prism 1 at the Beacon.`;
      }
      return trenchShutterOpen
        ? 'Trench Shutter open — gather the companions ahead and head for Upper Bell Court.'
        : `Dock the lantern in the Shade-Cart cradle ${useInline} and push it up the rail to trip the shutter.`;
    }
    if (lz < 26) {
      if (shrineGateOpen) {
        return 'The Shrine Gate is open! Gather all 13 companions (use the south ledge shortcut) and take the ramp up to the Light Shrine.';
      }
      if (bridgeLocked || bridgeSolid) {
        return `Aim Prism 3 ${useInline} at the relay sensor in the divider wall to open the Shrine Gate and the south ledge shortcut.`;
      }
      if (lx >= 0 && !trenchShutterOpen) {
        return `Dock the lantern in the Shade-Cart cradle ${useInline} and push it up the rail to trip the shutter.`;
      }
      if (!beaconLit) {
        return `Park the lantern in the courtyard brazier ${useInline}, climb the ramp to the rim, and aim Prism 1 at the Beacon.`;
      }
      return 'Reclamation Beacon lit! Bounce its beam through Prism 2 to lock the Light-Solid Bridge.';
    }
    return 'Lead all 13 companions into the Light Shrine beneath the Great Tree.';
  }

  function isSafeRespawnLocal(lx: number, lz: number): boolean {
    if (walkablePoly && (!pointInPoly(lx, lz, walkablePoly) || distToPolyEdge(lx, lz, walkablePoly) < 0.6)) {
      return false;
    }
    if (pointInPoly(lx, lz, RAVINE_POLY)) return false;
    const gy = gAt(lx, lz);
    if (gy < -0.5) return false;
    if (isBlockedBySolidCollider(OX + lx, gy, OZ + lz)) return false;
    return true;
  }

  function resolveSafeRespawn(cp: LampEntry): { x: number; y: number; z: number } | null {
    const origX = cp.pos.x;
    const origZ = cp.pos.z;
    const ro = cp.respawn || [1.6, 1.6];
    const candLx = origX + ro[0] - OX;
    const candLz = origZ + ro[1] - OZ;

    const lanLx = lantern.wx - OX;
    const lanLz = lantern.wz - OZ;
    const lanGroundUnsafe =
      gAt(lanLx, lanLz) < -0.5 ||
      pointInPoly(lanLx, lanLz, RAVINE_POLY) ||
      (!!walkablePoly && !pointInPoly(lanLx, lanLz, walkablePoly));
    const lanternStranded = lantern.host === 'ground' && lanGroundUnsafe;
    if (lanternStranded) {
      placeLanternAt('hook', hookWx, hookWy, hookWz, hookWy + 1.02);
      syncAllPuzzles();
      syncDynamicLamps();
    }

    const cpSafe =
      isSafeRespawnLocal(candLx, candLz) &&
      (cp !== lanLamp || (!lanternStranded && !lanGroundUnsafe && isSafeRespawnLocal(origX - OX, origZ - OZ)));
    if (cpSafe) return null;

    const fixedLamps = (w.lamps || [])
      .filter((l) => l !== lanLamp && l.r > 0.01)
      .sort((a, b) => Math.hypot(a.pos.x - origX, a.pos.z - origZ) - Math.hypot(b.pos.x - origX, b.pos.z - origZ));

    for (const lamp of fixedLamps) {
      const lLx = lamp.pos.x - OX;
      const lLz = lamp.pos.z - OZ;
      const lro = lamp.respawn || [1.6, 1.6];
      const toCenterLen = Math.hypot(-lLx, -lLz) || 1;
      const cands: Vec2Tuple[] = [
        [lLx + lro[0], lLz + lro[1]],
        [lLx + (-lLx / toCenterLen) * 1.6, lLz + (-lLz / toCenterLen) * 1.6],
        [lLx, lLz + 1.6],
        [lLx, lLz - 1.6],
        [lLx + 1.6, lLz],
        [lLx - 1.6, lLz],
        [lLx, lLz],
      ];
      for (const [tx, tz] of cands) {
        if (isSafeRespawnLocal(tx, tz)) {
          return { x: OX + tx, y: gAt(tx, tz), z: OZ + tz };
        }
      }
    }

    const fb = w.startLamp || w.lamps?.[0];
    if (fb) {
      const fx = fb.pos.x - OX;
      const fz = fb.pos.z - OZ;
      return { x: OX + fx, y: gAt(fx, fz), z: OZ + fz };
    }
    return { x: OX + 43, y: gAt(43, -43), z: OZ - 43 };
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
        carried: lantern.host === 'carried',
        pos: [+(lantern.wx - OX).toFixed(2), +(lantern.wz - OZ).toFixed(2)],
      },
      creatures: cList,
      puzzles: {
        brazierLoaded: lantern.host === 'brazier',
        prism1Aimed: prism1Idx === 1,
        beaconLit,
        cartLanternDocked: lantern.host === 'cart',
        cartProgress: +cartProgress.toFixed(3),
        trenchShutterOpen,
        ravineSocketLoaded: lantern.host === 'ravine_socket',
        prism2Aimed: prism2Idx === 1,
        bridgeSolid,
        bridgeLocked,
        prism3Aimed: prism3Idx === 1,
        shortcutShutterOpen: shrineGateOpen,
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
      case 'brazier':
        brazier.inter.use();
        syncDynamicLamps();
        return true;
      case 'prism1':
        prism1.inter.use();
        prism1CurYaw = prism1.yawAngles[prism1Idx];
        prism1.setYaw(prism1CurYaw);
        syncDynamicLamps();
        return true;
      case 'prism2':
        prism2.inter.use();
        prism2CurYaw = prism2.yawAngles[prism2Idx];
        prism2.setYaw(prism2CurYaw);
        syncDynamicLamps();
        return true;
      case 'prism3':
        prism3.inter.use();
        prism3CurYaw = prism3.yawAngles[prism3Idx];
        prism3.setYaw(prism3CurYaw);
        syncDynamicLamps();
        return true;
      case 'cart_dock':
        cartCradleInter.use();
        syncDynamicLamps();
        return true;
      case 'cart_push':
        cartPushInter.use();
        cartProgress = cartTargetProgress;
        syncCartAndTrench();
        if (trenchShutterOpen) trenchShutterFrac = 1;
        syncCartAndTrench();
        syncDynamicLamps();
        return true;
      case 'ravine_socket':
        ravineSocket.inter.use();
        syncDynamicLamps();
        return true;
      case 'trench_shutter':
        trenchShutterOpen = true;
        trenchShutterFrac = 1;
        syncCartAndTrench();
        syncDynamicLamps();
        return true;
      case 'shortcut_shutter':
        return false;
      case 'finish_level':
        shrineFinishInter.use();
        return true;
      default:
        return false;
    }
  }

  // Freeze static escort meshes to cut per-frame world-matrix and picking overhead.
  const dynamicRoots = new Set<object>([
    lanGrp,
    cartGrp,
    trGateMesh,
    trShadeSheet,
    trSensorGem,
    scSensorGem,
    scSensorRing,
    scSensorHalo,
    relayConduitMesh,
    ...relayBezelCrystals,
    b1Flame,
    b1Halo.mesh,
    shrineHalo.mesh,
    bridgeDeck,
    bridgeCrystal,
    beamBrazierToP1.mesh,
    beamP1Out.mesh,
    beamBeaconToP2.mesh,
    beamP2Out.mesh,
    beamLP5ToP3.mesh,
    beamP3Out.mesh,
    prism1.gimbal,
    prism2.gimbal,
    prism3.gimbal,
    ...beat4Shutters.map((s) => s.bladeMesh),
  ]);
  for (let i = 0; i < creatures.length; i++) dynamicRoots.add(creatures[i].root);
  for (let i = 0; i < smokePool.length; i++) dynamicRoots.add(smokePool[i].mesh);

  const isDynamicNode = (m: any): boolean => {
    for (let cur = m; cur && cur !== group; cur = cur.parent) {
      if (dynamicRoots.has(cur)) return true;
    }
    return false;
  };

  // Merge static escort meshes by shared material + shadow/vertex signature to cut draw calls well below 200.
  const isNoShadowFlat = (name: string): boolean =>
    name.startsWith('RetCap_') ||
    name.startsWith('ProgWallCap_') ||
    name.startsWith('RavineCap_') ||
    name.startsWith('RavineLedge_') ||
    name.startsWith('BowlRimParapet_') ||
    name.startsWith('LP6CliffParapetCap_') ||
    name.startsWith('YardWallCap_') ||
    name.startsWith('ShortcutWingCap_') ||
    name.startsWith('RampPaving_') ||
    name.startsWith('Street_') ||
    name.startsWith('LampPool_') ||
    name.includes('_Curb_') ||
    name === 'SunkenBowlFloorSlab' ||
    name.startsWith('ForestFloor');

  const shadowRenderList = K.shadowGen?.getShadowMap()?.renderList;
  const shadowCasterSet = new Set<object>(shadowRenderList || []);
  const mergedMatteMat = K.M(0xffffff, { roughness: 0.89, metalness: 0.03 });
  mergedMatteMat.name = 'VillageMatte';
  K.evilTint?.patchLanternPool?.(mergedMatteMat);
  const mergedPavingMat = K.M(0xffffff, { roughness: 0.9, metalness: 0.03 });
  mergedPavingMat.name = 'VillagePaving';
  mergedPavingMat.zOffset = -1;
  mergedPavingMat.zOffsetUnits = -4;
  K.evilTint?.patchLanternPool?.(mergedPavingMat);
  const mergedPavingByUnits = new Map<number, any>([[-4, mergedPavingMat]]);
  const getMergedPavingMat = (units: number): any => {
    let pm = mergedPavingByUnits.get(units);
    if (!pm) {
      pm = K.M(0xffffff, { roughness: 0.9, metalness: 0.03 });
      pm.name = `VillagePaving_u${units}`;
      pm.zOffset = -1;
      pm.zOffsetUnits = units;
      K.evilTint?.patchLanternPool?.(pm);
      mergedPavingByUnits.set(units, pm);
    }
    return pm;
  };

  const bakeUniformVertexColor = (m: Mesh, col: Color3): void => {
    const nVerts = m.getTotalVertices();
    if (nVerts <= 0) return;
    const cols = new Float32Array(nVerts * 4);
    for (let i = 0; i < nVerts; i++) {
      cols[i * 4] = col.r;
      cols[i * 4 + 1] = col.g;
      cols[i * 4 + 2] = col.b;
      cols[i * 4 + 3] = 1;
    }
    m.setVerticesData('color', cols, false);
  };

  const isMergeableMattePBR = (mat: any): boolean => {
    if (!mat || mat.albedoColor == null || mat.metallic == null || mat.roughness == null) return false;
    if (mat.albedoTexture || mat.bumpTexture || mat.diffuseTexture || mat.emissiveTexture) return false;
    if (mat.metallic > 0.1 || mat.roughness < 0.78) return false;
    const em = mat.emissiveColor;
    if (em && em.r + em.g + em.b > 0.01 && (mat.emissiveIntensity ?? 1) > 0.01) return false;
    return true;
  };

  const staticBuckets = new Map<string, { mat: any; isFlat: boolean; anyCast: boolean; list: Mesh[] }>();
  const matIds = new Map<object, number>();
  let nextMatId = 1;

  for (const m of group.getChildMeshes(false)) {
    if (isDynamicNode(m)) continue;
    if (!(m instanceof Mesh)) continue;
    if (m.isDisposed() || !m.isEnabled(false) || !m.isVisible || m.visibility !== 1) continue;
    if (m.getTotalVertices() === 0) continue;
    if ((m.thinInstanceCount ?? 0) > 0) continue;
    if (m.billboardMode !== 0 || m.hasVertexAlpha) continue;
    if (m.name === 'lampGlowSp' || m.name.startsWith('LampPool_') || m.name.includes('Halo')) continue;
    const rawMat: any = m.material;
    if (!rawMat) continue;
    if (rawMat.alpha !== undefined && rawMat.alpha < 1) continue;
    if (typeof rawMat.needAlphaBlending === 'function' && rawMat.needAlphaBlending()) continue;
    if (rawMat.alphaMode === Constants.ALPHA_ADD) continue;

    const isFlat = isNoShadowFlat(m.name);
    if (isFlat && shadowCasterSet.has(m)) {
      K.removeShadowCaster(m, false);
      shadowCasterSet.delete(m);
    }

    let mat = rawMat;
    if (isMergeableMattePBR(rawMat)) {
      bakeUniformVertexColor(m, rawMat.albedoColor);
      mat = rawMat.zOffset === -1 ? getMergedPavingMat(rawMat.zOffsetUnits ?? -4) : mergedMatteMat;
      m.material = mat;
    }

    // Untextured village materials don't need UVs; removing UVs lets boxGeo and custom VertexData merge cleanly.
    const textured = !!(mat.albedoTexture || mat.bumpTexture || mat.diffuseTexture || mat.emissiveTexture);
    if (!textured && m.isVerticesDataPresent('uv')) {
      m.removeVerticesData('uv');
    }

    const casts = !isFlat && shadowCasterSet.has(m);
    let mid = matIds.get(mat);
    if (!mid) {
      mid = nextMatId++;
      matIds.set(mat, mid);
    }
    const hasUV = textured && m.isVerticesDataPresent('uv') ? 1 : 0;
    const hasColor = m.isVerticesDataPresent('color') ? 1 : 0;
    const key = `${mid}:${isFlat ? 1 : 0}:${hasUV}:${hasColor}`;
    let bucket = staticBuckets.get(key);
    if (!bucket) {
      bucket = { mat, isFlat, anyCast: false, list: [] };
      staticBuckets.set(key, bucket);
    }
    if (casts) bucket.anyCast = true;
    bucket.list.push(m);
  }

  for (const { mat, isFlat, anyCast, list } of staticBuckets.values()) {
    if (list.length < 2) continue;
    let keepAlwaysActive = false;
    const origCasters: Mesh[] = [];
    for (const m of list) {
      if (m.alwaysSelectAsActiveMesh) keepAlwaysActive = true;
      m.computeWorldMatrix(true);
      if (shadowCasterSet.has(m)) {
        origCasters.push(m);
        K.removeShadowCaster(m, false);
      }
    }
    const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false);
    if (!merged) {
      for (const m of origCasters) K.addShadowCaster(m, false);
      continue;
    }
    merged.name = `VillageStatic_${mat.name || 'mat'}`;
    merged.parent = group;
    merged.receiveShadows = true;
    merged.isPickable = false;
    if (keepAlwaysActive) merged.alwaysSelectAsActiveMesh = true;
    if (!isFlat && anyCast) K.addShadowCaster(merged, false);
    merged.freezeWorldMatrix();
  }

  // Post-merge vertex-lift pass: densify and raise glowing guide strips cleanly above topmost walkable surfaces.
  (() => {
    const stripMeshes: Mesh[] = [];
    for (const m of group.getChildMeshes(false)) {
      if (m instanceof Mesh && (m.name === 'RelayDividerConduit' || m.name === 'ShrineGuideTrim')) {
        stripMeshes.push(m);
      }
    }
    if (stripMeshes.length === 0) return;

    let stripMinX = Infinity;
    let stripMaxX = -Infinity;
    let stripMinZ = Infinity;
    let stripMaxZ = -Infinity;
    for (const strip of stripMeshes) {
      const p = strip.getVerticesData('position');
      if (!p) continue;
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i];
        const z = p[i + 2];
        if (x < stripMinX) stripMinX = x;
        if (x > stripMaxX) stripMaxX = x;
        if (z < stripMinZ) stripMinZ = z;
        if (z > stripMaxZ) stripMaxZ = z;
      }
    }
    stripMinX -= 0.5;
    stripMaxX += 0.5;
    stripMinZ -= 0.5;
    stripMaxZ += 0.5;

    const ensureWorldMatrix = (node: any): void => {
      if (node.parent) ensureWorldMatrix(node.parent);
      node.computeWorldMatrix(true);
    };

    const isLocalEnabled = (node: any): boolean => {
      for (let cur = node; cur && cur !== w.group; cur = cur.parent) {
        if (typeof cur.isEnabled === 'function' && !cur.isEnabled(false)) return false;
      }
      return true;
    };

    interface SurfaceTri {
      ax: number;
      ay: number;
      az: number;
      v0x: number;
      v0z: number;
      dy1: number;
      v1x: number;
      v1z: number;
      dy2: number;
      invDet: number;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      isMatte: boolean;
    }

    const tris: SurfaceTri[] = [];
    for (const sm of scene.meshes) {
      if (!(sm instanceof Mesh) || sm.isDisposed() || !isLocalEnabled(sm)) continue;
      const nm = sm.name;
      if (
        nm === 'RelayDividerConduit' ||
        nm === 'ShrineGuideTrim' ||
        nm.startsWith('Creature') ||
        nm === 'lampGlowSp' ||
        nm.includes('Bollard')
      ) {
        continue;
      }
      const isMatte = nm === 'VillageStatic_VillageMatte';
      const isSurface =
        nm === 'GroundedTerrain' ||
        nm.includes('Paving') ||
        nm.startsWith('Street_') ||
        nm.startsWith('LampPool_') ||
        nm === 'ShrineSanctuaryHalo' ||
        nm === 'ShrineSanctuaryHalo_disc' ||
        isMatte;
      if (!isSurface) continue;

      const pos = sm.getVerticesData('position');
      const idx = sm.getIndices();
      if (!pos || !idx || idx.length < 3) continue;

      ensureWorldMatrix(sm);
      const wm = sm.getWorldMatrix().m;
      const m0 = wm[0], m1 = wm[1], m2 = wm[2];
      const m4 = wm[4], m5 = wm[5], m6 = wm[6];
      const m8 = wm[8], m9 = wm[9], m10 = wm[10];
      const m12 = wm[12], m13 = wm[13], m14 = wm[14];

      const worldPos = new Float32Array(pos.length);
      let mMinX = Infinity;
      let mMaxX = -Infinity;
      let mMinZ = Infinity;
      let mMaxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const vx = pos[i];
        const vy = pos[i + 1];
        const vz = pos[i + 2];
        const wx = vx * m0 + vy * m4 + vz * m8 + m12;
        const wy = vx * m1 + vy * m5 + vz * m9 + m13;
        const wz = vx * m2 + vy * m6 + vz * m10 + m14;
        worldPos[i] = wx;
        worldPos[i + 1] = wy;
        worldPos[i + 2] = wz;
        if (wx < mMinX) mMinX = wx;
        if (wx > mMaxX) mMaxX = wx;
        if (wz < mMinZ) mMinZ = wz;
        if (wz > mMaxZ) mMaxZ = wz;
      }
      if (mMaxX < stripMinX || mMinX > stripMaxX || mMaxZ < stripMinZ || mMinZ > stripMaxZ) continue;

      for (let t = 0; t + 2 < idx.length; t += 3) {
        const i0 = idx[t] * 3;
        const i1 = idx[t + 1] * 3;
        const i2 = idx[t + 2] * 3;
        const ax = worldPos[i0], ay = worldPos[i0 + 1], az = worldPos[i0 + 2];
        const bx = worldPos[i1], by = worldPos[i1 + 1], bz = worldPos[i1 + 2];
        const cx = worldPos[i2], cy = worldPos[i2 + 1], cz = worldPos[i2 + 2];
        const tMinX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
        const tMaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
        const tMinZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
        const tMaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
        if (tMaxX < stripMinX || tMinX > stripMaxX || tMaxZ < stripMinZ || tMinZ > stripMaxZ) continue;

        const v0x = bx - ax;
        const v0z = bz - az;
        const v1x = cx - ax;
        const v1z = cz - az;
        const det = v0x * v1z - v1x * v0z;
        if (Math.abs(det) < 1e-10) continue;

        const dy1 = by - ay;
        const dy2 = cy - ay;
        if (isMatte) {
          const nx = dy1 * v1z - v0z * dy2;
          const ny = -det;
          const nz = v0x * dy2 - dy1 * v1x;
          const nLen = Math.hypot(nx, ny, nz);
          if (nLen < 1e-8 || Math.abs(ny) < 0.7 * nLen) continue;
        }

        tris.push({
          ax, ay, az,
          v0x, v0z, dy1,
          v1x, v1z, dy2,
          invDet: 1 / det,
          minX: tMinX, maxX: tMaxX,
          minZ: tMinZ, maxZ: tMaxZ,
          isMatte,
        });
      }
    }

    const topSurfaceAt = (wx: number, wz: number, curY: number): number => {
      let best = -Infinity;
      const maxY = curY + 0.6;
      const matteMaxY = gAt(wx - OX, wz - OZ) + 0.6;
      for (let ti = 0; ti < tris.length; ti++) {
        const tri = tris[ti];
        if (wx < tri.minX - 1e-4 || wx > tri.maxX + 1e-4 || wz < tri.minZ - 1e-4 || wz > tri.maxZ + 1e-4) continue;
        const dx = wx - tri.ax;
        const dz = wz - tri.az;
        const u = (dx * tri.v1z - tri.v1x * dz) * tri.invDet;
        const v = (tri.v0x * dz - dx * tri.v0z) * tri.invDet;
        if (u >= -1e-5 && v >= -1e-5 && u + v <= 1 + 1e-5) {
          const y = tri.ay + u * tri.dy1 + v * tri.dy2;
          if (y <= maxY && (!tri.isMatte || y <= matteMaxY) && y > best) {
            best = y;
          }
        }
      }
      return best;
    };

    const SUB = 3; // 2 evenly spaced in-between rows per ~0.45 m segment (~0.15 m row spacing)
    for (const strip of stripMeshes) {
      const rawPos = strip.getVerticesData('position');
      if (!rawPos || rawPos.length < 12) continue;
      const origRows = Math.floor(rawPos.length / 6);
      const newRows = (origRows - 1) * SUB + 1;
      const newPos = new Float32Array(newRows * 6);
      let ptr = 0;
      for (let i = 0; i < origRows - 1; i++) {
        const b0 = i * 6;
        const b1 = (i + 1) * 6;
        const steps = i === origRows - 2 ? SUB : SUB - 1;
        for (let s = 0; s <= steps; s++) {
          const t = s / SUB;
          for (let k = 0; k < 6; k++) {
            newPos[ptr++] = lerp(rawPos[b0 + k], rawPos[b1 + k], t);
          }
        }
      }

      for (let r = 0; r < newRows; r++) {
        const b = r * 6;
        const lx = newPos[b], ly = newPos[b + 1], lz = newPos[b + 2];
        const rx = newPos[b + 3], ry = newPos[b + 4], rz = newPos[b + 5];
        const topL = topSurfaceAt(lx, lz, ly);
        const topR = topSurfaceAt(rx, rz, ry);
        const nextLy = topL > -Infinity ? Math.max(ly, topL + 0.03) : ly;
        const nextRy = topR > -Infinity ? Math.max(ry, topR + 0.03) : ry;
        let deficit = 0;
        for (const u of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]) {
          const stripY = lerp(nextLy, nextRy, u);
          const topU = topSurfaceAt(lerp(lx, rx, u), lerp(lz, rz, u), stripY);
          if (topU > -Infinity) {
            const d = topU + 0.026 - stripY;
            if (d > deficit) deficit = d;
          }
        }
        newPos[b + 1] = nextLy + deficit;
        newPos[b + 4] = nextRy + deficit;
      }

      // Guard 0.25/0.5/0.75 along both edges and the centre line so the ribbon never dips below 0.022 m over step corners or convex crests.
      for (let r = 0; r < newRows - 1; r++) {
        const r0 = r * 6;
        const r1 = (r + 1) * 6;
        for (const u of [0, 0.5, 1]) {
          const x0 = lerp(newPos[r0], newPos[r0 + 3], u);
          const z0 = lerp(newPos[r0 + 2], newPos[r0 + 5], u);
          const x1 = lerp(newPos[r1], newPos[r1 + 3], u);
          const z1 = lerp(newPos[r1 + 2], newPos[r1 + 5], u);
          for (const f of [0.25, 0.5, 0.75]) {
            const y0 = lerp(newPos[r0 + 1], newPos[r0 + 4], u);
            const y1 = lerp(newPos[r1 + 1], newPos[r1 + 4], u);
            const wx = lerp(x0, x1, f);
            const wy = lerp(y0, y1, f);
            const wz = lerp(z0, z1, f);
            const topF = topSurfaceAt(wx, wz, wy);
            if (topF > -Infinity) {
              const need = topF + 0.022;
              if (wy < need) {
                const deficit = need - wy;
                if (deficit <= 0.01) {
                  newPos[r0 + 1] += deficit;
                  newPos[r0 + 4] += deficit;
                  newPos[r1 + 1] += deficit;
                  newPos[r1 + 4] += deficit;
                } else if (y0 < y1 - 1e-4) {
                  const lift = deficit / (1 - f);
                  newPos[r0 + 1] += lift;
                  newPos[r0 + 4] += lift;
                } else if (y1 < y0 - 1e-4) {
                  const lift = deficit / f;
                  newPos[r1 + 1] += lift;
                  newPos[r1 + 4] += lift;
                } else {
                  newPos[r0 + 1] += deficit;
                  newPos[r0 + 4] += deficit;
                  newPos[r1 + 1] += deficit;
                  newPos[r1 + 4] += deficit;
                }
              }
            }
          }
        }
      }

      const newIdx: number[] = [];
      for (let r = 0; r < newRows - 1; r++) {
        const a = r * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        newIdx.push(a, c, d, a, d, b);
      }

      const vd = new VertexData();
      vd.positions = newPos;
      vd.indices = newIdx;
      computeNormalsVD(vd, false);
      vd.applyToMesh(strip, false);
      strip.refreshBoundingInfo({});
      strip.isPickable = false;
    }
  })();

  // Pass 1B: seat static ground halos above paving top and set depth bias.
  (() => {
    const HALO_PAVE_CLEAR = 0.035;
    const HALO_INTERIOR_CLEAR = 0.03;
    const CELL = 2;
    const haloMeshes: Mesh[] = [];
    for (const m of scene.meshes) {
      if (
        m instanceof Mesh &&
        !m.isDisposed() &&
        /^(LampPool_LP[1-7]|ShrineSanctuaryHalo|BeaconHavenHalo)(_disc)?$/.test(m.name)
      ) {
        haloMeshes.push(m);
      }
    }
    if (haloMeshes.length === 0) return;

    const ensureWorldMatrix = (node: any): void => {
      if (node.parent) ensureWorldMatrix(node.parent);
      node.computeWorldMatrix(true);
    };

    const isLocalEnabled = (node: any): boolean => {
      for (let cur = node; cur && cur !== w.group; cur = cur.parent) {
        if (typeof cur.isEnabled === 'function' && !cur.isEnabled(false)) return false;
      }
      return true;
    };

    interface PaveTri {
      ax: number;
      ay: number;
      az: number;
      v0x: number;
      v0z: number;
      dy1: number;
      v1x: number;
      v1z: number;
      dy2: number;
      invDet: number;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    }

    const tris: PaveTri[] = [];
    const buckets = new Map<number, number[]>();
    const cellKey = (cx: number, cz: number): number => (cx + 131072) * 262144 + (cz + 131072);

    for (const sm of scene.meshes) {
      if (!(sm instanceof Mesh) || sm.isDisposed() || !isLocalEnabled(sm)) continue;
      if (!sm.name.startsWith('VillageStatic_VillagePaving')) continue;
      const pos = sm.getVerticesData('position');
      const idx = sm.getIndices();
      if (!pos || !idx || idx.length < 3) continue;

      ensureWorldMatrix(sm);
      const wm = sm.getWorldMatrix().m;
      const m0 = wm[0], m1 = wm[1], m2 = wm[2];
      const m4 = wm[4], m5 = wm[5], m6 = wm[6];
      const m8 = wm[8], m9 = wm[9], m10 = wm[10];
      const m12 = wm[12], m13 = wm[13], m14 = wm[14];

      const worldPos = new Float64Array(pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        const vx = pos[i];
        const vy = pos[i + 1];
        const vz = pos[i + 2];
        worldPos[i] = vx * m0 + vy * m4 + vz * m8 + m12;
        worldPos[i + 1] = vx * m1 + vy * m5 + vz * m9 + m13;
        worldPos[i + 2] = vx * m2 + vy * m6 + vz * m10 + m14;
      }

      for (let t = 0; t + 2 < idx.length; t += 3) {
        const i0 = idx[t] * 3;
        const i1 = idx[t + 1] * 3;
        const i2 = idx[t + 2] * 3;
        const ax = worldPos[i0], ay = worldPos[i0 + 1], az = worldPos[i0 + 2];
        const bx = worldPos[i1], by = worldPos[i1 + 1], bz = worldPos[i1 + 2];
        const cx = worldPos[i2], cy = worldPos[i2 + 1], cz = worldPos[i2 + 2];
        const v0x = bx - ax;
        const v0z = bz - az;
        const v1x = cx - ax;
        const v1z = cz - az;
        const det = v0x * v1z - v1x * v0z;
        if (Math.abs(det) < 1e-10) continue;

        const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
        const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
        const minZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
        const maxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
        const ti = tris.length;
        tris.push({
          ax, ay, az,
          v0x, v0z, dy1: by - ay,
          v1x, v1z, dy2: cy - ay,
          invDet: 1 / det,
          minX, maxX, minZ, maxZ,
        });
        const gx0 = Math.floor((minX - 1e-4) / CELL);
        const gx1 = Math.floor((maxX + 1e-4) / CELL);
        const gz0 = Math.floor((minZ - 1e-4) / CELL);
        const gz1 = Math.floor((maxZ + 1e-4) / CELL);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const k = cellKey(gx, gz);
            let list = buckets.get(k);
            if (!list) {
              list = [];
              buckets.set(k, list);
            }
            list.push(ti);
          }
        }
      }
    }

    const paveTop = (wx: number, wz: number): number => {
      const list = buckets.get(cellKey(Math.floor(wx / CELL), Math.floor(wz / CELL)));
      if (!list) return -Infinity;
      let best = -Infinity;
      for (let i = 0; i < list.length; i++) {
        const tri = tris[list[i]];
        if (wx < tri.minX - 1e-4 || wx > tri.maxX + 1e-4 || wz < tri.minZ - 1e-4 || wz > tri.maxZ + 1e-4) continue;
        const dx = wx - tri.ax;
        const dz = wz - tri.az;
        const u = (dx * tri.v1z - tri.v1x * dz) * tri.invDet;
        const v = (tri.v0x * dz - dx * tri.v0z) * tri.invDet;
        if (u >= -1e-5 && v >= -1e-5 && u + v <= 1 + 1e-5) {
          const y = tri.ay + u * tri.dy1 + v * tri.dy2;
          if (y > best) best = y;
        }
      }
      return best;
    };

    for (const hm of haloMeshes) {
      const mat: any = hm.material;
      if (mat) {
        mat.zOffset = -2;
        mat.zOffsetUnits = -16;
      }
      const rawPos = hm.getVerticesData('position');
      const idx = hm.getIndices();
      if (!rawPos || !idx || idx.length < 3) continue;

      ensureWorldMatrix(hm);
      const wm = hm.getWorldMatrix().m;
      const m0 = wm[0], m1 = wm[1], m2 = wm[2];
      const m4 = wm[4], m5 = wm[5], m6 = wm[6];
      const m8 = wm[8], m9 = wm[9], m10 = wm[10];
      const m12 = wm[12], m13 = wm[13], m14 = wm[14];

      const worldPos = new Float64Array(rawPos.length);
      for (let i = 0; i < rawPos.length; i += 3) {
        const vx = rawPos[i];
        const vy = rawPos[i + 1];
        const vz = rawPos[i + 2];
        worldPos[i] = vx * m0 + vy * m4 + vz * m8 + m12;
        worldPos[i + 1] = vx * m1 + vy * m5 + vz * m9 + m13;
        worldPos[i + 2] = vx * m2 + vy * m6 + vz * m10 + m14;
      }

      let changed = false;
      for (let i = 0; i < worldPos.length; i += 3) {
        const top = paveTop(worldPos[i], worldPos[i + 2]);
        if (top > -Infinity) {
          const need = top + HALO_PAVE_CLEAR;
          if (worldPos[i + 1] < need) {
            worldPos[i + 1] = need;
            changed = true;
          }
        }
      }

      for (let iter = 0; iter < 3; iter++) {
        let iterChanged = false;
        for (let t = 0; t + 2 < idx.length; t += 3) {
          const i0 = idx[t] * 3;
          const i1 = idx[t + 1] * 3;
          const i2 = idx[t + 2] * 3;
          const ax = worldPos[i0], ay = worldPos[i0 + 1], az = worldPos[i0 + 2];
          const bx = worldPos[i1], by = worldPos[i1 + 1], bz = worldPos[i1 + 2];
          const cx = worldPos[i2], cy = worldPos[i2 + 1], cz = worldPos[i2 + 2];

          let maxDef = 0;
          const topC = paveTop((ax + bx + cx) / 3, (az + bz + cz) / 3);
          if (topC > -Infinity) {
            const d = topC + HALO_INTERIOR_CLEAR - (ay + by + cy) / 3;
            if (d > maxDef) maxDef = d;
          }
          const top01 = paveTop((ax + bx) * 0.5, (az + bz) * 0.5);
          if (top01 > -Infinity) {
            const d = top01 + HALO_INTERIOR_CLEAR - (ay + by) * 0.5;
            if (d > maxDef) maxDef = d;
          }
          const top12 = paveTop((bx + cx) * 0.5, (bz + cz) * 0.5);
          if (top12 > -Infinity) {
            const d = top12 + HALO_INTERIOR_CLEAR - (by + cy) * 0.5;
            if (d > maxDef) maxDef = d;
          }
          const top20 = paveTop((cx + ax) * 0.5, (cz + az) * 0.5);
          if (top20 > -Infinity) {
            const d = top20 + HALO_INTERIOR_CLEAR - (cy + ay) * 0.5;
            if (d > maxDef) maxDef = d;
          }

          if (maxDef > 1e-6) {
            worldPos[i0 + 1] += maxDef;
            worldPos[i1 + 1] += maxDef;
            worldPos[i2 + 1] += maxDef;
            iterChanged = true;
            changed = true;
          }
        }
        if (!iterChanged) break;
      }

      if (changed) {
        const localPos = new Float32Array(rawPos.length);
        for (let i = 0; i < rawPos.length; i += 3) {
          localPos[i] = rawPos[i];
          localPos[i + 1] = worldPos[i + 1] - m13;
          localPos[i + 2] = rawPos[i + 2];
        }
        hm.setVerticesData('position', localPos, false);
        const normals = new Float32Array(localPos.length);
        VertexData.ComputeNormals(localPos, idx, normals, { useRightHandedSystem: false });
        hm.setVerticesData('normal', normals, false);
        hm.refreshBoundingInfo({});
      }
    }
  })();

  for (const m of group.getChildMeshes(false)) {
    if (isDynamicNode(m)) continue;
    m.freezeWorldMatrix();
    m.isPickable = false;
  }

  let disposed = false;
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    K.evilTint?.setLanternPool?.(0, 0, 0, 0);
    if (!shrinePointLight.isDisposed()) shrinePointLight.dispose();
    if (!shrineEntranceLight.isDisposed()) shrineEntranceLight.dispose();
    for (const pt of ownedLights) {
      if (!pt.isDisposed()) pt.dispose();
    }
  }
  group.onDisposeObservable.add(dispose);

  return {
    group,
    tick,
    reset,
    lightAt,
    speedMul,
    nearestHint,
    getWorldBubble,
    resolveSafeRespawn,
    getState,
    trigger,
    dispose,
  };
}
