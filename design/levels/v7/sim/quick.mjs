import { compile, solve, naive, light, PRESETS } from './engine.mjs';
import { LEVELS } from './levels-v7.mjs';
const which = (process.argv[2] || '1').split(',').map(Number), pre = process.argv[3] || 'high';
for (const L of LEVELS.filter(l => which.includes(l.n))) { const W = compile(L);
  console.log(`\n== ${L.n} ${L.name} start=${W.start} goal=${W.goal} lamps=${W.lamps.map(l => l.name + '@' + l.x).join(', ')}`);
  for (const o of [{ tag: 'default' }, { tag: 'm25', margin: 25 }, { tag: 'rush', wait: false }, { tag: 'rushSprint', wait: false, sprint: true }, { tag: 'noAct', act: false }]) {
    const r = solve(W, { ...o, preset: pre }); console.log(o.tag.padEnd(10), r.ok ? `ok ${r.secs}s minM ${r.minM} end f=${r.endF.f?.toFixed(3) ?? 'night'}` : `FAIL (exp ${r.exp})`);
    if (r.ok && o.tag === 'm25') for (const s of r.steps) console.log('    ', s.type, `(${s.x},${s.z})`, `t ${s.t.toFixed(1)}-${s.t1.toFixed(1)} f ${((s.t % W.CYC) / W.day).toFixed(3)}`, 'm', s.m1); }
  console.log('naive', JSON.stringify(naive(W, { preset: pre }))); }
