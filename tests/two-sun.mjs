#!/usr/bin/env node
// Two-sun shade offset (game/two-sun.js): o = w_g * (-G.xz / G.y) + w_e * (E.xz / E.y). Pure maths, no browser.
import { twoSunOffset, twoSunAt, sunRun, evilModeAt, TWO_SUN } from '../game/two-sun.js';

let fails = 0;
const check = (c, m) => { if (c) console.log('PASS: ' + m); else { fails++; console.error('FAIL: ' + m); } };
const n = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const deg = (az, el) => n(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));   // az 0 = +x (east)
const D = Math.PI / 180;
const f = (o) => `[${o.map(v => v.toFixed(2)).join(', ')}]`;

// good sun alone
const gE30 = twoSunOffset(deg(0, 30 * D), 1, null, 0);
check(gE30[0] < -1.6 && Math.abs(gE30[1]) < 1e-9, `good sun east 30 deg -> shade west, 1.73 m per m (${f(gE30)})`);
const gE60 = twoSunOffset(deg(0, 60 * D), 1, null, 0);
check(Math.abs(gE60[0]) < Math.abs(gE30[0]), `higher good sun -> shorter shade (${f(gE60)} vs ${f(gE30)})`);
const gLow = twoSunOffset(deg(0, 3 * D), 1, null, 0);
check(Math.abs(Math.hypot(...gLow) - TWO_SUN.maxRun) < 1e-9, `grazing good sun capped at ${TWO_SUN.maxRun} m per m (${f(gLow)})`);
check(sunRun(deg(0, -5 * D)) === null && Math.hypot(...twoSunOffset(deg(0, -5 * D), 1, null, 0)) === 0, 'good sun below the horizon casts nothing');

// evil sun alone (west, 20 deg like L1)
const evW = deg(Math.PI, 20 * D);
const eFull = twoSunOffset(null, 0, evW, 1);
check(eFull[0] < -2.5 && Math.abs(eFull[1]) < 1e-9, `evil sun full in the west -> shade pulled west (toward it), ${(-eFull[0]).toFixed(2)} m per m (${f(eFull)})`);
const eFaint = twoSunOffset(null, 0, evW, 0);
check(Math.hypot(...eFaint) === 0, `evil sun faint (w_e 0) -> no pull (${f(eFaint)})`);

// interplay: good sun in the west + full evil sun in the west cancel; good sun east + evil west add (both push west)
const both = twoSunOffset(deg(Math.PI, 20 * D), 1, evW, 1);
check(Math.hypot(...both) < 1e-9, `good + evil suns at the same spot cancel (inverse light) (${f(both)})`);
const add = twoSunOffset(deg(0, 40 * D), 1, evW, 1);
check(add[0] < gE30[0] && add[0] >= -TWO_SUN.maxRun - 1e-9, `good east + evil west both push the shade west, summed run capped (${f(add)})`);

// presence ladder by room (L1 rooms): Act 1 faint = 0, Act 2 smudge = 0.35, Act 3 full = 1
const def = { rooms: [
  { id: 'act1_meadow', rect: [-16, 0, 16, 84], counterSunMode: 'faint' },
  { id: 'act2_spine', rect: [-16, 84, 16, 138], counterSunMode: 'smudge' },
  { id: 'act3_basin', rect: [-16, 206, 16, 266], counterSunMode: 'full' }] };
const pres = { G: deg(0, 30 * D), wg: 1, E: evW, weOn: 1 };
const a1 = twoSunAt(pres, def, 9.6, 78.6), a2 = twoSunAt(pres, def, -9.8, 108), a3 = twoSunAt(pres, def, -13.2, 220);
check(a1.we === 0 && Math.abs(a1.o[0] - gE30[0]) < 1e-9, `Act 1 (faint): evil pull is off, good sun only (${f(a1.o)}, w_e ${a1.we})`);
check(a2.we === TWO_SUN.EVIL_MODE_W.smudge && a2.o[0] < a1.o[0], `Act 2 (smudge): partial pull (${f(a2.o)}, w_e ${a2.we})`);
check(a3.we === 1 && a3.o[0] <= a2.o[0], `Act 3 (full): full pull (${f(a3.o)}, w_e ${a3.we})`);
check(evilModeAt(def, 0, 300) === 'hidden', 'outside every room: hidden (no pull)');
const off = twoSunAt({ ...pres, weOn: 0 }, def, -13.2, 220);
check(off.we === 0, 'evil sun inactive (outside its window / parked after the win): no pull even in Act 3');

console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
