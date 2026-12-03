// Retest of live v7.0.1 · 74c60f4 claims on L1 only.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v701-74c60f4';
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.join(OUT, 'logs'), { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

const VPS = [
  ['desktop', { width: 1280, height: 720 }, false],
  ['pixel7p', { width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['pixel7l', { width: 915, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14p', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ['iphone14l', { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
];

const hookAC = () => {
  window.__ac = { n: 0, states: [] };
  const AC = window.AudioContext;
  window.AudioContext = function (...a) {
    const c = new AC(...a);
    window.__ac.n++;
    window.__ac.states.push([performance.now() | 0, c.state]);
    return c;
  };
  window.AudioContext.prototype = AC.prototype;
  if (window.webkitAudioContext) {
    const W = window.webkitAudioContext;
    window.webkitAudioContext = function (...a) {
      const c = new W(...a);
      window.__ac.n++;
      window.__ac.states.push([performance.now() | 0, c.state]);
      return c;
    };
    window.webkitAudioContext.prototype = W.prototype;
  }
};

const geoFn = () => {
  const r = id => {
    const e = document.getElementById(id);
    if (!e) return null;
    const c = getComputedStyle(e), q = e.getBoundingClientRect();
    const vis = q.width > 0 && q.height > 0 && c.display !== 'none' && c.visibility !== 'hidden' && !e.classList.contains('hidden') && parseFloat(c.opacity) !== 0;
    return { text: (e.textContent || '').trim().slice(0, 120), vis, rect: [q.x, q.y, q.width, q.height].map(Math.round), bg: c.backgroundColor, color: c.color, fs: c.fontSize };
  };
  const ids = ['goalCallout', 'hint', 'prompt', 'dist', 'musicLbl', 'music', 'qual', 'ver', 'hudBottom', 'lvlCard', 'lvlToast', 'status', 'meterWrap', 'meter', 'sunDial', 'evLine', 'clock', 'tRestart', 'tQual', 'tMenu', 'tJump', 'tSprint', 'tRest', 'tUse', 'muteBtn'];
  const o = {};
  for (const i of ids) o[i] = r(i);
  return o;
};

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

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 0,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

const R = { meta: { base: BASE, started: new Date().toISOString() } };

function attachCons(p) {
  const cons = [];
  p.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 180)));
  p.on('pageerror', e => cons.push('pageerror: ' + String(e).slice(0, 180)));
  return cons;
}

// ---------- A. Stamp + AudioContext before Play (no flags) ----------
{
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(hookAC);
  const cons = attachCons(p);
  await p.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  const early = await p.evaluate(() => ({
    t: performance.now() | 0,
    game: !!window.__game,
    stamp: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent),
    art: document.getElementById('artLoadNote')?.textContent || null,
    ac: window.__ac?.n ?? null,
  }));
  await p.waitForFunction('window.__game', { timeout: 180000 });
  await wait(4000);
  const beforePlay = await p.evaluate(() => ({
    t: performance.now() | 0,
    ac: window.__ac.n,
    acStates: window.__ac.states,
    state: __game.state,
    info: (() => { try { return __game.info(); } catch (e) { return String(e); } })(),
    stamp: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent),
    art: document.getElementById('artLoadNote')?.textContent || null,
  }));
  await p.screenshot({ path: path.join(SHOTS, 'title_idle.png') });
  await p.click('#playBtn');
  await wait(3000);
  const afterPlay = await p.evaluate(() => ({
    ac: window.__ac.n,
    acStates: window.__ac.states,
    state: __game.state,
    level: __game.level,
    stamp: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent),
  }));
  await p.screenshot({ path: path.join(SHOTS, 'title_after_play.png') });
  const audioCons = cons.filter(c => /AudioContext|autoplay|The AudioContext was not allowed|audio/i.test(c));
  R.title = {
    early,
    beforePlay,
    afterPlay,
    acBeforePlay: beforePlay.ac,
    acAfterPlay: afterPlay.ac,
    audioConsole: audioCons,
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 12),
    consoleCount: cons.length,
  };
  console.log('STAMP', JSON.stringify(beforePlay.stamp), 'info', JSON.stringify(beforePlay.info));
  console.log('AC before/after Play', beforePlay.ac, afterPlay.ac, 'audioCons', audioCons.length);
  await p.close();
}

// ---------- B. Visual + camera + HUD overlaps (full render, ?capture) ----------
R.viewports = {};
for (const [tag, vp, mob] of VPS) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const cons = attachCons(p);
  const q = mob ? 'mobile' : 'high';
  await p.goto(BASE + `?capture&autoplay&level=1&q=${q}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  await p.evaluate(() => { try { __game.hideCard(); } catch (e) {} });
  // camera over frames at spawn
  const cam = await p.evaluate(() => {
    const G = __game, out = [];
    for (const n of [1, 30, 120, 300]) {
      G.frame(n === 1 ? 1 : n - (out.at(-1)?.n || 0), false);
      const c = G.cam.pos, P = G.P.pos;
      out.push({ n, dist: +Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z).toFixed(2), want: G.cam.dist, fotoY: +P.y.toFixed(2), camY: +c.y.toFixed(2) });
    }
    return out;
  });
  await p.evaluate(() => __game.frame(1, true));
  const hud = await p.evaluate(geoFn);
  const overlaps = await p.evaluate(overlapFn);
  const stamp = await p.evaluate(() => ({
    ver: document.getElementById('ver')?.textContent,
    info: (() => { try { return __game.info(); } catch (e) { return null; } })(),
    f: __game.f, z: +__game.P.pos.z.toFixed(2), status: __game.status, meter: +__game.meter.toFixed(1),
    prompt: document.getElementById('prompt')?.textContent,
    hint: document.getElementById('hint')?.textContent,
    toast: document.getElementById('lvlToast')?.textContent,
    toastClass: document.getElementById('lvlToast')?.className,
  }));
  await p.screenshot({ path: path.join(SHOTS, `start_${tag}.png`) });
  // look down the spine (teleport mid-corridor at start time, render)
  const spine = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.setTime(G.f || 0.10);
    // keep start f; walk-look from z=8 toward hedgegate
    G.teleport(21000, 0.05, 12);
    P.vel.set(0, 0, 0);
    G.yaw = Math.PI;
    G.frame(40, true);
    const samples = [];
    for (const z of [8, 16, 24, 32, 40, 48, 56]) {
      samples.push({ z, exp: +G.expAt(21000, 0.5, z).toFixed(3), statusAt: null });
    }
    return { z: +P.pos.z.toFixed(1), status: G.status, f: +G.f.toFixed(3), cam: +G.cam.dist.toFixed(2), samples };
  });
  await p.screenshot({ path: path.join(SHOTS, `spine_from12_${tag}.png`) });
  // also a shot standing in former shade at z=36, start time
  await p.evaluate(() => {
    const G = __game, P = G.P;
    G.teleport(21000, 0.05, 36);
    P.vel.set(0, 0, 0);
    G.yaw = Math.PI;
    G.frame(40, true);
    return { status: G.status, exp: G.exposure, z: P.pos.z };
  });
  await p.screenshot({ path: path.join(SHOTS, `spine_z36_${tag}.png`) });
  R.viewports[tag] = {
    cam, hud, overlaps, stamp, spine,
    audioConsole: cons.filter(c => /AudioContext|autoplay/i.test(c)).slice(0, 20),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 12),
  };
  console.log('VP', tag, 'cam', JSON.stringify(cam), 'stamp', stamp.ver, 'overlaps', overlaps, 'toast', stamp.toast, stamp.toastClass);
  await p.close();
}

// ---------- C. Movement / exposure / hints / sprint / west-lane (?fast&norender) ----------
{
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  const cons = attachCons(p);
  await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.step', { timeout: 180000 });

  R.exposureStart = await p.evaluate(() => {
    const G = __game;
    G.enter(1); G.hideCard();
    const f = G.f;
    const samples = [];
    for (let z = 4; z <= 60; z += 2) {
      const e = G.expAt(21000, 0.5, z);
      const zn = G.v7.zoneAt(21000, 0.5, z);
      samples.push({ z, exp: +(+e).toFixed(3), zone: zn ? (typeof zn === 'object' ? (zn.kind || zn.type || zn.name || JSON.stringify(zn).slice(0, 40)) : zn) : null });
    }
    return { f: +f.toFixed(4), clockT: +G.clockT.toFixed(2), startF: G.world?.startF ?? G.W?.def?.startF, samples };
  });

  R.walkToHedgegate = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.enter(1); G.hideCard();
    G.yaw = Math.PI;
    G.keys.KeyW = true;
    let minM = 100, minExp = 1, statuses = new Set(), zAtDeath = null;
    const trace = [];
    for (let i = 0; i < 2000; i++) {
      G.step(1 / 60, 1);
      minM = Math.min(minM, G.meter);
      minExp = Math.min(minExp, G.exposure);
      statuses.add(G.status);
      if (i % 30 === 0) trace.push({ t: +G.clockT.toFixed(2), z: +P.pos.z.toFixed(2), m: +G.meter.toFixed(1), st: G.status, f: +G.f.toFixed(3) });
      if (G.state !== 'play' || P.pos.z >= 56) break;
    }
    G.keys.KeyW = false;
    return {
      state: G.state, z: +P.pos.z.toFixed(2), meter: +G.meter.toFixed(1), minMeter: +minM.toFixed(1),
      minExp: +minExp.toFixed(3), f: +G.f.toFixed(3), clockT: +G.clockT.toFixed(2),
      cause: G.deathCause || null, statuses: [...statuses], aliveAt56: G.state === 'play' && P.pos.z >= 55.5,
      trace,
    };
  });

  R.sprintSpine = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.enter(1); G.hideCard();
    G.yaw = Math.PI;
    G.keys.KeyW = true;
    G.keys.ShiftLeft = true;
    let minM = 100, statuses = new Set();
    const trace = [];
    for (let i = 0; i < 2000; i++) {
      G.step(1 / 60, 1);
      minM = Math.min(minM, G.meter);
      statuses.add(G.status);
      if (i % 20 === 0) trace.push({ t: +G.clockT.toFixed(2), z: +P.pos.z.toFixed(2), m: +G.meter.toFixed(1), st: G.status });
      if (G.state !== 'play' || P.pos.z >= 56) break;
    }
    G.keys.KeyW = false; G.keys.ShiftLeft = false;
    return {
      state: G.state, z: +P.pos.z.toFixed(2), meter: +G.meter.toFixed(1), minMeter: +minM.toFixed(1),
      f: +G.f.toFixed(3), cause: G.deathCause || null, statuses: [...statuses],
      aliveAt56: G.state === 'play' && P.pos.z >= 55.5, trace,
    };
  });

  R.restHint = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.enter(1); G.hideCard();
    const lamps = (G.lamps || []).map(l => ({ name: l.name || l.id, z: +(l.pos?.z ?? l.z ?? 0).toFixed(1), x: +(l.pos?.x ?? l.x ?? 21000).toFixed(1) }));
    const hits = [];
    // sample along the corridor at start time, every 2 m, no waiting
    for (let z = 4; z <= 300; z += 2) {
      G.teleport(21000, 0.05, z);
      P.vel.set(0, 0, 0);
      G.step(1 / 60, 2);
      const hint = (document.getElementById('hint')?.textContent || '').trim();
      const prompt = (document.getElementById('prompt')?.textContent || '').trim();
      const ev = (document.getElementById('evLine')?.textContent || '').trim();
      const blob = (hint + ' | ' + prompt + ' | ' + ev);
      if (/rest at the lamp|to skip/i.test(blob)) {
        const dz = lamps.length ? Math.min(...lamps.map(l => Math.hypot(21000 - (l.x || 21000), z - l.z))) : null;
        hits.push({ z, f: +G.f.toFixed(3), status: G.status, hint, prompt, ev, nearestLampM: dz != null ? +dz.toFixed(1) : null });
      }
    }
    // also after walking (time advances) mid-sun away from lamps
    G.enter(1); G.hideCard();
    G.teleport(21000, 0.05, 90);
    G.setTime(0.40);
    P.vel.set(0, 0, 0);
    G.step(1 / 60, 30);
    const mid = {
      z: +P.pos.z.toFixed(1), f: +G.f.toFixed(3), status: G.status,
      hint: (document.getElementById('hint')?.textContent || '').trim(),
      prompt: (document.getElementById('prompt')?.textContent || '').trim(),
      ev: (document.getElementById('evLine')?.textContent || '').trim(),
    };
    return { lamps, hits, midSunAwayFromLamp: mid, hitCount: hits.length, farHits: hits.filter(h => h.nearestLampM > 8) };
  });

  R.westLane = {};
  for (const f0 of [0.74, 0.78, 0.82]) {
    for (const lx of [20990, 20993, 20995, 21000, 21007]) {
      R.westLane[`${f0}_${lx}`] = await p.evaluate((f0, lx) => {
        const G = __game, P = G.P;
        G.enter(1); G.hideCard(); G.setTime(f0); G.teleport(21000, 0.05, 240); P.vel.set(0, 0, 0);
        const go = (tx, tz, max = 900) => {
          for (let i = 0; i < max; i++) {
            const dx = tx - P.pos.x, dz = tz - P.pos.z;
            if (Math.hypot(dx, dz) < 0.6 || G.state !== 'play') break;
            G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.step(1 / 60, 1);
            mn = Math.min(mn, G.meter);
            if (G.status !== 'sun' && G.status !== 'lamp') bad.push([+P.pos.x.toFixed(1), +P.pos.z.toFixed(1), G.status]);
          }
          G.keys.KeyW = false;
        };
        let mn = 100; const bad = [];
        go(lx, 246); go(lx, 304); go(21000, 307);
        return { state: G.state, pos: [+P.pos.x.toFixed(1), +P.pos.z.toFixed(1)], minMeter: +mn.toFixed(1), nonSunCount: bad.length, nonSun: bad.slice(0, 6), cause: G.deathCause || null };
      }, f0, lx);
    }
  }

  // exposure map of bloom lanes at evening for context
  R.bloomMap = await p.evaluate(() => {
    const G = __game;
    G.enter(1); G.hideCard();
    const maps = {};
    for (const f of [0.74, 0.78, 0.82]) {
      G.setTime(f);
      const rows = [];
      for (let z = 244; z <= 308; z += 4) {
        const row = { z };
        for (const x of [20990, 20993, 20995, 21000, 21007, 21010]) {
          row['x' + x] = +G.expAt(x, 0.5, z).toFixed(2);
        }
        rows.push(row);
      }
      maps['f' + f] = rows;
    }
    return maps;
  });

  R.movementConsole = {
    audio: cons.filter(c => /AudioContext|autoplay/i.test(c)).slice(0, 30),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 20),
  };
  await p.close();
}

R.meta.finished = new Date().toISOString();
const outFile = path.join(OUT, 'logs', 'retest74.json');
fs.writeFileSync(outFile, JSON.stringify(R, null, 2));
console.log('\n==== SUMMARY ====');
console.log('stamp title', R.title?.beforePlay?.stamp);
console.log('AC before/after', R.title?.acBeforePlay, R.title?.acAfterPlay);
console.log('walk #3', JSON.stringify({ ...R.walkToHedgegate, trace: R.walkToHedgegate?.trace?.length }));
console.log('sprint', JSON.stringify({ ...R.sprintSpine, trace: R.sprintSpine?.trace?.length }));
console.log('rest farHits', R.restHint?.farHits);
console.log('rest mid', R.restHint?.midSunAwayFromLamp);
for (const [tag, v] of Object.entries(R.viewports || {})) {
  const last = v.cam?.at?.(-1) || v.cam?.[v.cam.length - 1];
  console.log('cam', tag, JSON.stringify(v.cam), 'overlaps', v.overlaps);
}
console.log('westLane keys', Object.entries(R.westLane || {}).map(([k, v]) => [k, v.state, v.minMeter, v.nonSunCount]));
console.log('Wrote', outFile);
await b.close();
