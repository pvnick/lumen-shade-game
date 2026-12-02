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
let sfxMaster = null;    // end of the sfx chain: faded on background / suspend
let bedBus = null;       // continuous beds only: ducked while the level menu is open
let paused = false;      // level menu open (the game stops calling the hooks, so beds would otherwise hang)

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
  // cancelAndHoldAtTime proved unreliable on some engines (the held value was dropped and the next ramp jumped), so
  // read the live value and pin it explicitly.
  param.cancelScheduledValues(t);
  param.setValueAtTime(from, t);
  param.setTargetAtTime(value, t, Math.max(0.008, tau));
}

function linearTo(param, value, dur) {
  if (!param || !ctx) return;
  const t = now();
  const from = param.value;
  // cancelAndHoldAtTime proved unreliable on some engines (the held value was dropped and the next ramp jumped), so
  // read the live value and pin it explicitly.
  param.cancelScheduledValues(t);
  param.setValueAtTime(from, t);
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
  sfxMaster = g;
  bedBus = ctx.createGain();
  bedBus.gain.value = paused ? 0 : 1;
  bedBus.connect(hpf);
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
  humClose.connect(humGain); humGain.connect(bedBus);
  humOsc1.start(); humOsc2.start(); humOsc3.start();
  const humLfo = ctx.createOscillator(); humLfo.frequency.value = 0.35;
  const humLfoG = ctx.createGain(); humLfoG.gain.value = 18;
  humLfo.connect(humLfoG); humLfoG.connect(humClose.frequency); humLfo.start();

  // Cold drink texture while inside a wall.
  drinkGain = ctx.createGain(); drinkGain.gain.value = 0;
  drinkSynthGain = ctx.createGain(); drinkSynthGain.gain.value = 1;
  const dN = pinkish(drinkSynthGain, true);
  // Pink noise plus two beating sines (the unused band-pass and LFO nodes were removed).
  const dS1 = ctx.createOscillator(); dS1.type = 'sine'; dS1.frequency.value = 311;
  const dS2 = ctx.createOscillator(); dS2.type = 'sine'; dS2.frequency.value = 316;
  const dSg = ctx.createGain(); dSg.gain.value = 0.08;
  dS1.connect(dSg); dS2.connect(dSg); dSg.connect(drinkSynthGain);
  drinkSynthGain.connect(drinkGain);
  drinkGain.connect(bedBus);
  dS1.start(); dS2.start(); dN.start();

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
  burnGain.connect(bedBus);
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
  if (gazePan) { gazeGain.connect(gazePan); gazePan.connect(bedBus); }
  else gazeGain.connect(bedBus);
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
  eclipseGain.connect(eTrem); eTrem.connect(bedBus);
  e1.start(); e2.start(); e3.start();
  const eLfo = ctx.createOscillator(); eLfo.frequency.value = 0.18;
  const eLg = ctx.createGain(); eLg.gain.value = 0.12;
  eLfo.connect(eLg); eLg.connect(eTrem.gain); eLfo.start();

  // Fast-forward air bed.
  ffGain = ctx.createGain(); ffGain.gain.value = 0;
  ffFilt = ctx.createBiquadFilter(); ffFilt.type = 'bandpass'; ffFilt.frequency.value = 650; ffFilt.Q.value = 2;
  const ffN = pinkish(ffFilt, true);
  ffFilt.connect(ffGain); ffGain.connect(bedBus);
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
    oA.connect(ga); oB.connect(gb); ga.connect(lp); gb.connect(lp); lp.connect(cg); cg.connect(bedBus);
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
  playTone({ type: 'triangle', f0: 240, f1: 165, peak: 0.34, attack: 0.006, decay: 0.12, filt: { type: 'lowpass', f: 900, Q: 0.8 } });
  playTone({ type: 'triangle', f0: 290, f1: 195, peak: 0.27, attack: 0.006, decay: 0.10, delay: 0.135, filt: { type: 'lowpass', f: 1000, Q: 0.8 } });
  playNoiseBurst({ peak: 0.18, attack: 0.004, decay: 0.022, f: 650, Q: 3 });
}

function heartbeatPeriod() {
  const t = clamp(timeToDark, 0, HEARTBEAT_AT);
  return 0.85 - 0.50 * (1 - t / HEARTBEAT_AT);
}

let heartbeatRaf = null;
function tickHeartbeat() {
  heartbeatRaf = null;
  if (!ctx || !heartbeatOn) return;
  const t = now();
  if (t >= heartbeatTimer) {
    if (liveNow() && !paused) pulseHeartbeat();
    heartbeatTimer = t + heartbeatPeriod();
  }
  if (typeof requestAnimationFrame === 'function' && ctx.state !== 'closed' && heartbeatRaf === null) {
    heartbeatRaf = requestAnimationFrame(tickHeartbeat);
  }
}

function startHeartbeat() {
  if (heartbeatOn) return;
  heartbeatOn = true;
  heartbeatTimer = now();
  if (heartbeatRaf === null) tickHeartbeat(); // one rAF chain only, even after a quick stop/start
}

function stopHeartbeat() {
  heartbeatOn = false;
  if (heartbeatRaf !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(heartbeatRaf);
  heartbeatRaf = null;
}

// ---- one-shot recipes (synth fallbacks, used when a sample is missing too) ----

function cueCloud(pan, kind) {
  const played = playBuffer('cloud-wind', kind === 'train' ? 0.24 : 0.28, pan, kind === 'train' ? 0.92 : 1);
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
    const g = ctx.createGain(); g.gain.value = 0.34;
    s.connect(pk); pk.connect(lp); lp.connect(g); g.connect(panned(sfxBus, pan));
    s.start(t);
    return;
  }
  const played = playBuffer('blacktwin-wind', 0.34, pan, 1);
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
    const g = ctx.createGain(); g.gain.value = 0.34;
    s.connect(pk); pk.connect(lp); lp.connect(g); g.connect(panned(sfxBus, pan));
    s.start(t);
    return;
  }
  cueCloud(pan);
}

function cueBoughCreak(pan) {
  if (playBuffer('bough-creak', 0.28, pan, 1)) return;
  playTone({ type: 'sawtooth', f0: 240, f1: 185, peak: 0.32, attack: 0.08, decay: 0.95, pan, filt: { type: 'bandpass', f: 480, Q: 5 } });
}

function cueBoughHiss(pan) {
  if (playBuffer('bough-hiss', 0.30, pan, 1)) return;
  playNoiseBurst({ peak: 0.28, attack: 0.18, decay: 1.1, pan, f: 2000, Q: 1.8 });
}

function cueTideSwell(pan) {
  if (playBuffer('tide-swell', 0.76, pan, 1)) return;
  playTone({ type: 'triangle', f0: 190, f1: 250, peak: 0.26, attack: 0.6, decay: 1.5, pan });
  playNoiseBurst({ peak: 0.22, attack: 0.4, decay: 1.6, pan, f: 700, Q: 2.4 });
}

function cueTideEbb(pan) {
  if (playBuffer('tide-ebb', 0.22, pan, 1)) return;
  playTone({ type: 'triangle', f0: 250, f1: 180, peak: 0.20, attack: 0.15, decay: 1.4, pan });
  playNoiseBurst({ peak: 0.18, attack: 0.2, decay: 1.3, pan, f: 600, Q: 2.2 });
}

function cueMoonpetal(pan) {
  if (playBuffer('moonpetal-chime', 0.28, pan, 1)) return;
  playTone({ type: 'sine', f0: 1320, f1: 1760, peak: 0.22, attack: 0.01, decay: 1.0, pan });
  playTone({ type: 'sine', f0: 1760, f1: 1980, peak: 0.16, attack: 0.01, decay: 1.1, delay: 0.06, pan });
  playTone({ type: 'triangle', f0: 990, peak: 0.12, attack: 0.01, decay: 0.9, delay: 0.12, pan });
}

function cueOrrery(pan) {
  if (playBuffer('orrery-tick', 0.30, pan, 1)) return;
  playNoiseBurst({ peak: 0.22, attack: 0.008, decay: 0.35, pan, f: 700, Q: 3 });
  playTone({ type: 'triangle', f0: 800, f1: 500, peak: 0.20, attack: 0.004, decay: 0.4, pan, filt: { type: 'bandpass', f: 800, Q: 2.5 } });
}

function cueLouvre(pan) {
  if (playBuffer('louvre-rattle', 0.52, pan, 1)) return;
  for (let i = 0; i < 5; i++) {
    playNoiseBurst({ peak: 0.28, attack: 0.004, decay: 0.07, delay: i * 0.09, pan, f: 1150, Q: 4 });
  }
}

function cueHourgateOpen(pan) {
  if (playBuffer('hourgate-open', 0.35, pan, 1)) return;
  playTone({ type: 'sine', f0: 587, peak: 0.28, attack: 0.02, decay: 1.3, pan });
  playTone({ type: 'sine', f0: 880, peak: 0.20, attack: 0.02, decay: 1.4, delay: 0.04, pan });
}

function cueHourgateClose(pan) {
  if (playBuffer('hourgate-close', 0.46, pan, 1)) return;
  playTone({ type: 'sine', f0: 587, peak: 0.28, attack: 0.015, decay: 1.0, pan });
  playTone({ type: 'sine', f0: 440, peak: 0.26, attack: 0.015, decay: 1.1, delay: 0.38, pan });
}

function cueEclipseSwell(pan) {
  if (playBuffer('eclipse-swell', 0.44, pan, 1)) return;
  playNoiseBurst({ peak: 0.34, attack: 0.4, decay: 1.6, pan, f: 500, Q: 1.8 });
  playTone({ type: 'triangle', f0: 220, f1: 280, peak: 0.22, attack: 0.35, decay: 1.6, pan });
}

function cueEclipseRelease(pan) {
  if (playBuffer('eclipse-release', 0.28, pan, 1)) return;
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
  if (playBuffer('brazier-whoomp', 0.42, pan, 1)) return;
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
  playTone({ type: 'triangle', f0: 1175, f1: 587, peak: 0.18, attack: 0.05, decay: 1.4, pan, filt: { type: 'bandpass', f: 1000, Q: 1.5 } });
  playTone({ type: 'sine', f0: 1760, f1: 880, peak: 0.11, attack: 0.05, decay: 1.4, pan });
}

function cueIslet(pan) {
  if (playBuffer('islet-rise', 0.28, pan, 1)) return;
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
  playTone({ type: 'sawtooth', f0: 494, f1: 622, peak: 0.34, attack: 0.4, decay: 1.6, pan, filt: { type: 'bandpass', f: 900, Q: 3 } });
  playNoiseBurst({ peak: 0.26, attack: 0.5, decay: 1.6, pan, f: 1600, Q: 2.2 });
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
  const played = playBuffer('lamp-settle', 0.14, 0, 1);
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
  if (playBuffer('good-sun-resolve', 0.40, 0, 1)) return;
  playTone({ type: 'triangle', f0: 294, peak: 0.16, attack: 0.02, decay: 1.6 });
  playTone({ type: 'triangle', f0: 330, peak: 0.15, attack: 0.02, decay: 1.6, delay: 0.32 });
  playTone({ type: 'sine', f0: 440, peak: 0.15, attack: 0.02, decay: 1.7, delay: 0.68 });
  playTone({ type: 'sine', f0: 587, peak: 0.14, attack: 0.02, decay: 1.8, delay: 1.15 });
}

function cueRimeThenResolve() {
  const played = playBuffer('rime-lantern', 0.46, 0, 1);
  const lead = played && played.dur ? Math.max(0.4, played.dur - 0.55) : 3.5;
  // Flow into the shared resolve as the relight settles (level end).
  const t = now();
  const startAt = t + lead;
  // Schedule via a silent gain delay by starting the buffer later.
  const buf = samples.get('good-sun-resolve');
  if (buf) {
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 0.46;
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

let tensionStartAt = 0, tensionRaf = null;
function pulseTension() {
  tensionGainParam = 1;
  applyMusicShape();
  // Decay over ~5 s of audio time. A repeat pulse restarts the same single loop instead of adding another.
  tensionStartAt = now();
  const step = () => {
    tensionRaf = null;
    if (!ctx) return;
    const u = clamp((now() - tensionStartAt) / 5, 0, 1);
    tensionGainParam = 1 - u;
    applyMusicShape();
    if (u < 1 && typeof requestAnimationFrame === 'function') tensionRaf = requestAnimationFrame(step);
  };
  if (typeof requestAnimationFrame === 'function') { if (tensionRaf === null) tensionRaf = requestAnimationFrame(step); }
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

// ---- guards: spam, suspended context, fast-forward ----
// Wall-clock cooldowns per cue (and per left/centre/right side, so two real movers on different sides both sound).
const CUE_COOLDOWN_MS = {
  cloud: 3000, train: 3000, blacktwin: 3000, 'bough-creak': 2200, 'bough-hiss': 2500,
  'tide-swell': 3500, 'tide-ebb': 3500, orrery: 1400, louvre: 1800,
  'hourgate-open': 2500, 'hourgate-close': 2500, 'bridge-appear': 2000, 'bridge-fade': 2000,
  islet: 2000, 'pool-shimmer': 2000, 'pool-leave': 2000, moonpetal: 2000, sunswing: 2000,
  front: 2800, evil: 2800, 'generic-wall': 2800, 'generic-platform': 2000,
  'eclipse-swell': 4000, 'eclipse-release': 4000, whoomp: 600, 'lamp-settle': 2000, resolve: 3000, rime: 3000,
};
// While waiting at a lamp the clock runs 12x, so periodic telegraphs would machine-gun. These stay silent then.
const FF_SUPPRESS = new Set(['louvre', 'bough-creak', 'orrery', 'tide-ebb', 'cloud', 'train', 'pool-shimmer', 'pool-leave', 'bridge-appear', 'islet']);
const stats = { played: 0, droppedCooldown: 0, droppedSuspended: 0, droppedFastForward: 0 };
const lastCueMs = new Map();

function isOffline() { return !!ctx && typeof ctx.startRendering === 'function'; }
// One-shots scheduled on a suspended or hidden context would all start at the frozen clock and burst on resume.
function liveNow() {
  if (!ctx || !started) return false;
  if (isOffline()) return true;
  return ctx.state === 'running' && !lifeHidden;
}
function clockMs() { return isOffline() ? now() * 1000 : (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
function sideOf(pan) { return pan < -0.34 ? 'L' : pan > 0.34 ? 'R' : 'C'; }
function allow(key, pan) {
  if (!ctx) return false;
  if (!liveNow()) { stats.droppedSuspended++; return false; }
  if (ffOn && FF_SUPPRESS.has(key)) { stats.droppedFastForward++; return false; }
  const cd = CUE_COOLDOWN_MS[key];
  if (cd) {
    const k = key + ':' + sideOf(pan || 0), t = clockMs(), last = lastCueMs.get(k);
    if (last !== undefined && t >= last && t - last < cd) { stats.droppedCooldown++; return false; }
    lastCueMs.set(k, t);
  }
  stats.played++;
  return true;
}
function gate(key, pan, fn) { if (allow(key, pan)) fn(pan); }
let lifeHidden = false;

// ---- Coder hooks ----

function onMoverTelegraph(type, dir, eta, kind) {
  if (!ensureReady()) return;
  const pan = panFromDir(dir);
  const k = (kind || '').toLowerCase();
  const typ = (type || '').toLowerCase();
  const e = (eta == null || !Number.isFinite(+eta)) ? null : +eta;

  if (k === 'bough-hiss' || k === 'bough_hiss') return gate('bough-hiss', pan, cueBoughHiss);
  if (k === 'bough' || k === 'bough-creak' || k === 'bough_creak' || k === 'sway') return gate('bough-creak', pan, cueBoughCreak);
  if (k === 'tide-ebb' || k === 'tide_ebb') return gate('tide-ebb', pan, cueTideEbb);
  if (k === 'tide' || k === 'tide-swell' || k === 'tide_swell') return gate('tide-swell', pan, cueTideSwell);
  if (k === 'moonpetal' || k === 'moonpetals') return gate('moonpetal', pan, cueMoonpetal);
  if (k === 'orrery' || k === 'rotor') return gate('orrery', pan, cueOrrery);
  if (k === 'louvre' || k === 'shutter') return gate('louvre', pan, cueLouvre);
  if (k === 'hourgate-close' || k === 'hourgate_close' || (k === 'hourgate' && e != null && e >= 2.2)) return gate('hourgate-close', pan, cueHourgateClose);
  if (k === 'hourgate' || k === 'hourgate-open' || k === 'hourgate_open') return gate('hourgate-open', pan, cueHourgateOpen);
  if (k === 'bridge-fade' || k === 'bridge_fade' || k === 'lightbridge-fade' || (k === 'bridge' && e != null && e > 0 && e <= 1.8)) return gate('bridge-fade', pan, cueBridgeFade);
  if (k === 'bridge' || k === 'lightbridge' || k === 'bridge-appear') return gate('bridge-appear', pan, cueBridgeShimmer);
  if (k === 'islet' || k === 'drift') return gate('islet', pan, cueIslet);
  if (k === 'blacktwin' || k === 'mirror') return gate('blacktwin', pan, cueBlacktwin);
  if (k === 'pool-leave' || k === 'pool_leave' || (k === 'pool' && e != null && e >= 2.2)) return gate('pool-leave', pan, cuePoolLeave);
  if (k === 'pool') return gate('pool-shimmer', pan, cuePoolShimmer);
  if (k === 'sunswing' || k === 'sun-swing' || k === 'sun_swing') return gate('sunswing', pan, cueSunSwing);
  if (k === 'train') return gate('train', pan, p => cueCloud(p, 'train'));
  if (k === 'cloud') return gate('cloud', pan, cueCloud);
  if (k === 'front' || k === 'surge') return gate('front', pan, p => { pulseTension(); cueFrontDrum(p); });

  // Fallback by Coder's five types when kind is absent.
  if (typ === 'cloud') return gate('cloud', pan, cueCloud);
  if (typ === 'eclipse') {
    // setEclipse(t) owns the held note; only a faint anticipation floor here so the two never fight.
    if (lastEclipse < 0.01) ramp(eclipseGain.gain, 0.012, 0.6);
    return;
  }
  if (typ === 'evil') return gate('evil', pan, cueEvilApproach);
  if (typ === 'platform') return gate('generic-platform', pan, cueGenericPlatform);
  if (typ === 'wall') return gate('generic-wall', pan, cueGenericWall);
}

function setUmbral(proximity, inside) {
  if (!ensureReady()) return;
  umbralProx = clamp(+proximity || 0, 0, 1);
  umbralInside = !!inside;
  const closeness = umbralProx;
  ramp(humGain.gain, 0.22 * Math.pow(closeness, 1.6), 0.12);
  if (humClose) ramp(humClose.frequency, 240 + 340 * closeness, 0.12);
  ramp(drinkGain.gain, umbralInside ? (drinkLoopSrc ? 0.34 : 0.30) : 0.0001, umbralInside ? 0.08 : 0.12);
}

function setBurning(on) {
  if (!ensureReady()) return;
  const v = !!on;
  if (!changed('burning', v)) return;
  burning = v;
  ramp(burnGain.gain, burning ? (burnLoopSrc ? 0.36 : 0.28) : 0.0001, burning ? 0.1 : 0.2);
}

function onLampArrive() {
  if (!ensureReady()) return;
  if (!allow('lamp-settle', 0)) return;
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
  if (!ffOn || liveNow()) cueWhoosh(ffOn);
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
  ramp(eclipseGain.gain, 0.045 * Math.pow(t, 0.8), 0.2);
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
    gate('eclipse-swell', 0, cueEclipseSwell);
  }
  if (releaseArmed && eclipseWasHigh && t <= 0.3) {
    releaseArmed = false;
    swellArmed = true;
    gate('eclipse-release', 0, cueEclipseRelease);
  }
}

function setBrazierChord(n) {
  if (!ensureReady()) return;
  const count = clamp(Math.round(+n || 0), 0, chordGains.length);
  if (count > lastBrazier) gate('whoomp', 0, cueWhoomp);
  lastBrazier = count;
  for (let i = 0; i < chordGains.length; i++) {
    ramp(chordGains[i].gain, i < count ? 0.028 : 0.0001, i < count ? 0.13 : 0.3);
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
    gazeGain.gain.setValueAtTime(0, now() + LEE_MUTE_S + 0.002); // exact digital zero after the 60 ms fade
  } else if (!lee) {
    const target = 0.30 * Math.pow(n, 1.4);
    ramp(gazeGain.gain, target, 0.05);
  }
  gazeLee = lee;
}

function setGazePan(pan) {
  if (gazePan) ramp(gazePan.pan, clamp(pan, -1, 1), 0.08);
}

let climbAlt = false;
function cueClimbStep() {
  climbAlt = !climbAlt;
  const k = climbAlt ? 1 : 0.94;
  playNoiseBurst({ peak: 0.065, attack: 0.012, decay: 0.085, f: 1850 * k, Q: 3.2 });
  playTone({ type: 'sine', f0: (climbAlt ? 988 : 880), f1: (climbAlt ? 988 : 880), peak: 0.035, attack: 0.008, decay: 0.12 });
}
function onClimbStep() {
  if (!ensureReady()) return;
  if (!liveNow()) return;
  const t = clockMs();
  if (t - (onClimbStep._t || -1e9) < 140) return; // one rustle per reach, never a buzz
  onClimbStep._t = t;
  cueClimbStep();
}

function onRimeLanternRelight() {
  if (!ensureReady()) return;
  if (allow('rime', 0)) cueRimeThenResolve();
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
  if (allow('resolve', 0)) cueResolve();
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

// ---- lifecycle: mobile unlock, iOS silent switch, tab hidden/shown, level-menu pause ----
// Installed by init() on a live AudioContext only. Idempotent: init() again tears the old listeners down first.
const life = { abort: null, ctx: null, hideTimer: 0, silentEl: null, isIOS: false, gestured: false, wakeAt: 0, mo: [] };

function ensureAudioSession() {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; // iOS 17+: ignore the ring/silent switch
      return true;
    }
  } catch (e) {}
  return false;
}

function silentWavUri() { // 0.1 s of silence, 8 kHz mono 8-bit
  const n = 800, b = new Uint8Array(44 + n);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  const u32 = (o, v) => { b[o] = v & 255; b[o + 1] = (v >> 8) & 255; b[o + 2] = (v >> 16) & 255; b[o + 3] = (v >> 24) & 255; };
  w(0, 'RIFF'); u32(4, 36 + n); w(8, 'WAVE'); w(12, 'fmt '); u32(16, 16); b[20] = 1; b[22] = 1; u32(24, 8000); u32(28, 8000); b[32] = 1; b[34] = 8; w(36, 'data'); u32(40, n);
  b.fill(128, 44);
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return 'data:audio/wav;base64,' + btoa(s);
}

function startSilentEl() { // older iOS: a playing media element switches the session to 'playback'
  if (life.silentEl || !life.isIOS || (typeof navigator !== 'undefined' && navigator.audioSession)) return;
  try {
    const el = document.createElement('audio');
    el.src = silentWavUri(); el.loop = true; el.preload = 'auto'; el.setAttribute('playsinline', ''); el.volume = 0.01;
    life.silentEl = el;
    const p = el.play(); if (p && p.catch) p.catch(() => { life.silentEl = null; });
  } catch (e) { life.silentEl = null; }
}

function playUnlockTick() { // a 1-sample silent buffer inside the gesture frees contexts stuck in 'interrupted'
  try {
    const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch (e) {}
}

function setMasterFade(v, tau) { if (sfxMaster && ctx) ramp(sfxMaster.gain, v, tau); }

function tryResume(gesture) {
  if (!ctx || typeof ctx.resume !== 'function' || ctx.state === 'running' || ctx.state === 'closed') return;
  if (!gesture && !life.gestured) return;
  if (typeof document !== 'undefined' && document.hidden && !gesture) return;
  if (life.hideTimer) { clearTimeout(life.hideTimer); life.hideTimer = 0; }
  try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  if (gesture) playUnlockTick();
}

function onHidden() {
  if (lifeHidden) return;
  lifeHidden = true;
  setMasterFade(0.0001, 0.015);
  stopHeartbeat();
  if (life.silentEl) { try { life.silentEl.pause(); } catch (e) {} }
  if (life.hideTimer) clearTimeout(life.hideTimer);
  // Beds, one-shots and the music all stop with the context; the game loop is paused when hidden anyway.
  life.hideTimer = setTimeout(() => { life.hideTimer = 0; if (lifeHidden && ctx && ctx.state === 'running') { try { ctx.suspend(); } catch (e) {} } }, 120);
}

function onShown() {
  const was = lifeHidden;
  lifeHidden = false;
  if (life.hideTimer) { clearTimeout(life.hideTimer); life.hideTimer = 0; }
  if (life.silentEl && life.gestured) { try { const p = life.silentEl.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  tryResume(false);
  if (ctx && ctx.state === 'running') setMasterFade(1, 0.03);
  if (was && timeToDark <= HEARTBEAT_AT && !paused) { heartbeatOn = false; startHeartbeat(); }
}

function setPaused(v) {
  if (paused === v) return;
  paused = v;
  if (bedBus && ctx) ramp(bedBus.gain, v ? 0.0001 : 1, v ? 0.03 : 0.12);
  if (v) stopHeartbeat();
  else if (timeToDark <= HEARTBEAT_AT) { heartbeatOn = false; startHeartbeat(); }
}

function teardownLifecycle() {
  if (life.abort) { try { life.abort.abort(); } catch (e) {} }
  for (const m of life.mo) { try { m.disconnect(); } catch (e) {} }
  life.mo = [];
  if (life.hideTimer) clearTimeout(life.hideTimer);
  if (life.silentEl) { try { life.silentEl.pause(); } catch (e) {} }
  Object.assign(life, { abort: null, ctx: null, hideTimer: 0, silentEl: null, gestured: false });
  lifeHidden = false;
}

function installLifecycle() {
  teardownLifecycle();
  if (typeof window === 'undefined' || typeof document === 'undefined' || isOffline() || typeof ctx.resume !== 'function') return;
  const ac = life.abort = new AbortController();
  const opt = { capture: true, passive: true, signal: ac.signal };
  life.ctx = ctx;
  life.isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  ensureAudioSession();
  const gesture = () => {
    life.gestured = true;
    ensureAudioSession();
    if (ctx.state !== 'running') tryResume(true);
    startSilentEl();
  };
  // touchend / click are the events iOS accepts for resume(); pointerup and keydown cover desktop and Android.
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) window.addEventListener(t, gesture, opt);
  ctx.addEventListener('statechange', () => {
    if (ctx.state === 'running') {
      if (!lifeHidden) setMasterFade(1, 0.03);
      heartbeatTimer = now();
    } else if (!document.hidden && !lifeHidden) {
      setTimeout(() => tryResume(false), 120); // brief system glitch: try once without a gesture; iOS 'interrupted' waits for the next tap
    }
  }, { signal: ac.signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) onHidden(); else onShown(); }, { signal: ac.signal });
  window.addEventListener('pagehide', onHidden, { signal: ac.signal });
  window.addEventListener('pageshow', () => { if (!document.hidden) onShown(); }, { signal: ac.signal });
  window.addEventListener('focus', () => { if (!document.hidden) { if (lifeHidden) onShown(); else tryResume(false); } }, { signal: ac.signal });
  if (document.hidden) onHidden();
  installUi(ac);
}

// ---- UI feedback (delegated DOM listeners, no game change). Quiet glass tones above 150 Hz on the sfx bus ----
const uiLast = new Map();
function uiOk(key, ms) {
  if (!liveNow()) return false;
  const t = clockMs(), l = uiLast.get(key);
  if (l !== undefined && t >= l && t - l < ms) return false;
  uiLast.set(key, t);
  stats.played++;
  return true;
}
const T = (type, f0, f1, peak, attack, decay, delay, lp) => playTone({ type, f0, f1, peak, attack, decay, delay: delay || 0, filt: lp ? { type: 'lowpass', f: lp, Q: 0.7 } : undefined });
const ui = {
  confirm() { if (!uiOk('confirm', 220)) return; T('sine', 587.3, 587.3, 0.11, 0.008, 0.34, 0); T('triangle', 880, 880, 0.075, 0.01, 0.42, 0.055, 3200); T('sine', 1174.7, 1174.7, 0.045, 0.012, 0.48, 0.11); },
  menuOpen() { if (!uiOk('menu', 180)) return; T('sine', 440, 446, 0.09, 0.012, 0.28, 0); T('triangle', 659.3, 659.3, 0.07, 0.012, 0.34, 0.05, 2600); playNoiseBurst({ peak: 0.025, attack: 0.015, decay: 0.14, f: 1600, Q: 3 }); },
  menuClose() { if (!uiOk('menu', 180)) return; T('triangle', 659.3, 659.3, 0.07, 0.01, 0.22, 0, 2600); T('sine', 440, 415, 0.085, 0.01, 0.3, 0.05); },
  cardShow() { if (!uiOk('card', 400)) return; T('sine', 392, 392, 0.07, 0.03, 0.5, 0); T('sine', 587.3, 587.3, 0.05, 0.04, 0.55, 0.09); },
  cardDismiss() { if (!uiOk('card', 250)) return; T('triangle', 587.3, 880, 0.085, 0.008, 0.22, 0, 3000); T('sine', 1318.5, 1318.5, 0.045, 0.008, 0.28, 0.035); },
  muteOff() { if (!uiOk('mute', 120)) return; T('sine', 523.3, 523.3, 0.085, 0.006, 0.16, 0); T('sine', 784, 784, 0.09, 0.006, 0.24, 0.055); },
  muteOn() { if (!uiOk('mute', 120)) return; T('sine', 659.3, 659.3, 0.08, 0.006, 0.14, 0); T('triangle', 392, 392, 0.075, 0.008, 0.2, 0.05, 1800); },
  vol(frac) { if (!uiOk('vol', 90)) return; const f = 440 * Math.pow(2, clamp(+frac || 0, 0, 1)); T('sine', f, f, 0.075, 0.005, 0.11, 0); T('triangle', f * 1.5, f * 1.5, 0.03, 0.005, 0.09, 0, 2800); },
  qual() { if (!uiOk('qual', 180)) return; T('triangle', 740, 740, 0.07, 0.004, 0.09, 0, 2600); T('sine', 987.8, 987.8, 0.055, 0.004, 0.13, 0.04); },
  tap() { if (!uiOk('tap', 120)) return; T('sine', 659.3, 587.3, 0.07, 0.004, 0.10, 0); },
};
let uiConfirmAt = -1e9, uiDisabled = false;
// The Play click is what creates the AudioContext, so it happens before our listeners exist: remember it.
let lastClickAt = -1e9, lastClickTarget = null;
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('click', e => { lastClickAt = (typeof performance !== 'undefined' ? performance.now() : 0); lastClickTarget = e.target; }, { capture: true, passive: true });
}

function installUi(ac) {
  if (typeof document === 'undefined') return;
  if (uiDisabled || globalThis.LUMEN_NO_UI_AUDIO === true) return;
  if (!(document.getElementById('hud') || document.getElementById('start'))) return; // demo.html stays quiet
  const sig = { signal: ac.signal };
  if (typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.hasBeenActive) life.gestured = true;
  const isHidden = el => !el || el.classList.contains('hidden');
  const lv = () => document.getElementById('levels');
  setPaused(!isHidden(lv()));
  // Buttons. Menu buttons are covered by the #levels observer; action buttons already have their own game cues.
  const SKIP = '#levelsBtn, #levelsClose, #lvlDoneLevels, #tMenu, #tJump, #tSprint, #tRest, #tUse, #respawnBtn, #muteBtn, #tQual';
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('button');
    if (!b || !life.gestured) return;
    if (b.matches(SKIP)) return;
    if (b.id === 'tRestart') return ui.tap();
    uiConfirmAt = clockMs();
    ui.confirm();
  }, { capture: true, passive: true, ...sig });
  // The level menu: open/close cue and bed pause (the game stops calling hooks while it is open).
  const watch = (id, fn, attrs) => {
    const el = document.getElementById(id); if (!el || typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(fn); mo.observe(el, attrs || { attributes: true, attributeFilter: ['class'] }); life.mo.push(mo);
    return el;
  };
  let menuWas = !isHidden(lv()), menuAt = -1e9;
  watch('levels', () => {
    const open = !isHidden(lv());
    if (open === menuWas) return;
    menuWas = open; menuAt = clockMs(); setPaused(open);
    if (!life.gestured) return;
    open ? ui.menuOpen() : ui.menuClose();
  });
  let cardWas = !isHidden(document.getElementById('lvlCard'));
  watch('lvlCard', () => {
    const open = !isHidden(document.getElementById('lvlCard'));
    if (open === cardWas) return;
    cardWas = open;
    if (!life.gestured) return;
    if (open) { if (clockMs() - uiConfirmAt > 350) ui.cardShow(); }
    else if (clockMs() - menuAt > 100) ui.cardDismiss();
  });
  const mute = document.getElementById('muteBtn');
  let muteWas = mute ? mute.classList.contains('off') : false;
  watch('muteBtn', () => {
    const off = mute.classList.contains('off');
    if (off === muteWas) return;
    muteWas = off;
    if (life.gestured) off ? ui.muteOn() : ui.muteOff();
  });
  const qual = document.getElementById('qual');
  let qualText = qual ? qual.textContent : '';
  if (qual) watch('qual', () => { const t = qual.textContent; if (t === qualText) return; qualText = t; if (life.gestured) ui.qual(); }, { childList: true, characterData: true, subtree: true });
  const vol = document.getElementById('vol');
  if (vol) vol.addEventListener('input', () => { if (life.gestured) ui.vol(Number(vol.value) / 100); }, sig);
  // The click that started the game (Play) arrived before these listeners existed.
  try {
    const tgt = lastClickTarget && lastClickTarget.closest ? lastClickTarget.closest('button') : null;
    if (tgt && performance.now() - lastClickAt < 600 && !tgt.matches(SKIP)) { life.gestured = true; setTimeout(() => ui.confirm(), 40); }
  } catch (e) {}
  window.addEventListener('keydown', e => {
    if (e.repeat && !(e.code === 'Minus' || e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract')) return;
    if (e.code === 'Minus' || e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract') {
      queueMicrotask(() => { if (life.gestured && vol) ui.vol(Number(vol.value) / 100); }); // after the game updated the slider
    }
  }, { passive: true, ...sig });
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
  teardownLifecycle();
  paused = false;
  heartbeatRaf = null;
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
  uiDisabled = opts.uiAudio === false;
  installLifecycle();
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
  onClimbStep,   // game patch 0003: one soft rustle per reach while climbing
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
  'climb-step': () => cueClimbStep(),
};

const api = {
  stats,
  ui,
  init,
  loadSamples,
  hooks,
  cues,
  getMusicInsert,
  connectAudioHooks,
  pulseHeartbeat,
};

export default api;

// Debug / test handle (read-only use): window.__v7audio.stats, .ui, .hooks
if (typeof window !== 'undefined') window.__v7audio = api;
