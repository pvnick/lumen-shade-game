// Flicker capture: consecutive frames at Level 1 spots (capture mode, fixed 1/30 s steps) + a flicker metric.
// Modes per spot: still (Foto and camera still), orbit (camera yaw sweeps), walk (Foto walks north, camera orbits slowly),
// slide (a shutter switch flips and its block slides, camera still). The sun clock runs at game rate (1/30 s per frame)
// unless --time=frozen; the turning sun is what exposed the fence/gate shadow flicker.
// Usage: node scripts/capture-flicker.mjs (--main=<main.js> | --url=<url>) --out=<dir> [--phone=portrait] [--q=high|low|mobile]
//        [--spots=id,id] [--modes=still,orbit,walk] [--frames=12] [--sweep] [--time=run|frozen]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const remote = arg('url', '');
const mainJs = remote ? '' : path.resolve(arg('main', path.join(gameDir, 'main.js')));
const out = path.resolve(arg('out', '/tmp/flicker'));
const phone = arg('phone', '');
const q = arg('q', phone ? 'mobile' : 'high');
const FRAMES = +arg('frames', 12);
const modesWanted = arg('modes', 'still,orbit,walk').split(',');
const sweep = process.argv.includes('--sweep');
const timeRun = arg('time', 'run') !== 'frozen';
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = remote || 'http://127.0.0.1:' + srv.address().port + '/';
// x/z level-local; yaw PI = camera south of Foto looking north
let SPOTS = [
  { id: 'fence-start', x: 4.5, z: 10, f: 0.12, yaw: Math.PI * 0.62 },
  { id: 'gate1', x: 0, z: 52, f: 0.2, yaw: Math.PI },
  { id: 'gate2', x: 0, z: 188, f: 0.2, yaw: Math.PI },
  { id: 'gate3', x: 0, z: 236, f: 0.3, yaw: Math.PI },
  { id: 'ground-start', x: 0, z: 4, f: 0.08, yaw: Math.PI },
  { id: 'ground-spine', x: -2.5, z: 108, f: 0.3, yaw: Math.PI },
  { id: 'shutter3', x: 1.0, z: 224, f: 0.3, yaw: Math.PI * 1.15, sw: 5 },
  { id: 'shutter2', x: 3.0, z: 180, f: 0.25, yaw: Math.PI * 1.1, sw: 2 },
  { id: 'shutter3-side', x: -0.5, z: 223, f: 0.2, yaw: Math.PI * 1.12, sw: 5 },
  { id: 'shutter2-side', x: 1.0, z: 181, f: 0.2, yaw: Math.PI * 1.25, sw: 2 },
];
if (sweep) { SPOTS = []; for (let z = 0; z <= 245; z += 15) SPOTS.push({ id: 'z' + z, x: 0, z, f: 0.2, yaw: Math.PI }); }
const only = arg('spots', '');
if (only) SPOTS = SPOTS.filter((s) => only.split(',').includes(s.id));
const browser = await launch('flicker');
const errs = []; const bad = []; const rows = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.setViewport(phone === 'portrait' ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto(url + '?capture&autoplay&level=1&intro=0&q=' + q, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world && window.__game.frame', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); document.querySelectorAll('#hud,#tutHint,#tutSub,#tutStuck,#lvlCard,#lvlToast,#goalCallout,#tutObj,#touch,#fpsOverlay').forEach((e) => (e.style.visibility = 'hidden')); });
  for (const s of SPOTS) {
    for (const mode of modesWanted) {
      if (mode === 'slide' && s.sw == null) continue;
      await page.evaluate((s) => {
        const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
        if (s.sw != null) W.sw[s.sw] = 0;
        G.teleport(OX + s.x, G.groundAt(OX + s.x, OZ + s.z) + 0.05, OZ + s.z);
        G.P.vel.set(0, 0, 0); G.P.face = s.yaw - Math.PI; G.yaw = s.yaw; G.pitch = 0.22;
        G.setTime(s.f); G.meter = 100;
        for (let i = 0; i < 60; i += 3) { G.frame(3, false); G.setTime(s.f); G.meter = 100; G.yaw = s.yaw; G.P.vel.set(0, 0, 0); G.teleport(OX + s.x, G.groundAt(OX + s.x, OZ + s.z) + 0.05, OZ + s.z); }
        G.frame(1, true);
      }, s);
      if (mode === 'walk') await page.keyboard.down('KeyW');
      const dir = path.join(out, s.id + '-' + mode);
      fs.mkdirSync(dir, { recursive: true });
      for (let i = 0; i < FRAMES; i++) {
        await page.evaluate((s, mode, i, timeRun) => {
          const G = window.__game, W = G.world;
          if (mode === 'slide' && i === 1) W.sw[s.sw] = 1;
          if (mode === 'orbit') G.yaw = s.yaw + i * 0.012;
          if (mode === 'walk') G.yaw = s.yaw + i * 0.006;
          if (mode === 'still' || mode === 'orbit' || mode === 'slide') G.P.vel.set(0, 0, 0);
          G.setTime(timeRun ? s.f + (i / 30) / (W.day || 160) : s.f); G.meter = 100;
          G.frame(1, true);
        }, s, mode, i, timeRun);
        await page.screenshot({ path: path.join(dir, String(i).padStart(3, '0') + '.png'), type: 'png' });
      }
      if (mode === 'walk') await page.keyboard.up('KeyW');
      console.log('[flicker]', s.id, mode, 'done');
    }
  }
} finally {
  await browser.close();
  srv.close();
}
console.log('FLICKER_ERRORS ' + JSON.stringify(errs.slice(0, 10)));
console.log('FLICKER_404 ' + JSON.stringify(bad.slice(0, 20)));
