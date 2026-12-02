/**
 * Lumen v7 WebAudio cues.
 *
 * Mystical and dreamy, instrumental only. Horror stays implied and subtle.
 * Every cue keeps usable energy above 150 Hz so it can be heard on phone speakers.
 * ElevenLabs samples under sfx/ play when loaded; otherwise reused files or synth.
 *
 * Hook signatures match Coder's game/audio-hooks.js (setAudioHooks). See INTEGRATION.md.
 */
export const AUDIO_HOOKS_PATH_DEFAULT = '../../game/audio-hooks.js';

const HPF_HZ = 150;
const LEE_MUTE_S = 0.06;          // 60 ms, inside the 45–80 ms window
const HEARTBEAT_AT = 4;           // seconds of light left
const SETTLE_REST_WINDOW = 2;     // skip/cancel arrival if rest starts within 2 s
const POOL_GAIN = 0.16;           // quieter than wall (0.28) or gaze (0.36)
const SUNSWING_GAIN = 0.18;
// Prefer generated files in sfx/; fall back to the 0-credit reuse MP3s beside this module.
const SAMPLE_FILES = {
  'umbral-drink': ['sfx/umbral-drink.mp3'],
  'cloud-wind': ['sfx/cloud-wind.mp3', 'cloud-wind.mp3'],
  'bough-creak': ['sfx/bough-creak.mp3'],
  'bough-hiss': ['sfx/bough-hiss.mp3'],
  'tide-swell': ['sfx/tide-swell.mp3'],
  'tide-ebb': ['sfx/tide-ebb.mp3'],
  'moonpetal-chime': ['sfx/moonpetal-chime.mp3', 'moonpetal-chime.mp3'],
  'orrery-tick': ['sfx/orrery-tick.mp3'],
  'louvre-rattle': ['sfx/louvre-rattle.mp3'],
  'hourgate-open': ['sfx/hourgate-open.mp3', 'hourgate-open.mp3'],
  'hourgate-close': ['sfx/hourgate-close.mp3'],
  'eclipse-swell': ['sfx/eclipse-swell.mp3'],
  'eclipse-release': ['sfx/eclipse-release.mp3'],
  'front-drum': ['sfx/front-drum.mp3'],
  'brazier-whoomp': ['sfx/brazier-whoomp.mp3', 'brazier-whoomp.mp3'],
  'islet-rise': ['sfx/islet-rise.mp3'],
  'evil-burn': ['sfx/evil-burn.mp3'],
  'good-sun-resolve': ['sfx/good-sun-resolve.mp3', 'good-sun-resolve.mp3'],
  'rime-lantern': ['sfx/rime-lantern.mp3', 'rime-lantern.mp3'],
  'lamp-settle': ['lamp-settle.mp3'],
  'blacktwin-wind': ['blacktwin-wind.mp3'],
};

let ctx = null;
let sfxBus = null;       // after 150 Hz high-pass, into Coder's sfx out
let samples = new Map();
let sampleBase = null;
let started = false;
let bedsBuilt = false;
let elCloudWind = false; // sfx/cloud-wind.mp3 loaded; blacktwin should reverse it
let drinkSynthGain = null;
let burnSynthGain = null;
let drinkLoopSrc = null;
let burnLoopSrc = null;

// Continuous beds
let humGain, humClose, drinkGain, burnGain, gazeGain, gazeFilt, gazeOsc, gazePan;
let eclipseGain, ffGain, ffFilt;
let chordGains = [];
let musicInsert = null;
let tensionGainParam = 0;
let role = 'default';
let lastBrazier = 0;
let lastEclipse = 0;
let eclipseWasHigh = false;
let swellArmed = true;
let releaseArmed = false;
let timeToDark = Infinity;
let heartbeatTimer = 0;
let heartbeatOn = false;
let lastArriveT = -1e9;
let settleSrc = null;
let burning = false;
let umbralInside = false;
let umbralProx = 0;
let gazeLee = false;
let ffOn = false;
let lastDiscrete = new Map();

function now() { return ctx ? ctx.currentTime : 0; }

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

function panFromDir(dir) {
  if (dir == null) return 0;
  if (typeof dir === 'number') return clamp(dir, -1, 1);
  if (Array.isArray(dir)) return clamp(+dir[0] || 0, -1, 1);
  if (typeof dir === 'object') return clamp(+dir.x || 0, -1, 1);
  return 0;
}

function ramp(param, value, tau = 0.08) {
  if (!param || !ctx) return;
  const t = now();
  const from = param.value;
  if (param.cancelAndHoldAtTime) {
    try { param.cancelAndHoldAtTime(t); } catch (e) { param.cancelScheduledValues(t); param.setValueAtTime(from, t); }
  } else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
  }
  param.setTargetAtTime(value, t, Math.max(0.008, tau));
}

function linearTo(param, value, dur) {
  if (!param || !ctx) return;
  const t = now();
  const from = param.value;
  if (param.cancelAndHoldAtTime) {
    try { param.cancelAndHoldAtTime(t); } catch (e) { param.cancelScheduledValues(t); param.setValueAtTime(from, t); }
  } else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
  }
  param.linearRampToValueAtTime(value, t + Math.max(0.01, dur));
}

function envGain(peak, attack, decay, start, dest) {
  const g = ctx.createGain();
  const t = start != null ? start : now();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return { g, t, stop: t + attack + decay + 0.05 };
}

function makeNoise(seconds = 2) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
  return buf;
}

let noiseBuf = null;
function noiseSrc(loop = false) {
  if (!noiseBuf) noiseBuf = makeNoise(2);
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = loop;
  return s;
}

function pinkish(dest, loop = true) {
  // Simple one-pole-ish pink: white through a low shelf / lowpass stack.
  const src = noiseSrc(loop);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass'; hp.frequency.value = 180;
  src.connect(hp); hp.connect(lp); lp.connect(dest);
  return src;
}

function panned(dest, pan) {
  if (!ctx.createStereoPanner) return dest;
  const p = ctx.createStereoPanner();
  p.pan.value = clamp(pan, -1, 1);
  p.connect(dest);
  return p;
}

function playBuffer(name, gain, pan, rate, dest) {
  const buf = samples.get(name);
  if (!buf) return null;
  const t = now();
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate || 1;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(g);
  g.connect(panned(dest || sfxBus, pan || 0));
  src.start(t);
  return { src, g, t, dur: buf.duration / (rate || 1) };
}

function playTone({ type = 'triangle', f0, f1, peak, attack = 0.01, decay = 0.4, delay = 0, pan = 0, filt, dest }) {
  const t = now() + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 != null && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + decay);
  const out = dest || sfxBus;
  let node = o;
  if (filt) {
    const f = ctx.createBiquadFilter();
    f.type = filt.type || 'bandpass';
    f.frequency.value = filt.f;
    f.Q.value = filt.Q || 2;
    o.connect(f);
    node = f;
  }
  const { g, stop } = envGain(peak, attack, decay, t, panned(out, pan));
  node.connect(g);
  o.start(t);
  o.stop(stop);
  return stop;
}

function playNoiseBurst({ peak, attack = 0.01, decay = 0.3, delay = 0, pan = 0, f, Q = 2, dest }) {
  const t = now() + delay;
  const src = noiseSrc(false);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = Q;
  const { g, stop } = envGain(peak, attack, decay, t, panned(dest || sfxBus, pan));
  src.connect(bp); bp.connect(g);
  src.start(t);
  src.stop(stop);
}

function buildSfxChain(out) {
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.frequency.value = HPF_HZ;
  hpf.Q.value = 0.7;
  const hpf2 = ctx.createBiquadFilter();
  hpf2.type = 'highpass';
  hpf2.frequency.value = HPF_HZ;
  hpf2.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.value = 1;
  hpf.connect(hpf2);
  hpf2.connect(g);
  g.connect(out);
  sfxBus = hpf;
  return g;
}

function buildBeds() {
  // Umbral proximity hum: mid fifth, closeness controls gain + cutoff.
  humGain = ctx.createGain(); humGain.gain.value = 0;
  humClose = ctx.createBiquadFilter();
  humClose.type = 'bandpass'; humClose.frequency.value = 240; humClose.Q.value = 2.4;
  const humOsc1 = ctx.createOscillator(); humOsc1.type = 'triangle'; humOsc1.frequency.value = 185;
  const humOsc2 = ctx.createOscillator(); humOsc2.type = 'triangle'; humOsc2.frequency.value = 277.5; humOsc2.detune.value = 4;
  const humOsc3 = ctx.createOscillator(); humOsc3.type = 'sawtooth'; humOsc3.frequency.value = 370;
  const h1 = ctx.createGain(); h1.gain.value = 0.55;
  const h2 = ctx.createGain(); h2.gain.value = 0.45;
  const h3 = ctx.createGain(); h3.gain.value = 0.15;
  humOsc1.connect(h1); humOsc2.connect(h2); humOsc3.connect(h3);
  h1.connect(humClose); h2.connect(humClose); h3.connect(humClose);
  humClose.connect(humGain); humGain.connect(sfxBus);
  humOsc1.start(); humOsc2.start(); humOsc3.start();
  const humLfo = ctx.createOscillator(); humLfo.frequency.value = 0.35;
  const humLfoG = ctx.createGain(); humLfoG.gain.value = 18;
  humLfo.connect(humLfoG); humLfoG.connect(humClose.frequency); humLfo.start();

  // Cold drink texture while inside a wall.
  drinkGain = ctx.createGain(); drinkGain.gain.value = 0;
  drinkSynthGain = ctx.createGain(); drinkSynthGain.gain.value = 1;
  const dN = pinkish(drinkSynthGain, true);
  const dBp1 = ctx.createBiquadFilter(); dBp1.type = 'bandpass'; dBp1.frequency.value = 520; dBp1.Q.value = 8;
  const dBp2 = ctx.createBiquadFilter(); dBp2.type = 'bandpass'; dBp2.frequency.value = 1380; dBp2.Q.value = 10;
  // Recreate a slightly richer path: already through pinkish into drinkSynthGain — add beating sines.
  const dS1 = ctx.createOscillator(); dS1.type = 'sine'; dS1.frequency.value = 311;
  const dS2 = ctx.createOscillator(); dS2.type = 'sine'; dS2.frequency.value = 316;
  const dSg = ctx.createGain(); dSg.gain.value = 0.08;
  dS1.connect(dSg); dS2.connect(dSg); dSg.connect(drinkSynthGain);
  drinkSynthGain.connect(drinkGain);
  drinkGain.connect(sfxBus);
  dS1.start(); dS2.start(); dN.start();
  const dLfo = ctx.createOscillator(); dLfo.frequency.value = 0.7;
  const dLfoG = ctx.createGain(); dLfoG.gain.value = 80;
  dLfo.connect(dLfoG); dLfoG.connect(dBp1.frequency); dLfo.start();

  // Evil-sun burn bed (thin mid-high heat, looped).
  burnGain = ctx.createGain(); burnGain.gain.value = 0;
  burnSynthGain = ctx.createGain(); burnSynthGain.gain.value = 1;
  const bN = noiseSrc(true);
  const bHp = ctx.createBiquadFilter(); bHp.type = 'highpass'; bHp.frequency.value = 700;
  const bBp = ctx.createBiquadFilter(); bBp.type = 'bandpass'; bBp.frequency.value = 1400; bBp.Q.value = 3.5;
  bN.connect(bHp); bHp.connect(bBp); bBp.connect(burnSynthGain);
  const bO1 = ctx.createOscillator(); bO1.type = 'sawtooth'; bO1.frequency.value = 622;
  const bO2 = ctx.createOscillator(); bO2.type = 'sawtooth'; bO2.frequency.value = 659;
  const bOg = ctx.createGain(); bOg.gain.value = 0.22;
  bO1.connect(bOg); bO2.connect(bOg); bOg.connect(burnSynthGain);
  burnSynthGain.connect(burnGain);
  burnGain.connect(sfxBus);
  bN.start(); bO1.start(); bO2.start();

  // Gaze whine, panned, instantly muted in a pillar's lee.
  gazeGain = ctx.createGain(); gazeGain.gain.value = 0;
  gazePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  gazeFilt = ctx.createBiquadFilter(); gazeFilt.type = 'bandpass'; gazeFilt.frequency.value = 546; gazeFilt.Q.value = 4.5;
  gazeOsc = ctx.createOscillator(); gazeOsc.type = 'triangle'; gazeOsc.frequency.value = 420;
  const gazeOsc2 = ctx.createOscillator(); gazeOsc2.type = 'sawtooth'; gazeOsc2.frequency.value = 420;
  gazeOsc._twin = gazeOsc2;
  const gz1 = ctx.createGain(); gz1.gain.value = 0.5;
  const gz2 = ctx.createGain(); gz2.gain.value = 0.5;
  gazeOsc.connect(gz1); gazeOsc2.connect(gz2);
  gz1.connect(gazeFilt); gz2.connect(gazeFilt);
  gazeFilt.connect(gazeGain);
  if (gazePan) { gazeGain.connect(gazePan); gazePan.connect(sfxBus); }
  else gazeGain.connect(sfxBus);
  gazeOsc.start(); gazeOsc2.start();
  // Keep the second osc tracking the first via a periodic update in setGaze.

  // Eclipse held note (SFX/bed bus, not muted with music).
  eclipseGain = ctx.createGain(); eclipseGain.gain.value = 0;
  const e1 = ctx.createOscillator(); e1.type = 'sine'; e1.frequency.value = 196;
  const e2 = ctx.createOscillator(); e2.type = 'triangle'; e2.frequency.value = 392;
  const e3 = ctx.createOscillator(); e3.type = 'sine'; e3.frequency.value = 588;
  const eg1 = ctx.createGain(); eg1.gain.value = 0.55;
  const eg2 = ctx.createGain(); eg2.gain.value = 0.30;
  const eg3 = ctx.createGain(); eg3.gain.value = 0.15;
  e1.connect(eg1); e2.connect(eg2); e3.connect(eg3);
  eg1.connect(eclipseGain); eg2.connect(eclipseGain); eg3.connect(eclipseGain);
  const eTrem = ctx.createGain(); eTrem.gain.value = 1;
  eclipseGain.connect(eTrem); eTrem.connect(sfxBus);
  e1.start(); e2.start(); e3.start();
  const eLfo = ctx.createOscillator(); eLfo.frequency.value = 0.18;
  const eLg = ctx.createGain(); eLg.gain.value = 0.12;
  eLfo.connect(eLg); eLg.connect(eTrem.gain); eLfo.start();

  // Fast-forward air bed.
  ffGain = ctx.createGain(); ffGain.gain.value = 0;
  ffFilt = ctx.createBiquadFilter(); ffFilt.type = 'bandpass'; ffFilt.frequency.value = 650; ffFilt.Q.value = 2;
  const ffN = pinkish(ffFilt, true);
  ffFilt.connect(ffGain); ffGain.connect(sfxBus);
  ffN.start();

  // Brazier chord: up to 3 voices (L6 a,b,c and L8 the same count).
  const chordFreqs = [293.66, 440.0, 659.25];
  chordGains = [];
  for (const f of chordFreqs) {
    const cg = ctx.createGain(); cg.gain.value = 0;
    const oA = ctx.createOscillator(); oA.type = 'triangle'; oA.frequency.value = f;
    const oB = ctx.createOscillator(); oB.type = 'sine'; oB.frequency.value = f;
    const ga = ctx.createGain(); ga.gain.value = 0.6;
    const gb = ctx.createGain(); gb.gain.value = 0.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    oA.connect(ga); oB.connect(gb); ga.connect(lp); gb.connect(lp); lp.connect(cg); cg.connect(sfxBus);
    oA.start(); oB.start();
    chordGains.push(cg);
  }
}

function buildMusicInsert() {
  const input = ctx.createGain(); input.gain.value = 1;
  const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 12000; lpf.Q.value = 0.7;
  const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 2800; shelf.gain.value = 0;
  const peak = ctx.createBiquadFilter(); peak.type = 'peaking'; peak.frequency.value = 700; peak.Q.value = 1.1; peak.gain.value = 0;
  const gain = ctx.createGain(); gain.gain.value = 0.85;
  input.connect(lpf); lpf.connect(shelf); shelf.connect(peak); peak.connect(gain);
  musicInsert = { input, output: gain, lpf, shelf, peak, gain };
  applyMusicShape();
  return musicInsert;
}

function applyMusicShape() {
  if (!musicInsert || !ctx) return;
  let g = 0.85, lp = 12000, shelf = 0, peak = 0;
  if (role === 'rest') { g = 0.62; lp = 3200; shelf = -1.5; }
  else if (role === 'combine') { g = 1.05; lp = 18000; shelf = 2.0; }
  // L6-style surge tension: tighten and lean mid, still the same track.
  const ten = clamp(tensionGainParam, 0, 1);
  if (role === 'rest') {
    // keep rest calm; don't let a surge flatten the rest beat
  } else {
    lp = lp * (1 - 0.55 * ten) + 4500 * ten;
    shelf = shelf - 1.5 * ten;
    peak = 2.2 * ten;
    g = g * (1 + 0.08 * ten);
  }
  const tau = 0.35;
  ramp(musicInsert.gain.gain, g, tau);
  ramp(musicInsert.lpf.frequency, lp, tau);
  ramp(musicInsert.shelf.gain, shelf, tau);
  ramp(musicInsert.peak.gain, peak, tau);
}

function pulseHeartbeat() {
  if (!ctx || !sfxBus) return;
  // Mid thud so phones hear it: 240→165 + 290→195 plus a 650 Hz click.
  playTone({ type: 'triangle', f0: 240, f1: 165, peak: 0.38, attack: 0.006, decay: 0.12, filt: { type: 'lowpass', f: 900, Q: 0.8 } });
  playTone({ type: 'triangle', f0: 290, f1: 195, peak: 0.30, attack: 0.006, decay: 0.10, delay: 0.135, filt: { type: 'lowpass', f: 1000, Q: 0.8 } });
  playNoiseBurst({ peak: 0.22, attack: 0.004, decay: 0.022, f: 650, Q: 3 });
}

function heartbeatPeriod() {
  const t = clamp(timeToDark, 0, HEARTBEAT_AT);
  return 0.85 - 0.50 * (1 - t / HEARTBEAT_AT);
}

function tickHeartbeat() {
  if (!ctx || !heartbeatOn) return;
  const t = now();
  if (t >= heartbeatTimer) {
    pulseHeartbeat();
    heartbeatTimer = t + heartbeatPeriod();
  }
  if (typeof requestAnimationFrame === 'function' && ctx.state !== 'closed') {
    requestAnimationFrame(tickHeartbeat);
  }
}

function startHeartbeat() {
  if (heartbeatOn) return;
  heartbeatOn = true;
  heartbeatTimer = now();
  tickHeartbeat();
}

function stopHeartbeat() {
  heartbeatOn = false;
}

// ---- one-shot recipes (synth fallbacks, used when a sample is missing too) ----

function cueCloud(pan, kind) {
  const played = playBuffer('cloud-wind', kind === 'train' ? 0.32 : 0.30, pan, kind === 'train' ? 0.92 : 1);
  if (played) return;
  // Pink swell 2.2 s
  const t = now();
  const src = noiseSrc(false);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 2.2;
  bp.frequency.setValueAtTime(320, t);
  bp.frequency.linearRampToValueAtTime(980, t + 0.9);
  bp.frequency.linearRampToValueAtTime(420, t + 2.2);
  const { g, stop } = envGain(0.30, 0.9, 1.3, t, panned(sfxBus, pan));
  src.connect(bp); bp.connect(g);
  src.start(t); src.stop(stop);
}

function cueBlacktwin(pan) {
  // Prefer a darker reverse of the generated cloud-wind when that file is in use.
  const buf = samples.get('cloud-wind');
  if (elCloudWind && buf) {
    let rev = samples.get('__cloud-rev');
    if (!rev) {
      rev = ctx.createBuffer(1, buf.length, buf.sampleRate);
      const src = buf.getChannelData(0), dst = rev.getChannelData(0);
      for (let i = 0, n = src.length; i < n; i++) dst[i] = src[n - 1 - i];
      samples.set('__cloud-rev', rev);
    }
    const t = now();
    const s = ctx.createBufferSource(); s.buffer = rev; s.playbackRate.value = 0.80;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1450;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 320; pk.gain.value = 4; pk.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.value = 0.38;
    s.connect(pk); pk.connect(lp); lp.connect(g); g.connect(panned(sfxBus, pan));
    s.start(t);
    return;
  }
  const played = playBuffer('blacktwin-wind', 0.38, pan, 1);
  if (played) return;
  if (buf) {
    // Reverse in place if we have the source buffer but not the file.
    let rev = samples.get('__cloud-rev');
    if (!rev) {
      rev = ctx.createBuffer(1, buf.length, buf.sampleRate);
      const src = buf.getChannelData(0), dst = rev.getChannelData(0);
      for (let i = 0, n = src.length; i < n; i++) dst[i] = src[n - 1 - i];
      samples.set('__cloud-rev', rev);
    }
    const t = now();
    const s = ctx.createBufferSource(); s.buffer = rev; s.playbackRate.value = 0.80;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1450;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 320; pk.gain.value = 4; pk.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.value = 0.38;
    s.connect(pk); pk.connect(lp); lp.connect(g); g.connect(panned(sfxBus, pan));
    s.start(t);
    return;
  }
  cueCloud(pan);
}

function cueBoughCreak(pan) {
  if (playBuffer('bough-creak', 0.34, pan, 1)) return;
  playTone({ type: 'sawtooth', f0: 240, f1: 185, peak: 0.32, attack: 0.08, decay: 0.95, pan, filt: { type: 'bandpass', f: 480, Q: 5 } });
}

function cueBoughHiss(pan) {
  if (playBuffer('bough-hiss', 0.30, pan, 1)) return;
  playNoiseBurst({ peak: 0.28, attack: 0.18, decay: 1.1, pan, f: 2000, Q: 1.8 });
}

function cueTideSwell(pan) {
  if (playBuffer('tide-swell', 0.32, pan, 1)) return;
  playTone({ type: 'triangle', f0: 190, f1: 250, peak: 0.26, attack: 0.6, decay: 1.5, pan });
  playNoiseBurst({ peak: 0.22, attack: 0.4, decay: 1.6, pan, f: 700, Q: 2.4 });
}

function cueTideEbb(pan) {
  if (playBuffer('tide-ebb', 0.28, pan, 1)) return;
  playTone({ type: 'triangle', f0: 250, f1: 180, peak: 0.20, attack: 0.15, decay: 1.4, pan });
  playNoiseBurst({ peak: 0.18, attack: 0.2, decay: 1.3, pan, f: 600, Q: 2.2 });
}

function cueMoonpetal(pan) {
  if (playBuffer('moonpetal-chime', 0.36, pan, 1)) return;
  playTone({ type: 'sine', f0: 1320, f1: 1760, peak: 0.22, attack: 0.01, decay: 1.0, pan });
  playTone({ type: 'sine', f0: 1760, f1: 1980, peak: 0.16, attack: 0.01, decay: 1.1, delay: 0.06, pan });
  playTone({ type: 'triangle', f0: 990, peak: 0.12, attack: 0.01, decay: 0.9, delay: 0.12, pan });
}

function cueOrrery(pan) {
  if (playBuffer('orrery-tick', 0.28, pan, 1)) return;
  playNoiseBurst({ peak: 0.22, attack: 0.008, decay: 0.35, pan, f: 700, Q: 3 });
  playTone({ type: 'triangle', f0: 800, f1: 500, peak: 0.20, attack: 0.004, decay: 0.4, pan, filt: { type: 'bandpass', f: 800, Q: 2.5 } });
}

function cueLouvre(pan) {
  if (playBuffer('louvre-rattle', 0.30, pan, 1)) return;
  for (let i = 0; i < 5; i++) {
    playNoiseBurst({ peak: 0.28, attack: 0.004, decay: 0.07, delay: i * 0.09, pan, f: 1150, Q: 4 });
  }
}

function cueHourgateOpen(pan) {
  if (playBuffer('hourgate-open', 0.42, pan, 1)) return;
  playTone({ type: 'sine', f0: 587, peak: 0.28, attack: 0.02, decay: 1.3, pan });
  playTone({ type: 'sine', f0: 880, peak: 0.20, attack: 0.02, decay: 1.4, delay: 0.04, pan });
}

function cueHourgateClose(pan) {
  if (playBuffer('hourgate-close', 0.40, pan, 1)) return;
  playTone({ type: 'sine', f0: 587, peak: 0.28, attack: 0.015, decay: 1.0, pan });
  playTone({ type: 'sine', f0: 440, peak: 0.26, attack: 0.015, decay: 1.1, delay: 0.38, pan });
}

function cueEclipseSwell(pan) {
  if (playBuffer('eclipse-swell', 0.36, pan, 1)) return;
  playNoiseBurst({ peak: 0.34, attack: 0.4, decay: 1.6, pan, f: 500, Q: 1.8 });
  playTone({ type: 'triangle', f0: 220, f1: 280, peak: 0.22, attack: 0.35, decay: 1.6, pan });
}

function cueEclipseRelease(pan) {
  if (playBuffer('eclipse-release', 0.32, pan, 1)) return;
  playNoiseBurst({ peak: 0.28, attack: 0.08, decay: 1.6, pan, f: 700, Q: 1.6 });
  playTone({ type: 'triangle', f0: 280, f1: 196, peak: 0.18, attack: 0.1, decay: 1.5, pan });
}

function cueFrontDrum(pan) {
  if (playBuffer('front-drum', 0.44, pan, 1)) return;
  playTone({ type: 'triangle', f0: 210, f1: 155, peak: 0.40, attack: 0.006, decay: 0.28, pan, filt: { type: 'lowpass', f: 800, Q: 0.8 } });
  playNoiseBurst({ peak: 0.28, attack: 0.003, decay: 0.04, pan, f: 420, Q: 2.4 });
  playTone({ type: 'triangle', f0: 210, f1: 155, peak: 0.36, attack: 0.006, decay: 0.28, delay: 0.36, pan, filt: { type: 'lowpass', f: 800, Q: 0.8 } });
  playNoiseBurst({ peak: 0.24, attack: 0.003, decay: 0.04, delay: 0.36, pan, f: 420, Q: 2.4 });
}

function cueWhoomp(pan) {
  if (playBuffer('brazier-whoomp', 0.46, pan, 1)) return;
  playTone({ type: 'triangle', f0: 220, f1: 140, peak: 0.36, attack: 0.01, decay: 0.5, pan });
  playNoiseBurst({ peak: 0.28, attack: 0.008, decay: 0.25, pan, f: 600, Q: 1.6 });
  playTone({ type: 'sine', f0: 392, f1: 523, peak: 0.18, attack: 0.02, decay: 0.7, delay: 0.05, pan });
}

function cueBridgeShimmer(pan) {
  playTone({ type: 'sine', f0: 880, peak: 0.14, attack: 0.04, decay: 0.7, pan });
  playTone({ type: 'sine', f0: 1320, peak: 0.11, attack: 0.05, decay: 0.7, delay: 0.04, pan });
  playTone({ type: 'triangle', f0: 1760, peak: 0.08, attack: 0.05, decay: 0.6, delay: 0.08, pan });
}

function cueBridgeFade(pan) {
  playTone({ type: 'triangle', f0: 1175, f1: 587, peak: 0.28, attack: 0.05, decay: 1.4, pan, filt: { type: 'bandpass', f: 1000, Q: 1.5 } });
  playTone({ type: 'sine', f0: 1760, f1: 880, peak: 0.18, attack: 0.05, decay: 1.4, pan });
}

function cueIslet(pan) {
  if (playBuffer('islet-rise', 0.34, pan, 1)) return;
  playTone({ type: 'sawtooth', f0: 175, f1: 150, peak: 0.22, attack: 0.4, decay: 1.5, pan, filt: { type: 'bandpass', f: 280, Q: 1.8 } });
  playTone({ type: 'triangle', f0: 233, f1: 190, peak: 0.18, attack: 0.4, decay: 1.5, pan, filt: { type: 'bandpass', f: 780, Q: 3 } });
  playNoiseBurst({ peak: 0.20, attack: 0.3, decay: 1.5, pan, f: 500, Q: 1.6 });
}

function cuePoolShimmer(pan) {
  playTone({ type: 'sine', f0: 990, peak: POOL_GAIN * 0.7, attack: 0.05, decay: 0.6, pan });
  playTone({ type: 'sine', f0: 1480, peak: POOL_GAIN * 0.5, attack: 0.06, decay: 0.55, delay: 0.05, pan });
}

function cuePoolLeave(pan) {
  playTone({ type: 'triangle', f0: 784, f1: 392, peak: POOL_GAIN + 0.04, attack: 0.08, decay: 1.6, pan, filt: { type: 'lowpass', f: 1600, Q: 0.8 } });
  playTone({ type: 'sine', f0: 1175, f1: 587, peak: POOL_GAIN * 0.7, attack: 0.08, decay: 1.5, pan });
}

function cueSunSwing(pan) {
  playTone({ type: 'triangle', f0: 196, f1: 165, peak: SUNSWING_GAIN, attack: 1.2, decay: 2.0, pan, filt: { type: 'lowpass', f: 900, Q: 0.7 } });
  playNoiseBurst({ peak: SUNSWING_GAIN * 0.6, attack: 1.0, decay: 2.2, pan, f: 400, Q: 1.4 });
}

function cueGenericWall(pan) {
  playTone({ type: 'triangle', f0: 196, f1: 233, peak: 0.22, attack: 0.4, decay: 1.4, pan, filt: { type: 'bandpass', f: 280, Q: 2 } });
  playNoiseBurst({ peak: 0.16, attack: 0.3, decay: 1.4, pan, f: 500, Q: 1.8 });
}

function cueGenericPlatform(pan) {
  cueIslet(pan);
}

function cueEvilApproach(pan) {
  playTone({ type: 'sawtooth', f0: 494, f1: 622, peak: 0.18, attack: 0.4, decay: 1.6, pan, filt: { type: 'bandpass', f: 900, Q: 3 } });
  playNoiseBurst({ peak: 0.14, attack: 0.5, decay: 1.6, pan, f: 1600, Q: 2.2 });
}

function cueWhoosh(on) {
  if (on) {
    // Attack arch into a gentle held bed.
    playNoiseBurst({ peak: 0.22, attack: 0.22, decay: 0.7, f: 900, Q: 2 });
    playTone({ type: 'sine', f0: 523, f1: 784, peak: 0.08, attack: 0.22, decay: 0.7 });
    if (ffFilt) {
      const t = now();
      ffFilt.frequency.setValueAtTime(340, t);
      ffFilt.frequency.linearRampToValueAtTime(1750, t + 0.35);
      ffFilt.frequency.linearRampToValueAtTime(650, t + 0.9);
    }
    ramp(ffGain.gain, 0.14, 0.2);
  } else {
    if (ffFilt) {
      const t = now();
      ffFilt.frequency.cancelScheduledValues(t);
      ffFilt.frequency.setValueAtTime(ffFilt.frequency.value, t);
      ffFilt.frequency.linearRampToValueAtTime(460, t + 0.28);
    }
    linearTo(ffGain.gain, 0.0001, 0.28);
  }
}

function cueLampSettle() {
  const played = playBuffer('lamp-settle', 0.24, 0, 1);
  if (played) { settleSrc = played; return; }
  playTone({ type: 'sine', f0: 392, f1: 523, peak: 0.16, attack: 0.04, decay: 1.0 });
  playTone({ type: 'triangle', f0: 659, peak: 0.10, attack: 0.05, decay: 1.1, delay: 0.08 });
}

function fadeSettle() {
  if (!settleSrc || !settleSrc.g) return;
  try { linearTo(settleSrc.g.gain, 0.0001, 0.12); } catch (e) {}
  settleSrc = null;
}

function cueResolve() {
  if (playBuffer('good-sun-resolve', 0.48, 0, 1)) return;
  playTone({ type: 'triangle', f0: 294, peak: 0.16, attack: 0.02, decay: 1.6 });
  playTone({ type: 'triangle', f0: 330, peak: 0.15, attack: 0.02, decay: 1.6, delay: 0.32 });
  playTone({ type: 'sine', f0: 440, peak: 0.15, attack: 0.02, decay: 1.7, delay: 0.68 });
  playTone({ type: 'sine', f0: 587, peak: 0.14, attack: 0.02, decay: 1.8, delay: 1.15 });
}

function cueRimeThenResolve() {
  const played = playBuffer('rime-lantern', 0.54, 0, 1);
  const lead = played && played.dur ? Math.max(0.4, played.dur - 0.55) : 3.5;
  // Flow into the shared resolve as the relight settles (level end).
  const t = now();
  const startAt = t + lead;
  // Schedule via a silent gain delay by starting the buffer later.
  const buf = samples.get('good-sun-resolve');
  if (buf) {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 0.48;
    src.connect(g); g.connect(sfxBus);
    src.start(startAt);
  } else {
    const dt = lead;
    playTone({ type: 'triangle', f0: 294, peak: 0.16, attack: 0.02, decay: 1.6, delay: dt });
    playTone({ type: 'triangle', f0: 330, peak: 0.15, attack: 0.02, decay: 1.6, delay: dt + 0.32 });
    playTone({ type: 'sine', f0: 440, peak: 0.15, attack: 0.02, decay: 1.7, delay: dt + 0.68 });
    playTone({ type: 'sine', f0: 587, peak: 0.14, attack: 0.02, decay: 1.8, delay: dt + 1.15 });
  }
}

function pulseTension() {
  tensionGainParam = 1;
  applyMusicShape();
  // Decay over ~5 s of wall-clock / audio time.
  const startedAt = now();
  const step = () => {
    if (!ctx) return;
    const u = clamp((now() - startedAt) / 5, 0, 1);
    tensionGainParam = 1 - u;
    applyMusicShape();
    if (u < 1 && typeof requestAnimationFrame === 'function') requestAnimationFrame(step);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(step);
  else {
    // Offline / no rAF: schedule a simple target halfway.
    tensionGainParam = 0;
    applyMusicShape();
  }
}

function changed(key, value) {
  if (lastDiscrete.get(key) === value) return false;
  lastDiscrete.set(key, value);
  return true;
}

// ---- Coder hooks ----

function onMoverTelegraph(type, dir, eta, kind) {
  if (!ensureReady()) return;
  const pan = panFromDir(dir);
  const k = (kind || '').toLowerCase();
  const typ = (type || '').toLowerCase();
  const e = eta == null ? null : +eta;

  if (k === 'bough-hiss' || k === 'bough_hiss') return cueBoughHiss(pan);
  if (k === 'bough' || k === 'bough-creak' || k === 'bough_creak' || k === 'sway') return cueBoughCreak(pan);
  if (k === 'tide-ebb' || k === 'tide_ebb') return cueTideEbb(pan);
  if (k === 'tide' || k === 'tide-swell' || k === 'tide_swell') return cueTideSwell(pan);
  if (k === 'moonpetal' || k === 'moonpetals') return cueMoonpetal(pan);
  if (k === 'orrery' || k === 'rotor') return cueOrrery(pan);
  if (k === 'louvre' || k === 'shutter') return cueLouvre(pan);
  if (k === 'hourgate-close' || k === 'hourgate_close' || (k === 'hourgate' && e != null && e >= 2.2)) return cueHourgateClose(pan);
  if (k === 'hourgate' || k === 'hourgate-open' || k === 'hourgate_open') return cueHourgateOpen(pan);
  if (k === 'bridge-fade' || k === 'bridge_fade' || k === 'lightbridge-fade' || (k === 'bridge' && e != null && e > 0 && e <= 1.8)) return cueBridgeFade(pan);
  if (k === 'bridge' || k === 'lightbridge' || k === 'bridge-appear') return cueBridgeShimmer(pan);
  if (k === 'islet' || k === 'drift') return cueIslet(pan);
  if (k === 'blacktwin' || k === 'mirror') return cueBlacktwin(pan);
  if (k === 'pool-leave' || k === 'pool_leave' || (k === 'pool' && e != null && e >= 2.2)) return cuePoolLeave(pan);
  if (k === 'pool') return cuePoolShimmer(pan);
  if (k === 'sunswing' || k === 'sun-swing' || k === 'sun_swing') return cueSunSwing(pan);
  if (k === 'train') return cueCloud(pan, 'train');
  if (k === 'cloud') return cueCloud(pan);
  if (k === 'front' || k === 'surge') { pulseTension(); return cueFrontDrum(pan); }

  // Fallback by Coder's five types when kind is absent.
  if (typ === 'cloud') return cueCloud(pan);
  if (typ === 'eclipse') {
    // Approach: held note rises; swell one-shot is driven by setEclipse(t) when possible.
    ramp(eclipseGain.gain, 0.28, 0.4);
    return;
  }
  if (typ === 'evil') return cueEvilApproach(pan);
  if (typ === 'platform') return cueGenericPlatform(pan);
  if (typ === 'wall') return cueGenericWall(pan);
}

function setUmbral(proximity, inside) {
  if (!ensureReady()) return;
  umbralProx = clamp(+proximity || 0, 0, 1);
  umbralInside = !!inside;
  const closeness = umbralProx;
  ramp(humGain.gain, 0.28 * Math.pow(closeness, 1.6), 0.12);
  if (humClose) ramp(humClose.frequency, 240 + 340 * closeness, 0.12);
  ramp(drinkGain.gain, umbralInside ? (drinkLoopSrc ? 0.28 : 0.36) : 0.0001, umbralInside ? 0.08 : 0.12);
}

function setBurning(on) {
  if (!ensureReady()) return;
  const v = !!on;
  if (!changed('burning', v)) return;
  burning = v;
  ramp(burnGain.gain, burning ? (burnLoopSrc ? 0.30 : 0.38) : 0.0001, burning ? 0.1 : 0.2);
}

function onLampArrive() {
  if (!ensureReady()) return;
  lastArriveT = now();
  cueLampSettle();
}

function onLampRest() {
  if (!ensureReady()) return;
  // Walking in and pressing E: drop the quiet arrival, keep the rest confirmation (existing sfx('lamp-rest')).
  if (now() - lastArriveT <= SETTLE_REST_WINDOW) fadeSettle();
}

function setFastForward(on) {
  if (!ensureReady()) return;
  const v = !!on;
  if (!changed('ff', v)) return;
  ffOn = v;
  cueWhoosh(ffOn);
}

function setRoomRole(next) {
  if (!ensureReady()) return;
  let r = next;
  if (r == null || r === '' || r === 'default' || r === 'normal') r = 'default';
  if (r !== 'rest' && r !== 'combine') r = 'default';
  if (!changed('role', r)) return;
  role = r;
  applyMusicShape();
}

function setEclipse(tVal) {
  if (!ensureReady()) return;
  const t = clamp(+tVal || 0, 0, 1);
  lastEclipse = t;
  ramp(eclipseGain.gain, 0.32 * Math.pow(t, 0.8), 0.2);
  if (t < 0.05) {
    swellArmed = true;
    releaseArmed = false;
    eclipseWasHigh = false;
    return;
  }
  if (t >= 0.7) eclipseWasHigh = true;
  if (swellArmed && t >= 0.7) {
    swellArmed = false;
    releaseArmed = true;
    cueEclipseSwell(0);
  }
  if (releaseArmed && eclipseWasHigh && t <= 0.3) {
    releaseArmed = false;
    swellArmed = true;
    cueEclipseRelease(0);
  }
}

function setBrazierChord(n) {
  if (!ensureReady()) return;
  const count = clamp(Math.round(+n || 0), 0, chordGains.length);
  if (count > lastBrazier) cueWhoomp(0);
  lastBrazier = count;
  for (let i = 0; i < chordGains.length; i++) {
    ramp(chordGains[i].gain, i < count ? 0.08 : 0.0001, i < count ? 0.13 : 0.3);
  }
}

function setGaze(near, inLee) {
  if (!ensureReady()) return;
  const n = clamp(+near || 0, 0, 1);
  const lee = !!inLee;
  const freq = 420 + 1060 * n;
  ramp(gazeOsc.frequency, freq, 0.05);
  if (gazeOsc._twin) ramp(gazeOsc._twin.frequency, freq, 0.05);
  if (gazeFilt) ramp(gazeFilt.frequency, freq * 1.3, 0.05);
  if (lee && !gazeLee) {
    // Instant quiet: complete the mute in 60 ms.
    linearTo(gazeGain.gain, 0.0001, LEE_MUTE_S);
  } else if (!lee) {
    const target = 0.36 * Math.pow(n, 1.4);
    ramp(gazeGain.gain, target, 0.05);
  }
  gazeLee = lee;
}

function setGazePan(pan) {
  if (gazePan) ramp(gazePan.pan, clamp(pan, -1, 1), 0.08);
}

function onRimeLanternRelight() {
  if (!ensureReady()) return;
  cueRimeThenResolve();
}

function setTimeToDark(seconds) {
  if (!ensureReady()) return;
  const s = (seconds == null || !isFinite(seconds)) ? Infinity : +seconds;
  timeToDark = s;
  if (s <= HEARTBEAT_AT) startHeartbeat();
  else stopHeartbeat();
}

function onLevelResolved() {
  if (!ensureReady()) return;
  cueResolve();
}

function setSurgeTension(amount) {
  if (!ensureReady()) return;
  tensionGainParam = clamp(+amount || 0, 0, 1);
  applyMusicShape();
}

function isSuspendedBrowserCtx(c) {
  if (!c || c.state !== 'suspended') return false;
  const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  return !!(AC && c instanceof AC);
}

function ensureReady() {
  return !!(ctx && sfxBus && started && bedsBuilt && !isSuspendedBrowserCtx(ctx));
}

/**
 * @param {AudioContext|OfflineAudioContext} context
 * @param {AudioNode|{sfxOut?: AudioNode, musicOut?: AudioNode}} out
 * @param {{ sampleBase?: string, musicInsert?: boolean }} [opts]
 */
export function init(context, out, opts = {}) {
  ctx = context;
  noiseBuf = null;
  samples = samples || new Map();
  lastDiscrete = new Map();
  lastBrazier = 0;
  lastEclipse = 0;
  tensionGainParam = 0;
  role = 'default';
  heartbeatOn = false;
  bedsBuilt = false;
  const sfxOut = (out && out.connect) ? out : (out && out.sfxOut);
  if (!sfxOut) throw new Error('v7audio.init requires an output AudioNode (the sfx bus)');
  buildSfxChain(sfxOut);
  if (isSuspendedBrowserCtx(ctx)) {
    // Defer starting continuous oscillators until a user gesture resumes the browser AudioContext.
    const onResume = () => {
      if (!ctx || ctx.state !== 'running') return;
      ctx.removeEventListener('statechange', onResume);
      if (!bedsBuilt) {
        buildBeds();
        bedsBuilt = true;
        if (samples && samples.size) attachLoopBeds();
      }
    };
    ctx.addEventListener('statechange', onResume);
  } else {
    buildBeds();
    bedsBuilt = true;
  }
  buildMusicInsert();
  if (opts.sampleBase) sampleBase = opts.sampleBase;
  started = true;
  return api;
}

export function getMusicInsert() { return musicInsert; }

function attachLoopBeds() {
  if (!bedsBuilt || isSuspendedBrowserCtx(ctx)) return;
  function startLoop(name, dest, synthGain) {
    const buf = samples.get(name);
    if (!buf || !dest || !ctx) return null;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.connect(dest);
    try { s.start(); } catch (e) {}
    if (synthGain) ramp(synthGain.gain, 0.0001, 0.05);
    return s;
  }
  if (drinkLoopSrc) {
    try { drinkLoopSrc.stop(); } catch (e) {}
    drinkLoopSrc = null;
  }
  if (burnLoopSrc) {
    try { burnLoopSrc.stop(); } catch (e) {}
    burnLoopSrc = null;
  }
  drinkLoopSrc = startLoop('umbral-drink', drinkGain, drinkSynthGain);
  burnLoopSrc = startLoop('evil-burn', burnGain, burnSynthGain);
}

export async function loadSamples(base = sampleBase) {
  if (!ctx) throw new Error('init() first');
  const root = base || (typeof import.meta !== 'undefined' && import.meta.url ? new URL('.', import.meta.url).href : './');
  sampleBase = root;
  elCloudWind = false;
  const jobs = Object.entries(SAMPLE_FILES).map(async ([name, files]) => {
    const list = Array.isArray(files) ? files : [files];
    let lastErr = null;
    for (const file of list) {
      const url = new URL(file, root).href;
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status + ' ' + file);
        const arr = await res.arrayBuffer();
        const buf = await new Promise((resolve, reject) => {
          ctx.decodeAudioData(arr.slice(0), resolve, reject);
        });
        samples.set(name, buf);
        if (name === 'cloud-wind' && String(file).indexOf('sfx/') === 0) elCloudWind = true;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (lastErr && !samples.has(name)) {
      console.warn('Lumen v7: could not load', name, lastErr && lastErr.message);
    }
  });
  await Promise.all(jobs);
  attachLoopBeds();
  return [...samples.keys()];
}

export const hooks = {
  onMoverTelegraph,
  setUmbral,
  setBurning,
  onLampArrive,
  setFastForward,
  setRoomRole,
  setEclipse,
  setBrazierChord,
  setGaze,
  onRimeLanternRelight,
  setTimeToDark,
  // Extra helpers Coder can call; not in the official setAudioHooks list.
  onLampRest,
  onLevelResolved,
  setSurgeTension,
  setGazePan,
};

export async function connectAudioHooks(path) {
  const p = path
    || (typeof globalThis !== 'undefined' && globalThis.LUMEN_AUDIO_HOOKS_PATH)
    || AUDIO_HOOKS_PATH_DEFAULT;
  const mod = await import(/* @vite-ignore */ p);
  if (mod && typeof mod.setAudioHooks === 'function') mod.setAudioHooks(hooks);
  return mod;
}

// Register at load time when Coder's module is reachable. The demo stays
// standalone via init(ctx, out) if this import fails.
if (typeof globalThis !== 'undefined' && globalThis.LUMEN_SKIP_AUDIO_HOOKS !== true) {
  connectAudioHooks().catch(() => { /* demo, or hooks file not on this branch yet */ });
}

export const cues = {
  cloud: () => cueCloud(0),
  train: () => cueCloud(0, 'train'),
  blacktwin: () => cueBlacktwin(0),
  'bough-creak': () => cueBoughCreak(0),
  'bough-hiss': () => cueBoughHiss(0),
  'tide-swell': () => cueTideSwell(0),
  'tide-ebb': () => cueTideEbb(0),
  moonpetal: () => cueMoonpetal(0),
  orrery: () => cueOrrery(0),
  louvre: () => cueLouvre(0),
  'hourgate-open': () => cueHourgateOpen(0),
  'hourgate-close': () => cueHourgateClose(0),
  'eclipse-swell': () => cueEclipseSwell(0),
  'eclipse-release': () => cueEclipseRelease(0),
  'front-drum': () => { pulseTension(); cueFrontDrum(0); },
  whoomp: () => cueWhoomp(0),
  'bridge-shimmer': () => cueBridgeShimmer(0),
  'bridge-fade': () => cueBridgeFade(0),
  islet: () => cueIslet(0),
  'pool-shimmer': () => cuePoolShimmer(0),
  'pool-leave': () => cuePoolLeave(0),
  sunswing: () => cueSunSwing(0),
  'evil-approach': () => cueEvilApproach(0),
  'generic-wall': () => cueGenericWall(0),
  settle: () => onLampArrive(),
  whooshOn: () => setFastForward(true),
  whooshOff: () => setFastForward(false),
  resolve: () => onLevelResolved(),
  rime: () => onRimeLanternRelight(),
  heartbeat: () => pulseHeartbeat(),
};

const api = {
  init,
  loadSamples,
  hooks,
  cues,
  getMusicInsert,
  connectAudioHooks,
  pulseHeartbeat,
};

export default api;
