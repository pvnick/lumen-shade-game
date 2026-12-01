// Exploratory / adversarial flows through the real key handlers (page.keyboard) in ?capture mode (frames stepped manually).
import { open, shot } from './lib.mjs';
const only = process.argv[2];
const { b, p, errs } = await open('?capture&q=low', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
const F = (n = 1, draw = false) => p.evaluate((n, d) => __game.frame(n, d), n, draw);
const st = () => p.evaluate(() => { const G = __game, P = G.P; return { state: G.state, level: G.level, meter: +G.meter.toFixed(1), status: G.status, f: +G.f.toFixed(3), pos: [+P.pos.x.toFixed(1), +P.pos.y.toFixed(2), +P.pos.z.toFixed(1)], vel: +P.vel.length().toFixed(2), waiting: G.waiting, resting: G.resting, cp: G.checkpoint, deaths: G.deaths,
  menu: !document.getElementById('levels').classList.contains('hidden'), done: !document.getElementById('lvlDone').classList.contains('hidden'), deadUI: !document.getElementById('dead').classList.contains('hidden'), start: !document.getElementById('start').classList.contains('hidden'), card: !document.getElementById('lvlCard').classList.contains('hidden'),
  hint: document.getElementById('hint').textContent, ev: document.getElementById('evLine').textContent, muted: G.music.muted }; });
const key = async (k, hold = 0) => { await p.keyboard.down(k); if (hold) await F(hold); await p.keyboard.up(k); await F(1); };
const R = {}; const log = (name, v) => { R[name] = v; console.log(name, JSON.stringify(v)); };
const enter = lvl => p.evaluate(l => { __game.startGame(l); __game.frame(2, false); }, lvl);
const T = {
  async title() { await p.evaluate(() => __game.frame(5)); await shot(p, 'title'); log('title', await st()); },
  // #1 regression: entering via startGame and dying before any lamp must restart at the entrance
  async checkpointStart() { const o = {}; for (const l of [1, 4]) { await enter(l); o['L' + l + '_cpAfterStart'] = (await st()).cp; await p.evaluate(() => { __game.die(); }); await F(50); const s = await st(); o['L' + l + '_afterDeath'] = { cp: s.cp, pos: s.pos, state: s.state, f: s.f }; } log('checkpointStart', o); },
  // Menu opened while dead in a maze: the 1.1 s respawn timer keeps running behind the menu?
  async menuWhileDead() { await enter(3); await F(5); await p.evaluate(() => __game.die()); await F(3); await key('KeyL'); const a = await st(); await F(60); const s = await st(); await p.evaluate(() => __game.frame(1)); await shot(p, 'menu_while_dead'); log('menuWhileDead', { justAfterL: { state: a.state, menu: a.menu }, after2s: { state: s.state, menu: s.menu, meter: s.meter } });
    // can the player move while the menu is up?
    await p.keyboard.down('KeyW'); await F(30); await p.keyboard.up('KeyW'); const s2 = await st(); log('menuWhileDead_move', { pos0: s.pos, pos1: s2.pos, state: s2.state, menu: s2.menu }); await key('KeyL'); },
  async menuWhileDeadVale() { await enter(0); await F(5); await p.evaluate(() => __game.die()); await F(3); await key('KeyL'); await F(250); const s = await st(); await p.evaluate(() => __game.frame(1)); await shot(p, 'menu_while_dead_vale'); log('menuWhileDeadVale', { state: s.state, menu: s.menu, deadUI: s.deadUI }); await key('KeyL'); },
  // R mid-jump and mid-wait
  async restartMidAction() { await enter(2); await F(5); await key('Space'); await F(6); const a = await st(); await key('KeyR'); const s = await st(); log('restartMidJump', { before: a.pos, after: s.pos, vel: s.vel, state: s.state, f: s.f, card: s.card });
    // R while the level-solved screen is up
    await p.evaluate(() => { const G = __game; G.teleport(G.world.goal.x, G.world.goal.y, G.world.goal.z); }); await F(3); await key('KeyR'); log('restartOnSolved', await st()); },
  // Space queued while dead in the Vale also makes Foto jump on respawn?
  async valeSpaceRespawn() { await enter(0); await F(5); await p.evaluate(() => __game.die()); await F(60); const y0 = (await st()).pos[1]; await key('Space'); await F(4); const s = await st(); log('valeSpaceRespawn', { y0, yAfter: s.pos[1], state: s.state }); },
  // #2 regression: Vale afternoon rest
  async valeRest() { await enter(0); await p.evaluate(() => { const G = __game, L = G.W0lamps[1]; G.teleport(L.pos.x + 1.5, 0, L.pos.z + 1.5); G.setTime(0.7); }); await F(3); await key('KeyE'); await F(3); const a = await st(); await F(400); const c = await st(); log('valeRest', { after3f: { resting: a.resting, f: a.f, hint: a.hint }, after400f: { resting: c.resting, f: c.f } });
    // morning rest attempt: silent?
    await p.evaluate(() => __game.setTime(0.3)); await F(2); await key('KeyE'); await F(2); const m = await st(); log('valeRestMorning', { resting: m.resting, hint: m.hint }); },
  // #3 regression: Canopy Lantern respawn in the Vale
  async canopyLantern() { await enter(0); await p.evaluate(() => { const G = __game, L = G.W0lamps[3]; G.teleport(L.pos.x - 0.2, L.pos.y, L.pos.z - 2.6); }); await F(10); await p.evaluate(() => __game.die()); await F(240); await F(30); const s = await st(); await p.evaluate(() => __game.frame(1)); await shot(p, 'vale_canopy_lantern_respawn'); log('canopyLantern', s); },
  // #10 regression: solved screen -> levels -> close
  async solvedMenu() { await enter(1); await p.evaluate(() => { const G = __game; G.teleport(G.world.goal.x, 0, G.world.goal.z); }); await F(3); await p.click('#lvlDoneLevels'); await F(2); await key('KeyL'); const s = await st(); await p.evaluate(() => __game.frame(1)); await shot(p, 'solved_menu_closed'); log('solvedMenu', { state: s.state, menu: s.menu, done: s.done }); },
  // Escape closes menu: from title?
  async escapeTitle() { await p.evaluate(() => location.reload()); await p.waitForFunction('window.__game && window.__game.frame'); await key('KeyL'); const a = await st(); await key('Escape'); const s = await st(); await key('KeyR'); log('escapeTitle', { openState: a.state, openMenu: a.menu, closed: { state: s.state, menu: s.menu, start: s.start } }); await p.evaluate(() => __game.frame(1)); await shot(p, 'title_after_menu'); },
  // quality toggle spam + mute
  async qualityMute() { await enter(3); const m0 = await p.evaluate(() => ({ ...__game.info(), ...(() => { const r = __game; return {}; })() })); for (let i = 0; i < 20; i++) await key('KeyQ'); const q = await p.evaluate(() => localStorage.getItem('lumenQuality')); await key('KeyQ'); await p.evaluate(() => __game.frame(1)); await shot(p, 'quality_after_spam_' + (await p.evaluate(() => localStorage.getItem('lumenQuality')))); await key('KeyQ');
    await key('KeyM'); const a = await st(); await key('KeyM'); const c = await st(); for (let i = 0; i < 15; i++) await key('Minus'); const v0 = await p.evaluate(() => __game.music.volume); for (let i = 0; i < 15; i++) await key('Equal'); const v1 = await p.evaluate(() => __game.music.volume); log('qualityMute', { q, mutedAfterM: a.muted, hint: a.hint, mutedAfter2M: c.muted, volMin: v0, volMax: v1 }); },
  // resize to odd sizes, snapshot HUD
  async resize() { await enter(4); await F(30); for (const [w, h, n] of [[390, 844, 'portrait'], [320, 240, 'tiny'], [1920, 1080, 'fhd'], [2560, 600, 'ultrawide']]) { await p.setViewport({ width: w, height: h }); await F(2); await p.evaluate(() => __game.frame(1)); await shot(p, 'resize_' + n); } await p.setViewport({ width: 1280, height: 720 }); log('resize', 'ok'); },
  // key mash: random keys for ~2400 frames across levels; look for errors, NaN, inconsistent UI state
  async mash() { const ks = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyE', 'KeyF', 'KeyR', 'KeyL', 'Escape', 'KeyQ', 'KeyM', 'Enter']; let s0 = 7; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647; const bad = [];
    await enter(2); for (let i = 0; i < 600; i++) { const k = ks[Math.floor(rnd() * ks.length)]; if (k === 'KeyQ' && rnd() < 0.8) continue; await p.keyboard.down(k); await F(1 + Math.floor(rnd() * 4)); await p.keyboard.up(k);
      if (rnd() < 0.02) { const btn = await p.$$('#levelList button'); if (btn.length && (await st()).menu) await btn[Math.floor(rnd() * btn.length)].click(); }
      if (i % 25 === 0) { const s = await st(); if (s.pos.some(v => !isFinite(v)) || (s.state === 'paused' && !s.menu) || (s.state === 'play' && s.menu) || (s.state === 'play' && s.deadUI)) bad.push({ i, ...s }); } }
    await p.evaluate(() => __game.frame(1)); await shot(p, 'mash_end'); log('mash', { bad: bad.slice(0, 8), n: bad.length, end: await st() }); },
  // sprint straight through shade at the start of each maze: how long until dark?
  async sprintShade() { const o = {}; for (const l of [1, 2, 3, 4, 5]) { await enter(l); await key('KeyW'); await p.evaluate(() => { __game.teleport(__game.P.pos.x, __game.P.pos.y, __game.P.pos.z); }); const r = await p.evaluate(() => { const G = __game, st = {}; G.keys.KeyW = true; G.keys.ShiftLeft = true; let tdark = null; for (let i = 0; i < 30 * 30; i++) { G.frame(1, false); st[G.status] = (st[G.status] || 0) + 1 / 30; if (i % 15 === 0) G.yaw = G.P.face + Math.PI + (Math.random() - 0.5) * 0.8; if (G.state === 'dead' && tdark === null) tdark = i / 30; } G.keys.KeyW = false; G.keys.ShiftLeft = false; return { tdark, secs: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, +v.toFixed(1)])), deaths: G.deaths }; }); o['L' + l] = r; } log('sprintShade', o); },
  // blur with keys held (#19)
  async blur() { await enter(1); await p.keyboard.down('KeyW'); await F(5); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await F(20); const s = await st(); await p.keyboard.up('KeyW'); log('blur', { vel: s.vel }); },
};
for (const [n, fn] of Object.entries(T)) { if (only && !only.split(',').includes(n)) continue; try { await fn(); } catch (e) { log(n, 'EXC ' + e.message); } }
console.log('ERRS', JSON.stringify(errs.slice(0, 10))); await b.close();
