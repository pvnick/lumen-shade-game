import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const page = await browser.newPage();
await page.goto('http://localhost:8765/', { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 1000));
for (const t of (process.argv[2]||'0.15,0.35,0.5,0.7,0.85').split(',')) {
  const out = await page.evaluate((t) => {
    const G = __game; G.setTime(+t); G.sky();
    let rows = [];
    for (let z = 84; z >= -84; z -= 3) { let r = ''; for (let x = -48; x <= 48; x += 1.5) { const e = G.expAt(x, 0, z); r += e === 2 ? 'L' : e > 0.62 ? ' ' : e > 0.26 ? ':' : '#'; } rows.push(String(z).padStart(4) + ' ' + r); }
    return rows.join('\n');
  }, t);
  console.log('=== t=' + t + '  (" "=sun ":"=dappled "#"=deep shade, x from -48 to 48)\n' + out);
}
await browser.close();
