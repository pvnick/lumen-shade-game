// Unit tests for src/core/puzzle-quality.ts (puzzle-quality metrics + greedy-bot gate).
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
  greedyBotGate,
  computeAhaGap,
  scoreInsightVsTedium,
  scoreTensionMargin,
  probeTimingSlack,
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

// Reusable synthetic fixtures
function sunlitHallwaySim() {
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
  return makeSyntheticSim({
    nodes,
    edges,
    goal: 3,
    rateFn: () => 25, // sunlit all the way
  });
}

function insightPuzzleSim() {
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
  return makeSyntheticSim({
    nodes,
    edges,
    goal: 3,
    rateFn: (idx) => (idx === 0 ? 30 : -45), // brutal shade kills rush before gate
    gateFn: (ei, _t, sw) => (ei === 2 ? sw[0] === 1 : true),
  });
}

// ------------------------------------------------------------------ (a) Metric 1: Greedy vs Optimal gap

test('a1. Straight sunlit hallway: Greedy walks straight through -> low ahaGap', () => {
  const greedy = runGreedyPolicy(sunlitHallwaySim());
  assert.equal(greedy.ok, true, 'Greedy should succeed on sunlit hallway');
  assert.equal(greedy.progressFrac, 1);
  const aha = computeAhaGap(greedy.ok, true, greedy.progressFrac);
  assert.equal(aha.ahaGap, 0, 'Aha gap must be 0 when Greedy solves the hallway');
});

test('a2. Insight puzzle (dark moving shade + locked gate requiring off-route switch): Greedy fails, Smart wins -> high ahaGap', () => {
  const greedy = runGreedyPolicy(insightPuzzleSim());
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

// ------------------------------------------------------------------ (d) Greedy-bot gate & combined report

test('d1. Straight sunlit hallway: greedy solves -> greedyBotGate rejects -> report.pass is false', () => {
  const greedy = runGreedyPolicy(sunlitHallwaySim());
  assert.equal(greedy.ok, true);
  const gate = greedyBotGate(greedy);
  assert.equal(gate.solved, true);
  assert.equal(gate.pass, false);
  assert.equal(gate.reason, 'goal');
  assert.equal(gate.steps, greedy.steps);
  assert.equal(gate.time, greedy.durationSec);

  const report = buildPuzzleQualityReport({
    smartResult: {
      ok: true,
      expansions: 10,
      ms: 2,
      t0: 0,
      f0: 0,
      samples: 20,
      tEnd: 5.4,
      minMeter: '100',
      steps: [
        { type: 'start', node: 'start', t: 0, f: 0, day: 1, m: 100, sw: '0', p: [0, 0, 0] },
        { type: 'walk', node: 'goal', t: 5.4, f: 0.05, day: 1, m: 100, sw: '0', p: [0, 0, 30] },
      ],
    },
    greedyResult: greedy,
    slackSec: 1.5,
  });
  assert.equal(report.greedyBot.solved, true);
  assert.equal(report.greedyBot.pass, false);
  assert.equal(report.pass, false, 'basic hallway solved by greedy bot must fail report.pass even when smart succeeds');
  assert.equal(report.score, 0);
});

test('d2. Insight puzzle: greedy fails, smart succeeds -> greedyBotGate passes -> report.pass is true', () => {
  const greedy = runGreedyPolicy(insightPuzzleSim());
  assert.equal(greedy.ok, false);
  const gate = greedyBotGate(greedy);
  assert.equal(gate.solved, false);
  assert.equal(gate.pass, true);
  assert.equal(gate.reason, greedy.reason);
  assert.equal(gate.steps, greedy.steps);
  assert.equal(gate.time, greedy.durationSec);

  const report = buildPuzzleQualityReport({
    smartResult: {
      ok: true,
      expansions: 80,
      ms: 10,
      t0: 0,
      f0: 0,
      samples: 120,
      tEnd: 18,
      minMeter: '26',
      steps: [
        { type: 'start', node: 'start', t: 0, f: 0, day: 1, m: 100, sw: '0', p: [0, 0, 0] },
        { type: 'walk', node: 'side_switch', t: 3, f: 0.02, day: 1, m: 70, sw: '0', p: [12, 0, 10] },
        { type: 'act', node: 'side_switch', t: 4, f: 0.03, day: 1, m: 65, label: 'Flip Switch', sw: '1', p: [12, 0, 10] },
        { type: 'walk', node: 'goal', t: 18, f: 0.12, day: 1, m: 26, sw: '1', p: [0, 0, 50] },
      ],
    },
    greedyResult: greedy,
    slackSec: 0.8,
  });
  assert.equal(report.greedyBot.solved, false);
  assert.equal(report.greedyBot.pass, true);
  assert.equal(report.pass, true, 'real insight puzzle where greedy fails and smart succeeds must pass');
  assert.ok(report.score > 0.7, `expected high quality score, got ${report.score}`);
});

test('d3. buildPuzzleQualityReport combines greedy-bot gate and quality metrics cleanly', () => {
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
  assert.equal(report.greedyBot.solved, false);
  assert.equal(report.greedyBot.pass, true);
  assert.equal(report.tension.band, 'sweet-spot');
  assert.equal(report.tension.score, 1);
  assert.ok(report.aha.ahaGap > 0.8);
  assert.ok(report.insight.score > 0.85);
  assert.ok(report.score > 0.88, `combined score should be high, got ${report.score}`);
});

console.log(`\nAll ${passed} puzzle-quality unit tests passed.`);
