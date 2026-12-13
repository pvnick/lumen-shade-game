// Sliding Shadow-Shutter flicker capture: a fixed camera framed on a shutter block while its lever flips and the block
// slides (Trial III basin shutter sinks 4.1 m; Trial II shutter slides 4.8 m east). Sun clock runs at game rate.
// Usage: node scripts/capture-slide.mjs --main=<main.js> --out=<dir> [--shutter=t3|t2] [--q=high|low|mobile]
//        [--phone=portrait] [--frames=40] [--variant=all|noshadowmap]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const mainJs = path.resolve(arg('main', path.join(gameDir, 'main.js')));
const out = path.resolve(arg('out', '/tmp/slide'));
const phone = arg('phone', '');
const q = arg('q', phone ? 'mobile' : 'high');
const N = +arg('frames', 40);
const variant = arg('variant', 'all');
const F = arg('f', ''); const SH0 = { t3: { sw: 5, bx: 4.0, bz: 230.0, cam: [-3.5, 3.2, -6.5], foto: [-3, 214], f: 0.2 }, t2: { sw: 2, bx: 7.6, bz: 186.6, cam: [-4.5, 3.0, -7.0], foto: [-2, 176], f: 0.2 } }[arg('shutter', 't3')]; const SH = F ? { ...SH0, f: +F } : SH0;
fs.mkdirSync(out, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const browser = await launch('slide');
try {
  const page = await browser.newPage();
  await page.setViewport(phone === 'portrait' ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
  await page.goto('http://127.0.0.1:' + srv.address().port + '/?capture&autoplay&level=1&intro=0&q=' + q, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world && window.__game.frame', { timeout: 180000 });
  await page.evaluate((SH, variant) => {
    const G = window.__game, W = G.world, [OX, OZ] = W.def.origin, B = G.babylon;
    if (G.cardVisible) G.hideCard?.();
    document.querySelectorAll('#hud,#tutHint,#tutSub,#tutStuck,#lvlCard,#lvlToast,#goalCallout,#tutObj,#touch,#fpsOverlay,#updateBanner,.update-banner').forEach((e) => (e.style.visibility = 'hidden'));
    B.sunLight.shadowEnabled = variant !== 'noshadowmap';
    W.sw[SH.sw] = 0;
    G.teleport(OX + SH.foto[0], G.groundAt(OX + SH.foto[0], OZ + SH.foto[1]) + 0.05, OZ + SH.foto[1]);
    for (let i = 0; i < 40; i++) { G.setTime(SH.f); G.meter = 100; G.P.vel.set(0, 0, 0); G.frame(1, false); }
    const bx = OX + SH.bx, bz = OZ + SH.bz, by = G.groundAt(bx, bz);
    window.__slideCam = { p: [bx + SH.cam[0], by + SH.cam[1], bz + SH.cam[2]], t: [bx, by + 1.2, bz] };
  }, SH, variant);
  for (let i = 0; i < N; i++) {
    await page.evaluate((SH, i) => {
      const G = window.__game, W = G.world, B = G.babylon;
      if (i === 2) W.sw[SH.sw] = 1;
      G.setTime(SH.f + (i / 30) / (W.day || 160)); G.meter = 100; G.P.vel.set(0, 0, 0);
      G.frame(1, false);
      const c = window.__slideCam; B.camera.position.set(c.p[0], c.p[1], c.p[2]); B.camera.setTarget(new B.camera.position.constructor(c.t[0], c.t[1], c.t[2]));
      G.frame(0, true);
    }, SH, i);
    await page.screenshot({ path: path.join(out, String(i).padStart(3, '0') + '.png'), type: 'png' });
  }
} finally {
  await browser.close();
  srv.close();
}
console.log('SLIDE_DONE ' + out);
