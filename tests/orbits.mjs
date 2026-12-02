// v7.2 orbit engine unit checks (node only, no browser): node tests/orbits.mjs
//  - sunorbit math: legacy good-sun arc reproduced; L1 bad-sun orbit matches the v7.1 keyed sweep (bearing within 1.5 deg,
//    same drain gate); determinism; keyed paths; world precession; conjunction windows; every level without an orbit
//    def keeps its authored sun motions.
import { evalMotion } from '../game/movers.js';
import { compileOrbit, LEGACY_GOOD_ORBIT, conjunctionWindows, sepDeg, dirToBearingEl } from '../game/orbits.js';
import { V7_LEVELS } from '../game/levels-v7.js';

let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}: ${msg}`); if (!ok) fails++; };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const L1 = V7_LEVELS.find(l => l.id === 'v7-first-light');
const ctx = { day: L1.day, night: L1.night, cycle: L1.day + L1.night };
const O = compileOrbit(L1.orbit);

// 1. legacy good arc (main.js setSunAt) vs compiled LEGACY_GOOD_ORBIT
let maxG = 0;
const G = compileOrbit({ good: LEGACY_GOOD_ORBIT }).good;
for (let t = 0; t < ctx.day; t += 0.5) {
  const a = Math.PI * t / ctx.day; const old = norm([Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49]);
  const nw = evalMotion(G, t, [], ctx).dir; maxG = Math.max(maxG, sepDeg(old, nw));
}
check(maxG < 0.1, `legacy good arc reproduced (max dev ${maxG.toFixed(3)} deg)`);

// 2. L1 bad sun vs the v7.1 keyed sweep
const el = 20 * Math.PI / 180, A = 34 * Math.PI / 180, uo = 0.25;
const dir = a => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
const OLD = { type: 'keys', period: 20, unit: 'f', mode: 'pingpong', keys: [
  { at: 0, p: dir(-A), i: 0 }, { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 }, { at: uo, p: dir(-A + 2 * A * uo), i: 1 }, { at: 1, p: dir(A), i: 1 }] };
let maxAz = 0, gateMis = 0;
for (let t = 0; t < ctx.cycle; t += 0.05) {
  const po = evalMotion(OLD, t, [], ctx), pn = evalMotion(O.evil, t, [], ctx);
  const bo = dirToBearingEl(norm(po.p))[0], bn = dirToBearingEl(pn.dir)[0];
  maxAz = Math.max(maxAz, Math.abs(((bo - bn + 540) % 360) - 180));
  if ((po.i > 0) !== (pn.i > 0)) gateMis++;
}
check(maxAz < 1.5, `L1 bad-sun bearing matches v7.1 sweep (max dev ${maxAz.toFixed(2)} deg)`);
check(gateMis <= 2, `L1 bad-sun drain gate matches v7.1 (${gateMis} boundary samples differ)`);

// 3. determinism + wrap
const a1 = evalMotion(O.evil, 37.3, [], ctx).dir, a2 = evalMotion(O.evil, 37.3 + ctx.cycle * 3, [], ctx).dir;
check(Math.max(...a1.map((x, i) => Math.abs(x - a2[i]))) < 1e-9, 'sunorbit deterministic and wraps on the level cycle');

// 4. keyed sky path
const K = compileOrbit({ evil: { period: 10, mode: 'loop', keys: [{ at: 0, az: 350, el: 10 }, { at: 1, az: 10, el: 30, i: 0 }] } }).evil;
const k5 = evalMotion(K, 5, [], ctx); const [kaz, kel] = dirToBearingEl(k5.dir);
check(Math.abs(kaz) < 0.01 || Math.abs(kaz - 360) < 0.01, `keys: shortest-arc bearing (${kaz.toFixed(2)})`);
check(Math.abs(kel - 20) < 0.01 && Math.abs(k5.i - 0.5) < 1e-6, `keys: el ${kel.toFixed(2)} i ${k5.i}`);

// 5. world precession turns the whole sky
const W = compileOrbit({ world: { precess: { amp: 30, period: 'cycle', phase: 0.25 } }, good: { ...LEGACY_GOOD_ORBIT } }).good;
const b0 = dirToBearingEl(evalMotion(G, 0, [], ctx).dir)[0], b1 = dirToBearingEl(evalMotion(W, 0, [], ctx).dir)[0];
check(Math.abs(((b1 - b0 + 540) % 360) - 180 - 30) < 0.01, `world precession yaws the sky (+${(b1 - b0).toFixed(2)} deg)`);

// 6. conjunctions
const wins = conjunctionWindows(t => ({ good: evalMotion(O.good, t, [], ctx).dir, evil: evalMotion(O.evil, t, [], ctx).dir }), ctx.day, 8);
check(Array.isArray(wins) && wins.every(w => w[0] < w[1]), `conjunction windows for L1 at 8 deg: ${JSON.stringify(wins)}`);

// 7. other levels: no orbit def -> untouched
const others = V7_LEVELS.filter(l => l.id !== 'v7-first-light');
check(others.every(l => !l.orbit), `L2-L8 have no orbit def (legacy suns unchanged): ${others.map(l => l.id).join(', ')}`);
check(!!(L1.orbit && L1.suns && L1.suns.evil && !L1.suns.evil.motion), 'L1 bad sun is driven by its orbit def only');

console.log(fails ? `RESULT: FAIL (${fails})` : 'RESULT: PASS');
process.exit(fails ? 1 : 0);
