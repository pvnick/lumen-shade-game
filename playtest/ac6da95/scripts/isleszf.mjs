// Isles z-fight test: the procedural island top boxes (BoxGeometry ~12-16 x 0.6 x 12-16, top at y=12/20) and the new art
// island instances (Island_A/B_LOD1, Isl_Grass) share the top plane to within ~0.5 mm. Mask = pixels that change when the
// boxes are hidden; then a slow orbit counts per-pixel flips inside vs. outside that mask.
import puppeteer from 'puppeteer-core'; import fs from 'fs'; import { execFileSync } from 'child_process';
const OUT = '/workspace/lumen-playtest/ac6da95/flicker/zf/'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const res = [];
for (const q of ['high', 'low']) {
  const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
  await p.goto(`https://lumen-shade-game.pvnick.workers.dev/?capture&q=${q}`, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  const info = await p.evaluate(() => { const G = __game; G.startGame(5); document.getElementById('lvlCard').classList.add('hidden'); G.frame(5, false); const bx = []; G.world.group.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height <= 0.7 && o.geometry.parameters.width >= 8) bx.push({ id: o.id, w: o.geometry.parameters.width, mat: o.material.type, color: o.material.color?.getHexString(), map: !!o.material.map, po: o.material.polygonOffset, pos: o.getWorldPosition(o.position.clone()).toArray().map(v => +v.toFixed(2)) }); });
    let cam = null; let r = G.world.group; while (r.parent) r = r.parent; r.traverse(o => { if (o.isPerspectiveCamera && !cam) cam = { near: o.near, far: o.far, fov: o.fov }; }); return { boxes: bx, cam, logDepth: null }; });
  if (q === 'high') { fs.writeFileSync(OUT + 'boxes.json', JSON.stringify(info, null, 1)); console.log('boxes', info.boxes.length, JSON.stringify(info.boxes.slice(0, 3)), 'cam', JSON.stringify(info.cam)); }
  for (const [yaw, dist, pitch, f, tag] of [[0, 9, 0.35, 0.45, 'fwd'], [3.14, 9, 0.35, 0.45, 'back'], [0, 18, 0.6, 0.45, 'fwdHigh'], [1.2, 10, 0.2, 0.3, 'side'], [0, 9, 0.35, 0.75, 'eve']]) {
    const t = `${q}_${tag}`; const dir = OUT + t + '/'; fs.mkdirSync(dir, { recursive: true });
    const set = async (hide, i) => p.evaluate((hide, yaw, dist, pitch, f, i) => { const G = __game; G.setTime(f); G.teleport(4000, 20, 2.5); G.yaw = yaw + i * 0.003; G.dist = dist; G.pitch = pitch; G.meter = 100; G.world.group.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height <= 0.7 && o.geometry.parameters.width >= 8) o.visible = !hide; }); G.frame(1, true); }, hide, yaw, dist, pitch, f, i);
    await p.evaluate((yaw, dist, pitch, f) => { const G = __game; G.setTime(f); G.teleport(4000, 20, 2.5); G.yaw = yaw; G.dist = dist; G.pitch = pitch; G.frame(45, false); }, yaw, dist, pitch, f);
    await set(true, 0); await p.screenshot({ path: dir + 'mask_hidden.png' }); await set(false, 0); await p.screenshot({ path: dir + 'mask_shown.png' });
    for (let i = 0; i < 14; i++) { await set(false, i); await p.screenshot({ path: dir + String(i).padStart(3, '0') + '.png' }); }
    const m = JSON.parse(execFileSync('python3', ['/workspace/lumen-playtest/scripts/zfmetric.py', dir]).toString()); res.push({ t, q, yaw, dist, pitch, f, ...m }); console.log(JSON.stringify(res.at(-1)));
  }
  await p.close();
}
fs.writeFileSync(OUT + 'zf.json', JSON.stringify(res, null, 1)); await b.close();
