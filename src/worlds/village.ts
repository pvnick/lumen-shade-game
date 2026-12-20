// Level 2 ("The Hushed Village") — cohesive 4-act light-escort level on Level 1's shared template.
// Level data lives in levels/village/ (level.json + heights.json + level.ts); escort mechanics in src/mechanics/escort.ts.

import { VILLAGE, VILLAGE_LEVEL as L, VILLAGE_SPEC } from '../levels/village.js';
import { buildGateBarriers, buildNav } from '../levels/nav.js';
import type { EngineKit, LevelDef, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createVillageEscort } from '../mechanics/escort.js';
import { L1_BIOME, L1_THEME } from './L1/first-light.world.js';
import { buildL1Fence } from './L1/l1-fence.js';
import {
  buildTerrainMesh,
  loadGroundTextures,
  makeGroundMaterial,
  normalizeTerrain,
} from './terrain-gen.js';

function buildVillageTerrain() {
  const t = L.terrain;
  return {
    origin: t.origin,
    size: t.size,
    res: t.res,
    nX: t.nX,
    nZ: t.nZ,
    heights: Float32Array.from(VILLAGE.heights),
    surface: t.surface || 'grass',
    maxSlopeDeg: t.maxSlopeDeg,
    stepHeight: t.stepHeight,
    triangulation: t.triangulation,
    mesh: false, // built via shared terrain-gen.ts + evilTint in build()
    surfaces: t.surfaces,
  };
}

const VILLAGE_WALKABLE_POLY = L.bounds.walkable as [number, number][];

// Moody dusk/slate village lighting so unlit shade contrasts crisply against warm golden pools and Shrine
const VILLAGE_THEME = Object.freeze({
  ...L1_THEME,
  sun: 0.28,
  hemi: 0.52,
  fog: 0x363e54,
  fogMix: 0.78,
  skyTop: 0x1f2740,
  skyHor: 0x3e4762,
  skyMix: 0.85,
  skyPano: 0.42,
  skyAct: {
    binary: [0x1f2740, 0x3e4762] as [number, number],
    figure8: [0x1f2740, 0x3e4762] as [number, number],
    eclipse: [0x1f2740, 0x3e4762] as [number, number],
    amt: 0.45,
    pano: 0.42,
  },
});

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
  theme: { ...VILLAGE_THEME },
  swInit: () => L.switches.map(() => 0),
  terrain: buildVillageTerrain(),
  bounds: { walkable: VILLAGE_WALKABLE_POLY, lips: L.bounds.lips },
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
    const physTerrain = w.terrain;
    const gAt = (lx: number, lz: number): number => (physTerrain ? physTerrain.groundAt(OX + lx, OZ + lz) : 0);

    // Shared Level 1 template terrain mesh, WebP splat material, far skirt, and evilTint ground shading
    const quality = K.rawQuality || K.quality || 'high';
    const gTer = normalizeTerrain(VILLAGE_LEVEL_DEF.terrain, [OX, OZ]);
    const groundTex = loadGroundTextures(K.scene, 'assets/worlds/tex/', quality);
    const groundMat = makeGroundMaterial(K.scene, groundTex, L1_BIOME, quality);
    if (K.evilTint) K.evilTint.patch(groundMat);
    const builtTerrain = buildTerrainMesh(K.scene, gTer, {
      biome: L1_BIOME,
      material: groundMat,
      quality,
      seed: 2071,
    });
    builtTerrain.terrainMesh.parent = w.group;
    builtTerrain.skirtMesh.parent = w.group;

    for (const ld of L.lamps) {
      K.lamp(OX + ld.x, gAt(ld.x, ld.z) + (ld.up ?? 0), OZ + ld.z, ld.kind, ld.name);
    }
    w.goal = { x: OX + L.goal.x, y: gAt(L.goal.x, L.goal.z) + (L.goal.up ?? 0), z: OZ + L.goal.z, r: L.goal.r };

    for (const b of L.groundBoxes) {
      K.colBox(OX + b.x, gAt(b.x, b.z), OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: b.occlude, surface: b.surface });
    }

    buildL1Fence(K, w, VILLAGE_WALKABLE_POLY, { OX, OZ }, gAt);

    w.inter = w.inter || [];
    w._bells = [];
    w._gateCues = [];
    for (const it of L.interactables || []) VILLAGE_SPEC.behaviours?.[it.behaviour]?.(K, w, it, OX, OZ, gAt);

    const escort = createVillageEscort(K, w, [OX, OZ], gAt);
    w.escort = escort;
    w.safeRespawn = (c) => escort.resolveSafeRespawn(c);
    w.canWin = () => {
      const s = escort.getState();
      return s.allAtShrine && s.rescuedCount === 13 && s.darkenedCount === 0;
    };
    w.sandbox = escort;

    const navCtx = { OX, OZ, gAt, ter: physTerrain };
    w._gateBarriers = buildGateBarriers(K, L.gates, L.gateBarrier, navCtx);
    w.nav = buildNav(L.navigation, L.gates, navCtx);
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
  },
  reset(w: WorldInstance) {
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    if (w.theme) w.theme.skyPano = VILLAGE_THEME.skyPano;
    if (w._gateCues) w._gateCues.length = 0;
    if (w.escort) w.escort.reset();
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.escort ? w.escort.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number, wallDt?: number) {
    if (w.theme && w.theme.skyPano !== VILLAGE_THEME.skyPano) {
      w.theme.skyPano = VILLAGE_THEME.skyPano;
    }
    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.escort) {
      const antiShade = w.mechanics && w.mechanics.antiSun ? w.mechanics.antiSun.shade : 0;
      const isDay = t < (w.day || 180);
      w.escort.tick(dt, t, K.animT || t || 0, K.sunExposure, antiShade, isDay);
    }
    const cueDt = wallDt != null && wallDt > 0 ? wallDt : dt;
    if (w._gateCues && w._gateCues.length && cueDt > 0) {
      for (let i = w._gateCues.length - 1; i >= 0; i--) {
        w._gateCues[i] -= cueDt;
        if (w._gateCues[i] <= 0) {
          w._gateCues.splice(i, 1);
          if (K.sfx) K.sfx('open');
        }
      }
    }
  },
};
