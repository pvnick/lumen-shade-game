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
  /** sandbox rest point (sunpool): a leg START checkpoint, never a leg-end sanctuary (Foto does not refill there) */
  rest?: boolean;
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
  /** only with a shard: every leg this shard ran / every failure, tagged with its global order so shards merge in sequence */
  shardLegs?: { i: number; seg: number; wt: number | null }[];
  shardFails?: { i: number; msg: string }[];
}

/** Split the leg runs across workers: leg i (global, in the unsharded order) runs in shard i % n. Shard 0 also reports the
 *  non-leg failures. mergeReachShards puts the pieces back together into exactly the unsharded result. */
export interface ReachShard {
  k: number;
  n: number;
}

const needsOf = (g: GateData): number[] => g.solverNeeds ?? g.gameNeeds ?? [];

/** Reachable switch states per segment (index 0..gates.length), segments cut at the sorted gate lines. */
export function reachableSegmentStates(L: LevelFile, nodeZ: (name: string) => number, sw0: number[], segOfName?: (name: string) => number): number[][][] {
  const gates = L.gates.slice().sort((a, b) => a.barrier.lz - b.barrier.lz);
  const segOf = (z: number) => gates.filter((g) => z > g.barrier.lz).length;
  const acts = L.navigation.anchors.filter((a) => a.act).map((a) => ({ seg: segOfName ? segOfName(a.name) : segOf(nodeZ(a.name)), act: a.act! }));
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
      if (a.act.needsSw && !a.act.needsSw.every((i) => !!s[i])) continue;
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
  solve: (opts: SolveOptions) => SolveResult,
  shard?: ReachShard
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
  let legI = 0; // global leg index (unsharded order)
  if (shard) { res.shardLegs = []; res.shardFails = []; }
  const fail = (msg: string, order: number = legI - 0.5) => {
    if (shard) { if (shard.k === 0 || Number.isInteger(order)) res.shardFails!.push({ i: order, msg }); return; }
    res.fails.push(msg);
  };

  // structural sanity (fail closed): distinct gate lines, each gate's nav pair straddles its line
  for (let k = 1; k < gates.length; k++) if (gates[k].barrier.lz === gates[k - 1].barrier.lz) fail('gates share barrier.lz ' + gates[k].barrier.lz, -1);
  for (const g of gates) {
    const zs = (g.nav as string[]).map((n) => (nav.id[n] !== undefined ? nodeZ(n) : NaN));
    if (!(Math.min(zs[0], zs[1]) < g.barrier.lz && Math.max(zs[0], zs[1]) > g.barrier.lz)) fail('gate ' + g.id + ' nav pair does not straddle barrier.lz ' + g.barrier.lz, -1);
  }

  // Graph segments (sandbox levels with a raised 'jump' gate only; Level 1 has none and keeps the z cut): a spiral climb
  // doubles back in z (the Canopy Gate's far side, the crown, lies at lower z than the terraces before it), so a node's
  // segment is the nav-graph component it sits in once every gate's crossing edge is cut, numbered by the gate order.
  const graphSeg = gates.some((g) => (g as { kind?: string }).kind === 'jump');
  let segNode: ((node: number) => number) | null = null;
  if (graphSeg) {
    const isCut = (a: number, b: number) => gates.some((g) => {
      const [p, q] = (g.nav as string[]).map((n) => nav.id[n]);
      return (a === p && b === q) || (a === q && b === p);
    });
    const comp = new Array(nav.nodes.length).fill(-1);
    let nc = 0;
    for (let s0 = 0; s0 < nav.nodes.length; s0++) {
      if (comp[s0] >= 0) continue;
      const st = [s0]; comp[s0] = nc;
      while (st.length) {
        const u = st.pop()!;
        for (const e of nav.edges) {
          if (e.a !== u && e.b !== u) continue;
          const v = e.a === u ? e.b : e.a;
          if (comp[v] >= 0 || isCut(e.a, e.b)) continue;
          comp[v] = nc; st.push(v);
        }
      }
      nc++;
    }
    const segOfComp = new Map<number, number>([[comp[nav.start], 0]]);
    gates.forEach((g, i) => {
      const [p, q] = (g.nav as string[]).map((n) => nav.id[n]);
      if (segOfComp.has(comp[p]) && !segOfComp.has(comp[q])) segOfComp.set(comp[q], i + 1);
      else if (segOfComp.has(comp[q]) && !segOfComp.has(comp[p])) segOfComp.set(comp[p], i + 1);
      else fail('gate ' + g.id + ' does not join a reached segment to a new one in the nav graph', -1);
    });
    segNode = (node: number) => segOfComp.get(comp[node]) ?? -1;
  }
  const per = reachableSegmentStates(L, nodeZ, sw0, segNode ? (name: string) => segNode!(nav.id[name]) : undefined);
  const all = new Set<string>();
  per.forEach((ss) => ss.forEach((s) => all.add(s.join(''))));
  res.switchStates = [...all];
  res.segmentStates = per.reduce((n, ss) => n + ss.length, 0);
  const segOf = (z: number) => gates.filter((g) => z > g.barrier.lz).length;

  // checkpoints by segment; lamps (not the start) are the sanctuaries legs end at
  const cps = checkpointsIn.map((c) => ({ ...c, z: zOf(c.node), seg: segNode ? segNode(c.node) : segOf(zOf(c.node)) }));
  for (const c of cps) if (c.seg < 0) fail('checkpoint ' + c.name + ' is in no segment of the nav graph', -1);
  // rest points start legs but are not sanctuaries: legs end at real lamps (or the goal) only
  const lamps = cps.filter((c) => c.node !== nav.start && !c.rest).sort((a, b) => (segNode ? a.seg - b.seg : 0) || a.z - b.z);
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
    const nextLamp = segNode ? lamps.find((c) => c.seg > seg) : lamps.find((c) => c.z > hi);
    const target = nextLamp ? nextLamp.node : nav.goal;
    const targetName = nextLamp ? nextLamp.name : 'goal';
    const targetZ = nextLamp ? nextLamp.z : Infinity;
    // switches the leg can depend on: gates it must cross, plus earlier gates whose switches vary in this segment
    const crossed = segNode ? gates.slice(seg, nextLamp ? nextLamp.seg : gates.length) : gates.slice(seg).filter((g) => g.barrier.lz < targetZ);
    const read = new Set<number>(crossed.flatMap(needsOf));
    for (const g of gates.slice(0, seg)) for (const i of needsOf(g)) if (states.some((s) => s[i] !== states[0][i])) read.add(i);
    for (const a of L.navigation.anchors) if (a.act?.needsSw) for (const i of a.act.needsSw) read.add(i);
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
          const li = legI++;
          if (shard && li % shard.n !== shard.k) continue;
          const x = solve({ start: c.node, sw0: s, t0, tEnd: t0 + 2 * CYC, maxExpansions: 1500000, waitStep: 2, goal: target });
          row.runs++;
          res.runs++;
          res.legs.push({ from: c.name, to: targetName, sw: s.join(''), t0: Math.round(t0 * 10) / 10, ok: !!x.ok, wait: x.ok ? Math.round((x.tEnd! - t0) * 10) / 10 : -1, minMeter: x.ok && x.minMeter !== undefined ? +x.minMeter : null, tEnd: x.ok ? Math.round(x.tEnd! * 10) / 10 : null });
          if (shard) res.shardLegs!.push({ i: li, seg, wt: x.ok ? Math.round(x.tEnd! - t0) : null });
          if (!x.ok) {
            row.fails++;
            fail(c.name + ' sw=' + s.join('') + ' t0=' + Math.round(t0) + 's -> ' + targetName + (x.expansions >= 1500000 ? ' [maxExpansions]' : ''), li);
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
  if (!cps.some((c) => c.seg === 0)) fail('no checkpoint in the first segment', Infinity);
  if (shard) { res.ms = Math.round(performance.now() - T0); return res; }
  res.softlocks = res.fails.length;
  res.fails = res.fails.slice(0, 20);
  res.pass = res.runs > 0 && res.softlocks === 0;
  res.ms = Math.round(performance.now() - T0);
  return res;
}

/** Merge shard results (each from checkSoftlocksReachable with shard {k, n}) into the result the unsharded run gives:
 *  same runs, legs (in order), failures (in order), softlocks, segment rows, worst leg and pass. ms = wall time given. */
export function mergeReachShards(parts: ReachResult[], wallMs: number): ReachResult {
  const base = parts[0];
  const legs: { i: number; seg: number; wt: number | null; leg: ReachResult['legs'][number] }[] = [];
  for (const p of parts) p.shardLegs!.forEach((m, j) => legs.push({ ...m, leg: p.legs[j] }));
  legs.sort((a, b) => a.i - b.i);
  const fails = parts.flatMap((p) => p.shardFails!).sort((a, b) => a.i - b.i).map((f) => f.msg);
  const segments = base.segments.map((r, si) => ({ ...r, runs: parts.reduce((n, p) => n + p.segments[si].runs, 0), worstS: 0,
    fails: r.states ? parts.reduce((n, p) => n + p.segments[si].fails, 0) : r.fails }));
  let worstLeg: ReachResult['worstLeg'] = null;
  for (const l of legs) {
    if (l.wt === null) continue;
    const row = segments[l.seg];
    row.worstS = Math.max(row.worstS, l.wt);
    if (!worstLeg || l.wt > worstLeg.s) worstLeg = { s: l.wt, from: l.leg.from, to: l.leg.to, sw: l.leg.sw };
  }
  const runs = legs.length;
  const out: ReachResult = { ...base, segments, runs, legs: legs.map((l) => l.leg), softlocks: fails.length, fails: fails.slice(0, 20), worstLeg, ms: wallMs };
  delete out.shardLegs;
  delete out.shardFails;
  out.pass = runs > 0 && out.softlocks === 0;
  return out;
}
