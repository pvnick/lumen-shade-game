// Art checks on q=high: bloom blowout near pale leaves (Fern / Plant_Broad / pale foliage instances near the camera), cottage
// photos + collider dump for the eave-overlap analysis, light-state readability stills.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT = '/workspace/lumen-playtest/ac6da95/art/'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const res = { bloom: [], cottages: [], colliders: null };
for (const q of ['high', 'low']) {
  const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
  await p.goto(`https://lumen-shade-game.pvnick.workers.dev/?capture&q=${q}`, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  for (const l of [0, 2]) {
    const fol = await p.evaluate(l => { const G = __game; G.startGame(l); document.getElementById('lvlCard').classList.add('hidden'); G.frame(5, false); const out = []; const M4 = G.world.group.matrixWorld.constructor; const im = new M4(), m = new M4();
      G.world.group.traverse(o => { if (!o.isInstancedMesh || !/Fern|Plant_Broad|Bush|Leaf|Leaves|Hydrangea/i.test(o.name)) return; for (let i = 0; i < o.count; i += Math.max(1, Math.floor(o.count / 6))) { o.getMatrixAt(i, im); m.multiplyMatrices(o.matrixWorld, im); const e = m.elements; out.push({ n: o.name, x: e[12], y: e[13], z: e[14] }); } });
      const s = G.P.pos; out.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)); return out.slice(0, 4); }, l);
    for (const [k, f0] of fol.entries()) for (const f of [0.3, 0.45]) {
      await p.evaluate((f0, f) => { const G = __game; G.setTime(f); const gy = G.findGround(f0.x + 1.6, f0.z + 1.2, 50); G.teleport(f0.x + 1.6, gy < -1e6 ? f0.y : gy, f0.z + 1.2); G.yaw = Math.atan2(1.6, 1.2) ; G.dist = 2.6; G.pitch = 0.12; G.meter = 100; G.frame(8, true); }, f0, f);
      const name = `bloom_L${l}_${k}_${f0.n}_f${f}_${q}`; await p.screenshot({ path: OUT + name + '.png' }); res.bloom.push({ name, q, l, f, n: f0.n, at: [f0.x, f0.y, f0.z] });
    }
  }
  if (q === 'high') {
    res.colliders = await p.evaluate(() => { __game.enter(0); const W = __game.world; return { boxes: W.boxes, cyls: W.cyls }; });
    const C = [[-11, -70, 7, 6, 3.4, 0.1], [11, -71, 6, 6, 3.2, -0.15], [-15, -58, 6, 7, 3.6, 0.3], [8, -59, 7, 5, 3.4, 0], [-10, -50, 6, 6, 3.8, -0.2], [17, -53, 6, 8, 3.6, 0.1], [-19, -40, 7, 6, 3.4, 0.2], [15, -37, 8, 6, 4.4, -0.1], [-8, -30, 6, 6, 3.4, 0], [21, -27, 6, 6, 3.4, 0.4], [-24, -27, 6, 5, 3.2, -0.3], [-24, -74, 6, 6, 3.4, 0.5], [24, -64, 6, 6, 3.6, -0.4]];
    for (const [i, c] of C.entries()) for (const side of [0, 1]) {
      await p.evaluate((c, side) => { const G = __game; G.startGame(0); document.getElementById('lvlCard').classList.add('hidden'); G.setTime(0.4); const [x, z, w, d, h, yaw] = c; const a = yaw + (side ? Math.PI / 2 : 0) + (x < 0 ? 0 : Math.PI); const R = (side ? w : d) / 2 + 4.5; const px = x + Math.sin(a) * R * (x < 0 ? 1 : 1), pz = z + Math.cos(a) * R; G.teleport(px, 0, pz); G.yaw = Math.atan2(px - x, pz - z); G.dist = 7; G.pitch = 0.25; G.meter = 100; G.frame(8, true); }, c, side);
      await p.screenshot({ path: `${OUT}cottage_${i}_${side ? 'side' : 'front'}.png` });
    }
    // light-state readability stills per level: sun / dapple / shade spots from the solver route at noon
    for (const l of [0, 1, 2, 3, 4, 5]) {
      await p.evaluate(l => { const G = __game; G.startGame(l); document.getElementById('lvlCard').classList.add('hidden'); G.setTime(l === 0 ? 0.35 : 0.45); G.dist = 9; G.pitch = 0.5; G.frame(10, true); }, l);
      await p.screenshot({ path: `${OUT}states_L${l}_start.png` });
      const pts = await p.evaluate(l => { const G = __game, s = G.P.pos, out = { sun: null, dapple: null, shade: null }; for (let r = 2; r < 30 && !(out.sun && out.dapple && out.shade); r += 1.5) for (let a = 0; a < 6.28; a += 0.4) { const x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; const y = G.findGround(x, z, s.y + 0.6); if (y < -1e6 || Math.abs(y - s.y) > 0.6) continue; const e = G.expAt(x, y + 0.5, z); const k = e >= 0.85 && e < 2 ? 'sun' : e >= 0.3 && e < 0.85 ? 'dapple' : e < 0.3 ? 'shade' : null; if (k && !out[k]) out[k] = [x, y, z, +e.toFixed(2)]; } return out; }, l);
      for (const k of ['sun', 'dapple', 'shade']) { if (!pts[k]) continue; await p.evaluate(q => { const G = __game; G.teleport(q[0], q[1], q[2]); G.meter = 100; G.frame(10, true); }, pts[k]); await p.screenshot({ path: `${OUT}states_L${l}_${k}.png` }); }
      res['states' + l] = pts;
    }
  }
  await p.close();
}
fs.writeFileSync(OUT + 'art.json', JSON.stringify(res)); await b.close(); console.log('done', res.bloom.length);
