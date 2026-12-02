// Lumen v7 levels verification suite.
// Verifies every level in game/levels-v7.js (V7_LEVELS) against SPEC3 / SPEC4:
//   - startCheck.ok (spawn <= 1.5 m from startLamp)
//   - On high, mobile, low: solve {} / {margin:15} / {margin:25} ok;
//     {wait:false} (rush) fails; {wait:false, speed:9} (rush-sprint) fails;
//     {act:false} fails where acts exist; naive(i).rush is not a win
//   - Real-physics replay of the margin-25 plan wins on q=low with 0 deaths
//   - Perf on q=mobile and q=low: draw calls <= 250, 4x-throttled sim <= 5.5 ms
//   - Zero pageerrors / console errors
//
// Usage:
//   node tests/levels-v7.mjs              (runs all V7_LEVELS)
//   node tests/levels-v7.mjs v7-first-light  (filters by level id substring)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { V7_LEVELS } from '../game/levels-v7.js';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();

const ROOT = path.resolve('game');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function serve(dir) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let fp = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(dir, 'index.html');
      const ext = path.extname(fp);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

let failCount = 0;
function check(cond, msg) {
  if (cond) console.log(`PASS: ${msg}`);
  else { failCount++; console.error(`FAIL: ${msg}`); }
}

const filterArg = process.argv[2] || '';
const targetLevels = filterArg
  ? V7_LEVELS.filter(l => l.id.includes(filterArg) || l.name.toLowerCase().includes(filterArg.toLowerCase()))
  : V7_LEVELS;

if (!targetLevels.length) {
  console.error(`No V7_LEVELS matched filter "${filterArg}"`);
  process.exit(1);
}

async function runPresetSolver(browser, baseUrl, levelId, preset) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const pageErrors = [], consoleErrors = [];
  page.on('pageerror', e => pageErrors.push(`${levelId}/${preset}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(`${levelId}/${preset}: ${m.text()}`); });

  await page.goto(`${baseUrl}?capture&autoplay&q=${preset}&level=${encodeURIComponent(levelId)}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });

  const data = await page.evaluate(() => {
    const G = __game;
    const i = G.level;
    G.hideCard();
    G.frame(3, true);
    const calls = G.info().calls;
    const startCheck = G.v7.startCheck;
    const hasActs = !!(G.world.nav && G.world.nav.nodes.some(n => n.act));

    const def = G.solve(i, {});
    const m15 = G.solve(i, { margin: 15 });
    const m25 = G.solve(i, { margin: 25 });
    const rush = G.solve(i, { wait: false });
    const sprint = G.solve(i, { wait: false, speed: 9 });
    const noAct = hasActs ? G.solve(i, { act: false }) : null;
    const naive = G.naive(i);

    const fmt = r => r ? { ok: r.ok, tEnd: r.tEnd ?? null, minM: r.minMeter != null ? Number(r.minMeter) : null, exp: r.expansions, ms: r.ms } : null;
    return {
      calls,
      startCheck,
      hasActs,
      def: fmt(def),
      m15: fmt(m15),
      m25: fmt(m25),
      rush: fmt(rush),
      sprint: fmt(sprint),
      noAct: fmt(noAct),
      naiveRush: naive && naive.rush ? naive.rush.result : 'none',
    };
  });

  // Real-physics replay on q=low (and 4x CPU throttle sim measurement on mobile/low)
  let replay = null;
  let sim4x = null;
  if (preset === 'low') {
    replay = await page.evaluate(() => {
      const G = __game;
      const plan = G.solve(G.level, { margin: 25 });
      if (!plan.ok) return { ok: false, state: 'no-plan', deaths: 0, minM: 0, clockT: 0, err: 'no margin-25 plan' };
      G.enter(G.level);
      const P = G.P;
      const tStart = G.world.startF * G.world.day;
      let simElapsed = 0;
      let minM = 100, minAt = '', cur = 'start', err = null;
      const dt = 1 / 30;
      const tick = () => {
        G.sim(dt);
        simElapsed += dt;
        if (G.meter < minM) { minM = G.meter; minAt = `${cur} t=${(tStart + simElapsed).toFixed(2)}s`; }
        if (G.state === 'dead') throw new Error(`dead(${G.deathCause}) at t=${(tStart + simElapsed).toFixed(2)}s pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)}`);
      };
      try {
        for (const s of plan.steps.slice(1)) {
          if (G.state === 'levelwon') break;
          cur = `${s.type}>${s.node}`;
          if (s.type === 'act') {
            for (const k in G.keys) G.keys[k] = false;
            G.interact();
            for (let k = 0; k < 18 && G.state === 'play'; k++) tick();
            continue;
          }
          if (s.type === 'wait') {
            for (const k in G.keys) G.keys[k] = false;
            let n = 0;
            while (tStart + simElapsed < s.t - 0.05 && n++ < 30000 && G.state === 'play') tick();
            continue;
          }
          const [tx, ty, tz] = s.p;
          let n = 0, best = 1e9, stuck = 0, jumped = false;
          while (G.state === 'play') {
            const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.75 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
            G.yaw = Math.atan2(-dx, -dz);
            G.keys.KeyW = true;
            if (s.type === 'jump' && P.ground && (!jumped || stuck > 8)) { G.jump(); jumped = true; }
            tick();
            if (d < best - 0.04) { best = d; stuck = 0; }
            else if (++stuck > 15 && d < 1.8 && s.type !== 'climb') break;
            else if (stuck > 180 && s.type !== 'climb') throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)} pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)} t=${(tStart + simElapsed).toFixed(2)}s)`);
            if (++n > 1500) throw new Error(`timeout going to ${s.node}`);
          }
        }
        G.keys.KeyW = false;
        for (let k = 0; k < 45 && G.state === 'play'; k++) tick();
      } catch (e) {
        err = e.message;
      }
      for (const k in G.keys) G.keys[k] = false;
      return {
        ok: G.state === 'levelwon' && G.deaths === 0,
        state: G.state,
        clockT: +(tStart + simElapsed).toFixed(1),
        planEnd: plan.tEnd,
        minM: Math.round(minM),
        minAt,
        deaths: G.deaths,
        err,
      };
    });
  }

  if (preset === 'mobile' || preset === 'low') {
    const cdp = await page.context().newCDPSession(page);
    await page.evaluate(() => {
      __game.enter(__game.level);
      __game.frame(20, false);
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    sim4x = await page.evaluate(() => {
      const N = 45;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) __game.frame(1, false);
      return +((performance.now() - t0) / N).toFixed(2);
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }

  await page.close();
  return { ...data, replay, sim4x, pageErrors, consoleErrors };
}

async function main() {
  const srv = await serve(ROOT);
  console.log(`Serving game/ at: ${srv.url}`);
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const rows = [];
  const allPageErrors = [];
  const allConsoleErrors = [];

  try {
    for (const lvl of targetLevels) {
      console.log(`\n=== ${lvl.id} (${lvl.name}) ===`);
      for (const preset of ['high', 'mobile', 'low']) {
        const r = await runPresetSolver(browser, srv.url, lvl.id, preset);
        allPageErrors.push(...r.pageErrors);
        allConsoleErrors.push(...r.consoleErrors);

        const naiveIsWin = typeof r.naiveRush === 'string' && r.naiveRush.includes('reaches the goal');
        check(r.startCheck && r.startCheck.ok, `${lvl.id} [${preset}] startCheck ok (dist=${r.startCheck?.dist}m)`);
        check(r.def.ok, `${lvl.id} [${preset}] solve {} ok (tEnd=${r.def.tEnd}s, minM=${r.def.minM}%)`);
        check(r.m15.ok, `${lvl.id} [${preset}] solve {margin:15} ok (tEnd=${r.m15.tEnd}s, minM=${r.m15.minM}%)`);
        check(r.m25.ok, `${lvl.id} [${preset}] solve {margin:25} ok (tEnd=${r.m25.tEnd}s, minM=${r.m25.minM}%)`);
        check(!r.rush.ok, `${lvl.id} [${preset}] rush {wait:false} fails (ok=${r.rush.ok})`);
        check(!r.sprint.ok, `${lvl.id} [${preset}] rush-sprint {wait:false,speed:9} fails (ok=${r.sprint.ok})`);
        if (r.hasActs) {
          check(!r.noAct.ok, `${lvl.id} [${preset}] {act:false} fails (ok=${r.noAct.ok})`);
        }
        check(!naiveIsWin, `${lvl.id} [${preset}] naive rush not a win (${r.naiveRush})`);
        if (preset === 'low') {
          check(r.replay && r.replay.ok, `${lvl.id} [low] real-physics replay of margin-25 wins (${JSON.stringify(r.replay)})`);
        }
        if (preset === 'mobile' || preset === 'low') {
          check(r.calls <= 250, `${lvl.id} [${preset}] draw calls <= 250 (got ${r.calls})`);
          check(r.sim4x <= 5.5, `${lvl.id} [${preset}] 4x sim <= 5.5 ms (got ${r.sim4x} ms)`);
        }

        rows.push({
          id: lvl.id,
          name: lvl.name,
          preset,
          def: r.def.ok ? `${r.def.tEnd}s/${r.def.minM}%` : 'FAIL',
          m15: r.m15.ok ? `${r.m15.tEnd}s/${r.m15.minM}%` : 'FAIL',
          m25: r.m25.ok ? `${r.m25.tEnd}s/${r.m25.minM}%` : 'FAIL',
          neg: `rush:${r.rush.ok ? 'PASS' : 'fail'} spr:${r.sprint.ok ? 'PASS' : 'fail'}${r.hasActs ? ` noAct:${r.noAct.ok ? 'PASS' : 'fail'}` : ''} naive:${naiveIsWin ? 'WIN' : 'fail'}`,
          replay: r.replay ? (r.replay.ok ? `WIN ${r.replay.clockT}s/${r.replay.minM}%` : `FAIL(${r.replay.err || r.replay.state})`) : '—',
          calls: r.calls,
          sim4x: r.sim4x != null ? `${r.sim4x}ms` : '—',
        });
      }
    }

    check(allPageErrors.length === 0, `Zero pageerrors (${allPageErrors.length})`);
    check(allConsoleErrors.length === 0, `Zero console errors (${allConsoleErrors.length})`);
    if (allPageErrors.length) console.error('Page errors:', allPageErrors);
    if (allConsoleErrors.length) console.error('Console errors:', allConsoleErrors);

    console.log('\n| Level | Preset | default | margin:15 | margin:25 | negatives | replay (low) | draws | 4x sim |');
    console.log('|---|---|---|---|---|---|---|---|---|');
    for (const row of rows) {
      console.log(`| ${row.id} | ${row.preset} | ${row.def} | ${row.m15} | ${row.m25} | ${row.neg} | ${row.replay} | ${row.calls} | ${row.sim4x} |`);
    }
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount > 0) {
    console.error(`\nRESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('\nRESULT: PASS');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
