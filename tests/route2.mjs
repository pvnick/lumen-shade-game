import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
const t = process.argv[2] || '0.13', sprint = process.argv[3] !== 'walk';
await p.goto('http://localhost:8765/?q=low&t=' + t + '&autoplay', { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 2500));
const res = await p.evaluate((sprint) => {
  const G = window.__game, log = [];
  const wps = [[0,-60],[0,-36],[6,-31],[9.5,-15],[12.4,-13.2],[11.3,-10],[14.4,-5.2],'J',[18.7,1],[17.6,3.2],[18.6,4.95],[11.4,15],[8.3,16.2],[11.2,19.2],[14.5,21.5],[19.4,28.6],['C',22,31],[20.6,33.2],[11.6,43.2],[8.6,44.6],[9.4,47.5],[4,61],[0,63], ...G.MAZE.path, [0,121],[0,126],[0,137.3]];
  G.keys.ShiftLeft = sprint;
  let i = 0, t = 0, minM = 100, deaths = 0, last = 'play';
  while (i < wps.length && t < 400 && G.state !== 'won') {
    if (G.state === 'dead') { if (last !== 'dead') { deaths++; log.push(`DIED at t=${t.toFixed(1)} p=${G.P.pos.x.toFixed(1)},${G.P.pos.z.toFixed(1)} wp${i}`); } last='dead'; G.sim(0.1); t+=0.1; continue; }
    last = G.state;
    const w = wps[i];
    if (w === 'J') { G.jump(); i++; continue; }
    if (w[0] === 'C') { const dx = w[1]-G.P.pos.x, dz = w[2]-G.P.pos.z; G.yaw = Math.atan2(-dx,-dz); G.keys.KeyW = true; G.sim(0.1); t+=0.1; if (G.P.pos.y > 7.2) { log.push(`climbed t=${t.toFixed(1)}`); i++; } continue; }
    const [x, z] = w; const dx = x - G.P.pos.x, dz = z - G.P.pos.z;
    if (Math.hypot(dx, dz) < 0.7) { log.push(`wp${i} (${x.toFixed(0)},${z.toFixed(0)}) t=${t.toFixed(1)} y=${G.P.pos.y.toFixed(1)} st=${G.status} m=${G.meter.toFixed(0)}`); i++; continue; }
    G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true;
    G.sim(0.1); t += 0.1; minM = Math.min(minM, G.meter);
  }
  log.push(`final ${G.state} wp ${i}/${wps.length} t=${t.toFixed(1)} minMeter=${minM.toFixed(0)} deaths=${deaths} pos=${G.P.pos.x.toFixed(1)},${G.P.pos.y.toFixed(1)},${G.P.pos.z.toFixed(1)}`);
  return log.join('\n');
}, sprint);
console.log(res); console.log('errors', errs); await b.close();
