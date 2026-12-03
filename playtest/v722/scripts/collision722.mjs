// Collision sweep + confirmation + screenshots for Lumen v7.0-rc (levels 1..8).
// Ports collision2.mjs + collshots.mjs with dynamic walkable bounds, walk-into-objects test,
// slope/step up-and-down test, route telemetry (deaths, deathCauses, minMeter, start/mid/end shots),
// ranked spots JSON (collision/c7_L<n>[_mobile].json), and top-6 spot screenshots
// (collision/shots/L<n>_<kind>_<k>.png).
import puppeteer from 'puppeteer-core';
import fs from 'fs';

const BASE = (process.env.BASE || 'http://127.0.0.1:8770/').replace(/\/?$/, '/');
const LV = (process.env.LV || process.argv[2] || '1,2,3,4,5,6,7,8')
  .split(',')
  .map(Number)
  .filter(n => Number.isFinite(n) && n >= 1);
const Q = process.env.Q || 'high';
const CELL = +(process.env.CELL || 1);
const MOB = /^(1|true|yes)$/i.test(process.env.MOBILE || '');

const ROOT = (process.env.OUT_ROOT || '/workspace/lumen-playtest/v7rc') + '/';
const OUT = ROOT + 'collision/';
const SHOTS = OUT + 'shots/';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const sanitizeKind = k => String(k || 'spot').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'spot';
const r2 = v => (Number.isFinite(v) ? +v.toFixed(2) : null);
const r3 = v => (Number.isFinite(v) ? +v.toFixed(3) : null);

function rankSpots(level, data) {
  const raw = [];
  const push = s => {
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.z)) return;
    raw.push({
      level,
      x: r2(s.x),
      y: r2(s.y),
      z: r2(s.z),
      kind: s.kind,
      amount: r3(s.amount ?? 0),
      score: r2(s.score ?? 0),
      mesh: s.mesh || null,
      detail: s.detail || null,
      from: s.from || null,
      sprint: !!s.sprint,
      yaw: s.yaw ?? 0.6,
      dist: s.dist ?? 4,
      pitch: s.pitch ?? 0.35,
    });
  };

  // 1) Slope/step fall-through and stuck
  for (const seg of data.slopeSteps || []) {
    for (const dir of ['up', 'down']) {
      const r = seg[dir];
      if (!r) continue;
      if (r.fallThrough) {
        const p = r.fallPos || r.endPos || seg.low;
        const amt = Math.max(1, r.fallDelta || Math.abs(seg.dy || 1));
        push({
          x: p[0], y: p[1], z: p[2],
          kind: 'fall-through',
          amount: amt,
          score: 110 + Math.min(amt, 20) * 10,
          detail: `slope ${dir} dy=${seg.dy} fg=${r.fallGround}`,
          from: r.startPos,
          sprint: false,
        });
      }
      if (r.stuck) {
        const p = r.stuckPos || r.endPos || (dir === 'up' ? seg.low : seg.high);
        const amt = Math.abs(seg.dy || 0.3);
        push({
          x: p[0], y: p[1], z: p[2],
          kind: 'slope-stuck',
          amount: amt,
          score: 85 + Math.min(amt, 10) * 12,
          detail: `slope ${dir} dy=${seg.dy} bestDist=${r.bestDist}`,
          from: r.startPos,
          sprint: false,
        });
      }
      if ((r.maxUp || 0) > 0.3) {
        const p = r.endPos || seg.high;
        push({
          x: p[0], y: p[1], z: p[2],
          kind: 'step-pop',
          amount: r.maxUp,
          score: 52 + r.maxUp * 20,
          detail: `slope ${dir} maxUp=${r.maxUp}`,
          from: r.startPos,
          sprint: false,
        });
      }
    }
  }

  // 2) Walk-into-objects inside visual bounds
  for (const w of data.walkInto || []) {
    if (!w.insideVisual && !w.vrayInside) continue;
    const p = w.endPos || w.target;
    const amt = Math.max(w.penDepth || 0, w.vrayInside ? 0.35 : 0.1);
    push({
      x: p[0], y: p[1], z: p[2],
      kind: 'walk-inside',
      amount: amt,
      score: 95 + Math.min(amt, 5) * 20 + (w.insideVisual && w.vrayInside ? 8 : 0),
      mesh: w.name,
      detail: `${w.source} pen=${w.penDepth} vray=${w.vrayInside} sprint=${w.sprint}`,
      from: w.startPos,
      sprint: !!w.sprint,
    });
  }

  // 3) Collider penetration, step-pop, jitter
  for (const c of data.cres || []) {
    const worstPen = (c.r || []).filter(q => !q.skip && !q.died && q.best < c.half - 0.25 && q.bestY < c.y1 - 0.3)
      .sort((a, b) => a.best - b.best)[0];
    if (worstPen) {
      const amt = Math.max(0.01, c.half - worstPen.best);
      push({
        x: c.x, y: worstPen.bestY, z: c.z,
        kind: 'penetration',
        amount: amt,
        score: 75 + Math.min(amt, 5) * 18,
        mesh: `${c.t}#${c.i}${c.surface ? ':' + c.surface : ''}`,
        detail: `pen=${c.pen} best=${worstPen.best} half=${c.half}`,
        from: worstPen.start,
        sprint: !!worstPen.sprint,
      });
    }
    if ((c.maxUp || 0) > 0.3) {
      const q = (c.r || []).find(u => u.maxUp === c.maxUp) || {};
      push({
        x: c.x, y: c.y0, z: c.z,
        kind: 'step-pop',
        amount: c.maxUp,
        score: 50 + Math.min(c.maxUp, 4) * 18,
        mesh: `${c.t}#${c.i}`,
        detail: `collider maxUp=${c.maxUp}`,
        from: q.start || null,
        sprint: !!q.sprint,
      });
    }
    if ((c.jit || 0) > 2) {
      const q = (c.r || []).find(u => u.jit === c.jit) || {};
      push({
        x: c.x, y: c.y0, z: c.z,
        kind: 'jitter',
        amount: c.jit,
        score: 30 + Math.min(c.jit, 25),
        mesh: `${c.t}#${c.i}`,
        detail: `collider jit=${c.jit}`,
        from: q.start || null,
        sprint: !!q.sprint,
      });
    }
  }

  // 4) Confirmed inside/clip clusters
  const confKeys = new Set();
  for (const cf of data.conf || []) {
    const key = `${Math.round(cf.x / 2)},${Math.round(cf.z / 2)},${Math.round(cf.ph)}`;
    confKeys.add(key);
    const amt = cf.top != null ? Math.max(0.1, cf.top - cf.ph) : Math.abs(cf.dv || 0.5);
    const bonus = cf.reached > 0 ? 18 : 0;
    push({
      x: cf.x, y: cf.ph, z: cf.z,
      kind: cf.kind,
      amount: amt,
      score: 58 + bonus + Math.min(amt, 6) * 4,
      mesh: cf.mesh,
      detail: `reached=${cf.reached}/${cf.tried} top=${cf.top}`,
      from: cf.reachFrom || null,
      sprint: !!cf.reachSprint,
    });
  }

  // 5) Ground sweep defects (holes, sink, float, unconfirmed inside/clip)
  for (const row of data.rows || []) {
    if (row.kind === 'inside' || row.kind === 'clip') {
      const key = `${Math.round(row.x / 2)},${Math.round(row.z / 2)},${Math.round(row.ph)}`;
      if (confKeys.has(key)) continue;
      const amt = row.top != null ? Math.max(0.1, row.top - row.ph) : Math.abs(row.dv || 0.5);
      push({
        x: row.x, y: row.ph, z: row.z,
        kind: row.kind,
        amount: amt,
        score: 54 + Math.min(amt, 6) * 3,
        mesh: row.mesh,
        detail: `sweep ${row.kind} top=${row.top}`,
      });
    } else if (row.kind === 'hole-fall') {
      const amt = row.drop ?? 10;
      push({
        x: row.x, y: row.top, z: row.z,
        kind: 'hole-fall',
        amount: amt,
        score: 80 + Math.min(amt, 15),
        mesh: row.mesh,
        detail: `rendered top=${row.top} no physics floor`,
      });
    } else if (row.kind === 'hole-drop') {
      const amt = row.drop ?? (row.top - (row.ph ?? 0));
      push({
        x: row.x, y: row.top, z: row.z,
        kind: 'hole-drop',
        amount: amt,
        score: 56 + Math.min(amt, 10) * 4,
        mesh: row.mesh,
        detail: `top=${row.top} phys=${row.ph}`,
      });
    } else if (row.kind === 'sink') {
      const amt = Math.abs(row.dv || 0);
      push({
        x: row.x, y: row.ph, z: row.z,
        kind: 'sink',
        amount: amt,
        score: 42 + amt * 20,
        mesh: row.mesh,
        detail: `dv=${row.dv}`,
      });
    } else if (row.kind === 'float' || row.kind === 'float-nomesh') {
      const amt = row.dv != null ? Math.abs(row.dv) : 1;
      push({
        x: row.x, y: row.ph, z: row.z,
        kind: row.kind,
        amount: amt,
        score: 36 + Math.min(amt, 5) * 7,
        mesh: row.mesh,
        detail: `dv=${row.dv}`,
      });
    }
  }

  // 6) Coplanar z-fighting clusters
  for (const cp of data.cop || []) {
    const gap = Math.abs(cp[3] || 0);
    push({
      x: cp[0], y: cp[2], z: cp[1],
      kind: 'coplanar',
      amount: r3(0.03 - gap),
      score: 20 + (0.03 - gap) * 100,
      mesh: `${cp[4]} vs ${cp[5]}`,
      detail: `dy=${cp[3]}`,
    });
  }

  // Sort by score descending, then amount descending
  raw.sort((a, b) => (b.score - a.score) || (b.amount - a.amount));

  // Deduplicate within 2.5 m per kind
  const dedup = [];
  for (const s of raw) {
    const dup = dedup.some(
      d => d.kind === s.kind && Math.hypot(d.x - s.x, d.z - s.z) < 2.5 && Math.abs(d.y - s.y) < 2.5
    );
    if (!dup) dedup.push(s);
  }

  // Select top 6 spatially distinct spots (prefer >= 1.5 m separation across kinds)
  const top6 = [];
  for (const s of dedup) {
    if (top6.length >= 6) break;
    if (top6.every(t => Math.hypot(t.x - s.x, t.z - s.z) >= 1.5 || Math.abs(t.y - s.y) >= 1.5)) {
      top6.push(s);
    }
  }
  for (const s of dedup) {
    if (top6.length >= 6) break;
    if (!top6.includes(s)) top6.push(s);
  }

  return { spots: dedup.slice(0, 200), top6 };
}

async function runRoutePass(p, cdp, level, planSteps, mob, shotsDir) {
  const tag = mob ? '_mobile' : '';
  const rec = {
    result: null,
    deaths: 0,
    deathCauses: [],
    minMeter: null,
    startShot: null,
    midShot: null,
    endShot: null,
    notes: [],
  };

  await p.evaluate(l => {
    const G = __game;
    G.enter(l);
    G.hideCard();
    for (const k in G.keys) G.keys[k] = false;
    G.frame(3, false);
  }, level);

  const deathsBase = await p.evaluate(() => __game.deaths || 0);
  const trackMeter = async () => {
    const st = await p.evaluate(() => ({
      m: __game.meter,
      st: __game.state,
      dc: __game.deathCause,
      d: __game.deaths || 0,
    }));
    if (Number.isFinite(st.m)) {
      rec.minMeter = rec.minMeter == null ? +st.m.toFixed(2) : Math.min(rec.minMeter, +st.m.toFixed(2));
    }
    return st;
  };

  await trackMeter();
  await p.evaluate(() => __game.frame(2, true));
  const startShot = `${shotsDir}L${level}${tag}_start.png`;
  await p.screenshot({ path: startShot });
  rec.startShot = startShot;

  if (!Array.isArray(planSteps) || planSteps.length === 0) {
    rec.result = 'NO_PLAN';
    rec.endShot = startShot;
    return rec;
  }

  // Mobile CDP touch helpers (fall back to __game.keys / API if touch controls are hidden)
  const rect = sel => p.evaluate(s => {
    const e = document.querySelector(s);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return {
      x: r.x, y: r.y, w: r.width, h: r.height,
      vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && !e.closest('.hidden'),
    };
  }, sel);
  const touch = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((q, i) => ({ x: Math.round(q[0]), y: Math.round(q[1]), id: q[2] ?? i })),
    });

  let useTouch = false;
  let SC = null;
  if (mob && cdp) {
    const stRect = await rect('#stick');
    if (stRect && stRect.vis) {
      useTouch = true;
      SC = [stRect.x + stRect.w / 2, stRect.y + stRect.h / 2];
    }
  }

  let stickHeld = false;
  const stickOn = async () => {
    if (!useTouch) return;
    if (!stickHeld) {
      await touch('touchStart', [[SC[0], SC[1], 1]]);
      stickHeld = true;
    }
    await touch('touchMove', [[SC[0], SC[1] - 50, 1]]);
  };
  const stickOff = async () => {
    if (useTouch && stickHeld) {
      await touch('touchEnd', []);
      stickHeld = false;
    }
    await p.evaluate(() => { for (const k in __game.keys) __game.keys[k] = false; });
  };
  const tapBtn = async (id, fallbackFn) => {
    if (useTouch) {
      const r = await rect('#' + id);
      if (r && r.vis) {
        const pts = stickHeld
          ? [[SC[0], SC[1] - 50, 1], [r.x + r.w / 2, r.y + r.h / 2, 2]]
          : [[r.x + r.w / 2, r.y + r.h / 2, 2]];
        await touch('touchStart', pts);
        await p.evaluate(() => __game.frame(1, false));
        await touch(stickHeld ? 'touchMove' : 'touchEnd', stickHeld ? [[SC[0], SC[1] - 50, 1]] : []);
        return;
      }
    }
    await p.evaluate(fallbackFn);
  };

  const midIdx = Math.max(1, Math.floor(planSteps.length / 2));
  let midCaptured = false;

  const goTo = async (tx, tz, jump = false) => {
    let best = 1e9;
    let stuck = 0;
    let jumped = false;
    for (let n = 0; n < 240; n++) {
      const r = await p.evaluate((tx, tz, useT, doJump) => {
        const G = __game, P = G.P;
        const dx = tx - P.pos.x, dz = tz - P.pos.z;
        G.yaw = Math.atan2(-dx, -dz);
        if (!useT) G.keys.KeyW = true;
        if (doJump && P.ground) G.jump();
        return { d: Math.hypot(dx, dz), st: G.state, m: G.meter, dc: G.deathCause, ground: !!P.ground };
      }, tx, tz, useTouch, jump && (!jumped || stuck > 8));
      if (jump && r.ground) jumped = true;
      if (Number.isFinite(r.m)) {
        rec.minMeter = rec.minMeter == null ? +r.m.toFixed(2) : Math.min(rec.minMeter, +r.m.toFixed(2));
      }
      if (r.st !== 'play') {
        await stickOff();
        return r;
      }
      if (r.d < 0.85) return { st: 'ok', d: r.d };
      if (useTouch) await stickOn();
      await p.evaluate(() => __game.frame(3, false));
      if (r.d < best - 0.05) {
        best = r.d;
        stuck = 0;
      } else if (++stuck > 28) {
        return { st: 'stuck', d: r.d };
      }
    }
    return { st: 'timeout', d: best };
  };

  try {
    for (let idx = 1; idx < planSteps.length; idx++) {
      const s = planSteps[idx];
      const curState = await p.evaluate(() => __game.state);
      if (curState === 'levelwon' || curState === 'won') break;

      if (!midCaptured && idx >= midIdx) {
        await stickOff();
        await p.evaluate(() => __game.frame(1, true));
        const midShot = `${shotsDir}L${level}${tag}_mid.png`;
        await p.screenshot({ path: midShot });
        rec.midShot = midShot;
        midCaptured = true;
      }

      if (s.type === 'act') {
        await stickOff();
        await p.evaluate(() => __game.frame(2, false));
        await tapBtn('tUse', () => __game.interact());
        await p.evaluate(() => __game.frame(2, false));
        await trackMeter();
        continue;
      }

      if (s.type === 'wait') {
        await stickOff();
        await p.evaluate(() => __game.frame(2, false));
        for (let n = 0; n < 1200; n++) {
          const w = await p.evaluate(targetT => ({
            c: __game.clockT,
            w: __game.waiting,
            lamp: __game.status === 'lamp',
            st: __game.state,
            m: __game.meter,
            dc: __game.deathCause,
          }), s.t);
          if (Number.isFinite(w.m)) {
            rec.minMeter = rec.minMeter == null ? +w.m.toFixed(2) : Math.min(rec.minMeter, +w.m.toFixed(2));
          }
          if (w.st !== 'play') {
            if (w.st === 'dead') {
              rec.deaths++;
              if (w.dc) rec.deathCauses.push(w.dc);
              rec.notes.push(`died waiting at step ${idx}: ${w.dc || 'unknown'}`);
              await p.evaluate(() => __game.frame(140, false));
            }
            break;
          }
          if (w.c >= s.t) break;
          if (w.lamp && !w.w) await tapBtn('tRest', () => __game.wait(true));
          await p.evaluate(() => __game.frame(6, false));
        }
        await p.evaluate(() => { if (__game.waiting) __game.wait(false); });
        continue;
      }

      if (Array.isArray(s.p) && s.p.length >= 3) {
        const res = await goTo(s.p[0], s.p[2], s.type === 'jump');
        if (res.st === 'dead') {
          rec.deaths++;
          if (res.dc) rec.deathCauses.push(res.dc);
          rec.notes.push(`died heading to step ${idx} (${s.node || ''}): ${res.dc || 'unknown'}`);
          await p.evaluate(() => __game.frame(140, false));
          const afterRespawn = await p.evaluate(() => __game.state);
          if (afterRespawn !== 'play') {
            await p.evaluate(l => { __game.enter(l); __game.hideCard(); }, level);
          }
        } else if (res.st === 'stuck' || res.st === 'timeout') {
          rec.notes.push(`${res.st} at step ${idx} (${s.node || ''}, d=${r2(res.d)})`);
        }
      }
    }
  } finally {
    await stickOff();
  }

  await p.evaluate(() => __game.frame(12, false));
  const fin = await p.evaluate(() => ({
    st: __game.state,
    m: __game.meter,
    d: __game.deaths || 0,
    dc: __game.deathCause,
  }));
  if (Number.isFinite(fin.m)) {
    rec.minMeter = rec.minMeter == null ? +fin.m.toFixed(2) : Math.min(rec.minMeter, +fin.m.toFixed(2));
  }
  rec.deaths = Math.max(rec.deaths, Math.max(0, fin.d - deathsBase));
  rec.result = fin.st === 'levelwon' || fin.st === 'won' ? 'PASS' : 'FAIL:' + fin.st;

  if (!midCaptured) {
    await p.evaluate(() => __game.frame(1, true));
    const midShot = `${shotsDir}L${level}${tag}_mid.png`;
    await p.screenshot({ path: midShot });
    rec.midShot = midShot;
  }
  await p.evaluate(() => __game.frame(1, true));
  const endShot = `${shotsDir}L${level}${tag}_end.png`;
  await p.screenshot({ path: endShot });
  rec.endShot = endShot;

  return rec;
}

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 0,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--js-flags=--max-old-space-size=6000',
  ],
});

const summary = {
  base: BASE,
  quality: Q,
  mobile: MOB,
  viewport: MOB ? { width: 412, height: 915 } : { width: 1280, height: 720 },
  cell: CELL,
  levels: {},
};

try {
  const p = await browser.newPage();
  let cdp = null;
  if (MOB) {
    await p.setUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
    );
    await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true, deviceScaleFactor: 1, isLandscape: false });
    cdp = await p.createCDPSession();
    await cdp
      .send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } })
      .then(() => { summary.safeAreaEmu = true; })
      .catch(e => { summary.safeAreaEmu = 'unsupported: ' + e.message; });
  } else {
    await p.setViewport({ width: 1280, height: 720 });
  }

  let currentPageErrors = [];
  p.on('pageerror', e => {
    currentPageErrors.push(e.message);
    console.log('pageerror', e.message);
  });

  await p.goto(`${BASE}?v=524acfc&capture&q=${encodeURIComponent(Q)}`, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  await p.evaluate(() => { const s = document.getElementById('start'); if (s) s.classList.add('hidden'); }); // spot-fix: G.enter() leaves the title panel up

  await p.evaluate(() => {
    const G = __game;
    const alphaOnly = m => {
      if (!m || !m.material) return true;
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      return ms.every(
        x => !x || x.alphaTest > 0 || x.transparent || x.depthWrite === false || x.blending !== 1 || x.colorWrite === false
      );
    };
    const distPtToSeg2D = (px, pz, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      if (l2 < 1e-9) return Math.hypot(px - ax, pz - az);
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
      return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
    };

    window.__cs = {
      walkBounds: [-30, 30, -30, 30],
      worldBounds: null,
      propBoxes: [],

      deriveBounds(planSteps) {
        const W = G.world;
        const wb =
          Array.isArray(W.bounds) && W.bounds.length === 4 && W.bounds.every(Number.isFinite)
            ? W.bounds.slice()
            : Array.isArray(W.def?.bounds) && W.def.bounds.length === 4 && W.def.bounds.every(Number.isFinite)
            ? W.def.bounds.slice()
            : null;
        this.worldBounds = wb;

        let cMinX = Infinity, cMaxX = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
        const addCore = (x, z, pad = 0) => {
          if (!Number.isFinite(x) || !Number.isFinite(z)) return;
          if (Math.abs(x) > 500 || Math.abs(z) > 500) return;
          if (x - pad < cMinX) cMinX = x - pad;
          if (x + pad > cMaxX) cMaxX = x + pad;
          if (z - pad < cMinZ) cMinZ = z - pad;
          if (z + pad > cMaxZ) cMaxZ = z + pad;
        };

        // Start, player, goal
        const st = W.def?.start;
        if (Array.isArray(st) && st.length >= 3) addCore(st[0], st[2], 6);
        if (G.P?.pos) addCore(G.P.pos.x, G.P.pos.z, 6);

        if (W.goal && Number.isFinite(W.goal.x) && Number.isFinite(W.goal.z)) {
          addCore(W.goal.x, W.goal.z, 6);
        }
        const dg = W.def?.goal;
        if (Array.isArray(dg) && dg.length >= 3) addCore(dg[0], dg[2], 6);
        else if (dg && Number.isFinite(dg.x) && Number.isFinite(dg.z)) addCore(dg.x, dg.z, 6);

        // Lamps
        for (const l of W.lamps || []) {
          const lp = l.pos || l;
          const pad = Math.max(4, (l.r || 4) + 3);
          if (Array.isArray(lp)) addCore(lp[0], lp[2], pad);
          else if (lp) addCore(lp.x, lp.z, pad);
        }
        for (const l of W.def?.lamps || []) {
          const lp = l.pos || l;
          const pad = Math.max(4, (l.r || 4) + 3);
          if (Array.isArray(lp)) addCore(lp[0], lp[2], pad);
          else if (lp) addCore(lp.x, lp.z, pad);
        }

        // Plan steps
        for (const s of planSteps || []) {
          if (Array.isArray(s.p) && s.p.length >= 3) addCore(s.p[0], s.p[2], 7);
        }

        // MAZE points (from W.maze or G.MAZE if relevant to this world)
        const mazePaths = [];
        if (Array.isArray(W.maze?.path)) mazePaths.push(W.maze.path);
        if (Array.isArray(W.def?.maze?.path)) mazePaths.push(W.def.maze.path);
        if (Array.isArray(G.MAZE?.path) && G.MAZE.path.length) {
          const fp = G.MAZE.path[0];
          const inWorld = !wb || (fp[0] >= wb[0] && fp[0] <= wb[1] && fp[1] >= wb[2] && fp[1] <= wb[3]);
          if (W.def?.maze || W.id === 0 || (inWorld && isFinite(cMinX) && fp[0] >= cMinX - 15 && fp[0] <= cMaxX + 15 && fp[1] >= cMinZ - 15 && fp[1] <= cMaxZ + 15)) {
            mazePaths.push(G.MAZE.path);
          }
        }
        for (const mp of mazePaths) {
          for (const pt of mp) {
            if (Array.isArray(pt) && pt.length >= 2) addCore(pt[0], pt[1], 4);
          }
        }

        // Interactive points / nodes if present
        for (const n of W.nodes || W.def?.nodes || []) {
          const np = n.pos || n.p || n;
          if (Array.isArray(np) && np.length >= 3) addCore(np[0], np[2], 5);
          else if (np && Number.isFinite(np.x) && Number.isFinite(np.z)) addCore(np.x, np.z, 5);
        }

        const hasCore = Number.isFinite(cMinX);
        let minX = cMinX, maxX = cMaxX, minZ = cMinZ, maxZ = cMaxZ;
        const addFeat = (x0, x1, z0, z1) => {
          if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(z0) || !Number.isFinite(z1)) return;
          if (hasCore && (x1 < cMinX - 25 || x0 > cMaxX + 25 || z1 < cMinZ - 25 || z0 > cMaxZ + 25)) return;
          if (x0 < minX) minX = x0;
          if (x1 > maxX) maxX = x1;
          if (z0 < minZ) minZ = z0;
          if (z1 > maxZ) maxZ = z1;
        };

        for (const b of W.boxes || []) {
          const hw = b.hw || 0, hd = b.hd || 0;
          if (hw > 50 || hd > 50) continue;
          const c = Math.abs(b.c ?? 1), s = Math.abs(b.s ?? 0);
          const ex = c * hw + s * hd + 2;
          const ez = s * hw + c * hd + 2;
          addFeat(b.x - ex, b.x + ex, b.z - ez, b.z + ez);
        }
        for (const cy of W.cyls || []) {
          if ((cy.r || 0) > 35) continue;
          const r = (cy.r || 0) + 2;
          addFeat(cy.x - r, cy.x + r, cy.z - r, cy.z + r);
        }
        for (const rm of W.ramps || []) {
          if (Number.isFinite(rm.x) && Number.isFinite(rm.z)) {
            const ex = (rm.hw ?? rm.w ?? 4) + 2;
            const ez = (rm.hd ?? rm.d ?? 4) + 2;
            addFeat(rm.x - ex, rm.x + ex, rm.z - ez, rm.z + ez);
          } else if (Number.isFinite(rm.x0) && Number.isFinite(rm.x1)) {
            addFeat(Math.min(rm.x0, rm.x1) - 2, Math.max(rm.x0, rm.x1) + 2, Math.min(rm.z0, rm.z1) - 2, Math.max(rm.z0, rm.z1) + 2);
          }
        }

        let out;
        if (Number.isFinite(minX) && maxX - minX >= 4 && maxZ - minZ >= 4) {
          if (wb) {
            const x0 = Math.max(wb[0], Math.floor(minX));
            const x1 = Math.min(wb[1], Math.ceil(maxX));
            const z0 = Math.max(wb[2], Math.floor(minZ));
            const z1 = Math.min(wb[3], Math.ceil(maxZ));
            out = x1 - x0 >= 4 && z1 - z0 >= 4 ? [x0, x1, z0, z1] : wb.slice();
          } else {
            out = [Math.floor(minX), Math.ceil(maxX), Math.floor(minZ), Math.ceil(maxZ)];
          }
        } else {
          out = wb ? wb.slice() : [-40, 40, -40, 40];
        }

        this.walkBounds = out;
        return { walkBounds: out, worldBounds: wb };
      },

      bake() {
        const W = G.world;
        W.group.updateMatrixWorld(true);
        const tris = [];
        const names = [];
        const propBoxes = [];
        const V3 = G.P.pos.constructor;
        const a = new V3(), bb = new V3(), c = new V3();
        const grid = new Map();
        const [x0, x1, z0, z1] = this.walkBounds;

        const push = (A, B, C, ni) => {
          const minx = Math.min(A.x, B.x, C.x), maxx = Math.max(A.x, B.x, C.x);
          const minz = Math.min(A.z, B.z, C.z), maxz = Math.max(A.z, B.z, C.z);
          if (maxx < x0 - 4 || minx > x1 + 4 || maxz < z0 - 4 || minz > z1 + 4) return;
          if (maxx - minx > 400 || maxz - minz > 400) return;
          const i = tris.length / 10;
          tris.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, ni);
          for (let gx = Math.floor(minx); gx <= Math.floor(maxx); gx++) {
            for (let gz = Math.floor(minz); gz <= Math.floor(maxz); gz++) {
              const k = gx * 100003 + gz;
              let L = grid.get(k);
              if (!L) grid.set(k, (L = []));
              L.push(i);
            }
          }
        };

        W.group.traverse(o => {
          if (!o.isMesh || o.isSkinnedMesh || !o.visible || alphaOnly(o)) return;
          let vis = true;
          for (let q = o; q; q = q.parent) if (!q.visible) { vis = false; break; }
          if (!vis) return;
          const g = o.geometry;
          const pos = g && g.attributes && g.attributes.position;
          if (!pos || pos.count < 3) return;
          const idx = g.index;
          const M4 = o.matrixWorld.constructor;
          const ni = names.length;
          const mn = Array.isArray(o.material) ? o.material.map(m => m?.name).join('/') : o.material?.name;
          const dimTag =
            g.type === 'PlaneGeometry' && g.parameters
              ? '[' + g.parameters.width + 'x' + g.parameters.height + ']'
              : g.type === 'BoxGeometry' && g.parameters
              ? '[' + [g.parameters.width, g.parameters.height, g.parameters.depth].map(v => +Number(v).toFixed(2)).join('x') + ']'
              : '';
          const meshName =
            (o.name || o.parent?.name || '?') +
            ':' + (mn || o.material?.type || '') +
            ':' + (g.type || '') +
            dimTag +
            (o.isInstancedMesh ? '{inst}' : '');
          names.push(meshName);

          const mats = [];
          if (o.isInstancedMesh) {
            const im = new M4();
            for (let i = 0; i < o.count; i++) {
              o.getMatrixAt(i, im);
              mats.push(new M4().multiplyMatrices(o.matrixWorld, im));
            }
          } else {
            mats.push(o.matrixWorld);
          }

          const n = idx ? idx.count : pos.count;
          for (const m of mats) {
            const flip = m.determinant() < 0;
            let bminX = Infinity, bmaxX = -Infinity;
            let bminY = Infinity, bmaxY = -Infinity;
            let bminZ = Infinity, bmaxZ = -Infinity;
            for (let t = 0; t + 2 < n; t += 3) {
              const i0 = idx ? idx.getX(t) : t;
              const i1 = idx ? idx.getX(t + 1) : t + 1;
              const i2 = idx ? idx.getX(t + 2) : t + 2;
              a.fromBufferAttribute(pos, i0).applyMatrix4(m);
              bb.fromBufferAttribute(pos, i1).applyMatrix4(m);
              c.fromBufferAttribute(pos, i2).applyMatrix4(m);
              if (a.x < bminX) bminX = a.x; if (a.x > bmaxX) bmaxX = a.x;
              if (bb.x < bminX) bminX = bb.x; if (bb.x > bmaxX) bmaxX = bb.x;
              if (c.x < bminX) bminX = c.x; if (c.x > bmaxX) bmaxX = c.x;
              if (a.y < bminY) bminY = a.y; if (a.y > bmaxY) bmaxY = a.y;
              if (bb.y < bminY) bminY = bb.y; if (bb.y > bmaxY) bmaxY = bb.y;
              if (c.y < bminY) bminY = c.y; if (c.y > bmaxY) bmaxY = c.y;
              if (a.z < bminZ) bminZ = a.z; if (a.z > bmaxZ) bmaxZ = a.z;
              if (bb.z < bminZ) bminZ = bb.z; if (bb.z > bmaxZ) bmaxZ = bb.z;
              if (c.z < bminZ) bminZ = c.z; if (c.z > bmaxZ) bmaxZ = c.z;
              flip ? push(a, c, bb, ni) : push(a, bb, c, ni);
            }
            const sx = bmaxX - bminX, sy = bmaxY - bminY, sz = bmaxZ - bminZ;
            if (
              Number.isFinite(sx) &&
              bmaxX >= x0 - 4 && bminX <= x1 + 4 &&
              bmaxZ >= z0 - 4 && bminZ <= z1 + 4 &&
              sx >= 0.2 && sx <= 15 && sz >= 0.2 && sz <= 15 && sy >= 0.3 && sy <= 25
            ) {
              propBoxes.push({
                name: meshName,
                ni,
                minX: bminX, maxX: bmaxX,
                minY: bminY, maxY: bmaxY,
                minZ: bminZ, maxZ: bmaxZ,
                cx: (bminX + bmaxX) / 2,
                cz: (bminZ + bmaxZ) / 2,
                hx: sx / 2,
                hz: sz / 2,
              });
            }
          }
        });

        this.T = new Float32Array(tris);
        this.grid = grid;
        this.names = names;
        this.propBoxes = propBoxes;
        return {
          tris: tris.length / 10,
          cells: grid.size,
          meshes: names.length,
          propBoxes: propBoxes.length,
          walkBounds: this.walkBounds,
          worldBounds: this.worldBounds,
        };
      },

      vray(x, z) {
        const L = this.grid.get(Math.floor(x) * 100003 + Math.floor(z));
        if (!L) return [];
        const T = this.T;
        const out = [];
        for (const i of L) {
          const o = i * 10;
          const ax = T[o], ay = T[o + 1], az = T[o + 2];
          const bx = T[o + 3], by = T[o + 4], bz = T[o + 5];
          const cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
          const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(d) < 1e-9) continue;
          const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
          const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
          const l3 = 1 - l1 - l2;
          if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          const y = l1 * ay + l2 * by + l3 * cy;
          const ux = bx - ax, uy = by - ay, uz = bz - az;
          const vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nl = Math.hypot(nx, ny, nz) || 1;
          out.push([y, ny / nl, T[o + 9]]);
        }
        return out.sort((p, q) => q[0] - p[0]);
      },

      localVisualBounds(cx, cz, hw, hd, y0, y1) {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;
        const T = this.T;
        const seen = new Set();
        const gx0 = Math.floor(cx - hw - 0.5), gx1 = Math.floor(cx + hw + 0.5);
        const gz0 = Math.floor(cz - hd - 0.5), gz1 = Math.floor(cz + hd + 0.5);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const L = this.grid.get(gx * 100003 + gz);
            if (!L) continue;
            for (const i of L) {
              if (seen.has(i)) continue;
              seen.add(i);
              const o = i * 10;
              const tx0 = Math.min(T[o], T[o + 3], T[o + 6]);
              const tx1 = Math.max(T[o], T[o + 3], T[o + 6]);
              const ty0 = Math.min(T[o + 1], T[o + 4], T[o + 7]);
              const ty1 = Math.max(T[o + 1], T[o + 4], T[o + 7]);
              const tz0 = Math.min(T[o + 2], T[o + 5], T[o + 8]);
              const tz1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
              // Ignore giant ground sheets spanning much wider than the collider
              if (tx1 - tx0 > hw * 4 + 6 || tz1 - tz0 > hd * 4 + 6) continue;
              if (ty1 < y0 + 0.08 || ty0 > y1 + 1.5) continue;
              if (tx1 < cx - hw - 0.4 || tx0 > cx + hw + 0.4 || tz1 < cz - hd - 0.4 || tz0 > cz + hd + 0.4) continue;
              if (tx0 < minX) minX = tx0; if (tx1 > maxX) maxX = tx1;
              if (ty0 < minY) minY = ty0; if (ty1 > maxY) maxY = ty1;
              if (tz0 < minZ) minZ = tz0; if (tz1 > maxZ) maxZ = tz1;
            }
          }
        }
        if (!Number.isFinite(minX)) return null;
        return { minX, maxX, minY, maxY, minZ, maxZ };
      },

      phys(x, z) {
        const W = G.world;
        const cand = [];
        const add = y => {
          if (!Number.isFinite(y) || y <= -1e6) return;
          if (!cand.some(v => Math.abs(v - y) < 1e-3)) cand.push(y);
        };
        if (W.floorY != null && W.floorY > -1e6) add(W.floorY);
        for (const b of W.boxes || []) {
          const c = b.c ?? 1, s = b.s ?? 0;
          const px = x - b.x, pz = z - b.z;
          const lx = c * px - s * pz, lz = s * px + c * pz;
          if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd) add(b.y1);
        }
        for (const cy of W.cyls || []) {
          if (Math.hypot(x - cy.x, z - cy.z) <= cy.r) add(cy.y1);
        }
        add(G.findGround(x, z, 1e4));
        return cand.sort((a, b) => a - b);
      },

      blocked(x, y, z) {
        const W = G.world;
        for (const b of W.boxes || []) {
          const c = b.c ?? 1, s = b.s ?? 0;
          const px = x - b.x, pz = z - b.z;
          const lx = c * px - s * pz, lz = s * px + c * pz;
          if (Math.abs(lx) <= b.hw + 0.36 && Math.abs(lz) <= b.hd + 0.36 && y + 0.05 < b.y1 && y + 1 > b.y0) return true;
        }
        for (const cy of W.cyls || []) {
          if (Math.hypot(x - cy.x, z - cy.z) <= cy.r + 0.36 && y + 0.05 < cy.y1 && y + 1 > cy.y0) return true;
        }
        return false;
      },

      isVrayInside(x, y, z) {
        const R = this.vray(x, z);
        const above = R.filter(h => h[0] > y + 0.5).sort((p, q) => p[0] - q[0]);
        const first = above[0];
        const nm = first ? this.names[first[2]] : '';
        const sheet = /PlaneGeometry|Shape|Ring|Circle/.test(nm);
        const clipF = R.find(h => h[0] > y + 0.2 && h[0] < y + 0.95);
        const insideTop = !!(first && !sheet && first[1] > 0.3 && first[0] - y < 12);
        return {
          inside: !!clipF || insideTop,
          clip: !!clipF,
          mesh: clipF ? this.names[clipF[2]] : insideTop ? nm : null,
        };
      },

      sweep(cell) {
        const W = G.world;
        const [x0, x1, z0, z1] = this.walkBounds;
        const rows = [];
        for (let x = x0 + cell / 2; x < x1; x += cell) {
          for (let z = z0 + cell / 2; z < z1; z += cell) {
            const R = this.vray(x, z);
            const up = R.filter(h => h[1] > 0.5);
            const Ps = this.phys(x, z);
            for (const ph of Ps) {
              if (this.blocked(x, ph, z)) continue;
              const g = G.findGround(x, z, ph + 0.01);
              if (!Number.isFinite(g) || Math.abs(g - ph) > 0.02) continue;
              const above = R.filter(h => h[0] > ph + 0.5).sort((p, q) => p[0] - q[0]);
              const first = above[0];
              const nm = first ? this.names[first[2]] : '';
              const sheet = /PlaneGeometry|Shape|Ring|Circle/.test(nm);
              const clipF = R.find(h => h[0] > ph + 0.2 && h[0] < ph + 0.95);
              const inside = !!clipF || (first && !sheet && first[1] > 0.3 && first[0] - ph < 12);
              if (clipF && !(first && !sheet && first[1] > 0.3)) {
                rows.push({
                  x: +x.toFixed(2), z: +z.toFixed(2), ph: +ph.toFixed(2),
                  kind: 'clip',
                  dv: +(clipF[0] - ph).toFixed(2),
                  mesh: this.names[clipF[2]],
                  top: +clipF[0].toFixed(2),
                });
                continue;
              }
              const near = up.length ? up.reduce((m, h) => (Math.abs(h[0] - ph) < Math.abs(m[0] - ph) ? h : m)) : null;
              const dv = near ? near[0] - ph : null;
              let kind = null;
              if (inside) kind = 'inside';
              else if (!near) kind = 'float-nomesh';
              else if (dv > 0.15 && dv < 0.9) kind = 'sink';
              else if (dv < -0.2 && !up.some(h => h[0] > ph - 0.2 && h[0] < ph + 0.15)) kind = 'float';
              if (kind) {
                rows.push({
                  x: +x.toFixed(2), z: +z.toFixed(2), ph: +ph.toFixed(2),
                  kind,
                  dv: dv == null ? null : +dv.toFixed(2),
                  mesh: this.names[(inside ? first || clipF : near || [0, 0, -1])[2]] || null,
                  top: inside && first ? +first[0].toFixed(2) : null,
                });
              }
            }
            if (up.length) {
              const top = up[0];
              if (
                top[1] > 0.85 &&
                !Ps.some(ph => Math.abs(ph - top[0]) < 0.3) &&
                !(W.floorY != null && W.floorY > -1e6 && top[0] - W.floorY < 0.3)
              ) {
                const g = G.findGround(x, z, top[0] + 0.3);
                const drop = top[0] - (g < -1e6 ? -1e9 : g);
                if (drop > 0.3) {
                  rows.push({
                    x: +x.toFixed(2), z: +z.toFixed(2),
                    ph: g < -1e6 ? null : +g.toFixed(2),
                    kind: g < -1e6 ? 'hole-fall' : 'hole-drop',
                    dv: null,
                    drop: g < -1e6 ? 10 : +drop.toFixed(2),
                    mesh: this.names[top[2]],
                    top: +top[0].toFixed(2),
                  });
                }
              }
            }
          }
        }
        return rows;
      },

      coplanar(cell) {
        const [x0, x1, z0, z1] = this.walkBounds;
        const rows = [];
        for (let x = x0 + cell / 2; x < x1; x += cell) {
          for (let z = z0 + cell / 2; z < z1; z += cell) {
            const up = this.vray(x, z).filter(h => h[1] > 0.3);
            if (up.length < 2) continue;
            const t = up[0];
            const o = up.find(h => h !== t && Math.abs(h[0] - t[0]) < 0.03 && (h[2] !== t[2] || Math.abs(h[0] - t[0]) > 1e-4));
            if (o) {
              rows.push([
                +x.toFixed(2), +z.toFixed(2), +t[0].toFixed(3),
                +(t[0] - o[0]).toFixed(4), this.names[t[2]], this.names[o[2]],
              ]);
            }
          }
        }
        return rows;
      },

      drive(level, cx, cz, cy, half) {
        const res = [];
        const P = G.P;
        const [bx0, bx1, bz0, bz1] = this.worldBounds || this.walkBounds;
        for (const [k, a] of [[0, 0], [1, Math.PI / 2], [2, Math.PI], [3, -Math.PI / 2]]) {
          const sprint = k % 2 === 1;
          const R = half + 2.5;
          const sx = cx + Math.sin(a) * R, sz = cz + Math.cos(a) * R;
          const gy = G.findGround(sx, sz, cy + 0.6);
          if (
            sx < bx0 + 0.5 || sx > bx1 - 0.5 || sz < bz0 + 0.5 || sz > bz1 - 0.5 ||
            !Number.isFinite(gy) || gy < -1e6 || this.blocked(sx, gy, sz)
          ) {
            res.push({ k, skip: 1 });
            continue;
          }
          G.teleport(sx, gy + 0.02, sz);
          P.vel.set(0, 0, 0);
          for (const kk in G.keys) G.keys[kk] = false;
          G.frame(4, false);
          let best = 1e9, bestY = 0, maxUp = 0, jit = 0, last = P.pos.y, lastDy = 0, stuck = 0, lastD = 1e9;
          let died = null, deathCause = null;
          for (let f = 0; f < 70; f++) {
            const dx = cx - P.pos.x, dz = cz - P.pos.z;
            G.yaw = Math.atan2(-dx, -dz);
            G.keys.KeyW = true;
            G.keys.ShiftLeft = sprint;
            G.meter = 100;
            G.frame(1, false);
            if (G.state !== 'play') {
              died = G.state;
              deathCause = G.deathCause || null;
              G.enter(level);
              G.hideCard();
              break;
            }
            const d = Math.hypot(cx - P.pos.x, cz - P.pos.z);
            if (d < best) { best = d; bestY = P.pos.y; }
            if (Math.abs(lastD - d) < 0.005) stuck++;
            lastD = d;
            const dy = P.pos.y - last;
            if (P.ground && dy > maxUp) maxUp = dy;
            if (P.ground && Math.abs(dy) > 0.015 && Math.abs(lastDy) > 0.015 && Math.sign(dy) !== Math.sign(lastDy)) jit++;
            lastDy = P.ground ? dy : 0;
            last = P.pos.y;
          }
          for (const kk in G.keys) G.keys[kk] = false;
          res.push({
            k, sprint,
            start: [+sx.toFixed(2), +(gy + 0.02).toFixed(2), +sz.toFixed(2)],
            best: +best.toFixed(2),
            bestY: +bestY.toFixed(2),
            maxUp: +maxUp.toFixed(2),
            jit, stuck, died, deathCause,
          });
        }
        return res;
      },

      colliders() {
        const W = G.world;
        return [
          ...(W.boxes || []).map((b, i) => ({
            t: 'box', i, x: b.x, z: b.z, y0: b.y0, y1: b.y1,
            half: Math.min(b.hw, b.hd), hw: b.hw, hd: b.hd, surface: b.surface || null,
          })),
          ...(W.cyls || []).map((c, i) => ({
            t: 'cyl', i, x: c.x, z: c.z, y0: c.y0, y1: c.y1,
            half: c.r, climb: !!c.climb,
          })),
        ];
      },

      // (a) Walk-into-objects test near the solver plan route using G.keys
      walkIntoObjects(level, planSteps) {
        const W = G.world;
        const P = G.P;
        const [bx0, bx1, bz0, bz1] = this.worldBounds || this.walkBounds;
        const pts = (planSteps || [])
          .filter(s => Array.isArray(s.p) && s.p.length >= 3)
          .map(s => [Number(s.p[0]), Number(s.p[1]), Number(s.p[2])]);
        if (!pts.length) {
          if (G.P?.pos) pts.push([G.P.pos.x, G.P.pos.y, G.P.pos.z]);
          if (W.goal) pts.push([W.goal.x, W.goal.y || 0, W.goal.z]);
        }

        const nearestRouteInfo = (x, z) => {
          let bestD = Infinity, bestPt = pts[0] || [0, 0, 0];
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const d0 = Math.hypot(x - a[0], z - a[2]);
            if (d0 < bestD) { bestD = d0; bestPt = a; }
            if (i + 1 < pts.length) {
              const b = pts[i + 1];
              const ds = distPtToSeg2D(x, z, a[0], a[2], b[0], b[2]);
              if (ds < bestD) {
                bestD = ds;
                const dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz || 1;
                const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l2));
                bestPt = [a[0] + t * dx, a[1] + t * (b[1] - a[1]), a[2] + t * dz];
              }
            }
          }
          return { dist: bestD, pt: bestPt };
        };

        const targets = [];
        const addTarget = t => {
          if (targets.some(e => Math.hypot(e.cx - t.cx, e.cz - t.cz) < 1.0 && Math.abs(e.minY - t.minY) < 1.0)) return;
          targets.push(t);
        };

        // 1) Collider boxes & cyls near route
        for (let i = 0; i < (W.boxes || []).length; i++) {
          const b = W.boxes[i];
          const h = b.y1 - b.y0;
          if (h < 0.3 || Math.max(b.hw, b.hd) > 15) continue;
          const nr = nearestRouteInfo(b.x, b.z);
          if (nr.dist > 8 + Math.max(b.hw, b.hd)) continue;
          if (b.y1 < nr.pt[1] + 0.25 || b.y0 > nr.pt[1] + 2.5) continue;
          const matchProp = this.propBoxes.find(
            pb =>
              Math.hypot(pb.cx - b.x, pb.cz - b.z) < Math.max(b.hw, b.hd, pb.hx, pb.hz) + 0.6 &&
              pb.maxY > b.y0 + 0.1 && pb.minY < b.y1 + 0.6
          );
          const vb =
            matchProp ||
            this.localVisualBounds(b.x, b.z, b.hw, b.hd, b.y0, b.y1) ||
            { minX: b.x - b.hw, maxX: b.x + b.hw, minY: b.y0, maxY: b.y1, minZ: b.z - b.hd, maxZ: b.z + b.hd };
          addTarget({
            source: 'box#' + i,
            name: matchProp ? matchProp.name : `box#${i}${b.surface ? ':' + b.surface : ''}`,
            cx: b.x, cz: b.z,
            hx: Math.max(b.hw, (vb.maxX - vb.minX) / 2),
            hz: Math.max(b.hd, (vb.maxZ - vb.minZ) / 2),
            minX: vb.minX, maxX: vb.maxX, minY: vb.minY, maxY: vb.maxY, minZ: vb.minZ, maxZ: vb.maxZ,
            routeDist: nr.dist, routePt: nr.pt,
          });
        }

        for (let i = 0; i < (W.cyls || []).length; i++) {
          const c = W.cyls[i];
          if (c.y1 - c.y0 < 0.3 || c.r > 12) continue;
          const nr = nearestRouteInfo(c.x, c.z);
          if (nr.dist > 8 + c.r) continue;
          if (c.y1 < nr.pt[1] + 0.25 || c.y0 > nr.pt[1] + 2.5) continue;
          const matchProp = this.propBoxes.find(
            pb => Math.hypot(pb.cx - c.x, pb.cz - c.z) < Math.max(c.r, pb.hx, pb.hz) + 0.6 && pb.maxY > c.y0 + 0.1
          );
          const vb =
            matchProp ||
            this.localVisualBounds(c.x, c.z, c.r, c.r, c.y0, c.y1) ||
            { minX: c.x - c.r, maxX: c.x + c.r, minY: c.y0, maxY: c.y1, minZ: c.z - c.r, maxZ: c.z + c.r };
          addTarget({
            source: 'cyl#' + i,
            name: matchProp ? matchProp.name : `cyl#${i}`,
            cx: c.x, cz: c.z,
            hx: Math.max(c.r, (vb.maxX - vb.minX) / 2),
            hz: Math.max(c.r, (vb.maxZ - vb.minZ) / 2),
            minX: vb.minX, maxX: vb.maxX, minY: vb.minY, maxY: vb.maxY, minZ: vb.minZ, maxZ: vb.maxZ,
            routeDist: nr.dist, routePt: nr.pt,
          });
        }

        // 2) Solid visual props near route (may lack colliders completely!)
        for (const pb of this.propBoxes) {
          const nr = nearestRouteInfo(pb.cx, pb.cz);
          if (nr.dist > 7 + Math.max(pb.hx, pb.hz)) continue;
          if (pb.maxY < nr.pt[1] + 0.35 || pb.minY > nr.pt[1] + 1.8) continue;
          addTarget({
            source: 'prop',
            name: pb.name,
            cx: pb.cx, cz: pb.cz,
            hx: pb.hx, hz: pb.hz,
            minX: pb.minX, maxX: pb.maxX, minY: pb.minY, maxY: pb.maxY, minZ: pb.minZ, maxZ: pb.maxZ,
            routeDist: nr.dist, routePt: nr.pt,
          });
        }

        targets.sort((a, b) => a.routeDist - b.routeDist);
        const results = [];

        for (const t of targets.slice(0, 75)) {
          const baseAng = Math.atan2(t.routePt[0] - t.cx, t.routePt[2] - t.cz);
          const angCandidates = [baseAng, baseAng + Math.PI / 2, baseAng - Math.PI / 2, baseAng + Math.PI];
          const standDist = Math.max(t.hx, t.hz) + 2.2;
          let sx = null, sz = null, gy = null;
          for (const ang of angCandidates) {
            const tx = t.cx + Math.sin(ang) * standDist;
            const tz = t.cz + Math.cos(ang) * standDist;
            if (tx < bx0 + 0.5 || tx > bx1 - 0.5 || tz < bz0 + 0.5 || tz > bz1 - 0.5) continue;
            const g = G.findGround(tx, tz, Math.max(t.routePt[1], t.minY) + 1.2);
            if (!Number.isFinite(g) || g < -1e6 || this.blocked(tx, g, tz)) continue;
            sx = tx; sz = tz; gy = g;
            break;
          }
          if (sx == null) continue;

          let worst = null;
          for (const sprint of [false, true]) {
            G.teleport(sx, gy + 0.02, sz);
            P.vel.set(0, 0, 0);
            for (const kk in G.keys) G.keys[kk] = false;
            G.frame(4, false);

            let died = null, deathCause = null;
            for (let f = 0; f < 75; f++) {
              const dx = t.cx - P.pos.x, dz = t.cz - P.pos.z;
              G.yaw = Math.atan2(-dx, -dz);
              G.keys.KeyW = true;
              G.keys.ShiftLeft = sprint;
              G.meter = 100;
              G.frame(1, false);
              if (G.state !== 'play') {
                died = G.state;
                deathCause = G.deathCause || null;
                G.enter(level);
                G.hideCard();
                break;
              }
            }
            for (const kk in G.keys) G.keys[kk] = false;

            const ex = P.pos.x, ey = P.pos.y, ez = P.pos.z;
            const inX = ex > t.minX + 0.06 && ex < t.maxX - 0.06;
            const inZ = ez > t.minZ + 0.06 && ez < t.maxZ - 0.06;
            const inY = ey + 0.9 > t.minY + 0.06 && ey + 0.1 < t.maxY - 0.06;
            const insideVisual = !died && inX && inZ && inY;
            const penDepth = insideVisual
              ? Math.min(ex - t.minX, t.maxX - ex, ez - t.minZ, t.maxZ - ez)
              : 0;
            const vr = died ? { inside: false, mesh: null } : this.isVrayInside(ex, ey, ez);

            const rec = {
              source: t.source,
              name: t.name,
              target: [+t.cx.toFixed(2), +t.minY.toFixed(2), +t.cz.toFixed(2)],
              visualBounds: {
                min: [+t.minX.toFixed(2), +t.minY.toFixed(2), +t.minZ.toFixed(2)],
                max: [+t.maxX.toFixed(2), +t.maxY.toFixed(2), +t.maxZ.toFixed(2)],
              },
              startPos: [+sx.toFixed(2), +(gy + 0.02).toFixed(2), +sz.toFixed(2)],
              endPos: [+ex.toFixed(2), +ey.toFixed(2), +ez.toFixed(2)],
              distToCenter: +Math.hypot(ex - t.cx, ez - t.cz).toFixed(2),
              routeDist: +t.routeDist.toFixed(2),
              sprint,
              insideVisual,
              vrayInside: vr.inside,
              vrayMesh: vr.mesh,
              penDepth: +penDepth.toFixed(3),
              died,
              deathCause,
            };

            if (
              !worst ||
              (rec.insideVisual && !worst.insideVisual) ||
              (rec.penDepth > worst.penDepth) ||
              (rec.vrayInside && !worst.vrayInside && !worst.insideVisual)
            ) {
              worst = rec;
            }
          }
          if (worst) results.push(worst);
        }

        return results;
      },

      // (b) Slope/step test: walk up and down every height change > 0.3 m along solver plan path
      slopeStepTest(level, planSteps) {
        const P = G.P;
        const pts = (planSteps || [])
          .filter(s => Array.isArray(s.p) && s.p.length >= 3)
          .map(s => [Number(s.p[0]), Number(s.p[1]), Number(s.p[2])]);
        if (pts.length < 2) return [];

        // Sample path every 0.5 m to discover all height transitions > 0.3 m
        const samples = [];
        let prevY = G.findGround(pts[0][0], pts[0][2], pts[0][1] + 1.5);
        if (!Number.isFinite(prevY) || prevY < -1e6) prevY = pts[0][1];
        samples.push([pts[0][0], prevY, pts[0][2]]);

        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const segD = Math.hypot(b[0] - a[0], b[2] - a[2]);
          const n = Math.max(1, Math.ceil(segD / 0.5));
          for (let k = 1; k <= n; k++) {
            const t = k / n;
            const x = a[0] + (b[0] - a[0]) * t;
            const z = a[2] + (b[2] - a[2]) * t;
            const hintY = Math.max(prevY, a[1] + (b[1] - a[1]) * t) + 1.8;
            let g = G.findGround(x, z, hintY);
            if (!Number.isFinite(g) || g < -1e6) g = G.findGround(x, z, 1e4);
            if (!Number.isFinite(g) || g < -1e6) g = a[1] + (b[1] - a[1]) * t;
            samples.push([x, g, z]);
            prevY = g;
          }
        }

        // Extract monotonic elevation runs with |dy| > 0.3 m
        const spans = [];
        let runStart = 0;
        let runDir = 0;
        const flushRun = endIdx => {
          const a = samples[runStart], b = samples[endIdx];
          const dy = b[1] - a[1];
          if (Math.abs(dy) > 0.3) {
            const low = dy > 0 ? a : b;
            const high = dy > 0 ? b : a;
            spans.push({ low, high, dy: +Math.abs(dy).toFixed(2), dist: +Math.hypot(high[0] - low[0], high[2] - low[2]).toFixed(2) });
          }
        };
        for (let i = 1; i < samples.length; i++) {
          const d = samples[i][1] - samples[i - 1][1];
          if (Math.abs(d) < 0.02) continue;
          const sgn = Math.sign(d);
          if (runDir === 0) {
            runDir = sgn;
            runStart = Math.max(0, i - 1);
          } else if (sgn !== runDir) {
            flushRun(i - 1);
            runStart = i - 1;
            runDir = sgn;
          }
        }
        if (runDir !== 0) flushRun(samples.length - 1);

        // Also check direct consecutive plan waypoints with |dy| > 0.3
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const ga = G.findGround(a[0], a[2], a[1] + 1.5);
          const gb = G.findGround(b[0], b[2], b[1] + 1.5);
          const ya = Number.isFinite(ga) && ga > -1e6 ? ga : a[1];
          const yb = Number.isFinite(gb) && gb > -1e6 ? gb : b[1];
          if (Math.abs(yb - ya) > 0.3) {
            const A = [a[0], ya, a[2]], B = [b[0], yb, b[2]];
            const low = yb > ya ? A : B, high = yb > ya ? B : A;
            const midX = (low[0] + high[0]) / 2, midZ = (low[2] + high[2]) / 2;
            const dup = spans.some(s => Math.hypot((s.low[0] + s.high[0]) / 2 - midX, (s.low[2] + s.high[2]) / 2 - midZ) < 1.5);
            if (!dup) {
              spans.push({ low, high, dy: +Math.abs(yb - ya).toFixed(2), dist: +Math.hypot(high[0] - low[0], high[2] - low[2]).toFixed(2) });
            }
          }
        }

        // Deduplicate close spans and prioritize largest height changes
        const uniqueSpans = [];
        for (const sp of spans.sort((a, b) => b.dy - a.dy)) {
          const mx = (sp.low[0] + sp.high[0]) / 2, mz = (sp.low[2] + sp.high[2]) / 2;
          if (uniqueSpans.some(u => Math.hypot((u.low[0] + u.high[0]) / 2 - mx, (u.low[2] + u.high[2]) / 2 - mz) < 1.5 && Math.abs(u.low[1] - sp.low[1]) < 0.8)) {
            continue;
          }
          uniqueSpans.push(sp);
        }

        const walkSpan = (fromPt, toPt) => {
          const dx0 = toPt[0] - fromPt[0], dz0 = toPt[2] - fromPt[2];
          const totalD = Math.hypot(dx0, dz0);
          const ux = totalD > 1e-4 ? dx0 / totalD : 0;
          const uz = totalD > 1e-4 ? dz0 / totalD : 1;

          // Slight lead-in before start and overshoot past end if ground stays level and clear
          let sx = fromPt[0], sy = fromPt[1], sz = fromPt[2];
          const preX = fromPt[0] - ux * 0.8, preZ = fromPt[2] - uz * 0.8;
          const preG = G.findGround(preX, preZ, fromPt[1] + 0.5);
          if (Number.isFinite(preG) && Math.abs(preG - fromPt[1]) < 0.25 && !this.blocked(preX, preG, preZ)) {
            sx = preX; sy = preG; sz = preZ;
          }

          let tx = toPt[0], ty = toPt[1], tz = toPt[2];
          const postX = toPt[0] + ux * 0.6, postZ = toPt[2] + uz * 0.6;
          const postG = G.findGround(postX, postZ, toPt[1] + 0.5);
          if (Number.isFinite(postG) && Math.abs(postG - toPt[1]) < 0.25 && !this.blocked(postX, postG, postZ)) {
            tx = postX; ty = postG; tz = postZ;
          }

          G.teleport(sx, sy + 0.02, sz);
          P.vel.set(0, 0, 0);
          for (const kk in G.keys) G.keys[kk] = false;
          G.frame(4, false);

          const spanLen = Math.hypot(tx - sx, tz - sz) || 1;
          const maxFrames = Math.min(260, Math.max(90, Math.ceil((spanLen + 4) * 20)));
          let bestDist = 1e9, stuckFrames = 0, stuck = false, stuckPos = null;
          let fallThrough = false, fallPos = null, fallGround = null, fallDelta = 0;
          let maxUp = 0, jit = 0, lastY = P.pos.y, lastDy = 0;
          let reached = false, died = null, deathCause = null;

          for (let f = 0; f < maxFrames; f++) {
            const dx = tx - P.pos.x, dz = tz - P.pos.z;
            const d = Math.hypot(dx, dz);
            if (d < 0.65 && Math.abs(P.pos.y - ty) < 0.45) {
              reached = true;
              break;
            }
            G.yaw = Math.atan2(-dx, -dz);
            G.keys.KeyW = true;
            G.keys.ShiftLeft = false;
            G.meter = 100;
            G.frame(1, false);

            if (G.state !== 'play') {
              died = G.state;
              deathCause = G.deathCause || null;
              if (P.pos.y < Math.min(sy, ty) - 1) {
                fallThrough = true;
                fallPos = [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)];
                fallDelta = +(Math.min(sy, ty) - P.pos.y).toFixed(2);
              }
              G.enter(level);
              G.hideCard();
              break;
            }

            const prog = Math.max(0, Math.min(1, 1 - d / spanLen));
            const expY = sy + (ty - sy) * prog;
            const fg = G.findGround(P.pos.x, P.pos.z, Math.max(expY, sy, ty) + 1.5);
            if (Number.isFinite(fg) && fg > -1e6 && P.pos.y < fg - 1) {
              const delta = fg - P.pos.y;
              if (!fallThrough || delta > fallDelta) {
                fallThrough = true;
                fallPos = [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)];
                fallGround = +fg.toFixed(2);
                fallDelta = +delta.toFixed(2);
              }
            } else if (P.pos.y < Math.min(sy, ty) - 2.5) {
              const delta = Math.min(sy, ty) - P.pos.y;
              if (!fallThrough || delta > fallDelta) {
                fallThrough = true;
                fallPos = [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)];
                fallGround = null;
                fallDelta = +delta.toFixed(2);
              }
            }

            const dyFrame = P.pos.y - lastY;
            if (P.ground && dyFrame > maxUp) maxUp = dyFrame;
            if (P.ground && Math.abs(dyFrame) > 0.015 && Math.abs(lastDy) > 0.015 && Math.sign(dyFrame) !== Math.sign(lastDy)) jit++;
            lastDy = P.ground ? dyFrame : 0;
            lastY = P.pos.y;

            if (d < bestDist - 0.05) {
              bestDist = d;
              stuckFrames = 0;
            } else if (++stuckFrames >= 38) {
              stuck = true;
              stuckPos = [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)];
              break;
            }
          }
          for (const kk in G.keys) G.keys[kk] = false;

          if (!reached && !died && !fallThrough && (bestDist > 0.9 || Math.abs(P.pos.y - ty) > 0.55)) {
            stuck = true;
            if (!stuckPos) stuckPos = [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)];
          }

          return {
            reached,
            stuck,
            stuckPos,
            fallThrough,
            fallPos,
            fallGround,
            fallDelta,
            bestDist: +bestDist.toFixed(2),
            maxUp: +maxUp.toFixed(2),
            jit,
            startPos: [+sx.toFixed(2), +(sy + 0.02).toFixed(2), +sz.toFixed(2)],
            endPos: [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)],
            died,
            deathCause,
          };
        };

        const out = [];
        for (let i = 0; i < Math.min(uniqueSpans.length, 40); i++) {
          const sp = uniqueSpans[i];
          const up = walkSpan(sp.low, sp.high);
          const down = walkSpan(sp.high, sp.low);
          out.push({
            idx: i,
            low: sp.low.map(v => +v.toFixed(2)),
            high: sp.high.map(v => +v.toFixed(2)),
            dy: sp.dy,
            dist: sp.dist,
            up,
            down,
          });
        }
        return out;
      },
    };
  });

  for (const l of LV) {
    const t0 = Date.now();
    currentPageErrors = [];
    const outPath = `${OUT}c7_L${l}${MOB ? '_mobile' : ''}.json`;

    try {
      // Enter level and solve plan
      const meta = await p.evaluate(l => {
        const G = __game;
        G.enter(l);
        G.hideCard();
        G.frame(2, false);
        let plan = G.solve(l, { margin: 25 });
        if (!plan || !plan.ok) plan = G.solve(l, { margin: 10 });
        if (!plan || !plan.ok) plan = G.solve(l, {});
        G.enter(l);
        G.hideCard();
        G.frame(2, false);
        const def = G.LEVELS && G.LEVELS[l];
        return {
          levelName: (def && (def.id || def.name)) || ('L' + l),
          quality: G.quality,
          touchHiddenReason: G.touchHiddenReason ?? null,
          v7StartCheck: G.v7 ? G.v7.startCheck : null,
          planOk: !!(plan && plan.ok),
          planSteps: (plan && plan.steps) || [],
        };
      }, l);

      // Route pass: deaths, deathCauses, minMeter, start/mid/end screenshots
      const route = await runRoutePass(p, cdp, l, meta.planSteps, MOB, SHOTS);

      // Re-enter cleanly for geometry bake and collision checks
      await p.evaluate(l => {
        const G = __game;
        G.enter(l);
        G.hideCard();
        for (const k in G.keys) G.keys[k] = false;
        G.frame(2, false);
      }, l);

      const boundsInfo = await p.evaluate(steps => __cs.deriveBounds(steps), meta.planSteps);
      const bake = await p.evaluate(() => __cs.bake());
      console.log(`L${l} (${meta.levelName}) bake`, JSON.stringify(bake), Date.now() - t0, 'ms');

      const rows = await p.evaluate(c => __cs.sweep(c), CELL);
      const [wx0, wx1, wz0, wz1] = boundsInfo.walkBounds;
      const copCell = (wx1 - wx0) * (wz1 - wz0) > 12000 ? Math.max(0.75, CELL) : Math.min(0.5, CELL);
      const cop = await p.evaluate(c => __cs.coplanar(c), copCell);
      const sweepCounts = rows.reduce((m, r) => ((m[r.kind] = (m[r.kind] || 0) + 1), m), {});
      console.log(`L${l} sweep`, rows.length, JSON.stringify(sweepCounts), 'coplanar', cop.length, Date.now() - t0, 'ms');

      // Collider penetration, step pops, jitter
      const cols = await p.evaluate(() => __cs.colliders());
      const cres = [];
      for (const c of cols) {
        if (c.half > 12) continue;
        const r = await p.evaluate((lvl, a, b, d, e) => __cs.drive(lvl, a, b, d, e), l, c.x, c.z, c.y0, c.half);
        const pen = r.filter(q => !q.skip && !q.died && q.best < c.half - 0.25 && q.bestY < c.y1 - 0.3);
        cres.push({
          ...c,
          pen: pen.length,
          maxUp: Math.max(0, ...r.map(q => q.maxUp || 0)),
          jit: Math.max(0, ...r.map(q => q.jit || 0)),
          r,
        });
      }

      // Confirm inside/clip clusters (2 m bins)
      const bins = new Map();
      for (const r of rows.filter(r => r.kind === 'inside' || r.kind === 'clip')) {
        const k = Math.round(r.x / 2) + ',' + Math.round(r.z / 2) + ',' + Math.round(r.ph);
        if (!bins.has(k)) bins.set(k, r);
      }
      const conf = [];
      for (const r of [...bins.values()].slice(0, 600)) {
        const d = await p.evaluate((lvl, a, b, c) => __cs.drive(lvl, a, b, c, 0.2), l, r.x, r.z, r.ph);
        const hit = d.find(q => !q.skip && !q.died && q.best < 0.45 && Math.abs(q.bestY - r.ph) < 0.3);
        conf.push({
          ...r,
          reached: d.filter(q => !q.skip && !q.died && q.best < 0.45 && Math.abs(q.bestY - r.ph) < 0.3).length,
          tried: d.filter(q => !q.skip).length,
          reachFrom: hit ? hit.start : null,
          reachSprint: hit ? !!hit.sprint : false,
        });
      }

      // (a) Walk-into-objects test near plan route
      const walkInto = await p.evaluate((lvl, steps) => __cs.walkIntoObjects(lvl, steps), l, meta.planSteps);
      const walkHits = walkInto.filter(w => w.insideVisual || w.vrayInside);

      // (b) Slope/step up-and-down test along plan path
      const slopeSteps = await p.evaluate((lvl, steps) => __cs.slopeStepTest(lvl, steps), l, meta.planSteps);
      const slopeStuck = slopeSteps.filter(s => s.up?.stuck || s.down?.stuck).length;
      const slopeFall = slopeSteps.filter(s => s.up?.fallThrough || s.down?.fallThrough).length;

      // Rank spots and take top 6 screenshots
      const { spots, top6 } = rankSpots(l, { rows, cop, cres, conf, walkInto, slopeSteps });
      const topShots = [];

      for (let i = 0; i < top6.length; i++) {
        const s = top6[i];
        const k = i + 1;
        const shotFile = `L${l}_${sanitizeKind(s.kind)}_${k}.png`;
        const shotPath = SHOTS + shotFile;
        const probe = await p.evaluate((lvl, sp) => {
          const G = __game;
          const P = G.P;
          G.enter(lvl);
          G.hideCard();
          for (const kk in G.keys) G.keys[kk] = false;
          G.setTime(0.45);
          G.sky();
          let log = {};
          if (sp.from && Array.isArray(sp.from) && sp.from.length >= 3) {
            G.teleport(sp.from[0], sp.from[1], sp.from[2]);
            P.vel.set(0, 0, 0);
            G.frame(4, false);
            const tr = [];
            let st = 'play';
            for (let f = 0; f < 80; f++) {
              const dx = sp.x - P.pos.x, dz = sp.z - P.pos.z;
              if (Math.hypot(dx, dz) > 0.25) {
                G.yaw = Math.atan2(-dx, -dz);
                G.keys.KeyW = true;
              } else {
                G.keys.KeyW = false;
              }
              G.keys.ShiftLeft = !!sp.sprint;
              G.meter = 100;
              G.frame(1, false);
              tr.push([+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)]);
              if (G.state !== 'play') {
                st = G.state;
                break;
              }
            }
            for (const kk in G.keys) G.keys[kk] = false;
            log = {
              st,
              end: tr.length ? tr[tr.length - 1] : null,
              minY: tr.length ? Math.min(...tr.map(t => t[1])) : null,
            };
            if (st !== 'play' && tr.length) {
              G.enter(lvl);
              G.hideCard();
              G.setTime(0.45);
              G.sky();
              G.teleport(...tr[tr.length - 1]);
              P.vel.set(0, 0, 0);
            }
          } else {
            G.teleport(sp.x, sp.y + 0.02, sp.z);
            P.vel.set(0, 0, 0);
            G.frame(2, false);
          }
          G.yaw = sp.yaw ?? 0.6;
          G.dist = sp.dist ?? 4;
          G.pitch = sp.pitch ?? 0.35;
          G.meter = 100;
          G.frame(5, true);
          return {
            ...log,
            pos: [P.pos.x, P.pos.y, P.pos.z].map(v => +v.toFixed(2)),
            state: G.state,
            status: G.status,
          };
        }, l, s);

        await p.screenshot({ path: shotPath });
        s.shot = shotPath;
        topShots.push({ rank: k, file: shotFile, path: shotPath, spot: s, probe });
      }

      const fpsStats = await p.evaluate(() => (__game.fpsStats ? __game.fpsStats : null));

      const levelResult = {
        level: l,
        levelName: meta.levelName,
        quality: meta.quality,
        mobile: MOB,
        elapsedMs: Date.now() - t0,
        bounds: boundsInfo,
        planOk: meta.planOk,
        planStepCount: meta.planSteps.length,
        deaths: route.deaths,
        deathCauses: route.deathCauses,
        minMeter: route.minMeter,
        route,
        v7StartCheck: meta.v7StartCheck,
        touchHiddenReason: meta.touchHiddenReason,
        fpsStats,
        bake,
        sweepCounts,
        coplanarCount: cop.length,
        colliderSummary: {
          tested: cres.length,
          pen: cres.filter(c => c.pen).length,
          stepPopGt03: cres.filter(c => c.maxUp > 0.3).length,
          jitGt2: cres.filter(c => c.jit > 2).length,
        },
        insideConfirmed: {
          confirmed: conf.filter(c => c.reached).length,
          total: conf.length,
        },
        walkIntoSummary: {
          tested: walkInto.length,
          insideVisual: walkInto.filter(w => w.insideVisual).length,
          vrayInside: walkInto.filter(w => w.vrayInside).length,
          hits: walkHits.length,
        },
        slopeStepSummary: {
          tested: slopeSteps.length,
          stuck: slopeStuck,
          fallThrough: slopeFall,
        },
        spots,
        topShots,
        rows,
        cop,
        cres,
        conf,
        walkInto,
        slopeSteps,
        pageErrors: currentPageErrors.slice(0, 20),
      };

      fs.writeFileSync(outPath, JSON.stringify(levelResult, null, 2));
      summary.levels[l] = {
        ok: true,
        levelName: meta.levelName,
        outPath,
        routeResult: route.result,
        deaths: route.deaths,
        deathCauses: route.deathCauses,
        minMeter: route.minMeter,
        sweepCounts,
        coplanarCount: cop.length,
        colliderSummary: levelResult.colliderSummary,
        insideConfirmed: levelResult.insideConfirmed,
        walkIntoSummary: levelResult.walkIntoSummary,
        slopeStepSummary: levelResult.slopeStepSummary,
        topSpots: top6.map(({ level, x, y, z, kind, amount, shot }) => ({ level, x, y, z, kind, amount, shot })),
        pageErrors: currentPageErrors.length,
        elapsedMs: levelResult.elapsedMs,
      };
      fs.writeFileSync(`${OUT}c7_summary${MOB ? '_mobile' : ''}.json`, JSON.stringify(summary, null, 2));

      console.log(
        `L${l} done:`,
        `route=${route.result} deaths=${route.deaths} minMeter=${route.minMeter}`,
        `pen=${levelResult.colliderSummary.pen} pop=${levelResult.colliderSummary.stepPopGt03} jit=${levelResult.colliderSummary.jitGt2}`,
        `insideConf=${levelResult.insideConfirmed.confirmed}/${levelResult.insideConfirmed.total}`,
        `walkInside=${walkHits.length}/${walkInto.length}`,
        `slopeStuck=${slopeStuck} slopeFall=${slopeFall}/${slopeSteps.length}`,
        `topShots=${topShots.length}`,
        `${levelResult.elapsedMs}ms`
      );
    } catch (err) {
      const errMsg = err && err.stack ? err.stack : String(err);
      console.error(`L${l} ERROR:`, errMsg);
      const errResult = {
        level: l,
        mobile: MOB,
        quality: Q,
        error: errMsg,
        pageErrors: currentPageErrors.slice(0, 20),
        spots: [],
        topShots: [],
      };
      fs.writeFileSync(outPath, JSON.stringify(errResult, null, 2));
      summary.levels[l] = { ok: false, error: err && err.message ? err.message : String(err), outPath };
      fs.writeFileSync(`${OUT}c7_summary${MOB ? '_mobile' : ''}.json`, JSON.stringify(summary, null, 2));
    }
  }
} finally {
  await browser.close();
}
