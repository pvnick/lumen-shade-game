// Spot-check: is the west bloom lane (x~20993) walkable to the goal in the evening window without shade/umbral?
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'; const OUT = '/workspace/lumen-playtest/v701/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step', { timeout: 180000 });
const R = {};
for (const f0 of [0.74, 0.78, 0.82]) for (const lx of [20993, 20995]) {
  R[f0 + '_' + lx] = await p.evaluate((f0, lx) => { const G = __game, P = G.P; G.enter(1); G.hideCard(); G.setTime(f0); G.teleport(21000, 0.05, 240); P.vel.set(0, 0, 0);
    const zones = []; for (let z = 244; z <= 306; z += 2) { const zn = G.v7.zoneAt(lx, 0.5, z); if (zn) zones.push([z, typeof zn === 'object' ? (zn.kind || zn.type || JSON.stringify(zn).slice(0, 40)) : zn]); }
    const go = (tx, tz, max = 900) => { for (let i = 0; i < max; i++) { const dx = tx - P.pos.x, dz = tz - P.pos.z; if (Math.hypot(dx, dz) < 0.6 || G.state !== 'play') break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.step(1 / 60, 1); mn = Math.min(mn, G.meter); if (G.status !== 'sun' && G.status !== 'lamp') bad.push([+P.pos.x.toFixed(1), +P.pos.z.toFixed(1), G.status]); } G.keys.KeyW = false; };
    let mn = 100; const bad = []; go(lx, 246); go(lx, 304); go(21000, 307);
    return { zones: zones.slice(0, 6), state: G.state, pos: [+P.pos.x.toFixed(1), +P.pos.z.toFixed(1)], minMeter: +mn.toFixed(1), nonSun: bad.slice(0, 5), nonSunCount: bad.length, cause: G.deathCause || null };
  }, f0, lx);
}
fs.writeFileSync(OUT + 'logs/spot701c.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R)); await b.close();
