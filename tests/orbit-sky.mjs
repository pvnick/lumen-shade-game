// v7.2 orbit sky (browser): node tests/orbit-sky.mjs
//  - L1 (LD ORBIT-L1.md): the counter-sun is an inverse sky disc following its live direction (== orbitAt(t), one source
//    of truth for sky + rules); visibility ladder faint (Act 1) -> smudge (Act 2) -> full (Act 3); the fixed Counter-Sun
//    prop hidden; its light is subtractive (negative) while it drains, never a purple key light
//  - L2-L8: inverse look off, legacy Counter-Sun path untouched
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
  const saved = JSON.parse(JSON.stringify(def.art));
  const preWired = { gate: saved.models.pastureGate, cloud: saved.models.cloud, fence: saved.walls.fences && saved.walls.fences.node, hedge: saved.zones && saved.zones.hedgeS && saved.zones.hedgeS.node, cloudBank: saved.sky && saved.sky.cloudBank && saved.sky.cloudBank.node };
  def.art.models.pastureGate = node || 'Nope'; def.art.models.hedgeCloud = 'Missing_Cloud_Node';
  def.art.walls.fences = { node: node || 'Nope', section: 2.1, yaw: Math.PI / 2 };
  def.art.zones = { hedgeS: { node: node || 'Nope', section: 3 } };
  def.art.sky = { cloudBank: { node: 'Missing_Cloud_Bank', fit: 'none', slots: [[0, 20, 40]] } };
  G.enter(i); G.step(1 / 60, 2);
  const ms = G.world.v7.movers, gate = ms.find(m => m.id === 'pastureGate'), cloud = ms.find(m => m.id === 'hedgeCloud'), cloud2 = ms.find(m => m.id === 'act3Cloud');
  let fenceSkins = 0, hedgeSkins = 0, missingBanks = 0;
  const THREE = G.K.THREE, _m = new THREE.Matrix4(), _p = new THREE.Vector3();
  G.world.group.traverse(n => {
    if (n.name === 'Art_' + node && n.parent === G.world.group) {
      const zs = [];
      if (n.isInstancedMesh) {
        // Hedge_Row (and any batched zone skin) lives at the origin; instance matrices carry world Z.
        for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, _m); _p.setFromMatrixPosition(_m); zs.push(_p.z); }
      } else zs.push(n.position.z);
      for (const z of zs) { if (Math.abs(z - 167) < 8) hedgeSkins++; else fenceSkins++; }
    }
    if (n.name === 'Art_Missing_Cloud_Bank') missingBanks++;
  });
  def.art = saved;
  return { node, preWired, libHas: preWired && ['gate', 'cloud', 'fence'].map(k => !!(lib && lib.has(preWired[k]))), gateArt: gate.artModel || null, gateCol: gate.colObj ? [gate.colObj.hw, gate.colObj.hd, gate.colObj.y1 - gate.colObj.y0] : null,
    cloudArt: cloud.artModel || null, cloud2Art: cloud2.artModel || null, fenceSkins, hedgeSkins, missingBanks, boxes: G.world.boxes ? G.world.boxes.length : null }; });
const r1 = await p.evaluate(() => {
  const G = __game, OX = 21000, out = [];
  G.hideCard(); G.step(1 / 60, 10);
  for (const [f, lz] of [[0.12, 20], [0.3, 120], [0.55, 212], [0.86, 250]]) {
    const gy = G.world.terrain.groundAt(OX, lz); G.teleport(OX, gy + 0.2, lz); G.clockT = f * G.DAY; G.step(1 / 60, 2);
    const o = G.v7.orbitAt(), v7 = G.world.v7, live = v7.antiSun.dir;
    const dev = Math.hypot(live.x - o.evil[0], live.y - o.evil[1], live.z - o.evil[2]);
    G.step(1 / 60, 1);
    out.push({ f, k: v7.antiSun.k, shown: v7.antiSun.shown || 0, mode: v7.antiSun.mode, csVisible: G.v7.counterSun ? G.v7.counterSun.object.visible : false, dev, active: v7.antiSun.active, evilI: o.evilI });
  }
  return out;
});
const want = { 0.12: 'faint', 0.3: 'smudge', 0.55: 'full', 0.86: 'full' };
for (const s of r1) {
  check(s.mode === want[s.f], `L1 f=${s.f}: ladder ${s.mode} (want ${want[s.f]})`);
  if (want[s.f] === 'faint') check(s.shown > 0.05 && s.shown < 0.30, `L1 f=${s.f}: Act 1 faint disc in the sky (shown=${s.shown.toFixed(2)}, k=${s.k.toFixed(2)}, mode=${s.mode})`);
  else check(s.shown > 0.15, `L1 f=${s.f}: counter-sun in the sky (shown=${s.shown.toFixed(2)}, k=${s.k.toFixed(2)})`);
  check(!s.csVisible, `L1 f=${s.f}: fixed Counter-Sun prop hidden`);
  check(s.dev < 2e-3, `L1 f=${s.f}: sky bad-sun direction == orbitAt (dev ${s.dev.toExponential(1)})`);
}
// inverse bad sun (v7.2.3): no negative scene light any more; a violet GradeShader shade eases in while it drains
const al = await p.evaluate(() => { const G = __game; G.clockT = 0.55 * G.DAY; G.step(1 / 60, 150); let l = null; G.world.group.traverse(n => { if (n.isDirectionalLight && n.intensity < 0) l = n.intensity; }); return { neg: l, active: G.world.v7.antiSun.active, shade: G.world.v7.antiSun.shade }; });
check(al.neg === null, `L1 has no negative (subtractive) light (found ${al.neg})`);
check(!al.active || al.shade > 0.5, `L1 violet shade is up while the bad sun drains (shade ${al.shade.toFixed(2)})`);
// Act 1 light samples (gameplay intensity 0): identical to the 7714cb6 / v7.1 baseline. Visual disc only.
const ACT1_LIGHT = [
  { f: 0.08, lx: 0, lz: 20, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.08, lx: 0, lz: 40, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.08, lx: 8, lz: 30, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.08, lx: -8, lz: 50, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.08, lx: 0, lz: 70, rate: -21, good: 0, evil: 0, extra: 0, expG: 0, expE: 0 },
  { f: 0.08, lx: 6, lz: 16, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.12, lx: 0, lz: 20, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.12, lx: 0, lz: 40, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.12, lx: 8, lz: 30, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.12, lx: -8, lz: 50, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.12, lx: 0, lz: 70, rate: -4.5, good: 0.5, evil: 0, extra: 0, expG: 0.16667, expE: 0 },
  { f: 0.12, lx: 6, lz: 16, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: 0, lz: 20, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: 0, lz: 40, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: 8, lz: 30, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: -8, lz: 50, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: 0, lz: 70, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
  { f: 0.20, lx: 6, lz: 16, rate: 30, good: 1, evil: 0, extra: 0, expG: 1, expE: 0 },
];
const lit = await p.evaluate((fix) => {
  const G = __game, OX = 21000, rows = [];
  G.enter(G.LEVELS.findIndex(l => l && l.id === 'v7-first-light')); G.hideCard(); G.step(1 / 60, 8);
  for (const s of fix) {
    const gy = G.world.terrain.groundAt(OX + s.lx, s.lz);
    G.teleport(OX + s.lx, gy + 0.2, s.lz); G.clockT = s.f * G.DAY; G.step(1 / 60, 2);
    const r = G.v7.evalRate(OX + s.lx, gy + 0.2, s.lz, G.clockT);
    const e = G.v7.expAtTime(OX + s.lx, s.lz, G.clockT);
    let antiI = 0; G.world.group.traverse(n => { if (n.isDirectionalLight && n.intensity < 0) antiI = n.intensity; });
    rows.push({ f: s.f, lx: s.lx, lz: s.lz, rate: +r.rate.toFixed(5), good: +r.good.toFixed(5), evil: +r.evil.toFixed(5), extra: +r.evilExtra.toFixed(5), expG: +e.good.toFixed(5), expE: +e.evil.toFixed(5), antiI, evAt: +G.v7.evilAt(OX + s.lx, gy + 0.2, s.lz).toFixed(5) });
  }
  return rows;
}, ACT1_LIGHT);
let lightFails = 0;
for (let i = 0; i < ACT1_LIGHT.length; i++) {
  const a = ACT1_LIGHT[i], b = lit[i];
  const same = Math.abs(a.rate - b.rate) < 1e-4 && Math.abs(a.good - b.good) < 1e-4 && Math.abs(a.expG - b.expG) < 1e-4
    && b.evil === 0 && b.extra === 0 && b.expE === 0 && b.antiI === 0 && b.evAt === 0;
  if (!same) { lightFails++; console.log('LIGHT DIFF', a, b); }
}
check(lightFails === 0, `Act 1 light samples identical to v7.1 baseline (${lit.length} points, evil=0, anti-light off, ${lightFails} diffs)`);

// audio wiring (Sound patch 0008): setOrbit follows the ladder the sky shows and the live orbit azimuth; gaze-pulse only
// in Act 3; onSundialMark fires once per def.marks crossing (East Ridge drives the orrery tick)
const au = await p.evaluate(() => {
  const G = __game, OX = 21000, run = (lz, f0, f1) => {
    const gy = G.world.terrain.groundAt(OX, lz); G.teleport(OX, gy + 0.2, lz); G.clockT = f0 * G.DAY; G.step(1 / 60, 2);
    G.v7.hookLog.length = 0; const log = [];
    while (G.clockT < f1 * G.DAY) { G.teleport(OX, gy + 0.2, lz); G.step(1 / 20, 2); log.push(...G.v7.hookLog.splice(0)); }
    return { log: log.filter(h => /setOrbit|onSundialMark|onMoverTelegraph/.test(h.name)).map(h => ({ n: h.name, a: h.args })),
      anti: G.world.v7.antiSun.audio || null, mode: G.world.v7.antiSun.mode, dirAz: G.v7.orbitAt().evilAzEl ? G.v7.orbitAt().evilAzEl[0] : null };
  };
  // re-enter (restart) so the Act 3 'full' event latch from the ladder checks above is cleared, then walk the acts in order
  G.enter(G.LEVELS.findIndex(l => l && l.id === 'v7-first-light')); G.hideCard(); G.step(1 / 60, 10);
  const ov0 = G.world.v7.counterSunOverride;
  return { ov0, a1: run(20, 0.05, 0.15), a2: run(120, 0.28, 0.42), a3: run(250, 0.45, 0.95) };
});
check(au.ov0 !== "full", `restart clears the Act 3 counter-sun event latch (${au.ov0})`);
const orbitCalls = s => s.log.filter(h => h.n === 'setOrbit'), pulses = s => s.log.filter(h => h.n === 'onMoverTelegraph' && h.a[3] === 'gaze-pulse');
const marks = au.a3.log.filter(h => h.n === 'onSundialMark').map(h => h.a[0]);
check(orbitCalls(au.a1).length > 0 && orbitCalls(au.a1).every(h => h.a[0] === 'faint' && h.a[1] === 0), `audio Act 1: setOrbit faint, intensity 0 (${orbitCalls(au.a1).length} calls)`);
check(orbitCalls(au.a2).length > 0 && orbitCalls(au.a2).every(h => h.a[0] === 'smudge'), `audio Act 2: setOrbit smudge (${orbitCalls(au.a2).length} calls)`);
check(pulses(au.a2).length === 0, 'audio Act 2: no gaze-pulse telegraph');
const a3o = orbitCalls(au.a3);
check(a3o.length > 0 && a3o.every(h => h.a[0] === 'full'), `audio Act 3: setOrbit full (${a3o.length} calls)`);
const azs = a3o.map(h => h.a[2]);
check(azs.length && Math.min(...azs) >= 145 && Math.max(...azs) <= 215 && Math.max(...azs) - Math.min(...azs) > 40, `audio Act 3: setOrbit az follows the 180 +- 34 swing [${Math.min(...azs)}..${Math.max(...azs)}]`);
check(pulses(au.a3).length >= 1, `audio Act 3: gaze-pulse telegraph(s) before intensity rises (${pulses(au.a3).length})`);
check(marks.length === marks.filter((m, i) => marks.indexOf(m) === i).length && marks.some(m => /ridge/i.test(m)), `audio: onSundialMark once per mark, East Ridge included (${JSON.stringify(marks)})`);
console.log('INFO: audio Act 3 last setOrbit', JSON.stringify(au.a3.anti));
// After the win: inverse sun parks low-west (az 180, el 20), faint and non-draining, even inside the window
const win = await p.evaluate(() => {
  const G = __game, OX = 21000, lz = 254;
  const gy = G.world.terrain.groundAt(OX, lz);
  G.teleport(OX, gy + 0.2, lz); G.clockT = 0.75 * G.DAY; G.step(1 / 60, 4);
  G.levelDone(); G.v7.hookLog.length = 0; G.step(1 / 20, 8);
  const anti = G.world.v7.antiSun;
  const orbitHooks = G.v7.hookLog.filter(h => h.name === 'setOrbit').map(h => h.args);
  const d = anti.dir;
  const az = ((Math.atan2(d.z, d.x) * 180 / Math.PI) % 360 + 360) % 360;
  const el = Math.asin(Math.max(-1, Math.min(1, d.y))) * 180 / Math.PI;
  let antiI = 0; G.world.group.traverse(n => { if (n.isDirectionalLight && n.intensity < 0) antiI = n.intensity; });
  const ev = G.v7.evalRate(OX, gy + 0.2, lz, G.clockT);
  return { state: G.state, parked: !!anti.parked, shown: anti.shown, size: anti.size || 0, mode: anti.mode, az, el, antiI, evil: ev.evil, extra: ev.evilExtra, active: anti.active, audio: anti.audio || null, orbitHooks };
});
check(win.state === 'levelwon' && win.parked, `post-win: state ${win.state}, parked=${win.parked}`);
check(win.mode === 'faint', `post-win: setOrbit/ladder mode faint (got ${win.mode})`);
check(Math.abs(win.az - 180) < 2 && Math.abs(win.el - 20) < 1.5, `post-win: parked at west horizon az=${win.az.toFixed(1)} el=${win.el.toFixed(1)} (want 180, 20)`);
check(win.shown > 0.05 && win.shown < 0.40, `post-win: faint disc (shown=${win.shown.toFixed(2)}, size=${(win.size||0).toFixed(2)})`);
check(win.antiI === 0 && win.evil === 0 && win.extra === 0 && !win.active, `post-win: non-draining (antiI=${win.antiI}, evil=${win.evil}, active=${win.active})`);
check((win.audio && win.audio.mode === 'faint' && win.audio.intensity === 0) || (win.orbitHooks && win.orbitHooks.some(a => a[0] === 'faint' && a[1] === 0)), `post-win: setOrbit faint intensity 0 (audio=${JSON.stringify(win.audio)}, hooks=${JSON.stringify(win.orbitHooks && win.orbitHooks.slice(-2))})`);

// other levels
const lv = await p.evaluate(() => { const G = __game, res = [];
  for (let i = 0; i < G.LEVELS.length; i++) { const L = G.LEVELS[i]; if (!L || !L.id || !/^v7-/.test(L.id) || L.id === 'v7-first-light') continue;
    G.enter(i); G.clockT = 0.5 * G.DAY; G.step(1 / 60, 2);
    res.push({ id: L.id, orbit: !!(G.world.v7 && G.world.v7.orbit && G.world.v7.orbit.spec), anti: G.world.v7 ? G.world.v7.antiSun.enabled : false, k: G.world.v7 ? G.world.v7.antiSun.k : 0 }); }
  return res; });
check(lv.length === 7, `7 other v7 levels entered (${lv.map(l => l.id).join(', ')})`);
for (const l of lv) check(!l.orbit && !l.anti && l.k === 0, `${l.id}: no orbit, inverse look off`);
if (art.node) check(art.gateArt === 'Art_' + art.node, `art hook: pastureGate skinned by ${art.node} (${art.gateArt})`);
check(art.gateCol && Math.abs(art.gateCol[0] - 2.1) < 1e-6 && Math.abs(art.gateCol[1] - 0.3) < 1e-6 && Math.abs(art.gateCol[2] - 2.2) < 1e-6, `art hook: gate collider unchanged ${JSON.stringify(art.gateCol)}`);
check(art.cloudArt === null, 'art hook: unknown cloud node falls back to procedural puffs');
check(art.libHas[1] && art.cloud2Art, `art hook: Cloud_Puff is loaded and skins act3Cloud (${art.cloud2Art})`);
if (art.node) check(art.fenceSkins > 0, `art hook: fence wall segments skinned by ${art.node} sections (${art.fenceSkins} pieces), colliders kept (${art.boxes} boxes)`);
if (art.node) check(art.hedgeSkins > 0, `art hook: hedgeS zone skinned by ${art.node} sections (${art.hedgeSkins} pieces), umbral rules kept`);
check(art.missingBanks === 0, `art hook: unknown Cloud_Bank node falls back (no extra dressing, ${art.missingBanks} placed)`);
check(art.preWired.hedge === 'Hedge_Row' && art.preWired.cloudBank === 'Cloud_Bank', `art hook: Hedge_Row and Cloud_Bank pre-wired (${art.preWired.hedge}, ${art.preWired.cloudBank})`);
console.log('INFO: pre-wired LD/Art model names', JSON.stringify(art.preWired), 'loaded:', JSON.stringify(art.libHas));
check(errs.length === 0, `zero page/console errors (${errs.length}) ${errs.slice(0, 2).join(' | ')}`);
await b.close(); server.close();
console.log(fails ? `RESULT: FAIL (${fails})` : 'RESULT: PASS'); process.exit(fails ? 1 : 0);
