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
const measure = () => {
  const box = (id) => {
    const e = document.getElementById(id);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const hidden = e.classList.contains('hidden') || cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || parseFloat(cs.opacity) === 0;
    return { id, hidden, text: (e.textContent || '').trim().slice(0, 100), rect: [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1)), opacity: cs.opacity, top: cs.top, left: cs.left, transform: cs.transform };
  };
  const overlaps = (a, b) => {
    if (!a || !b || a.hidden || b.hidden) return false;
    const ox = Math.min(a.rect[0] + a.rect[2], b.rect[0] + b.rect[2]) - Math.max(a.rect[0], b.rect[0]);
    const oy = Math.min(a.rect[1] + a.rect[3], b.rect[1] + b.rect[3]) - Math.max(a.rect[1], b.rect[1]);
    return ox > 1 && oy > 1 ? [+(ox.toFixed(1)), +(oy.toFixed(1))] : false;
  };
  const toast = box('lvlToast');
  const ids = ['tRestart','tQual','tMenu','meterWrap','meter','status','sunDial','music','ver','goalCallout','qual'];
  const others = Object.fromEntries(ids.map(i => [i, box(i)]));
  const pairs = [];
  for (const i of ids) {
    const o = overlaps(toast, others[i]);
    if (o) pairs.push({ pair: 'lvlToast~' + i, overlapWH: o });
  }
  return { toast, others, pairs };
};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const R = {};
// Path 1: real title -> Play -> dismiss card (no autoplay), hook toast
for (const [tag, vp, mob] of [['pixel7p', VPS[1][1], true], ['pixel7l', VPS[2][1], true], ['iphone14l', VPS[4][1], true]]) {
  const p = await b.newPage();
  await p.setViewport(vp);
  await p.evaluateOnNewDocument(() => { window.__toastHits = []; const rec=()=>{ const e=document.getElementById('lvlToast'); if(!e||e.classList.contains('hidden'))return; const r=e.getBoundingClientRect(); if(r.width>0&&getComputedStyle(e).opacity!=='0') window.__toastHits.push({t:performance.now()|0,text:e.textContent,rect:[r.x,r.y,r.width,r.height].map(Math.round),opacity:getComputedStyle(e).opacity}); }; const tick=()=>{try{rec()}catch(e){} requestAnimationFrame(tick)}; document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(tick)); });
  await p.goto(BASE, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game', { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  await p.click('#playBtn');
  // wait for card or play
  await p.waitForFunction("window.__game && (__game.state==='play' || __game.cardVisible)", { timeout: 180000 });
  await new Promise(r => setTimeout(r, 400));
  // dismiss card if present
  await p.evaluate(() => { try { __game.hideCard(); } catch (e) {} });
  await new Promise(r => setTimeout(r, 200));
  const real = await p.evaluate(measure);
  const hits = await p.evaluate(() => window.__toastHits);
  await p.screenshot({ path: path.join(SHOTS, `toast_real_${tag}.png`) });
  R['real_' + tag] = { real, hits, nHits: hits?.length || 0 };
  console.log('real', tag, 'nHits', hits?.length||0, 'pairs', real.pairs, 'toast', real.toast);
  await p.close();
}
// Path 2: force-show toast in L1 capture to measure the new CSS against live HUD
for (const [tag, vp, mob] of VPS) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const q = mob ? 'mobile' : 'high';
  await p.goto(BASE + `?capture&autoplay&level=1&q=${q}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  await p.evaluate(() => {
    const G = __game;
    try { G.hideCard(); } catch (e) {}
    G.frame(8, true);
    const el = document.getElementById('lvlToast');
    el.textContent = 'Level 1 · Tutorial · First Light';
    el.classList.remove('hidden');
    el.style.opacity = '1';
    G.frame(2, true);
  });
  const forced = await p.evaluate(measure);
  await p.screenshot({ path: path.join(SHOTS, `toast_forced_${tag}.png`) });
  R['forced_' + tag] = forced;
  console.log('forced', tag, 'pairs', forced.pairs, 'toast', forced.toast);
  await p.close();
}
fs.writeFileSync(path.join(OUT,'logs','toast74c.json'), JSON.stringify(R,null,2));
await b.close();
