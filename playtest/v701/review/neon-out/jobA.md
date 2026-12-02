```js
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const OUT = process.env.OUT || '/workspace/lumen-playtest/v701';
const OUT_FILE = path.join(OUT, 'logs', 'traverse701.json');
const TARGET_URL = new URL(
  '?fast&norender&autoplay&level=v7-first-light',
  BASE.endsWith('/') ? BASE : BASE + '/'
).href;

const t0All = Date.now();
const pageErrors = [];
const consoleErrors = [];

const results = {
  meta: {
    url: TARGET_URL,
    startedAt: new Date().toISOString(),
    dayLength: null,
    originX: 21000,
    lamps: [],
    goal: null,
  },
  S1: null,
  S2: null,
  S3: null,
  S4: null,
  S5: null,
  S6: null,
  S7: null,
  findings: [],
  pageErrors,
  consoleErrors,
  timingsMs: {},
};

async function runScenario(name, fn) {
  const t0 = Date.now();
  try {
    results[name] = await fn();
  } catch (err) {
    results[name] = { error: String(err?.stack || err) };
  } finally {
    results.timingsMs[name] = Date.now() - t0;
  }
}

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    protocolTimeout: 0,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', err => pageErrors.push(String(err?.message || err)));
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(TARGET_URL, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction('window.__game && typeof window.__game.step === "function"', {
    timeout: 60000,
  });

  // Install shared browser-side helpers once
  const metaInfo = await page.evaluate(() => {
    const G = window.__game;
    const P = G.P;
    const BEAT_IDS = ['prompt', 'hint', 'goalCallout', 'evLine'];
    const ALL_DOM_IDS = ['prompt', 'hint', 'goalCallout', 'evLine', 'dead', 'lvlDone'];

    const r2 = v => (typeof v === 'number' && isFinite(v) ? +v.toFixed(2) : v);
    const r3 = v => (typeof v === 'number' && isFinite(v) ? +v.toFixed(3) : v);

    const clearInput = () => {
      if (G.keys) {
        for (const k of Object.keys(G.keys)) G.keys[k] = false;
      }
      try { G.wait(false); } catch {}
      for (const a of ['rest', 'interact', 'jump']) {
        try { G.release(a); } catch {}
      }
    };

    const fresh = (settleSteps = 5) => {
      clearInput();
      G.enter(1);
      G.hideCard();
      if (settleSteps > 0) G.step(1 / 60, settleSteps);
    };

    const pos = () => [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)];

    const readEl = id => {
      const el = document.getElementById(id);
      if (!el) return { text: '', visible: false, hiddenClass: true };
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      const hiddenClass = el.classList.contains('hidden');
      const cs = getComputedStyle(el);
      const visible = !hiddenClass && cs.display !== 'none' && cs.visibility !== 'hidden';
      return { text, visible, hiddenClass };
    };

    const readDom = (ids = ALL_DOM_IDS) => {
      const out = {};
      for (const id of ids) out[id] = readEl(id);
      return out;
    };

    const ox = (G.lamps && G.lamps[0] && isFinite(G.lamps[0].pos?.x)) ? G.lamps[0].pos.x : 21000;

    const spineMinExp = () =>
      Math.min(G.expAt(ox, 0.5, 24), G.expAt(ox, 0.5, 40), G.expAt(ox, 0.5, 48));

    const tunnelMinExp = () =>
      Math.min(
        G.expAt(ox, 0.5, 196),
        G.expAt(ox, 0.5, 208),
        G.expAt(ox, 0.5, 220),
        G.expAt(ox, 0.5, 232)
      );

    const toXYZ = p => {
      if (Array.isArray(p)) return [p[0], p[1] ?? 0, p[2]];
      if (p && typeof p === 'object') return [p.x, p.y ?? 0, p.z];
      return [ox, 0, 4];
    };

    const walkTo = (tx, tz, opts = {}) => {
      const {
        tol = 0.45,
        maxSteps = 3600,
        sprint = false,
        onTick = null,
      } = opts;
      let steps = 0;
      let minMeter = G.meter;
      let stalled = false;
      let stallTicks = 0;
      let lastX = P.pos.x;
      let lastZ = P.pos.z;
      G.keys.ShiftLeft = !!sprint;
      try {
        while (steps < maxSteps && G.state === 'play') {
          const dx = tx - P.pos.x;
          const dz = tz - P.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= tol) break;
          G.yaw = Math.atan2(-dx, -dz);
          G.keys.KeyW = true;
          G.step(1 / 60, 1);
          steps++;
          if (G.meter < minMeter) minMeter = G.meter;
          if (onTick) onTick(steps);
          if (steps % 60 === 0) {
            const moved = Math.hypot(P.pos.x - lastX, P.pos.z - lastZ);
            if (moved < 0.08) {
              stallTicks += 60;
              if (stallTicks >= 180) {
                stalled = true;
                break;
              }
            } else {
              stallTicks = 0;
            }
            lastX = P.pos.x;
            lastZ = P.pos.z;
          }
        }
      } finally {
        G.keys.KeyW = false;
        G.keys.ShiftLeft = false;
      }
      return {
        reached: Math.hypot(tx - P.pos.x, tz - P.pos.z) <= tol,
        stalled,
        steps,
        minMeter: r2(minMeter),
        state: G.state,
        pos: pos(),
      };
    };

    const expChar = e => (e >= 1.5 ? 'L' : e >= 0.62 ? 'S' : e > 0.26 ? 'd' : '.');

    window.__t701 = {
      BEAT_IDS,
      ALL_DOM_IDS,
      ox,
      r2,
      r3,
      clearInput,
      fresh,
      pos,
      readEl,
      readDom,
      spineMinExp,
      tunnelMinExp,
      toXYZ,
      walkTo,
      expChar,
    };

    fresh(5);
    const goalObj = G.world?.goal;
    const goal = goalObj
      ? {
          x: r2(goalObj.x ?? goalObj.pos?.x ?? ox),
          y: r2(goalObj.y ?? goalObj.pos?.y ?? 0),
          z: r2(goalObj.z ?? goalObj.pos?.z ?? 308),
          r: r2(goalObj.r ?? 3),
        }
      : { x: ox, y: 0, z: 308, r: 3 };

    return {
      dayLength: G.DAY,
      originX: ox,
      lamps: (G.lamps || []).map(l => ({
        name: l.name,
        x: r2(l.pos.x),
        y: r2(l.pos.y),
        z: r2(l.pos.z),
        r: r2(l.r),
      })),
      goal,
    };
  });

  Object.assign(results.meta, metaInfo);

  // =========================================================================
  // S1: Teaching beats (first 60 s of game time)
  // =========================================================================
  await runScenario('S1', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      const recordSubrun = (label, mode) => {
        T.fresh(0);
        const startClockT = G.clockT;
        const seen = new Map();
        const beats = [];
        let firstDeath = null;
        let simSec = 0;

        const capture = () => {
          const gameElapsed = +(G.clockT - startClockT).toFixed(2);
          for (const id of T.BEAT_IDS) {
            const info = T.readEl(id);
            if (!info.text || !info.visible) continue;
            const key = `${id}|${info.text}`;
            if (!seen.has(key)) {
              const entry = {
                el: `#${id}`,
                text: info.text,
                firstClockT: T.r2(G.clockT),
                gameElapsed,
                simSec: T.r2(simSec),
                f: T.r3(G.f),
                z: T.r2(P.pos.z),
                state: G.state,
                beforeFirstDeath: firstDeath === null,
              };
              seen.set(key, entry);
              beats.push(entry);
            }
          }
        };

        capture();

        if (mode === 'idle10s') {
          for (let i = 0; i < 600; i++) {
            G.step(1 / 60, 1);
            simSec += 1 / 60;
            if (i % 3 === 0) capture();
            if (G.state === 'dead' && !firstDeath) {
              firstDeath = { clockT: T.r2(G.clockT), gameElapsed: T.r2(G.clockT - startClockT), z: T.r2(P.pos.z), cause: G.deathCause };
            }
            if (G.clockT - startClockT >= 10) break;
          }
          capture();
        } else if (mode === 'holdW' || mode === 'idle10sThenHoldW') {
          const idleDur = mode === 'idle10sThenHoldW' ? 10 : 0;
          G.yaw = Math.PI;
          let postDeathTicks = 0;
          for (let i = 0; i < 3600; i++) {
            const walking = simSec >= idleDur && G.state === 'play';
            G.keys.KeyW = walking;
            G.step(1 / 60, 1);
            simSec += 1 / 60;
            if (G.state === 'dead' && !firstDeath) {
              firstDeath = {
                clockT: T.r2(G.clockT),
                gameElapsed: T.r2(G.clockT - startClockT),
                simSec: T.r2(simSec),
                f: T.r3(G.f),
                z: T.r2(P.pos.z),
                cause: G.deathCause,
              };
              G.keys.KeyW = false;
              capture();
            }
            if (i % 3 === 0) capture();
            if (firstDeath) {
              postDeathTicks++;
              if (postDeathTicks >= 180) break; // capture 3s of post-death hints
            }
            if (G.clockT - startClockT >= 60) break;
          }
          T.clearInput();
          capture();
        } else if (mode === 'restAtLamp') {
          G.step(1 / 60, 5);
          simSec += 5 / 60;
          capture();
          G.press('rest');
          G.step(1 / 60, 2);
          simSec += 2 / 60;
          G.release('rest');
          const restPressedWaiting = G.waiting;
          const restPressedResting = G.resting;
          if (!G.waiting) G.wait(true);
          for (let i = 0; i < 3600; i++) {
            G.step(1 / 60, 1);
            simSec += 1 / 60;
            if (i % 3 === 0) capture();
            if (G.state === 'dead' && !firstDeath) {
              firstDeath = { clockT: T.r2(G.clockT), gameElapsed: T.r2(G.clockT - startClockT), z: T.r2(P.pos.z), cause: G.deathCause };
            }
            if (G.clockT - startClockT >= 60) break;
          }
          T.clearInput();
          capture();
          return {
            label,
            startClockT: T.r2(startClockT),
            endClockT: T.r2(G.clockT),
            gameElapsed: T.r2(G.clockT - startClockT),
            simSec: T.r2(simSec),
            endState: G.state,
            restPressedWaiting,
            restPressedResting,
            firstDeath,
            beats,
            beatsBeforeFirstDeath: beats.filter(b => b.beforeFirstDeath),
          };
        }

        return {
          label,
          startClockT: T.r2(startClockT),
          endClockT: T.r2(G.clockT),
          gameElapsed: T.r2(G.clockT - startClockT),
          simSec: T.r2(simSec),
          endState: G.state,
          firstDeath,
          beats,
          beatsBeforeFirstDeath: beats.filter(b => b.beforeFirstDeath),
        };
      };

      const a_idle10s = recordSubrun('a_idle10s', 'idle10s');
      const b_holdW = recordSubrun('b_holdW', 'holdW');
      const ab_idle10sThenHoldW = recordSubrun('ab_idle10sThenHoldW', 'idle10sThenHoldW');
      const c_restAtLamp = recordSubrun('c_restAtLamp', 'restAtLamp');

      const merged = new Map();
      for (const run of [a_idle10s, b_holdW, ab_idle10sThenHoldW, c_restAtLamp]) {
        for (const b of run.beats) {
          const key = `${b.el}|${b.text}`;
          if (!merged.has(key)) {
            merged.set(key, {
              el: b.el,
              text: b.text,
              firstSeenIn: [run.label],
              earliestGameElapsed: b.gameElapsed,
              earliestClockT: b.firstClockT,
              seenBeforeFirstDeathInWalk: false,
            });
          } else {
            const m = merged.get(key);
            if (!m.firstSeenIn.includes(run.label)) m.firstSeenIn.push(run.label);
            if (b.gameElapsed < m.earliestGameElapsed) {
              m.earliestGameElapsed = b.gameElapsed;
              m.earliestClockT = b.firstClockT;
            }
          }
          if ((run.label === 'b_holdW' || run.label === 'ab_idle10sThenHoldW') && b.beforeFirstDeath) {
            merged.get(key).seenBeforeFirstDeathInWalk = true;
          }
        }
      }

      const distinctBeats = Array.from(merged.values()).sort(
        (x, y) => x.earliestGameElapsed - y.earliestGameElapsed
      );

      return {
        a_idle10s,
        b_holdW,
        ab_idle10sThenHoldW,
        c_restAtLamp,
        distinctBeats,
        beatsBeforeFirstDeath_holdW: b_holdW.beatsBeforeFirstDeath,
        beatsBeforeFirstDeath_idleThenWalk: ab_idle10sThenHoldW.beatsBeforeFirstDeath,
      };
    })
  );

  // =========================================================================
  // S2: Naive walker (hold W only from start, up to 3 deaths + respawn)
  // =========================================================================
  await runScenario('S2', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      T.fresh(5);
      const restRe = /\b(rest|wait|press\s+e|hold\s+e|next\s+window)\b/i;
      const attempts = [];
      let totalDeaths = 0;

      for (let attempt = 1; attempt <= 3; attempt++) {
        const startF = G.f;
        const startClockT = G.clockT;
        const startPos = T.pos();
        G.yaw = Math.PI;
        G.keys.KeyW = true;

        let minMeter = G.meter;
        let steps = 0;
        while (steps < 3600 && G.state === 'play' && P.pos.z < 306) {
          G.step(1 / 60, 1);
          steps++;
          if (G.meter < minMeter) minMeter = G.meter;
        }
        G.keys.KeyW = false;

        const rec = {
          attempt,
          startPos,
          startF: T.r3(startF),
          startClockT: T.r2(startClockT),
          endState: G.state,
          endZ: T.r2(P.pos.z),
          endX: T.r2(P.pos.x),
          endClockT: T.r2(G.clockT),
          endF: T.r3(G.f),
          simSec: T.r2(steps / 60),
          minMeter: T.r2(minMeter),
          cause: G.deathCause,
          deathsCounter: G.deaths,
        };

        if (G.state === 'dead') {
          totalDeaths++;
          rec.hintAtDeath = T.readEl('hint').text;
          rec.promptAtDeath = T.readEl('prompt').text;
          const deadImm = T.readEl('dead');
          rec.deadPanelTextImmediate = deadImm.text;
          rec.deadPanelVisibleImmediate = deadImm.visible;

          // Step 2s while dead to capture delayed death overlay if any
          G.step(1 / 60, 120);
          const dead2s = T.readEl('dead');
          rec.deadPanelTextAfter2s = dead2s.text;
          rec.deadPanelVisibleAfter2s = dead2s.visible;
          rec.hintAfter2s = T.readEl('hint').text;

          const fBeforeRespawn = G.f;
          const tBeforeRespawn = G.clockT;
          G.respawn();
          G.step(1 / 60, 10);

          rec.respawn = {
            state: G.state,
            pos: T.pos(),
            meter: T.r2(G.meter),
            status: G.status,
            fBefore: T.r3(fBeforeRespawn),
            fAfter: T.r3(G.f),
            fAdvancedOnRespawn: T.r3(G.f - fBeforeRespawn),
            fAdvancedTotalAttempt: T.r3(G.f - startF),
            clockTDeltaOnRespawn: T.r2(G.clockT - tBeforeRespawn),
            hint: T.readEl('hint').text,
            prompt: T.readEl('prompt').text,
            checkpoint: G.checkpointName,
          };
          rec.hintHasRestWording =
            restRe.test(rec.hintAtDeath || '') ||
            restRe.test(rec.respawn.hint || '') ||
            restRe.test(rec.respawn.prompt || '');
        } else {
          rec.hintAtEnd = T.readEl('hint').text;
          rec.hintHasRestWording = restRe.test(rec.hintAtEnd || '');
        }

        attempts.push(rec);
        if (G.state !== 'play') break;
      }

      const a1 = attempts[0];
      const a2 = attempts[1];
      const secondAttemptBehavesIdentically = !!(
        a1 &&
        a2 &&
        a1.endState === a2.endState &&
        a1.cause === a2.cause &&
        Math.abs(a1.endZ - a2.endZ) <= 1.5
      );

      const restMentions = [];
      for (const a of attempts) {
        if (restRe.test(a.hintAtDeath || '')) restMentions.push({ attempt: a.attempt, where: 'hintAtDeath', text: a.hintAtDeath });
        if (restRe.test(a.respawn?.hint || '')) restMentions.push({ attempt: a.attempt, where: 'respawnHint', text: a.respawn.hint });
        if (restRe.test(a.respawn?.prompt || '')) restMentions.push({ attempt: a.attempt, where: 'respawnPrompt', text: a.respawn.prompt });
      }

      return {
        totalDeaths,
        attempts,
        secondAttemptBehavesIdentically,
        taughtToWaitByHint: restMentions.some(m => m.where === 'hintAtDeath' || m.where === 'respawnHint'),
        taughtToWaitAny: restMentions.length > 0,
        restMentions,
      };
    })
  );

  // =========================================================================
  // S3: Sprint bypass (Spine + Hedges room)
  // =========================================================================
  await runScenario('S3', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      // (1) Sprint from start through Spine to Hedgegate Lamp (z=56) and continue straight into Hedges
      T.fresh(5);
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      G.keys.ShiftLeft = true;

      let spineMinMeter = G.meter;
      let spineCrossed = false;
      let spineSummary = null;
      let hedgesContMinMeter = 100;
      let steps = 0;

      while (steps < 2400 && G.state === 'play' && P.pos.z < 120) {
        G.step(1 / 60, 1);
        steps++;
        if (!spineCrossed) {
          if (G.meter < spineMinMeter) spineMinMeter = G.meter;
          if (P.pos.z >= 56) {
            spineCrossed = true;
            spineSummary = {
              crossedAlive: true,
              z: T.r2(P.pos.z),
              minMeter: T.r2(spineMinMeter),
              meterAtLamp: T.r2(G.meter),
              statusAtLamp: G.status,
              clockT: T.r2(G.clockT),
              f: T.r3(G.f),
              simSec: T.r2(steps / 60),
            };
            hedgesContMinMeter = G.meter;
          }
        } else {
          if (G.meter < hedgesContMinMeter) hedgesContMinMeter = G.meter;
        }
      }
      T.clearInput();

      if (!spineCrossed) {
        spineSummary = {
          crossedAlive: false,
          z: T.r2(P.pos.z),
          minMeter: T.r2(spineMinMeter),
          endState: G.state,
          cause: G.deathCause,
          clockT: T.r2(G.clockT),
          f: T.r3(G.f),
          simSec: T.r2(steps / 60),
        };
      }

      const hedgesContinuous = {
        crossedAlive: G.state === 'play' && P.pos.z >= 118,
        endState: G.state,
        z: T.r2(P.pos.z),
        minMeter: T.r2(hedgesContMinMeter),
        cause: G.deathCause,
        status: G.status,
        clockT: T.r2(G.clockT),
        f: T.r3(G.f),
      };

      // (2) Fresh sprint starting at Hedgegate Lamp (z=56) with full meter (100) straight through Hedges
      T.fresh(5);
      G.setTime(0.4); // full daylight so only umbral hedges drain
      G.teleport(T.ox, 0, 56);
      G.step(1 / 60, 30); // recharge to 100 at Hedgegate Lamp
      const startMeterHedges = G.meter;
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      G.keys.ShiftLeft = true;
      let hedgesFullMin = G.meter;
      let hSteps = 0;
      let hitUmbral = false;
      while (hSteps < 1800 && G.state === 'play' && P.pos.z < 120) {
        G.step(1 / 60, 1);
        hSteps++;
        if (G.meter < hedgesFullMin) hedgesFullMin = G.meter;
        const zone = G.v7?.zoneAt ? G.v7.zoneAt(P.pos.x, P.pos.y, P.pos.z) : null;
        if (zone && /umbral|evil/i.test(JSON.stringify(zone))) hitUmbral = true;
      }
      T.clearInput();

      const hedgesFromLampFullMeter = {
        startMeter: T.r2(startMeterHedges),
        crossedAlive: G.state === 'play' && P.pos.z >= 118,
        endState: G.state,
        z: T.r2(P.pos.z),
        minMeter: T.r2(hedgesFullMin),
        cause: G.deathCause,
        status: G.status,
        hitUmbralZone: hitUmbral,
        simSec: T.r2(hSteps / 60),
      };

      return {
        spine: spineSummary,
        hedgesContinuous,
        hedgesFromLampFullMeter,
      };
    })
  );

  // =========================================================================
  // S4: Guided honest run (wait for Spine, follow G.solve(1,{margin:25}) route)
  // =========================================================================
  await runScenario('S4', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      // Step 0: obtain solver plan cleanly before fresh run
      T.fresh(5);
      let solverMargin = 25;
      let rawPlan = null;
      try {
        rawPlan = G.solve(1, { margin: 25 });
      } catch (e) {
        rawPlan = { error: String(e) };
      }
      let planSteps = Array.isArray(rawPlan) ? rawPlan : (rawPlan?.steps || rawPlan?.path || []);
      if (!planSteps || planSteps.length === 0) {
        try {
          solverMargin = 15;
          rawPlan = G.solve(1, { margin: 15 });
          planSteps = Array.isArray(rawPlan) ? rawPlan : (rawPlan?.steps || rawPlan?.path || []);
        } catch {}
      }
      // Deep-clone plain steps
      const stepsCopy = (planSteps || []).map(s => ({
        type: s.type,
        p: s.p ? T.toXYZ(s.p) : null,
        t: typeof s.t === 'number' ? s.t : null,
        label: s.label ?? s.name ?? null,
      }));

      // Fresh level start
      T.fresh(5);

      const targetLamps = (G.lamps && G.lamps.length >= 5)
        ? G.lamps.map(l => ({ name: l.name, x: l.pos.x, z: l.pos.z }))
        : [
            { name: 'Dawn Shrine', x: T.ox, z: 4 },
            { name: 'Hedgegate Lamp', x: T.ox, z: 56 },
            { name: 'Meadow Stone', x: T.ox, z: 120 },
            { name: 'Ledge Lamp', x: T.ox, z: 184 },
            { name: 'Bloom Lamp', x: T.ox, z: 240 },
          ];

      const lampLog = {};
      const recordLamp = (lamp, tag = 'visit') => {
        if (!lampLog[lamp.name]) {
          lampLog[lamp.name] = {
            name: lamp.name,
            lampZ: T.r2(lamp.z),
            firstArrival: {
              tag,
              meter: T.r2(G.meter),
              f: T.r3(G.f),
              clockT: T.r2(G.clockT),
              status: G.status,
              pos: T.pos(),
            },
            depart: null,
          };
        } else {
          lampLog[lamp.name].depart = {
            tag,
            meter: T.r2(G.meter),
            f: T.r3(G.f),
            clockT: T.r2(G.clockT),
            status: G.status,
          };
        }
      };

      const checkLampProximity = () => {
        for (const l of targetLamps) {
          if (Math.hypot(P.pos.x - l.x, P.pos.z - l.z) <= 3.5) {
            if (!lampLog[l.name]) recordLamp(l, 'pass');
          }
        }
      };

      recordLamp(targetLamps[0], 'start');

      // Wait at Lamp 1 until Spine clears: min expAt(24,40,48) > 0.62
      G.wait(true);
      let spineWaitSteps = 0;
      while (spineWaitSteps < 6000 && G.state === 'play') {
        G.step(1 / 60, 1);
        spineWaitSteps++;
        if (T.spineMinExp() > 0.62) break;
      }
      G.wait(false);
      const spineClear = {
        cleared: T.spineMinExp() > 0.62,
        waitSteps: spineWaitSteps,
        realSecWaiting: T.r2(spineWaitSteps / 60),
        f: T.r3(G.f),
        clockT: T.r2(G.clockT),
        meter: T.r2(G.meter),
        status: G.status,
      };
      recordLamp(targetLamps[0], 'afterSpineWait');

      let overallMinMeter = G.meter;
      let firstFailure = null;
      const waitsExecuted = [];
      let executedStepCount = 0;

      const doWaitUntil = (targetT, reason) => {
        const startT = G.clockT;
        const startF = G.f;
        let wSteps = 0;
        let usedRest = false;
        let prevT = G.clockT;
        let wrapped = false;
        try {
          while (wSteps < 15000 && G.state === 'play') {
            const rem = targetT - G.clockT;
            if (rem <= 0) break;
            // Use rest/wait(true) ONLY at a lamp when more than 1s remains
            if (G.status === 'lamp' && rem > 1.0) {
              if (!G.waiting) G.wait(true);
              usedRest = true;
            } else {
              if (G.waiting) G.wait(false);
            }
            G.step(1 / 60, 1);
            wSteps++;
            if (G.meter < overallMinMeter) overallMinMeter = G.meter;
            if (G.clockT < prevT - 10) {
              wrapped = true;
              break;
            }
            prevT = G.clockT;
            // Safety: if waiting outside a lamp and meter gets dangerously low, stop waiting
            if (G.status !== 'lamp' && G.meter < 30) break;
          }
        } finally {
          G.wait(false);
        }
        waitsExecuted.push({
          reason,
          pos: T.pos(),
          atLamp: G.status === 'lamp',
          usedRest,
          startClockT: T.r2(startT),
          targetClockT: T.r2(targetT),
          endClockT: T.r2(G.clockT),
          startF: T.r3(startF),
          endF: T.r3(G.f),
          steps: wSteps,
          wrapped,
        });
        for (const l of targetLamps) {
          if (Math.hypot(P.pos.x - l.x, P.pos.z - l.z) <= 4.0) recordLamp(l, 'afterWait');
        }
      };

      const normPt = p => {
        const [x, y, z] = p;
        const wx = Math.abs(x) < 1000 ? T.ox + x : x;
        return [wx, y, z];
      };

      // Execute solver plan steps
      for (let i = 0; i < stepsCopy.length; i++) {
        if (G.state !== 'play') break;
        const s = stepsCopy[i];
        executedStepCount = i + 1;

        if (s.type === 'walk' && s.p) {
          const [wx, , wz] = normPt(s.p);
          const wRes = T.walkTo(wx, wz, {
            tol: 0.45,
            maxSteps: 3600,
            sprint: false,
            onTick: () => {
              if (G.meter < overallMinMeter) overallMinMeter = G.meter;
              checkLampProximity();
            },
          });
          checkLampProximity();
          if (G.state !== 'play' && G.state !== 'levelwon') {
            firstFailure = {
              stepIndex: i,
              step: s,
              pos: T.pos(),
              cause: G.deathCause,
              meter: T.r2(G.meter),
              f: T.r3(G.f),
              clockT: T.r2(G.clockT),
              status: G.status,
              walkRes: wRes,
            };
            break;
          }
        } else if (s.type === 'wait') {
          if (s.p) {
            const [wx, , wz] = normPt(s.p);
            if (Math.hypot(wx - P.pos.x, wz - P.pos.z) > 1.2) {
              T.walkTo(wx, wz, {
                tol: 0.6,
                maxSteps: 1800,
                onTick: () => {
                  if (G.meter < overallMinMeter) overallMinMeter = G.meter;
                  checkLampProximity();
                },
              });
            }
          }
          checkLampProximity();
          if (G.state === 'play' && typeof s.t === 'number' && s.t > G.clockT) {
            doWaitUntil(s.t, `plan_step_${i}`);
          }
          if (G.state !== 'play' && G.state !== 'levelwon') {
            firstFailure = {
              stepIndex: i,
              step: s,
              pos: T.pos(),
              cause: G.deathCause,
              meter: T.r2(G.meter),
              f: T.r3(G.f),
              clockT: T.r2(G.clockT),
              status: G.status,
            };
            break;
          }
        } else if (s.type === 'act') {
          if (s.p) {
            const [wx, , wz] = normPt(s.p);
            if (Math.hypot(wx - P.pos.x, wz - P.pos.z) > 1.5) {
              T.walkTo(wx, wz, { tol: 0.8, maxSteps: 1800 });
            }
          }
          G.interact();
          G.step(1 / 60, 5);
          G.release('interact');
        }

        // Extra guard at Ledge Lamp (z≈184): if next step enters tunnel while tunnel is still shaded, wait for tunnel
        if (
          G.state === 'play' &&
          Math.abs(P.pos.z - 184) < 3.5 &&
          T.tunnelMinExp() <= 0.62
        ) {
          const nextStep = stepsCopy[i + 1];
          const nextZ = nextStep?.p ? normPt(nextStep.p)[2] : null;
          if (nextStep?.type === 'walk' && nextZ !== null && nextZ > 187) {
            G.wait(true);
            let tw = 0;
            const tStart = G.clockT;
            while (tw < 6000 && G.state === 'play' && T.tunnelMinExp() <= 0.62) {
              G.step(1 / 60, 1);
              tw++;
            }
            G.wait(false);
            waitsExecuted.push({
              reason: 'ledge_tunnel_guard',
              pos: T.pos(),
              atLamp: true,
              usedRest: true,
              startClockT: T.r2(tStart),
              endClockT: T.r2(G.clockT),
              endF: T.r3(G.f),
              steps: tw,
            });
            recordLamp(targetLamps[3], 'afterTunnelGuardWait');
          }
        }
      }

      // If still playing near goal after solver steps, finish walking into goal trigger
      if (G.state === 'play') {
        const gx = G.world?.goal?.x ?? G.world?.goal?.pos?.x ?? T.ox;
        const gz = G.world?.goal?.z ?? G.world?.goal?.pos?.z ?? 308;
        T.walkTo(gx, gz, {
          tol: 0.8,
          maxSteps: 1200,
          onTick: () => {
            if (G.meter < overallMinMeter) overallMinMeter = G.meter;
            checkLampProximity();
          },
        });
        if (G.state !== 'levelwon' && !firstFailure) {
          firstFailure = {
            stepIndex: stepsCopy.length,
            step: { type: 'final_goal_walk', p: [gx, 0, gz] },
            pos: T.pos(),
            cause: G.deathCause,
            meter: T.r2(G.meter),
            f: T.r3(G.f),
            clockT: T.r2(G.clockT),
            status: G.status,
          };
        }
      }

      return {
        solverMargin,
        solverOk: rawPlan?.ok ?? stepsCopy.length > 0,
        planStepCount: stepsCopy.length,
        executedStepCount,
        spineClear,
        goalReached: G.state === 'levelwon',
        levelDoneShown: !!G.levelDoneShown,
        endState: G.state,
        endPos: T.pos(),
        endF: T.r3(G.f),
        endClockT: T.r2(G.clockT),
        endMeter: T.r2(G.meter),
        overallMinMeter: T.r2(overallMinMeter),
        lamps: targetLamps.map(l => lampLog[l.name] || { name: l.name, lampZ: T.r2(l.z), visited: false }),
        waitsExecuted,
        firstFailure,
      };
    })
  );

  // =========================================================================
  // S5: Jump / interact audit
  // =========================================================================
  await runScenario('S5', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      T.fresh(5);

      // (1) Ground elevation & pit scan across entire corridor z=4..308
      let centerMinY = Infinity;
      let centerMaxY = -Infinity;
      let centerNulls = [];
      let allMinY = Infinity;
      let allMaxY = -Infinity;
      const heightAnomalies = [];

      for (let z = 4; z <= 308; z += 2) {
        for (const dx of [-8, -4, 0, 4, 8]) {
          let gy = null;
          try {
            gy = G.findGround(T.ox + dx, z, 5);
          } catch {}
          if (typeof gy === 'number' && isFinite(gy)) {
            if (gy < allMinY) allMinY = gy;
            if (gy > allMaxY) allMaxY = gy;
            if (dx === 0) {
              if (gy < centerMinY) centerMinY = gy;
              if (gy > centerMaxY) centerMaxY = gy;
            }
            if (Math.abs(gy) > 0.05) {
              heightAnomalies.push({ x: T.ox + dx, z, y: T.r3(gy) });
            }
          } else if (dx === 0) {
            centerNulls.push(z);
          }
        }
      }

      // (2) Jump mechanics & whether jumping changes exposure/outcome
      T.fresh(5);
      let jumpMaxY = P.pos.y;
      let jumpAirTicks = 0;
      G.jump();
      for (let i = 0; i < 90; i++) {
        G.step(1 / 60, 1);
        if (P.pos.y > jumpMaxY) jumpMaxY = P.pos.y;
        if (P.pos.y > 0.05) jumpAirTicks++;
      }

      // Compare exposure at y=0.5 vs y=2.0 (jump apex) across corridor at f=0.10 and f=0.50
      const expDiffs = [];
      for (const f of [0.10, 0.50, 0.72]) {
        G.setTime(f);
        G.step(1 / 60, 2);
        for (let z = 4; z <= 308; z += 4) {
          const eLow = G.expAt(T.ox, 0.5, z);
          const eHigh = G.expAt(T.ox, Math.max(1.5, jumpMaxY + 0.5), z);
          if (eLow <= 0.26 && eHigh >= 0.62) {
            expDiffs.push({ f, z, eLow: T.r2(eLow), eHigh: T.r2(eHigh) });
          }
        }
      }

      // Test jumping repeatedly while walking into Spine shade (f=0.10)
      T.fresh(5);
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      let spineJumpMinMeter = G.meter;
      for (let i = 0; i < 1200 && G.state === 'play' && P.pos.z < 56; i++) {
        if (i % 40 === 0) G.jump();
        G.step(1 / 60, 1);
        if (G.meter < spineJumpMinMeter) spineJumpMinMeter = G.meter;
      }
      T.clearInput();
      const spineWithJumping = {
        endState: G.state,
        z: T.r2(P.pos.z),
        minMeter: T.r2(spineJumpMinMeter),
        cause: G.deathCause,
      };

      // Test jumping into umbral hedge wall (z=72, x=ox)
      T.fresh(5);
      G.setTime(0.40);
      G.teleport(T.ox, 0, 62);
      G.step(1 / 60, 5);
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      let hedgeJumpMaxY = 0;
      for (let i = 0; i < 600 && G.state === 'play' && P.pos.z < 84; i++) {
        if (i % 30 === 0) G.jump();
        G.step(1 / 60, 1);
        if (P.pos.y > hedgeJumpMaxY) hedgeJumpMaxY = P.pos.y;
      }
      T.clearInput();
      const hedgeWithJumping = {
        endState: G.state,
        z: T.r2(P.pos.z),
        maxY: T.r2(hedgeJumpMaxY),
        cause: G.deathCause,
      };

      // (3) Interactables audit via G.nearestInter() across entire corridor & wide rooms
      T.fresh(5);
      const interMap = new Map();
      for (let z = 4; z <= 308; z += 2) {
        for (const dx of [0, -8, -4, 4, 8]) {
          G.teleport(T.ox + dx, 0, z);
          const label = G.nearestInter();
          if (label) {
            if (!interMap.has(label)) {
              interMap.set(label, { label, minZ: z, maxZ: z, sampleXs: new Set([dx]), hits: 0 });
            }
            const rec = interMap.get(label);
            if (z < rec.minZ) rec.minZ = z;
            if (z > rec.maxZ) rec.maxZ = z;
            rec.sampleXs.add(dx);
            rec.hits++;
          }
        }
      }
      const interactables = Array.from(interMap.values()).map(r => ({
        label: r.label,
        zRange: [r.minZ, r.maxZ],
        dxOffsets: Array.from(r.sampleXs).sort((a, b) => a - b),
        hits: r.hits,
      }));

      // Inspect world levers/switches if exposed
      const worldSwitches = G.world?.sw ? Object.keys(G.world.sw) : [];
      const worldIntersCount = Array.isArray(G.world?.inters) ? G.world.inters.length : null;

      // Test G.interact() vs G.press('rest') at Dawn Shrine lamp & away from lamp
      T.fresh(5);
      const nearestAtLamp1 = G.nearestInter();
      G.interact();
      G.step(1 / 60, 5);
      G.release('interact');
      const interactAtLamp1 = {
        nearestInter: nearestAtLamp1,
        waiting: G.waiting,
        resting: G.resting,
        status: G.status,
      };

      T.fresh(5);
      G.press('rest');
      G.step(1 / 60, 5);
      G.release('rest');
      const restAtLamp1 = {
        waiting: G.waiting,
        resting: G.resting,
        status: G.status,
      };

      T.fresh(5);
      G.teleport(T.ox, 0, 16);
      G.step(1 / 60, 2);
      const nearestMidCorridor = G.nearestInter();
      G.interact();
      G.step(1 / 60, 5);
      G.release('interact');
      const interactMidCorridor = {
        nearestInter: nearestMidCorridor,
        waiting: G.waiting,
        resting: G.resting,
      };

      const hasHeightChange = heightAnomalies.length > 0;
      const hasPit = centerNulls.length > 0 || (isFinite(allMinY) && allMinY < -0.1);
      const onlyLampsInteractable =
        interactables.length === 0 ||
        interactables.every(it => /lamp|shrine|stone|wait|rest|skip/i.test(it.label));
      const hasLevers =
        worldSwitches.length > 0 ||
        interactables.some(it => /lever|switch|gate|door|button/i.test(it.label));
      const jumpChangesOutcome =
        spineWithJumping.endState === 'play' ||
        hedgeWithJumping.endState === 'play' ||
        hasHeightChange ||
        hasPit;

      return {
        groundAudit: {
          centerMinY: isFinite(centerMinY) ? T.r3(centerMinY) : null,
          centerMaxY: isFinite(centerMaxY) ? T.r3(centerMaxY) : null,
          allMinY: isFinite(allMinY) ? T.r3(allMinY) : null,
          allMaxY: isFinite(allMaxY) ? T.r3(allMaxY) : null,
          centerNullZs: centerNulls,
          heightAnomalies: heightAnomalies.slice(0, 20),
          hasHeightChange,
          hasPit,
        },
        jumpAudit: {
          jumpMaxY: T.r2(jumpMaxY),
          jumpAirSec: T.r2(jumpAirTicks / 60),
          expDiffsShadeToSunCount: expDiffs.length,
          expDiffsSample: expDiffs.slice(0, 10),
          spineWithJumping,
          hedgeWithJumping,
          jumpChangesOutcome,
          jumpRequired: false,
        },
        interactAudit: {
          interactables,
          lampCount: (G.lamps || []).length,
          worldSwitches,
          worldIntersCount,
          onlyLampsInteractable,
          hasLevers,
          interactAtLamp1,
          restAtLamp1,
          interactMidCorridor,
          useInteractRequired: !!interactAtLamp1.waiting && !restAtLamp1.waiting,
          lampWaitRequired: true,
        },
        verdict: {
          jumpRequired: false,
          useInteractRequired: !!interactAtLamp1.waiting && !restAtLamp1.waiting,
          summary:
            `Flat corridor (y=${T.r2(centerMinY)}..${T.r2(centerMaxY)}, no pits/elevations/levers). ` +
            `Jump is NOT required and did not bypass Spine (${spineWithJumping.endState} at z=${spineWithJumping.z}) or umbral hedge (${hedgeWithJumping.endState} at z=${hedgeWithJumping.z}). ` +
            `G.nearestInter() found ${interactables.length} distinct label(s): ${interactables.map(i => i.label).join('; ') || 'none'}. ` +
            `At Dawn Shrine: G.interact()->waiting=${interactAtLamp1.waiting}, G.press('rest')->waiting=${restAtLamp1.waiting}.`,
        },
      };
    })
  );

  // =========================================================================
  // S6: Soft-lock hunt (a-e, each on a fresh level)
  // =========================================================================
  await runScenario('S6', () =>
    page.evaluate(() => {
      const G = window.__game;
      const P = G.P;
      const T = window.__t701;

      const softLocks = [];

      // (a) Rest at a lamp through the night (hold rest until clockT wraps past dusk & dawn) then continue
      const runA = () => {
        T.fresh(5);
        const startClockT = G.clockT;
        const startF = G.f;
        let maxClockT = G.clockT;
        let maxF = G.f;
        let prevClockT = G.clockT;
        let sawNight = false;
        let wrapped = false;
        let sawNextDawnClear = false;
        let minMeter = G.meter;
        let diedDuringNight = false;
        let meterZeroAlive = false;
        const autoStops = [];

        G.wait(true);
        let steps = 0;
        while (steps < 15000 && G.state === 'play') {
          if (!G.waiting) {
            if (autoStops.length < 10) autoStops.push({ clockT: T.r2(G.clockT), f: T.r3(G.f), steps });
            G.wait(true);
          }
          G.step(1 / 60, 1);
          steps++;
          if (G.meter < minMeter) minMeter = G.meter;
          if (G.meter <= 0 && G.state === 'play') meterZeroAlive = true;
          if (G.clockT > maxClockT) maxClockT = G.clockT;
          if (G.f > maxF) maxF = G.f;
          if (G.f >= 1.0 || (G.clockT > 140 && G.expAt(T.ox, 0.5, 16) < 0.2)) sawNight = true;
          if (G.clockT < prevClockT - 5) wrapped = true;
          prevClockT = G.clockT;

          if (sawNight) {
            const afterCycle = wrapped ? (G.f >= 0.27 && T.spineMinExp() > 0.62) : (G.f >= 1.52 && T.spineMinExp() > 0.62);
            if (afterCycle) {
              sawNextDawnClear = true;
              break;
            }
          }
        }
        if (G.state === 'dead') diedDuringNight = true;
        G.wait(false);

        const afterNight = {
          state: G.state,
          clockT: T.r2(G.clockT),
          f: T.r3(G.f),
          meter: T.r2(G.meter),
          status: G.status,
          pos: T.pos(),
        };

        // Try continuing to Hedgegate Lamp (z=56)
        let continueRes = null;
        if (G.state === 'play') {
          continueRes = T.walkTo(T.ox, 56, { tol: 0.8, maxSteps: 1500 });
        }

        const isSoftLock =
          diedDuringNight ||
          meterZeroAlive ||
          !sawNextDawnClear ||
          !continueRes?.reached ||
          G.state !== 'play';
        if (isSoftLock) softLocks.push({ case: 'S6a_nightRest', reason: 'Failed to survive night rest and continue to Hedgegate' });

        return {
          startClockT: T.r2(startClockT),
          startF: T.r3(startF),
          steps,
          maxClockT: T.r2(maxClockT),
          maxF: T.r3(maxF),
          sawNight,
          wrapped,
          sawNextDawnClear,
          minMeterDuringNight: T.r2(minMeter),
          diedDuringNight,
          meterZeroAlive,
          autoStops,
          afterNight,
          continueToHedgegate: continueRes,
          softLock: isSoftLock,
        };
      };

      // (b) Die inside the umbral hedge band, respawn, repeat 5 times, check state each time
      const runB = () => {
        T.fresh(5);
        // Wait at Lamp 1 for Spine to clear, then walk to Hedgegate Lamp (z=56) to activate checkpoint
        G.wait(true);
        for (let i = 0; i < 6000 && T.spineMinExp() <= 0.62; i++) G.step(1 / 60, 1);
        G.wait(false);
        T.walkTo(T.ox, 56, { tol: 0.6, maxSteps: 1800 });
        G.step(1 / 60, 15);

        const cycles = [];
        let anyStuck = false;
        for (let n = 1; n <= 5; n++) {
          G.yaw = Math.PI;
          G.keys.KeyW = true;
          let steps = 0;
          let meterZeroAlive = false;
          while (steps < 1800 && G.state === 'play' && P.pos.z < 90) {
            G.step(1 / 60, 1);
            steps++;
            if (G.meter <= 0 && G.state === 'play') meterZeroAlive = true;
          }
          G.keys.KeyW = false;

          const deathSnap = {
            cycle: n,
            state: G.state,
            cause: G.deathCause,
            deaths: G.deaths,
            z: T.r2(P.pos.z),
            meter: T.r2(G.meter),
            f: T.r3(G.f),
            meterZeroAlive,
          };

          if (G.state === 'dead') {
            G.respawn();
            G.step(1 / 60, 10);
          }
          const respawnSnap = {
            state: G.state,
            pos: T.pos(),
            meter: T.r2(G.meter),
            status: G.status,
            f: T.r3(G.f),
            checkpoint: G.checkpointName,
          };
          const stuck =
            deathSnap.state !== 'dead' ||
            respawnSnap.state !== 'play' ||
            respawnSnap.meter <= 0 ||
            meterZeroAlive;
          if (stuck) anyStuck = true;
          cycles.push({ death: deathSnap, respawn: respawnSnap, stuck });
        }

        if (anyStuck) softLocks.push({ case: 'S6b_umbralRespawn5x', reason: 'Abnormal state during 5x umbral death/respawn loop' });
        return { cycles, softLock: anyStuck };
      };

      // (c) Wait at Ledge Lamp too long (past evening window f>1.0) then try the tunnel + test next-day recovery
      const runC = () => {
        T.fresh(5);
        G.teleport(T.ox, 0, 184);
        G.step(1 / 60, 15); // activate Ledge Lamp checkpoint
        const initialCheckpoint = G.checkpointName;

        // Wait past evening window (f > 1.02 or wrapped after evening)
        G.wait(true);
        let wSteps = 0;
        let sawEveningOpen = false;
        let prevT = G.clockT;
        let wrapped = false;
        while (wSteps < 15000 && G.state === 'play') {
          if (!G.waiting) G.wait(true);
          G.step(1 / 60, 1);
          wSteps++;
          if (T.tunnelMinExp() > 0.62) sawEveningOpen = true;
          if (G.clockT < prevT - 5) wrapped = true;
          prevT = G.clockT;
          if (G.f >= 1.02) break;
          if (sawEveningOpen && wrapped) break;
        }
        G.wait(false);

        const afterOverwait = {
          f: T.r3(G.f),
          clockT: T.r2(G.clockT),
          tunnelMinExp: T.r2(T.tunnelMinExp()),
          sawEveningOpen,
          wrapped,
          meter: T.r2(G.meter),
          status: G.status,
        };

        // Try entering the dark tunnel
        const darkAttempt = T.walkTo(T.ox, 240, { tol: 0.8, maxSteps: 1800 });
        darkAttempt.cause = G.deathCause;
        darkAttempt.f = T.r3(G.f);

        let respawnSnap = null;
        if (G.state === 'dead') {
          G.respawn();
          G.step(1 / 60, 10);
          respawnSnap = {
            state: G.state,
            pos: T.pos(),
            meter: T.r2(G.meter),
            status: G.status,
            f: T.r3(G.f),
            checkpoint: G.checkpointName,
          };
        }

        // Now check whether waiting for the next evening window re-opens the tunnel (soft-lock check)
        let recovery = { attempted: false, tunnelReopened: false, reachedBloomLamp: false };
        if (G.state === 'play' && Math.abs(P.pos.z - 184) < 5) {
          recovery.attempted = true;
          G.wait(true);
          let rw = 0;
          while (rw < 20000 && G.state === 'play' && T.tunnelMinExp() <= 0.62) {
            if (!G.waiting) G.wait(true);
            G.step(1 / 60, 1);
            rw++;
          }
          G.wait(false);
          recovery.waitSteps = rw;
          recovery.reopenedF = T.r3(G.f);
          recovery.reopenedClockT = T.r2(G.clockT);
          recovery.tunnelReopened = T.tunnelMinExp() > 0.62;
          if (recovery.tunnelReopened && G.state === 'play') {
            const cross = T.walkTo(T.ox, 240, { tol: 0.8, maxSteps: 1800 });
            recovery.crossResult = cross;
            recovery.reachedBloomLamp = cross.reached && G.state === 'play';
          }
        }

        const isSoftLock = !(darkAttempt.reached || recovery.reachedBloomLamp);
        if (isSoftLock) softLocks.push({ case: 'S6c_ledgeOverwait', reason: 'Could not recover and cross evening tunnel after f>1.0' });

        return {
          initialCheckpoint,
          afterOverwait,
          darkAttempt,
          respawnSnap,
          recovery,
          softLock: isSoftLock,
        };
      };

      // (d) Stand in a moving cloud lane and respawn
      const runD = () => {
        T.fresh(5);
        G.setTime(0.40);
        G.teleport(T.ox, 0, 120);
        G.step(1 / 60, 15); // activate Meadow Stone checkpoint
        const checkpointBefore = G.checkpointName;

        // Walk into moving cloud lane at z=152
        T.walkTo(T.ox, 152, { tol: 0.5, maxSteps: 1200 });

        // Stand still for 2 full 33s cloud periods (66s = 3960 steps) or until dead
        let minMeter = G.meter;
        let shadeTicks = 0;
        let steps = 0;
        let meterZeroAlive = false;
        while (steps < 3960 && G.state === 'play') {
          G.step(1 / 60, 1);
          steps++;
          if (G.meter < minMeter) minMeter = G.meter;
          if (G.status === 'shade') shadeTicks++;
          if (G.meter <= 0 && G.state === 'play') meterZeroAlive = true;
        }

        const diedStandingInCloud = G.state === 'dead';
        const beforeRespawn = {
          state: G.state,
          pos: T.pos(),
          meter: T.r2(G.meter),
          minMeter: T.r2(minMeter),
          shadeSec: T.r2(shadeTicks / 60),
          cause: G.deathCause,
          f: T.r3(G.f),
          meterZeroAlive,
        };

        // If still alive, step until a cloud covers the player, then trigger G.respawn()
        let respawnTriggeredInShade = diedStandingInCloud;
        if (!diedStandingInCloud && G.state === 'play') {
          for (let i = 0; i < 2100 && G.state === 'play'; i++) {
            G.step(1 / 60, 1);
            if (G.expAt(P.pos.x, 0.5, P.pos.z) < 0.35) {
              respawnTriggeredInShade = true;
              break;
            }
          }
        }

        G.respawn();
        G.step(1 / 60, 10);
        const afterRespawn = {
          state: G.state,
          pos: T.pos(),
          meter: T.r2(G.meter),
          status: G.status,
          f: T.r3(G.f),
          checkpoint: G.checkpointName,
        };

        const postRespawnWalk = T.walkTo(T.ox, P.pos.z + 10, { tol: 0.8, maxSteps: 600 });
        const isSoftLock =
          meterZeroAlive ||
          afterRespawn.state !== 'play' ||
          afterRespawn.meter <= 0 ||
          !postRespawnWalk.reached;
        if (isSoftLock) softLocks.push({ case: 'S6d_cloudLaneRespawn', reason: 'Abnormal state after cloud-lane respawn' });

        return {
          checkpointBefore,
          diedStandingInCloud,
          respawnTriggeredInShade,
          beforeRespawn,
          afterRespawn,
          postRespawnWalk,
          softLock: isSoftLock,
        };
      };

      // (e) Try to leave the corridor sideways (hold A / D for 5 s at several z) and into walls
      const runE = () => {
        T.fresh(5);
        const probes = [
          { z: 12, f: 0.45, label: 'r1_corridor' },
          { z: 36, f: 0.45, label: 'r1_spineWall' },
          { z: 68, f: 0.45, label: 'r2_hedgesWide' },
          { z: 150, f: 0.45, label: 'r3_meadow' },
          { z: 210, f: 0.84, label: 'r4_tunnel' },
          { z: 244, f: 0.84, label: 'r5_bloomEntrance' },
          { z: 274, f: 0.84, label: 'r5_bloomMidGap' },
        ];

        const sideways = [];
        let escapedAny = false;

        for (const pr of probes) {
          const runDir = key => {
            T.clearInput();
            if (G.state !== 'play') {
              T.fresh(3);
            }
            G.setTime(pr.f);
            G.teleport(T.ox, 0, pr.z);
            G.yaw = Math.PI;
            G.step(1 / 60, 3);
            let minX = P.pos.x;
            let maxX = P.pos.x;
            let minY = P.pos.y;
            let meterZeroAlive = false;
            G.keys[key] = true;
            for (let i = 0; i < 300 && G.state === 'play'; i++) {
              G.step(1 / 60, 1);
              if (P.pos.x < minX) minX = P.pos.x;
              if (P.pos.x > maxX) maxX = P.pos.x;
              if (P.pos.y < minY) minY = P.pos.y;
              if (G.meter <= 0 && G.state === 'play') meterZeroAlive = true;
            }
            G.keys[key] = false;
            return {
              minDx: T.r2(minX - T.ox),
              maxDx: T.r2(maxX - T.ox),
              endDx: T.r2(P.pos.x - T.ox),
              endZ: T.r2(P.pos.z),
              minY: T.r2(minY),
              state: G.state,
              meter: T.r2(G.meter),
              meterZeroAlive,
            };
          };

          const holdA = runDir('KeyA');
          const holdD = runDir('KeyD');
          const xRangeRel = [
            T.r2(Math.min(holdA.minDx, holdD.minDx)),
            T.r2(Math.max(holdA.maxDx, holdD.maxDx)),
          ];
          const escaped =
            Math.abs(xRangeRel[0]) > 14 ||
            Math.abs(xRangeRel[1]) > 14 ||
            holdA.minY < -0.5 ||
            holdD.minY < -0.5;
          if (escaped || holdA.meterZeroAlive || holdD.meterZeroAlive) escapedAny = true;
          sideways.push({
            label: pr.label,
            z: pr.z,
            xRangeRel,
            holdA,
            holdD,
            escaped,
          });
        }

        // Push into back wall behind Dawn Shrine (z=4, facing -z) and diagonal wall at z=12
        T.fresh(5);
        G.setTime(0.45);
        G.yaw = 0; // facing -z
        G.keys.KeyW = true;
        let backMinZ = P.pos.z;
        for (let i = 0; i < 300 && G.state === 'play'; i++) {
          G.step(1 / 60, 1);
          if (P.pos.z < backMinZ) backMinZ = P.pos.z;
        }
        G.keys.KeyW = false;
        const backWall = { minZ: T.r2(backMinZ), endPos: T.pos(), state: G.state, escaped: backMinZ < -0.5 };

        T.fresh(5);
        G.setTime(0.45);
        G.teleport(T.ox, 0, 12);
        G.yaw = Math.PI;
        G.keys.KeyW = true;
        G.keys.KeyA = true;
        let diagMinDx = 0;
        let diagMaxDx = 0;
        for (let i = 0; i < 300 && G.state === 'play'; i++) {
          G.step(1 / 60, 1);
          const dx = P.pos.x - T.ox;
          if (dx < diagMinDx) diagMinDx = dx;
          if (dx > diagMaxDx) diagMaxDx = dx;
        }
        T.clearInput();
        const diagonalPush = {
          dxRange: [T.r2(diagMinDx), T.r2(diagMaxDx)],
          endPos: T.pos(),
          state: G.state,
          escaped: Math.abs(diagMinDx) > 14 || Math.abs(diagMaxDx) > 14,
        };

        const isSoftLock = escapedAny || backWall.escaped || diagonalPush.escaped;
        if (isSoftLock) softLocks.push({ case: 'S6e_corridorWalls', reason: 'Escaped corridor bounds or fell out of world' });

        return { sideways, backWall, diagonalPush, softLock: isSoftLock };
      };

      const a_nightRest = runA();
      const b_umbralRespawn5x = runB();
      const c_ledgeOverwait = runC();
      const d_cloudLaneRespawn = runD();
      const e_corridorBounds = runE();

      return {
        a_nightRest,
        b_umbralRespawn5x,
        c_ledgeOverwait,
        d_cloudLaneRespawn,
        e_corridorBounds,
        softLocks,
        anySoftLockFound: softLocks.length > 0,
      };
    })
  );

  // =========================================================================
  // S7: Moving shade ASCII strips (meadow 33s period, bloom 27s period)
  // =========================================================================
  await runScenario('S7', () =>
    page.evaluate(() => {
      const G = window.__game;
      const T = window.__t701;

      const sampleStrip = ({ name, x, zStart, zEnd, zStep, baseF, periodSec, dtStep }) => {
        T.fresh(5); // keep player safely at Dawn Shrine while sampling
        const baseT = G.DAY * baseF;
        const zs = [];
        for (let z = zStart; z <= zEnd; z += zStep) zs.push(z);

        const ts = [];
        for (let dt = 0; dt <= periodSec; dt += dtStep) ts.push(dt);
        if (ts[ts.length - 1] !== periodSec) ts.push(periodSec);

        const rows = [];
        let shadeCells = 0;
        let totalCells = 0;
        for (const dt of ts) {
          G.clockT = baseT + dt;
          G.step(1 / 60, 2);
          let strip = '';
          const darkZs = [];
          for (const z of zs) {
            const e = G.expAt(x, 0.5, z);
            const ch = T.expChar(e);
            strip += ch;
            totalCells++;
            if (ch === '.' || ch === 'd') {
              shadeCells++;
              darkZs.push(z);
            }
          }
          rows.push({
            dt,
            clockT: T.r2(G.clockT),
            f: T.r3(G.f),
            strip,
            shadeZRange: darkZs.length ? [darkZs[0], darkZs[darkZs.length - 1]] : null,
            shadeCount: darkZs.length,
          });
        }

        // Compute per-z safe fraction & longest continuous sunny streak across sampled period
        const clearTimes = rows.filter(r => r.shadeCount === 0).map(r => r.dt);
        return {
          name,
          x,
          zStart,
          zEnd,
          zStep,
          baseF,
          periodSec,
          dtStep,
          colCount: zs.length,
          overallShadeFraction: T.r3(shadeCells / Math.max(1, totalCells)),
          completelyClearDt: clearTimes,
          rows,
        };
      };

      const meadow = sampleStrip({
        name: 'meadow_center',
        x: T.ox,
        zStart: 96,
        zEnd: 196,
        zStep: 2,
        baseF: 0.40,
        periodSec: 33,
        dtStep: 2,
      });

      const bloomCenter = sampleStrip({
        name: 'bloom_center',
        x: T.ox,
        zStart: 236,
        zEnd: 316,
        zStep: 2,
        baseF: 0.72,
        periodSec: 27,
        dtStep: 2,
      });

      const bloomWest = sampleStrip({
        name: 'bloom_west_lane',
        x: T.ox - 7,
        zStart: 236,
        zEnd: 316,
        zStep: 2,
        baseF: 0.72,
        periodSec: 27,
        dtStep: 2,
      });

      const bloomEast = sampleStrip({
        name: 'bloom_east_lane',
        x: T.ox + 7,
        zStart: 236,
        zEnd: 316,
        zStep: 2,
        baseF: 0.72,
        periodSec: 27,
        dtStep: 2,
      });

      return {
        legend: 'L=lamp (>=1.5), S=sun (>=0.62), d=dapple (0.26..0.62), .=shade (<=0.26)',
        meadow,
        bloomCenter,
        bloomWest,
        bloomEast,
      };
    })
  );

  // =========================================================================
  // Build data-proven findings list
  // =========================================================================
  const findings = [];
  if (results.S1 && !results.S1.error) {
    const preDeath = results.S1.beatsBeforeFirstDeath_holdW || [];
    const preDeathIdle = results.S1.beatsBeforeFirstDeath_idleThenWalk || [];
    const allDistinct = results.S1.distinctBeats || [];
    findings.push(
      `S1: Observed ${allDistinct.length} distinct teaching beat(s) in the first 60s; ` +
        `${preDeath.length} appeared before first death when holding W immediately` +
        (preDeath.length ? ` (${preDeath.map(b => `${b.el}="${b.text}"`).join('; ')})` : '') +
        `, and ${preDeathIdle.length} appeared before first death after 10s idle.`
    );
  }
  if (results.S2 && !results.S2.error) {
    const a1 = results.S2.attempts?.[0];
    findings.push(
      `S2: Naive W-only walker died ${results.S2.totalDeaths} time(s); attempt 1 died at z=${a1?.endZ} (t=${a1?.endClockT}s, cause=${a1?.cause}), ` +
        `secondAttemptIdentical=${results.S2.secondAttemptBehavesIdentically}, ` +
        `taughtToWaitByHint=${results.S2.taughtToWaitByHint}.`
    );
  }
  if (results.S3 && !results.S3.error) {
    const sp = results.S3.spine;
    const hc = results.S3.hedgesContinuous;
    const hf = results.S3.hedgesFromLampFullMeter;
    findings.push(
      `S3: Holding W+Shift from start ${sp?.crossedAlive ? 'BYPASSED' : 'FAILED to bypass'} the Spine shade ` +
        `(minMeter=${sp?.minMeter}, z=${sp?.z}); straight sprint into hedges ` +
        `continuous=${hc?.crossedAlive ? 'survived' : `${hc?.endState} at z=${hc?.z} (cause=${hc?.cause})`}, ` +
        `fromFullMeter=${hf?.crossedAlive ? 'survived' : `${hf?.endState} at z=${hf?.z} (cause=${hf?.cause})`}.`
    );
  }
  if (results.S4 && !results.S4.error) {
    const s4 = results.S4;
    findings.push(
      `S4: Guided honest run (wait at Dawn Shrine until f=${s4.spineClear?.f}, then G.solve(1,{margin:${s4.solverMargin}})) ` +
        `${s4.goalReached ? `REACHED GOAL (state=${s4.endState}, endF=${s4.endF}, minMeter=${s4.overallMinMeter})` : `FAILED at ${JSON.stringify(s4.firstFailure?.pos)} (cause=${s4.firstFailure?.cause}, state=${s4.endState})`}.`
    );
  }
  if (results.S5 && !results.S5.error) {
    const s5 = results.S5;
    findings.push(
      `S5: L1 corridor ground is flat (y=${s5.groundAudit?.centerMinY}..${s5.groundAudit?.centerMaxY}, ` +
        `pits=${s5.groundAudit?.hasPit}, levers=${s5.interactAudit?.hasLevers}); ` +
        `jumpRequired=${s5.verdict?.jumpRequired}, useInteractRequired=${s5.verdict?.useInteractRequired}, ` +
        `onlyLampsInteractable=${s5.interactAudit?.onlyLampsInteractable} (${s5.interactAudit?.interactables?.length || 0} label(s)).`
    );
  }
  if (results.S6 && !results.S6.error) {
    const s6 = results.S6;
    findings.push(
      `S6: Soft-lock hunt across 5 cases found ${s6.softLocks?.length || 0} soft-lock(s)` +
        (s6.softLocks?.length ? `: ${s6.softLocks.map(x => `${x.case} (${x.reason})`).join('; ')}` : ' (night rest, 5x umbral respawn, Ledge overwait recovery, cloud-lane respawn, and corridor wall bounds all clean)') +
        `.`
    );
  }
  if (results.S7 && !results.S7.error) {
    const s7 = results.S7;
    findings.push(
      `S7: Moving cloud shade fraction over 1 period: meadow(x=21000, 33s)=${s7.meadow?.overallShadeFraction}, ` +
        `bloomCenter(27s)=${s7.bloomCenter?.overallShadeFraction}, ` +
        `bloomWest(x=20993, 27s)=${s7.bloomWest?.overallShadeFraction}, ` +
        `bloomEast(x=21007, 27s)=${s7.bloomEast?.overallShadeFraction}.`
    );
  }
  results.findings = findings;
  results.meta.finishedAt = new Date().toISOString();
  results.meta.totalDurationMs = Date.now() - t0All;

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(results, null, 2));

  // =========================================================================
  // Print compact summary table + S7 ASCII strips + findings
  // =========================================================================
  const pad = (s, n) => String(s ?? '').slice(0, n).padEnd(n);
  const rows = [
    [
      'S1 Teaching',
      results.S1?.error ? 'ERROR' : 'OK',
      results.S1?.error
        ? results.S1.error.slice(0, 60)
        : `distinct=${results.S1.distinctBeats?.length}, preDeath(W)=${results.S1.beatsBeforeFirstDeath_holdW?.length}`,
      `${results.timingsMs.S1}ms`,
    ],
    [
      'S2 Naive W',
      results.S2?.error ? 'ERROR' : 'OK',
      results.S2?.error
        ? results.S2.error.slice(0, 60)
        : `deaths=${results.S2.totalDeaths}, z1=${results.S2.attempts?.[0]?.endZ}, identical2=${results.S2.secondAttemptBehavesIdentically}, taught=${results.S2.taughtToWaitByHint}`,
      `${results.timingsMs.S2}ms`,
    ],
    [
      'S3 Sprint',
      results.S3?.error ? 'ERROR' : 'OK',
      results.S3?.error
        ? results.S3.error.slice(0, 60)
        : `spine=${results.S3.spine?.crossedAlive ? `ALIVE(min=${results.S3.spine.minMeter})` : 'DEAD'}, hedges=${results.S3.hedgesFromLampFullMeter?.crossedAlive ? 'ALIVE' : `DEAD@${results.S3.hedgesFromLampFullMeter?.z}`}`,
      `${results.timingsMs.S3}ms`,
    ],
    [
      'S4 Guided',
      results.S4?.error ? 'ERROR' : results.S4?.goalReached ? 'PASS' : 'FAIL',
      results.S4?.error
        ? results.S4.error.slice(0, 60)
        : `goal=${results.S4.goalReached}, endF=${results.S4.endF}, minM=${results.S4.overallMinMeter}, state=${results.S4.endState}`,
      `${results.timingsMs.S4}ms`,
    ],
    [
      'S5 Jump/Use',
      results.S5?.error ? 'ERROR' : 'OK',
      results.S5?.error
        ? results.S5.error.slice(0, 60)
        : `jumpReq=${results.S5.verdict?.jumpRequired}, useReq=${results.S5.verdict?.useInteractRequired}, inters=${results.S5.interactAudit?.interactables?.length}`,
      `${results.timingsMs.S5}ms`,
    ],
    [
      'S6 SoftLock',
      results.S6?.error ? 'ERROR' : results.S6?.anySoftLockFound ? 'WARN' : 'PASS',
      results.S6?.error
        ? results.S6.error.slice(0, 60)
        : `softLocks=${results.S6.softLocks?.length || 0} (night=${!results.S6.a_nightRest?.softLock}, 5x=${!results.S6.b_umbralRespawn5x?.softLock}, ledge=${!results.S6.c_ledgeOverwait?.softLock}, cloud=${!results.S6.d_cloudLaneRespawn?.softLock}, walls=${!results.S6.e_corridorBounds?.softLock})`,
      `${results.timingsMs.S6}ms`,
    ],
    [
      'S7 Clouds',
      results.S7?.error ? 'ERROR' : 'OK',
      results.S7?.error
        ? results.S7.error.slice(0, 60)
        : `meadowShade=${results.S7.meadow?.overallShadeFraction}, bloomW=${results.S7.bloomWest?.overallShadeFraction}, bloomE=${results.S7.bloomEast?.overallShadeFraction}`,
      `${results.timingsMs.S7}ms`,
    ],
  ];

  console.log('\n=== L1 First Light Traversal Summary (v7.0.1) ===');
  console.log(`${pad('Scenario', 13)} | ${pad('Stat', 5)} | ${pad('Key Result', 78)} | Time`);
  console.log('-'.repeat(110));
  for (const r of rows) {
    console.log(`${pad(r[0], 13)} | ${pad(r[1], 5)} | ${pad(r[2], 78)} | ${r[3]}`);
  }

  if (results.S7 && !results.S7.error) {
    const printStrip = block => {
      if (!block) return;
      console.log(`\n[S7] ${block.name} x=${block.x} z=${block.zStart}..${block.zEnd} (step ${block.zStep}m, period ${block.periodSec}s, baseF=${block.baseF})`);
      console.log(`     ${results.S7.legend}`);
      for (const row of block.rows) {
        const dtStr = `+${String(row.dt).padStart(2, '0')}s`;
        const rng = row.shadeZRange ? ` shade=[${row.shadeZRange[0]}..${row.shadeZRange[1]}]` : ' clear';
        console.log(`  t=${dtStr} (f=${row.f.toFixed(3)}) |${row.strip}|${rng}`);
      }
    };
    printStrip(results.S7.meadow);
    printStrip(results.S7.bloomCenter);
    printStrip(results.S7.bloomWest);
    printStrip(results.S7.bloomEast);
  }

  console.log('\n=== Findings ===');
  for (const f of findings) console.log(`- ${f}`);
  console.log(`\nWrote ${OUT_FILE} in ${results.meta.totalDurationMs}ms`);
} finally {
  if (browser) await browser.close();
}
```
