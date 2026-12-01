import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const page = await browser.newPage(); const errs=[]; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
await page.goto(process.argv[2], { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2000));
await page.click('#playBtn'); await new Promise(r => setTimeout(r, 1000));
console.log(await page.evaluate(() => typeof __game !== 'undefined' && __game.state), errs);
await browser.close();
