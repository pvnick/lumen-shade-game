// Respawn button check: after a death, #respawnBtn must have a real rect, be the top element at its centre
// (Playwright-style actionability: nothing intercepts the click), and a real click / tap / Enter must respawn Foto fast.
// Desktop runs WITHOUT ?autoplay, the way a player starts (Play, then a canvas click that pointer-locks the mouse),
// because ?autoplay skips pointer lock and hid the Rekindle click bug (Sentinel 9433fff).
// Usage: node scripts/respawn-click.mjs [--url=<url> | --main=<main.js>] [--mouse=20] [--tap=3] [--enter=3] [--limit=0.3]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gameDir, launch } from './lib-browser.mjs';

const arg = (k, d = null) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const remote = arg('url', '');
const mainJs = remote ? '' : path.resolve(arg('main', path.join(gameDir, 'main.js')));
const N_MOUSE = +arg('mouse', 20), N_TAP = +arg('tap', 3), N_ENTER = +arg('enter', 3), LIMIT = +arg('limit', 0.3);
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  const full = p === '/main.js' ? mainJs : p === '/' ? path.join(gameDir, 'index.html') : path.resolve(gameDir, p.replace(/^\/+/, ''));
  fs.readFile(full, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(full)] || 'application/octet-stream' }); res.end(d); });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = remote || 'http://127.0.0.1:' + srv.address().port + '/';
const browser = await launch('respawn');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const stats = { consoleErrors: [], notFound: [] };

async function openPage(phone) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => stats.consoleErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') stats.consoleErrors.push(m.text()); });
  page.on('response', (r) => { if (r.status() === 404) stats.notFound.push(r.url()); });
  await page.setViewport(phone ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900 });
  // Phone keeps ?autoplay (touch has no pointer lock); desktop starts like a player.
  await page.goto(url + (phone ? '?autoplay&' : '?') + 'level=1&intro=0&q=low', { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && window.__game.world && window.__game.state', { timeout: 180000 });
  await sleep(1200);
  if (!phone) {
    await page.evaluate(() => document.getElementById('playBtn')?.click());
    await page.waitForFunction('window.__game.state === "play"', { timeout: 60000 }).catch(() => {});
    await sleep(1500);
    await page.keyboard.press('Enter'); // dismiss the level card if it waits for input
    await sleep(800);
  } else {
    await page.evaluate(() => { const G = window.__game; G.hideCard?.(); if (G.state !== 'play') G.start?.(); });
    await page.waitForFunction('window.__game.state === "play"', { timeout: 60000 }).catch(() => {});
  }
  return { ctx, page };
}

// Lock the pointer the way a desktop player does: a click on the canvas.
async function lockPointer(page) {
  const vp = page.viewport();
  await page.mouse.click(vp.width / 2, vp.height * 0.3);
  await sleep(300);
  return page.evaluate(() => (document.pointerLockElement ? document.pointerLockElement.id || 'yes' : null));
}

async function armTiming(page) {
  await page.evaluate(() => {
    if (!window.__rk) {
      window.__rk = { tIn: 0, tHide: 0 };
      for (const t of ['mousedown', 'touchstart', 'keydown']) addEventListener(t, () => { window.__rk.tIn = performance.now(); window.__rk.tHide = 0; }, true);
      new MutationObserver(() => { const d = document.getElementById('dead'); if (d.classList.contains('hidden') && window.__rk.tIn && !window.__rk.tHide) window.__rk.tHide = performance.now(); })
        .observe(document.getElementById('dead'), { attributes: true, attributeFilter: ['class'] });
    }
    window.__rk.tIn = 0; window.__rk.tHide = 0;
  });
}

async function dieAndWaitPanel(page) {
  await page.evaluate(() => window.__game.die('shade'));
  await page.waitForFunction(() => { const b = document.getElementById('respawnBtn'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && window.__game.state === 'dead'; }, { timeout: 15000 }).catch(() => {});
  await sleep(150); // panel fully up
  await armTiming(page);
}

async function probe(page) {
  return page.evaluate(() => {
    const b = document.getElementById('respawnBtn');
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    // centre plus the middle of each edge, 4 px in (the button has 30 px rounded corners, so bbox corners are outside it)
    const hits = [[cx, cy], [cx, r.y + 4], [cx, r.bottom - 4], [r.x + 4, cy], [r.right - 4, cy]]
      .map(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); });
    return { rect: { x: r.x, y: r.y, w: r.width, h: r.height }, cx, cy, hit: hit ? hit.id || hit.tagName : null,
      hitOk: hits.every(Boolean), lock: document.pointerLockElement ? document.pointerLockElement.id || 'yes' : null,
      state: window.__game.state, dead: document.getElementById('dead').className };
  });
}

// Seconds from the input until the death panel is hidden and Foto is back in play (null = still dead after 8 s).
async function timeUntilRespawn(page, t0) {
  for (;;) {
    const s = await page.evaluate(() => window.__game.state !== 'dead' && document.getElementById('dead').classList.contains('hidden'));
    if (s) return (performance.now() - t0) / 1000;
    if (performance.now() - t0 > 8000) return null;
    await sleep(10);
  }
}

async function trial(page, mode, i) {
  const lockedBefore = mode === 'tap' ? null : await lockPointer(page);
  await dieAndWaitPanel(page);
  const p = await probe(page);
  const before = p.state;
  let t0 = performance.now();
  if (mode === 'page.click') { t0 = performance.now(); await page.click('#respawnBtn', { timeout: 5000 }).catch((e) => console.log('[respawn] page.click error', e.message.split('\n')[0])); }
  else if (mode === 'mouse') { await page.mouse.move(p.cx, p.cy); t0 = performance.now(); await page.mouse.down(); await page.mouse.up(); }
  else if (mode === 'tap') { t0 = performance.now(); await page.touchscreen.tap(p.cx, p.cy); }
  else { t0 = performance.now(); await page.keyboard.press('Enter'); }
  const wall = await timeUntilRespawn(page, t0);
  // In-page: from the input event reaching the page to #dead getting .hidden (MutationObserver), no harness round trips.
  const inPage = await page.evaluate(() => (window.__rk.tIn && window.__rk.tHide ? (window.__rk.tHide - window.__rk.tIn) / 1000 : null));
  const secs = inPage;
  const after = await page.evaluate(() => window.__game.state);
  const pass = before === 'dead' && after === 'play' && p.rect.w > 0 && p.rect.h > 0 && p.hitOk && secs !== null && (mode === 'tap' || mode === 'enter' || secs <= LIMIT) && (wall === null ? false : wall < 8)
    && (mode === 'tap' || !!lockedBefore);
  const r = { mode, i, lockedBefore, lockAtPanel: p.lock, rect: [Math.round(p.rect.w), Math.round(p.rect.h)], hit: p.hit, hitOk: p.hitOk, before, after, secs: secs === null ? null : +secs.toFixed(3), wallS: wall === null ? null : +wall.toFixed(3), pass };
  results.push(r);
  console.log('[respawn]', JSON.stringify(r));
  await sleep(600);
}

async function autoRekindle(page) {
  await lockPointer(page);
  const t0 = performance.now();
  await page.evaluate(() => window.__game.die('shade'));
  await page.waitForFunction(() => document.getElementById('respawnBtn').getBoundingClientRect().width > 0, { timeout: 15000 }).catch(() => {});
  const tPanel = (performance.now() - t0) / 1000;
  await page.waitForFunction(() => window.__game.state !== 'dead', { timeout: 20000 }).catch(() => {});
  const tAuto = (performance.now() - t0) / 1000;
  const r = { panelAfterDeathS: +tPanel.toFixed(2), autoAfterDeathS: +tAuto.toFixed(2), autoAfterPanelS: +(tAuto - tPanel).toFixed(2) };
  console.log('[respawn] auto-rekindle (no input)', JSON.stringify(r));
  return r;
}

let auto = null;
try {
  const desk = await openPage(false);
  for (let i = 0; i < N_MOUSE; i++) await trial(desk.page, i % 2 === 0 ? 'page.click' : 'mouse', i + 1);
  for (let i = 0; i < N_ENTER; i++) await trial(desk.page, 'enter', i + 1);
  auto = await autoRekindle(desk.page);
  await desk.ctx.close();
  const ph = await openPage(true);
  for (let i = 0; i < N_TAP; i++) await trial(ph.page, 'tap', i + 1);
  await ph.ctx.close();
} finally {
  await browser.close();
  srv.close();
}
const sum = (mode) => {
  const rs = results.filter((r) => mode.includes(r.mode));
  const ts = rs.map((r) => (r.secs === null ? Infinity : r.secs)).sort((a, b) => a - b);
  return { n: rs.length, passed: rs.filter((r) => r.pass).length, median: ts.length ? ts[Math.floor(ts.length / 2)] : null, max: ts.length ? ts[ts.length - 1] : null };
};
const summary = { mouse: sum(['page.click', 'mouse']), pageClick: sum(['page.click']), rawMouse: sum(['mouse']), tap: sum(['tap']), enter: sum(['enter']), auto, consoleErrors: stats.consoleErrors.length, notFound: stats.notFound.length };
summary.pass = results.length === N_MOUSE + N_TAP + N_ENTER && results.every((r) => r.pass) && summary.mouse.n === N_MOUSE;
console.log('RESPAWN_SUMMARY ' + JSON.stringify(summary));
process.exit(summary.pass ? 0 : 1);
