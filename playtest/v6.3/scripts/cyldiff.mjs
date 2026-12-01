// Which colliders differ between qualities in a level (argv[2])?
import puppeteer from 'puppeteer-core';
const L = +(process.argv[2] || 2); const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const R = {};
for (const q of ['high', 'low']) { const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + q, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
  R[q] = await p.evaluate(L => { const G = __game; G.startGame(L); const W = G.world; const f = v => typeof v === 'number' ? +v.toFixed(2) : v; return { cyls: W.cyls.map(c => JSON.stringify(c, (k, v) => f(v))), boxes: W.boxes.map(c => JSON.stringify(c, (k, v) => f(v))), ramps: (W.ramps || []).length }; }, L); await p.close(); }
const only = (a, b) => a.filter(x => !b.includes(x));
console.log(JSON.stringify({ cylsOnlyHigh: only(R.high.cyls, R.low.cyls), cylsOnlyLow: only(R.low.cyls, R.high.cyls), boxesOnlyHigh: only(R.high.boxes, R.low.boxes), boxesOnlyLow: only(R.low.boxes, R.high.boxes), sample: R.high.cyls.slice(0, 2) }, null, 1)); await b.close();
