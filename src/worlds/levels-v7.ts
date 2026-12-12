// Lumen v7 Level 1 ("First Light") — Babylon.js + TypeScript.
// Level data lives in levels/first-light/ (level.json + heights.json + variants.json, schema in src/levels/schema.ts).
// This file keeps the code: the nav builder, the three gate-line barriers, and the per-frame tick
// (the Sluice Bell behaviour is in L1/l1-bell.ts).

import { westernGaze } from '../levels/behaviours.js';
import { L1_HEIGHTS, L1_LEVEL as L } from '../levels/first-light.js';
import type { EngineKit, LevelDef, NavEdge, NavNode, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../v7/puzzles.js';
import { buildWorld as buildFirstLightWorld, L1_THEME } from './L1/first-light.world.js';
import { buildSluiceBell } from './L1/l1-bell.js';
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
  drainMul: L.drainMul,
  rules: { ...L.rules },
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
  // Binary orbiting suns: Regular Sun puts out light; Anti-Sun orbits around it and puts out shade.
  suns: { ...L.suns, evil: { ...L.suns.evil, motion: westernGaze(L.suns.evil.motion) } },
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
    for (const it of L.interactables) buildSluiceBell(K, w, it, OX, OZ, gAt);

    // Build all 3 Optical Trials (level.json trials) with glowing ground conduits, Gate Lock Orbs, Prism Mirrors &
    // Shadow-Shutters. Cloned per build so a rebuild never sees state from an earlier run.
    const L1_TRIALS = structuredClone(L.trials) as PuzzleTrialSpec[];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, L1_TRIALS);

    // Trial gate lines are sealed to full jump + double-jump + sprint-jump height (Sentinel v8.0.0 #1: Foto could hop onto
    // the 2.4 m fence top beside Gate I and drop past an unsolved trial). Invisible, camera-transparent, non-occluding
    // colliders cover each fence line edge to edge; the slice over the gate opening drops away once that gate's
    // trial switches are solved (same rule as the gate movers; the solver's gate edges ask for more on Gates II and III,
    // see the GATE SWITCH MISMATCH note at the gated nav edges below).
    const GATE_LINES: { lz: number; halfOpen: number; open: (sw: number[]) => boolean }[] = [
      { lz: 62, halfOpen: 2.1, open: (sw) => !!sw[0] },
      { lz: 198, halfOpen: 2.2, open: (sw) => !!(sw[1] && sw[3]) },
      { lz: 244, halfOpen: 2.3, open: (sw) => !!(sw[4] && sw[6]) },
    ];
    const BARRIER_X = 17;
    const BARRIER_H = 14;
    const barrier = (x1: number, x2: number, lz: number, idTag: string) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let k = 0; k <= 8; k++) {
        const g = gAt(x1 + ((x2 - x1) * k) / 8, lz);
        lo = Math.min(lo, g);
        hi = Math.max(hi, g);
      }
      const y0 = lo - 0.5;
      return K.colBox(OX + (x1 + x2) * 0.5, y0, OZ + lz, x2 - x1, hi + BARRIER_H - y0, 0.7, 0, { occlude: false, noCam: true, id: idTag });
    };
    w._gateBarriers = GATE_LINES.map((g, i) => {
      barrier(-BARRIER_X, -g.halfOpen, g.lz, `gateLine${i + 1}_w`);
      barrier(g.halfOpen, BARRIER_X, g.lz, `gateLine${i + 1}_e`);
      const gap = barrier(-g.halfOpen, g.halfOpen, g.lz, `gateLine${i + 1}_gap`);
      return { box: gap, y0: gap.y0, y1: gap.y1, open: g.open };
    });

    // Navigation graph: walkable valley lattice + exact anchor nodes + 5 jump edges + 2 gate edges
    const ter = physTerrain;
    const nodes: (NavNode & { lx: number; lz: number })[] = [];
    const edges: NavEdge[] = [];
    const id: Record<string, number> = {};
    const addNode = (name: string, lx: number, lz: number, extra: Record<string, any> = {}): number => {
      if (id[name] !== undefined) return id[name];
      id[name] = nodes.length;
      nodes.push({ name, p: [OX + lx, gAt(lx, lz), OZ + lz], lx, lz, ...extra });
      return id[name];
    };
    const edgeSet = new Set<string>();
    const addEdge = (
      aIdx: number | undefined,
      bIdx: number | undefined,
      kind: NavEdge['kind'] = 'walk',
      extra: Partial<NavEdge> = {}
    ) => {
      if (aIdx === undefined || bIdx === undefined || aIdx === bIdx) return;
      const k = aIdx < bIdx ? `${aIdx}_${bIdx}` : `${bIdx}_${aIdx}`;
      if (edgeSet.has(k)) return;
      edgeSet.add(k);
      edges.push({ a: aIdx, b: bIdx, kind, ...extra });
    };

    // Static blocker segments (local XZ) that walk edges must not cross directly
    const segBlocker: [number, number, number, number, number][] = [
      // Cairn eave, spine wall, east ridge wall (lee monolith removed)
      [6.0, 67.2, 6.0, 74.8, 1.3],
      [3.6, 87.2, 3.6, 130.8, 1.3],
      [7.5, 213.2, 7.5, 232.8, 1.3],
      // Flowering bush hedgerows
      [-7.5, 161.2, -7.5, 172.8, 4.5],
      [7.5, 161.2, 7.5, 172.8, 4.5],
      // Jump logs (must use jump edge over logs)
      [-8.5, 47.0, 8.5, 47.0, 1.05],
      [-2.8, 167.0, 2.8, 167.0, 1.05],
      // Fences + closed gates (must use explicit gate edge)
      [-14, 62.0, 14, 62.0, 0.9],
      [-15, 198.0, 15, 198.0, 0.9],
      [-15, 244.0, 15, 244.0, 0.9],
      // Meadow brook (z=36..38), Sluice ditch (z=189..191, full lane x=-15..15), Bloom knoll step (z=246, x=-10..5)
      [-11, 37.0, 11, 37.0, 1.1],
      [-15, 190.0, 15, 190.0, 1.1],
      [-10.5, 246.0, 5.0, 246.0, 0.85],
      // v7.1.3 LD 5a5fa01: driftHedgeW on the south-bank plateau (solver must loop it)
      [-11, 180.5, -5, 180.5, 2.5],
    ];
    const segDist2 = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    };
    const hitsBlocker = (ax: number, az: number, bx: number, bz: number): boolean => {
      const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = ax + (bx - ax) * u;
        const z = az + (bz - az) * u;
        for (let bi = 0; bi < segBlocker.length; bi++) {
          const [x1, z1, x2, z2, rad] = segBlocker[bi];
          if (segDist2(x, z, x1, z1, x2, z2) < rad) return true;
        }
      }
      return false;
    };

    // Named key waypoints along the valley (start, lamps, acts, jumps, gates, puzzle waits, goal)
    const startIdx = addNode('start', 0, 11.2);
    const goalIdx = addNode('goal', 0, 254);

    // Explicit jump & gate endpoint nodes + key puzzle & lamp anchors
    const anchors: [string, number, number, Record<string, any>?][] = [
      ['brook_s', 0, 35],
      ['brook_n', 0, 39],
      ['log1_s', 0, 45],
      ['log1_n', 0, 49],
      ['courtyard_lamp', 2.2, 51.2],
      ['latch', 3.6, 57.5, { act: { sw: 0, kind: 'set', v: 1, label: 'Aim Trial I Sun-Prism Mirror' } }],
      ['pgate_s', 0, 60],
      ['pgate_n', 0, 64],
      ['cairn', 0, 71],
      ['stile_lamp', 0, 82],
      ['spine_w1', -2.5, 96],
      ['spine_w2', -2.5, 108],
      ['spine_w3', -2.5, 122],
      ['spinegate_lamp', 0, 135],
      ['umbral_e', 5.0, 144],
      ['meadow_wait', 0, 150],
      ['p1_wait', 0, 160],
      ['p1_e', 5.5, 163],
      ['log2_s', 0, 165],
      ['log2_n', 0, 169],
      ['p1_w', -5.5, 171],
      ['hedgewatch_lamp', 0, 178],
      ['t2_shutter', 2.4, 184.8, { act: { sw: 2, kind: 'set', v: 1, label: 'Open Trial II Shadow-Shutter' } }],
      ['t2_mirror', 5.6, 182.2, { act: { sw: 3, kind: 'set', v: 1, label: 'Aim Trial II Sun-Prism Mirror' } }],
      ['p2_wait', -2.0, 184],
      ['ditch_s', -7.5, 188],
      ['ditch_n', -7.5, 192, { act: { sw: 1, kind: 'set', v: 1, label: 'Ring Sluice Bell' } }],
      ['sgate_s', 0, 196],
      ['sgate_n', 0, 200],
      ['crestwatch_lamp', 0, 210],
      ['t3_sun_mirror', -5.4, 221.5, { act: { sw: 4, kind: 'set', v: 1, label: 'Aim Trial III Sun-Prism Mirror' } }],
      ['t3_ecl_mirror', 4.0, 221.5, { act: { sw: 6, kind: 'set', v: 1, label: 'Aim Trial III Eclipse Prism' } }],
      ['t3_shutter', 2.1, 231.5, { act: { sw: 5, kind: 'set', v: 1, label: 'Lower Trial III Basin Shutter' } }],
      ['waystone_lamp', 0, 232],
      ['t3gate_s', 0, 242.2],
      ['knoll_s', 0, 245.5],
      ['knoll_n', 0, 248],
    ];
    for (const [nm, lx, lz, ex] of anchors) addNode(nm, lx, lz, ex || {});

    // Add 4 m lattice nodes across the walkable valley interior (skipping points inside wall blockers or too close to anchors)
    for (let lz = 8; lz <= 258; lz += 4) {
      for (let lx = -12; lx <= 12; lx += 4) {
        if (ter && !ter.inBounds(OX + lx, OZ + lz, 0.8)) continue;
        if (hitsBlocker(lx, lz, lx, lz)) continue;
        if (nodes.some((nd) => Math.hypot(nd.lx - lx, nd.lz - lz) < 2.2)) continue;
        addNode(`g_${lx}_${lz}`, lx, lz);
      }
    }

    // Connect nearby walkable nodes (within 6.4 m) when clear of wall/brook/fence blockers
    for (let i = 0; i < nodes.length; i++) {
      const A = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const B = nodes[j];
        const d = Math.hypot(B.lx - A.lx, B.lz - A.lz);
        if (d > 6.4) continue;
        if (hitsBlocker(A.lx, A.lz, B.lx, B.lz)) continue;
        addEdge(i, j, 'walk');
      }
    }

    // Explicit jump edges (from CODER-L1.md)
    addEdge(id.brook_s, id.brook_n, 'jump');
    addEdge(id.log1_s, id.log1_n, 'jump');
    addEdge(id.log2_s, id.log2_n, 'jump');
    addEdge(id.ditch_s, id.ditch_n, 'jump');
    addEdge(id.knoll_s, id.knoll_n, 'jump');

    // Explicit gated edges (Trial I Gate 1, Trial II Gate 2, Trial III Gate 3)
    // GATE SWITCH MISMATCH (kept on purpose; also in docs/LEVEL_FORMAT.md, "Known mismatch: gate switches").
    // These solver gate edges need every switch of the trial: Gate II = sw 1 + 2 + 3 (bell, shutter, receptor) and
    // Gate III = sw 4 + 5 + 6. The real gates open on the orb switches only: the gate movers (level.json
    // movers[].motion.trigger.allSw) and the gate-line barriers above use Gate II = 1 + 3 and Gate III = 4 + 6.
    // So the solver is stricter than the game. The shutter (2 / 5) is meant to be what lets the receptor (3 / 6) latch,
    // which is presumably why the solver asks for it. Level format Phase 1 keeps today's behaviour exactly; do not
    // "fix" one side without re-running the solver, gate-bypass and the softlock check on every variant.
    addEdge(id.pgate_s, id.pgate_n, 'walk', { gate: (_w2, sw) => !!sw[0], gateAll: true, gateName: 'pastureGate' });
    addEdge(id.sgate_s, id.sgate_n, 'walk', {
      gate: (_w2, sw) => !!(sw[1] && sw[2] && sw[3]),
      gateAll: true,
      gateName: 'sluiceGate',
    });
    addEdge(id.t3gate_s, id.knoll_s, 'walk', {
      gate: (_w2, sw) => !!(sw[4] && sw[5] && sw[6]),
      gateAll: true,
      gateName: 'sanctumGate',
    });

    // Key spine & puzzle corridor direct links (kept well within replay steering clarity)
    addEdge(id.stile_lamp, id.spine_w1, 'walk');
    addEdge(id.spine_w1, id.spine_w2, 'walk');
    addEdge(id.spine_w2, id.spine_w3, 'walk');
    addEdge(id.spine_w3, id.spinegate_lamp, 'walk');
    addEdge(id.p1_wait, id.p1_e, 'walk');
    addEdge(id.p1_e, id.log2_s, 'walk');
    addEdge(id.log2_n, id.p1_w, 'walk');
    addEdge(id.p1_w, id.hedgewatch_lamp, 'walk');
    addEdge(id.hedgewatch_lamp, id.t2_shutter, 'walk');
    addEdge(id.hedgewatch_lamp, id.t2_mirror, 'walk');
    addEdge(id.t2_shutter, id.t2_mirror, 'walk');
    addEdge(id.t2_shutter, id.p2_wait, 'walk');
    addEdge(id.p2_wait, id.ditch_s, 'walk');
    addEdge(id.ditch_n, id.sgate_s, 'walk');
    addEdge(id.crestwatch_lamp, id.t3_sun_mirror, 'walk');
    addEdge(id.crestwatch_lamp, id.t3_ecl_mirror, 'walk');
    addEdge(id.t3_sun_mirror, id.waystone_lamp, 'walk');
    addEdge(id.t3_ecl_mirror, id.waystone_lamp, 'walk');
    addEdge(id.waystone_lamp, id.t3_shutter, 'walk');
    addEdge(id.crestwatch_lamp, id.waystone_lamp, 'walk');
    addEdge(id.waystone_lamp, id.t3gate_s, 'walk');
    addEdge(id.knoll_n, id.goal, 'walk');

    w.nav = { nodes, edges, start: startIdx, goal: goalIdx, id: id as any };
    w.sw = L1_FIRST_LIGHT.swInit!(w);
  },
  reset(w: WorldInstance) {
    w.sw = L1_FIRST_LIGHT.swInit!(w);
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
      const antiShade = w.v7 && w.v7.antiSun ? w.v7.antiSun.shade : 0;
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

export const V7_LEVELS: LevelDef[] = [L1_FIRST_LIGHT];
