#!/usr/bin/env node
// Verification suite for POLISH1 playtest hooks (?fast, ?norender) and L1/global UI polish fixes:
//   1. Without flags: __game.step & __game.renderOnce are absent; normal rAF loop & draw calls unchanged.
//   2. With ?fast: __game.step(dt, n) advances clock deterministically without rendering;
//      held-key movement speed is independent of frame rate (60 Hz vs 30 Hz vs 20 Hz).
//   3. With ?norender: physics/logic runs with 0 draw calls until __game.renderOnce() renders 1 frame.
//   4. Combined ?fast&norender works cleanly.
//   5. Title screen interactivity (4x CPU throttle): no stuck 'Loading art…', version matches game/version.js,
//      Play click & Enter key start the game, zero AudioContext warnings before gesture.
//   6. L1 opening stretch is sunlit; goal callout shown; world prompt off Foto's body; HUD contrast backdrops present.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { LUMEN_VERSION, LUMEN_SHA } from '../game/version.js';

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
};

function serve(rootDir) {
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = clean === '/' ? '/index.html' : clean;
    const fp = path.join(rootDir, rel);
    if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

let passed = 0, failed = 0;
function check(cond, msg) {
  if (cond) { passed++; console.log(`PASS: ${msg}`); }
  else { failed++; console.error(`FAIL: ${msg}`); }
}

const expectVer = LUMEN_SHA && LUMEN_SHA !== 'dev' ? `${LUMEN_VERSION} · ${LUMEN_SHA}` : LUMEN_VERSION;

async function main() {
  const srv = await serve(ROOT);
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
    ],
  });

  const allPageErrors = [];
  const allConsoleErrors = [];
  const audioWarnings = [];
  const attachListeners = (page, tag) => {
    page.on('pageerror', e => allPageErrors.push(`${tag}: ${e.message}`));
    page.on('console', m => {
      const txt = m.text();
      if (m.type() === 'error') allConsoleErrors.push(`${tag}: ${txt}`);
      if (/AudioContext.*not allowed to start/i.test(txt)) audioWarnings.push(`${tag}: ${txt}`);
    });
  };

  try {
    // =========================================================================
    // 1. Default mode (NO ?fast / ?norender) + 4x CPU throttle title interactivity
    // =========================================================================
    console.log('\n--- 1. Default mode (flags OFF) & title interactivity (4x CPU throttle) ---');
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      attachListeners(page, 'default');
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

      await page.goto(srv.url, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!window.__game, { timeout: 60000 });

      const init = await page.evaluate(() => ({
        hasStep: 'step' in window.__game,
        hasRenderOnce: 'renderOnce' in window.__game,
        artNote: !!document.getElementById('artLoadNote'),
        verStart: document.getElementById('verStart')?.textContent || '',
        verHud: document.getElementById('ver')?.textContent || '',
        verLevels: document.getElementById('verLevels')?.textContent || '',
        verDone: document.getElementById('verDone')?.textContent || '',
        ctxState: __game.music.ctxState,
        state: __game.state,
      }));
      check(!init.hasStep && !init.hasRenderOnce, `Without flags, __game.step and __game.renderOnce are absent (${JSON.stringify({ step: init.hasStep, renderOnce: init.hasRenderOnce })})`);
      check(!init.artNote, `Title screen clears 'Loading art…' note after boot`);
      check(
        init.verStart === expectVer && init.verHud === expectVer && init.verLevels === expectVer && init.verDone === expectVer,
        `Title & HUD version stamps match game/version.js ('${init.verStart}' === '${expectVer}')`
      );
      check(init.ctxState === 'none', `AudioContext not created before Play gesture (ctxState='${init.ctxState}')`);

      // Real Playwright click on #playBtn under 4x CPU throttle must succeed promptly
      await page.click('#playBtn', { timeout: 8000 });
      await page.waitForFunction(() => __game.state === 'play', { timeout: 10000 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

      // Wait a few rAF frames to verify normal loop & draw calls run unchanged
      await page.evaluate(() => __game.hideCard());
      const rafCheck = await page.evaluate(async () => {
        const t0 = __game.clockT;
        let frames = 0;
        await new Promise(resolve => {
          function tick() {
            if (++frames >= 4) resolve();
            else requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        return { frames, dClock: __game.clockT - t0, calls: __game.info().calls };
      });
      check(rafCheck.frames >= 4 && rafCheck.dClock > 0 && rafCheck.calls > 0, `Normal rAF loop & draw calls active without flags (${JSON.stringify(rafCheck)})`);
      await page.close();

      // Also check Enter key starts game from title screen
      const page2 = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      attachListeners(page2, 'enter');
      await page2.goto(`${srv.url}?q=low`, { waitUntil: 'load', timeout: 90000 });
      await page2.waitForFunction(() => !!window.__game, { timeout: 60000 });
      await page2.keyboard.press('Enter');
      await page2.waitForFunction(() => __game.state === 'play', { timeout: 5000 });
      const enterState = await page2.evaluate(() => ({ state: __game.state, level: __game.level, cardG: document.getElementById('lvlCardG')?.textContent || '' }));
      check(enterState.state === 'play' && enterState.level === 1, `Enter key starts Level 1 from title screen (${JSON.stringify(enterState)})`);
      check(/First Bloom/i.test(enterState.cardG), `Intro card displays level goal callout ('${enterState.cardG}')`);

      // Dismiss card -> #goalCallout appears, #prompt is off Foto's body, #dist/#music have contrast backdrops
      await page2.keyboard.press('Space');
      await page2.waitForFunction(() => !__game.cardVisible && (document.getElementById('prompt')?.textContent || '').length > 0, { timeout: 5000 });
      const uiCheck = await page2.evaluate(() => {
        const gc = document.getElementById('goalCallout');
        const pr = document.getElementById('prompt');
        const dist = document.getElementById('dist');
        const music = document.getElementById('music');
        const prRect = pr.getBoundingClientRect();
        const alphaOf = el => {
          const m = (getComputedStyle(el).backgroundColor || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          return m ? (m[4] !== undefined ? parseFloat(m[4]) : 1) : 0;
        };
        return {
          goalVisible: !!(gc && !gc.classList.contains('hidden')),
          goalText: gc?.textContent || '',
          promptText: pr?.textContent || '',
          promptTopFrac: +(prRect.top / window.innerHeight).toFixed(3),
          distBgAlpha: alphaOf(dist),
          musicBgAlpha: alphaOf(music),
          distShadow: getComputedStyle(dist).textShadow,
          musicShadow: getComputedStyle(music).textShadow,
        };
      });
      check(uiCheck.goalVisible && /First Bloom/i.test(uiCheck.goalText), `Goal callout shown after intro card dismiss ('${uiCheck.goalText}')`);
      check(
        uiCheck.promptText.length > 0 && uiCheck.promptTopFrac >= 0.72,
        `World prompt moved off Foto's body into lower HUD slot (top=${(uiCheck.promptTopFrac * 100).toFixed(1)}% of viewport, text='${uiCheck.promptText}')`
      );
      check(
        uiCheck.distBgAlpha > 0.3 && uiCheck.musicBgAlpha > 0.3,
        `#dist and #music have contrast backdrops (distAlpha=${uiCheck.distBgAlpha}, musicAlpha=${uiCheck.musicBgAlpha})`
      );

      await page2.close();
    }

    // =========================================================================
    // 2. ?fast mode: deterministic step(dt, n) + framerate-independent movement + L1 sunlit opening
    // =========================================================================
    console.log('\n--- 2. ?fast mode: deterministic stepping, movement speed & L1 sunlit opening ---');
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      attachListeners(page, 'fast');
      await page.goto(`${srv.url}?fast&autoplay&q=low&level=v7-first-light`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!window.__game, { timeout: 60000 });

      const fastRes = await page.evaluate(async () => {
        const hasStep = typeof __game.step === 'function';
        const hasRenderOnce = 'renderOnce' in __game;
        const ctxBefore = __game.music.ctxState;
        __game.hideCard();

        const t0 = __game.clockT;
        const r1 = __game.step(1 / 60, 60);
        const d1 = __game.clockT - t0;

        // Wait 250ms real time: with ?fast, rAF must NOT drift clockT
        await new Promise(r => setTimeout(r, 250));
        const drift = __game.clockT - r1.clockT;

        const r2 = __game.step(1 / 30, 45);
        const d2 = r2.clockT - r1.clockT;

        // L1 sunlit opening corridor check: sample exposure along opening corridor (z = 10..52) at startF
        __game.enter(1);
        __game.hideCard();
        const T = __game.terrain;
        __game.setTime(T ? 0.08 : 0.10);
        __game.step(1 / 60, 30);
        const camActual = () => {
          const c = __game.cam.pos, q = __game.P.pos;
          return +Math.hypot(c.x - q.x, c.y - (q.y + 1.0), c.z - q.z).toFixed(2);
        };
        const startCam = __game.cam.pos;
        const startCamDist = camActual();
        __game.respawn();
        __game.hideCard();
        __game.step(1 / 60, 90);
        const respawnCamDist = camActual();
        const crestZ = (__game.world.def.origin[1] || 0) + 212;
        const gy = __game.findGround(21000, crestZ, 80);
        __game.teleport(21000, gy + 0.1, crestZ);
        __game.yaw = Math.PI;
        for (let i = 0; i < 60; i++) { __game.teleport(21000, gy + 0.1, crestZ); __game.P.vel.set(0, 0, 0); __game.step(1 / 60, 1); }
        const crestCamDist = camActual();
        const ox = __game.world.def.origin[0], oz = __game.world.def.origin[1];
        const gAt = (lx, lz) => T ? T.groundAt(ox + lx, oz + lz) : 0;
        const openExp = [10, 18, 28, 38, 48, 52].map(z => +__game.v7.expAt(ox, gAt(0, z), oz + z).toFixed(3));

        // Umbral slab top height above local ground check (must be <= 0.15 m so no 0.22 m clip)
        let maxSlabTop = 0;
        __game.world.group.traverse(o => {
          if (o.isMesh && o.name === 'UmbralBand_Slab' && o.geometry) {
            const pos = o.geometry.attributes.position;
            if (pos) {
              for (let vi = 0; vi < pos.count; vi++) {
                const vx = pos.getX(vi), vy = pos.getY(vi), vz = pos.getZ(vi);
                const gy = T ? T.groundAt(vx, vz) : 0;
                const hAbove = vy - gy;
                if (hAbove > maxSlabTop) maxSlabTop = hAbove;
              }
            }
          }
        });

        // Hold W straight north from start at startF: must reach next lamp alive without waiting!
        __game.enter(1);
        __game.hideCard();
        __game.setTime(T ? 0.08 : 0.10);
        __game.yaw = Math.PI; // face +z
        __game.keys.KeyW = true;
        let minHoldWMeter = 100, midCorridorPrompt = null, midCorridorArrow = null, reachedNextLamp = null;
        let jumpedBrook = false, jumpedLog = false, openedLatch = false;
        const targetZ = T ? 76 : 52;
        for (let stepIdx = 0; stepIdx < 1200; stepIdx++) {
          const zl = __game.P.pos.z - oz;
          if (T) {
            // On grounded L1, hop the brook (z=35) and fallen log (z=45.6), and open the Pasture Latch (z=59.5)
            if (!jumpedBrook && zl >= 34.4 && zl <= 36.2) { __game.jump(); jumpedBrook = true; }
            if (!jumpedLog && zl >= 45.2 && zl <= 46.8) { __game.jump(); jumpedLog = true; }
            if (!openedLatch && zl >= 58.2 && zl <= 61.5) {
              __game.world.sw[0] = 1; // open Pasture Latch as Foto reaches z=59.5
              openedLatch = true;
            }
          }
          __game.step(1 / 60, 1);
          if (__game.meter < minHoldWMeter) minHoldWMeter = __game.meter;
          const zlNow = __game.P.pos.z - oz;
          if (midCorridorPrompt === null && zlNow >= 24 && zlNow <= 32) {
            midCorridorPrompt = document.getElementById('prompt')?.textContent || '';
            midCorridorArrow = !document.getElementById('lampArrowWrap')?.classList.contains('hidden');
          }
          if (__game.state !== 'play') break;
          if (zlNow >= targetZ && __game.status === 'lamp') {
            reachedNextLamp = { zLocal: +zlNow.toFixed(2), status: __game.status, meter: +__game.meter.toFixed(1), minMeter: +minHoldWMeter.toFixed(1), state: __game.state };
            break;
          }
        }
        __game.keys.KeyW = false;
        const holdWEnd = reachedNextLamp || {
          zLocal: +(__game.P.pos.z - oz).toFixed(2),
          status: __game.status,
          meter: +__game.meter.toFixed(1),
          minMeter: +minHoldWMeter.toFixed(1),
          state: __game.state,
        };

        // Held-key movement framerate-independence test: 60 Hz vs 30 Hz vs 20 Hz over 1.0 s
        const runMove = (dt, n) => {
          __game.enter(1);
          __game.setTime(0.35);
          __game.teleport(ox, gAt(0, 14), oz + 14);
          __game.P.vel.set(0, 0, 0);
          __game.yaw = Math.PI;
          __game.step(1 / 60, 2);
          const z0 = __game.P.pos.z;
          __game.keys.KeyW = true;
          __game.step(dt, n);
          __game.keys.KeyW = false;
          return +(__game.P.pos.z - z0).toFixed(3);
        };
        const dist60 = runMove(1 / 60, 60);
        const dist30 = runMove(1 / 30, 30);
        const dist20 = runMove(1 / 20, 20);

        return { hasStep, hasRenderOnce, ctxBefore, d1, drift, d2, startCamDist, respawnCamDist, crestCamDist, maxSlabTop: +maxSlabTop.toFixed(3), openExp, holdWEnd, midCorridorPrompt, midCorridorArrow, dist60, dist30, dist20 };
      });

      check(fastRes.hasStep && !fastRes.hasRenderOnce, `?fast exposes __game.step and keeps renderOnce absent`);
      check(fastRes.ctxBefore === 'none', `?autoplay does not create AudioContext before user gesture (ctxState='${fastRes.ctxBefore}')`);
      check(Math.abs(fastRes.d1 - 1.0) < 1e-6 && Math.abs(fastRes.drift) < 1e-9 && Math.abs(fastRes.d2 - 1.5) < 1e-6, `?fast step(dt, n) advances clock deterministically with zero drift (${JSON.stringify({ d1: fastRes.d1, drift: fastRes.drift, d2: fastRes.d2 })})`);
      const spread = Math.max(fastRes.dist60, fastRes.dist30, fastRes.dist20) - Math.min(fastRes.dist60, fastRes.dist30, fastRes.dist20);
      check(
        fastRes.dist60 > 4.5 && spread < 0.35,
        `Held-key movement speed is framerate-independent (60Hz=${fastRes.dist60}m, 30Hz=${fastRes.dist30}m, 20Hz=${fastRes.dist20}m, spread=${spread.toFixed(3)}m)`
      );
      check(
        fastRes.startCamDist >= 5.5 && fastRes.startCamDist <= 8.0
          && fastRes.respawnCamDist >= 5.5 && fastRes.respawnCamDist <= 8.0
          && fastRes.crestCamDist >= 5.5 && fastRes.crestCamDist <= 8.0,
        `L1 camera stays near the 7m follow distance at spawn/respawn/Crestwatch (spawn=${fastRes.startCamDist}m, respawn=${fastRes.respawnCamDist}m, crest=${fastRes.crestCamDist}m)`
      );
      check(
        fastRes.maxSlabTop > 0 && fastRes.maxSlabTop <= 0.15,
        `L1 UmbralBand_Slab height <= 0.15m (no 0.22m clip; got ${fastRes.maxSlabTop}m)`
      );
      check(
        fastRes.openExp.every(v => v > 0.62) && fastRes.holdWEnd.state === 'play' && fastRes.holdWEnd.zLocal >= 52 && fastRes.holdWEnd.status === 'lamp' && fastRes.holdWEnd.minMeter >= 80,
        `L1 opening corridor sunlit at start (grounded L1: startF 0.08, jumps brook+log, opens latch) and holding W reaches the next lamp alive (exp=${JSON.stringify(fastRes.openExp)}, holdW=${JSON.stringify(fastRes.holdWEnd)})`
      );
      check(
        !/rest at the lamp/i.test(fastRes.midCorridorPrompt || '') && !fastRes.midCorridorArrow,
        `Mid-corridor in sun far from lamps hides 'Rest at the lamp (E) to skip' prompt & arrow (prompt='${fastRes.midCorridorPrompt}', arrow=${fastRes.midCorridorArrow})`
      );
      await page.close();
    }

    // =========================================================================
    // 3. ?norender mode: 0 draw calls until renderOnce()
    // =========================================================================
    console.log('\n--- 3. ?norender mode: 0 draw calls until renderOnce() ---');
    {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      attachListeners(page, 'norender');
      await page.goto(`${srv.url}?norender&autoplay&q=low&level=v7-first-light`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!window.__game, { timeout: 60000 });

      const nrRes = await page.evaluate(async () => {
        const hasStep = 'step' in __game;
        const hasRenderOnce = typeof __game.renderOnce === 'function';
        __game.hideCard();
        const t0 = __game.clockT;
        await new Promise(resolve => {
          let f = 0;
          function tick() { if (++f >= 6) resolve(); else requestAnimationFrame(tick); }
          requestAnimationFrame(tick);
        });
        const dClock = __game.clockT - t0;
        const callsBefore = __game.info().calls;
        const statsCallsBefore = __game.fpsStats.calls;
        const once = __game.renderOnce();
        const callsAfter = __game.info().calls;
        return { hasStep, hasRenderOnce, dClock, callsBefore, statsCallsBefore, once, callsAfter };
      });
      check(!nrRes.hasStep && nrRes.hasRenderOnce, `?norender exposes __game.renderOnce and keeps step absent`);
      check(nrRes.dClock > 0 && nrRes.callsBefore === 0 && nrRes.statsCallsBefore === 0, `?norender runs sim loop with 0 draw calls (${JSON.stringify({ dClock: +nrRes.dClock.toFixed(3), callsBefore: nrRes.callsBefore })})`);
      check(nrRes.once.calls > 0 && nrRes.callsAfter === nrRes.once.calls, `__game.renderOnce() draws exactly one frame (calls=${nrRes.once.calls}, tris=${nrRes.once.tris})`);
      await page.close();
    }

    // =========================================================================
    // 4. Combined ?fast&norender mode
    // =========================================================================
    console.log('\n--- 4. Combined ?fast&norender mode ---');
    {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      attachListeners(page, 'fast+norender');
      await page.goto(`${srv.url}?fast&norender&autoplay&q=low&level=v7-first-light`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!window.__game, { timeout: 60000 });

      const both = await page.evaluate(() => {
        __game.hideCard();
        const t0 = __game.clockT;
        __game.step(1 / 60, 30);
        const dClock = __game.clockT - t0;
        const callsBefore = __game.info().calls;
        const once = __game.renderOnce();
        return { dClock, callsBefore, onceCalls: once.calls };
      });
      check(Math.abs(both.dClock - 0.5) < 1e-6 && both.callsBefore === 0 && both.onceCalls > 0, `?fast&norender advances deterministically with 0 draw calls until renderOnce (${JSON.stringify(both)})`);
      await page.close();
    }

    // B1: ?capture uses a mesh/cyl camera ray; lamp/shrine props must not pull the camera in
    {
      console.log('\n--- 5b. ?capture L1 camera clearance at shrine and Crestwatch ---');
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      attachListeners(page, 'capture-cam');
      await page.goto(`${srv.url}?capture&autoplay&q=high&level=v7-first-light`, { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => !!(window.__game && __game.frame), { timeout: 60000 });
      const cap = await page.evaluate(() => {
        const G = __game;
        const actual = () => { const c = G.cam.pos, q = G.P.pos; return +Math.hypot(c.x - q.x, c.y - (q.y + 1.0), c.z - q.z).toFixed(2); };
        G.hideCard(); G.frame(45, true);
        const spawn = actual();
        G.respawn(); G.hideCard(); G.frame(45, true);
        const respawn = actual();
        const oz = G.world.def.origin[1] || 0;
        const gy = G.findGround(21000, oz + 212, 80);
        G.teleport(21000, gy + 0.1, oz + 212); G.yaw = Math.PI;
        for (let i = 0; i < 40; i++) { G.teleport(21000, gy + 0.1, oz + 212); G.P.vel.set(0, 0, 0); G.frame(1, true); }
        return { spawn, respawn, crest: actual() };
      });
      check(
        cap.spawn >= 5.5 && cap.respawn >= 5.5 && cap.crest >= 5.5,
        `?capture L1 camera stays near follow distance (spawn=${cap.spawn}m, respawn=${cap.respawn}m, crest=${cap.crest}m)`
      );
      await page.close();
    }

    check(audioWarnings.length === 0, `Zero AudioContext 'not allowed to start' warnings (${audioWarnings.length})`);
    check(allPageErrors.length === 0, `Zero pageerrors (${allPageErrors.length})`);
    check(allConsoleErrors.length === 0, `Zero console errors (${allConsoleErrors.length})`);
    if (audioWarnings.length) console.error('Audio warnings:', audioWarnings);
    if (allPageErrors.length) console.error('Page errors:', allPageErrors);
    if (allConsoleErrors.length) console.error('Console errors:', allConsoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    console.error('RESULT: FAIL');
    process.exit(1);
  }
  console.log('RESULT: PASS');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
