// v6.3 mobile perf proxy (SwiftShader can't give real GPU FPS): per level and quality at phone viewports,
// CPU ms per simulated frame (game update only, __game.sim) with CPU throttle 1x/4x/6x, walking forward;
// render-side load: draw calls + triangles after a real render (renderer.info), canvas size, and SwiftShader frame ms (floor only).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV = { 'iphone-portrait': [390, 844, 3], 'pixel-landscape': [915, 412, 2.625] };
const OUTF = process.env.OUTF || '/workspace/lumen-playtest/v6.3/logs/sim_cost.json'; const out = [];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const dev of (process.env.DEVS || 'iphone-portrait,pixel-landscape').split(',')) for (const q of (process.env.QS || 'mobile,high,low').split(',')) for (const thr of (process.env.THR || '1,4,6').split(',').map(Number)) {
  const [W, H, dpr] = DEV[dev]; const p = await b.newPage(); await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: dpr });
  await p.evaluateOnNewDocument(() => { window.__gl = { calls: 0, prims: 0 }; for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) { const P = C.prototype;
    const wrap = (n, cnt) => { const o = P[n]; if (!o) return; P[n] = function (...a) { window.__gl.calls++; window.__gl.prims += cnt(a); return o.apply(this, a); }; };
    wrap('drawElements', a => a[1] / 3); wrap('drawArrays', a => a[2] / 3); wrap('drawElementsInstanced', a => a[1] / 3 * a[4]); wrap('drawArraysInstanced', a => a[2] / 3 * a[3]); } });
  const c = await p.createCDPSession(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + q, { waitUntil: 'load', timeout: 300000 }); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 300000 });
  await c.send('Emulation.setCPUThrottlingRate', { rate: thr });
  for (const l of [0, 1, 2, 3, 4, 5]) {
    const r = await p.evaluate(async l => { const G = __game; G.startGame(l); G.hideCard(); G.press('begin'); G.frame(3, false); G.keys.KeyW = true;
      G.sim(0.5); const reps = []; for (let k = 0; k < 3; k++) { const t = performance.now(); G.sim(2); reps.push((performance.now() - t) / 60); } G.keys.KeyW = false;
      reps.sort((a, b) => a - b); G.frame(1, true); __gl.calls = 0; __gl.prims = 0; let t = performance.now(); G.frame(1, true); const draw1 = performance.now() - t; const info = G.info();
      return { simMs: +reps[1].toFixed(2), simMsMin: +reps[0].toFixed(2), swiftFrameMs: +draw1.toFixed(0), calls: info.calls, tris: info.tris, glCalls: __gl.calls, glTris: Math.round(__gl.prims), quality: G.quality, canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height] }; }, l);
    const row = { dev, q, thr, level: l, ...r }; out.push(row); console.log(JSON.stringify(row)); fs.writeFileSync(OUTF, JSON.stringify(out, null, 1));
  }
  await p.close();
}
await b.close();
