// CPU cost per simulated frame (no draw) via ?capture __game.frame(n,false), plus draw cost with draw=true, at CPU throttle 1x/4x. iPhone portrait viewport.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const out = []; const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const thr of [1, 4]) for (const q of ['low', 'high']) {
  const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: thr });
  await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + q, { waitUntil: 'load', timeout: 300000 }); await p.waitForFunction('window.__game', { timeout: 300000 });
  for (const l of [0, 2, 5]) {
    const r = await p.evaluate(async l => { __game.startGame(l); __game.frame(5, false); __game.keys && (__game.keys.KeyW = true);
      let t = performance.now(); __game.sim(4); const sim = (performance.now() - t) / 120;
      t = performance.now(); __game.frame(3, true); const draw = (performance.now() - t) / 3; return { simMs: +sim.toFixed(2), simPlusDrawMs: +draw.toFixed(0), ...__game.info(), canvas: [document.querySelector('canvas').width, document.querySelector('canvas').height] }; }, l);
    const row = { thr, q, level: l, ...r }; out.push(row); console.log(JSON.stringify(row));
  }
  await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/ac6da95/logs/sim_cost.json', JSON.stringify(out, null, 1)); await b.close();
