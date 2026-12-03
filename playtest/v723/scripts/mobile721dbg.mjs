// Mobile pass for Lumen v7.0-rc: phone viewport with touch emulation (isMobile + hasTouch),
// real CDP touch events (Input.dispatchTouchEvent), safe-area insets, ?v=82606ad&capture deterministic frames,
// menuprobe coverage checks, touchHiddenReason checks, position:fixed copy scan, HUD overlap checks,
// and touch-only solver playback for v7 levels 1..8.
import puppeteer from 'puppeteer-core';
import fs from 'fs';

const DEV = {
  'pixel7-portrait': [412, 915],
  'pixel7-landscape': [915, 412],
  'iphone14-portrait': [390, 844],
  'iphone14-landscape': [844, 390],
};

const dev = process.argv[2] || 'iphone14-portrait';
if (!DEV[dev]) {
  console.error(`Unknown device "${dev}". Expected one of: ${Object.keys(DEV).join(', ')}`);
  process.exit(1);
}
const [W, H] = DEV[dev];

const parseLV = raw => {
  const out = [];
  for (const part of String(raw || '1,2,3,4,5,6,7,8').split(',')) {
    const s = part.trim();
    if (!s) continue;
    const m = s.match(/^(\d+)(?:\.\.|-)(\d+)$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      for (let i = a; i <= b; i++) if (i >= 1) out.push(i);
    } else {
      const n = Number(s);
      if (Number.isFinite(n) && n >= 1) out.push(n);
    }
  }
  return out;
};

const LV = parseLV(process.env.LV);
const BASE = (process.env.BASE || 'http://127.0.0.1:8770/').replace(/\/?$/, '/');
const ROOT = process.env.OUT_ROOT || '/workspace/lumen-playtest/v7rc';
const SH = `${ROOT}/mobile/`;
fs.mkdirSync(SH, { recursive: true });
const outPath = `${SH}${dev}${process.env.TAG || ''}.json`;

const UA = dev.startsWith('pixel7')
  ? 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
  : 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 0,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
  ],
});

const errs = [];
const R = {
  dev,
  W,
  H,
  base: BASE,
  safeAreaEmu: null,
  touchHiddenReason: {},
  touchHiddenDetails: {},
  hudOverlaps: [],
  keyCopy: [],
  levels: {},
  errs: [],
};

const save = () => {
  R.errs = errs.slice(0, 20);
  fs.writeFileSync(outPath, JSON.stringify(R, null, 2));
};

try {
  const p = await b.newPage();
  await p.setUserAgent(UA);
  await p.setViewport({
    width: W,
    height: H,
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    isLandscape: W > H,
  });
  p.on('pageerror', e => errs.push(e.message));

  const cdp = await p.createCDPSession();
  await cdp
    .send('Emulation.setSafeAreaInsetsOverride', {
      insets: W < H
        ? { top: 47, bottom: 34, left: 0, right: 0 }
        : { top: 0, bottom: 21, left: 47, right: 47 },
    })
    .then(() => { R.safeAreaEmu = true; })
    .catch(e => { R.safeAreaEmu = 'unsupported: ' + e.message; });

  const url = BASE + '?v=82606ad&capture' + (process.env.Q ? '&q=' + process.env.Q : '');
  await p.goto(url, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 120000 });
  await p.waitForSelector('#playBtn', { visible: true, timeout: 120000 });

  const F = (n = 1, d = false) => p.evaluate((n, d) => __game.frame(n, d), n, d);
  const shot = async name => {
    const file = `${SH}${dev}_${name}.png`;
    await p.screenshot({ path: file });
    return `${dev}_${name}.png`;
  };

  const rect = sel => p.evaluate(s => {
    const e = document.querySelector(s);
    if (!e) return null;
    if (e.closest('.hidden') || e.getClientRects().length === 0) {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, vis: false };
    }
    let vis = true;
    let cur = e;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
        vis = false;
        break;
      }
      cur = cur.parentElement;
    }
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vis: vis && r.width > 0 && r.height > 0 };
  }, sel);

  const inView = r => !!(
    r &&
    r.vis &&
    r.x >= -0.5 &&
    r.y >= -0.5 &&
    r.x + r.w <= W + 0.5 &&
    r.y + r.h <= H + 0.5
  );

  const touch = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i })),
    });

  const tapAt = async (x, y) => {
    await touch('touchStart', [[x, y, 9]]);
    await F(1);
    await touch('touchEnd', []);
    await F(1);
  };

  const tap = async sel => {
    const r = await rect(sel);
    if (!inView(r)) return false;
    await tapAt(r.x + r.w / 2, r.y + r.h / 2);
    return true;
  };

  const swipeUp = async (x = W / 2, yStart = H * 0.8, steps = 8, dy = 30) => {
    await touch('touchStart', [[x, yStart, 3]]);
    for (let k = 1; k <= steps; k++) {
      await touch('touchMove', [[x, Math.max(4, yStart - k * dy), 3]]);
    }
    await touch('touchEnd', []);
    await new Promise(r => setTimeout(r, 300));
  };

  // Keyboard-word copy scan (supports position:fixed by using getClientRects + computed visibility, never offsetParent)
  const KEYRX = /(\b[Pp]ress\b|\b[Hh]old\b|\b[Tt]ap\b)?\s*\b(E|R|L|Q|F|Shift|Space|Enter|Esc|WASD|W A S D)\b(?![a-z])/;
  const seenCopy = new Set();
  const scanCopy = async where => {
    const found = await p.evaluate(() => {
      const ids = [
        'hint', 'prompt', 'evLine', 'lvlCard', 'lvlToast',
        'dead', 'lvlDone', 'start', 'levels', 'qual', 'win', 'status', 'dist',
      ];
      const isVis = e => {
        if (!e || e.closest('.hidden')) return false;
        if (e.getClientRects().length === 0) return false;
        let cur = e;
        while (cur && cur.nodeType === 1) {
          const cs = getComputedStyle(cur);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          cur = cur.parentElement;
        }
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const out = [];
      for (const id of ids) {
        const e = document.getElementById(id);
        if (!isVis(e)) continue;
        const txt = (e.innerText || '').replace(/\s+/g, ' ').trim();
        if (txt) out.push([id, txt.slice(0, 400)]);
      }
      return out;
    });
    for (const [id, x] of found) {
      const m = x.match(new RegExp(KEYRX.source, 'g'));
      if (m) {
        const hits = [...new Set(m.map(s => s.trim()))];
        const key = `${where}|${id}|${hits.join(',')}|${x.slice(0, 120)}`;
        if (!seenCopy.has(key)) {
          seenCopy.add(key);
          R.keyCopy.push({ where, id, hits, text: x.slice(0, 200) });
        }
      }
    }
  };

  // HUD & touch button overlap scanner (visible elements only, including position:fixed; skips ancestor/descendant)
  const seenOverlaps = new Set();
  const scanOverlaps = async (where, recordGlobal = true) => {
    const pairs = await p.evaluate(() => {
      const touchIds = ['stick', 'tJump', 'tSprint', 'tRest', 'tUse', 'tMenu', 'tQual', 'tRestart'];
      const hudIds = [
        'meterWrap', 'meter', 'status', 'sunDial', 'evLine', 'hint', 'prompt',
        'dist', 'qual', 'music', 'lvlCard', 'lvlToast', 'clock', 'ver', 'fps', 'muteBtn', 'vol',
      ];
      const textOnly = new Set(['hint', 'prompt', 'evLine', 'dist', 'status', 'lvlToast']);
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
      for (const a of tBoxes) {
        for (const h of hBoxes) {
          if (overlaps(a, h)) out.push(`${a.id}~${h.id}`);
        }
      }
      for (let i = 0; i < tBoxes.length; i++) {
        for (let j = i + 1; j < tBoxes.length; j++) {
          if (overlaps(tBoxes[i], tBoxes[j])) out.push(`${tBoxes[i].id}~${tBoxes[j].id}`);
        }
      }
      for (let i = 0; i < hBoxes.length; i++) {
        for (let j = i + 1; j < hBoxes.length; j++) {
          if (overlaps(hBoxes[i], hBoxes[j])) out.push(`${hBoxes[i].id}~${hBoxes[j].id}`);
        }
      }
      return out;
    });
    if (recordGlobal && pairs.length) {
      const fresh = pairs.filter(pair => {
        const k = `${where}|${pair}`;
        if (seenOverlaps.has(k)) return false;
        seenOverlaps.add(k);
        return true;
      });
      if (fresh.length) R.hudOverlaps.push({ where, pairs: fresh });
    }
    return pairs;
  };

  const getTouchState = () => p.evaluate(() => {
    const t = document.getElementById('touch');
    let touchVis = false;
    if (t && !t.closest('.hidden') && t.getClientRects().length > 0) {
      const cs = getComputedStyle(t);
      touchVis = cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0;
    }
    return {
      reason: __game.touchHiddenReason ?? null,
      touchVis,
      state: __game.state,
      cardVisible: __game.cardVisible,
      menuOpen: __game.menuOpen,
      levelDoneShown: __game.levelDoneShown,
      toastVisible: __game.toastVisible,
      cardShownFull: __game.cardShownFull,
      lastCardKind: __game.lastCardKind,
    };
  });

  // Levels menu probe (folded from menuprobe.mjs): checks Close and every .lvlBtn with elementFromPoint
  const inspectLevelsMenu = () => p.evaluate(() => {
    const describe = el => {
      if (!el) return null;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).join('.')
        : '';
      return `${tag}${id}${cls}`;
    };
    const hitPoint = (el, x, y) => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
        return { x: Math.round(x), y: Math.round(y), outOfView: true, hit: null, covered: true };
      }
      const h = document.elementFromPoint(x, y);
      return {
        x: Math.round(x),
        y: Math.round(y),
        outOfView: false,
        hit: describe(h),
        covered: !(h && el.contains(h)),
      };
    };
    const lv = document.getElementById('levels');
    const panel = document.querySelector('#levels .panel') || lv;
    const pr = panel ? panel.getBoundingClientRect() : null;
    const cl = document.getElementById('levelsClose');
    let closeInfo = null;
    if (cl) {
      const cr = cl.getBoundingClientRect();
      const cx = cr.x + cr.width / 2;
      const cy = cr.y + cr.height / 2;
      const clampedY = Math.max(0, Math.min(innerHeight - 1, cy));
      const clampedX = Math.max(0, Math.min(innerWidth - 1, cx));
      const centerHit = hitPoint(cl, cx, cy);
      const clampedHit = hitPoint(cl, clampedX, clampedY);
      closeInfo = {
        rect: { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height) },
        inView: cr.left >= -0.5 && cr.top >= -0.5 && cr.right <= innerWidth + 0.5 && cr.bottom <= innerHeight + 0.5 && cr.width > 0 && cr.height > 0,
        hit: centerHit.hit,
        covered: centerHit.covered,
        outOfView: centerHit.outOfView,
        hitClamped: clampedHit.hit,
      };
    }
    let btns = [...document.querySelectorAll('.lvlBtn')];
    const selector = btns.length ? '.lvlBtn' : '#levelList > *';
    if (!btns.length) btns = [...document.querySelectorAll('#levelList > *')];
    const lvlBtns = btns.map((el, index) => {
      const r = el.getBoundingClientRect();
      const dx = Math.min(20, Math.max(4, r.width / 4));
      const cy = r.y + r.height / 2;
      const center = hitPoint(el, r.x + r.width / 2, cy);
      const left = hitPoint(el, r.x + dx, cy);
      const right = hitPoint(el, r.right - dx, cy);
      return {
        index,
        text: (el.innerText || '').split('\n')[0].trim(),
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        inView: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.width > 0 && r.height > 0,
        hit: center.hit,
        covered: center.covered,
        anyPointCovered: center.covered || left.covered || right.covered,
        points: { center, left, right },
      };
    });
    return {
      open: __game.menuOpen,
      state: __game.state,
      touchHiddenReason: __game.touchHiddenReason ?? null,
      panel: pr ? {
        top: Math.round(pr.top),
        bottom: Math.round(pr.bottom),
        vh: innerHeight,
        scrollable: panel.scrollHeight > panel.clientHeight + 2,
      } : null,
      scroll: {
        lv: lv ? [lv.scrollHeight, lv.clientHeight, getComputedStyle(lv).overflowY] : null,
        panel: panel && panel !== lv ? [panel.scrollHeight, panel.clientHeight, getComputedStyle(panel).overflowY] : null,
      },
      selector,
      close: closeInfo,
      lvlBtns,
    };
  });

  // --- 1. Title screen checks ---
  await F(2, true);
  await shot('title');
  const title = {
    play: await rect('#playBtn'),
    levels: await rect('#levelsBtn'),
    panel: await rect('#start .panel'),
  };
  R.title = {
    playReachable: inView(title.play),
    levelsReachable: inView(title.levels),
    panel: title.panel,
  };
  R.quality = await p.evaluate(() => __game.quality);
  R.titleScroll = null;

  if (!R.title.playReachable) {
    for (let i = 0; i < 4; i++) {
      await swipeUp(W / 2, H * 0.8, 8, 30);
    }
    const pl = await rect('#playBtn');
    R.titleScroll = { after: pl, reachable: inView(pl) };
    R.title.playReachable = inView(pl);
    if (R.title.playReachable) await shot('title_after_swipe');
  }
  await scanCopy('title');

  let started = false;
  if (R.title.playReachable) {
    await tap('#playBtn');
    await new Promise(r => setTimeout(r, 300));
    await F(2);
    started = await p.evaluate(() => __game.state === 'play');
  }
  R.title.playTapStarted = started;
  if (!started) {
    await p.evaluate(() => __game.startGame(1));
  }
  await F(3, true);
  await shot('tutorial_card');

  // --- 2. Intro card & touchHiddenReason while card is open ---
  await scanCopy('tutorial_card');
  const cardBefore = await p.evaluate(() => ({
    card: __game.cardVisible,
    introHold: __game.introHold,
    f: __game.f,
    toastVisible: __game.toastVisible,
    cardShownFull: __game.cardShownFull,
    lastCardKind: __game.lastCardKind,
    touchHiddenReason: __game.touchHiddenReason ?? null,
  }));
  R.cardBefore = cardBefore;

  if (!cardBefore.card) {
    await p.evaluate(() => { if (__game.showCard) __game.showCard(); });
    await F(2, true);
    await scanCopy('card_forced');
  }
  const cardTouch = await getTouchState();
  R.touchHiddenReason.card = cardTouch.reason;
  R.touchHiddenDetails.card = cardTouch;

  const fBeforeCardWait = await p.evaluate(() => __game.f);
  await F(60);
  R.cardClockFrozen = await p.evaluate(f0 => ({
    df: +(__game.f - f0).toFixed(5),
    card: __game.cardVisible,
    meter: __game.meter,
    touchHiddenReason: __game.touchHiddenReason ?? null,
  }), fBeforeCardWait);

  R.cardDismissByTap = await (async () => {
    await tapAt(W / 2, H * 0.35);
    await F(2);
    return await p.evaluate(() => ({
      card: __game.cardVisible,
      introHold: __game.introHold,
      touchHiddenReason: __game.touchHiddenReason ?? null,
    }));
  })();
  if (R.cardDismissByTap.card) {
    await p.evaluate(() => __game.hideCard());
    await F(2);
  }

  // --- 3. Active-play controls, touchHiddenReason, overlaps, safeArea, cameraDrag, fonts ---
  const playTouch = await getTouchState();
  R.touchHiddenReason.play = playTouch.reason;
  R.touchHiddenDetails.play = playTouch;
  await scanCopy('play_start');

  const ctl = {};
  for (const s of [
    '#stick', '#tJump', '#tSprint', '#tRest', '#tUse',
    '#tMenu', '#tQual', '#tRestart', '#muteBtn', '#vol', '#qual', '#ver',
  ]) {
    ctl[s] = await rect(s);
  }
  R.controls = Object.fromEntries(
    Object.entries(ctl).map(([k, v]) => [
      k,
      v ? {
        reachable: inView(v),
        vis: v.vis,
        x: Math.round(v.x),
        y: Math.round(v.y),
        w: Math.round(v.w),
        h: Math.round(v.h),
      } : null,
    ])
  );
  R.controls.overlaps = await scanOverlaps('play_start', true);

  // Also test HUD overlaps with #hint explicitly shown if it was not already visible
  await p.evaluate(() => {
    if (__game.setHint) __game.setHint('Seek shelter before dusk', 1.5);
  });
  await F(2);
  R.controls.overlapsWithHint = await scanOverlaps('play_with_hint', true);

  R.safeArea = await p.evaluate(() => {
    const o = {};
    for (const id of [
      'hud', 'meterWrap', 'meter', 'touch', 'stick', 'tJump',
      'tSprint', 'tRest', 'tUse', 'tMenu', 'tRestart', 'sunDial', 'music',
    ]) {
      const e = document.getElementById(id);
      if (!e) continue;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      o[id] = {
        top: Math.round(r.top),
        left: Math.round(r.left),
        right: Math.round(innerWidth - r.right),
        bottom: Math.round(innerHeight - r.bottom),
        pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].join(' '),
      };
    }
    return o;
  });

  R.cameraDrag = await (async () => {
    const y0 = await p.evaluate(() => __game.cam.yaw);
    await touch('touchStart', [[W * 0.6, H * 0.4, 5]]);
    for (let i = 1; i <= 6; i++) {
      await touch('touchMove', [[W * 0.6 + i * 15, H * 0.4, 5]]);
      await F(1);
    }
    await touch('touchEnd', []);
    const y1 = await p.evaluate(() => __game.cam.yaw);
    return +(y1 - y0).toFixed(3);
  })();

  R.fonts = await p.evaluate(() => Object.fromEntries(
    ['status', 'hint', 'prompt', 'evLine', 'clock', 'dist', 'qual', 'meterLabel', 'musicLbl', 'lvlToast', 'fps'].map(id => {
      const e = document.getElementById(id);
      return [id, e ? parseFloat(getComputedStyle(e).fontSize) : null];
    })
  ));

  // --- Stick & touch driving helpers ---
  let SC = null;
  let SP = null;
  const refreshTouchCenters = async () => {
    const st = await rect('#stick');
    if (st && st.vis) SC = [st.x + st.w / 2, st.y + st.h / 2];
    const sp = await rect('#tSprint');
    if (sp && inView(sp)) SP = [sp.x + sp.w / 2, sp.y + sp.h / 2];
    else SP = null;
  };
  await refreshTouchCenters();

  let held = false;
  let sprintActive = false;
  const stickOff = async () => {
    if (held) {
      await touch('touchEnd', []);
      held = false;
      sprintActive = false;
    }
  };
  const stickOn = async (wantSprint = false) => {
    if (!SC) await refreshTouchCenters();
    if (!SC) throw new Error('#stick not visible');
    const useSprint = !!(wantSprint && SP);
    if (held && useSprint !== sprintActive) await stickOff();
    const upY = Math.max(4, SC[1] - 50);
    if (!held) {
      await touch('touchStart', useSprint ? [[SC[0], SC[1], 1], [SP[0], SP[1], 2]] : [[SC[0], SC[1], 1]]);
      held = true;
      sprintActive = useSprint;
    }
    await touch('touchMove', sprintActive ? [[SC[0], upY, 1], [SP[0], SP[1], 2]] : [[SC[0], upY, 1]]);
  };
  const btnTap = async id => {
    const r = await rect('#' + id);
    if (!r || !r.vis) return false;
    const bx = r.x + r.w / 2, by = r.y + r.h / 2;
    if (held && SC) {
      const upY = Math.max(4, SC[1] - 50);
      const basePts = sprintActive ? [[SC[0], upY, 1], [SP[0], SP[1], 2]] : [[SC[0], upY, 1]];
      await touch('touchStart', [...basePts, [bx, by, 4]]);
      await F(1);
      // v7.1 harness fix: CDP never releases a finger dropped from touchMove (button stayed .active); lift all, re-press stick
      await touch('touchEnd', []);
      await touch('touchStart', sprintActive ? [[SC[0], SC[1], 1], [SP[0], SP[1], 2]] : [[SC[0], SC[1], 1]]);
      await touch('touchMove', basePts);
    } else {
      await touch('touchStart', [[bx, by, 4]]);
      await F(1);
      await touch('touchEnd', []);
    }
    return true;
  };

  // --- 4. Button tests: tSprint, tRestart, tQual, tMenu (+ menuprobe checks) ---
  {
    const T = {};
    // Find an open direction on L1 from solver's first step so walk/sprint don't hit an immediate obstacle
    const l1Dir = await p.evaluate(() => {
      const s = __game.solve(1, { margin: 25 });
      if (s && s.ok && s.steps && s.steps.length > 1 && s.steps[1].p) {
        const P = __game.P.pos, p1 = s.steps[1].p;
        return Math.atan2(-(p1[0] - P.x), -(p1[2] - P.z));
      }
      return null;
    });

    const resetL1ForTest = async () => {
      await stickOff();
      await p.evaluate(yaw => {
        __game.startGame(1);
        __game.hideCard();
        if (yaw !== null) __game.yaw = yaw;
      }, l1Dir);
      await F(3);
      await refreshTouchCenters();
    };

    const sp = await rect('#tSprint');
    T.sprintReachable = inView(sp);
    if (T.sprintReachable && SC) {
      const runSpeed = async spr => {
        await resetL1ForTest();
        const a = await p.evaluate(() => { const P = __game.P.pos; return [P.x, P.z]; });
        const upY = Math.max(4, SC[1] - 50);
        await touch(
          'touchStart',
          spr ? [[SC[0], SC[1], 1], [sp.x + sp.w / 2, sp.y + sp.h / 2, 2]] : [[SC[0], SC[1], 1]]
        );
        for (let i = 0; i < 20; i++) {
          await touch(
            'touchMove',
            spr ? [[SC[0], upY, 1], [sp.x + sp.w / 2, sp.y + sp.h / 2, 2]] : [[SC[0], upY, 1]]
          );
          await F(1);
        }
        const sprintHeld = await p.evaluate(() => __game.held('sprint'));
        await touch('touchEnd', []);
        await F(2);
        const b2 = await p.evaluate(() => { const P = __game.P.pos; return [P.x, P.z]; });
        return { d: +Math.hypot(b2[0] - a[0], b2[1] - a[1]).toFixed(2), sprintHeld };
      };
      T.walk20 = await runSpeed(false);
      T.sprint20 = await runSpeed(true);
      T.ratio = T.walk20.d ? +(T.sprint20.d / T.walk20.d).toFixed(2) : null;
    } else {
      T.sprint = 'not reachable';
    }

    // tRestart
    await resetL1ForTest();
    const s0 = await p.evaluate(() => { const P = __game.P.pos; return [P.x, P.z, __game.f]; });
    const upY = Math.max(4, SC[1] - 50);
    await touch('touchStart', [[SC[0], SC[1], 1]]);
    for (let i = 0; i < 30; i++) {
      await touch('touchMove', [[SC[0], upY, 1]]);
      await F(1);
    }
    await touch('touchEnd', []);
    await F(2);
    const s1 = await p.evaluate(() => { const P = __game.P.pos; return [P.x, P.z]; });
    const rr = await rect('#tRestart');
    T.restartReachable = inView(rr);
    if (T.restartReachable) {
      await tapAt(rr.x + rr.w / 2, rr.y + rr.h / 2);
      await F(5);
      const s2 = await p.evaluate(() => {
        const P = __game.P.pos;
        return [P.x, P.z, __game.state, __game.f, __game.cardVisible];
      });
      T.restart = {
        start: s0,
        moved: s1,
        after: s2,
        backToStart: Math.hypot(s2[0] - s0[0], s2[1] - s0[1]) < 1,
      };
      await F(1, true);
      await shot('after_restart');
      if (s2[4]) {
        await p.evaluate(() => __game.hideCard());
        await F(2);
      }
    }

    // tQual
    const gq = await rect('#tQual');
    T.gfxReachable = inView(gq);
    if (T.gfxReachable) {
      const q0 = await p.evaluate(() => __game.quality);
      const qs = [q0];
      for (let i = 0; i < 3; i++) {
        await tapAt(gq.x + gq.w / 2, gq.y + gq.h / 2);
        await F(2);
        qs.push(await p.evaluate(() => __game.quality));
      }
      T.gfxCycle = qs;
    }

    // tMenu + full menuprobe checks (Close + every .lvlBtn elementFromPoint coverage + close by tap + reopen)
    const mm = await rect('#tMenu');
    T.menuReachable = inView(mm);
    if (T.menuReachable) {
      await tapAt(mm.x + mm.w / 2, mm.y + mm.h / 2);
      await new Promise(r => setTimeout(r, 200));
      await F(2, true);
      await shot('menu_from_tMenu');

      const menuTouch = await getTouchState();
      R.touchHiddenReason.menu = menuTouch.reason;
      R.touchHiddenDetails.menu = menuTouch;
      await scanCopy('levels_menu');

      const probe0 = await inspectLevelsMenu();
      const menuRes = {
        open: probe0.open,
        state: probe0.state,
        touchHiddenReason: probe0.touchHiddenReason,
        panel: probe0.panel,
        scroll: probe0.scroll,
        selector: probe0.selector,
        closeBeforeScroll: probe0.close,
        lvlBtnsBeforeScroll: probe0.lvlBtns,
        closeAfterScroll: null,
        lvlBtnsAfterScroll: null,
        menuClosedByTap: null,
        tMenuHitAfterClose: null,
        reopenByTap: null,
      };

      const needsScroll =
        (probe0.close && !probe0.close.inView) ||
        probe0.lvlBtns.some(btn => !btn.inView);

      if (needsScroll) {
        for (let s = 0; s < 2; s++) {
          await swipeUp(W / 2, H * 0.8, 8, 30);
          await F(1, true);
          const curClose = await rect('#levelsClose');
          if (inView(curClose)) break;
        }
        await shot('menu_scrolled');
        const probe1 = await inspectLevelsMenu();
        menuRes.closeAfterScroll = probe1.close;
        menuRes.lvlBtnsAfterScroll = probe1.lvlBtns;
      }

      const cl = await rect('#levelsClose');
      if (inView(cl)) {
        await tapAt(cl.x + cl.w / 2, cl.y + cl.h / 2);
        await new Promise(r => setTimeout(r, 300));
        await F(2, true);
        menuRes.menuClosedByTap = await p.evaluate(() => ({
          closed: !__game.menuOpen,
          open: __game.menuOpen,
          state: __game.state,
          lvHidden: !!document.getElementById('levels')?.classList.contains('hidden'),
          touchHiddenReason: __game.touchHiddenReason ?? null,
        }));
        await shot('menu_after_close');
      } else {
        menuRes.menuClosedByTap = { closed: false, reason: 'levelsClose not inView' };
      }

      // If still open, force-close so we can test tMenuHit and continue to levels
      if (await p.evaluate(() => __game.menuOpen)) {
        await p.evaluate(() => __game.levelMenu());
        await F(2);
      }

      // Verify tMenu elementFromPoint and tap reopen (from menuprobe.mjs)
      const m2 = await rect('#tMenu');
      if (m2 && inView(m2)) {
        menuRes.tMenuHitAfterClose = await p.evaluate((x, y) => {
          const h = document.elementFromPoint(x, y);
          if (!h) return null;
          const tag = h.tagName ? h.tagName.toLowerCase() : '';
          const id = h.id ? '#' + h.id : '';
          const cls = typeof h.className === 'string' && h.className.trim()
            ? '.' + h.className.trim().split(/\s+/).join('.')
            : '';
          return `${tag}${id}${cls}`;
        }, m2.x + m2.w / 2, m2.y + m2.h / 2);

        await tapAt(m2.x + m2.w / 2, m2.y + m2.h / 2);
        await new Promise(r => setTimeout(r, 200));
        await F(2);
        menuRes.reopenByTap = await p.evaluate(() => ({
          open: __game.menuOpen,
          state: __game.state,
          touchHiddenReason: __game.touchHiddenReason ?? null,
        }));
        // Close cleanly before playing levels
        if (menuRes.reopenByTap.open) {
          const cl2 = await rect('#levelsClose');
          if (inView(cl2)) {
            await tapAt(cl2.x + cl2.w / 2, cl2.y + cl2.h / 2);
            await new Promise(r => setTimeout(r, 200));
            await F(2);
          }
          if (await p.evaluate(() => __game.menuOpen)) {
            await p.evaluate(() => __game.levelMenu());
            await F(2);
          }
        }
      }

      T.menu = menuRes;
    }

    R.buttons = T;
    console.log('buttons', JSON.stringify(T));
  }
  save();

  // --- 5. Play v7 levels 1..8 by touch only ---
  const go = async (tx, tz, { maxSteps = 500, sprint = false, onSample } = {}) => {
    let best = 1e9, stuck = 0, unRestTried = false;
    for (let n = 0; n < maxSteps; n++) {
      const r = await p.evaluate((tx, tz) => {
        const G = __game, P = G.P;
        const dx = tx - P.pos.x, dz = tz - P.pos.z;
        G.yaw = Math.atan2(-dx, -dz);
        return {
          d: Math.hypot(dx, dz),
          st: G.state,
          y: P.pos.y,
          meter: G.meter,
          deaths: G.deaths,
          cause: G.deathCause,
          waiting: G.waiting,
          status: G.v7 ? G.v7.status : G.status,
        };
      }, tx, tz);
      if (onSample) onSample(r);
      if (r.st !== 'play') return r.st;
      if (r.d < 0.8) return 'ok';
      if (r.waiting && !unRestTried) {
        unRestTried = true;
        await stickOff();
        await btnTap('tRest');
        await F(2);
      }
      await stickOn(sprint);
      await F(4);
      if (r.d < best - 0.05) {
        best = r.d;
        stuck = 0;
      } else if (++stuck > 25) {
        return 'stuck';
      }
    }
    return 'timeout';
  };

  for (const l of LV) {
    const o = {
      level: l,
      name: null,
      result: null,
      deaths: 0,
      deathCauses: [],
      minMeter: null,
      steps: 0,
      shots: {},
      notes: [],
    };
    try {
      await stickOff();
      // Ensure menu is closed before starting level
      await p.evaluate(() => { if (__game.menuOpen) __game.levelMenu(); });

      // Solve level (try margin 25 first as in mobile.mjs, fallback to 10 / 0 if needed)
      const solved = await p.evaluate(l => {
        const def = __game.LEVELS[l];
        const name = def ? (def.id || def.name || `L${l}`) : `L${l}`;
        for (const margin of [25, 10, 0]) {
          const x = __game.solve(l, { margin });
          if (x && x.ok && Array.isArray(x.steps) && x.steps.length > 0) {
            return { ok: true, margin, name, steps: x.steps };
          }
        }
        return { ok: false, name, steps: null };
      }, l);
      o.name = solved.name;

      // Start the level fresh
      await p.evaluate(l => { __game.startGame(l); }, l);
      await F(2);
      await scanCopy(`L${l}_card`);

      // Dismiss card by tap if open so touch controls are visible
      if (await p.evaluate(() => __game.cardVisible)) {
        await tapAt(W / 2, H * 0.35);
        await F(2);
        if (await p.evaluate(() => __game.cardVisible)) {
          await p.evaluate(() => __game.hideCard());
          await F(2);
        }
      }
      await refreshTouchCenters();

      let plan = solved.steps;
      if (solved.ok && solved.margin !== 25) {
        o.notes.push(`solver needed margin=${solved.margin}`);
      }
      if (process.env.PLANQ && (process.env.PLANL || '').split(',').filter(Boolean).includes(String(l))) {
        const p2 = await b.newPage();
        await p2.goto(BASE + '?v=82606ad&capture&q=' + process.env.PLANQ, { waitUntil: 'load', timeout: 180000 });
        await p2.waitForFunction('window.__game && window.__game.frame', { timeout: 120000 });
        const x2 = await p2.evaluate(l => __game.solve(l, { margin: 25 }), l);
        await p2.close();
        if (x2 && x2.ok) {
          plan = x2.steps;
          o.notes.push('plan solved on ' + process.env.PLANQ);
        }
      }

      await F(1, true);
      o.shots.start = await shot(`L${l}_start`);
      await scanOverlaps(`L${l}_start`, true);

      if (!plan || plan.length < 2) {
        o.result = 'FAIL:no_plan';
        o.notes.push('solver returned ok=false');
        o.shots.end = await shot(`L${l}_end`);
        R.levels[l] = o;
        save();
        console.log('level', l, JSON.stringify(o));
        continue;
      }

      const initMeter = await p.evaluate(() => __game.meter);
      let minMeter = typeof initMeter === 'number' ? initMeter : 100;
      let lastDeaths = await p.evaluate(() => __game.deaths);
      let recordedDeathAt = -1;

      const sample = (r, label) => {
        if (typeof r.meter === 'number' && r.meter < minMeter) minMeter = r.meter;
        if (typeof r.deaths === 'number' && r.deaths > lastDeaths) {
          o.deathCauses.push({
            cause: r.cause || 'unknown',
            step: label,
            status: r.status ?? null,
          });
          lastDeaths = r.deaths;
          recordedDeathAt = lastDeaths;
        }
      };

      const recoverFromDeath = async label => {
        await stickOff();
        const dInfo = await p.evaluate(() => ({
          deaths: __game.deaths,
          cause: __game.deathCause,
          status: __game.v7 ? __game.v7.status : __game.status,
          st: __game.state,
        }));
        if (dInfo.deaths > lastDeaths || (dInfo.st === 'dead' && recordedDeathAt !== dInfo.deaths)) {
          o.deathCauses.push({
            cause: dInfo.cause || 'unknown',
            step: label,
            status: dInfo.status ?? null,
          });
          lastDeaths = Math.max(lastDeaths, dInfo.deaths);
          recordedDeathAt = lastDeaths;
        }
        await scanCopy(`L${l}_dead`);
        for (let k = 0; k < 20; k++) {
          const stNow = await p.evaluate(() => __game.state);
          if (stNow === 'play') return 'respawned';
          const rb = await rect('#respawnBtn');
          if (inView(rb)) {
            await tapAt(rb.x + rb.w / 2, rb.y + rb.h / 2);
            await F(5);
          } else {
            await F(10);
          }
        }
        return await p.evaluate(() => __game.state);
      };

      const steps = plan.slice(1);
      o.steps = steps.length;
      const midIdx = Math.floor(steps.length / 2);
      let midTaken = false;

      for (let idx = 0; idx < steps.length; idx++) {
        const s = steps[idx];
        const stt = await p.evaluate(() => ({
          st: __game.state,
          done: __game.levelDoneShown,
          meter: __game.meter,
          deaths: __game.deaths,
          cause: __game.deathCause,
          status: __game.v7 ? __game.v7.status : __game.status,
        }));
        sample(stt, `step#${idx}`);
        if (stt.st === 'levelwon' || stt.st === 'won' || stt.done) break;

        if (!midTaken && idx === midIdx) {
          await F(1, true);
          o.shots.mid = await shot(`L${l}_mid`);
          await scanCopy(`L${l}_mid`);
          await scanOverlaps(`L${l}_mid`, true);
          midTaken = true;
        }

        if (s.type === 'act') {
          await stickOff();
          await F(2);
          await scanOverlaps(`L${l}_act_${idx}`, true);
          await btnTap('tUse');
          await F(4);
          continue;
        }

        if (s.type === 'jump') {
          // v7.1: running jump (grounded L1 logs need momentum): steer to landing, tap Jump near the obstacle midpoint
          const pv = steps[idx - 1] || plan[0];
          const Lg = (pv && pv.p && s.p) ? Math.hypot(s.p[0] - pv.p[0], s.p[2] - pv.p[2]) : 2;
          let tapped = false;
          for (let k = 0; k < 40 && s.p; k++) {
            const d = await p.evaluate((tx, tz) => { const G = __game, P = G.P; const dx = tx - P.pos.x, dz = tz - P.pos.z; G.yaw = Math.atan2(-dx, -dz); return Math.hypot(dx, dz); }, s.p[0], s.p[2]);
            await stickOn(false);
            if (d < Lg / 2 + 0.9) { await btnTap('tJump'); tapped = true; break; }
            await F(1);
          }
          const jdiag = await p.evaluate(() => { const e = document.getElementById('tJump'); if (!e) return 'noEl'; const r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); const cs = getComputedStyle(e); return { r: [r.x, r.y, r.width, r.height].map(Math.round), vis: cs.visibility, disp: cs.display, op: cs.opacity, pe: cs.pointerEvents, at: at ? (at.id || at.className || at.tagName) : null, cls: e.className, touchHidden: __game.touchHiddenReason }; });
          o.notes.push('jdiag@' + (s.node || idx) + ' ' + JSON.stringify(jdiag));
          if (!tapped) o.notes.push('tapRet=' + await btnTap('tJump'));
          { const ys = []; for (let k = 0; k < 8; k++) { await F(1); ys.push(await p.evaluate(() => { const P = __game.P.pos; return [+P.y.toFixed(2), +P.z.toFixed(2)]; })); } o.notes.push('jump@' + (s.node || idx) + ' tapped=' + tapped + ' Lg=' + Lg.toFixed(1) + ' ys=' + JSON.stringify(ys)); }
          if (!s.p) continue;
        }

        if (s.type === 'wait') {
          await stickOff();
          await F(2);
          let n = 0;
          let restCooldown = 0;
          while (n++ < 4000) {
            const r = await p.evaluate(() => {
              const G = __game;
              const st7 = G.v7 ? G.v7.status : G.status;
              return {
                c: G.clockT,
                w: G.waiting,
                sunSkip: G.sunSkip,
                lamp: G.status === 'lamp' || st7 === 'lamp' || G.resting,
                st: G.state,
                meter: G.meter,
                deaths: G.deaths,
                cause: G.deathCause,
                status: st7,
              };
            });
            sample(r, `wait@${s.node ?? idx}`);
            if (r.c >= s.t + (s.node === 'p2_wait' ? +(process.env.PAD || 0) : 0) || r.st !== 'play') {
              o.notes.push(`WAITEND ${s.node} planT=${s.t} clock=${r.c.toFixed(1)} f=${(r.c/160).toFixed(3)} meter=${(r.meter||0).toFixed(0)} st=${r.st}`);
              if (r.st === 'dead') {
                o.notes.push(`died waiting at ${s.node ?? idx}: ${r.cause || 'unknown'}`);
                const rec = await recoverFromDeath(`wait@${s.node ?? idx}`);
                if (rec !== 'respawned') o.notes.push(`after wait death state=${rec}`);
              }
              break;
            }
            if (restCooldown > 0) restCooldown--;
            if (r.lamp && !r.w && !r.sunSkip && restCooldown === 0) {
              await btnTap('tRest');
              restCooldown = 3;
            }
            await F(6);
          }
          continue;
        }

        if (s.p && s.p.length >= 3) {
          const stepLabel = `go@${s.node ?? idx}`;
          const r = await go(s.p[0], s.p[2], {
            sprint: !!s.sprint,
            onSample: smp => sample(smp, stepLabel),
          });
          if (r === 'dead') {
            o.notes.push(`died going to ${s.node ?? idx}`);
            const rec = await recoverFromDeath(stepLabel);
            if (rec !== 'respawned') {
              o.notes.push(`death recovery ended in ${rec}`);
              break;
            }
          } else if (r === 'stuck' || r === 'timeout') {
            o.notes.push(`${r} going to ${s.node ?? idx}`);
          } else if (r === 'levelwon' || r === 'won') {
            break;
          }
        }
      }

      if (!midTaken) {
        await F(1, true);
        o.shots.mid = await shot(`L${l}_mid`);
        midTaken = true;
      }

      await stickOff();
      await F(30);
      const fin = await p.evaluate(() => ({
        state: __game.state,
        levelDoneShown: __game.levelDoneShown,
        deaths: __game.deaths,
        meter: __game.meter,
        touchHiddenReason: __game.touchHiddenReason ?? null,
        v7: __game.v7 ? { status: __game.v7.status, evil: __game.v7.evil } : null,
      }));
      if (typeof fin.meter === 'number' && fin.meter < minMeter) minMeter = fin.meter;

      o.result = (fin.state === 'levelwon' || fin.state === 'won' || fin.levelDoneShown)
        ? 'PASS'
        : `FAIL:${fin.state}`;
      o.deaths = Math.max(fin.deaths ?? 0, o.deathCauses.length);
      o.minMeter = +minMeter.toFixed(2);
      await F(1, true);
      o.shots.end = await shot(`L${l}_end`);

      if (o.result === 'PASS') {
        await scanCopy(`L${l}_done`);
        o.nextReachable = inView(await rect('#nextBtn'));
        o.levelsBtnReachable = inView(await rect('#lvlDoneLevels'));
        o.touchHiddenReasonDone = fin.touchHiddenReason;
        if (R.touchHiddenReason.levelDone === undefined) {
          R.touchHiddenReason.levelDone = fin.touchHiddenReason;
          R.touchHiddenDetails.levelDone = await getTouchState();
        }
      }
    } catch (err) {
      o.result = 'FAIL:error';
      o.notes.push('error: ' + (err && err.message ? err.message : String(err)));
    } finally {
      await stickOff().catch(() => {});
      R.levels[l] = o;
      save();
      console.log('level', l, JSON.stringify(o));
    }
  }

  // --- 6. Verify levelDone touchHiddenReason and Levels menu opened from #lvlDoneLevels ---
  try {
    await stickOff();
    await p.evaluate(() => {
      const G = __game;
      if (G.menuOpen) G.levelMenu();
      G.startGame(1);
      G.hideCard();
      G.frame(3, false);
      if (G.world && G.world.goal) {
        G.teleport(G.world.goal.x, G.world.goal.y || 0, G.world.goal.z);
        G.frame(5, false);
      }
      if (!G.levelDoneShown && typeof G.levelDone === 'function') {
        G.levelDone();
        G.frame(3, false);
      }
    });
    await F(2, true);
    const ldTouch = await getTouchState();
    R.touchHiddenReason.levelDone = ldTouch.reason;
    R.touchHiddenDetails.levelDone = ldTouch;
    R.levelDoneCheck = {
      ...ldTouch,
      nextReachable: inView(await rect('#nextBtn')),
      levelsBtnReachable: inView(await rect('#lvlDoneLevels')),
    };
    await scanCopy('levelDone_check');

    if (R.levelDoneCheck.levelsBtnReachable) {
      await tap('#lvlDoneLevels');
      await new Promise(r => setTimeout(r, 200));
      await F(2, true);
      await shot('levels_menu');
      R.levelsMenuFromDone = await inspectLevelsMenu();
    }
  } catch (err) {
    R.levelDoneCheck = { error: err && err.message ? err.message : String(err) };
  }

  save();
  console.log(JSON.stringify(R));
} finally {
  save();
  await b.close().catch(() => {});
}
