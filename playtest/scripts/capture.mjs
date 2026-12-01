// Gameplay captures for the multimodal review + pacing metrics: drive the solver route with real physics, grab a frame
// every 6 sim frames (5 fps of game time; waits are 12x fast-forward), and log real seconds walking vs. waiting.
import { open } from './lib.mjs';
import fs from 'fs';
const lvl = +(process.argv[2] || 1), OUT = '/workspace/lumen-playtest/review/frames/L' + lvl;
fs.mkdirSync(OUT, { recursive: true });
const { b, p, errs } = await open(`?capture&q=${process.env.Q || 'high'}&autoplay&level=${lvl}`, { w: 640, h: 360 });
await p.waitForFunction('window.__game.frame');
const plan = await p.evaluate(l => { const x = __game.solve(l, { margin: 25 }); __game.startGame(l); return x.ok ? x.steps : null; }, lvl);
let fi = 0; const stats = { walkS: 0, waitS: 0, waits: 0, acts: 0, statusS: {}, meterMin: 100, timeline: [] };
const grab = async () => { await p.evaluate(() => __game.frame(1)); await p.screenshot({ path: `${OUT}/f${String(fi++).padStart(4, '0')}.png` }); };
const step = n => p.evaluate(n => { const G = __game, o = {}; for (let i = 0; i < n; i++) { G.frame(1, false); o[G.status] = (o[G.status] || 0) + 1 / 30; } return { o, m: G.meter, st: G.state, f: G.f, w: G.waiting }; }, n);
const acc = r => { for (const [k, v] of Object.entries(r.o)) stats.statusS[k] = (stats.statusS[k] || 0) + v; stats.meterMin = Math.min(stats.meterMin, r.m); };
await grab();
for (const s of plan.slice(1)) {
  if ((await p.evaluate(() => __game.state)) === 'levelwon') break;
  if (s.type === 'act') { await p.evaluate(() => __game.interact()); const r = await step(2); acc(r); stats.acts++; stats.timeline.push(`act ${s.label} f=${r.f.toFixed(2)}`); await grab(); continue; }
  if (s.type === 'wait') { stats.waits++; const t0 = Date.now(); await p.evaluate(() => { for (const k in __game.keys) __game.keys[k] = false; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); });
    let n = 0; while (n++ < 3000) { const r = await p.evaluate((t) => { const G = __game, o = {}; let k = 0; for (; k < 6 && G.clockT < t && G.state === 'play'; k++) { if (!G.waiting && G.P && true) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); } G.frame(1, false); o[G.status] = (o[G.status] || 0) + 1 / 30; } return { o, k, m: G.meter, done: G.clockT >= t || G.state !== 'play', f: G.f }; }, s.t); acc(r); stats.waitS += r.k / 30; if (n % 2 === 0) await grab(); if (r.done) break; }
    stats.timeline.push(`wait until f=${(s.t / 160).toFixed(2)} (${(stats.waitS).toFixed(0)} s waited so far)`); continue; }
  const [tx, ty, tz] = s.p; let n = 0, best = 1e9, stuck = 0;
  while (n++ < 400) { const r = await p.evaluate((tx, tz) => { const G = __game, P = G.P, o = {}; let d = 0; for (let i = 0; i < 6; i++) { const dx = tx - P.pos.x, dz = tz - P.pos.z; d = Math.hypot(dx, dz); if (d < 0.8) break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.frame(1, false); o[G.status] = (o[G.status] || 0) + 1 / 30; } return { o, d, m: G.meter, st: G.state }; }, tx, tz);
    acc(r); stats.walkS += Object.values(r.o).reduce((a, c) => a + c, 0); await grab(); if (r.d < 0.8 || r.st !== 'play') break; if (r.d < best - 0.05) { best = r.d; stuck = 0; } else if (++stuck > 3 && r.d < 2) break; }
}
await p.evaluate(() => { for (const k in __game.keys) __game.keys[k] = false; }); for (let i = 0; i < 8; i++) { await step(6); await grab(); }
stats.end = await p.evaluate(() => ({ state: __game.state, deaths: __game.deaths, text: document.getElementById('lvlDoneX').textContent }));
for (const k in stats.statusS) stats.statusS[k] = +stats.statusS[k].toFixed(1); stats.walkS = +stats.walkS.toFixed(1); stats.waitS = +stats.waitS.toFixed(1); stats.frames = fi;
console.log(JSON.stringify(stats)); console.log('ERRS', JSON.stringify(errs.slice(0, 5))); await b.close();
