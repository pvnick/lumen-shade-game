// Lumen music: day / night themes crossfaded with the sun, plus deep-shade layer and per-world ambience/music.
import { TUNE } from '../core/tune.js';

const TRACKS = ['day', 'night', 'shade'] as const;
const AMB_GAINS: Record<string, number> = {
  vale: 0.35,
  'first-light': 0.30,
  'elder-canopy': 0.38,
  'prism-hollow': 0.34,
  'sundial-temple': 0.35,
  'drifting-isles': 0.36,
  // M3: hushed village loop (ElevenLabs SFX v3): eaves wind, orchard leaves, a far brook; kept a touch under L1
  village: 0.3,
};
// worlds with their own day-music bed under audio/music/<id>.mp3; the village has ambience only and keeps the shared day/night themes
const DAY_WORLDS = new Set(['vale', 'first-light', 'elder-canopy', 'prism-hollow', 'sundial-temple', 'drifting-isles']);
const AMB_XFADE = 1.8;
const DAY_XFADE = 1.8;

interface ActiveAudioNode {
  gain: GainNode;
  src: AudioBufferSourceNode;
  target: number;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: GainNode | null = null;
let lp: BiquadFilterNode | null = null;
let drone: GainNode | null = null;
// Feel Tuner mix nodes (unity gain at baseline): master out, music beds, ambience.
let tuneOut: GainNode | null = null;
let musTune: GainNode | null = null;
let ambTune: GainNode | null = null;
let shadeTune: GainNode | null = null;
const gains: Record<string, GainNode> = {};
let started = false;
let ready = false;
let dayInsert: { input: AudioNode; output: AudioNode } | null = null;
let ambDuck: GainNode | null = null;
let ambDuckMul = 1;
let ambWorld: string | null = null;
const ambBuffers = new Map<string, AudioBuffer>();
const ambLoading = new Set<string>();
const ambFailed = new Set<string>();
const ambNodes = new Map<string, ActiveAudioNode>();
let dayWorld: string | null = null;
let daySource: string | null = null;
const dayBuffers = new Map<string, AudioBuffer>();
const dayLoading = new Set<string>();
const dayFailed = new Set<string>();
const dayNodes = new Map<string, ActiveAudioNode>();
let volume = 0.6;
let muted = false;
let lastShade = 0;

try {
  const v = parseFloat(localStorage.getItem('lumenMusicVol') || '');
  if (!isNaN(v)) volume = Math.min(1, Math.max(0, v));
  muted = localStorage.getItem('lumenMusicMuted') === '1';
} catch {}

type Listener = (state: { volume: number; muted: boolean; ready: boolean }) => void;
const listeners: Listener[] = [];
const save = () => {
  try {
    localStorage.setItem('lumenMusicVol', String(volume));
    localStorage.setItem('lumenMusicMuted', muted ? '1' : '0');
  } catch {}
};
const notify = () => listeners.forEach((f) => f({ volume, muted, ready }));
const outLevel = () => (muted ? 0 : volume * volume);
const LP_OPEN = 18000;
const DUCK_MIN = 0.35;

function srcFor(name: string): string {
  const emb = (typeof window !== 'undefined' && (window as any).LUMEN_AUDIO) || null;
  return emb && emb[name] ? emb[name] : `audio/${name}.mp3`;
}

function makeDrone(): GainNode {
  const out = ctx!.createGain();
  out.gain.value = 0;
  const f = ctx!.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 320;
  f.Q.value = 4;
  f.connect(out);
  const specs: [number, OscillatorType, number][] = [
    [55, 'sawtooth', 0.22],
    [55.7, 'sawtooth', 0.22],
    [82.4, 'triangle', 0.3],
    [36.7, 'sine', 0.5],
  ];
  for (const [hz, type, g] of specs) {
    const o = ctx!.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const og = ctx!.createGain();
    og.gain.value = g;
    o.connect(og);
    og.connect(f);
    o.start();
  }
  const lfo = ctx!.createOscillator();
  lfo.frequency.value = 0.18;
  const lg = ctx!.createGain();
  lg.gain.value = 140;
  lfo.connect(lg);
  lg.connect(f.frequency);
  lfo.start();
  out.connect(master!);
  return out;
}

function rampEqualPower(param: AudioParam, to: number, dur: number): void {
  const t = ctx!.currentTime;
  const from = param.value;
  if (typeof (param as any).cancelAndHoldAtTime === 'function') {
    try {
      (param as any).cancelAndHoldAtTime(t);
    } catch {
      param.cancelScheduledValues(t);
      param.setValueAtTime(from, t);
    }
  } else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
  }
  if (Math.abs(to - from) < 1e-4 || dur <= 0) {
    param.setValueAtTime(to, t);
    return;
  }
  const N = 33;
  const curve = new Float32Array(N);
  const fadeIn = to > from;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    curve[i] = fadeIn
      ? from + (to - from) * Math.sin(u * Math.PI * 0.5)
      : to + (from - to) * Math.cos(u * Math.PI * 0.5);
  }
  try {
    param.setValueCurveAtTime(curve, t, dur);
  } catch {
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
    param.linearRampToValueAtTime(to, t + dur);
  }
}

function switchDaySource(srcId: string): void {
  if (!ctx || !gains.day) return;
  const buf = srcId ? dayBuffers.get(srcId) : null;
  if (!buf) return;
  const existing = dayNodes.get(srcId);
  if (daySource === srcId && existing && existing.target === 1) return;
  daySource = srcId;
  for (const [k, node] of dayNodes) {
    if (k === srcId) continue;
    if (node.stopTimer) clearTimeout(node.stopTimer);
    node.target = 0;
    rampEqualPower(node.gain.gain, 0, DAY_XFADE);
    node.stopTimer = setTimeout(() => {
      if (daySource !== k && dayNodes.get(k) === node) {
        try { node.src.stop(); } catch {}
        try { node.gain.disconnect(); } catch {}
        dayNodes.delete(k);
      }
    }, Math.round((DAY_XFADE + 0.2) * 1000));
  }
  if (existing) {
    if (existing.stopTimer) {
      clearTimeout(existing.stopTimer);
      existing.stopTimer = null;
    }
    existing.target = 1;
    rampEqualPower(existing.gain.gain, 1, DAY_XFADE);
    return;
  }
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(gains.day);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.connect(g);
  s.start(0);
  const node: ActiveAudioNode = { gain: g, src: s, target: 1, stopTimer: null };
  dayNodes.set(srcId, node);
  rampEqualPower(g.gain, 1, DAY_XFADE);
}

function activateDayTrack(id: string | null): void {
  if (!ctx || !gains.day) return;
  if (!id || !DAY_WORLDS.has(id)) {
    if (dayBuffers.has('day')) switchDaySource('day');
    return;
  }
  if (dayBuffers.has(id)) {
    switchDaySource(id);
    return;
  }
  if (dayFailed.has(id)) {
    if (dayBuffers.has('day')) switchDaySource('day');
    return;
  }
  if (!daySource && dayBuffers.has('day')) switchDaySource('day');
  if (dayLoading.has(id)) return;
  dayLoading.add(id);
  const c = ctx;
  fetch(srcFor(`music/${id}`))
    .then((r) => {
      if (!r.ok) throw new Error(r.status + ' music/' + id);
      return r.arrayBuffer();
    })
    .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
    .then((buf) => {
      dayLoading.delete(id);
      dayBuffers.set(id, buf);
      if (dayWorld === id) switchDaySource(id);
    })
    .catch((err) => {
      dayLoading.delete(id);
      dayFailed.add(id);
      console.warn('Lumen day music: could not load', id, err && err.message);
      if (dayWorld === id && dayBuffers.has('day')) switchDaySource('day');
    });
}

function startAmbienceNode(id: string, buf: AudioBuffer): void {
  if (!ctx || !bus || ambWorld !== id) return;
  if (!ambDuck) {
    ambDuck = ctx.createGain();
    ambDuck.gain.value = ambDuckMul;
    ambDuck.connect(ambTune || bus);
  }
  const existing = ambNodes.get(id);
  const target = AMB_GAINS[id] ?? 0;
  if (existing) {
    if (existing.stopTimer) {
      clearTimeout(existing.stopTimer);
      existing.stopTimer = null;
    }
    existing.target = target;
    rampEqualPower(existing.gain.gain, target, AMB_XFADE);
    return;
  }
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(ambDuck || bus);
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.connect(g);
  s.start(0);
  const node: ActiveAudioNode = { gain: g, src: s, target, stopTimer: null };
  ambNodes.set(id, node);
  rampEqualPower(g.gain, target, AMB_XFADE);
}

function activateAmbience(id: string | null): void {
  if (!ctx || !bus) return;
  for (const [k, node] of ambNodes) {
    if (k === id) continue;
    if (node.stopTimer) clearTimeout(node.stopTimer);
    node.target = 0;
    rampEqualPower(node.gain.gain, 0, AMB_XFADE);
    node.stopTimer = setTimeout(() => {
      if (ambWorld !== k && ambNodes.get(k) === node) {
        try { node.src.stop(); } catch {}
        try { node.gain.disconnect(); } catch {}
        ambNodes.delete(k);
      }
    }, Math.round((AMB_XFADE + 0.2) * 1000));
  }
  if (!id || !(id in AMB_GAINS)) return;
  if (ambNodes.has(id)) {
    startAmbienceNode(id, ambBuffers.get(id)!);
    return;
  }
  if (ambBuffers.has(id)) {
    startAmbienceNode(id, ambBuffers.get(id)!);
    return;
  }
  if (ambLoading.has(id) || ambFailed.has(id)) return;
  ambLoading.add(id);
  const c = ctx;
  fetch(srcFor(`ambience/${id}`))
    .then((r) => {
      if (!r.ok) throw new Error(r.status + ' ambience/' + id);
      return r.arrayBuffer();
    })
    .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
    .then((buf) => {
      ambLoading.delete(id);
      ambBuffers.set(id, buf);
      if (ambWorld === id) startAmbienceNode(id, buf);
    })
    .catch((err) => {
      ambLoading.delete(id);
      ambFailed.add(id);
      console.warn('Lumen ambience: could not load', id, err && err.message);
    });
}

export const music = {
  _s: 0,
  get volume() { return volume; },
  get muted() { return muted; },
  get ready() { return ready; },
  get ctxState() { return ctx ? ctx.state : 'none'; },
  get ctx() { return ctx; },
  get out() { return master; },
  get ambience() {
    const g: Record<string, number> = {};
    for (const [k, n] of ambNodes) g[k] = +n.gain.gain.value.toFixed(3);
    return {
      world: ambWorld,
      loaded: [...ambBuffers.keys()],
      failed: [...ambFailed],
      active: [...ambNodes.keys()],
      gains: g,
      targetGain: ambWorld ? (AMB_GAINS[ambWorld] ?? 0) : 0,
      duck: +ambDuckMul.toFixed(3),
      duckedGain: +((ambWorld ? (AMB_GAINS[ambWorld] ?? 0) : 0) * ambDuckMul).toFixed(3),
    };
  },
  get dayTrack() {
    const g: Record<string, number> = {};
    for (const [k, n] of dayNodes) g[k] = +n.gain.gain.value.toFixed(3);
    return {
      world: dayWorld,
      source: daySource,
      loaded: [...dayBuffers.keys()],
      failed: [...dayFailed],
      active: [...dayNodes.keys()],
      gains: g,
    };
  },
  get levels() {
    const o: Record<string, any> = {};
    for (const k in gains) o[k] = +gains[k].gain.value.toFixed(3);
    if (bus && lp && drone) {
      o.bus = +bus.gain.value.toFixed(3);
      o.lowpassHz = Math.round(lp.frequency.value);
      o.drone = +drone.gain.value.toFixed(3);
      o.shadeIn = +lastShade.toFixed(3);
    }
    if (master) o.master = +master.gain.value.toFixed(3);
    let ambSum = 0;
    for (const n of ambNodes.values()) ambSum += n.gain.gain.value;
    o.ambience = +ambSum.toFixed(3);
    o.ambienceDuck = +ambDuckMul.toFixed(3);
    if (ambDuck) o.ambienceDuckLive = +ambDuck.gain.value.toFixed(3);
    o.daySource = daySource;
    return o;
  },
  onChange(f: Listener) {
    listeners.push(f);
    f({ volume, muted, ready });
  },
  setWorld(worldId: string | null) {
    const next = worldId || null;
    const ambSame =
      next === ambWorld &&
      (!ctx || !next || ambNodes.has(next) || ambLoading.has(next) || ambFailed.has(next));
    const daySame =
      next === dayWorld &&
      (!ctx ||
        (next && DAY_WORLDS.has(next)
          ? daySource === next || dayLoading.has(next) || (dayFailed.has(next) && daySource === 'day')
          : daySource === 'day'));
    ambWorld = next;
    dayWorld = next;
    if (ctx && !ambSame) activateAmbience(ambWorld);
    if (ctx && !daySame) activateDayTrack(dayWorld);
  },
  start() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      if (ambWorld) activateAmbience(ambWorld);
      activateDayTrack(dayWorld);
      return;
    }
    started = true;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = outLevel();
    tuneOut = ctx.createGain();
    tuneOut.gain.value = TUNE.masterVolume;
    master.connect(tuneOut);
    tuneOut.connect(ctx.destination);
    lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = LP_OPEN;
    lp.Q.value = 0.9;
    lp.connect(master);
    bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(lp);
    musTune = ctx.createGain();
    musTune.gain.value = TUNE.musicVolume;
    musTune.connect(bus);
    shadeTune = ctx.createGain();
    shadeTune.gain.value = TUNE.musicVolume;
    shadeTune.connect(master);
    ambTune = ctx.createGain();
    ambTune.gain.value = TUNE.ambienceVolume;
    ambTune.connect(bus);
    ambDuck = ctx.createGain();
    ambDuck.gain.value = ambDuckMul;
    ambDuck.connect(ambTune);
    drone = makeDrone();
    if (ctx.state === 'suspended') ctx.resume();
    const c = ctx;
    for (const name of TRACKS) {
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(name === 'shade' ? shadeTune! : musTune!);
      gains[name] = g;
      fetch(srcFor(name))
        .then((r) => {
          if (!r.ok) throw new Error(r.status + ' ' + name);
          return r.arrayBuffer();
        })
        .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
        .then((buf) => {
          if (name === 'day') {
            dayBuffers.set('day', buf);
            if (!daySource || !dayWorld || !DAY_WORLDS.has(dayWorld) || dayFailed.has(dayWorld)) {
              switchDaySource('day');
            }
            ready = true;
            notify();
            return;
          }
          const s = c.createBufferSource();
          s.buffer = buf;
          s.loop = true;
          s.connect(g);
          s.start(0, Math.random() * buf.duration * 0.5);
        })
        .catch((err) => console.warn('Lumen music: could not load', name, err && err.message));
    }
    if (ambWorld) activateAmbience(ambWorld);
    activateDayTrack(dayWorld);
    notify();
  },
  update(dayAmt: number, shade: number, drain: number, state: string) {
    if (!ctx || !bus || !lp || !drone) return;
    const t = ctx.currentTime;
    const d = Math.min(1, Math.max(0, dayAmt));
    let s = Math.min(1, Math.max(0, shade));
    if (state === 'won' || state === 'levelwon') s = 0;
    if (state === 'dead') s = 1;
    lastShade = s;
    const entering = s > (this._s || 0) + 0.002;
    this._s = s;
    const tau = entering ? 0.22 : 0.3;
    const duck = 1 - (1 - DUCK_MIN) * s;
    bus.gain.setTargetAtTime(duck, t, tau);
    lp.frequency.setTargetAtTime(LP_OPEN * Math.pow(Math.max(40, TUNE.shadeMuffleHz) / LP_OPEN, Math.pow(s, 0.8)), t, tau);
    gains.day && gains.day.gain.setTargetAtTime(d * 0.9, t, 1.2);
    gains.night && gains.night.gain.setTargetAtTime((1 - d) * 1.0, t, 1.2);
    const sh =
      state === 'won' || state === 'levelwon'
        ? 0
        : Math.min(1.1, Math.pow(s, 1.1) * (0.85 + 0.35 * drain));
    gains.shade && gains.shade.gain.setTargetAtTime(sh, t, tau);
    drone.gain.setTargetAtTime(
      state === 'won' || state === 'levelwon' ? 0 : Math.pow(s, 1.5) * (0.1 + 0.08 * drain),
      t,
      tau
    );
  },
  setVolume(v: number) {
    volume = Math.min(1, Math.max(0, v));
    if (volume > 0 && muted) muted = false;
    this.apply();
  },
  toggleMute() {
    muted = !muted;
    this.apply();
  },
  apply() {
    if (master && ctx) master.gain.setTargetAtTime(outLevel(), ctx.currentTime, 0.05);
    save();
    notify();
  },
  setAmbienceDuck(mul: number, tau?: number) {
    const v = Math.max(0, Math.min(2, +mul));
    if (!isFinite(v)) return false;
    ambDuckMul = v;
    if (!ctx || !ambDuck) return true;
    const t = ctx.currentTime;
    const k = tau == null || !isFinite(+tau) || +tau < 0 ? 0.35 : Math.max(0.008, +tau);
    ambDuck.gain.cancelScheduledValues(t);
    ambDuck.gain.setValueAtTime(ambDuck.gain.value, t);
    ambDuck.gain.setTargetAtTime(v, t, k);
    return true;
  },
  /** Feel Tuner: re-apply master/music/ambience tunables to the live graph. */
  applyTuneMix() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tuneOut && tuneOut.gain.setTargetAtTime(TUNE.masterVolume, t, 0.05);
    musTune && musTune.gain.setTargetAtTime(TUNE.musicVolume, t, 0.05);
    shadeTune && shadeTune.gain.setTargetAtTime(TUNE.musicVolume, t, 0.05);
    ambTune && ambTune.gain.setTargetAtTime(TUNE.ambienceVolume, t, 0.05);
  },
  setDayInsert(insert: { input: AudioNode; output: AudioNode } | null) {
    if (!ctx || !gains.day || !bus || !insert || !insert.input || !insert.output) return false;
    if (dayInsert === insert) return true;
    try { gains.day.disconnect(); } catch {}
    dayInsert = insert;
    gains.day.connect(insert.input);
    insert.output.connect(musTune || bus);
    return true;
  },
};

if (typeof window !== 'undefined') (window as any).LUMEN_MUSIC = music;
