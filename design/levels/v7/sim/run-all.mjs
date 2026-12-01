// v7 draft harness runner: solver variants + per-room checks + soft-lock audit, per preset. Usage: node run-all.mjs [levels] [presets] [auditN]
import { compile, solve, naive, light, clock, PRESETS, CELL } from './engine.mjs';
import { LEVELS } from './levels-v7.mjs';
import fs from 'fs';
const which = (process.argv[2] || '1,2,3,4,5,6,7,8').split(',').map(Number), presets = (process.argv[3] || 'high,low,mobile').split(','), AN = +(process.argv[4] || 12);
const out = []; let bad = 0; const flag = (cond, msg) => { if (!cond) { bad++; console.log('   !! ' + msg); } return cond; };
// teach-before-combine across the sequence
{ const taught = new Set(['sun-shade']); for (const L of LEVELS) for (const r of L.rooms) { const unk = r.uses.filter(u => !taught.has(u) && !r.teaches.includes(u)); flag(!unk.length, `L${L.n} ${r.name} uses untaught ${unk}`); if (r.teaches.length > 1 && !r.teaches.every(t => ['tug-front', 'braziers', 'sun-shade', 'ward-wait'].includes(t))) flag(false, `L${L.n} ${r.name} teaches ${r.teaches.length} new things`); if (r.combine) flag(r.teaches.length === 0 || r.teaches.length === 1, `combine room ${r.name}`); r.teaches.forEach(t => taught.add(t)); } }
for (const L of LEVELS.filter(l => which.includes(l.n))) { const W = compile(L);
  flag(W.lamps.some(l => l.start && l.x === W.start[0] && l.z === W.start[1]), `L${L.n} start not at a lamp`);
  // lamps are absolute wards: never hazardous at any time
  for (const lp of W.lamps) for (let t = 0; t < W.CYC; t += 0.5) if (light(W, lp.x, lp.z, t, W.swInit || [], PRESETS.low) !== 'lamp') { flag(false, `lamp ${lp.name} unsafe at t ${t}`); break; }
  for (const pre of presets) { const P = PRESETS[pre];
    const rec = { level: L.n, name: L.name, preset: pre, runs: {} };
    console.log(`\n== L${L.n} ${L.name} [${pre}]`);
    for (const o of [{ tag: 'default' }, { tag: 'margin15', margin: 15 }, { tag: 'margin25', margin: 25 }, { tag: 'rush', wait: false }, { tag: 'rushSprint', wait: false, sprint: true }, ...(L.acts ? [{ tag: 'noAct', act: false }] : [])]) {
      const r = solve(W, { ...o, preset: pre }); rec.runs[o.tag] = { ok: r.ok, secs: r.secs, minM: r.minM };
      console.log('  ' + o.tag.padEnd(11), r.ok ? `ok  ${String(r.secs).padStart(6)} s  minM ${String(r.minM).padStart(3)}  ends ${r.endF.f != null ? 'f ' + r.endF.f.toFixed(3) : 'night'}` : 'no plan');
      if (['default', 'margin15', 'margin25'].includes(o.tag)) flag(r.ok, `${pre} L${L.n} ${o.tag} must solve`); else flag(!r.ok, `${pre} L${L.n} ${o.tag} must FAIL`);
      if (o.tag === 'margin25' && r.ok) rec.plan = r; }
    const nv = naive(W, { preset: pre }); rec.naive = nv.result; console.log('  naive      ', nv.result); flag(!/REACHES/.test(nv.result), `${pre} L${L.n} naive reaches goal`);
    // per-room: from each room's lamp at the moment the margin-25 plan reaches it, full light
    rec.rooms = [];
    const plan = rec.plan;
    for (const [k, room] of L.rooms.entries()) { const lp = W.lamps.find(l => l.x >= room.x0 && l.x <= room.x1);
      const lab = plan ? plan.chain.find(l => l.x === lp.x && l.z === lp.z) : null; if (!lab) { flag(false, `L${L.n} plan misses ${lp.name}`); continue; }
      const gt = (x, z) => x > room.x1 || (W.goal[0] === x && W.goal[1] === z);
      const base = { preset: pre, start: [lp.x, lp.z], t0: lab.t, sw0: lab.sw, goalTest: gt };
      const s = solve(W, base), rr = solve(W, { ...base, wait: false }), rs = solve(W, { ...base, wait: false, sprint: true });
      // the minimum light inside this room on the full margin-25 plan
      const inRoom = plan.chain.filter(l => l.x >= room.x0 && l.x <= room.x1); const planMin = Math.round(Math.min(...inRoom.map(l => l.m)));
      const nvr = naive(W, { preset: pre, start: [lp.x, lp.z], t0: lab.t, sw0: lab.sw, goal: (() => { const c = plan.chain.find(l => l.x > room.x1) || plan.chain[plan.chain.length - 1]; return [c.x, c.z]; })() });
      // blind go: leave the lamp at once (walking, then sprinting) at each of 40 arrival moments (plan arrival + 0..39 s)
      let bf = 0, bfs = 0; for (let k = 0; k < 40; k++) { const b2 = { ...base, t0: lab.t + k, wait: false }; if (!solve(W, b2).ok) bf++; if (!solve(W, { ...b2, sprint: true }).ok) bfs++; }
      const routeCatch = !/REACHES/.test(nvr.result) && !/blocked/.test(nvr.result);
      const hasAct = L.acts && W.rows.some((row, z) => [...row].some((c, x) => x >= room.x0 && x <= room.x1 && L.acts[c]));
      const actCatch = !!hasAct && !solve(W, { ...base, act: false }).ok;
      const catchBites = bf / 40 >= 0.3 || routeCatch || actCatch;
      const isLamp = (l) => W.lamps.some(q => q.x === l.x && q.z === l.z);
      // skippable waits: at a lamp (lamp fast-forward) or in full sun (sun-skip, v7 forward-scan rule); everything else is active time
      const skippable = (l) => isLamp(l) || light(W, l.x, l.z, l.prev.t, l.prev.sw, P) === 'sun';
      const lampWait = s.ok ? s.chain.filter(l => l.type === 'wait' && skippable(l)).reduce((a, l) => a + (l.t - l.prev.t), 0) : 0;
      // longest active stretch between two lamp visits (what a death costs you)
      let maxStretch = 0; if (s.ok) { let acc = 0; for (const l of s.chain) { if (l.prev) { const dt = l.t - l.prev.t; if (!(l.type === 'wait' && skippable(l))) acc += dt; } if (isLamp(l)) { maxStretch = Math.max(maxStretch, acc); acc = 0; } } maxStretch = Math.max(maxStretch, acc); }
      const x = { room: room.name, lamp: lp.name, arriveF: clock(W, lab.t).f, secs: s.ok ? s.secs : null, active: s.ok ? +(s.secs - lampWait).toFixed(1) : null, lampWait: +lampWait.toFixed(1), stretch: +maxStretch.toFixed(1), minM: s.ok ? s.minM : null, planMin, rush: rr.ok ? 'passes' : 'fails', sprint: rs.ok ? 'passes' : 'fails', blindFail: Math.round(100 * bf / 40), blindFailSprint: Math.round(100 * bfs / 40), routeCatch, actCatch, naive: nvr.result.replace(/ after.*/, ''), catchBites };
      rec.rooms.push(x); console.log(`   R${k + 1} ${room.name.padEnd(24)} arrive f ${x.arriveF != null ? x.arriveF.toFixed(2) : 'nt'}  solo ${x.secs}s (active ${x.active}s, longest lamp-to-lamp ${x.stretch}s) minM ${x.minM}  plan-min ${planMin}  blind-go fails ${x.blindFail}% (sprint ${x.blindFailSprint}%)${x.actCatch ? '  no-act fails' : ''}  naive: ${x.naive}`);
      flag(s.ok, `${pre} L${L.n} room ${room.name} solo solve`); if (!room.rest) flag(catchBites, `${pre} L${L.n} room ${room.name}: rush, sprint and naive all pass (no catch)`); }
    // soft-lock audit: every lamp x every switch state x AN start times over the cycle, 2-cycle horizon
    const nsw = (W.swInit || []).length; const sws = [[]]; for (let i = 0; i < nsw; i++) { const o2 = sws.splice(0); for (const s of o2) for (const v of [0, 1]) sws.push([...s, v]); }
    let runs = 0, fails = [], worst = 0, worstMin = 100;
    for (const lp of W.lamps) for (const sw of sws) for (let k = 0; k < AN; k++) { const t0 = W.CYC * k / AN;
      const r = solve(W, { preset: pre, start: [lp.x, lp.z], t0, sw0: sw, maxExp: 600000 }); runs++;
      if (!r.ok) fails.push(`${lp.name} sw=${sw.join('') || '-'} t0=${t0.toFixed(0)}`); else { worst = Math.max(worst, r.secs); } }
    rec.audit = { runs, softlocks: fails.length, worst: Math.round(worst), fails: fails.slice(0, 10) };
    console.log(`  AUDIT ${runs} runs (${W.lamps.length} lamps x ${sws.length} switch states x ${AN} times): ${fails.length} soft-locks, worst time-to-goal ${Math.round(worst)} s`); fails.slice(0, 6).forEach(f => console.log('     FAIL', f));
    flag(!fails.length, `${pre} L${L.n} soft-locks`);
    delete rec.plan; out.push(rec); } }
// moving-wall speeds (m/s) for the "never outruns a walking Foto when warned" rule
console.log('\nMOVING WALL PEAK SPEEDS (m/s)');
for (const L of LEVELS.filter(l => which.includes(l.n))) for (const m of L.mech) { let v = null, kind = m.kind || (['front', 'tide', 'shutter', 'gaze', 'mirror'].includes(m.type) ? 'wall' : m.type === 'cloud' ? 'shade' : 'wall');
  if (m.type === 'front') v = m.amp * CELL * Math.PI / m.period; else if (m.type === 'sway') v = m.amp * CELL * 2 * Math.PI / m.period; else if (m.type === 'cloud') v = m.speed; else if (m.type === 'rotor') v = m.r1 * CELL * 2 * Math.PI / m.period; else if (m.type === 'gaze') v = m.swing ? 'swing ' + (4 * m.swing.amp / m.period).toFixed(0) + ' deg/s (constant)' : (360 / m.period).toFixed(0) + ' deg/s';
  if (v != null) console.log(`  L${L.n} ${m.type.padEnd(7)} ${String(kind).padEnd(5)} ${typeof v === 'number' ? v.toFixed(1) : v}${m.type === 'front' || m.type === 'cloud' ? (typeof v === 'number' && v < 4.76 * 0.8 ? '  (slower than a walking Foto on mobile: OK)' : '  (FASTER than walking)') : '  (crossing hazard: telegraphed rhythm)'}`); }
fs.writeFileSync(process.env.OUT || `results-${presets.join("-")}.json`, JSON.stringify(out, null, 1));
console.log(bad ? `\nRESULT: ${bad} check(s) failed` : '\nRESULT: PASS (all checks)');
