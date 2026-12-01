// Phone audio unlock: real-time mode, iPhone portrait touch emulation, no autoplay flag. Hook AudioContext + BufferSource.start,
// tap Play with a real CDP touch, then check the context state and which buffers started (music / ambience / sfx).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await p.evaluateOnNewDocument(() => { window.__ac = []; window.__starts = []; const AC = window.AudioContext; window.AudioContext = function (...a) { const c = new AC(...a); window.__ac.push(c); return c; }; window.AudioContext.prototype = AC.prototype;
  const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__starts.push({ t: performance.now() | 0, dur: this.buffer ? +this.buffer.duration.toFixed(1) : null, loop: this.loop }); return st.apply(this, a); };
  const fe = window.fetch; window.fetch = function (u, ...r) { (window.__fetch = window.__fetch || []).push(String(u)); return fe.call(this, u, ...r); }; });
const cdp = await p.createCDPSession();
await p.goto('https://lumen-shade-game.pvnick.workers.dev/', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game'); await new Promise(r => setTimeout(r, 1500));
const before = await p.evaluate(() => ({ ctxs: __ac.map(c => c.state), starts: __starts.length }));
const r = await p.evaluate(() => { const e = document.getElementById('playBtn').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1], id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await new Promise(r => setTimeout(r, 6000));
const after = await p.evaluate(() => ({ state: __game.state, ctxs: __ac.map(c => c.state), starts: __starts.slice(0, 12), nStarts: __starts.length, audioFetches: (window.__fetch || []).filter(u => /audio|mp3/.test(u)).slice(0, 12), musicVol: __game.music.volume, muted: __game.music.muted }));
const out = { before, after }; fs.writeFileSync('/workspace/lumen-playtest/v6.3/logs/mobaudio.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out)); await b.close();
