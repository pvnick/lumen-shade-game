#!/usr/bin/env node
// v7.2.3 regression: "ground randomly turns black" (Playtester v7.2.1 §3, G1/G2).
//  G1  After L1 -> Next, L2..L8 must render like a fresh deep link, whatever pulse phase L1 was left in:
//      no negative light is left visible, every floor texture has its image on the first drawn frame (the real cause of the
//      black ground was per-level dreamTex() loads that had not decoded yet), and the first frame matches the settled frame
//      and a fresh deep link.
//  G2  L1 has no negative light at all; the violet shade is eased (no frame-to-frame pop at the 20 s window edges) and the
//      Crestwatch view does not go near-black.
// Needs a real render (software GL is fine): node tests/antilight-g1g2.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();
const ROOT = path.resolve('game');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
function serve(dir) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let fp = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(dir, 'index.html');
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}
let failCount = 0;
function check(cond, msg) { if (cond) console.log(`PASS: ${msg}`); else { failCount++; console.error(`FAIL: ${msg}`); } }

const srv = await serve(ROOT);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pageErrors = [];
async function openLevel(id) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.goto(`${srv.url}?capture&autoplay&level=${id}&q=high`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => !!(window.__game && __game.frame), null, { timeout: 120000 });
  return page;
}
// in-page helpers (string so both pages share them): grab a 64x36 luma grid of the canvas, lower half stats, scene probes
const HELPERS = `
  window.__grab = () => { const cv = document.querySelector('canvas'), c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const x = c.getContext('2d'); x.drawImage(cv, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data, g = [];
    for (let i = 0; i < d.length; i += 4) g.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
    let b = 0, m = 0; for (let i = g.length / 2; i < g.length; i++) { m += g[i]; if (g[i] < 10) b++; } const n = g.length / 2;
    return { grid: g, black: b / n, mean: m / n }; };
  window.__probe = () => { const G = __game, sc = G.world.group.parent; let neg = 0, mapsMissing = 0, maps = 0;
    sc.traverseVisible(o => { if (o.isDirectionalLight && o.intensity < 0) neg = o.intensity;
      if (o.isMesh && o.material) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap']) { const t = m[k]; if (t && t.isTexture && !t.isCanvasTexture) { maps++; if (!t.image) mapsMissing++; } } });
    return { neg, mapsMissing, maps }; };
  window.__view = (lv, f) => { const G = __game; G.enter(lv); G.hideCard(); G.meter = 100; G.setTime(f); G.frame(90, false); G.meter = 100; G.yaw = Math.PI; G.pitch = 0.45; G.dist = 8; G.frame(2, true); G.meter = 100; };
`;
const gridDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const OX = 21000;

try {
  // ---- G1: L1 left in an ON window of the pulse, then every other level, first drawn frame vs settled vs fresh
  const l1 = await openLevel('v7-first-light');
  await l1.evaluate(HELPERS);
  const ids = await l1.evaluate(() => __game.LEVELS.map(l => l && l.id));
  const lvls = []; for (let i = 2; i < ids.length && i <= 8; i++) if (ids[i] && ids[i].startsWith('v7-')) lvls.push(i);
  check(lvls.length === 7, `levels 2..8 present (${lvls.length})`);
  const first = {};
  for (const lv of lvls) {
    // back to L1 and into an "on" window (f 0.54 is on; f 0.30 too) so a leaking bad-sun light/grade would be live
    await l1.evaluate(() => { const G = __game; G.enter(1); G.hideCard(); G.meter = 100; G.setTime(0.54); G.frame(120, true); });
    first[lv] = await l1.evaluate(([lv]) => { __view(lv, 0.45); return { ...__grab(), ...__probe() }; }, [lv]);   // same task: nothing has had time to load
    await l1.waitForTimeout(400);
    const settled = await l1.evaluate(() => { __game.meter = 100; __game.frame(2, true); return { ...__grab(), ...__probe() }; });
    const a = first[lv];
    check(a.neg === 0 && settled.neg === 0, `L${lv} after L1(on): no negative light visible (first ${a.neg}, settled ${settled.neg})`);
    check(a.mapsMissing === 0, `L${lv} after L1(on): all ${a.maps} floor/wall textures have an image on the first frame (${a.mapsMissing} missing)`);
    check(Math.abs(a.black - settled.black) < 0.01 && Math.abs(a.mean - settled.mean) < 3 && gridDiff(a.grid, settled.grid) < 15,
      `L${lv} first frame == settled frame (black ${a.black.toFixed(3)} vs ${settled.black.toFixed(3)}, mean ${a.mean.toFixed(1)} vs ${settled.mean.toFixed(1)}, grid diff ${gridDiff(a.grid, settled.grid).toFixed(2)})`);
  }
  await l1.close();
  for (const lv of [2, 3, 5]) {   // the three levels the Playtester screenshotted: fresh deep link
    const fresh = await openLevel(ids[lv]); await fresh.evaluate(HELPERS);
    const f = await fresh.evaluate(([lv]) => { __view(lv, 0.45); return __grab(); }, [lv]);
    const a = first[lv];
    check(Math.abs(a.black - f.black) < 0.01 && Math.abs(a.mean - f.mean) < 4 && gridDiff(a.grid, f.grid) < 15,
      `L${lv} after L1(on) == fresh deep link (black ${a.black.toFixed(3)} vs ${f.black.toFixed(3)}, mean ${a.mean.toFixed(1)} vs ${f.mean.toFixed(1)}, grid diff ${gridDiff(a.grid, f.grid).toFixed(2)})`);
    await fresh.close();
  }

  // ---- G2: L1 Crestwatch: no negative light, eased shade (no pop at window edges), view does not go near-black
  const p = await openLevel('v7-first-light'); await p.evaluate(HELPERS);
  const r = await p.evaluate(() => {
    const G = __game; G.hideCard(); G.frame(30, true);
    const at = (f, n) => { G.meter = 100; G.setTime(f); G.teleport(21000, G.groundAt(21000, 210) + 0.05, 210); G.frame(n, false); G.setTime(f); G.yaw = Math.PI; G.pitch = 0.5; G.dist = 9; };
    const out = { crest: [], edges: {} };
    for (const f of [0.30, 0.48, 0.66]) { at(f, 80); G.frame(2, true); out.crest.push({ f, ...__grab(), ...__probe(), shade: G.world.v7.antiSun.shade || 0, active: G.world.v7.antiSun.active }); }
    for (const [name, f0] of [['onToOff', 0.478], ['offToOn', 0.508]]) {   // 20 s pulse edges at f 0.485 / 0.515, 1 frame = 1/30 game s
      at(f0, 80); const s = [];
      for (let i = 0; i < 90; i++) { G.meter = 100; G.frame(1, true); const g = __grab(); s.push({ mean: g.mean, black: g.black, shade: G.world.v7.antiSun.shade || 0, neg: __probe().neg }); }
      out.edges[name] = s;
    }
    return out;
  });
  for (const c of r.crest) {
    check(c.neg === 0, `L1 Crestwatch f ${c.f}: no negative light (${c.neg})`);
    check(c.black < 0.10, `L1 Crestwatch f ${c.f}: near-black fraction ${c.black.toFixed(3)} < 0.10 (was 0.11-0.19 with the anti-light)`);
  }
  check(r.crest.some(c => c.active && c.shade > 0.5), `L1 violet shade is up in a drain window (${r.crest.map(c => c.shade.toFixed(2)).join(', ')})`);
  for (const [name, s] of Object.entries(r.edges)) {
    let maxShade = 0, maxMean = 0, lo = 1e9, hi = -1e9;
    for (let i = 1; i < s.length; i++) { maxShade = Math.max(maxShade, Math.abs(s[i].shade - s[i - 1].shade)); maxMean = Math.max(maxMean, Math.abs(s[i].mean - s[i - 1].mean)); }
    for (const x of s) { lo = Math.min(lo, x.shade); hi = Math.max(hi, x.shade); }
    check(hi - lo > 0.2, `${name}: the shade actually changes across the edge (${lo.toFixed(2)} .. ${hi.toFixed(2)})`);
    check(maxShade <= 1 / 30 / 1.0 + 1e-6, `${name}: shade eases over >= 1 s of game time (max step ${maxShade.toFixed(3)} per 1/30 s)`);
    check(maxMean < 6, `${name}: no frame-to-frame brightness pop (max mean-luma step ${maxMean.toFixed(2)})`);
  }
  await p.close();
  check(pageErrors.length === 0, `no page errors (${pageErrors.slice(0, 3).join(' | ')})`);
} finally {
  await browser.close(); srv.server.close();
}
console.log(failCount === 0 ? 'ALL PASS' : `${failCount} FAILED`);
process.exit(failCount === 0 ? 0 : 1);
