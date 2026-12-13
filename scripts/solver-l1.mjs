// Level 1 mandatory 3-check solver gate (.agents/rules/solver-level1.md).
//   Beatable:       a valid start-to-goal plan exists (and one that keeps >= 25 luminescence margin).
//   Rushing Fails:  no plan exists without waiting for sun timing (walk or sprint), none without using the
//                   trial mechanics, and the naive straight rush goes dark.
//   No Softlocks:   from every respawn checkpoint (start + every Golden Lamp), with every switch state Foto
//                   can actually reach, the goal is still reachable. Default: the reachable-state checker
//                   (src/core/reachability.ts, __game.reach): BFS over reachable switch states, symmetry-pruned per
//                   trial, sun-window buckets from the level's orbit data, each trial checked to its gate and chained.
//                   --legacy-softlock: the old enumeration (checkpoint x plan progression state x 3 sun phases).
//                   Zero checked states = FAIL, never a pass.
// Runs on the default level and every exposed ?variant= (a|b|c). `--search` also runs every candidate in
// levels/level1_variants/cand-*.json, prunes failures, writes the top 3 distinct survivors to the level folder's
// levels/first-light/variants.json (what the game reads) and the search report to levels/level1_variants/exposed.json.
// Usage: node scripts/solver-l1.mjs [--search] [--only=default,a] [--json=out.json]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch, root } from './lib-browser.mjs';

const argv = process.argv.slice(2);
const SEARCH = argv.includes('--search');
const onlyArg = argv.find((a) => a.startsWith('--only='));
const jsonArg = argv.find((a) => a.startsWith('--json='));
const PHASES = 3;
const LEGACY = argv.includes('--legacy-softlock');
const vdir = path.join(root, 'levels/level1_variants');

if (!fs.existsSync(path.join(root, 'game/main.js'))) {
  console.error('game/main.js missing: run `npm run build` first');
  process.exit(2);
}

const variantsFile = path.join(root, 'levels/first-light/variants.json');
const variants = JSON.parse(fs.readFileSync(variantsFile, 'utf8'));
const targets = [{ slot: 'default', spec: null }];
if (SEARCH) {
  for (const f of fs.readdirSync(vdir).filter((f) => /^cand-.*\.json$/.test(f)).sort()) {
    targets.push({ slot: 'cand', spec: JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8')) });
  }
} else {
  for (const s of ['a', 'b', 'c']) if (variants[s]) targets.push({ slot: s, spec: variants[s] });
}
const only = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;
const run = only ? targets.filter((t) => only.has(t.slot) || (t.spec && only.has(t.spec.id))) : targets;

async function checkOne(browser, url, t) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let q = '?capture&autoplay&q=low&level=1';
  if (t.spec) q += '&variantSpec=' + encodeURIComponent(JSON.stringify(t.spec));
  await page.goto(url + q, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.solve', { timeout: 120000 });
  const r = await page.evaluate(([PHASES, LEGACY]) => {
    const G = window.__game;
    const T0 = performance.now();
    const s0 = G.solve(1, {});
    const w = G.world, nav = w.nav;
    const fmt = (x) => ({ ok: !!x.ok, endF: x.tEndF, minMeter: x.minMeter, ms: Math.round(x.ms), expansions: x.expansions });
    const out = { level: w.def.id, day: w.day, night: w.night, startF: w.startF, rules: w.rules };
    out.variant = G.variant || 'default';
    // 1. Beatable
    const s25 = G.solve(1, { margin: 25 });
    // Sun model: the suns follow the player's z like the game's (default). 'spawn' is the old approximation (every
    // sample sees the suns as at the spawn), kept for the Rushing gate until the design call below is made.
    const s0spawn = G.solve(1, { sunModel: 'spawn' });
    out.beatable = { pass: !!s0.ok, plan: fmt(s0), margin25: fmt(s25), steps: s0.steps ? s0.steps.length : 0, spawnSunPlan: fmt(s0spawn) };
    // 2. Rushing fails
    const rush = (sunModel) => ({ noWait: G.solve(1, { wait: false, sunModel }), sprint: G.solve(1, { wait: false, speed: 9, sunModel }), noAct: G.solve(1, { act: false, sunModel }) });
    const { noWait, sprint, noAct } = rush('spawn');
    const rp = rush('player');
    const nv = G.naive(1);
    const rushTxt = (nv && nv.rush && nv.rush.result) || '';
    out.rushingFails = {
      pass: !noWait.ok && !sprint.ok && !noAct.ok && !/reaches the goal/.test(rushTxt),
      walkNoWait: !!noWait.ok, sprintNoWait: !!sprint.ok, noMechanics: !!noAct.ok, naiveRush: rushTxt,
      // the same three rushes with the suns following the player (the game's model); NOT gating, see the WARN line
      playerSun: { pass: !rp.noWait.ok && !rp.sprint.ok && !rp.noAct.ok, walkNoWait: !!rp.noWait.ok, sprintNoWait: !!rp.sprint.ok, noMechanics: !!rp.noAct.ok, sprintMinMeter: rp.sprint.ok ? rp.sprint.minMeter : null, sprintEndS: rp.sprint.ok ? rp.sprint.tEnd : null },
    };
    // 3. No softlocks: enumerate (checkpoint, switch state, sun phase)
    const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const cps = [{ name: 'start', node: nav.start, z: nav.nodes[nav.start].p[2] }];
    for (const L of w.lamps) {
      const ro = L.respawn || [1.6, 1.6];
      cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]), z: L.pos.z });
    }
    const steps = s0.steps || [];
    if (!LEGACY && G.reach) {
      const T1 = performance.now();
      const rr = G.reach(1, cps.map((c) => ({ name: c.name, node: c.node })));
      out.noSoftlocks = rr
        ? { ...rr, ms: Math.round(performance.now() - T1) }
        : { pass: false, method: 'reachable', runs: 0, softlocks: 1, fails: ['G.reach returned null (level not resolved)'], ms: Math.round(performance.now() - T1) };
      out.ms = Math.round(performance.now() - T0);
      return out;
    }
    const T1 = performance.now();
    const nsw = (w.def.swInit ? w.def.swInit(w) : []).length;
    const zero = '0'.repeat(nsw);
    const prog = [];
    for (const st of steps) { const sw = (st.sw || zero).padEnd(nsw, '0'); if (!prog.length || prog[prog.length - 1].sw !== sw) prog.push({ sw, z: st.p[2] }); }
    if (!prog.length) prog.push({ sw: zero, z: -1e9 });
    const CYC = w.day + w.night;
    let runs = 0; const fails = []; const states = []; let worst = null;
    for (const c of cps) {
      // arrival state = switch state when the plan first gets to this checkpoint's z; plus every later state
      let ai = 0;
      for (let i = 0; i < steps.length; i++) { if (steps[i].p[2] >= c.z - 1.5) { const sw = (steps[i].sw || zero).padEnd(nsw, '0'); ai = Math.max(0, prog.findIndex((p) => p.sw === sw)); break; } }
      const sws = prog.slice(ai).map((p) => p.sw);
      for (const swS of [...new Set(sws)]) {
        const sw = swS.split('').map(Number);
        for (let k = 0; k < PHASES; k++) {
          const t0 = (CYC * k) / PHASES;
          const x = G.solve(1, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * CYC, maxExpansions: 1500000, waitStep: 2 });
          runs++;
          states.push(`${c.name}|${swS}|t0=${Math.round(t0)}`);
          if (!x.ok) fails.push(`${c.name} sw=${swS} t0=${Math.round(t0)}s`);
          else { const wt = x.tEnd - t0; if (!worst || wt > worst.s) worst = { s: Math.round(wt), from: c.name, sw: swS }; }
        }
      }
    }
    out.noSoftlocks = { pass: runs > 0 && fails.length === 0, method: 'legacy', checkpoints: cps.length, switchStates: prog.map((p) => p.sw), runs, softlocks: fails.length, fails: fails.slice(0, 20), worstWaitToGoal: worst, ms: Math.round(performance.now() - T1) };
    out.ms = Math.round(performance.now() - T0);
    return out;
  }, [PHASES, LEGACY]);
  r.errors = errs;
  r.pass = r.beatable.pass && r.rushingFails.pass && r.noSoftlocks.pass && errs.length === 0;
  await page.close();
  return r;
}

const { srv, url } = await startServer();
// Each target runs in its own Chromium instance so solver searches use separate CPU cores.
const CONC = Math.max(1, +(process.env.LUMEN_SOLVER_CONC || 4));
const results = [];
let exit = 0;
const report = (r) => {
  console.log(`[solver] ${r.slot}${r.spec ? ' ' + r.id : ''}: ${r.pass ? 'PASS' : 'FAIL'}  Beatable=${r.beatable.pass} (minM ${r.beatable.plan.minMeter}, m25 ${r.beatable.margin25.ok})  RushingFails=${r.rushingFails.pass}  NoSoftlocks=${r.noSoftlocks.pass} (${r.noSoftlocks.method || 'legacy'}: ${r.noSoftlocks.runs} checks, ${r.noSoftlocks.softlocks} locks, ${r.noSoftlocks.ms} ms)  ${r.ms} ms${r.errors.length ? '  errors=' + r.errors.length : ''}`);
  if (r.rushingFails.playerSun && !r.rushingFails.playerSun.pass) console.log(`[solver] WARN ${r.slot}: with the suns following the player (the game's model) a no-wait rush exists: ${JSON.stringify(r.rushingFails.playerSun)} (gate still uses the spawn-sun model; needs a design call)`);
  if (!r.pass) {
    if (!r.rushingFails.pass) console.log('   rushing:', JSON.stringify(r.rushingFails));
    if (r.noSoftlocks.fails.length) console.log('   softlocks:', r.noSoftlocks.fails.join('; '));
    if (r.errors.length) console.log('   errors:', r.errors.slice(0, 5).join(' | '));
  }
};
try {
  const queue = run.slice();
  console.log(`[solver] ${queue.length} target(s), ${CONC} parallel: ${queue.map((t) => (t.spec ? t.spec.id : 'default')).join(', ')}`);
  const worker = async (wi) => {
    while (queue.length) {
      const t = queue.shift();
      const id = t.spec ? t.spec.id : 'default';
      const browser = await launch('solver' + wi);
      try {
        const r = await checkOne(browser, url, t);
        r.slot = t.slot; r.id = id; r.spec = t.spec;
        results.push(r);
        report(r);
      } catch (e) {
        console.log(`[solver] ${t.slot} ${id}: FAIL (harness error: ${e.message})`);
        results.push({ slot: t.slot, id, spec: t.spec, pass: false, beatable: { pass: false, plan: {}, margin25: {} }, rushingFails: { pass: false }, noSoftlocks: { pass: false, runs: 0, softlocks: 0, fails: [] }, errors: [e.message] });
      } finally {
        await browser.close();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONC, run.length) }, (_, k) => worker(k)));
} finally {
  srv.close();
}
const order = (r) => run.findIndex((t) => (t.spec ? t.spec.id : 'default') === r.id);
results.sort((a, b) => order(a) - order(b));

if (SEARCH) {
  const base = results.find((r) => r.slot === 'default');
  const survivors = results.filter((r) => r.slot === 'cand' && r.pass && r.beatable.margin25.ok);
  // rank: healthiest luminescence margin first, then keep only distinct parameter families
  survivors.sort((a, b) => (+b.beatable.plan.minMeter || 0) - (+a.beatable.plan.minMeter || 0));
  const fam = (s) => Object.keys(s.spec.overrides).map((k) => (k === 'rules' ? 'rules:' + Object.keys(s.spec.overrides.rules).sort().join('+') : k)).join(',');
  const picked = []; const seen = new Set();
  for (const s of survivors) { const f = fam(s); if (seen.has(f)) continue; seen.add(f); picked.push(s); if (picked.length === 3) break; }
  const slots = {};
  ['a', 'b', 'c'].forEach((k, i) => {
    const s = picked[i];
    if (s) slots[k] = { ...s.spec, solver: { beatable: true, rushingFails: true, noSoftlocks: true, minMeter: s.beatable.plan.minMeter, softlockStates: s.noSoftlocks.runs } };
  });
  const doc = {
    generatedBy: 'scripts/solver-l1.mjs --search', generatedAt: new Date().toISOString(),
    baseline: base ? { minMeter: base.beatable.plan.minMeter, softlockStates: base.noSoftlocks.runs } : null,
    candidates: results.filter((r) => r.slot === 'cand').map((r) => ({ id: r.id, pass: r.pass, margin25: r.beatable.margin25.ok, minMeter: r.beatable.plan.minMeter, rushingFails: r.rushingFails.pass, softlocks: r.noSoftlocks.softlocks, states: r.noSoftlocks.runs })),
    slots: 'levels/first-light/variants.json',
  };
  fs.writeFileSync(path.join(vdir, 'exposed.json'), JSON.stringify(doc, null, 2) + '\n');
  fs.writeFileSync(variantsFile, JSON.stringify(slots, null, 2) + '\n');
  console.log(`[solver] search: ${survivors.length} survivors; exposed ${Object.entries(slots).map(([k, v]) => k + '=' + v.id).join(', ') || 'none'}`);
  if (!base || !base.pass) exit = 1;
} else if (results.some((r) => !r.pass)) exit = 1;

const summary = results.map((r) => ({ slot: r.slot, id: r.id, pass: r.pass, beatable: r.beatable.pass, rushingFails: r.rushingFails.pass, noSoftlocks: r.noSoftlocks.pass, softlockStates: r.noSoftlocks.runs, softlockMethod: r.noSoftlocks.method, softlockMs: r.noSoftlocks.ms, minMeter: r.beatable.plan.minMeter }));
if (jsonArg) fs.writeFileSync(jsonArg.slice(7), JSON.stringify({ summary, results }, null, 2));
console.log('SOLVER_SUMMARY ' + JSON.stringify(summary));
process.exit(exit);
