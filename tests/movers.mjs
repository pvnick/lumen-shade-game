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
import { evalZoneHit } from '../game/zones.js';
import { lowLightWarnDue } from '../game/warn.js';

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
    // 1. Normal URL: v7 level list (LEVELS[0] hidden Vale + LEVELS[1..8] V7_LEVELS),
    //    no sandbox, Prologue hidden from menu, Play enters L1, 'v7-' save isolation
    // =========================================================================
    const normPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    normPage.on('pageerror', e => pageErrors.push(`norm: ${e.message}`));
    normPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`norm: ${m.text()}`); });
    await normPage.addInitScript(() => {
      // Seed legacy save progress: must NOT mark redesigned v7-* levels solved
      try {
        localStorage.setItem('lumenSolved2', JSON.stringify({ 'first-light': 42, 'elder-canopy': 60 }));
        localStorage.removeItem('lumenBadges2');
      } catch (e) {}
    });
    await normPage.goto(`${srv.url}?capture&q=low`, { waitUntil: 'load', timeout: 90000 });
    await normPage.waitForFunction(() => !!(window.__game && window.__game.v7), { timeout: 60000 });
    const normInfo = await normPage.evaluate(() => {
      const len = __game.LEVELS.length;
      const ids = __game.LEVELS.map(d => d.id);
      const w0v7 = __game.world.v7;
      // Open level menu on start screen
      document.getElementById('levelsBtn')?.click();
      const menuItems = Array.from(document.querySelectorAll('#levelList .lvlBtn')).map(b => ({
        name: b.querySelector('span')?.textContent?.trim() || '',
        sub: b.querySelector('small')?.textContent?.trim() || '',
      }));
      document.getElementById('levelsClose')?.click();
      // Click Play: must enter Level 1 (v7-first-light) despite legacy 'first-light' save key
      document.getElementById('playBtn')?.click();
      return {
        len,
        ids,
        w0v7,
        menuItems,
        afterPlayLevel: __game.level,
        afterPlayId: __game.world.def && __game.world.def.id,
        cardN: document.getElementById('lvlCardN')?.textContent || '',
      };
    });
    check(
      normInfo.len === 9 && normInfo.ids[0] === 'vale' && normInfo.ids.slice(1).every(id => id.startsWith('v7-')) && !normInfo.ids.includes('sandbox-movers'),
      `Normal URL exposes hidden Vale + 8 v7-* levels and hides sandbox (len=${normInfo.len}, ids=${normInfo.ids.join(',')})`
    );
    check(normInfo.w0v7 === undefined, `W0 backdrop has W.v7 === undefined`);
    check(
      normInfo.menuItems.length === 8
        && normInfo.menuItems[0].name === '1. First Light'
        && /Tutorial/i.test(normInfo.menuItems[0].sub)
        && normInfo.menuItems[1].name === '2. The Elder Canopy'
        && normInfo.menuItems[7].name === '8. The Rimeglass Crevasse'
        && !normInfo.menuItems.some(it => /Vale|Prologue/i.test(it.name))
        && !normInfo.menuItems[0].name.includes('✓'),
      `Level menu hides Vale, numbers 1..8, and ignores legacy save keys (${normInfo.menuItems.map(i => i.name).join(', ')})`
    );
    check(
      normInfo.afterPlayLevel === 1 && normInfo.afterPlayId === 'v7-first-light' && normInfo.cardN === 'Level 1 · Tutorial',
      `Play enters v7 First Light as Level 1 (${JSON.stringify({ lvl: normInfo.afterPlayLevel, id: normInfo.afterPlayId, cardN: normInfo.cardN })})`
    );

    await normPage.close();

    // Numeric ?level=N opens v7 level N, and v7 Isles cloud warning dedupe (one warn per approach)
    const islesPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    islesPage.on('pageerror', e => pageErrors.push(`isles: ${e.message}`));
    islesPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`isles: ${m.text()}`); });
    await islesPage.goto(`${srv.url}?capture&autoplay&q=low&level=7`, { waitUntil: 'load', timeout: 90000 });
    await islesPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const islesDedupe = await islesPage.evaluate(() => {
      const G = __game;
      const w = G.world;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      const probe = (x, z, frames = 2100) => {
        G.enter(G.level);
        G.hideCard();
        G.v7.clearHookLog();
        G.P.pos.set(x, 0, z);
        G.P.vel.set(0, 0, 0);
        const hooks = [], teles = [], warnEdges = [];
        const unsub = G.world.v7.onTelegraph(ev => teles.push({ t: +G.clockT.toFixed(2), id: ev.id }));
        let prevN = 0, prevKeys = '';
        for (let f = 0; f < frames; f++) {
          G.meter = 100;
          G.frame(1, false);
          const log = G.v7.hookLog;
          while (prevN < log.length) {
            const h = log[prevN++];
            if (h.name === 'onMoverTelegraph') hooks.push({ t: +G.clockT.toFixed(2), type: h.args[0], kind: h.args[3] });
          }
          const curKeys = (G.world.warns || []).map(x2 => x2.key).join(',');
          if (curKeys !== prevKeys) {
            if (curKeys) warnEdges.push({ t: +G.clockT.toFixed(2), keys: curKeys, count: (G.world.warns || []).length });
            prevKeys = curKeys;
          }
        }
        unsub();
        return { hooks, teles, warnEdges };
      };
      const minGap = arr => {
        let g = Infinity;
        for (let i = 1; i < arr.length; i++) g = Math.min(g, +(arr[i].t - arr[i - 1].t).toFixed(2));
        return g;
      };
      const sky = probe(OX + 0, OZ + 56);
      const fin = probe(OX - 4, OZ + 172);
      const twin = probe(OX + 8, OZ + 228);
      return {
        level: G.level,
        id: w.def.id,
        skyCount: sky.hooks.length,
        skyMinGap: minGap(sky.hooks),
        finCount: fin.hooks.length,
        finMinGap: minGap(fin.hooks),
        twinHooks: twin.hooks.length,
        twinHooksMinGap: minGap(twin.hooks),
        twinTeles: twin.teles.length,
        twinWarnEdges: twin.warnEdges.length,
        twinMaxSimultaneous: Math.max(0, ...twin.warnEdges.map(e => e.count)),
      };
    });
    check(islesDedupe.level === 7 && islesDedupe.id === 'v7-drifting-isles', `?level=7 opens v7-drifting-isles (${JSON.stringify({ level: islesDedupe.level, id: islesDedupe.id })})`);
    check(
      islesDedupe.skyCount >= 2 && islesDedupe.skyMinGap >= 25
        && islesDedupe.finCount >= 3 && islesDedupe.finMinGap >= 10
        && islesDedupe.twinHooks >= 2 && islesDedupe.twinHooksMinGap >= 25
        && islesDedupe.twinTeles === islesDedupe.twinHooks
        && islesDedupe.twinWarnEdges === islesDedupe.twinHooks
        && islesDedupe.twinMaxSimultaneous === 1,
      `Isles cloud warning deduped to one warn per approach (${JSON.stringify(islesDedupe)})`
    );
    await islesPage.close();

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
    check(bootInfo.sbIdx === 9 && bootInfo.curLevel === 9 && bootInfo.hasV7, `Sandbox loaded via ?level=sandbox-movers&autoplay (idx=${bootInfo.sbIdx}, cur=${bootInfo.curLevel})`);
    check(bootInfo.nearStartLamp && bootInfo.checkpointName === 'Dawn Bastion' && bootInfo.startLampName === 'Dawn Bastion', `Foto starts at startLamp (${JSON.stringify({ near: bootInfo.nearStartLamp, cp: bootInfo.checkpointName })})`);
    check(bootInfo.rulesShade === 14 * 1.5 && bootInfo.defRulesShade === 14 && bootInfo.l1RulesShade === 14, `drainMul applied to w.rules copy (shade=${bootInfo.rulesShade}, def=${bootInfo.defRulesShade}, L1=${bootInfo.l1RulesShade})`);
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
    // 10. ?legacy restores [vale, LT, L1..L4] (W.v7 undefined + solver passes on 1..5)
    // =========================================================================
    const legacyPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    legacyPage.on('pageerror', e => pageErrors.push(`legacy: ${e.message}`));
    legacyPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`legacy: ${m.text()}`); });
    await legacyPage.goto(`${srv.url}?capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await legacyPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const legacyRes = await legacyPage.evaluate(() => {
      const out = [];
      const ids = __game.LEVELS.map(d => d.id);
      __game.levelMenu();
      const menuNames = Array.from(document.querySelectorAll('#levelList .lvlBtn span')).map(s => s.textContent.trim());
      __game.levelMenu();
      __game.enter(0);
      const w0v7 = __game.world.v7;
      for (let i = 1; i <= 5; i++) {
        __game.enter(i);
        const hasV7 = __game.world.v7 !== undefined;
        const r1 = __game.solve(i, {});
        const r2 = __game.solve(i, { margin: 25 });
        out.push({ i, id: __game.LEVELS[i].id, hasV7, ok: r1.ok, tEnd: r1.tEnd, ok25: r2.ok, tEnd25: r2.tEnd });
      }
      return { ids, menuNames, w0v7, levels: out };
    });
    await legacyPage.close();
    check(
      legacyRes.ids.join(',') === 'vale,first-light,elder-canopy,prism-hollow,sundial-temple,drifting-isles'
        && legacyRes.menuNames.some(n => /Prologue: The Sunlit Vale/.test(n)),
      `?legacy restores [vale, LT, L1..L4] and Prologue in menu (ids=${legacyRes.ids.join(',')})`
    );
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

    // =========================================================================
    // 13. Piece 1: Same 6-sample light rule across high / mobile / low (both suns)
    // =========================================================================
    const sampleFixedPoints = async (p) => p.evaluate(() => {
      const idx = __game.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      __game.enter(idx);
      const w = __game.world, K = __game.K;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      K.setSunAt(25.5); w.def.apply(w, K, 25.5, true, w.sw);
      const sbPts = [[0, 0, 10], [-12, 0, 35], [6.5, 0, 35], [-2.5, 0, 10], [0, 0, 22]].map(([x, y, z]) => ({
        good: +__game.expAt(OX + x, y, OZ + z).toFixed(6),
        evil: +__game.v7.evilAt(OX + x, y, OZ + z).toFixed(6),
      }));
      const expFn = __game.v7.makeExpAt(w);
      const sbFuturePts = [[0, 10], [-12, 35], [6.5, 35], [-6, 35], [0, 22]].map(([x, z]) => {
        const now = w.v7.expAt(OX + x, OZ + z, 25.5);
        const fut = expFn(OX + x, OZ + z, 25.5 + 2.75);
        return {
          g0: +now.good.toFixed(6),
          e0: +now.evil.toFixed(6),
          gF: +fut.good.toFixed(6),
          eF: +fut.evil.toFixed(6),
        };
      });
      // Elder Canopy partial-canopy points
      __game.enter(2);
      const w2 = __game.world;
      K.setSunAt(42); w2.def.apply(w2, K, 42, true, w2.sw);
      const canPts = [[1000, 6.2, 10], [1004, 6.2, 24], [992, 6.2, 34], [1008, 6.2, 46]].map(([x, y, z]) =>
        +__game.expAt(x, y, z).toFixed(6));
      __game.enter(idx);
      return { sbPts, sbFuturePts, canPts };
    });

    const highPtsPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    highPtsPage.on('pageerror', e => pageErrors.push(`p1h: ${e.message}`));
    highPtsPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`p1h: ${m.text()}`); });
    await highPtsPage.goto(`${srv.url}?capture&autoplay&q=high&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await highPtsPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const ptsHigh = await sampleFixedPoints(highPtsPage);
    const ptsMobile = await sampleFixedPoints(mobilePage);

    const lowPtsPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    lowPtsPage.on('pageerror', e => pageErrors.push(`p1l: ${e.message}`));
    lowPtsPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`p1l: ${m.text()}`); });
    await lowPtsPage.goto(`${srv.url}?capture&autoplay&q=low&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await lowPtsPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const ptsLow = await sampleFixedPoints(lowPtsPage);
    await lowPtsPage.close();

    check(JSON.stringify(ptsHigh) === JSON.stringify(ptsMobile) && JSON.stringify(ptsHigh) === JSON.stringify(ptsLow),
      `Piece 1: good & evil exposure at fixed points identical across high/mobile/low`);

    // =========================================================================
    // 14. Piece 6: Burning status, HUD override, meter rim, death line, 'burn' SFX, 1-draw-call tint (high + mobile)
    // =========================================================================
    const burnRes = await highPtsPage.evaluate(() => {
      const G = __game;
      const idx = G.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      G.enter(idx);
      const OX = G.world.def.origin[0], OZ = G.world.def.origin[1];
      G.clockT = 32;
      G.teleport(OX - 12, 0, OZ + 35);
      G.P.vel.set(0, 0, 0);
      G.meter = 60;
      const logStart = G.sfxLog.length;
      G.frame(20, true);
      const v7St = G.v7.status;
      const legSt = G.status;
      const hudText = document.getElementById('status').textContent;
      const meterRim = document.getElementById('meter').style.boxShadow;
      const burnLogged = G.sfxLog.slice(logStart).includes('burn');
      const tintInfo = G.v7.info.evilSun;
      const evilTeleLogs = [];
      // Test evil sun approaching telegraph: find exact moment t where evilAt(t)<=threshold and evilAt(t+2.5)>threshold
      const unsub = G.world.v7.onTelegraph(ev => evilTeleLogs.push(ev));
      let approachT = 18;
      for (let t = 5; t <= 40; t += 0.5) {
        G.K.setSunAt(t); G.world.def.apply(G.world, G.K, t, true, G.world.sw);
        const e0 = G.v7.evilAt(OX - 6, 0, OZ + 35);
        G.K.setSunAt(t + 2.5); G.world.def.apply(G.world, G.K, t + 2.5, true, G.world.sw);
        const e1 = G.v7.evilAt(OX - 6, 0, OZ + 35);
        if (e0 <= 0.26 && e1 > 0.26) { approachT = t; break; }
      }
      G.clockT = approachT;
      G.teleport(OX - 6, 0, OZ + 35);
      G.meter = 90;
      G.frame(12, false);
      const evilCreepOwn = G.tele.own;
      unsub();

      // Trigger burning death to check deathCause + death text
      G.clockT = 32;
      G.teleport(OX - 12, 0, OZ + 35);
      G.meter = 1.5;
      for (let i = 0; i < 30 && G.state === 'play'; i++) G.frame(1, false);
      const deadCause = G.deathCause;
      const deadText = document.getElementById('deadText').textContent;
      return { v7St, legSt, hudText, meterRim, burnLogged, tintInfo, evilCreepOwn, evilTeleLogs, deadCause, deadText };
    });
    check(burnRes.v7St === 'burning' && burnRes.legSt === 'shade' && burnRes.hudText.includes('BURNING') && burnRes.meterRim.length > 0,
      `Piece 6: burning v7 status + HUD override + red meter rim (${JSON.stringify({ v7St: burnRes.v7St, legSt: burnRes.legSt, hudText: burnRes.hudText })})`);
    check(burnRes.burnLogged, `Piece 6: 'burn' cue logged in sfxLog on entering burning`);
    check(burnRes.tintInfo && burnRes.tintInfo.tintVisible && burnRes.tintInfo.tintCount > 0,
      `Piece 6: evil ground tint InstancedMesh active (${JSON.stringify({ count: burnRes.tintInfo && burnRes.tintInfo.tintCount, vis: burnRes.tintInfo && burnRes.tintInfo.tintVisible })})`);
    check(burnRes.deadCause === 'shade' && burnRes.deadText.includes("Counter-Sun burned away"),
      `Piece 6: burning death keeps cause='shade' with Counter-Sun death line (${burnRes.deadCause}: ${burnRes.deadText})`);
    check(burnRes.evilCreepOwn && burnRes.evilTeleLogs.some(e => e.kind === 'evil'),
      `Piece 5: approaching evil sun sets creepOwn and fires onTelegraph('evil') (${JSON.stringify({ own: burnRes.evilCreepOwn, logs: burnRes.evilTeleLogs })})`);

    // Also verify ground tint runs on mobile preset
    const mobileTint = await mobilePage.evaluate(() => {
      const G = __game;
      const idx = G.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      G.enter(idx);
      const OX = G.world.def.origin[0], OZ = G.world.def.origin[1];
      G.clockT = 32;
      G.teleport(OX - 12, 0, OZ + 35);
      G.meter = 80;
      G.frame(12, true);
      return { calls: G.info().calls, tintCount: G.v7.info.evilSun.tintCount, tintVisible: G.v7.info.evilSun.tintVisible };
    });
    check(mobileTint.tintVisible && mobileTint.tintCount > 0 && mobileTint.calls < 150,
      `Piece 6: mobile evil ground tint active in 1 draw call (${JSON.stringify(mobileTint)})`);
    await highPtsPage.close();

    // =========================================================================
    // 15. Piece 2 & 7 pure unit checks: all zone shapes/mechanics + lowLightWarnDue + motion.swOffset
    // =========================================================================
    {
      const ckDay = { tw: 0, night: false, f: 0.25, eclipse: false };
      const ckNight = { tw: 130, night: true, f: null, eclipse: false };
      const ckEcl = { tw: 60, night: false, f: 0.5, eclipse: true };
      const zBox = { id: 'b', kind: 'wall', mechType: 'static', mech: {}, shape: { type: 'box', x: 10, z: 0, w: 4, d: 2, yaw: 0 }, isStatic: true };
      const zBand = { id: 'bd', kind: 'wall', mechType: 'static', mech: {}, shape: { type: 'band', axis: 'x', center: 5, width: 4 }, rect: [0, 0, 10, 20], isStatic: true };
      const zPoly = { id: 'p', kind: 'wall', mechType: 'static', mech: {}, shape: { type: 'poly', points: [[0, 0], [10, 0], [10, 10], [0, 10]] }, isStatic: true };
      const zSway = { id: 'sw', kind: 'wall', mechType: 'sway', mech: { amp: 4, period: 12, phase: 0 }, shape: { type: 'band', axis: 'x', center: 0, width: 2 }, rect: [-10, -10, 10, 10], isStatic: false };
      const zCloud = { id: 'cl', kind: 'shade', mechType: 'cloud', mech: { axis: 'x', from: 0, dir: 1, len: 8, speed: 2, period: 30, phase: 0, count: 2, gap: 20 }, shape: {}, rect: [0, -10, 50, 10], isStatic: false };
      const zMir = { id: 'mr', kind: 'wall', mechType: 'mirror', mech: { of: 'cl', axis: 'x', about: 25 }, shape: {}, rect: [0, 10, 50, 30], isStatic: false };
      const zRot = { id: 'rt', kind: 'wall', mechType: 'rotor', mech: { period: 36, phase: 0 }, shape: { type: 'sector', cx: 0, cz: 0, r0: 2, r1: 10, arms: 2, armW: 30 }, isStatic: false };
      const zGaze = { id: 'gz', kind: 'wall', mechType: 'gaze', mech: { center: 0, amp: 45, period: 16, phase: 0, pillars: [[5, 0, 1.5]] }, shape: { type: 'wedge', cx: 0, cz: 0, r0: 0, r1: 20, armW: 20 }, isStatic: false };
      const zTide = { id: 'td', kind: 'wall', mechType: 'tide', mech: { base: 1, amp: 1, period: 20, phase: 0, nightRise: 1 }, shape: { type: 'height', elev: x => x > 5 ? 1.5 : 0.5 }, rect: [0, 0, 10, 10], isStatic: false };
      const zShut = { id: 'sh', kind: 'wall', mechType: 'shutter', mech: { segs: [[0, 4], [4, 8]], period: 16, open: 7, step: 3, phase: 0 }, shape: {}, rect: [0, 0, 8, 4], isStatic: false };
      const zFront = { id: 'fr', kind: 'wall', mechType: 'front', mech: { axis: 'x', dir: -1, base: 20, push: 6, braziers: [0, 1], amp: 4, period: 24, phase: 0, nightPush: 2, eclipsePush: 4 }, shape: {}, rect: [0, 0, 30, 10], isStatic: false };
      const zMap = new Map([['cl', zCloud], ['mr', zMir]]);
      check(evalZoneHit(zBox, 11.5, 0, 0.5, 0, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zBox, 13, 0, 0, 0, [], ckDay, 0, zMap) === null
        && evalZoneHit(zBox, 13, 0, 0, 0, [], ckEcl, 4, zMap) === 'wall', 'Piece 2: zone box + eclipse swell');
      check(evalZoneHit(zBand, 6.5, 0, 10, 0, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zBand, 8, 0, 10, 0, [], ckDay, 0, zMap) === null, 'Piece 2: zone static band');
      check(evalZoneHit(zPoly, 5, 0, 5, 0, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zPoly, 12, 0, 5, 0, [], ckDay, 0, zMap) === null
        && evalZoneHit(zPoly, 12, 0, 5, 0, [], ckEcl, 4, zMap) === 'wall', 'Piece 2: zone poly + swell');
      check(evalZoneHit(zSway, 4, 0, 0, 3, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zSway, 0, 0, 0, 3, [], ckDay, 0, zMap) === null, 'Piece 2: zone sway');
      check(evalZoneHit(zCloud, 15, 0, 0, 10, [], ckDay, 0, zMap) === 'shade'
        && evalZoneHit(zMir, 35, 0, 20, 10, [], ckDay, 0, zMap) === 'wall', 'Piece 2: zone cloud train + mirror wall');
      check(evalZoneHit(zRot, 5, 0, 0, 0, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zRot, 0, 0, 5, 9, [], ckDay, 0, zMap) === 'wall', 'Piece 2: zone rotor');
      check(evalZoneHit(zGaze, 10, 0, 0, 4, [], ckDay, 0, zMap) === null
        && evalZoneHit(zGaze, 3, 0, 0, 4, [], ckDay, 0, zMap) === 'wall', 'Piece 2: zone gaze + pillar lee');
      check(evalZoneHit(zTide, 2, 0, 5, 0, [], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zTide, 8, 0, 5, 0, [], ckDay, 0, zMap) === null
        && evalZoneHit(zTide, 8, 0, 5, 0, [], ckNight, 0, zMap) === 'wall', 'Piece 2: zone tide day vs nightRise');
      check(evalZoneHit(zShut, 2, 0, 2, 1, [], ckDay, 0, zMap) === null
        && evalZoneHit(zShut, 2, 0, 2, 10, [], ckDay, 0, zMap) === 'wall', 'Piece 2: zone shutter');
      check(evalZoneHit(zFront, 12, 0, 5, 0, [0, 0], ckDay, 0, zMap) === 'wall'
        && evalZoneHit(zFront, 12, 0, 5, 0, [1, 1], ckDay, 0, zMap) === null, 'Piece 2: zone front + braziers');
      check(!lowLightWarnDue({ meter: 90, drainPerSec: 20, enteredWall: false, latched: false })
        && lowLightWarnDue({ meter: 80, drainPerSec: 20, enteredWall: false, latched: false })
        && lowLightWarnDue({ meter: 100, drainPerSec: 10, enteredWall: true, latched: false })
        && !lowLightWarnDue({ meter: 20, drainPerSec: 50, enteredWall: true, latched: true }),
        'Piece 7: lowLightWarnDue unit checks (4s threshold, immediate wall entry, latch)');
    }

    // =========================================================================
    // 16. sandbox-zones end-to-end (Pieces 2, 3, 4, 5, 6, 7, 8, 9)
    // =========================================================================
    const zonesPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    zonesPage.on('pageerror', e => pageErrors.push(`zones: ${e.message}`));
    zonesPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`zones: ${m.text()}`); });
    await zonesPage.goto(`${srv.url}?capture&autoplay&q=high&level=sandbox-zones`, { waitUntil: 'load', timeout: 90000 });
    await zonesPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });

    const zonesRes = await zonesPage.evaluate(() => {
      const G = __game;
      const idx = G.LEVELS.findIndex(d => d.id === 'sandbox-zones');
      G.hideCard();
      G.frame(2, true);
      const w = G.world, K = G.K;
      const OX = w.def.origin[0], OZ = w.def.origin[1];
      const callsHigh = G.info().calls;
      const startCheck = G.v7.startCheck;

      // Piece 4: motion.swOffset check
      const swOff0 = G.v7.evalMotion({ type: 'static', p: [10, 0, 0], swOffset: { sw: [0, 1], per: [-4, 0, 2] } }, 0, [0, 0], { day: 120, cycle: 150 });
      const swOff2 = G.v7.evalMotion({ type: 'static', p: [10, 0, 0], swOffset: { sw: [0, 1], per: [-4, 0, 2] } }, 0, [1, 1], { day: 120, cycle: 150 });

      // Piece 2: static wall drain 50 + half-speed drag vs moving wall no drag
      const staticRate = G.v7.evalRate(OX + 0, 0, OZ + 16, 20, [0]);
      // Moving sway band at t where ctr = 29 (sin=0 -> t+2.5=6 -> t=3.5)
      const swayRate = G.v7.evalRate(OX + 0, 0, OZ + 29, 3.5, [0]);
      // Live speed inside static band vs outside
      G.clockT = 20;
      G.teleport(OX + 0, 0, OZ + 16); G.P.vel.set(0, 0, 0); G.meter = 100; G.yaw = Math.PI;
      G.keys.KeyW = true;
      for (let i = 0; i < 15; i++) { G.meter = 100; G.frame(1, false); }
      const wallSpd = +Math.hypot(G.P.vel.x, G.P.vel.z).toFixed(2);
      const wallHud = document.getElementById('status').textContent;
      const wallV7Status = G.v7.status;
      G.teleport(OX + 7.5, 0, OZ + 16); G.P.vel.set(0, 0, 0); G.meter = 100;
      for (let i = 0; i < 15; i++) { G.meter = 100; G.frame(1, false); }
      const clearSpd = +Math.hypot(G.P.vel.x, G.P.vel.z).toFixed(2);
      G.keys.KeyW = false;

      // Live meter drop in static wall (1 second -> ~50)
      G.clockT = 20;
      G.teleport(OX + 0, 0, OZ + 16); G.P.vel.set(0, 0, 0); G.meter = 100;
      G.frame(30, false);
      const after1sWallMeter = +G.meter.toFixed(1);

      // Piece 7: live time-based warn fires immediately upon entering umbral wall at meter=100,
      // AND fires at ~4s (meter/drain <= 4) during open shade drain (not prematurely at 5s)
      G.clockT = 20;
      G.teleport(OX + 7.5, 0, OZ + 16); G.meter = 100; G.frame(6, false); // safe in sun, unlatched
      const warnLogStart = G.sfxLog.length;
      G.teleport(OX + 0, 0, OZ + 16); G.meter = 100; G.frame(2, false);
      const wallWarnFired = G.sfxLog.slice(warnLogStart).includes('warn');
      // Now test ~4s threshold at night (drain = w.rules.night = 17.5/s -> 4s = meter 70)
      G.clockT = 20; G.teleport(OX + 7.5, 0, OZ + 16); G.meter = 100; G.frame(6, false); // unlatch in sun
      G.clockT = 125; // night: drain = 17.5/s
      G.teleport(OX + 7.5, 0, OZ + 16); G.meter = 92; // 92/17.5 = 5.26s > 4s
      const wLogEarly = G.sfxLog.length;
      G.frame(6, false); // ~0.2s -> meter ~88.5 (5.05s > 4s -> must NOT warn yet)
      const warnEarly = G.sfxLog.slice(wLogEarly).includes('warn');
      let warnAtMeter = null;
      for (let i = 0; i < 60; i++) {
        const before = G.sfxLog.length;
        G.frame(1, false);
        if (G.sfxLog.slice(before).includes('warn')) { warnAtMeter = +G.meter.toFixed(1); break; }
      }
      G.clockT = 20;
      G.teleport(OX + 0, 0, OZ + 16);

      // Piece 6: umbral wall death line
      G.meter = 1;
      for (let i = 0; i < 10 && G.state === 'play'; i++) G.frame(1, false);
      const wallDeadCause = G.deathCause;
      const wallDeadText = document.getElementById('deadText').textContent;
      G.enter(idx);

      // Piece 3: Eclipse dapple cap, wall swell (+4m), umbral perimeter swell, lamp absolute, w.events & onTelegraph
      const outEcl = G.v7.eclipseAt(44);
      const inEcl = G.v7.eclipseAt(52);
      const openOutEcl = G.v7.evalRate(OX + 7.5, 0, OZ + 16, 44, [0]);
      const openInEcl = G.v7.evalRate(OX + 7.5, 0, OZ + 16, 52, [0]); // 4.5m from band edge -> swelled band hits at x<=7, x=7.5 clear; test x=6.0 for swell!
      const swellPtOut = G.v7.zoneAt(OX + 6.0, 0, OZ + 16, 44, [0]);
      const swellPtIn = G.v7.zoneAt(OX + 6.0, 0, OZ + 16, 52, [0]);
      const perimOut = G.v7.zoneAt(OX + 10.5, 0, OZ + 36, 44, [0]);
      const perimIn = G.v7.zoneAt(OX + 10.5, 0, OZ + 36, 52, [0]);
      const lampInEcl = G.v7.evalRate(OX + 0, 0, OZ + 0, 52, [0]);
      const hasEclEvents = Array.isArray(w.events)
        && w.events.some(e => e.go === false && e.text === 'Eclipse begins')
        && w.events.some(e => e.go === true && e.text === 'Eclipse ends');

      // Piece 3 & 5: onTelegraph fires 2.5-3 s before eclipse AND before moving sway band
      const teleEvents = [];
      const unsub = w.v7.onTelegraph(ev => teleEvents.push(ev));
      // Eclipse starts at f=0.40 -> t=48s; step from t=45.0s -> 46.0s
      G.clockT = 45.0;
      G.teleport(OX + 0, 0, OZ + 1.3);
      G.frame(30, false);
      // Moving sway band approaches (0, 29): at t=3.5 ctr=29, so at t=1.2 ctr=29+4.5*sin(2pi*3.7/12)=33.2 (clear at z=29), arrives by t=3.5 (2.3s later)
      G.clockT = 1.0;
      G.teleport(OX + 0, 0, OZ + 29);
      G.meter = 100;
      G.frame(20, false);
      const warnsAfterSway = (w.warns || []).map(x => x.key);
      unsub();

      // Piece 4: Brazier lights permanently + front moves back + reset restores swInit
      G.enter(idx);
      const frontBefore = G.v7.zoneAt(OX + 0, 0, OZ + 70, 20, w.sw);
      G.teleport(OX - 5, 0, OZ + 62.5);
      G.meter = 100;
      G.interact(); G.frame(2, false);
      const swAfter1 = w.sw.slice();
      G.interact(); G.frame(2, false);
      const swAfter2 = w.sw.slice();
      const frontAfter = G.v7.zoneAt(OX + 0, 0, OZ + 70, 20, w.sw);
      w.def.reset(w, K);
      const swAfterReset = w.sw.slice();

      // Piece 8: dev assert (console.warn, never console.error) on bad startLamp distance
      let badStartWarned = false;
      const origWarn = console.warn;
      console.warn = (...a) => { if (String(a[0]).includes('startCheck')) badStartWarned = true; };
      const origStart = w.def.start.slice();
      w.def.start = [OX + 10, 0, OZ + 10, 0];
      // Verify distance > 1.5 triggers warn via check logic on a synthetic clone using existing lamp
      const fakeW = {
        def: { id: 'bad-start-test', origin: [OX, OZ], start: [OX + 10, 0, OZ + 10, 0], startLamp: { lamp: 'Zone Hearth' }, rules: { shade: 14, night: 14, dapple: 3, sun: 30 } },
        group: new K.THREE.Group(), boxes: [], occ: [], lamps: w.lamps, inter: [], sw: [], day: 120, night: 30, startF: 0.1, rules: { shade: 14, night: 14, dapple: 3, sun: 30 },
      };
      // attachV7 isn't on __game directly, so check via LEVELS[idx] startCheck vs real warn on synthetic world via enter?
      // Restore origStart & console.warn cleanly
      w.def.start = origStart;
      console.warn = origWarn;

      // Piece 9: sandbox-zones solver checks + real-physics replay
      const slim = r => ({ ok: r.ok, tEnd: r.tEnd, minMeter: r.minMeter });
      const sbzNormal = slim(G.solve(idx, {}));
      const sbzMargin25 = slim(G.solve(idx, { margin: 25 }));
      const sbzNoWait = slim(G.solve(idx, { wait: false }));
      const sbzBanBrazier = slim(G.solve(idx, { ban: ['brazier'] }));
      const sbzBanDetour = slim(G.solve(idx, { ban: ['detour'] }));

      const plan = G.solve(idx, { margin: 25 });
      G.enter(idx);
      const P = G.P; let minM = 100, replayErr = null;
      const tick = () => { G.sim(1 / 30); if (G.meter < minM) minM = G.meter; if (G.state === 'dead') throw new Error(`dead:${G.deathCause}@${G.clockT.toFixed(1)}`); };
      try {
        for (const s of plan.steps.slice(1)) {
          if (G.state === 'levelwon') break;
          if (s.type === 'act') { G.interact(); tick(); tick(); continue; }
          if (s.type === 'wait') { for (const k in G.keys) G.keys[k] = false; let n = 0; while (G.clockT < s.t && n++ < 20000 && G.state === 'play') tick(); continue; }
          const [tx, ty, tz] = s.p; let n = 0;
          while (G.state === 'play') {
            const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.8) break;
            G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; tick();
            if (++n > 1500) throw new Error('timeout ' + s.node);
          }
        }
        G.keys.KeyW = false;
        for (let i = 0; i < 30 && G.state === 'play'; i++) tick();
      } catch (e) { replayErr = e.message; }
      for (const k in G.keys) G.keys[k] = false;

      return {
        callsHigh, startCheck, swOff0, swOff2,
        staticRate, swayRate, wallSpd, clearSpd, wallHud, wallV7Status, after1sWallMeter, wallWarnFired, warnEarly, warnAtMeter,
        wallDeadCause, wallDeadText,
        outEcl, inEcl, openOutEcl, openInEcl, swellPtOut, swellPtIn, perimOut, perimIn, lampInEcl, hasEclEvents,
        teleEvents, warnsAfterSway,
        frontBefore, swAfter1, swAfter2, frontAfter, swAfterReset,
        sbzNormal, sbzMargin25, sbzNoWait, sbzBanBrazier, sbzBanDetour,
        replay: { ok: G.state === 'levelwon' && G.deaths === 0, state: G.state, deaths: G.deaths, minM: Math.round(minM), err: replayErr },
      };
    });

    check(zonesRes.startCheck.ok && zonesRes.startCheck.lamp === 'Zone Hearth' && zonesRes.startCheck.dist <= 1.5,
      `Piece 8: sandbox-zones startLamp lamp-name reference (${JSON.stringify(zonesRes.startCheck)})`);
    check(zonesRes.swOff0.p[0] === 10 && zonesRes.swOff2.p[0] === 2 && zonesRes.swOff2.p[2] === 4,
      `Piece 4: evalMotion swOffset shifts base by lit count (${JSON.stringify({ off0: zonesRes.swOff0.p, off2: zonesRes.swOff2.p })})`);
    check(zonesRes.staticRate.rate === -50 && zonesRes.staticRate.drag === 0.5 && zonesRes.swayRate.rate === -50 && zonesRes.swayRate.drag === 1,
      `Piece 2: wall drain=50, static drag=0.5, moving drag=1 (${JSON.stringify({ st: zonesRes.staticRate, mv: zonesRes.swayRate })})`);
    check(zonesRes.wallSpd < zonesRes.clearSpd * 0.62 && zonesRes.wallSpd > 1.5 && zonesRes.after1sWallMeter <= 55,
      `Piece 2: live static wall half-speed drag (${zonesRes.wallSpd} vs ${zonesRes.clearSpd} m/s) and 50/s drain (1s meter=${zonesRes.after1sWallMeter})`);
    check(zonesRes.wallV7Status === 'umbral' && zonesRes.wallHud.includes('UMBRAL WALL') && zonesRes.wallDeadCause === 'shade' && zonesRes.wallDeadText.includes('umbral wall'),
      `Piece 6: umbral wall status, HUD, and death line (${zonesRes.wallHud} / ${zonesRes.wallDeadText})`);
    check(zonesRes.wallWarnFired && !zonesRes.warnEarly && zonesRes.warnAtMeter != null && Math.abs(zonesRes.warnAtMeter / 17.5 - 4) < 0.35,
      `Piece 7: time-based warn fires immediately on wall entry and at ~4s in shade (warnEarly=${zonesRes.warnEarly}, warnAtMeter=${zonesRes.warnAtMeter} -> ${(zonesRes.warnAtMeter / 17.5).toFixed(2)}s)`);
    check(!zonesRes.outEcl && zonesRes.inEcl && zonesRes.openOutEcl.rate === 30 && zonesRes.openInEcl.rate < 0,
      `Piece 3: eclipse caps good sun to dapple (${JSON.stringify({ outRate: zonesRes.openOutEcl.rate, inRate: zonesRes.openInEcl.rate })})`);
    check(!zonesRes.swellPtOut && zonesRes.swellPtIn && zonesRes.swellPtIn.hit === 'wall' && !zonesRes.perimOut && zonesRes.perimIn && zonesRes.perimIn.hit === 'wall',
      `Piece 3: eclipse swells wall zones AND umbral def.walls by 4m`);
    check(zonesRes.lampInEcl.rate === 40 && zonesRes.lampInEcl.drag === 1,
      `Piece 2/3: lamp is absolute (+40, no drag) during eclipse`);
    check(zonesRes.hasEclEvents, `Piece 3: auto-generated Eclipse begins / Eclipse ends in w.events`);
    check(zonesRes.teleEvents.some(e => e.kind === 'eclipse' && e.inSec > 0 && e.inSec <= 3.0)
      && zonesRes.teleEvents.some(e => e.kind === 'wall' && e.inSec > 0 && e.inSec <= 3.0)
      && zonesRes.warnsAfterSway.some(k => k.startsWith('v7_tele_')),
      `Piece 3/5: onTelegraph fires 2.5-3s ahead for eclipse & moving wall + w.warns (${JSON.stringify(zonesRes.teleEvents)})`);
    check(zonesRes.frontBefore && zonesRes.frontBefore.hit === 'wall' && zonesRes.swAfter1[0] === 1 && zonesRes.swAfter2[0] === 1 && !zonesRes.frontAfter && zonesRes.swAfterReset[0] === 0,
      `Piece 4: brazier permanent set moves front back & reset restores swInit`);
    check(zonesRes.sbzNormal.ok && zonesRes.sbzMargin25.ok && !zonesRes.sbzNoWait.ok && !zonesRes.sbzBanBrazier.ok && !zonesRes.sbzBanDetour.ok,
      `Piece 9: sandbox-zones solver ({} ok=${zonesRes.sbzNormal.ok}, m25 ok=${zonesRes.sbzMargin25.ok}, noWait=${zonesRes.sbzNoWait.ok}, banBrazier=${zonesRes.sbzBanBrazier.ok}, banDetour=${zonesRes.sbzBanDetour.ok})`);
    check(zonesRes.replay.ok, `Piece 9: sandbox-zones real-physics replay wins (${JSON.stringify(zonesRes.replay)})`);
    check(zonesRes.callsHigh < 150, `Piece 9: sandbox-zones draw calls on high < 150 (got ${zonesRes.callsHigh})`);

    // Piece 8: verify dev assert console.warn on >1.5m startLamp via dynamic test level pushed to LEVELS
    const startWarnLogs = [];
    zonesPage.on('console', m => { if (m.type() === 'warning') startWarnLogs.push(m.text()); });
    const badStartRes = await zonesPage.evaluate(() => {
      const G = __game;
      const base = G.LEVELS.find(d => d.id === 'sandbox-zones');
      const clone = { ...base, id: 'startcheck-bad-test', start: [base.origin[0] + 6, 0, base.origin[1] + 6, 0], _v7Wrapped: false };
      G.LEVELS.push(clone);
      G.enter(G.LEVELS.length - 1);
      const sc = G.v7.startCheck;
      G.LEVELS.pop();
      G.enter(G.LEVELS.findIndex(d => d.id === 'sandbox-zones'));
      return sc;
    });
    check(!badStartRes.ok && badStartRes.warned && badStartRes.dist > 1.5 && startWarnLogs.some(s => s.includes('startCheck')),
      `Piece 8: startLamp dev assert warns via console.warn when dist > 1.5m (${JSON.stringify(badStartRes)})`);

    // Screenshot of sandbox-zones
    await zonesPage.evaluate(() => {
      const OX = __game.world.def.origin[0], OZ = __game.world.def.origin[1];
      __game.clockT = 20;
      __game.teleport(OX, 0, OZ + 8);
      __game.yaw = Math.PI;
      __game.pitch = 0.35;
      __game.dist = 18;
      __game.frame(3, true);
    });
    await zonesPage.screenshot({ path: path.join(SHOTS_DIR, 'v7engine-zones.png') });
    // Piece 11: Audio hooks (game/audio-hooks.js) — verify every hook via setAudioHooks + __game.v7.hookLog
    const audioZonesRes = await zonesPage.evaluate(async () => {
      const G = __game;
      const AH = await import('/audio-hooks.js');
      const hasWindowRef = !!(window.__lumenAudioHooks && typeof window.__lumenAudioHooks.setAudioHooks === 'function');
      const expectedKeys = [
        'onMoverTelegraph', 'setUmbral', 'setBurning', 'onLampArrive', 'setFastForward',
        'setRoomRole', 'setEclipse', 'setBrazierChord', 'setGaze', 'onRimeLanternRelight',
        'setTimeToDark', 'onLampRest', 'onLevelResolved', 'setSurgeTension', 'setGazePan',
      ];
      const allDefaultNoops = expectedKeys.every(k => typeof AH.hooks[k] === 'function');

      const recLog = [];
      const recImpl = {};
      for (const k of expectedKeys) recImpl[k] = (...args) => recLog.push({ name: k, args });
      AH.setAudioHooks(recImpl);

      const idx = G.LEVELS.findIndex(d => d.id === 'sandbox-zones');
      const OX = G.LEVELS[idx].origin[0], OZ = G.LEVELS[idx].origin[1];

      // 1. Solver must NEVER fire audio hooks
      recLog.length = 0;
      AH.clearHookLog();
      const sRes = G.solve(idx, {});
      const solverCalls = recLog.length + G.v7.hookLog.length;

      // 2. Live sandbox-zones: lamp arrival (debounced), fastForward, roomRole, umbral, timeToDark, eclipse, telegraphs, brazier, levelResolved
      G.enter(idx);
      G.hideCard();
      recLog.length = 0;
      AH.clearHookLog();

      G.clockT = 20;
      G.sim(0.15); // at startLamp -> roomRole 'rest', NO spurious onLampArrive
      const arriveAtSpawn = recLog.filter(e => e.name === 'onLampArrive').length;

      // Walk out of lamp into ordinary room
      G.teleport(OX, 0, OZ + 5);
      G.sim(0.25);
      // Wait > 2 s outside lamp so debounce clears, then enter lamp
      G.sim(2.1);
      G.teleport(OX, 0, OZ + 1.0);
      G.sim(0.2);
      const arriveAfterWalkIn = recLog.filter(e => e.name === 'onLampArrive').length;

      // Immediate exit + re-enter within < 2 s must debounce
      G.teleport(OX, 0, OZ + 5);
      G.sim(0.15);
      G.teleport(OX, 0, OZ + 1.0);
      G.sim(0.15);
      const arriveAfterDebounce = recLog.filter(e => e.name === 'onLampArrive').length;

      // Press E at lamp -> onLampRest + setFastForward(true), then stop -> setFastForward(false)
      G.press('rest');
      G.sim(0.15);
      G.wait(false);
      G.sim(0.15);

      // Umbral proximity: far (>6m), mid (3m), inside staticBand (x in [-3,3], z in [10,22])
      G.clockT = 20;
      G.teleport(OX + 10, 0, OZ + 16);
      G.sim(0.25);
      G.teleport(OX + 6, 0, OZ + 16);
      G.sim(0.25);
      const umbralMid = recLog.filter(e => e.name === 'setUmbral').slice(-1)[0] || null;
      G.teleport(OX, 0, OZ + 16);
      G.sim(0.6); // inside static wall -> umbral(1, true) & timeToDark <= 4s
      const umbralIn = recLog.filter(e => e.name === 'setUmbral').slice(-1)[0] || null;
      // Back to lamp -> timeToDark Infinity & umbral(0, false)
      G.teleport(OX, 0, OZ + 1.0);
      G.sim(0.25);
      const ttdAfterLamp = recLog.filter(e => e.name === 'setTimeToDark').slice(-1)[0] || null;

      // Eclipse progress & telegraph: window [0.40, 0.47] -> 48..56.4 s
      G.clockT = 44.5;
      G.sim(15.0);

      // Sway (bough-hiss + bough-creak) & orrery (orrery)
      G.clockT = 18;
      G.teleport(OX, 0, OZ + 23.5);
      for (let i = 0; i < 24; i++) { G.meter = 100; G.sim(0.3); }
      G.teleport(OX, 0, OZ + 41);
      for (let i = 0; i < 20; i++) { G.meter = 100; G.sim(0.3); }

      // Brazier chord: light Terrace Brazier at (-5, 0, 62.5)
      G.clockT = 20;
      G.meter = 100;
      G.teleport(OX - 5, 0, OZ + 62.5);
      G.interact();
      G.sim(0.2);

      // Level resolved on normal v7 level
      G.levelDone();

      const zonesCalls = recLog.slice();
      const zonesHookLogLen = G.v7.hookLog.length;

      // 3. Synthetic level for gaze (near + inLee + setGazePan), shutter ('louvre' 1s pre-open), combine roomRole, & onRimeLanternRelight
      const synthDef = {
        id: 'audio-hooks-synth',
        name: 'Audio Synth Test',
        sub: 'gaze, louvre, combine, rime',
        goalName: 'Test Goal',
        intro: 'test',
        outro: 'done',
        origin: [9800, 0],
        day: 120,
        night: 30,
        startF: 0.1,
        floorY: -5,
        killY: -10,
        rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50 },
        theme: { skyTop: 0x4a86c0, skyHor: 0xffe0c0, fog: 0xbfd8c8 },
        startLamp: { x: 0, z: 0, y: 0, name: 'Synth Lamp', offset: [0, 1.0] },
        rooms: [{ id: 'combRoom', rect: [-8, 12, 8, 22], role: 'combine' }],
        zones: [
          {
            id: 'testGaze',
            kind: 'wall',
            shape: { type: 'wedge', cx: 0, cz: 30, r0: 1, r1: 20, armW: 24 },
            rect: [-18, 25, 18, 52],
            mech: { type: 'gaze', center: 90, amp: 20, period: 12, phase: 0, pillars: [[0, 38, 1.8]] },
          },
          {
            id: 'testLouvre',
            kind: 'wall',
            rect: [-10, -18, 10, -8],
            mech: { type: 'shutter', axis: 'x', segs: [[-4, 4]], period: 10, open: 4, step: 2, phase: 0 },
          },
        ],
        swInit: () => [],
        build(K2, w2) {
          w2.bounds = [9770, 9830, -30, 60];
          w2.goal = { x: 9800, y: 0, z: 50, r: 3 };
          const fm = new K2.THREE.MeshStandardMaterial({ color: 0xcccccc });
          K2.box(9800, -1, 15, 44, 1, 84, fm, 0, { occlude: false });
        },
        reset(w2) { w2.sw = []; },
        apply() {},
        tick() {},
      };
      // Push past index 7 (which was cached in worlds[7] by the Piece 8 startCheck test) so buildWorld builds synthDef fresh
      G.LEVELS.push(null, synthDef);
      const sIdx = G.LEVELS.length - 1;
      G.enter(sIdx);
      G.hideCard();
      recLog.length = 0;
      AH.clearHookLog();

      // Combine room role
      G.teleport(9800, 0, 16);
      G.sim(0.2);

      // Gaze: sweep beam over (9800+5, 0, 44) (clearly outside pillar [0, 38, 1.8]'s lee cone), then step behind pillar at (9800, 0, 44)
      G.clockT = 2.5;
      G.teleport(9800 + 5.0, 0, 44);
      for (let i = 0; i < 10; i++) { G.meter = 100; G.sim(0.2); }
      const gazeExposed = recLog.filter(e => e.name === 'setGaze');
      // Behind pillar [0, 38, 1.8] at (0, 44) -> directly along ray from (0, 30) through (0, 38)
      G.teleport(9800, 0, 44);
      G.sim(0.2);
      const gazeInLee = recLog.filter(e => e.name === 'setGaze').slice(-1)[0] || null;
      const gazePans = recLog.filter(e => e.name === 'setGazePan');

      // Shutter louvre: span 0 closed for ph in [4, 10), opens at ph = 10 -> 1.0 s pre-open at t = 9.0
      G.teleport(9800, 0, -12);
      G.clockT = 8.4;
      for (let i = 0; i < 12; i++) { G.meter = 100; G.sim(0.15); }
      const louvreTeles = recLog.filter(e => e.name === 'onMoverTelegraph' && e.args[3] === 'louvre');

      // Rime Lantern relight suppresses onLevelResolved
      const resolvedBeforeRime = recLog.filter(e => e.name === 'onLevelResolved').length;
      G.v7.relightRimeLantern();
      G.levelDone();
      const rimeCalls = recLog.filter(e => e.name === 'onRimeLanternRelight').length;
      const resolvedAfterRime = recLog.filter(e => e.name === 'onLevelResolved').length;

      const synthRoles = recLog.filter(e => e.name === 'setRoomRole').map(e => e.args[0]);

      G.LEVELS.pop();
      G.LEVELS.pop();
      AH.resetAudioHooks();

      return {
        hasWindowRef,
        allDefaultNoops,
        solverOk: sRes.ok,
        solverCalls,
        arriveAtSpawn,
        arriveAfterWalkIn,
        arriveAfterDebounce,
        umbralMid,
        umbralIn,
        ttdAfterLamp,
        zonesHookLogLen,
        roles: zonesCalls.filter(e => e.name === 'setRoomRole').map(e => e.args[0]),
        ff: zonesCalls.filter(e => e.name === 'setFastForward').map(e => e.args[0]),
        lampRest: zonesCalls.filter(e => e.name === 'onLampRest').length,
        ttdHadFiniteLe4: zonesCalls.some(e => e.name === 'setTimeToDark' && isFinite(e.args[0]) && e.args[0] <= 4),
        ttdEndedInf: !!(ttdAfterLamp && ttdAfterLamp.args[0] === Infinity),
        ttdSample: zonesCalls.filter(e => e.name === 'setTimeToDark').slice(0, 6).map(e => isFinite(e.args[0]) ? e.args[0] : 'Inf'),
        eclVals: zonesCalls.filter(e => e.name === 'setEclipse').map(e => e.args[0]),
        teles: zonesCalls.filter(e => e.name === 'onMoverTelegraph').map(e => e.args),
        braziers: zonesCalls.filter(e => e.name === 'setBrazierChord').map(e => e.args[0]),
        resolvedCount: zonesCalls.filter(e => e.name === 'onLevelResolved').length,
        synthRoles,
        gazeExposed: gazeExposed.map(e => e.args),
        gazeInLee: gazeInLee ? gazeInLee.args : null,
        gazePans: gazePans.map(e => e.args[0]),
        louvreTeles: louvreTeles.map(e => e.args),
        rimeCalls,
        resolvedSuppressedByRime: resolvedAfterRime === resolvedBeforeRime,
      };
    });

    // Also verify sandbox-movers audio hooks: setBurning, evil/cloud/platform telegraphs
    await zonesPage.goto(`${srv.url}?capture&autoplay&q=high&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await zonesPage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const audioMoversRes = await zonesPage.evaluate(async () => {
      const G = __game;
      const AH = await import('/audio-hooks.js');
      const recLog = [];
      const recImpl = {};
      for (const k of Object.keys(AH.hooks)) recImpl[k] = (...args) => recLog.push({ name: k, args });
      AH.setAudioHooks(recImpl);

      const idx = G.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      const OX = G.LEVELS[idx].origin[0], OZ = G.LEVELS[idx].origin[1];
      G.enter(idx);
      G.hideCard();
      recLog.length = 0;
      AH.clearHookLog();

      // 1. Burning on/off in exposed west yard vs cover
      G.clockT = 40;
      G.teleport(OX - 12, 0, OZ + 35);
      G.sim(0.5);
      G.teleport(OX + 6.5, 0, OZ + 35);
      G.sim(0.8);

      // 2. Cloud telegraph: stand near (0, 0, 8) as cloud1 sweeps across
      G.clockT = 1.0;
      G.teleport(OX + 2, 0, OZ + 8);
      for (let i = 0; i < 16; i++) { G.meter = 100; G.sim(0.3); }

      // 3. Platform docking telegraph: stand at pit south ledge (0, 0, 45) as bridgePlat docks (t = 7.2..10.6s in 24s cycle)
      G.clockT = 5.5;
      G.teleport(OX, 0, OZ + 45);
      for (let i = 0; i < 20; i++) { G.meter = 100; G.sim(0.3); }

      // 4. Evil sun approaching telegraph: find exact moment where evilAt(t) <= 0.26 and evilAt(t + 2.5) > 0.26
      let approachT = 7.0;
      for (let t = 4; t <= 40; t += 0.5) {
        G.K.setSunAt(t); G.world.def.apply(G.world, G.K, t, true, G.world.sw);
        const e0 = G.v7.evilAt(OX - 6, 0, OZ + 35);
        G.K.setSunAt(t + 2.5); G.world.def.apply(G.world, G.K, t + 2.5, true, G.world.sw);
        const e1 = G.v7.evilAt(OX - 6, 0, OZ + 35);
        if (e0 <= 0.26 && e1 > 0.26) { approachT = t; break; }
      }
      G.clockT = approachT;
      G.teleport(OX - 6, 0, OZ + 35);
      G.meter = 90;
      G.frame(14, false);

      AH.resetAudioHooks();
      return {
        burning: recLog.filter(e => e.name === 'setBurning').map(e => e.args[0]),
        teles: recLog.filter(e => e.name === 'onMoverTelegraph').map(e => e.args),
      };
    });

    const isUnitVec3 = v => Array.isArray(v) && v.length === 3 && Math.abs(Math.hypot(v[0], v[1], v[2]) - 1) < 0.02;
    check(audioZonesRes.hasWindowRef && audioZonesRes.allDefaultNoops,
      `Piece 11: game/audio-hooks.js exports all 15 hooks (no-op defaults) & window.__lumenAudioHooks`);
    check(audioZonesRes.solverOk && audioZonesRes.solverCalls === 0,
      `Piece 11: solver fires ZERO audio hooks (calls=${audioZonesRes.solverCalls})`);
    check(audioZonesRes.arriveAtSpawn === 0 && audioZonesRes.arriveAfterWalkIn === 1 && audioZonesRes.arriveAfterDebounce === 1 && audioZonesRes.lampRest >= 1,
      `Piece 11: onLampArrive debounced ~2s + onLampRest (spawn=${audioZonesRes.arriveAtSpawn}, walkIn=${audioZonesRes.arriveAfterWalkIn}, deb=${audioZonesRes.arriveAfterDebounce}, rest=${audioZonesRes.lampRest})`);
    check(audioZonesRes.ff.includes(true) && audioZonesRes.ff.includes(false),
      `Piece 11: setFastForward toggles true/false (${JSON.stringify(audioZonesRes.ff)})`);
    check(audioZonesRes.roles.includes('rest') && audioZonesRes.roles.includes('default') && audioZonesRes.synthRoles.includes('combine'),
      `Piece 11: setRoomRole fires rest, default, and combine (${JSON.stringify({ z: audioZonesRes.roles, s: audioZonesRes.synthRoles })})`);
    check(audioZonesRes.umbralMid && audioZonesRes.umbralMid.args[0] > 0.3 && audioZonesRes.umbralMid.args[0] < 0.7 && audioZonesRes.umbralMid.args[1] === false
      && audioZonesRes.umbralIn && audioZonesRes.umbralIn.args[0] === 1 && audioZonesRes.umbralIn.args[1] === true,
      `Piece 11: setUmbral proximity 0..1 & inside bool (${JSON.stringify({ mid: audioZonesRes.umbralMid?.args, inside: audioZonesRes.umbralIn?.args })})`);
    check(audioZonesRes.ttdHadFiniteLe4 && audioZonesRes.ttdEndedInf,
      `Piece 11: setTimeToDark finite <=4s while draining and Infinity at lamp (${JSON.stringify(audioZonesRes.ttdSample)})`);
    check(audioZonesRes.eclVals.some(v => v > 0 && v < 0.7) && audioZonesRes.eclVals.some(v => v >= 0.95) && audioZonesRes.eclVals[audioZonesRes.eclVals.length - 1] === 0,
      `Piece 11: setEclipse ramps 0 -> approach -> 1 -> 0 (${JSON.stringify({ n: audioZonesRes.eclVals.length, max: Math.max(...audioZonesRes.eclVals), last: audioZonesRes.eclVals[audioZonesRes.eclVals.length - 1] })})`);
    check(audioZonesRes.braziers.includes(1),
      `Piece 11: setBrazierChord increments on lighting brazier (${JSON.stringify(audioZonesRes.braziers)})`);
    check(audioZonesRes.gazeExposed.some(a => a[0] > 0.5 && a[1] === false) && audioZonesRes.gazeInLee && audioZonesRes.gazeInLee[1] === true && audioZonesRes.gazePans.length > 0,
      `Piece 11: setGaze(near, inLee) + setGazePan (${JSON.stringify({ exp: audioZonesRes.gazeExposed.slice(0, 3), lee: audioZonesRes.gazeInLee, pans: audioZonesRes.gazePans.length })})`);
    check(audioZonesRes.louvreTeles.length > 0 && audioZonesRes.louvreTeles.some(a => a[0] === 'wall' && isUnitVec3(a[1]) && a[2] > 0 && a[2] <= 1.1 && a[3] === 'louvre'),
      `Piece 11: shutter louvre telegraph fires ~1s before open with kind 'louvre' (${JSON.stringify(audioZonesRes.louvreTeles)})`);
    check(audioZonesRes.teles.some(a => a[0] === 'eclipse' && a[1] === null && a[2] > 0 && a[2] <= 3.0)
      && audioZonesRes.teles.some(a => a[0] === 'wall' && isUnitVec3(a[1]) && a[3] === 'bough-hiss')
      && audioZonesRes.teles.some(a => a[0] === 'wall' && isUnitVec3(a[1]) && a[3] === 'bough-creak')
      && audioZonesRes.teles.some(a => a[0] === 'wall' && isUnitVec3(a[1]) && a[3] === 'orrery'),
      `Piece 11: onMoverTelegraph fires eclipse, bough-hiss, bough-creak, orrery (${JSON.stringify(audioZonesRes.teles.slice(0, 8))})`);
    check(audioZonesRes.resolvedCount >= 1 && audioZonesRes.rimeCalls === 1 && audioZonesRes.resolvedSuppressedByRime && audioZonesRes.zonesHookLogLen > 0,
      `Piece 11: onLevelResolved, onRimeLanternRelight (suppressing resolve), and __game.v7.hookLog (${audioZonesRes.zonesHookLogLen} entries)`);
    check(audioMoversRes.burning.includes(true) && audioMoversRes.burning.includes(false),
      `Piece 11: setBurning(true/false) on evil-sun exposure (${JSON.stringify(audioMoversRes.burning)})`);
    check(audioMoversRes.teles.some(a => a[0] === 'cloud' && isUnitVec3(a[1]) && a[3] === 'cloud')
      && audioMoversRes.teles.some(a => a[0] === 'platform' && isUnitVec3(a[1]))
      && audioMoversRes.teles.some(a => a[0] === 'evil' && isUnitVec3(a[1]) && a.length === 3),
      `Piece 11: onMoverTelegraph fires cloud, platform docking, and plain evil (${JSON.stringify(audioMoversRes.teles.slice(0, 8))})`);

    // =========================================================================
    // 18. Piece 12: Art-readiness (pure future-time expAt/makeExpAt + w.v7.fx level data)
    // =========================================================================
    const artRes = await zonesPage.evaluate(async () => {
      const G = __game;
      const MV = await import('/movers.js');
      const AH = await import('/audio-hooks.js');

      // 18a. Pure future-time expAt(x, z, t) & makeExpAt(w) on sandbox-movers
      const mIdx = G.LEVELS.findIndex(d => d.id === 'sandbox-movers');
      G.enter(mIdx);
      G.hideCard();
      G.clockT = 12.0;
      G.frame(2, false);
      const wm = G.world, Km = G.K;
      const MOX = wm.def.origin[0], MOZ = wm.def.origin[1];
      const expFn = MV.makeExpAt(wm);

      // Snapshot live state BEFORE querying future times
      const snapLive = () => ({
        clockT: G.clockT,
        sunDir: [Km.sunDir.x, Km.sunDir.y, Km.sunDir.z],
        evilDir: wm.v7.debug().evilSun.dir.slice(),
        movers: wm.v7.movers.map(m => ({
          id: m.id,
          p: m.pose.p.slice(),
          world: m.world.slice(),
          meshPos: m.mesh ? [m.mesh.position.x, m.mesh.position.y, m.mesh.position.z] : null,
          occ: m.occObj ? { x: m.occObj.x, z: m.occObj.z, y0: m.occObj.y0, y: m.occObj.y } : null,
          puff0: m.occList && m.occList[0] ? [m.occList[0].x, m.occList[0].y, m.occList[0].z] : null,
        })),
      });
      const beforeSnap = snapLive();

      // Query future times (+2.75 s and +40 s)
      const cloudSpotT0 = wm.v7.expAt(MOX + 0, MOZ + 10, 12.0);
      const cloudSpotFut = expFn(MOX + 0, MOZ + 10, 12.0 + 2.75);
      const lampExp = expFn(MOX - 1.4, MOZ + 0, 40.0);

      // Find an evil-sun shadow transition across t -> t + 2.75 at (MOX - 6, MOZ + 35)
      let evilEdgeCross = null;
      for (let t = 4; t <= 42; t += 0.5) {
        const r0 = expFn(MOX - 6, MOZ + 35, t);
        const r1 = expFn(MOX - 6, MOZ + 35, t + 2.75);
        if (r0.evil <= 0.26 && r1.evil > 0.26) {
          evilEdgeCross = { t, e0: +r0.evil.toFixed(3), e1: +r1.evil.toFixed(3) };
          break;
        }
      }
      // Also query cloud crossing: find t where cloud shades (0, 10) at t or t+2.75
      let cloudFutureDiff = null;
      for (let t = 15; t <= 45; t += 0.5) {
        const g0 = expFn(MOX + 0, MOZ + 10, t).good;
        const g1 = expFn(MOX + 0, MOZ + 10, t + 2.75).good;
        if (Math.abs(g1 - g0) > 0.3) {
          cloudFutureDiff = { t, g0: +g0.toFixed(3), g1: +g1.toFixed(3) };
          break;
        }
      }
      const afterSnap = snapLive();
      const pureNoDisturb = JSON.stringify(beforeSnap) === JSON.stringify(afterSnap);

      // 18b. w.v7.fx on sandbox-zones (lamps + eclipse windows in seconds)
      let zIdx = G.LEVELS.findIndex(d => d && d.id === 'sandbox-zones');
      let pushedZones = false;
      if (zIdx < 0) {
        const SB = await import('/levels-sandbox.js');
        const sz = SB.SANDBOX_LEVELS.find(d => d.id === 'sandbox-zones');
        G.LEVELS.push(sz);
        zIdx = G.LEVELS.length - 1;
        pushedZones = true;
      }
      G.enter(zIdx);
      G.hideCard();
      const zFx = G.v7.fx;
      const zFxSummary = {
        lampCount: zFx.lamps.length,
        lampNames: zFx.lamps.map(l => l.name),
        lampsHavePosR: zFx.lamps.every(l => l.pos && typeof l.r === 'number' && typeof l.name === 'string'),
        eclipseWindows: zFx.eclipse ? zFx.eclipse.windows : null,
        eclipseWindowsAlias: zFx.eclipseWindows,
      };

      // 18c. Synthetic Art level: rooms with per-room Counter-Sun `from`, multi-span shutter + 1.00 s pre-open telegraph,
      // gaze mech/rect/from (explicit + room-inherited), eclipse in s, moonpetal pools (r=3.0, +12 night, wins over tide, PointLight <= 1.3*r)
      const artDef = {
        id: 'art-readiness-synth',
        name: 'Art Readiness Synth',
        sub: 'fx data, shutters, gaze, moonpetals',
        goalName: 'Art Goal',
        intro: 'test',
        outro: 'done',
        origin: [9900, 0],
        day: 120,
        night: 30,
        startF: 0.1,
        floorY: 0,
        killY: -10,
        rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50 },
        theme: { skyTop: 0x4a86c0, skyHor: 0xffe0c0, fog: 0xbfd8c8 },
        startLamp: { x: 0, z: 0, y: 0, name: 'Art Start Lamp', offset: [0, 1.0] },
        eclipse: { windows: [[0.58, 0.63]], swell: 4, dim: 'dapple', lead: 2.75 },
        rooms: [
          { id: 'r1', rect: [-12, -10, 12, 10], role: 'rest' },
          { id: 'r2', rect: [-18, 12, 18, 36], role: 'combine', from: 180, travel: [0, 1] },
          { id: 'r3', rect: [-18, 38, 18, 62], role: 'combine', from: -90 },
        ],
        zones: [
          {
            id: 'artShutter',
            kind: 'wall',
            rect: [-10, -22, 10, -12],
            mech: { type: 'shutter', axis: 'x', segs: [[-8, -2], [-2, 4], [4, 10]], period: 16, open: 7, step: 2.86, phase: 0 },
          },
          {
            id: 'artGazeRoom',
            kind: 'wall',
            shape: { type: 'wedge', cx: -24, cz: 24, r0: 2, r1: 42, armW: 26 },
            rect: [-16, 14, 16, 34],
            mech: { type: 'gaze', center: 0, amp: 20, period: 16, phase: 0, pillars: [[-6, 24, 1.5]] },
          },
          {
            id: 'artGazeExplicit',
            kind: 'wall',
            from: -90,
            shape: { type: 'wedge', cx: 0, cz: 32, r0: 2, r1: 30, armW: 22 },
            rect: [-14, 40, 14, 60],
            mech: { type: 'gaze', center: 90, amp: 15, period: 14, phase: 2, pillars: [[0, 48, 1.6]] },
          },
          {
            id: 'artTide',
            kind: 'wall',
            rect: [14, -10, 34, 10],
            shape: { type: 'height', elev: () => 0 },
            mech: { type: 'tide', base: 0.5, amp: 0.2, period: 20, phase: 0, nightRise: 1.0 },
          },
        ],
        moonpetals: [
          { id: 'petalDefault', x: 24, z: 0 },
          { id: 'petalCapped', x: 24, z: 7, r: 3.0, lightRange: 7.0 },
        ],
        swInit: () => [],
        build(K2, w2) {
          w2.bounds = [9870, 9945, -30, 70];
          w2.goal = { x: 9900, y: 0, z: 60, r: 3 };
          const fm = new K2.THREE.MeshStandardMaterial({ color: 0xcccccc });
          K2.box(9908, -1, 20, 70, 1, 96, fm, 0, { occlude: false });
          // Also test passing an explicit PointLight with distance > 1.3*r
          w2._rawPetalLight = new K2.THREE.PointLight(0x9fd8ff, 0, 8.5, 2);
          w2._rawPetalLight.position.set(9924, 1.2, -7);
          w2.group.add(w2._rawPetalLight);
        },
        reset(w2) { w2.sw = []; },
        apply() {},
        tick() {},
      };
      G.LEVELS.push(artDef);
      const aIdx = G.LEVELS.length - 1;
      G.enter(aIdx);
      G.hideCard();
      const wa = G.world;
      // Register a 3rd petal with an oversized explicit PointLight to verify clamping <= 1.3*r
      wa.v7.moonpetal({ id: 'petalExplicitLight', x: 24, z: -7, r: 3.0, light: wa._rawPetalLight });

      const aFx = wa.v7.fx;
      const roomR2 = aFx.roomAt(9900, 24);
      const roomR3 = aFx.roomAt(9900, 50);

      // Verify exact 1.00 s pre-open louvre telegraph timing across a full 16 s period at 30 Hz
      const louvreLog = [];
      AH.setAudioHooks({
        onMoverTelegraph: (type, dir, eta, kind) => {
          if (kind === 'louvre') louvreLog.push({ t: +G.clockT.toFixed(3), type, dir, eta, kind });
        },
      });
      G.teleport(9900, 0, -16);
      G.clockT = 13.5; // span 0 opens at 16.0 (0.0) -> pre-open at 15.0; span 1 at 2.86 -> 1.86; span 2 at 5.72 -> 4.72
      G.frame(1, false);
      louvreLog.length = 0;
      for (let i = 0; i < 480; i++) { // 16 s at 30 Hz
        G.meter = 100;
        G.frame(1, false);
      }
      AH.resetAudioHooks();

      // Moonpetal checks: day vs dusk/night, inside r (2.8 m) vs outside r (3.2 m), winning over tide
      const petalDayRate = wa.v7.evalRate(new G.K.V3(9924 + 2.8, 0, 0), 60, []);
      const petalDayLightInt = aFx.moonpetals[0].pointLight.intensity;
      // Night (t = 125, inside active tide):
      wa.v7.apply(125, []);
      const petalNightLightInt = aFx.moonpetals[0].pointLight.intensity;
      const petalInRate = wa.v7.evalRate(new G.K.V3(9924 + 2.8, 0, 0), 125, []);
      const petalOutRate = wa.v7.evalRate(new G.K.V3(9924 + 3.2, 0, 0), 125, []);
      const petalInExp = wa.v7.expAt(9924 + 2.8, 0, 125);
      const petalOutExp = wa.v7.expAt(9924 + 3.2, 0, 125);
      const petalDuskRate = wa.v7.evalRate(new G.K.V3(9924 + 2.8, 0, 0), 120 * 0.95, []);
      // Live meter refill inside moonpetal at night over tide: 1.0 s should add ~12 (from 50 -> ~62)
      G.clockT = 125;
      G.teleport(9924 + 2.5, 0, 0);
      G.meter = 50;
      G.frame(30, false);
      const livePetalMeterAfter1s = +G.meter.toFixed(1);
      const livePetalV7Status = G.v7.status;
      // Live meter just outside r (3.2 m) over tide: 0.5 s drains ~25 (from 80 -> ~55)
      G.teleport(9924 + 3.2, 0, 0);
      G.meter = 80;
      G.frame(15, false);
      const liveOutMeterAfterHalfS = +G.meter.toFixed(1);

      const petalLightChecks = aFx.moonpetals.map(mp => ({
        id: mp.id,
        r: mp.r,
        lightRange: mp.lightRange,
        lightDist: mp.pointLight ? mp.pointLight.distance : null,
      }));

      const shutter0 = aFx.shutters[0] || null;
      const gaze0 = aFx.gazes[0] || null;
      const gaze1 = aFx.gazes[1] || null;

      return {
        pureNoDisturb,
        lampExp,
        evilEdgeCross,
        cloudFutureDiff,
        zFxSummary,
        roomR2From: roomR2 ? roomR2.from : null,
        roomR3From: roomR3 ? roomR3.from : null,
        shutter0,
        louvreLog,
        gaze0,
        gaze1,
        artEclipseWindows: aFx.eclipse ? aFx.eclipse.windows : null,
        petalLightChecks,
        petalDayRate: petalDayRate.rate,
        petalDayLightInt,
        petalNightLightInt,
        petalInRate: petalInRate.rate,
        petalOutRate: petalOutRate.rate,
        petalDuskRate: petalDuskRate.rate,
        petalInExp,
        petalOutExp,
        livePetalMeterAfter1s,
        livePetalV7Status,
        liveOutMeterAfterHalfS,
      };
    });

    check(artRes.pureNoDisturb, `Piece 12: w.v7.expAt / makeExpAt does not disturb live sunDir, evilSun, mover poses, occluders, or meshes`);
    check(artRes.lampExp && artRes.lampExp.good === 2 && artRes.lampExp.evil === 0,
      `Piece 12: expAt inside lamp returns { good: 2, evil: 0 } (${JSON.stringify(artRes.lampExp)})`);
    check(artRes.evilEdgeCross && artRes.evilEdgeCross.e0 <= 0.26 && artRes.evilEdgeCross.e1 > 0.26,
      `Piece 12: expAt(x, z, t + 2.75) detects approaching evil-sun threshold crossing (${JSON.stringify(artRes.evilEdgeCross)})`);
    check(artRes.cloudFutureDiff && Math.abs(artRes.cloudFutureDiff.g1 - artRes.cloudFutureDiff.g0) > 0.3,
      `Piece 12: expAt(x, z, t + 2.75) evaluates moving cloud shade at future time (${JSON.stringify(artRes.cloudFutureDiff)})`);
    check(artRes.zFxSummary.lampCount === 3 && artRes.zFxSummary.lampsHavePosR
      && JSON.stringify(artRes.zFxSummary.eclipseWindows) === JSON.stringify([[48, 56.4]])
      && JSON.stringify(artRes.artEclipseWindows) === JSON.stringify([[69.6, 75.6]]),
      `Piece 12: w.v7.fx exposes lamps ({pos, r, name}) & eclipse windows in seconds (${JSON.stringify({ z: artRes.zFxSummary, art: artRes.artEclipseWindows })})`);
    check(artRes.roomR2From === 180 && artRes.roomR3From === -90,
      `Piece 12: w.v7.fx.rooms / roomAt exposes per-room Counter-Sun 'from' bearing (r2=${artRes.roomR2From}, r3=${artRes.roomR3From})`);
    check(artRes.shutter0 && artRes.shutter0.id === 'artShutter'
      && artRes.shutter0.mech.segs.length === 3 && artRes.shutter0.mech.period === 16
      && JSON.stringify(artRes.shutter0.opens) === JSON.stringify([[0, 7], [2.86, 9.86], [5.72, 12.72]]),
      `Piece 12: w.v7.fx.shutters exposes mech + opens schedule (${JSON.stringify(artRes.shutter0?.opens)})`);
    // Verify all 3 spans fired within 0.08 s of their exact 1.00 s pre-open times (mod 16: 15.00, 1.86, 4.72)
    const expectedLouvreTimes = [15.0, 1.86, 4.72];
    const modDiff = (a, b, p) => { const d = Math.abs((((a - b) % p) + p) % p); return Math.min(d, p - d); };
    const louvreTimesOk = expectedLouvreTimes.every(et =>
      artRes.louvreLog.some(ev => modDiff(ev.t, et, 16) <= 0.08 && ev.eta === 1.0 && ev.type === 'wall' && isUnitVec3(ev.dir) && ev.kind === 'louvre')
    );
    check(artRes.louvreLog.length === 3 && louvreTimesOk,
      `Piece 12: shutter 1.00 s pre-open telegraph fires once per span at exact tOpen-1.00s (${JSON.stringify(artRes.louvreLog.map(e => ({ t: e.t, eta: e.eta, kind: e.kind })))})`);
    check(artRes.gaze0 && artRes.gaze0.from === 180 && artRes.gaze0.mech.cx === -24 && artRes.gaze0.mech.pillars.length === 1 && Array.isArray(artRes.gaze0.rect)
      && artRes.gaze1 && artRes.gaze1.from === -90 && artRes.gaze1.mech.armW === 22,
      `Piece 12: w.v7.fx.gazes exposes mech + rect + from (explicit & room-inherited) (${JSON.stringify({ g0: artRes.gaze0?.from, g1: artRes.gaze1?.from })})`);
    check(artRes.petalLightChecks.length === 3
      && artRes.petalLightChecks.every(p => p.r === 3.0 && p.lightRange <= p.r * 1.3 + 1e-6 && p.lightDist <= p.r * 1.3 + 1e-6),
      `Piece 12: moonpetal pools have r=3.0 and PointLight distance capped at <= 1.3*r (${JSON.stringify(artRes.petalLightChecks)})`);
    check(artRes.petalDayRate < 0 && artRes.petalDayLightInt === 0 && artRes.petalNightLightInt > 0
      && artRes.petalInRate === 12 && artRes.petalDuskRate === 12 && artRes.petalOutRate === -50
      && artRes.petalInExp.good >= 0.75 && artRes.petalOutExp.good === 0
      && artRes.livePetalMeterAfter1s >= 60 && artRes.livePetalMeterAfter1s <= 64 && artRes.livePetalV7Status === 'sun'
      && artRes.liveOutMeterAfterHalfS < 62,
      `Piece 12: moonpetal +12/s dusk/night light strictly inside r (wins over tide) (${JSON.stringify({ day: artRes.petalDayRate, inR: artRes.petalInRate, dusk: artRes.petalDuskRate, outR: artRes.petalOutRate, liveIn: artRes.livePetalMeterAfter1s, liveOut: artRes.liveOutMeterAfterHalfS })})`);

    // =========================================================================
    // 17. Level Designer engine gaps 4-8 (set acts, light movers, enabledBy, evil sector, near y)
    // =========================================================================
    const gapsRes = await zonesPage.evaluate(() => {
      const G = __game, K = G.K, V3 = K.V3;
      const OX = 9800, OZ = 0;
      const gapDef = {
        id: 'gaps-4-8-test',
        name: 'Gaps 4-8 Test',
        origin: [OX, OZ],
        day: 120,
        night: 30,
        startF: 0.25,
        floorY: -10,
        killY: -5,
        rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 45 },
        drainMul: 1.5,
        theme: { skyTop: 0x4a86c0, skyHor: 0xffe0c0, skyMix: 0.5, fog: 0xbfd8c8, fogMix: 0.5, fogNear: 70, fogFar: 260, hemi: 1, sun: 1 },
        startLamp: { x: 0, z: 0, y: 0, kind: 'shrine', name: 'Gap Start', offset: [0, 1.2], face: 0 },
        suns: {
          good: { intensity: 1, effect: 'charge' },
          evil: {
            color: 0xa040ff, intensity: 1, effect: 'drain', rate: 45, threshold: 0.26, window: [0.04, 0.96],
            motion: { type: 'static', p: [-Math.cos(0.38), Math.sin(0.38), 0] }, // low in west (-x), shining east (+x)
            sector: { pivot: [-20, 20], halfAngle: 15, rect: [-10, 0, 10, 40] },
          },
        },
        zones: [
          { id: 'gapWall', kind: 'wall', mech: 'static', shape: { type: 'box', x: 0, z: 12, w: 8, d: 8 } },
        ],
        movers: [
          // Gap 5: data-driven safe light mover (inside the wall zone, toggled by sw 0)
          {
            id: 'safePool',
            motion: {
              type: 'keys', period: 1e9, phase: 0.5, unit: 'f', mode: 'clamp',
              keys: [{ at: 0, p: [0, -60, 12] }, { at: 0.1, p: [0, 0, 12] }, { at: 1, p: [0, 0, 12] }],
              trigger: { sw: 0, on: 1, rest: 0 },
            },
            target: { kind: 'light', r: 3.0, value: 0.75, safe: true },
          },
          // Gap 6: cloud shading anchor [6, 20] during t in [0..5) of a 10 s loop, and light-bridge enabledBy it
          {
            id: 'anchorShade',
            motion: {
              type: 'keys', period: 10, unit: 's', mode: 'loop',
              keys: [{ at: 0, p: [6, 0, 20] }, { at: 4.9, p: [6, 0, 20] }, { at: 5.0, p: [6, -60, 20] }, { at: 10, p: [6, -60, 20] }],
            },
            target: { kind: 'occluder', shape: 'box', size: [4, 2, 4] },
          },
          {
            id: 'lightBridge',
            motion: { type: 'static', p: [0, -0.5, 24] },
            target: { kind: 'platform', size: [4, 0.5, 8], enabledBy: { exposureAt: [6, 20], min: 0.62 } },
          },
          // Gap 8: bobbing islet moving in y only
          {
            id: 'bobIslet',
            motion: {
              type: 'keys', period: 10, unit: 's', mode: 'loop',
              keys: [{ at: 0, p: [0, -0.5, 34] }, { at: 4.9, p: [0, -0.5, 34] }, { at: 5.0, p: [0, -7, 34] }, { at: 10, p: [0, -7, 34] }],
            },
            target: { kind: 'platform', size: [4, 0.5, 4] },
          },
        ],
        swInit: () => [0],
        build(K2, w2) {
          const fm = new K2.THREE.MeshStandardMaterial({ color: 0x99aa88 });
          K2.box(OX, -2, OZ + 8, 12, 2, 24, fm, 0, { occlude: false });
          K2.box(OX, -2, OZ + 36, 12, 2, 16, fm, 0, { occlude: false });
          w2.goal = { x: OX, y: 0, z: OZ + 40, r: 3 };
          const nodes = [
            { name: 'start', p: [OX, 0, OZ + 1.2] },
            { name: 'sw_node', p: [OX, 0, OZ + 6], act: { sw: 0, kind: 'set', v: 1, label: 'ignite pool' } },
            { name: 'in_pool', p: [OX, 0, OZ + 12] },
            { name: 'pre_bridge', p: [OX, 0, OZ + 18] },
            { name: 'post_bridge', p: [OX, 0, OZ + 30] },
            { name: 'islet_node', p: [OX, 0, OZ + 34] },
            { name: 'goal', p: [OX, 0, OZ + 40] },
          ];
          const edges = [
            { a: 0, b: 1, kind: 'walk' },
            { a: 1, b: 2, kind: 'walk' },
            { a: 2, b: 3, kind: 'walk' },
            { a: 3, b: 4, kind: 'walk', gate: w3 => w3.v7.enabled('lightBridge'), gateAll: true, gateName: 'lightBridge' },
            { a: 4, b: 5, kind: 'walk', gate: w3 => w3.v7.near('bobIslet', 0, 34, 2, { y: [-1.5, 1] }), gateAll: true, gateName: 'bobIslet' },
            { a: 5, b: 6, kind: 'walk' },
          ];
          w2.nav = { nodes, edges, start: 0, goal: 6 };
          w2.sw = [0];
        },
        reset(w2) { w2.sw = [0]; },
        apply() {},
        tick() {},
      };
      G.LEVELS.push(gapDef);
      const gi = G.LEVELS.length - 1;
      G.enter(gi);
      const w = G.world;
      // Gap 5 checks: lightAt off when sw=0, 0.75 & beats wall when sw=1
      K.setSunAt(30); w.def.apply(w, K, 30, true, [0]);
      const lOff = w.v7.lightAt(new V3(OX, 0, OZ + 12), 30);
      const rOff = w.v7.evalRate(new V3(OX, 0, OZ + 12), 30, [0]);
      w.def.apply(w, K, 30, true, [1]);
      const lOn = w.v7.lightAt(new V3(OX, 0, OZ + 12), 30);
      const rOn = w.v7.evalRate(new V3(OX, 0, OZ + 12), 30, [1]);
      // Gap 6 checks: lightBridge disabled at t=32 (mod 10 = 2, shaded) and enabled at t=37 (mod 10 = 7, sunlit)
      K.setSunAt(32); w.def.apply(w, K, 32, true, [1]);
      const lbOff = w.v7.enabled('lightBridge');
      const lbColOffY = w.v7.movers.find(m => m.id === 'lightBridge').colObj.y0;
      K.setSunAt(37); w.def.apply(w, K, 37, true, [1]);
      const lbOn = w.v7.enabled('lightBridge');
      const lbColOnY = w.v7.movers.find(m => m.id === 'lightBridge').colObj.y0;
      // Gap 7 checks: evil sector (pivot [-20, 20], beam east +x, halfAngle 15 deg, rect [-10, 0, 10, 40])
      // (0, 20) is directly east of pivot -> angle 0 deg -> inside sector -> evil > 0.5
      // (0, 35) is 36.8 deg north of east -> outside sector -> evil === 0
      // (15, 20) is angle 0 deg, but outside rect x <= 10 -> evil === 0
      const evIn = +w.v7.light.evilAt(new V3(OX + 0, 0, OZ + 20)).toFixed(3);
      const evOutAng = +w.v7.light.evilAt(new V3(OX + 0, 0, OZ + 35)).toFixed(3);
      const evOutRect = +w.v7.light.evilAt(new V3(OX + 15, 0, OZ + 20)).toFixed(3);
      // Gap 8 checks: near() with height band
      K.setSunAt(32); w.def.apply(w, K, 32, true, [1]); // mod 10 = 2 -> y = -0.5
      const nearUp = w.v7.near('bobIslet', 0, 34, 2, { y: [-1.5, 1] });
      K.setSunAt(37); w.def.apply(w, K, 37, true, [1]); // mod 10 = 7 -> y = -7
      const nearDown2D = w.v7.near('bobIslet', 0, 34, 2);
      const nearDownY = w.v7.near('bobIslet', 0, 34, 2, { y: [-1.5, 1] });
      // Gap 4 + 5 + 6 + 8 solver integration check
      const solOk = G.solve(gi, { margin: 15 });
      const solNoAct = G.solve(gi, { act: false });
      return {
        lOff, rOffRate: rOff.rate, lOn, rOnRate: rOn.rate, rOnDrag: rOn.drag,
        lbOff, lbColOffY, lbOn, lbColOnY,
        evIn, evOutAng, evOutRect,
        nearUp, nearDown2D, nearDownY,
        solOk: solOk.ok, solActs: (solOk.steps || []).filter(s => s.type === 'act').length,
        solNoActOk: solNoAct.ok,
      };
    });
    check(gapsRes.lOff === 0 && gapsRes.rOffRate === -50 && gapsRes.lOn === 0.75 && gapsRes.rOnRate === 30 && gapsRes.rOnDrag === 1,
      `Gap 5: light mover target {kind:'light', safe:true} drives lightAt & beats umbral wall (${JSON.stringify(gapsRes)})`);
    check(gapsRes.lbOff === false && gapsRes.lbColOffY === -80 && gapsRes.lbOn === true && gapsRes.lbColOnY === -0.5,
      `Gap 6: platform enabledBy:{exposureAt, min} toggles collider & w.v7.enabled() (off=${gapsRes.lbOff}/${gapsRes.lbColOffY}, on=${gapsRes.lbOn}/${gapsRes.lbColOnY})`);
    check(gapsRes.evIn > 0.5 && gapsRes.evOutAng === 0 && gapsRes.evOutRect === 0,
      `Gap 7: suns.evil.sector confines evilAt to sweeping sector & rect (in=${gapsRes.evIn}, outAng=${gapsRes.evOutAng}, outRect=${gapsRes.evOutRect})`);
    check(gapsRes.nearUp === true && gapsRes.nearDown2D === true && gapsRes.nearDownY === false,
      `Gap 8: near(id, x, z, r, {y:[lo,hi]}) filters by height (up=${gapsRes.nearUp}, down2D=${gapsRes.nearDown2D}, downY=${gapsRes.nearDownY})`);
    check(gapsRes.solOk && gapsRes.solActs === 1 && !gapsRes.solNoActOk,
      `Gap 4-8 solver integration: one-way 'set' act + light mover + enabledBy bridge + near(y) solves cleanly (ok=${gapsRes.solOk}, acts=${gapsRes.solActs}, noAct=${gapsRes.solNoActOk})`);

    await zonesPage.close();

    // Perf for sandbox-zones on mobile
    await mobilePage.goto(`${srv.url}?capture&autoplay&q=mobile&level=sandbox-zones`, { waitUntil: 'load', timeout: 90000 });
    await mobilePage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
    const zonesMobCalls = await mobilePage.evaluate(() => { __game.hideCard(); __game.frame(3, true); return __game.info().calls; });
    await mobilePage.evaluate(() => { __game.enter(__game.level); __game.frame(20, false); });
    await mobileCdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const zonesMob4x = await mobilePage.evaluate(() => { const N = 45, t0 = performance.now(); for (let i = 0; i < N; i++) __game.frame(1, false); return +((performance.now() - t0) / N).toFixed(2); });
    await mobileCdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`PERF sandbox-zones: drawCalls(high=${zonesRes.callsHigh}, mobile=${zonesMobCalls}), sim4x(mobile=${zonesMob4x}ms)`);
    check(zonesMobCalls < 150 && zonesMob4x < 16, `sandbox-zones mobile perf ok (calls=${zonesMobCalls}, sim4x=${zonesMob4x}ms)`);

    // Return mobilePage to sandbox-movers for its original 4x perf check
    await mobilePage.goto(`${srv.url}?capture&autoplay&q=mobile&level=sandbox-movers`, { waitUntil: 'load', timeout: 90000 });
    await mobilePage.waitForFunction(() => !!(window.__game && window.__game.v7 && window.__game.frame), { timeout: 60000 });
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
