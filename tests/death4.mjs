import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto((process.argv[2] || 'http://localhost:8765/') + '?t=0.4&capture&autoplay'); await p.waitForFunction('window.__game && window.__game.foto', { timeout: 120000 });
console.log(await p.evaluate(() => { const G = __game, out = []; G.teleport(32, 0.2, 64); G.meter = 3; let t = 0, prev = '';
  for (let i = 0; i < 120; i++) { G.frame(1, false); t += 1 / 30; const ov = !document.getElementById('dead')?.classList.contains('hidden'); const s = `${G.state}/${G.clip}/vis=${G.player ? G.player.visible : '?'}/overlay=${ov}`; if (s !== prev) { out.push(t.toFixed(2) + ' ' + s); prev = s; } }
  return out.join('\n'); }));
console.log('ERR', errs); await b.close();
