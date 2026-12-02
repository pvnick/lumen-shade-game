// v7.2 orbit engine unit checks (node only, no browser): node tests/orbits.mjs
//  - sunorbit math: the built-in day arc reproduced; the orbit form of LD's L1 Western Gaze matches L1's keyed EVIL_MOTION
//    (azimuth within 1.5 deg, same drain gate); determinism; keyed paths; world precession; conjunction windows
//  - L1 data follows LD ORBIT-L1.md (good motion null, evil keys unchanged, look inverse); L2-L8 untouched
import { evalMotion } from '../game/movers.js';
import { compileOrbit, LEGACY_GOOD_ORBIT, conjunctionWindows, sepDeg, dirToBearingEl } from '../game/orbits.js';
import { V7_LEVELS } from '../game/levels-v7.js';

let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}: ${msg}`); if (!ok) fails++; };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const L1 = V7_LEVELS.find(l => l.id === 'v7-first-light');
const ctx = { day: L1.day, night: L1.night, cycle: L1.day + L1.night };
// orbit form of LD ORBIT-L1.md's Western Gaze (azimuth 180 +/- 34, el 20, 20 s ping-pong, rests for u < 0.24)
const O = compileOrbit({ evil: { period: 20, mode: 'pingpong', sweep: [-34, 34], node: 180, tilt: 90, lat: 20, on: [[0.24, 1]], ramp: 0.01 }, good: { ...LEGACY_GOOD_ORBIT } });

// 1. legacy good arc (main.js setSunAt) vs compiled LEGACY_GOOD_ORBIT
let maxG = 0;
const G = compileOrbit({ good: LEGACY_GOOD_ORBIT }).good;
for (let t = 0; t < ctx.day; t += 0.5) {
  const a = Math.PI * t / ctx.day; const old = norm([Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49]);
  const nw = evalMotion(G, t, [], ctx).dir; maxG = Math.max(maxG, sepDeg(old, nw));
}
check(maxG < 0.1, `legacy good arc reproduced (max dev ${maxG.toFixed(3)} deg)`);

// 2. orbit form vs L1's keyed EVIL_MOTION (the live L1 data)
const OLD = L1.suns.evil.motion;
let maxAz = 0, gateMis = 0;
for (let t = 0; t < ctx.cycle; t += 0.05) {
  const po = evalMotion(OLD, t, [], ctx), pn = evalMotion(O.evil, t, [], ctx);
  const bo = dirToBearingEl(norm(po.p))[0], bn = dirToBearingEl(pn.dir)[0];
  maxAz = Math.max(maxAz, Math.abs(((bo - bn + 540) % 360) - 180));
  if ((po.i > 0) !== (pn.i > 0)) gateMis++;
}
check(maxAz < 1.5, `orbit form of the Western Gaze matches L1 EVIL_MOTION azimuth (max dev ${maxAz.toFixed(2)} deg)`);
check(gateMis <= 2, `orbit form of the Western Gaze matches L1 drain gate (${gateMis} boundary samples differ)`);
const az = [0, 5, 10, 15, 20].map(t => dirToBearingEl(norm(evalMotion(OLD, t, [], ctx).p))[0].toFixed(1));
check(Math.abs(+az[0] - 214) < 0.2 && Math.abs(+az[1] - 180) < 1 && Math.abs(+az[2] - 146) < 0.2, `azimuth convention = LD/engine (0 E, 90 N, 180 W): gaze at t=0/5/10/15/20 s (20 s = full ping-pong round trip) -> ${az.join(' / ')}`);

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
check(others.every(l => !l.orbit && !(l.suns && l.suns.evil && l.suns.evil.look && l.suns.evil.look.kind === 'inverse')), `L2-L8: no orbit def, no inverse look (opted out): ${others.map(l => l.id).join(', ')}`);
check(!L1.orbit && !(L1.suns.good && L1.suns.good.motion), 'L1 good sun: motion null -> built-in Dawn Hearth arc (LD ORBIT-L1.md)');
check(L1.suns.evil.motion && L1.suns.evil.motion.type === 'keys' && L1.suns.evil.motion.period === 20 && JSON.stringify(L1.suns.evil.window) === '[0.24,0.96]', 'L1 counter-sun: EVIL_MOTION keys + window [0.24, 0.96] unchanged');
const L8 = V7_LEVELS.find(l => l && l.id === 'v7-rimeglass-crevasse');
check(L8 && L8.suns && L8.suns.evil && L8.suns.evil.look && L8.suns.evil.look.kind === 'legacy', 'L8 drain sun explicitly opts out of the inverse default (look: legacy)');
check(!L1.suns.evil.look && L1.suns.evil.effect === 'drain' && L1.suns.evil.color === 0xb828ff, 'L1 does not set suns.evil.look (inverse is the drain default), color 0xb828ff');
check(L1.rooms[0].counterSunMode === 'faint' && L1.events.find(e => e.id === 'b1_dawn').fx.counterSunMode === 'faint', 'L1 Act 1 room/event counterSunMode is faint');
const b6 = L1.events.find(e => e.id === 'b6_relight_resolve');
check(b6 && b6.fx.keepCounterSunHorizon && b6.fx.counterSunMode === 'faint', 'L1 b6 keepCounterSunHorizon + faint');

console.log(fails ? `RESULT: FAIL (${fails})` : 'RESULT: PASS');
process.exit(fails ? 1 : 0);
