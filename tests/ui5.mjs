import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'file:///workspace/shade-game/lumen-standalone.html';
const out = process.argv[3] || '/tmp/ui5';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto(url + (url.includes('?') ? '&' : '?') + 'q=low', { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game', { timeout: 60000 }); await new Promise(r => setTimeout(r, 2500));
await p.screenshot({ path: out + '-start.png' });
await p.evaluate(() => document.getElementById('levelsBtn') && document.getElementById('levelsBtn').click()); await new Promise(r => setTimeout(r, 800));
await p.screenshot({ path: out + '-menu.png' });
const items = await p.evaluate(() => [...document.querySelectorAll('#levels button, #levels .lvl')].map(e => e.textContent.trim().slice(0, 60)));
console.log('menu items', JSON.stringify(items));
console.log('ERR', errs); await b.close();

// v6.1 (review #15): fail the run on page errors
{ const E = typeof errs !== 'undefined' ? errs : []; if (E.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS'); }
