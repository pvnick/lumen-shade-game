// Spot-checks of traverse701 claims: bloom-lane exposure map (x sweep), #dead panel visibility (rendered), jump-at-goal exposure, solver lane in bloom room.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'; const OUT = '/workspace/lumen-playtest/v701/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const R = {};
{ const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step', { timeout: 180000 });
  R.bloom = await p.evaluate(() => { const G = __game; G.hideCard(); G.setTime(0.72); const rows = [];
    for (let t = 0; t <= 27; t += 3) { const line = []; for (let x = 20990; x <= 21012; x += 2) { let s = ''; for (let z = 244; z <= 304; z += 4) { const e = G.expAt(x, 1, z); s += e >= 0.62 ? 'S' : e > 0.26 ? 'd' : '.'; } line.push(x + ':' + s); } rows.push({ t, f: +G.f.toFixed(3), line }); G.step(1 / 60, 180); }
    const plan = G.solve(1, { margin: 25 }); const bloomPts = (plan.steps || plan).filter(s => s.p && s.p[2] > 244 && s.p[2] < 306).map(s => [+s.p[0].toFixed(1), +s.p[2].toFixed(1)]);
    return { rows, bloomPts }; });
  // jump at goal sample
  R.jumpGoal = await p.evaluate(() => { const G = __game; G.setTime(0.72); return [0, 1, 2, 3].map(y => +G.expAt(21000, y, 304).toFixed(2)); });
  await p.close(); fs.writeFileSync(OUT + 'logs/spot701b.json', JSON.stringify(R, null, 1)); }
{ const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  await p.goto(BASE + '?autoplay&level=1&q=high', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.state', { timeout: 180000 });
  await p.evaluate(() => { __game.hideCard(); __game.yaw = Math.PI; __game.keys.KeyW = true; });
  const t0 = Date.now(); let st = null; while (Date.now() - t0 < 90000) { st = await p.evaluate(() => __game.state); if (st === 'dead') break; await new Promise(r => setTimeout(r, 200)); }
  const vis = async () => p.evaluate(() => { const d = document.getElementById('dead'); const cs = d && getComputedStyle(d); return { state: __game.state, cls: d?.className, display: cs?.display, opacity: cs?.opacity, vis: cs?.visibility, rect: d ? [...Object.values(d.getBoundingClientRect().toJSON())].map(v => v | 0) : null, hint: document.getElementById('hint').textContent.trim().slice(0, 120) }; });
  R.dead = { atDeath: await vis() }; await p.evaluate(() => { __game.keys.KeyW = false; });
  await p.screenshot({ path: OUT + 'shots/spot_dead_at_death.png' }); await new Promise(r => setTimeout(r, 1200)); R.dead.after1s = await vis(); await p.screenshot({ path: OUT + 'shots/spot_dead_after1s.png' });
  await new Promise(r => setTimeout(r, 2500)); R.dead.after3s = await vis(); await p.screenshot({ path: OUT + 'shots/spot_dead_after3s.png' });
  await p.close(); }
fs.writeFileSync(OUT + 'logs/spot701b.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1)); await b.close();
