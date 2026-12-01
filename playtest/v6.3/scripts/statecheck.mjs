// Is the HUD light status consistent with expAt at Foto? L3/L4 spots from art.mjs, longer settle.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=high', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
for (const l of [0, 3, 4]) {
  const r = await p.evaluate(l => { const G = __game; G.startGame(l); G.hideCard(); G.frame(5, false); const s = G.P.pos, res = [];
    for (let r = 2; r < 30 && res.length < 9; r += 3) for (let a = 0; a < 6.28 && res.length < 9; a += 1.1) { const x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; const y = G.findGround(x, z, s.y + 0.6); if (y < -1e6 || Math.abs(y - s.y) > 0.6) continue;
      const e0 = G.expAt(x, y + 0.5, z); G.teleport(x, y, z); G.meter = 100; G.frame(60, false); const st = document.getElementById('status')?.textContent; const p2 = G.P.pos; res.push([+e0.toFixed(2), +G.expAt(p2.x, p2.y + 0.5, p2.z).toFixed(2), st, +p2.x.toFixed(1), +p2.z.toFixed(1)]); }
    return res; }, l);
  console.log('L' + l, JSON.stringify(r));
}
await b.close();
