// Drifting Isles: does the visible island top (rendered up-faces near the collider top) extend past the physics box?
// Reuses the triangle bake from collision2.mjs. For each island box, march outward from its centre in 16 directions (5 cm steps)
// and record: physics edge (last point findGround == top) vs visual edge (last point with a rendered up-face within 0.6 m of the top).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const src = fs.readFileSync(new URL('./collision2.mjs', import.meta.url), 'utf8').split('\n');
const s0 = src.findIndex(l => l.startsWith('await p.evaluate(() => {')), s1 = src.findIndex(l => l.trim().startsWith('phys(x, z)'));
const setup = src.slice(s0 + 1, s1).join('\n') + '\n  };';
const Q = process.env.Q || 'high'; const LV = +(process.env.LV || 5);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + Q, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
await p.evaluate(l => { __game.startGame(l); __game.hideCard(); __game.frame(3, false); }, LV);
await p.evaluate(new Function(setup));
const r = await p.evaluate(() => { const G = __game, W = G.world, cs = __cs; const bake = cs.bake(); const out = [];
  for (const bx of W.boxes) { if (bx.hw < 4 || bx.hd < 4) continue; const top = bx.y1; const row = { box: [bx.x, bx.z, bx.hw, bx.hd, top], dirs: [] };
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, dx = Math.cos(a), dz = Math.sin(a); let phys = 0, vis = 0, visName = '', gap = 0, far = null;
      for (let d = 0; d < 20; d += 0.05) { const x = bx.x + dx * d, z = bx.z + dz * d; if (Math.abs(G.findGround(x, z, top + 0.3) - top) < 0.05) phys = d;
        const h = cs.vray(x, z).find(h => h[1] > 0.3 && Math.abs(h[0] - top) < 0.6); if (h && gap < 0.25) { vis = d; visName = cs.names[h[2]]; gap = 0; } else if (!h) gap += 0.05; else if (far == null && d > phys + 1) far = [+d.toFixed(2), cs.names[h[2]].split(':')[0]]; }
      row.dirs.push({ deg: k * 22.5, phys: +phys.toFixed(2), vis: +vis.toFixed(2), over: +(vis - phys).toFixed(2), mesh: visName, detached: far }); }
    row.maxOver = Math.max(...row.dirs.map(d => d.over)); out.push(row); }
  return { bake, out }; });
fs.writeFileSync(`/workspace/lumen-playtest/v6.3/collision/isleedge_${Q}.json`, JSON.stringify(r, null, 1));
for (const o of r.out) console.log(JSON.stringify(o.box), 'maxOver', o.maxOver, JSON.stringify(o.dirs.filter(d => d.over > 0.3).map(d => [d.deg, d.phys, d.vis, d.mesh.split(':')[0], d.detached])));
await b.close();
