// Probe L1 structure with step hooks: plan, lamps, exposure map (z, f), time to wait at start lamp for the Spine to clear.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step');
const r = await p.evaluate(() => { const G = __game; G.hideCard(); const P = G.P, o = {};
  o.start = [P.pos.x, P.pos.y, P.pos.z]; o.lamps = G.lamps.map(l => [l.name, +l.pos.x.toFixed(1), +l.pos.z.toFixed(1)]); o.goal = G.world.goal; o.f0 = G.f; o.day = G.DAY; o.info = G.v7.info && { rules: G.v7.info.rules, drainMul: G.v7.info.drainMul, startCheck: G.v7.info.startCheck };
  const zs = []; for (let z = 4; z <= 316; z += 4) zs.push(z);
  o.expMap = {}; for (const f of [0.10, 0.2, 0.27, 0.3, 0.4, 0.5, 0.6, 0.72, 0.8, 0.9]) { G.setTime(f); o.expMap[f] = zs.map(z => +G.v7.expAt(P.pos.x, 0.5, 21000 * 0 + z + 0).toFixed(1)); }
  return o; });
// x coordinate of corridor is origin 21000
const r2 = await p.evaluate(() => { const G = __game, o = {}; const zs = []; for (let z = 4; z <= 316; z += 4) zs.push(z); o.expMap = {}; for (const f of [0.10, 0.2, 0.25, 0.27, 0.3, 0.4, 0.5, 0.6, 0.72, 0.8, 0.9]) { G.setTime(f); o.expMap[f] = zs.map(z => +G.expAt(21000, 0.5, z).toFixed(1)).join(''); } return o; });
fs.writeFileSync('/workspace/lumen-playtest/v701/logs/l1probe.json', JSON.stringify({ r, r2 }, null, 1));
console.log(JSON.stringify(r).slice(0, 1500)); for (const [f, s] of Object.entries(r2.expMap)) console.log(f, s.replace(/0\.0|0\./g, '').slice(0, 90)); await b.close();
