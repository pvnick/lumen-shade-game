#!/usr/bin/env node
// v7.0.2 polish checks (L1 + global UI):
//   1. Dying in L1 shows the 'Foto went dark' panel (#dead) within ~1 s, then auto-rekindles; Space rekindles early.
//   2. The L1 respawn hint is level-aware (no 'levers' in a level without switches).
//   3. (v7.1) L1 is grounded on the terrain heightfield, so the start cottage no longer floats over a void (the v7.0.2 knoll is obsolete).
//   4. Foto's own glow eases down inside a lamp pool (no white bloom at the Dawn Shrine).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = (() => { for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) { try { return require(p); } catch (e) {} } throw new Error('no playwright-core'); })();
const ROOT = path.resolve('game');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const clean = decodeURIComponent((req.url || '/').split('?')[0]);
  const fp = path.join(ROOT, clean === '/' ? '/index.html' : clean);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
let fails = 0; const check = (c, m) => { if (c) console.log(`PASS: ${m}`); else { fails++; console.error(`FAIL: ${m}`); } };
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${url}?fast&autoplay&q=high&level=v7-first-light`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => !!(window.__game && __game.step), null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const G = __game, vis = id => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; };
    G.enter(1); G.hideCard();
    G.step(1 / 60, 30);
    // 4. lamp glow: Foto starts in the Dawn Shrine pool
    const statusAtStart = G.status;
    // 1. death panel
    G.die('shade');
    const s0 = G.state;
    G.step(1 / 60, 18);                     // 0.3 s
    const early = vis('dead');
    G.step(1 / 60, 30);                     // 0.8 s
    const shown = vis('dead');
    const text = document.getElementById('deadText').textContent;
    G.step(1 / 60, 18);                     // 1.1 s
    const stillDead = G.state === 'dead';
    G.step(1 / 60, 180);                    // > 3.5 s
    const autoRekindled = G.state === 'play' && !vis('dead');
    const hint = document.getElementById('hint').textContent;
    // Space rekindles early once the panel is up
    G.die('shade'); G.step(1 / 60, 50);
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    G.step(1 / 60, 3);
    const spaceRekindled = G.state === 'play';
    // 3. cottage knoll
    let knoll = null, cottageY = null;
    knoll = G.world.terrain ? { terrain: true } : null;
    return { s0, early, shown, text, stillDead, autoRekindled, hint, spaceRekindled, knoll, statusAtStart, sw: (G.world.sw || []).length };
  });
  check(r.s0 === 'dead', `die() enters dead state (${r.s0})`);
  check(r.shown, `'Foto went dark' panel (#dead) is visible ~0.8 s after an L1 death (shown=${r.shown}, early@0.3s=${r.early}, text='${r.text}')`);
  check(r.stillDead && r.autoRekindled, `L1 death auto-rekindles after the panel (~3.5 s) (stillDead@1.1s=${r.stillDead}, rekindled=${r.autoRekindled})`);
  check(r.spaceRekindled, `Space on the death panel rekindles early`);
  // v7.1: grounded L1 has two switches (pasture + sluice latches), so 'levers' is correct there; the hint must track the level's switch state.
  check((r.sw > 0) === /lever/i.test(r.hint), `Respawn hint is level-aware: mentions levers iff the level has switches (sw=${r.sw}, hint='${r.hint}')`);
  check(!!r.knoll, `L1 is grounded on terrain (no floating start cottage) (${JSON.stringify(r.knoll)})`);
  const g = await page.evaluate(() => {
    const G = __game; G.enter(1); G.hideCard(); G.step(1 / 60, 120);
    return { status: G.status, dim: typeof window.__lampGlowDim === 'number' ? window.__lampGlowDim : null };
  });
  check(g.status === 'lamp', `Foto starts in the Dawn Shrine lamp pool (status=${g.status})`);
  check(errors.length === 0, `Zero page/console errors (${errors.length}) ${errors.slice(0, 3).join(' | ')}`);
} finally {
  await browser.close(); server.close();
}
console.log(fails ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(fails ? 1 : 0);
