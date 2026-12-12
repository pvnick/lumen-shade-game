// Camera capture: gameplay camera at start, Spine Hollow (+ wall-side look), each gate, from a main.js or a URL.
// Usage: node scripts/capture-camera.mjs (--main=<main.js> | --url=<url>) --out=<dir> --prefix=<name> [--phone=portrait|landscape]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const remote = arg('url', '');
const mainJs = remote ? '' : path.resolve(arg('main'));
const out = path.resolve(arg('out', '/tmp/cam'));
const prefix = arg('prefix', 'cam');
const phone = arg('phone', '');
const only = arg('only', '');
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = remote || 'http://127.0.0.1:' + srv.address().port + '/';
const browser = await launch('camera');
const errs = []; const bad = []; const stats = {};
// yaw PI = looking north (camera south of Foto); x/z are level-local
const SPOTS = [
  { id: '1-start', x: 0, z: 4, f: 0.08, yaw: Math.PI },
  { id: '2-spine', x: -2.5, z: 108, f: 0.3, yaw: Math.PI },
  { id: '3-spine-wall', x: -2.5, z: 108, f: 0.3, yaw: Math.PI / 2 },
  { id: '4-gate1', x: 0, z: 58, f: 0.2, yaw: Math.PI },
  { id: '5-gate2', x: 0, z: 194, f: 0.2, yaw: Math.PI },
  { id: '6-gate3', x: 0, z: 241, f: 0.3, yaw: Math.PI },
].filter((s) => !only || only.split(',').includes(s.id));
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.setViewport(phone === 'portrait' ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : phone === 'landscape' ? { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto(url + '?capture&autoplay&level=1&intro=0&q=' + (phone ? 'mobile' : 'high'), { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world && window.__game.frame', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); });
  for (const s of SPOTS) {
    await page.evaluate((s) => {
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
      const hide = () => document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden'));
      hide();
      G.teleport(OX + s.x, G.groundAt(OX + s.x, OZ + s.z) + 0.05, OZ + s.z);
      G.P.vel.set(0, 0, 0); G.P.face = s.yaw - Math.PI; G.yaw = s.yaw; G.pitch = 0.2;
      G.setTime(s.f); G.meter = 100;
      for (let i = 0; i < 90; i += 3) { G.frame(3, false); G.frame(0, true); G.setTime(s.f); G.meter = 100; G.yaw = s.yaw; }
      hide();
      G.frame(1, true);
    }, s);
    await new Promise((r) => setTimeout(r, 300));
    stats[s.id] = await page.evaluate((s) => {
      const G = window.__game, c = G.cam, P = G.P, [OX, OZ] = G.world.def.origin;
      const d = Math.hypot(c.pos.x - P.pos.x, c.pos.y - (P.pos.y + 1), c.pos.z - P.pos.z);
      return { follow: +d.toFixed(2), height: +(c.pos.y - P.pos.y).toFixed(2), camLocal: [+(c.pos.x - OX).toFixed(2), +c.pos.z.toFixed(2) - OZ], dist: c.dist, calls: G.info().calls };
    }, s);
    await page.screenshot({ path: path.join(out, prefix + '-' + s.id + '.png'), type: 'png' });
    console.log('[camera]', prefix, s.id, JSON.stringify(stats[s.id]));
  }
} finally {
  await browser.close();
  srv.close();
}
console.log('CAMERA_STATS ' + JSON.stringify(stats));
console.log('CAMERA_ERRORS ' + JSON.stringify(errs.slice(0, 10)));
console.log('CAMERA_404 ' + JSON.stringify(bad.slice(0, 20)));
