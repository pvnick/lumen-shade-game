// Drifting Isles ground flicker: deterministic ?capture frames, per-pixel temporal "flip" detection (a pixel that jumps
// >T one way and then back the next frame = flicker, not motion). Variants: URL quality, in-game toggle, time of day,
// camera distance/pitch, standing vs orbit vs walking. Frames saved for clips.
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import { execFileSync } from 'child_process';
const OUT = '/workspace/lumen-playtest/ac6da95/flicker/'; const JS = 'flicker' + (process.env.HIDE ? '_nograss' : '') + (process.env.NOSHADOW ? '_noshadow' : '') + (process.env.HIDEFOL ? '_nofol' : '') + '.json'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const N = +(process.env.N || 24); const res = [];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const variants = []; const HF = !!process.env.HIDEFOL;
for (const url of ['high', 'low']) for (const f of [0.25, 0.45, 0.7]) for (const mode of ['still', 'orbit', 'walk']) variants.push({ url, toggle: null, f, mode, dist: null, pitch: null });
for (const toggle of ['low', 'high']) variants.push({ url: 'high', toggle, f: 0.45, mode: 'orbit' });
for (const [dist, pitch] of [[4, 0.15], [14, 0.6], [20, 1.1]]) variants.push({ url: 'high', toggle: null, f: 0.45, mode: 'orbit', dist, pitch });
variants.push({ url: 'high', f: 0.92, mode: 'orbit' }); // night
let page = null, curUrl = null;
for (const v of variants) {
  v.hidefol = HF; v.hide = process.env.HIDE || null; v.noshadow = !!process.env.NOSHADOW; const tag = `${v.hide ? 'nograss-' : ''}${v.noshadow ? 'noshadow-' : ''}${HF ? 'nofol-' : ''}${v.url}${v.toggle ? '-tog' + v.toggle : ''}_f${v.f}_${v.mode}${v.dist ? '_d' + v.dist + 'p' + v.pitch : ''}`; if (only && !only.some(o => tag.includes(o))) continue;
  if (curUrl !== v.url) { if (page) await page.close(); page = await b.newPage(); await page.setViewport({ width: 960, height: 540 }); await page.goto(`https://lumen-shade-game.pvnick.workers.dev/?capture&q=${v.url}`, { timeout: 180000 }); await page.waitForFunction('window.__game && __game.frame', { timeout: 180000 }); curUrl = v.url; }
  await page.evaluate(v => { const G = __game; G.startGame(5); document.getElementById('lvlCard').classList.add('hidden'); if (v.toggle) G.setQuality(v.toggle); G.setTime(v.f); G.yaw = 0.6; if (v.dist) G.dist = v.dist; if (v.pitch != null) G.pitch = v.pitch; G.frame(20, false); if (v.hide) { const re = new RegExp(v.hide, 'i'); G.world.group.traverse(o => { if (o.isMesh && re.test(o.name + ' ' + (o.parent?.name || ''))) o.visible = false; }); } if (v.noshadow) { let r = G.world.group; while (r.parent) r = r.parent; r.traverse(o => { if (o.isLight && o.castShadow) o.castShadow = false; if (o.isMesh) o.receiveShadow = false; }); r.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } }); } if (v.hidefol) G.world.group.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; if (ms.some(m => m.alphaTest > 0)) o.visible = false; } }); }, v);
  const dir = OUT + tag + '/'; fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < N; i++) {
    await page.evaluate((v, i) => { const G = __game; G.meter = 100; if (v.mode === 'orbit') G.yaw = 0.6 + i * 0.004; if (v.mode === 'walk') { G.keys.KeyW = true; } G.frame(1, true); G.keys.KeyW = false; }, v, i);
    await page.screenshot({ path: `${dir}${String(i).padStart(3, '0')}.png` });
  }
  const info = await page.evaluate(() => ({ q: document.getElementById('qual').textContent, cam: __game.cam, f: __game.f, P: [__game.P.pos.x, __game.P.pos.y, __game.P.pos.z] }));
  const m = JSON.parse(execFileSync('python3', ['/workspace/lumen-playtest/scripts/flickmetric.py', dir]).toString());
  res.push({ tag, ...v, ...m, q: info.q, cam: { yaw: info.cam.yaw, pitch: info.cam.pitch, dist: info.cam.dist } }); console.log(JSON.stringify(res.at(-1)));
  fs.writeFileSync(OUT + JS, JSON.stringify(res, null, 1));
}
await b.close();
