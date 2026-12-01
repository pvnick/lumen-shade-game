import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8799/art/v7/preview/gazetest.html'); await p.waitForFunction('document.title === "done" || window.__err', { timeout: 300000 }).catch(e => errs.push(String(e)));
console.log(JSON.stringify(await p.evaluate('window.__res'), null, 0), errs.join('|')); await b.close();
