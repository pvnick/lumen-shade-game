import puppeteer from 'puppeteer-core';
const [,, lvl = '1', N = '80', base = 'http://localhost:8765/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.goto(base + `?capture&autoplay&q=low&level=${lvl}`, { waitUntil: 'load' }); await p.waitForFunction('window.__game && window.__game.frame');
const out = await p.evaluate((lvl, N) => { const G = __game, w = G.world, CYC = w.day + w.night, r = [];
  for (let k = 0; k < N; k++) { const t0 = CYC * k / N; const x = G.solve(lvl, { t0, tEnd: t0 + 2 * CYC }); r.push((x.ok ? '+' : '-') + (t0 / w.day).toFixed(3)); } return r; }, +lvl, +N);
console.log(out.join(' ')); await b.close();
