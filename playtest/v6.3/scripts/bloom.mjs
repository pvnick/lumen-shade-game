// Bloom blowout near pale foliage: Foto + camera next to Fern / Plant_Broad (and other alpha-tested foliage) instances,
// q=high (bloom composer) vs q=low, noon and morning; % of clipped (>=250 on all channels) pixels.
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import { execFileSync } from 'child_process';
const OUT = '/workspace/lumen-playtest/v6.3/art/bloom/'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const res = [];
for (const q of (process.env.QS || 'high,mobile').split(',')) {
  const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
  await p.goto(`https://lumen-shade-game.pvnick.workers.dev/?capture&q=${q}`, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  for (const l of [0, 2, 1]) {
    const fol = await p.evaluate(l => { const G = __game; G.startGame(l); (__game.hideCard && __game.hideCard()); G.frame(3, false); const names = {}; const out = []; const M4 = G.world.group.matrixWorld.constructor; const im = new M4(), m = new M4(); const s = G.P.pos;
      G.world.group.traverse(o => { if (!o.isInstancedMesh) return; const mn = (Array.isArray(o.material) ? o.material[0] : o.material)?.name || ''; names[o.name + '|' + mn] = o.count; if (!/fern|plant|broad|bush|leaf|leaves|hosta|foliage/i.test(o.name + ' ' + mn)) return;
        let best = null, bd = 1e9; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); m.multiplyMatrices(o.matrixWorld, im); const e = m.elements; const d = Math.hypot(e[12] - s.x, e[14] - s.z); if (d < bd && d > 3) { bd = d; best = { n: o.name, mn, x: e[12], y: e[13], z: e[14] }; } } if (best) out.push(best); });
      return { names, out }; }, l);
    if (q === 'high') res.push({ l, names: fol.names });
    for (const f0 of fol.out.slice(0, 4)) for (const f of [0.3, 0.45]) {
      await p.evaluate((f0, f) => { const G = __game; G.setTime(f); const px = f0.x + 1.4, pz = f0.z + 1.0; const gy = G.findGround(px, pz, f0.y + 3); G.teleport(px, gy < -1e6 ? f0.y : gy, pz); G.yaw = Math.atan2(1.4, 1.0); G.dist = 2.4; G.pitch = 0.1; G.meter = 100; G.frame(40, false); G.frame(1, true); }, f0, f);
      const name = `L${l}_${f0.n}_f${f}_${q}`; const path = OUT + name + '.png'; await p.screenshot({ path });
      const m = JSON.parse(execFileSync('python3', ['-c', `import numpy as np,json;from PIL import Image;a=np.asarray(Image.open('${path}').convert('RGB'));c=(a.min(2)>=250);print(json.dumps({'clipPct':round(100*float(c.mean()),2),'clipPctCentre':round(100*float(c[135:405,240:720].mean()),2)}))`]).toString());
      res.push({ name, q, l, f, n: f0.n, ...m }); console.log(JSON.stringify(res.at(-1)));
    }
  }
  await p.close();
}
fs.writeFileSync(OUT + 'bloom.json', JSON.stringify(res, null, 1)); await b.close();
