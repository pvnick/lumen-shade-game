// Retest of live v7.0.2 · c420fff claims on L1 only.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v702';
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
  const wrap = (Orig, name) => {
    if (!Orig) return;
    window[name] = function (...a) {
      const c = new Orig(...a);
      window.__ac.n++;
      window.__ac.states.push([performance.now() | 0, c.state]);
      return c;
    };
    window[name].prototype = Orig.prototype;
  };
  wrap(window.AudioContext, 'AudioContext');
  wrap(window.webkitAudioContext, 'webkitAudioContext');
};

const geoFn = () => {
  const r = id => {
    const e = document.getElementById(id);
    if (!e) return null;
    const c = getComputedStyle(e), q = e.getBoundingClientRect();
    const vis = q.width > 0 && q.height > 0 && c.display !== 'none' && c.visibility !== 'hidden' && !e.classList.contains('hidden') && parseFloat(c.opacity) !== 0;
    return { text: (e.textContent || '').trim().slice(0, 140), vis, className: e.className, rect: [q.x, q.y, q.width, q.height].map(v => +v.toFixed(1)), bg: c.backgroundColor, top: c.top, left: c.left, opacity: c.opacity, fs: c.fontSize };
  };
  const ids = ['goalCallout', 'hint', 'prompt', 'dist', 'musicLbl', 'music', 'qual', 'ver', 'hudBottom', 'lvlCard', 'lvlToast', 'status', 'meterWrap', 'meter', 'sunDial', 'evLine', 'clock', 'tRestart', 'tQual', 'tMenu', 'tJump', 'tSprint', 'tRest', 'tUse', 'muteBtn', 'dead', 'deadText'];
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
    return { id, e, r, top: +r.y.toFixed(1) };
  };
  const overlaps = (A, B) => {
    if (A.e.contains(B.e) || B.e.contains(A.e)) return false;
    const ox = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
    const oy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
    return ox > 1 && oy > 1 ? [+ox.toFixed(1), +oy.toFixed(1)] : false;
  };
  const tBoxes = touchIds.map(getVisBox).filter(Boolean);
  const hBoxes = hudIds.map(getVisBox).filter(Boolean);
  const out = [];
  for (const a of tBoxes) for (const h of hBoxes) { const o = overlaps(a, h); if (o) out.push({ pair: `${a.id}~${h.id}`, wh: o, a: [a.r.x, a.r.y, a.r.width, a.r.height].map(v => +v.toFixed(1)), b: [h.r.x, h.r.y, h.r.width, h.r.height].map(v => +v.toFixed(1)) }); }
  for (let i = 0; i < tBoxes.length; i++) for (let j = i + 1; j < tBoxes.length; j++) { const o = overlaps(tBoxes[i], tBoxes[j]); if (o) out.push({ pair: `${tBoxes[i].id}~${tBoxes[j].id}`, wh: o }); }
  for (let i = 0; i < hBoxes.length; i++) for (let j = i + 1; j < hBoxes.length; j++) { const o = overlaps(hBoxes[i], hBoxes[j]); if (o) out.push({ pair: `${hBoxes[i].id}~${hBoxes[j].id}`, wh: o }); }
  return out;
};

const deadVis = () => {
  const d = document.getElementById('dead');
  const cs = d && getComputedStyle(d);
  const rec = d ? d.getBoundingClientRect() : null;
  const re = document.getElementById('rekindle') || document.querySelector('#dead button, #dead .btn, #dead [data-act], button#respawnBtn');
  const hidden = !d || d.classList.contains('hidden') || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0 || rec.width <= 0;
  return {
    state: window.__game?.state,
    cause: window.__game?.deathCause || null,
    cls: d?.className,
    display: cs?.display,
    opacity: cs?.opacity,
    vis: cs?.visibility,
    shown: !hidden,
    text: (d?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200),
    rect: rec ? [rec.x, rec.y, rec.width, rec.height].map(v => +v.toFixed(1)) : null,
    rekindle: re ? { id: re.id, text: (re.textContent || '').trim().slice(0, 40), rect: (() => { const r = re.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1)); })() } : null,
    hint: (document.getElementById('hint')?.textContent || '').trim().slice(0, 180),
    prompt: (document.getElementById('prompt')?.textContent || '').trim().slice(0, 120),
    pos: window.__game ? [+__game.P.pos.x.toFixed(1), +__game.P.pos.z.toFixed(1)] : null,
    meter: window.__game ? +__game.meter.toFixed(1) : null,
  };
};

const launch = () => puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 0,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});

function attachCons(p) {
  const cons = [];
  p.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 200)));
  p.on('pageerror', e => cons.push('pageerror: ' + String(e).slice(0, 200)));
  return cons;
}

const b = await launch();
const R = { meta: { base: BASE, started: new Date().toISOString() } };

// ---------- A. Stamp + AudioContext before Play (no flags) ----------
{
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  await p.evaluateOnNewDocument(hookAC);
  const cons = attachCons(p);
  await p.goto(BASE+'?v=524acfc', { waitUntil: 'domcontentloaded', timeout: 180000 });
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
  // levels menu stamp
  let levelsStamp = null;
  try {
    await p.click('#levelsBtn');
    await wait(800);
    levelsStamp = await p.evaluate(() => ({
      ver: document.getElementById('ver')?.textContent,
      verLevels: document.getElementById('verLevels')?.textContent,
      titleText: (document.getElementById('levels')?.textContent || document.getElementById('lvls')?.textContent || '').slice(0, 80),
      visibleStamp: [...document.querySelectorAll('#levels #ver, #verLevels, #levels .ver, #lvls #ver')].map(e => e.textContent),
      allVer: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent),
    }));
    await p.screenshot({ path: path.join(SHOTS, 'title_levels.png') });
    // close levels if possible
    await p.evaluate(() => { document.getElementById('levelsClose')?.click(); document.getElementById('lvls')?.classList.add('hidden'); });
    await wait(300);
  } catch (e) { levelsStamp = { err: String(e) }; }
  await p.click('#playBtn');
  await wait(3000);
  const afterPlay = await p.evaluate(() => ({
    ac: window.__ac.n,
    acStates: window.__ac.states,
    state: __game.state,
    level: __game.level,
    stamp: ['ver', 'verStart', 'verLevels', 'verDone'].map(i => document.getElementById(i)?.textContent),
    hudVer: document.getElementById('ver')?.textContent,
  }));
  await p.screenshot({ path: path.join(SHOTS, 'title_after_play.png') });
  R.title = {
    early, beforePlay, afterPlay, levelsStamp,
    acBeforePlay: beforePlay.ac,
    acAfterPlay: afterPlay.ac,
    audioConsole: cons.filter(c => /AudioContext|autoplay/i.test(c)),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 12),
  };
  console.log('STAMP title', JSON.stringify(beforePlay.stamp), 'levels', JSON.stringify(levelsStamp), 'hud', afterPlay.hudVer);
  console.log('AC before/after Play', beforePlay.ac, afterPlay.ac);
  await p.close();
}

// ---------- B. Visual + camera + HUD + cottage + Foto (full render, ?v=524acfc&capture) ----------
R.viewports = {};
for (const [tag, vp, mob] of VPS) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const cons = attachCons(p);
  const q = mob ? 'mobile' : 'high';
  await p.goto(BASE + `?v=524acfc&capture&autoplay&level=1&q=${q}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });

  // catch toast immediately after hideCard
  await p.evaluate(() => { try { __game.hideCard(); } catch (e) {} });
  await p.evaluate(() => __game.frame(8, true));
  const hudEarly = await p.evaluate(geoFn);
  const overlapsEarly = await p.evaluate(overlapFn);
  const stampEarly = await p.evaluate(() => ({
    ver: document.getElementById('ver')?.textContent,
    f: __game.f, z: +__game.P.pos.z.toFixed(2), status: __game.status, meter: +__game.meter.toFixed(1),
    toast: document.getElementById('lvlToast')?.textContent,
    toastClass: document.getElementById('lvlToast')?.className,
    toastTop: getComputedStyle(document.getElementById('lvlToast')).top,
    goalTop: document.getElementById('goalCallout') ? getComputedStyle(document.getElementById('goalCallout')).top : null,
  }));
  await p.screenshot({ path: path.join(SHOTS, `start_${tag}.png`) });

  // camera over frames at spawn
  const cam = await p.evaluate(() => {
    const G = __game, out = [];
    // reset to spawn
    try { G.enter(1); G.hideCard(); } catch (e) {}
    for (const n of [1, 30, 120, 300]) {
      G.frame(n === 1 ? 1 : n - (out.at(-1)?.n || 0), false);
      const c = G.cam.pos, P = G.P.pos;
      out.push({ n, dist: +Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z).toFixed(2), want: G.cam.dist, fotoY: +P.y.toFixed(2), camY: +c.y.toFixed(2) });
    }
    G.frame(1, true);
    return out;
  });
  await p.screenshot({ path: path.join(SHOTS, `start_held_${tag}.png`) });

  // force-show toast + goal (layout check of claimed 216 / 252)
  const forced = await p.evaluate(() => {
    const toast = document.getElementById('lvlToast');
    const goal = document.getElementById('goalCallout');
    if (toast) {
      toast.textContent = 'Level 1 · Tutorial · First Light';
      toast.classList.remove('hidden');
      toast.style.opacity = '1';
    }
    if (goal) {
      goal.classList.remove('hidden');
      goal.style.opacity = '1';
    }
  });
  await p.evaluate(() => __game.frame(2, true));
  const hudForced = await p.evaluate(geoFn);
  const overlapsForced = await p.evaluate(overlapFn);
  await p.screenshot({ path: path.join(SHOTS, `toast_forced_${tag}.png`) });

  // cottage look: from near the known cottage at ~20986, z~3, and from start looking west
  const cottage = await p.evaluate(() => {
    const G = __game, P = G.P;
    const samples = [];
    const ys = [];
    const tryGround = (x, z) => {
      let y = null;
      try { y = G.findGround ? G.findGround(x, z) : null; } catch (e) {}
      return y;
    };
    for (let x = 20980; x <= 20994; x += 1) {
      for (let z = -2; z <= 12; z += 1) {
        const y = tryGround(x, z);
        if (y != null) ys.push({ x, z, y: +(+y).toFixed(2) });
      }
    }
    // look from start toward cottage (west / -x)
    G.enter(1); G.hideCard();
    G.teleport(21000, 0.05, 4);
    P.vel.set(0, 0, 0);
    G.yaw = Math.PI / 2; // face -x? atan2(-dx,-dz): to look at x=20986 from 21000, dx=-14, dz=0, yaw=atan2(14,0)=PI/2
    G.cam.yaw = G.yaw;
    G.frame(40, true);
    return {
      groundSamples: ys.filter(s => Math.abs(s.y) > 0.05).slice(0, 80),
      groundAll: ys.slice(0, 5),
      groundMaxY: ys.length ? Math.max(...ys.map(s => s.y)) : null,
      groundMinY: ys.length ? Math.min(...ys.map(s => s.y)) : null,
      knoll: ys.filter(s => s.y > 0.3),
      pos: [+P.pos.x.toFixed(1), +P.pos.y.toFixed(2), +P.pos.z.toFixed(1)],
      cam: G.cam.pos ? [+G.cam.pos.x.toFixed(1), +G.cam.pos.y.toFixed(2), +G.cam.pos.z.toFixed(2)] : null,
    };
  });
  await p.screenshot({ path: path.join(SHOTS, `cottage_from_start_${tag}.png`) });

  // closer cottage shot
  await p.evaluate(() => {
    const G = __game, P = G.P;
    G.teleport(20993, 0.05, 8);
    P.vel.set(0, 0, 0);
    G.yaw = Math.PI / 2 + 0.4;
    if (G.cam) G.cam.yaw = G.yaw;
    G.frame(40, true);
    return { pos: [P.pos.x, P.pos.y, P.pos.z] };
  });
  await p.screenshot({ path: path.join(SHOTS, `cottage_close_${tag}.png`) });

  R.viewports[tag] = {
    cam, hudEarly, overlapsEarly, stampEarly, hudForced, overlapsForced, cottage,
    audioConsole: cons.filter(c => /AudioContext|autoplay/i.test(c)).slice(0, 12),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 12),
  };
  const toast = hudEarly.lvlToast || {};
  const goal = hudEarly.goalCallout || {};
  const tF = hudForced.lvlToast || {};
  const gF = hudForced.goalCallout || {};
  console.log('VP', tag, 'ver', stampEarly.ver, 'cam', JSON.stringify(cam),
    'toastEarly', toast.vis, toast.rect, 'topCSS', stampEarly.toastTop,
    'goalEarly', goal.vis, goal.rect, 'topCSS', stampEarly.goalTop,
    'forced toast', tF.rect, 'goal', gF.rect,
    'ovEarly', (overlapsEarly || []).map(o => o.pair || o),
    'ovForced', (overlapsForced || []).map(o => o.pair || o));
  await p.close();
}

// ---------- C. Death panel, rekindle inputs, auto-rekindle, respawn hint (REAL TIME) ----------
async function forceDeath(p) {
  // Prefer G.die if present; else teleport into a known umbral band and wait.
  const how = await p.evaluate(() => {
    const G = __game;
    try { G.hideCard(); } catch (e) {}
    if (typeof G.die === 'function') { G.die(); return { method: 'die', state: G.state, cause: G.deathCause }; }
    // umbral hedge around z=76
    G.teleport(20990, 0.05, 76);
    G.P.vel.set(0, 0, 0);
    return { method: 'umbral', state: G.state };
  });
  if (how.state === 'dead') return { ...how, waited: 0 };
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) {
    const st = await p.evaluate(() => __game.state);
    if (st === 'dead') return { ...how, waited: Date.now() - t0, state: 'dead' };
    await wait(50);
  }
  return { ...how, waited: Date.now() - t0, state: await p.evaluate(() => __game.state) };
}

async function waitDead(p) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    const st = await p.evaluate(() => __game.state);
    if (st === 'dead') return Date.now() - t0;
    await wait(30);
  }
  return -1;
}

async function pollDead(p, budgetMs, until) {
  const tDeath = Date.now();
  const series = [];
  let firstShown = null;
  let firstPlay = null;
  while (Date.now() - tDeath < budgetMs) {
    const v = await p.evaluate(deadVis);
    const dt = Date.now() - tDeath;
    series.push({ dt, ...v });
    if (v.shown && firstShown == null) firstShown = { dt, ...v };
    if (v.state === 'play' && firstPlay == null) firstPlay = { dt, hint: v.hint, prompt: v.prompt, pos: v.pos };
    if (until && until(v, dt, firstShown, firstPlay)) break;
    await wait(40);
  }
  return { series, firstShown, firstPlay, tDeath };
}

async function freshL1Realtime(vp, mob) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const cons = attachCons(p);
  const q = mob ? 'mobile' : 'high';
  await p.goto(BASE + `?v=524acfc&autoplay&level=1&q=${q}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.state', { timeout: 180000 });
  await p.evaluate(() => { try { __game.hideCard(); } catch (e) {} });
  await wait(200);
  return { p, cons };
}

R.death = {};

// C1: auto-rekindle timing + panel appear time (desktop realtime)
{
  const { p, cons } = await freshL1Realtime({ width: 1280, height: 720 }, false);
  const how = await forceDeath(p);
  console.log('death how', how);
  const poll = await pollDead(p, 8000, (v, dt, shown, play) => !!play);
  if (poll.firstShown) await p.screenshot({ path: path.join(SHOTS, 'dead_panel_first.png') });
  else await p.screenshot({ path: path.join(SHOTS, 'dead_panel_missing.png') });
  // a mid-wait shot if shown
  const mid = poll.series.find(s => s.shown && s.dt >= 500 && s.dt <= 1500);
  R.death.auto = {
    how,
    firstShownDtMs: poll.firstShown?.dt ?? null,
    firstShown: poll.firstShown,
    autoRekindleDtMs: poll.firstPlay?.dt ?? null,
    firstPlay: poll.firstPlay,
    seriesCompact: poll.series.filter((s, i) => i === 0 || s.shown !== poll.series[i - 1].shown || s.state !== poll.series[i - 1].state || i === poll.series.length - 1),
    hintAfter: poll.firstPlay?.hint,
    leverMention: /lever/i.test(poll.firstPlay?.hint || ''),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror') || /AudioContext|autoplay/i.test(c)).slice(0, 12),
  };
  console.log('AUTO panel', poll.firstShown?.dt, 'rekindle', poll.firstPlay?.dt, 'hint', poll.firstPlay?.hint, 'levers', R.death.auto.leverMention);
  if (poll.firstPlay) await p.screenshot({ path: path.join(SHOTS, 'dead_after_autorekindle.png') });
  await p.close();
}

// C2–C4: Space, Enter, tap Rekindle (each on a fresh death; act once panel is shown, before auto)
async function testRekindleInput(name, act) {
  const { p, cons } = await freshL1Realtime({ width: 1280, height: 720 }, false);
  const how = await forceDeath(p);
  const tDeath = Date.now();
  let shownDt = null;
  while (Date.now() - tDeath < 4000) {
    const v = await p.evaluate(deadVis);
    if (v.shown && shownDt == null) {
      shownDt = Date.now() - tDeath;
      await p.screenshot({ path: path.join(SHOTS, `dead_before_${name}.png`) });
      await act(p, v);
      break;
    }
    await wait(40);
  }
  let playDt = null, after = null;
  const tAct = Date.now();
  while (Date.now() - tAct < 2500) {
    const v = await p.evaluate(deadVis);
    if (v.state === 'play') { playDt = Date.now() - tDeath; after = v; break; }
    await wait(40);
  }
  if (after) await p.screenshot({ path: path.join(SHOTS, `dead_after_${name}.png`) });
  const row = {
    how, shownDtMs: shownDt, rekindleDtMs: playDt, latencyFromActMs: playDt != null ? Date.now() && (playDt - (shownDt || 0)) : null,
    after, hint: after?.hint, leverMention: /lever/i.test(after?.hint || ''),
    worked: after?.state === 'play' && playDt != null && playDt < 3500,
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 6),
  };
  // fix latency: from act, not death
  row.latencyFromActMs = playDt != null && shownDt != null ? (Date.now() /* overwritten */) : null;
  await p.close();
  return row;
}

// redo inputs more carefully with act-time
{
  const cases = [
    ['space', async p => { await p.keyboard.press('Space'); }],
    ['enter', async p => { await p.keyboard.press('Enter'); }],
    ['tap', async (p, v) => {
      const r = v.rekindle?.rect;
      if (r && r[2] > 0) {
        await p.mouse.click(r[0] + r[2] / 2, r[1] + r[3] / 2);
      } else {
        // fallback: click center of #dead
        const box = v.rect;
        if (box) await p.mouse.click(box[0] + box[2] / 2, box[1] + box[3] * 0.7);
        else await p.evaluate(() => { document.querySelector('#dead button, #rekindle, #dead .btn')?.click(); });
      }
    }],
  ];
  R.death.inputs = {};
  for (const [name, act] of cases) {
    const { p, cons } = await freshL1Realtime({ width: 1280, height: 720 }, false);
    await forceDeath(p);
    const tDeath = Date.now();
    let shownDt = null, vShown = null;
    while (Date.now() - tDeath < 4000) {
      const v = await p.evaluate(deadVis);
      if (v.shown) { shownDt = Date.now() - tDeath; vShown = v; break; }
      await wait(40);
    }
    const tAct = Date.now();
    if (vShown) {
      await p.screenshot({ path: path.join(SHOTS, `dead_before_${name}.png`) });
      await act(p, vShown);
    }
    let playDt = null, after = null, fromAct = null;
    while (Date.now() - tAct < 2500) {
      const v = await p.evaluate(deadVis);
      if (v.state === 'play') { playDt = Date.now() - tDeath; fromAct = Date.now() - tAct; after = v; break; }
      await wait(30);
    }
    if (after) await p.screenshot({ path: path.join(SHOTS, `dead_after_${name}.png`) });
    R.death.inputs[name] = {
      shownDtMs: shownDt, rekindleFromDeathMs: playDt, rekindleFromActMs: fromAct,
      worked: !!after && after.state === 'play' && fromAct != null && fromAct < 2000,
      hint: after?.hint, leverMention: /lever/i.test(after?.hint || ''),
      pos: after?.pos, rekindleBtn: vShown?.rekindle,
      errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 6),
    };
    console.log('INPUT', name, JSON.stringify(R.death.inputs[name]));
    await p.close();
  }
}

// C5: also a portrait death shot for the panel
{
  const { p } = await freshL1Realtime({ width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true);
  await forceDeath(p);
  const tDeath = Date.now();
  while (Date.now() - tDeath < 2500) {
    const v = await p.evaluate(deadVis);
    if (v.shown) { await p.screenshot({ path: path.join(SHOTS, 'dead_panel_pixel7p.png') }); R.death.portrait = { dt: Date.now() - tDeath, ...v }; break; }
    await wait(40);
  }
  if (!R.death.portrait) { await p.screenshot({ path: path.join(SHOTS, 'dead_panel_pixel7p_missing.png') }); R.death.portrait = await p.evaluate(deadVis); }
  await p.close();
}

// ---------- D. Movement hook checks: walk still reaches hedgegate, respawn hint text via fast ----------
{
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  const cons = attachCons(p);
  await p.goto(BASE + '?v=524acfc&fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.step', { timeout: 180000 });
  R.walkToHedgegate = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.enter(1); G.hideCard();
    G.yaw = Math.PI; G.keys.KeyW = true;
    let minM = 100;
    for (let i = 0; i < 2000; i++) {
      G.step(1 / 60, 1);
      minM = Math.min(minM, G.meter);
      if (G.state !== 'play' || P.pos.z >= 56) break;
    }
    G.keys.KeyW = false;
    return { state: G.state, z: +P.pos.z.toFixed(2), meter: +G.meter.toFixed(1), minMeter: +minM.toFixed(1), statuses: null, aliveAt56: G.state === 'play' && P.pos.z >= 55.5 };
  });
  R.respawnHintFast = await p.evaluate(() => {
    const G = __game, P = G.P;
    G.enter(1); G.hideCard();
    if (typeof G.die === 'function') G.die();
    else { G.teleport(20990, 0.05, 76); for (let i = 0; i < 600 && G.state === 'play'; i++) G.step(1 / 60, 1); }
    const atDeath = { state: G.state, hint: (document.getElementById('hint')?.textContent || ''), dead: (document.getElementById('dead')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220), deadShown: !document.getElementById('dead')?.classList.contains('hidden') };
    // advance death timer if die() doesn't auto
    if (typeof G.respawn === 'function' && G.state === 'dead') G.respawn();
    else { for (let i = 0; i < 600 && G.state === 'dead'; i++) G.step(1 / 60, 1); }
    const after = { state: G.state, hint: (document.getElementById('hint')?.textContent || '').trim(), prompt: (document.getElementById('prompt')?.textContent || '').trim(), pos: [+P.pos.x.toFixed(1), +P.pos.z.toFixed(1)] };
    return { atDeath, after, leverInHint: /lever/i.test(after.hint), leverInDeath: /lever/i.test(atDeath.hint + atDeath.dead) };
  });
  R.movementConsole = {
    audio: cons.filter(c => /AudioContext|autoplay/i.test(c)).slice(0, 20),
    errors: cons.filter(c => c.startsWith('error') || c.startsWith('pageerror')).slice(0, 20),
  };
  console.log('walk', R.walkToHedgegate, 'hint', R.respawnHintFast);
  await p.close();
}

R.meta.finished = new Date().toISOString();
const outFile = path.join(OUT, 'logs', 'retest702.json');
fs.writeFileSync(outFile, JSON.stringify(R, null, 2));
console.log('\n==== SUMMARY ====');
console.log('stamp', R.title?.beforePlay?.stamp, 'hud', R.title?.afterPlay?.hudVer, 'AC', R.title?.acBeforePlay, R.title?.acAfterPlay);
console.log('death auto', R.death?.auto?.firstShownDtMs, R.death?.auto?.autoRekindleDtMs, 'levers', R.death?.auto?.leverMention);
console.log('inputs', JSON.stringify(R.death?.inputs));
console.log('Wrote', outFile);
await b.close();
