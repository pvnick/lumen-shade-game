// Unit tests for src/core/puzzle-quality.ts (Paul's 4 puzzle-quality metrics + MAP-Elites).
// Bundles puzzle-quality.ts in-memory with esbuild (zero Babylon deps, zero temp files).
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const built = await esbuild.build({
  entryPoints: [path.join(root, 'src/core/puzzle-quality.ts')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: ['es2022'],
});

const code = built.outputFiles[0].text;
const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const {
  runGreedyPolicy,
  computeAhaGap,
  scoreInsightVsTedium,
  scoreTensionMargin,
  probeTimingSlack,
  extractBehaviorTags,
  canonicalBucketKey,
  paretoFrontier,
  selectMapElitesFinalists,
  buildPuzzleQualityReport,
} = mod;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

// Helper: build a simple straight-line nav sim where rateAt(node, t, sw) drives edge drain/refill.
function makeSyntheticSim({ nodes, edges, start = 0, goal, t0 = 0, tEnd = 200, m0 = 100, sw0 = [0], rateFn, gateFn, actFn }) {
  const speed = 5.6;
  return {
    nodes,
    edges,
    start,
    goal,
    t0,
    tEnd,
    m0,
    sw0,
    gateOK(ei, t, sw) {
      return gateFn ? gateFn(ei, t, sw) : true;
    },
    rateAtNode(idx, t, sw) {
      return rateFn(idx, t, sw);
    },
    traverse(ei, from, t, m, sw) {
      const e = edges[ei];
      const to = e.a === from ? e.b : e.a;
      if (gateFn && !gateFn(ei, t, sw)) {
        return { ok: false, t, m, minM: m, sw, fracDone: 0, reason: 'gate-shut' };
      }
      const A = nodes[from].p;
      const B = nodes[to].p;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      const steps = Math.max(2, Math.ceil(L));
      const dt = L / steps / speed;
      let curT = t;
      let curM = m;
      let minM = m;
      for (let i = 0; i < steps; i++) {
        const r = i < steps / 2 ? rateFn(from, curT, sw) : rateFn(to, curT, sw);
        curM = Math.min(100, curM + r * dt);
        if (curM < minM) minM = curM;
        curT += dt;
        if (curM <= 0) {
          return { ok: false, t: curT, m: 0, minM: 0, sw, fracDone: i / steps, reason: 'dark' };
        }
      }
      return { ok: true, t: curT, m: curM, minM, sw, fracDone: 1, reason: 'ok' };
    },
    tryAct(idx, t, m, sw) {
      return actFn ? actFn(idx, t, m, sw) : { acted: false, t, m, minM: m, sw };
    },
  };
}

// ------------------------------------------------------------------ (a) Metric 1: Greedy vs Optimal gap

test('a1. Straight sunlit hallway: Greedy walks straight through -> low ahaGap', () => {
  const nodes = [
    { name: 'start', p: [0, 0, 0] },
    { name: 'n1', p: [0, 0, 10] },
    { name: 'n2', p: [0, 0, 20] },
    { name: 'goal', p: [0, 0, 30] },
  ];
  const edges = [
    { a: 0, b: 1 },
    { a: 1, b: 2 },
    { a: 2, b: 3 },
  ];
  const greedy = runGreedyPolicy(
    makeSyntheticSim({
      nodes,
      edges,
      goal: 3,
      rateFn: () => 25, // sunlit all the way
    })
  );
  assert.equal(greedy.ok, true, 'Greedy should succeed on sunlit hallway');
  assert.equal(greedy.progressFrac, 1);
  const aha = computeAhaGap(greedy.ok, true, greedy.progressFrac);
  assert.equal(aha.ahaGap, 0, 'Aha gap must be 0 when Greedy solves the hallway');
});

test('a2. Insight puzzle (dark moving shade + locked gate requiring off-route switch): Greedy fails, Smart wins -> high ahaGap', () => {
  // Direct corridor: start(0) -> mid(1, deep shade) -> gate(2) -> goal(3), plus side switch(4) off-route.
  const nodes = [
    { name: 'start', p: [0, 0, 0] },
    { name: 'shade_mid', p: [0, 0, 20] },
    { name: 'gate_s', p: [0, 0, 40] },
    { name: 'goal', p: [0, 0, 50] },
    { name: 'side_switch', p: [12, 0, 10], hasAct: true },
  ];
  const edges = [
    { a: 0, b: 1 },
    { a: 1, b: 2 },
    { a: 2, b: 3 }, // locked until sw[0] === 1
    { a: 0, b: 4 },
  ];
  const greedy = runGreedyPolicy(
    makeSyntheticSim({
      nodes,
      edges,
      goal: 3,
      rateFn: (idx) => (idx === 0 ? 30 : -45), // brutal shade kills rush before gate
      gateFn: (ei, _t, sw) => (ei === 2 ? sw[0] === 1 : true),
    })
  );
  assert.equal(greedy.ok, false, 'Greedy must fail in deep shade / locked puzzle');
  assert.equal(greedy.reason, 'dark');
  assert.ok(greedy.progressFrac < 0.7, `expected early failure, got progressFrac=${greedy.progressFrac}`);
  const aha = computeAhaGap(greedy.ok, true, greedy.progressFrac);
  assert.ok(aha.ahaGap >= 0.75, `expected high ahaGap >= 0.75, got ${aha.ahaGap}`);
});

test('a3. Greedy panic-ducks into an immediately adjacent lamp when low on meter, still stops at locked gate', () => {
  const nodes = [
    { name: 'start', p: [0, 0, 0] },
    { name: 'dim1', p: [0, 0, 18] },
    { name: 'lamp_alcove', p: [4, 0, 18] },
    { name: 'gate_s', p: [0, 0, 22] },
    { name: 'goal', p: [0, 0, 30] },
  ];
  const edges = [
    { a: 0, b: 1 },
    { a: 1, b: 2 },
    { a: 1, b: 3 },
    { a: 3, b: 4 }, // locked
  ];
  const greedy = runGreedyPolicy(
    makeSyntheticSim({
      nodes,
      edges,
      goal: 4,
      rateFn: (idx) => (idx === 0 || idx === 2 ? 40 : -48),
      gateFn: (ei, _t, sw) => (ei === 3 ? sw[0] === 1 : true),
    })
  );
  assert.equal(greedy.ok, false);
  assert.equal(greedy.duckedCount, 1, 'Greedy should duck once to adjacent lamp when low');
  assert.equal(greedy.reason, 'gate-shut');
  const aha = computeAhaGap(greedy.ok, true, greedy.progressFrac);
  assert.ok(aha.ahaGap > 0.55, `expected ahaGap > 0.55 at locked gate, got ${aha.ahaGap}`);
});

// ------------------------------------------------------------------ (b) Metric 2: Short insight vs long chore

test('b1. Short insight puzzle scores much higher than a long repetitive chore and a trivial hallway', () => {
  const shortInsight = scoreInsightVsTedium({
    smartOk: true,
    greedyOk: false,
    ahaGap: 0.9,
    moveCount: 8,
    durationSec: 16,
    actCount: 1,
    waitCount: 1,
  });
  const longChore = scoreInsightVsTedium({
    smartOk: true,
    greedyOk: false,
    ahaGap: 0.9,
    moveCount: 90,
    durationSec: 190,
    actCount: 1,
    waitCount: 9,
  });
  const trivialHallway = scoreInsightVsTedium({
    smartOk: true,
    greedyOk: true,
    ahaGap: 0,
    moveCount: 6,
    durationSec: 10,
    actCount: 0,
    waitCount: 0,
  });

  assert.ok(shortInsight.score > 0.85, `shortInsight too low: ${shortInsight.score}`);
  assert.ok(longChore.score < 0.3, `longChore too high: ${longChore.score}`);
  assert.ok(shortInsight.score > longChore.score + 0.5, `short (${shortInsight.score}) must beat chore (${longChore.score})`);
  assert.equal(trivialHallway.score, 0, 'trivial hallway with no acts/waits and greedyOk must score 0');
});

// ------------------------------------------------------------------ (c) Metric 3: Tension margin

test('c1. Tension margin peaks for 15-35% min glow with >= 0.5 s slack and classifies all 4 bands', () => {
  const sweetPeak = scoreTensionMargin(true, 24, 0.8);
  const sweetEdgeLo = scoreTensionMargin(true, 15, 0.5);
  const sweetEdgeHi = scoreTensionMargin(true, 35, 1.5);
  const mild = scoreTensionMargin(true, 55, 1.0);
  const toothless = scoreTensionMargin(true, 82, 1.5);
  const razorLowGlow = scoreTensionMargin(true, 6, 1.2);
  const razorLowSlack = scoreTensionMargin(true, 25, 0.2);
  const unbeatable = scoreTensionMargin(false, 25, 1.0);

  assert.equal(sweetPeak.band, 'sweet-spot');
  assert.equal(sweetPeak.score, 1);
  assert.equal(sweetEdgeLo.score, 1);
  assert.equal(sweetEdgeHi.score, 1);
  assert.ok(sweetPeak.score > mild.score && mild.score > toothless.score, 'sweet > mild > toothless');

  assert.equal(toothless.band, 'toothless');
  assert.ok(toothless.score < 0.25, `toothless should be penalized (<0.25), got ${toothless.score}`);

  assert.equal(razorLowGlow.band, 'razor-thin');
  assert.ok(razorLowGlow.score < 0.25, `razorLowGlow should be penalized (<0.25), got ${razorLowGlow.score}`);

  assert.equal(razorLowSlack.band, 'razor-thin');
  assert.ok(razorLowSlack.score < 0.25, `razorLowSlack should be penalized (<0.25), got ${razorLowSlack.score}`);

  assert.equal(unbeatable.band, 'unbeatable');
  assert.equal(unbeatable.score, 0);
});

test('c2. probeTimingSlack tests +0.3 s, +0.5 s, and refines exact cutoff up to 1.5 s', () => {
  const r1 = probeTimingSlack((d) => ({ delaySec: d, ok: d <= 0.65, minMeter: d <= 0.65 ? 22 : 0 }), 1.5);
  assert.ok(r1.probes.some((p) => p.delaySec === 0.3), 'must probe +0.3 s');
  assert.ok(r1.probes.some((p) => p.delaySec === 0.5), 'must probe +0.5 s');
  assert.ok(Math.abs(r1.slackSec - 0.65) <= 0.04, `expected slack ~0.65, got ${r1.slackSec}`);

  const r2 = probeTimingSlack((d) => ({ delaySec: d, ok: d <= 0.18, minMeter: d <= 0.18 ? 18 : 0 }), 1.5);
  assert.ok(r2.probes.some((p) => p.delaySec === 0.3), 'must probe +0.3 s');
  assert.ok(r2.probes.some((p) => p.delaySec === 0.5), 'must record +0.5 s reference probe');
  assert.ok(r2.slackSec < 0.3 && r2.slackSec >= 0.15, `expected tight slack ~0.18, got ${r2.slackSec}`);

  const r3 = probeTimingSlack((d) => ({ delaySec: d, ok: true, minMeter: 30 }), 1.5);
  assert.equal(r3.slackSec, 1.5);
});

// ------------------------------------------------------------------ (d) Metric 4: Behavior tags & MAP-Elites

test('d1. extractBehaviorTags detects all 8 MechanicBehaviorTag mechanics from SolveSteps', () => {
  const dashTags = extractBehaviorTags([
    { type: 'start', node: 'start', t: 0, f: 0.1, day: 1, m: 100, sw: '0', p: [0, 0, 0] },
    { type: 'walk', node: 'mid', t: 2, f: 0.12, day: 1, m: 90, sw: '0', p: [0, 0, 10] },
    { type: 'walk', node: 'goal', t: 4, f: 0.14, day: 1, m: 85, sw: '0', p: [0, 0, 20] },
  ]);
  assert.deepEqual(dashTags, ['direct-dash']);

  const richTags = extractBehaviorTags([
    { type: 'start', node: 'start', t: 0, f: 0.2, day: 1, m: 100, sw: '000', p: [0, 0, 0] },
    { type: 'walk', node: 'hub', t: 3, f: 0.22, day: 1, m: 60, sw: '000', p: [0, 0, 10] },
    { type: 'wait', node: 'hub', t: 7, f: 0.26, day: 1, m: 95, sw: '000', p: [0, 0, 10] },
    { type: 'walk', node: 't2_shutter', t: 9, f: 0.28, day: 1, m: 55, sw: '000', p: [6, 0, 10] },
    { type: 'act', node: 't2_shutter', t: 10, f: 0.29, day: 1, m: 80, label: 'Open Shadow-Shutter', sw: '100', p: [6, 0, 10] },
    { type: 'walk', node: 'hub', t: 12, f: 0.31, day: 1, m: 95, sw: '100', p: [0, 0, 10] },
    { type: 'jump', node: 'seal_w', t: 15, f: 0.34, day: 1, m: 60, sw: '100', p: [0, 1.5, 18] },
    { type: 'act', node: 'seal_w', t: 16.5, f: 0.36, day: 1, m: 85, label: 'Charge west orchard seal', sw: '110', p: [0, 1.5, 18] },
    { type: 'walk', node: 't3_ecl_mirror', t: 22, f: 0.78, day: 1, m: 40, sw: '110', p: [0, 1.5, 30] },
    { type: 'act', node: 't3_ecl_mirror', t: 23, f: 0.8, day: 1, m: 70, label: 'Aim Eclipse Prism', sw: '111', p: [0, 1.5, 30] },
    { type: 'walk', node: 'goal', t: 26, f: 0.82, day: 1, m: 35, sw: '111', p: [0, 1.5, 42] },
  ]);
  for (const expected of [
    'backtrack-switch',
    'chain-shadows',
    'eclipse-timing',
    'shutter-or-awning',
    'sun-seal',
    'vertical-jump',
    'wait-shade',
  ]) {
    assert.ok(richTags.includes(expected), `missing expected tag ${expected} in [${richTags.join(', ')}]`);
  }
  assert.ok(!richTags.includes('direct-dash'), 'rich puzzle must not be tagged direct-dash');
  assert.equal(canonicalBucketKey(['wait-shade', 'sun-seal', 'wait-shade']), 'sun-seal+wait-shade');
});

test('d2. MAP-Elites on 20 synthetic candidates where top 5 are clones in one bucket picks 3 DISTINCT buckets for a, b, c', () => {
  const candidates = [
    // Top 5 overall scores: near-clones all in the exact same bucket ("backtrack-switch+wait-shade")
    { id: 'cand-01', pass: true, score: 0.96, tags: ['wait-shade', 'backtrack-switch'] },
    { id: 'cand-02', pass: true, score: 0.95, tags: ['backtrack-switch', 'wait-shade'] },
    { id: 'cand-03', pass: true, score: 0.94, tags: ['wait-shade', 'backtrack-switch'] },
    { id: 'cand-04', pass: true, score: 0.93, tags: ['backtrack-switch', 'wait-shade'] },
    { id: 'cand-05', pass: true, score: 0.92, tags: ['wait-shade', 'backtrack-switch'] },
    // Two failing candidates with even higher scores (must be excluded)
    { id: 'cand-06', pass: false, score: 0.99, tags: ['eclipse-timing'] },
    { id: 'cand-07', pass: false, score: 0.98, tags: ['sun-seal'] },
    // Bucket 2: eclipse-timing + sun-seal (3 candidates)
    { id: 'cand-08', pass: true, score: 0.88, tags: ['sun-seal', 'eclipse-timing'] },
    { id: 'cand-09', pass: true, score: 0.84, tags: ['eclipse-timing', 'sun-seal'] },
    { id: 'cand-10', pass: true, score: 0.79, tags: ['eclipse-timing', 'sun-seal'] },
    // Bucket 3: shutter-or-awning + vertical-jump (4 candidates)
    { id: 'cand-11', pass: true, score: 0.85, tags: ['vertical-jump', 'shutter-or-awning'] },
    { id: 'cand-12', pass: true, score: 0.81, tags: ['shutter-or-awning', 'vertical-jump'] },
    { id: 'cand-13', pass: true, score: 0.77, tags: ['shutter-or-awning', 'vertical-jump'] },
    { id: 'cand-14', pass: true, score: 0.73, tags: ['shutter-or-awning', 'vertical-jump'] },
    // Bucket 4: chain-shadows + wait-shade (3 candidates)
    { id: 'cand-15', pass: true, score: 0.80, tags: ['chain-shadows', 'wait-shade'] },
    { id: 'cand-16', pass: true, score: 0.76, tags: ['wait-shade', 'chain-shadows'] },
    { id: 'cand-17', pass: true, score: 0.71, tags: ['chain-shadows', 'wait-shade'] },
    // Bucket 5: direct-dash (3 candidates)
    { id: 'cand-18', pass: true, score: 0.42, tags: ['direct-dash'] },
    { id: 'cand-19', pass: true, score: 0.38, tags: ['direct-dash'] },
    { id: 'cand-20', pass: true, score: 0.31, tags: ['direct-dash'] },
  ];
  assert.equal(candidates.length, 20);

  const sel = selectMapElitesFinalists(candidates, 3);
  assert.equal(sel.totalCandidates, 20);
  assert.equal(sel.passingCandidates, 18);
  assert.equal(sel.distinctBuckets, 5);
  assert.equal(sel.finalists.length, 3);

  assert.deepEqual(
    sel.finalists.map((f) => f.variant),
    ['a', 'b', 'c']
  );
  assert.deepEqual(
    sel.finalists.map((f) => f.id),
    ['cand-01', 'cand-08', 'cand-11']
  );

  const bucketKeys = new Set(sel.finalists.map((f) => f.bucketKey));
  assert.equal(bucketKeys.size, 3, 'All 3 finalists MUST come from distinct buckets');
  assert.equal(sel.finalists[0].bucketSize, 5, 'Bucket a had 5 competing clones');
  assert.deepEqual(
    sel.finalists.map((f) => f.source),
    ['bucket', 'bucket', 'bucket'],
    'All 3 finalists came from distinct buckets'
  );
});

// ------------------------------------------------------------------ (e) Pareto frontier & spread fill

test('e1. paretoFrontier drops strictly dominated points, keeps ties, and is deterministic', () => {
  const pts = [
    { id: 'dom-weak', ahaGap: 0.6, insightVsTedium: 0.6, tensionMargin: 0.6 }, // strictly dominated by front-a
    { id: 'front-a', ahaGap: 0.9, insightVsTedium: 0.7, tensionMargin: 0.6 }, // on frontier
    { id: 'front-a-tie', ahaGap: 0.9, insightVsTedium: 0.7, tensionMargin: 0.6 }, // exact tie: must stay
    { id: 'dom-partial', ahaGap: 0.9, insightVsTedium: 0.7, tensionMargin: 0.5 }, // equal on 2, worse on 1: dropped
    { id: 'front-b', ahaGap: 0.5, insightVsTedium: 0.95, tensionMargin: 0.8 }, // on frontier
    { id: 'front-c', ahaGap: 0.7, insightVsTedium: 0.5, tensionMargin: 0.95 }, // on frontier
  ];

  const f1 = paretoFrontier(pts);
  const f2 = paretoFrontier(pts);
  assert.deepEqual(
    f1.map((p) => p.id),
    ['front-a', 'front-a-tie', 'front-b', 'front-c']
  );
  assert.deepEqual(
    f2.map((p) => p.id),
    f1.map((p) => p.id),
    'paretoFrontier must be deterministic'
  );
  assert.deepEqual(paretoFrontier([]), []);
});

test('e2. Within a bucket, a strictly dominated candidate is never chosen as bucket elite even with a higher scalar score', () => {
  const candidates = [
    // Dominated on all 3 objectives by 'b1-dom-free', yet carries a higher explicit scalar score
    {
      id: 'b1-dominated-high-score',
      pass: true,
      score: 0.97,
      tags: ['wait-shade'],
      ahaGap: 0.7,
      insightVsTedium: 0.7,
      tensionMargin: 0.7,
    },
    // Strictly dominates b1-dominated-high-score (higher on all 3 objectives), lower scalar score
    {
      id: 'b1-nondominated',
      pass: true,
      score: 0.82,
      tags: ['wait-shade'],
      metrics: { ahaGap: 0.85, insightVsTedium: 0.8, tensionMargin: 0.8 },
    },
    // Second non-dominated point in same bucket with lower score than b1-nondominated
    {
      id: 'b1-tradeoff',
      pass: true,
      score: 0.78,
      tags: ['wait-shade'],
      ahaGap: 0.95,
      insightVsTedium: 0.6,
      tensionMargin: 0.65,
    },
    // Two other distinct buckets so all 3 finalists come from buckets
    {
      id: 'b2-elite',
      pass: true,
      score: 0.75,
      tags: ['sun-seal'],
      ahaGap: 0.8,
      insightVsTedium: 0.75,
      tensionMargin: 0.7,
    },
    {
      id: 'b3-elite',
      pass: true,
      score: 0.72,
      tags: ['eclipse-timing'],
      ahaGap: 0.75,
      insightVsTedium: 0.7,
      tensionMargin: 0.75,
    },
  ];

  const sel = selectMapElitesFinalists(candidates, 3);
  assert.equal(sel.finalists.length, 3);
  assert.equal(
    sel.finalists[0].id,
    'b1-nondominated',
    'Bucket elite must come from the bucket Pareto frontier, never a strictly dominated candidate'
  );
  assert.ok(
    !sel.finalists.some((f) => f.id === 'b1-dominated-high-score'),
    'Strictly dominated candidate must not appear among bucket elites'
  );
  assert.deepEqual(
    sel.finalists.map((f) => f.source),
    ['bucket', 'bucket', 'bucket']
  );
});

test('e3. Fewer than 3 distinct buckets fills remaining slots by farthest-point spread across the Pareto frontier (beating naive top-3)', () => {
  // Single bucket containing 3 near-clones at the top of scalar score + 3 spread Pareto corners + 1 dominated room.
  const candidates = [
    {
      id: 'clone-1',
      pass: true,
      score: 0.87,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.9,
      insightVsTedium: 0.85,
      tensionMargin: 0.85,
    },
    {
      id: 'clone-2',
      pass: true,
      score: 0.869,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.89,
      insightVsTedium: 0.86,
      tensionMargin: 0.85,
    },
    {
      id: 'clone-3',
      pass: true,
      score: 0.868,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.91,
      insightVsTedium: 0.84,
      tensionMargin: 0.85,
    },
    {
      id: 'corner-aha',
      pass: true,
      score: 0.67,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 1.0,
      insightVsTedium: 0.4,
      tensionMargin: 0.5,
    },
    {
      id: 'corner-insight',
      pass: true,
      score: 0.61,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.4,
      insightVsTedium: 1.0,
      tensionMargin: 0.5,
    },
    {
      id: 'corner-tension',
      pass: true,
      score: 0.58,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.4,
      insightVsTedium: 0.4,
      tensionMargin: 1.0,
    },
    // Strictly dominated by clone-1; must NOT be picked while frontier points remain
    {
      id: 'dominated-low',
      pass: true,
      score: 0.5,
      tags: ['wait-shade', 'chain-shadows'],
      ahaGap: 0.2,
      insightVsTedium: 0.2,
      tensionMargin: 0.2,
    },
  ];

  const sel = selectMapElitesFinalists(candidates, 3);
  assert.equal(sel.distinctBuckets, 1);
  assert.equal(sel.finalists.length, 3);
  assert.deepEqual(
    sel.finalists.map((f) => f.variant),
    ['a', 'b', 'c']
  );
  assert.equal(new Set(sel.finalists.map((f) => f.id)).size, 3, 'All 3 finalists must be distinct');
  assert.equal(sel.finalists[0].id, 'clone-1', 'Slot a is the bucket elite');
  assert.equal(sel.finalists[0].source, 'bucket');
  assert.equal(sel.finalists[1].source, 'pareto-fill');
  assert.equal(sel.finalists[2].source, 'pareto-fill');
  assert.ok(
    !sel.finalists.some((f) => f.id === 'dominated-low'),
    'Dominated candidate must not be picked ahead of frontier points'
  );
  assert.ok(
    !sel.finalists.some((f) => f.id === 'clone-2' || f.id === 'clone-3'),
    'Near-clones of slot a must not be picked when diverse frontier corners exist'
  );

  // Compare min pairwise Euclidean distance in 3D objective space vs naive top-3 by score.
  const minPairwiseDist = (pts) => {
    let minD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(
          pts[i].ahaGap - pts[j].ahaGap,
          pts[i].insightVsTedium - pts[j].insightVsTedium,
          pts[i].tensionMargin - pts[j].tensionMargin
        );
        if (d < minD) minD = d;
      }
    }
    return minD;
  };

  const paretoSpreadDist = minPairwiseDist(sel.finalists.map((f) => f.objectives));
  const naiveTop3 = [...candidates].sort((a, b) => b.score - a.score).slice(0, 3);
  const naiveDist = minPairwiseDist(naiveTop3);
  assert.ok(
    paretoSpreadDist > naiveDist * 10,
    `Pareto-spread min pairwise distance (${paretoSpreadDist.toFixed(4)}) must greatly exceed naive top-3 (${naiveDist.toFixed(4)})`
  );
});

test('e4. Fallback when global Pareto frontier runs out picks remaining passing candidates without duplicates', () => {
  // Single bucket where 1 candidate strictly dominates all others (frontier size = 1).
  const candidates = [
    { id: 'best', pass: true, score: 0.9, tags: ['sun-seal'], ahaGap: 0.9, insightVsTedium: 0.9, tensionMargin: 0.9 },
    { id: 'mid-a', pass: true, score: 0.7, tags: ['sun-seal'], ahaGap: 0.85, insightVsTedium: 0.85, tensionMargin: 0.85 },
    { id: 'low-far', pass: true, score: 0.5, tags: ['sun-seal'], ahaGap: 0.4, insightVsTedium: 0.4, tensionMargin: 0.4 },
  ];
  const sel = selectMapElitesFinalists(candidates, 3);
  assert.equal(sel.finalists.length, 3);
  assert.equal(new Set(sel.finalists.map((f) => f.id)).size, 3);
  assert.deepEqual(
    sel.finalists.map((f) => f.source),
    ['bucket', 'fallback', 'fallback']
  );
  assert.equal(sel.finalists[0].id, 'best');
  assert.equal(sel.finalists[1].id, 'low-far', 'Fallback uses farthest-point spread');
  assert.equal(sel.finalists[2].id, 'mid-a');
});

test('d3. buildPuzzleQualityReport combines all 4 metrics cleanly', () => {
  const report = buildPuzzleQualityReport({
    smartResult: {
      ok: true,
      expansions: 120,
      ms: 15,
      t0: 10,
      f0: 0.1,
      samples: 200,
      tEnd: 28,
      minMeter: '24',
      steps: [
        { type: 'start', node: 'start', t: 10, f: 0.1, day: 1, m: 100, sw: '0', p: [0, 0, 0] },
        { type: 'walk', node: 'n1', t: 13, f: 0.13, day: 1, m: 60, sw: '0', p: [0, 0, 10] },
        { type: 'wait', node: 'n1', t: 17, f: 0.17, day: 1, m: 90, sw: '0', p: [0, 0, 10] },
        { type: 'walk', node: 'latch', t: 19, f: 0.19, day: 1, m: 65, sw: '0', p: [4, 0, 12] },
        { type: 'act', node: 'latch', t: 20, f: 0.2, day: 1, m: 60, label: 'Aim Mirror', sw: '1', p: [4, 0, 12] },
        { type: 'walk', node: 'n1', t: 22, f: 0.22, day: 1, m: 45, sw: '1', p: [0, 0, 10] },
        { type: 'walk', node: 'goal', t: 28, f: 0.28, day: 1, m: 24, sw: '1', p: [0, 0, 30] },
      ],
    },
    greedyResult: {
      ok: false,
      progressFrac: 0.35,
      endMeter: 0,
      minMeter: 0,
      durationSec: 6.5,
      steps: 2,
      endNode: 'n2',
      reason: 'dark',
      duckedCount: 0,
    },
    slackSec: 0.9,
    probes: [
      { delaySec: 0.3, ok: true, minMeter: 23 },
      { delaySec: 0.5, ok: true, minMeter: 21 },
    ],
  });

  assert.equal(report.pass, true);
  assert.equal(report.tension.band, 'sweet-spot');
  assert.equal(report.tension.score, 1);
  assert.ok(report.aha.ahaGap > 0.8);
  assert.ok(report.insight.score > 0.85);
  assert.ok(report.score > 0.88, `combined score should be high, got ${report.score}`);
  assert.equal(report.elites.bucketKey, 'backtrack-switch+chain-shadows+wait-shade');
});

console.log(`\nAll ${passed} puzzle-quality unit tests passed.`);
