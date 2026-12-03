#!/usr/bin/env node
// v7.1.1 HUD layout: #trigPrompt, #goalCallout, #lvlToast, top buttons, meter, and #tRest vs #dist
// must not overlap on desktop, Pixel 7, and iPhone 14 (portrait and landscape).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = (() => {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('no playwright-core');
})();
const ROOT = path.resolve('game');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const clean = decodeURIComponent((req.url || '/').split('?')[0]);
  const fp = path.join(ROOT, clean === '/' ? '/index.html' : clean);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
let fails = 0;
const check = (c, m) => { if (c) console.log(`PASS: ${m}`); else { fails++; console.error(`FAIL: ${m}`); } };
const overlap = (a, b) => a && b && a.vis && b.vis && !(a.r[2] <= b.r[0] + 0.5 || b.r[2] <= a.r[0] + 0.5 || a.r[3] <= b.r[1] + 0.5 || b.r[3] <= a.r[1] + 0.5);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });

const VIEWPORTS = [
  { name: 'desktop-1280', opts: { viewport: { width: 1280, height: 720 } }, q: 'high', touch: false },
  { name: 'desktop-1440', opts: { viewport: { width: 1440, height: 900 } }, q: 'high', touch: false },
  { name: 'pixel7-portrait', opts: { ...devices['Pixel 7'] }, q: 'mobile', touch: true },
  { name: 'pixel7-landscape', opts: { ...devices['Pixel 7 landscape'] }, q: 'mobile', touch: true },
  { name: 'iphone14-portrait', opts: { ...devices['iPhone 14'] }, q: 'mobile', touch: true },
  { name: 'iphone14-landscape', opts: { ...devices['iPhone 14 landscape'] }, q: 'mobile', touch: true },
];

const PAIRS = [
  ['trigPrompt', 'goalCallout'],
  ['trigPrompt', 'meterWrap'],
  ['trigPrompt', 'tRestart'],
  ['trigPrompt', 'tQual'],
  ['trigPrompt', 'tMenu'],
  ['lvlToast', 'tRestart'],
  ['lvlToast', 'tQual'],
  ['lvlToast', 'tMenu'],
  ['lvlToast', 'meterWrap'],
  ['tRest', 'dist'],
  ['tJump', 'dist'],
  ['evLine', 'lvlToast'],
  ['evLine', 'goalCallout'],
];

try {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext(vp.opts);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(`${url}?fast&autoplay&q=${vp.q}&level=v7-first-light`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!(window.__game && __game.step), null, { timeout: 90000 });
    const info = await page.evaluate((isTouch) => {
      const G = __game;
      G.enter(1); G.hideCard(); G.step(1 / 60, 30);
      const toast = document.getElementById('lvlToast');
      toast.textContent = 'Level 1 · Tutorial · First Light';
      toast.classList.remove('hidden');
      const goal = document.getElementById('goalCallout');
      if (goal) { goal.textContent = 'Goal: Reach the First Bloom (248 m)'; goal.classList.remove('hidden'); goal.style.opacity = '1'; }
      const tp = document.getElementById('trigPrompt');
      const title = document.getElementById('trigPromptTitle');
      const text = document.getElementById('trigPromptText');
      if (title) title.textContent = 'Violet Sun';
      if (text) text.textContent = 'The violet sun drinks the open ground. Shelter behind the stone, then go.';
      if (tp) tp.classList.remove('hidden');
      const dist = document.getElementById('dist');
      if (dist) {
        dist.textContent = isTouch
          ? 'The Elder Canopy · First Bloom: 304 m · Menu for levels'
          : 'The Elder Canopy · First Bloom: 304 m · R: restart · L: levels';
        dist.classList.remove('hidden');
      }
      // L1 start typic: "Next: window in 3 min · tap Rest to wait" must clear the level toast (N4).
      const ev = document.getElementById('evLine');
      if (ev) {
        ev.textContent = isTouch
          ? 'Next: window in 3 min · tap Rest to wait'
          : 'Next: window in 3 min · hold E to wait';
        ev.classList.remove('hidden');
        ev.style.display = 'block';
        ev.style.opacity = '1';
      }
      const ids = ['trigPrompt', 'goalCallout', 'lvlToast', 'meterWrap', 'status', 'music', 'ver', 'tRestart', 'tQual', 'tMenu', 'tRest', 'tJump', 'dist', 'sunDial', 'evLine'];
      const o = {};
      for (const id of ids) {
        const e = document.getElementById(id);
        if (!e) { o[id] = { vis: false, r: [0, 0, 0, 0] }; continue; }
        const cs = getComputedStyle(e);
        const b = e.getBoundingClientRect();
        const vis = !e.classList.contains('hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05 && b.width > 1 && b.height > 1;
        o[id] = { vis, r: [b.left, b.top, b.right, b.bottom].map(v => +v.toFixed(1)), t: (e.textContent || '').slice(0, 40) };
      }
      return o;
    }, vp.touch);
    const hits = [];
    for (const [a, b] of PAIRS) {
      if (!vp.touch && (a.startsWith('t') || b.startsWith('t')) && a !== 'trigPrompt' && a !== 'lvlToast') continue;
      // desktop has no touch buttons
      if (!vp.touch && (['tRestart', 'tQual', 'tMenu', 'tRest', 'tJump'].includes(a) || ['tRestart', 'tQual', 'tMenu', 'tRest', 'tJump'].includes(b))) continue;
      if (overlap(info[a], info[b])) hits.push(`${a}~${b}`);
    }
    check(hits.length === 0, `${vp.name} HUD zero overlap (${hits.join(', ') || 'none'}; prompt=${JSON.stringify(info.trigPrompt?.r)}, goal=${JSON.stringify(info.goalCallout?.r)}, toast=${JSON.stringify(info.lvlToast?.r)}, evLine=${JSON.stringify(info.evLine?.r)}, meter=${JSON.stringify(info.meterWrap?.r)}, rest=${JSON.stringify(info.tRest?.r)}, dist=${JSON.stringify(info.dist?.r)})`);
    check(errs.length === 0, `${vp.name} zero pageerrors (${errs.length})`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(fails ? 1 : 0);
