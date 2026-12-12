// Unified preview verifier (PREVIEW_FEEL_TUNER_SPEC.md §2). One deterministic command:
//   1. preview branch guard   2. level-file validation (Zod schema) + typecheck + lint + preview build + L1 regression tests
//   3. Level 1 3-check solver (default + every exposed ?variant=)   4. asset & web budgets
//   5. one compact status block for the Maker handoff report.
// Exit code 0 only if everything passes. `--skip-solver` exists for local iteration but prints FAIL.
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './lib-browser.mjs';

const argv = process.argv.slice(2);
const skipSolver = argv.includes('--skip-solver');
const logDir = process.env.LUMEN_VERIFY_LOGS || '/tmp/lumen-verify';
fs.mkdirSync(logDir, { recursive: true });
const env = { ...process.env, XDG_CONFIG_HOME: '/tmp/ch', XDG_CACHE_HOME: '/tmp/ch' };
const status = {};
const t0 = Date.now();

function step(name, cmd, args, { tail = 6 } = {}) {
  return new Promise((resolve) => {
    const ts = Date.now();
    const log = path.join(logDir, `${name}.log`);
    const out = fs.createWriteStream(log);
    const p = spawn(cmd, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    const onData = (d) => { out.write(d); buf = (buf + d.toString()).slice(-20000); };
    p.stdout.on('data', onData);
    p.stderr.on('data', onData);
    p.on('close', (code) => {
      out.end();
      const ok = code === 0;
      const sec = ((Date.now() - ts) / 1000).toFixed(1);
      console.log(`[verify] ${ok ? 'PASS' : 'FAIL'} ${name} (${sec}s) log: ${log}`);
      if (!ok) buf.trim().split('\n').slice(-tail).forEach((l) => console.log('    ' + l));
      resolve({ ok, out: buf });
    });
  });
}

// 1. Branch guard
let branch = process.env.LUMEN_BRANCH || '';
try { if (!branch) branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: root }).toString().trim(); } catch {}
const guardOk = !!branch && !['main', 'master', 'production'].includes(branch);
console.log(`[verify] ${guardOk ? 'PASS' : 'FAIL'} branch guard (branch=${branch || 'unknown'})`);
status.branch = { name: branch, pass: guardOk };
if (!guardOk) {
  console.log('[verify] refusing to verify on main/production. Work on the `preview` branch.');
  console.log('VERIFY_STATUS ' + JSON.stringify(status));
  console.log('verify: FAIL');
  process.exit(1);
}

// 2. Typecheck, lint, preview build, regression tests
const npx = 'npx';
const levels = await step('levels', process.execPath, ['scripts/validate-levels.mjs'], { tail: 20 });
const tc = await step('typecheck', npx, ['tsc', '--noEmit']);
const lint = await step('lint', npx, ['eslint', 'src', '--max-warnings=200']);
const build = await step('build-preview', process.execPath, ['scripts/build.mjs']);
const tests = build.ok ? await step('test-l1', process.execPath, ['scripts/test-l1-regression.mjs'], { tail: 12 }) : { ok: false, out: 'skipped: build failed' };
const lintM = /(\d+) problems? \((\d+) errors?, (\d+) warnings?\)/.exec(lint.out);
const testM = /Summary: (\d+) passed, (\d+) failed/.exec(tests.out);
let info = {};
try { info = JSON.parse(fs.readFileSync(path.join(root, 'game/build-info.json'), 'utf8')); } catch {}
status.build = {
  pass: levels.ok && tc.ok && lint.ok && build.ok && tests.ok,
  levels: levels.ok,
  typecheck: tc.ok, lint: lint.ok, lintWarnings: lintM ? +lintM[3] : 0, previewBuild: build.ok,
  tests: tests.ok ? `test:l1 ${testM ? testM[1] + ' passed' : 'pass'}` : 'test:l1 FAIL',
  stamp: info.sha ? `${info.version} · ${info.sha} · ${info.channel} ${info.builtAt}` : null,
};

// 3. Level 1 3-check solver
if (skipSolver || !build.ok) {
  status.solver = { pass: false, skipped: true };
  console.log('[verify] FAIL level1-solver (skipped)');
} else {
  const sol = await step('level1-solver', process.execPath, ['scripts/solver-l1.mjs', `--json=${path.join(logDir, 'solver.json')}`], { tail: 12 });
  const m = /SOLVER_SUMMARY (.*)/.exec(sol.out);
  const rows = m ? JSON.parse(m[1]) : [];
  status.solver = {
    pass: sol.ok && rows.length > 0 && rows.every((r) => r.pass),
    targets: rows.map((r) => `${r.slot}${r.slot !== 'default' ? '(' + r.id + ')' : ''}: Beatable=${r.beatable} RushingFails=${r.rushingFails} NoSoftlocks=${r.noSoftlocks} [${r.softlockStates} states]`),
  };
}

// 3b. Gate-bypass regression (no trial gate can be jumped/dashed while unsolved; solved gates stay walkable)
if (build.ok) {
  const gb = await step('gate-bypass', process.execPath, ['scripts/gate-bypass.mjs'], { tail: 14 });
  const gm = /GATES_SUMMARY (.*)/.exec(gb.out);
  status.solver = { ...status.solver, gateBypass: gm ? JSON.parse(gm[1]) : { pass: false } };
  status.solver.pass = status.solver.pass && gb.ok;
} else {
  status.solver = { ...status.solver, pass: false, gateBypass: { pass: false, skipped: true } };
}

// 3c. Fence-escape regression (phone pass item 7): no jump / sprint / double-jump / sprint-jump gets Foto over
//     the side fences, at any run, corner or chain end; no perch on top; no softlock against it.
if (build.ok) {
  const fe = await step('fence-escape', process.execPath, ['scripts/fence-escape.mjs'], { tail: 14 });
  const fm = /FENCE_SUMMARY (.*)/.exec(fe.out);
  status.fence = fm ? JSON.parse(fm[1]) : { pass: false };
  status.fence.pass = !!status.fence.pass && fe.ok;
} else {
  status.fence = { pass: false, skipped: true };
}

// 3c. Phone/touch regression (Dash button, touch-only copy, landscape HUD layout)
if (build.ok) {
  const ph = await step('phone-touch', process.execPath, ['scripts/phone-touch.mjs'], { tail: 10 });
  const pm = /PHONE_SUMMARY (.*)/.exec(ph.out);
  status.phone = { pass: ph.ok, ...(pm ? JSON.parse(pm[1]) : {}) };
} else {
  status.phone = { pass: false, skipped: true };
}

// 3d. Variant runtime: each exposed ?variant= really changes the running level's timing / rules,
//     the Feel Tuner shows those values, and the on-screen stamp names the variant
if (build.ok) {
  const vr = await step('variant-runtime', process.execPath, ['scripts/variant-runtime.mjs'], { tail: 12 });
  const vm = /VARIANT_SUMMARY (.*)/.exec(vr.out);
  status.variants = { pass: vr.ok, ...(vm ? JSON.parse(vm[1]) : {}) };
} else {
  status.variants = { pass: false, skipped: true };
}

// 4. Assets & web budgets
const as = await step('assets', process.execPath, ['scripts/check-assets.mjs'], { tail: 20 });
const am = /ASSETS_SUMMARY (.*)/.exec(as.out);
status.assets = { pass: as.ok, ...(am ? JSON.parse(am[1]) : {}) };

// 5. Exit summary
const pass = status.branch.pass && status.build.pass && status.solver.pass && status.fence.pass && status.phone.pass && status.variants.pass && status.assets.pass;
status.seconds = Math.round((Date.now() - t0) / 1000);
console.log('\n```json\n' + JSON.stringify(status, null, 2) + '\n```');
console.log('VERIFY_STATUS ' + JSON.stringify(status));
console.log(`verify: ${pass ? 'PASS' : 'FAIL'}`);
process.exit(pass ? 0 : 1);
