import { serve, launch, sleep } from './harness.mjs';
const { server, url } = await serve(process.argv[2] || '/workspace/lumen-audio/v7-test/rel/game');
const b = await launch(); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(url + '?q=low', { waitUntil: 'load' }); await p.waitForFunction(() => !!window.__game, { timeout: 90000 });
await p.click('#playBtn'); await p.waitForFunction(() => __game.music.ctx && __game.music.ctx.state === 'running'); await sleep(3000);
for (const sf of ['grass','stone','wood','crystal','cloud']) await p.evaluate(sf => __game.sfx.footstep(sf), sf); await sleep(3000);
const r = await p.evaluate(async () => {
  const rec = []; const orig = AudioContext.prototype.createBufferSource;
  AudioContext.prototype.createBufferSource = function () { const s = orig.call(this); const st = s.start.bind(s); s.start = (...a) => { rec.push(+s.playbackRate.value.toFixed(4)); return st(...a); }; return s; };
  const out = {};
  const log0 = __game.sfxLog.length;
  for (const surf of ['grass', 'meadow', 'flowers', 'dirt', 'path', 'sand', 'moss', 'cobble', 'bridge', 'puddle', 'Shallow Water', 'shallow_water', 'unknown_xyz', undefined, 42, 'stone', 'wood', 'crystal', 'cloud']) { rec.length = 0; const n0 = __game.sfxLog.length; __game.sfx.footstep(surf); out[String(surf)] = { log: __game.sfxLog.slice(n0), rate: rec.slice() }; }
  rec.length = 0; for (let i = 0; i < 40; i++) __game.sfx.footstep('meadow');
  const m = rec.slice(); let rep = 0; for (let i = 1; i < m.length; i++) if (Math.abs(m[i] / m[i - 1] - 1) < 0.03) rep++;
  out._meadow40 = { n: m.length, minRate: Math.min(...m), maxRate: Math.max(...m), tooClose: rep };
  return out;
});
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(14), JSON.stringify(v));
console.log('errors', errs); await b.close(); server.close();
