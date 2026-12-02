#!/usr/bin/env node
// Lumen v6.4 comprehensive verification suite:
//   1. Touch hidden under every modal (#start/#lvlCard/#levels/#lvlDone/#dead/#win)
//   2. Touch copy regex clean across levels 0..5 (HUD/card/solved/prompt/evLine/lamp/interact) & solved panel says "Next"
//   3. Desktop copy unchanged (still says E/Enter/F/R/L)
//   4. Portrait Levels panel opens at scrollTop=0 with #levelsClose fully inside viewport
//   5. Restart -> short non-blocking #lvlToast (cardShownFull unchanged, toastVisible true, introHold false)
//   6. Phone fonts >= 14 px for HUD elements & #evLine backdrop/text-shadow
//   7. Isles hint/evLine suppressed (empty/hidden) while intro card is visible
//   8. ?fps overlay present & __game.fpsStats numeric fps/ms/calls > 0 after ~1 s, toggleFps works
//   9. Version text matches /v6\.4/
//  10. Canopy solve(2, {margin:25}) succeeds on q=high, q=mobile, q=low
//  11. Canopy floor: alive at 3 s, ~2x W.rules.shade drain, dies only when meter empties, root ladder <= 8 m + climb back up
//  12. Warn lead >= 3.5 s on Tutorial (1) and Isles (5) in shade (and lowLightWarn not triggered merely by meter < 40)
//  13. Sun-skip: Isles & Temple start refuse non-lamp skip with lamp prompt + visible #lampArrow + beacon;
//      lamp skip at Skyhearth / Fin Lee Lamp / Hour-stone Lamp runs through shade (>= 10 s game time, meter=100);
//      two new lamps ('Hour-stone Lamp', 'Fin Lee Lamp') exist by name
//  14. Collision & surfaces: Vale plank top ~0.245 & surface 'wood', Vale stepping stones & sandstone columns != 'grass',
//      Isle D (4015,68) visual edge alignment within 0.15 m
//  15. Canopy High sim at 4x CPU throttle <= 10 ms (soft warn if noisy in swiftshader)
//  Screenshots: v64-levels-pixel-portrait.png, v64-card-pixel-portrait.png, v64-solved-pixel-portrait.png,
//               v64-isles-hud-pixel-portrait.png, v64-fps-overlay.png, v64-restart-toast.png

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = path.resolve(__dirname, '../game');
const SHOTS_DIR = '/workspace/lumen-integration-shots';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir)) { res.writeHead(403); res.end('forbidden'); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'access-control-allow-origin': '*' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function nextFrames(page, n = 2) {
  await page.evaluate(count => new Promise(res => {
    let left = count;
    const step = () => { if (--left <= 0) res(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), n);
}

let passCount = 0;
let failCount = 0;
function check(cond, msg) {
  if (!cond) {
    failCount++;
    console.error('FAIL:', msg);
  } else {
    passCount++;
    console.log('PASS:', msg);
  }
}

async function tapEl(page, cdp, selector, holdMs = 45) {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`Element not visible / no bounding box: ${selector}`);
  const x = Math.round(b.x + b.width / 2);
  const y = Math.round(b.y + b.height / 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await sleep(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function waitForReady(page) {
  await page.waitForFunction(() => !!(window.__game && window.__touch && document.getElementById('playBtn')), { timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById('artLoadNote'), { timeout: 45000 }).catch(() => {});
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const srv = await startServer(GAME_DIR);
  const baseUrl = srv.url;
  console.log('Serving game/ at:', baseUrl);

  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const allPageErrors = [];
  const allConsoleErrors = [];

  function attachErrors(page, tag) {
    page.on('pageerror', e => allPageErrors.push(`[${tag}] ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') allConsoleErrors.push(`[${tag}] ${m.text()}`); });
  }

  try {
    // =========================================================================
    // PART A: Pixel 7 Portrait Touch Emulation (UI, modals, copy, fonts, toast, Isles card)
    // =========================================================================
    console.log('\n--- Part A: Pixel 7 Portrait Touch Emulation (412x915) ---');
    const mobCtx = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625,
      hasTouch: true,
      isMobile: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });
    await mobCtx.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
    const mobPage = await mobCtx.newPage();
    const mobCdp = await mobCtx.newCDPSession(mobPage);
    attachErrors(mobPage, 'mobile');

    await mobPage.goto(`${baseUrl}?legacy`, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(mobPage);

    // 1. Version text matches /v6\.4/ and #start hides #touch
    const startCheck = await mobPage.evaluate(() => ({
      ver: document.getElementById('ver')?.textContent || '',
      verStart: document.getElementById('verStart')?.textContent || '',
      verLevels: document.getElementById('verLevels')?.textContent || '',
      verDone: document.getElementById('verDone')?.textContent || '',
      modalOpen: document.body.classList.contains('modal-open'),
      touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
      touchReason: __game.touchHiddenReason,
    }));
    check(
      /v(6\.4|7\.)/.test(startCheck.ver) && /v(6\.4|7\.)/.test(startCheck.verStart) && /v(6\.4|7\.)/.test(startCheck.verLevels) && /v(6\.4|7\.)/.test(startCheck.verDone),
      `Version stamps match /v(6\\.4|7\\.)/ (${JSON.stringify({ ver: startCheck.ver, start: startCheck.verStart, levels: startCheck.verLevels, done: startCheck.verDone })})`
    );
    check(
      startCheck.modalOpen && startCheck.touchHidden && startCheck.touchReason === 'start',
      `Modal #start hides #touch (modalOpen=${startCheck.modalOpen}, hidden=${startCheck.touchHidden}, reason=${startCheck.touchReason})`
    );

    // 2. Tap Play -> #lvlCard hides #touch + screenshot
    await tapEl(mobPage, mobCdp, '#playBtn');
    await mobPage.waitForFunction(() => __game.state === 'play' && __game.cardVisible, { timeout: 15000 });
    await nextFrames(mobPage, 2);
    const cardModal = await mobPage.evaluate(() => ({
      modalOpen: document.body.classList.contains('modal-open'),
      touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
      reason: __game.touchHiddenReason,
      cardFull: __game.cardShownFull,
      lastKind: __game.lastCardKind,
    }));
    check(
      cardModal.modalOpen && cardModal.touchHidden && cardModal.reason === 'lvlCard',
      `Modal #lvlCard hides #touch (reason=${cardModal.reason})`
    );
    await mobPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-card-pixel-portrait.png') });
    console.log('Saved screenshot: v64-card-pixel-portrait.png');

    // Dismiss #lvlCard -> #touch restored
    await tapEl(mobPage, mobCdp, '#lvlCard');
    await sleep(150);
    const afterCard = await mobPage.evaluate(() => ({
      modalOpen: document.body.classList.contains('modal-open'),
      touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
      reason: __game.touchHiddenReason,
    }));
    check(!afterCard.modalOpen && !afterCard.touchHidden && afterCard.reason === null, `Touch restored after dismissing #lvlCard (${JSON.stringify(afterCard)})`);

    // 3. Open #levels via #tMenu -> hides #touch, #levelsClose in viewport, scrollTop === 0, screenshot
    await tapEl(mobPage, mobCdp, '#tMenu');
    await sleep(150);
    const levelsCheck = await mobPage.evaluate(() => {
      const el = document.getElementById('levels');
      const pnl = el?.querySelector('.panel');
      const list = document.getElementById('levelList');
      const cr = document.getElementById('levelsClose')?.getBoundingClientRect();
      return {
        modalOpen: document.body.classList.contains('modal-open'),
        touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
        reason: __game.touchHiddenReason,
        closeTop: cr ? +cr.top.toFixed(1) : -1,
        closeBottom: cr ? +cr.bottom.toFixed(1) : -1,
        innerH: window.innerHeight,
        scrolls: [el?.scrollTop ?? -1, pnl?.scrollTop ?? -1, list?.scrollTop ?? -1],
      };
    });
    check(
      levelsCheck.modalOpen && levelsCheck.touchHidden && levelsCheck.reason === 'levels',
      `Modal #levels hides #touch (reason=${levelsCheck.reason})`
    );
    check(
      levelsCheck.closeTop >= 0 && levelsCheck.closeBottom <= levelsCheck.innerH + 0.5 && levelsCheck.scrolls.every(s => s === 0),
      `Portrait #levels opens scrolled to top with #levelsClose visible (${levelsCheck.closeTop}..${levelsCheck.closeBottom} <= ${levelsCheck.innerH}, scrolls=${JSON.stringify(levelsCheck.scrolls)})`
    );
    await mobPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-levels-pixel-portrait.png') });
    console.log('Saved screenshot: v64-levels-pixel-portrait.png');

    await tapEl(mobPage, mobCdp, '#levelsClose');
    await sleep(150);

    // 4. Restart -> short toast, not full card (cardShownFull unchanged, toastVisible true, introHold false) + screenshot
    const restartRes = await mobPage.evaluate(() => {
      const beforeFull = __game.cardShownFull;
      __game.clockT = 50;
      __game.press('restart');
      __game.sim(0.1);
      return {
        beforeFull,
        afterFull: __game.cardShownFull,
        lastCardKind: __game.lastCardKind,
        toastVisible: __game.toastVisible,
        toastText: document.getElementById('lvlToast')?.textContent || '',
        introHold: __game.introHold,
        cardVisible: __game.cardVisible,
        touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
      };
    });
    check(
      restartRes.afterFull === restartRes.beforeFull && restartRes.lastCardKind === 'short' && restartRes.toastVisible && !restartRes.introHold && !restartRes.cardVisible && !restartRes.touchHidden,
      `Restart shows short #lvlToast instead of full card (${JSON.stringify(restartRes)})`
    );
    await nextFrames(mobPage, 1);
    await mobPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-restart-toast.png') });
    console.log('Saved screenshot: v64-restart-toast.png');

    // 5. #lvlDone modal hides #touch, solved panel says "Next", screenshot
    await mobPage.evaluate(() => { __game.levelDone(); });
    await nextFrames(mobPage, 2);
    const doneCheck = await mobPage.evaluate(() => ({
      modalOpen: document.body.classList.contains('modal-open'),
      touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
      reason: __game.touchHiddenReason,
      badges: document.getElementById('lvlDoneBadges')?.textContent || '',
      nextBtn: document.getElementById('nextBtn')?.textContent || '',
    }));
    check(
      doneCheck.modalOpen && doneCheck.touchHidden && doneCheck.reason === 'lvlDone',
      `Modal #lvlDone hides #touch (reason=${doneCheck.reason})`
    );
    check(
      /\bNext\b/.test(doneCheck.badges) && !/\bEnter\b/i.test(doneCheck.badges),
      `Touch solved panel says 'Next' instead of 'Enter' ("${doneCheck.badges}")`
    );
    await mobPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-solved-pixel-portrait.png') });
    console.log('Saved screenshot: v64-solved-pixel-portrait.png');

    // 6. #dead and #win modals hide #touch
    const deadWinCheck = await mobPage.evaluate(() => {
      __game.enter(0);
      __game.die('shade');
      __game.sim(1.9);
      const dead = {
        visible: !document.getElementById('dead').classList.contains('hidden'),
        modalOpen: document.body.classList.contains('modal-open'),
        touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
        reason: __game.touchHiddenReason,
      };
      __game.respawn();
      __game.teleport(0, 0, 140); // Vale Sun Beacon GOAL -> triggers win()
      __game.sim(0.1);
      const win = {
        visible: !document.getElementById('win').classList.contains('hidden'),
        modalOpen: document.body.classList.contains('modal-open'),
        touchHidden: document.getElementById('touch')?.classList.contains('hidden'),
        reason: __game.touchHiddenReason,
      };
      __game.enter(1);
      return { dead, win };
    });
    check(deadWinCheck.dead.visible && deadWinCheck.dead.modalOpen && deadWinCheck.dead.touchHidden && deadWinCheck.dead.reason === 'dead', `Modal #dead hides #touch (${JSON.stringify(deadWinCheck.dead)})`);
    check(deadWinCheck.win.visible && deadWinCheck.win.modalOpen && deadWinCheck.win.touchHidden && deadWinCheck.win.reason === 'win', `Modal #win hides #touch (${JSON.stringify(deadWinCheck.win)})`);

    // 7. Isles hint/evLine suppressed while intro card is visible, then HUD screenshot after dismiss
    const islesCardCheck = await mobPage.evaluate(() => {
      // First entry to Isles (level 5) -> unseen so full card shows
      __game.startGame(5);
      __game.sim(2.5);
      const underCard = {
        cardVisible: __game.cardVisible,
        introHold: __game.introHold,
        hintText: document.getElementById('hint')?.textContent || '',
        evText: document.getElementById('evLine')?.textContent || '',
        evDisplay: getComputedStyle(document.getElementById('evLine')).display,
      };
      __game.hideCard();
      __game.sim(0.5);
      const afterDismiss = {
        cardVisible: __game.cardVisible,
        evText: document.getElementById('evLine')?.textContent || '',
      };
      return { underCard, afterDismiss };
    });
    check(
      islesCardCheck.underCard.cardVisible && islesCardCheck.underCard.hintText.trim() === '' && (islesCardCheck.underCard.evText.trim() === '' || islesCardCheck.underCard.evDisplay === 'none'),
      `Isles hint & evLine empty/hidden under intro card (${JSON.stringify(islesCardCheck.underCard)})`
    );
    await nextFrames(mobPage, 2);
    await mobPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-isles-hud-pixel-portrait.png') });
    console.log('Saved screenshot: v64-isles-hud-pixel-portrait.png');

    // 8. Phone fonts >= 14 px & #evLine backdrop / text-shadow
    const fontCheck = await mobPage.evaluate(() => {
      // Ensure prompt, hint, evLine are populated so all HUD text elements are rendered
      __game.enter(4);
      __game.setTime(0.35);
      const l = __game.world.lamps[0];
      __game.teleport(l.pos.x + 1.2, l.pos.y, l.pos.z);
      __game.sim(0.2);
      const hintEl = document.getElementById('hint');
      if (!hintEl.textContent) hintEl.textContent = 'Sample hint text';
      const ids = ['meterLabel', 'status', 'clock', 'evLine', 'hint', 'prompt', 'dist', 'qual', 'ver'];
      const sizes = {};
      const tooSmall = [];
      for (const id of ids) {
        const el = document.getElementById(id);
        const fs = el ? parseFloat(getComputedStyle(el).fontSize) : 0;
        sizes[id] = +fs.toFixed(1);
        if (fs < 14) tooSmall.push(`${id}=${fs}`);
      }
      const evCs = getComputedStyle(document.getElementById('evLine'));
      const bg = evCs.backgroundColor || '';
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      const bgAlpha = m ? (m[4] !== undefined ? parseFloat(m[4]) : 1) : 0;
      const hasShadow = !!(evCs.textShadow && evCs.textShadow !== 'none');
      return { sizes, tooSmall, bg, bgAlpha, textShadow: evCs.textShadow, hasBackdropOrShadow: bgAlpha > 0 || hasShadow };
    });
    check(fontCheck.tooSmall.length === 0, `Phone HUD fonts >= 14 px (${JSON.stringify(fontCheck.sizes)})`);
    check(fontCheck.hasBackdropOrShadow, `#evLine has non-transparent backdrop or text-shadow (bg=${fontCheck.bg}, alpha=${fontCheck.bgAlpha}, shadow=${fontCheck.textShadow})`);

    // 9. Touch copy regex clean across levels 0..5 (card, HUD, lamp, waiting, interact, solved)
    const touchCopyRes = await mobPage.evaluate(() => {
      const badRe1 = /\b(press|tap|hold|release)\s+(E|Enter|F)\b/i;
      const badRe2 = /\(E\)/;
      const violations = [];
      const inspect = (ctx, elIds) => {
        for (const id of elIds) {
          const el = document.getElementById(id);
          if (!el || el.classList.contains('hidden')) continue;
          const t = (el.textContent || '').trim();
          if (!t) continue;
          if (badRe1.test(t) || badRe2.test(t)) violations.push(`${ctx}#${id}: "${t}"`);
        }
      };

      // Start touch controls
      const ct = document.getElementById('controlsTouch')?.textContent || '';
      if (badRe1.test(ct) || badRe2.test(ct)) violations.push(`start#controlsTouch: "${ct}"`);

      for (let lvl = 0; lvl <= 5; lvl++) {
        __game.enter(lvl);
        if (lvl > 0) {
          __game.showCard();
          inspect(`L${lvl}-card`, ['lvlCardI', 'lvlCardP', 'lvlCardS']);
          __game.hideCard();
        }
        __game.sim(0.2);
        inspect(`L${lvl}-start`, ['evLine', 'hint', 'prompt', 'dist', 'qual']);

        // At a lamp (not waiting, then waiting; on Vale test afternoon)
        if (__game.world.lamps && __game.world.lamps.length) {
          const l = __game.world.lamps[0];
          __game.teleport(l.pos.x + 1.0, l.pos.y, l.pos.z);
          __game.P.vel.set(0, 0, 0);
          if (lvl === 0) __game.setTime(0.75);
          __game.sim(0.2);
          inspect(`L${lvl}-lamp`, ['evLine', 'hint', 'prompt', 'dist']);
          if (lvl > 0) {
            __game.wait(true);
            __game.sim(0.15);
            inspect(`L${lvl}-lamp-wait`, ['evLine', 'hint', 'prompt']);
            __game.wait(false);
          }
        }

        // At an interactable if present
        if (__game.world.inter && __game.world.inter.length) {
          const it = __game.world.inter[0];
          __game.teleport(it.pos.x, it.pos.y, it.pos.z);
          __game.P.vel.set(0, 0, 0);
          __game.sim(0.15);
          inspect(`L${lvl}-inter`, ['prompt', 'hint']);
        }

        // Solved panel on mazes
        if (lvl > 0) {
          __game.levelDone();
          inspect(`L${lvl}-solved`, ['lvlDoneT', 'lvlDoneX', 'lvlDoneBadges', 'nextBtn']);
        }
      }
      return { violations };
    });
    check(touchCopyRes.violations.length === 0, `Touch copy regex clean across levels 0..5 (violations=${JSON.stringify(touchCopyRes.violations)})`);

    await mobCtx.close();

    // =========================================================================
    // PART B: Desktop Copy Unchanged & ?fps Overlay
    // =========================================================================
    console.log('\n--- Part B: Desktop Copy & ?fps Overlay ---');
    const fpsPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    attachErrors(fpsPage, 'desktop-fps');
    await fpsPage.goto(`${baseUrl}?autoplay&q=mobile&fps&level=1&legacy`, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(fpsPage);
    // Let real rAF loop run for ~1.2 s so rolling fpsStats populates
    await sleep(1250);

    const fpsCheck = await fpsPage.evaluate(() => {
      const el = document.getElementById('fpsOverlay');
      const visible = !!(el && !el.classList.contains('hidden'));
      const text = el?.textContent || '';
      const stats = __game.fpsStats;
      const offRes = __game.toggleFps(false);
      const hiddenAfterOff = el?.classList.contains('hidden');
      const onRes = __game.toggleFps(true);
      const visibleAfterOn = !el?.classList.contains('hidden');
      return { visible, text, stats, offRes, hiddenAfterOff, onRes, visibleAfterOn };
    });
    check(
      fpsCheck.visible && fpsCheck.text.includes('fps') && fpsCheck.text.includes('calls') && fpsCheck.stats.fps > 0 && fpsCheck.stats.ms > 0 && fpsCheck.stats.calls > 0,
      `?fps overlay visible & __game.fpsStats populated (text="${fpsCheck.text}", stats=${JSON.stringify(fpsCheck.stats)})`
    );
    check(
      fpsCheck.offRes === false && fpsCheck.hiddenAfterOff && fpsCheck.onRes === true && fpsCheck.visibleAfterOn,
      `__game.toggleFps() toggles #fpsOverlay cleanly`
    );
    await nextFrames(fpsPage, 2);
    await fpsPage.screenshot({ path: path.join(SHOTS_DIR, 'v64-fps-overlay.png') });
    console.log('Saved screenshot: v64-fps-overlay.png');

    // Desktop copy unchanged (still says E / Enter / R / L)
    const desktopCopy = await fpsPage.evaluate(() => {
      const keysText = document.getElementById('controlsKeys')?.textContent || '';
      __game.enter(1);
      __game.showCard();
      const cardI = document.getElementById('lvlCardI')?.textContent || '';
      const cardP = document.getElementById('lvlCardP')?.textContent || '';
      __game.hideCard();
      const l = __game.world.lamps[0];
      __game.teleport(l.pos.x + 1.0, l.pos.y, l.pos.z);
      __game.sim(0.2);
      const lampPrompt = document.getElementById('prompt')?.textContent || '';
      const distText = document.getElementById('dist')?.textContent || '';
      __game.levelDone();
      const doneBadges = document.getElementById('lvlDoneBadges')?.textContent || '';
      return { keysText, cardI, cardP, lampPrompt, distText, doneBadges };
    });
    check(
      /\bpress E\b/i.test(desktopCopy.cardI) && /Press any key/i.test(desktopCopy.cardP) &&
      /\bPress E\b/.test(desktopCopy.lampPrompt) && /\bhold E\b/i.test(desktopCopy.lampPrompt) &&
      /Press Enter/i.test(desktopCopy.doneBadges) && /R:\s*restart/i.test(desktopCopy.distText),
      `Desktop copy unchanged (cardP="${desktopCopy.cardP}", lamp="${desktopCopy.lampPrompt}", done="${desktopCopy.doneBadges}", dist="${desktopCopy.distText}")`
    );
    await fpsPage.close();

    // =========================================================================
    // PART C: Canopy solve(2, {margin:25}) across q=high, q=mobile, q=low + 4x CPU High sim perf
    // =========================================================================
    console.log('\n--- Part C: Canopy solve(2,{margin:25}) on high/mobile/low + High 4x CPU sim ---');
    for (const q of ['high', 'mobile', 'low']) {
      const p = await browser.newPage({ viewport: { width: 960, height: 600 } });
      attachErrors(p, `canopy-${q}`);
      await p.goto(`${baseUrl}?capture&autoplay&q=${q}&level=2&legacy`, { waitUntil: 'load', timeout: 120000 });
      await p.waitForFunction(() => !!(window.__game && window.__game.solve && window.__game.frame), { timeout: 60000 });
      const res = await p.evaluate(() => {
        const r = __game.solve(2, { margin: 25 });
        return { ok: r.ok, err: r.err, minM: r.minMeter, ms: r.ms, end: r.tEndF, quality: __game.quality };
      });
      check(res.ok && !res.err && res.quality === q, `Canopy solve(2,{margin:25}) succeeds on q=${q} (${JSON.stringify(res)})`);

      if (q === 'high') {
        const cdp = await p.context().newCDPSession(p);
        await p.evaluate(() => { __game.enter(2); __game.sim(0.5); }); // warm up
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const simAvgMs = await p.evaluate(() => {
          const steps = 45; // 1.5 s at 30 Hz via __game.sim
          const t0 = performance.now();
          __game.sim(steps / 30);
          return +((performance.now() - t0) / steps).toFixed(2);
        });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        if (simAvgMs <= 10.0) {
          check(true, `Canopy High sim at 4x CPU throttle <= 10 ms (${simAvgMs} ms/step)`);
        } else {
          console.warn(`WARN (soft): Canopy High sim at 4x CPU throttle was ${simAvgMs} ms/step (> 10 ms target; soft-warn in swiftshader)`);
        }
      }
      await p.close();
    }

    // =========================================================================
    // PART D: Gameplay mechanics (Canopy floor/ladders, warn lead, sun-skip & new lamps, collision/surfaces)
    // =========================================================================
    console.log('\n--- Part D: Gameplay, Sun-Skip, Warn Lead, Collision & Surfaces ---');
    const gp = await browser.newPage({ viewport: { width: 960, height: 600 } });
    attachErrors(gp, 'gameplay');
    await gp.goto(`${baseUrl}?capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await gp.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });

    // D1. Canopy floor drain & root ladders + climb test
    const canopyFloorRes = await gp.evaluate(() => {
      __game.enter(2);
      const shadeRate = __game.world.rules.shade;
      const expectedRate = 2 * shadeRate;
      const expectedDeathT = 100 / expectedRate;
      const fx = 1008, fz = 18;
      __game.teleport(fx, 0, fz);
      __game.P.vel.set(0, 0, 0);
      __game.meter = 100;

      // Nearest climbable root ladder from (1008, 18)
      const ladders = __game.world.rootLadders || [];
      let minLadderDist = Infinity, nearestLadder = null;
      for (const l of ladders) {
        const d = Math.hypot(l.x - fx, l.z - fz);
        if (d < minLadderDist) { minLadderDist = d; nearestLadder = l; }
      }

      let at3s = null, diedAt = null, meterAtDeath = null, causeAtDeath = null;
      const maxSteps = Math.ceil((expectedDeathT + 1.2) * 30);
      for (let i = 1; i <= maxSteps; i++) {
        __game.frame(1, false);
        const t = i / 30;
        if (i === 90) at3s = { state: __game.state, meter: +__game.meter.toFixed(2) };
        if (diedAt === null && __game.state === 'dead') {
          diedAt = +t.toFixed(2);
          meterAtDeath = +__game.meter.toFixed(2);
          causeAtDeath = __game.deathCause;
          break;
        }
      }

      // Climb root ladder L_E2 (1008.5, 16.5) back up onto the bough landing pad (PLAT = 7.4)
      __game.enter(2);
      __game.setTime(0.35);
      const lad = ladders.find(l => l.name === 'L_E2') || nearestLadder;
      __game.teleport(lad.x, 0, lad.z - 0.85);
      __game.P.vel.set(0, 0, 0);
      __game.driveYaw = Math.PI; // forward = +z toward ladder
      __game.keys.KeyW = true;
      let maxY = 0;
      for (let i = 0; i < 120; i++) {
        __game.meter = 100;
        __game.frame(1, false);
        if (__game.P.pos.y > maxY) maxY = __game.P.pos.y;
        if (__game.P.pos.y >= 7.2 && __game.P.ground) break;
      }
      __game.keys.KeyW = false;
      __game.driveYaw = null;
      const climbRes = {
        ladder: lad.name,
        maxY: +maxY.toFixed(2),
        endY: +__game.P.pos.y.toFixed(2),
        ground: __game.P.ground,
      };

      return {
        shadeRate, expectedRate, expectedDeathT: +expectedDeathT.toFixed(2),
        at3s, diedAt, meterAtDeath, causeAtDeath,
        ladderCount: ladders.length, minLadderDist: +minLadderDist.toFixed(2), nearestLadder: nearestLadder?.name,
        climbRes,
      };
    });
    const expM3 = 100 - canopyFloorRes.expectedRate * 3;
    check(
      canopyFloorRes.at3s && canopyFloorRes.at3s.state === 'play' && Math.abs(canopyFloorRes.at3s.meter - expM3) <= 4,
      `Canopy floor: alive at 3 s with ~2x shade drain (expected ~${expM3.toFixed(1)}, got ${JSON.stringify(canopyFloorRes.at3s)})`
    );
    check(
      canopyFloorRes.diedAt !== null && Math.abs(canopyFloorRes.diedAt - canopyFloorRes.expectedDeathT) <= 0.35 && canopyFloorRes.meterAtDeath <= 0.01,
      `Canopy floor: dies only when meter empties at ~${canopyFloorRes.expectedDeathT} s (diedAt=${canopyFloorRes.diedAt}, meter=${canopyFloorRes.meterAtDeath}, cause=${canopyFloorRes.causeAtDeath})`
    );
    check(
      canopyFloorRes.ladderCount >= 22 && canopyFloorRes.minLadderDist <= 8.0,
      `Canopy floor: ${canopyFloorRes.ladderCount} root ladders, nearest ${canopyFloorRes.nearestLadder} at ${canopyFloorRes.minLadderDist} m (<= 8 m)`
    );
    check(
      canopyFloorRes.climbRes.maxY >= 7.3 && canopyFloorRes.climbRes.endY >= 7.0 && canopyFloorRes.climbRes.ground,
      `Canopy floor: climbed root ladder back up (${JSON.stringify(canopyFloorRes.climbRes)})`
    );

    // D2. Warn lead >= 3.5 s on Tutorial (1) and Isles (5) when standing in shade
    const warnLeadRes = await gp.evaluate(() => {
      function measureShadeWarn(level) {
        __game.enter(level);
        __game.setTime(1.05); // night -> guaranteed uniform shade away from lamps
        if (level === 1) __game.teleport(5000 + 2.5, 0, 2.5); // Tutorial start (away from Dawn Shrine)
        if (level === 5) __game.teleport(4000, 20, 4.0);      // Isles start isle edge (away from Skyhearth)
        __game.P.vel.set(0, 0, 0);
        __game.meter = 100;
        __game.sfxLog.length = 0;
        let warnStep = null, warnLeadProp = null, warnMeter = null, deadStep = null;
        for (let i = 1; i <= 400; i++) {
          __game.frame(1, false);
          if (warnStep === null && __game.sfxLog.includes('warn')) {
            warnStep = i;
            warnLeadProp = __game.lastWarnLead;
            warnMeter = +__game.meter.toFixed(1);
          }
          if (__game.state === 'dead') { deadStep = i; break; }
        }
        const actualLead = (warnStep !== null && deadStep !== null) ? +((deadStep - warnStep) / 30).toFixed(2) : null;
        return { level, warnLeadProp, actualLead, warnMeter, warnStep, deadStep };
      }
      const l1 = measureShadeWarn(1);
      const l5 = measureShadeWarn(5);
      // Verify meter < 40 alone does NOT trigger lowLightWarn when ttd > 4 s
      const noMeter40 = __game.lowLightWarn(35, 3, { enteredWall: false }) === false;
      const triggersAt4 = __game.lowLightWarn(12, 3, { enteredWall: false }) === true;
      return { l1, l5, noMeter40, triggersAt4 };
    });
    check(
      warnLeadRes.l1.warnLeadProp >= 3.5 && warnLeadRes.l1.actualLead >= 3.5,
      `Tutorial (1) shade warn lead >= 3.5 s (lastWarnLead=${warnLeadRes.l1.warnLeadProp}s, actual=${warnLeadRes.l1.actualLead}s, at meter=${warnLeadRes.l1.warnMeter}%)`
    );
    check(
      warnLeadRes.l5.warnLeadProp >= 3.5 && warnLeadRes.l5.actualLead >= 3.5,
      `Isles (5) shade warn lead >= 3.5 s (lastWarnLead=${warnLeadRes.l5.warnLeadProp}s, actual=${warnLeadRes.l5.actualLead}s, at meter=${warnLeadRes.l5.warnMeter}%)`
    );
    check(
      warnLeadRes.noMeter40 && warnLeadRes.triggersAt4,
      `lowLightWarn uses <= 4 s time-to-dark (no meter<40 rule): noMeter40=${warnLeadRes.noMeter40}, triggersAt4=${warnLeadRes.triggersAt4}`
    );

    // D3. Sun-skip & two new lamps ('Hour-stone Lamp' in Temple, 'Fin Lee Lamp' in Isles)
    const skipLampRes = await gp.evaluate(() => {
      // Check two new lamps exist by name
      __game.enter(4);
      const templeLamps = __game.world.lamps.map(l => l.name);
      __game.enter(5);
      const islesLamps = __game.world.lamps.map(l => l.name);

      // Helper: attempt non-lamp skip from start spot -> expect refusal + prompt + #lampArrow + beacon
      function testStartRefusal(level, f) {
        __game.enter(level);
        __game.setTime(f);
        __game.frame(4, false);
        __game.keys.KeyE = true;
        __game.press('rest');
        __game.input.restHeld = true;
        __game.frame(6, false);
        const info = {
          waiting: __game.waiting,
          sunSkip: __game.sunSkip,
          sunSkipInfo: __game.sunSkipInfo,
          prompt: document.getElementById('prompt')?.textContent || '',
          arrowVisible: !document.getElementById('lampArrowWrap')?.classList.contains('hidden'),
          arrowTransform: document.getElementById('lampArrow')?.style.transform || '',
          arrowName: document.getElementById('lampArrowName')?.textContent || '',
          beacon: __game.lampBeaconActive,
        };
        __game.keys.KeyE = false;
        __game.input.restHeld = false;
        __game.frame(2, false);
        return info;
      }

      const islesRefuse = testStartRefusal(5, 0.12);
      const templeRefuse = testStartRefusal(4, 0.16);

      // Helper: lamp skip through shade at a named lamp
      function testLampSkip(level, lampName, fStart, maxFrames = 180) {
        __game.enter(level);
        __game.setTime(fStart);
        const l = __game.world.lamps.find(x => x.name === lampName);
        if (!l) return { found: false, lampName };
        const ro = l.respawn || [1.2, 0];
        __game.teleport(l.pos.x + ro[0] * 0.7, l.pos.y, l.pos.z + ro[1] * 0.7);
        __game.P.vel.set(0, 0, 0);
        __game.meter = 100;
        __game.frame(4, false);
        const t0 = __game.clockT;
        __game.keys.KeyE = true;
        __game.input.restHeld = true;
        __game.press('rest');
        let sawAtLamp = false, minMeter = 100, sawDark = false;
        for (let i = 0; i < maxFrames; i++) {
          __game.frame(1, false);
          if (__game.sunSkipInfo.active && __game.sunSkipInfo.atLamp) sawAtLamp = true;
          if (__game.meter < minMeter) minMeter = __game.meter;
          // Check raw sun exposure to confirm skip ran through shade/clouds/louvres
          const rawE = __game.K.sunExposure(__game.P.pos);
          if (rawE < 0.5) sawDark = true;
          if (sawAtLamp && !__game.waiting) break;
        }
        const dtClock = ((__game.clockT - t0) % (__game.world.day + __game.world.night) + (__game.world.day + __game.world.night)) % (__game.world.day + __game.world.night);
        const endMeter = __game.meter;
        const endInfo = __game.sunSkipInfo;
        __game.keys.KeyE = false;
        __game.input.restHeld = false;
        return { found: true, lampName, sawAtLamp, sawDark, dtClock: +dtClock.toFixed(2), minMeter: +minMeter.toFixed(1), endMeter: +endMeter.toFixed(1), endInfo };
      }

      const skyhearthSkip = testLampSkip(5, 'Skyhearth', 0.12, 220);
      const finLeeSkip = testLampSkip(5, 'Fin Lee Lamp', 0.20, 200);
      const hourStoneSkip = testLampSkip(4, 'Hour-stone Lamp', 0.48, 180);

      return { templeLamps, islesLamps, islesRefuse, templeRefuse, skyhearthSkip, finLeeSkip, hourStoneSkip };
    });

    check(skipLampRes.templeLamps.includes('Hour-stone Lamp'), `Temple has new lamp 'Hour-stone Lamp' (${JSON.stringify(skipLampRes.templeLamps)})`);
    check(skipLampRes.islesLamps.includes('Fin Lee Lamp'), `Isles has new lamp 'Fin Lee Lamp' (${JSON.stringify(skipLampRes.islesLamps)})`);
    check(
      !skipLampRes.islesRefuse.waiting && !skipLampRes.islesRefuse.sunSkipInfo.active && /rest at the lamp/i.test(skipLampRes.islesRefuse.prompt) && skipLampRes.islesRefuse.arrowVisible && skipLampRes.islesRefuse.beacon,
      `Isles start refuses non-lamp skip with lamp prompt + #lampArrow + beacon (${JSON.stringify(skipLampRes.islesRefuse)})`
    );
    check(
      !skipLampRes.templeRefuse.waiting && !skipLampRes.templeRefuse.sunSkipInfo.active && /rest at the lamp/i.test(skipLampRes.templeRefuse.prompt) && skipLampRes.templeRefuse.arrowVisible && skipLampRes.templeRefuse.beacon,
      `Temple start refuses non-lamp skip with lamp prompt + #lampArrow + beacon (${JSON.stringify(skipLampRes.templeRefuse)})`
    );
    for (const s of [skipLampRes.skyhearthSkip, skipLampRes.finLeeSkip, skipLampRes.hourStoneSkip]) {
      check(
        s.found && s.sawAtLamp && s.sawDark && s.dtClock >= 10 && s.minMeter >= 99.9 && s.endMeter >= 99.9,
        `Lamp skip at ${s.lampName} advances >= 10 s through shade with meter=100 (${JSON.stringify(s)})`
      );
    }

    // D4. Collision & surface checks (Vale plank, Vale stepping stones & sandstone columns, Isle D (4015,68) edge)
    const colSurfRes = await gp.evaluate(() => {
      // Vale plank at (15.5, 23.5)
      __game.enter(0);
      const plankGround = __game.findGround(15.5, 23.5, 2.0);
      __game.teleport(15.5, plankGround, 23.5);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      const plankSurface = __game.surface;

      // Vale stepping stones (z in [-84..-24]) & sandstone ruin props (z in [64..124]).
      // Those are zero-height surface tags (y0===y1). Skip noCam lamp/shrine cyls, which
      // v7.1.1 also tags surface:'stone' so the Heart of the Ruins shrine at z=92 would
      // otherwise be picked first and push Foto onto grass.
      const isSurfTag = c => c.surface === 'stone' && !c.noCam && (c.y0 === c.y1 || c.thin);
      const stoneCyls = __game.world.cyls.filter(c => isSurfTag(c));
      const stoneBoxes = __game.world.boxes.filter(b => isSurfTag(b));
      const stepStone = stoneCyls.find(c => c.z >= -84 && c.z <= -24);
      const ruinProp = stoneCyls.find(c => c.z >= 64 && c.z <= 124) || stoneBoxes.find(b => b.z >= 64 && b.z <= 124);

      let stepSurf = null, ruinSurf = null;
      if (stepStone) {
        __game.teleport(stepStone.x, 0, stepStone.z);
        __game.P.vel.set(0, 0, 0);
        __game.frame(2, false);
        stepSurf = __game.surface;
      }
      if (ruinProp) {
        __game.teleport(ruinProp.x, 0, ruinProp.z);
        __game.P.vel.set(0, 0, 0);
        __game.frame(2, false);
        ruinSurf = __game.surface;
      }

      // Isle D (4015, 68, hs=6, y=12) visual-vs-collider edge alignment
      __game.enter(5);
      __game.world.group.updateMatrixWorld(true);
      const T = __game.K.THREE;
      const isleBox = __game.world.boxes.find(b => Math.abs(b.x - 4015) < 0.5 && Math.abs(b.z - 68) < 0.5 && Math.abs(b.y1 - 12) < 0.5);
      const hs = isleBox ? isleBox.hw : 6;
      const m4 = new T.Matrix4();
      const wm = new T.Matrix4();
      const v = new T.Vector3();
      const posTmp = new T.Vector3();
      let maxOverhang = -999, matchedVerts = 0;

      __game.world.group.traverse(o => {
        if (o.isInstancedMesh && o.parent?.name?.startsWith('Island_') && o.geometry?.attributes?.position) {
          const posAttr = o.geometry.attributes.position;
          for (let idx = 0; idx < o.count; idx++) {
            o.getMatrixAt(idx, m4);
            wm.multiplyMatrices(o.matrixWorld, m4);
            posTmp.setFromMatrixPosition(wm);
            if (Math.hypot(posTmp.x - 4015, posTmp.z - 68) < 2.0) {
              for (let vi = 0; vi < posAttr.count; vi++) {
                v.fromBufferAttribute(posAttr, vi).applyMatrix4(wm);
                if (v.y >= 11.4 && v.y <= 12.6) {
                  matchedVerts++;
                  const dx = Math.abs(v.x - 4015) - hs;
                  const dz = Math.abs(v.z - 68) - hs;
                  const over = Math.max(dx, dz);
                  if (over > maxOverhang) maxOverhang = over;
                }
              }
            }
          }
        }
      });

      // Also verify ramp physics at Isle D north edge (4015, 74.5) rises smoothly from 12
      const rampStartY = __game.findGround(4015, 74.5, 14);
      return {
        plankGround: +plankGround.toFixed(3),
        plankSurface,
        stepStoneFound: !!stepStone,
        stepSurf,
        ruinPropFound: !!ruinProp,
        ruinSurf,
        isleD: { hs, matchedVerts, maxOverhang: matchedVerts ? +maxOverhang.toFixed(3) : null, rampStartY: +rampStartY.toFixed(3) },
      };
    });

    check(
      Math.abs(colSurfRes.plankGround - 0.245) <= 0.05 && colSurfRes.plankSurface === 'wood',
      `Vale plank at (15.5,23.5): findGround=${colSurfRes.plankGround} (~0.245), surface='${colSurfRes.plankSurface}'`
    );
    check(
      colSurfRes.stepStoneFound && colSurfRes.stepSurf && colSurfRes.stepSurf !== 'grass',
      `Vale stepping stones surface is not 'grass' (got '${colSurfRes.stepSurf}')`
    );
    check(
      colSurfRes.ruinPropFound && colSurfRes.ruinSurf && colSurfRes.ruinSurf !== 'grass',
      `Vale sandstone ruin props surface is not 'grass' (got '${colSurfRes.ruinSurf}')`
    );
    check(
      colSurfRes.isleD.matchedVerts > 0 && colSurfRes.isleD.maxOverhang >= -0.35 && colSurfRes.isleD.maxOverhang <= 0.15 && colSurfRes.isleD.rampStartY >= 12.0,
      `Isle D (4015,68) visual edge within 0.15 m of collider & ramp continuous (${JSON.stringify(colSurfRes.isleD)})`
    );

    await gp.close();

    // Error summary
    check(allPageErrors.length === 0, `Zero pageerrors across all v6.4 contexts (${allPageErrors.length})`);
    check(allConsoleErrors.length === 0, `Zero console errors across all v6.4 contexts (${allConsoleErrors.length})`);
    if (allPageErrors.length) console.error('Page errors:', allPageErrors);
    if (allConsoleErrors.length) console.error('Console errors:', allConsoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  console.log(`\nSUMMARY: ${passCount} passed, ${failCount} failed`);
  if (failCount > 0) {
    console.error(`RESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('RESULT: PASS');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
