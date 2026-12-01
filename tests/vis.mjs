// v6.1 before/after visuals: node vis.mjs <base> <outDir> <prefix>   (Q=low|high)
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [,, base = 'http://localhost:8765/', outDir = '/tmp/vis', pre = 'v6.1-after'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const SHOTS = [
  { lvl: 0, name: '0-vale', f: 0.35 },
  { lvl: 1, name: '1-first-light', f: 0.2 },
  { lvl: 1, name: '1-first-light-dusk', f: 0.88 },
  { lvl: 2, name: '2-elder-canopy', f: 0.6, pos: [984, 7.4, 20], face: 0, pitch: 0.25, dist: 7 },
  { lvl: 3, name: '3-prism-hollow', f: 0.47, sw: [0, 1], pos: [2038, 0, 23.5], face: -Math.PI / 2, pitch: 0.22, dist: 6 },
  { lvl: 4, name: '4-sundial-temple', f: 0.31, pos: [3045, 0, 10], face: Math.PI * 0.2, pitch: 0.35, dist: 9 },
  { lvl: 5, name: '5-drifting-isles', f: 0.5, pos: [4012, 12, 45], face: 0, pitch: 0.3, dist: 9 },
  { lvl: 5, name: '5-drifting-isles-night', f: 1.12, pos: [4012, 12, 45], face: 0, pitch: 0.05, dist: 9 },
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const errs = [];
for (const s of SHOTS) {
  if (only && !only.some(o => s.name.includes(o))) continue;
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  p.on('console', m => { if (m.type() === 'error') errs.push(s.name + ': ' + m.text()); }); p.on('pageerror', e => errs.push(s.name + ' pageerror: ' + e.message));
  await p.goto(base + `?capture&autoplay&q=${process.env.Q || 'low'}&level=${s.lvl}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame && window.__game.foto', { timeout: 60000 }).catch(() => errs.push(s.name + ': no game/foto'));
  await new Promise(r => setTimeout(r, 800));
  const info = await p.evaluate((s) => { const G = __game; G.enter(s.lvl);
    G.clockT = s.f * G.DAY; if (s.sw) G.world.sw = s.sw.slice();
    if (s.pos) { G.teleport(...s.pos); G.P.face = s.face; G.yaw = s.face + Math.PI; G.pitch = s.pitch; G.dist = s.dist; }
    G.meter = 100; G.frame(40, false); G.clockT = s.f * G.DAY; G.meter = 100; G.frame(1, true);
    return { level: G.level, f: +G.f.toFixed(3), state: G.state, status: G.status, fps: G.fps }; }, s);
  await p.screenshot({ path: `${outDir}/${pre}-${s.name}.png` });
  console.log(s.name, JSON.stringify(info));
  await p.close();
}
console.log('ERRORS', errs); await b.close();

// v6.1 (review #15): fail the run on page errors
{ const E = typeof errs !== 'undefined' ? errs : []; if (E.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS'); }
