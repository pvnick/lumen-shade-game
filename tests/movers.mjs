#!/usr/bin/env node
// Lumen v7 engine verification suite:
//   - URL-only sandbox loading (?level=sandbox-movers&autoplay) vs normal URL (LEVELS.length === 6)
//   - Determinism & evalMotion unit checks (path loop/pingpong/once, orbit, keys clamp, trigger rest)
//   - Real cloud shade (expAt differs when cloud is over vs away from sunlit stretch)
//   - Two suns (evilAt exposed vs covered, faster drain in evil-lit sunny spot than good-sun-only spot)
//   - Moving gate wall (opens/closes over time; collider moves in boxes)
//   - Platform carry (Foto standing on moving platform moves with it)
//   - Start lamp & drainMul (nearLamp at start, checkpoint is start lamp, rules scaled, LEVELS[1] unchanged)
//   - Sandbox solver requirements: ok, margin:25 ok, wait:false fails, ban:['cover'] fails
//   - Legacy levels 0..5: W.v7 undefined, levels 1..5 solve ok and margin:25 ok
//   - Draw calls < 150 on high + overview screenshots to /workspace/lumen-integration-shots/v7engine-*.png

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = path.resolve(__dirname, '../game');
const SHOTS_DIR = '/workspace/lumen-integration-shots';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir)) { res.writeHead(403); res.end('forbidden'); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'access-control-allow-origin': '*' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

let failCount = 0;
function check(cond, msg) {
  if (!cond) {
    failCount++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const srv = await startServer(GAME_DIR);
  console.log('Serving game/ at:', srv.url);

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

  const pageErrors = [];
  const consoleErrors = [];

  try {
    // =========================================================================
    // 1. Normal URL must NOT include sandbox level (LEVELS.length === 6)
    // =========================================================================
    const normPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    normPage.on('pageerror', e => pageErrors.push(`norm: ${e.message}`));
    normPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`norm: ${m.text()}`); });
    await normPage.goto(`${srv.url}?capture&autoplay&q=low`, { waitUntil: 'load', timeout: 90000 });
    await normPage.waitForFunction(() => !!(window.__game && window.__game.v7), { timeout: 60000 });
    const normInfo = await normPage.evaluate(() => ({
      len: __game.LEVELS.length,
      ids: __game.LEVELS.map(d => d.id),
      w0v7: __game.world.v7,
    }));
    check(normInfo.len === 6 && !normInfo.ids.includes('sandbox-movers'), `Normal URL hides sandbox (LEVELS.length=${normInfo.len}, ids=${normInfo.ids.join(',')})`);
    check(normInfo.w0v7 === undefined, `W0 has W.v7 === undefined`);
    await normPage.close();

    // =========================================================================
    // 2. Sandbox URL (?level=sandbox-movers&autoplay&capture&q=high)
    // =========================================================================
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    page.on('pageerror', e => pageErrors.push(`sb: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(`sb: ${m.text()}`); });

    await page.goto(`${srv.url}?level=sandbox-movers&autoplay&capture&q=high`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });

    const bootInfo = await page.evaluate(() => {
      const sbIdx = __game.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      __game.hideCard();
      __game.frame(2, true);
      const w = __game.world;
      const nearStartLamp = !!__game.K.nearLamp(__game.P.pos);
      const calls = __game.info().calls;
      return {
        sbIdx,
        curLevel: __game.level,
        levelsLen: __game.LEVELS.length,
        hasV7: !!w.v7,
        nearStartLamp,
        checkpointName: __game.checkpointName,
        startLampName: w.startLamp ? w.startLamp.name : null,
        rulesShade: w.rules.shade,
        rulesNight: w.rules.night,
        rulesDapple: w.rules.dapple,
        defRulesShade: w.def.rules.shade,
        l1RulesShade: __game.LEVELS[1].rules.shade,
        calls,
      };
    });
    check(bootInfo.sbIdx === 6 && bootInfo.curLevel === 6 && bootInfo.hasV7, `Sandbox loaded via ?level=sandbox-movers&autoplay (idx=${bootInfo.sbIdx}, cur=${bootInfo.curLevel})`);
    check(bootInfo.nearStartLamp && bootInfo.checkpointName === 'Dawn Bastion' && bootInfo.startLampName === 'Dawn Bastion', `Foto starts at startLamp (${JSON.stringify({ near: bootInfo.nearStartLamp, cp: bootInfo.checkpointName })})`);
    check(bootInfo.rulesShade === 14 * 1.5 && bootInfo.defRulesShade === 14 && bootInfo.l1RulesShade === 24, `drainMul applied to w.rules copy (shade=${bootInfo.rulesShade}, def=${bootInfo.defRulesShade}, L1=${bootInfo.l1RulesShade})`);
    check(bootInfo.calls < 150, `Sandbox draw calls on high < 150 (got ${bootInfo.calls})`);

    // =========================================================================
    // 3. Determinism & evalMotion unit checks
    // =========================================================================
    const detRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      const snap = (t) => {
        K.setSunAt(t);
        w.def.apply(w, K, t, true, w.sw);
        return w.v7.movers.map(m => ({ id: m.id, p: m.pose.p.slice(), yaw: m.pose.yaw, u: m.pose.u }));
      };
      const a = snap(12.3);
      snap(47.8);
      snap(99.1);
      snap(0.5);
      const b = snap(12.3);
      const identical = JSON.stringify(a) === JSON.stringify(b);

      const ev = __game.v7.evalMotion;
      const ctx = { day: 120, cycle: 150 };
      const pLoop0 = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'loop' }, 2.5, [], ctx);
      const pLoopWrap = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'loop' }, 12.5, [], ctx);
      const pPingMid = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'pingpong' }, 5, [], ctx);
      const pPingBack = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'pingpong' }, 7.5, [], ctx);
      const pOnceEnd = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'once' }, 15, [], ctx);
      const orb0 = ev({ type: 'orbit', center: [1, 2, 3], radius: 5, axis: 'y', period: 20, dir: 1 }, 0, [], ctx);
      const orbQ = ev({ type: 'orbit', center: [1, 2, 3], radius: 5, axis: 'y', period: 20, dir: 1 }, 5, [], ctx);
      const keysClamp = ev({ type: 'keys', period: 10, unit: 's', mode: 'clamp', keys: [{ at: 0, p: [0, 0, 0], i: 0 }, { at: 4, p: [8, 0, 0], i: 1 }] }, 9, [], ctx);
      const trigOff = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'loop', trigger: { sw: 0, on: 1, rest: 0.2 } }, 5, [0], ctx);
      const trigOn = ev({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode: 'loop', trigger: { sw: 0, on: 1, rest: 0.2 } }, 5, [1], ctx);

      return { identical, pLoop0, pLoopWrap, pPingMid, pPingBack, pOnceEnd, orb0, orbQ, keysClamp, trigOff, trigOn };
    });
    const approx = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
    check(detRes.identical, `Determinism: mover poses at t=12.3 identical before/after other times`);
    check(approx(detRes.pLoop0.p[0], 2.5) && approx(detRes.pLoopWrap.p[0], 2.5), `evalMotion path loop (${detRes.pLoop0.p[0]}, ${detRes.pLoopWrap.p[0]})`);
    check(approx(detRes.pPingMid.p[0], 10) && approx(detRes.pPingBack.p[0], 5), `evalMotion path pingpong (${detRes.pPingMid.p[0]}, ${detRes.pPingBack.p[0]})`);
    check(approx(detRes.pOnceEnd.p[0], 10) && approx(detRes.pOnceEnd.u, 1), `evalMotion path once clamps at end (${detRes.pOnceEnd.p[0]})`);
    check(approx(detRes.orb0.p[0], 6) && approx(detRes.orb0.p[2], 3) && approx(detRes.orbQ.p[0], 1) && approx(detRes.orbQ.p[2], 8), `evalMotion orbit (${JSON.stringify(detRes.orb0.p)} -> ${JSON.stringify(detRes.orbQ.p)})`);
    check(approx(detRes.keysClamp.p[0], 8) && approx(detRes.keysClamp.i, 1), `evalMotion keys clamp (${JSON.stringify(detRes.keysClamp)})`);
    check(approx(detRes.trigOff.p[0], 2) && approx(detRes.trigOn.p[0], 5), `evalMotion trigger rest vs active (off=${detRes.trigOff.p[0]}, on=${detRes.trigOn.p[0]})`);

    // =========================================================================
    // 4. Cloud casts real shade
    // =========================================================================
    const cloudRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      let minExp = 1, maxExp = 0, minT = 0, maxT = 0;
      for (let t = 22; t <= 42; t += 0.5) {
        K.setSunAt(t);
        w.def.apply(w, K, t, true, w.sw);
        const e = __game.expAt(OX + 0, 0, OZ + 10);
        if (e < minExp) { minExp = e; minT = t; }
        if (e > maxExp) { maxExp = e; maxT = t; }
      }
      return { minExp: +minExp.toFixed(3), maxExp: +maxExp.toFixed(3), minT, maxT };
    });
    check(cloudRes.maxExp > 0.7 && cloudRes.minExp < 0.35, `Cloud casts real shade at (0,0,10) (min=${cloudRes.minExp} @ t=${cloudRes.minT}s, max=${cloudRes.maxExp} @ t=${cloudRes.maxT}s)`);

    // =========================================================================
    // 5. Evil sun exposure & faster drain in evil-lit sunny spot vs good-sun-only
    // =========================================================================
    const evilRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      const t = 32; // morning: good sun from East, evil sun from West
      __game.clockT = t;
      K.setSunAt(t);
      w.def.apply(w, K, t, true, w.sw);

      const yardEvil = __game.v7.evilAt(OX - 12, 0, OZ + 35);
      const yardGood = __game.expAt(OX - 12, 0, OZ + 35);
      const coverEvil = __game.v7.evilAt(OX + 6.5, 0, OZ + 35);
      const coverGood = __game.expAt(OX + 6.5, 0, OZ + 35);

      // Simulate 2 seconds in covered good-sun-only spot (starting at meter 60)
      __game.clockT = t;
      __game.teleport(OX + 6.5, 0, OZ + 35);
      __game.P.vel.set(0, 0, 0);
      __game.meter = 60;
      __game.frame(60, false);
      const coverEndMeter = +__game.meter.toFixed(1);

      // Simulate 2 seconds in exposed evil-lit sunny yard (starting at meter 60)
      __game.clockT = t;
      __game.teleport(OX - 12, 0, OZ + 35);
      __game.P.vel.set(0, 0, 0);
      __game.meter = 60;
      __game.frame(60, false);
      const yardEndMeter = +__game.meter.toFixed(1);

      return {
        yardEvil: +yardEvil.toFixed(3),
        yardGood: +yardGood.toFixed(3),
        coverEvil: +coverEvil.toFixed(3),
        coverGood: +coverGood.toFixed(3),
        coverEndMeter,
        yardEndMeter,
      };
    });
    check(evilRes.yardEvil > 0.26 && evilRes.yardGood > 0.62 && evilRes.coverEvil < 0.05 && evilRes.coverGood > 0.62,
      `Evil sun exposure: yard(evil=${evilRes.yardEvil}, good=${evilRes.yardGood}) vs cover(evil=${evilRes.coverEvil}, good=${evilRes.coverGood})`);
    check(evilRes.yardEndMeter < 45 && evilRes.coverEndMeter > 90,
      `Meter drains in evil-lit sunny yard (${evilRes.yardEndMeter}) while charging in good-sun-only cover (${evilRes.coverEndMeter})`);

    // =========================================================================
    // 5b. Live good-sun intensity consistency (W.v7.light.goodIntensity vs legacy expAt)
    // =========================================================================
    const goodIntRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      const t = 32;
      const origInt = w.v7.light.goodIntensity;
      w.v7.light.goodIntensity = 0.4;
      __game.clockT = t;
      K.setSunAt(t);
      w.def.apply(w, K, t, true, w.sw);
      const legacyExp = __game.expAt(OX + 6.5, 0, OZ + 35);
      const v7Exp = __game.v7.expAt(OX + 6.5, 0, OZ + 35);
      __game.teleport(OX + 6.5, 0, OZ + 35);
      __game.P.vel.set(0, 0, 0);
      __game.meter = 60;
      __game.frame(45, false); // 1.5s: expSmooth settles toward 0.4 (dapple), meter should drain instead of charging
      const liveExp = +__game.exposure.toFixed(3);
      const liveStatus = __game.status;
      const endMeter = +__game.meter.toFixed(1);
      w.v7.light.goodIntensity = origInt;
      return { legacyExp: +legacyExp.toFixed(3), v7Exp: +v7Exp.toFixed(3), liveExp, liveStatus, endMeter };
    });
    check(goodIntRes.legacyExp > 0.9 && Math.abs(goodIntRes.v7Exp - 0.4) < 0.05 && Math.abs(goodIntRes.liveExp - 0.4) < 0.08 && goodIntRes.liveStatus === 'dapple' && goodIntRes.endMeter < 60,
      `Live update uses W.v7.light.goodIntensity while __game.expAt stays legacy (${JSON.stringify(goodIntRes)})`);

    // =========================================================================
    // 6. Moving wall gate closes/opens over time & collider moves in boxes
    // =========================================================================
    const wallRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      const m = w.v7.movers.find(x => x.id === 'gateWall');
      const boxIdx = w.boxes.indexOf(m.colObj);

      K.setSunAt(15); w.def.apply(w, K, 15, true, w.sw);
      const clear15 = w.v7.clear('gateWall', 0, 17, 0, 23, 0.5);
      const boxX15 = w.boxes[boxIdx].x;

      K.setSunAt(31); w.def.apply(w, K, 31, true, w.sw);
      const clear31 = w.v7.clear('gateWall', 0, 17, 0, 23, 0.5);
      const boxX31 = w.boxes[boxIdx].x;

      return { boxIdx, clear15, clear31, boxX15: +boxX15.toFixed(2), boxX31: +boxX31.toFixed(2) };
    });
    check(wallRes.boxIdx >= 0 && !wallRes.clear15 && wallRes.clear31 && Math.abs(wallRes.boxX31 - wallRes.boxX15) > 5,
      `Moving gate wall closes/opens & collider moves (${JSON.stringify(wallRes)})`);

    // =========================================================================
    // 7. Platform carry
    // =========================================================================
    const platRes = await page.evaluate(() => {
      const w = __game.world, K = __game.K;
      // Platform slides from x=11 to x=0 during u in [0.30, 0.44] -> t in [7.2, 10.56]
      const t0 = 7.6;
      __game.clockT = t0;
      K.setSunAt(t0);
      w.def.apply(w, K, t0, true, w.sw);
      const p0 = __game.v7.pose('bridgePlat');
      __game.teleport(p0.world[0], 0, p0.world[2]);
      __game.P.vel.set(0, 0, 0);
      __game.P.ground = true;
      __game.meter = 100;
      // Step 1 frame to anchor livePrev, then sim 1.5s while sliding
      __game.frame(1, false);
      const fx0 = __game.P.pos.x;
      const px0 = __game.v7.pose('bridgePlat').world[0];
      for (let i = 0; i < 45; i++) {
        __game.meter = 100;
        __game.frame(1, false);
      }
      const fx1 = __game.P.pos.x;
      const px1 = __game.v7.pose('bridgePlat').world[0];
      return {
        fx0: +fx0.toFixed(2), fx1: +fx1.toFixed(2), df: +(fx1 - fx0).toFixed(2),
        px0: +px0.toFixed(2), px1: +px1.toFixed(2), dp: +(px1 - px0).toFixed(2),
        fy: +__game.P.pos.y.toFixed(2),
      };
    });
    check(Math.abs(platRes.dp) > 3 && Math.abs(platRes.df - platRes.dp) < 0.6 && Math.abs(platRes.fy) < 0.2,
      `Platform carries Foto smoothly (${JSON.stringify(platRes)})`);

    // =========================================================================
    // 8. Sandbox solver checks
    // =========================================================================
    const sbSolver = await page.evaluate(() => {
      const idx = __game.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      const normal = __game.solve(idx, {});
      const margin25 = __game.solve(idx, { margin: 25 });
      const noWait = __game.solve(idx, { wait: false });
      const banCover = __game.solve(idx, { ban: ['cover'] });
      const slim = r => ({ ok: r.ok, tEnd: r.tEnd, minMeter: r.minMeter, expansions: r.expansions, ms: r.ms, steps: r.steps ? r.steps.map(s => `${s.type}:${s.node}@${s.t}(${s.m}%)`) : null });
      return { normal: slim(normal), margin25: slim(margin25), noWait: slim(noWait), banCover: slim(banCover) };
    });
    console.log('Sandbox solver results:', JSON.stringify(sbSolver, null, 2));
    check(sbSolver.normal.ok, `Solver sandbox {}: ok (tEnd=${sbSolver.normal.tEnd}s, minM=${sbSolver.normal.minMeter}%)`);
    check(sbSolver.margin25.ok, `Solver sandbox {margin:25}: ok (tEnd=${sbSolver.margin25.tEnd}s, minM=${sbSolver.margin25.minMeter}%)`);
    check(!sbSolver.noWait.ok, `Solver sandbox {wait:false}: fails as required (ok=${sbSolver.noWait.ok})`);
    check(!sbSolver.banCover.ok, `Solver sandbox {ban:['cover']}: fails as required (ok=${sbSolver.banCover.ok})`);

    // =========================================================================
    // 9. Screenshots of sandbox (overview with both suns, cloud, wall, platform)
    // =========================================================================
    await page.evaluate(() => {
      const idx = __game.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      __game.enter(idx);
      __game.clockT = 28;
      __game.teleport(9000, 0, 8);
      __game.yaw = Math.PI - 0.35;
      __game.pitch = 0.25;
      __game.dist = 15;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v7engine-overview.png') });

    await page.evaluate(() => {
      __game.clockT = 36;
      __game.teleport(9000, 0, 44);
      __game.yaw = Math.PI + 0.55;
      __game.pitch = 0.2;
      __game.dist = 14;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v7engine-bridge-suns.png') });

    // =========================================================================
    // 10. Legacy levels 0..5: W.v7 undefined + solver passes on 1..5
    // =========================================================================
    const legacyRes = await page.evaluate(() => {
      const out = [];
      __game.enter(0);
      const w0v7 = __game.world.v7;
      for (let i = 1; i <= 5; i++) {
        __game.enter(i);
        const hasV7 = __game.world.v7 !== undefined;
        const r1 = __game.solve(i, {});
        const r2 = __game.solve(i, { margin: 25 });
        out.push({ i, id: __game.LEVELS[i].id, hasV7, ok: r1.ok, tEnd: r1.tEnd, ok25: r2.ok, tEnd25: r2.tEnd });
      }
      return { w0v7, levels: out };
    });
    check(legacyRes.w0v7 === undefined, `Legacy W0 has W.v7 === undefined`);
    for (const r of legacyRes.levels) {
      check(!r.hasV7 && r.ok && r.ok25, `Legacy L${r.i} (${r.id}): W.v7=undefined, solve ok (tEnd=${r.tEnd}s), margin:25 ok (tEnd=${r.tEnd25}s)`);
    }

    await page.close();

    // =========================================================================
    // 11. Real-physics replay of sandbox solver plan (?capture&autoplay&q=low&level=sandbox-movers)
    // =========================================================================
    const replayPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    replayPage.on('pageerror', e => pageErrors.push(`replay: ${e.message}`));
    replayPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`replay: ${m.text()}`); });
    await replayPage.goto(`${srv.url}?capture&autoplay&q=low&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await replayPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });

    const replayRes = await replayPage.evaluate(() => {
      const G = __game, log = [];
      const plan = G.solve(G.level, { margin: 25 });
      if (!plan.ok) return { ok: false, state: G.state, deaths: G.deaths, log: ['no plan'] };
      G.enter(G.level);
      const P = G.P;
      let minM = 100, minAt = '', cur = 'start';
      const tick = () => {
        G.sim(1 / 30);
        if (G.meter < minM) { minM = G.meter; minAt = `${cur} t=${G.clockT.toFixed(2)}s f=${G.f.toFixed(3)}`; }
        if (G.state === 'dead') throw new Error(`went dark / fell (${G.deathCause}) at t=${G.clockT.toFixed(2)}s pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)}`);
      };
      try {
        for (const s of plan.steps.slice(1)) {
          if (G.state === 'levelwon') break;
          cur = `${s.type}>${s.node}`;
          if (s.type === 'act') {
            G.interact(); tick(); tick();
            log.push(`act ${s.label} @t=${G.clockT.toFixed(2)}s m=${G.meter.toFixed(0)}`);
            continue;
          }
          if (s.type === 'wait') {
            for (const k in G.keys) G.keys[k] = false;
            let n = 0;
            while (G.clockT < s.t && n++ < 20000 && G.state === 'play') tick();
            log.push(`wait@${s.node} until t=${G.clockT.toFixed(2)}s (target ${s.t}s) m=${G.meter.toFixed(0)}`);
            continue;
          }
          const [tx, ty, tz] = s.p;
          let n = 0, best = 1e9, stuck = 0;
          while (G.state === 'play') {
            const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.8 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
            G.yaw = Math.atan2(-dx, -dz);
            G.keys.KeyW = true;
            tick();
            if (d < best - 0.05) { best = d; stuck = 0; }
            else if (++stuck > 12 && d < 2.0 && s.type !== 'climb') break;
            else if (stuck > 150 && s.type !== 'climb') throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)} pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)} t=${G.clockT.toFixed(2)}s)`);
            if (++n > 1200) throw new Error(`timeout going to ${s.node}`);
          }
          log.push(`${s.type}>${s.node} @t=${G.clockT.toFixed(2)}s m=${G.meter.toFixed(0)}`);
        }
        G.keys.KeyW = false;
        for (let i = 0; i < 30 && G.state === 'play'; i++) tick();
      } catch (e) {
        log.push('FAIL ' + e.message);
      }
      for (const k in G.keys) G.keys[k] = false;
      return {
        ok: G.state === 'levelwon' && G.deaths === 0,
        state: G.state,
        clockT: +G.clockT.toFixed(2),
        f: +G.f.toFixed(3),
        minM: Math.round(minM),
        minAt,
        deaths: G.deaths,
        planEnd: plan.tEnd,
        log,
      };
    });
    console.log('Sandbox real-physics replay:', JSON.stringify({ ok: replayRes.ok, state: replayRes.state, clockT: replayRes.clockT, planEnd: replayRes.planEnd, minM: replayRes.minM, minAt: replayRes.minAt, deaths: replayRes.deaths }));
    for (const l of replayRes.log) console.log('  ', l);
    check(replayRes.ok && replayRes.state === 'levelwon' && replayRes.deaths === 0,
      `Sandbox real-physics replay wins with 0 deaths (state=${replayRes.state}, t=${replayRes.clockT}s, minM=${replayRes.minM}%, deaths=${replayRes.deaths})`);

    // =========================================================================
    // 12. Perf checks: draw calls (high, mobile) + 4x CPU throttle sim (mobile, low)
    // =========================================================================
    const lowCdp = await replayPage.context().newCDPSession(replayPage);
    await replayPage.evaluate(() => {
      __game.enter(__game.level);
      __game.frame(20, false); // warm up
    });
    await lowCdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const low4xAvg = await replayPage.evaluate(() => {
      const N = 45;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) __game.frame(1, false);
      return +((performance.now() - t0) / N).toFixed(2);
    });
    await lowCdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await replayPage.close();

    const mobilePage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    mobilePage.on('pageerror', e => pageErrors.push(`mobile: ${e.message}`));
    mobilePage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`mobile: ${m.text()}`); });
    const mobileCdp = await mobilePage.context().newCDPSession(mobilePage);
    await mobilePage.goto(`${srv.url}?capture&autoplay&q=mobile&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await mobilePage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });

    const mobileCalls = await mobilePage.evaluate(() => {
      __game.hideCard();
      __game.frame(3, true);
      return __game.info().calls;
    });
    await mobilePage.evaluate(() => {
      __game.enter(__game.level);
      __game.frame(20, false); // warm up
    });
    await mobileCdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const mobile4xAvg = await mobilePage.evaluate(() => {
      const N = 45;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) __game.frame(1, false);
      return +((performance.now() - t0) / N).toFixed(2);
    });
    await mobileCdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await mobilePage.close();

    console.log(`PERF sandbox-movers: drawCalls(high=${bootInfo.calls}, mobile=${mobileCalls}), sim4x(mobile=${mobile4xAvg}ms, low=${low4xAvg}ms)`);
    check(mobileCalls < 150, `Sandbox draw calls on mobile < 150 (got ${mobileCalls})`);
    check(mobile4xAvg < 16, `Sandbox sim at 4x CPU throttle on mobile < 16 ms avg (got ${mobile4xAvg} ms)`);
    check(low4xAvg < 16, `Sandbox sim at 4x CPU throttle on low < 16 ms avg (got ${low4xAvg} ms)`);

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length})`);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Console errors:', consoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount > 0) {
    console.error(`RESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('RESULT: PASS');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
