// L1 state machine in an OfflineAudioContext: hooks before init, resolve/restart sequences, stage building, NaN-free render.
// Usage: node audio/v7/tools/l1-offline-test.mjs <game-root>   (game root must serve audio/v7/demo.html)
import { serve, launch } from './harness.mjs';
const root = process.argv[2] || '/workspace/lumen-audio/v7-test/rel/game';
const { server, url } = await serve(root);
const b = await launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(url + 'audio/v7/demo.html', { waitUntil: 'load' }).catch(() => {});
const out = await p.evaluate(async ({ base }) => {
  const m = await import(base + 'audio/v7/v7audio.js'); const SR = 48000, r = [];
  const chk = (c, msg) => r.push([!!c, msg]);
  m.hooks.setAmbienceGain(1, 1); m.hooks.setDreadMotif(0.65, 2); m.hooks.onRelightResolve();     // all before init
  chk(m.default.l1.resolved && m.default.l1.dread === 0.65, 'pre-init hooks keep state');
  m.hooks.setDreadMotif(0, 0); m.hooks.setAmbienceGain(0, 0); m.hooks.l1Reset();
  m.hooks.setAmbienceGain(1, 1); m.hooks.setDreadMotif(0.65, 2);
  const ctx = new OfflineAudioContext(1, SR * 24, SR); const bus = ctx.createGain(); bus.connect(ctx.destination);
  m.init(ctx, bus); await m.loadSamples(base + 'audio/v7/'); await m.loadL1Samples();
  const at = (t, f) => ctx.suspend(t).then(() => { f(); ctx.resume(); });
  at(0.5, () => { const s = m.default.l1; chk(s.built && s.stages[1] && s.stages[2], 'init rebuilds from pre-init state, all three stages at dread 0.65'); });
  at(3, () => { m.hooks.setDreadMotif(0.9, 0); m.hooks.onRelightResolve(); m.hooks.setAmbienceGain(0.35, 1); m.hooks.setDreadMotif(0.2, 2); });
  at(4, () => { const s = m.default.l1; chk(s.stages[2] && s.gains.pulse === 0 && s.gains.dread < 0.01, 'resolve: tension stage cleared, dread dipped ' + JSON.stringify(s.gains)); });
  at(8, () => { const s = m.default.l1; chk(s.resolved && !s.motif && s.gains.dread > 0.012 && s.gains.dread < 0.02, 'resolved: trace only ' + s.gains.dread); m.hooks.setAmbienceGain(1, 1.5); m.hooks.setDreadMotif(0, 3); });
  at(14, () => { const s = m.default.l1; chk(!s.resolved && s.gains.dread === 0 && s.gains.birds > 0.28 && !s.motif, 'restart b1: unlatched, birds back, dread 0'); m.hooks.onRelightResolve(); });
  at(15, () => { chk(m.default.l1.resolved, 'second run can resolve again'); m.hooks.l1Reset(0.3); });
  // rest-role duck: the L1 beds follow the music's rest dip (0.62/0.85) instead of stepping up to it
  at(16, () => { m.hooks.setAmbienceGain(1, 0.2); m.hooks.setDreadMotif(0, 0); m.hooks.setRoomRole('default'); });
  at(17, () => { chk(Math.abs(m.default.l1.gains.atmos - 1) < 0.02, 'atmos gain 1 in the default room role: ' + m.default.l1.gains.atmos); m.hooks.setRoomRole('rest'); });
  at(19, () => { chk(Math.abs(m.default.l1.gains.atmos - 0.78) < 0.02, 'atmos gain 0.78 in the rest role: ' + m.default.l1.gains.atmos); m.hooks.setRoomRole('default'); });
  at(21, () => { chk(Math.abs(m.default.l1.gains.atmos - 1) < 0.02, 'atmos gain back to 1 after rest: ' + m.default.l1.gains.atmos); });
  at(21.5, () => { m.hooks.l1Reset(0.3); });
  at(23, () => { chk(m.default.l1.gains.birds === 0 && m.default.l1.gains.dread === 0, 'silent after l1Reset (teardown timer is wall-clock, covered by the live test)'); });
  const buf = await ctx.startRendering(); const a = buf.getChannelData(0); let nan = 0, pk = 0; for (const v of a) { if (!isFinite(v)) nan++; pk = Math.max(pk, Math.abs(v)); }
  chk(nan === 0 && pk < 0.6, 'render NaN-free, peak ' + pk.toFixed(3));
  return r;
}, { base: url });
await b.close(); server.close();
let f = 0; for (const [ok, msg] of out) { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) f++; }
if (errs.length) { console.log('page errors', errs); f++; }
console.log(f ? f + ' FAILED' : 'ALL PASSED'); process.exit(f ? 1 : 0);
