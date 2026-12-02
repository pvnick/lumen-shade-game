// Lumen v5: puzzle solver / solvability checker. Runs in the browser against the real level: it uses the game's own
// sun-exposure raycasts, lamp radii, drain/refill rules, gates (doors, bridges) and beams, evaluated at the exact
// moment Foto would be at each point. Search = earliest-arrival label setting over (node, switch state) with Pareto
// labels (time, luminescence), actions: walk/climb/drop along nav edges, wait in place, use a lever/crystal.
export function solveLevel(K, w, opts = {}) {
  const T0 = performance.now();
  const nav = w.nav, nodes = nav.nodes, edges = nav.edges, def = w.def, R = w.rules, DAY = w.day, CYC = w.day + w.night;
  // v6.1: the day cycles (day, night, next dawn...): times past the first day wrap modulo the cycle, so a plan may wait
  // through the night for the next day's window. opts.start / opts.sw0 / opts.m0 start the search from a checkpoint.
  // V7 ENGINE
  const t0 = opts.t0 ?? w.startF * DAY, tEnd = opts.tEnd ?? (w.v7 ? t0 + CYC : DAY * 0.985);
  // /V7 ENGINE
  const wrap = t => ((t % CYC) + CYC) % CYC;
  const allowWait = opts.wait !== false, allowAct = opts.act !== false, SPEED = opts.speed ?? 5.6, CLIMB = 4.2, WAITSTEP = opts.waitStep ?? 2;
  const maxExp = opts.maxExpansions ?? 600000, FLOOR = opts.margin ?? 0.5, BAN = new Set(opts.ban || []);   // margin: never let luminescence fall below this
  const p = new K.V3();
  const swKey = sw => sw.join('');
  const keyDep = !!def.swAffectsLight;
  // --- light sampling (cached per 0.5 s bucket)
  const cache = new Map(); let applied = '';
  // V7 ENGINE
  const V7 = w.v7;
  const v7Cache = V7 ? new Map() : null;
  function v7Sample(x, y, z, t, sw) {
    const tb = Math.round(wrap(t) * 2) / 2;
    const k = `${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}|${tb}${keyDep ? '|' + swKey(sw) : ''}`;
    let r = v7Cache.get(k); if (r !== undefined) return r;
    const ak = `${tb}|${swKey(sw)}`;
    if (ak !== applied) { K.setSunAt(tb); def.apply(w, K, tb, true, sw); applied = ak; }
    p.set(x, y, z);
    r = V7.evalRate(p, tb, sw);
    v7Cache.set(k, r); return r;
  }
  // /V7 ENGINE
  function sample(x, y, z, t, sw) {
    const tb = Math.round(wrap(t) * 2) / 2;
    const k = `${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}|${tb}${keyDep ? '|' + swKey(sw) : ''}`;
    let v = cache.get(k); if (v !== undefined) return v;
    const ak = `${tb}|${swKey(sw)}`;
    if (ak !== applied) { K.setSunAt(tb); def.apply(w, K, tb, true, sw); applied = ak; }
    p.set(x, y, z);
    if (K.nearLamp(p)) v = -1; // lamp
    else { let e = tb >= DAY ? 0 : K.sunExposure(p); if (def.light) e = Math.max(e, def.light(w, K, p)); v = e; }
    cache.set(k, v); return v;
  }
  const rate = (v, t) => v < 0 ? 40 : v > 0.62 ? R.sun : v > 0.26 ? -R.dapple : -(wrap(t) >= DAY ? R.night : R.shade);
  // V7 ENGINE
  const rateAt = V7
    ? (x, y, z, t, sw) => v7Sample(x, y, z, t, sw).rate
    : (x, y, z, t, sw) => rate(sample(x, y, z, t, sw), t);
  // /V7 ENGINE
  const gateOK = (e, t, sw) => { if (!e.gate) return true; const tb = Math.round(wrap(t) * 2) / 2, ak = `${tb}|${swKey(sw)}`; if (ak !== applied) { K.setSunAt(tb); def.apply(w, K, tb, true, sw); applied = ak; } return e.gate(w, sw); };
  // --- move along an edge: returns {t, m, minM} or null if Foto would go dark
  function traverse(e, from, t, m, sw) {
    const A = nodes[from].p, B = nodes[from === e.a ? e.b : e.a].p;
    if (!gateOK(e, t, sw)) return null;
    let pts;
    if (e.kind === 'climb') { const n = Math.max(2, Math.ceil(Math.abs(B[1] - A[1]) / 0.5)); pts = []; for (let i = 1; i <= n; i++) pts.push([A[0], A[1] + (B[1] - A[1]) * i / n, A[2], Math.abs(B[1] - A[1]) / n / CLIMB]); }
    else if (e.kind === 'drop') pts = [[B[0], (A[1] + B[1]) / 2, B[2], 0.5], [B[0], B[1], B[2], 0.6]];
    else { const L = Math.hypot(B[0] - A[0], B[2] - A[2], (B[1] - A[1]) * 0.3); const n = Math.max(1, Math.ceil(L / 1.0)); pts = []; for (let i = 1; i <= n; i++) pts.push([A[0] + (B[0] - A[0]) * i / n, A[1] + (B[1] - A[1]) * i / n, A[2] + (B[2] - A[2]) * i / n, L / n / SPEED]); }
    for (const [x, y, z, dt] of pts) {
      // V7 ENGINE
      const st = V7 ? v7Sample(x, y, z, t, sw) : null;
      const stepDt = st ? dt / st.drag : dt;
      m = Math.min(100, m + (st ? st.rate : rate(sample(x, y, z, t, sw), t)) * stepDt); t += stepDt;
      // /V7 ENGINE
      if (m <= FLOOR || t > tEnd) return null;
      if (e.gateAll && !gateOK(e, t, sw)) return null;   // e.g. a light-bridge fading under Foto's feet
    }
    if (!gateOK(e, t, sw)) return null;
    return { t, m };
  }
  const adj = nodes.map(() => []);
  edges.forEach((e, i) => { adj[e.a].push(i); if (!e.one) adj[e.b].push(i); });
  // --- label setting
  const heap = []; const push = l => { heap.push(l); let i = heap.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (heap[j].t <= heap[i].t) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i; if (l < heap.length && heap[l].t < heap[s].t) s = l; if (r < heap.length && heap[r].t < heap[s].t) s = r; if (s === i) break; [heap[i], heap[s]] = [heap[s], heap[i]]; i = s; } } return top; };
  const labels = new Map(), firstSeen = new Set();
  const add = (node, sw, t, m, prev, step) => {
    // the world changes with time, so an earlier label does not dominate a later one: keep the best luminescence per
    // (node, switches, 0.5 s time bucket); a label is also dropped if the same bucket or the previous one already has more light
    if (!allowWait) { const kk = node + '|' + swKey(sw); if (firstSeen.has(kk)) return; firstSeen.add(kk); } // rush mode: first arrival only, no loitering
    const tb = Math.floor(t * 2), k = node + '|' + swKey(sw) + '|';
    const o1 = labels.get(k + tb), o0 = labels.get(k + (tb - 1));
    if ((o1 && o1.m >= m - 0.5) || (o0 && o0.m >= m + 3)) return;
    if (o1) o1.dead = true;
    const lab = { node, sw, t, m, prev, step }; labels.set(k + tb, lab); push(lab);
  };
  const sw0 = (opts.sw0 || def.swInit(w)).slice();
  add(opts.start ?? nav.start, sw0, t0, opts.m0 ?? 100, null, { type: 'start' });
  let found = null, exp = 0;
  while (heap.length && exp < maxExp) {
    const l = pop(); if (l.dead) continue; exp++;
    if (l.node === nav.goal) { found = l; break; }
    for (const ei of adj[l.node]) {
      const e = edges[ei]; if (BAN.size && (BAN.has(nodes[e.a].name) || BAN.has(nodes[e.b].name))) continue;
      const r = traverse(e, l.node, l.t, l.m, l.sw); if (!r) continue;
      const to = l.node === e.a ? e.b : e.a; add(to, l.sw, r.t, r.m, l, { type: e.kind, edge: ei, gate: e.gateName });
    }
    const nd = nodes[l.node];
    // V7 ENGINE
    if (allowAct && nd.act) { const a = nd.act; const nextVal = a.kind === 'toggle' ? 1 - l.sw[a.sw] : a.kind === 'set' ? (a.v ?? 1) : (l.sw[a.sw] + 1) % a.n;
      if (nextVal !== l.sw[a.sw]) { const sw = l.sw.slice(); sw[a.sw] = nextVal; const P = nd.p, am = Math.min(100, l.m + rateAt(P[0], P[1], P[2], l.t, l.sw) * 0.6);   // acting takes time and drains like standing there
        if (am > FLOOR) add(l.node, sw, l.t + 0.6, am, l, { type: 'act', label: a.label, sw: sw.slice() }); } }
    if (allowWait && !nd.noWait) { let t = l.t, m = l.m, ok = true; const P = nd.p; for (let i = 0; i < 4; i++) { if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, l.sw)) { ok = false; break; } m = Math.min(100, m + rateAt(P[0], P[1], P[2], t, l.sw) * WAITSTEP / 4); t += WAITSTEP / 4; if (m <= FLOOR || t > tEnd) { ok = false; break; } if (nd.waitGate && !gateOK({ gate: nd.waitGate }, t, l.sw)) { ok = false; break; } }
      if (ok) add(l.node, l.sw, t, m, l, { type: 'wait' }); }
    // /V7 ENGINE
  }
  const res = { ok: !!found, expansions: exp, ms: Math.round(performance.now() - T0), t0, f0: t0 / DAY, samples: cache.size };
  if (found) {
    const chain = []; for (let l = found; l; l = l.prev) chain.unshift(l);
    // compress: merge consecutive waits and consecutive walks
    const steps = [];
    for (const l of chain) {
      const s = { type: l.step.type, node: nodes[l.node].name, t: +l.t.toFixed(1), f: +(wrap(l.t) / DAY).toFixed(3), day: Math.floor(l.t / CYC) + 1, m: Math.round(l.m), label: l.step.label, gate: l.step.gate, sw: l.sw.join(''), p: nodes[l.node].p };
      const last = steps[steps.length - 1];
      if (last && s.type === 'wait' && last.type === 'wait') { Object.assign(last, { t: s.t, f: s.f, m: s.m, node: s.node }); continue; }
      steps.push(s);
    }
    res.steps = steps; res.tEndF = +(found.t / DAY).toFixed(3); res.tEnd = +found.t.toFixed(1); res.minMeter = Math.min(...chain.map(l => l.m)).toFixed(0);
  }
  return res;
}
// The naive plan: shortest route by distance from the start, taken immediately, without waiting or using anything.
export function naiveCheck(K, w) {
  const nav = w.nav, nodes = nav.nodes, edges = nav.edges, def = w.def;
  const sw0 = def.swInit(w).slice(), t0 = w.startF * w.day;
  K.setSunAt(t0); def.apply(w, K, t0, true, sw0);
  // straight line: walls crossed
  const S = nodes[nav.start].p, G = nodes[nav.goal].p; let walls = 0;
  for (const b of K.boxes) { if (b.thin || b.y1 < Math.min(S[1], G[1]) + 0.3 || b.y0 > Math.max(S[1], G[1]) + 1) continue; for (let i = 0; i <= 200; i++) { const t = i / 200, x = S[0] + (G[0] - S[0]) * t, z = S[2] + (G[2] - S[2]) * t, px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz; if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) { walls++; break; } } }
  // Dijkstra by distance ignoring light, gates as they are at the start
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1); dist[nav.start] = 0; const done = new Set();
  const adj = nodes.map(() => []); edges.forEach((e, i) => { adj[e.a].push(i); if (!e.one) adj[e.b].push(i); });
  while (true) { let u = -1, best = Infinity; for (let i = 0; i < nodes.length; i++) if (!done.has(i) && dist[i] < best) { best = dist[i]; u = i; } if (u < 0) break; done.add(u);
    for (const ei of adj[u]) { const e = edges[ei]; if (e.gate && !e.gate(w, sw0)) continue; const v = u === e.a ? e.b : e.a; const A = nodes[u].p, B = nodes[v].p; const d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; } } }
  const out = { straightLineWalls: walls };
  if (!isFinite(dist[nav.goal])) { out.shortest = 'no route: the way is shut at the start (a gate/door/bridge must be opened first)'; }
  else { const path = []; for (let v = nav.goal; v >= 0; v = prev[v]) path.unshift(v); out.shortestLen = Math.round(dist[nav.goal]); out.shortestPath = path.map(i => nodes[i].name); }
  // rush: shortest route as if every gate were already open, sprinted right away; where does Foto go dark?
  { const d2 = nodes.map(() => Infinity), pv = nodes.map(() => -1), dn = new Set(); d2[nav.start] = 0;
    while (true) { let u = -1, best = Infinity; for (let i = 0; i < nodes.length; i++) if (!dn.has(i) && d2[i] < best) { best = d2[i]; u = i; } if (u < 0) break; dn.add(u);
      for (const ei of adj[u]) { const e = edges[ei]; const v = u === e.a ? e.b : e.a; const A = nodes[u].p, B = nodes[v].p; const d = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); if (d2[u] + d < d2[v]) { d2[v] = d2[u] + d; pv[v] = u; } } }
    const path = []; for (let v = nav.goal; v >= 0; v = pv[v]) path.unshift(v);
    const R = w.rules, p = new K.V3(); let t = t0, m = 100, died = null, gateShut = null;
    const swR = sw0.slice(); if (nodes.some(n => n.act)) for (const n of nodes) if (n.act && n.act.kind === 'toggle') swR[n.act.sw] = 1; // pretend levers are pulled
    for (let i = 1; i < path.length && !died; i++) {
      const A = nodes[path[i - 1]].p, B = nodes[path[i]].p, L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(1, Math.ceil(L));
      const e = edges.find(e2 => (e2.a === path[i - 1] && e2.b === path[i]) || (e2.b === path[i - 1] && e2.a === path[i]));
      K.setSunAt(t); def.apply(w, K, t, true, swR); if (e && e.gate && !e.gate(w, swR) && !gateShut) gateShut = `${e.gateName || 'gate'} shut at ${nodes[path[i]].name} (f=${(t / w.day).toFixed(2)})`;
      for (let k = 1; k <= n; k++) { const x = A[0] + (B[0] - A[0]) * k / n, y = A[1] + (B[1] - A[1]) * k / n, z = A[2] + (B[2] - A[2]) * k / n, dt = L / n / 8.4;
        K.setSunAt(t); def.apply(w, K, t, true, swR); p.set(x, y, z);
        // V7 ENGINE
        if (w.v7) {
          const st = w.v7.evalRate(p, t, swR);
          const stepDt = dt / st.drag;
          m = Math.min(100, m + st.rate * stepDt); t += stepDt;
        } else {
        // /V7 ENGINE
          let v = K.sunExposure(p); if (def.light) v = Math.max(v, def.light(w, K, p)); if (K.nearLamp(p)) v = -1;
          m = Math.min(100, m + (v < 0 ? 40 : v > 0.62 ? R.sun : v > 0.26 ? -R.dapple : -R.shade) * dt); t += dt;
        // V7 ENGINE
        }
        // /V7 ENGINE
        if (m <= 0) { died = `goes dark at ${nodes[path[i]].name} after ${Math.round(t - t0)} s (f=${(t / w.day).toFixed(2)})`; break; } }
    }
    out.rush = { route: path.map(i => nodes[i].name).join(' > '), result: died || gateShut || `reaches the goal with ${Math.round(m)}% light` };
  }
  return out;
}
