// Spot-check Neon's two collision "blockers": L7 dip z 86..96 fall-through, L5 sprint into stone box#16 near (25000, 151.9).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto('http://127.0.0.1:8770/?capture&q=high', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
await p.evaluate(() => document.getElementById('start').classList.add('hidden'));
const r = await p.evaluate(() => { const G = __game, P = G.P, out = {};
  const run = (lvl, from, yaw, sprint, frames) => { G.enter(lvl); G.hideCard(); G.setTime(0.45); const y = G.findGround(from[0], from[1], 5); G.teleport(from[0], y + 0.05, from[1]); P.vel.set(0, 0, 0); G.frame(3, false); const tr = [];
    for (let f = 0; f < frames; f++) { G.yaw = yaw; G.keys.KeyW = true; G.keys.ShiftLeft = sprint; G.meter = 100; G.frame(1, false); const g = G.findGround(P.pos.x, P.pos.z, P.pos.y + 1); tr.push([+P.pos.z.toFixed(2), +P.pos.y.toFixed(2), +g.toFixed(2), G.state]); if (G.state !== 'play') break; }
    for (const k in G.keys) G.keys[k] = false; return tr; };
  // camera yaw convention from replay: yaw = atan2(-dx,-dz); moving +z => yaw = atan2(0,-1) = PI
  out.L7 = run(7, [27000, 82], Math.PI, false, 120).filter((_, i) => i % 4 === 0);
  out.L5 = run(5, [25000, 147], Math.PI, true, 90).filter((_, i) => i % 3 === 0);
  out.L5walk = run(5, [25000, 147], Math.PI, false, 90).filter((_, i) => i % 6 === 0);
  return out; });
console.log(JSON.stringify(r)); await b.close();
