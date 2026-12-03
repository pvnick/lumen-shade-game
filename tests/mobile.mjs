#!/usr/bin/env node
// Mobile / touch playability & visual verification suite for Lumen (mobile-v6.2).
// Exercises touch-only gameplay via Playwright mobile emulation + CDP touch events:
//   - Auto mobile quality preset & touch start controls
//   - AudioContext unlock on first tap
//   - Intro card touch rewriting + tap dismissal
//   - Virtual joystick movement, Jump, multitouch, Hold-E vs Tap-E, Use button
//   - Canvas touch drag camera orbit & two-finger pinch zoom
//   - Menu (#tMenu) open/close & quality (#tQual) cycle
//   - Completing Level 1 (First Light) through the touch input layer
//   - Elder Canopy moss floor B10 safety check + screenshots across portrait, landscape, iPhone 14.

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

let failCount = 0;
function check(cond, msg) {
  if (!cond) {
    failCount++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
}

// --- CDP touch helpers (strictly touch events, no keyboard / mouse clicks) ---
async function touchStart(cdp, pts) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id ?? (i + 1) })),
  });
}
async function touchMove(cdp, pts) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id ?? (i + 1) })),
  });
}
async function touchEnd(cdp, remainingPts = []) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: remainingPts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id ?? (i + 1) })),
  });
}

async function boxCenter(page, selector) {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`Element not visible / no bounding box: ${selector}`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, box: b };
}

async function tapAt(cdp, x, y, holdMs = 45, id = 1) {
  await touchStart(cdp, [{ x, y, id }]);
  await sleep(holdMs);
  await touchEnd(cdp, []);
}

async function tapEl(page, cdp, selector, holdMs = 45) {
  await page.locator(selector).evaluate(el => { try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {} });
  const c = await boxCenter(page, selector);
  await tapAt(cdp, c.x, c.y, holdMs);
  return c;
}

// In-page PointerEvents so tap vs hold is not inflated by CDP + a slow swiftshader frame.
async function pointerTapEl(page, selector) {
  await page.evaluate(sel => {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const common = { bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true };
    el.dispatchEvent(new PointerEvent('pointerdown', common));
    el.dispatchEvent(new PointerEvent('pointerup', common));
  }, selector);
}
async function pointerHoldEl(page, selector, holdMs) {
  await page.evaluate(sel => {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 22, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }));
  }, selector);
  await page.waitForFunction(() => window.__touch && __touch.hold.down, { timeout: 5000 });
  await sleep(holdMs);
  await page.evaluate(sel => {
    const el = document.querySelector(sel);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 22, pointerType: 'touch', clientX: x, clientY: y, isPrimary: true }));
  }, selector);
}

async function dragTouch(cdp, x0, y0, x1, y1, steps = 8, stepMs = 35, holdEndMs = 0, id = 1) {
  await touchStart(cdp, [{ x: x0, y: y0, id }]);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await sleep(stepMs);
    await touchMove(cdp, [{ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, id }]);
  }
  if (holdEndMs > 0) await sleep(holdEndMs);
  await touchEnd(cdp, []);
}

async function createMobilePage(browser, width, height, deviceScaleFactor, userAgent) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
    hasTouch: true,
    isMobile: true,
    userAgent,
  });
  await context.addInitScript(() => {
    try { localStorage.clear(); } catch (e) {}
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  return { context, page, cdp, pageErrors, consoleErrors };
}

async function waitForReady(page) {
  await page.waitForFunction(() => !!(window.__game && window.__touch && document.getElementById('playBtn')), { timeout: 60000 });
  // Wait briefly for art load note to finish if present
  await page.waitForFunction(() => !document.getElementById('artLoadNote'), { timeout: 45000 }).catch(() => {});
}

// v6.4 modal & touch-control non-overlap + hit-target verification across panels
async function verifyModalPanel(page, label, panelId, targetSelectors, { checkPortraitClose = false } = {}) {
  const res = await page.evaluate(({ panelId, targetSelectors, checkPortraitClose }) => {
    const TOUCH_IDS = ['stick', 'tJump', 'tSprint', 'tRest', 'tUse', 'tMenu', 'tQual', 'tRestart'];
    const isVisible = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.01) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    };
    const overlap = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
    const panel = document.getElementById(panelId);
    const panelVisible = isVisible(panel) && !panel.classList.contains('hidden');
    const modalOpenClass = document.body.classList.contains('modal-open');
    const touchHiddenReason = window.__game?.touchHiddenReason ?? null;

    const visibleTouch = [];
    for (const id of TOUCH_IDS) {
      const el = document.getElementById(id);
      if (isVisible(el)) visibleTouch.push({ id, rect: el.getBoundingClientRect() });
    }

    const listEl = panelId === 'levels' ? document.getElementById('levelList') : null;
    const listRect = listEl ? listEl.getBoundingClientRect() : null;

    const overlaps = [];
    const hitFails = [];
    let targetsChecked = 0;
    let buttonsHitTested = 0;
    for (const sel of targetSelectors) {
      const els = [...document.querySelectorAll(sel)];
      for (const el of els) {
        if (!isVisible(el)) continue;
        const r = el.getBoundingClientRect();
        targetsChecked++;
        for (const tc of visibleTouch) {
          if (overlap(r, tc.rect)) overlaps.push(`${tc.id} overlaps ${sel} (${el.id || el.textContent.slice(0, 24)})`);
        }
        if (el.tagName === 'BUTTON') {
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const inVp = cx >= 1 && cx <= window.innerWidth - 1 && cy >= 1 && cy <= window.innerHeight - 1;
          const inList = !listRect || !listEl.contains(el) || (cy >= listRect.top + 1 && cy <= listRect.bottom - 1);
          if (inVp && inList) {
            buttonsHitTested++;
            const hit = document.elementFromPoint(cx, cy);
            if (!hit || (hit !== el && !el.contains(hit))) {
              hitFails.push(`${sel} (${el.id || el.textContent.slice(0, 20)}): hit ${hit ? (hit.tagName + '#' + hit.id + '.' + hit.className) : 'null'}`);
            }
          }
        }
      }
    }

    let closeCheck = null;
    if (checkPortraitClose && panelId === 'levels') {
      const closeBtn = document.getElementById('levelsClose');
      const cr = closeBtn ? closeBtn.getBoundingClientRect() : null;
      const pnl = panel?.querySelector('.panel');
      closeCheck = {
        top: cr ? +cr.top.toFixed(1) : -1,
        bottom: cr ? +cr.bottom.toFixed(1) : -1,
        innerHeight: window.innerHeight,
        inViewport: !!(cr && cr.top >= 0 && cr.bottom <= window.innerHeight + 0.5),
        levelsScrollTop: panel ? panel.scrollTop : -1,
        panelScrollTop: pnl ? pnl.scrollTop : -1,
        listScrollTop: listEl ? listEl.scrollTop : -1,
      };
    }

    return {
      panelVisible,
      modalOpenClass,
      touchHiddenReason,
      visibleTouchIds: visibleTouch.map(t => t.id),
      targetsChecked,
      buttonsHitTested,
      overlaps,
      hitFails,
      closeCheck,
    };
  }, { panelId, targetSelectors, checkPortraitClose });

  check(res.panelVisible, `${label} #${panelId}: panel is visible`);
  check(res.modalOpenClass && res.visibleTouchIds.length === 0, `${label} #${panelId}: touch controls hidden (modalOpen=${res.modalOpenClass}, reason=${res.touchHiddenReason}, visibleTouch=${JSON.stringify(res.visibleTouchIds)})`);
  check(res.targetsChecked > 0 && res.overlaps.length === 0, `${label} #${panelId}: zero touch/panel overlaps (targets=${res.targetsChecked}, overlaps=${JSON.stringify(res.overlaps)})`);
  const expectsButtons = targetSelectors.some(s => /Close|Btn|Levels|lvlBtn|respawn/i.test(s));
  if (expectsButtons) {
    check(res.buttonsHitTested > 0 && res.hitFails.length === 0, `${label} #${panelId}: elementFromPoint hits buttons cleanly (tested=${res.buttonsHitTested}, fails=${JSON.stringify(res.hitFails)})`);
  }
  if (res.closeCheck) {
    const cc = res.closeCheck;
    check(cc.inViewport && cc.levelsScrollTop === 0 && cc.panelScrollTop === 0 && cc.listScrollTop === 0, `${label} #levels portrait: #levelsClose in viewport (${cc.top}..${cc.bottom} <= ${cc.innerHeight}) and scrollTop=0 (${cc.levelsScrollTop}/${cc.panelScrollTop}/${cc.listScrollTop})`);
  }
}

async function verifyTouchRestored(page, label) {
  const res = await page.evaluate(() => {
    const touchEl = document.getElementById('touch');
    const stick = document.getElementById('stick')?.getBoundingClientRect();
    const menu = document.getElementById('tMenu')?.getBoundingClientRect();
    return {
      modalOpen: document.body.classList.contains('modal-open'),
      touchHidden: touchEl?.classList.contains('hidden'),
      reason: window.__game?.touchHiddenReason ?? null,
      stickVis: !!(stick && stick.width > 10 && stick.height > 10),
      menuVis: !!(menu && menu.width > 10 && menu.height > 10),
    };
  });
  check(!res.modalOpen && !res.touchHidden && res.stickVis && res.menuVis, `${label}: touch controls visible again after closing panel (${JSON.stringify(res)})`);
}

async function runModalSuiteForViewport(page, cdp, label, isPortrait) {
  // 1) #lvlCard intro card (already open on first entry, or re-show if needed)
  const cardOpen = await page.evaluate(() => !document.getElementById('lvlCard').classList.contains('hidden'));
  if (!cardOpen) {
    await page.evaluate(() => {
      if (__game.level === 0) __game.enter(1);
      __game.showCard();
    });
    await nextFrames(page, 2);
  }
  await verifyModalPanel(page, label, 'lvlCard', ['#lvlCardN', '#lvlCardT']);
  await tapEl(page, cdp, '#lvlCard');
  await sleep(150);
  await verifyTouchRestored(page, `${label} after #lvlCard`);

  // 2) #levels opened via tapping #tMenu
  await tapEl(page, cdp, '#tMenu');
  await sleep(150);
  await verifyModalPanel(page, label, 'levels', ['#levelsClose', '#levelList .lvlBtn'], { checkPortraitClose: isPortrait });
  await tapEl(page, cdp, '#levelsClose');
  await sleep(150);
  await verifyTouchRestored(page, `${label} after #levels`);

  // 3) #lvlDone solved panel via __game.levelDone()
  await page.evaluate(() => {
    if (__game.level === 0) __game.enter(1);
    __game.levelDone();
  });
  await nextFrames(page, 2);
  await verifyModalPanel(page, label, 'lvlDone', ['#nextBtn', '#lvlDoneLevels']);
  // Close solved panel by moving to play state via #nextBtn (dismiss card if it opens)
  await tapEl(page, cdp, '#nextBtn');
  await sleep(180);
  const cardAfterNext = await page.evaluate(() => !document.getElementById('lvlCard').classList.contains('hidden'));
  if (cardAfterNext) {
    await tapEl(page, cdp, '#lvlCard');
    await sleep(150);
  }
  await verifyTouchRestored(page, `${label} after #lvlDone`);

  // 4) #dead death overlay in Vale via __game.die('shade')
  await page.evaluate(() => {
    __game.enter(0);
    __game.die('shade');
    __game.sim(1.9);
  });
  await nextFrames(page, 2);
  const deadShown = await page.evaluate(() => !document.getElementById('dead').classList.contains('hidden'));
  if (deadShown) {
    await verifyModalPanel(page, label, 'dead', ['#respawnBtn']);
    await tapEl(page, cdp, '#respawnBtn');
    await sleep(150);
    await verifyTouchRestored(page, `${label} after #dead`);
  } else {
    check(false, `${label} #dead: expected #dead overlay to show in Vale after die('shade') + 1.9s`);
  }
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

  try {
    // =========================================================================
    // 1) Pixel 7-ish Portrait (412 x 915, dsf 2.625) — primary interactive run
    // =========================================================================
    console.log('\n--- Portrait: Pixel 7 (412x915, dsf 2.625) ---');
    const p1 = await createMobilePage(
      browser, 412, 915, 2.625,
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    );
    const { page, cdp } = p1;

    await page.goto(baseUrl, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(page);

    // 1. Mobile preset auto-applied & start screen touch controls shown
    const initState = await page.evaluate(() => ({
      quality: __game.quality,
      isTouch: __touch.isTouch,
      hasTouchClass: document.documentElement.classList.contains('touch'),
      keysHidden: document.getElementById('controlsKeys')?.classList.contains('hidden'),
      touchShown: !document.getElementById('controlsTouch')?.classList.contains('hidden'),
      qualText: document.getElementById('qual')?.textContent || '',
    }));
    check(initState.quality === 'mobile', `Auto quality preset is 'mobile' (got '${initState.quality}')`);
    check(initState.isTouch && initState.hasTouchClass, `Touch detected and html.touch active`);
    check(initState.keysHidden && initState.touchShown, `Start screen shows #controlsTouch and hides #controlsKeys`);
    check(initState.qualText.includes('Mobile') && initState.qualText.includes('Gfx'), `Quality label rewritten for touch (${initState.qualText})`);

    // 2. Tap Play -> AudioContext unlocked & intro card visible (v7 First Light = Level 1)
    await tapEl(page, cdp, '#playBtn');
    await page.waitForFunction(() => __game.state === 'play', { timeout: 15000 });
    await page.waitForFunction(() => __game.music.ctxState === 'running', { timeout: 15000 });
    const entryInfo = await page.evaluate(() => ({
      ctxState: __game.music.ctxState,
      level: __game.level,
      id: __game.world.def && __game.world.def.id,
      cardN: document.getElementById('lvlCardN')?.textContent || '',
    }));
    check(entryInfo.ctxState === 'running', `AudioContext running after first tap (${entryInfo.ctxState})`);
    check(entryInfo.level === 1 && entryInfo.id === 'v7-first-light', `Play enters v7 First Light as Level 1 (${JSON.stringify(entryInfo)})`);

    // 3. Intro card visible, rewritten for touch, screenshot, then dismiss by tap
    const cardBefore = await page.evaluate(() => ({
      visible: !document.getElementById('lvlCard').classList.contains('hidden'),
      html: document.getElementById('lvlCardI').innerHTML,
      prompt: document.getElementById('lvlCardP')?.textContent || '',
    }));
    check(cardBefore.visible, `Intro card visible on entering First Light`);
    check(
      // Grounded L1 (LD patch 2) uses a short key-free intro; controls are taught by staged in-world prompts.
      // Requirement: no desktop-only key instruction on touch; if the card mentions resting, it uses 'Rest'.
      !/\b(press|tap|hold|release)\s+(?:<[^>]+>)?E(?:<\/[^>]+>)?\b/i.test(cardBefore.html) && !/\(E\)/i.test(cardBefore.html)
        && !/\b(WASD|Space|Shift)\b/.test(cardBefore.html) && (!/\brest\b/i.test(cardBefore.html) || /Rest/.test(cardBefore.html)),
      `Intro card has no desktop-only key instruction on touch ('${cardBefore.html.replace(/<[^>]+>/g, '')}')`
    );
    check(/tap anywhere/i.test(cardBefore.prompt), `Intro card shows touch prompt (${cardBefore.prompt})`);

    // v6.4: verify #lvlCard hides touch controls & zero overlaps on Pixel 7 portrait
    await verifyModalPanel(page, 'Pixel7-portrait', 'lvlCard', ['#lvlCardN', '#lvlCardT']);

    await sleep(300);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-portrait-intro.png') });
    console.log('Saved screenshot: mobile-portrait-intro.png');

    await tapEl(page, cdp, '#lvlCard');
    await sleep(150);
    const cardHidden = await page.evaluate(() => document.getElementById('lvlCard').classList.contains('hidden'));
    check(cardHidden, `Intro card dismissed by tap`);
    await verifyTouchRestored(page, 'Pixel7-portrait after #lvlCard');

    // Capture playing HUD portrait screenshot
    await sleep(250);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-portrait-hud.png') });
    console.log('Saved screenshot: mobile-portrait-hud.png');

    const distText = await page.evaluate(() => document.getElementById('dist').textContent);
    check(!/R:\s*restart/i.test(distText) && !/L:\s*levels/i.test(distText), `HUD #dist rewrote R/L keyboard text ('${distText}')`);

    // 3a. POLISH1 / POLISH1B: Portrait phone #hint / #prompt / #lampArrowWrap & #music/#ver/#lvlToast non-overlap check
    const portraitStack = await page.evaluate(() => {
      const hintEl = document.getElementById('hint');
      const promptEl = document.getElementById('prompt');
      const arrowEl = document.getElementById('lampArrowWrap');
      const toastEl = document.getElementById('lvlToast');
      const prevHint = hintEl.textContent;
      const prevPrompt = promptEl.textContent;
      const prevArrowHidden = arrowEl.classList.contains('hidden');
      const prevToastHidden = toastEl.classList.contains('hidden');
      const prevToastText = toastEl.textContent;
      hintEl.textContent = 'Dawn Shrine: Foto will rekindle here. Tap Rest to wait for the sun to move across the corridor.';
      promptEl.textContent = 'Tap Rest: wait here (hold Rest to skip)';
      arrowEl.classList.remove('hidden');
      document.getElementById('lampArrowName').textContent = 'Dawn Shrine · 12 m';
      toastEl.textContent = '1. First Light';
      toastEl.classList.remove('hidden');
      const rect = el => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
      const overlap = (a, b) => !(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5);
      const hr = rect(hintEl), pr = rect(promptEl), ar = rect(arrowEl), tr = rect(toastEl);
      const sp = rect(document.getElementById('tSprint')), st = rect(document.getElementById('stick'));
      const mw = rect(document.getElementById('meterWrap')), su = rect(document.getElementById('status')), sd = rect(document.getElementById('sunDial'));
      const mu = rect(document.getElementById('music')), ve = rect(document.getElementById('ver')), qu = rect(document.getElementById('qual'));
      const tbR = rect(document.getElementById('tRestart')), tbQ = rect(document.getElementById('tQual')), tbM = rect(document.getElementById('tMenu'));
      hintEl.textContent = prevHint;
      promptEl.textContent = prevPrompt;
      if (prevArrowHidden) arrowEl.classList.add('hidden');
      toastEl.textContent = prevToastText;
      if (prevToastHidden) toastEl.classList.add('hidden');
      return {
        hintOverPrompt: overlap(hr, pr),
        promptOverArrow: overlap(pr, ar),
        hintOverArrow: overlap(hr, ar),
        hintOverSprint: overlap(hr, sp),
        hintOverStick: overlap(hr, st),
        musicOverVer: overlap(mu, ve),
        verOverQual: overlap(ve, qu),
        toastOverMeter: overlap(tr, mw),
        toastOverStatus: overlap(tr, su),
        toastOverDial: overlap(tr, sd),
        toastOverMusic: overlap(tr, mu),
        toastOverVer: overlap(tr, ve),
        toastOverQual: overlap(tr, qu),
        toastOverTopButtons: overlap(tr, tbR) || overlap(tr, tbQ) || overlap(tr, tbM),
        hintRect: hr,
        promptRect: pr,
      };
    });
    check(
      !portraitStack.hintOverPrompt && !portraitStack.promptOverArrow && !portraitStack.hintOverArrow && !portraitStack.hintOverSprint && !portraitStack.hintOverStick && !portraitStack.musicOverVer && !portraitStack.verOverQual && !portraitStack.toastOverMeter && !portraitStack.toastOverStatus && !portraitStack.toastOverDial && !portraitStack.toastOverMusic && !portraitStack.toastOverVer && !portraitStack.toastOverQual && !portraitStack.toastOverTopButtons,
      `Pixel7-portrait HUD (#hint/#prompt/#lampArrowWrap/#music/#ver/#lvlToast) zero overlap (${JSON.stringify({ hop: portraitStack.hintOverPrompt, poa: portraitStack.promptOverArrow, mv: portraitStack.musicOverVer, tm: portraitStack.toastOverMeter, ts: portraitStack.toastOverStatus, td: portraitStack.toastOverDial, tq: portraitStack.toastOverQual, tb: portraitStack.toastOverTopButtons })})`
    );

    // 3b. v6.3 Sprint & Restart buttons visible in touch HUD
    const touchBtns = await page.evaluate(() => {
      const sp = document.getElementById('tSprint')?.getBoundingClientRect();
      const rs = document.getElementById('tRestart')?.getBoundingClientRect();
      return {
        sprintOk: !!(sp && sp.width >= 40 && sp.height >= 40),
        restartOk: !!(rs && rs.width >= 40 && rs.height >= 30),
      };
    });
    check(touchBtns.sprintOk && touchBtns.restartOk, `Touch HUD shows #tSprint and #tRestart buttons (${JSON.stringify(touchBtns)})`);

    // 4. Move via virtual joystick (touchStart + touchMove on #stick)
    const posBefore = await page.evaluate(() => ({ x: __game.P.pos.x, z: __game.P.pos.z }));
    const stickC = await boxCenter(page, '#stick');
    await dragTouch(cdp, stickC.x, stickC.y, stickC.x, stickC.y - 45, 6, 40, 350);
    await sleep(150);
    const posAfter = await page.evaluate(() => ({ x: __game.P.pos.x, z: __game.P.pos.z, move: { ...__touch.move } }));
    const movedDist = Math.hypot(posAfter.x - posBefore.x, posAfter.z - posBefore.z);
    check(movedDist > 0.3, `Virtual joystick moved Foto by ${movedDist.toFixed(2)} m`);
    check(posAfter.move.x === 0 && posAfter.move.y === 0, `Stick resets cleanly to (0,0) on release`);

    // 5. Jump via #tJump (test multitouch: stick held while tapping #tJump!)
    await page.evaluate(() => { __game.sfxLog.length = 0; });
    const jumpC = await boxCenter(page, '#tJump');
    await touchStart(cdp, [{ x: stickC.x, y: stickC.y, id: 1 }]);
    await sleep(40);
    await touchMove(cdp, [{ x: stickC.x, y: stickC.y - 35, id: 1 }]);
    await sleep(40);
    // Second finger taps #tJump while finger 1 holds stick
    await touchStart(cdp, [{ x: stickC.x, y: stickC.y - 35, id: 1 }, { x: jumpC.x, y: jumpC.y, id: 2 }]);
    await nextFrames(page, 2);
    const jumpCheck = await page.evaluate(() => ({
      vy: __game.P.vel.y,
      ground: __game.P.ground,
      sfx: [...__game.sfxLog],
      stickY: __touch.move.y,
    }));
    await touchEnd(cdp, [{ x: stickC.x, y: stickC.y - 35, id: 1 }]);
    await sleep(40);
    await touchEnd(cdp, []);
    await nextFrames(page, 2);
    check(jumpCheck.sfx.includes('jump') || jumpCheck.vy > 1 || !jumpCheck.ground, `Multitouch #tJump fired jump (vy=${jumpCheck.vy.toFixed(2)}, sfx=${JSON.stringify(jumpCheck.sfx)}, stickY=${jumpCheck.stickY.toFixed(2)})`);

    // 5b. Hold-E vs Tap-E semantics on #tRest
    const restC = await boxCenter(page, '#tRest');
    const mazeIdx = await page.evaluate(() => __game.LEVELS.findIndex(l => l.id === 'v7-prism-hollow'));
    await page.evaluate(idx => {
      __game.enter(idx);
      const L = __game.world.startLamp || __game.world.lamps[0];
      __game.teleport(L.pos.x - 1.0, L.pos.y, L.pos.z);
      __game.P.vel.set(0, 0, 0);
      if (window.__touch && typeof __touch.clear === 'function') __touch.clear();
      __game.wait(false);
    }, mazeIdx);
    await nextFrames(page, 2);
    // Long hold (> 320ms): keys.KeyE should be true while held, and releasing should NOT toggle waiting
    const holdPromise = pointerHoldEl(page, '#tRest', 400);
    await page.waitForFunction(() => window.__touch && __touch.hold.down, { timeout: 5000 });
    const duringHold = await page.evaluate(() => ({
      keyE: !!__game.keys.KeyE,
      holdDown: __touch.hold.down,
      holdDur: __touch.hold.duration,
      hasClass: document.getElementById('tRest').classList.contains('holding'),
    }));
    await holdPromise;
    await nextFrames(page, 2);
    const afterHold = await page.evaluate(() => ({
      keyE: !!__game.keys.KeyE,
      holdDown: __touch.hold.down,
      relDur: __touch.hold.releasedDuration,
      waiting: __game.waiting,
    }));
    check(duringHold.keyE && duringHold.holdDown && duringHold.hasClass, `Hold-E holds KeyE & shows .holding ring (dur=${duringHold.holdDur.toFixed(2)}s)`);
    check(!afterHold.keyE && !afterHold.holdDown && afterHold.relDur >= 0.28 && !afterHold.waiting, `Hold-E release (${afterHold.relDur.toFixed(2)}s) does NOT trigger short-tap wait`);

    // Short tap (< 280ms) on #tRest near lamp -> toggles waiting ON
    // Dispatch down+up in one task so a slow frame cannot stretch the press past the tap threshold.
    await pointerTapEl(page, '#tRest');
    await nextFrames(page, 2);
    const afterTapE = await page.evaluate(() => ({
      waiting: __game.waiting,
      relDur: __touch.hold.releasedDuration,
      lamp: !!__game.world.lamps[0],
      dist: (() => { const L = __game.world.lamps[0]; return L ? Math.hypot(__game.P.pos.x - L.pos.x, __game.P.pos.y - L.pos.y, __game.P.pos.z - L.pos.z) : -1; })(),
      state: __game.state,
      intro: __game.introHold,
    }));
    check(afterTapE.waiting === true, `Short-tap #tRest toggles waiting at lamp (${JSON.stringify(afterTapE)})`);
    // Short tap again -> stops waiting
    await pointerTapEl(page, '#tRest');
    await nextFrames(page, 2);

    // 6. Interact via #tUse in Prism Hollow
    const prismIdx = await page.evaluate(() => __game.LEVELS.findIndex(l => l.id === 'v7-prism-hollow'));
    await page.evaluate(idx => {
      __game.enter(idx);
      const eye = __game.world.inter[0];
      __game.teleport(eye.pos.x, eye.pos.y, eye.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.sfxLog.length = 0;
    }, prismIdx);
    await nextFrames(page, 2);
    const swBefore = await page.evaluate(() => [...__game.world.sw]);
    await tapEl(page, cdp, '#tUse');
    await nextFrames(page, 2);
    const useRes = await page.evaluate(() => ({
      sw: [...__game.world.sw],
      sfx: [...__game.sfxLog],
      prompt: document.getElementById('prompt').textContent,
    }));
    const swChanged = useRes.sw.some((v, i) => v !== swBefore[i]);
    check(swChanged || useRes.sfx.includes('crystal-turn') || useRes.sfx.includes('use'), `#tUse turned Prism Hollow crystal (sw ${JSON.stringify(swBefore)} -> ${JSON.stringify(useRes.sw)}, sfx=${JSON.stringify(useRes.sfx)})`);
    check(!/Press F|Tap F/i.test(useRes.prompt), `Interact prompt uses 'Tap Use' ('${useRes.prompt}')`);

    // 7. Orbit camera by dragging on canvas + pinch zoom
    const camBefore = await page.evaluate(() => ({ ...__game.cam }));
    await dragTouch(cdp, 200, 420, 290, 360, 8, 25);
    await sleep(120);
    const camAfterDrag = await page.evaluate(() => ({ ...__game.cam }));
    const yawDelta = Math.abs(camAfterDrag.yaw - camBefore.yaw);
    const pitchDelta = Math.abs(camAfterDrag.pitch - camBefore.pitch);
    check(yawDelta > 0.1 || pitchDelta > 0.05, `Canvas touch drag orbited camera (dyaw=${yawDelta.toFixed(3)}, dpitch=${pitchDelta.toFixed(3)})`);

    // Two-finger pinch inward on canvas -> zoom out (camDist increases)
    const distBeforePinch = camAfterDrag.dist;
    await touchStart(cdp, [{ x: 110, y: 360, id: 10 }, { x: 300, y: 360, id: 11 }]);
    for (let i = 1; i <= 6; i++) {
      await sleep(30);
      await touchMove(cdp, [{ x: 110 + i * 10, y: 360, id: 10 }, { x: 300 - i * 10, y: 360, id: 11 }]);
    }
    await touchEnd(cdp, []);
    await sleep(120);
    const distAfterPinch = await page.evaluate(() => __game.cam.dist);
    check(distAfterPinch > distBeforePinch + 0.3, `Two-finger pinch zoomed camera (${distBeforePinch.toFixed(2)} -> ${distAfterPinch.toFixed(2)})`);

    // 8. Open pause/level menu via #tMenu, verify v7 menu hides Vale + v6.4 modal rules, close via #levelsClose, and cycle quality via #tQual
    await tapEl(page, cdp, '#tMenu');
    await sleep(150);
    const menuOpen = await page.evaluate(() => ({
      state: __game.state,
      shown: !document.getElementById('levels').classList.contains('hidden'),
      items: Array.from(document.querySelectorAll('#levelList .lvlBtn')).map(b => ({
        name: b.querySelector('span')?.textContent?.trim() || '',
        sub: b.querySelector('small')?.textContent?.trim() || '',
      })),
    }));
    check(menuOpen.shown && menuOpen.state === 'paused', `#tMenu opened pause/level menu (state=${menuOpen.state})`);
    check(
      menuOpen.items.length === 8
        && menuOpen.items[0].name === '1. First Light'
        && /Tutorial/i.test(menuOpen.items[0].sub)
        && menuOpen.items[1].name === '2. The Elder Canopy'
        && !menuOpen.items.some(it => /Vale|Prologue/i.test(it.name)),
      `Level menu lists 8 v7 levels without Vale (${menuOpen.items.map(i => i.name).join(', ')})`
    );
    await verifyModalPanel(page, 'Pixel7-portrait', 'levels', ['#levelsClose', '#levelList .lvlBtn'], { checkPortraitClose: true });

    await tapEl(page, cdp, '#levelsClose');
    await sleep(150);
    const menuClosed = await page.evaluate(() => ({
      state: __game.state,
      hidden: document.getElementById('levels').classList.contains('hidden'),
    }));
    check(menuClosed.hidden && menuClosed.state === 'play', `#levelsClose closed pause/level menu (state=${menuClosed.state})`);
    await verifyTouchRestored(page, 'Pixel7-portrait after #levels');

    // Also verify #lvlDone and #dead modal rules on Pixel 7 portrait
    await page.evaluate(() => {
      if (__game.level === 0) __game.enter(1);
      __game.levelDone();
    });
    await nextFrames(page, 2);
    await verifyModalPanel(page, 'Pixel7-portrait', 'lvlDone', ['#nextBtn', '#lvlDoneLevels']);
    await page.evaluate(() => { __game.enter(1); });
    await nextFrames(page, 2);
    await verifyTouchRestored(page, 'Pixel7-portrait after #lvlDone');

    await page.evaluate(() => {
      __game.enter(0);
      __game.die('shade');
      __game.sim(1.9);
    });
    await nextFrames(page, 2);
    await verifyModalPanel(page, 'Pixel7-portrait', 'dead', ['#respawnBtn']);
    await tapEl(page, cdp, '#respawnBtn');
    await sleep(150);
    await verifyTouchRestored(page, 'Pixel7-portrait after #dead');
    await page.evaluate(() => { __game.enter(1); });
    await nextFrames(page, 2);

    // Quality cycle via #tQual: mobile -> low -> high -> mobile
    const qSeq = [await page.evaluate(() => __game.quality)];
    for (let i = 0; i < 3; i++) {
      await tapEl(page, cdp, '#tQual');
      await sleep(120);
      qSeq.push(await page.evaluate(() => __game.quality));
    }
    check(qSeq.join('>') === 'mobile>low>high>mobile', `#tQual cycled quality presets (${qSeq.join(' -> ')})`);

    // 9. Measure FPS under mobile preset (rAF count + __game.fps over ~2s)
    const fpsInfo = await page.evaluate(async () => {
      let frames = 0;
      const t0 = performance.now();
      await new Promise(resolve => {
        function step() {
          frames++;
          if (performance.now() - t0 >= 2000) resolve();
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
      const dt = (performance.now() - t0) / 1000;
      return { gameFps: +__game.fps.toFixed(1), rafFps: +(frames / dt).toFixed(1), frames };
    });
    console.log(`FPS mobile preset (swiftshader): ${fpsInfo.rafFps} (rAF=${fpsInfo.frames} frames/2s, __game.fps=${fpsInfo.gameFps})`);
    check(fpsInfo.frames > 0, `Rendering loop active under mobile preset (${fpsInfo.rafFps} fps)`);

    // 10. Finish Level 1 (v7 First Light) via the touch input layer
    const solveRes = await page.evaluate(() => {
      // Follows the solver's margin-25 plan using ONLY the touch layer (stick, Jump, Use, Rest), mirroring the
      // real-physics replay in levels-v7.mjs: 'jump' steps tap Jump, 'act' steps tap Use, 'wait' steps rest.
      const G = __game, T = __touch;
      const flIdx = G.LEVELS.findIndex(l => l.id === 'v7-first-light');
      const plan = G.solve(flIdx, { margin: 25 });
      if (!plan || !plan.ok) return { ok: false, reason: 'solver failed' };
      G.enter(flIdx);
      T.clear();
      const P = G.P, dt = 1 / 30;
      const tStart = G.world.startF * G.world.day;
      let simElapsed = 0, err = null, cur = 'start';
      const tick = () => { G.sim(dt); simElapsed += dt; };
      const stick = (dx, dz) => {
        const d = Math.hypot(dx, dz) || 1, yaw = G.cam.yaw;
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        T.move.x = (dx * rx + dz * rz) / d;
        T.move.y = -(dx * fx + dz * fz) / d;
      };
      try {
        for (const s of plan.steps.slice(1)) {
          if (G.state !== 'play') break;
          cur = `${s.type}>${s.node}`;
          T.move.x = 0; T.move.y = 0;
          if (s.type === 'act') {
            T.interactQueued = true;
            for (let k = 0; k < 18 && G.state === 'play'; k++) tick();
            continue;
          }
          if (s.type === 'wait') {
            let n = 0;
            while (tStart + simElapsed < s.t - 0.05 && n++ < 30000 && G.state === 'play') tick();
            continue;
          }
          const [tx, ty, tz] = s.p;
          let n = 0, best = 1e9, stuck = 0, jumped = false;
          while (G.state === 'play') {
            const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.75 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
            // l1-shade-fingers: the Stile cutscene holds Foto; a touch player taps Jump to skip it
            if (G.world.cine && G.world.cine.active) { T.move.x = 0; T.move.y = 0; T.jumpQueued = true; tick(); continue; }
            stick(dx, dz);
            if (s.type === 'jump' && P.ground && (!jumped || stuck > 8)) { T.jumpQueued = true; jumped = true; }
            tick();
            if (d < best - 0.04) { best = d; stuck = 0; }
            else if (++stuck > 15 && d < 1.8 && s.type !== 'climb') break;
            else if (stuck > 180 && s.type !== 'climb') throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)})`);
            if (++n > 1500) throw new Error(`timeout going to ${s.node}`);
          }
        }
        T.move.x = 0; T.move.y = 0;
        for (let k = 0; k < 45 && G.state === 'play'; k++) tick();
      } catch (e) { err = e.message; }
      T.move.x = 0; T.move.y = 0;
      return { ok: true, state: G.state, levelDoneShown: G.levelDoneShown, meter: Math.round(G.meter), deaths: G.deaths, at: cur, err };
    });
    check(solveRes.state === 'levelwon' || solveRes.levelDoneShown, `Completed First Light via touch input layer (${JSON.stringify(solveRes)})`);

    // 11. Legacy Elder Canopy B10 moss floor check on mobile preset (via ?legacy)
    await page.goto(`${baseUrl}?legacy`, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(page);
    const canopyInfo = await page.evaluate(() => {
      const idx = __game.LEVELS.findIndex(l => l.id === 'elder-canopy');
      __game.enter(idx);
      __game.setQuality('mobile');
      __game.setTime(0.32); // morning sunlight across the mossy forest floor
      // Stand near Elder Canopy forest floor clearing looking down at the moss floor
      const OX = 1000;
      __game.teleport(OX + 12, 0.2, 16);
      __game.P.vel.set(0, 0, 0);
      __game.yaw = 0.6;
      __game.pitch = 0.65;
      __game.dist = 8;
      __game.sim(0.4);
      // Inspect moss material normalScale
      const scales = [];
      __game.world.group.traverse(o => {
        if (o.isMesh && o.material && (o.material.map === __game.K.tex.moss || o.material.normalMap === __game.K.tex.mossN)) {
          scales.push(o.material.normalScale ? [o.material.normalScale.x, o.material.normalScale.y] : null);
        }
      });
      return { quality: __game.quality, scales };
    });
    await nextFrames(page, 2);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-elder-canopy-floor.png') });
    console.log('Saved screenshot: mobile-elder-canopy-floor.png');
    check(
      canopyInfo.scales.length > 0 && canopyInfo.scales.every(s => s && s[0] <= 0.45 && s[1] <= 0.45),
      `Elder Canopy moss floor normalScale safely damped on mobile preset (${JSON.stringify(canopyInfo.scales)})`
    );

    allPageErrors.push(...p1.pageErrors);
    allConsoleErrors.push(...p1.consoleErrors);
    await p1.context.close();

    // =========================================================================
    // 2) Pixel 7-ish Landscape (915 x 412, dsf 2.625)
    // =========================================================================
    console.log('\n--- Landscape: Pixel 7 (915x412, dsf 2.625) ---');
    const p2 = await createMobilePage(
      browser, 915, 412, 2.625,
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    );
    await p2.page.goto(baseUrl, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(p2.page);
    await tapEl(p2.page, p2.cdp, '#playBtn');
    await p2.page.waitForFunction(() => __game.state === 'play', { timeout: 15000 });
    await sleep(200);
    await runModalSuiteForViewport(p2.page, p2.cdp, 'Pixel7-landscape', false);
    await p2.page.evaluate(() => { __game.enter(1); });
    await sleep(250);
    await p2.page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-landscape-hud.png') });
    console.log('Saved screenshot: mobile-landscape-hud.png');

    // Verify no overlap between stick, buttons, sundial, meter, music/ver, and #lvlToast in landscape
    const landLayout = await p2.page.evaluate(() => {
      const toastEl = document.getElementById('lvlToast');
      const prevToastHidden = toastEl.classList.contains('hidden');
      const prevToastText = toastEl.textContent;
      toastEl.textContent = '1. First Light';
      toastEl.classList.remove('hidden');
      const rect = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const overlap = (a, b) => !(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5);
      const m = rect('meterWrap'), s = rect('sunDial'), mn = rect('tMenu'), q = rect('tQual'), rs = rect('tRestart'), st = rect('stick'), j = rect('tJump'), sp = rect('tSprint'), re = rect('tRest'), u = rect('tUse');
      const mu = rect('music'), ve = rect('ver'), qu = rect('qual'), tr = rect('lvlToast');
      toastEl.textContent = prevToastText;
      if (prevToastHidden) toastEl.classList.add('hidden');
      return {
        menuOverDial: overlap(mn, s),
        qualOverDial: overlap(q, s),
        restartOverQual: overlap(rs, q),
        restartOverMeter: overlap(rs, m),
        menuOverMeter: overlap(mn, m),
        stickOverRest: overlap(st, re),
        jumpOverRest: overlap(j, re),
        jumpOverUse: overlap(j, u),
        sprintOverJump: overlap(sp, j),
        sprintOverUse: overlap(sp, u),
        musicOverVer: overlap(mu, ve),
        verOverQual: overlap(ve, qu),
        toastOverRestart: overlap(tr, rs),
        toastOverQual: overlap(tr, q),
        toastOverMenu: overlap(tr, mn),
        toastOverDial: overlap(tr, s),
        toastOverMeter: overlap(tr, m),
      };
    });
    check(Object.values(landLayout).every(v => !v), `Pixel 7 Landscape HUD/controls/#music-#ver/#lvlToast have zero overlap (${JSON.stringify(landLayout)})`);

    allPageErrors.push(...p2.pageErrors);
    allConsoleErrors.push(...p2.consoleErrors);
    await p2.context.close();

    // =========================================================================
    // 3) iPhone 14-size Portrait (390 x 844, dsf 3)
    // =========================================================================
    console.log('\n--- Portrait: iPhone 14 (390x844, dsf 3) ---');
    const p3 = await createMobilePage(
      browser, 390, 844, 3,
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    );
    await p3.page.goto(baseUrl, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(p3.page);
    await tapEl(p3.page, p3.cdp, '#playBtn');
    await p3.page.waitForFunction(() => __game.state === 'play', { timeout: 15000 });
    await sleep(200);
    await runModalSuiteForViewport(p3.page, p3.cdp, 'iPhone14-portrait', true);
    await p3.page.evaluate(() => { __game.enter(1); });
    await sleep(250);
    await p3.page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-iphone-hud.png') });
    console.log('Saved screenshot: mobile-iphone-hud.png');

    const iphLayout = await p3.page.evaluate(() => {
      const hintEl = document.getElementById('hint');
      const promptEl = document.getElementById('prompt');
      const toastEl = document.getElementById('lvlToast');
      const prevHint = hintEl.textContent;
      const prevPrompt = promptEl.textContent;
      const prevToastHidden = toastEl.classList.contains('hidden');
      const prevToastText = toastEl.textContent;
      hintEl.textContent = 'Dawn Shrine: Foto will rekindle here. Tap Rest to wait for the sun to move across the corridor.';
      promptEl.textContent = 'Tap Rest: wait here (hold Rest to skip)';
      toastEl.textContent = '1. First Light';
      toastEl.classList.remove('hidden');
      const rect = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const overlap = (a, b) => !(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5);
      const m = rect('meterWrap'), su = rect('status'), s = rect('sunDial'), mn = rect('tMenu'), q = rect('tQual'), rs = rect('tRestart'), st = rect('stick'), j = rect('tJump'), sp = rect('tSprint'), re = rect('tRest'), u = rect('tUse'), hi = rect('hint'), pr = rect('prompt');
      const mu = rect('music'), ve = rect('ver'), qu = rect('qual'), tr = rect('lvlToast');
      hintEl.textContent = prevHint;
      promptEl.textContent = prevPrompt;
      toastEl.textContent = prevToastText;
      if (prevToastHidden) toastEl.classList.add('hidden');
      return {
        meterOverDial: overlap(m, s),
        menuOverDial: overlap(mn, s),
        menuOverMeter: overlap(mn, m),
        qualOverMenu: overlap(q, mn),
        restartOverQual: overlap(rs, q),
        restartOverDial: overlap(rs, s),
        stickOverRest: overlap(st, re),
        jumpOverRest: overlap(j, re),
        jumpOverUse: overlap(j, u),
        sprintOverJump: overlap(sp, j),
        sprintOverUse: overlap(sp, u),
        hintOverPrompt: overlap(hi, pr),
        hintOverSprint: overlap(hi, sp),
        hintOverStick: overlap(hi, st),
        musicOverVer: overlap(mu, ve),
        verOverQual: overlap(ve, qu),
        toastOverMeter: overlap(tr, m),
        toastOverStatus: overlap(tr, su),
        toastOverDial: overlap(tr, s),
        toastOverMusic: overlap(tr, mu),
        toastOverVer: overlap(tr, ve),
        toastOverQual: overlap(tr, qu),
        toastOverRestart: overlap(tr, rs),
        toastOverGfx: overlap(tr, q),
        toastOverMenu: overlap(tr, mn),
      };
    });
    check(Object.values(iphLayout).every(v => !v), `iPhone 14 Portrait HUD/controls/#music-#ver/#lvlToast have zero overlap (${JSON.stringify(iphLayout)})`);

    allPageErrors.push(...p3.pageErrors);
    allConsoleErrors.push(...p3.consoleErrors);
    await p3.context.close();

    // =========================================================================
    // 4) iPhone 14-size Landscape (844 x 390, dsf 3) — modal & touch overlap sweep
    // =========================================================================
    console.log('\n--- Landscape: iPhone 14 (844x390, dsf 3) ---');
    const p4 = await createMobilePage(
      browser, 844, 390, 3,
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    );
    await p4.page.goto(baseUrl, { waitUntil: 'load', timeout: 90000 });
    await waitForReady(p4.page);
    await tapEl(p4.page, p4.cdp, '#playBtn');
    await p4.page.waitForFunction(() => __game.state === 'play', { timeout: 15000 });
    await sleep(200);
    await runModalSuiteForViewport(p4.page, p4.cdp, 'iPhone14-landscape', false);
    await p4.page.evaluate(() => { __game.enter(1); });
    await sleep(200);
    const iphLandLayout = await p4.page.evaluate(() => {
      const toastEl = document.getElementById('lvlToast');
      const prevToastHidden = toastEl.classList.contains('hidden');
      const prevToastText = toastEl.textContent;
      toastEl.textContent = '1. First Light';
      toastEl.classList.remove('hidden');
      const rect = id => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const overlap = (a, b) => !(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5);
      const m = rect('meterWrap'), s = rect('sunDial'), mn = rect('tMenu'), q = rect('tQual'), rs = rect('tRestart');
      const mu = rect('music'), ve = rect('ver'), qu = rect('qual'), tr = rect('lvlToast');
      toastEl.textContent = prevToastText;
      if (prevToastHidden) toastEl.classList.add('hidden');
      return {
        musicOverVer: overlap(mu, ve),
        verOverQual: overlap(ve, qu),
        toastOverRestart: overlap(tr, rs),
        toastOverQual: overlap(tr, q),
        toastOverMenu: overlap(tr, mn),
        toastOverDial: overlap(tr, s),
        toastOverMeter: overlap(tr, m),
      };
    });
    check(Object.values(iphLandLayout).every(v => !v), `iPhone 14 Landscape #music-#ver/#lvlToast have zero overlap (${JSON.stringify(iphLandLayout)})`);
    allPageErrors.push(...p4.pageErrors);
    allConsoleErrors.push(...p4.consoleErrors);
    await p4.context.close();

    // =========================================================================
    // Error summary
    // =========================================================================
    check(allPageErrors.length === 0, `Zero pageerrors across all viewports (${allPageErrors.length})`);
    check(allConsoleErrors.length === 0, `Zero console errors across all viewports (${allConsoleErrors.length})`);
    if (allPageErrors.length) console.error('Page errors:', allPageErrors);
    if (allConsoleErrors.length) console.error('Console errors:', allConsoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount > 0) {
    console.error(`\nRESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('\nRESULT: PASS (all mobile checks succeeded)');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
