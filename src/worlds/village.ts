// Level 2 "The Hushed Village" (M1 greybox): primitive buildings and trees, lit lamps, the dark Hush Lamp memorial,
// and silent creature placeholders. Gating, nav and trials come from levels/village/level.json like Level 1.
// World rule (Paul): nobody survives long in the shade. Living creatures only ever stand inside a lit lamp ring;
// darkened (lifeless) creatures lie where they fell short of the light.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { VILLAGE, VILLAGE_LEVEL as L, VILLAGE_SPEC } from '../levels/village.js';
import { buildGateBarriers, buildNav } from '../levels/nav.js';
import type { EngineKit, LevelDef, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../v7/puzzles.js';
import { buildL1Fence } from './L1/l1-fence.js';
import { L1_THEME } from './L1/first-light.world.js';

/** The Hush Lamp: a lamp post that went out (memorial, never lit, not a lamp in data). */
export const HUSH_LAMP: [number, number] = [0, 230];

export interface CreaturePlacement { kind: 'live' | 'dark'; x: number; z: number; yaw: number }

/** Deterministic creature placements (local x, z). Living: inside lit rings only. Dark: outside every lit ring. */
export function villageCreatures(lamps: { x: number; z: number; goal?: boolean }[]): CreaturePlacement[] {
  const out: CreaturePlacement[] = [];
  const lit = lamps.filter((l) => !l.goal);
  lit.forEach((l, li) => {
    const n = 3 + (li % 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + li * 0.7, r = 1.6 + ((i * 37 + li * 11) % 20) / 10; // 1.6-3.5 m
      out.push({ kind: 'live', x: l.x + Math.cos(a) * r, z: l.z + Math.sin(a) * r, yaw: a + Math.PI });
    }
  });
  // the Hush Lamp cluster: 7 curled toward the dark post
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, r = 0.9 + (i % 2) * 0.5;
    out.push({ kind: 'dark', x: HUSH_LAMP[0] + Math.cos(a) * r, z: HUSH_LAMP[1] + Math.sin(a) * r, yaw: a });
  }
  // fell short of the light: just outside rings and along the routes between lights
  const short: [number, number][] = [[-5.5, 76], [6, 98], [-8, 112], [-6, 124], [5.8, 140], [-6.2, 160], [8, 186], [-3, 208], [6, 218], [-6.5, 248], [5.5, 258], [-4, 286]];
  short.forEach(([x, z], i) => out.push({ kind: 'dark', x, z, yaw: i * 1.3 }));
  return out;
}

const RING = 4.5;
/** The world-rule check used by tests: every living creature is inside a lit ring, every darkened one outside all of them. */
export function creatureRuleViolations(c: CreaturePlacement[], lamps: { x: number; z: number; goal?: boolean }[]): string[] {
  const lit = lamps.filter((l) => !l.goal);
  const bad: string[] = [];
  for (const p of c) {
    const inLit = lit.some((l) => Math.hypot(p.x - l.x, p.z - l.z) <= RING * 0.85);
    const nearLit = lit.some((l) => Math.hypot(p.x - l.x, p.z - l.z) <= RING + 0.5);
    if (p.kind === 'live' && !inLit) bad.push('live creature in shade at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1));
    if (p.kind === 'dark' && nearLit) bad.push('darkened creature inside a lit ring at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1));
  }
  return bad;
}

function creatureMesh(scene: Scene, name: string, mat: StandardMaterial, dark: boolean): Mesh {
  const body = MeshBuilder.CreateSphere(name, { diameter: 0.5, segments: 6 }, scene);
  body.scaling.set(1, dark ? 0.55 : 0.8, 1.25);
  const head = MeshBuilder.CreateSphere(name + '_head', { diameter: 0.3, segments: 6 }, scene);
  head.parent = body;
  head.position.set(0, dark ? -0.05 : 0.22, 0.32);
  body.material = mat; head.material = mat;
  if (dark) body.rotation.z = Math.PI / 2.4; // curled on its side where it fell
  body.isPickable = false; head.isPickable = false;
  return body;
}

export const VILLAGE_LEVEL_DEF: LevelDef = {
  id: L.id,
  name: L.name,
  sub: L.sub,
  goalName: L.goalName,
  intro: L.intro,
  outro: L.outro,
  origin: L.origin as Vec2Tuple,
  day: L.day,
  night: L.night,
  startF: L.startF,
  floorY: L.floorY,
  killY: L.killY,
  drainMul: VILLAGE.drainMul,
  rules: { ...VILLAGE.rules },
  theme: { ...L1_THEME },
  swInit: () => L.switches.map(() => 0),
  terrain: {
    origin: L.terrain.origin, size: L.terrain.size, res: L.terrain.res, nX: L.terrain.nX, nZ: L.terrain.nZ,
    heights: Float32Array.from(VILLAGE.heights), surface: L.terrain.surface || 'grass', maxSlopeDeg: L.terrain.maxSlopeDeg,
    stepHeight: L.terrain.stepHeight, triangulation: L.terrain.triangulation, mesh: L.terrain.mesh, surfaces: L.terrain.surfaces,
  },
  bounds: { walkable: L.bounds.walkable as [number, number][], lips: L.bounds.lips },
  startLamp: L.startLamp,
  colBoxes: L.colBoxes,
  walls: L.walls,
  zones: [],
  movers: L.movers,
  art: L.art,
  suns: VILLAGE.suns,
  marks: L.marks,
  rooms: L.rooms,
  events: L.events,
  triggers: L.triggers,
  build(K: EngineKit, w: WorldInstance) {
    const [OX, OZ] = VILLAGE_LEVEL_DEF.origin!;
    const ter = w.terrain;
    const gAt = (lx: number, lz: number): number => (ter ? ter.groundAt(OX + lx, OZ + lz) : 0);
    const scene = K.scene;
    // greybox look: soft diffuse + a pastel emissive floor so the primitives read under Level 1's exposure and fog
    const mk = (n: string, c: string, e = 0.35) => { const m = new StandardMaterial(n, scene); const k = Color3.FromHexString(c); m.diffuseColor = k.scale(0.75); m.specularColor = Color3.Black(); m.emissiveColor = k.scale(e); return m; };
    const mWall = mk('VillageGrey_Wall', '#d9cfc2'), mThatch = mk('VillageGrey_Thatch', '#c9a86a'), mTree = mk('VillageGrey_Tree', '#7fa36b'), mTrunk = mk('VillageGrey_Trunk', '#8a6a4f');
    const mDark = mk('CreatureDark', '#8E8A94', 0.12), mLive = mk('CreatureLive', '#f6c9a8', 0.55), mPost = mk('HushLampPost', '#6f6a72', 0.1);

    // greybox terrain mesh from the level's height grid (the Level 1 splat terrain art is not used here)
    {
      const t = L.terrain, hs = VILLAGE.heights, pos: number[] = [], idx: number[] = [], col: number[] = [];
      for (let j = 0; j < t.nZ; j++) for (let i = 0; i < t.nX; i++) {
        const lx = t.origin[0] + i * t.res, lz = t.origin[1] + j * t.res;
        pos.push(OX + lx, hs[j * t.nX + i], OZ + lz);
        const g = lz < 66 ? [0.45, 0.62, 0.34] : [0.58, 0.6, 0.42];
        col.push(g[0], g[1], g[2], 1);
      }
      for (let j = 0; j < t.nZ - 1; j++) for (let i = 0; i < t.nX - 1; i++) { const a = j * t.nX + i; idx.push(a, a + 1, a + t.nX, a + 1, a + t.nX + 1, a + t.nX); }
      const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col;
      const gm = new Mesh('VillageGround', scene); vd.applyToMesh(gm); gm.receiveShadows = true; gm.isPickable = false;
      const mg = new StandardMaterial('VillageGround_mat', scene); mg.specularColor = Color3.Black(); mg.diffuseColor = new Color3(0.7, 0.7, 0.7); mg.emissiveColor = new Color3(0.12, 0.14, 0.1); mg.backFaceCulling = false; gm.material = mg;
    }
    const vbox = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, m: StandardMaterial, yaw = 0, o?: { surface?: string }) => {
      K.colBox(x, y, z, w, h, d, yaw, { occlude: false, surface: o?.surface });
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.position.set(x, y + h / 2, z); b.rotation.y = yaw; b.material = m; b.receiveShadows = true; b.isPickable = false;
      K.addShadowCaster?.(b, false);
      return b;
    };
    for (const ld of L.lamps) K.lamp(OX + ld.x, gAt(ld.x, ld.z), OZ + ld.z, ld.kind, ld.name);
    w.goal = { x: OX + L.goal.x, y: gAt(L.goal.x, L.goal.z), z: OZ + L.goal.z, r: L.goal.r };
    for (const b of L.colBoxes) K.colBox(OX + b.x, gAt(b.x, b.z) + (b.y || 0), OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: b.occlude, surface: b.surface });
    // greybox buildings: walls + a thatch cap (solid; they cast shade like any building)
    for (const b of L.groundBoxes) {
      const y = gAt(b.x, b.z);
      vbox('VillageBox_' + b.id, OX + b.x, y, OZ + b.z, b.w, b.h, b.d, /Trunk/.test(b.id) ? mTrunk : mWall, b.yaw, { surface: b.surface });
      if (!/Trunk|bellTower/.test(b.id)) {
        const roof = MeshBuilder.CreateCylinder('VillageRoof_' + b.id, { diameterTop: 0, diameterBottom: Math.max(b.w, b.d) * 1.25, height: 2.2, tessellation: 4 }, scene);
        roof.position.set(OX + b.x, y + b.h + 1.1, OZ + b.z); roof.rotation.y = Math.PI / 4; roof.material = mThatch;
        K.addShadowCaster?.(roof, false);
      }
    }
    // great tree canopy (glimpse of the climb) + scattered orchard trees (cone + trunk)
    const canopy = MeshBuilder.CreateSphere('GreatTree_Canopy', { diameter: 40, segments: 8 }, scene);
    canopy.position.set(OX, gAt(0, 292) + 34, OZ + 292); canopy.scaling.y = 0.55; canopy.material = mTree;
    const trees: [number, number][] = [[18, 60], [22, 84], [-24, 140], [24, 160], [-22, 180], [-20, 244], [20, 250], [-14, 262], [16, 264], [24, 236]];
    for (const [x, z] of trees) {
      const y = gAt(x, z);
      vbox('VillageTrunk_' + x + '_' + z, OX + x, y, OZ + z, 0.8, 3, 0.8, mTrunk);
      const c = MeshBuilder.CreateCylinder('VillageTree_' + x + '_' + z, { diameterTop: 0, diameterBottom: 5, height: 6, tessellation: 7 }, scene);
      c.position.set(OX + x, y + 5.5, OZ + z); c.material = mTree; K.addShadowCaster?.(c, false);
    }
    // the Hush Lamp: a dark post that went out (no light, no ring, not a checkpoint)
    const post = MeshBuilder.CreateCylinder('HushLamp_Post', { diameter: 0.28, height: 3.6, tessellation: 8 }, scene);
    post.position.set(OX + HUSH_LAMP[0], gAt(HUSH_LAMP[0], HUSH_LAMP[1]) + 1.8, OZ + HUSH_LAMP[1]); post.material = mPost;
    const cage = MeshBuilder.CreateBox('HushLamp_Cage', { size: 0.55 }, scene);
    cage.position.set(OX + HUSH_LAMP[0], gAt(HUSH_LAMP[0], HUSH_LAMP[1]) + 3.7, OZ + HUSH_LAMP[1]); cage.material = mPost;
    // creatures (silent, flavour only: not colliders, not in the solver)
    villageCreatures(L.lamps).forEach((c, i) => {
      const m = creatureMesh(scene, (c.kind === 'live' ? 'Creature_Live_' : 'Creature_Dark_') + i, c.kind === 'live' ? mLive : mDark, c.kind === 'dark');
      m.position.set(OX + c.x, gAt(c.x, c.z) + (c.kind === 'live' ? 0.22 : 0.14), OZ + c.z);
      m.rotation.y = c.yaw;
    });
    buildL1Fence(K, w, (L.bounds.walkable as [number, number][]).filter((p) => p[1] <= 66), { OX, OZ }, gAt);

    w.inter = w.inter || [];
    w._gateCues = [];
    const TRIALS = structuredClone(L.trials).map(({ logic: _logic, ...t }) => t) as PuzzleTrialSpec[];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, TRIALS);
    const navCtx = { OX, OZ, gAt, ter };
    w._gateBarriers = buildGateBarriers(K, L.gates, L.gateBarrier, navCtx);
    w.nav = buildNav(L.navigation, L.gates, navCtx);
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    void VILLAGE_SPEC;
  },
  reset(w: WorldInstance) {
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    if (w._gateCues) w._gateCues.length = 0;
    if (w.puzzles) w.puzzles.reset();
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.puzzles ? w.puzzles.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number) {
    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.puzzles) {
      const antiShade = w.v7 && w.v7.antiSun ? w.v7.antiSun.shade : 0;
      w.puzzles.tick(dt, K.animT || t || 0, K.sunExposure, antiShade, t < (w.day || 160));
    }
  },
};
