// Validate every level folder (levels/<name>/level.json + its heights file + optional variants.json) against
// the Zod schema in src/levels/schema.ts and its cross-reference rules. Part of npm run verify.
// Prints LEVELS_SUMMARY {...}; exit 0 only when every level is valid.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { root } from './lib-browser.mjs';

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
}
for (const t of selftest) console.log('[levels] selftest ' + (t.ok ? 'PASS' : 'FAIL') + ' ' + t.name);
const selfOk = selftest.every((t) => t.ok);
const pass = selfOk && folders.length > 0 && results.every((r) => r.pass);
console.log('LEVELS_SUMMARY ' + JSON.stringify({ pass, levels: results, selftest: selftest.filter((t) => t.ok).length + '/' + selftest.length }));
process.exit(pass ? 0 : 1);
