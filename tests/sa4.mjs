import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'file:///workspace/shade-game/lumen-standalone.html';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); const errs = [], warns = [];
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('requestfailed', r => errs.push('reqfail ' + r.url().slice(0, 90)));
p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url().slice(0, 90)); });
await p.goto(url + (url.includes('?') ? '&' : '?') + 'autoplay&q=low', { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.foto', { timeout: 120000 }).catch(e => errs.push('foto not loaded'));
await new Promise(r => setTimeout(r, 4000));
console.log(JSON.stringify(await p.evaluate(() => ({ foto: !!__game.foto, clip: __game.clip, state: __game.state, music: __game.music.ready, ctx: __game.music.ctx && __game.music.ctx.state, title: document.title }))));
console.log('ERRORS', errs, 'WARN', warns.slice(0, 5)); await b.close();

// v6.1 (review #15): fail the run on page errors
{ const E = typeof errs !== 'undefined' ? errs : []; if (E.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS'); }
