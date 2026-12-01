import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
console.log(await p.evaluate(() => { __game.enter(0); const W = __game.world; return JSON.stringify(Object.fromEntries(Object.entries(W).map(([k, v]) => [k, Array.isArray(v) ? 'arr' + v.length + ':' + JSON.stringify(v[0])?.slice(0, 200) : typeof v === 'object' && v ? 'obj:' + Object.keys(v).slice(0, 12) : String(v).slice(0, 60)]))); }));
await b.close();
