// Spot-checks for Coder's claims #1-#7 on the live v7.0.1 site (full rendering for visuals).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'; const OUT = '/workspace/lumen-playtest/v701/';
const R = {}; const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const hookAC = () => { window.__ac = { n: 0, states: [] }; const AC = window.AudioContext; window.AudioContext = function (...a) { const c = new AC(...a); window.__ac.n++; window.__ac.states.push([performance.now() | 0, c.state]); return c; }; window.AudioContext.prototype = AC.prototype; };
// ---- #1/#2/#7: title, early click, Enter, AudioContext before gesture (real-time, no flags)
for (const mode of ['click', 'enter']) {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); await p.evaluateOnNewDocument(hookAC); const cons = [];
  p.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 140)));
  await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const early = await p.evaluate(() => ({ t: performance.now() | 0, game: !!window.__game, stamp: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent), art: document.getElementById('artLoadNote')?.textContent || null, ac: window.__ac.n }));
  // early input BEFORE __game exists
  if (mode === 'click') { await p.evaluate(() => document.getElementById('playBtn')?.click()); } else { await p.keyboard.press('Enter'); }
  const e2 = await p.evaluate(() => ({ t: performance.now() | 0, game: !!window.__game, state: window.__game?.state ?? null }));
  await p.waitForFunction('window.__game', { timeout: 120000 }); const tReady = await p.evaluate(() => performance.now() | 0);
  const acBeforeGesture = await p.evaluate(() => window.__ac.n);
  await wait(4000); const after = await p.evaluate(() => ({ state: __game.state, startHidden: document.getElementById('start').classList.contains('hidden'), card: __game.cardVisible, level: __game.level, ac: window.__ac.n, acStates: window.__ac.states, art: document.getElementById('artLoadNote')?.textContent || null }));
  await p.screenshot({ path: `${OUT}shots/v1_title_early_${mode}.png` });
  R['early_' + mode] = { early, e2, tReady, acBeforeGesture, after, audioWarnings: cons.filter(c => /AudioContext|autoplay/i.test(c)).length, errors: cons.filter(c => c.startsWith('error')).slice(0, 4) }; await p.close();
}
{ // title without clicking: does it repaint, any 3D behind it (draw calls), AC before Play, real Play click starts + AC after
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); await p.evaluateOnNewDocument(hookAC);
  await p.goto(BASE, { waitUntil: 'load', timeout: 120000 }); await p.waitForFunction('window.__game'); await wait(5000);
  const t = await p.evaluate(() => ({ ac: window.__ac.n, state: __game.state, info: __game.info(), art: document.getElementById('artLoadNote')?.textContent || null, canvasPix: (() => { try { const c = document.querySelector('canvas'); return c.width + 'x' + c.height; } catch (e) { return null; } })() }));
  await p.screenshot({ path: `${OUT}shots/v1_title_idle.png` });
  await p.click('#playBtn'); await wait(3000); const a = await p.evaluate(() => ({ ac: window.__ac.n, states: window.__ac.states, state: __game.state, level: __game.level, card: __game.cardVisible }));
  R.titleIdle = { beforePlay: t, afterPlay: a }; await p.close();
}
// ---- #3/#4/#5/#6 with fast hooks + full render for the screenshot
async function openL1(vp, mobile, tag) {
  const p = await b.newPage(); await p.setViewport({ ...vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  await p.goto(BASE + `?fast&autoplay&level=v7-first-light&q=${mobile ? 'mobile' : 'high'}`, { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step', { timeout: 180000 }); return p;
}
const geo = () => { const r = id => { const e = document.getElementById(id); if (!e) return null; const c = getComputedStyle(e), q = e.getBoundingClientRect(); return { text: e.textContent.trim().slice(0, 90), vis: q.width > 0 && c.display !== 'none' && c.visibility !== 'hidden' && !e.classList.contains('hidden'), rect: [q.x, q.y, q.width, q.height].map(Math.round), bg: c.backgroundColor, bdf: c.backdropFilter, shadow: c.textShadow.slice(0, 60), color: c.color, fs: c.fontSize }; };
  const ids = ['goalCallout', 'hint', 'prompt', 'dist', 'musicLbl', 'music', 'qual', 'lampArrowWrap', 'hudBottom', 'lvlCard', 'lvlCardG', 'lvlToast', 'status', 'meterWrap'];
  const o = {}; for (const i of ids) o[i] = r(i); return o; };
const fotoScreen = () => { const G = __game; const cam = window.__cam; return null; };
for (const [tag, vp, mob] of [['desktop', { width: 1280, height: 720 }, false], ['pixel7p', { width: 412, height: 915 }, true], ['pixel7l', { width: 915, height: 412 }, true], ['iphone14p', { width: 390, height: 844 }, true]]) {
  const p = await openL1(vp, mob, tag); const o = {};
  o.cardOn = await p.evaluate(geo); await p.evaluate(() => { const c = document.getElementById('lvlCard'); }); await p.screenshot({ path: `${OUT}shots/v3_card_${tag}.png` });
  o.cardText = await p.evaluate(() => ({ N: lvlCardN.textContent, T: lvlCardT.textContent, G: lvlCardG.textContent, I: lvlCardI.textContent, P: lvlCardP.textContent }));
  await p.evaluate(() => { __game.hideCard(); __game.step(1 / 60, 30); });
  o.hudStart = await p.evaluate(geo); o.start = await p.evaluate(() => ({ status: __game.status, meter: __game.meter, state: __game.state, nearLamp: __game.nearestInter?.() })); await p.evaluate(() => __game.renderOnce ? 0 : 0);
  await p.screenshot({ path: `${OUT}shots/v3_start_${tag}.png` }); // ?fast without norender renders normally via the compositor on screenshot
  // first stretch: walk +z at 1/60 steps, sample status/meter/exposure every 0.25 s for 12 s of game time
  o.walk = await p.evaluate(() => { const G = __game, P = G.P, out = []; G.yaw = Math.PI; G.keys.KeyW = true; const z0 = P.pos.z; for (let i = 0; i < 48; i++) { G.step(1 / 60, 15); out.push([+(i * 0.25 + 0.25).toFixed(2), +(P.pos.z - z0).toFixed(1), G.status, +G.meter.toFixed(0), +G.exposure.toFixed(2)]); } G.keys.KeyW = false; return out; });
  o.walkSpeed = await p.evaluate(() => { const G = __game, P = G.P; G.keys.KeyW = false; G.step(1 / 60, 30); const z0 = P.pos.z; G.keys.KeyW = true; G.step(1 / 60, 60); const d1 = P.pos.z - z0; G.keys.KeyW = false; return { m_per_s_at_1_60: +d1.toFixed(2) }; });
  // frame-rate independence: same 1 s with dt=1/30 and 1/120
  o.fi = await p.evaluate(() => { const G = __game, P = G.P, res = {}; for (const [dt, n] of [[1 / 30, 30], [1 / 60, 60], [1 / 120, 120]]) { G.enter(1); G.hideCard(); G.step(1 / 60, 10); const z0 = P.pos.z; G.yaw = Math.PI; G.keys.KeyW = true; G.step(dt, n); G.keys.KeyW = false; res['dt' + dt.toFixed(4)] = +(P.pos.z - z0).toFixed(2); } return res; });
  R['l1_' + tag] = o; await p.close();
}
fs.writeFileSync(OUT + 'logs/verify701.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R).slice(0, 3500)); await b.close();
