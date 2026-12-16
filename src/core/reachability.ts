// No-softlock check over REACHABLE states (Commit B), replacing the old enumeration of
// checkpoint x plan-progression switch state x 3 fixed sun phases.
//
//  1. Reachable states: BFS over (segment Foto is in, switch state) from (0, swInit), using the level's declarative
//     data only (nav anchors' acts and the gates' solverNeeds). Foto can use any act in the segment it is in, and can
//     cross a gate line either way while that gate is open, so switches turned off behind Foto (toggles, set v:0)
//     are followed too. Segments are cut along z at the gate lines (the gate barriers span the valley; the
//     gate-bypass check proves nothing crosses a closed one). Dedupe by (segment, state). Not 2^n combinations.
//  2. Symmetry pruning: in the solver's model switches matter only through gated edges when def.swAffectsLight is
//     off (light samples ignore switches). Two states of a segment that agree on every switch read by a gate the leg
//     can touch (the gates it must cross, plus any earlier gate whose switches are not fixed in that segment) are
//     interchangeable, so one representative per class is checked. With swAffectsLight on, pruning is disabled.
//  3. Sun-window buckets: start times come from the level's orbit data through the SAME orbit code the game runs
//     (src/levels/orbits-data.ts skyAt -> src/core/orbits.ts evalBinarySuns, and for the Anti-Sun the game's spatial
//     wave test evalAntiWaveAt(pose, x, z) > suns.evil.threshold at the checkpoint): in each third of the day the
//     first moment a sun-lit and an Anti-Sun-dominant window is open (windows spanning into a third count), plus
//     dawn, late dusk and nightfall. Checkpoints are Golden Lamps, where Foto refills and can wait out any phase, so
//     the buckets only need to cover distinct light situations.
//  4. Per-trial checks, chained at sanctuaries: from every checkpoint (start + lamps) the search only has to reach
//     the next lamp past the next gate (or the goal), arriving alive. That lamp is itself a checkpoint and every
//     state Foto can arrive there in is a reachable state of its segment, so "every leg passes" chains to "the goal
//     is reachable from everywhere". Cutting at lamps (not at the gates) keeps the meter honest across a gate.
import type { GateData, LevelFile } from '../levels/schema.js';
import { windows, type SkyAt, type SkyContext, type SkyPlace } from '../levels/orbits-data.js';
import type { WorldInstance } from '../types/index.js';
import type { SolveOptions, SolveResult } from './solver.js';

export interface Checkpoint {
  name: string;
  node: number;
}

export interface ReachResult {
  pass: boolean;
  method: 'reachable';
  checkpoints: number;
  /** distinct reachable switch states (BFS, any segment) */
  switchStates: string[];
  /** reachable (segment, switch state) pairs */
  segmentStates: number;
  segments: { gate: string; target: string; checkpoints: string[]; states: number; classes: number; runs: number; fails: number; worstS: number }[];
  runs: number;
  softlocks: number;
  fails: string[];
  /** checks skipped by symmetry pruning (state classes x buckets) */
  pruned: number;
  /** longest single leg (checkpoint -> next lamp past the next gate) */
  worstLeg: { s: number; from: string; to: string; sw: string } | null;
  buckets: Record<string, number[]>;
  /** every leg run: lamp/start -> target, switch state, start time, outcome (for old/new comparisons); wait = elapsed seconds t0 -> arrival (travel + waiting) */
  legs: { from: string; to: string; sw: string; t0: number; ok: boolean; wait: number; minMeter: number | null; tEnd: number | null }[];
  ms: number;
}

const needsOf = (g: GateData): number[] => g.solverNeeds ?? g.gameNeeds ?? [];

/** Reachable switch states per segment (index 0..gates.length), segments cut at the sorted gate lines. */
export function reachableSegmentStates(L: LevelFile, nodeZ: (name: string) => number, sw0: number[]): number[][][] {
  const gates = L.gates.slice().sort((a, b) => a.barrier.lz - b.barrier.lz);
  const segOf = (z: number) => gates.filter((g) => z > g.barrier.lz).length;
  const acts = L.navigation.anchors.filter((a) => a.act).map((a) => ({ seg: segOf(nodeZ(a.name)), act: a.act! }));
  const open = (g: GateData, sw: number[]) => needsOf(g).every((i) => !!sw[i]);
  const per: number[][][] = gates.map(() => []).concat([[]]);
  const seen = new Set<string>();
  const q: [number, number[]][] = [];
  const push = (seg: number, s: number[]) => {
    const k = seg + ':' + s.join('');
    if (seen.has(k)) return;
    seen.add(k);
    per[seg].push(s);
    q.push([seg, s]);
  };
  push(0, sw0.slice());
  for (let qi = 0; qi < q.length; qi++) {
    const [seg, s] = q[qi];
    for (const a of acts) {
      if (a.seg !== seg) continue;
      const v = a.act.kind === 'toggle' ? 1 - s[a.act.sw] : a.act.v;
      if (v === s[a.act.sw]) continue;
      const n = s.slice();
      n[a.act.sw] = v;
      push(seg, n);
    }
    if (seg < gates.length && open(gates[seg], s)) push(seg + 1, s);
    if (seg > 0 && open(gates[seg - 1], s)) push(seg - 1, s);
  }
  return per;
}

/**
 * Bucket start times for a place (progress 0..1 along the valley, plus its local x/z for the Anti-Sun wave), by the
 * game's own orbit code: the day is split in thirds (dawn / midday / late, the old checker's 3 phases); in each third
 * the first moment a sun-lit window and an Anti-Sun-dominant window is open is a bucket (a window that started in an
 * earlier third counts from the third's start); plus dawn, late dusk (15 s before nightfall) and nightfall.
 */
export function sunBuckets(sky: SkyContext, cycle: number, progress: number, at?: SkyPlace): number[] {
  const kinds: ((s: SkyAt) => boolean)[] = [(s) => s.sunLit, (s) => s.antiDominant];
  const ts: number[] = [0];
  const third = sky.day / 3;
  for (const pred of kinds) {
    const ws = windows(sky, progress, pred, 0.5, at);
    for (let j = 0; j < 3; j++) {
      const lo = j * third;
      const hi = (j + 1) * third;
      const w0 = ws.find(([a, b]) => b > lo && a < hi);
      if (w0) ts.push(Math.max(w0[0], lo));
    }
  }
  if (sky.day > 30) ts.push(sky.day - 15);
  if (cycle > sky.day) ts.push(sky.day);
  ts.sort((a, b) => a - b);
  return ts.filter((t, i) => i === 0 || t - ts[i - 1] >= 1);
}

export function checkSoftlocksReachable(
  w: WorldInstance,
  L: LevelFile,
  sky: SkyContext,
  checkpointsIn: Checkpoint[],
  solve: (opts: SolveOptions) => SolveResult
): ReachResult {
  const T0 = performance.now();
  const nav = w.nav!;
  const CYC = w.day + w.night;
  const ox = L.origin ? L.origin[0] : 0;
  const oz = L.origin ? L.origin[1] : 0;
  const zOf = (node: number) => nav.nodes[node].p[2] - oz;
  const xOf = (node: number) => nav.nodes[node].p[0] - ox;
  const nodeZ = (name: string) => zOf(nav.id[name]);
  const sw0 = w.def!.swInit ? w.def!.swInit(w) : [];
  const gates = L.gates.slice().sort((a, b) => a.barrier.lz - b.barrier.lz);
  const zGoal = L.navigation.goal[1] || 254;
  const threshold = L.suns && L.suns.evil && typeof L.suns.evil.threshold === 'number' ? L.suns.evil.threshold : 0.25;
  const evil = (L.suns && L.suns.evil) || ({} as { intensity?: number; window?: [number, number] });
  const evilIntensity = typeof evil.intensity === 'number' ? evil.intensity : 1;
  const evilWindow: [number, number] | undefined = Array.isArray(evil.window) ? [evil.window[0], evil.window[1]] : undefined;
  const swLight = !!(w.def && (w.def as { swAffectsLight?: boolean }).swAffectsLight);

  const res: ReachResult = {
    pass: false, method: 'reachable', checkpoints: checkpointsIn.length, switchStates: [], segmentStates: 0,
    segments: [], runs: 0, softlocks: 0, fails: [], pruned: 0, worstLeg: null, buckets: {}, legs: [], ms: 0,
  };
  const fail = (msg: string) => res.fails.push(msg);

  // structural sanity (fail closed): distinct gate lines, each gate's nav pair straddles its line
  for (let k = 1; k < gates.length; k++) if (gates[k].barrier.lz === gates[k - 1].barrier.lz) fail('gates share barrier.lz ' + gates[k].barrier.lz);
  for (const g of gates) {
    const zs = (g.nav as string[]).map((n) => (nav.id[n] !== undefined ? nodeZ(n) : NaN));
    if (!(Math.min(zs[0], zs[1]) < g.barrier.lz && Math.max(zs[0], zs[1]) > g.barrier.lz)) fail('gate ' + g.id + ' nav pair does not straddle barrier.lz ' + g.barrier.lz);
  }

  const per = reachableSegmentStates(L, nodeZ, sw0);
  const all = new Set<string>();
  per.forEach((ss) => ss.forEach((s) => all.add(s.join(''))));
  res.switchStates = [...all];
  res.segmentStates = per.reduce((n, ss) => n + ss.length, 0);
  const segOf = (z: number) => gates.filter((g) => z > g.barrier.lz).length;

  // checkpoints by segment; lamps (not the start) are the sanctuaries legs end at
  const cps = checkpointsIn.map((c) => ({ ...c, z: zOf(c.node), seg: segOf(zOf(c.node)) }));
  const lamps = cps.filter((c) => c.node !== nav.start).sort((a, b) => a.z - b.z);
  for (let seg = 0; seg <= gates.length; seg++) {
    const gateName = seg < gates.length ? gates[seg].id : '(last)';
    const states = per[seg];
    const here = cps.filter((c) => c.seg === seg);
    if (!states.length) {
      fail('segment ' + seg + ' (' + gateName + ') is never reached');
      res.segments.push({ gate: gateName, target: '-', checkpoints: here.map((c) => c.name), states: 0, classes: 0, runs: 0, fails: 1, worstS: 0 });
      continue;
    }
    // leg target: the first lamp past this segment's gate, else the goal
    const hi = seg < gates.length ? gates[seg].barrier.lz : Infinity;
    const nextLamp = lamps.find((c) => c.z > hi);
    const target = nextLamp ? nextLamp.node : nav.goal;
    const targetName = nextLamp ? nextLamp.name : 'goal';
    const targetZ = nextLamp ? nextLamp.z : Infinity;
    // switches the leg can depend on: gates it must cross, plus earlier gates whose switches vary in this segment
    const crossed = gates.slice(seg).filter((g) => g.barrier.lz < targetZ);
    const read = new Set<number>(crossed.flatMap(needsOf));
    for (const g of gates.slice(0, seg)) for (const i of needsOf(g)) if (states.some((s) => s[i] !== states[0][i])) read.add(i);
    const key = (s: number[]) => (swLight ? s.join('') : [...read].sort((a, b) => a - b).map((i) => s[i]).join(''));
    const classes = new Map<string, number[]>();
    for (const s of states) if (!classes.has(key(s))) classes.set(key(s), s);
    const row = { gate: gateName, target: targetName, checkpoints: here.map((c) => c.name), states: states.length, classes: classes.size, runs: 0, fails: 0, worstS: 0 };
    for (const c of here) {
      const prog = Math.max(0, Math.min(1, c.z / zGoal));
      const bk = sunBuckets(sky, CYC, prog, { lx: xOf(c.node), lz: c.z, threshold, evilIntensity, evilWindow });
      res.buckets[c.name] = bk;
      res.pruned += (states.length - classes.size) * bk.length;
      for (const s of classes.values()) {
        for (const t0 of bk) {
          const x = solve({ start: c.node, sw0: s, t0, tEnd: t0 + 2 * CYC, maxExpansions: 1500000, waitStep: 2, goal: target });
          row.runs++;
          res.runs++;
          res.legs.push({ from: c.name, to: targetName, sw: s.join(''), t0: Math.round(t0 * 10) / 10, ok: !!x.ok, wait: x.ok ? Math.round((x.tEnd! - t0) * 10) / 10 : -1, minMeter: x.ok && x.minMeter !== undefined ? +x.minMeter : null, tEnd: x.ok ? Math.round(x.tEnd! * 10) / 10 : null });
          if (!x.ok) {
            row.fails++;
            fail(c.name + ' sw=' + s.join('') + ' t0=' + Math.round(t0) + 's -> ' + targetName + (x.expansions >= 1500000 ? ' [maxExpansions]' : ''));
          } else {
            const wt = Math.round(x.tEnd! - t0);
            row.worstS = Math.max(row.worstS, wt);
            if (!res.worstLeg || wt > res.worstLeg.s) res.worstLeg = { s: wt, from: c.name, to: targetName, sw: s.join('') };
          }
        }
      }
    }
    res.segments.push(row);
  }
  // every segment Foto can stand in must be covered by a leg from a checkpoint in it or before it
  if (!cps.some((c) => c.seg === 0)) fail('no checkpoint in the first segment');
  res.softlocks = res.fails.length;
  res.fails = res.fails.slice(0, 20);
  res.pass = res.runs > 0 && res.softlocks === 0;
  res.ms = Math.round(performance.now() - T0);
  return res;
}
