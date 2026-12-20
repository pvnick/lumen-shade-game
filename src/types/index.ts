import type {
  Scene,
  Engine,
  UniversalCamera,
  Vector3,
  Color3,
  Color4,
  TransformNode,
  Mesh,
  AbstractMesh,
  Material,
  PBRMaterial,
  StandardMaterial,
  ShaderMaterial,
  Texture,
  DirectionalLight,
  HemisphericLight,
  PointLight,
  ShadowGenerator,
  VertexData,
} from '@babylonjs/core';

export type QualityTier = 'high' | 'mobile' | 'low';
export type RawQualityTier = QualityTier;
export type LightStatus = 'sun' | 'dapple' | 'shade' | 'lamp';
export type MechLightStatus = LightStatus | 'antiShade' | 'burning' | 'umbral';
export type GameState = 'start' | 'play' | 'paused' | 'dead' | 'levelwon' | 'won';

export type Vec2Tuple = [number, number];
export type Vec3Tuple = [number, number, number];
export type RectXZ = [number, number, number, number];

export interface BoxCollider {
  x: number;
  z: number;
  y0: number;
  y1: number;
  hw: number;
  hd: number;
  c: number;
  s: number;
  thin?: boolean;
  lip?: boolean;
  noCam?: boolean;
  surface?: string;
  water?: boolean;
  gap?: boolean;
  id?: string;
  [k: string]: any;
}

export interface BoxOccluder extends BoxCollider {
  type: 'box';
  t: number;
}

export interface SphereOccluder {
  type: 'sph';
  x: number;
  y: number;
  z: number;
  r: number;
  sy: number;
  t: number;
}

export type Occluder = BoxOccluder | SphereOccluder;

export interface CylCollider {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  climb?: boolean;
  climbTop: number;
  surface?: string;
  noCam?: boolean;
}

export interface RampCollider {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  ux: number;
  uz: number;
  len: number;
  hw: number;
  dy: number;
  surface: string;
}

export interface LampEntry {
  pos: Vector3;
  r: number;
  group: TransformNode;
  light: PointLight;
  name: string;
  respawn?: Vec2Tuple;
  ward?: Mesh | null;
  [k: string]: any;
}

export interface Interactable {
  pos: Vector3;
  r: number;
  label: () => string;
  use: () => void;
  say?: () => string;
  [k: string]: any;
}

export interface PlayerState {
  pos: Vector3;
  vel: Vector3;
  r: number;
  h: number;
  ground: boolean;
  jumps: number;
  coyote: number;
  climbing: boolean;
  touchClimb: CylCollider | null;
  face: number;
}

export interface WorldRules {
  shade: number;
  night: number;
  dapple: number;
  sun: number;
  wall?: number;
  evil?: number;
  [k: string]: any;
}

export interface WorldTheme {
  skyTop?: Color3 | number;
  skyHor?: Color3 | number;
  fog?: Color3 | number;
  skyMix?: number;
  fogMix?: number;
  fogNear?: number;
  fogFar?: number;
  /** Optional painted-cloud panorama strength for the sky dome (default 0.85). */
  skyPano?: number;
  /** Optional per-act sky tint [top, horizon] hex for each orbit act, blended by the orbit's act weights (village only). */
  skyAct?: { binary: [number, number]; figure8: [number, number]; eclipse: [number, number]; amt: number; pano?: number };
  hemi?: number;
  sun?: number;
  [k: string]: any;
}

export interface NavAct {
  sw: number;
  kind: 'toggle' | 'set' | 'cycle';
  v?: number;
  n?: number;
  label?: string;
  /** seconds the act takes (default 0.6); a mirror needs a turn per position */
  dur?: number;
  /** the act only works while sun is on this spot (a Sun-Prism mirror throws a beam only in sun: puzzles.ts sunHere > 0.35) */
  needsSun?: boolean;
  /** the act only works while the Anti-Sun is active on this spot (an Eclipse mirror fires only when antiShade > 0.30) */
  needsEclipse?: boolean;
  /** prerequisite switches that must be on (1) before this act can fire (e.g. a shutter clearing a mirror's beam) */
  needsSw?: number[];
}

export interface NavNode {
  name: string;
  p: Vec3Tuple;
  noWait?: boolean;
  act?: NavAct;
  waitGate?: (w: WorldInstance, sw: number[]) => boolean;
}

export interface NavEdge {
  a: number;
  b: number;
  kind: 'walk' | 'climb' | 'drop' | 'jump';
  one?: boolean;
  trunk?: Vec2Tuple;
  gate?: (w: WorldInstance, sw: number[]) => boolean;
  gateAll?: boolean;
  gateName?: string;
}

export interface NavGraph {
  nodes: NavNode[];
  edges: NavEdge[];
  start: number;
  goal: number;
  id?: string;
}

export interface SundialEvent {
  f?: number;
  text?: string;
  go?: boolean;
  levelAudio?: any;
  when?: any;
  fx?: any;
  onTrigger?: any;
  area?: any;
  [k: string]: any;
}

export interface SundialMark {
  f: number;
  color?: string;
  label?: string;
  labelR?: number;
  go?: boolean;
  safe?: boolean;
  skip?: boolean;
}

export interface LevelDef {
  id: string;
  name: string;
  sub?: string;
  goal?: string;
  intro?: string;
  origin?: Vec2Tuple;
  day?: number;
  night?: number;
  startF?: number;
  floorY?: number;
  killY?: number;
  rules?: WorldRules;
  drainMul?: number;
  swInit?: (w: WorldInstance) => number[];
  swAffectsLight?: boolean;
  build?: (K: EngineKit, w: WorldInstance) => void;
  apply?: (w: WorldInstance, K: EngineKit, t: number, quiet?: boolean, sw?: number[]) => void;
  tick?: (w: WorldInstance, K: EngineKit, dt: number, t: number, wallDt?: number) => void;
  reset?: (w: WorldInstance, K: EngineKit) => void;
  light?: (w: WorldInstance, K: EngineKit, p: Vector3) => number;
  startOK?: (w: WorldInstance, K: EngineKit, t: number) => boolean;
  events?: SundialEvent[];
  marks?: SundialMark[];
  theme?: any;
  terrain?: any;
  bounds?: any;
  movers?: any[];
  clouds?: any[];
  walls?: any;
  colBoxes?: any[];
  zones?: any[];
  suns?: any;
  orbit?: any;
  eclipse?: any;
  braziers?: any[];
  rooms?: any[];
  moonpetals?: any[];
  moonpetalPools?: any[];
  triggers?: any[];
  startLamp?: any;
  art?: any;
  [k: string]: any;
}

export interface WorldInstance {
  id: number;
  def: LevelDef | null;
  group: TransformNode;
  boxes: BoxCollider[];
  cyls: CylCollider[];
  ramps: RampCollider[];
  occ: Occluder[];
  lamps: LampEntry[];
  inter: Interactable[];
  sw: number[];
  warns?: any[];
  events?: SundialEvent[];
  marks?: SundialMark[];
  nav?: NavGraph;
  goal?: { x: number; y: number; z: number; r: number };
  start?: number[];
  startLamp?: LampEntry;
  theme: WorldTheme | null;
  terrain: any;
  terrainMesh: any;
  bounds?: any;
  day: number;
  night: number;
  startF: number;
  rules: WorldRules;
  floorY: number;
  killY: number;
  floorSurface?: string;
  inGoalGlow?: (p: Vector3) => boolean;
  canWin?: () => boolean;
  safeRespawn?: (c: LampEntry) => { x: number; y: number; z: number } | null;
  surfaceAt?: (x: number, y: number, z: number) => string | null;
  mechanics?: any;
  sandbox?: any;
  escort?: any;
  _groundedWorld?: any;
  _umbralWalls?: any[];
  artWallGeo?: any;
  artWallExtra?: any;
  [k: string]: any;
}

export interface EngineKit {
  scene: Scene;
  engine: Engine;
  shadowGen: ShadowGenerator | null;
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  V3: (x?: number, y?: number, z?: number) => Vector3;
  C: (r: number | Color3, g?: number, b?: number) => Color3;
  C4: (r: number, g?: number, b?: number, a?: number) => Color4;
  rand: () => number;
  rr: (a: number, b: number) => number;
  clamp: (v: number, a: number, b: number) => number;
  lerp: (a: number, b: number, t: number) => number;
  smooth: (a: number, b: number, x: number) => number;

  mesh: (
    geo: VertexData | Mesh,
    m: Material,
    x: number,
    y: number,
    z: number,
    sx?: number,
    sy?: number,
    sz?: number,
    yaw?: number,
    cast?: boolean
  ) => Mesh;
  colBox: (x: number, y0: number, z: number, w: number, h: number, d: number, yaw?: number, o?: any) => BoxCollider;
  box: (x: number, y0: number, z: number, w: number, h: number, d: number, m: Material, yaw?: number, o?: any) => BoxCollider;
  colCyl: (x: number, z: number, r: number, y0: number, y1: number, o?: any) => CylCollider;
  occSph: (x: number, y: number, z: number, r: number, sy: number, t: number) => SphereOccluder;
  lamp: (x: number, y: number | null | undefined, z: number, kind?: string, name?: string) => LampEntry;
  inst: (name: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw?: number, color?: number | Color3) => void;
  artInst: (name: string, t: any, o?: any) => boolean;
  placeClone: (name: string, x: number, y: number | null | undefined, z: number, o?: any) => TransformNode | null;

  BOXG: VertexData;
  CYLG: VertexData;
  PLAT: number;
  boxGeo: (w: number, h: number, d: number, s?: number) => VertexData;
  mergeGeos: (list: VertexData[]) => VertexData;
  withColor: (g: VertexData, fn: (x: number, y: number, z: number, i: number) => number | Color3 | Vec3Tuple) => VertexData;

  canvasTex: (size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat?: number, srgb?: boolean) => Texture;
  noiseFill: (ctx: CanvasRenderingContext2D, s: number, base: string, n: number, amt: number, sz?: number) => void;
  dreamTex: (key: string, repeat?: number) => Texture;
  dreamNormal: (key: string, repeat?: number, strength?: number) => Texture;
  M: (color: number | Color3, o?: any) => PBRMaterial;
  mat: Record<string, any>;
  tex: Record<string, any>;
  glowTex: Texture;
  embers: any;
  smoke: any;

  readonly root: TransformNode;
  readonly boxes: BoxCollider[];
  readonly occ: Occluder[];
  readonly cyls: CylCollider[];
  readonly ramps: RampCollider[];
  readonly lamps: LampEntry[];
  readonly terrain: any;
  readonly P: PlayerState;
  readonly animT: number;
  readonly DAY: number;
  readonly camera: UniversalCamera;
  readonly quality: 'high' | 'low';
  readonly rawQuality: QualityTier;
  readonly lib: any;
  readonly fxKit: any;
  readonly evilTint: any;

  sunDir: Vector3;
  setSunAt: (t: number) => void;
  sunExposure: (p: Vector3) => number;
  transmit: (ox: number, oy: number, oz: number, dx?: number, dy?: number, dz?: number) => number;
  rayBox: (o: BoxCollider | BoxOccluder, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => number;
  raySph: (o: SphereOccluder, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => boolean;
  nearLamp: (p: Vector3) => LampEntry | null;
  groundAt: (x: number, z: number) => number;
  normalAt: (x: number, z: number) => { x: number; y: number; z: number };
  findGround: (x: number, z: number, maxY: number) => number;
  createTerrain: any;
  mechanics: { mazeWalls: any; evalMotion: any };
  prompts: any;
  flashHint: (text: string, sec?: number) => void;
  showToast?: (text: string, sec?: number) => void;
  finishLevel?: () => void;
  sfx: any;
  nudge: (pos: Vector3, dur?: number, slow?: number) => void;
  readonly ctl: { touch: boolean; act: string; actL: string; rest: string; use: string; next: string };
  addShadowCaster: (mesh: AbstractMesh, includeDescendants?: boolean) => void;
  removeShadowCaster: (mesh: AbstractMesh, includeDescendants?: boolean) => void;
  [k: string]: any;
}
