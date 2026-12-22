// Validate every level folder (levels/<name>/level.json + its heights file + optional variants.json) against
// the Zod schema in src/levels/schema.ts and its cross-reference rules. Part of npm run verify.
// Prints LEVELS_SUMMARY {...}; exit 0 only when every level is valid.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { startServer, launch, root } from './lib-browser.mjs';
import { runVillage3dFloodCheck } from './village-3d-flood-check.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-levels-'));
const outfile = path.join(tmp, 'schema.mjs');
await esbuild.build({
  entryPoints: [path.join(root, 'src/levels/schema.ts')],
  bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile, logLevel: 'error',
});
const S = await import(pathToFileURL(outfile).href);

// Each level's level.ts (orbits, physics, behaviours, hooks), bundled for node. Art/engine modules a level.ts
// imports for its named behaviours (src/worlds/**, Babylon) are stubbed: the validator only reads the data blocks.
const stubWorlds = {
  name: 'stub-engine',
  setup(b) {
    b.onResolve({ filter: /(\/worlds\/|^@babylonjs\/)/ }, (a) => ({
      path: a.path.startsWith('@') ? a.path : path.resolve(a.resolveDir, a.path.replace(/\.js$/, '.ts')),
      namespace: 'stub',
    }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => {
      // one stub function per named export of the real module, so behaviour registrations stay checkable
      const src = fs.existsSync(a.path) ? fs.readFileSync(a.path, 'utf8') : '';
      const names = [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
      for (const m of src.matchAll(/^export \{([^}]*)\}/gm)) for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop(); if (n && /^\w+$/.test(n) && n !== 'type') names.push(n); }
      return { contents: names.map((n) => 'export function ' + n + '() {}').join('\n') || 'export {};', loader: 'js' };
    });
  },
};
async function loadLevelExports(dir) {
  const entry = path.join(dir, 'level.ts');
  if (!fs.existsSync(entry)) return null;
  const out = path.join(tmp, path.basename(dir) + '.level.mjs');
  await esbuild.build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile: out, logLevel: 'error', plugins: [stubWorlds], define: { __LUMEN_PREVIEW__: 'true' } });
  return await import(pathToFileURL(out).href);
}
async function loadLevelModule(dir) {
  const ex = await loadLevelExports(dir);
  return ex ? ex.default : null;
}

process.on('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });
const levelsDir = path.join(root, 'levels');
const folders = fs.readdirSync(levelsDir).filter((d) => fs.existsSync(path.join(levelsDir, d, 'level.json'))).sort();
const fmtIssues = (err) => err.issues.slice(0, 20).map((i) => '  ' + (i.path.join('.') || '(root)') + ': ' + i.message);
const results = [];
for (const d of folders) {
  const dir = path.join(levelsDir, d);
  const problems = [];
  const readJson = (f) => {
    try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { problems.push(f + ': ' + e.message); return null; }
  };
  const level = readJson('level.json');
  let heights = null;
  if (level) {
    const lv = S.LevelSchema.safeParse(level);
    if (!lv.success) problems.push('level.json schema:\n' + fmtIssues(lv.error).join('\n'));
    const hf = level.terrain && level.terrain.heights;
    if (typeof hf === 'string') {
      heights = readJson(hf);
      if (heights) {
        const hv = S.HeightsSchema.safeParse(heights);
        if (!hv.success) { problems.push(hf + ' schema:\n' + fmtIssues(hv.error).join('\n')); heights = null; }
      }
    }
    if (lv.success) problems.push(...S.checkLevelRefs(level, heights));
    // level.ts: orbits + physics blocks, orbit sanity and per-trial sun windows
    let mod = null;
    try { mod = await loadLevelModule(dir); } catch (e) { problems.push('level.ts: ' + e.message); }
    if (!mod) problems.push('level.ts: missing (every level folder needs a level.ts that calls defineLevel)');
    else {
      const ov = S.OrbitsSchema.safeParse(mod.orbits);
      if (!ov.success) problems.push('level.ts orbits:\n' + fmtIssues(ov.error).join('\n'));
      const pv = S.PhysicsSchema.safeParse(mod.physics || {});
      if (!pv.success) problems.push('level.ts physics:\n' + fmtIssues(pv.error).join('\n'));
      if (JSON.stringify(mod.data) !== JSON.stringify(level)) problems.push('level.ts: data must be this folder\'s level.json');
      if (heights && JSON.stringify(mod.heights) !== JSON.stringify(heights)) problems.push('level.ts: heights must be this folder\'s heights file');
      const varsPath = path.join(dir, 'variants.json');
      if (fs.existsSync(varsPath) && JSON.stringify(mod.variants) !== JSON.stringify(JSON.parse(fs.readFileSync(varsPath, 'utf8')))) problems.push('level.ts: variants must be this folder\'s variants.json');
      const HOOKS = ['onTrialSolved', 'onFotoDies', 'onEnterRoom', 'onSkyEvent', 'hint', 'orbits'];
      for (const k of Object.keys(mod.hooks || {})) if (!HOOKS.includes(k)) problems.push('level.ts hooks.' + k + ': unknown hook (allowed: ' + HOOKS.join(', ') + ')');
      for (const [k, f] of Object.entries(mod.behaviours || {})) if (typeof f !== 'function') problems.push('level.ts behaviours.' + k + ': must be a function');
      for (const it of (level && level.interactables) || []) {
        if (!mod.behaviours || typeof mod.behaviours[it.behaviour] !== 'function') problems.push('interactable ' + it.id + ': behaviour "' + it.behaviour + '" not registered in level.ts behaviours');
      }
      if (lv.success && ov.success) {
        const oc = S.checkLevelOrbits(level, mod.orbits, (mod.hooks && mod.hooks.orbits) || {});
        problems.push(...oc.problems);
        console.log('[levels] ' + d + ' trial light windows (longest s): ' + JSON.stringify(oc.windows));
      }
    }
  }
  if (fs.existsSync(path.join(dir, 'variants.json'))) {
    const vars = readJson('variants.json');
    if (vars) {
      const vv = S.VariantsSchema.safeParse(vars);
      if (!vv.success) problems.push('variants.json schema:\n' + fmtIssues(vv.error).join('\n'));
    }
  }
  const ok = problems.length === 0;
  console.log('[levels] ' + (ok ? 'PASS' : 'FAIL') + ' ' + d + (level ? ' (' + level.id + ')' : ''));
  for (const p of problems) console.log('  ' + p);
  results.push({ level: d, pass: ok, problems: problems.length });
}
// ---- validate Level 2 village exposed variants (a/b/c) & greybox candidates when village exports villageOrbitsFor
{
  const vvDir = path.join(levelsDir, 'village_variants');
  const villageDir = path.join(levelsDir, 'village');
  if (fs.existsSync(vvDir) && fs.existsSync(path.join(villageDir, 'heights.json'))) {
    const vExp = await loadLevelExports(villageDir);
    if (vExp && typeof vExp.villageOrbitsFor === 'function') {
      const H = JSON.parse(fs.readFileSync(path.join(villageDir, 'heights.json'), 'utf8'));
      const orbitOf = (L, id) => vExp.villageOrbitsFor(L, id);
      const files = [];
      for (const slot of ['a', 'b', 'c']) {
        const p = path.join(vvDir, `${slot}.json`);
        if (fs.existsSync(p)) files.push({ label: `village_variants/${slot}`, p, candId: null });
      }
      const cDir = path.join(vvDir, 'candidates');
      if (fs.existsSync(cDir)) {
        for (const f of fs.readdirSync(cDir).filter((x) => x.endsWith('.json')).sort()) {
          files.push({ label: `village_variants/candidates/${f.slice(0, -5)}`, p: path.join(cDir, f), candId: f.slice(0, -5) });
        }
      }
      for (const item of files) {
        const problems = [];
        let L = null;
        try { L = JSON.parse(fs.readFileSync(item.p, 'utf8')); } catch (e) { problems.push(e.message); }
        if (L) {
          const lv = S.LevelSchema.safeParse(L);
          if (!lv.success) problems.push('schema:\n' + fmtIssues(lv.error).join('\n'));
          else {
            problems.push(...S.checkLevelRefs(L, H));
            const orb = orbitOf(L, item.candId);
            const ov = S.OrbitsSchema.safeParse(orb);
            if (!ov.success) problems.push('orbits:\n' + fmtIssues(ov.error).join('\n'));
            else problems.push(...S.checkLevelOrbits(L, orb).problems);
          }
        }
        const ok = problems.length === 0;
        console.log('[levels] ' + (ok ? 'PASS' : 'FAIL') + ' ' + item.label);
        for (const p of problems) console.log('  ' + p);
        results.push({ level: item.label, pass: ok, problems: problems.length });
      }
    }
  }
}
// ---- self-test: the validator must reject each of these broken edits of Level 1 (and the base physics must equal
// the Feel Tuner defaults the engine shipped with)
const selftest = [];
{
  const base = JSON.parse(fs.readFileSync(path.join(levelsDir, 'first-light', 'level.json'), 'utf8'));
  const H = JSON.parse(fs.readFileSync(path.join(levelsDir, 'first-light', 'heights.json'), 'utf8'));
  const mod = await loadLevelModule(path.join(levelsDir, 'first-light'));
  const refsOf = (edit) => { const L = structuredClone(base); edit(L); return S.checkLevelRefs(L, H); };
  const expect = (name, problems, re) => selftest.push({ name, ok: problems.some((p) => re.test(p)) });
  expect('trial reads another trial\'s switch undeclared', refsOf((L) => L.trials[1].logic.reads.push(0)), /without declaring it in logic\.imports/);
  selftest.push({ name: 'declared import is accepted', ok: refsOf((L) => { L.trials[1].logic.reads.push(0); L.trials[1].logic.imports = [{ trial: L.trials[0].id, sw: [0] }]; }).length === 0 });
  expect('switch set by two trials', refsOf((L) => L.trials[2].logic.sets.push(0)), /is set by both/);
  expect('gate gameNeeds != mover trigger', refsOf((L) => { L.gates[1].gameNeeds = [1, 2, 3]; }), /mover trigger switches/);
  expect('gameNeeds outside solverNeeds', refsOf((L) => { L.gates[0].solverNeeds = [1]; }), /missing from solverNeeds/);
  expect('jump to an unknown nav node', refsOf((L) => L.navigation.jumps.push(['brook_s', 'nowhere'])), /not a navigation node/);
  expect('orbit period 0', S.OrbitsSchema.safeParse({ sun: { preset: 'binaryAuto', period: 0 } }).success ? [] : ['rejected'], /rejected/);
  expect('sun always below the horizon', S.checkLevelOrbits(base, { sun: { kind: 'swing', period: 30, elevationDeg: -10, swingDeg: 20 } }).problems, /never rises above the horizon/);
  expect('trial with no eclipse window', S.checkLevelOrbits(base, { sun: { kind: 'swing', period: 30, elevationDeg: 40, swingDeg: 20 } }).problems, /no eclipse window/);
  expect('binary period below the engine clamp', S.checkLevelOrbits(base, { sun: { kind: 'binary', pattern: 'auto', period: 10 } }).problems, /period must be >= 18/);
  expect('dapple threshold above sun threshold', S.PhysicsSchema.safeParse({ thresholds: { sunAbove: 0.3, dappleAbove: 0.5 } }).success ? [] : ['rejected'], /rejected/);
  expect('partial threshold override inverted after merge', S.PhysicsSchema.safeParse({ thresholds: { dappleAbove: 0.8 } }).success ? [] : ['rejected'], /rejected/);
  expect('binary Anti-Sun', S.OrbitsSchema.safeParse({ sun: { preset: 'binaryAuto', period: 26 }, antiSun: { preset: 'binaryAuto', period: 26 } }).success ? [] : ['rejected'], /rejected/);
  expect('lit leg backwards', S.OrbitsSchema.safeParse({ sun: { kind: 'path', period: 30, path: { shape: 'arc', azimuthDeg: 90, spanDeg: 120, elevationDeg: 10, riseDeg: 40 }, litLegs: [[0.8, 0.2]] } }).success ? [] : ['rejected'], /rejected/);
  expect('gate switch no act can set', refsOf((L) => { L.navigation.anchors = L.navigation.anchors.filter((a) => !(a.act && a.act.sw === 0)); }), /no navigation anchor act sets switch 0/);
  expect('dead switch in logic.sets', refsOf((L) => { L.switches.push({ sw: 7, name: 'x' }); L.trials[0].logic.sets.push(7); }), /written by none/);
  selftest.push({ name: 'solverNeeds defaults to gameNeeds', ok: refsOf((L) => { delete L.gates[0].solverNeeds; }).length === 0 });
  // base physics == shipped TUNE defaults (movement) and Level 1 resolves to base for everything it does not set
  const physOut = path.join(tmp, 'phys.mjs');
  await esbuild.build({
    stdin: { contents: "export * from './src/levels/physics.ts'; export { TUNE_DEFAULTS } from './src/core/tune.ts';", resolveDir: root, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile: physOut, logLevel: 'error',
  });
  const Ph = await import(pathToFileURL(physOut).href);
  selftest.push({ name: 'PHYSICS_BASE movement == TUNE_DEFAULTS', ok: Ph.TUNE_MOVEMENT_KEYS.every((k) => Ph.PHYSICS_BASE.movement[k] === Ph.TUNE_DEFAULTS[k]) });
  const r1 = Ph.resolvePhysics(mod.physics);
  selftest.push({ name: 'Level 1 physics: base movement/thresholds/antiSun, own light', ok: JSON.stringify({ ...r1, light: undefined }) === JSON.stringify({ ...Ph.PHYSICS_BASE, light: undefined }) && r1.light.drainMul === 1.5 });
  // greedy-bot gate selftests (bundled pure puzzle-quality module)
  const pqOut = path.join(tmp, 'puzzle-quality.mjs');
  await esbuild.build({
    entryPoints: [path.join(root, 'src/core/puzzle-quality.ts')],
    bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile: pqOut, logLevel: 'error',
  });
  const PQ = await import(pathToFileURL(pqOut).href);
  const smartOk = {
    ok: true, expansions: 20, ms: 5, t0: 0, f0: 0, samples: 40, tEnd: 12, minMeter: '25',
    steps: [
      { type: 'start', node: 'start', t: 0, f: 0, day: 1, m: 100, sw: '0', p: [0, 0, 0] },
      { type: 'walk', node: 'goal', t: 12, f: 0.1, day: 1, m: 25, sw: '0', p: [0, 0, 30] },
    ],
  };
  const toyGreedy = { ok: true, progressFrac: 1, endMeter: 100, minMeter: 90, durationSec: 12, steps: 4, endNode: 'goal', reason: 'goal', duckedCount: 0 };
  const toyGate = PQ.greedyBotGate(toyGreedy);
  const toyRep = PQ.buildPuzzleQualityReport({ smartResult: smartOk, greedyResult: toyGreedy, slackSec: 1.0 });
  selftest.push({ name: 'greedy-bot gate rejects toy solved by greedy bot even when smart ok', ok: toyGate.solved === true && toyGate.pass === false && toyRep.greedyBot.solved === true && toyRep.pass === false });
  const realGreedy = { ok: false, progressFrac: 0.25, endMeter: 0, minMeter: 0, durationSec: 6.5, steps: 2, endNode: 'gate_s', reason: 'gate-shut', duckedCount: 0 };
  const realGate = PQ.greedyBotGate(realGreedy);
  const realRep = PQ.buildPuzzleQualityReport({ smartResult: smartOk, greedyResult: realGreedy, slackSec: 1.0 });
  selftest.push({ name: 'greedy-bot gate accepts puzzle when greedy fails and smart ok', ok: realGate.solved === false && realGate.pass === true && realRep.greedyBot.solved === false && realRep.pass === true });
}
for (const t of selftest) console.log('[levels] selftest ' + (t.ok ? 'PASS' : 'FAIL') + ' ' + t.name);

// ---- leave-one-out progression gate (levels/village only)
const progResults = [];
{
  const vPath = path.join(levelsDir, 'village', 'level.json');
  if (fs.existsSync(vPath)) {
    const navOut = path.join(tmp, 'nav.mjs');
    await esbuild.build({
      entryPoints: [path.join(root, 'src/levels/nav.ts')],
      bundle: true, format: 'esm', platform: 'node', target: ['node20'], outfile: navOut, logLevel: 'error',
    });
    const { buildNav } = await import(pathToFileURL(navOut).href);
    const L = JSON.parse(fs.readFileSync(vPath, 'utf8'));
    const [OX, OZ] = L.origin;
    const poly = L.bounds.walkable;
    const inBounds = (wx, wz, pad) => {
      const x = wx - OX, z = wz - OZ;
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (!inside) return false;
      if (pad > 0) {
        for (let i = 0; i < poly.length; i++) {
          const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
          const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
          const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
          if (Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < pad) return false;
        }
      }
      return true;
    };
    const nav = buildNav(L.navigation, L.gates, { OX, OZ, gAt: () => 0, ter: { inBounds } });
    const nSw = L.switches.length;
    const nMasks = 1 << nSw;
    const adj = Array.from({ length: nav.nodes.length }, () => []);
    for (const e of nav.edges) { adj[e.a].push({ to: e.b, e }); adj[e.b].push({ to: e.a, e }); }
    const canReachGoal = (forbidMask) => {
      const seen = new Uint8Array(nav.nodes.length * nMasks);
      const q = [nav.start, 0];
      seen[nav.start * nMasks] = 1;
      for (let head = 0; head < q.length; head += 2) {
        const u = q[head], mask = q[head + 1];
        if (u === nav.goal) return true;
        const act = nav.nodes[u].act;
        if (act && act.v && !(forbidMask & (1 << act.sw)) && !(mask & (1 << act.sw))) {
          if ((act.needsSw || []).every((s) => (mask & (1 << s)) !== 0)) {
            const nm = mask | (1 << act.sw);
            if (!seen[u * nMasks + nm]) { seen[u * nMasks + nm] = 1; q.push(u, nm); }
          }
        }
        const sw = Array.from({ length: nSw }, (_, i) => (mask >> i) & 1);
        for (const { to, e } of adj[u]) {
          if (e.gate && !e.gate(null, sw)) continue;
          if (!seen[to * nMasks + mask]) { seen[to * nMasks + mask] = 1; q.push(to, mask); }
        }
      }
      return false;
    };
    // Beat 1 = sw3, Beat 2 = sw0, Beat 3 = sw1, Beat 4 = sw2
    const cases = [
      { name: 'all', forbid: 0, want: true },
      { name: 'without_beat1', forbid: 1 << 3, want: false },
      { name: 'without_beat2', forbid: 1 << 0, want: false },
      { name: 'without_beat3', forbid: 1 << 1, want: false },
      { name: 'without_beat4', forbid: 1 << 2, want: false },
      { name: 'none', forbid: (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3), want: false },
    ];
    for (const c of cases) {
      const got = canReachGoal(c.forbid);
      const ok = got === c.want;
      progResults.push({ name: c.name, pass: ok, state: got ? 'reachable' : 'blocked' });
      console.log(`[levels] progression ${ok ? 'PASS' : 'FAIL'} village ${c.name}=${got ? 'reachable' : 'blocked'}`);
    }
  }
}

// ---- greedy-bot hard gate on the real built game in headless Chromium
const GREEDY_EXEMPT = {
  primitives: 'primitive sandbox',
  _template: 'format template',
};
const GREEDY_TARGETS = [
  { level: 'first-light', label: 'first-light', query: '?capture&autoplay&q=low' },
  { level: 'first-light', label: 'first-light/a', query: '?capture&autoplay&q=low&variant=a' },
  { level: 'first-light', label: 'first-light/b', query: '?capture&autoplay&q=low&variant=b' },
  { level: 'first-light', label: 'first-light/c', query: '?capture&autoplay&q=low&variant=c' },
  { level: 'village', label: 'village', query: '?capture&autoplay&q=low&level=village' },
  { level: 'village', label: 'village/a', query: '?capture&autoplay&q=low&level=village&variant=a' },
  { level: 'village', label: 'village/b', query: '?capture&autoplay&q=low&level=village&variant=b' },
  { level: 'village', label: 'village/c', query: '?capture&autoplay&q=low&level=village&variant=c' },
  { level: 'primitives', label: 'primitives', query: '?capture&autoplay&q=low&level=primitives' },
];

execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
const greedyResults = [];
const flood3dResults = [];
const profileDir = `/tmp/ch-prof-check-levels-${process.pid}`;
const { srv, url } = await startServer();
let browser;
try {
  browser = await launch('check-levels', { userDataDir: profileDir });
  for (const target of GREEDY_TARGETS) {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    try {
      await page.goto(url + target.query, { waitUntil: 'load', timeout: 120000 });
      await page.waitForFunction('window.__game && window.__game.puzzleQuality', { timeout: 120000 });
      const gb = await page.evaluate(() => {
        const G = window.__game;
        return G.puzzleQuality(G.world.id).greedyBot;
      });
      const exempt = GREEDY_EXEMPT[target.level];
      const hasErrs = errs.length > 0;
      const status = hasErrs ? 'FAIL' : exempt ? 'SKIP' : gb.solved ? 'FAIL' : 'PASS';
      const ok = !hasErrs && (Boolean(exempt) || !gb.solved);
      console.log(
        `[levels] greedy-bot ${status} ${target.label} solved=${gb.solved} reason=${gb.reason} steps=${gb.steps} time=${gb.time}` +
          (exempt && !hasErrs ? ` (${exempt})` : '') +
          (hasErrs ? ` errors=${errs.join(' | ')}` : '')
      );
      greedyResults.push({
        label: target.label,
        level: target.level,
        pass: ok,
        ...(exempt ? { skipped: true, exempt } : {}),
        solved: gb.solved,
        reason: gb.reason,
        steps: gb.steps,
        time: gb.time,
        errors: errs.length,
      });
    } finally {
      await page.close();
    }
  }
  if (fs.existsSync(path.join(levelsDir, 'village', 'level.json'))) {
    try {
      const res = await runVillage3dFloodCheck({
        browser,
        url,
        negative: process.env.LUMEN_3D_FLOOD_NEGATIVE === '1',
      });
      flood3dResults.push({ level: 'village', ...res });
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      console.log(`[levels] 3d-flood FAIL village exception: ${msg}`);
      flood3dResults.push({ level: 'village', pass: false, ms: 0, states: [], error: msg });
    }
  }
} finally {
  if (browser) await browser.close();
  srv.close();
  fs.rmSync(profileDir, { recursive: true, force: true });
}
for (const d of folders) {
  if (GREEDY_TARGETS.some((t) => t.level === d)) continue;
  const exempt = GREEDY_EXEMPT[d];
  if (exempt) {
    console.log(`[levels] greedy-bot SKIP ${d} solved=false reason=exempt steps=0 time=0 (${exempt})`);
    greedyResults.push({ label: d, level: d, pass: true, skipped: true, exempt, solved: false, reason: 'exempt', steps: 0, time: 0, errors: 0 });
  } else {
    console.log(`[levels] greedy-bot FAIL ${d} not covered by the greedy-bot gate (add it to GREEDY_TARGETS or GREEDY_EXEMPT)`);
    greedyResults.push({ label: d, level: d, pass: false });
  }
}

const selfOk = selftest.every((t) => t.ok);
const greedyOk = greedyResults.every((r) => r.pass);
const progOk = progResults.every((r) => r.pass);
const floodOk = flood3dResults.every((r) => r.pass);
const pass = selfOk && greedyOk && progOk && floodOk && folders.length > 0 && results.every((r) => r.pass);
console.log('LEVELS_SUMMARY ' + JSON.stringify({ pass, levels: results, greedy: greedyResults, progression: progResults, flood3d: flood3dResults, selftest: selftest.filter((t) => t.ok).length + '/' + selftest.length }));
process.exit(pass ? 0 : 1);
