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
  const ducks = [];
  globalThis.LUMEN_MUSIC = { setAmbienceDuck: (mul, tau) => ducks.push([mul, tau]) };
  m.hooks.setAmbienceGain(1, 1); m.hooks.setDreadMotif(0.65, 2); m.hooks.onRelightResolve();     // all before init
  m.hooks.setOrbit('full', 0.8, 200, 0.4);
  chk(m.default.l1.resolved && m.default.l1.dread === 0.65, 'pre-init hooks keep state');
  chk(m.default.l1.orbit.mode === 'full' && m.default.l1.orbit.intensity === 0.8, 'pre-init setOrbit keeps state');
  m.hooks.setDreadMotif(0, 0); m.hooks.setAmbienceGain(0, 0); m.hooks.l1Reset();
  m.hooks.setAmbienceGain(1, 1); m.hooks.setDreadMotif(0.65, 2);
  const ctx = new OfflineAudioContext(1, SR * 52, SR); let pan146 = 0, played0 = 0; const bus = ctx.createGain(); bus.connect(ctx.destination);
  m.init(ctx, bus); await m.loadSamples(base + 'audio/v7/'); await m.loadL1Samples();
  const insert = m.getMusicInsert();
  if (insert && insert.output) {
    const silent = ctx.createGain(); silent.gain.value = 0; insert.output.connect(silent); silent.connect(ctx.destination);
  }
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
  at(19, () => { chk(Math.abs(m.default.l1.gains.atmos - 0.78) < 0.02, 'atmos gain 0.78 in the rest role: ' + m.default.l1.gains.atmos); chk(ducks.length && ducks[ducks.length - 1][0] === 0.78, 'music.ambience duck 0.78 in the rest role: ' + JSON.stringify(ducks.slice(-2))); m.hooks.setRoomRole('default'); });
  at(21, () => { chk(Math.abs(m.default.l1.gains.atmos - 1) < 0.02, 'atmos gain back to 1 after rest: ' + m.default.l1.gains.atmos); chk(ducks.length && ducks[ducks.length - 1][0] === 1, 'music.ambience duck restored to 1 after rest: ' + JSON.stringify(ducks.slice(-2)));
    played0 = m.default.stats.played;
    m.hooks.setOrbit('smudge', 0, 180, 0);
    m.hooks.setOrbit('smudge', 1, 180, 0.25);
  });
  at(21.4, () => {
    const s = m.default.l1.orbit;
    chk(s.mode === 'smudge' && s.drain === 0, 'Act 2 smudge: no drain bed ' + JSON.stringify(s));
    chk(m.default.stats.played === played0, 'Act 2 intensity flip is not a stinger (setOrbit alone)');
    m.hooks.setOrbit('full', 1, 180, 0.4);
  });
  at(22.2, () => {
    const s = m.default.l1.orbit;
    chk(s.built && s.drain > 0.07 && s.drain < 0.16, 'Act 3 drain bed is up at intensity 1: ' + s.drain);
    chk(s.pan < -0.5 && s.pan > -0.95, 'drain is panned west: ' + s.pan);
    m.hooks.setGaze(0.8, true);
  });
  at(22.5, () => {
    const s = m.default.l1.orbit;
    chk(s.drain < 0.005 && s.warm > 0.04, 'lee ducks the drain and lets warm air through: drain=' + s.drain + ' warm=' + s.warm);
    m.hooks.setGaze(0.8, false);
  });
  at(23.2, () => {
    const s = m.default.l1.orbit;
    chk(s.drain > 0.07, 'leaving the lee brings the drain back: ' + s.drain);
    m.hooks.setOrbit('full', 1, 146, 1);
  });
  at(23.8, () => { pan146 = m.default.l1.orbit.pan; m.hooks.setOrbit('full', 1, 214, 1); });
  at(24.4, () => {
    const p214 = m.default.l1.orbit.pan;
    chk(pan146 < -0.4 && p214 < 0 && pan146 < p214, 'pendulum extremes shift the bed, still west: 146=' + pan146 + ' 214=' + p214);
    played0 = m.default.stats.played;
    m.hooks.onMoverTelegraph('evil', [-0.9, 0.3, -0.2], 2.75, 'gaze-pulse');
  });
  at(24.5, () => {
    chk(m.default.stats.played > played0, 'Act 3 gaze-pulse telegraph plays');
    const before = m.default.stats.played;
    m.hooks.onSundialMark('Crossing', 0.31);
    chk(m.default.stats.played === before, 'Crossing mark is silent');
    m.hooks.onSundialMark('East Ridge', 0.47);
    chk(m.default.stats.played > before, 'East Ridge mark ticks (orrery-tick)');
    const afterRidge = m.default.stats.played;
    m.hooks.onSundialMark('Clear', 0.41);
    chk(m.default.stats.played > afterRidge, 'Clear mark ticks (Crossing-family go tick)');
    const afterClear = m.default.stats.played;
    m.hooks.onSundialMark('Lee', 0.49);
    chk(m.default.stats.played === afterClear, 'Lee mark is silent');
    m.hooks.onSundialMark('Go', 0.52);
    chk(m.default.stats.played > afterClear, 'Go mark ticks (softer tick + veil release)');
    m.hooks.onRelightResolve();
    m.hooks.setOrbit('full', 0, 180, 0);
  });
  at(25.5, () => {
    const s = m.default.l1.orbit;
    chk(s.drain > 0.03 && s.drain < 0.07, 'after relight the drain stays faintly parked west: ' + s.drain);
    m.hooks.l1Reset(0.3);
  });
  at(27, () => { chk(m.default.l1.gains.birds === 0 && m.default.l1.orbit.drain < 0.01, 'silent after l1Reset (beds and drain; teardown timer is wall-clock, covered by the live test)');
    // Restart L1 just enough to allow setOrbit (L1-only), keep the L1 layers down, raise the orbit drain/trace path.
    // A tiny dread keeps the wall-clock l1Reset teardown from pulling the orbit graph down mid-render.
    m.hooks.setGaze(0, false); m.hooks.setUmbral(0, false); m.hooks.setEclipse(0); m.hooks.setBurning(false);
    m.hooks.setDreadMotif(0.001, 0);
    m.hooks.setOrbit('full', 1, 180, 0.4);
    m.hooks.setAmbienceGain(0, 0);
  });
  at(28.4, () => {
    const s = m.default.l1.orbit;
    chk(s.drain > 0.07 && s.drain < 0.16, 'orbit drain/trace path is up before mute: ' + s.drain);
    chk(s.vol > 0.9, 'orbit vol follows music (unmuted) before mute: ' + s.vol);
    m.default.setMusicMute(true);
  });
  at(29.0, () => {
    const s = m.default.l1.orbit;
    chk(s.vol < 0.02, 'orbit vol ramps to 0 when muted: ' + s.vol);
    chk(s.drain > 0.07, 'orbit drain target stays up while muted (vol is what silences it): ' + s.drain);
  });
  at(32.0, () => {
    // music is still muted from the orbit test; linger-hand cues are gameplay SFX and must still speak
    played0 = m.default.stats.played;
    const before = played0;
    m.hooks.onShadeFinger('nope', 0);
    chk(m.default.stats.played === before, 'unknown shade-finger phase is a no-op');
    m.hooks.onShadeFinger('stir', -0.4);
  });
  at(33.15, () => {
    chk(m.default.stats.played > played0, 'finger stir plays while music is muted');
    played0 = m.default.stats.played;
    m.hooks.onShadeFinger('close', -0.4);
  });
  at(33.3, () => {
    chk(m.default.stats.played > played0, 'finger close sting plays');
    const s = m.default.l1;
    chk(Math.abs(s.bedDuck - 0.668) < 0.05, 'close ducks beds -3.5 dB even while music is muted: ' + s.bedDuck);
    chk(s.orbit.vol < 0.02, 'close duck does not lift mute (orbit vol stays 0): ' + s.orbit.vol);
  });
  at(33.95, () => {
    chk(m.default.l1.bedDuck > 0.95, 'bed cue-duck has returned to 1 after the close window (muted): ' + m.default.l1.bedDuck);
  });
  at(35.30, () => {
    played0 = m.default.stats.played;
    m.hooks.onShadeFinger('release', -0.4);
  });
  at(35.45, () => { chk(m.default.stats.played > played0, 'finger release exhale plays'); });
  at(37.0, () => {
    m.default.setMusicMute(false);
    m.hooks.setOrbit('hidden', 0, 180, 0);
    m.hooks.setAmbienceGain(1, 0);
    m.hooks.setDreadMotif(0.35, 0);
    m.hooks.setRoomRole('default');
  });
  at(38.0, () => {
    const s = m.default.l1;
    chk(s.gains.vol > 0.9, 'music unmute restores L1 vol before the close-duck-in-context test: ' + s.gains.vol);
    chk(Math.abs(s.gains.atmos - 1) < 0.05, 'atmos is unducked before close: ' + s.gains.atmos);
    chk(s.bedDuck > 0.95, 'bed cue-duck is 1 before close: ' + s.bedDuck);
    m.hooks.onShadeFinger('close', 0);
  });
  at(38.20, () => {
    const s = m.default.l1;
    chk(Math.abs(s.bedDuck - 0.668) < 0.05, 'close ducks L1 beds by -3.5 dB in context: ' + s.bedDuck);
    chk(s.musicInsert && Math.abs(s.musicInsert.cueDuck - 0.668) < 0.05, 'close ducks the day-music insert by -3.5 dB: ' + JSON.stringify(s.musicInsert));
    chk(Math.abs(s.gains.atmos - 1) < 0.05, 'close duck does not write the rest-role atmos gain: ' + s.gains.atmos);
    chk(s.gains.vol > 0.9, 'close duck does not write music volume/mute: ' + s.gains.vol);
  });
  at(39.10, () => {
    chk(m.default.l1.bedDuck > 0.95, 'bed cue-duck returns to 1 as hold begins: ' + m.default.l1.bedDuck);
  });
  at(41.0, () => { m.hooks.setRoomRole('rest'); });
  at(42.6, () => {
    chk(Math.abs(m.default.l1.gains.atmos - 0.78) < 0.03, 'rest duck is 0.78 before a close during rest: ' + m.default.l1.gains.atmos);
    m.hooks.onShadeFinger('close', 0);
  });
  at(42.75, () => {
    const s = m.default.l1;
    chk(Math.abs(s.gains.atmos - 0.78) < 0.02, 'close duck leaves the rest-role atmos at 0.78: ' + s.gains.atmos);
    chk(Math.abs(s.bedDuck - 0.668) < 0.05, 'close still ducks beds during rest: ' + s.bedDuck);
    const last = ducks[ducks.length - 1];
    chk(last && Math.abs(last[0] - 0.78 * 0.668) < 0.02, 'ambience duck composes rest * close (-3.5 dB): ' + JSON.stringify(ducks.slice(-3)));
  });
  const buf = await ctx.startRendering(); const a = buf.getChannelData(0); let nan = 0, pk = 0; for (const v of a) { if (!isFinite(v)) nan++; pk = Math.max(pk, Math.abs(v)); }
  chk(nan === 0 && pk < 0.6, 'render NaN-free, peak ' + pk.toFixed(3));
  const rms = (t0, t1) => { let s = 0, n = 0, pk = 0; const a0 = Math.floor(t0 * SR), a1 = Math.min(a.length, Math.floor(t1 * SR)); for (let i = a0; i < a1; i++) { const v = a[i]; s += v * v; n++; pk = Math.max(pk, Math.abs(v)); } return { rms: n ? Math.sqrt(s / n) : 0, peak: pk }; };
  const db = (x) => x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf';
  const pre = rms(27.8, 28.4), muted = rms(29.2, 31.0);
  chk(pre.rms > 1e-4, 'orbit bed audible before mute: RMS ' + pre.rms.toFixed(6));
  chk(muted.rms < 8e-5 && muted.rms < pre.rms / 20, 'orbit bed silent while muted: RMS ' + muted.rms.toFixed(6) + ' (' + db(muted.rms) + ' dBFS), unmuted ' + pre.rms.toFixed(6));
  const stirR = rms(32.15, 32.70), tailR = rms(32.95, 33.12), closeR = rms(33.20, 33.65);
  const holdR = rms(34.10, 34.90), relR = rms(35.40, 36.20);
  chk(stirR.rms > 1e-3 && stirR.rms > muted.rms * 20, 'finger stir audible on the sfx bus while music is muted: RMS ' + stirR.rms.toFixed(6) + ' (' + db(stirR.rms) + ' dBFS), peak ' + db(stirR.peak) + ' dBFS');
  chk(tailR.rms < stirR.rms / 8, 'stir tail has decayed before close: tail RMS ' + tailR.rms.toFixed(6) + ' (' + db(tailR.rms) + ' dBFS), stir ' + db(stirR.rms) + ' dBFS');
  chk(closeR.rms > 1e-3 && closeR.peak > 0.04 && closeR.peak < 0.5, 'finger close sting audible and under -6 dBFS: RMS ' + closeR.rms.toFixed(6) + ' (' + db(closeR.rms) + ' dBFS), peak ' + db(closeR.peak) + ' dBFS');
  chk(holdR.rms > muted.rms * 8 && holdR.rms < closeR.rms / 2, 'quiet hold shimmer on the sfx bus while music is muted: RMS ' + holdR.rms.toFixed(6) + ' (' + db(holdR.rms) + ' dBFS), peak ' + db(holdR.peak) + ' dBFS');
  chk(relR.rms > 8e-4 && relR.peak < 0.5, 'finger release exhale audible and under -6 dBFS: RMS ' + relR.rms.toFixed(6) + ' (' + db(relR.rms) + ' dBFS), peak ' + db(relR.peak) + ' dBFS');
  const biquad = (type, f, Q) => {
    const w = 2 * Math.PI * f / SR, a = Math.sin(w) / (2 * Q), c = Math.cos(w);
    if (type === 'hp') return { b0: (1 + c) / 2, b1: -(1 + c), b2: (1 + c) / 2, a1: -2 * c, a2: 1 - a, a0: 1 + a };
    return { b0: (1 - c) / 2, b1: 1 - c, b2: (1 - c) / 2, a1: -2 * c, a2: 1 - a, a0: 1 + a };
  };
  const applyBiquad = (x, c) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const yn = (c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2) / c.a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = yn; y[i] = yn;
    }
    return y;
  };
  const bandRms = (t0, t1, fLo, fHi) => {
    const a0 = Math.max(0, Math.floor(t0 * SR)), a1 = Math.min(a.length, Math.floor(t1 * SR));
    const sl = a.slice(a0, a1);
    const y = applyBiquad(applyBiquad(sl, biquad('hp', fLo, 0.7)), biquad('lp', fHi, 0.7));
    let s = 0; for (const v of y) s += v * v;
    return s && y.length ? Math.sqrt(s / y.length) : 0;
  };
  const holdBand = bandRms(34.10, 34.90, 400, 2000);
  chk(holdBand > 2e-3, 'isolated hold shimmer is mid-band (400 Hz–2 kHz): RMS ' + holdBand.toFixed(6) + ' (' + db(holdBand) + ' dBFS)');
  const bedBand = bandRms(37.50, 37.95, 400, 2000);
  const holdCtx = bandRms(39.20, 40.00, 400, 2000);
  const over = bedBand > 1e-6 ? 20 * Math.log10(holdCtx / bedBand) : 0;
  chk(bedBand > 1e-4, 'L1 beds audible in 400 Hz–2 kHz before close: ' + db(bedBand) + ' dBFS');
  chk(over >= 2.0 && over <= 8.0, 'hold shimmer sits about 3–4 dB over the bed in 400 Hz–2 kHz: ' + over.toFixed(1) + ' dB (hold ' + db(holdCtx) + ', bed ' + db(bedBand) + ')');
  const closeCtx = rms(38.05, 38.50);
  chk(closeCtx.peak < 0.5, 'close in context stays under -6 dBFS: peak ' + db(closeCtx.peak) + ' dBFS, RMS ' + db(closeCtx.rms) + ' dBFS');
  return r;
}, { base: url });
await b.close(); server.close();
let f = 0; for (const [ok, msg] of out) { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) f++; }
if (errs.length) { console.log('page errors', errs); f++; }
console.log(f ? f + ' FAILED' : 'ALL PASSED'); process.exit(f ? 1 : 0);
