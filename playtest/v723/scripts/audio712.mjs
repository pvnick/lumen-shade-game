// L1 audio capture for v7.0.2: hook every buffer start, tap destination, record mix, script L1 beats in realtime.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v712/audio';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const p = await b.newPage();
await p.setViewport({ width: +(process.env.VW||480), height: +(process.env.VH||270) });
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message.slice(0, 200)));
p.on('console', m => { if (/error|warn/i.test(m.type()) || /AudioContext|autoplay|audio/i.test(m.text())) errs.push(m.type() + ': ' + m.text().slice(0, 200)); });

await p.evaluateOnNewDocument(() => {
  const L = window.__alog = { starts: [], meter: [], marks: [], htmlPlay: [], acCreates: [], fetches: [], synth: {}, api: null };
  const abUrl = new WeakMap(), bufUrl = WeakMap ? new WeakMap() : null;
  try {
    const oFetch = window.fetch;
    window.fetch = function (u, ...a) {
      const url = (typeof u === 'string' ? u : u && u.url) || '';
      if (/\.(mp3|ogg|wav|m4a|aac|opus)(\?|$)/i.test(url) || /audio/i.test(url)) L.fetches.push({ t: performance.now() | 0, url });
      return oFetch.apply(this, [u, ...a]);
    };
  } catch (e) {}
  const oAB = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () {
    const u = this.url;
    return oAB.call(this).then(ab => { try { abUrl.set(ab, u); } catch (e) {} return ab; });
  };
  const hookCtx = (Orig, name) => {
    if (!Orig) return;
    const wrapped = function (...a) {
      const c = new Orig(...a);
      L.acCreates.push({ t: performance.now() | 0, state: c.state, name });
      return c;
    };
    wrapped.prototype = Orig.prototype;
    window[name] = wrapped;
  };
  hookCtx(window.AudioContext, 'AudioContext');
  hookCtx(window.webkitAudioContext, 'webkitAudioContext');

  const nameOf = buf => {
    const u = buf && bufUrl.get(buf) || '';
    return u ? u.replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '') : (buf ? `buf:${buf.duration?.toFixed?.(2)}s/${buf.sampleRate}` : 'buffer?');
  };
  const ctxInfo = () => {
    const G = window.__game;
    if (!G) return {};
    try {
      return { st: G.state, lvl: G.level, status: G.status, meter: G.meter != null ? +G.meter.toFixed(1) : null, f: G.f != null ? +G.f.toFixed(3) : null, z: G.P ? +G.P.pos.z.toFixed(1) : null };
    } catch (e) { return {}; }
  };
  const oDec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (ab, s, e) {
    const u = abUrl.get(ab) || '?';
    const p = oDec.call(this, ab, buf => { try { bufUrl.set(buf, u); } catch (err) {} s && s(buf); }, e);
    if (p && p.then) p.then(buf => { try { bufUrl.set(buf, u); } catch (err) {} }).catch(() => {});
    return p;
  };
  const oBS = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) {
    try {
      L.starts.push({ t: +this.context.currentTime.toFixed(3), wall: performance.now() | 0, name: nameOf(this.buffer), loop: !!this.loop, rate: +this.playbackRate.value.toFixed(2), dur: this.buffer ? +this.buffer.duration.toFixed(2) : null, ...ctxInfo() });
    } catch (e) { L.starts.push({ t: -1, name: 'err:' + e.message }); }
    return oBS.apply(this, a);
  };
  const oOS = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) {
    const k = Math.floor(this.context.currentTime * 10) / 10;
    L.synth[k] = (L.synth[k] || 0) + 1;
    return oOS.apply(this, a);
  };
  try {
    const oPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...a) {
      L.htmlPlay.push({ t: performance.now() | 0, src: this.currentSrc || this.src, loop: this.loop });
      return oPlay.apply(this, a);
    };
  } catch (e) {}
  const oCon = AudioNode.prototype.connect;
  const taps = [];
  let nTap = 0;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && !this.__tapped) {
      this.__tapped = true;
      const ctx = this.context;
      if (!ctx.__tap) {
        const mix = ctx.createGain();
        const msd = ctx.createMediaStreamDestination();
        oCon.call(mix, msd);
        ctx.__tap = { mix, msd };
        let rec;
        try { rec = new MediaRecorder(msd.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 }); }
        catch (e) { rec = new MediaRecorder(msd.stream); }
        L.chunks = [];
        rec.ondataavailable = e => { if (e.data && e.data.size) L.chunks.push(e.data); };
        rec.start(1000);
        L.rec = rec;
        L.recT0 = ctx.currentTime;
        setInterval(() => {
          const t = +ctx.currentTime.toFixed(3);
          const row = { t, ...ctxInfo() };
          for (const tp of taps) {
            tp.an.getFloatTimeDomainData(tp.buf);
            let s = 0, pk = 0;
            for (const v of tp.buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); }
            row[tp.label] = +(10 * Math.log10(s / tp.buf.length + 1e-12)).toFixed(1);
            row[tp.label + 'Pk'] = +pk.toFixed(3);
          }
          L.meter.push(row);
        }, 50);
      }
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      oCon.call(this, an);
      oCon.call(this, ctx.__tap.mix);
      const label = 'node' + (nTap++);
      taps.push({ an, buf: new Float32Array(2048), label, node: this });
    }
    return oCon.call(this, dest, ...rest);
  };
});

const ev = (fn, ...a) => p.evaluate(fn, ...a);
await p.goto(BASE, { waitUntil: 'load', timeout: 180000 });
await p.waitForFunction('window.__game', { timeout: 180000 });
await wait(1500);

const mark = m => p.evaluate(m => {
  const L = window.__alog;
  let t = -1;
  try { t = document.querySelector('canvas') && (window.__game?.v7 || window.__game); } catch (e) {}
  let ct = -1;
  try {
    // best-effort currentTime from any hooked rec
    ct = window.__alog.recT0 != null && window.__alog.meter?.at?.(-1)?.t != null ? window.__alog.meter.at(-1).t : -1;
  } catch (e) {}
  let v7a = null; try { v7a = window.__v7audio && JSON.parse(JSON.stringify(window.__v7audio.l1)); } catch (e) {} let sl = (window.__game && __game.sfxLog) ? __game.sfxLog.length : 0; L.marks.push({ t: ct, wall: performance.now() | 0, m, st: window.__game?.state, z: window.__game?.P ? +__game.P.pos.z.toFixed(1) : null, v7a, sfxN: sl, gt: window.__game ? +__game.clockT.toFixed(2) : null });
}, m);


await mark('title idle (no Play yet)');
const acBefore = await ev(() => ({ ac: window.__alog.acCreates.length, starts: window.__alog.starts.length }));
console.log('before Play', acBefore);

await p.click('#playBtn');
if (process.env.STEPDRV) await ev(() => { let last = performance.now(); window.__drv = setInterval(() => { const now = performance.now(); let acc = Math.min((now - last) / 1000, 0.25); last = now; while (acc > 1e-6) { const d = Math.min(acc, 1 / 60); __game.step(d, 1); acc -= d; } }, 8); });
await wait(800);
await mark('play clicked');
await ev(() => { try { __game.hideCard(); } catch (e) {} });
await wait(400);
// discover audio API
const api = await ev(() => {
  const G = __game;
  const keys = [];
  for (const k of Object.keys(G)) if (/audio|sfx|music|sound|v7/i.test(k)) keys.push(k);
  const inspect = (o, d = 0) => {
    if (!o || d > 2) return null;
    if (typeof o !== 'object') return typeof o;
    const out = {};
    for (const k of Object.keys(o).slice(0, 40)) {
      const v = o[k];
      const t = typeof v;
      if (t === 'function') out[k] = 'fn';
      else if (t === 'object' && v) out[k] = Array.isArray(v) ? `arr${v.length}` : (d < 1 ? inspect(v, d + 1) : 'obj');
      else out[k] = v;
    }
    return out;
  };
  const cand = {};
  for (const k of ['audio', 'sfx', 'music', 'v7audio', 'v7']) {
    if (G[k]) cand[k] = inspect(G[k]);
  }
  if (G.v7) {
    for (const k of Object.keys(G.v7)) if (/audio|sfx|music|sound/i.test(k)) cand['v7.' + k] = inspect(G.v7[k]);
  }
  return { keys, cand, info: (() => { try { return G.info(); } catch (e) { return null; } })() };
});
console.log('API', JSON.stringify(api).slice(0, 1500));
await ev(a => { window.__alog.api = a; }, api);

// v7.1.1 beats: Dawn Shrine rest, footsteps, brook/log jumps, latch (+open), ink, bell (+open), burn/death/rekindle, win
const TP = (x, z) => ev(([x, z]) => { const G = __game; G.teleport(21000 + x, G.groundAt(21000 + x, z) + 0.05, z); G.P.vel.set(0, 0, 0); }, [x, z]);
const snap = label => ev(l => { const G = __game, a = window.__v7audio; (window.__alog.snaps = window.__alog.snaps || []).push({ label: l, gt: +G.clockT.toFixed(2), role: (G.v7 && G.v7.info && G.v7.info.room) || null, l1: a ? JSON.parse(JSON.stringify(a.l1)) : null, sfx: (G.sfxLog || []).slice(-6), lv: G.music && G.music.levels ? JSON.parse(JSON.stringify(G.music.levels)) : null, ambG: G.music && G.music.ambience ? G.music.ambience.targetGain : null, amb: G.music && G.music.ambience ? { duck: G.music.ambience.duck, duckedGain: G.music.ambience.duckedGain, gains: G.music.ambience.gains } : null, lm: window.LUMEN_MUSIC && window.LUMEN_MUSIC.levels ? { ambienceDuck: window.LUMEN_MUSIC.levels.ambienceDuck, ambienceDuckLive: window.LUMEN_MUSIC.levels.ambienceDuckLive } : null }); }, label);
const phase = () => ev(() => { const L = window.__alog; const m = L.starts.find(x => /music\/first-light/.test(x.name)); const t = L.meter.at(-1)?.t; return m && t != null ? +(t - m.t).toFixed(2) : null; });
const waitPhase = async ph => { for (let i = 0; i < 4000; i++) { const x = await phase(); if (x != null && x >= ph) return x; await wait(40); } return null; };
await ev(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 1500) { window.__alog.fps = n / 1.5; r(); } else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
await mark('start linger at Dawn Shrine (beds only)'); await snap('linger-begin'); await waitPhase(2.2); await snap('linger-mid'); await waitPhase(5.0); await snap('linger-end'); await waitPhase(8.0);
await mark('hold E rest at Dawn Shrine'); await ev(() => { const G = __game; G.press('rest'); G.keys.KeyE = true; G.input.restHeld = true; }); await wait(1500); await snap('rest-1.5s'); await wait(3500); await snap('rest-5s');
await ev(() => { const G = __game; G.keys.KeyE = false; G.input.restHeld = false; }); await mark('end rest'); await wait(300); await snap('after-rest'); await waitPhase(14.0);
await mark('walk (footsteps)'); await ev(() => { const G = __game; G.hideCard(); G.setTime(0.12); G.teleport(21000 + 0, G.groundAt(21000, 12) + 0.05, 12); G.keys.KeyW = true; });
for (let k = 0; k < 6; k++) { await ev(k => { __game.yaw = (k % 2 ? 1.5 : 0.5) * Math.PI; }, k); await wait(1200); if (k === 3) await snap('walking'); } await ev(() => { __game.keys.KeyW = false; });
await mark('wade splash (push at brook wall)'); await TP(0, 34.4); await ev(() => { const G = __game; G.sfxLog.length = 0; G.yaw = Math.PI; G.keys.KeyW = true; }); await wait(2200); await ev(() => { window.__alog.wadeSfx = __game.sfxLog.slice(); __game.keys.KeyW = false; }); await wait(500);
await mark('walk (footsteps)'); await ev(() => { const G = __game; G.hideCard(); G.setTime(0.12); G.yaw = Math.PI; G.keys.KeyW = true; }); await wait(5000); await snap('walking'); await ev(() => { __game.keys.KeyW = false; });
await mark('brook jump'); await TP(0, 33.8); await ev(() => { const G = __game; G.yaw = Math.PI; G.keys.KeyW = true; G.jump(); }); await wait(3500); await ev(() => { __game.keys.KeyW = false; });
await mark('log jump'); await TP(0, 44.9); await ev(() => { const G = __game; G.yaw = Math.PI; G.keys.KeyW = true; G.jump(); }); await wait(3000); await ev(() => { __game.keys.KeyW = false; });
await mark('latch'); await TP(2.4, 58.3); await wait(500); await ev(() => { window.__alog.latchGT = __game.clockT; __game.press('interact'); }); await ev(() => new Promise(r => { const n0 = window.__alog.sfxN0 = (__game.sfxLog.filter(x => x === 'open').length); const t0 = performance.now(); const iv = setInterval(() => { if (__game.sfxLog.filter(x => x === 'open').length > n0 || performance.now() - t0 > 30000) { clearInterval(iv); r(); } }, 50); })); await wait(3500);
await mark('walk through pasture gate'); await TP(0, 60); await ev(() => { const G = __game; G.yaw = Math.PI; G.keys.KeyW = true; }); await wait(3000); await ev(() => { __game.keys.KeyW = false; });
await mark('rest at Stile Lamp'); await TP(0, 80.6); await ev(() => { const G = __game; G.press('rest'); G.keys.KeyE = true; G.input.restHeld = true; }); await wait(3000); await snap('stile-rest'); await ev(() => { const G = __game; G.keys.KeyE = false; G.input.restHeld = false; }); await mark('end rest');
await mark('ink (umbral) drink'); await ev(() => __game.setTime(0.24)); await TP(-2.5, 144); await wait(900); await TP(0, 152); await mark('out of ink'); await ev(() => { __game.setTime(0.30); }); await wait(1500);
await mark('bell'); await ev(() => { const G = __game; G.setTime(0.40); G.world.sw[0] = 1; }); await TP(-7.5, 192.4); await wait(500); await ev(() => { window.__alog.bellGT = __game.clockT; __game.press('interact'); }); await ev(() => new Promise(r => { const n0 = window.__alog.sfxN0 = (__game.sfxLog.filter(x => x === 'open').length); const t0 = performance.now(); const iv = setInterval(() => { if (__game.sfxLog.filter(x => x === 'open').length > n0 || performance.now() - t0 > 30000) { clearInterval(iv); r(); } }, 50); })); await wait(3500);
await mark('evil sun burn (west lane)'); await ev(() => { const G = __game; G.setTime(0.53); G.world.sw[0] = 1; G.world.sw[1] = 1; }); await TP(-9, 226);
{ const t0 = Date.now(); while (Date.now() - t0 < 25000) { if (await ev(() => __game.state) === 'dead') break; await wait(100); } }
await mark('dead');
{ const t0 = Date.now(); while (Date.now() - t0 < 20000) { const shown = await ev(() => { const d = document.getElementById('dead'); return d && !d.classList.contains('hidden') && getComputedStyle(d).display !== 'none'; }); if (shown) break; await wait(80); } }
await mark('dead panel shown'); await wait(800); await ev(() => document.getElementById('respawnBtn')?.click());
{ const t0 = Date.now(); while (Date.now() - t0 < 4000) { if (await ev(() => __game.state) === 'play') break; await wait(50); } }
await mark('rekindled'); await wait(2000);
await mark('finale: walk to First Bloom'); await ev(() => { const G = __game; G.setTime(0.53); G.world.sw[0] = 1; G.world.sw[1] = 1; }); await TP(0, 249); await ev(() => { const G = __game; G.yaw = Math.PI; G.keys.KeyW = true; });
{ const t0 = Date.now(); while (Date.now() - t0 < 10000) { if (await ev(() => __game.state) !== 'play') break; await wait(100); } }
await ev(() => { __game.keys.KeyW = false; }); await mark('won'); await wait(5000);
await mark('mute'); await p.keyboard.press('KeyM'); await wait(2000); await mark('unmute'); await p.keyboard.press('KeyM'); await wait(2000);
await mark('end'); await wait(500);

const data = await ev(async () => {
  const L = window.__alog;
  try { if (L.rec && L.rec.state !== 'inactive') L.rec.stop(); } catch (e) {}
  await new Promise(r => setTimeout(r, 1500));
  let b64 = null, recSize = 0;
  try {
    const blob = new Blob(L.chunks || [], { type: 'audio/webm' });
    recSize = blob.size;
    const ab = await blob.arrayBuffer();
    const u = new Uint8Array(ab);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    b64 = btoa(s);
  } catch (e) { b64 = null; }
  // list audio-ish keys again
  return {
    b64, recSize, recT0: L.recT0, starts: L.starts, meter: L.meter, marks: L.marks,
    htmlPlay: L.htmlPlay, acCreates: L.acCreates, fetches: L.fetches, synth: L.synth, api: L.api, snaps: L.snaps, fps: L.fps, latchGT: L.latchGT, bellGT: L.bellGT,
  };
});

if (data.b64) {
  fs.writeFileSync(path.join(OUT, 'mix.webm'), Buffer.from(data.b64, 'base64'));
}
delete data.b64;
data.errs = errs;
fs.writeFileSync(path.join(OUT, 'audio_log.json'), JSON.stringify(data, null, 1));
const byName = {};
for (const s of data.starts || []) byName[s.name] = (byName[s.name] || 0) + 1;
console.log('starts', data.starts?.length, 'unique', Object.keys(byName).length, JSON.stringify(byName));
console.log('fetches', data.fetches?.length, (data.fetches || []).map(f => f.url).slice(0, 20));
console.log('acCreates', data.acCreates, 'htmlPlay', data.htmlPlay?.length, 'recSize', data.recSize, 'meter', data.meter?.length);
console.log('marks', (data.marks || []).map(m => m.m));
console.log('ERRS', JSON.stringify(errs.slice(0, 20)));
await b.close();
