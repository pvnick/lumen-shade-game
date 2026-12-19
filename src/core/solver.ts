// Lumen puzzle solver / solvability checker.
// Runs in the browser against the real level using exact sun-exposure raycasts, lamp radii,
// drain/refill rules, gates, beams, terrain slopes, and mechanics zones/movers.

import { levelPhysics } from '../levels/physics.js';
import type { EngineKit, NavEdge, NavNode, WorldInstance } from '../types/index.js';
import {
  buildPuzzleQualityReport,
  probeTimingSlack,
  runGreedyPolicy,
  type GreedyFotoResult,
  type PuzzleQualityReport,
  type QualityScoreWeights,
  type TimingProbe,
} from './puzzle-quality.js';
import { SUN_ACT, eclipseActLit, sunActLit } from './sun-act.js';

export interface SolveOptions {
  t0?: number;
  tEnd?: number;
  wait?: boolean;
  act?: boolean;
  speed?: number;
  waitStep?: number;
  maxExpansions?: number;
  margin?: number;
  ban?: string[];
  start?: number;
  sw0?: number[];
  m0?: number;
  /** node to reach (default nav.goal); the per-trial reachability check targets a segment exit */
  goal?: number;
  /** metres of player z per re-evaluation of a binary-sun level's suns (default SUN_Z_STEP; 0 = the sample's own z) */
  sunZStep?: number;
  /**
   * 'player' (default): the binary suns follow the virtual player's z like the game's. 'spawn': diagnostic only (no verify gate uses it):
   * the old approximation, every sample sees the suns as at the spawn.
   */
  sunModel?: 'player' | 'spawn';
}

export interface SolveStep {
  type: string;
  node: string;
  t: number;
  f: number;
  day: number;
  m: number;
  label?: string;
  gate?: string;
  sw: string;
  p: [number, number, number];
}

export interface SolveResult {
  ok: boolean;
  expansions: number;
  ms: number;
  t0: number;
  f0: number;
  samples: number;
  steps?: SolveStep[];
  tEndF?: number;
  tEnd?: number;
  minMeter?: string;
}

interface Label {
  node: number;
  sw: number[];
  t: number;
  f: number;
  m: number;
  prev: Label | null;
  step: { type: string; edge?: number; gate?: string; label?: string; sw?: number[] };
  dead?: boolean;
}

/**
 * Binary-sun levels (Level 1) move both suns with the player's progress down the valley: the game reads the player's z
 * (mechanics/movers.ts binaryProgress -> evalBinarySuns, which blends the binary / figure-8 / eclipse acts). The solver moves a
 * virtual player along the nav graph, so it must put the player at the position it is sampling (K.P.pos.z) before it
 * sets the suns, or every sample would see the spawn's sun. Quantised to SUN_Z_STEP metres (progress changes 0.4% per m)
 * so def.apply is not re-run for every sample; the player's real z is restored afterwards.
 */
export const SUN_Z_STEP = 1;
/** max entries in a per-solve light-sample memo before it is cleared (pure cache; V8 Maps fail past 2^24 entries) */
const SAMPLE_CACHE_CAP = 2000000;

let lastSky: { tb: number; sw: number[] } | null = null;

export function solveLevel(K: EngineKit, w: WorldInstance, opts: SolveOptions = {}): SolveResult {
  const z0 = K.P.pos.z;
  lastSky = null;
  try {
    return solveLevelAt(K, w, opts);
  } finally {
    K.P.pos.z = z0;
    if (lastSky) {
      // leave the sky as the solver always did: its last applied time and switches, at the player's real z
      K.setSunAt(lastSky.tb);
      w.def?.apply?.(w, K, lastSky.tb, true, lastSky.sw);
    }
    lastSky = null;
  }
}

function solveLevelAt(K: EngineKit, w: WorldInstance, opts: SolveOptions): SolveResult {
  const T0 = performance.now();
  const nav = w.nav!;
  const nodes = nav.nodes;
  const edges = nav.edges;
  const def = w.def!;
  const R = w.rules;
  const TH = levelPhysics(w.def && w.def.id).thresholds; // level physics (same thresholds the game uses)
  const DAY = w.day;
  const CYC = w.day + w.night;
  const t0 = opts.t0 ?? w.startF * DAY;
  const tEnd = opts.tEnd ?? (w.mechanics ? t0 + 2 * CYC : DAY * 0.985);
  const wrap = (t: number) => ((t % CYC) + CYC) % CYC;
  const allowWait = opts.wait !== false;
  const allowAct = opts.act !== false;
  const SPEED = opts.speed ?? 5.6;
  const CLIMB = 4.2;
  const WAITSTEP = opts.waitStep ?? 2;
  const maxExp = opts.maxExpansions ?? 600000;
  const FLOOR = opts.margin ?? 0.5;
  const BAN = new Set(opts.ban || []);
  const GOAL = opts.goal ?? nav.goal;
  const p = K.V3();
  const swKey = (sw: number[]) => sw.join('');
  const keyDep = !!def.swAffectsLight;
  const BINARY = !!(def.suns && def.suns.binary);
  const BIN = BINARY && opts.sunModel !== 'spawn';
  if (BINARY && !BIN) K.P.pos.z = nodes[nav.start].p[2]; // 'spawn' model: every sample sees the suns as at the spawn
  const ZSTEP = opts.sunZStep ?? SUN_Z_STEP;

  const cache = new Map<string, number>();
  let applied = '';
  /** set the suns (and the level's state) for time tb, switch state sw, at a player z (binary-sun levels read it) */
  const quantZ = (z: number): number => (BIN ? (ZSTEP > 0 ? Math.round(z / ZSTEP) * ZSTEP : Math.round(z * 100) / 100) : 0);
  function syncSky(tb: number, sw: number[], z: number): void {
    const zq = quantZ(z);
    const ak = `${tb}|${swKey(sw)}|${zq}`;
    if (ak === applied) return;
    if (BIN) K.P.pos.z = zq;
    K.setSunAt(tb);
    def.apply?.(w, K, tb, true, sw);
    applied = ak;
    lastSky = { tb, sw };
  }
  const M = w.mechanics;
  const TER = w.terrain || null;
  const sampleCache = M ? new Map<string, any>() : null;

  // Minimal subset of switch indices that can affect lighting/evalRate (null = fall back to all switches).
  const addTriggerSw = (tr: any, out: Set<number>): void => {
    if (!tr) return;
    if (typeof tr.sw === 'number') out.add(tr.sw);
    if (Array.isArray(tr.allSw)) for (const idx of tr.allSw) if (typeof idx === 'number') out.add(idx);
  };
  const addSwOffsetSw = (so: any, out: Set<number>): void => {
    if (!so) return;
    const items = Array.isArray(so) ? so : [so];
    for (const it of items) {
      if (Array.isArray(it?.sw)) for (const idx of it.sw) if (typeof idx === 'number') out.add(idx);
      else if (typeof it?.sw === 'number') out.add(it.sw);
    }
  };
  const isEmptyFn = (fn: unknown): boolean =>
    typeof fn !== 'function' ||
    /^\s*(?:function\s*\w*\s*|async\s*)?(?:\w+\s*)?\([^)]*\)\s*(?:=>)?\s*\{\s*\}\s*$/.test(fn.toString());
  let lightSwIndices: number[] | null = [];
  if (keyDep) {
    if (!M || !isEmptyFn(def._mechOrigApply)) {
      lightSwIndices = null;
    } else {
      const swSet = new Set<number>();
      let unknown = false;
      if (Array.isArray(M.movers)) {
        for (const m of M.movers) {
          if (!(m.occObj || m.occList || m.kind === 'light' || m.kind === 'drainZone' || m.kind === 'sun')) continue;
          addTriggerSw(m.motion?.trigger, swSet);
          addSwOffsetSw(m.motion?.swOffset, swSet);
          addTriggerSw(m.enabledBy?.trigger, swSet);
        }
      }
      if (M.goodSun) {
        addTriggerSw(M.goodSun.motion?.trigger, swSet);
        addSwOffsetSw(M.goodSun.motion?.swOffset, swSet);
      }
      if (M.evilSun) {
        addTriggerSw(M.evilSun.motion?.trigger, swSet);
        addSwOffsetSw(M.evilSun.motion?.swOffset, swSet);
        addTriggerSw(M.evilSun.trigger, swSet);
      }
      if (M.zones && Array.isArray(M.zones.list)) {
        for (const z of M.zones.list) {
          if (z.mechType !== 'front' || !z.mech) continue;
          if (typeof z.mech.base === 'function') {
            unknown = true;
            break;
          }
          if (Array.isArray(z.mech.braziers)) for (const idx of z.mech.braziers) if (typeof idx === 'number') swSet.add(idx);
          if (Array.isArray(z.mech.sw)) for (const idx of z.mech.sw) if (typeof idx === 'number') swSet.add(idx);
        }
      }
      if (Array.isArray(def.triggers)) {
        for (const tr of def.triggers) {
          for (const a of tr?.actions || []) {
            if (a?.type === 'evilSunRise' && typeof a.sw === 'number') swSet.add(a.sw);
          }
        }
      }
      lightSwIndices = unknown || swSet.size === 0 ? null : [...swSet].sort((a, b) => a - b);
    }
  }
  const lightSwKey = (sw: number[]): string => {
    if (lightSwIndices === null) return '|' + swKey(sw);
    if (lightSwIndices.length === 0) return '';
    let s = '|';
    for (let i = 0; i < lightSwIndices.length; i++) s += sw[lightSwIndices[i]] ?? 0;
    return s;
  };

  function boxRampSupport(x: number, z: number, maxY: number): number {
    let g = -1e9;
    const bList = w.boxes || K.boxes || [];
    for (let i = 0; i < bList.length; i++) {
      const b = bList[i];
      if (b.lip || b.gap || b.y1 > maxY || b.y1 < g) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) g = b.y1;
    }
    const rList = w.ramps || K.ramps || [];
    for (let i = 0; i < rList.length; i++) {
      const r = rList[i];
      const px = x - r.ax;
      const pz = z - r.az;
      const s = px * r.ux + pz * r.uz;
      if (s < -0.2 || s > r.len + 0.2) continue;
      if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
      const h = r.ay + r.dy * Math.max(0, Math.min(1, s / r.len));
      if (h <= maxY + 0.35 && h > g) g = h;
    }
    return g;
  }

  function nodeY(nd: NavNode): number {
    const P = nd.p;
    if (!TER) return P[1];
    if (P[1] != null) return Math.max(P[1], TER.groundAt(P[0], P[2]));
    return TER.groundAt(P[0], P[2]);
  }

  // Strictly admissible, consistent lower-bound travel time hTime[node] to GOAL via backward Dijkstra on the nav graph.
  // Using per-edge exact minDt avoids cliff/jump maxSpeed inflation and follows walls/spiral climbs.
  const nodeYs = new Float64Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) nodeYs[i] = nodeY(nodes[i]);
  let maxDrag = 1;
  if (M) {
    if (M.zones && Array.isArray(M.zones.list)) {
      for (const z of M.zones.list) if (typeof z.drag === 'number' && z.drag > maxDrag) maxDrag = z.drag;
    }
    if (Array.isArray(M.movers)) {
      for (const m of M.movers) {
        if (m.drainCfg && typeof m.drainCfg.drag === 'number' && m.drainCfg.drag > maxDrag) maxDrag = m.drainCfg.drag;
      }
    }
  }
  const invDrag = 1 / maxDrag;
  const revAdj: [number, number][][] = nodes.map(() => []);
  const revEdgeIdx: number[][] = nodes.map(() => []);
  const edgeMinDt = (e: NavEdge, from: number, to: number): number => {
    const A = nodes[from].p;
    const B = nodes[to].p;
    const Ay = nodeYs[from];
    const By = nodeYs[to];
    if (e.kind === 'jump' && By - Ay > 2.4) return Infinity;
    const d2 = Math.hypot(B[0] - A[0], B[2] - A[2]);
    const dy = Math.abs(By - Ay);
    if (e.kind === 'climb') return (dy / CLIMB) * invDrag;
    if (e.kind === 'drop') return 1.1 * invDrag;
    if (e.kind === 'jump') return Math.max(0.65, d2 / SPEED) * invDrag;
    if (TER) return ((d2 > 1e-6 ? d2 : dy * 0.5) / SPEED) * invDrag;
    return (Math.hypot(d2, dy * 0.3) / SPEED) * invDrag;
  };
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (BAN.size && (BAN.has(nodes[e.a].name) || BAN.has(nodes[e.b].name))) continue;
    const dtAB = edgeMinDt(e, e.a, e.b);
    if (dtAB < Infinity) {
      revAdj[e.b].push([e.a, dtAB]);
      revEdgeIdx[e.b].push(i);
    }
    if (!e.one) {
      const dtBA = edgeMinDt(e, e.b, e.a);
      if (dtBA < Infinity) {
        revAdj[e.a].push([e.b, dtBA]);
        revEdgeIdx[e.a].push(i);
      }
    }
  }
  const backwardTimeTo = (target: number): Float32Array => {
    const dist = new Float32Array(nodes.length);
    dist.fill(Infinity);
    dist[target] = 0;
    const hHeap: number[] = [target];
    const hPush = (u: number) => {
      hHeap.push(u);
      let i = hHeap.length - 1;
      while (i > 0) {
        const j = (i - 1) >> 1;
        if (dist[hHeap[j]] <= dist[hHeap[i]]) break;
        [hHeap[i], hHeap[j]] = [hHeap[j], hHeap[i]];
        i = j;
      }
    };
    const hPop = (): number => {
      const top = hHeap[0];
      const last = hHeap.pop()!;
      if (hHeap.length) {
        hHeap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let s = i;
          if (l < hHeap.length && dist[hHeap[l]] < dist[hHeap[s]]) s = l;
          if (r < hHeap.length && dist[hHeap[r]] < dist[hHeap[s]]) s = r;
          if (s === i) break;
          [hHeap[i], hHeap[s]] = [hHeap[s], hHeap[i]];
          i = s;
        }
      }
      return top;
    };
    const done = new Uint8Array(nodes.length);
    while (hHeap.length) {
      const u = hPop();
      if (done[u]) continue;
      done[u] = 1;
      const du = dist[u];
      const lst = revAdj[u];
      for (let i = 0; i < lst.length; i++) {
        const [v, dt] = lst[i];
        const nd = du + dt;
        if (nd < dist[v]) {
          dist[v] = nd;
          hPush(v);
        }
      }
    }
    return dist;
  };
  const hTime = backwardTimeTo(GOAL);

  // Switch-aware admissible lower bound: if a monotone set-to-1 switch is conjunctively required by a gate
  // separating `node` from GOAL and is still 0, any valid path must visit an act node setting it first.
  const sw0 = (opts.sw0 || (def.swInit ? def.swInit(w) : [])).slice();
  const triggerSw = new Set<number>();
  if (Array.isArray(def.triggers)) {
    for (const tr of def.triggers) {
      for (const a of tr?.actions || []) {
        if ((a?.type === 'setSw' || a?.type === 'evilSunRise') && typeof a.sw === 'number') triggerSw.add(a.sw);
      }
    }
  }
  interface ReqSw {
    sw: number;
    neededAt: Uint8Array;
    acts: { node: number; distTo: Float32Array; postTime: number; needsSw: number[] }[];
  }
  const reqSwitches: ReqSw[] = [];
  if (allowAct && sw0.length > 0) {
    syncSky(Math.round(wrap(t0) * 2) / 2, sw0, nodes[opts.start ?? nav.start].p[2]);
    const actsBySw: number[][] = Array.from({ length: sw0.length }, () => []);
    const nonMono = new Set<number>(triggerSw);
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i].act;
      if (!a || a.sw < 0 || a.sw >= sw0.length) continue;
      if (a.kind === 'set' && (a.v ?? 1) === 1) actsBySw[a.sw].push(i);
      else nonMono.add(a.sw);
    }
    const allOnes = new Array(sw0.length).fill(1);
    const revNeeded = (blocked: Uint8Array): Uint8Array => {
      const can = new Uint8Array(nodes.length);
      can[GOAL] = 1;
      const q: number[] = [GOAL];
      for (let qi = 0; qi < q.length; qi++) {
        const u = q[qi];
        const lst = revEdgeIdx[u];
        for (let i = 0; i < lst.length; i++) {
          const ei = lst[i];
          if (blocked[ei]) continue;
          const e = edges[ei];
          const v = e.b === u ? e.a : e.b;
          if (!can[v]) {
            can[v] = 1;
            q.push(v);
          }
        }
      }
      const needed = new Uint8Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) if (!can[i]) needed[i] = 1;
      return needed;
    };
    const reqBySw = new Map<number, ReqSw>();
    for (let s = 0; s < sw0.length; s++) {
      if (nonMono.has(s) || actsBySw[s].length === 0) continue;
      const testSw = allOnes.slice();
      testSw[s] = 0;
      const blocked = new Uint8Array(edges.length);
      let anyBlocked = false;
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
        if (e.gate && e.gate(w, allOnes) && !e.gate(w, testSw)) {
          blocked[ei] = 1;
          anyBlocked = true;
        }
      }
      if (!anyBlocked) continue;
      const neededAt = revNeeded(blocked);
      const acts = actsBySw[s].map((ni) => {
        const a = nodes[ni].act!;
        const dur = a.dur ?? SUN_ACT.solverStep;
        return { node: ni, distTo: backwardTimeTo(ni), postTime: dur + hTime[ni], needsSw: a.needsSw ? a.needsSw.slice() : [] };
      });
      const r: ReqSw = { sw: s, neededAt, acts };
      reqSwitches.push(r);
      reqBySw.set(s, r);
    }
    for (let i = 0; i < reqSwitches.length; i++) {
      const r = reqSwitches[i];
      if (r.acts.length !== 1) continue;
      const a0 = r.acts[0];
      for (const pSw of a0.needsSw) {
        if (nonMono.has(pSw) || actsBySw[pSw].length === 0) continue;
        if (!reqBySw.has(pSw)) {
          const neededAt = new Uint8Array(r.neededAt);
          const acts = actsBySw[pSw].map((ni) => {
            const a = nodes[ni].act!;
            const dur = a.dur ?? SUN_ACT.solverStep;
            return { node: ni, distTo: backwardTimeTo(ni), postTime: dur + a0.distTo[ni] + a0.postTime, needsSw: a.needsSw ? a.needsSw.slice() : [] };
          });
          const pr: ReqSw = { sw: pSw, neededAt, acts };
          reqSwitches.push(pr);
          reqBySw.set(pSw, pr);
        }
      }
    }
  }
  const hAt = (node: number, sw: number[]): number => {
    let h = hTime[node];
    if (h === Infinity) return Infinity;
    for (let i = 0; i < reqSwitches.length; i++) {
      const r = reqSwitches[i];
      if (sw[r.sw] || !r.neededAt[node]) continue;
      let best = Infinity;
      for (let j = 0; j < r.acts.length; j++) {
        const a = r.acts[j];
        const v = a.distTo[node] + a.postTime;
        if (v < best) best = v;
      }
      if (best > h) h = best;
    }
    return h;
  };

  function mechSample(x: number, y: number, z: number, t: number, sw: number[]) {
    const tb = Math.round(wrap(t) * 2) / 2;
    const k = `${x.toFixed(1)},${y.toFixed(1)},${BIN && ZSTEP <= 0 ? z.toFixed(2) : z.toFixed(1)}|${tb}${lightSwKey(sw)}${BIN ? '|' + quantZ(z) : ''}`;
    let r = sampleCache!.get(k);
    if (r !== undefined) return r;
    syncSky(tb, sw, z);
    p.set(x, y, z);
    r = M.evalRate(p, tb, sw);
    // pure memo: clearing it changes no result, and keeps one long leg under V8's 2^24 Map entry limit
    // (village reach legs hit 'Map maximum size exceeded' at ~3 GB, p4f/p4g)
    if (sampleCache!.size >= SAMPLE_CACHE_CAP) sampleCache!.clear();
    sampleCache!.set(k, r);
    return r;
  }

  function sample(x: number, y: number, z: number, t: number, sw: number[]): number {
    const tb = Math.round(wrap(t) * 2) / 2;
    const k = `${x.toFixed(1)},${y.toFixed(1)},${BIN && ZSTEP <= 0 ? z.toFixed(2) : z.toFixed(1)}|${tb}${lightSwKey(sw)}${BIN ? '|' + quantZ(z) : ''}`;
    let v = cache.get(k);
    if (v !== undefined) return v;
    syncSky(tb, sw, z);
    p.set(x, y, z);
    if (K.nearLamp(p)) v = -1;
    else {
      let e = tb >= DAY ? 0 : K.sunExposure(p);
      if (def.light) e = Math.max(e, def.light(w, K, p));
      v = e;
    }
    if (cache.size >= SAMPLE_CACHE_CAP) cache.clear(); // pure memo, see sampleCache
    cache.set(k, v);
    return v;
  }

  const rate = (v: number, t: number) =>
    v < 0 ? 40 : v > TH.sunAbove ? R.sun : v > TH.dappleAbove ? -R.dapple : -(wrap(t) >= DAY ? R.night : R.shade);

  const rateAt = M
    ? (x: number, y: number, z: number, t: number, sw: number[]) => mechSample(x, y, z, t, sw).rate
    : (x: number, y: number, z: number, t: number, sw: number[]) => rate(sample(x, y, z, t, sw), t);

  /** sun on a spot (0..1) the way the game's mirrors test it: day-time sun exposure, no lamp or beam light */
  const sunAtAct = (x: number, y: number, z: number, t: number, sw: number[]): number => {
    const tb = Math.round(wrap(t) * 2) / 2;
    if (tb >= DAY) return 0;
    syncSky(tb, sw, z);
    p.set(x, y, z);
    return K.sunExposure(p);
  };

  /** Anti-Sun shade (0..1) on a spot the way the game's eclipse mirrors test it (puzzles.ts: antiShade > 0.30, daytime only) */
  const antiAtAct = (x: number, y: number, z: number, t: number, sw: number[]): number => {
    const tb = Math.round(wrap(t) * 2) / 2;
    if (tb >= DAY) return 0;
    syncSky(tb, sw, z);
    p.set(x, y, z);
    return M && M.light && M.light.evilAt ? M.light.evilAt(p) : 0;
  };

  const gateOK = (e: { gate?: (w: WorldInstance, sw: number[]) => boolean }, t: number, sw: number[], z: number) => {
    if (!e.gate) return true;
    const tb = Math.round(wrap(t) * 2) / 2;
    syncSky(tb, sw, z);
    return e.gate(w, sw);
  };

  function traverse(e: NavEdge, from: number, t: number, m: number, sw: number[]) {
    const ndA = nodes[from];
    const ndB = nodes[from === e.a ? e.b : e.a];
    const A = ndA.p;
    const B = ndB.p;
    const Ay = nodeY(ndA);
    const By = nodeY(ndB);
    if (!gateOK(e, t, sw, A[2])) return null;

    let pts: [number, number, number, number][];
    if (e.kind === 'climb') {
      const n = Math.max(2, Math.ceil(Math.abs(By - Ay) / 0.5));
      pts = [];
      for (let i = 1; i <= n; i++) {
        pts.push([A[0], Ay + ((By - Ay) * i) / n, A[2], Math.abs(By - Ay) / n / CLIMB]);
      }
    } else if (e.kind === 'drop') {
      pts = [
        [B[0], (Ay + By) / 2, B[2], 0.5],
        [B[0], By, B[2], 0.6],
      ];
    } else if (e.kind === 'jump') {
      if (By - Ay > 2.4) return null;
      const L = Math.hypot(B[0] - A[0], B[2] - A[2]);
      const totDt = Math.max(0.65, L / SPEED);
      const n = 4;
      pts = [];
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const x = A[0] + (B[0] - A[0]) * u;
        const z = A[2] + (B[2] - A[2]) * u;
        const y = Ay + (By - Ay) * u + 4 * 0.9 * u * (1 - u);
        pts.push([x, y, z, totDt / n]);
      }
    } else if (TER) {
      const L2 = Math.hypot(B[0] - A[0], B[2] - A[2]);
      const stepDist = Math.min(0.8, Math.max(0.45, TER.res * 0.4));
      const n = Math.max(2, Math.ceil(L2 / stepDist));
      pts = [];
      let prevX = A[0];
      let prevZ = A[2];
      const prevBg = boxRampSupport(prevX, prevZ, Ay + TER.stepHeight + 0.05);
      let prevY = prevBg > TER.groundAt(prevX, prevZ) - 0.14 ? prevBg : TER.groundAt(prevX, prevZ);
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const x = A[0] + (B[0] - A[0]) * u;
        const z = A[2] + (B[2] - A[2]) * u;
        const th = TER.groundAt(x, z);
        const bg = boxRampSupport(x, z, prevY + TER.stepHeight + 0.05);
        const onBox = bg > th - 0.14 && bg <= prevY + TER.stepHeight + 0.05;
        if (!onBox && !TER.inBounds(x, z, 0)) return null;
        const y = onBox ? bg : th;
        const dy = y - prevY;
        const ds = Math.hypot(x - prevX, z - prevZ);
        if (!onBox) {
          if (dy > TER.stepHeight + 1e-4) return null;
          if (dy > 0.008 && ds > 1e-5) {
            const norm = TER.normalAt(x, z);
            if (norm.y < TER.minNy || dy / ds > TER.maxSlopeTan + 0.04) {
              const hl = Math.hypot(norm.x, norm.z);
              const ux = hl > 1e-5 ? -norm.x / hl : (x - prevX) / ds;
              const uz = hl > 1e-5 ? -norm.z / hl : (z - prevZ) / ds;
              const hAhead = TER.groundAt(x + ux * 0.85, z + uz * 0.85);
              if (hAhead > prevY + TER.stepHeight + 0.1) return null;
            }
          }
        }
        const d3 = Math.hypot(ds, dy * 0.5);
        pts.push([x, y, z, d3 / SPEED]);
        prevX = x;
        prevY = y;
        prevZ = z;
      }
    } else {
      const L = Math.hypot(B[0] - A[0], B[2] - A[2], (By - Ay) * 0.3);
      const n = Math.max(1, Math.ceil(L / 1.0));
      pts = [];
      for (let i = 1; i <= n; i++) {
        pts.push([
          A[0] + ((B[0] - A[0]) * i) / n,
          Ay + ((By - Ay) * i) / n,
          A[2] + ((B[2] - A[2]) * i) / n,
          L / n / SPEED,
        ]);
      }
    }

    let curSw = sw;
    for (const [x, y, z, dt] of pts) {
      if (M && M.evalTriggersForSolver) {
        const nextSw = M.evalTriggersForSolver(x, y, z, t, curSw);
        if (nextSw) curSw = nextSw;
      }
      const st = M ? mechSample(x, y, z, t, curSw) : null;
      const stepDt = st ? dt / st.drag : dt;
      m = Math.min(100, m + (st ? st.rate : rate(sample(x, y, z, t, curSw), t)) * stepDt);
      t += stepDt;
      if (m <= FLOOR || t > tEnd) return null;
      if (e.gateAll && !gateOK(e, t, curSw, z)) return null;
    }
    if (!gateOK(e, t, curSw, pts.length ? pts[pts.length - 1][2] : B[2])) return null;
    return { t, m, sw: curSw };
  }

  const adj: number[][] = nodes.map(() => []);
  edges.forEach((e, i) => {
    adj[e.a].push(i);
    if (!e.one) adj[e.b].push(i);
  });

  const startNode = opts.start ?? nav.start;
  const m0 = opts.m0 ?? 100;
  let found: Label | null = null;
  let exp = 0;

  const runSearch = (hWeight: number, budget: number): boolean => {
    const heap: Label[] = [];
    const less = (a: Label, b: Label): boolean =>
      a.f !== b.f ? a.f < b.f : a.t !== b.t ? a.t > b.t : a.m > b.m;
    const push = (l: Label) => {
      heap.push(l);
      let i = heap.length - 1;
      while (i > 0) {
        const j = (i - 1) >> 1;
        if (!less(heap[i], heap[j])) break;
        [heap[i], heap[j]] = [heap[j], heap[i]];
        i = j;
      }
    };
    const pop = (): Label => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let s = i;
          if (l < heap.length && less(heap[l], heap[s])) s = l;
          if (r < heap.length && less(heap[r], heap[s])) s = r;
          if (s === i) break;
          [heap[i], heap[s]] = [heap[s], heap[i]];
          i = s;
        }
      }
      return top;
    };

    const labels = new Map<string, Label>();
    const firstSeen = new Set<string>();
    const add = (
      node: number,
      sw: number[],
      t: number,
      m: number,
      prev: Label | null,
      step: Label['step']
    ) => {
      if (!allowWait) {
        const kk = node + '|' + swKey(sw);
        if (firstSeen.has(kk)) return;
        firstSeen.add(kk);
      }
      const h = hAt(node, sw);
      if (t + h > tEnd) return;
      const tb = Math.floor(t * 2);
      const k = node + '|' + swKey(sw) + '|';
      const o1 = labels.get(k + tb);
      const o0 = labels.get(k + (tb - 1));
      if ((o1 && o1.m >= m - 0.5) || (o0 && o0.m >= m + 3)) return;
      if (o1) o1.dead = true;
      const lab: Label = { node, sw, t, f: t + hWeight * h, m, prev, step };
      labels.set(k + tb, lab);
      push(lab);
    };

    add(startNode, sw0, t0, m0, null, { type: 'start' });
    const limit = exp + budget;
    while (heap.length && exp < limit) {
      const l = pop();
      if (l.dead) continue;
      exp++;
      if (l.node === GOAL) {
        found = l;
        return true;
      }
      for (const ei of adj[l.node]) {
        const e = edges[ei];
        if (BAN.size && (BAN.has(nodes[e.a].name) || BAN.has(nodes[e.b].name))) continue;
        const r = traverse(e, l.node, l.t, l.m, l.sw);
        if (!r) continue;
        const to = l.node === e.a ? e.b : e.a;
        add(to, r.sw || l.sw, r.t, r.m, l, { type: e.kind, edge: ei, gate: e.gateName });
      }
      const nd = nodes[l.node];
      const ndY = nodeYs[l.node];
      if (allowAct && nd.act) {
        const a = nd.act;
        const swOK = !a.needsSw || a.needsSw.every((i) => !!l.sw[i]);
        const nextVal =
          a.kind === 'toggle'
            ? 1 - l.sw[a.sw]
            : a.kind === 'set'
              ? (a.v ?? 1)
              : (l.sw[a.sw] + 1) % (a.n || 2);
        if (swOK && nextVal !== l.sw[a.sw]) {
          const sw = l.sw.slice();
          sw[a.sw] = nextVal;
          const P = nd.p;
          // optional act timing (additive: acts without dur/needsSun/needsEclipse behave exactly as before, one 0.6 s step)
          // needsSun/needsEclipse acts follow the shared charge rule (src/core/sun-act.ts): active at every slice, start to end
          const dur = a.dur ?? SUN_ACT.solverStep;
          let am = l.m;
          let at = l.t;
          const lit = (tt: number) => sunActLit(sunAtAct(P[0], ndY + SUN_ACT.probeUp, P[2], tt, l.sw));
          const ecl = (tt: number) => eclipseActLit(antiAtAct(P[0], ndY + SUN_ACT.probeUp, P[2], tt, l.sw));
          let condOK = (!a.needsSun || lit(at)) && (!a.needsEclipse || ecl(at));
          for (let left = dur; left > 1e-9 && am > FLOOR && condOK; left -= SUN_ACT.solverStep) {
            const dt = Math.min(SUN_ACT.solverStep, left);
            am = Math.min(100, am + rateAt(P[0], ndY, P[2], at, l.sw) * dt);
            at += dt;
            if (a.needsSun && !lit(at)) condOK = false;
            if (a.needsEclipse && !ecl(at)) condOK = false;
          }
          if (am > FLOOR && condOK) add(l.node, sw, at, am, l, { type: 'act', label: a.label, sw: sw.slice() });
        }
      }
      if (allowWait && !nd.noWait) {
        let t = l.t;
        let m = l.m;
        let ok = true;
        const P = nd.p;
        for (let i = 0; i < 4; i++) {
          if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, l.sw, nd.p[2])) {
            ok = false;
            break;
          }
          m = Math.min(100, m + (rateAt(P[0], ndY, P[2], t, l.sw) * WAITSTEP) / 4);
          t += WAITSTEP / 4;
          if (m <= FLOOR || t > tEnd) {
            ok = false;
            break;
          }
          if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, l.sw, nd.p[2])) {
            ok = false;
            break;
          }
        }
        if (ok) add(l.node, l.sw, t, m, l, { type: 'wait' });
      }
    }
    return heap.length === 0; // true = search space completely exhausted (proved infeasible)
  };

  // Pass 1: strictly admissible A* (w=1) for optimal arrival time & exact Level 1 results.
  // Pass 2 (only if Pass 1 hits its budget while states remain open, e.g. multi-wait long levels): weighted A* (w=5) reusing the warm light cache.
  const pass1Budget = allowWait && maxExp >= 100000 ? Math.min(40000, Math.floor(maxExp * 0.25)) : maxExp;
  const done1 = runSearch(1, pass1Budget);
  if (!found && !done1 && exp < maxExp) {
    runSearch(5, maxExp - exp);
  }

  const res: SolveResult = {
    ok: !!found,
    expansions: exp,
    ms: Math.round(performance.now() - T0),
    t0,
    f0: t0 / DAY,
    samples: cache.size,
  };
  if (found) {
    const chain: Label[] = [];
    for (let l: Label | null = found; l; l = l.prev) chain.unshift(l);
    const steps: SolveStep[] = [];
    for (const l of chain) {
      const s: SolveStep = {
        type: l.step.type,
        node: nodes[l.node].name,
        t: +l.t.toFixed(1),
        f: +(wrap(l.t) / DAY).toFixed(3),
        day: Math.floor(l.t / CYC) + 1,
        m: Math.round(l.m),
        label: l.step.label,
        gate: l.step.gate,
        sw: l.sw.join(''),
        p: nodes[l.node].p,
      };
      const last = steps[steps.length - 1];
      if (last && s.type === 'wait' && last.type === 'wait') {
        Object.assign(last, { t: s.t, f: s.f, m: s.m, node: s.node });
        continue;
      }
      steps.push(s);
    }
    res.steps = steps;
    res.tEndF = +(found.t / DAY).toFixed(3);
    res.tEnd = +found.t.toFixed(1);
    res.minMeter = Math.min(...chain.map((l) => l.m)).toFixed(0);
  }
  return res;
}

export function naiveCheck(K: EngineKit, w: WorldInstance) {
  const z0 = K.P.pos.z;
  naiveSky = null;
  try {
    return naiveCheckAt(K, w);
  } finally {
    K.P.pos.z = z0;
    if (naiveSky) {
      K.setSunAt(naiveSky.t);
      w.def?.apply?.(w, K, naiveSky.t, true, naiveSky.sw);
    }
    naiveSky = null;
  }
}
let naiveSky: { t: number; sw: number[] } | null = null;

function naiveCheckAt(K: EngineKit, w: WorldInstance) {
  const binary = !!(w.def && w.def.suns && w.def.suns.binary); // the suns follow the player's z (see solveLevel)
  const nav = w.nav!;
  const nodes = nav.nodes;
  const edges = nav.edges;
  const def = w.def!;
  const sw0 = (def.swInit ? def.swInit(w) : []).slice();
  const t0 = w.startF * w.day;
  if (binary) K.P.pos.z = nodes[nav.start].p[2];
  K.setSunAt(t0);
  def.apply?.(w, K, t0, true, sw0);
  naiveSky = { t: t0, sw: sw0 };

  const S = nodes[nav.start].p;
  const G = nodes[nav.goal].p;
  let walls = 0;
  for (const b of K.boxes) {
    if (b.thin || b.y1 < Math.min(S[1], G[1]) + 0.3 || b.y0 > Math.max(S[1], G[1]) + 1) continue;
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const x = S[0] + (G[0] - S[0]) * t;
      const z = S[2] + (G[2] - S[2]) * t;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) {
        walls++;
        break;
      }
    }
  }

  const dist = nodes.map(() => Infinity);
  const prev = nodes.map(() => -1);
  dist[nav.start] = 0;
  const done = new Set<number>();
  const adj: number[][] = nodes.map(() => []);
  edges.forEach((e, i) => {
    adj[e.a].push(i);
    if (!e.one) adj[e.b].push(i);
  });

  while (true) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!done.has(i) && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u < 0) break;
    done.add(u);
    for (const ei of adj[u]) {
      const e = edges[ei];
      if (e.gate && !e.gate(w, sw0)) continue;
      const v = u === e.a ? e.b : e.a;
      const A = nodes[u].p;
      const B = nodes[v].p;
      const d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
      if (dist[u] + d < dist[v]) {
        dist[v] = dist[u] + d;
        prev[v] = u;
      }
    }
  }

  const out: any = { straightLineWalls: walls };
  if (!isFinite(dist[nav.goal])) {
    out.shortest = 'no route: the way is shut at the start (a gate/door/bridge must be opened first)';
  } else {
    const path: number[] = [];
    for (let v = nav.goal; v >= 0; v = prev[v]) path.unshift(v);
    out.shortestLen = Math.round(dist[nav.goal]);
    out.shortestPath = path.map((i) => nodes[i].name);
  }

  {
    const d2 = nodes.map(() => Infinity);
    const pv = nodes.map(() => -1);
    const dn = new Set<number>();
    d2[nav.start] = 0;
    while (true) {
      let u = -1;
      let best = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        if (!dn.has(i) && d2[i] < best) {
          best = d2[i];
          u = i;
        }
      }
      if (u < 0) break;
      dn.add(u);
      for (const ei of adj[u]) {
        const e = edges[ei];
        const v = u === e.a ? e.b : e.a;
        const A = nodes[u].p;
        const B = nodes[v].p;
        const d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
        if (d2[u] + d < d2[v]) {
          d2[v] = d2[u] + d;
          pv[v] = u;
        }
      }
    }
    const path: number[] = [];
    for (let v = nav.goal; v >= 0; v = pv[v]) path.unshift(v);
    const R = w.rules;
    const TH = levelPhysics(w.def && w.def.id).thresholds; // level physics (same thresholds the game uses)
    const p = K.V3();
    let t = t0;
    let m = 100;
    let died: string | null = null;
    let gateShut: string | null = null;
    const swR = sw0.slice();
    if (nodes.some((n) => n.act)) {
      for (const n of nodes) if (n.act && n.act.kind === 'toggle') swR[n.act.sw] = 1;
    }
    for (let i = 1; i < path.length && !died; i++) {
      const A = nodes[path[i - 1]].p;
      const B = nodes[path[i]].p;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      const n = Math.max(1, Math.ceil(L));
      const e = edges.find(
        (e2) => (e2.a === path[i - 1] && e2.b === path[i]) || (e2.b === path[i - 1] && e2.a === path[i])
      );
      if (binary) K.P.pos.z = A[2];
      K.setSunAt(t);
      def.apply?.(w, K, t, true, swR);
      naiveSky = { t, sw: swR };
      if (e && e.gate && !e.gate(w, swR) && !gateShut) {
        gateShut = `${e.gateName || 'gate'} shut at ${nodes[path[i]].name} (f=${(t / w.day).toFixed(2)})`;
      }
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        const x = A[0] + (B[0] - A[0]) * u;
        const z = A[2] + (B[2] - A[2]) * u;
        const y =
          e && e.kind === 'jump'
            ? A[1] + (B[1] - A[1]) * u + 4 * 0.9 * u * (1 - u)
            : w.terrain
              ? w.terrain.groundAt(x, z)
              : A[1] + (B[1] - A[1]) * u;
        const dt = L / n / 8.4;
        if (binary) K.P.pos.z = z;
        K.setSunAt(t);
        def.apply?.(w, K, t, true, swR);
      naiveSky = { t, sw: swR };
        p.set(x, y, z);
        if (w.mechanics) {
          const st = w.mechanics.evalRate(p, t, swR);
          const stepDt = dt / st.drag;
          m = Math.min(100, m + st.rate * stepDt);
          t += stepDt;
        } else {
          let v = K.sunExposure(p);
          if (def.light) v = Math.max(v, def.light(w, K, p));
          if (K.nearLamp(p)) v = -1;
          m = Math.min(100, m + (v < 0 ? 40 : v > TH.sunAbove ? R.sun : v > TH.dappleAbove ? -R.dapple : -R.shade) * dt);
          t += dt;
        }
        if (m <= 0) {
          died = `goes dark at ${nodes[path[i]].name} after ${Math.round(t - t0)} s (f=${(t / w.day).toFixed(2)})`;
          break;
        }
      }
    }
    out.rush = {
      route: path.map((i) => nodes[i].name).join(' > '),
      result: died || gateShut || `reaches the goal with ${Math.round(m)}% light`,
    };
  }
  return out;
}

// ------------------------------------------------------------------ Puzzle quality metrics & Greedy Foto

export interface QualityOptions extends SolveOptions {
  /** Walking/running speed for Greedy Foto (defaults to opts.speed ?? 5.6). */
  greedySpeed?: number;
  /** Low-meter threshold at which Greedy Foto ducks to an adjacent sunlit/lamp node (default 35). */
  greedyDuckMeter?: number;
  /** Maximum timing delay in seconds probed for slackSec (default 1.5). */
  maxSlackSec?: number;
  /** Reuse a precomputed SolveResult instead of running solveLevel again. */
  solveResult?: SolveResult;
  /** Optional custom score weights. */
  weights?: Partial<QualityScoreWeights>;
}

/**
 * Lightweight nav-graph simulator shared by runGreedyFoto and timing-perturbation replay.
 * Mirrors solveLevelAt / naiveCheckAt physics (speed, mechanics evalRate, gates, lamps, terrain, sun-acts)
 * without touching solveLevel's search behaviour.
 */
function createQualitySim(K: EngineKit, w: WorldInstance, opts: QualityOptions) {
  const nav = w.nav!;
  const nodes = nav.nodes;
  const edges = nav.edges;
  const def = w.def!;
  const R = w.rules;
  const TH = levelPhysics(w.def && w.def.id).thresholds;
  const DAY = w.day;
  const CYC = w.day + w.night;
  const t0 = opts.t0 ?? w.startF * DAY;
  const tEnd = opts.tEnd ?? (w.mechanics ? t0 + CYC : DAY * 0.985);
  const wrap = (t: number) => ((t % CYC) + CYC) % CYC;
  const CLIMB = 4.2;
  const M = w.mechanics;
  const TER = w.terrain || null;
  const BINARY = !!(def.suns && def.suns.binary);
  const BIN = BINARY && opts.sunModel !== 'spawn';
  const ZSTEP = opts.sunZStep ?? SUN_Z_STEP;
  const sw0 = (opts.sw0 || (def.swInit ? def.swInit(w) : [])).slice();
  const p = K.V3();

  if (BINARY && !BIN) K.P.pos.z = nodes[nav.start].p[2];

  let applied = '';
  let lastApplied: { tb: number; sw: number[] } | null = null;
  const quantZ = (z: number): number =>
    BIN ? (ZSTEP > 0 ? Math.round(z / ZSTEP) * ZSTEP : Math.round(z * 100) / 100) : 0;

  function syncSky(t: number, sw: number[], z: number): number {
    // 50 ms quantization preserves smooth timing-perturbation probing (+0.3, +0.5, binary search)
    const tb = Math.round(wrap(t) * 20) / 20;
    const zq = quantZ(z);
    const ak = `${tb}|${sw.join('')}|${zq}`;
    if (ak !== applied) {
      if (BIN) K.P.pos.z = zq;
      K.setSunAt(tb);
      def.apply?.(w, K, tb, true, sw);
      applied = ak;
      lastApplied = { tb, sw };
    }
    return tb;
  }

  function boxRampSupport(x: number, z: number, maxY: number): number {
    let g = -1e9;
    const bList = w.boxes || K.boxes || [];
    for (let i = 0; i < bList.length; i++) {
      const b = bList[i];
      if (b.lip || b.gap || b.y1 > maxY || b.y1 < g) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) g = b.y1;
    }
    const rList = w.ramps || K.ramps || [];
    for (let i = 0; i < rList.length; i++) {
      const r = rList[i];
      const px = x - r.ax;
      const pz = z - r.az;
      const s = px * r.ux + pz * r.uz;
      if (s < -0.2 || s > r.len + 0.2) continue;
      if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
      const h = r.ay + r.dy * Math.max(0, Math.min(1, s / r.len));
      if (h <= maxY + 0.35 && h > g) g = h;
    }
    return g;
  }

  function nodeY(nd: NavNode): number {
    const P = nd.p;
    if (!TER) return P[1];
    if (P[1] != null) return Math.max(P[1], TER.groundAt(P[0], P[2]));
    return TER.groundAt(P[0], P[2]);
  }

  function sampleStep(x: number, y: number, z: number, t: number, sw: number[]): { rate: number; drag: number } {
    const tb = syncSky(t, sw, z);
    p.set(x, y, z);
    if (M) {
      const st = M.evalRate(p, tb, sw);
      return { rate: st.rate, drag: st.drag };
    }
    let v: number;
    if (K.nearLamp(p)) v = -1;
    else {
      let e = tb >= DAY ? 0 : K.sunExposure(p);
      if (def.light) e = Math.max(e, def.light(w, K, p));
      v = e;
    }
    const rate =
      v < 0 ? 40 : v > TH.sunAbove ? R.sun : v > TH.dappleAbove ? -R.dapple : -(tb >= DAY ? R.night : R.shade);
    return { rate, drag: 1 };
  }

  function sunAtAct(x: number, y: number, z: number, t: number, sw: number[]): number {
    const tb = syncSky(t, sw, z);
    if (tb >= DAY) return 0;
    p.set(x, y, z);
    return K.sunExposure(p);
  }

  function antiAtAct(x: number, y: number, z: number, t: number, sw: number[]): number {
    const tb = syncSky(t, sw, z);
    if (tb >= DAY) return 0;
    p.set(x, y, z);
    return M && M.light && M.light.evilAt ? M.light.evilAt(p) : 0;
  }

  function gateOK(e: { gate?: (w: WorldInstance, sw: number[]) => boolean }, t: number, sw: number[], z: number): boolean {
    if (!e.gate) return true;
    syncSky(t, sw, z);
    return e.gate(w, sw);
  }

  function traverseEdge(
    e: NavEdge,
    from: number,
    tStart: number,
    mStart: number,
    swStart: number[],
    speed: number,
    floor: number
  ): {
    ok: boolean;
    t: number;
    m: number;
    minM: number;
    sw: number[];
    fracDone: number;
    reason: 'ok' | 'dark' | 'gate-shut' | 'terrain' | 'timeout';
  } {
    const ndA = nodes[from];
    const ndB = nodes[from === e.a ? e.b : e.a];
    const A = ndA.p;
    const B = ndB.p;
    const Ay = nodeY(ndA);
    const By = nodeY(ndB);
    if (!gateOK(e, tStart, swStart, A[2])) {
      return { ok: false, t: tStart, m: mStart, minM: mStart, sw: swStart, fracDone: 0, reason: 'gate-shut' };
    }

    let pts: [number, number, number, number][];
    if (e.kind === 'climb') {
      const n = Math.max(2, Math.ceil(Math.abs(By - Ay) / 0.5));
      pts = [];
      for (let i = 1; i <= n; i++) {
        pts.push([A[0], Ay + ((By - Ay) * i) / n, A[2], Math.abs(By - Ay) / n / CLIMB]);
      }
    } else if (e.kind === 'drop') {
      pts = [
        [B[0], (Ay + By) / 2, B[2], 0.5],
        [B[0], By, B[2], 0.6],
      ];
    } else if (e.kind === 'jump') {
      if (By - Ay > 2.4) {
        return { ok: false, t: tStart, m: mStart, minM: mStart, sw: swStart, fracDone: 0, reason: 'terrain' };
      }
      const L = Math.hypot(B[0] - A[0], B[2] - A[2]);
      const totDt = Math.max(0.65, L / speed);
      const n = 4;
      pts = [];
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const x = A[0] + (B[0] - A[0]) * u;
        const z = A[2] + (B[2] - A[2]) * u;
        const y = Ay + (By - Ay) * u + 4 * 0.9 * u * (1 - u);
        pts.push([x, y, z, totDt / n]);
      }
    } else if (TER) {
      const L2 = Math.hypot(B[0] - A[0], B[2] - A[2]);
      const stepDist = Math.min(0.8, Math.max(0.45, TER.res * 0.4));
      const n = Math.max(2, Math.ceil(L2 / stepDist));
      pts = [];
      let prevX = A[0];
      let prevZ = A[2];
      const prevBg = boxRampSupport(prevX, prevZ, Ay + TER.stepHeight + 0.05);
      let prevY = prevBg > TER.groundAt(prevX, prevZ) - 0.14 ? prevBg : TER.groundAt(prevX, prevZ);
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const x = A[0] + (B[0] - A[0]) * u;
        const z = A[2] + (B[2] - A[2]) * u;
        const th = TER.groundAt(x, z);
        const bg = boxRampSupport(x, z, prevY + TER.stepHeight + 0.05);
        const onBox = bg > th - 0.14 && bg <= prevY + TER.stepHeight + 0.05;
        if (!onBox && !TER.inBounds(x, z, 0)) {
          return { ok: false, t: tStart, m: mStart, minM: mStart, sw: swStart, fracDone: (i - 1) / n, reason: 'terrain' };
        }
        const y = onBox ? bg : th;
        const dy = y - prevY;
        const ds = Math.hypot(x - prevX, z - prevZ);
        if (!onBox) {
          if (dy > TER.stepHeight + 1e-4) {
            return { ok: false, t: tStart, m: mStart, minM: mStart, sw: swStart, fracDone: (i - 1) / n, reason: 'terrain' };
          }
          if (dy > 0.008 && ds > 1e-5) {
            const norm = TER.normalAt(x, z);
            if (norm.y < TER.minNy || dy / ds > TER.maxSlopeTan + 0.04) {
              const hl = Math.hypot(norm.x, norm.z);
              const ux = hl > 1e-5 ? -norm.x / hl : (x - prevX) / ds;
              const uz = hl > 1e-5 ? -norm.z / hl : (z - prevZ) / ds;
              const hAhead = TER.groundAt(x + ux * 0.85, z + uz * 0.85);
              if (hAhead > prevY + TER.stepHeight + 0.1) {
                return { ok: false, t: tStart, m: mStart, minM: mStart, sw: swStart, fracDone: (i - 1) / n, reason: 'terrain' };
              }
            }
          }
        }
        const d3 = Math.hypot(ds, dy * 0.5);
        pts.push([x, y, z, d3 / speed]);
        prevX = x;
        prevY = y;
        prevZ = z;
      }
    } else {
      const L = Math.hypot(B[0] - A[0], B[2] - A[2], (By - Ay) * 0.3);
      const n = Math.max(1, Math.ceil(L / 1.0));
      pts = [];
      for (let i = 1; i <= n; i++) {
        pts.push([
          A[0] + ((B[0] - A[0]) * i) / n,
          Ay + ((By - Ay) * i) / n,
          A[2] + ((B[2] - A[2]) * i) / n,
          L / n / speed,
        ]);
      }
    }

    let t = tStart;
    let m = mStart;
    let minM = mStart;
    let curSw = swStart;
    for (let i = 0; i < pts.length; i++) {
      const [x, y, z, dt] = pts[i];
      if (M && M.evalTriggersForSolver) {
        const nextSw = M.evalTriggersForSolver(x, y, z, t, curSw);
        if (nextSw) curSw = nextSw;
      }
      const st = sampleStep(x, y, z, t, curSw);
      const stepDt = dt / st.drag;
      m = Math.min(100, m + st.rate * stepDt);
      if (m < minM) minM = m;
      t += stepDt;
      if (m <= floor) {
        return { ok: false, t, m: Math.max(0, m), minM: Math.max(0, minM), sw: curSw, fracDone: i / pts.length, reason: 'dark' };
      }
      if (t > tEnd) {
        return { ok: false, t, m, minM, sw: curSw, fracDone: i / pts.length, reason: 'timeout' };
      }
      if (e.gateAll && !gateOK(e, t, curSw, z)) {
        return { ok: false, t, m, minM, sw: curSw, fracDone: i / pts.length, reason: 'gate-shut' };
      }
    }
    if (!gateOK(e, t, curSw, pts.length ? pts[pts.length - 1][2] : B[2])) {
      return { ok: false, t, m, minM, sw: curSw, fracDone: 1, reason: 'gate-shut' };
    }
    return { ok: true, t, m, minM, sw: curSw, fracDone: 1, reason: 'ok' };
  }

  function stepAct(
    nd: NavNode,
    tStart: number,
    mStart: number,
    swStart: number[],
    floor: number
  ): { ok: boolean; acted: boolean; t: number; m: number; minM: number; sw: number[]; reason: string } {
    const a = nd.act;
    if (!a) return { ok: true, acted: false, t: tStart, m: mStart, minM: mStart, sw: swStart, reason: 'ok' };
    if (a.needsSw && !a.needsSw.every((i) => !!swStart[i])) {
      return { ok: false, acted: false, t: tStart, m: mStart, minM: mStart, sw: swStart, reason: 'needs-sw' };
    }
    const nextVal =
      a.kind === 'toggle'
        ? 1 - swStart[a.sw]
        : a.kind === 'set'
          ? (a.v ?? 1)
          : (swStart[a.sw] + 1) % (a.n || 2);
    if (nextVal === swStart[a.sw]) {
      return { ok: true, acted: false, t: tStart, m: mStart, minM: mStart, sw: swStart, reason: 'ok' };
    }
    const ndY = nodeY(nd);
    const P = nd.p;
    const dur = a.dur ?? SUN_ACT.solverStep;
    let am = mStart;
    let minM = mStart;
    let at = tStart;
    const lit = (tt: number) => sunActLit(sunAtAct(P[0], ndY + SUN_ACT.probeUp, P[2], tt, swStart));
    const ecl = (tt: number) => eclipseActLit(antiAtAct(P[0], ndY + SUN_ACT.probeUp, P[2], tt, swStart));
    let sunOK = !a.needsSun || lit(at);
    let eclOK = !a.needsEclipse || ecl(at);
    for (let left = dur; left > 1e-9 && am > floor && sunOK && eclOK && at <= tEnd; left -= SUN_ACT.solverStep) {
      const dt = Math.min(SUN_ACT.solverStep, left);
      const st = sampleStep(P[0], ndY, P[2], at, swStart);
      am = Math.min(100, am + st.rate * dt);
      if (am < minM) minM = am;
      at += dt;
      if (a.needsSun) sunOK = lit(at);
      if (a.needsEclipse) eclOK = ecl(at);
    }
    if (!sunOK) return { ok: false, acted: false, t: at, m: am, minM, sw: swStart, reason: 'sun-act' };
    if (!eclOK) return { ok: false, acted: false, t: at, m: am, minM, sw: swStart, reason: 'eclipse-act' };
    if (am <= floor) return { ok: false, acted: false, t: at, m: Math.max(0, am), minM: Math.max(0, minM), sw: swStart, reason: 'dark' };
    if (at > tEnd) return { ok: false, acted: false, t: at, m: am, minM, sw: swStart, reason: 'timeout' };
    const nextSw = swStart.slice();
    nextSw[a.sw] = nextVal;
    return { ok: true, acted: true, t: at, m: am, minM, sw: nextSw, reason: 'ok' };
  }

  function stepWait(
    nd: NavNode,
    dur: number,
    tStart: number,
    mStart: number,
    swStart: number[],
    floor: number
  ): { ok: boolean; t: number; m: number; minM: number; reason: string } {
    if (dur <= 1e-6) return { ok: true, t: tStart, m: mStart, minM: mStart, reason: 'ok' };
    const slices = Math.max(2, Math.ceil(dur / 0.2));
    const dt = dur / slices;
    const ndY = nodeY(nd);
    const P = nd.p;
    let t = tStart;
    let m = mStart;
    let minM = mStart;
    for (let i = 0; i < slices; i++) {
      if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, swStart, P[2])) {
        return { ok: false, t, m, minM, reason: 'gate-shut' };
      }
      const st = sampleStep(P[0], ndY, P[2], t, swStart);
      m = Math.min(100, m + st.rate * dt);
      if (m < minM) minM = m;
      t += dt;
      if (m <= floor) return { ok: false, t, m: Math.max(0, m), minM: Math.max(0, minM), reason: 'dark' };
      if (t > tEnd) return { ok: false, t, m, minM, reason: 'timeout' };
      if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, swStart, P[2])) {
        return { ok: false, t, m, minM, reason: 'gate-shut' };
      }
    }
    return { ok: true, t, m, minM, reason: 'ok' };
  }

  function restoreSky(z0: number) {
    K.P.pos.z = z0;
    if (lastApplied) {
      K.setSunAt(lastApplied.tb);
      def.apply?.(w, K, lastApplied.tb, true, lastApplied.sw);
    }
  }

  return {
    nav,
    nodes,
    edges,
    t0,
    tEnd,
    sw0,
    nodeY,
    sampleStep,
    gateOK,
    traverseEdge,
    stepAct,
    stepWait,
    restoreSky,
  };
}

/**
 * Naive Greedy Foto bot: always moves directly toward the goal, ducks to an immediately adjacent
 * sunlit/lamp node when glow is low, never waits for moving shade, never backtracks for switches.
 */
export function runGreedyFoto(K: EngineKit, w: WorldInstance, opts: QualityOptions = {}): GreedyFotoResult {
  const z0 = K.P.pos.z;
  const sim = createQualitySim(K, w, opts);
  const speed = opts.greedySpeed ?? opts.speed ?? 5.6;
  const start = opts.start ?? sim.nav.start;
  const goal = opts.goal ?? sim.nav.goal;
  const m0 = opts.m0 ?? 100;
  try {
    return runGreedyPolicy({
      nodes: sim.nodes.map((nd) => ({ name: nd.name, p: nd.p, hasAct: !!nd.act })),
      edges: sim.edges.map((e) => ({ a: e.a, b: e.b, one: e.one })),
      start,
      goal,
      t0: sim.t0,
      tEnd: sim.tEnd,
      m0,
      sw0: sim.sw0,
      duckMeter: opts.greedyDuckMeter ?? 35,
      gateOK: (ei, t, sw, from) => sim.gateOK(sim.edges[ei], t, sw, sim.nodes[from].p[2]),
      rateAtNode: (idx, t, sw) => {
        const nd = sim.nodes[idx];
        return sim.sampleStep(nd.p[0], sim.nodeY(nd), nd.p[2], t, sw).rate;
      },
      traverse: (ei, from, t, m, sw) => sim.traverseEdge(sim.edges[ei], from, t, m, sw, speed, 0),
      tryAct: (idx, t, m, sw) => {
        const r = sim.stepAct(sim.nodes[idx], t, m, sw, 0);
        return { acted: r.ok && r.acted, t: r.ok ? r.t : t, m: r.ok ? r.m : m, minM: r.ok ? r.minM : m, sw: r.ok ? r.sw : sw };
      },
    });
  } finally {
    sim.restoreSky(z0);
  }
}

/**
 * Compute Paul's 4 puzzle-quality metrics and MAP-Elites behavior features for the current level
 * using the real solver, Greedy Foto bot, and timing-perturbation replay.
 */
export function qualityReport(K: EngineKit, w: WorldInstance, opts: QualityOptions = {}): PuzzleQualityReport {
  const smartResult = opts.solveResult ?? solveLevel(K, w, opts);
  const greedyResult = runGreedyFoto(K, w, opts);

  let slackSec = 0;
  let probes: TimingProbe[] = [];
  let replayMinMeter: number | undefined;

  if (smartResult.ok && smartResult.steps && smartResult.steps.length > 0) {
    const z0 = K.P.pos.z;
    const sim = createQualitySim(K, w, opts);
    const speed = opts.speed ?? 5.6;
    const m0 = opts.m0 ?? 100;
    const startIdx = opts.start ?? sim.nav.start;
    const nameToIdx = new Map<string, number>();
    for (let i = 0; i < sim.nodes.length; i++) nameToIdx.set(sim.nodes[i].name, i);

    const adj: number[][] = sim.nodes.map(() => []);
    sim.edges.forEach((e, ei) => {
      adj[e.a].push(ei);
      if (!e.one) adj[e.b].push(ei);
    });

    const findEdge = (from: number, to: number, kind: string, gate?: string): NavEdge | null => {
      let fallback: NavEdge | null = null;
      for (const ei of adj[from]) {
        const e = sim.edges[ei];
        const nb = e.a === from ? e.b : e.a;
        if (nb !== to) continue;
        if (e.kind === kind && (!gate || e.gateName === gate)) return e;
        if (!fallback) fallback = e;
      }
      return fallback;
    };

    const steps = smartResult.steps;
    const replayAtDelay = (delaySec: number): TimingProbe => {
      let curIdx = nameToIdx.get(steps[0].node) ?? startIdx;
      let t = sim.t0;
      let m = m0;
      let minM = m0;
      let sw = sim.sw0.slice();

      if (delaySec > 0) {
        const w0 = sim.stepWait(sim.nodes[curIdx], delaySec, t, m, sw, 0);
        if (!w0.ok) return { delaySec, ok: false, minMeter: Math.round(w0.minM * 100) / 100, reason: w0.reason };
        t = w0.t;
        m = w0.m;
        if (w0.minM < minM) minM = w0.minM;
      }

      for (let i = 1; i < steps.length; i++) {
        const s = steps[i];
        const prev = steps[i - 1];
        if (s.type === 'wait') {
          const waitDur = Math.max(0.5, s.t - prev.t);
          const wr = sim.stepWait(sim.nodes[curIdx], waitDur, t, m, sw, 0);
          if (!wr.ok) return { delaySec, ok: false, minMeter: Math.round(Math.min(minM, wr.minM) * 100) / 100, reason: wr.reason };
          t = wr.t;
          m = wr.m;
          if (wr.minM < minM) minM = wr.minM;
        } else if (s.type === 'act') {
          const ar = sim.stepAct(sim.nodes[curIdx], t, m, sw, 0);
          if (!ar.ok) return { delaySec, ok: false, minMeter: Math.round(Math.min(minM, ar.minM) * 100) / 100, reason: ar.reason };
          t = ar.t;
          m = ar.m;
          if (ar.minM < minM) minM = ar.minM;
          sw = ar.sw;
        } else {
          const nextIdx = nameToIdx.get(s.node);
          if (nextIdx === undefined) return { delaySec, ok: false, minMeter: Math.round(minM * 100) / 100, reason: 'missing-node' };
          const e = findEdge(curIdx, nextIdx, s.type, s.gate);
          if (!e) return { delaySec, ok: false, minMeter: Math.round(minM * 100) / 100, reason: 'missing-edge' };
          const tr = sim.traverseEdge(e, curIdx, t, m, sw, speed, 0);
          if (!tr.ok) return { delaySec, ok: false, minMeter: Math.round(Math.min(minM, tr.minM) * 100) / 100, reason: tr.reason };
          curIdx = nextIdx;
          t = tr.t;
          m = tr.m;
          if (tr.minM < minM) minM = tr.minM;
          sw = tr.sw;
        }
      }
      return { delaySec, ok: true, minMeter: Math.round(minM * 100) / 100 };
    };

    try {
      const base = replayAtDelay(0);
      if (base.ok) replayMinMeter = base.minMeter;
      const probed = probeTimingSlack(replayAtDelay, opts.maxSlackSec ?? 1.5);
      slackSec = probed.slackSec;
      probes = probed.probes;
    } finally {
      sim.restoreSky(z0);
    }
  }

  return buildPuzzleQualityReport({
    smartResult,
    greedyResult,
    slackSec,
    probes,
    replayMinMeter,
    weights: opts.weights,
  });
}
