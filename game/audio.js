// Lumen music: day / night themes (ElevenLabs Music) crossfaded with the sun, plus a deep-shade layer.
// v4: the shade is now clearly audible. Day/night run through a "music bus" that ducks to ~35% and is
// low-passed (muffled) in deep shade; the shade layer + a synthesized low drone fade in. Partial in dappled
// light, fast recovery in sun. Web Audio, started from the Play click. Volume + mute remembered in localStorage.
const TRACKS = ['day', 'night', 'shade'];
const AMB_GAINS = {
  vale: 0.35,
  'first-light': 0.30,
  'elder-canopy': 0.38,
  'prism-hollow': 0.34,
  'sundial-temple': 0.35,
  'drifting-isles': 0.36,
};
const AMB_XFADE = 1.8; // seconds, equal-power crossfade on world switch
let ctx = null, master = null, bus = null, lp = null, drone = null, gains = {}, started = false, ready = false;
let ambWorld = null;
const ambBuffers = new Map(), ambLoading = new Set(), ambFailed = new Set(), ambNodes = new Map();
let volume = 0.6, muted = false, lastShade = 0;
try { const v = parseFloat(localStorage.getItem('lumenMusicVol')); if (!isNaN(v)) volume = Math.min(1, Math.max(0, v)); muted = localStorage.getItem('lumenMusicMuted') === '1'; } catch (e) {}
const listeners = [];
const save = () => { try { localStorage.setItem('lumenMusicVol', String(volume)); localStorage.setItem('lumenMusicMuted', muted ? '1' : '0'); } catch (e) {} };
const notify = () => listeners.forEach(f => f({ volume, muted, ready }));
const outLevel = () => (muted ? 0 : volume * volume); // perceptual curve
const LP_OPEN = 18000, LP_SHUT = 650;   // Hz: low-pass sweep from open to muffled
const DUCK_MIN = 0.35;                   // day/night level in full deep shade

function srcFor(name) {
  const emb = (typeof window !== 'undefined' && window.LUMEN_AUDIO) || null; // standalone build embeds data: URIs
  return emb && emb[name] ? emb[name] : `audio/${name}.mp3`;
}

function makeDrone() { // two detuned low saws + a fifth, low-passed, slow tremolo: an uneasy hum under the shade layer
  const out = ctx.createGain(); out.gain.value = 0;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 4; f.connect(out);
  for (const [hz, type, g] of [[55, 'sawtooth', 0.22], [55.7, 'sawtooth', 0.22], [82.4, 'triangle', 0.3], [36.7, 'sine', 0.5]]) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(f); o.start();
  }
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.18; const lg = ctx.createGain(); lg.gain.value = 140; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
  out.connect(master);
  return out;
}

function rampEqualPower(param, to, dur) {
  const t = ctx.currentTime;
  const from = param.value;
  if (param.cancelAndHoldAtTime) { try { param.cancelAndHoldAtTime(t); } catch (e) { param.cancelScheduledValues(t); param.setValueAtTime(from, t); } }
  else { param.cancelScheduledValues(t); param.setValueAtTime(from, t); }
  if (Math.abs(to - from) < 1e-4 || dur <= 0) { param.setValueAtTime(to, t); return; }
  const N = 33, curve = new Float32Array(N), fadeIn = to > from;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    curve[i] = fadeIn
      ? from + (to - from) * Math.sin(u * Math.PI * 0.5)
      : to + (from - to) * Math.cos(u * Math.PI * 0.5);
  }
  param.setValueCurveAtTime(curve, t, dur);
}

function startAmbienceNode(id, buf) {
  if (!ctx || !bus || ambWorld !== id) return;
  const existing = ambNodes.get(id);
  const target = AMB_GAINS[id] ?? 0;
  if (existing) {
    if (existing.stopTimer) { clearTimeout(existing.stopTimer); existing.stopTimer = null; }
    existing.target = target;
    rampEqualPower(existing.gain.gain, target, AMB_XFADE);
    return;
  }
  const g = ctx.createGain(); g.gain.value = 0; g.connect(bus);
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(g);
  s.start(0);
  const node = { gain: g, src: s, target, stopTimer: null };
  ambNodes.set(id, node);
  rampEqualPower(g.gain, target, AMB_XFADE);
}

function activateAmbience(id) {
  if (!ctx || !bus) return;
  for (const [k, node] of ambNodes) {
    if (k === id) continue;
    if (node.stopTimer) clearTimeout(node.stopTimer);
    node.target = 0;
    rampEqualPower(node.gain.gain, 0, AMB_XFADE);
    node.stopTimer = setTimeout(() => {
      if (ambWorld !== k && ambNodes.get(k) === node) {
        try { node.src.stop(); } catch (e) {}
        try { node.gain.disconnect(); } catch (e) {}
        ambNodes.delete(k);
      }
    }, Math.round((AMB_XFADE + 0.2) * 1000));
  }
  if (!id || !(id in AMB_GAINS)) return;
  if (ambNodes.has(id)) { startAmbienceNode(id, ambBuffers.get(id)); return; }
  if (ambBuffers.has(id)) { startAmbienceNode(id, ambBuffers.get(id)); return; }
  if (ambLoading.has(id) || ambFailed.has(id)) return;
  ambLoading.add(id);
  fetch(srcFor(`ambience/${id}`))
    .then(r => { if (!r.ok) throw new Error(r.status + ' ambience/' + id); return r.arrayBuffer(); })
    .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
    .then(buf => {
      ambLoading.delete(id);
      ambBuffers.set(id, buf);
      if (ambWorld === id) startAmbienceNode(id, buf);
    })
    .catch(err => {
      ambLoading.delete(id);
      ambFailed.add(id);
      console.warn('Lumen ambience: could not load', id, err && err.message);
    });
}

export const music = {
  get volume() { return volume; }, get muted() { return muted; }, get ready() { return ready; },
  get ctxState() { return ctx ? ctx.state : 'none'; },
  get ctx() { return ctx; }, get out() { return master; },   // v6: sound effects share the context and master volume
  get ambience() {
    const g = {};
    for (const [k, n] of ambNodes) g[k] = +n.gain.gain.value.toFixed(3);
    return {
      world: ambWorld,
      loaded: [...ambBuffers.keys()],
      failed: [...ambFailed],
      active: [...ambNodes.keys()],
      gains: g,
      targetGain: ambWorld ? (AMB_GAINS[ambWorld] ?? 0) : 0,
    };
  },
  get levels() {
    const o = {}; for (const k in gains) o[k] = +gains[k].gain.value.toFixed(3);
    if (bus) { o.bus = +bus.gain.value.toFixed(3); o.lowpassHz = Math.round(lp.frequency.value); o.drone = +drone.gain.value.toFixed(3); o.shadeIn = +lastShade.toFixed(3); }
    if (master) o.master = +master.gain.value.toFixed(3);
    let ambSum = 0; for (const n of ambNodes.values()) ambSum += n.gain.gain.value;
    o.ambience = +ambSum.toFixed(3);
    return o;
  },
  onChange(f) { listeners.push(f); f({ volume, muted, ready }); },
  setWorld(worldId) {
    const next = worldId || null;
    if (next === ambWorld && (!ctx || !next || ambNodes.has(next) || ambLoading.has(next) || ambFailed.has(next))) return;
    ambWorld = next;
    if (ctx) activateAmbience(ambWorld);
  },
  start() { // call from a user gesture
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); if (ambWorld) activateAmbience(ambWorld); return; }
    started = true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = outLevel(); master.connect(ctx.destination);
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = LP_OPEN; lp.Q.value = 0.9; lp.connect(master);
    bus = ctx.createGain(); bus.gain.value = 1; bus.connect(lp);
    drone = makeDrone();
    if (ctx.state === 'suspended') ctx.resume();
    for (const name of TRACKS) {
      const g = ctx.createGain(); g.gain.value = 0; g.connect(name === 'shade' ? master : bus); gains[name] = g;
      fetch(srcFor(name)).then(r => { if (!r.ok) throw new Error(r.status + ' ' + name); return r.arrayBuffer(); })
        .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
        .then(buf => {
          const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(g);
          s.start(0, name === 'day' ? 0 : Math.random() * buf.duration * 0.5);
          if (name === 'day') { ready = true; notify(); }
        }).catch(err => console.warn('Lumen music: could not load', name, err && err.message));
    }
    if (ambWorld) activateAmbience(ambWorld);
    notify();
  },
  // dayAmt 0..1 (1 = full day), shade 0..1 (0 sun, ~0.3-0.7 dappled, 1 deep shade), drain 0..1 (1 = nearly dark), state string
  update(dayAmt, shade, drain, state) {
    if (!ctx) return;
    const t = ctx.currentTime, d = Math.min(1, Math.max(0, dayAmt));
    let s = Math.min(1, Math.max(0, shade)); if (state === 'won' || state === 'levelwon') s = 0; if (state === 'dead') s = 1;
    lastShade = s;
    const entering = s > (this._s || 0) + 0.002; this._s = s;
    const tau = entering ? 0.22 : 0.3;                     // ~95% of the way in under 1 s, quick recovery in sun
    const duck = 1 - (1 - DUCK_MIN) * s;
    bus.gain.setTargetAtTime(duck, t, tau);
    lp.frequency.setTargetAtTime(LP_OPEN * Math.pow(LP_SHUT / LP_OPEN, Math.pow(s, 0.8)), t, tau);
    gains.day && gains.day.gain.setTargetAtTime(d * 0.9, t, 1.2);          // sun crossfade stays slow
    gains.night && gains.night.gain.setTargetAtTime((1 - d) * 1.0, t, 1.2);
    const sh = (state === 'won' || state === 'levelwon') ? 0 : Math.min(1.1, Math.pow(s, 1.1) * (0.85 + 0.35 * drain));
    gains.shade && gains.shade.gain.setTargetAtTime(sh, t, tau);
    drone.gain.setTargetAtTime((state === 'won' || state === 'levelwon') ? 0 : Math.pow(s, 1.5) * (0.10 + 0.08 * drain), t, tau);
  },
  setVolume(v) { volume = Math.min(1, Math.max(0, v)); if (volume > 0 && muted) muted = false; this.apply(); },
  toggleMute() { muted = !muted; this.apply(); },
  apply() { if (master) master.gain.setTargetAtTime(outLevel(), ctx.currentTime, 0.05); save(); notify(); },
};
