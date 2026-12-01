// Lumen v6: tiny synthesized sound effects (no files). They share the music's AudioContext but (v6.1, review #21) go
// through their own gain bus straight to the speakers, so muting the music keeps the danger cues audible.
// Silent until the music has been started by a user gesture.
import { music } from './audio.js';
export const sfxLog = [];   // tests read this to confirm cues fire even when audio is not running
let bus = null, busCtx = null, noiseBuf = null;
function sfxOut() {
  const ctx = music.ctx; if (!ctx) return null;
  if (busCtx !== ctx) { busCtx = ctx; bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(ctx.destination); noiseBuf = null; }
  return bus;
}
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
  warn: () => { tone('square', 740, 740, 0.06, 0.005, 0.12); tone('square', 740, 740, 0.06, 0.005, 0.12, 0.2); tone('square', 554, 554, 0.06, 0.005, 0.2, 0.4); },
  tick: () => tone('sine', 1200, 1200, 0.07, 0.002, 0.07),
  creep: () => { tone('sawtooth', 110, 82, 0.05, 0.25, 0.9); },
  rekindle: () => { tone('sine', 392, 784, 0.14, 0.02, 0.5); tone('triangle', 988, 988, 0.06, 0.01, 0.6, 0.15); },
  land: () => noise(0.12, 0.12, 500),
  die: () => { tone('sine', 330, 110, 0.15, 0.01, 0.8); noise(0.06, 0.5, 900); },
};
export function sfx(name) { sfxLog.push(name); if (sfxLog.length > 200) sfxLog.shift(); try { CUES[name] && CUES[name](); } catch (e) {} }
