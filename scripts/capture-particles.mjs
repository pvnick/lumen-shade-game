// Particle capture: three moments (start meadow, lamp-lit spot by the beam, death in deep shade) from a chosen main.js.
// Usage: node scripts/capture-particles.mjs --main=<main.js> --out=<dir> --prefix=<name> [--q=high] [--phone=1]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const remote = arg('url', '');
const mainJs = remote ? '' : path.resolve(arg('main'));
const out = path.resolve(arg('out', '/tmp/particles'));
const prefix = arg('prefix', 'shot');
const q = arg('q', 'high');
const phone = arg('phone', '0') === '1';
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = remote || 'http://127.0.0.1:' + srv.address().port + '/';
const browser = await launch('particles');
const errs = []; const bad = []; const stats = {};
// fromGoal: Foto stands that many metres south of the First Bloom goal, looking north at its beam
const ALL_SPOTS = [
  { id: '1-start', z: 4, f: 0.08, warm: 300, after: 0 },
  { id: '2-beam', z: 228, f: 0.1, warm: 300, after: 0 },
  { id: '3-death', z: 10, f: 0.4, warm: 120, after: 15, die: true },
  { id: 'beam-006', fromGoal: 6, f: 0.1, warm: 240, after: 0 },
  { id: 'beam-042', fromGoal: 42, f: 0.1, warm: 240, after: 0 },
  { id: 'beam-117', fromGoal: 117, f: 0.1, warm: 240, after: 0 },
  { id: 'beam-244', fromGoal: 244, f: 0.1, warm: 240, after: 0 },
];
const only = arg('only', '');
const SPOTS = only ? ALL_SPOTS.filter((s) => only.split(',').includes(s.id)) : ALL_SPOTS.slice(0, 3);
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto(url + '?capture&autoplay&level=1&intro=0&q=' + q, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world && window.__game.frame', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); });
  for (const s of SPOTS) {
    await page.evaluate((s) => {
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
      document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden'));
      const gz = s.fromGoal != null ? W.goal.z - s.fromGoal : OZ + s.z;
      const gx = s.fromGoal != null ? W.goal.x : OX;
      G.teleport(gx, G.groundAt(gx, gz) + 0.05, gz);
      G.P.vel.set(0, 0, 0); G.P.face = 0; G.yaw = Math.PI; G.pitch = 0.2; G.dist = s.dist;
      G.setTime(s.f); G.meter = 100;
      const run = (n) => { for (let i = 0; i < n; i += 3) { G.frame(Math.min(3, n - i), false); G.frame(0, true); } };
      run(s.warm);
      G.setTime(s.f); G.meter = 100;
      document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden'));
      if (s.die) { G.die('shade'); run(s.after); }
      const dd = document.getElementById('dead'); if (dd) dd.style.display = 'none';
      G.frame(1, true);
    }, { ...s, dist: Number(arg('dist', '8.2')) });
    await new Promise((r) => setTimeout(r, 300));
    stats[s.id] = await page.evaluate(() => { const G = window.__game; const i = G.info(); return { calls: i.calls, tris: i.tris, particles: G.particles || null, q: G.quality }; });
    await page.screenshot({ path: path.join(out, prefix + '-' + s.id + '.png'), type: 'png' });
    console.log('[particles]', prefix, s.id, JSON.stringify(stats[s.id]));
  }
} finally {
  await browser.close();
  srv.close();
}
console.log('PARTICLES_STATS ' + JSON.stringify(stats));
console.log('PARTICLES_ERRORS ' + JSON.stringify(errs.slice(0, 10)));
console.log('PARTICLES_404 ' + JSON.stringify(bad.slice(0, 20)));
