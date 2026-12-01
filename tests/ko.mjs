import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const page = await browser.newPage(); const errs=[]; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8765/?t=0.4&autoplay', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 1000));
const r = await page.evaluate(() => { const G = __game, log = [];
  G.teleport(-40, 0, 40);
  for (let i = 0; i < 40; i++) { G.sim(0.25); log.push(`${(i*0.25).toFixed(2)} ${G.status} m=${G.meter.toFixed(0)} c=${G.creatures} ${G.state} p=${G.P.pos.x.toFixed(1)},${G.P.pos.z.toFixed(1)}`); }
  // win test
  G.teleport(0, 0, 74.8); G.sim(0.2); log.push('after goal: ' + G.state);
  return log.join('\n'); });
console.log(r, errs);
await page.screenshot({ path: '/workspace/shade-game-shots/win.png' });
await browser.close();
