import puppeteer from 'puppeteer-core';
const [,, lvl = '1', ptsJson = '[]'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://localhost:8765/?capture&autoplay&q=low&level=${lvl}`); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
const out = await p.evaluate((pts) => { const G = __game, K = G.K, w = G.world, OX = w.bounds[0]; const rows = [];
  const fs = []; for (let f = 0.1; f <= 0.91; f += 0.05) fs.push(+f.toFixed(2));
  rows.push('pt'.padEnd(16) + fs.map(f => String(f).padStart(5)).join(''));
  for (const [nm, x, y, z] of pts) { let r = nm.padEnd(16); for (const f of fs) { K.setSunAt(f * w.day); w.def.apply(w, K, f * w.day, true, w.sw); const v = new K.V3(x, y, z); let e = K.sunExposure(v); if (w.def.light) e = Math.max(e, w.def.light(w, K, v)); if (K.nearLamp(v)) e = 9; r += (e === 9 ? '  L' : e.toFixed(2)).padStart(5); } rows.push(r); }
  return rows.join('\n'); }, JSON.parse(ptsJson));
console.log(out); console.log(errs); await b.close();
