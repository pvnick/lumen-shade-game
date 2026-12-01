import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForSelector('#playBtn', { visible: true, timeout: 180000 });
const r = () => p.evaluate(() => { const e = document.getElementById('playBtn').getBoundingClientRect(); const pn = document.querySelector('#start .panel'); const cs = getComputedStyle(pn), bs = getComputedStyle(document.body), st = getComputedStyle(document.getElementById('start')); return { playTop: Math.round(e.top), playBottom: Math.round(e.bottom), panelOverflowY: cs.overflowY, panelMaxH: cs.maxHeight, startOverflow: st.overflowY, bodyOverflow: bs.overflow, scrollY, panelScrollTop: pn.scrollTop, startScrollTop: document.getElementById('start').scrollTop }; });
console.log('before', JSON.stringify(await r()));
const c = await p.createCDPSession();
for (let i = 0; i < 3; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 420, y: 330 }] }); for (let k = 1; k <= 10; k++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 420, y: 330 - k * 25 }] }); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await new Promise(r => setTimeout(r, 400)); }
console.log('after swipe', JSON.stringify(await r()));
await c.send('Input.synthesizeScrollGesture', { x: 420, y: 300, yDistance: -400, gestureSourceType: 'touch' }).catch(e => console.log('gesture err', e.message));
await new Promise(r => setTimeout(r, 800)); console.log('after scrollGesture', JSON.stringify(await r()));
await p.screenshot({ path: '/workspace/lumen-playtest/ac6da95/mobile/iphone-landscape_title_after_swipe.png' });
await b.close();
