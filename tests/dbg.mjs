import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage();
await p.goto(`http://localhost:8765/?capture&autoplay&q=low&level=2`); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
console.log(await p.evaluate(() => { const G = __game; G.enter(2); G.clockT = 0.47 * G.DAY; G.world.sw = [0, 1]; G.frame(5, false); const w = G.world;
  return JSON.stringify({ sw: w.sw, eyeLit: w.eyeLit, segs: w.segs, lock: w.lockLit, door: w.doorOpen, vis: w.beamMeshes.map(m => [m.visible, m.position.toArray().map(v => +v.toFixed(1)), m.scale.z]) }); }));
await b.close();
