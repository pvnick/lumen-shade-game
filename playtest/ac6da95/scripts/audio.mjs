// Audio instrumentation in real-time headless Chrome: hooks WebAudio to log every buffer/oscillator start (with the cue's
// file, game state, world, surface under Foto and position), meters every node wired to the destination (music master vs.
// sfx bus) every 50 ms, polls the game's music gains, and records the mixed output with MediaRecorder.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const LIVE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const OUT = process.env.OUT || '/workspace/lumen-playtest/ac6da95/audio/'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (/warn|error/.test(m.type())) errs.push(m.type() + ': ' + m.text()); });
await p.evaluateOnNewDocument(() => {
  const L = window.__alog = { starts: [], meter: [], gains: [], marks: [], synth: {} };
  const abUrl = new WeakMap(), bufUrl = new WeakMap();
  const oAB = Response.prototype.arrayBuffer; Response.prototype.arrayBuffer = function () { const u = this.url; return oAB.call(this).then(ab => { abUrl.set(ab, u); return ab; }); };
  const oDec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (ab, s, e) { const u = abUrl.get(ab) || '?'; const p = oDec.call(this, ab, buf => { bufUrl.set(buf, u); s && s(buf); }, e); if (p && p.then) p.then(buf => bufUrl.set(buf, u)).catch(() => {}); return p; };
  const name = buf => { const u = buf ? (bufUrl.get(buf) || '') : ''; return u ? u.replace(/^.*\/audio\//, '') : (buf && buf.length === buf.sampleRate ? 'noise-buffer' : 'buffer?'); };
  const ctxInfo = () => { const G = window.__game; if (!G) return {}; let surf = null; try { surf = G.surface; } catch (e) {} return { st: G.state, lvl: G.level, surf, status: G.status, y: +G.P.pos.y.toFixed(2), x: +G.P.pos.x.toFixed(1), z: +G.P.pos.z.toFixed(1), ground: G.P.ground }; };
  const oBS = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { L.starts.push({ t: +this.context.currentTime.toFixed(3), name: name(this.buffer), loop: this.loop, rate: +this.playbackRate.value.toFixed(2), ...ctxInfo() }); return oBS.apply(this, a); };
  const oOS = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) { const k = Math.floor(this.context.currentTime * 10) / 10; L.synth[k] = (L.synth[k] || 0) + 1; return oOS.apply(this, a); };
  const oCon = AudioNode.prototype.connect; const taps = []; let nTap = 0;
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (dest instanceof AudioDestinationNode && !this.__tapped) { this.__tapped = true; const ctx = this.context;
      if (!ctx.__tap) { const mix = ctx.createGain(); const msd = ctx.createMediaStreamDestination(); oCon.call(mix, msd); ctx.__tap = { mix, msd };
        const rec = new MediaRecorder(msd.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 }); L.chunks = []; rec.ondataavailable = e => { if (e.data.size) L.chunks.push(e.data); }; rec.start(1000); L.rec = rec; L.recT0 = ctx.currentTime;
        setInterval(() => { const t = +ctx.currentTime.toFixed(3); const row = { t }; for (const tp of taps) { tp.an.getFloatTimeDomainData(tp.buf); let s = 0, pk = 0; for (const v of tp.buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); } row[tp.label] = +(10 * Math.log10(s / tp.buf.length + 1e-12)).toFixed(1); row[tp.label + 'Pk'] = +pk.toFixed(3); } L.meter.push(row);
          const G = window.__game; if (G && G.music && G.music.ctx) { const m = G.music; L.gains.push({ t, lv: m.levels, day: m.dayTrack.gains, dsrc: m.dayTrack.source, amb: m.ambience.gains, ambW: m.ambience.world, muted: m.muted, st: G.state, lvl: G.level, fps: G.fps, pos: [+G.P.pos.x.toFixed(1), +G.P.pos.y.toFixed(2), +G.P.pos.z.toFixed(1)], surf: (() => { try { return G.surface; } catch (e) { return null; } })() }); } }, 50); }
      const an = ctx.createAnalyser(); an.fftSize = 2048; oCon.call(this, an); oCon.call(this, ctx.__tap.mix);
      const label = (window.__game && window.__game.music && window.__game.music.out === this) ? 'music' : ('node' + (nTap++)); taps.push({ an, buf: new Float32Array(2048), label, node: this });
      setTimeout(() => { for (const tp of taps) if (window.__game && window.__game.music.out === tp.node) tp.label = 'music'; else if (tp.label.startsWith('node')) tp.label = 'sfx'; }, 3000); }
    return oCon.call(this, dest, ...rest);
  };
});
const tLoad0 = Date.now(); await p.goto(LIVE + '?q=low', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game', { timeout: 120000 }); await p.waitForSelector('#playBtn', { visible: true, timeout: 120000 }); const loadMs = Date.now() - tLoad0; console.log('load to Play visible ms', loadMs);
const mark = m => p.evaluate(m => { const c = window.__game.music.ctx; window.__alog.marks.push({ t: c ? +c.currentTime.toFixed(3) : -1, m }); }, m);
const wait = ms => new Promise(r => setTimeout(r, ms));
const ev = (f, ...a) => p.evaluate(f, ...a);
const key = async (k, hold = 80) => { await p.keyboard.down(k); await wait(hold); await p.keyboard.up(k); };
const walk = async (ms, yaw, sprint, dist = 10) => { const p0 = await ev((y, s) => { const G = __game; document.getElementById('lvlCard').classList.add('hidden'); if (y !== null) G.yaw = y; G.keys.KeyW = true; G.keys.ShiftLeft = !!s; return [G.P.pos.x, G.P.pos.z]; }, yaw ?? null, !!sprint); const t0 = Date.now(); while (Date.now() - t0 < Math.max(ms, 20000)) { await wait(250); const d = await ev(q => Math.hypot(__game.P.pos.x - q[0], __game.P.pos.z - q[1]), p0); if (d >= dist && Date.now() - t0 >= ms) break; } await ev(() => { __game.keys.KeyW = false; __game.keys.ShiftLeft = false; }); };
const hideCard = () => ev(() => document.getElementById('lvlCard').classList.add('hidden'));
await wait(1500);
await p.click('#playBtn'); await wait(500); await mark('play -> tutorial');
await wait(9000); await mark('tutorial walk'); await walk(6000, null); await mark('tutorial jumps'); for (let i = 0; i < 3; i++) { await key('Space'); await wait(250); await key('Space'); await wait(1100); }
await mark('-> vale'); await ev(() => __game.startGame(0)); await wait(10000); await mark('vale walk'); await walk(5000, Math.PI);
await mark('vale lamp rest'); await ev(() => { const G = __game, L = G.W0lamps[1]; G.teleport(L.pos.x + 1.5, 0, L.pos.z + 1.5); G.setTime(0.7); }); await wait(500); await key('KeyE'); await wait(6000); await key('KeyW', 300);
await mark('-> canopy'); await ev(() => __game.startGame(2)); await wait(8000); await hideCard();
await mark('canopy walk bridge'); await walk(4000, null);
await mark('canopy lever'); await ev(() => { const G = __game, it = G.world.inter[0]; G.teleport(it.pos.x, it.pos.y, it.pos.z); }); await wait(400); await key('KeyF'); await wait(1500);
await mark('canopy fall to floor'); await ev(() => { const G = __game, st = G.world.def.start; G.teleport(st[0] + 10, 0, st[2] + 10); }); await wait(12000);
await mark('-> prism'); await ev(() => { __game.startGame(3); __game.setTime(0.45); }); await wait(6000); await hideCard();
await mark('prism crystal turns'); await ev(() => { const G = __game, w = G.world, it = w.inter[0]; G.teleport(it.pos.x + 1.2, 0, it.pos.z); }); await wait(300);
for (let i = 0; i < 4; i++) { const sw = await ev(() => __game.world.sw[0]); if (sw === 0) break; await key('KeyF'); await wait(700); }
await ev(() => { const G = __game, it = G.world.inter[1]; G.teleport(it.pos.x + 1.2, 0, it.pos.z); }); await wait(300);
for (let i = 0; i < 4; i++) { const sw = await ev(() => __game.world.sw[1]); if (sw === 1) break; await key('KeyF'); await wait(700); }
await wait(2000); await mark('prism walk crystal'); await walk(3000, Math.PI / 2);
await mark('-> temple idle at entrance'); await ev(() => __game.startGame(4)); { const t0 = Date.now(); while (Date.now() - t0 < 60000 && (await ev(() => __game.state)) !== 'dead') await wait(250); } await mark('temple dead'); await wait(5000);
await mark('-> isles idle'); await ev(() => __game.startGame(5)); await wait(10000); await hideCard();
await mark('isles walk'); await walk(2500, 0); await wait(3000);
await mark('isles goal'); await ev(() => { const G = __game, g = G.world.goal; G.teleport(g.x, g.y, g.z); }); await wait(5000);
await mark('rapid switch'); await ev(() => __game.startGame(1)); await wait(300); await ev(() => __game.startGame(3)); await wait(300); await ev(() => __game.startGame(5)); await wait(300); await ev(() => __game.startGame(2)); await wait(7000);
await mark('mute'); await key('KeyM'); await wait(4000); await mark('unmute'); await key('KeyM'); await wait(4000);
await mark('-> vale (end)'); await ev(() => __game.startGame(0)); await wait(6000);
await mark('end');
const data = await ev(async () => { const L = window.__alog; L.rec.stop(); await new Promise(r => setTimeout(r, 1500)); const blob = new Blob(L.chunks, { type: 'audio/webm' }); const ab = await blob.arrayBuffer(); let s = ''; const u = new Uint8Array(ab); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return { b64: btoa(s), recT0: L.recT0, starts: L.starts, meter: L.meter, gains: L.gains, marks: L.marks, synth: L.synth, sfxLog: __game.sfxLog.slice(), loaded: __game.sfx.loaded, failed: __game.sfx.failed, ctxState: __game.music.ctxState, sr: __game.music.ctx.sampleRate }; });
fs.writeFileSync(OUT + 'mix.webm', Buffer.from(data.b64, 'base64')); delete data.b64;
fs.writeFileSync(OUT + 'audio_log.json', JSON.stringify(data));
console.log('starts', data.starts.length, 'meter rows', data.meter.length, 'ctx', data.ctxState, 'sr', data.sr, 'loaded', data.loaded.length, 'failed', JSON.stringify(data.failed)); console.log('ERRS', JSON.stringify(errs.slice(0, 10))); await b.close();
