import puppeteer from 'puppeteer-core';
const [,, lvl = '1', opts = '{}'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage();
await p.goto(`http://localhost:8765/?capture&autoplay&q=low&level=${lvl}`); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
const r = await p.evaluate((l, o) => __game.solve(+l, o), lvl, JSON.parse(opts));
console.log(JSON.stringify({ ok: r.ok, exp: r.expansions, end: r.tEndF, minM: r.minMeter }));
if (r.steps) for (const s of r.steps) console.log('  ', s.type.padEnd(5), String(s.node).padEnd(10), 'f=' + s.f, 'm=' + s.m, 'sw=' + s.sw, s.label || '', s.gate || '');
await b.close();
