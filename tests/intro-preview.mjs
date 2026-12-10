// Intro cutscene verify against a deployed URL (default: the PREVIEW Worker).
// node tests/intro-preview.mjs [url] [--shots=/dir]
// Covers: first run plays (desktop hd / mobile sd), every skip path (button, Esc, Space, Enter, tap, simulated gamepad B and Start),
// natural end, repeat load skips, ?intro=1 forces, level-select "Watch Intro" (start screen + in game) returns to level select
// with localStorage unchanged, 404 + stalled video fall through to the game, game audio held during the intro,
// Range 206 / headers, zero console errors / unexpected 4xx.
// Fix cycle 1 (Sentinel QA on cc75ad7): no black gap between the intro's end and the Level 1 card (sampled pixels + DOM),
// loading ring under a throttled / stalled network with tier step-down and progress-based give-up, tier choice,
// double-skip swallowed (keys, taps, gamepad), no ERR_ABORTED after skip / end, audio downloads held while the video buffers.
// Fix cycle 2 (Sentinel QA on 6ace3f9): every input shielded through the closing fade + grace with the game kept paused until the overlay
// is gone, no ERR_ABORTED on a natural end (1080 + 720, real playback), the L1 card waits for input after the intro (touch 844x390 + desktop),
// no tier switch / rewind after the first frame on a healthy or degrading link.
// Cycle 3 (Sentinel retest of cebb919): 3 unthrottled full-length playbacks fail on any stall over 300 ms or a loading ring after the first frame.
// --local starts a small range-capable static server over game/ (+ media/intro) instead of using the deployed Worker.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { spawnSync } from 'node:child_process';

const LOCAL = process.argv.includes('--local');
let localSrv = null;
let URL0 = (process.argv.find((a) => /^https?:/.test(a)) || 'https://lumen-shade-game-preview.pvnick.workers.dev/').replace(/\/?$/, '/');
if (LOCAL) {
  const gameDir = path.resolve(new URL('../game', import.meta.url).pathname);
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  localSrv = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const full = path.resolve(gameDir, rel);
    if (!full.startsWith(gameDir)) { res.writeHead(403); res.end(); return; }
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end('nf'); return; }
      const h = { 'content-type': MIME[path.extname(full)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (m) {
        const a = m[1] === '' ? Math.max(0, st.size - +m[2]) : +m[1]; const b = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], st.size - 1) : st.size - 1;
        res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 });
        fs.createReadStream(full, { start: a, end: b }).pipe(res);
      } else { res.writeHead(200, { ...h, 'content-length': st.size }); fs.createReadStream(full).pipe(res); }
    });
  });
  await new Promise((r) => localSrv.listen(0, '127.0.0.1', r));
  URL0 = `http://127.0.0.1:${localSrv.address().port}/`;
}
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
  const dl = /[?&]__dl=([\d.]+)/.exec(location.search);
  window.__conn = { effectiveType: slow ? '3g' : '4g', downlink: slow ? 0.7 : dl ? +dl[1] : 10, saveData: slow, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(navigator, 'connection', { get: () => window.__conn });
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
  p.errs = []; p.bad = []; p.failed = []; p.audioReqs = [];
  p.on('requestfailed', (r) => p.failed.push(`${r.failure()?.errorText} ${r.url()}`));
  p.on('request', (r) => { if (/\.mp3(\?|$)/.test(r.url())) p.audioReqs.push(Date.now()); });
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
const waitPlaying = (p, ms = 45000) => p.waitForFunction('(() => { const v = document.getElementById("introVideo"); return v && v.currentTime > 0.3 && !v.paused; })()', { timeout: ms });
const waitGone = (p, ms = 15000) => p.waitForFunction('!document.getElementById("introVid")', { timeout: ms });
const lsSnap = (p) => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
const shot = (p, n) => p.screenshot({ path: path.join(SHOTS, n + '.png') });
const clickPlay = async (p, mobile) => { if (mobile) { await p.waitForSelector('#playBtn', { visible: true }); await p.tap('#playBtn'); } else await p.click('#playBtn'); };

const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
async function run(name, fn) {
  if (ONLY && !new RegExp(ONLY).test(name)) return;
  const before = new Set(browser.browserContexts());
  try { await fn(); } catch (e) { check(false, name + ' (threw)', String(e && e.message).slice(0, 300)); }
  finally {
    // a test that threw must not leave its page rendering (software GL) and starve the tests after it
    for (const c of browser.browserContexts()) if (!before.has(c)) await c.close().catch(() => {});
  }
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
    // a viewer who reads the title for a moment: the video buffers (paused) and Level 1 is built behind the title screen
    await p.waitForFunction('(() => { const q = __game.intro.preload(); return q && q.readyState >= 3 && q.bufferedSec > 3; })()', { timeout: 60000 });
    const b1 = await p.evaluate(() => __game.intro.preload());
    await sleep(1500);
    const b2 = await p.evaluate(() => __game.intro.preload());
    check(b1.tier === (mobile ? 'sd' : 'hd') && b2.bufferedSec >= b1.bufferedSec && b2.bufferedSec > 3, `${tag}: the ${b1.tier} video preloads (paused) on the title screen: ${b1.bufferedSec.toFixed(1)} s -> ${b2.bufferedSec.toFixed(1)} s buffered, readyState ${b2.readyState}`, JSON.stringify(b2));
    await p.waitForFunction('__game.intro.prep().ready', { timeout: 90000, polling: 250 });
    const pr = await p.evaluate(() => __game.intro.prep());
    check(pr.ready && pr.cardPending && (await S(p)).state === 'start', `${tag}: Level 1 is built behind the title screen (card held back, game still at the title)`, JSON.stringify(pr));
    check(!(await p.evaluate(() => { const c = document.getElementById('lvlCard'); return c && !c.classList.contains('hidden') && getComputedStyle(c).opacity > 0.05; })), `${tag}: no level card showing over the title screen`);
    await clickPlay(p, mobile);
    await sleep(900);
    const s1 = await S(p);
    check(s1.overlay && s1.skipVisible, `${tag}: intro overlay + Skip visible within 1 s of Play`, JSON.stringify({ overlay: s1.overlay, skip: s1.skipVisible, t: s1.vt }));
    await shot(p, `${tag}-01-intro-1s`);
    await waitPlaying(p);
    const s2 = await S(p);
    check(s2.dbg.variant === (mobile ? 'sd' : 'hd'), `${tag}: picks the ${mobile ? '720p' : '1080p'} file`, s2.dbg.src);
    check(s2.vmuted === false, `${tag}: plays with sound (not muted) after the Play gesture`, `needsGesture=${s2.dbg.needsGesture}`);
    check(!s2.dbg.log.some((e) => e.ev === 'start-released' || e.ev === 'muted-autoplay' || e.ev === 'needs-gesture') && s2.dbg.log.some((e) => e.ev === 'preload-adopted') && s2.dbg.tiers.length === 1, `${tag}: the prepared video starts straight from the Play gesture (no hold, no mute, no tier change)`, JSON.stringify(s2.dbg.log.map((e) => e.ev)));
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
  check(s.dbg.variant === 'ld' && /540/.test(s.dbg.src), 'desktop with Save-Data / 3g connection: picks the new 540p tier', s.dbg.src);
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
  if (LOCAL) return;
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

// =====================================================================================================
// FIX CYCLE 1 tests
// =====================================================================================================
const lumaOf = (bufs, dir) => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  bufs.forEach((b, i) => fs.writeFileSync(path.join(dir, `f${String(i).padStart(3, '0')}.jpg`), b));
  const r = spawnSync('python3', ['-c', "import sys,glob\nfrom PIL import Image, ImageStat\nfor f in sorted(glob.glob(sys.argv[1]+'/f*.jpg')):\n    im=Image.open(f).convert('L').resize((96,54)); print(round(ImageStat.Stat(im).mean[0],1))", dir], { encoding: 'utf8' });
  return r.stdout.trim().split('\n').map(Number);
};
const domNow = (p) => p.evaluate(() => ({
  ov: !!document.getElementById('introVid'),
  spin: (() => { const e = document.getElementById('introSpin'); return !!e && !e.classList.contains('hidden'); })(),
  card: !document.getElementById('lvlCard').classList.contains('hidden'),
  state: __game.state,
  menu: !document.getElementById('levels').classList.contains('hidden'),
  ptq: [[195, 500], [195, 420]].map(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.className || e.tagName) : null; }),
}));
/** sample pixels + DOM until the overlay is gone and the game runs (or maxMs); returns frames with luma */
async function sampleTransition(p, tag, maxMs = 45000) {
  const t0 = Date.now(); const fr = []; const bufs = [];
  while (Date.now() - t0 < maxMs) {
    const d = await domNow(p);
    bufs.push(await p.screenshot({ type: 'jpeg', quality: 45 }));
    fr.push({ t: Date.now() - t0, ...d });
    if (!d.ov && d.state === 'play') break;
  }
  const luma = lumaOf(bufs, path.join(SHOTS, '_frames-' + tag));
  fr.forEach((f, i) => { f.luma = luma[i]; });
  return fr;
}
const bareBlack = (fr) => fr.filter((f) => f.ov && f.luma < 12 && !f.spin);
const dbgLog = (p) => p.evaluate(() => JSON.parse(JSON.stringify(__game.intro.debug.log)));
const waitPrep = (p, ms = 150000) => p.waitForFunction('__game.intro.prep().ready === true', { timeout: ms });

// ---- tier choice (driven through the same navigator.connection the player reads)
await run('tier choice', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p);
  const pick = (conn, q = '') => p.evaluate((c, qq) => { Object.assign(window.__conn, { effectiveType: '4g', downlink: 10, saveData: false }, c); return __game.intro.pick(qq); }, conn, q);
  check((await pick({})) === 'hd', 'tier: desktop on a fast link -> 1080p');
  check((await pick({ downlink: 5 })) === 'sd', 'tier: 5 Mb/s -> 720p');
  check((await pick({ downlink: 3 })) === 'ld', 'tier: 3 Mb/s -> 540p');
  check((await pick({ effectiveType: '3g', downlink: 1.4 })) === 'ld', 'tier: 3g -> 540p');
  check((await pick({ saveData: true })) === 'ld', 'tier: Save-Data -> 540p');
  check((await pick({}, 'intro_q=540')) === 'ld' && (await pick({}, 'intro_q=1080')) === 'hd', 'tier: ?intro_q override');
  await p.setViewport({ width: 390, height: 844 });
  check((await pick({})) === 'sd', 'tier: small viewport on a fast link -> 720p');
  check((await pick({ downlink: 2 })) === 'ld', 'tier: small viewport on a slow link -> 540p');
  await ctx.close();
});

// ---- Finding 1: no black gap between the intro's end and the Level 1 card (play to the end, level built behind the video)
await run('no black gap (end)', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=1');
  await p.click('#playBtn');
  await waitPlaying(p);
  await waitPrep(p);
  const prepAt = await p.evaluate(() => ({ vt: document.getElementById('introVideo').currentTime, st: __game.state }));
  check(prepAt.st === 'start' && prepAt.vt > 0, 'finding1: Level 1 is built while the intro is still playing (game state untouched)', JSON.stringify(prepAt));
  // the audio downloads are released once the video is healthy and has played a moment (GATE_MIN_PLAY_SEC), not at the first frame
  await p.waitForFunction('__game.intro.debug.gateReleasedAt !== null', { timeout: 30000 }).catch(() => {});
  const dbg0 = await p.evaluate(() => JSON.parse(JSON.stringify(__game.intro.debug)));
  check(dbg0.gatedRequests > 0 && dbg0.gateReleasedAt !== null && !dbg0.gateHeld, 'finding2: game audio downloads were held while the video buffered, then released', JSON.stringify({ gated: dbg0.gatedRequests, rel: dbg0.gateReleasedAt }));
  await p.evaluate(() => { const v = document.getElementById('introVideo'); v.currentTime = Math.max(0, v.duration - 3); });
  const fr = await sampleTransition(p, 'end');
  const bb = bareBlack(fr);
  const lg = await dbgLog(p);
  const fin = lg.find((e) => e.ev === 'finish'), rem = lg.find((e) => e.ev === 'removed');
  const s = await S(p);
  check(fr.length >= 2 && bb.length === 0, `finding1: no bare black frame from the video's end to the Level 1 card (${fr.length} sampled frames, min luma ${Math.min(...fr.map((f) => f.luma))})`, JSON.stringify(bb.slice(0, 3)));
  check(fin && rem && rem.t - fin.t < 2500 && s.state === 'play', `finding1: overlay fades into the game ${fin && rem ? rem.t - fin.t : '?'} ms after the end`, `reason=${s.dbg.reason}`);
  check(await p.evaluate(() => !document.getElementById('lvlCard').classList.contains('hidden')), 'finding1: the Level 1 card is showing once the intro is gone');
  await shot(p, 'fix-01-after-end-card');
  check(p.errs.length === 0, 'finding1: no console errors (end flow)', p.errs.join(' | ').slice(0, 300));
  await ctx.close();
});

// ---- Finding 1b: early skip before the level is ready -> loading ring on the fade, never bare black
await run('no black gap (early skip)', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=1');
  await p.click('#playBtn');
  await waitPlaying(p);
  await sleep(600);
  const prep = await p.evaluate(() => __game.intro.prep());
  await p.keyboard.press('Escape');
  const fr = await sampleTransition(p, 'skip');
  const bb = bareBlack(fr);
  check(bb.length === 0, `finding1: early skip (level ready=${prep.ready}) never shows bare black (${fr.length} frames; ${fr.filter((f) => f.spin && f.luma < 12).length} dark frames carried the loading ring)`, JSON.stringify(bb.slice(0, 3)));
  check((await S(p)).state === 'play' && (await domNow(p)).card, 'finding1: Level 1 card up after the early skip');
  await shot(p, 'fix-02-after-early-skip');
  await ctx.close();
});

// ---- Finding 2: throttled network -> loading ring, tier step-down, no audio fetches competing, playback starts
await run('throttled network', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  // the page itself loads at full speed; only the intro video is slow (its preload starts at boot, on the title screen)
  const cdp = await p.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [{ urlPattern: new URL(URL0).origin + '/media/intro/*', latency: 150, downloadThroughput: Math.round(780 * 1000 / 8), uploadThroughput: 500000 }] });
  await boot(p, '?intro=1&__dl=10');
  const tPlay = Date.now();
  await p.click('#playBtn');
  // the build runs first (ring + Skip), then the slow preload steps down; the ring is up while any of that waits
  let d1 = await domNow(p), s1 = await S(p);
  for (let i = 0; i < 20 && !(d1.ov && d1.spin && s1.skipVisible); i++) { await sleep(150); d1 = await domNow(p); s1 = await S(p); }
  check(d1.ov && d1.spin && s1.skipVisible, 'finding2: loading ring + Skip visible while the video is still loading (780 kb/s)', JSON.stringify(d1));
  await shot(p, 'fix-03-loading-ring');
  await p.waitForFunction('(() => { const v = document.getElementById("introVideo"); return v && v.currentTime > 0.4 && !v.paused; })()', { timeout: 90000 });
  const s2 = await S(p);
  check(s2.dbg.firstFrameAt !== null && s2.dbg.tiers.length > 1 && s2.dbg.variant === 'ld', `finding2: slow start stepped down to the 540p tier (${s2.dbg.tiers.join('>')}) and playback began after ${((Date.now() - tPlay) / 1000).toFixed(1)} s`, s2.dbg.src + ' ' + JSON.stringify(s2.dbg.log));
  const audioAfterPlay = p.audioReqs.filter((t) => t >= tPlay).length;
  check(audioAfterPlay === 0 && s2.dbg.gateHeld, `finding2: no game audio requests competed with the video on the slow link (${audioAfterPlay})`, `gated=${s2.dbg.gatedRequests}`);
  await shot(p, 'fix-04-throttled-playing');
  await cdp.send('Network.emulateNetworkConditionsByRule', { offline: false, matchedNetworkConditions: [{ urlPattern: new URL(URL0).origin + '/media/intro/*', latency: 0, downloadThroughput: -1, uploadThroughput: -1 }] });
  await p.keyboard.press('Escape');
  await p.waitForFunction('!document.getElementById("introVid") && __game.state === "play"', { timeout: 90000 });
  check(!(await p.evaluate(() => __game.intro.debug.gateHeld)), 'finding2: held downloads released when the intro closed');
  await ctx.close();
});

// ---- Finding 2: stalled (server never answers) -> loading ring, gives up on lack of progress, fades into the game
await run('stalled network', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx, { intercept: 'stall' });
  await boot(p, '?intro=1');
  const t = Date.now();
  await p.click('#playBtn');
  await sleep(2500);
  const d1 = await domNow(p);
  check(d1.ov && d1.spin, 'finding2: stalled video shows the loading ring (not bare black)', JSON.stringify(d1));
  const fr = await sampleTransition(p, 'stall', 90000);
  const dur = (Date.now() - t) / 1000;
  const lg = await dbgLog(p);
  check(lg.some((e) => e.ev === 'fail' && /no-progress/.test(e.detail || '')), `finding2: gave up from lack of download progress after ${dur.toFixed(1)} s (not a flat load timeout)`, JSON.stringify(lg.filter((e) => e.ev === 'fail')));
  check(bareBlack(fr).length === 0 && (await S(p)).state === 'play' && (await domNow(p)).card, 'finding2: after giving up it fades cleanly into the Level 1 card (no bare black)', JSON.stringify({ bare: bareBlack(fr).length, st: (await S(p)).state, dom: await domNow(p), prep: await p.evaluate(() => __game.intro.prep()), log: lg.map((e) => e.ev + '@' + e.t) }));
  await ctx.close();
});

// Page-side tap schedule: once the intro logs 'finish', tap (x, y) at each offset (ms). Run inside the page so the offsets are exact
// relative to the page's own timers even when swiftshader makes frames (and so CDP input acks) very slow.
const tapsAfterFinish = (p, taps) => p.evaluate((taps) => {
  window.__tapsDone = false;
  const fire = (x, y) => {
    const t = document.elementFromPoint(x, y) || document.body;
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 77, pointerType: 'touch', isPrimary: true };
    t.dispatchEvent(new PointerEvent('pointerdown', o));
    try { t.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, composed: true, touches: [new Touch({ identifier: 77, target: t, clientX: x, clientY: y })] })); } catch {}
    t.dispatchEvent(new PointerEvent('pointerup', o));
    try { t.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, composed: true })); } catch {}
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y }));
  };
  const iv = setInterval(() => {
    if (!__game.intro.debug.log.some((e) => e.ev === 'finish')) return;
    clearInterval(iv);
    taps.forEach(([ms, x, y], i) => setTimeout(() => { fire(x, y); if (i === taps.length - 1) window.__tapsDone = true; }, ms));
  }, 5);
}, taps);

// ---- Finding 3: double skip is swallowed; the Level 1 card must stay
for (const mobile of [false, true]) {
  await run(`double skip ${mobile ? 'mobile' : 'desktop'}`, async () => {
    const scenarios = mobile
      ? [['tap + taps 200 ms and 600 ms later', async (p) => { await tapsAfterFinish(p, [[200, 195, 500], [600, 195, 420]]); await p.touchscreen.tap(195, 500); }],
         ['skip button + taps during the fade and just after it', async (p) => { await tapsAfterFinish(p, [[350, 195, 500], [650, 195, 420], [1500, 195, 420]]); await p.tap('#introSkip'); }]]
      : [['Esc then Enter 1.5 s later', async (p) => { await p.keyboard.press('Escape'); await sleep(1500); await p.keyboard.press('Enter'); }],
         ['Space, Enter, Esc 40 ms apart', async (p) => { await p.keyboard.press('Space'); await sleep(40); await p.keyboard.press('Enter'); await sleep(40); await p.keyboard.press('Escape'); }],
         ['Esc then Space and Enter during the closing fade', async (p) => { await p.keyboard.press('Escape'); await sleep(250); await p.keyboard.press('Space'); await sleep(250); await p.keyboard.press('Enter'); }],
         ['gamepad B twice + Esc', async (p) => { const b = async () => { await p.evaluate(() => { __fakePad.buttons[1].pressed = true; }); await sleep(120); await p.evaluate(() => { __fakePad.buttons[1].pressed = false; }); }; await b(); await sleep(150); await b(); await p.keyboard.press('Escape'); }]];
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx, { mobile });
    for (const [name, act] of scenarios) {
      await boot(p, '?intro=1');
      await clickPlay(p, mobile);
      await waitPlaying(p);
      await sleep(3200);
      await waitPrep(p).catch(() => {});
      await act(p);
      await p.waitForFunction('!document.getElementById("introVid")', { timeout: 90000 });
      if (mobile) await p.waitForFunction('window.__tapsDone === true', { timeout: 30000 }).catch(() => {});
      const d = await domNow(p);
      const sh = await p.evaluate(() => __game.intro.debug.shieldedInputs);
      check(d.card && d.state === 'play', `finding3 ${mobile ? 'mobile' : 'desktop'}: "${name}" does not dismiss the Level 1 card`, JSON.stringify({ ...d, shielded: sh }));
      if (!mobile && name.startsWith('Esc then Enter')) await shot(p, 'fix-05-double-skip-card-stays');
    }
    await ctx.close();
  });
}

// ---- Finding 4: no net::ERR_ABORTED on the video request after skip / end
await run('abort cleanliness', async () => {
  for (const how of ['skip', 'end']) {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx);
    await boot(p, '?intro=1');
    await p.click('#playBtn');
    await waitPlaying(p);
    await sleep(2500);
    if (how === 'skip') await p.keyboard.press('Escape');
    else {
      // jump near the end (the seek itself cancels the earlier range request: that is not the teardown), let it settle, then play out
      await p.evaluate(() => { const v = document.getElementById('introVideo'); v.currentTime = Math.max(0, v.duration - 4); });
      await sleep(1800);
      p.failed.length = 0;
    }
    await p.waitForFunction('!document.getElementById("introVid")', { timeout: 90000 });
    await sleep(1500);
    const vf = p.failed.filter((f) => /\/media\/intro\//.test(f));
    if (how === 'end') check(vf.length === 0, 'finding4: no failed intro video request when it plays to the end', vf.join(' | '));
    else {
      // Cancelling a media request that is still streaming is reported by Chrome as net::ERR_ABORTED. It is deliberate (we
      // abort the download on skip) and benign, so it is allowed; any other failure is not.
      const bad = vf.filter((f) => !/ERR_ABORTED/.test(f));
      check(bad.length === 0, `finding4: after skip the only failed intro video request is the deliberate cancel of the still-streaming download (${vf.length} ERR_ABORTED, benign)`, bad.join(' | '));
    }
    check(p.errs.length === 0, `finding4: no console errors after ${how}`, p.errs.join(' | ').slice(0, 300));
    await ctx.close();
  }
});


// =====================================================================================================================
// Fix cycle 2 (Sentinel QA on 6ace3f9)
// =====================================================================================================================

// ---- Fix 1: every input is shielded from the moment the fade starts; gameplay stays paused until the overlay is gone
for (const when of ['not ready (early skip)', 'ready (level already built)']) {
  await run(`fade shield ${when}`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx);
    await boot(p, '?intro=1');
    await p.click('#playBtn');
    await waitPlaying(p);
    if (when.startsWith('ready')) { await sleep(2500); await waitPrep(p).catch(() => {}); } else await sleep(2200);
    // page-side recorder + key storm from the first moment of the skip until 1.6 s after the overlay is gone
    await p.evaluate(() => {
      const rec = window.__fade = { samples: [], keys: 0, tOverlayGone: null };
      const codes = ['Escape', 'Space', 'Enter', 'KeyA', 'KeyW', 'KeyE', 'KeyF'];
      let i = 0;
      const press = () => {
        const code = codes[i++ % codes.length];
        for (const [type, tgt] of [['keydown', document.body], ['keyup', document.body], ['keydown', document], ['keyup', document]]) tgt.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
        rec.keys++;
      };
      const t0 = performance.now();
      const iv = setInterval(() => {
        const ov = !!document.getElementById('introVid');
        const fin = __game.intro.debug.log.some((e) => e.ev === 'finish');
        if (fin) press();
        rec.samples.push({ t: Math.round(performance.now() - t0), a: Math.round(performance.now()), ov, fin, state: __game.state, card: __game.cardVisible, hold: __game.introHold, lockPtr: !!document.pointerLockElement, clock: __game.clockT });
        if (!ov && rec.tOverlayGone === null) { rec.tOverlayGone = performance.now(); rec.tGoneRel = Math.round(performance.now() - t0); }
        if (rec.tOverlayGone !== null && performance.now() - rec.tOverlayGone > 1600) clearInterval(iv);
      }, 40);
    });
    await p.keyboard.press('Escape'); // the skip itself
    // real key presses (CDP) during the fade too, until 0.8 s after the overlay is gone (still inside the 1 s grace)
    const realKeys = ['Escape', 'Space', 'Enter', 'KeyA'];
    for (let i = 0; i < 40; i++) {
      const st = await p.evaluate(() => ({ g: window.__fade.tGoneRel ?? null, now: performance.now(), tg: window.__fade.tOverlayGone }));
      if (st.tg !== null && st.now - st.tg > 700) break;
      await p.keyboard.press(realKeys[i % realKeys.length]);
      await sleep(50);
    }
    await p.waitForFunction('window.__fade.tOverlayGone !== null && performance.now() - window.__fade.tOverlayGone > 1700', { timeout: 120000 });
    const rec = await p.evaluate(() => window.__fade);
    const under = rec.samples.filter((x) => x.fin && x.ov);              // overlay still up after the skip
    // The 1 s grace is measured on the player's own clock (overlay removed -> shield down), not from when this 40 ms sampler first
    // noticed the overlay was gone: on a busy software-GPU box the sampler can lag by 0.4 s, which pushed the window past the shield.
    const lg = await p.evaluate(() => __game.intro.debug.log);
    const removedAt = (lg.find((e) => e.ev === 'removed') || {}).t, shieldDownAt = (lg.find((e) => e.ev === 'shield-down') || {}).t;
    const after = rec.samples.filter((x) => !x.ov && x.fin && x.a >= removedAt && x.a <= shieldDownAt - 60);
    const playingBehind = under.filter((x) => x.state === 'play' && !x.hold);
    check(rec.keys >= 10 && under.length >= 2, `fix1 [${when}]: key storm covered the whole closing fade (${rec.keys} keys, ${under.length} samples with the overlay up)`);
    check(playingBehind.length === 0, `fix1 [${when}]: the game stays paused (card up / not playing) for the whole fade`, JSON.stringify(playingBehind.slice(0, 2)));
    const clk0 = under.length ? under[0].clock : 0, clk1 = under.length ? under[under.length - 1].clock : 0;
    check(Math.abs(clk1 - clk0) < 0.05, `fix1 [${when}]: the game clock does not advance while the overlay is up (${clk0.toFixed(3)} -> ${clk1.toFixed(3)})`);
    check(under.every((x) => x.card || x.state !== 'play'), `fix1 [${when}]: the L1 card is never dismissed behind the overlay`);
    const lastWithCard = after.length && after.every((x) => x.card);
    check(shieldDownAt - removedAt >= 950 && shieldDownAt - removedAt < 1400, `fix1 [${when}]: the input shield stays up for 1 s after the overlay is removed (${shieldDownAt - removedAt} ms)`);
    check(after.length >= 3 && lastWithCard, `fix1 [${when}]: the L1 card is still up for the 1 s grace after the overlay is removed (${after.length} samples)`, JSON.stringify({ prep: await p.evaluate(() => __game.intro.prep()), timer: await p.evaluate(() => __game.cardTimer), s: after.filter((x) => !x.card).slice(0, 2) }));
    await shot(p, `fix2-01-fade-shield-${when.startsWith('ready') ? 'ready' : 'early'}`);
    await ctx.close();
  });
}

// ---- Fix 2: no ERR_ABORTED when it plays to its natural end (real playback, no seeking), 1080 and 720; one tier only
for (const q of ['1080', '720']) {
  await run(`natural end ${q}`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx);
    await boot(p, `?intro=1&intro_q=${q}`);
    await p.click('#playBtn');
    await waitPlaying(p);
    await p.waitForFunction('!document.getElementById("introVid")', { timeout: 150000 });
    await sleep(2500);
    const d = await p.evaluate(() => JSON.parse(JSON.stringify(__game.intro.debug)));
    const vf = p.failed.filter((f) => /\/media\/intro\//.test(f));
    check(d.reason === 'ended' && d.tiers.length === 1, `fix2 [${q}]: played through on a single tier (${d.tiers.join('>')}), ended naturally (${d.reason})`);
    check(vf.length === 0, `fix2 [${q}]: natural end leaves no failed (ERR_ABORTED) intro video request`, vf.join(' | '));
    check(p.errs.length === 0, `fix2 [${q}]: no console errors`, p.errs.join(' | ').slice(0, 200));
    await ctx.close();
  });
}
await run('watch intro aborts', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p);
  await p.waitForSelector('#levelsBtn', { visible: true });
  await p.click('#levelsBtn');
  await p.waitForSelector('#watchIntroBtn', { visible: true });
  await p.click('#watchIntroBtn');
  await waitPlaying(p);
  await sleep(2500);
  await p.keyboard.press('Escape');
  await waitGone(p, 30000);
  await sleep(1500);
  const vf = p.failed.filter((f) => /\/media\/intro\//.test(f));
  check(vf.length <= 1 && vf.every((f) => /ERR_ABORTED/.test(f)), `fix2: Watch Intro skipped mid-stream logs at most one (deliberate) cancel (${vf.length})`, vf.join(' | '));
  await ctx.close();
});

// ---- Fix 3: the L1 card after the intro waits for input (landscape touch 844x390 and desktop)
for (const mobile of [true, false]) {
  await run(`card waits ${mobile ? 'landscape touch' : 'desktop'}`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx, { mobile });
    if (mobile) await p.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: true });
    await boot(p, '?intro=1');
    await clickPlay(p, mobile);
    await waitPlaying(p);
    await sleep(3000);
    await waitPrep(p).catch(() => {});
    if (mobile) await p.tap('#introSkip'); else await p.keyboard.press('Escape');
    await waitGone(p, 90000);
    await sleep(1500); // past the input grace
    const c0 = await p.evaluate(() => __game.cardTimer);
    await sleep(9000); // real time: the game loop is running under the card (frames are slow under swiftshader, so game time moves slowly)
    const r = await p.evaluate(() => ({ card: __game.cardVisible, hold: __game.introHold, state: __game.state, timer: __game.cardTimer, op: document.getElementById('lvlCard').style.opacity }));
    check(r.card && r.hold && r.state === 'play' && r.timer.waits && r.timer.t === c0.t && r.timer.t > 0, `fix3 [${mobile ? '844x390 touch' : 'desktop'}]: with no input the L1 card stays up and its 9 s auto-dismiss timer is suspended (timer ${c0.t} -> ${r.timer.t})`, JSON.stringify(r));
    await shot(p, `fix2-02-card-waits-${mobile ? 'landscape' : 'desktop'}`);
    // and one input starts the game
    if (mobile) await p.touchscreen.tap(422, 195); else await p.keyboard.press('Space');
    await sleep(600);
    const r2 = await p.evaluate(() => ({ card: __game.cardVisible, state: __game.state }));
    check(!r2.card && r2.state === 'play', `fix3 [${mobile ? '844x390 touch' : 'desktop'}]: one tap / key then dismisses the card and play begins`, JSON.stringify(r2));
    await ctx.close();
  });
}

await run('card timer control (no intro)', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=0');
  await p.click('#playBtn');
  await p.waitForFunction('__game.state === "play" && __game.cardVisible', { timeout: 90000 });
  const t0 = await p.evaluate(() => __game.cardTimer);
  // poll: the timer counts game time, and headless swiftshader renders slowly (about 0.3 fps), so give it up to 90 s
  await p.waitForFunction(`__game.cardTimer.t <= ${t0.t - 0.3}`, { timeout: 90000 }).catch(() => {});
  const t1 = await p.evaluate(() => __game.cardTimer);
  check(!t0.waits && t1.t <= t0.t - 0.3, `fix3 control: outside the first-run intro the card keeps its normal 9 s timer (unchanged; ${t0.t.toFixed(2)} -> ${t1.t.toFixed(2)})`);
  await ctx.close();
});

// ---- Fix 4: no tier switch after the first frame; a healthy unthrottled link never steps down or rewinds
await run('healthy link no switch', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=1');
  await p.click('#playBtn');
  await waitPlaying(p);
  const trace = [];
  const t0 = Date.now();
  let ended = false;
  while (Date.now() - t0 < 60000 && !ended) {
    const x = await p.evaluate(() => { const v = document.getElementById('introVideo'); const sp = document.getElementById('introSpin'); return v ? { ct: v.currentTime, src: v.currentSrc.split('/').pop(), spin: !!sp && !sp.classList.contains('hidden') } : null; });
    if (!x) ended = true; else trace.push({ w: Date.now() - t0, ...x });
    await sleep(300);
  }
  const dbg = await p.evaluate(() => JSON.parse(JSON.stringify(__game.intro.debug)));
  let maxBack = 0;
  for (let i = 1; i < trace.length; i++) maxBack = Math.max(maxBack, trace[i - 1].ct - trace[i].ct);
  const srcs = [...new Set(trace.map((x) => x.src))];
  check(dbg.tiers.length === 1 && !dbg.log.some((e) => e.ev === 'downgrade'), `fix4: healthy link: no step-down (${dbg.tiers.join('>')}), log has no downgrade`, JSON.stringify(dbg.log.filter((e) => e.ev === 'downgrade')));
  check(srcs.length === 1, `fix4: the video source never changed during playback (${srcs.join(', ')})`);
  check(maxBack < 0.3, `fix4: playback never rewound (largest backwards jump ${maxBack.toFixed(2)} s over ${trace.length} samples)`);
  check(!trace.some((x) => x.w > 4000 && x.spin && x.ct > 1), 'fix4: no "Loading" ring after the first seconds of healthy playback', JSON.stringify(trace.filter((x) => x.spin).slice(0, 3)));
  await ctx.close();
});
await run('no switch after first frame', async () => {
  // a link that starts fast then degrades: the player must keep the tier it started with (no rewind), not switch mid-stream
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await boot(p, '?intro=1&__dl=10');
  const cdp = await p.createCDPSession();
  await cdp.send('Network.enable');
  await p.click('#playBtn');
  await waitPlaying(p);
  await sleep(1500);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 200, downloadThroughput: Math.round(300 * 1000 / 8), uploadThroughput: 500000 });
  const t0 = Date.now(); let maxBack = 0, prev = 0;
  while (Date.now() - t0 < 40000) {
    const ct = await p.evaluate(() => { const v = document.getElementById('introVideo'); return v ? v.currentTime : -1; });
    if (ct < 0) break;
    maxBack = Math.max(maxBack, prev - ct); prev = ct;
    await sleep(400);
  }
  const dbg = await p.evaluate(() => JSON.parse(JSON.stringify(__game.intro.debug)));
  const afterPlay = dbg.log.filter((e) => e.ev === 'downgrade' && dbg.firstFrameAt !== null && e.t > dbg.firstFrameAt);
  check(afterPlay.length === 0 && maxBack < 0.3, `fix4: a mid-stream slowdown never switches tier or rewinds (downgrades after first frame: ${afterPlay.length}, max rewind ${maxBack.toFixed(2)} s)`, JSON.stringify(dbg.log.filter((e) => e.ev === 'downgrade')));
  await ctx.close();
});

// =====================================================================================================================
// Cycle 3 (Sentinel retest of cebb919 [Low]): no mid-playback freeze on an UNTHROTTLED desktop. Building Level 1 (and the GPU backlog
// of its warm-up frames) used to freeze the video for 1.5-2.5 s at 9-13 s. The build now finishes BEFORE the first frame, so from the
// first frame to the end of the video: no presented-frame gap or main-thread (rAF) gap over 300 ms, no loading ring, no 'waiting'.
// 3 full runs, each in a fresh browser context (cold cache), real playback to the natural end, no network or CPU throttling.
// =====================================================================================================================
// ---- Slow device: the build alone used up the prep budget (?prepbudget=0 forces that), so the first frame is not held for the warm-up
// renders; they run behind the closing fade instead (its loading ring covers the level not being ready). Playback must still be smooth.
await run('deferred warm-up (slow device)', async () => {
  const ctx = await browser.createBrowserContext();
  const p = await newPage(ctx);
  await p.evaluateOnNewDocument(() => {
    const R = window.__d = { vf: [], playingAt: null };
    const hook = () => {
      const v = document.getElementById('introVideo');
      if (v && !v.__h) { v.__h = 1; const cb = (now) => { R.vf.push(Math.round(now)); v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); v.addEventListener('playing', () => { if (R.playingAt === null) R.playingAt = Math.round(performance.now()); }); }
      requestAnimationFrame(hook);
    };
    requestAnimationFrame(hook);
  });
  await boot(p, '?intro=1&intro_q=1080&prepbudget=0');
  await p.click('#playBtn');
  await waitPlaying(p);
  await sleep(6000);
  const pre = await p.evaluate(() => { const v = document.getElementById('introVideo'); const sp = document.getElementById('introSpin'); return { prep: __game.intro.prep(), ct: v.currentTime, spin: !!sp && !sp.classList.contains('hidden'), vf: window.__d.vf.filter((t) => t >= window.__d.playingAt), log: __game.intro.debug.log.map((e) => e.ev) }; });
  let maxGap = 0; for (let i = 1; i < pre.vf.length; i++) maxGap = Math.max(maxGap, pre.vf[i] - pre.vf[i - 1]);
  check(pre.prep.built && pre.prep.deferred && !pre.prep.ready, 'deferred: the level is built, the warm-up is deferred (not run during playback)', JSON.stringify({ ...pre.prep, promise: undefined }));
  check(pre.ct > 3 && !pre.spin && maxGap < 300, `deferred: smooth playback meanwhile (${pre.vf.length} presented frames, largest gap ${maxGap} ms, no ring)`, pre.log.join(','));
  await p.evaluate(() => { const v = document.getElementById('introVideo'); v.currentTime = Math.max(0, v.duration - 3); });
  const fr = await sampleTransition(p, 'deferred-end', 90000);
  const bb = bareBlack(fr);
  const s = await S(p);
  check(fr.some((f) => f.spin) && bb.length === 0, `deferred: at the end the loading ring covers the warm-up, never bare black (${fr.length} sampled frames, ${fr.filter((f) => f.spin).length} with the ring)`, JSON.stringify(bb.slice(0, 3)));
  check(s.state === 'play' && (await domNow(p)).card && !s.overlay, 'deferred: then the game starts with the Level 1 card showing', JSON.stringify({ state: s.state, ov: s.overlay }));
  check(p.errs.length === 0, 'deferred: no console errors', p.errs.join(' | ').slice(0, 300));
  await ctx.close();
});

for (let n = 1; n <= 3; n++) {
  await run(`stall run ${n}`, async () => {
    const ctx = await browser.createBrowserContext();
    const p = await newPage(ctx);
    await p.evaluateOnNewDocument(() => {
      const R = window.__stall = { vf: [], raf: [], ring: [], playingAt: null, finishAt: null, waiting: 0 };
      let last = performance.now();
      const f = (t) => { R.raf.push([Math.round(t), Math.round(t - last)]); last = t; requestAnimationFrame(f); };
      requestAnimationFrame(f);
      const hook = () => {
        const v = document.getElementById('introVideo');
        if (v && !v.__h) {
          v.__h = 1;
          const cb = (now, m) => { R.vf.push([Math.round(now), +m.mediaTime.toFixed(3)]); v.requestVideoFrameCallback(cb); };
          v.requestVideoFrameCallback(cb);
          v.addEventListener('playing', () => { if (R.playingAt === null) R.playingAt = Math.round(performance.now()); });
          v.addEventListener('waiting', () => { if (R.playingAt !== null && R.finishAt === null) R.waiting++; });
          v.addEventListener('ended', () => { if (R.finishAt === null) R.finishAt = Math.round(performance.now()); });
        }
        requestAnimationFrame(hook);
      };
      requestAnimationFrame(hook);
      setInterval(() => {
        const sp = document.getElementById('introSpin');
        if (R.playingAt !== null && R.finishAt === null && sp && !sp.classList.contains('hidden')) R.ring.push(Math.round(performance.now()));
      }, 40);
    });
    await boot(p, '?intro=1&intro_q=1080');
    // run 2: the viewer lingers on the title (prep is done at Play); runs 1 and 3 press Play at once (the hold path)
    if (n === 2) await p.waitForFunction('__game.intro.prep().ready', { timeout: 90000, polling: 250 });
    const tClick = await p.evaluate(() => Math.round(performance.now()));
    await p.click('#playBtn');
    await p.waitForFunction('window.__stall.finishAt !== null', { timeout: 200000, polling: 500 });
    const r = await p.evaluate(() => ({ ...window.__stall, log: JSON.parse(JSON.stringify(__game.intro.debug.log)), variant: __game.intro.debug.variant }));
    const t0 = r.playingAt;
    const firstFrameS = ((t0 - tClick) / 1000).toFixed(1);
    check(r.playingAt !== null && r.variant === 'hd', `stall ${n}: 1080p played; first frame ${firstFrameS} s after Play (${n === 2 ? 'lingered on the title: built already' : 'pressed at once: built behind the loading ring first'})`, r.variant);
    if (n === 2) check(+firstFrameS < 1.5, `stall 2: prepared in advance: first frame ${firstFrameS} s after Play (< 1.5 s)`);
    check(+firstFrameS < 20, `stall ${n}: first frame within 20 s of Play (cap 15 s) (${firstFrameS} s)`);
    const after = r.vf.filter((x) => x[0] >= t0);
    const gaps = [];
    for (let i = 1; i < after.length; i++) { const g = after[i][0] - after[i - 1][0]; if (g > 300) gaps.push({ at_s: +((after[i - 1][0] - t0) / 1000).toFixed(2), ms: g, media: after[i - 1][1] }); }
    const lead = after.length ? after[0][0] - t0 : 1e9;
    const rafGaps = r.raf.filter((x) => x[0] - x[1] >= t0 && x[0] <= r.finishAt && x[1] > 300).map((x) => ({ at_s: +((x[0] - x[1] - t0) / 1000).toFixed(2), ms: x[1] }));
    check(after.length > 1000 && lead < 1000, `stall ${n}: ${after.length} presented frames, first within ${lead} ms of 'playing'`);
    check(gaps.length === 0, `stall ${n}: no presented-frame stall over 300 ms from the first frame to the end`, JSON.stringify(gaps));
    check(rafGaps.length === 0, `stall ${n}: no main-thread (rAF) stall over 300 ms during playback`, JSON.stringify(rafGaps));
    check(r.ring.length === 0, `stall ${n}: the loading ring never reappears after the first frame`, `${r.ring.length} samples`);
    check(r.waiting === 0 && !r.log.some((e) => e.ev === 'waiting' || e.ev === 'downgrade'), `stall ${n}: no 'waiting' event, no tier change`, JSON.stringify(r.log.filter((e) => e.ev === 'waiting' || e.ev === 'downgrade')));
    await ctx.close();
  });
}

if (localSrv) localSrv.close();
await browser.close();
const pass = results.filter((r) => r.ok).length;
fs.writeFileSync(path.join(SHOTS, 'results.json'), JSON.stringify({ url: URL0, at: new Date().toISOString(), pass, fail: results.length - pass, results }, null, 1));
console.log(`\nINTRO VERIFY: ${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
