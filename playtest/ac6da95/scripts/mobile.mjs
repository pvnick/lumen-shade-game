// Mobile pass: phone viewport with touch emulation (isMobile + hasTouch), REAL touch events through CDP
// (Input.dispatchTouchEvent) on the on-screen stick / Jump / Use / Rest buttons and taps on menus. Camera yaw is set
// through __game.yaw (stands in for the one-finger camera drag, which is tested separately). ?capture fixed-step frames.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const DEV = { 'iphone-portrait': [390, 844], 'iphone-landscape': [844, 390], 'pixel-portrait': [412, 915], 'pixel-landscape': [915, 412] };
const dev = process.argv[2] || 'iphone-portrait', [W, H] = DEV[dev];
const LV = (process.argv[3] || '0,1,2,3,4,5').split(',').map(Number);
const LIVE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const SH = '/workspace/lumen-playtest/ac6da95/mobile/'; fs.mkdirSync(SH, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
await p.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 1, isLandscape: W > H });
const errs = []; p.on('pageerror', e => errs.push(e.message));
const cdp = await p.createCDPSession();
await p.goto(LIVE + '?capture&q=low', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 120000 });
await p.waitForSelector('#playBtn', { visible: true, timeout: 120000 });
const R = { dev, W, H, levels: {} }; const shot = n => p.screenshot({ path: `${SH}${dev}_${n}.png` });
const F = (n = 1, d = false) => p.evaluate((n, d) => __game.frame(n, d), n, d);
const rect = sel => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && !e.closest('.hidden') }; }, sel);
const inView = r => r && r.vis && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H;
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: q[2] ?? i })) });
const tapAt = async (x, y) => { await touch('touchStart', [[x, y, 9]]); await F(1); await touch('touchEnd', []); await F(1); };
const tap = async sel => { const r = await rect(sel); if (!inView(r)) return false; await tapAt(r.x + r.w / 2, r.y + r.h / 2); return true; };
await F(2, true); await shot('title');
const title = { play: await rect('#playBtn'), levels: await rect('#levelsBtn'), panel: await rect('#start .panel') }; R.title = { playReachable: inView(title.play), levelsReachable: inView(title.levels), panel: title.panel };
// start the game by tapping Play (a tap fires click on mobile) — fall back to JS if it is off-screen
let started = false; if (R.title.playReachable) { await tap('#playBtn'); await new Promise(r => setTimeout(r, 300)); started = await p.evaluate(() => __game.state === 'play'); }
R.title.playTapStarted = started; if (!started) await p.evaluate(() => __game.startGame(1));
await F(3, true); await shot('tutorial_card');
// on-screen controls
const ctl = {}; for (const s of ['#stick', '#tJump', '#tRest', '#tUse', '#muteBtn', '#vol', '#levelsBtn', '#qual']) ctl[s] = await rect(s);
R.controls = Object.fromEntries(Object.entries(ctl).map(([k, v]) => [k, v ? { reachable: inView(v), x: Math.round(v.x), y: Math.round(v.y), w: Math.round(v.w), h: Math.round(v.h) } : null]));
R.controls.overlaps = await p.evaluate(() => { const ids = ['stick', 'tJump', 'tRest', 'tUse'], hud = ['meterWrap', 'status', 'sunDial', 'evLine', 'hint', 'prompt', 'dist', 'qual', 'music', 'lvlCard'], out = [];
  const R = id => { const e = document.getElementById(id); if (!e || e.closest('.hidden')) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  for (const a of ids) for (const h of hud) { const A = R(a), B = R(h); if (A && B && A.x < B.right && B.x < A.right && A.y < B.bottom && B.y < A.bottom) out.push(a + '~' + h); }
  for (const [a, b] of [['meterWrap', 'sunDial'], ['music', 'sunDial'], ['hint', 'dist'], ['hint', 'qual'], ['status', 'sunDial'], ['evLine', 'meterWrap']]) { const A = R(a), B = R(b); if (A && B && A.x < B.right && B.x < A.right && A.y < B.bottom && B.y < A.bottom) out.push(a + '~' + b); }
  return out; });
R.cardDismissByTap = await (async () => { await tapAt(W / 2, H / 2); const v = await p.evaluate(() => !document.getElementById('lvlCard').classList.contains('hidden')); return !v; })();
// camera drag on the canvas
R.cameraDrag = await (async () => { const y0 = await p.evaluate(() => __game.cam.yaw); await touch('touchStart', [[W * 0.6, H * 0.4, 5]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[W * 0.6 + i * 15, H * 0.4, 5]]); await F(1); } await touch('touchEnd', []); const y1 = await p.evaluate(() => __game.cam.yaw); return +(y1 - y0).toFixed(3); })();
// font sizes of HUD text
R.fonts = await p.evaluate(() => Object.fromEntries(['status', 'hint', 'prompt', 'evLine', 'clock', 'dist', 'qual', 'meterLabel', 'musicLbl'].map(id => { const e = document.getElementById(id); return [id, e ? parseFloat(getComputedStyle(e).fontSize) : null]; })));
// --- stick driving with real touches
const st = await rect('#stick'); const SC = [st.x + st.w / 2, st.y + st.h / 2];
let held = false; const stickOn = async () => { if (!held) { await touch('touchStart', [[SC[0], SC[1], 1]]); held = true; } await touch('touchMove', [[SC[0], SC[1] - 50, 1]]); };
const stickOff = async () => { if (held) { await touch('touchEnd', []); held = false; } };
const btnTap = async id => { const r = await rect('#' + id); const pts = held ? [[SC[0], SC[1] - 50, 1], [r.x + r.w / 2, r.y + r.h / 2, 2]] : [[r.x + r.w / 2, r.y + r.h / 2, 2]]; await touch('touchStart', pts); await F(1); await touch(held ? 'touchMove' : 'touchEnd', held ? [[SC[0], SC[1] - 50, 1]] : []); };
const go = async (tx, tz, maxSteps = 500, climb = false) => { let best = 1e9, stuck = 0; for (let n = 0; n < maxSteps; n++) { const r = await p.evaluate((tx, tz) => { const G = __game, P = G.P; const dx = tx - P.pos.x, dz = tz - P.pos.z; G.yaw = Math.atan2(-dx, -dz); return { d: Math.hypot(dx, dz), st: G.state, y: P.pos.y }; }, tx, tz);
  if (r.st !== 'play') return r.st; if (r.d < 0.8 && !climb) return 'ok'; if (climb && r.y > 7.2) return 'ok'; await stickOn(); await F(4); if (r.d < best - 0.05) { best = r.d; stuck = 0; } else if (++stuck > 25 && !climb) return 'stuck'; } return 'timeout'; };
for (const l of LV) {
  const o = { result: null, deaths: 0, notes: [] }; await stickOff();
  await p.evaluate(l => { __game.startGame(l); }, l); await F(2);
  if (l === 0) { // Vale: waypoint route (from shade-game-tests/route2.mjs), walking (no sprint on touch)
    const MAZE = await p.evaluate(() => __game.MAZE.path);
    const wps = [[0, -60], [0, -36], [6, -31], [9.5, -15], [12.4, -13.2], [11.3, -10], [14.4, -5.2], 'J', [18.7, 1], [17.6, 3.2], [18.6, 4.95], [11.4, 15], [8.3, 16.2], [11.2, 19.2], [14.5, 21.5], [19.4, 28.6], ['C', 22, 31], [20.6, 33.2], [11.6, 43.2], [8.6, 44.6], [9.4, 47.5], [4, 61], [0, 63], ...MAZE, [0, 121], [0, 126], [0, 137.3]];
    for (const w of wps) { if (w === 'J') { await btnTap('tJump'); continue; } const r = w[0] === 'C' ? await go(w[1], w[2], 300, true) : await go(w[0], w[1]); if (r !== 'ok') { o.notes.push(`wp ${JSON.stringify(w)}: ${r}`); if (r === 'dead') { o.deaths++; await F(250); } } const s = await p.evaluate(() => __game.state); if (s === 'won') break; }
    await stickOff(); await F(10); o.result = await p.evaluate(() => __game.state === 'won' ? 'PASS' : 'FAIL'); await F(1, true); await shot('L0_end');
  } else {
    const plan = await p.evaluate(l => { const x = __game.solve(l, { margin: 25 }); __game.startGame(l); return x.ok ? x.steps : null; }, l); await F(2);
    await F(1, true); await shot(`L${l}_start`);
    for (const s of plan.slice(1)) { const stt = await p.evaluate(() => __game.state); if (stt === 'levelwon') break;
      if (s.type === 'act') { await stickOff(); await F(2); await btnTap('tUse'); await F(2); continue; }
      if (s.type === 'wait') { await stickOff(); await F(2); let n = 0; while (n++ < 4000) { const r = await p.evaluate(t => ({ c: __game.clockT, w: __game.waiting, lamp: __game.status === 'lamp', st: __game.state }), s.t); if (r.c >= s.t || r.st !== 'play') break; if (r.lamp && !r.w) await btnTap('tRest'); await F(6); } continue; }
      const r = await go(s.p[0], s.p[2]); if (r === 'dead') { o.deaths++; o.notes.push('died going to ' + s.node); } }
    await stickOff(); await F(30); o.result = await p.evaluate(() => __game.state === 'levelwon' ? 'PASS' : 'FAIL:' + __game.state); await F(1, true); await shot(`L${l}_end`);
    o.nextReachable = inView(await rect('#nextBtn')); o.levelsBtnReachable = inView(await rect('#lvlDoneLevels'));
  }
  o.deaths = await p.evaluate(() => __game.deaths); R.levels[l] = o; console.log('level', l, JSON.stringify(o));
}
// menus: open the Levels menu from the solved screen by tap, check it fits
await p.evaluate(() => { const G = __game; G.startGame(1); G.teleport(G.world.goal.x, 0, G.world.goal.z); G.frame(3, false); }); await tap('#lvlDoneLevels'); await F(2, true); await shot('levels_menu');
R.levelsMenu = await p.evaluate(() => { const e = document.querySelector('#levels .panel') || document.getElementById('levels'); const r = e.getBoundingClientRect(); const c = document.getElementById('levelsClose').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, closeVisible: c.bottom <= innerHeight && c.top >= 0, scrollable: e.scrollHeight > e.clientHeight }; });
// a death in the Vale shows a Rekindle button: reachable?
await p.evaluate(() => { __game.startGame(0); __game.frame(3, false); __game.die(); __game.frame(80, false); }); await F(1, true); await shot('vale_dead'); R.respawnBtnReachable = inView(await rect('#respawnBtn'));
R.errs = errs.slice(0, 5); fs.writeFileSync(`${SH}${dev}.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R)); await b.close();
