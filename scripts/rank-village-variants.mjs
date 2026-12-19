// Automated solver + quality ranking pipeline for Level 2 ("The Hushed Village") greybox candidates.
// 1. Runs scripts/gen-village-greybox.mjs and builds the preview bundle.
// 2. Evaluates all 6 candidates in headless Chromium:
//      - window.__game.solve(li)               (Beatable)
//      - window.__game.naive(li) + noWait/noAct (RushingFails)
//      - window.__game.reach(li, checkpoints)   (NoSoftlocks: 0 softlocks)
//      - window.__game.puzzleQuality(li, { solveResult }) (puzzle quality metrics + greedy-bot gate)
// 3. Selects the top 3 passing candidates by quality score (desc, tie-break by id asc).
// 4. Writes levels/village_variants/{a,b,c}.json, levels/village/level.json (#1 winner), and ranking.json.
// 5. Rebuilds preview bundle and verifies ?level=village&variant=a|b|c load cleanly with zero errors.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch, root } from './lib-browser.mjs';

const CANDIDATE_IDS = [
  'shutter-a1',
  'shutter-a2',
  'canopy-b1',
  'canopy-b2',
  'polarity-c1',
  'polarity-c2',
];

const BUCKET_OF = {
  'shutter-a1': 'A:shutter-mirror',
  'shutter-a2': 'A:shutter-mirror',
  'canopy-b1': 'B:canopy-seal',
  'canopy-b2': 'B:canopy-seal',
  'polarity-c1': 'C:dual-polarity',
  'polarity-c2': 'C:dual-polarity',
};

const VILLAGE_DIR = path.join(root, 'levels', 'village');
const VARIANTS_DIR = path.join(root, 'levels', 'village_variants');
const CAND_DIR = path.join(VARIANTS_DIR, 'candidates');

// Step 1: generate candidates & build preview bundle
console.log('[rank] generating 6 greybox candidates...');
execFileSync('node', [path.join(root, 'scripts/gen-village-greybox.mjs')], { stdio: 'inherit' });
console.log('[rank] building preview bundle...');
execFileSync('node', [path.join(root, 'scripts/build.mjs')], { stdio: 'inherit' });

// Step 2: evaluate all 6 candidates in headless Chromium
const profileDir = `/tmp/ch-prof-rank-village-${process.pid}`;
const { srv, url } = await startServer();
let browser;

async function evalCandidate(id) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('console: ' + m.text());
  });
  try {
    const query = `?capture&autoplay&q=low&level=village&candidate=${encodeURIComponent(id)}`;
    await page.goto(url + query, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(
      'window.__game && window.__game.solve && window.__game.naive && window.__game.reach && window.__game.puzzleQuality',
      { timeout: 120000 }
    );
    const r = await page.evaluate(() => {
      const G = window.__game;
      const li = G.world.id;
      const w = G.world;
      const nav = w.nav;

      // 1) Beatable
      const solve = G.solve(li, {});
      const solveM25 = G.solve(li, { margin: 25 });

      // 2) RushingFails (full invariant: naive rush fails + noWait walk/sprint + noAct)
      const noWait = G.solve(li, { wait: false });
      const sprintNoWait = G.solve(li, { wait: false, speed: 9 });
      const noAct = G.solve(li, { act: false });
      const naive = G.naive(li);
      const rushTxt = (naive && naive.rush && naive.rush.result) || '';
      const naiveBlocked = !/reaches the goal/.test(rushTxt);
      const rushingFailsPass = !noWait.ok && !sprintNoWait.ok && !noAct.ok && naiveBlocked;

      // 3) NoSoftlocks over reachable states from start + every Golden Lamp
      const near = (x, y, z) => {
        let bi = -1;
        let bd = 1e9;
        nav.nodes.forEach((n, i) => {
          const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z);
          if (d < bd) {
            bd = d;
            bi = i;
          }
        });
        return bi;
      };
      const checkpoints = [{ name: 'start', node: nav.start }];
      for (const L of w.lamps) {
        const ro = L.respawn || [1.6, 1.6];
        checkpoints.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]) });
      }
      const reach = G.reach(li, checkpoints);

      // 4) Puzzle Quality Report (greedy-bot gate + quality metrics)
      const quality = G.puzzleQuality(li, { solveResult: solve });
      const { steps: _omit, ...smartSummary } = quality.smart;

      return {
        levelId: w.def?.id ?? null,
        levelName: w.def?.name ?? null,
        levelSub: w.def?.sub ?? null,
        variant: G.variant ?? null,
        beatable: {
          pass: !!solve.ok,
          margin25: !!solveM25.ok,
          minMeter: solve.minMeter != null ? Number(solve.minMeter) : 0,
          tEnd: solve.tEnd ?? null,
          steps: solve.steps ? solve.steps.length : 0,
          expansions: solve.expansions,
          ms: solve.ms,
        },
        rushingFails: {
          pass: rushingFailsPass,
          naiveBlocked,
          naiveRush: rushTxt,
          walkNoWait: !!noWait.ok,
          sprintNoWait: !!sprintNoWait.ok,
          noAct: !!noAct.ok,
        },
        noSoftlocks: {
          pass: !!(reach && reach.pass && reach.softlocks === 0),
          softlocks: reach ? reach.softlocks : -1,
          runs: reach ? reach.runs : 0,
          fails: reach ? reach.fails.slice(0, 5) : ['reach returned null'],
          ms: reach ? reach.ms : 0,
        },
        quality: {
          ...quality,
          smart: smartSummary,
        },
        planPreview: (solve.steps || [])
          .filter((s) => s.type === 'act' || s.type === 'wait' || s.gate || s.node === 'goal')
          .map((s) => `${s.type}:${s.node}${s.label ? '(' + s.label + ')' : ''}@t=${s.t}s,m=${s.m}%`),
      };
    });

    const invariantsPass =
      errs.length === 0 &&
      r.beatable.pass &&
      r.rushingFails.pass &&
      r.noSoftlocks.pass &&
      r.quality.pass;

    console.log(
      `[rank] ${id}: pass=${invariantsPass} solve=${r.beatable.pass} rushFail=${r.rushingFails.pass} (noWait=${r.rushingFails.walkNoWait}/sp=${r.rushingFails.sprintNoWait}/naive="${r.rushingFails.naiveRush}") softlocks=${r.noSoftlocks.softlocks}/${r.noSoftlocks.runs} score=${r.quality.score} (aha=${r.quality.aha.ahaGap} ins=${r.quality.insight.score} ten=${r.quality.tension.score} [m=${r.quality.tension.minMeter}%,sl=${r.quality.tension.slackSec}s,${r.quality.tension.band}])`
    );
    if (errs.length) console.error(`[rank] ${id} browser errors:`, errs);
    if (!r.noSoftlocks.pass) console.error(`[rank] ${id} softlock fails:`, r.noSoftlocks.fails);

    return {
      id,
      designBucket: BUCKET_OF[id],
      pass: invariantsPass,
      errors: errs,
      ...r,
    };
  } finally {
    await page.close();
  }
}

async function smokeVariantSlot(slot, expectedSubPrefix) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('console: ' + m.text());
  });
  try {
    await page.goto(`${url}?capture&autoplay&q=low&level=village&variant=${slot}`, {
      waitUntil: 'load',
      timeout: 120000,
    });
    await page.waitForFunction('window.__game && window.__game.world && window.__game.solve', {
      timeout: 120000,
    });
    const info = await page.evaluate(() => ({
      variant: window.__game.variant,
      levelId: window.__game.world?.def?.id,
      sub: window.__game.world?.def?.sub,
      verStamp: document.getElementById('ver')?.textContent || '',
    }));
    const ok =
      errs.length === 0 &&
      info.variant === slot &&
      info.levelId === 'village' &&
      (info.sub || '').startsWith(expectedSubPrefix) &&
      info.verStamp.includes(`var ${slot.toUpperCase()}`);
    console.log(
      `[rank] smoke ?level=village&variant=${slot}: ${ok ? 'PASS' : 'FAIL'} (${info.sub} | stamp="${info.verStamp}")`
    );
    if (errs.length) console.error(`[rank] smoke variant=${slot} errors:`, errs);
    return ok;
  } finally {
    await page.close();
  }
}

let results = [];
let finalists = [];
let passingCount = 0;
let smokeOk = false;

try {
  browser = await launch('rank-village', { userDataDir: profileDir });
  for (const id of CANDIDATE_IDS) {
    results.push(await evalCandidate(id));
  }

  // Step 3: Pick top 3 passing candidates by quality score (desc), tie-break by id (asc)
  const passing = results.filter((r) => r.pass);
  passingCount = passing.length;
  finalists = [...passing]
    .sort((a, b) => b.quality.score - a.quality.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, 3)
    .map((r, idx) => ({
      variant: String.fromCharCode(97 + idx), // 'a', 'b', 'c'
      id: r.id,
      score: r.quality.score,
      objectives: {
        ahaGap: r.quality.aha.ahaGap,
        insightVsTedium: r.quality.insight.score,
        tensionMargin: r.quality.tension.score,
      },
    }));

  const slotById = new Map();
  for (const f of finalists) {
    slotById.set(f.id, f.variant);
  }

  // Step 4: Write a.json, b.json, c.json, levels/village/level.json (#1 winner), and ranking.json
  for (const f of finalists) {
    const src = path.join(CAND_DIR, `${f.id}.json`);
    const dst = path.join(VARIANTS_DIR, `${f.variant}.json`);
    fs.copyFileSync(src, dst);
  }
  if (finalists.length > 0) {
    const winner = finalists[0];
    fs.copyFileSync(path.join(CAND_DIR, `${winner.id}.json`), path.join(VILLAGE_DIR, 'level.json'));
  }

  const rankingDoc = {
    generatedAt: new Date().toISOString(),
    summary: {
      totalCandidates: results.length,
      passingCandidates: passingCount,
      finalists: finalists.map((f) => ({
        slot: f.variant,
        id: f.id,
        designBucket: BUCKET_OF[f.id],
        score: f.score,
        objectives: f.objectives,
      })),
    },
    candidates: results.map((r) => ({
      id: r.id,
      designBucket: r.designBucket,
      chosenSlot: slotById.get(r.id) || null,
      pass: r.pass,
      beatable: r.beatable,
      rushingFails: r.rushingFails,
      noSoftlocks: r.noSoftlocks,
      ahaGap: r.quality.aha.ahaGap,
      greedyReason: r.quality.greedy.reason,
      greedyProgress: r.quality.greedy.progressFrac,
      insightVsTedium: r.quality.insight.score,
      moveCount: r.quality.insight.moveCount,
      durationSec: r.quality.insight.durationSec,
      tensionMargin: r.quality.tension.score,
      minMeter: r.quality.tension.minMeter,
      slackSec: r.quality.tension.slackSec,
      tensionBand: r.quality.tension.band,
      score: r.quality.score,
      planPreview: r.planPreview,
    })),
  };
  fs.writeFileSync(path.join(VARIANTS_DIR, 'ranking.json'), JSON.stringify(rankingDoc, null, 2) + '\n');

  // Step 5: Rebuild preview bundle with finalized a/b/c + level.json and smoke-verify ?level=village&variant=a|b|c
  if (finalists.length === 3) {
    console.log('[rank] rebuilding preview bundle with chosen a/b/c winners...');
    execFileSync('node', [path.join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
    const checks = [];
    for (const f of finalists) {
      checks.push(await smokeVariantSlot(f.variant, f.id));
    }
    smokeOk = checks.every(Boolean);
  }
} finally {
  if (browser) await browser.close();
  srv.close();
  fs.rmSync(profileDir, { recursive: true, force: true });
}

// Print clean ranking table
console.log('\n=== LEVEL 2 VILLAGE GREYBOX RANKING TABLE ===');
const hdr = [
  'Candidate'.padEnd(12),
  'Solve'.padEnd(6),
  'RushFail'.padEnd(9),
  'Softlck'.padEnd(8),
  'AhaGap'.padEnd(7),
  'Insight'.padEnd(8),
  'Tension'.padEnd(8),
  'MinM/Slk'.padEnd(11),
  'Score'.padEnd(6),
  'Slot'.padEnd(5),
  'Design',
].join(' | ');
console.log(hdr);
console.log('-'.repeat(hdr.length + 12));
const slotById = new Map(finalists.map((f) => [f.id, f.variant.toUpperCase()]));
for (const r of results) {
  const row = [
    r.id.padEnd(12),
    (r.beatable.pass ? 'PASS' : 'FAIL').padEnd(6),
    (r.rushingFails.pass ? 'PASS' : 'FAIL').padEnd(9),
    `${r.noSoftlocks.softlocks}/${r.noSoftlocks.runs}`.padEnd(8),
    r.quality.aha.ahaGap.toFixed(3).padEnd(7),
    r.quality.insight.score.toFixed(3).padEnd(8),
    r.quality.tension.score.toFixed(3).padEnd(8),
    `${Math.round(r.quality.tension.minMeter)}%/${r.quality.tension.slackSec.toFixed(1)}s`.padEnd(11),
    r.quality.score.toFixed(3).padEnd(6),
    (slotById.get(r.id) || '-').padEnd(5),
    r.designBucket,
  ].join(' | ');
  console.log(row);
}

const finalistsOk =
  finalists.length === 3 &&
  finalists.every((f) => {
    const r = results.find((x) => x.id === f.id);
    return r && r.beatable.pass && r.rushingFails.pass && r.noSoftlocks.pass;
  }) &&
  smokeOk;

console.log(
  `\n[rank] finalists=${finalists.length}/3 passing=${passingCount}/${results.length} smoke=${smokeOk} overall=${finalistsOk ? 'PASS' : 'FAIL'}`
);
process.exit(finalistsOk ? 0 : 1);
