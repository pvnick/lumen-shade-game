// Probe: open menu by tMenu, check Close by tap (before/after swipe) at a given device.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV = { 'iphone-portrait': [390, 844], 'iphone-landscape': [844, 390], 'pixel-portrait': [412, 915], 'pixel-landscape': [915, 412] };
const dev = process.argv[2] || 'iphone-portrait', [W, H] = DEV[dev]; const SH = '/workspace/lumen-playtest/v6.3/mobile/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 1, isLandscape: W > H });
const cdp = await p.createCDPSession(); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: W < H ? { top: 47, bottom: 34, left: 0, right: 0 } : { top: 0, bottom: 21, left: 47, right: 47 } });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && window.__game.frame');
const F = (n = 1, d = false) => p.evaluate((n, d) => __game.frame(n, d), n, d);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i })) });
const rect = s => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s);
const tapAt = async (x, y) => { await touch('touchStart', [[x, y, 9]]); await F(1); await touch('touchEnd', []); await F(1); };
await p.evaluate(() => { __game.startGame(1); __game.hideCard(); }); await F(3);
const m = await rect('#tMenu'); await tapAt(m.x + m.w / 2, m.y + m.h / 2); await F(2, true); await p.screenshot({ path: SH + dev + '_menu_open.png' });
const out = { open1: await p.evaluate(() => __game.menuOpen), close0: await rect('#levelsClose') };
const sc = await p.evaluate(() => { const e = document.getElementById('levels'); const pn = document.querySelector('#levels .panel'); return { lv: [e.scrollHeight, e.clientHeight, getComputedStyle(e).overflowY], panel: pn ? [pn.scrollHeight, pn.clientHeight, getComputedStyle(pn).overflowY] : null }; }); out.scroll = sc;
await touch('touchStart', [[W / 2, H * 0.8, 3]]); for (let k = 1; k <= 8; k++) await touch('touchMove', [[W / 2, H * 0.8 - k * 30, 3]]); await touch('touchEnd', []); await new Promise(r => setTimeout(r, 300));
out.close1 = await rect('#levelsClose'); await F(1, true); await p.screenshot({ path: SH + dev + '_menu_scrolled.png' });
const c = out.close1; out.hit = await p.evaluate((x, y) => { const e = document.elementFromPoint(x, y); return e ? e.id + '.' + e.className + ' <' + e.tagName : null; }, c.x + c.w / 2, c.y + c.h / 2);
await tapAt(c.x + c.w / 2, c.y + c.h / 2); await new Promise(r => setTimeout(r, 300)); await F(2);
out.afterTap = await p.evaluate(() => ({ open: __game.menuOpen, state: __game.state, lvHidden: document.getElementById('levels').classList.contains('hidden') }));
await F(1, true); await p.screenshot({ path: SH + dev + '_menu_after_close.png' });
const m2 = await rect('#tMenu'); out.tMenuHit = await p.evaluate((x, y) => { const e = document.elementFromPoint(x, y); return e ? e.id || e.className : null; }, m2.x + m2.w / 2, m2.y + m2.h / 2); await tapAt(m2.x + m2.w / 2, m2.y + m2.h / 2); await new Promise(r => setTimeout(r, 300)); await F(2); out.afterMenuBtn = await p.evaluate(() => ({ open: __game.menuOpen, state: __game.state }));
// each level entry: is its centre covered by a touch control?
if (!out.afterMenuBtn.open) { await tapAt(m2.x + m2.w / 2, m2.y + m2.h / 2); await F(2); }
out.entries = await p.evaluate(() => [...document.querySelectorAll('#levelList > *')].map(e => { const r = e.getBoundingClientRect(); const pts = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 20, r.y + r.height / 2], [r.right - 20, r.y + r.height / 2]]; return { t: e.innerText.split('\n')[0], y: Math.round(r.y), inView: r.y >= 0 && r.bottom <= innerHeight, covered: pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return h && !e.contains(h) ? (h.id || h.className) : null; }) }; }));
out.closeHitNoScroll = await p.evaluate(() => { const r = document.getElementById('levelsClose').getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, Math.min(innerHeight - 1, r.y + r.height / 2)); return h ? h.id || h.className : null; }); console.log(JSON.stringify(out)); await b.close();
