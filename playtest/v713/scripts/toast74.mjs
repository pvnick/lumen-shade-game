import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v701-74c60f4';
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const VPS = [
  ['desktop', { width: 1280, height: 720 }, false],
  ['pixel7p', { width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['pixel7l', { width: 915, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14p', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14l', { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
];
const overlapFn = () => {
  const touchIds = ['stick', 'tJump', 'tSprint', 'tRest', 'tUse', 'tMenu', 'tQual', 'tRestart'];
  const hudIds = ['meterWrap', 'meter', 'status', 'sunDial', 'evLine', 'hint', 'prompt', 'dist', 'qual', 'music', 'lvlCard', 'lvlToast', 'clock', 'ver', 'fps', 'muteBtn', 'vol', 'goalCallout'];
  const textOnly = new Set(['hint', 'prompt', 'evLine', 'dist', 'status', 'lvlToast', 'goalCallout']);
  const getVisBox = id => {
    const e = document.getElementById(id);
    if (!e || e.closest('.hidden') || e.getClientRects().length === 0) return null;
    let cur = e;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return null;
      cur = cur.parentElement;
    }
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    if (textOnly.has(id)) {
      const cs = getComputedStyle(e);
      const noBg = cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent';
      if (!(e.textContent || '').trim() && noBg) return null;
    }
    return { id, e, r };
  };
  const overlaps = (A, B) => {
    if (A.e.contains(B.e) || B.e.contains(A.e)) return false;
    const ox = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
    const oy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
    return ox > 1 && oy > 1;
  };
  const tBoxes = touchIds.map(getVisBox).filter(Boolean);
  const hBoxes = hudIds.map(getVisBox).filter(Boolean);
  const out = [];
  for (const a of tBoxes) for (const h of hBoxes) if (overlaps(a, h)) out.push(`${a.id}~${h.id}`);
  for (let i = 0; i < tBoxes.length; i++) for (let j = i + 1; j < tBoxes.length; j++) if (overlaps(tBoxes[i], tBoxes[j])) out.push(`${tBoxes[i].id}~${tBoxes[j].id}`);
  for (let i = 0; i < hBoxes.length; i++) for (let j = i + 1; j < hBoxes.length; j++) if (overlaps(hBoxes[i], hBoxes[j])) out.push(`${hBoxes[i].id}~${hBoxes[j].id}`);
  return out;
};
const geo = () => {
  const r = id => {
    const e = document.getElementById(id);
    if (!e) return null;
    const c = getComputedStyle(e), q = e.getBoundingClientRect();
    const vis = q.width > 0 && q.height > 0 && c.display !== 'none' && c.visibility !== 'hidden' && !e.classList.contains('hidden') && parseFloat(c.opacity) !== 0;
    return { text: (e.textContent || '').trim().slice(0, 140), vis, className: e.className, rect: [q.x, q.y, q.width, q.height].map(Math.round), opacity: c.opacity, display: c.display };
  };
  const o = {};
  for (const i of ['lvlToast','tRestart','tQual','tMenu','meterWrap','meter','status','sunDial','music','ver','goalCallout','prompt']) o[i] = r(i);
  return o;
};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const R = {};
for (const [tag, vp, mob] of VPS) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const q = mob ? 'mobile' : 'high';
  // realtime-ish with capture so we can screenshot toast immediately after enter
  await p.goto(BASE + `?capture&autoplay&level=1&q=${q}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  // sample toast over first frames AFTER hideCard, before it fades
  const series = await p.evaluate(() => {
    const G = __game;
    G.hideCard();
    const snap = () => {
      const e = document.getElementById('lvlToast');
      const r = e ? e.getBoundingClientRect() : null;
      return {
        className: e?.className, text: (e?.textContent || '').trim().slice(0, 120),
        display: e ? getComputedStyle(e).display : null,
        opacity: e ? getComputedStyle(e).opacity : null,
        rect: r ? [r.x, r.y, r.width, r.height].map(Math.round) : null,
      };
    };
    const out = [];
    out.push({ n: 0, toast: snap() });
    for (const n of [1, 5, 15, 30, 60, 120]) {
      G.frame(n === 1 ? 1 : n - (out.at(-1).n), true);
      out.push({ n, toast: snap() });
    }
    return out;
  });
  // rewind-ish: re-enter to catch toast at first visible frame and screenshot + overlaps
  const atStart = await p.evaluate(() => {
    const G = __game;
    G.enter(1);
    G.hideCard();
    G.frame(5, true); // a few frames so toast is painted
    return { geo: (null), f: G.f };
  });
  const hud = await p.evaluate(geo);
  const overlaps = await p.evaluate(overlapFn);
  await p.screenshot({ path: path.join(SHOTS, `toast_${tag}.png`) });
  R[tag] = { series, hud, overlaps };
  console.log(tag, 'overlaps', overlaps, 'toast', JSON.stringify(hud.lvlToast), 'restart', hud.tRestart?.rect, hud.tRestart?.vis);
  await p.close();
}
fs.writeFileSync(path.join(OUT, 'logs', 'toast74.json'), JSON.stringify(R, null, 2));
console.log('wrote toast74.json');
await b.close();
