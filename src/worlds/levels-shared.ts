// Lumen Level 1 ("First Light") — Babylon.js + TypeScript.
// Level data lives in levels/first-light/ (level.json + heights.json + variants.json, schema in src/levels/schema.ts).
// The solver nav graph and the gate-line barriers are built from level.json data (src/levels/nav.ts); orbits and
// physics come from levels/first-light/level.ts. This file keeps the engine glue and the per-frame tick.

import { runHook, levelHooks, swSnapshot } from '../levels/define.js';
import { L1, L1_HEIGHTS, L1_LEVEL as L, L1_SPEC } from '../levels/first-light.js';
import { buildGateBarriers, buildNav, needsMet } from '../levels/nav.js';
import type { EngineKit, LevelDef, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../mechanics/puzzles.js';
import { buildWorld as buildFirstLightWorld, L1_THEME } from './L1/first-light.world.js';
import { buildL1Fence } from './L1/l1-fence.js';
import { buildL1EndDressing } from './L1/l1-ends.js';

// ================================================================ L1 First Light (grounded dawn-meadow tutorial + 3-act Counter-Sun)
const THEMES: Record<string, any> = { 'first-light': L1_THEME };

function buildL1Terrain() {
  const t = L.terrain;
  return {
    origin: t.origin,
    size: t.size,
    res: t.res,
    nX: t.nX,
    nZ: t.nZ,
    heights: Float32Array.from(L1_HEIGHTS),
    surface: t.surface || 'grass',
    maxSlopeDeg: t.maxSlopeDeg,
    stepHeight: t.stepHeight,
    triangulation: t.triangulation,
    mesh: t.mesh, // false: rendered by Art's 5-surface WebP splat terrain in first-light.world.ts
    surfaces: t.surfaces,
  };
}

const L1_WALKABLE_POLY = L.bounds.walkable as [number, number][];

export const L1_FIRST_LIGHT: LevelDef = {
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
  drainMul: L1.drainMul,
  rules: { ...L1.rules },
  theme: { ...THEMES[L.theme] },
  // one switch per level.json switches[] entry (names there); all start at 0
  swInit: () => L.switches.map(() => 0),
  terrain: buildL1Terrain(),
  bounds: { walkable: L1_WALKABLE_POLY, lips: L.bounds.lips },
  startLamp: L.startLamp,
  colBoxes: L.colBoxes,
  walls: L.walls,
  zones: [],
  movers: L.movers,
  art: L.art,
  // Binary orbiting suns: Regular Sun puts out light; Anti-Sun orbits around it and puts out shade (level.ts orbits).
  suns: L1.suns,
  marks: L.marks,
  rooms: L.rooms,
  events: L.events,
  triggers: L.triggers,
  build(K: EngineKit, w: WorldInstance) {
    const [OX, OZ] = L1_FIRST_LIGHT.origin!;
    const physTerrain = w.terrain;
    const gAt = (lx: number, lz: number): number => (physTerrain ? physTerrain.groundAt(OX + lx, OZ + lz) : 0);

    // Integrate Art's grounded Dawn Meadow world (5-surface Neon WebP splat terrain, far skirt,
    // skyline, groundcover, kit set-dressing cast:false, stream water, First Bloom beacon, 3-act lighting)
    buildFirstLightWorld(K, w, { OX, OZ }, { quality: K.rawQuality || K.quality, art: L1_FIRST_LIGHT.art });
    // Restore engine physics/solver terrain instance (with resolvePlayer, inBounds, raycastSun, v00->v11 groundAt)
    w.terrain = physTerrain;

    // Lamps (level.json lamps; the goal lamp is the First Bloom shrine) and the goal ring
    for (const ld of L.lamps) {
      K.lamp(OX + ld.x, gAt(ld.x, ld.z), OZ + ld.z, ld.kind, ld.name);
    }
    w.goal = { x: OX + L.goal.x, y: gAt(L.goal.x, L.goal.z), z: OZ + L.goal.z, r: L.goal.r };

    // Ground-snapped solid colliders (level.json groundBoxes: the pink-flowering bush hedgerows)
    for (const b of L.groundBoxes) {
      K.colBox(OX + b.x, gAt(b.x, b.z), OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: b.occlude, surface: b.surface });
    }

    // Phone pass item 7: brown fence along both long sides of the play space (solid, no shade)
    buildL1Fence(K, w, L1_WALKABLE_POLY, { OX, OZ }, gAt);
    // Set dressing for the open south (start) and north (exit) ends of the fence: visual only, no collision
    buildL1EndDressing(K, w, { OX, OZ }, gAt);

    // Interactables & Systematic Optical Trials (3 escalating puzzles!)
    w.inter = w.inter || [];
    w._bells = [];
    w._gateCues = []; // seconds until each gate-open cue (sfx 'open' = open.mp3); counted down in wall time, cleared by reset()

    // Named-behaviour interactables (the Sluice Bell, Trial II west orb)
    for (const it of L.interactables) L1_SPEC.behaviours![it.behaviour](K, w, it, OX, OZ, gAt);

    // Build all 3 Optical Trials (level.json trials) with glowing ground conduits, Gate Lock Orbs, Prism Mirrors &
    // Shadow-Shutters. Cloned per build so a rebuild never sees state from an earlier run.
    const L1_TRIALS = structuredClone(L.trials).map(({ logic: _logic, ...t }) => t) as PuzzleTrialSpec[];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, L1_TRIALS);

    // Trial gate lines are sealed to full jump + double-jump + sprint-jump height (Sentinel v8.0.0 #1: Foto could hop onto
    // the 2.4 m fence top beside Gate I and drop past an unsolved trial). level.json gates[] + gateBarrier: invisible,
    // camera-transparent colliders edge to edge; the slice over each opening drops once its gameNeeds are on.
    const navCtx = { OX, OZ, gAt, ter: physTerrain };
    w._gateBarriers = buildGateBarriers(K, L.gates, L.gateBarrier, navCtx);

    // Navigation graph (level.json navigation + gates): lattice + anchors + jump, gated and link edges.
    // GATE SWITCH MISMATCH (kept on purpose; docs/LEVEL_FORMAT.md "Known mismatch: gate switches"): the solver's gated
    // edges use gates[].solverNeeds (Gate II = 1 + 2 + 3, Gate III = 4 + 5 + 6); the game's gates use gameNeeds
    // (1 + 3, 4 + 6). The validator keeps gameNeeds equal to the gate movers' trigger.allSw and inside solverNeeds.
    w.nav = buildNav(L.navigation, L.gates, navCtx);
    w._hookState = { solved: L.gates.map(() => false), room: null as string | null };
    w.sw = L1_FIRST_LIGHT.swInit!(w);
  },
  reset(w: WorldInstance) {
    w.sw = L1_FIRST_LIGHT.swInit!(w);
    if (w._hookState) w._hookState = { solved: L.gates.map(() => false), room: null };
    if (w._gateCues) w._gateCues.length = 0;
    if (w.puzzles) w.puzzles.reset();
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.puzzles ? w.puzzles.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number, wallDt?: number) {
    if (w._groundedWorld) w._groundedWorld.tick(dt, t);
    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.puzzles) {
      const antiShade = w.mechanics && w.mechanics.antiSun ? w.mechanics.antiSun.shade : 0;
      const isDay = t < (w.day || 160);
      w.puzzles.tick(dt, K.animT || t || 0, K.sunExposure, antiShade, isDay);
    }
    // B12: count gate-open cues in wall time so interact hit-stop (simDt = 0.45 dt) does not land them late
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
    if (w.bloom) w.bloom.rotation.y += dt * 0.6;
    // Flavour hooks (level.ts hooks): never gate anything, only react
    const hk = levelHooks(L.id);
    if (w._hookState && (hk.onTrialSolved || hk.onEnterRoom)) {
      const ctx = { levelId: L.id, t, sw: swSnapshot(w.sw), sfx: K.sfx };
      // fires once per trial per run (latched; reset() clears it)
      L.gates.forEach((g, i) => {
        if (w._hookState.solved[i] || !needsMet(g.gameNeeds, w.sw || [])) return;
        w._hookState.solved[i] = true;
        runHook(L.id, 'onTrialSolved', g.trial, ctx);
      });
      const pp = K.P && K.P.pos;
      if (pp && hk.onEnterRoom) {
        const lx = pp.x - L.origin[0], lz = pp.z - L.origin[1];
        const room = L.rooms.find((r) => lx >= r.rect[0] && lz >= r.rect[1] && lx <= r.rect[2] && lz <= r.rect[3]);
        const rid = room ? room.id : null;
        if (rid && rid !== w._hookState.room) runHook(L.id, 'onEnterRoom', rid, ctx);
        w._hookState.room = rid;
      }
    }
    if (w._bells) {
      for (const b of w._bells) {
        if (b.t >= 0) {
          b.t += dt;
          b.node.rotation.x = Math.sin(b.t * 9) * Math.exp(-b.t * 1.6) * 0.45;
          if (b.t > 3.5) {
            b.node.rotation.x = 0;
            b.t = -1;
          }
        }
      }
    }
  },
};

export const SHARED_LEVELS: LevelDef[] = [L1_FIRST_LIGHT];
