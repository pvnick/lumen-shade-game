import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
const t = process.argv[2] || '0.3';
await page.goto('http://localhost:8765/?t=' + t + '&autoplay', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 1500));
const res = await page.evaluate(() => {
  const G = window.__game, log = [];
  const wps = [[0,-60],[0,-36],[6,-31],[9.5,-15],[12.4,-13.2],[11.3,-10],[18.7,1],[17.6,3.2],[18.6,4.95],[11.4,15],[8.3,16.2],[11.2,19.2],[14.4,22.4],'J',[21,28.8],[19.6,31.6],[20.9,33],[11.1,42.8],[8.6,44.6],[9.4,47.5],[4,62],[0,74]];
  G.keys.ShiftLeft = true;
  let i = 0, t = 0;
  while (i < wps.length && t < 120 && G.state === 'play' || (G.state==='ko' && t<120)) {
    if (wps[i]==='J') { G.jump(); i++; continue; }
    const [x, z] = wps[i]; const dx = x - G.P.pos.x, dz = z - G.P.pos.z;
    if (Math.hypot(dx, dz) < 0.6) { log.push(`wp${i} t=${t.toFixed(1)} y=${G.P.pos.y.toFixed(2)} st=${G.status} m=${G.meter.toFixed(0)}`); i++; continue; }
    G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true;
    G.sim(0.1); t += 0.1;
    if (Math.round(t*10) % 20 === 0) log.push(`  t=${t.toFixed(1)} p=${G.P.pos.x.toFixed(1)},${G.P.pos.y.toFixed(1)},${G.P.pos.z.toFixed(1)} st=${G.status} e=${G.exposure.toFixed(2)} m=${G.meter.toFixed(0)} c=${G.creatures} s=${G.state}`);
  }
  log.push('final state ' + G.state + ' wp ' + i + ' t ' + t.toFixed(1));
  return log.join('\n');
});
console.log(res); console.log('errors', errs);
await page.screenshot({ path: '/workspace/shade-game-shots/route-end-' + t + '.png' });
await browser.close();
