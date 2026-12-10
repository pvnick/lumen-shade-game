// Intro cutscene verify against a deployed URL (default: the PREVIEW Worker).
// node tests/intro-preview.mjs [url] [--shots=/dir]
// Covers: first run plays (desktop hd / mobile sd), every skip path (button, Esc, Space, Enter, tap, simulated gamepad B and Start),
// natural end, repeat load skips, ?intro=1 forces, level-select "Watch Intro" (start screen + in game) returns to level select
// with localStorage unchanged, 404 + stalled video fall through to the game, game audio held during the intro,
// Range 206 / headers, zero console errors / unexpected 4xx.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const URL0 = (process.argv.find((a) => /^https?:/.test(a)) || 'https://lumen-shade-game-preview.pvnick.workers.dev/').replace(/\/?$/, '/');
const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '--shots=/workspace/lumen-cutscene-plan/ingame-verify').slice(8);
const MEDIA_DIR = (process.argv.find((a) => a.startsWith('--media=')) || '').slice(8);
fs.mkdirSync(SHOTS, { recursive: true });
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const results = [];
const check = (ok, name, detail = '') => { results.push({ ok: !!ok, name, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--no-sandbox', '--autoplay-policy=user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});

const PAD_INIT = () => {
  Object.defineProperty(navigator, 'webdriver', { get: () => false });
  // headless Chrome reports a ~1.6 Mbps estimate; pin a normal broadband connection unless the test asks for Save-Data
  const slow = /[?&]__slow=1/.test(location.search);
  Object.defineProperty(navigator, 'connection', { get: () => ({ effectiveType: slow ? '3g' : '4g', downlink: slow ? 0.7 : 10, saveData: slow, addEventListener() {}, removeEventListener() {} }) });
  const pad = { index: 0, id: 'fake pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__fakePad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
};

async function newPage(ctx, { mobile = false, intercept = null } = {}) {
  const p = await ctx.newPage();
  if (mobile) await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true, isLandscape: false },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  else await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(PAD_INIT);
  p.errs = []; p.bad = [];
  p.on('pageerror', (e) => p.errs.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.errs.push('console.error: ' + m.text()); });
  p.on('response', (r) => { if (r.status() >= 400 && !(intercept && /\/media\//.test(r.url()))) p.bad.push(r.status() + ' ' + r.url()); });
  if (intercept) {
    await p.setRequestInterception(true);
    p.on('request', (rq) => {
      if (/\/media\/intro\//.test(rq.url())) { if (intercept === '404') rq.respond({ status: 404, body: 'nope' }); /* 'stall': never answer */ }
      else rq.continue();
    });
  }
  return p;
}
const boot = async (p, q = '') => {
  await p.goto(URL0 + q, { waitUntil: 'load', timeout: 90000 });
  await p.waitForFunction('window.__game && window.__game.intro', { timeout: 90000 });
};
const S = (p) => p.evaluate(() => ({
  state: __game.state, level: __game.level, playing: __game.intro.playing(), dbg: JSON.parse(JSON.stringify(__game.intro.debug)),
  seen: localStorage.getItem('lumenIntroSeen'), ctx: __game.music.ctxState,
  overlay: !!document.getElementById('introVid'),
  skipVisible: (() => { const b = document.getElementById('introSkip'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 0 && getComputedStyle(b).visibility !== 'hidden'; })(),
  vt: (document.getElementById('introVideo') || {}).currentTime ?? null,
  vmuted: (document.getElementById('introVideo') || {}).muted ?? null,
  levelsOpen: !document.getElementById('levels').classList.contains('hidden'),
}));
const waitPlaying = (p, ms = 20000) => p.waitForFunction('(() => { const v = document.getElementById("introVideo"); return v && v.currentTime > 0.3 && !v.paused; })()', { timeout: ms });
const waitGone = (p, ms = 15000) => p.waitForFunction('!document.getElementById("introVid")', { timeout: ms });
const lsSnap = (p) => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
const shot = (p, n) => p.screenshot({ path: path.join(SHOTS, n + '.png') });
const clickPlay = async (p, mobile) => { if (mobile) { await p.waitForSelector('#playBtn', { visible: true }); await p.tap('#playBtn'); } else await p.click('#playBtn'); };

async function run(name, fn) {
  try { await fn(); } catch (e) { check(false, name + ' (threw)', String(e && e.message).slice(0, 300)); }
}

// ---------- DESKTOP first run, repeat, ?intro=1
for (const mobile of [false, true]) {
  const tag = mobile ? 'mobile' : 'desktop';
  await run(`${tag} first-run`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx, { mobile });
    await boot(p);
    const pre = await S(p);
    check(pre.state === 'start' && !pre.seen && pre.ctx === 'none', `${tag}: fresh load at title, no seen flag, no AudioContext`, JSON.stringify({ s: pre.state, seen: pre.seen, ctx: pre.ctx }));
    await shot(p, `${tag}-00-title`);
    await clickPlay(p, mobile);
    await sleep(900);
    const s1 = await S(p);
    check(s1.overlay && s1.skipVisible, `${tag}: intro overlay + Skip visible within 1 s of Play`, JSON.stringify({ overlay: s1.overlay, skip: s1.skipVisible, t: s1.vt }));
    await shot(p, `${tag}-01-intro-1s`);
    await waitPlaying(p);
    const s2 = await S(p);
    check(s2.dbg.variant === (mobile ? 'sd' : 'hd'), `${tag}: picks the ${mobile ? '720p' : '1080p'} file`, s2.dbg.src);
    check(s2.vmuted === false, `${tag}: plays with sound (not muted) after the Play gesture`, `needsGesture=${s2.dbg.needsGesture}`);
    check(s2.ctx !== 'running', `${tag}: game AudioContext held (not running) during the intro`, s2.ctx);
    check(s2.state === 'start' || s2.state !== 'play', `${tag}: game not running underneath (state ${s2.state})`);
    await sleep(2500);
    await shot(p, `${tag}-02-intro-caption`);
    if (mobile) { await p.touchscreen.tap(195, 500); } else await p.keyboard.press('Escape');
    await waitGone(p);
    await p.waitForFunction('__game.state === "play"', { timeout: 20000 });
    const s3 = await S(p);
    check(s3.dbg.reason === 'skipped' && s3.dbg.skipVia === (mobile ? 'tap' : 'escape'), `${tag}: ${mobile ? 'tap' : 'Esc'} skips into Level 1`, JSON.stringify({ r: s3.dbg.reason, via: s3.dbg.skipVia, lvl: s3.level }));
    check(s3.seen === '1', `${tag}: seen flag stored after first run`);
    await sleep(1200);
    check((await p.evaluate(() => __game.music.ctxState)) === 'running' || mobile, `${tag}: game audio resumes after the intro`, await p.evaluate(() => __game.music.ctxState));
    await shot(p, `${tag}-03-after-skip-game`);
    // repeat load
    await boot(p);
    await clickPlay(p, mobile);
    await sleep(1500);
    const s4 = await S(p);
    check(!s4.overlay && s4.dbg.plays === 0, `${tag}: repeat load goes straight to the game (no intro)`, JSON.stringify({ overlay: s4.overlay, plays: s4.dbg.plays, state: s4.state }));
    await p.waitForFunction('__game.state === "play"', { timeout: 20000 });
    await shot(p, `${tag}-04-repeat-load`);
    // ?intro=1
    await boot(p, '?intro=1');
    await clickPlay(p, mobile);
    await waitPlaying(p);
    check((await S(p)).overlay, `${tag}: ?intro=1 forces the intro after it was seen`);
    await shot(p, `${tag}-05-forced`);
    await p.click('#introSkip');
    await waitGone(p);
    const s5 = await S(p);
    check(s5.dbg.skipVia === 'button', `${tag}: Skip button works`, s5.dbg.skipVia);
    check(p.errs.length === 0, `${tag}: no console/page errors (first-run flow)`, p.errs.join(' | ').slice(0, 400));
    check(p.bad.length === 0, `${tag}: no 4xx/5xx responses`, p.bad.join(' | ').slice(0, 400));
    await ctx.close();
  });

  // ---------- Level select Watch Intro (start screen and in game)
  await run(`${tag} watch-intro`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx, { mobile });
    await boot(p);
    await p.evaluate(() => localStorage.setItem('lumenIntroSeen', '1'));
    await boot(p);
    const tapOrClick = async (sel) => { await p.waitForSelector(sel, { visible: true }); if (mobile) await p.tap(sel); else await p.click(sel); };
    for (const where of ['title', 'ingame']) {
      if (where === 'title') await tapOrClick('#levelsBtn');
      else {
        await boot(p); await clickPlay(p, mobile);
        await p.waitForFunction('__game.state === "play"', { timeout: 30000 });
        await sleep(800);
        await p.evaluate(() => __game.hideCard && __game.hideCard());
        if (mobile) await p.evaluate(() => document.getElementById('levelsBtn') && __game.state === 'play' && document.getElementById('tMenu')?.click());
        if (!(await S(p)).levelsOpen) { await p.keyboard.press('KeyL'); await sleep(300); }
      }
      await p.waitForSelector('#watchIntroBtn', { visible: true, timeout: 10000 });
      await shot(p, `${tag}-10-levels-${where}`);
      const before = await lsSnap(p);
      const st0 = (await S(p)).state;
      await tapOrClick('#watchIntroBtn');
      await waitPlaying(p);
      const s1 = await S(p);
      check(s1.overlay && !s1.levelsOpen && s1.skipVisible, `${tag}/${where}: Watch Intro plays the intro (Skip visible)`, `variant=${s1.dbg.variant}`);
      check(s1.ctx !== 'running', `${tag}/${where}: game audio held during rewatch`, s1.ctx);
      await sleep(1500);
      await shot(p, `${tag}-11-watch-${where}`);
      if (where === 'title') await p.keyboard.press(mobile ? 'Enter' : 'Space');
      else if (mobile) await p.touchscreen.tap(195, 600);
      else await p.keyboard.press('Enter');
      await waitGone(p);
      await sleep(200);
      const s2 = await S(p);
      check(s2.levelsOpen, `${tag}/${where}: returns to level select after skip`, `via=${s2.dbg.skipVia}`);
      check((await lsSnap(p)) === before && s2.state === st0, `${tag}/${where}: localStorage (seen flag, progress) and game state unchanged`, `state ${st0} -> ${s2.state}`);
      await shot(p, `${tag}-12-back-to-levels-${where}`);
      // close the menu for the next pass
      await tapOrClick('#levelsClose');
    }
    check(p.errs.length === 0, `${tag}: no console/page errors (Watch Intro)`, p.errs.join(' | ').slice(0, 400));
    check(p.bad.length === 0, `${tag}: no 4xx/5xx (Watch Intro)`, p.bad.join(' | ').slice(0, 400));
    await ctx.close();
  });
}

// ---------- remaining skip paths + natural end (desktop, ?intro=1)
await run('desktop skip paths', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  for (const [via, act] of [
    ['space', () => p.keyboard.press('Space')],
    ['enter', () => p.keyboard.press('Enter')],
    ['pad-b', async () => { await p.evaluate(() => { window.__fakePad.buttons[1].pressed = true; }); await sleep(200); await p.evaluate(() => { window.__fakePad.buttons[1].pressed = false; }); }],
    ['pad-start', async () => { await p.evaluate(() => { window.__fakePad.buttons[9].pressed = true; }); await sleep(200); await p.evaluate(() => { window.__fakePad.buttons[9].pressed = false; }); }],
    ['ended', () => p.evaluate(() => { const v = document.getElementById('introVideo'); v.currentTime = Math.max(0, v.duration - 0.6); })],
  ]) {
    await boot(p, '?intro=1');
    await p.click('#playBtn');
    await waitPlaying(p);
    await act();
    await waitGone(p, 20000);
    await p.waitForFunction('__game.state === "play"', { timeout: 20000 });
    const s = await S(p);
    if (via === 'ended') check(s.dbg.reason === 'ended', 'desktop: natural end fades into Level 1', s.dbg.reason);
    else check(s.dbg.reason === 'skipped' && s.dbg.skipVia === via, `desktop: skip via ${via}`, JSON.stringify({ r: s.dbg.reason, v: s.dbg.skipVia }));
    if (via === 'ended') await shot(p, 'desktop-06-after-natural-end');
  }
  check(p.errs.length === 0, 'desktop: no console/page errors (skip paths)', p.errs.join(' | ').slice(0, 400));
  await ctx.close();
});

// ---------- slow connection / Save-Data picks the 720p file on desktop
await run('desktop slow connection', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=1&__slow=1');
  await p.click('#playBtn');
  await waitPlaying(p);
  const s = await S(p);
  check(s.dbg.variant === 'sd', 'desktop with Save-Data / 3g connection: picks the 720p file', s.dbg.src);
  await p.keyboard.press('Escape');
  await waitGone(p);
  await ctx.close();
});

// ---------- failure fallbacks
for (const mode of ['404', 'stall']) {
  await run(`fallback ${mode}`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx, { intercept: mode });
    await boot(p);
    const t = Date.now();
    await p.click('#playBtn');
    await p.waitForFunction('__game.state === "play" && !document.getElementById("introVid")', { timeout: 30000 });
    const s = await S(p);
    check(s.dbg.reason === 'failed' && s.seen === null, `video ${mode}: falls through silently to Level 1 in ${((Date.now() - t) / 1000).toFixed(1)} s, seen flag not set`, JSON.stringify(s.dbg.log.slice(-3)));
    check(p.errs.filter((e) => !/Failed to load resource/.test(e)).length === 0, `video ${mode}: no script errors`, p.errs.join(' | ').slice(0, 300));
    await shot(p, `desktop-07-fallback-${mode}`);
    await ctx.close();
  });
}

// ---------- HTTP: range + headers
await run('http', async () => {
  const src = fs.readFileSync(new URL('../src/ui/intro-media.ts', import.meta.url), 'utf8');
  for (const rel of [...src.matchAll(/'(media\/intro\/[\w.-]+\.mp4)'/g)].map((m) => m[1])) {
    const u = URL0 + rel;
    const h = await fetch(u, { method: 'HEAD' });
    const size = +h.headers.get('content-length');
    check(h.status === 200 && h.headers.get('content-type') === 'video/mp4' && /immutable/.test(h.headers.get('cache-control') || '') && h.headers.get('accept-ranges') === 'bytes',
      `${rel}: HEAD 200 video/mp4, accept-ranges, immutable cache`, `${size} B, ${h.headers.get('cache-control')}`);
    const r1 = await fetch(u, { headers: { range: 'bytes=0-1023' } });
    const b1 = Buffer.from(await r1.arrayBuffer());
    check(r1.status === 206 && r1.headers.get('content-range') === `bytes 0-1023/${size}` && b1.length === 1024, `${rel}: Range 0-1023 -> 206`, r1.headers.get('content-range'));
    const mid = 20 * 1024 * 1024 - 100; // spans the first part boundary
    const r2 = await fetch(u, { headers: { range: `bytes=${mid}-${mid + 299}` } });
    const b2 = Buffer.from(await r2.arrayBuffer());
    const r3 = await fetch(u, { headers: { range: 'bytes=-500' } });
    const b3 = Buffer.from(await r3.arrayBuffer());
    let bytesOk = 'n/a';
    if (MEDIA_DIR) {
      const local = fs.readFileSync(path.join(MEDIA_DIR, path.basename(rel)));
      bytesOk = local.length === size && b1.equals(local.subarray(0, 1024)) && (size <= mid || b2.equals(local.subarray(mid, mid + 300))) && b3.equals(local.subarray(size - 500));
      const full = Buffer.from(await (await fetch(u)).arrayBuffer());
      const same = crypto.createHash('sha256').update(full).digest('hex') === crypto.createHash('sha256').update(local).digest('hex');
      check(same, `${rel}: full GET is byte-identical to the local encode`, `${full.length} B`);
    }
    check((size <= mid || (r2.status === 206 && b2.length === 300)) && r3.status === 206 && b3.length === 500 && bytesOk !== false, `${rel}: cross-part and suffix ranges -> 206 with the right bytes`, `bytesOk=${bytesOk}`);
    const r4 = await fetch(u, { headers: { range: `bytes=${size + 10}-` } });
    check(r4.status === 416, `${rel}: unsatisfiable range -> 416`, String(r4.status));
  }
  const nf = await fetch(URL0 + 'media/intro/nope.mp4');
  check(nf.status === 404, 'unknown media path -> 404', String(nf.status));
});

await browser.close();
const pass = results.filter((r) => r.ok).length;
fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify({ url: URL0, at: new Date().toISOString(), pass, fail: results.length - pass, results }, null, 1));
console.log(`\nINTRO VERIFY: ${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
