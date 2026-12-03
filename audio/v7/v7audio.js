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
  peak = Math.max(0.0002, peak);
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
  const cueDuck = ctx.createGain(); cueDuck.gain.value = 1;
  input.connect(lpf); lpf.connect(shelf); shelf.connect(peak); peak.connect(gain); gain.connect(cueDuck);
  musicInsert = { input, output: cueDuck, lpf, shelf, peak, gain, cueDuck };
  applyMusicShape();
  return musicInsert;
}

// Rest-role duck for the built-in music.ambience loop (audio.js). A dedicated gain sits
// after each loop's own level and before the shade muffler (bus.gain / low-pass) and the
// master volume/mute, so those existing ramps are left alone. No-op if the mixer is not
// on the page (demo / offline tests).
function duckMixerAmbience(mul, tau) {
  try {
    const g = (typeof globalThis !== 'undefined') ? globalThis : null;
    const music = g && ((g.__game && g.__game.music) || g.LUMEN_MUSIC);
    if (music && typeof music.setAmbienceDuck === 'function') music.setAmbienceDuck(mul, tau);
  } catch (e) {}
}

function applyMusicShape(tauOverride) {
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
  // L1: the day theme darkens a little as the dread rises (and warms again after the relight)
  const dk = l1Dark();
  if (dk > 0 && role !== 'rest') { lp = Math.min(lp, 12000 - 8000 * dk); shelf -= 3.5 * dk; g *= 1 - 0.3 * dk; }
  const tau = tauOverride > 0 ? tauOverride : 0.35;
  ramp(musicInsert.gain.gain, g, tau);
  ramp(musicInsert.lpf.frequency, lp, tau);
  ramp(musicInsert.shelf.gain, shelf, tau);
  ramp(musicInsert.peak.gain, peak, tau);
  const restMul = role === 'rest' ? L1_REST_DUCK : 1;
  if (L1.nodes && L1.nodes.atmos) ramp(L1.nodes.atmos.gain, restMul, tau);
  duckMixerAmbience(restMul * currentCloseDuckMul(), tau);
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

// L1 Act 3: soft west whoosh at the western-gaze intensity rise (2.75 s lead). Quieter and darker than a cloud telegraph.
function cueGazePulse(pan) {
  const p = pan == null ? -0.75 : pan;
  const played = playBuffer('cloud-wind', 0.14, p, 0.74);
  if (played) {
    playTone({ type: 'sine', f0: 311, f1: 277, peak: 0.06, attack: 0.45, decay: 1.6, pan: p, filt: { type: 'bandpass', f: 620, Q: 1.2 } });
    return;
  }
  if (playBuffer('umbral-drink', 0.10, p, 0.85)) return;
  playNoiseBurst({ peak: 0.09, attack: 0.5, decay: 1.7, pan: p, f: 680, Q: 1.1 });
  playTone({ type: 'sine', f0: 311, f1: 247, peak: 0.07, attack: 0.5, decay: 1.8, pan: p, filt: { type: 'bandpass', f: 520, Q: 1.3 } });
}

// L1 East Ridge (and any onSundialMark the game sends that we accept): reuse orrery-tick, then a soft glass tick.
function cueSundialTick(pan) {
  if (playBuffer('orrery-tick', 0.20, pan || 0, 1)) {
    playTone({ type: 'sine', f0: 784, peak: 0.05, attack: 0.004, decay: 0.45, pan: pan || 0 });
    return;
  }
  playNoiseBurst({ peak: 0.14, attack: 0.006, decay: 0.28, pan: pan || 0, f: 720, Q: 2.8 });
  playTone({ type: 'triangle', f0: 784, f1: 523, peak: 0.14, attack: 0.004, decay: 0.4, pan: pan || 0, filt: { type: 'bandpass', f: 800, Q: 2.2 } });
}

// SOUND-L1 v7.1.4 optional: Clear (0.41) reuses a Crossing-family gold go tick. Quieter than East Ridge.
// Crossing itself stays silent. Existing orrery-tick, then synth.
function cueSundialClearTick(pan) {
  const p = pan || 0;
  if (playBuffer('orrery-tick', 0.12, p, 1.06)) {
    playTone({ type: 'sine', f0: 880, peak: 0.035, attack: 0.004, decay: 0.32, pan: p });
    return;
  }
  playNoiseBurst({ peak: 0.09, attack: 0.005, decay: 0.2, pan: p, f: 900, Q: 2.6 });
  playTone({ type: 'triangle', f0: 880, f1: 659, peak: 0.09, attack: 0.004, decay: 0.28, pan: p, filt: { type: 'bandpass', f: 900, Q: 2.2 } });
}

// SOUND-L1 v7.1.2 / v7.1.4 optional: softer second tick on the green Go mark (0.52),
// plus a soft release as the ridge veil (act3RidgeGate) dissolves. Existing eclipse-release, quieter.
function cueSundialGo(pan) {
  const p = pan || 0;
  if (playBuffer('orrery-tick', 0.09, p, 0.92)) {
    playTone({ type: 'sine', f0: 659, peak: 0.03, attack: 0.004, decay: 0.3, pan: p });
  } else {
    playNoiseBurst({ peak: 0.06, attack: 0.006, decay: 0.18, pan: p, f: 640, Q: 2.4 });
    playTone({ type: 'sine', f0: 659, peak: 0.05, attack: 0.004, decay: 0.28, pan: p });
  }
  if (!playBuffer('eclipse-release', 0.12, p, 1)) {
    playNoiseBurst({ peak: 0.08, attack: 0.12, decay: 1.1, pan: p, f: 700, Q: 1.4 });
    playTone({ type: 'triangle', f0: 247, f1: 196, peak: 0.07, attack: 0.12, decay: 1.0, pan: p, filt: { type: 'highpass', f: 180, Q: 0.7 } });
  }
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
  'eclipse-swell': 4000, 'eclipse-release': 4000, whoomp: 600, 'lamp-settle': 2000, resolve: 3000, rime: 3000, 'l1-shadow': 3500,
  'gaze-pulse': 8000, 'sundial-tick': 4000, 'sundial-clear': 4000, 'sundial-go': 4000,
  'finger-stir': 1800, 'finger-close': 1500, 'finger-release': 1500,
};
// While waiting at a lamp the clock runs 12x, so periodic telegraphs would machine-gun. These stay silent then.
const FF_SUPPRESS = new Set(['louvre', 'bough-creak', 'orrery', 'tide-ebb', 'cloud', 'train', 'pool-shimmer', 'pool-leave', 'bridge-appear', 'islet', 'gaze-pulse']);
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
  if (k === 'gaze-pulse' || k === 'gaze_pulse' || k === 'west-gaze' || k === 'westgaze') return gate('gaze-pulse', pan, cueGazePulse);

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
  if (ORBIT.nodes) { ORBIT.inLee = lee; applyOrbit(lee ? 0.06 : 0.2); }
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

// ---- L1 orbit-phase beds (ORBIT-L1.md): violet drain from the west, warm air in the lee, no vocals ----
// Driven by setOrbit(mode, intensity, az, u) and setGaze(..., inLee). Act 2 (smudge) keeps the existing
// b3 birds-cut / dread fade and does not stinger the 20 s intensity flips. Act 3 (full) brings up the
// drain bed and the west-gaze pulse (kind 'gaze-pulse'). Level 1 only: no-op until L1 hooks have run.
const ORBIT = { mode: 'hidden', intensity: 0, az: 180, u: 0, inLee: false, nodes: null, srcs: [] };
const ORBIT_DRAIN = 0.11;     // drain master at intensity 1, about 8–10 dB under the music, all energy above 180 Hz
const ORBIT_TRACE = 0.045;    // faintly parked west after onRelightResolve
const ORBIT_WARM = 0.07;      // good-sun air in the stone's lee (or while the gaze is dark)

function angDiff(a, b) { return Math.abs(((a - b + 540) % 360) - 180); }

function teardownOrbit() {
  const n = ORBIT.nodes; if (!n) return;
  for (const s of ORBIT.srcs) { try { s && s.stop(); } catch (e) {} }
  ORBIT.srcs = [];
  if (n.oscs) for (const o of n.oscs) { try { o.stop(); } catch (e) {} }
  try { n.master && n.master.disconnect(); } catch (e) {}
  try { n.warm && n.warm.disconnect(); } catch (e) {}
  try { n.vol && n.vol.disconnect(); } catch (e) {}
  ORBIT.nodes = null;
}

function buildOrbit() {
  if (ORBIT.nodes || !ctx || !bedBus) return ORBIT.nodes;
  const n = ORBIT.nodes = { oscs: [] };
  n.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  n.vol = ctx.createGain(); n.vol.gain.value = readMusicVol(); n.vol.connect(ensureBedCueDuck());
  if (n.pan) { n.pan.pan.value = -0.75; n.pan.connect(n.vol); }
  const dest = n.pan || n.vol;
  n.master = ctx.createGain(); n.master.gain.value = 0; n.master.connect(dest);
  n.hpf = ctx.createBiquadFilter(); n.hpf.type = 'highpass'; n.hpf.frequency.value = 180; n.hpf.Q.value = 0.7;
  n.bp = ctx.createBiquadFilter(); n.bp.type = 'bandpass'; n.bp.frequency.value = 720; n.bp.Q.value = 1.1;
  n.hpf.connect(n.bp); n.bp.connect(n.master);
  // synth: mid noise + a hollow Eb/C# pair (phone-audible, no sub-150 Hz information)
  const noise = noiseSrc(true); n.oscs.push(noise);
  const ng = ctx.createGain(); ng.gain.value = 0.42; noise.connect(ng); ng.connect(n.hpf);
  try { noise.start(0, isOffline() ? 0 : Math.random()); } catch (e) {}
  const addOsc = (f, g) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(n.hpf); o.start(); n.oscs.push(o);
  };
  addOsc(311.13, 0.10); addOsc(277.18, 0.08);
  const bed = samples.get('l1-dread-bed') || samples.get('umbral-drink');
  if (bed) {
    const s = ctx.createBufferSource(); s.buffer = bed; s.loop = true; s.playbackRate.value = 0.92;
    const g = ctx.createGain(); g.gain.value = 0.22; s.connect(g); g.connect(n.hpf);
    try { s.start(0, isOffline() ? 0 : Math.random() * bed.duration * 0.5); } catch (e) {}
    ORBIT.srcs.push(s);
  }
  // warm good-sun air (open floor / lee): separate, slightly east of centre, high-passed
  n.warm = ctx.createGain(); n.warm.gain.value = 0;
  n.warmHpf = ctx.createBiquadFilter(); n.warmHpf.type = 'highpass'; n.warmHpf.frequency.value = 280;
  n.warmLp = ctx.createBiquadFilter(); n.warmLp.type = 'lowpass'; n.warmLp.frequency.value = 2600;
  n.warm.connect(n.warmHpf); n.warmHpf.connect(n.warmLp); n.warmLp.connect(n.vol);
  const wn = noiseSrc(true); n.oscs.push(wn);
  const wg = ctx.createGain(); wg.gain.value = 0.55; wn.connect(wg); wg.connect(n.warm);
  try { wn.start(0, isOffline() ? 0 : Math.random()); } catch (e) {}
  return n;
}

function applyOrbit(tau) {
  const n = ORBIT.nodes; if (!n || !ctx) return;
  const mode = ORBIT.mode, i = clamp(ORBIT.intensity, 0, 1), lee = ORBIT.inLee, res = L1.resolved;
  let drain = 0, warm = 0;
  if (mode === 'full') {
    drain = i > 0.05 ? ORBIT_DRAIN * Math.pow(i, 0.8) : 0.015 * i;
    if (res) drain = Math.max(drain, ORBIT_TRACE);
    warm = (lee || i < 0.25) ? ORBIT_WARM : 0.018;
  } else if (mode === 'faint' && res) {
    // post-win park: a faint west trace, drain off
    drain = ORBIT_TRACE;
  }
  // Act 1 (faint) and Act 2 (smudge): no drain bed and no pulse — the b3 dread motif is the western-gaze sound
  const drainT = (mode === 'full' && lee && !res) ? 0.0001 : drain;
  const t = (tau != null && tau >= 0) ? tau : ((mode === 'full' && lee && !res) ? 0.06 : 0.35);
  ramp(n.master.gain, drainT, t);
  ramp(n.warm.gain, mode === 'full' ? warm : 0, 0.4);
  if (n.pan) {
    const swing = Math.sin((ORBIT.az - 180) * Math.PI / 180) * 0.28;
    ramp(n.pan.pan, clamp(-0.72 + swing, -1, 0.05), 0.35);
  }
  if (n.bp && mode === 'full') {
    const nearEx = clamp(1 - Math.min(angDiff(ORBIT.az, 146), angDiff(ORBIT.az, 214)) / 18, 0, 1);
    ramp(n.bp.frequency, 720 - 180 * nearEx, 0.4);
  }
}

function setOrbit(mode, intensity, az, u) {
  let m = mode;
  if (m == null || m === '' || m === 'default') m = 'hidden';
  if (m !== 'hidden' && m !== 'faint' && m !== 'smudge' && m !== 'full') m = 'hidden';
  ORBIT.mode = m;
  ORBIT.intensity = clamp(+intensity || 0, 0, 1);
  const a = +az; ORBIT.az = Number.isFinite(a) ? ((a % 360) + 360) % 360 : 180;
  const uu = +u; ORBIT.u = Number.isFinite(uu) ? clamp(uu, 0, 1) : 0;
  l1Log('setOrbit', [ORBIT.mode, ORBIT.intensity, ORBIT.az, ORBIT.u]);
  if (!ensureReady()) return;
  if (!l1Active()) return;          // Level 1 only; other levels' evil suns are ignored
  buildOrbit(); applyOrbit();
}


// L1 shade-fingers (linger hands). Gameplay warnings on the sfx bus: they stay audible when
// music is muted, pass the 150 Hz phone-band HPF, and do not write shade muffling or master volume.
// Existing assets only (umbral-drink, cloud-wind, orrery-tick) plus synth fallbacks. No new ElevenLabs spend.
// 0014 (playtest 078f108): lift the close sting +8 dB and the release +4 dB, duck the stir tail
// into the close, and hold a very quiet mid shimmer during the 2 s hold/drain. No new hook:
// the shimmer is scheduled FINGER_TIMING.close (0.70 s) after the close sting and auto-ends
// after the 2 s hold, or sooner on release / a new stir.
let fingerStirBus = null;
let fingerHoldNodes = null;

function duckFingerStir(tau) {
  if (!fingerStirBus || !ctx) return;
  const t = now();
  const fade = (tau != null && tau >= 0) ? tau : 0.04;
  try {
    fingerStirBus.gain.cancelScheduledValues(t);
    fingerStirBus.gain.setTargetAtTime(0.0001, t, fade);
  } catch (e) {}
}

function stopFingerHold() {
  if (!fingerHoldNodes || !ctx) return;
  const t = now();
  try {
    fingerHoldNodes.g.gain.cancelScheduledValues(t);
    fingerHoldNodes.g.gain.setTargetAtTime(0.0001, t, 0.08);
    if (fingerHoldNodes.src) fingerHoldNodes.src.stop(t + 0.35);
    if (fingerHoldNodes.osc) fingerHoldNodes.osc.stop(t + 0.35);
  } catch (e) {}
  fingerHoldNodes = null;
}

// Short duck of the L1 beds and day-music insert under the close sting. A dedicated gain sits
// after L1/orbit volume (mute / #vol) and after the rest-role atmos duck, and the music insert's
// cueDuck sits after the shape gain and before audio.js's shade muffler (bus.gain / low-pass)
// and master volume/mute. music.ambience is composed as restMul * closeDuck via setAmbienceDuck,
// which already does not write bus.gain or master.gain.
const CLOSE_BED_DUCK = 0.668;        // -3.5 dB
const CLOSE_BED_DUCK_ATTACK = 0.10;
const CLOSE_BED_DUCK_HOLD = 0.38;
const CLOSE_BED_DUCK_REL = 0.20;     // total 0.68 s, about 0.6 s under the close
let bedCueDuck = null;
let closeDuckUntil = 0;
let closeDuckTimer = 0;

function ensureBedCueDuck() {
  if (bedCueDuck && ctx) return bedCueDuck;
  const g = ctx.createGain();
  g.gain.value = 1;
  g.connect(bedBus);
  bedCueDuck = g;
  return g;
}

function currentCloseDuckMul() {
  if (ctx && closeDuckUntil && now() < closeDuckUntil) return CLOSE_BED_DUCK;
  return 1;
}

function releaseCloseBedDuck(tau) {
  closeDuckUntil = 0;
  if (closeDuckTimer) { clearTimeout(closeDuckTimer); closeDuckTimer = 0; }
  const t = ctx ? now() : 0;
  const fade = (tau != null && tau >= 0) ? tau : 0.08;
  for (const g of [bedCueDuck, musicInsert && musicInsert.cueDuck]) {
    if (!g || !ctx) continue;
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(1, t, fade);
    } catch (e) {}
  }
  const restMul = role === 'rest' ? L1_REST_DUCK : 1;
  duckMixerAmbience(restMul, fade);
}

function scheduleCloseBedDuck() {
  if (!ctx) return;
  const t = now();
  closeDuckUntil = t + CLOSE_BED_DUCK_ATTACK + CLOSE_BED_DUCK_HOLD;
  ensureBedCueDuck();
  const nodes = [bedCueDuck, musicInsert && musicInsert.cueDuck].filter(Boolean);
  for (const g of nodes) {
    try {
      const cur = g.gain.value;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(cur, t);
      g.gain.linearRampToValueAtTime(CLOSE_BED_DUCK, t + CLOSE_BED_DUCK_ATTACK);
      g.gain.setValueAtTime(CLOSE_BED_DUCK, t + CLOSE_BED_DUCK_ATTACK + CLOSE_BED_DUCK_HOLD);
      g.gain.linearRampToValueAtTime(1, t + CLOSE_BED_DUCK_ATTACK + CLOSE_BED_DUCK_HOLD + CLOSE_BED_DUCK_REL);
    } catch (e) {}
  }
  const restMul = role === 'rest' ? L1_REST_DUCK : 1;
  duckMixerAmbience(restMul * CLOSE_BED_DUCK, CLOSE_BED_DUCK_ATTACK);
  if (closeDuckTimer) { clearTimeout(closeDuckTimer); closeDuckTimer = 0; }
  if (!isOffline()) {
    closeDuckTimer = setTimeout(() => {
      closeDuckTimer = 0;
      closeDuckUntil = 0;
      duckMixerAmbience(role === 'rest' ? L1_REST_DUCK : 1, CLOSE_BED_DUCK_REL);
    }, Math.round((CLOSE_BED_DUCK_ATTACK + CLOSE_BED_DUCK_HOLD) * 1000));
  }
}

function startFingerHold(pan) {
  stopFingerHold();
  if (!ctx || !sfxBus) return;
  const t0 = now();
  const t = t0 + 0.70;                          // FINGER_TIMING.close
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.16, t + 0.28);
  g.gain.setValueAtTime(0.16, t + 1.85);
  g.gain.linearRampToValueAtTime(0.0001, t + 2.15);
  // Narrower mid band (~1.3 kHz) so the shimmer clears the bed's 400–500 Hz mud, ~3–4 dB over the bed in 400 Hz–2 kHz.
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 1280; bp.Q.value = 1.7;
  const src = noiseSrc(true);
  src.connect(bp); bp.connect(g); g.connect(panned(sfxBus, pan || 0));
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(1245, t);
  o.frequency.exponentialRampToValueAtTime(1047, t + 2.1);
  const og = ctx.createGain();
  og.gain.value = 0.07;
  o.connect(og); og.connect(g);
  src.start(t); o.start(t);
  src.stop(t + 2.25); o.stop(t + 2.25);
  fingerHoldNodes = { g, src, osc: o };
}


function cueFingerStir(pan) {
  const p = pan || 0;
  duckFingerStir(0.02);
  stopFingerHold();
  const bus = ctx.createGain();
  bus.gain.value = 1;
  bus.connect(sfxBus);
  fingerStirBus = bus;
  const played = playBuffer('umbral-drink', 0.36, p, 0.88, bus);
  if (played) {
    const t = now();
    played.g.gain.setValueAtTime(0.36, t);
    played.g.gain.setTargetAtTime(0.0001, t + 0.22, 0.08);   // short unfurl; dead well before the 2.4 s close
    playTone({ type: 'sine', f0: 392, f1: 311, peak: 0.055, attack: 0.08, decay: 0.42, pan: p, dest: bus, filt: { type: 'highpass', f: 180, Q: 0.7 } });
    return;
  }
  if (playBuffer('cloud-wind', 0.20, p, 0.82, bus)) return;
  playNoiseBurst({ peak: 0.12, attack: 0.12, decay: 0.45, pan: p, f: 720, Q: 1.1, dest: bus });
  playTone({ type: 'sine', f0: 277, f1: 196, peak: 0.08, attack: 0.15, decay: 0.5, pan: p, dest: bus, filt: { type: 'highpass', f: 180, Q: 0.7 } });
}

function cueFingerClose(pan) {
  const p = pan || 0;
  duckFingerStir(0.035);                        // kill any remaining stir tail so it cannot mask the sting
  scheduleCloseBedDuck();                       // -3.5 dB on L1 beds + day music + rest-composed ambience, ~0.6 s
  // +10 dB vs 0013 / 078f108 isolated close (0014 was +8; another +2 so it reads over the ducked bed)
  playNoiseBurst({ peak: 0.378, attack: 0.004, decay: 0.09, pan: p, f: 1600, Q: 3.2 });
  playTone({ type: 'triangle', f0: 311, f1: 233, peak: 0.284, attack: 0.006, decay: 0.32, pan: p, filt: { type: 'bandpass', f: 700, Q: 1.6 } });
  playTone({ type: 'sine', f0: 466, f1: 392, peak: 0.158, attack: 0.008, decay: 0.28, delay: 0.03, pan: p });
  playBuffer('orrery-tick', 0.44, p, 0.92);
  startFingerHold(p);
}

function cueFingerRelease(pan) {
  const p = pan || 0;
  stopFingerHold();
  // +4 dB vs 0013 / 078f108 isolated peak (−29 to −33)
  if (playBuffer('cloud-wind', 0.254, p, 0.72)) {
    playTone({ type: 'sine', f0: 349, f1: 220, peak: 0.063, attack: 0.08, decay: 0.7, pan: p, filt: { type: 'highpass', f: 180, Q: 0.7 } });
    return;
  }
  if (playBuffer('eclipse-release', 0.174, p, 1)) return;
  playNoiseBurst({ peak: 0.127, attack: 0.12, decay: 0.9, pan: p, f: 800, Q: 1.2 });
  playTone({ type: 'sine', f0: 330, f1: 196, peak: 0.095, attack: 0.1, decay: 0.8, pan: p, filt: { type: 'highpass', f: 180, Q: 0.7 } });
}

function onShadeFinger(phase, pan) {
  if (!ensureReady() || !liveNow()) return;
  const p = (pan == null || !isFinite(+pan)) ? 0 : Math.max(-1, Math.min(1, +pan));
  if (phase === 'stir') gate('finger-stir', p, cueFingerStir);
  else if (phase === 'close') gate('finger-close', p, cueFingerClose);
  else if (phase === 'release') gate('finger-release', p, cueFingerRelease);
}

function onSundialMark(label, f) {
  const name = (label == null ? '' : String(label));
  l1Log('onSundialMark', [name, +f || 0]);
  // East Ridge stays keyed off /ridge/i only (SOUND-L1). Crossing and Lee stay silent.
  // Optional v7.1.4 / v7.1.2: Clear reuses a gold go tick; Go is a softer tick + veil release.
  // Clear/Go ticks are L1-only: L8 also has a mark labelled Clear (f 0.57).
  if (!ensureReady()) return;
  if (!liveNow()) return;
  const pan = -0.15;
  if (/ridge/i.test(name)) { gate('sundial-tick', pan, cueSundialTick); return; }
  if (!l1Active()) return;
  if (/^clear$/i.test(name)) { gate('sundial-clear', pan, cueSundialClearTick); return; }
  if (/^go$/i.test(name)) { gate('sundial-go', pan, cueSundialGo); return; }
}

// ---- Level 1 (First Light): dawn birds, meadow air, dread motif, tension layers, relight resolve ----
// Hooks (SOUND-L1.md / CODER-L1.md): setAmbienceGain(level, fadeSec), setDreadMotif(level, fadeSec), onRelightResolve().
// Every L1 layer is a music-like bed: it follows the music volume and mute (M, #vol) and the level-menu pause, and it is
// built lazily in stages (birds+air on the first hook, the dread voices on the first dread level above 0, the two-suns
// tension above 0.55), then torn down by l1Reset() so the other levels pay nothing.
const L1_BIRD_GAIN = 0.29;     // birds file (gated chirps, peaks -4 dBFS) -> about -10 dB under the day music (measured offline)
const L1_AIR_GAIN = 0.17;      // vale meadow air, HPF 450 / LPF 5500 -> about -14 dB under the music
const L1_DREAD_MAX = 0.052;    // dread master at level 1.0 (about -3 dB under the music); level^0.75 keeps the first rise audible on a phone
const L1_TRACE_GAIN = 0.017;   // the faint trace that lingers after the relight (about -14 dB under the music), settles 18% lower over 20 s
const L1_REST_DUCK = 0.78;     // while the room role is 'rest' the day music drops to 0.62/0.85 = -2.7 dB; L1 atmos and music.ambience follow by -2.2 dB so they don't sit proud of the ducked music
const L1_MOTIF_S = 9.6;        // one creeping phrase: Eb4 -> D4 -> Ab3 (+ Eb5 ghost) and a breath of silence
const L1_BED_RATE = 1.0435;    // l1-dread-bed's glass tone is ~796 Hz: +74 cents lands it on Ab5 (830.6 Hz), the octave-double of the Ab3 root
const L1_RESOLVE_DIP_S = 1.85; // the dread stays dipped this long so the relight chord blooms cleanly
const L1 = {
  birds: 0, dread: 0, resolved: false, resolveAt: -1e9, nodes: null, loading: null,
  birdsSrc: null, bedSrc: null, airSrc: null, motifTimer: 0, motifNext: 0, motifOn: false, birdTimer: 0,
  teardownTimer: 0, log: [], lastLevelText: '',
};
const L1_LOG_MAX = 200;

function l1Log(fn, args, applied) {
  L1.log.push({ fn, args, applied: applied !== false, ms: Math.round(clockMs()) });
  if (L1.log.length > L1_LOG_MAX) L1.log.shift();
}
const num = (v, d = 0) => { const x = +v; return Number.isFinite(x) ? x : d; };

let musicMuteOverride = null; // null = follow #muteBtn / localStorage; set by setMusicMute() (offline tests)

function readMusicVol() { // same curve as audio.js: master = volume^2 (0.36 at the default 0.6), 0 when muted
  let v = 0.6, m = false;
  if (musicMuteOverride != null) m = !!musicMuteOverride;
  else {
    try { const x = parseFloat(localStorage.getItem('lumenMusicVol')); if (!isNaN(x)) v = x; m = localStorage.getItem('lumenMusicMuted') === '1'; } catch (e) {}
    if (typeof document !== 'undefined') {
      const el = document.getElementById('vol'); if (el && el.value !== '') { const x = Number(el.value) / 100; if (!isNaN(x)) v = x; }
      const b = document.getElementById('muteBtn'); if (b) m = b.classList.contains('off');
    }
  }
  if (m) return 0;
  if (isOffline()) return 1;
  return clamp(v * v / 0.36, 0, 3);
}
function updateL1Vol() {
  const v = readMusicVol();
  if (L1.nodes && ctx) ramp(L1.nodes.vol.gain, v, 0.05);
  if (ORBIT.nodes && ORBIT.nodes.vol && ctx) ramp(ORBIT.nodes.vol.gain, v, 0.05);
}
function setMusicMute(on) {
  musicMuteOverride = on == null ? null : !!on;
  updateL1Vol();
}

// linear move of a param that can start after a delay (the meadow air drains after the birds are gone)
function l1To(param, value, dur, delay = 0) {
  if (!param || !ctx) return;
  const t = now();
  const from = param.value;
  param.cancelScheduledValues(t);
  param.setValueAtTime(from, t);
  if (delay > 0) param.setValueAtTime(from, t + delay);
  param.linearRampToValueAtTime(value, t + delay + Math.max(0.02, dur));
}

function l1LoadSamples() {
  if (L1.loading) return L1.loading;
  const root = sampleBase || (typeof import.meta !== 'undefined' && import.meta.url ? new URL('.', import.meta.url).href : null);
  if (!root || !ctx || typeof fetch !== 'function') return Promise.resolve([]);
  const want = [['l1-dawn-birds', 'sfx/l1-dawn-birds.mp3'], ['l1-dread-bed', 'sfx/l1-dread-bed.mp3'],
    ['l1-shadow-sweep', 'sfx/l1-shadow-sweep.mp3'], ['l1-vale-air', '../ambience/vale.mp3']];
  const c = ctx;
  let failed = 0;
  L1.loading = Promise.all(want.map(async ([name, file]) => {
    if (samples.has(name)) return;
    try {
      const res = await fetch(new URL(file, root).href);
      if (!res.ok) throw new Error(res.status + ' ' + file);
      const arr = await res.arrayBuffer();
      samples.set(name, await new Promise((ok, no) => c.decodeAudioData(arr.slice(0), ok, no)));
    } catch (e) { failed++; /* synth fallbacks cover it */ }
  })).then(() => { if (failed && ctx === c) L1.loading = null; if (ctx === c) l1StartLoops(); return [...samples.keys()]; });
  return L1.loading;
}

function l1StartLoops() {
  const n = L1.nodes; if (!n || !ctx) return;
  const loop = (name, dest, rate, key) => {
    const buf = samples.get(name);
    if (!buf || !dest || L1[key]) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate || 1;
    s.connect(dest);
    try { s.start(0, isOffline() ? 0 : Math.random() * buf.duration * 0.6); } catch (e) {}
    L1[key] = s;
  };
  loop('l1-dawn-birds', n.birdsLpf, 1, 'birdsSrc');
  loop('l1-vale-air', n.airHpf, 1, 'airSrc');
  loop('l1-dread-bed', n.bedGain, L1_BED_RATE, 'bedSrc');
  l1BirdSynth();
}

const l1g = (v = 0) => { const x = ctx.createGain(); x.gain.value = v; return x; };
const l1bq = (type, f, Q = 0.7, gain = 0) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = Q; x.gain.value = gain; return x; };
const l1pan = (dest, p) => { if (!ctx.createStereoPanner) return dest; const x = ctx.createStereoPanner(); x.pan.value = p; x.connect(dest); return x; };
function l1osc(n, type, f, dest, cents = 0) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (cents) o.detune.value = cents; o.connect(dest); o.start(); n.oscs.push(o); return o; }

function buildL1() { // stage 1: volume bus, birds, meadow air
  if (L1.teardownTimer) { clearTimeout(L1.teardownTimer); L1.teardownTimer = 0; }
  if (L1.nodes || !ctx || !bedBus) return L1.nodes;
  const n = L1.nodes = { oscs: [], lastBirds: 0, dreadBuilt: false, tensionBuilt: false };
  n.vol = l1g(readMusicVol()); n.vol.connect(ensureBedCueDuck());
  n.atmos = l1g(role === 'rest' ? L1_REST_DUCK : 1); n.atmos.connect(n.vol);
  // birds: loop (or synth chirps) -> LPF closes as they go quiet -> gain
  n.birdsLpf = l1bq('lowpass', 12000, 0.6); n.birdsGain = l1g(0); n.birdsLpf.connect(n.birdsGain); n.birdsGain.connect(n.atmos);
  // meadow air (vale ambience): thins and darkens as the birds leave
  n.airHpf = l1bq('highpass', 450); n.airLpf = l1bq('lowpass', 5500); n.airGain = l1g(0);
  n.airHpf.connect(n.airLpf); n.airLpf.connect(n.airGain); n.airGain.connect(n.atmos);
  if (samples.size) l1StartLoops();
  if (!isOffline()) l1LoadSamples();
  return n;
}

function buildDreadStage(n) { // stage 2: undercurrent + the dread motif voices; all above 150 Hz
  n.dreadBuilt = true;
  // the quiet undercurrent: dead-still air (one noise loop through two static band-passes)
  n.underGain = l1g(0); n.underGain.connect(n.atmos);
  { const s = noiseSrc(true); for (const [f, Q] of [[520, 1.8], [1150, 2.6]]) { const b = l1bq('bandpass', f, Q); s.connect(b); b.connect(n.underGain); }
    s.start(0, isOffline() ? 0 : Math.random()); n.oscs.push(s); n.noise = s; }
  // V1 hollow root Ab3 (slow 0.7 Hz beat), V2 tritone D4, V3 the creeping phrase, V4 phone shimmer
  n.sum = l1g(1);
  n.v1 = l1g(0.8); n.v1.connect(l1pan(n.sum, -0.22));
  { const a = l1g(0.42), b = l1g(0.38); a.connect(n.v1); b.connect(n.v1); l1osc(n, 'triangle', 207.65, a); l1osc(n, 'sine', 208.35, b); }
  n.v2 = l1g(0); { const x = l1g(0.6); n.v2.connect(x); x.connect(l1pan(n.sum, 0.22)); const a = l1g(0.34), b = l1g(0.26); a.connect(n.v2); b.connect(n.v2); l1osc(n, 'triangle', 293.66, a); l1osc(n, 'sine', 292.75, b); }
  n.v3Lpf = l1bq('lowpass', 820, 1.4); n.v3Env = l1g(0); n.v3Level = l1g(0);
  n.v3Lpf.connect(n.v3Env); n.v3Env.connect(n.v3Level); n.v3Level.connect(n.sum);
  { const a = l1g(0.34), b = l1g(0.08), c = l1g(0); a.connect(n.v3Lpf); b.connect(n.v3Lpf); c.connect(n.v3Lpf);
    n.v3a = l1osc(n, 'sine', 311.13, a); n.v3b = l1osc(n, 'sawtooth', 311.13, b); l1osc(n, 'sine', 622.25, c); n.v3cGain = c; }
  n.v4a = l1g(0); n.v4b = l1g(0); { const x = l1g(1); n.v4a.connect(x); n.v4b.connect(x); x.connect(l1pan(n.sum, 0.12)); l1osc(n, 'sine', 415.3, n.v4a); l1osc(n, 'sine', 369.99, n.v4b); }
  n.dreadLpf = l1bq('lowpass', 480, 1.6); n.dreadPeak = l1bq('peaking', 420, 1.2, 2.5); n.dreadMaster = l1g(0);
  n.sum.connect(n.dreadLpf); n.dreadLpf.connect(n.dreadPeak); n.dreadPeak.connect(n.dreadMaster); n.dreadMaster.connect(n.atmos);
  n.bedGain = l1g(0); n.bedGain.connect(n.dreadLpf);               // organic bowed-glass bed (ElevenLabs), under the synth
  // dreamy stereo delay on the creeping phrase only
  { const dL = ctx.createDelay(1.5), dR = ctx.createDelay(1.5); dL.delayTime.value = 0.37; dR.delayTime.value = 0.53;
    const fb = l1g(0.32), fl = l1bq('lowpass', 1100), wet = l1g(0.28);
    n.v3Level.connect(dL); dL.connect(fl); fl.connect(dR); dR.connect(fb); fb.connect(dL);
    dL.connect(l1pan(wet, -0.55)); dR.connect(l1pan(wet, 0.55)); wet.connect(n.dreadLpf); }
  if (samples.size) l1StartLoops();
}

function buildTensionStage(n) { // stage 3: two competing suns (slow acoustic beating) and taut air
  n.tensionBuilt = true;
  n.pulseGain = l1g(0); n.pulseBp = l1bq('bandpass', 580, 1.4);
  { const a = l1g(0.5), b = l1g(0.5);
    l1osc(n, 'sine', 440, a); l1osc(n, 'sine', 440.9, a);          // beats at 0.9 Hz
    l1osc(n, 'triangle', 311.13, b); l1osc(n, 'triangle', 311.9, b);  // beats at 0.77 Hz
    a.connect(l1pan(n.pulseBp, -0.3)); b.connect(l1pan(n.pulseBp, 0.3)); n.pulseBp.connect(n.pulseGain); n.pulseGain.connect(n.atmos); }
  n.airTGain = l1g(0); n.airTBp = l1bq('bandpass', 780, 3.2);
  { const s = n.noise || noiseSrc(true); s.connect(n.airTBp); if (!n.noise) { s.start(0, isOffline() ? 0 : Math.random()); n.oscs.push(s); } n.airTBp.connect(n.airTGain); n.airTGain.connect(n.atmos); }
}

function teardownL1() {
  const n = L1.nodes; if (!n) return;
  if (L1.teardownTimer) { clearTimeout(L1.teardownTimer); L1.teardownTimer = 0; }
  stopMotif(); if (L1.birdTimer) { clearTimeout(L1.birdTimer); L1.birdTimer = 0; }
  for (const s of [L1.birdsSrc, L1.bedSrc, L1.airSrc]) { try { s && s.stop(); } catch (e) {} }
  L1.birdsSrc = L1.bedSrc = L1.airSrc = null;
  for (const o of n.oscs) { try { o.stop(); } catch (e) {} }
  try { n.vol.disconnect(); } catch (e) {}
  L1.nodes = null;
  teardownOrbit();
}

// ---- dread motif phrase (V3) ----
function cancelV3(t) { // drop every scheduled phrase / sigh event from t on and pin the current values
  const n = L1.nodes; if (!n || !n.dreadBuilt) return;
  for (const p of [n.v3Env.gain, n.v3cGain.gain, n.v3a.frequency, n.v3b.frequency]) { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
}
function motifCycle(t0) {
  const n = L1.nodes; if (!n || !n.dreadBuilt) return;
  const f = [n.v3a.frequency, n.v3b.frequency], e = n.v3Env.gain;
  for (const p of f) {
    p.setValueAtTime(311.13, t0);                           // Eb4: the creeping minor second above the lullaby's D
    p.setTargetAtTime(293.66, t0 + 3.2, 0.45);              // sighs down to D4
    p.setValueAtTime(293.66, t0 + 5.98);
    p.setTargetAtTime(207.65, t0 + 6.0, 0.18);              // drops the tritone to Ab3
  }
  e.setValueAtTime(0.0001, t0);
  e.linearRampToValueAtTime(1, t0 + 1.4); e.linearRampToValueAtTime(0.0001, t0 + 3.2);
  e.linearRampToValueAtTime(0.85, t0 + 4.0); e.linearRampToValueAtTime(0.0001, t0 + 5.9);
  e.linearRampToValueAtTime(0.9, t0 + 6.8); e.linearRampToValueAtTime(0.0001, t0 + 8.6);
  const c = n.v3cGain.gain;                                 // a soft Eb5 ghost over the Ab3 drop
  c.setValueAtTime(0.0001, t0 + 5.9); c.linearRampToValueAtTime(0.12 / 0.34, t0 + 6.9); c.linearRampToValueAtTime(0.0001, t0 + 8.6);
}
function motifPump() {
  const n = L1.nodes; if (!n || !L1.motifOn || !ctx) return;
  const t = now();
  if (L1.motifNext < t + 0.05) L1.motifNext = t + 0.2;
  const horizon = isOffline() ? 40 : 3.5;
  while (L1.motifNext < t + horizon) { motifCycle(L1.motifNext); L1.motifNext += L1_MOTIF_S; }
}
function l1Timers(on) { // the background tab keeps timers alive: stop them while hidden, re-arm when shown
  if (!on) {
    if (L1.motifTimer) { clearInterval(L1.motifTimer); L1.motifTimer = 0; }
    if (L1.birdTimer) { clearTimeout(L1.birdTimer); L1.birdTimer = 0; }
    return;
  }
  if (L1.motifOn && !isOffline() && !L1.motifTimer) L1.motifTimer = setInterval(motifPump, 1000);
  if (L1.nodes && !L1.birdsSrc) l1BirdSynth();
}
function startMotif() {
  if (L1.motifOn || !L1.nodes || !L1.nodes.dreadBuilt) return;
  cancelV3(now());                                          // a recent stop or sigh must not interleave with the new phrase
  L1.motifOn = true; L1.motifNext = 0;
  motifPump();
  if (!isOffline() && !L1.motifTimer && !lifeHidden) L1.motifTimer = setInterval(motifPump, 1000);
}
function stopMotif() {
  const was = L1.motifOn;
  L1.motifOn = false;
  if (L1.motifTimer) { clearInterval(L1.motifTimer); L1.motifTimer = 0; }
  const n = L1.nodes; if (!n || !ctx || !n.dreadBuilt || !was) return;
  const t = now();
  cancelV3(t);
  for (const p of [n.v3Env.gain, n.v3cGain.gain]) p.linearRampToValueAtTime(0.0001, t + 1.2);
  L1.motifNext = 0;
}
function ghostSigh(t0) { // one slow Eb4 -> D4 sigh into the delay; the hook that lingers after the relight
  const n = L1.nodes; if (!n || !n.dreadBuilt) return;
  cancelV3(now());
  for (const p of [n.v3a.frequency, n.v3b.frequency]) { p.setValueAtTime(311.13, t0); p.linearRampToValueAtTime(293.66, t0 + 2.4); }
  const e = n.v3Env.gain; e.setValueAtTime(0.0001, t0); e.linearRampToValueAtTime(0.9, t0 + 0.9); e.linearRampToValueAtTime(0.0001, t0 + 2.6);
}

// ---- synth dawn birds: the zero-asset fallback (and the standalone build) ----
function birdChirp(t0, pan) {
  const n = L1.nodes; if (!n) return;
  const f0 = 2450 + Math.random() * 1650, dur = 0.07 + Math.random() * 0.06;
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.08, t0 + dur * 0.4); o.frequency.linearRampToValueAtTime(f0 * 0.95, t0 + dur);
  const m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = 24 + Math.random() * 14; mg.gain.value = 95 + Math.random() * 85;
  m.connect(mg); mg.connect(o.frequency);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 1.6;
  const { g, stop } = envGain(0.5, 0.012, dur + 0.05, t0, panned(n.birdsLpf, pan));
  o.connect(bp); bp.connect(g); o.start(t0); m.start(t0); o.stop(stop); m.stop(stop);
}
function l1BirdSynth() {
  if (L1.birdTimer) { clearTimeout(L1.birdTimer); L1.birdTimer = 0; }
  if (!L1.nodes || L1.birdsSrc || isOffline() || L1.birds < 0.02 || lifeHidden) return;
  if (liveNow() && !paused) {
    const t = now() + 0.02, k = 2 + Math.floor(Math.random() * 2), p = (Math.random() * 1.3 - 0.65);
    for (let i = 0; i < k; i++) birdChirp(t + i * (0.11 + Math.random() * 0.11), p);
  }
  L1.birdTimer = setTimeout(l1BirdSynth, 1800 + Math.random() * 2400);
}

// ---- state -> audio: two independent appliers, so hooks fired in one tick keep their own fades ----
function l1Dark() { return L1.resolved ? 0.1 : clamp(L1.dread, 0, 1); }

function applyAmbience(fade) { // birds and meadow air (setAmbienceGain)
  const n = L1.nodes; if (!n || !ctx) return;
  const b = clamp(L1.birds, 0, 1), dur = Math.max(0, fade);
  // birds go first: gain and a closing low-pass so they sound farther away as they vanish
  l1To(n.birdsGain.gain, L1_BIRD_GAIN * b, dur);
  l1To(n.birdsLpf.frequency, 2200 + 9800 * b, dur);
  // then the warm meadow air thins, darkens and drains
  const airDur = Math.max(dur * 2, dur > 0 ? 2.5 : 0), airDelay = b < n.lastBirds ? dur * 0.6 : 0;
  l1To(n.airGain.gain, L1_AIR_GAIN * b, airDur, airDelay);
  l1To(n.airHpf.frequency, 450 + 500 * (1 - b), airDur, airDelay);
  l1To(n.airLpf.frequency, 1800 + 3700 * b, airDur, airDelay);
  n.lastBirds = b;
  if (!L1.birdsSrc && !isOffline()) l1BirdSynth();
}

function applyDread(fade, musicTau) { // the dread motif, undercurrent, two-suns tension and the music's darkening (setDreadMotif)
  const n = L1.nodes; if (!n || !ctx) return;
  const d = clamp(L1.dread, 0, 1), res = L1.resolved, dur = Math.max(0, fade);
  if (!n.dreadBuilt) {
    if (d <= 0 && !res) { applyMusicShape(Math.max(dur, 0.8) / 2.5); return; }
    buildDreadStage(n);
  }
  if (!n.tensionBuilt && !res && d > 0.55) buildTensionStage(n);
  const slow = Math.max(dur, 0.6);
  l1To(n.underGain.gain, res ? 0 : 0.018 * clamp((d - 0.25) / 0.55, 0, 1), res ? 0.8 : Math.max(dur, 2.8));
  // level sets loudness, brightness and how many voices are awake
  const master = res ? L1_TRACE_GAIN * clamp(d / 0.2, 0, 1.3) : L1_DREAD_MAX * Math.pow(d, 0.75);
  const m = n.dreadMaster.gain, t = now(), sinceRes = t - L1.resolveAt;
  if (res && sinceRes >= 0 && sinceRes < L1_RESOLVE_DIP_S) { // relight: dread dips so the chord blooms cleanly, then settles to the faint trace
    const holdAt = L1_RESOLVE_DIP_S - sinceRes;
    m.cancelScheduledValues(t); m.setValueAtTime(m.value, t);
    if (sinceRes < 0.35) m.linearRampToValueAtTime(0.008, t + Math.max(0.02, Math.min(holdAt, 0.35 - sinceRes)));
    m.setValueAtTime(0.008, t + holdAt); m.linearRampToValueAtTime(master, t + holdAt + 2);
    m.linearRampToValueAtTime(master * 0.82, t + holdAt + 22);   // never fatigues on the end card
  } else l1To(m, master, dur);
  l1To(n.dreadLpf.frequency, res ? 640 : 440 + 1010 * Math.pow(d, 1.2), Math.max(dur, 0.4));
  l1To(n.dreadLpf.Q, res ? 1.3 : 1.6 + 0.8 * clamp((d - 0.6) / 0.4, 0, 1), Math.max(dur, 0.4));
  l1To(n.v2.gain, res || d <= 0 ? 0 : 1, slow);
  l1To(n.v4a.gain, d <= 0 ? 0 : res ? 0.11 : 0.16, slow);
  l1To(n.v4b.gain, res ? 0 : 0.10 * clamp((d - 0.8) / 0.2, 0, 1), slow);
  l1To(n.v3Level.gain, res ? 0.42 : clamp((d - 0.25) / 0.5, 0, 1), slow);
  l1To(n.bedGain.gain, d <= 0 ? 0 : res ? 0.5 : 1, Math.max(dur, 0.8));
  if (!res && d > 0.28) startMotif(); else if (L1.motifOn) stopMotif();
  // Act 3 tension layers ride the dread level above 0.55
  if (n.tensionBuilt) {
    const u = clamp((d - 0.55) / 0.45, 0, 1), v = clamp((d - 0.75) / 0.25, 0, 1), tt = res ? 0.45 : Math.max(dur, 0.8);
    l1To(n.pulseGain.gain, res ? 0 : 0.024 * Math.pow(u, 1.3), tt);
    l1To(n.pulseBp.frequency, 580 + 320 * u, Math.max(dur, 0.8));
    l1To(n.airTGain.gain, res ? 0 : 0.03 * Math.pow(v, 1.2), tt);
    l1To(n.airTBp.frequency, 780 + 720 * v, Math.max(dur, 0.8));
  }
  applyMusicShape(musicTau > 0 ? musicTau : Math.max(dur, 0.8) / 2.5);
}

function l1Active() { return L1.birds > 0 || L1.dread > 0 || L1.resolved || !!L1.nodes; }
function l1Cancel() { if (L1.teardownTimer) { clearTimeout(L1.teardownTimer); L1.teardownTimer = 0; } }

function setAmbienceGain(level, fadeSec) {
  const lv = clamp(num(level), 0, 1), fade = fadeSec == null ? 3 : clamp(num(fadeSec, 3), 0, 30);
  l1Log('setAmbienceGain', [lv, fade]);
  l1Cancel();
  L1.birds = lv;
  if (lv >= 0.99) { L1.resolved = false; L1.resolveAt = -1e9; }  // the dawn (re)starts: forget a previous run's resolve
  if (!ensureReady()) return;
  if (lv >= 0.99 && L1.nodes && L1.nodes.dreadBuilt) cancelV3(now());
  buildL1(); applyAmbience(fade);
}

function setDreadMotif(level, fadeSec) {
  const lv = clamp(num(level), 0, 1), fade = fadeSec == null ? 3 : clamp(num(fadeSec, 3), 0, 30);
  l1Log('setDreadMotif', [lv, fade]);
  l1Cancel();
  const prev = L1.dread;
  L1.dread = lv;
  if (lv === 0) { L1.resolved = false; L1.resolveAt = -1e9; }
  if (!ensureReady()) return;
  buildL1(); applyDread(fade);
  // the first rise is silent by design; later steps up (the shadows moving) get one soft hush
  if (!L1.resolved && lv - prev >= 0.2 && prev >= 0.3 && allow('l1-shadow', 0)) l1ShadowSweep(0, 0.9);
}

function l1ShadowSweep(pan, intensity) {
  if (!ensureReady()) return;
  const i = clamp(num(intensity, 1), 0, 1); if (i <= 0) return;
  if (!playBuffer('l1-shadow-sweep', 0.16 * i, pan || 0, 1, sfxBus))
    playNoiseBurst({ peak: 0.03 * i, attack: 1.1, decay: 1.5, f: 700, Q: 0.9, pan: pan || 0 });
}

function onRelightResolve() {
  l1Log('onRelightResolve', [], !L1.resolved);
  if (L1.resolved) return;
  l1Cancel();
  L1.resolved = true;
  if (L1.dread <= 0) L1.dread = 0.2;                     // trace even if the game did not send the 0.2
  if (!ensureReady()) return;                            // before init(): init() applies the state
  const live = liveNow();
  L1.resolveAt = now();
  if (allow('resolve', 0)) cueResolve();                 // shares the 'resolve' cooldown with onLevelResolved: never doubles
  buildL1(); applyDread(0.45, 1.4);
  if (live) ghostSigh(now() + L1_RESOLVE_DIP_S);
  if (ORBIT.nodes) applyOrbit(0.8);
}

function l1Reset(fadeSec) {
  const fade = fadeSec == null ? 0.6 : clamp(num(fadeSec, 0.6), 0, 10);
  const was = l1Active();
  l1Log('l1Reset', [fade], was);
  releaseCloseBedDuck(fade);
  L1.birds = 0; L1.dread = 0; L1.resolved = false; L1.resolveAt = -1e9;
  ORBIT.mode = 'hidden'; ORBIT.intensity = 0; ORBIT.inLee = false;
  if (!was || !ensureReady()) return;
  l1Cancel();
  if (ORBIT.nodes) applyOrbit(fade);
  if (L1.nodes) {
    stopMotif();
    applyAmbience(fade); applyDread(fade);
    L1.teardownTimer = setTimeout(() => { L1.teardownTimer = 0; if (L1.birds === 0 && L1.dread === 0 && !L1.resolved) { teardownL1(); teardownOrbit(); } }, Math.round((Math.max(fade * 2, 2.5) + 1.5) * 1000));
  } else applyMusicShape();
}

function isSuspendedBrowserCtx(c) {
  if (!c || c.state !== 'suspended') return false;
  const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
  return !!(AC && c instanceof AC);
}

function ensureReady() {
  return !!(ctx && sfxBus && started && bedsBuilt);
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
  l1Timers(false);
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
  if (was) l1Timers(true);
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
  if (uiDisabled || globalThis.LUMEN_NO_UI_AUDIO === true) return false;   // the tones only: the observers below still run (L1 volume, pause, level change)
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
  // Level change safety net for the L1 beds: a card for any level other than First Light ends them (the game
  // can also call l1Reset()).
  const cardT = document.getElementById('lvlCardT');
  if (cardT) watch('lvlCardT', () => {
    const txt = (cardT.textContent || '').trim();
    if (!txt || txt === L1.lastLevelText) return;
    L1.lastLevelText = txt;
    if (l1Active() && !/first light/i.test(txt)) l1Reset(0.6);   // only when moving away: b1_dawn handles a restart itself
  }, { childList: true, characterData: true, subtree: true });
  const mute = document.getElementById('muteBtn');
  let muteWas = mute ? mute.classList.contains('off') : false;
  watch('muteBtn', () => {
    const off = mute.classList.contains('off');
    if (off === muteWas) return;
    muteWas = off;
    updateL1Vol();
    if (life.gestured) off ? ui.muteOn() : ui.muteOff();
  });
  const qual = document.getElementById('qual');
  let qualText = qual ? qual.textContent : '';
  if (qual) watch('qual', () => { const t = qual.textContent; if (t === qualText) return; qualText = t; if (life.gestured) ui.qual(); }, { childList: true, characterData: true, subtree: true });
  const vol = document.getElementById('vol');
  if (vol) vol.addEventListener('input', () => { updateL1Vol(); if (life.gestured) ui.vol(Number(vol.value) / 100); }, sig);
  // The click that started the game (Play) arrived before these listeners existed.
  try {
    const tgt = lastClickTarget && lastClickTarget.closest ? lastClickTarget.closest('button') : null;
    if (tgt && performance.now() - lastClickAt < 600 && !tgt.matches(SKIP)) { life.gestured = true; setTimeout(() => ui.confirm(), 40); }
  } catch (e) {}
  window.addEventListener('keydown', e => {
    if (e.repeat && !(e.code === 'Minus' || e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract')) return;
    if (e.code === 'Minus' || e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract') {
      queueMicrotask(() => { updateL1Vol(); if (life.gestured && vol) ui.vol(Number(vol.value) / 100); }); // after the game updated the slider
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
  musicMuteOverride = null;
  fingerStirBus = null;
  fingerHoldNodes = null;
  if (closeDuckTimer) { clearTimeout(closeDuckTimer); closeDuckTimer = 0; }
  closeDuckUntil = 0;
  bedCueDuck = null;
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
        if (L1.birds > 0 || L1.dread > 0 || L1.resolved) { buildL1(); applyAmbience(0.05); applyDread(0.05); }
      }
    };
    ctx.addEventListener('statechange', onResume);
  } else {
    buildBeds();
    bedsBuilt = true;
  }
  buildMusicInsert();
  // L1 layers live on the old context's graph: forget them, and rebuild if the game already sent L1 hooks
  try { teardownL1(); } catch (e) {}
  try { teardownOrbit(); } catch (e) {}
  ORBIT.mode = 'hidden'; ORBIT.intensity = 0; ORBIT.az = 180; ORBIT.u = 0; ORBIT.inLee = false;
  Object.assign(L1, { nodes: null, loading: null, birdsSrc: null, bedSrc: null, airSrc: null, motifOn: false, motifNext: 0, resolveAt: -1e9 });
  if (opts.sampleBase) sampleBase = opts.sampleBase;
  started = true;
  uiDisabled = opts.uiAudio === false;
  installLifecycle();
  if (!isSuspendedBrowserCtx(ctx) && (L1.birds > 0 || L1.dread > 0 || L1.resolved)) { buildL1(); applyAmbience(0.05); applyDread(0.05); }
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
  // Level 1 (First Light), SOUND-L1.md
  setAmbienceGain,   // (level 0..1, fadeSec): meadow birds + air; b3 -> (0, 1.5), b6 -> (0.35)
  setDreadMotif,     // (level 0..1, fadeSec): b3 0.35/3 s, b4 0.65/2 s, b5 0.9/1.5 s, b6 0.2
  onRelightResolve,  // (): First Bloom, partial resolve
  l1Reset,           // (fadeSec?): leaving L1 (also done automatically when the level card changes)
  setOrbit,          // (mode, intensity, az, u): L1 orbit-phase bed (hidden|faint|smudge|full)
  onSundialMark,     // (label, f): East Ridge sundial tick (orrery-tick)
  onShadeFinger,     // (phase, pan?): L1 linger-hand 'stir' | 'close' | 'release' (hold shimmer is scheduled from close)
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
  'l1-shadow': () => l1ShadowSweep(0, 1),
  'gaze-pulse': () => cueGazePulse(-0.75),
  'sundial-tick': () => cueSundialTick(0),
};

export function loadL1Samples() { return l1LoadSamples(); }

const api = {
  stats,
  ui,
  loadL1Samples,
  get l1() { // test snapshot
    const n = L1.nodes, r = x => (x ? +x.value.toFixed(4) : 0);
    return {
      birds: L1.birds, dread: L1.dread, resolved: L1.resolved, built: !!n, motif: L1.motifOn, birdsSample: !!L1.birdsSrc,
      stages: n ? [true, n.dreadBuilt, n.tensionBuilt] : null,
      gains: n ? { vol: r(n.vol.gain), atmos: r(n.atmos.gain), birds: r(n.birdsGain.gain), birdsLpf: Math.round(n.birdsLpf.frequency.value), air: r(n.airGain.gain),
        under: n.dreadBuilt ? r(n.underGain.gain) : 0, dread: n.dreadBuilt ? r(n.dreadMaster.gain) : 0, dreadLpf: n.dreadBuilt ? Math.round(n.dreadLpf.frequency.value) : 0,
        v2: n.dreadBuilt ? r(n.v2.gain) : 0, v3: n.dreadBuilt ? r(n.v3Level.gain) : 0,
        pulse: n.tensionBuilt ? r(n.pulseGain.gain) : 0, tAir: n.tensionBuilt ? r(n.airTGain.gain) : 0,
        bedDuck: bedCueDuck ? r(bedCueDuck.gain) : 1 } : null,
      musicInsert: musicInsert ? { lpf: Math.round(musicInsert.lpf.frequency.value), gain: r(musicInsert.gain.gain), cueDuck: musicInsert.cueDuck ? r(musicInsert.cueDuck.gain) : 1 } : null,
      closeDuck: currentCloseDuckMul(),
      bedDuck: bedCueDuck ? r(bedCueDuck.gain) : 1,
      orbit: { mode: ORBIT.mode, intensity: +ORBIT.intensity.toFixed(3), az: ORBIT.az, u: ORBIT.u, inLee: ORBIT.inLee, built: !!ORBIT.nodes,
        drain: ORBIT.nodes ? r(ORBIT.nodes.master.gain) : 0, warm: ORBIT.nodes ? r(ORBIT.nodes.warm.gain) : 0, vol: ORBIT.nodes && ORBIT.nodes.vol ? r(ORBIT.nodes.vol.gain) : 0,
        pan: ORBIT.nodes && ORBIT.nodes.pan ? r(ORBIT.nodes.pan.pan) : 0,
        bp: ORBIT.nodes ? Math.round(ORBIT.nodes.bp.frequency.value) : 0 },
    };
  },
  get l1Log() { return L1.log; },
  clearL1Log() { L1.log.length = 0; },
  init,
  loadSamples,
  hooks,
  cues,
  getMusicInsert,
  connectAudioHooks,
  pulseHeartbeat,
  setMusicMute,
  updateMusicVol: updateL1Vol,
};

export default api;

// Debug / test handle (read-only use): window.__v7audio.stats, .ui, .hooks
if (typeof window !== 'undefined') window.__v7audio = api;
