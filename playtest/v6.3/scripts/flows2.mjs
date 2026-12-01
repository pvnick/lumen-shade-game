// Lamp loops through full day/night cycles, level switch mid-wait, Prism Hollow adversarial, known-issue rechecks, onboarding.
import { open, shot } from './lib.mjs';
const only = process.argv[2];
const { b, p, errs } = await open('?capture&q=low', { w: 1280, h: 720 });
await p.waitForFunction('window.__game.frame');
const F = (n = 1, draw = false) => p.evaluate((n, d) => __game.frame(n, d), n, draw);
const log = (n, v) => console.log(n, JSON.stringify(v));
const enter = l => p.evaluate(l => { __game.startGame(l); __game.frame(2, false); }, l);
const key = async k => { await p.keyboard.down(k); await F(1); await p.keyboard.up(k); await F(1); };
const T = {
  // stand still at the entrance for the 9 s the intro card is on screen: does Foto lose light while the player reads?
  async idleCard() { const o = {}; for (const l of [1, 2, 3, 4, 5]) { await enter(l); o['L' + l] = await p.evaluate(() => { const G = __game, st = {}; let minM = 100; for (let i = 0; i < 30 * 9; i++) { G.frame(1, false); st[G.status] = (st[G.status] || 0) + 1; minM = Math.min(minM, G.meter); } return { minM: +minM.toFixed(0), cardStill: !document.getElementById('lvlCard').classList.contains('hidden'), statusFrames: st, state: G.state, deaths: G.deaths }; }); } log('idleCard', o); },
  async lampLoops() { const o = {};
    for (const l of [1, 2, 3, 4, 5]) { const lamps = await p.evaluate(l => { __game.startGame(l); return __game.world.lamps.length; }, l);
      for (let k = 0; k < lamps; k++) { await p.evaluate((l, k) => { const G = __game; G.startGame(l); const L = G.world.lamps[k], ro = L.respawn || [1.6, 1.6]; G.teleport(L.pos.x + ro[0], L.pos.y + 0.05, L.pos.z + ro[1]); G.frame(3, false); }, l, k);
        await key('KeyE');
        const r = await p.evaluate(() => { const G = __game, w = G.world, CYC = w.day + w.night; let minM = 100, waitFrames = 0, stops = 0, prevW = G.waiting, d0 = G.deaths, f = 0, states = new Set(), prompts = new Set(), moved = 0; const p0 = G.P.pos.clone();
          for (let i = 0; i < 30 * CYC * 3 / 12 + 30 * 20; i++) { G.frame(1, false); f++; minM = Math.min(minM, G.meter); if (G.waiting) waitFrames++; if (prevW && !G.waiting) stops++; prevW = G.waiting; states.add(G.state); prompts.add(document.getElementById('prompt').textContent); moved = Math.max(moved, G.P.pos.distanceTo(p0)); if (!G.waiting && G.state === 'play' && i % 30 === 0) { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); } }
          return { lamp: G.checkpoint, cyclesApprox: +(G.f).toFixed(2), minM: +minM.toFixed(1), deaths: G.deaths - d0, autoStops: stops, waitPct: +(100 * waitFrames / f).toFixed(0), states: [...states], moved: +moved.toFixed(2), prompts: [...prompts].slice(0, 5) }; });
        o[`L${l}_lamp${k}`] = r;
        await p.evaluate(() => { __game.setTime(1.1); __game.frame(1); }); await shot(p, `lamp_night_L${l}_${k}`); }
    } log('lampLoops', o); },
  async switchMidAction() { const o = {};
    await enter(2); await p.evaluate(() => { const G = __game, L = G.world.lamps[0]; G.teleport(L.pos.x + 0.2, L.pos.y, L.pos.z + 1.6); G.frame(3, false); }); await key('KeyE'); o.waitingBefore = await p.evaluate(() => __game.waiting);
    await key('KeyL'); let btns = await p.$$('#levelList button'); await btns[3].click(); await F(3); o.afterSwitch = await p.evaluate(() => ({ lvl: __game.level, waiting: __game.waiting, f: +__game.f.toFixed(3), state: __game.state }));
    await key('Space'); await F(5); await key('KeyL'); btns = await p.$$('#levelList button'); await btns[5].click(); await F(3); o.midAir = await p.evaluate(() => ({ lvl: __game.level, y: __game.P.pos.y, vy: __game.P.vel.y, state: __game.state }));
    await p.evaluate(() => __game.die()); await F(10); await p.evaluate(() => __game.startGame(4)); await F(40); o.switchWhileDead = await p.evaluate(() => ({ lvl: __game.level, state: __game.state, pos: [__game.P.pos.x, __game.P.pos.z].map(v => +v.toFixed(1)), deaths: __game.deaths }));
    log('switchMidAction', o); },
  async prism() { const o = {}; await enter(3);
    o.combos = await p.evaluate(() => { const G = __game, w = G.world, out = {};
      for (let a = 0; a < 4; a++) for (let c = 0; c < 4; c++) { let open = 0, lit = 0, n = 0; for (let f = 0.05; f < 0.95; f += 0.01) { G.setTime(f); G.K.setSunAt(G.clockT); w.sw[0] = a; w.sw[1] = c; w.def.apply(w, G.K, G.clockT, true); n++; if (w.doorOpen) open++; if (w.eyeLit) lit++; } if (open) out[`eye${a}_prism${c}`] = { doorOpenPct: Math.round(100 * open / n), eyeLitPct: Math.round(100 * lit / n) }; }
      return out; });
    o.doorClose = await p.evaluate(() => { const G = __game, w = G.world; G.startGame(3); G.setTime(0.5); w.sw[0] = 0; w.sw[1] = 1; G.frame(30, false); const open = w.doorOpen; const d = w.nav.nodes.find(n => /D/.test(n.name)); G.teleport(d.p[0], 0, d.p[2]); G.frame(3, false); w.sw[1] = 2; G.frame(40, false); return { wasOpen: open, closedNow: !w.doorOpen, pos: [G.P.pos.x, G.P.pos.z].map(v => +v.toFixed(2)), door: d.p, doorVisualA: +w.door.a.toFixed(2), state: G.state }; });
    o.doorSync = await p.evaluate(() => { const G = __game, w = G.world; G.startGame(3); G.setTime(0.5); w.sw[0] = 0; w.sw[1] = 1; G.frame(1, false); return { collisionOpen: w.doorOpen, meshA: +w.door.a.toFixed(2), meshY: +w.door.mesh.position.y.toFixed(2) }; });
    await p.evaluate(() => { const G = __game, w = G.world; G.startGame(3); G.setTime(0.45); w.sw[0] = 0; w.sw[1] = 1; const pn = w.nav.nodes.find(n => /P/.test(n.name)); G.teleport(pn.p[0] - 3, 0, pn.p[2]); G.yaw = -Math.PI / 2; G.pitch = 0.5; G.frame(40); }); await shot(p, 'prism_beam_to_lock');
    await p.evaluate(() => { const G = __game, w = G.world; const d = w.nav.nodes.find(n => /\(1,7\)/.test(n.name)); G.teleport(d.p[0], 0, d.p[2]); G.yaw = 0; G.frame(10); }); await shot(p, 'prism_west_tunnel');
    o.sprint = await p.evaluate(() => { const G = __game, w = G.world, nav = w.nav; G.startGame(3); G.setTime(0.4); w.sw[0] = 0; w.sw[1] = 1; G.frame(2, false); const path = ['(5,4)P', '(4,4)', '(3,4)', '(2,4)', '(1,4)', '(1,5)', '(1,6)', '(1,7)', '(1,8)', '(1,9)', '(2,9)', '(3,9)', '(4,9)', '(5,9)', '(5,10)D', '(5,11)G'];
      const pts = path.map(n => nav.nodes.find(x => x.name === n)).filter(Boolean).map(n => n.p); G.teleport(pts[0][0] + 1.2, 0, pts[0][2]); let minM = 100, fr = 0;
      for (const [tx, , tz] of pts.slice(1)) { for (let i = 0; i < 200; i++) { const dx = tx - G.P.pos.x, dz = tz - G.P.pos.z; if (Math.hypot(dx, dz) < 0.8 || G.state !== 'play') break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.keys.ShiftLeft = true; G.frame(1, false); fr++; minM = Math.min(minM, G.meter); } }
      G.keys.KeyW = G.keys.ShiftLeft = false; G.frame(5, false); return { nodes: pts.length, names: nav.nodes.map(n => n.name).join(' ').slice(0, 300), state: G.state, minM: +minM.toFixed(0), secs: +(fr / 30).toFixed(1) }; });
    log('prism', o); },
  async knownRecheck() { const o = {};
    await enter(2); o.canopyWait = await p.evaluate(() => { const G = __game, L = G.world.lamps[1]; G.teleport(L.pos.x - 0.2, L.pos.y, L.pos.z + 1.6); G.setTime(0.38); G.frame(3, false); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); G.frame(1, false); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); const w0 = G.waiting; let stopF = null; for (let i = 0; i < 30 * 30; i++) { G.frame(1, false); if (!G.waiting) { stopF = +G.f.toFixed(3); break; } } return { waitStarted: w0, stoppedAt: stopF, hint: document.getElementById('hint').textContent }; });
    await enter(4); o.sundialNight = await p.evaluate(() => { const G = __game, out = []; for (const f of [0.9, 0.99, 1.05, 1.15, 1.24]) { G.setTime(f); G.frame(3, false); out.push([f, document.getElementById('evLine').textContent, document.getElementById('clock').textContent]); } return out; });
    await enter(4); o.playTime = await p.evaluate(() => { const G = __game; G.frame(300, false); G.die(); G.frame(60, false); const w = G.world; G.teleport(w.goal.x, w.goal.y, w.goal.z); G.frame(3, false); return document.getElementById('lvlDoneX').textContent; });
    log('knownRecheck', o); },
  async onboarding() { await p.evaluate(() => { localStorage.clear(); location.reload(); }); await p.waitForFunction('window.__game && window.__game.frame'); await F(3, true); await shot(p, 'onboard_title');
    await p.click('#playBtn'); await F(3, true); await shot(p, 'onboard_card'); const s = await p.evaluate(() => ({ lvl: __game.level, hint: document.getElementById('hint').textContent, ev: document.getElementById('evLine').textContent }));
    await F(30 * 10, false); await F(1, true); await shot(p, 'onboard_10s'); const s2 = await p.evaluate(() => ({ card: !document.getElementById('lvlCard').classList.contains('hidden'), hint: document.getElementById('hint').textContent, ev: document.getElementById('evLine').textContent, prompt: document.getElementById('prompt').textContent, f: __game.f, meter: __game.meter, status: __game.status }));
    log('onboarding', { s, s2 }); },
};
for (const [n, fn] of Object.entries(T)) { if (only && !only.split(',').includes(n)) continue; try { await fn(); } catch (e) { log(n, 'EXC ' + e.message); } }
console.log('ERRS', JSON.stringify(errs.slice(0, 10))); await b.close();
