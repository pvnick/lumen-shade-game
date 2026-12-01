// Elder Canopy: what happens on the forest floor (no kill plane)? Time until dark, and can Foto climb back?
import { open, shot } from './lib.mjs';
const { b, p, errs } = await open('?capture&q=low', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
const r = await p.evaluate(() => { const G = __game; G.startGame(2); document.getElementById('lvlCard').classList.add('hidden'); const st = G.world.def.start; const out = [];
  for (const [dx, dz] of [[10, 10], [-15, 30], [20, 50], [-30, 5]]) { G.startGame(2); document.getElementById('lvlCard').classList.add('hidden'); G.setTime(0.3); G.teleport(st[0] + dx, 0, st[2] + dz); G.frame(2, false); const y0 = G.P.pos.y; let t = 0, maxY = y0; for (; t < 30 * 25 && G.state === 'play'; t++) { G.yaw = t / 40; G.keys.KeyW = true; if (t % 20 === 0) G.jump(); G.frame(1, false); maxY = Math.max(maxY, G.P.pos.y); } G.keys.KeyW = false; out.push({ at: [dx, dz], y0: +y0.toFixed(1), status: G.status, maxY: +maxY.toFixed(1), secsToDark: +(t / 30).toFixed(1), state: G.state }); }
  return out; });
console.log(JSON.stringify(r)); await p.evaluate(() => { const G = __game; G.startGame(2); document.getElementById('lvlCard').classList.add('hidden'); const st = G.world.def.start; G.setTime(0.3); G.teleport(st[0] + 10, 0, st[2] + 10); G.frame(60); }); await shot(p, 'canopy_floor');
console.log('ERRS', JSON.stringify(errs.slice(0, 5))); await b.close();
