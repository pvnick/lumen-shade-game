// L1 Sluice Bell toll + gate-open cues in the real engine (headless Chrome), patched vs unpatched.
// Usage: node audio/v7/tools/bell-gate-test.mjs [base-ref=origin/main]
// Builds two game roots from <base-ref> (game/ + audio/ assets): "before" (as shipped) and "after" (patch 0007 applied +
// audio/sfx/bell.mp3 from this checkout), then walks to the Pasture Latch and the Sluice Bell, presses F and reads __game.sfxLog.
import { execSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { serve, launch, sleep } from './harness.mjs';
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const REF = process.argv[2] || 'origin/main';
const sh = (c, cwd = REPO) => execSync(c, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
function buildRoot(patched) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'bellgate-'));
  sh(`git archive ${REF} game | tar -x -C ${T}`);
  const root = path.join(T, 'game');
  sh(`git archive ${REF} audio/sfx audio/ambience audio/music audio/v7 | tar -x -C ${root}`);   // the deploy copies audio/ beside the game
  if (patched) {
    sh(`git apply ${path.join(REPO, 'audio/v7/patches/v7-terrain/0007-l1-sluice-bell-toll-and-gate-open-cues.patch')}`, T);   // patch paths are game/...
    fs.copyFileSync(path.join(REPO, 'audio/sfx/bell.mp3'), path.join(root, 'audio/sfx/bell.mp3'));
  }
  return root;
}
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
async function run(patched) {
  const root = buildRoot(patched);
  const { server, url } = await serve(root);
  const b = await launch(); const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url + '?q=low', { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__game, { timeout: 90000 });
  await p.click('#playBtn');
  await p.waitForFunction(() => __game.music.ctx && __game.music.ctx.state === 'running', { timeout: 30000 });
  await sleep(2500);
  const idx = await p.evaluate(() => __game.LEVELS.findIndex(l => /first light/i.test(l.name || '')));
  await p.evaluate(i => __game.enter(i), idx); await sleep(500);
  await p.evaluate(() => __game.sim(1));
  const at = async (x, z, label) => {
    await p.evaluate(([x, z]) => { __game.teleport(x, 14, z); __game.sim(1.5); }, [x, z]);
    const near = await p.evaluate(() => __game.nearestInter());
    const before = await p.evaluate(() => __game.sfxLog.length);
    await p.keyboard.press('KeyF'); await p.evaluate(() => __game.sim(0.2));
    const log1 = await p.evaluate(n => __game.sfxLog.slice(n), before);
    await p.evaluate(() => __game.sim(2)); await sleep(300);
    const log2 = await p.evaluate(n => __game.sfxLog.slice(n), before);
    await p.keyboard.press('KeyF'); await p.evaluate(() => __game.sim(2));   // second press: toll again is fine, the gate chime must not repeat
    const log3 = await p.evaluate(n => __game.sfxLog.slice(n), before);
    console.log(`  ${label}: near="${near}" press -> [${log1}]  +2 s -> [${log2}]  second press -> [${log3}]`);
    return { near, log1, log2, log3 };
  };
  const latch = await at(21002.4, 59.5, 'Pasture Latch'); const bell = await at(21000 - 7.5, 192, 'Sluice Bell');
  const loaded = await p.evaluate(() => __game.sfx.loaded.includes('bell'));
  await b.close(); server.close();
  return { latch, bell, loaded, errs };
}
console.log('--- before (as shipped, ' + REF + ')');
const A = await run(false);
ok(A.bell.log2.includes('lever') && !A.bell.log2.includes('bell'), 'bug reproduced: the Sluice Bell plays lever');
ok(!A.bell.log2.includes('open') && !A.latch.log2.includes('open'), 'bug reproduced: neither gate plays open');
console.log('--- after (patch 0007 + audio/sfx/bell.mp3)');
const B = await run(true);
ok(/bell/i.test(B.bell.near || ''), 'Sluice Bell interactable found');
ok(B.bell.log1[0] === 'bell' && !B.bell.log2.slice(0, 1).includes('lever'), 'bell press tolls: sfx(bell), not lever');
ok(B.bell.log2.filter(n => n === 'open').length === 1, 'sluice gate chime (open.mp3) fires once, after the toll');
ok(B.bell.log3.filter(n => n === 'open').length === 1 && B.bell.log3.filter(n => n === 'bell').length === 2, 'second bell press tolls again but the gate chime does not repeat');
ok(B.latch.log1[0] === 'lever' && B.latch.log2.filter(n => n === 'open').length === 1 && B.latch.log3.filter(n => n === 'open').length === 1, 'pasture latch: lever click then one gate chime');
ok(B.loaded, 'bell.mp3 decoded as the "bell" sample');
ok(B.errs.length === 0, 'no page errors: ' + B.errs.slice(0, 2).join(' | '));
process.exit(fail ? 1 : 0);
