// L1 offline timeline: Act1 -> b3 quiet rise -> b4 -> b5 -> relight resolve; per-window loudness + band split
import { serve, launch } from './h.mjs';
import fs from 'fs'; import { execFileSync } from 'child_process';
const root = '/workspace/lumen-audio/v7-test/rel/game';
const out = '/workspace/lumen-audio/v7-test/l1-out'; fs.mkdirSync(out, { recursive: true });
const { server, url } = await serve(root);
const b = await launch(); const p = await b.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(url + 'audio/v7/demo.html', { waitUntil: 'load' }).catch(() => {});
const r = await p.evaluate(async ({ base }) => {
  const SR = 48000, T = 50;
  const m = await import(base + 'audio/v7/v7audio.js');
  const ctx = new OfflineAudioContext(1, SR * T, SR); const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(ctx.destination);
  m.init(ctx, bus); await m.loadSamples(base + 'audio/v7/'); await m.loadL1Samples();
  const snaps = {};
  const steps = [
    [0.1, 'act1', () => { m.hooks.setAmbienceGain(1, 0); m.hooks.setDreadMotif(0, 0); }],
    [10, 'b3', () => { m.hooks.setAmbienceGain(0, 1.5); m.hooks.setDreadMotif(0.35, 3); }],
    [20, 'b4', () => m.hooks.setDreadMotif(0.65, 2)],
    [27, 'b5', () => m.hooks.setDreadMotif(0.9, 1.5)],
    [36, 'b6', () => { m.hooks.onRelightResolve(); m.hooks.setAmbienceGain(0.35, 3); m.hooks.setDreadMotif(0.2, 3); }],
  ];
  for (const [t, name, fn] of steps) {
    ctx.suspend(t).then(() => { fn(); snaps[name + '+0'] = m.default.l1; ctx.resume(); });
  }
  for (const t of [9.9, 19.9, 26.9, 35.9, 48]) ctx.suspend(t).then(() => { snaps['at' + t] = m.default.l1; ctx.resume(); });
  const buf = await ctx.startRendering();
  const a = buf.getChannelData(0); let s = ''; const u = new Uint8Array(a.buffer);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return { pcm: btoa(s), snaps, log: m.default.l1Log };
}, { base: url });
await b.close(); server.close();
fs.writeFileSync(out + '/l1.f32', Buffer.from(r.pcm, 'base64'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', out + '/l1.f32', out + '/l1.wav']);
fs.writeFileSync(out + '/snaps.json', JSON.stringify({ snaps: r.snaps, log: r.log }, null, 1));
console.log(JSON.stringify(Object.fromEntries(Object.entries(r.snaps).map(([k, v]) => [k, v.gains && { birds: v.gains.birds, air: v.gains.air, dread: v.gains.dread, lpf: v.gains.dreadLpf, pulse: v.gains.pulse, tAir: v.gains.tAir, mlpf: v.musicInsert.lpf, mg: v.musicInsert.gain }])), null, 0));
console.log('errors', errs.slice(0, 5));
