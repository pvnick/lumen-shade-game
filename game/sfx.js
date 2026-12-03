// Lumen sound effects: Batch 1 MP3 samples with synthesized Web Audio fallbacks.
// Shares the music's AudioContext on its own sfx gain bus (0.9) straight to destination,
// so muting music keeps danger and gameplay SFX audible.
import { music } from './audio.js';

export const sfxLog = [];   // tests read this to confirm cues fire even when audio is not running

const SAMPLES = {
  'footstep-grass':   { file: 'footstep-grass.mp3',   gain: 0.17, jitter: [0.90, 1.12] },
  'footstep-stone':   { file: 'footstep-stone.mp3',   gain: 0.24, jitter: [0.90, 1.12] },
  'footstep-wood':    { file: 'footstep-wood.mp3',    gain: 0.15, jitter: [0.90, 1.10] },
  'footstep-crystal': { file: 'footstep-crystal.mp3', gain: 0.25, jitter: [0.92, 1.08] },
  'footstep-cloud':   { file: 'footstep-cloud.mp3',   gain: 0.28, jitter: [0.92, 1.10] },
  jump:               { file: 'jump.mp3',             gain: 0.36, jitter: [0.95, 1.05] },
  land:               { file: 'land.mp3',             gain: 0.26, jitter: [0.92, 1.08] },
  lever:              { file: 'lever.mp3',            gain: 0.48, jitter: [0.96, 1.04] },
  // L1 Pasture Latch only: same file, +2.5 dB (0.48 * 10^(2.5/20) ≈ 0.64). Other lever uses stay at 0.48.
  latch:              { file: 'lever.mp3',            gain: 0.64, jitter: [0.96, 1.04] },
  bell:               { file: 'bell.mp3',             gain: 0.30, jitter: [0.99, 1.01] },   // Sluice Bell toll (audio/sfx/bell.mp3)
  'crystal-turn':     { file: 'crystal-turn.mp3',     gain: 0.85, jitter: [0.97, 1.03] },
  'beam-hit':         { file: 'beam-hit.mp3',         gain: 0.70 },
  'lamp-rest':        { file: 'lamp-rest.mp3',        gain: 0.56 },
  warn:               { file: 'warn.mp3',             gain: 0.52 },
  die:                { file: 'death.mp3',            gain: 0.50 },
  chime:              { file: 'level-solved.mp3',     gain: 0.58 },
  rekindle:           { file: 'rekindle.mp3',         gain: 0.58 },
  open:               { file: 'open.mp3',             gain: 0.39 },
  creep:              { file: 'creep.mp3',            gain: 0.52 },
  tick:               { file: 'tick.mp3',             gain: 0.44 },
};
const SURFACES = new Set(['grass', 'stone', 'wood', 'crystal', 'cloud']);
// Grounded terrain: any surface name maps onto the five footstep files with its own pitch, level and tone.
// [base file, rate, gain multiplier, low-pass Hz (0 = off), high-pass Hz (0 = off)]
const SURFACE_ALIASES = {
  grass: ['grass', 1, 1, 0, 0], meadow: ['grass', 0.98, 0.96, 0, 0], turf: ['grass', 0.96, 1, 4200, 0],
  clover: ['grass', 1.04, 0.92, 0, 0], flowers: ['grass', 1.08, 0.88, 0, 320], leaves: ['grass', 1.12, 0.96, 0, 420],
  dirt: ['grass', 0.82, 1.04, 2400, 0], soil: ['grass', 0.78, 1.02, 2100, 0], earth: ['grass', 0.8, 1.04, 2200, 0],
  shallowwater: ['grass', 1.18, 0.98, 4000, 620], wet: ['grass', 1.14, 0.96, 3600, 520], puddle: ['grass', 1.2, 0.98, 4200, 650], water: ['grass', 1.16, 0.98, 3800, 600],
  stone: ['stone', 1, 1, 0, 0], rock: ['stone', 0.92, 1.04, 3400, 0], flagstone: ['stone', 0.96, 1.02, 3800, 0],
  path: ['stone', 0.82, 0.86, 2200, 0], trail: ['stone', 0.84, 0.86, 2300, 0], sand: ['stone', 0.76, 0.82, 1900, 0],
  gravel: ['stone', 1.16, 0.94, 0, 520], pebbles: ['stone', 1.22, 0.9, 0, 620], cobble: ['stone', 1.08, 0.98, 0, 280],
  slate: ['stone', 1.12, 0.96, 0, 350], brick: ['stone', 1.04, 1, 0, 260],
  wood: ['wood', 1, 1, 0, 0], boards: ['wood', 1.05, 0.98, 0, 0], plank: ['wood', 1.06, 0.98, 0, 0],
  bridge: ['wood', 0.92, 1.06, 3200, 0], log: ['wood', 0.84, 1.04, 2600, 0], bark: ['wood', 0.88, 0.98, 2800, 0], root: ['wood', 0.86, 0.96, 2800, 0],
  crystal: ['crystal', 1, 1, 0, 0], glass: ['crystal', 1.12, 0.92, 0, 480], ice: ['crystal', 1.18, 0.9, 0, 550],
  cloud: ['cloud', 1, 1, 0, 0], mist: ['cloud', 1.06, 0.9, 0, 300], moss: ['cloud', 0.88, 0.9, 2600, 0], mud: ['cloud', 0.74, 1.04, 1500, 0],
};
// Four [rate, level] steps; a step never repeats the previous one for the same file (about 3.5% pitch apart at least).
const STEP_BUCKETS = [[0.93, 0.9], [0.98, 1.05], [1.03, 0.95], [1.08, 1.09]];
const lastStepBucket = Object.create(null);

let bus = null, busCtx = null, noiseBuf = null, preloadCtx = null;
const buffers = new Map(), failed = new Set();

function sfxSrc(file) {
  const emb = (typeof window !== 'undefined' && window.LUMEN_AUDIO) || null;
  const k = 'sfx/' + file.replace(/\.mp3$/, '');
  return (emb && emb[k]) ? emb[k] : `audio/sfx/${file}`;
}

function sfxOut() {
  const ctx = music.ctx; if (!ctx) return null;
  if (busCtx !== ctx) { busCtx = ctx; bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(ctx.destination); noiseBuf = null; }
  return bus;
}

function preloadSamples() {
  const ctx = music.ctx;
  if (!ctx || preloadCtx === ctx) return;
  preloadCtx = ctx;
  for (const [cue, spec] of Object.entries(SAMPLES)) {
    fetch(sfxSrc(spec.file))
      .then(r => { if (!r.ok) throw new Error(r.status + ' ' + spec.file); return r.arrayBuffer(); })
      .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
      .then(buf => { buffers.set(cue, buf); })
      .catch(err => { failed.add(cue); console.warn('Lumen sfx: could not load', spec.file, err && err.message); });
  }
}

// Kick off lazy SFX preloading as soon as music.start() creates the AudioContext
music.onChange(() => { if (music.ctx) preloadSamples(); });

function env(ctx, out, t, peak, a, d) { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + a + d); g.connect(out); return g; }
function tone(type, f0, f1, peak, a, d, delay = 0) {
  const ctx = music.ctx, out = sfxOut(); if (!ctx || !out || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  o.connect(env(ctx, out, t, peak, a, d)); o.start(t); o.stop(t + a + d + 0.05);
}
function noise(peak, d, hz, delay = 0) {
  const ctx = music.ctx, out = sfxOut(); if (!ctx || !out || ctx.state !== 'running') return;
  // review #21: one reusable second of white noise; the envelope shapes each cue
  if (!noiseBuf) { const n = ctx.sampleRate, ch = (noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate)).getChannelData(0); for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; s.connect(f); f.connect(env(ctx, out, t, peak, 0.005, d)); s.start(t); s.stop(t + d + 0.05);
}

const CUES = {
  use: () => { tone('triangle', 660, 990, 0.18, 0.005, 0.18); tone('sine', 1320, 1320, 0.07, 0.005, 0.25, 0.04); },
  chime: () => { [880, 1108, 1320, 1760].forEach((f, i) => tone('sine', f, f, 0.12, 0.01, 0.9, i * 0.07)); },
  open: () => { tone('sine', 523, 523, 0.1, 0.02, 0.6); tone('sine', 784, 784, 0.1, 0.02, 0.7, 0.12); },
  // synth toll when bell.mp3 is missing or still loading: hum, prime, tierce, quint, nominal (inharmonic, church-bell-like)
  bell: () => { [[130.8, 0.03, 2.2], [261.6, 0.12, 2.4], [311.3, 0.09, 1.9], [392.4, 0.04, 1.5], [523.3, 0.07, 1.3], [656.6, 0.03, 0.9], [784.9, 0.025, 0.7]].forEach(([f, g, d]) => tone('sine', f, f, g, 0.004, d)); noise(0.03, 0.05, 4200); },
  warn: () => { tone('square', 740, 740, 0.06, 0.005, 0.12); tone('square', 740, 740, 0.06, 0.005, 0.12, 0.2); tone('square', 554, 554, 0.06, 0.005, 0.2, 0.4); },
  tick: () => tone('sine', 1200, 1200, 0.07, 0.002, 0.07),
  // synth click if lever.mp3 is still loading: same family as a latch, a bit louder than 'use'
  latch: () => { noise(0.09, 0.05, 2400); tone('triangle', 420, 280, 0.12, 0.003, 0.12); tone('sine', 980, 980, 0.05, 0.002, 0.08, 0.01); },
  creep: () => { tone('sawtooth', 110, 82, 0.05, 0.25, 0.9); },
  rekindle: () => { tone('sine', 392, 784, 0.14, 0.02, 0.5); tone('triangle', 988, 988, 0.06, 0.01, 0.6, 0.15); },
  land: () => noise(0.12, 0.12, 500),
  splash: () => { noise(0.16, 0.14, 1600); noise(0.09, 0.22, 720, 0.03); tone('sine', 380, 160, 0.045, 0.008, 0.16); },
  die: () => { tone('sine', 330, 110, 0.15, 0.01, 0.8); noise(0.06, 0.5, 900); },
  burn: () => { tone('sawtooth', 260, 140, 0.08, 0.01, 0.22); noise(0.07, 0.24, 1800, 0.02); },
};

function playSample(name, opts) {
  const buf = buffers.get(name), spec = SAMPLES[name];
  if (!buf || !spec) return false;
  const ctx = music.ctx, out = sfxOut();
  if (!ctx || !out || ctx.state !== 'running') return true; // buffer exists; skip playback while suspended
  const src = ctx.createBufferSource();
  src.buffer = buf;
  let rate = (opts && opts.rate) || 1;
  if (spec.jitter && !(opts && opts.noJitter)) {
    const [lo, hi] = spec.jitter;
    rate *= lo + Math.random() * (hi - lo);
  }
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = spec.gain * ((opts && opts.gainMul) || 1);
  let tail = src;
  if (opts && opts.hpf > 0) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = opts.hpf; tail.connect(f); tail = f; }
  if (opts && opts.lpf > 0) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lpf; tail.connect(f); tail = f; }
  tail.connect(g);
  g.connect(out);
  src.start(0);
  return true;
}

export function sfx(name, opts) {
  sfxLog.push(name);
  if (sfxLog.length > 200) sfxLog.shift();
  try {
    preloadSamples();
    if (!playSample(name, opts) && CUES[name]) CUES[name]();
  } catch (e) {}
}

sfx.footstep = function footstep(surface) {
  const key = typeof surface === 'string' ? surface.trim().toLowerCase().replace(/[\s_-]+/g, '') : 'grass';
  const spec = SURFACE_ALIASES[key] || SURFACE_ALIASES[key.replace(/(y|s)$/, '')] || SURFACE_ALIASES.grass;
  const [base, baseRate, gainMul, lpf, hpf] = spec;
  const prev = lastStepBucket[base];
  const idx = prev === undefined ? Math.floor(Math.random() * 4) : (prev + 1 + Math.floor(Math.random() * 3)) % 4;
  lastStepBucket[base] = idx;
  const [bRate, bGain] = STEP_BUCKETS[idx];
  // the log still reads 'footstep-<file>' so existing tests are unchanged
  sfx('footstep-' + base, { rate: baseRate * bRate * (0.985 + Math.random() * 0.03), gainMul: gainMul * bGain, lpf, hpf, noJitter: true });
};
let lastRefillMs = 0;
sfx.refill = function refill(frac = 0.5) {
  const now = performance.now();
  if (now - lastRefillMs < 180) return;
  lastRefillMs = now;
  sfxLog.push('refill');
  if (sfxLog.length > 200) sfxLog.shift();
  try {
    const f = Math.max(0, Math.min(1, frac));
    const base = 523.25 * Math.pow(2, f * 0.75);
    tone('sine', base, base * 1.02, 0.08, 0.01, 0.22, 0);
    tone('triangle', base * 1.25, base * 1.26, 0.06, 0.01, 0.24, 0.06);
    tone('sine', base * 1.5, base * 1.52, 0.05, 0.01, 0.28, 0.12);
  } catch (e) {}
};
sfx.preload = preloadSamples;
sfx.getBus = () => sfxOut();
Object.defineProperties(sfx, {
  loaded: { get: () => [...buffers.keys()] },
  failed: { get: () => [...failed] },
  cues:   { get: () => Object.keys(SAMPLES) },
  busGain:{ get: () => bus ? +bus.gain.value.toFixed(3) : null },
});
