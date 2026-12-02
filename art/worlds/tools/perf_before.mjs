import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const out = {};
for (const q of ['low','mobile','high']) {
  const p = await b.newPage(); await p.setViewport({ width: 844, height: 390 });
  await p.goto(`http://127.0.0.1:${process.argv[2]||8811}/?capture&q=${q}`, { timeout: 300000 }); await p.waitForFunction('window.__game && __game.enter && __game.frame', { timeout: 300000 });
  const r = await p.evaluate(() => { const G = __game; G.startGame(1); try { G.hideCard(); } catch (e) {} G.frame(30, true); window.__lvl = G.level; return { q: G.quality, lvl: G.level, name: G.world && G.world.def && G.world.def.name }; });
  await new Promise(r => setTimeout(r, 1500));
  const st = await p.evaluate(() => { const G = __game; G.frame(2, true); return JSON.parse(JSON.stringify(G.info())); });
  await p.screenshot({ path: `/workspace/lumen-worlds/before/L1-start-${q}.png` }); out[q] = { ...r, st }; await p.close();
}
console.log(JSON.stringify(out)); await b.close();
