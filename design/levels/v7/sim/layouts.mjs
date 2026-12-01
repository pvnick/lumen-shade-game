import { compile } from './engine.mjs';
import { LEVELS } from './levels-v7.mjs';
for (const L of LEVELS) { const W = compile(L); console.log(`### L${L.n} ${L.name}  (${W.rows[0].length} x ${W.rows.length} cells, 1 cell = 4 m; day ${L.day} s, night ${L.night} s, start f ${L.startF})`);
  console.log('lamps: ' + W.lamps.map(l => `${l.name} (${l.x},${l.z})`).join(', '));
  console.log('```'); const ruler = [...Array(W.rows[0].length)].map((_, i) => i % 10 === 0 ? String(i / 10 % 10) : ' ').join(''); console.log('   ' + ruler); W.rows.forEach((r, z) => console.log(String(z).padStart(2) + ' ' + r)); console.log('```\n'); }
