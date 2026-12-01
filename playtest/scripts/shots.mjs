// High-quality screenshots along each level's solver route (feel/clarity review), plus the idle-at-start deaths.
import { open, shot } from './lib.mjs';
const { b, p, errs } = await open('?capture&q=high', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
// idle at the entrance while the intro card is up
for (const l of [4, 5]) { await p.evaluate(l => { __game.startGame(l); }, l); let died = null;
  for (let i = 0; i < 270; i += 15) { const s = await p.evaluate(() => { __game.frame(15, false); return { st: __game.state, m: __game.meter, card: !document.getElementById('lvlCard').classList.contains('hidden') }; }); if (s.st === 'dead' && !died) { died = i / 30; await p.evaluate(() => __game.frame(1)); await shot(p, `idle_start_death_L${l}`); } if (i === 150) { await p.evaluate(() => __game.frame(1)); await shot(p, `idle_start_5s_L${l}`); } }
  console.log('idle', l, 'died at', died); }
for (const l of [1, 2, 3, 4, 5]) {
  const steps = await p.evaluate(l => { const plan = __game.solve(l, { margin: 25 }); return plan.ok ? plan.steps.map(s => ({ p: s.p, t: s.t, type: s.type, node: s.node })) : []; }, l);
  const pick = [0.2, 0.45, 0.7, 0.95].map(q => steps[Math.min(steps.length - 1, Math.floor(q * steps.length))]).filter(Boolean);
  let k = 0; for (const s of pick) { await p.evaluate((l, s) => { const G = __game; G.startGame(l); document.getElementById('lvlCard').classList.add('hidden'); G.clockT = s.t ?? G.clockT; G.teleport(s.p[0], s.p[1], s.p[2]); G.frame(20); }, l, s); await shot(p, `hq_L${l}_${k++}_${s.type}`); }
  console.log('shots', l, steps.length);
}
// the Vale
for (const [f, z] of [[0.3, -60], [0.5, 10], [0.75, 60], [1.1, -78]]) { await p.evaluate((f, z) => { const G = __game; G.startGame(0); G.setTime(f); G.teleport(0, 0, z); G.frame(20); }, f, z); await shot(p, `hq_vale_f${f}`); }
console.log('ERRS', JSON.stringify(errs.slice(0, 5))); await b.close();
