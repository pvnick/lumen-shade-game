// Live end-to-end check in headless Chrome: unlock, UI cues, level-menu pause, spam guards, fast-forward, suspend/visibility recovery.
// Usage: node audio/v7/tools/live-test.mjs <game-root>   (a copy of game/ with the audio/v7 under test)
import { serve, launch, sleep } from './harness.mjs';
const root = process.argv[2] || '/workspace/lumen-audio/v7-test/rel/game';
const { server, url } = await serve(root);
const b = await launch();
const p = await b.newPage({ viewport: { width: 960, height: 600 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const ev = f => p.evaluate(f);
await p.goto(url + '?q=low', { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__game, { timeout: 90000 });
await p.click('#playBtn');
await p.waitForFunction(() => window.__v7audio && __game.music.ctx && __game.music.ctx.state === 'running', { timeout: 30000 });
await sleep(1500);
const st = () => ev(() => ({ ...__v7audio.stats }));
let s0 = await st(); ok(s0.played >= 1, 'Play click gets a UI confirm cue (played=' + s0.played + ')');
// level menu with L: open cue + beds paused
await p.keyboard.press('KeyL'); await sleep(300);
let s1 = await st(); ok(s1.played === s0.played + 1, 'menu open = exactly one cue');
await p.keyboard.press('Escape'); await sleep(300);
let s2 = await st(); ok(s2.played === s1.played + 1, 'menu close = exactly one cue');
// mute toggle
await p.keyboard.press('KeyM'); await sleep(250); await p.keyboard.press('KeyM'); await sleep(250);
let s3 = await st(); ok(s3.played === s2.played + 2, 'M twice = two cues (mute then unmute): +' + (s3.played - s2.played));
// volume spam
for (let i = 0; i < 6; i++) await p.keyboard.press('Equal');
await sleep(300);
let s4 = await st(); ok(s4.played - s3.played >= 1 && s4.played - s3.played <= 3, 'six quick "=" presses are rate limited: +' + (s4.played - s3.played));
// spam guard on telegraphs
await sleep(3600);
const before = await st();
await ev(() => { for (let i = 0; i < 20; i++) __v7audio.hooks.onMoverTelegraph('wall', [1, 0, 0], 1.0, 'louvre'); });
const after = await st();
ok(after.played === before.played + 1 && after.droppedCooldown === before.droppedCooldown + 19, 'louvre x20 plays once, drops 19 (played+' + (after.played - before.played) + ', cooldown+' + (after.droppedCooldown - before.droppedCooldown) + ')');
// fast forward suppression
await ev(() => __v7audio.hooks.setFastForward(true));
const f0 = await st();
await ev(() => { __v7audio.hooks.onMoverTelegraph('wall', [0, 0, 1], 2.8, 'bough-creak'); __v7audio.hooks.onMoverTelegraph('wall', [0, 0, 1], 2.8, 'orrery'); });
const f1 = await st(); ok(f1.droppedFastForward === f0.droppedFastForward + 2, 'bough-creak and orrery are silent during fast-forward');
await ev(() => __v7audio.hooks.setFastForward(false));
// suspended context: one-shots dropped, tap resumes
const c0 = await st();
await ev(async () => { await __game.music.ctx.suspend(); const h = __v7audio.hooks; for (const k of ['cloud', 'tide-swell', 'blacktwin', 'islet', 'front']) h.onMoverTelegraph('wall', [0, 0, 1], 2.8, k); h.setTimeToDark(2.0); });
const c1 = await st(); ok(c1.droppedSuspended >= c0.droppedSuspended + 5, 'five telegraphs dropped while the context is suspended (+' + (c1.droppedSuspended - c0.droppedSuspended) + ')');
await ev(() => __v7audio.hooks.setTimeToDark(Infinity));
await ev(() => window.dispatchEvent(new Event('touchend')));
await sleep(400);
ok((await ev(() => __game.music.ctx.state)) === 'running', 'a tap (touchend) resumes a suspended context');
// hidden / shown
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(500);
ok((await ev(() => __game.music.ctx.state)) === 'suspended', 'tab hidden suspends audio (no stuck beds)');
await ev(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(600);
ok((await ev(() => __game.music.ctx.state)) === 'running', 'tab shown resumes audio');
const lv = await ev(() => __game.music.levels); ok(lv.master > 0 && lv.bus > 0, 'music master/bus intact after hide/show ' + JSON.stringify({ master: lv.master, bus: lv.bus }));
// mute still works with v7 module present: master 0, sfx bus unaffected
await p.keyboard.press('KeyM'); await sleep(400);
const lm = await ev(() => ({ master: __game.music.levels.master, sfxBus: __game.sfx.busGain })); ok(lm.master < 0.01 && lm.sfxBus === 0.9, 'M mutes music only: ' + JSON.stringify(lm));
await p.keyboard.press('KeyM'); await sleep(300);
// shade muffling still wired
await ev(() => { const m = __game.music, u = m.update.bind(m); m.__u = u; m.update = (d, sh, dr, stt) => u(d, 1, 0.5, stt); }); await sleep(2000);
const sh = await ev(() => __game.music.levels); ok(sh.bus < 0.4 && sh.lowpassHz < 900, 'shade muffling: ' + JSON.stringify({ bus: sh.bus, lowpassHz: sh.lowpassHz }));
console.log('page errors:', errs.filter(e => !/favicon/.test(e)).slice(0, 5));
await b.close(); server.close();
process.exit(fail ? 1 : 0);
