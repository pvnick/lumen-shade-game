// drawn mask vs drain test: for several times of day, compare the painted baseline-shade mask with sunShade.hit() on a 0.25 m grid
import puppeteer from 'puppeteer-core';
const [port] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 });
await p.goto(`http://127.0.0.1:${port}/game/?capture&q=high`, { timeout: 300000 });
await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
await p.evaluate(() => { __game.startGame(1); try { __game.hideCard() } catch (e) {} });
await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
await new Promise(r => setTimeout(r, 3000));
const rows = await p.evaluate(() => { const G = __game, W = G.world, ss = W.fingers.sunShade, out = [];
  for (const f of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.9]) { for (let i = 0; i < 6; i++) { G.meter = 100; G.setTime(f); G.frame(2, false); }
    ss.update(); const cv = ss.mesh.material.uniforms.uMask.value.image, ctx = cv.getContext('2d'), st = ss.state, [x0, z0, x1, z1] = st.rect, Wp = st.px[0], Hp = st.px[1];
    const d = ctx.getImageData(0, 0, Wp, Hp).data; let both = 0, drawnOnly = 0, hitOnly = 0, none = 0, edge = 0;
    for (let z = z0; z < z1; z += 0.25) for (let x = x0; x < x1; x += 0.25) {
      const px = Math.min(Wp - 1, Math.floor((x - x0) / (x1 - x0) * Wp)), pz = Math.min(Hp - 1, Math.floor((z - z0) / (z1 - z0) * Hp)); const m = d[(pz * Wp + px) * 4] / 255, h = ss.hit(x, z);
      if (m > 0.02 && m < 0.9) { edge++; continue; }
      if (m >= 0.9 && h) both++; else if (m >= 0.9) drawnOnly++; else if (h) hitOnly++; else none++; }
    const w = ss.weights; out.push(`f=${f} wg=${w.wg.toFixed(2)} we=${w.we.toFixed(2)} o=(${w.o[0].toFixed(2)},${w.o[1].toFixed(2)}) shadedBoth=${both} drawnNotDrain=${drawnOnly} drainNotDrawn=${hitOnly} lit=${none} softEdgeSkipped=${edge}`); }
  return out; });
console.log(rows.join('\n')); await b.close();
