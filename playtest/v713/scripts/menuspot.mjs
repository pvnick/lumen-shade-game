// Spot-check: landscape Levels menu after levels are solved -- which button does a tap at each button centre hit?
import puppeteer from 'puppeteer-core';
const [W, H, tag] = [+process.argv[2], +process.argv[3], process.argv[4]];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8770/?capture&q=mobile', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
const r = await p.evaluate(() => { const G = __game; for (let i = 1; i <= 8; i++) { G.startGame(i); G.hideCard(); G.frame(2, false); G.levelDone(); G.frame(2, false); }
  document.getElementById('lvlDone').classList.add('hidden'); G.levelMenu(); G.frame(2, true);
  return [...document.querySelectorAll('.lvlBtn')].map(e => { const r = e.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y + r.height / 2; const h = document.elementFromPoint(cx, cy); const hb = h && h.closest('.lvlBtn');
    const sm = e.querySelector('small'); const sr = sm ? sm.getBoundingClientRect() : null;
    return { btn: e.textContent.slice(0, 26), rect: [r.x, r.y, r.width, r.height].map(Math.round), hitBtn: hb ? hb.textContent.slice(0, 26) : (h ? h.tagName : null), same: hb === e, smallBottom: sr ? Math.round(sr.bottom) : null, btnBottom: Math.round(r.bottom), overflow: e.scrollHeight > e.clientHeight + 1 }; }); });
console.log(JSON.stringify(r, null, 0)); await p.screenshot({ path: `/workspace/lumen-playtest/v7rc/mobile/menuspot_${tag}.png` }); await b.close();
