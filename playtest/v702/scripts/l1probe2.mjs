import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step');
const r = await p.evaluate(() => { const G = __game; G.hideCard(); const o = { map: {} }; const zs = []; for (let z = 4; z <= 316; z += 4) zs.push(z);
  for (const f of [0.10, 0.15, 0.2, 0.25, 0.27, 0.28, 0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.72, 0.75, 0.8, 0.9]) { G.setTime(f); G.step(1 / 60, 3); o.map[f] = zs.map(z => { const e = G.expAt(21000, 0.5, z); return e >= 1.5 ? 'L' : e >= 0.62 ? 'S' : e > 0.26 ? 'd' : '.'; }).join(''); }
  // time to wait at start lamp (press rest) until first stretch (z 24..48) is lit
  G.enter(1); G.hideCard(); G.step(1 / 60, 5); const t0 = G.clockT; let n = 0; G.wait(true); let lit = null; for (let i = 0; i < 6000; i++) { G.step(1 / 60, 6); const e = Math.min(...[24, 32, 40, 48].map(z => G.expAt(21000, 0.5, z))); if (e > 0.62) { lit = { f: +G.f.toFixed(3), simSeconds: +((G.clockT - t0)).toFixed(1), wallSimSec: +(i * 6 / 60).toFixed(1), waiting: G.waiting, meter: G.meter, status: G.status }; break; } }
  o.waitToClear = lit; return o; });
fs.writeFileSync('/workspace/lumen-playtest/v701/logs/l1probe2.json', JSON.stringify(r, null, 1));
console.log('z: 4 -> 316 step 4 (L lamp, S sun, d dapple, . shade)'); for (const [f, s] of Object.entries(r.map)) console.log(f.padEnd(5), s); console.log(JSON.stringify(r.waitToClear)); await b.close();
