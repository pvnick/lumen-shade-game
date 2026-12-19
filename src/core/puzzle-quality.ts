// Pure puzzle-quality metrics and greedy-bot gate for Lumen.
// Zero Babylon/engine imports: runs identically in the browser bundle and directly in Node.

import type { SolveResult, SolveStep } from './solver.js';

// ------------------------------------------------------------------ Data shapes

export type TensionBand = 'toothless' | 'sweet-spot' | 'razor-thin' | 'unbeatable';

export interface GreedyFotoResult {
  ok: boolean;
  /** Fraction of start->goal distance achieved before reaching goal or failing (0..1). */
  progressFrac: number;
  endMeter: number;
  minMeter: number;
  durationSec: number;
  steps: number;
  endNode: string;
  reason: 'goal' | 'dark' | 'gate-shut' | 'stuck' | 'timeout';
  /** How many times Greedy ducked into an adjacent sunlit/lamp node when low on meter. */
  duckedCount: number;
}

export interface GreedyBotGate {
  /** true when the dumb greedy bot reached the goal on its first try -> the blueprint is a basic toy. */
  solved: boolean;
  /** !solved */
  pass: boolean;
  reason: GreedyFotoResult['reason'];
  steps: number;
  time: number; // durationSec
}

export interface AhaGapMetric {
  greedyOk: boolean;
  smartOk: boolean;
  greedyProgressFrac: number;
  /** 0..1: high when Greedy fails and Smart wins cleanly; low when Greedy walks through. */
  ahaGap: number;
}

export interface InsightVsTediumMetric {
  moveCount: number;
  durationSec: number;
  actCount: number;
  waitCount: number;
  /** 0..1: rewards greedy failure paired with a concise smart solution; penalizes long chores. */
  score: number;
}

export interface TimingProbe {
  delaySec: number;
  ok: boolean;
  minMeter: number;
  reason?: string;
}

export interface TensionMarginMetric {
  /** Lowest Foto glow % on the smart winning path (0 if unbeatable). */
  minMeter: number;
  /** Largest timing delay (seconds) tolerated before 0% glow or missed timed gate/sun-act. */
  slackSec: number;
  band: TensionBand;
  /** 0..1: peaks for 15-35% min glow with >= 0.5 s slack; penalizes toothless & razor-thin. */
  score: number;
  probes: TimingProbe[];
}

export interface SmartPathSummary {
  ok: boolean;
  stepCount: number;
  moveCount: number;
  actCount: number;
  waitCount: number;
  durationSec: number;
  t0: number;
  tEnd: number;
  minMeter: number;
  expansions: number;
  ms: number;
  steps?: SolveStep[];
}

/**
 * Combined candidate score weights (normalized to sum to 1.0):
 * - ahaGap (0.40): primary signal — naive rush must fail while an insight solution exists.
 * - insightVsTedium (0.30): concise insight beats repetitive obstacle-course chores.
 * - tensionMargin (0.30): fair suspense (15-35% glow, >= 0.5 s slack), not toothless or razor-thin.
 */
export interface QualityScoreWeights {
  ahaGap: number;
  insightVsTedium: number;
  tensionMargin: number;
}

export const DEFAULT_QUALITY_WEIGHTS: QualityScoreWeights = {
  ahaGap: 0.4,
  insightVsTedium: 0.3,
  tensionMargin: 0.3,
};

export interface PuzzleQualityReport {
  pass: boolean;
  score: number;
  weights: QualityScoreWeights;
  greedyBot: GreedyBotGate;
  aha: AhaGapMetric;
  insight: InsightVsTediumMetric;
  tension: TensionMarginMetric;
  greedy: GreedyFotoResult;
  smart: SmartPathSummary;
}

// ------------------------------------------------------------------ Pure greedy bot adapter

export interface GreedyNavNode {
  name: string;
  p: [number, number, number];
  hasAct?: boolean;
}

export interface GreedyNavEdge {
  a: number;
  b: number;
  one?: boolean;
}

export interface GreedyStepOutcome {
  ok: boolean;
  t: number;
  m: number;
  minM: number;
  sw: number[];
  fracDone: number;
  reason: 'ok' | 'dark' | 'gate-shut' | 'terrain' | 'timeout';
}

export interface GreedyActOutcome {
  acted: boolean;
  t: number;
  m: number;
  minM: number;
  sw: number[];
}

export interface GreedySimAdapter {
  nodes: readonly GreedyNavNode[];
  edges: readonly GreedyNavEdge[];
  start: number;
  goal: number;
  t0: number;
  tEnd: number;
  m0: number;
  sw0: number[];
  /** Low-meter threshold at which Greedy ducks to an immediately adjacent sunlit/lamp node. */
  duckMeter?: number;
  gateOK(edgeIndex: number, t: number, sw: number[], fromNode: number): boolean;
  rateAtNode(nodeIndex: number, t: number, sw: number[]): number;
  traverse(edgeIndex: number, fromNode: number, t: number, m: number, sw: number[]): GreedyStepOutcome;
  /** Optional immediate on-route act (only called when already standing on a node with an act, never waits). */
  tryAct?(nodeIndex: number, t: number, m: number, sw: number[]): GreedyActOutcome;
}

// ------------------------------------------------------------------ Helpers

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function dist3(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

function normalizeWeights(custom?: Partial<QualityScoreWeights>): QualityScoreWeights {
  const raw: QualityScoreWeights = {
    ahaGap: custom?.ahaGap ?? DEFAULT_QUALITY_WEIGHTS.ahaGap,
    insightVsTedium: custom?.insightVsTedium ?? DEFAULT_QUALITY_WEIGHTS.insightVsTedium,
    tensionMargin: custom?.tensionMargin ?? DEFAULT_QUALITY_WEIGHTS.tensionMargin,
  };
  const sum = raw.ahaGap + raw.insightVsTedium + raw.tensionMargin;
  if (!(sum > 0)) return { ...DEFAULT_QUALITY_WEIGHTS };
  return {
    ahaGap: round3(raw.ahaGap / sum),
    insightVsTedium: round3(raw.insightVsTedium / sum),
    tensionMargin: round3(raw.tensionMargin / sum),
  };
}

// ------------------------------------------------------------------ Metric 1: Greedy Foto & Aha Gap

/**
 * Pure Greedy Foto policy:
 * - Always picks the adjacent move that advances most directly toward the goal (shortest geometric
 *   route to goal, ignoring gates so locked shortcuts reveal themselves as blockers).
 * - When glow meter is low (<= duckMeter, default 35), ducks into the nearest immediately adjacent
 *   currently-lit/lamp node to top up briefly without waiting for moving shade.
 * - Never waits for moving shade, never backtracks for off-route switches or lamps.
 */
export function runGreedyPolicy(sim: GreedySimAdapter): GreedyFotoResult {
  const { nodes, edges, start, goal, t0, tEnd } = sim;
  const n = nodes.length;
  const duckMeter = sim.duckMeter ?? 35;

  const adj: number[][] = Array.from({ length: n }, () => []);
  const revAdj: { from: number; d: number }[][] = Array.from({ length: n }, () => []);
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    adj[e.a].push(ei);
    const d = dist3(nodes[e.a].p, nodes[e.b].p);
    revAdj[e.b].push({ from: e.a, d });
    if (!e.one) {
      adj[e.b].push(ei);
      revAdj[e.a].push({ from: e.b, d });
    }
  }

  // Reverse Dijkstra from goal (ignoring gates) so Greedy follows the direct geometric route.
  const distToGoal = new Array<number>(n).fill(Infinity);
  const done = new Array<boolean>(n).fill(false);
  distToGoal[goal] = 0;
  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!done[i] && distToGoal[i] < best) {
        best = distToGoal[i];
        u = i;
      }
    }
    if (u < 0) break;
    done[u] = true;
    for (const r of revAdj[u]) {
      if (distToGoal[u] + r.d < distToGoal[r.from]) {
        distToGoal[r.from] = distToGoal[u] + r.d;
      }
    }
  }

  const goalPos = nodes[goal].p;
  const metricDist = (idx: number): number =>
    Number.isFinite(distToGoal[idx]) ? distToGoal[idx] : dist3(nodes[idx].p, goalPos);

  const startDist = metricDist(start);
  let bestDist = startDist;
  const updateProgress = (d: number) => {
    if (d < bestDist) bestDist = d;
  };
  const progressFrac = (): number => {
    if (start === goal) return 1;
    if (!(startDist > 1e-6)) return 0;
    return round3(clamp01(1 - bestDist / startDist));
  };

  let cur = start;
  let t = t0;
  let m = sim.m0;
  let minM = m;
  let sw = sim.sw0.slice();
  let steps = 0;
  let duckedCount = 0;
  const visited = new Set<number>([start]);
  const duckedNodes = new Set<number>();
  let duckReturnNode = -1;
  const maxSteps = Math.max(16, n * 2);

  while (cur !== goal && steps < maxSteps) {
    // If Greedy happens to walk directly over an on-route switch and it is immediately usable, use it (no waiting).
    if (nodes[cur].hasAct && sim.tryAct) {
      const actRes = sim.tryAct(cur, t, m, sw);
      if (actRes.acted) {
        t = actRes.t;
        m = actRes.m;
        if (actRes.minM < minM) minM = actRes.minM;
        sw = actRes.sw;
        if (m <= 0) {
          return {
            ok: false,
            progressFrac: progressFrac(),
            endMeter: 0,
            minMeter: 0,
            durationSec: round2(t - t0),
            steps,
            endNode: nodes[cur].name,
            reason: 'dark',
            duckedCount,
          };
        }
      }
    }

    // Low-meter panic duck: step to the nearest immediately adjacent currently-lit/lamp node (at most once per shelter).
    let chosenEdge = -1;
    let isDuck = false;
    if (m <= duckMeter && sim.rateAtNode(cur, t, sw) <= 0) {
      let bestDuckD = Infinity;
      for (const ei of adj[cur]) {
        const e = edges[ei];
        const nb = e.a === cur ? e.b : e.a;
        if (duckedNodes.has(nb)) continue;
        if (!sim.gateOK(ei, t, sw, cur)) continue;
        if (sim.rateAtNode(nb, t, sw) <= 0) continue;
        const d = dist3(nodes[cur].p, nodes[nb].p);
        if (d < bestDuckD) {
          bestDuckD = d;
          chosenEdge = ei;
          isDuck = true;
        }
      }
    }

    // Normal greedy forward move: pick the adjacent node that reduces distance to goal the most.
    let blockedByGate = false;
    if (chosenEdge < 0) {
      const curD = metricDist(cur);
      let bestNbD = curD - 1e-4;
      let bestEuc = Infinity;
      let bestBlockedD = curD - 1e-4;

      for (const ei of adj[cur]) {
        const e = edges[ei];
        const nb = e.a === cur ? e.b : e.a;
        if (visited.has(nb) && nb !== duckReturnNode) continue;
        const nbD = metricDist(nb);
        if (nbD >= curD - 1e-4) continue;
        if (!sim.gateOK(ei, t, sw, cur)) {
          if (nbD < bestBlockedD) {
            bestBlockedD = nbD;
            blockedByGate = true;
          }
          continue;
        }
        const euc = dist3(nodes[nb].p, goalPos);
        if (nbD < bestNbD - 1e-4 || (Math.abs(nbD - bestNbD) <= 1e-4 && euc < bestEuc)) {
          bestNbD = nbD;
          bestEuc = euc;
          chosenEdge = ei;
        }
      }

      // If exiting a dead-end panic-duck shelter, step back to the node we ducked from.
      if (chosenEdge < 0 && duckReturnNode >= 0) {
        for (const ei of adj[cur]) {
          const e = edges[ei];
          const nb = e.a === cur ? e.b : e.a;
          if (nb === duckReturnNode && sim.gateOK(ei, t, sw, cur)) {
            chosenEdge = ei;
            break;
          }
        }
      }

      // If the shortest forward edge is blocked by a locked gate and no open edge makes at least as good progress,
      // Greedy is genuinely stopped at the locked gate (rather than taking a non-direct detour).
      if (chosenEdge < 0) {
        return {
          ok: false,
          progressFrac: progressFrac(),
          endMeter: Math.round(Math.max(0, m)),
          minMeter: Math.round(Math.max(0, minM)),
          durationSec: round2(t - t0),
          steps,
          endNode: nodes[cur].name,
          reason: blockedByGate ? 'gate-shut' : 'stuck',
          duckedCount,
        };
      }
    }

    const e = edges[chosenEdge];
    const nextNode = e.a === cur ? e.b : e.a;
    const fromD = metricDist(cur);
    const toD = metricDist(nextNode);
    const out = sim.traverse(chosenEdge, cur, t, m, sw);
    steps++;

    if (!out.ok) {
      // Credit partial progress along the edge where Greedy fell dark or hit a gate.
      if (out.fracDone > 0 && toD < fromD) {
        updateProgress(fromD - (fromD - toD) * clamp01(out.fracDone));
      }
      if (out.minM < minM) minM = out.minM;
      const reason =
        out.reason === 'dark'
          ? 'dark'
          : out.reason === 'gate-shut'
            ? 'gate-shut'
            : out.reason === 'timeout'
              ? 'timeout'
              : 'stuck';
      return {
        ok: false,
        progressFrac: progressFrac(),
        endMeter: Math.round(Math.max(0, out.m)),
        minMeter: Math.round(Math.max(0, minM)),
        durationSec: round2(out.t - t0),
        steps,
        endNode: nodes[nextNode].name,
        reason,
        duckedCount,
      };
    }

    const prevNode = cur;
    cur = nextNode;
    t = out.t;
    m = out.m;
    if (out.minM < minM) minM = out.minM;
    sw = out.sw;
    updateProgress(toD);

    if (isDuck) {
      duckedCount++;
      duckedNodes.add(cur);
      duckReturnNode = prevNode;
      // Brief top-up in already-present sun/lamp light (up to 3 s, stopping immediately if shade arrives).
      for (let k = 0; k < 6 && m < 80 && t < tEnd; k++) {
        const r = sim.rateAtNode(cur, t, sw);
        if (r <= 0) break;
        const dt = Math.min(0.5, tEnd - t);
        m = Math.min(100, m + r * dt);
        t += dt;
      }
    } else {
      duckReturnNode = -1;
      visited.add(cur);
    }

    if (t > tEnd) {
      return {
        ok: false,
        progressFrac: progressFrac(),
        endMeter: Math.round(Math.max(0, m)),
        minMeter: Math.round(Math.max(0, minM)),
        durationSec: round2(t - t0),
        steps,
        endNode: nodes[cur].name,
        reason: 'timeout',
        duckedCount,
      };
    }
  }

  const ok = cur === goal;
  return {
    ok,
    progressFrac: ok ? 1 : progressFrac(),
    endMeter: Math.round(Math.max(0, m)),
    minMeter: Math.round(Math.max(0, minM)),
    durationSec: round2(t - t0),
    steps,
    endNode: nodes[cur].name,
    reason: ok ? 'goal' : 'stuck',
    duckedCount,
  };
}

export function greedyBotGate(greedy: GreedyFotoResult): GreedyBotGate {
  const solved = !!greedy.ok;
  return {
    solved,
    pass: !solved,
    reason: greedy.reason,
    steps: greedy.steps,
    time: greedy.durationSec,
  };
}

export function computeAhaGap(greedyOk: boolean, smartOk: boolean, greedyProgressFrac: number): AhaGapMetric {
  const prog = round3(clamp01(greedyProgressFrac));
  let ahaGap = 0;
  if (smartOk && !greedyOk) {
    // Strong base reward (0.55) for stopping Greedy outright, plus up to 0.45 for stopping it early.
    ahaGap = round3(0.55 + 0.45 * (1 - prog));
  }
  return {
    greedyOk,
    smartOk,
    greedyProgressFrac: prog,
    ahaGap,
  };
}

// ------------------------------------------------------------------ Metric 2: Short insight vs long tedium

export function summarizeSmartPath(res: SolveResult): SmartPathSummary {
  const steps = res.steps || [];
  let moveCount = 0;
  let actCount = 0;
  let waitCount = 0;
  for (const s of steps) {
    if (s.type === 'start') continue;
    if (s.type === 'act') actCount++;
    else if (s.type === 'wait') waitCount++;
    else moveCount++;
  }
  const tEnd = res.tEnd ?? (steps.length ? steps[steps.length - 1].t : res.t0);
  const durationSec = round2(Math.max(0, tEnd - res.t0));
  const minMeter = res.ok
    ? res.minMeter !== undefined
      ? Number(res.minMeter)
      : steps.length
        ? Math.min(...steps.map((s) => s.m))
        : 0
    : 0;
  return {
    ok: res.ok,
    stepCount: steps.length,
    moveCount,
    actCount,
    waitCount,
    durationSec,
    t0: round2(res.t0),
    tEnd: round2(tEnd),
    minMeter: round2(minMeter),
    expansions: res.expansions,
    ms: res.ms,
    steps: res.steps,
  };
}

export function scoreInsightVsTedium(params: {
  smartOk: boolean;
  greedyOk: boolean;
  ahaGap: number;
  moveCount: number;
  durationSec: number;
  actCount: number;
  waitCount: number;
}): InsightVsTediumMetric {
  const { smartOk, greedyOk, ahaGap, moveCount, durationSec, actCount, waitCount } = params;
  if (!smartOk) {
    return { moveCount, durationSec, actCount, waitCount, score: 0 };
  }

  // Insight factor: strongly gated by Greedy failing. If Greedy walks through, insight is near 0.
  const meaningful = actCount + waitCount;
  const insightFactor = greedyOk
    ? 0.15 * clamp01(meaningful / 2)
    : 0.75 + 0.25 * clamp01(ahaGap);

  // Conciseness factors: reward short move counts, short durations, restrained waiting, and high insight-per-move.
  const moveScore = 1 / (1 + Math.pow(Math.max(0, moveCount - 10) / 28, 1.6));
  const durScore = 1 / (1 + Math.pow(Math.max(0, durationSec - 25) / 65, 1.6));
  const waitScore = 1 / (1 + Math.pow(Math.max(0, waitCount - 2) / 5, 1.5));
  const insightActions = actCount + Math.min(2, waitCount);
  const movesPerAction = insightActions > 0 ? moveCount / insightActions : moveCount;
  const densityScore = 1 / (1 + Math.pow(Math.max(0, movesPerAction - 10) / 18, 1.5));

  const conciseFactor = 0.35 * moveScore + 0.3 * durScore + 0.15 * waitScore + 0.2 * densityScore;
  return {
    moveCount,
    durationSec: round2(durationSec),
    actCount,
    waitCount,
    score: round3(clamp01(insightFactor * conciseFactor)),
  };
}

// ------------------------------------------------------------------ Metric 3: Tension margin

export function scoreTensionMargin(
  smartOk: boolean,
  minMeter: number,
  slackSec: number,
  probes: TimingProbe[] = []
): TensionMarginMetric {
  const m = Math.max(0, Math.min(100, Number.isFinite(minMeter) ? minMeter : 0));
  const s = Math.max(0, Number.isFinite(slackSec) ? slackSec : 0);

  if (!smartOk) {
    return {
      minMeter: 0,
      slackSec: 0,
      band: 'unbeatable',
      score: 0,
      probes,
    };
  }

  let band: TensionBand;
  if (m < 10 || s < 0.3) {
    band = 'razor-thin';
  } else if (m > 70) {
    band = 'toothless';
  } else {
    band = 'sweet-spot';
  }

  // Meter curve: peak 1.0 across [15, 35]; penalize <10 (razor-thin) and >70 (toothless).
  let meterScore: number;
  if (m >= 15 && m <= 35) {
    meterScore = 1.0;
  } else if (m >= 10 && m < 15) {
    meterScore = 0.55 + 0.45 * ((m - 10) / 5);
  } else if (m < 10) {
    meterScore = 0.35 * (m / 10);
  } else if (m <= 70) {
    meterScore = 1.0 - 0.65 * ((m - 35) / 35);
  } else {
    meterScore = 0.25 - 0.2 * Math.min(1, (m - 70) / 30);
  }

  // Slack curve: peak 1.0 for >= 0.5 s; smooth ramp on [0.3, 0.5); sharp penalty below 0.3 s.
  let slackScore: number;
  if (s >= 0.5) {
    slackScore = 1.0;
  } else if (s >= 0.3) {
    slackScore = 0.65 + 0.35 * ((s - 0.3) / 0.2);
  } else {
    slackScore = 0.35 * (s / 0.3);
  }

  return {
    minMeter: round2(m),
    slackSec: round2(s),
    band,
    score: round3(clamp01(meterScore * slackScore)),
    probes,
  };
}

/**
 * Search timing slack up to maxSlackSec (default 1.5 s) using explicit +0.3 s and +0.5 s probes
 * plus stepped checkpoints and binary refinement on the failing interval.
 */
export function probeTimingSlack(
  replayAtDelay: (delaySec: number) => TimingProbe,
  maxSlackSec = 1.5
): { slackSec: number; probes: TimingProbe[] } {
  const probes: TimingProbe[] = [];
  const cap = Math.max(0.5, maxSlackSec);
  const checkpoints = [0.3, 0.5, 0.8, 1.1, cap].filter(
    (v, i, arr) => v <= cap + 1e-9 && (i === 0 || v > arr[i - 1] + 1e-6)
  );

  let lo = 0;
  let hi: number | null = null;
  for (const d of checkpoints) {
    const p = replayAtDelay(round2(d));
    probes.push(p);
    if (p.ok) {
      lo = d;
    } else {
      hi = d;
      break;
    }
  }

  // Always record the +0.5 s probe even if +0.3 s failed, so callers see both reference probes.
  if (hi !== null && hi < 0.5 && !probes.some((p) => Math.abs(p.delaySec - 0.5) < 1e-6)) {
    probes.push(replayAtDelay(0.5));
  }

  if (hi === null) {
    return { slackSec: round2(lo), probes };
  }

  // Binary search inside [lo, hi] to ~0.02 s precision.
  let a = lo;
  let b = hi;
  for (let iter = 0; iter < 4; iter++) {
    const mid = round2((a + b) / 2);
    if (mid <= a + 1e-4 || mid >= b - 1e-4) break;
    const p = replayAtDelay(mid);
    probes.push(p);
    if (p.ok) a = mid;
    else b = mid;
  }
  return { slackSec: round2(a), probes };
}

// ------------------------------------------------------------------ Combined quality report builder

export function buildPuzzleQualityReport(params: {
  smartResult: SolveResult;
  greedyResult: GreedyFotoResult;
  slackSec: number;
  probes?: TimingProbe[];
  /** Optional tighter minMeter observed during exact replay at delay 0. */
  replayMinMeter?: number;
  weights?: Partial<QualityScoreWeights>;
}): PuzzleQualityReport {
  const weights = normalizeWeights(params.weights);
  const smart = summarizeSmartPath(params.smartResult);
  const effectiveMinMeter =
    smart.ok && params.replayMinMeter !== undefined && Number.isFinite(params.replayMinMeter)
      ? round2(Math.min(smart.minMeter, params.replayMinMeter))
      : smart.minMeter;

  const greedyBot = greedyBotGate(params.greedyResult);
  const aha = computeAhaGap(params.greedyResult.ok, smart.ok, params.greedyResult.progressFrac);
  const insight = scoreInsightVsTedium({
    smartOk: smart.ok,
    greedyOk: params.greedyResult.ok,
    ahaGap: aha.ahaGap,
    moveCount: smart.moveCount,
    durationSec: smart.durationSec,
    actCount: smart.actCount,
    waitCount: smart.waitCount,
  });
  const tension = scoreTensionMargin(smart.ok, effectiveMinMeter, params.slackSec, params.probes || []);

  const pass = smart.ok && greedyBot.pass;
  const score = pass
    ? round3(
        clamp01(
          weights.ahaGap * aha.ahaGap +
            weights.insightVsTedium * insight.score +
            weights.tensionMargin * tension.score
        )
      )
    : 0;

  return {
    pass,
    score,
    weights,
    greedyBot,
    aha,
    insight,
    tension,
    greedy: params.greedyResult,
    smart: { ...smart, minMeter: effectiveMinMeter },
  };
}
