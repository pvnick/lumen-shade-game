// Default-camera Level 1 views with the HUD on (capture mode, deterministic): start + points along the main walk.
// Used for sky-card placement and beam-removal before/after shots.
// Usage: node scripts/capture-l1-views.mjs --main=<main.js> --out=<dir> [--prefix=shot] [--phone=portrait] [--q=high|mobile]
//        [--spots=start,walk40,mid120,walk200]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const mainJs = path.resolve(arg('main', path.join(gameDir, 'main.js')));
const out = path.resolve(arg('out', '/tmp/l1-views'));
const prefix = arg('prefix', 'shot');
const phone = arg('phone', '');
const q = arg('q', phone ? 'mobile' : 'high');
const hide = arg('hide', ''); // regex of mesh names to hide (evaluation only)
fs.mkdirSync(out, { recursive: true });
let SPOTS = [
  { id: 'start', z: 4, f: 0.08 },
  { id: 'walk40', z: 40, f: 0.15 },
  { id: 'mid120', z: 120, f: 0.3 },
  { id: 'walk200', z: 200, f: 0.3 },
];
const only = arg('spots', '');
if (only) SPOTS = SPOTS.filter((s) => only.split(',').includes(s.id));
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const browser = await launch('views');
const errs = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.setViewport(phone === 'portrait' ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto('http://127.0.0.1:' + srv.address().port + '/?capture&autoplay&level=1&intro=0&q=' + q, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world && window.__game.frame', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); });
  for (const s of SPOTS) {
    const info = await page.evaluate((s, hide) => {
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
      G.teleport(OX, G.groundAt(OX, OZ + s.z) + 0.05, OZ + s.z);
      G.P.vel.set(0, 0, 0); G.P.face = 0; G.yaw = Math.PI; G.pitch = 0.2;
      for (let i = 0; i < 40; i++) { G.setTime(s.f); G.meter = 100; G.P.vel.set(0, 0, 0); G.frame(1, false); }
      if (hide) { const re = new RegExp(hide); for (const m of G.babylon.scene.meshes) if (re.test(m.name)) m.setEnabled(false); }
      G.setTime(s.f); G.frame(1, true);
      const B = G.babylon, sc = B.scene, cam = B.camera;
      const card = sc.meshes.find((m) => /temple/i.test(m.name) && /card/i.test(m.name));
      let scr = null;
      if (card) { const { Vector3, Matrix } = window.BABYLON || {}; const e = sc.getEngine(); const vp = cam.viewport.toGlobal(e.getRenderWidth(), e.getRenderHeight()); const p = card.getAbsolutePosition(); const tm = sc.getTransformMatrix(); const x = p.x, y = p.y, z = p.z; const m = tm.m; const cx = x * m[0] + y * m[4] + z * m[8] + m[12], cy = x * m[1] + y * m[5] + z * m[9] + m[13], cw = x * m[3] + y * m[7] + z * m[11] + m[15]; scr = [+(((cx / cw) * 0.5 + 0.5)).toFixed(3), +((1 - ((cy / cw) * 0.5 + 0.5))).toFixed(3)]; }
      return { card: card ? card.name : null, cardScreen: scr };
    }, s, hide);
    await page.screenshot({ path: path.join(out, prefix + '-' + s.id + '.jpg'), type: 'jpeg', quality: 88 });
    console.log('[views]', prefix, s.id, JSON.stringify(info));
  }
} finally {
  await browser.close();
  srv.close();
}
console.log('VIEWS_ERRORS ' + JSON.stringify(errs.slice(0, 10)));
