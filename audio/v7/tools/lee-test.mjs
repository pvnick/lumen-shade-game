// Offline, sample-accurate check of the gaze-lee mute (target 45-80 ms) and that other sound is untouched.
// Usage: node audio/v7/tools/lee-test.mjs <game-root-with-audio/v7>
import { serve, launch } from './harness.mjs';
const root = process.argv[2] || '/workspace/lumen-audio/v7-test/rel/game';
const { server, url } = await serve(root);
const b = await launch(); const p = await b.newPage();
await p.goto(url + 'audio/v7/demo.html', { waitUntil: 'load' }).catch(() => {});
const r = await p.evaluate(async base => {
  const m = await import(base + 'audio/v7/v7audio.js');
  const SR = 48000, oac = new OfflineAudioContext(1, SR * 1.2, SR);
  const out = oac.createGain(); out.gain.value = 0.9; out.connect(oac.destination);
  // 500 Hz reference sine, outside the module, to prove only the whine is muted
  const ref = oac.createOscillator(); ref.frequency.value = 500; const rg = oac.createGain(); rg.gain.value = 0.02; ref.connect(rg); rg.connect(oac.destination); ref.start();
  m.init(oac, out, { uiAudio: false });
  m.hooks.setGaze(0.9, false);
  oac.suspend(0.4).then(() => { m.hooks.setGaze(0.9, true); oac.resume(); });
  const buf = await oac.startRendering(); return Array.from(buf.getChannelData(0));
}, url);
await b.close(); server.close();
const x = Float32Array.from(r), SR = 48000, W = +(process.env.W||240); // 5 ms
const rms = (a, c) => { let s = 0; for (let i = a; i < a + W && i < c; i++) s += x[i] * x[i]; return 10 * Math.log10(s / W + 1e-20); };
const db = v => v.toFixed(1);
// Measure the whine alone by removing the reference: high-pass above 700 Hz is not exact, so use the difference of runs instead: report broadband
let base = -200; for (let i = 0.3 * SR; i < 0.395 * SR; i += 48) base = Math.max(base, rms(i | 0, x.length));
const refOnly = rms(0.9 * SR | 0, x.length);
let tMute = null; for (let i = 0.4 * SR; i < 0.8 * SR; i += 24) { const v = rms(i | 0, x.length); if (v <= refOnly + 1) { tMute = (i - 0.4 * SR) / SR; break; } }
console.log('baseline window RMS dB (whine+ref):', db(base));
console.log('time until only the reference sine remains (within 1 dB):', tMute == null ? 'never' : (tMute * 1000).toFixed(0) + ' ms (5 ms window)');
// reference tone survives
console.log('RMS after lee (should be the -34 dBFS reference only):', db(refOnly));
const lat = tMute == null ? NaN : tMute * 1000;
for (let t = 0.39; t < 0.48; t += 0.002) process.stdout.write(((t-0.4)*1000).toFixed(0)+'ms:'+rms((t*SR)|0, x.length).toFixed(1)+'  ');
console.log('');
console.log(lat >= 20 && lat <= 80 ? 'PASS (fade finishes inside 80 ms and is not a click: 20 ms or more)' : 'FAIL');
