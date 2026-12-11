// Normal gameplay-camera Level 1 screenshots (default follow camera: pitch 0.20, dist 7, facing north) + draw stats.
// Usage: node scripts/capture-l1-gameplay.mjs --out=<dir> [--prefix=shot] [--query=extra&params]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const out = path.resolve(arg('out', '/tmp/l1-gameplay'));
const prefix = arg('prefix', 'shot');
const extra = arg('query', '');
const base = arg('url', '');
fs.mkdirSync(out, { recursive: true });

export const GAMEPLAY_SPOTS = [
  { id: '1-start', z: 4, f: 0.08 },
  { id: '2-mid', z: 120, f: 0.4 },
  { id: '3-goal', z: 228, f: 0.3 },
  { id: '4-bloom', z: 242, f: 0.3 },
];

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm' };
let srv = null;
let url = base;
if (!url) {
  const root = path.resolve(gameDir, '..');
  srv = http.createServer((req, res) => {
    const p = decodeURIComponent((req.url || '/').split('?')[0]);
    const full = p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
    if (!full.startsWith(gameDir) && !full.startsWith(root)) { res.writeHead(403); res.end(); return; }
    fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  url = 'http://127.0.0.1:' + srv.address().port + '/';
}
const browser = await launch('gameplay');
const errs = [];
const bad = [];
const stats = {};
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(url + '?autoplay&level=1&q=high&intro=0' + (extra ? '&' + extra : ''), { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); });
  await new Promise((r) => setTimeout(r, 5000));
  for (const s of GAMEPLAY_SPOTS) {
    await page.evaluate((s) => {
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
      const x = OX, z = OZ + s.z;
      document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden'));
      G.teleport(x, G.groundAt(x, z) + 0.05, z);
      G.P.vel.set(0, 0, 0);
      G.P.face = 0;
      G.yaw = Math.PI; G.pitch = 0.2; G.dist = 7;
      G.setTime(s.f); G.meter = 100; G.sim(0.6); G.setTime(s.f);
    }, s);
    await new Promise((r) => setTimeout(r, 2500));
    await page.evaluate((s) => { window.__game.setTime(s.f); window.__game.meter = 100; document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden')); }, s);
    await new Promise((r) => setTimeout(r, 700));
    stats[s.id] = await page.evaluate(() => {
      const G = window.__game, T = G.world && G.world.skyTemple, c = G.K && G.K.camera;
      const r = (v) => v ? [+v.x.toFixed(1), +v.y.toFixed(1), +v.z.toFixed(1)] : null;
      return { ...G.info(), temple: T ? r(T.root.getAbsolutePosition()) : null, cam: c ? r(c.globalPosition || c.position) : null, foto: r(G.P.pos), templeOn: T ? T.body.isEnabled() && T.body.isVisible : null };
    });
    await page.screenshot({ path: path.join(out, prefix + '-' + s.id + '.jpg'), type: 'jpeg', quality: 88 });
    console.log('[gameplay]', prefix, s.id, JSON.stringify(stats[s.id]));
  }
  stats.temple = await page.evaluate(() => (window.__game.world && window.__game.world.skyTemple && window.__game.world.skyTemple.stats) || null);
} finally {
  await browser.close();
  if (srv) srv.close();
}
console.log('GAMEPLAY_STATS ' + JSON.stringify(stats));
console.log('GAMEPLAY_ERRORS ' + JSON.stringify(errs.slice(0, 10)));
console.log('GAMEPLAY_404 ' + JSON.stringify(bad.slice(0, 20)));
