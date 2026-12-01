// Lumen v7 DRAFT simulation harness (Lumen Level Designer, Dec 1 2026). NOT the game engine.
// A 2-D grid model of the v7 room chains (1 cell = 4 m) with the v7 moving-shade mechanics, and a solver that follows
// game/solver.js exactly in spirit: earliest-arrival label setting over (cell, switch state) with Pareto labels
// (time, light), actions walk / wait / act, a light floor (margin), a 2-cycle horizon, rush mode (first arrival only).
// Rates are the v7 proposal (see proposal.md section 4). Presets: 'high' (desktop), 'low' and 'mobile' (conservative proxy
// for v6.3's 2-sample exposure: penumbra reads as shade, every moving shadow is padded by one cell; mobile also walks at
// 85 % speed for touch-stick imprecision).
export const CELL = 4;
export const PRESETS = {
  high:   { speed: 5.6,  sprint: 9.0,  pad: 0, pen: 'dapple' },
  low:    { speed: 5.6,  sprint: 9.0,  pad: 1, pen: 'shade' },
  mobile: { speed: 4.76, sprint: 7.65, pad: 1, pen: 'shade' },
};
const ORDER = { wall: 0, night: 1, shade: 1, dapple: 2, moon: 3, sun: 4, lamp: 5 };
export function compile(L) {
  const rows = L.rows, NZ = rows.length, NX = Math.max(...rows.map(r => r.length));
  const at = (x, z) => (x < 0 || z < 0 || z >= NZ || x >= rows[z].length) ? '#' : rows[z][x];
  const lamps = []; let start = null, goal = null;
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) { const c = at(x, z); if (c === 'S' || c === 'L') lamps.push({ x, z, start: c === 'S' }); if (c === 'S') start = [x, z]; if (c === 'G') goal = [x, z]; }
  lamps.sort((a, b) => a.x - b.x || a.z - b.z); lamps.forEach((l, i) => { l.name = (L.lampNames || [])[i] || `Lamp ${i + 1}`; });
  const lampSet = new Set(lamps.map(l => l.x + ',' + l.z));
  // art decision (b), 10:25 AM: where a lamp ring (4.5 m, i.e. the 4 neighbour cells) overlaps a wall band, the lamp wins and
  // the wall is cut at the ring: 'W' cells in a ring become floor, and no wall band (moving wall, tide, swell) applies there
  const ringSet = new Set(); for (const l of lamps) for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) ringSet.add((l.x + dx) + ',' + (l.z + dz));
  const cutW = []; const at2 = (x, z) => { const c = at(x, z); if (c === 'W' && ringSet.has(x + ',' + z)) return '.'; return c; };
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) if (at(x, z) === 'W' && ringSet.has(x + ',' + z)) cutW.push([x, z]);
  const CYC = L.day + L.night;
  return { ...L, NX, NZ, at: at2, lamps, lampSet, ringSet, cutW, start, goal, CYC };
}
const inRect = (x, z, r, pad = 0) => x >= r[0] - pad && x <= r[2] + pad && z >= r[1] - pad && z <= r[3] + pad;
export function clock(W, t) { const tc = ((t % W.CYC) + W.CYC) % W.CYC; return { tc, night: tc >= W.day, f: tc < W.day ? tc / W.day : null }; }
// --- per-mechanic tests. Each returns 'wall' | 'shade' | null (shadow/hazard) or a light level for 'light'.
function mechHit(W, m, x, z, t, ck, sw, P) {
  const pad = P.pad;
  switch (m.type) {
    case 'sunzone': { if (ck.night) return null; if (!inRect(x, z, m.rect, m.kind === 'wall' ? 0 : pad)) return null; return m.when(ck.f, sw) ? m.kind : null; }
    case 'cloud': {   // a cloud (or train) whose ground shadow slides along an axis inside a lane rect
      if (ck.night || !inRect(x, z, m.lane, 0)) return null;
      const c = m.axis === 'x' ? x : z, track = m.period * m.speed / CELL; // cells per loop
      const head = m.from + m.dir * (((t + m.phase) * m.speed / CELL) % track);
      for (let k = 0; k < (m.count || 1); k++) { const h = head - m.dir * k * (m.gap || 0); const lo = m.dir > 0 ? h - m.len : h, hi = m.dir > 0 ? h : h + m.len;
        if (c >= lo - pad && c <= hi + pad) return m.kind || 'shade'; }
      return null; }
    case 'mirror': { // the black twin: shadows wherever the source cloud's shadow is, mirrored about an axis
      const src = W.mech[m.of]; const mx = m.axis === 'x' ? 2 * m.about - x : x, mz = m.axis === 'z' ? 2 * m.about - z : z;
      if (!inRect(x, z, m.lane, 0)) return null; return mechHit(W, { ...src, lane: [-999, -999, 999, 999] }, mx, mz, t, ck, sw, P) ? 'wall' : null; }
    case 'sway': { if (!inRect(x, z, m.rect, 0)) return null; const c = m.axis === 'x' ? x : z;
      const ctr = m.center + m.amp * Math.sin(2 * Math.PI * (t + m.phase) / m.period);
      return Math.abs(c - ctr) <= m.width / 2 + pad * 0.5 ? (m.kind || 'wall') : null; }
    case 'rotor': case 'gaze': {
      if (m.rect && !inRect(x, z, m.rect, 0)) return null;
      const dx = x - m.cx, dz = z - m.cz, r = Math.hypot(dx, dz); if (r < (m.r0 ?? 0) || r > m.r1) return null;
      const ang = (Math.atan2(dz, dx) * 180 / Math.PI + 360) % 360, base = m.swing ? m.swing.center + m.swing.amp * (4 * Math.abs((((t + m.phase) / m.period) % 1 + 1) % 1 - 0.5) - 1) : (360 * (t + m.phase) / m.period) % 360;
      const padDeg = pad ? Math.atan2(0.6, Math.max(r, 1)) * 180 / Math.PI : 0;
      for (let k = 0; k < (m.arms || 1); k++) { const a = (base + k * 360 / (m.arms || 1)) % 360; let d = Math.abs(ang - a); d = Math.min(d, 360 - d);
        if (d <= m.armW / 2 + padDeg) {
          if (m.type === 'gaze') { // pillars ('#') between the pivot and the cell give a lee
            const n = Math.ceil(r * 3); for (let i = 1; i < n; i++) { const px = Math.round(m.cx + dx * i / n), pz = Math.round(m.cz + dz * i / n); if (inRect(px, pz, m.rect, 0) && W.at(px, pz) === '#') return null; } }
          return m.kind || 'wall'; } }
      return null; }
    case 'tide': { if (!inRect(x, z, m.rect, 0)) return null; const e = m.elev(x, z); if (e == null) return null;
      const lvl = m.base + m.amp * Math.sin(2 * Math.PI * (t + m.phase) / m.period) + (ck.night ? (m.nightRise || 0) : 0);
      return e < lvl ? 'wall' : null; }
    case 'shutter': { if (!inRect(x, z, m.rect, 0)) return null; // segments along x open in a wave
      for (let k = 0; k < m.segs.length; k++) { const [a, b] = m.segs[k]; if (x < a || x > b) continue;
        const ph = ((t + m.phase - k * m.step) % m.period + m.period) % m.period; return ph < m.open ? null : 'wall'; }
      return null; }
    case 'front': { if (!inRect(x, z, m.rect, 0)) return null;
      const reach = m.base(sw) + m.amp * (0.5 + 0.5 * Math.sin(2 * Math.PI * (t + m.phase) / m.period)) + (ck.night ? (m.nightPush || 0) : 0) + (isEclipse(W, ck) ? (m.eclipsePush || 0) : 0);
      const c = m.axis === 'x' ? x : z; return (m.dir > 0 ? c - m.rect[m.axis === 'x' ? 0 : 1] : m.rect[m.axis === 'x' ? 2 : 3] - c) < reach ? 'wall' : null; }
    default: return null;
  }
}
export function isEclipse(W, ck) { if (ck.night || !W.eclipse) return false; return W.eclipse.some(([a, b]) => ck.f >= a && ck.f <= b); }
export function light(W, x, z, t, sw, P) {
  const key = x + ',' + z; if (W.lampSet.has(key)) return 'lamp';
  const c = W.at(x, z), ck = clock(W, t);
  if (c === 'W') return 'wall';
  const inRing = W.ringSet && W.ringSet.has(key);   // art decision (b): the lamp ring cuts wall bands
  let src = null, safe = false; for (const m of W.mech) if (m.type === 'light' && (m.cells ? m.cells.includes(c) : inRect(x, z, m.rect, 0))) { const v = m.when(ck, sw, x, z); if (v && (!src || ORDER[v] > ORDER[src])) src = v; if (v && m.safe) safe = true; }
  // art decision (a): inside a moonpetal's safe radius (3 m, inside its own cell) the petal wins over the tide of dark
  if (!inRing && !safe && isEclipse(W, ck) && W.eclipseSwell) { for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) if (W.at(x + dx, z + dz) === 'W') return 'wall'; }
  let shadow = null;
  for (const m of W.mech) { if (m.type === 'light') continue; const h = mechHit(W, m, x, z, t, ck, sw, P); if (h === 'wall') { if (inRing || safe) { shadow = 'shade'; continue; } return 'wall'; } if (h) shadow = h; }
  if (c === 'G') return 'sun';   // lit goal chamber
  let base;
  if (ck.night) base = 'night';
  else { base = (W.roofed || 'rmp').includes(c) ? 'shade' : c === 'd' ? 'dapple' : c === '~' ? P.pen : 'sun';
    if (base !== 'shade' && shadow) base = 'shade';
    if ((ck.f < 0.05 || ck.f > 0.95) && base === 'sun') base = 'dapple';
    if (isEclipse(W, ck) && base === 'sun') base = 'dapple'; }
  return src && ORDER[src] > ORDER[base] ? src : base;
}
export function rate(W, lv) { const R = W.rates; return lv === 'lamp' ? 40 : lv === 'sun' ? R.sun : lv === 'moon' ? R.moon : lv === 'dapple' ? -R.dapple : lv === 'shade' ? -R.shade : lv === 'night' ? -R.night : -R.wall; }
const passable = c => c !== '#' && c !== ' ' && c !== undefined;
export function gateOK(W, x, z, t, sw, P) { const c = W.at(x, z), g = W.gates && W.gates[c]; if (!g) return true; return g.open({ W, t, ck: clock(W, t), sw, P, lightAt: (gx, gz) => light(W, gx, gz, t, sw, P) }); }
const fatalGate = (W, c) => !!(W.gates && W.gates[c] && W.gates[c].fatal);
export function solve(W, o = {}) {
  const P = PRESETS[o.preset || 'high']; const speed = (o.sprint ? P.sprint : P.speed);
  const t0 = o.t0 ?? W.startF * W.day, tEnd = o.tEnd ?? t0 + 2 * W.CYC, FLOOR = o.margin ?? 0.5, allowWait = o.wait !== false, allowAct = o.act !== false;
  const goal = o.goal || W.goal, start = o.start || W.start; const sw0 = (o.sw0 || W.swInit || []).slice();
  const goalTest = o.goalTest || ((x, z) => x === goal[0] && z === goal[1]);
  const labels = new Map(), first = new Set(), heap = [];
  const push = l => { heap.push(l); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j].t <= heap[i].t) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < heap.length && heap[l].t < heap[s].t) s = l; if (r < heap.length && heap[r].t < heap[s].t) s = r; if (s === i) break; [heap[i], heap[s]] = [heap[s], heap[i]]; i = s; } } return top; };
  const add = (x, z, sw, t, m, prev, type) => { const sk = sw.join('');
    if (!allowWait) { const k = x + ',' + z + '|' + sk; if (first.has(k)) return; first.add(k); }
    const tb = Math.floor(t * 2), k = x + ',' + z + '|' + sk + '|'; const o1 = labels.get(k + tb), o0 = labels.get(k + (tb - 1));
    if ((o1 && o1.m >= m - 0.5) || (o0 && o0.m >= m + 3)) return; if (o1) o1.dead = true;
    const l = { x, z, sw, t, m, prev, type, minM: Math.min(prev ? prev.minM : m, m) }; labels.set(k + tb, l); push(l); };
  // integrate standing/walking: returns {t,m,minM} or null
  const step = (cells, t, m, sw, dt) => { // cells: [[x,z,fraction]...]
    let mm = m; for (const [x, z, fr] of cells) { const d = dt * fr; const n = Math.max(1, Math.ceil(d / 0.25));
      for (let i = 0; i < n; i++) { const lv = light(W, x, z, t + d / n * (i + 0.5), sw, P); m = Math.min(100, m + rate(W, lv) * d / n); t += d / n; mm = Math.min(mm, m);
        if (m <= FLOOR || t > tEnd) return null; if (fatalGate(W, W.at(x, z)) && !gateOK(W, x, z, t, sw, P)) return null; } }
    return { t, m, mm }; };
  add(start[0], start[1], sw0, t0, o.m0 ?? 100, null, 'start');
  let found = null, exp = 0; const maxExp = o.maxExp ?? 400000;
  while (heap.length && exp < maxExp) { const l = pop(); if (l.dead) continue; exp++;
    if (goalTest(l.x, l.z)) { found = l; break; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = l.x + dx, nz = l.z + dz, c = W.at(nx, nz); if (!passable(c)) continue;
      if (!gateOK(W, nx, nz, l.t, l.sw, P)) continue;
      const mul = (c === '^' || W.at(l.x, l.z) === '^' ? 3 : 1) * (c === 'W' ? 2 : 1); const dt = CELL / speed * mul;
      const r = step([[l.x, l.z, 0.5], [nx, nz, 0.5]], l.t, l.m, l.sw, dt); if (!r) continue;
      if (!gateOK(W, nx, nz, r.t, l.sw, P)) continue;
      add(nx, nz, l.sw, r.t, r.m, l, 'walk'); }
    const a = W.acts && W.acts[W.at(l.x, l.z)];
    if (allowAct && a) { const sw = l.sw.slice(); sw[a.sw] = a.kind === 'toggle' ? 1 - sw[a.sw] : a.kind === 'set' ? a.v : (sw[a.sw] + 1) % a.n; if (sw.join('') !== l.sw.join('')) { const r = step([[l.x, l.z, 1]], l.t, l.m, l.sw, 0.6); if (r) add(l.x, l.z, sw, r.t, r.m, l, 'act:' + a.label); } }
    if (allowWait) { const r = step([[l.x, l.z, 1]], l.t, l.m, l.sw, 1); if (r) add(l.x, l.z, l.sw, r.t, r.m, l, 'wait'); }
  }
  const res = { ok: !!found, exp, t0 };
  if (found) { const chain = []; for (let l = found; l; l = l.prev) chain.unshift(l);
    res.secs = +(found.t - t0).toFixed(1); res.endF = clock(W, found.t); res.minM = Math.round(found.minM); res.chain = chain;
    // compress waits/acts for display
    const st = []; for (const l of chain) { if (l.type === 'walk' || l.type === 'start') continue; const last = st[st.length - 1];
      if (l.type === 'wait' && last && last.type === 'wait' && last.x === l.x && last.z === l.z) { last.t1 = l.t; last.m1 = Math.round(l.m); continue; }
      st.push({ type: l.type, x: l.x, z: l.z, t: l.prev.t, t1: l.t, m1: Math.round(l.m) }); }
    res.steps = st; }
  return res;
}
// naive: shortest route ignoring light (gates as they stand at t0), walked at once without waiting or acting
export function naive(W, o = {}) {
  const P = PRESETS[o.preset || 'high'], t0 = o.t0 ?? W.startF * W.day, start = o.start || W.start, goal = o.goal || W.goal, sw = (o.sw0 || W.swInit || []).slice();
  const prev = new Map(), q = [start], seen = new Set([start.join(',')]);
  while (q.length) { const [x, z] = q.shift(); if (x === goal[0] && z === goal[1]) break; for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, nz = z + dz, k = nx + ',' + nz; if (seen.has(k) || !passable(W.at(nx, nz))) continue; if (!gateOK(W, nx, nz, t0, sw, P) && !o.ignoreGates) continue; seen.add(k); prev.set(k, [x, z]); q.push([nx, nz]); } }
  if (!seen.has(goal.join(','))) return o.ignoreGates ? { result: 'no route' } : naive(W, { ...o, ignoreGates: true });
  const path = []; for (let c = goal; c; c = prev.get(c.join(','))) path.unshift(c);
  let t = t0, m = o.m0 ?? 100;
  for (let i = 1; i < path.length; i++) { const [x, z] = path[i]; if (!gateOK(W, x, z, t, sw, P)) return { len: path.length, result: `blocked: gate shut at (${x},${z}) after ${Math.round(t - t0)} s` };
    const dt = CELL / P.speed * (W.at(x, z) === 'W' ? 2 : 1) * (W.at(x, z) === '^' ? 3 : 1);
    for (let k = 0; k < 4; k++) { m = Math.min(100, m + rate(W, light(W, x, z, t, sw, P)) * dt / 4); t += dt / 4; if (m <= 0) return { len: path.length, result: `goes dark at (${x},${z}) after ${Math.round(t - t0)} s` }; } }
  return { len: path.length, result: `REACHES the goal with ${Math.round(m)}%` };
}
