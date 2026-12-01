// Prism Hollow: the crystal door's collision closes instantly while its mesh is still raised (invisible wall).
import { open, shot } from './lib.mjs';
const { b, p, errs } = await open('?capture&q=low', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
const r = await p.evaluate(() => { const G = __game; G.startGame(3); document.getElementById('lvlCard').classList.add('hidden'); const w = G.world; G.setTime(0.5); w.sw[0] = 0; w.sw[1] = 1; G.frame(90, false);
  const d = w.nav.nodes.find(n => /D/.test(n.name)); G.teleport(d.p[0], 0, d.p[2] - 4); G.yaw = Math.PI; G.pitch = 0.25; G.dist = 6; G.frame(10, false); w.sw[1] = 2; G.frame(1, false);
  const z0 = G.P.pos.z; G.keys.KeyW = true; G.frame(12, false); G.keys.KeyW = false; return { doorOpen: w.doorOpen, meshOpen: +w.door.a.toFixed(2), walkedZ: +(G.P.pos.z - z0).toFixed(2), blockedAtZ: +G.P.pos.z.toFixed(2), doorZ: d.p[2] }; });
await p.evaluate(() => __game.frame(1)); await shot(p, 'prism_door_invisible_wall'); console.log(JSON.stringify(r)); await b.close();
