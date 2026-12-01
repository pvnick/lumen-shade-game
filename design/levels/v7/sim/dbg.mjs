import { compile, light, PRESETS } from './engine.mjs';
import { LEVELS } from './levels-v7.mjs';
const [n, x0, x1, z0, z1, t0, t1, dt] = process.argv.slice(2).map(Number);
const W = compile(LEVELS.find(l => l.n === n)); const ch = { wall: '#', shade: 's', night: 'n', dapple: 'd', moon: 'm', sun: '.', lamp: 'L' };
for (let t = t0; t <= t1; t += dt) { const lines = []; for (let z = z0; z <= z1; z++) { let s = ''; for (let x = x0; x <= x1; x++) s += W.at(x, z) === '#' ? ' ' : ch[light(W, x, z, t, W.swInit || [], PRESETS.high)]; lines.push(s); } console.log(`t=${t} f=${(t % W.CYC / W.day).toFixed(3)}\n` + lines.join('\n')); }
