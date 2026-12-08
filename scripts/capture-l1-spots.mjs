// Fixed-camera Level 1 screenshots for before/after look-dev comparisons (headless Chromium, swiftshader).
// Usage: node scripts/capture-l1-spots.mjs --out=<dir> [--bundle=<main.js>] [--prefix=before] [--query=extra&params]
// --bundle serves an alternate game bundle (e.g. a build of an older commit) instead of game/main.js.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = path.resolve(arg('out', '/tmp/l1-spots'));
const bundle = arg('bundle');
const prefix = arg('prefix', 'shot');
const extra = arg('query', '');
// --set=key=value,key=value applies Feel Tuner values (preview builds) before capturing
const sets = (arg('set', '') || '').split(',').filter(Boolean).map((kv) => kv.split('=')).map(([k, v]) => [k, parseFloat(v)]);
const only = (arg('only', '') || '').split(',').filter(Boolean);
fs.mkdirSync(out, { recursive: true });

// Camera spots: level-local x/z, yaw (PI = facing north), pitch, day fraction
export const SPOTS = [
  { id: '01-spawn-dawn', x: 0, z: 6, yaw: Math.PI, pitch: 0.16, f: 0.08 },
  { id: '02-meadow-brook', x: 3, z: 30, yaw: Math.PI * 0.92, pitch: 0.2, f: 0.12 },
  { id: '03-gate1-sightline', x: -2, z: 50, yaw: Math.PI, pitch: 0.12, f: 0.16 },
  { id: '04-evil-stage1', x: 0, z: 96, yaw: Math.PI, pitch: 0.14, f: 0.62 },
  { id: '05-evil-stage2', x: 0, z: 150, yaw: Math.PI, pitch: 0.14, f: 0.62 },
  { id: '06-evil-stage3', x: 0, z: 214, yaw: Math.PI, pitch: 0.14, f: 0.62 },
  { id: '07-first-bloom', x: 0, z: 236, yaw: Math.PI, pitch: 0.1, f: 0.3 },
  { id: '08-lamp-closeup', lamp: 0, yaw: Math.PI * 1.15, pitch: 0.22, f: 0.55 },
];

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };
const root = path.resolve(gameDir, '..');
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  let full = p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  if (bundle && p === '/main.js') full = path.resolve(bundle);
  if (!full.startsWith(gameDir) && !full.startsWith(root) && !(bundle && full === path.resolve(bundle))) { res.writeHead(403); res.end(); return; }
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const browser = await launch('spots');
const errs = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errs.push(e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.goto(url + `?autoplay&level=1&q=high${extra ? '&' + extra : ''}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.state === "play" && window.__game.world', { timeout: 180000 });
  await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); G.setForceReadingPause?.(false); });
  if (sets.length) {
    await page.waitForFunction('window.__feelTuner && window.__feelTuner.set', { timeout: 60000 });
    await page.evaluate((sets) => { for (const [k, v] of sets) window.__feelTuner.set(k, v); }, sets);
  }
  await new Promise((r) => setTimeout(r, 4000));
  for (const s of SPOTS.filter((x) => !only.length || only.some((o) => x.id.startsWith(o)))) {
    await page.evaluate((s) => {
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin;
      let x = OX + (s.x || 0), z = OZ + (s.z || 0);
      if (s.lamp != null && G.lamps && G.lamps[s.lamp]) { const L = G.lamps[s.lamp]; const lp = L.pos || L.position || L; x = lp.x + 3.2; z = lp.z - 4.5; }
      document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden'));
      G.teleport(x, G.groundAt(x, z) + 0.05, z);
      G.P.vel.set(0, 0, 0);
      G.yaw = s.yaw; G.pitch = s.pitch;
      G.setTime(s.f);
      G.meter = 100;
      G.sim(0.6);
      G.setTime(s.f);
    }, s);
    await new Promise((r) => setTimeout(r, 2500));
    await page.evaluate((s) => { window.__game.setTime(s.f); window.__game.meter = 100; document.querySelectorAll('#trigPrompt').forEach((e) => e.classList.add('hidden')); }, s);
    await new Promise((r) => setTimeout(r, 700));
    await page.screenshot({ path: path.join(out, `${prefix}-${s.id}.png`) });
    console.log('[spots]', prefix, s.id);
  }
} finally {
  await browser.close();
  srv.close();
}
if (errs.length) console.log('[spots] page errors:', errs.slice(0, 5));
