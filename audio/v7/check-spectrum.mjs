// Spectral sanity check for v7 cues: energy above 150 Hz on phone-relevant band.
// Usage (from anywhere):
//   node --experimental-vm-modules audio/v7/check-spectrum.mjs
// Needs web-audio-engine (pure JS OfflineAudioContext). We look in a few node_modules paths.

import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL as toURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [
  '/workspace/lumen-audio/v7-tools/node_modules/web-audio-engine',
  path.join(here, '../../../lumen-audio/v7-tools/node_modules/web-audio-engine'),
  'web-audio-engine',
];
let engine;
for (const c of candidates) {
  try { engine = createRequire(import.meta.url)(c); break; } catch (e) {}
}
if (!engine) {
  console.error('Install web-audio-engine (pure JS). Tried:', candidates.join(', '));
  process.exit(2);
}

const { OfflineAudioContext, decoder } = engine;
globalThis.LUMEN_SKIP_AUDIO_HOOKS = true;
const { init, hooks, cues, loadSamples } = await import(pathToFileURL(path.join(here, 'v7audio.js')).href);

const SR = 48000;
const HPF = 150;
const PASS_STD = 0.65;
const PASS_LOW = 0.50;
const LOW_CHARS = new Set([
  'heartbeat', 'front-drum', 'islet', 'tide-swell', 'eclipse-swell',
  'sunswing', 'generic-wall', 'hum', 'eclipse-held', 'islet-rise',
]);

function bandEnergy(samples, sr) {
  // Hann + rFFT (real), mean power in bands.
  const n0 = samples.length;
  let n = 1;
  while (n < n0) n *= 2;
  if (n > 1 << 17) n = 1 << 17; // cap
  const x = new Float64Array(n);
  const take = Math.min(n, n0);
  // skip leading silence
  let start = 0;
  const thresh = 1e-4;
  for (let i = 0; i < take; i++) if (Math.abs(samples[i]) > thresh) { start = i; break; }
  const len = Math.min(take, take - start);
  const off = start;
  for (let i = 0; i < len; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (len - 1 || 1)));
    x[i] = samples[off + i] * w;
  }
  // Iterative radix-2 real-as-complex (pack imag=0) — naive DFT would be too slow at 32k.
  // Use a compact iterative FFT.
  const re = x, im = new Float64Array(n);
  // bit reverse
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const tr = re[i]; re[i] = re[j]; re[j] = tr; }
  }
  for (let len2 = 2; len2 <= n; len2 <<= 1) {
    const ang = -2 * Math.PI / len2;
    const wlenRe = Math.cos(ang), wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len2) {
      let wr = 1, wi = 0;
      const half = len2 >> 1;
      for (let j = 0; j < half; j++) {
        const ur = re[i + j], ui = im[i + j];
        const vr = re[i + j + half] * wr - im[i + j + half] * wi;
        const vi = re[i + j + half] * wi + im[i + j + half] * wr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + half] = ur - vr; im[i + j + half] = ui - vi;
        const nwr = wr * wlenRe - wi * wlenIm;
        wi = wr * wlenIm + wi * wlenRe;
        wr = nwr;
      }
    }
  }
  const binHz = sr / n;
  let eTot = 0, ePhone = 0, eSub = 0, eNy = 0;
  const nBins = n / 2;
  for (let k = 1; k < nBins; k++) {
    const p = re[k] * re[k] + im[k] * im[k];
    const hz = k * binHz;
    eTot += p;
    if (hz < HPF) eSub += p;
    else if (hz <= 4000) ePhone += p;
    if (hz <= sr / 2) eNy += p;
  }
  return {
    ratio: eTot > 0 ? ePhone / eTot : 0,
    sub: eTot > 0 ? eSub / eTot : 0,
    peak: (() => { let m = 0; for (let i = 0; i < samples.length; i++) { const a = Math.abs(samples[i]); if (a > m) m = a; } return m; })(),
  };
}

async function decodeMp3(file) {
  const buf = fs.readFileSync(file);
  // web-audio-engine decoder talks AudioBuffer-like
  if (decoder && decoder.decode) {
    try {
      const audio = await decoder.decode(buf, { sampleRate: SR });
      const ch = audio.getChannelData ? audio.getChannelData(0) : audio.channelData[0];
      return { samples: Float32Array.from(ch), sr: audio.sampleRate || SR };
    } catch (e) {
      // fall through to ffmpeg
    }
  }
  const { spawnSync } = await import('node:child_process');
  const tmp = file + '.f32';
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), tmp], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg decode failed ' + file + ' ' + (r.stderr || ''));
  const raw = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  return { samples: new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), sr: SR };
}

function analyze(name, samples, sr) {
  // Use only active region (above -45 dBFS ~ 0.0056)
  const thr = 0.0056;
  let a = 0, b = samples.length - 1;
  while (a < b && Math.abs(samples[a]) < thr) a++;
  while (b > a && Math.abs(samples[b]) < thr) b--;
  const slice = samples.slice(a, b + 1);
  if (slice.length < 32) return { name, ok: false, reason: 'silent', ratio: 0, peak: 0 };
  const { ratio, sub, peak } = bandEnergy(Array.from(slice), sr);
  const low = LOW_CHARS.has(name);
  const need = low ? PASS_LOW : PASS_STD;
  const ok = ratio >= need && peak >= 0.01;
  return { name, ok, ratio, sub, peak, need, low };
}

async function renderSynth(label, apply, dur = 2.0) {
  const frames = Math.ceil(SR * dur);
  const octx = new OfflineAudioContext(1, frames, SR);
  const out = octx.createGain();
  out.gain.value = 1;
  out.connect(octx.destination);
  // Skip load-time hooks import side effects already ran; just init.
  init(octx, out);
  apply();
  const buf = await octx.startRendering();
  const ch = buf.getChannelData(0);
  return analyze(label, ch, SR);
}

const results = [];

// File cues
const files = [
  'sfx/umbral-drink.mp3', 'sfx/cloud-wind.mp3', 'sfx/bough-creak.mp3', 'sfx/bough-hiss.mp3',
  'sfx/tide-swell.mp3', 'sfx/tide-ebb.mp3', 'sfx/moonpetal-chime.mp3', 'sfx/orrery-tick.mp3',
  'sfx/louvre-rattle.mp3', 'sfx/hourgate-open.mp3', 'sfx/hourgate-close.mp3',
  'sfx/eclipse-swell.mp3', 'sfx/eclipse-release.mp3', 'sfx/front-drum.mp3',
  'sfx/brazier-whoomp.mp3', 'sfx/islet-rise.mp3', 'sfx/evil-burn.mp3',
  'sfx/good-sun-resolve.mp3', 'sfx/rime-lantern.mp3',
  'lamp-settle.mp3', 'blacktwin-wind.mp3',
];
for (const f of files) {
  const p = path.join(here, f);
  const { samples, sr } = await decodeMp3(p);
  const id = path.basename(f).replace(/\.mp3$/, '');
  results.push(analyze(id, samples, sr));
}

// Synth / hook beds and one-shots
const jobs = [
  ['hum', () => hooks.setUmbral(1, false), 2.0],
  ['drink', () => hooks.setUmbral(0.2, true), 2.0],
  ['heartbeat', () => cues.heartbeat(), 1.2],
  ['burn', () => hooks.setBurning(true), 2.0],
  ['gaze', () => hooks.setGaze(1, false), 1.5],
  ['eclipse-held', () => hooks.setEclipse(0.8), 2.0],
  ['chord', () => hooks.setBrazierChord(3), 2.0], // includes whoomp + chord
  ['ff', () => hooks.setFastForward(true), 1.5],
  ['cloud', () => cues.cloud(), 2.4],
  ['bough-creak', () => cues['bough-creak'](), 1.3],
  ['bough-hiss', () => cues['bough-hiss'](), 1.6],
  ['tide-swell', () => cues['tide-swell'](), 2.4],
  ['tide-ebb', () => cues['tide-ebb'](), 1.8],
  ['orrery', () => cues.orrery(), 0.8],
  ['louvre', () => cues.louvre(), 1.0],
  ['hourgate-close', () => cues['hourgate-close'](), 1.6],
  ['eclipse-swell', () => cues['eclipse-swell'](), 2.2],
  ['eclipse-release', () => cues['eclipse-release'](), 2.0],
  ['front-drum', () => cues['front-drum'](), 1.3],
  ['bridge-shimmer', () => cues['bridge-shimmer'](), 1.0],
  ['bridge-fade', () => cues['bridge-fade'](), 1.6],
  ['islet', () => cues.islet(), 2.2],
  ['pool-shimmer', () => cues['pool-shimmer'](), 1.0],
  ['pool-leave', () => cues['pool-leave'](), 1.8],
  ['sunswing', () => cues.sunswing(), 3.4],
  ['evil-approach', () => cues['evil-approach'](), 2.2],
  ['generic-wall', () => cues['generic-wall'](), 2.0],
];

for (const [name, fn, dur] of jobs) {
  try {
    results.push(await renderSynth(name, fn, dur));
  } catch (err) {
    results.push({ name, ok: false, reason: String(err && err.stack || err), ratio: 0, peak: 0, need: PASS_STD });
  }
}

let failed = 0;
for (const r of results) {
  const flag = r.ok ? 'PASS' : 'FAIL';
  if (!r.ok) failed++;
  const extra = r.reason ? `  (${r.reason})` : '';
  const pct = (r.ratio * 100).toFixed(1);
  const sub = r.sub != null ? `  sub=${(r.sub * 100).toFixed(1)}%` : '';
  const pk = r.peak != null ? `  peak=${r.peak.toFixed(3)}` : '';
  const need = r.need != null ? `  need=${(r.need * 100).toFixed(0)}%` : '';
  console.log(`${flag.padEnd(4)}  ${r.name.padEnd(22)}  above150=${pct}%${sub}${pk}${need}${extra}`);
}
console.log(failed ? `\n${failed} failed of ${results.length}` : `\nAll ${results.length} passed.`);
process.exit(failed ? 1 : 0);
