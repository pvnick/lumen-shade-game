// Real-physics desktop keyboard replay of the solver's plan for Lumen v7.0-rc levels.
// Usage: node replay7.mjs <lvl> [margin] [base]
// Env: Q (default 'high'), BASE (default 'http://127.0.0.1:8770/'), SHOTS, PLANQ, TRACEAT, V
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const [, , lvlArg = '1', marginArg = '25', baseArg] = process.argv;
const lvl = Number(lvlArg);
const margin = Number(marginArg);
const Q = process.env.Q || 'high';
const base = (baseArg || process.env.BASE || 'http://127.0.0.1:8770/').replace(/\/?$/, '/');
const shotsDir = process.env.SHOTS || '/workspace/lumen-playtest/v7rc/shots';
const MAX_DEATHS = 3;

fs.mkdirSync(shotsDir, { recursive: true });
const shotPath = tag => path.join(shotsDir, `replay_L${lvl}_${Q}_${tag}.png`);

const t0 = Date.now();
const errs = [];
let b = null;
let out = {
  ok: false,
  state: 'error',
  deaths: 0,
  causes: [],
  minM: 0,
  minAt: '',
  timeSec: 0,
  f: 0,
  log: [],
};

try {
  b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const p = await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36'); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));

  await p.goto(`${base}?v=6d95468&capture&autoplay&q=${encodeURIComponent(Q)}&level=${lvl}`, {
    waitUntil: 'load',
    timeout: 120000,
  });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });

  let PLAN = null;
  if (process.env.PLANQ) {
    const p2 = await b.newPage();
    await p2.goto(`${base}?v=6d95468&capture&q=${encodeURIComponent(process.env.PLANQ)}`, {
      waitUntil: 'load',
      timeout: 120000,
    });
    await p2.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
    PLAN = await p2.evaluate((l, mg) => __game.solve(+l, { margin: +mg }), lvl, margin);
    await p2.close();
    console.log('plan from', process.env.PLANQ, PLAN?.steps?.length || 0, 'steps');
  }

  await p.evaluate((l, mg, TA, PLAN) => {
    const G = __game;
    const plan = PLAN || G.solve(+l, { margin: +mg });
    G.enter(+l);
    const steps = plan && plan.ok && Array.isArray(plan.steps) ? plan.steps.slice(1) : [];
    const cpStep = new Map();
    const lastCp = G.checkpointName || '__start__';
    cpStep.set(lastCp, 0);
    const initMeter = Number.isFinite(G.meter) ? G.meter : 100;
    const initF = typeof G.f === 'number' ? G.f.toFixed(3) : '0.000';
    window.__replay = {
      steps,
      midIdx: Math.max(1, Math.floor(steps.length / 2)),
      idx: 0,
      midDone: false,
      done: !(plan && plan.ok),
      aborted: false,
      minM: initMeter,
      minAt: (plan && plan.ok ? 'start' : 'no-plan') + ' f=' + initF,
      cur: 'start',
      ring: [],
      log: plan && plan.ok ? [] : ['no plan'],
      causes: [],
      acted: new Set(),
      cpStep,
      lastCp,
      startDeaths: G.deaths || 0,
      simTicks: 0,
      TA,
    };
    G.frame(1);
  }, lvl, margin, process.env.TRACEAT || '', PLAN);

  await p.screenshot({ path: shotPath('start') });

  const runPhase = stopAtMid => p.evaluate((stopAtMid, MAX_DEATHS) => {
    const G = __game;
    const P = G.P;
    const R = window.__replay;
    const releaseKeys = () => { for (const k in G.keys) G.keys[k] = false; if (G.touch) { G.touch.move.x = 0; G.touch.move.y = 0; } };

    const safeV7Info = () => {
      try {
        const info = G.v7 && G.v7.info;
        if (!info) return null;
        const s = JSON.stringify(info);
        if (s.length <= 400) return JSON.parse(s);
        const compact = {};
        for (const [k, v] of Object.entries(info)) {
          if (v == null || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') {
            compact[k] = v;
          } else if (Array.isArray(v) && v.length <= 6) {
            const sv = JSON.stringify(v);
            compact[k] = sv.length <= 80 ? JSON.parse(sv) : `[len=${v.length}]`;
          }
        }
        return compact;
      } catch {
        return null;
      }
    };

    const tick = () => {
      G.sim(1 / 30);
      R.simTicks++;
      if (R.simTicks > 180000) throw new Error('global sim tick limit');
      const cp = G.checkpointName || '__start__';
      if (cp !== R.lastCp) {
        R.lastCp = cp;
        R.cpStep.set(cp, R.idx);
      }
      R.ring.push([
        +(typeof G.f === 'number' ? G.f.toFixed(4) : 0),
        +P.pos.x.toFixed(2),
        +P.pos.y.toFixed(2),
        +P.pos.z.toFixed(2),
        +(typeof G.meter === 'number' ? G.meter.toFixed(1) : 0),
        G.v7 ? G.v7.status : G.status,
        R.cur,
        typeof G.exposure === 'number' ? +G.exposure.toFixed(2) : null,
      ]);
      if (R.ring.length > 150) R.ring.shift();
      if (G.meter < R.minM) {
        R.minM = G.meter;
        R.minAt = R.cur + ' f=' + (typeof G.f === 'number' ? G.f.toFixed(3) : '0.000');
      }
    };

    const findNearestStep = startIdx => {
      let bestIdx = Math.min(startIdx, R.steps.length - 1);
      let bestD = Infinity;
      for (let j = startIdx; j < R.steps.length; j++) {
        const st = R.steps[j];
        if (!Array.isArray(st.p)) continue;
        const [tx, ty, tz] = st.p;
        const d = Math.hypot(tx - P.pos.x, (ty - P.pos.y) * 2, tz - P.pos.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = j;
        }
      }
      return bestIdx;
    };

    const handleDeath = () => {
      releaseKeys();
      const causeEntry = {
        cause: G.deathCause || 'unknown',
        step: R.cur,
        stepIdx: R.idx,
        f: +(typeof G.f === 'number' ? G.f.toFixed(3) : 0),
        pos: [+P.pos.x.toFixed(1), +P.pos.y.toFixed(1), +P.pos.z.toFixed(1)],
        meter: +(typeof G.meter === 'number' ? G.meter.toFixed(1) : 0),
        status: G.v7 ? G.v7.status : G.status,
        evil: G.v7 && typeof G.v7.evil === 'number' ? +G.v7.evil.toFixed(2) : 0,
        v7: safeV7Info(),
      };
      R.causes.push(causeEntry);
      R.log.push(`DEATH #${R.causes.length} cause=${causeEntry.cause} @${R.cur} f=${causeEntry.f} pos=${causeEntry.pos.join(',')} m=${causeEntry.meter}`);
      if (R.causes.length >= MAX_DEATHS) {
        R.aborted = true;
        R.done = true;
        R.log.push(`ABORT max deaths (${MAX_DEATHS})`);
        return false;
      }
      let rn = 0;
      while (G.state !== 'play' && G.state !== 'levelwon' && rn++ < 600) {
        G.sim(1 / 30);
        R.simTicks++;
      }
      if (G.state === 'dead' && typeof G.respawn === 'function') {
        G.respawn();
        G.sim(1 / 30);
        R.simTicks++;
      }
      if (G.state === 'levelwon') {
        R.done = true;
        return false;
      }
      if (G.state !== 'play') {
        R.aborted = true;
        R.done = true;
        R.log.push(`ABORT respawn timeout state=${G.state}`);
        return false;
      }
      const curCp = G.checkpointName || '__start__';
      const searchStart = R.cpStep.has(curCp) ? R.cpStep.get(curCp) : 0;
      const nextIdx = R.steps.length ? findNearestStep(searchStart) : 0;
      const nextStep = R.steps[nextIdx];
      R.log.push(`RESPAWN cp=${curCp} pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)} -> step ${nextIdx} (${nextStep ? nextStep.type + '>' + nextStep.node : 'end'})`);
      R.idx = nextIdx;
      return true;
    };

    try {
      while (!R.done) {
        let pausedForMid = false;
        while (R.idx < R.steps.length && !R.done) {
          if (G.state === 'levelwon') { R.done = true; break; }
          if (G.state === 'dead') { if (!handleDeath()) break; continue; }
          if (stopAtMid && !R.midDone && R.idx >= R.midIdx) {
            R.midDone = true;
            pausedForMid = true;
            break;
          }
          const s = R.steps[R.idx];
          R.cur = s.type + '>' + s.node;

          if (s.type === 'act') {
            if (!R.acted.has(R.idx)) {
              G.interact();
              R.acted.add(R.idx);
            }
            tick();
            if (G.state === 'play') tick();
            R.log.push(`act ${s.label} @f=${G.f.toFixed(3)} m=${G.meter.toFixed(0)}`);
            if (G.state === 'dead') { if (!handleDeath()) break; continue; }
            if (G.state === 'levelwon') { R.done = true; break; }
            R.idx++;
            continue;
          }

          if (s.type === 'wait') {
            releaseKeys();
            let n = 0;
            while (G.clockT < s.t && n++ < 20000 && G.state === 'play') tick();
            R.log.push(`wait@${s.node} until f=${G.f.toFixed(3)} m=${G.meter.toFixed(0)}`);
            if (s.node === R.TA) {
              R.log.push('TRACE@' + R.TA + ' ' + JSON.stringify(R.ring.filter((_, i) => i % 5 === 0)));
            }
            if (G.state === 'dead') { if (!handleDeath()) break; continue; }
            if (G.state === 'levelwon') { R.done = true; break; }
            R.idx++;
            continue;
          }

          if (!Array.isArray(s.p)) {
            R.idx++;
            continue;
          }

          const [tx, ty, tz] = s.p;
          let n = 0, best = 1e9, stuck = 0;
          while (G.state === 'play') {
            const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
            if (d < 0.8 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
            G.yaw = Math.atan2(-dx, -dz);
            G.touch.isTouch = true; G.touch.move.x = 0; G.touch.move.y = -1;
            if (s.type === 'jump' && n === 2 && typeof G.jump === 'function') G.jump();
            tick();
            if (G.state !== 'play') break;
            if (d < best - 0.05) { best = d; stuck = 0; }
            else if (++stuck > 12 && d < 2.0 && s.type !== 'climb') break;
            else if (stuck > 150 && s.type !== 'climb') throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)})`);
            if (++n > 1200) throw new Error(`timeout going to ${s.node}`);
          }
          if (G.state === 'dead') { if (!handleDeath()) break; continue; }
          if (G.state === 'levelwon') { R.done = true; break; }
          R.idx++;
        }

        if (pausedForMid || R.done) break;
        if (G.state === 'levelwon') { R.done = true; break; }
        if (G.state === 'dead') { if (!handleDeath()) break; continue; }

        releaseKeys();
        for (let i = 0; i < 30 && G.state === 'play'; i++) tick();
        if (G.state === 'dead') {
          if (!handleDeath()) break;
          continue;
        }
        R.done = true;
      }
    } catch (e) {
      R.aborted = true;
      R.done = true;
      R.log.push('FAIL ' + e.message);
      R.log.push('TRACE ' + JSON.stringify(R.ring.filter((_, i) => i % 5 === 0)));
    }

    releaseKeys();
    G.frame(1);
    const deaths = Math.max(R.causes.length, (G.deaths || 0) - R.startDeaths);
    return {
      ok: G.state === 'levelwon',
      state: G.state,
      deaths,
      causes: R.causes,
      minM: +R.minM.toFixed(1),
      minAt: R.minAt,
      timeSec: +(R.simTicks / 30).toFixed(2),
      f: +(typeof G.f === 'number' ? G.f.toFixed(3) : 0),
      done: R.done,
      log: R.log,
    };
  }, stopAtMid, MAX_DEATHS);

  out = await runPhase(true);
  await p.screenshot({ path: shotPath('mid') });

  if (!out.done) {
    out = await runPhase(false);
  }
  await p.screenshot({ path: shotPath('end') });
} catch (e) {
  errs.push('fatal: ' + (e && e.message ? e.message : String(e)));
  out.ok = false;
  out.state = 'error';
  out.log.push('FATAL ' + (e && e.message ? e.message : String(e)));
} finally {
  if (b) await b.close();
}

const summary = {
  ok: out.ok,
  state: out.state,
  deaths: out.deaths,
  causes: out.causes,
  minM: out.minM,
  minAt: out.minAt,
  timeSec: out.timeSec,
  lvl,
  q: Q,
  f: out.f,
  wallSec: +((Date.now() - t0) / 1000).toFixed(2),
};

console.log('REPLAY ' + JSON.stringify(summary));
for (const l of out.log) if (!/^wait/.test(l) || process.env.V) console.log('  ', l);
console.log('ERRORS', errs);
if (!out.ok || errs.length) {
  console.log('RESULT FAIL');
  process.exitCode = 1;
} else {
  console.log('RESULT PASS');
}
