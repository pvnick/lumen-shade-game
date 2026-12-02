#!/usr/bin/env node
// Finding #2 regression test under 20x CPU throttle:
//   - Scenario A (early click during art load): clicking #playBtn while art packs are loading under 20x throttle
//     must clear #artLoadNote, hide #start, and enter Level 1 with zero errors / AudioContext warnings.
//   - Scenario B (post-load click): after boot finishes under 20x throttle, #artLoadNote must clear,
//     AudioContext must remain uncreated before gesture, and clicking #playBtn under 20x throttle must
//     hide #start and enter Level 1 promptly.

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

function serve(rootDir, opts = {}) {
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = clean === '/' ? '/index.html' : clean;
    const fp = path.join(rootDir, rel);
    if (!fp.startsWith(rootDir) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const send = () => {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    };
    if (opts.getGlbDelay && opts.getGlbDelay() > 0 && fp.endsWith('.glb')) {
      setTimeout(send, opts.getGlbDelay());
    } else {
      send();
    }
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
const THROTTLE = +(process.env.TITLE_THROTTLE || 20);

async function main() {
  let glbDelayMs = 0;
  const srv = await serve(ROOT, { getGlbDelay: () => glbDelayMs });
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

  const pageErrors = [], consoleErrors = [], audioWarnings = [];
  const attach = (page, tag) => {
    page.on('pageerror', e => pageErrors.push(`${tag}: ${e.message}`));
    page.on('console', m => {
      const t = m.text();
      if (m.type() === 'error') consoleErrors.push(`${tag}: ${t}`);
      if (/AudioContext.*not allowed to start/i.test(t)) audioWarnings.push(`${tag}: ${t}`);
    });
  };

  try {
    // =========================================================================
    // Scenario A: Early Play click DURING art loading at 20x CPU throttle
    // =========================================================================
    console.log(`\n--- Scenario A: Early Play click during art loading (${THROTTLE}x CPU throttle) ---`);
    {
      glbDelayMs = 1500; // simulate real network latency on GLB packs so Play click definitely lands mid-load
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attach(page, 'early20x');
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

      const t0 = Date.now();
      await page.goto(srv.url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForSelector('#playBtn', { state: 'visible', timeout: 30000 });

      // Wait until artLoadNote is present (proving main.js is actively inside loadArt())
      await page.waitForFunction(() => !!document.getElementById('artLoadNote'), { timeout: 60000 });
      const beforeClick = await page.evaluate(() => ({
        note: !!document.getElementById('artLoadNote'),
        game: !!window.__game,
        verStart: document.getElementById('verStart')?.textContent || '',
      }));
      const tClick0 = Date.now();
      await page.click('#playBtn', { timeout: 15000 });
      const clickMs = Date.now() - tClick0;

      // Wait for boot to complete and transition into Level 1
      await page.waitForFunction(() => !!(window.__game && __game.state === 'play'), { timeout: 90000 });
      const totalMs = Date.now() - t0;
      const after = await page.evaluate(() => ({
        note: !!document.getElementById('artLoadNote'),
        startHidden: document.getElementById('start')?.classList.contains('hidden') || getComputedStyle(document.getElementById('start')).display === 'none',
        state: __game.state,
        level: __game.level,
        verStart: document.getElementById('verStart')?.textContent || '',
      }));
      check(beforeClick.note && !beforeClick.game && clickMs < 15000, `Early #playBtn click succeeded during art load under ${THROTTLE}x throttle in ${clickMs}ms (before=${JSON.stringify(beforeClick)})`);
      check(!after.note && after.startHidden && after.state === 'play' && after.level === 1, `Early click clears #artLoadNote, hides #start, enters L1 in ${(totalMs / 1000).toFixed(1)}s (${JSON.stringify(after)})`);
      check(after.verStart === expectVer, `Title version matches game/version.js ('${after.verStart}' === '${expectVer}')`);
      await page.close();
      glbDelayMs = 0;
    }

    // =========================================================================
    // Scenario B: Post-load Play click AFTER art loading at 20x CPU throttle
    // =========================================================================
    console.log(`\n--- Scenario B: Post-load Play click after art loading (${THROTTLE}x CPU throttle) ---`);
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attach(page, 'post20x');
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

      const t0 = Date.now();
      await page.goto(srv.url, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForFunction(() => !!(window.__game && !document.getElementById('artLoadNote')), { timeout: 90000 });
      const loadMs = Date.now() - t0;

      // Let the title sit idle for 2 s under 20x throttle to ensure the rAF loop does not starve clicks
      await page.waitForTimeout(2000);
      const before = await page.evaluate(() => ({
        note: !!document.getElementById('artLoadNote'),
        startDisplay: getComputedStyle(document.getElementById('start')).display,
        state: __game.state,
        ctxState: __game.music.ctxState,
        calls: __game.info().calls,
        verStart: document.getElementById('verStart')?.textContent || '',
      }));
      check(!before.note && before.startDisplay === 'flex' && before.state === 'start', `Title clears #artLoadNote and stays interactive after ${(loadMs / 1000).toFixed(1)}s at ${THROTTLE}x throttle (${JSON.stringify(before)})`);
      check(before.ctxState === 'none', `AudioContext not created before Play gesture at ${THROTTLE}x throttle (ctxState='${before.ctxState}')`);
      check(before.calls === 0, `Title screen does not waste 3D draw calls behind #start (calls=${before.calls})`);
      check(before.verStart === expectVer, `Post-load title version matches game/version.js ('${before.verStart}' === '${expectVer}')`);

      const tClick0 = Date.now();
      await page.click('#playBtn', { timeout: 15000 });
      await page.waitForFunction(() => __game.state === 'play', { timeout: 25000 });
      const clickMs = Date.now() - tClick0;
      const after = await page.evaluate(() => ({
        startHidden: document.getElementById('start')?.classList.contains('hidden') || getComputedStyle(document.getElementById('start')).display === 'none',
        state: __game.state,
        level: __game.level,
        note: !!document.getElementById('artLoadNote'),
      }));
      check(after.startHidden && after.state === 'play' && after.level === 1 && !after.note, `Post-load #playBtn click works under ${THROTTLE}x throttle in ${clickMs}ms (${JSON.stringify(after)})`);
      await page.close();
    }

    check(audioWarnings.length === 0, `Zero AudioContext 'not allowed to start' warnings (${audioWarnings.length})`);
    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length})`);
    if (audioWarnings.length) console.error('Audio warnings:', audioWarnings);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Console errors:', consoleErrors);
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
