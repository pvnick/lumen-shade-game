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
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { startServer, launch, root } from './lib-browser.mjs';

const argv = process.argv.slice(2);
const SEARCH = argv.includes('--search');
const onlyArg = argv.find((a) => a.startsWith('--only='));
const jsonArg = argv.find((a) => a.startsWith('--json='));
const PHASES = 3;
const LEGACY = argv.includes('--legacy-softlock');
// --level=<id>: prove another level folder (preview sandbox level, e.g. village). Default: Level 1 with its variants.
const levelArg = argv.find((a) => a.startsWith('--level='));
const LEVEL = levelArg ? levelArg.slice(8) : '1';
const vdir = path.join(root, 'levels/level1_variants');
// Sandbox levels split the no-softlock legs across LUMEN_REACH_SHARDS Chromium workers (leg i -> shard i % n) and merge
// them back into exactly the unsharded result (src/core/reachability.ts mergeReachShards). Level 1 keeps the single run.
const SHARDS = LEVEL === '1' || LEGACY ? 0 : Math.max(0, +(process.env.LUMEN_REACH_SHARDS ?? 7));
// LUMEN_REACH_CONC: how many reach shards run at once (worker pool); default = all shards. More, smaller shards let each
// Chrome exit and free its RAM early, so per-shard memory never piles up (p4e: 6 shards of ~300 legs grew to 2.0-2.3 GB and hit the OOM killer).
const REACH_CONC = Math.max(1, Math.min(SHARDS || 1, +(process.env.LUMEN_REACH_CONC ?? SHARDS) || SHARDS || 1));
async function runReachPool(url, t) {
  const out = new Array(SHARDS);
  let next = 0;
  const worker = async () => {
    while (next < SHARDS) {
      const k = next++;
      out[k] = await reachShard(url, t, k, SHARDS);
    }
  };
  await Promise.all(Array.from({ length: REACH_CONC }, worker));
  return out;
}
// Close a shard browser within 10 s; if close hangs (p4e: the runner sat idle after OOM-killed shards), kill its Chrome
// tree with SIGKILL and remove its temp profile, so a dead shard can never hang the run.
async function closeShardBrowser(browser, dir, k) {
  const proc = browser.process();
  const ok = await Promise.race([browser.close().then(() => true, () => true), new Promise((res) => setTimeout(() => res(false), 10000).unref())]);
  if (!ok || (proc && proc.exitCode === null && proc.signalCode === null)) {
    console.log('[solver] shard ' + k + ': browser.close() did not finish in 10 s; killing its Chrome');
    try { execFileSync('pkill', ['-9', '-f', '--', '--user-data-dir=' + dir]); } catch {}
    try { if (proc) proc.kill('SIGKILL'); } catch {}
  }
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
}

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
} else if (LEVEL === '1') {
  for (const s of ['a', 'b', 'c']) if (variants[s]) targets.push({ slot: s, spec: variants[s] });
}
const only = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;
const run = only ? targets.filter((t) => only.has(t.slot) || (t.spec && only.has(t.spec.id))) : targets;

// checkpoints: start + every lamp's respawn node (same in the main check and every shard)
const CPS_FN = `(G) => { const w = G.world, nav = w.nav;
  const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const cps = [{ name: 'start', node: nav.start }];
  for (const L of w.lamps) { const ro = L.respawn || [1.6, 1.6]; cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]) }); }
  for (const R of (w.restPoints || [])) cps.push({ name: R.name, node: near(R.pos.x + R.respawn[0], R.pos.y, R.pos.z + R.respawn[1]), rest: true }); // sandbox sunpools
  return cps; }`;

async function openLevel(browser, url, t, errs) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let q = '?capture&autoplay&q=low&level=' + LEVEL;
  if (t.spec) q += '&variantSpec=' + encodeURIComponent(JSON.stringify(t.spec));
  const PAGE_WAIT = Number(process.env.LUMEN_REACH_PAGE_WAIT) || 600000; // sandbox reach shards only: slow loads under retry/restore
  await page.goto(url + q, { waitUntil: 'load', timeout: PAGE_WAIT });
  await page.waitForFunction('window.__game && window.__game.reach', { timeout: PAGE_WAIT });
  return page;
}

let reachAttempt = 0;
async function reachShardOnce(url, t, k, n) {
  // P6 (elevation + trial 6 + sunpool checkpoint) made each reach shard take more than the 60 min protocol timeout
  // (p6 run: all 3 shards timed out twice). Sandbox reach shards get 4 h; LUMEN_REACH_TIMEOUT (ms) overrides. Level 1 never shards.
  // Fresh profile per shard attempt: a retry in the same profile made Chrome restore the dead attempt's session (old tabs
  // incl. a stale village page), and the retry then failed to get window.__game.reach within 120 s (p4 run, 11:36).
  const shardDir = `/tmp/ch-prof-reach${k}-${process.pid}-a${++reachAttempt}`;
  const browser = await launch('reach' + k, { protocolTimeout: Number(process.env.LUMEN_REACH_TIMEOUT) || 14400000, userDataDir: shardDir,
    // cap each shard renderer's JS heap so V8 collects between legs (6 shards grew to 15 of 16 GB, p4c 15:38)
    extraArgs: [`--js-flags=--max-old-space-size=${Number(process.env.LUMEN_REACH_HEAP_MB) || 1800}`] });
  const errs = [];
  let died;
  const death = new Promise((_, rej) => { died = rej; });
  death.catch(() => {});
  browser.on('disconnected', () => died(new Error('shard ' + k + ': browser disconnected')));
  try {
    const page = await openLevel(browser, url, t, errs);
    page.on('error', (e) => died(new Error('shard ' + k + ': page crashed (' + e.message + ')')));
    page.on('close', () => died(new Error('shard ' + k + ': page closed')));
    const r = await Promise.race([
      page.evaluate(([CPS_FN, k, n]) => {
        const G = window.__game;
        const cps = (0, eval)(CPS_FN)(G);
        return G.reach(G.world.id, cps, { k, n });
      }, [CPS_FN, k, n]),
      death,
    ]);
    if (!r) throw new Error('shard ' + k + ': reach returned nothing');
    await page.close().catch(() => {});
    console.log('[solver] shard ' + k + ' done (' + (r.runs ?? '?') + ' checks)');
    return { r, errs };
  } finally {
    await closeShardBrowser(browser, shardDir, k);
  }
}

// Fail fast: a shard whose browser or page dies (e.g. the OOM killer) is reported at once and retried once, instead of
// waiting out the 60 min protocol timeout. A shard that fails twice fails the run with the shard's reason.
async function reachShard(url, t, k, n) {
  try {
    return await reachShardOnce(url, t, k, n);
  } catch (e) {
    console.log('[solver] ' + e.message + '; retrying shard ' + k + ' once');
    try {
      return await reachShardOnce(url, t, k, n);
    } catch (e2) {
      throw new Error('shard ' + k + ' failed twice: ' + e2.message);
    }
  }
}

async function checkOne(browser, url, t, shardsP) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let q = '?capture&autoplay&q=low&level=' + LEVEL;
  if (t.spec) q += '&variantSpec=' + encodeURIComponent(JSON.stringify(t.spec));
  await page.goto(url + q, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.solve', { timeout: 120000 });
  const TW = Date.now();
  const r = await page.evaluate(([PHASES, LEGACY, SKIPREACH]) => {
    const G = window.__game;
    const LI = G.world.id;
    const T0 = performance.now();
    const s0 = G.solve(LI, {});
    const w = G.world, nav = w.nav;
    const fmt = (x) => ({ ok: !!x.ok, endF: x.tEndF, minMeter: x.minMeter, ms: Math.round(x.ms), expansions: x.expansions });
    const out = { level: w.def.id, day: w.day, night: w.night, startF: w.startF, rules: w.rules };
    out.variant = G.variant || 'default';
    // 1. Beatable
    const s25 = G.solve(LI, { margin: 25 });
    // Every solve uses the game's real per-act suns (they follow the player's z; src/core/solver.ts).
    out.beatable = { pass: !!s0.ok, plan: fmt(s0), margin25: fmt(s25), steps: s0.steps ? s0.steps.length : 0 };
    // 2. Rushing fails
    const noWait = G.solve(LI, { wait: false });
    const sprint = G.solve(LI, { wait: false, speed: 9 });
    const noAct = G.solve(LI, { act: false });
    const nv = G.naive(LI);
    const rushTxt = (nv && nv.rush && nv.rush.result) || '';
    out.rushingFails = {
      pass: !noWait.ok && !sprint.ok && !noAct.ok && !/reaches the goal/.test(rushTxt),
      walkNoWait: !!noWait.ok, sprintNoWait: !!sprint.ok, noMechanics: !!noAct.ok, naiveRush: rushTxt,
      minMeter: { walkNoWait: noWait.ok ? noWait.minMeter : null, sprintNoWait: sprint.ok ? sprint.minMeter : null, noMechanics: noAct.ok ? noAct.minMeter : null },
    };
    // 3. No softlocks: enumerate (checkpoint, switch state, sun phase)
    const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const cps = [{ name: 'start', node: nav.start, z: nav.nodes[nav.start].p[2] }];
    for (const L of w.lamps) {
      const ro = L.respawn || [1.6, 1.6];
      cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]), z: L.pos.z });
    }
    const steps = s0.steps || [];
    if (SKIPREACH) return out;
    if (!LEGACY && G.reach) {
      const T1 = performance.now();
      const rr = G.reach(LI, cps.map((c) => ({ name: c.name, node: c.node })));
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
          const x = G.solve(LI, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * CYC, maxExpansions: 1500000, waitStep: 2 });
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
  }, [PHASES, LEGACY, !!shardsP]);
  if (shardsP) {
    const parts = await shardsP;
    for (const p of parts) errs.push(...p.errs);
    const merged = parts.every((p) => p.r) ? await page.evaluate(([rs, ms]) => window.__game.reachMerge(rs, ms), [parts.map((p) => p.r), Date.now() - TW]) : null;
    r.noSoftlocks = merged || { pass: false, method: 'reachable', runs: 0, softlocks: 1, fails: ['G.reach returned null (level not resolved)'], ms: Date.now() - TW };
    r.ms = Date.now() - TW;
  }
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
      const browser = await launch('solver' + wi, LEVEL === '1' ? {} : { protocolTimeout: 3600000 }); // sandbox levels: 60 min per evaluate
      try {
        const shardsP = SHARDS ? runReachPool(url, t) : null;
        if (shardsP) shardsP.catch(() => {});
        const r = await checkOne(browser, url, t, shardsP);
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
