#!/usr/bin/env node
// Solver + headless-load check (v7 default; pass --legacy or LEGACY=1 for legacy ?legacy levels 1..5).
// Verifies:
//   - Headless load with zero pageerrors / console errors
//   - On-screen version stamp matches LUMEN_EXPECT_VER (default from game/version.js: LUMEN_VERSION · LUMEN_SHA)
//   - Every level solves with {} and {margin:25}; negative cases ({wait:false}, {wait:false,speed:9}, {act:false} where acts exist, and naive rush) fail.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { LUMEN_VERSION, LUMEN_SHA } from '../game/version.js';
import { V7_LEVELS } from '../game/levels-v7.js';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();
const GAME_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../game');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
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
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

const LEGACY = process.argv.includes('--legacy') || process.env.LEGACY === '1';
const LEGACY_EXTRA = {
  1: [{ tEnd: 0.55 * 160 }],
  2: [{ act: false }],
  3: [{ act: false }],
  4: [{ act: false }],
  5: [{ ban: ['Ane'] }, { ban: ['Aw'], tEnd: 0.4 * 160 }],
};
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const defaultVerStr = LUMEN_SHA && LUMEN_SHA !== 'dev' ? `${LUMEN_VERSION} · ${LUMEN_SHA}` : LUMEN_VERSION;
const expectVerRe = process.env.LUMEN_EXPECT_VER ? new RegExp(process.env.LUMEN_EXPECT_VER) : new RegExp('^' + escRe(defaultVerStr) + '$');

let fail = 0;
const { server, url } = await startServer(GAME_DIR);
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'],
});

// Headless load of start screen
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(url + `?capture&autoplay&q=low${LEGACY ? '&legacy' : ''}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.frame', { timeout: 90000 });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const ver = document.getElementById('verStart')?.textContent
      || document.getElementById('ver')?.textContent || '';
    return { ver, state: window.__game && window.__game.state };
  });
  const unique = [...new Set(errs)];
  if (unique.length) { fail++; console.log('HEADLESS_LOAD_ERRORS', unique); }
  else console.log('HEADLESS_LOAD_OK', JSON.stringify(info));
  if (!expectVerRe.test(info.ver)) {
    fail++;
    console.log('HEADLESS_LOAD_STAMP_FAIL', info.ver, 'expected', expectVerRe);
  } else {
    console.log('HEADLESS_LOAD_STAMP_OK', info.ver);
  }
  await page.close();
}

const levels = LEGACY ? [1, 2, 3, 4, 5] : V7_LEVELS.map((_, i) => i + 1);
for (const lvl of levels) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(url + `?capture&autoplay&q=low${LEGACY ? '&legacy' : ''}&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.solve', { timeout: 60000 });
  const hasActs = await page.evaluate(() => !!(window.__game.world.nav && window.__game.world.nav.nodes.some(n => n.act)));
  const extra = LEGACY ? (LEGACY_EXTRA[lvl] || []) : (hasActs ? [{ act: false }] : []);
  const opts = [{}, { margin: 25 }, { wait: false }, { wait: false, speed: 9 }, ...extra];
  for (const o of opts) {
    const r = await page.evaluate(({ l, o }) => __game.solve(+l, o), { l: lvl, o });
    const mustSolve = Object.keys(o).length === 0 || (!!o.margin && Object.keys(o).length === 1);
    const ok = !r.err && r.ok === mustSolve;
    if (!ok) fail++;
    console.log((ok ? 'OK  ' : 'FAIL'), 'L' + lvl, JSON.stringify(o), JSON.stringify({ ok: r.ok, exp: r.expansions, ms: r.ms, end: r.tEndF, minM: r.minMeter, err: r.err }));
  }
  const nv = await page.evaluate(l => __game.naive(+l), lvl);
  const naiveOk = !nv.err && !/reaches the goal/.test(nv.rush && nv.rush.result || '');
  if (!naiveOk) fail++;
  console.log((naiveOk ? 'OK  ' : 'FAIL'), 'L' + lvl, 'NAIVE', JSON.stringify(nv.rush ? { result: nv.rush.result } : nv));
  if (errs.length) { fail++; console.log('ERRS L' + lvl, errs.slice(0, 6)); }
  await page.close();
}
await browser.close();
server.close();
console.log(fail ? 'SOLVER RESULT FAIL ' + fail : 'SOLVER RESULT PASS');
process.exit(fail ? 1 : 0);
