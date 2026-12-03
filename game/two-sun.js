// Two-sun shade offset (L1 only, branch l1-two-sun-shade). Paul, Dec 3 4:58 PM: "All shade should move based on the
// movement of the sun and its interplay with the evil sun."
//
// One shade patch per object, attached at its base. Its far end sits at   base + h * o,   with the offset per metre of
// height
//
//     o = w_g * ( -G.xz / G.y )  +  w_e * ( E.xz / E.y )
//
//   G  unit vector toward the good sun. Its light throws shade to the OPPOSITE side, longer when the sun is low.
//   E  unit vector toward the evil sun. It is inverse light: it pulls shade TOWARD itself, again longer when it is low.
//   w_g  good-sun presence, 0..1: smoothstep of its elevation (G.y 0.02 -> 0.12, about 1 deg to 7 deg). 0 at night.
//   w_e  evil-sun presence, 0..1 = gameplay presence x the act's visibility:
//          gameplay presence: 0 unless the evil sun is active (its drain window, not parked after the win), times its
//          live intensity, times smoothstep of its elevation (E.y 0.02 -> 0.15). Same terms the inverse-shade grade
//          uses (movers.js antiSun.shadeTarget), so the pull fades in and out with the visible violet wash.
//          act visibility: the room the SHADE SOURCE stands in (def.rooms counterSunMode), mapped by EVIL_MODE_W:
//          faint (Act 1 meadow) 0, smudge (Act 2) 0.35, full (Act 3 basin) 1. Position based, so the solver (which
//          queries future times) and the live game always agree.
//
// Guards: each sun's run (|xz| / y) is capped at maxRun m per m of height (Art's 3.6 grazing cap); a sun at or below
// the horizon (y <= 0.02) contributes nothing; the summed offset is capped at maxRun as well.
export const TWO_SUN = {
  maxRun: 3.6,
  good: { y0: 0.02, y1: 0.12 },
  evil: { y0: 0.02, y1: 0.15 },
  EVIL_MODE_W: { hidden: 0, faint: 0, smudge: 0.35, full: 1 },
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// run per metre of height for one sun direction d (toward that sun), capped; null when the sun is down
export function sunRun(d, cap = TWO_SUN.maxRun) {
  if (!d || !(d.y > 0.02)) return null;
  let x = d.x / d.y, z = d.z / d.y;
  const L = Math.hypot(x, z);
  if (L > cap) { x *= cap / L; z *= cap / L; }
  return [x, z];
}

// the formula above, pure: G, E = {x, y, z} toward each sun (either may be null), wg / we presences
export function twoSunOffset(G, wg, E, we, cap = TWO_SUN.maxRun) {
  let ox = 0, oz = 0;
  const g = wg > 0 ? sunRun(G, cap) : null, e = we > 0 ? sunRun(E, cap) : null;
  if (g) { ox -= wg * g[0]; oz -= wg * g[1]; }
  if (e) { ox += we * e[0]; oz += we * e[1]; }
  const L = Math.hypot(ox, oz);
  if (L > cap) { ox *= cap / L; oz *= cap / L; }
  return [ox, oz];
}

// live presences from the engine state (the solver sets the same state for the time it queries, via setSunAt + apply)
export function sunPresence(K, w) {
  const G = K.sunDir || null;
  const wg = G ? smooth(TWO_SUN.good.y0, TWO_SUN.good.y1, G.y) : 0;
  const ev = w && w.v7 && w.v7.evilSun;
  let E = null, weOn = 0;
  if (ev && ev.dir) {
    E = ev.dir;
    weOn = (ev.active && !(w.v7.antiSun && w.v7.antiSun.parked)) ? Math.min(1, ev.curIntensity || 0) * smooth(TWO_SUN.evil.y0, TWO_SUN.evil.y1, E.y) : 0;
  }
  return { G, wg, E, weOn };
}

// act visibility weight of the evil sun at a local (lx, lz) point: the room's counterSunMode mapped through EVIL_MODE_W
export function evilModeAt(def, lx, lz) {
  for (const rm of (def && def.rooms) || []) {
    const r = rm.rect;
    if (r && lx >= r[0] && lx <= r[2] && lz >= r[1] && lz <= r[3]) return rm.counterSunMode || 'hidden';
  }
  return 'hidden';
}
export function evilModeW(def, lx, lz) { return TWO_SUN.EVIL_MODE_W[evilModeAt(def, lx, lz)] ?? 0; }

// offset per metre of height for a shade source at local (lx, lz) right now; pres = sunPresence(K, w) (pass it in to
// share one read across sources). Returns { o, wg, we, pres } where pres = max(wg, we) says how strongly shade exists.
export function twoSunAt(pres, def, lx, lz) {
  const we = pres.weOn * evilModeW(def, lx, lz);
  const o = twoSunOffset(pres.G, pres.wg, pres.E, we);
  return { o, wg: pres.wg, we, pres: Math.max(pres.wg, we) };
}
