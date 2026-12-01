import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/', { timeout: 180000 }); await p.waitForFunction('window.__game');
await p.evaluate(() => { __game.startGame(0); __game.hideCard(); });
const code = fs.readFileSync('/workspace/lumen-playtest/v6.3/perf/fps_bookmarklet.txt', 'utf8').trim().replace(/^javascript:/, '');
await p.evaluate(code); await new Promise(r => setTimeout(r, 5000));
console.log(await p.evaluate(() => [window.__fpsEl.textContent, JSON.stringify(__game.info())]));
await p.screenshot({ path: '/workspace/lumen-playtest/v6.3/perf/bookmarklet_overlay.png' }); await b.close();
