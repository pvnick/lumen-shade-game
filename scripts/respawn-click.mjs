// Respawn button check: after a death, #respawnBtn must have a real rect and a real click / tap must respawn Foto.
// Three ways: puppeteer page.click, a raw mouse click at the button's centre (desktop), and a touch tap (phone).
// Usage: node scripts/respawn-click.mjs [--url=<url> | --main=<main.js>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const remote = arg('url', '');
const mainJs = remote ? '' : path.resolve(arg('main', path.join(gameDir, 'main.js')));
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = remote || 'http://127.0.0.1:' + srv.address().port + '/';
const browser = await launch('respawn');
const results = [];
async function one(mode) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const phone = mode === 'tap';
  await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto(url + '?autoplay&level=1&intro=0&q=low', { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.world && window.__game.state', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; G.hideCard?.(); if (G.state !== 'play') G.start?.(); });
  await page.waitForFunction('window.__game.state === "play"', { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => window.__game.die('shade'));
  await page.waitForFunction(() => { const b = document.getElementById('respawnBtn'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, { timeout: 15000 }).catch(() => {});
  const rect = await page.evaluate(() => { const r = document.getElementById('respawnBtn').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const before = await page.evaluate(() => window.__game.state);
  if (mode === 'page.click') await page.click('#respawnBtn');
  else if (mode === 'mouse') { await page.mouse.move(rect.x + rect.w / 2, rect.y + rect.h / 2); await page.mouse.down(); await page.mouse.up(); }
  else await page.touchscreen.tap(rect.x + rect.w / 2, rect.y + rect.h / 2);
  await page.waitForFunction('window.__game.state === "play"', { timeout: 8000 }).catch(() => {});
  const after = await page.evaluate(() => window.__game.state);
  const r = { mode, rect, before, after, pass: before === 'dead' && after === 'play' && rect.w > 0 && rect.h > 0, errs: errs.slice(0, 3) };
  results.push(r);
  console.log('[respawn]', JSON.stringify(r));
  await ctx.close();
}
try {
  for (const m of ['page.click', 'mouse', 'tap']) await one(m);
} finally {
  await browser.close();
  srv.close();
}
const pass = results.length === 3 && results.every((r) => r.pass);
console.log('RESPAWN_SUMMARY ' + JSON.stringify({ pass, results: results.map((r) => [r.mode, r.pass]) }));
process.exit(pass ? 0 : 1);
