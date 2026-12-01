import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 400, height: 300 });
await page.goto('http://127.0.0.1:8817/test/index.html', { waitUntil: 'load' }); await page.waitForFunction('window.__ready === true', { timeout: 120000 });
console.log((await page.evaluate(() => window.__report.boneNames)).join(' '));
await browser.close();
