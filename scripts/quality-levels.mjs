// Live level quality report runner for Level 1 (default) and Village (?level=village).
// Builds nothing itself; starts the local server via scripts/lib-browser.mjs, asserts window.__game.solve
// still passes for both levels, and prints JSON from window.__game.puzzleQuality for each.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startServer, launch } from './lib-browser.mjs';

const profileDir = `/tmp/ch-prof-quality-${process.pid}`;
const { srv, url } = await startServer();
let browser;

async function measureLevel(label, query) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('console: ' + m.text());
  });
  try {
    console.error(`[quality-levels] loading ${label} (${query})...`);
    await page.goto(url + query, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.__game && window.__game.solve && window.__game.puzzleQuality', { timeout: 120000 });
    const data = await page.evaluate(() => {
      const G = window.__game;
      const li = G.world.id;
      const t0 = performance.now();
      const solve = G.solve(li);
      const solveMs = Math.round(performance.now() - t0);
      const t1 = performance.now();
      const quality = G.puzzleQuality(li, { solveResult: solve });
      const qualityMs = Math.round(performance.now() - t1);
      const { steps: _omitSteps, ...smartSummary } = quality.smart;
      return {
        worldId: li,
        levelId: G.world?.def?.id ?? null,
        timingsMs: { solve: solveMs, quality: qualityMs },
        solve: {
          ok: solve.ok,
          expansions: solve.expansions,
          ms: solve.ms,
          t0: solve.t0,
          tEnd: solve.tEnd,
          minMeter: solve.minMeter,
          stepCount: solve.steps?.length ?? 0,
        },
        quality: {
          ...quality,
          smart: smartSummary,
        },
      };
    });
    const gb = data.quality.greedyBot;
    console.error(`[quality-levels] ${label} done: solve=${data.timingsMs.solve}ms (ok=${data.solve.ok}), quality=${data.timingsMs.quality}ms (score=${data.quality.score}, greedyBot.solved=${gb?.solved} reason=${gb?.reason} steps=${gb?.steps} time=${gb?.time}s)`);
    assert.equal(errs.length, 0, `${label}: unexpected browser errors: ${errs.join(' | ')}`);
    assert.equal(data.solve.ok, true, `${label}: window.__game.solve(0) must return ok=true`);
    assert.equal(data.quality.greedyBot?.solved, false, `${label}: greedyBot.solved must be false`);
    assert.equal(data.quality.greedyBot?.pass, true, `${label}: greedyBot.pass must be true`);
    assert.equal(data.quality.pass, true, `${label}: window.__game.puzzleQuality(0) must pass`);
    return data;
  } finally {
    await page.close();
  }
}

try {
  browser = await launch('quality', { userDataDir: profileDir });
  const level1 = await measureLevel('level1', '?capture&autoplay&q=low');
  const village = await measureLevel('village', '?capture&autoplay&q=low&level=village');
  console.log(JSON.stringify({ level1, village }, null, 2));
} finally {
  if (browser) await browser.close();
  srv.close();
  fs.rmSync(profileDir, { recursive: true, force: true });
}
