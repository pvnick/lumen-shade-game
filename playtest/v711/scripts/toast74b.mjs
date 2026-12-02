import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v701-74c60f4';
const SHOTS = path.join(OUT, 'shots');
const VPS = [
  ['desktop', { width: 1280, height: 720 }, false],
  ['pixel7p', { width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['pixel7l', { width: 915, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14p', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14l', { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
];
const hook = () => {
  window.__toastHits = [];
  const box = (id) => {
    const e = document.getElementById(id);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const hidden = e.classList.contains('hidden') || cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0;
    return { id, hidden, text: (e.textContent || '').trim().slice(0, 80), rect: [r.x, r.y, r.width, r.height].map(Math.round), opacity: cs.opacity, top: cs.top, className: e.className };
  };
  const overlaps = (a, b) => {
    if (!a || !b || a.hidden || b.hidden) return false;
    const ax2 = a.rect[0] + a.rect[2], ay2 = a.rect[1] + a.rect[3];
    const bx2 = b.rect[0] + b.rect[2], by2 = b.rect[1] + b.rect[3];
    const ox = Math.min(ax2, bx2) - Math.max(a.rect[0], b.rect[0]);
    const oy = Math.min(ay2, by2) - Math.max(a.rect[1], b.rect[1]);
    return ox > 1 && oy > 1;
  };
  const scan = (why) => {
    const toast = box('lvlToast');
    if (!toast || toast.hidden || toast.opacity === '0') return;
    const ids = ['tRestart', 'tQual', 'tMenu', 'meterWrap', 'meter', 'status', 'sunDial', 'music', 'ver', 'goalCallout'];
    const others = Object.fromEntries(ids.map(i => [i, box(i)]));
    const pairs = ids.filter(i => overlaps(toast, others[i])).map(i => 'lvlToast~' + i);
    const rec = { t: performance.now() | 0, why, toast, others, pairs };
    const prev = window.__toastHits.at(-1);
    if (!prev || JSON.stringify(prev.pairs) !== JSON.stringify(pairs) || JSON.stringify(prev.toast.rect) !== JSON.stringify(toast.rect)) window.__toastHits.push(rec);
  };
  const tick = () => { try { scan('raf'); } catch (e) {} requestAnimationFrame(tick); };
  const start = () => { try { scan('start'); } catch (e) {} requestAnimationFrame(tick); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const R = {};
for (const [tag, vp, mob] of VPS) {
  const p = await b.newPage();
  await p.setViewport(vp);
  await p.evaluateOnNewDocument(hook);
  const q = mob ? 'mobile' : 'high';
  await p.goto(BASE + `?capture&autoplay&level=1&q=${q}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  // poll for toast or game ready
  const t0 = Date.now();
  let snapped = false;
  while (Date.now() - t0 < 25000) {
    const st = await p.evaluate(() => ({ hits: window.__toastHits?.length || 0, game: !!window.__game, toastVis: window.__game?.toastVisible, last: window.__toastHits?.at?.(-1) || null }));
    if (st.hits && !snapped) {
      await p.screenshot({ path: path.join(SHOTS, `toastlive_${tag}.png`) });
      snapped = true;
      R[tag] = { ...(R[tag]||{}), firstSnap: st };
      break;
    }
    if (st.game && Date.now() - t0 > 8000 && !st.hits) break;
    await new Promise(r => setTimeout(r, 100));
  }
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 }).catch(()=>{});
  // if no toast yet, hide card and poll a bit more
  if (!snapped) {
    await p.evaluate(() => { try { __game.hideCard(); } catch (e) {} });
    const t1 = Date.now();
    while (Date.now() - t1 < 4000) {
      const st = await p.evaluate(() => ({ hits: window.__toastHits?.length || 0, vis: window.__game?.toastVisible, last: window.__toastHits?.at?.(-1) || null, css: (()=>{ const e=document.getElementById('lvlToast'); if(!e) return null; const cs=getComputedStyle(e); return {class:e.className, text:e.textContent, top:cs.top, left:cs.left, transform:cs.transform, z:cs.zIndex, pos:cs.position}; })() }));
      if (st.hits && !snapped) {
        await p.screenshot({ path: path.join(SHOTS, `toastlive_${tag}.png`) });
        snapped = true;
        R[tag] = { ...(R[tag]||{}), afterHide: st };
        break;
      }
      await new Promise(r => setTimeout(r, 80));
    }
  }
  const end = await p.evaluate(() => ({
    nHits: window.__toastHits?.length || 0,
    hits: window.__toastHits || [],
    css: (()=>{ const e=document.getElementById('lvlToast'); if(!e) return null; const cs=getComputedStyle(e); return {class:e.className, text:e.textContent, top:cs.top, left:cs.left, transform:cs.transform, fontSize:cs.fontSize, width:cs.width}; })(),
    toastVisible: window.__game?.toastVisible,
  }));
  if (!snapped && end.nHits) await p.screenshot({ path: path.join(SHOTS, `toastlive_${tag}.png`) });
  R[tag] = { ...(R[tag]||{}), snapped, end };
  const pairs = [...new Set((end.hits||[]).flatMap(h => h.pairs || []))];
  console.log(tag, 'hits', end.nHits, 'pairs', pairs, 'css', JSON.stringify(end.css), 'snapped', snapped);
  await p.close();
}
fs.writeFileSync(path.join(OUT,'logs','toast74b.json'), JSON.stringify(R,null,2));
await b.close();
