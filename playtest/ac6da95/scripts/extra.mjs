// Falls: Elder Canopy forest floor (no killY) and Drifting Isles cloud sea (killY); Prism door close vs. mesh.
import { open, shot } from './lib.mjs';
const { b, p, errs } = await open('?capture&q=low', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
const r = await p.evaluate(() => { const G = __game, o = {};
  // canopy: step off the first bridge onto the forest floor, then try to get back up for 20 s
  G.startGame(2); document.getElementById('lvlCard').classList.add('hidden'); const st = G.world.def.start; G.teleport(st[0] + 6, st[1], st[2] + 8); let t = 0, landed = null; for (; t < 30 * 20 && G.state === 'play'; t++) { G.frame(1, false); if (landed === null && G.P.ground) landed = +G.P.pos.y.toFixed(2); }
  o.canopyFall = { landedY: landed, secsToDark: +(t / 30).toFixed(1), state: G.state, hint: document.getElementById('hint').textContent };
  // isles: walk off the start isle
  G.startGame(5); document.getElementById('lvlCard').classList.add('hidden'); G.yaw = 0; G.keys.KeyW = true; let n = 0; while (G.state === 'play' && n++ < 600) G.frame(1, false); G.keys.KeyW = false; const fellAt = n / 30; G.frame(40, false);
  o.islesFall = { secsToFall: +fellAt.toFixed(1), stateAfter: G.state, pos: [G.P.pos.x, G.P.pos.y, G.P.pos.z].map(v => +v.toFixed(1)), hint: document.getElementById('hint').textContent, deaths: G.deaths };
  // prism door: closing makes the collision solid at once while the crystal mesh is still raised (invisible wall)
  G.startGame(3); const w = G.world; G.setTime(0.5); w.sw[0] = 0; w.sw[1] = 1; G.frame(90, false); const a0 = w.door.a; w.sw[1] = 2; G.frame(1, false);
  o.doorClose = { meshOpenBefore: +a0.toFixed(2), doorOpenAfter1f: w.doorOpen, meshOpenAfter1f: +w.door.a.toFixed(2) };
  return o; });
console.log(JSON.stringify(r)); await p.evaluate(() => __game.frame(1)); await shot(p, 'after_extra');
console.log('ERRS', JSON.stringify(errs.slice(0, 5))); await b.close();
