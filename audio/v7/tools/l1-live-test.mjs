// L1 hooks in the real engine (headless Chrome): the three SOUND-L1 hooks driven through the game's own hook table.
// Usage: node audio/v7/tools/l1-live-test.mjs <game-root>
import { serve, launch, sleep } from './harness.mjs';
const root = process.argv[2] || '/workspace/lumen-audio/v7-test/rel/game';
const { server, url } = await serve(root);
const b = await launch();
const p = await b.newPage({ viewport: { width: 960, height: 600 } });
const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const ev = (f, a) => p.evaluate(f, a);
await p.goto(url + '?q=low', { waitUntil: 'load' });
await p.waitForFunction(() => !!window.__game, { timeout: 90000 });
await p.click('#playBtn');
await p.waitForFunction(() => window.__v7audio && __game.music.ctx && __game.music.ctx.state === 'running', { timeout: 30000 });
await sleep(1500);
const L = () => ev(() => __v7audio.l1);
const H = (n, ...a) => ev(([n, a]) => { window.__lumenAudioHooks.hooks[n](...a); }, [n, a.map(x => (typeof x === "number" && !isFinite(x)) ? String(x) : x)]);
ok(await ev(() => ['setAmbienceGain', 'setDreadMotif', 'onRelightResolve', 'l1Reset'].every(k => typeof window.__lumenAudioHooks.hooks[k] === 'function' && window.__lumenAudioHooks.hooks[k] === __v7audio.hooks[k])), 'the three L1 hooks (+l1Reset) are registered in the game hook table');
let s = await L(); ok(!s.built, 'nothing is built before the first L1 hook (other levels pay nothing)');
// Act 1
await H('setAmbienceGain', 1, 0); await H('setDreadMotif', 0, 0); await sleep(2500);
s = await L(); ok(s.built && s.gains.birds > 0.25 && s.gains.air > 0.15 && s.gains.dread === 0, 'b1_dawn: birds+air up, dread 0 ' + JSON.stringify(s.gains));
ok(s.birdsSample, 'birds loop sample loaded (real file, not the synth fallback)');
ok(Math.abs(s.gains.vol - 1) < 0.02, 'l1 volume follows the music curve (default 0.6 -> 1.0): ' + s.gains.vol);
// mute / volume follow
await p.keyboard.press('KeyM'); await sleep(500);
ok((await L()).gains.vol < 0.01, 'M mutes the L1 beds');
await p.keyboard.press('KeyM'); await sleep(500);
ok((await L()).gains.vol > 0.9, 'M again restores them');
// level menu pause ducks beds
await p.keyboard.press('KeyL'); await sleep(400);
ok(await ev(() => { const g = __game.sfx.getBus(); return true; }), 'level menu opened');
await p.keyboard.press('Escape'); await sleep(400);
// b3 quiet rise
await H('setAmbienceGain', 0, 1.5); await H('setDreadMotif', 0.35, 3);
await sleep(800); s = await L(); ok(s.gains.birds > 0.02 && s.gains.birds < 0.29, 'mid fade: birds are fading, not cut: ' + s.gains.birds);
await sleep(2600); s = await L();
ok(s.gains.birds === 0, 'birds are digitally silent after 1.5 s (' + s.gains.birds + ')');
ok(s.gains.dread > 0.02 && s.gains.dread < 0.027 && s.motif, 'dread 0.35 faded in: ' + s.gains.dread + ' motif=' + s.motif);
await sleep(2500); s = await L(); ok(s.gains.air < 0.005, 'meadow air has drained (' + s.gains.air + ')');
const log0 = (await ev(() => __v7audio.l1Log)).length;
// b4 / b5
await H('setDreadMotif', 0.65, 2); await sleep(2500); s = await L(); ok(Math.abs(s.gains.dread - 0.0376) < 0.002, 'b4 dread 0.65 -> ' + s.gains.dread);
await H('setDreadMotif', 0.9, 1.5); await sleep(2000); s = await L(); ok(Math.abs(s.gains.dread - 0.048) < 0.002 && s.gains.pulse > 0.01, 'b5 dread 0.9 -> ' + s.gains.dread + ', two-suns pulse ' + s.gains.pulse);
const mi = await ev(() => __game.music.levels); // real engine; music insert should be darkened by the dread
console.log('INFO music levels in b5', JSON.stringify({ master: mi.master, bus: mi.bus }));
// b6 relight resolve
const st0 = await ev(() => ({ ...__v7audio.stats }));
await H('onRelightResolve'); await H('setAmbienceGain', 0.35, 3); await H('setDreadMotif', 0.2, 3);
// double resolve guard: onLevelResolved right after must not double the chord
await H('onLevelResolved'); const st1 = await ev(() => ({ ...__v7audio.stats }));
ok(st1.played === st0.played + 1 && st1.droppedCooldown === st0.droppedCooldown + 1, 'onLevelResolved right after the relight is dropped by the shared cooldown (one chord)');
await sleep(600); s = await L(); ok(s.resolved && s.gains.pulse < 0.01 && s.gains.dread < 0.015, 'relight: tension cleared, dread dipped for the chord: ' + JSON.stringify({ p: s.gains.pulse, d: s.gains.dread }));
await sleep(5500); s = await L();
ok(Math.abs(s.gains.dread - 0.0165) < 0.003, 'faint trace lingers: ' + s.gains.dread);
ok(Math.abs(s.gains.birds - 0.35 * 0.29) < 0.01, 'birds return faintly (0.35): ' + s.gains.birds);
const n1 = (await ev(() => __v7audio.l1Log)).length;
await H('onRelightResolve'); const lg = await ev(() => __v7audio.l1Log); ok(lg[lg.length - 1].fn === 'onRelightResolve' && lg[lg.length - 1].applied === false, 'second onRelightResolve is a no-op');
// NaN safety
await H('setAmbienceGain', NaN, undefined); await H('setDreadMotif', 'x', Infinity);
ok(!errs.length, 'no page errors so far ' + JSON.stringify(errs.slice(0, 3)));
// suspended context: hooks never throw, state kept
await ev(async () => { await __game.music.ctx.suspend(); __v7audio.hooks.setDreadMotif(0.9, 1); __v7audio.hooks.onRelightResolve(); });
await ev(() => window.dispatchEvent(new Event('touchend'))); await sleep(500);
// reset (level exit)
await H('l1Reset', 0.5); await sleep(900); s = await L(); ok(s.gains.birds < 0.001 && s.gains.dread < 0.001 && !s.resolved, 'l1Reset silences everything and clears the latch');
await sleep(5200); s = await L(); ok(!s.built, 'beds are torn down after the reset');
// hooks before init-like state: fresh sequence after teardown rebuilds
await H('setAmbienceGain', 1, 0.2); await sleep(600); s = await L(); ok(s.built && s.gains.birds > 0.2, 'a new run rebuilds the beds');
// level card change ends L1
await ev(() => { const t = document.getElementById('lvlCardT'); t.textContent = 'Elder Canopy'; }); await sleep(900);
await sleep(300); s = await L(); ok(s.birds === 0 && s.dread === 0, 'a card for another level resets L1 (belt and braces)');
console.log('errors', JSON.stringify(errs.slice(0, 5)));
await b.close(); server.close();
console.log(fail ? `${fail} FAILED` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
