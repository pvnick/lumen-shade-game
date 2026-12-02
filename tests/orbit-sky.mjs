// v7.2 orbit sky (browser): node tests/orbit-sky.mjs
//  - L1: both suns in the sky by day (anti-sun strength > 0 at every act), the fixed Counter-Sun prop hidden, the live bad-sun
//    direction equals orbitAt(t) (one source of truth for sky + rules), anti-light is a negative light while it drains
//  - L2-L8: no orbit, anti-sun off, legacy Counter-Sun path untouched
//  - Art hooks: a mover named in def.art.models is skinned by the AssetLib model, its collider unchanged; unknown names fall back
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) { try { return require(p); } catch (e) {} } throw new Error('playwright-core'); })();
const ROOT = path.resolve('game');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm' };
const server = http.createServer((q, r) => { const u = decodeURIComponent((q.url || '/').split('?')[0]); const f = path.join(ROOT, u === '/' ? 'index.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/`;
let fails = 0; const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}: ${msg}`); if (!ok) fails++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
await p.goto(`${URL}?fast&norender&autoplay&q=high&level=v7-elder-canopy`, { waitUntil: 'load', timeout: 180000 });
await p.waitForFunction(() => !!(window.__game && __game.step && __game.v7 && __game.v7.orbitAt && __game.world && __game.world.v7), null, { timeout: 180000 });
// art hooks first: worlds are built once per session, so name the models before L1's first build
const art = await p.evaluate(async () => {
  const G = __game, i = G.LEVELS.findIndex(l => l && l.id === 'v7-first-light'), def = G.LEVELS[i];
  const lib = G.K.lib; const node = lib && lib.has('Fence') ? 'Fence' : null;
  def.art.models.pastureGate = node || 'Nope'; def.art.models.hedgeCloud = 'Missing_Cloud_Node';
  G.enter(i); G.step(1 / 60, 2);
  const ms = G.world.v7.movers, gate = ms.find(m => m.id === 'pastureGate'), cloud = ms.find(m => m.id === 'hedgeCloud');
  def.art.models = {};
  return { node, gateArt: gate.artModel || null, gateCol: gate.colObj ? [gate.colObj.hw, gate.colObj.hd, gate.colObj.y1 - gate.colObj.y0] : null, cloudArt: cloud.artModel || null }; });
const r1 = await p.evaluate(() => {
  const G = __game, OX = 21000, out = [];
  G.hideCard(); G.step(1 / 60, 10);
  for (const [f, lz] of [[0.12, 20], [0.3, 120], [0.55, 212], [0.86, 250]]) {
    const gy = G.world.terrain.groundAt(OX, lz); G.teleport(OX, gy + 0.2, lz); G.clockT = f * G.DAY; G.step(1 / 60, 2);
    const o = G.v7.orbitAt(), v7 = G.world.v7, live = v7.antiSun.dir;
    const dev = Math.hypot(live.x - o.evil[0], live.y - o.evil[1], live.z - o.evil[2]);
    out.push({ f, k: v7.antiSun.k, act: v7.antiSun.actMul, csVisible: G.v7.counterSun ? G.v7.counterSun.object.visible : false, dev, active: v7.antiSun.active, evilI: o.evilI });
  }
  return out;
});
for (const s of r1) {
  check(s.k > 0.2, `L1 f=${s.f}: bad sun visible in the sky (k=${s.k.toFixed(2)}, act x${s.act})`);
  check(!s.csVisible, `L1 f=${s.f}: fixed Counter-Sun prop hidden`);
  check(s.dev < 2e-3, `L1 f=${s.f}: sky bad-sun direction == orbitAt (dev ${s.dev.toExponential(1)})`);
}
// anti-light: negative while draining
const al = await p.evaluate(() => { const G = __game; G.clockT = 0.55 * G.DAY; G.step(1 / 60, 1); let l = null; G.world.group.traverse(n => { if (n.isDirectionalLight && n.intensity < 0) l = n.intensity; }); return { neg: l, active: G.world.v7.antiSun.active }; });
check(!al.active || (al.neg !== null && al.neg < 0), `L1 anti-light subtracts while the bad sun drains (intensity ${al.neg})`);
// other levels
const lv = await p.evaluate(() => { const G = __game, res = [];
  for (let i = 0; i < G.LEVELS.length; i++) { const L = G.LEVELS[i]; if (!L || !L.id || !/^v7-/.test(L.id) || L.id === 'v7-first-light') continue;
    G.enter(i); G.clockT = 0.5 * G.DAY; G.step(1 / 60, 2);
    res.push({ id: L.id, orbit: !!(G.world.v7 && G.world.v7.orbit && G.world.v7.orbit.spec), anti: G.world.v7 ? G.world.v7.antiSun.enabled : false, k: G.world.v7 ? G.world.v7.antiSun.k : 0 }); }
  return res; });
check(lv.length === 7, `7 other v7 levels entered (${lv.map(l => l.id).join(', ')})`);
for (const l of lv) check(!l.orbit && !l.anti && l.k === 0, `${l.id}: no orbit, anti-sun off`);
if (art.node) check(art.gateArt === 'Art_' + art.node, `art hook: pastureGate skinned by ${art.node} (${art.gateArt})`);
check(art.gateCol && Math.abs(art.gateCol[0] - 2.1) < 1e-6 && Math.abs(art.gateCol[1] - 0.3) < 1e-6 && Math.abs(art.gateCol[2] - 2.2) < 1e-6, `art hook: gate collider unchanged ${JSON.stringify(art.gateCol)}`);
check(art.cloudArt === null, 'art hook: unknown cloud node falls back to procedural puffs');
check(errs.length === 0, `zero page/console errors (${errs.length}) ${errs.slice(0, 2).join(' | ')}`);
await b.close(); server.close();
console.log(fails ? `RESULT: FAIL (${fails})` : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
