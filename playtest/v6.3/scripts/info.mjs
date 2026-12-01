import { open } from './lib.mjs';
const { b, p, errs } = await open('?capture&autoplay&q=low&level=1', { w: 640, h: 360 });
await p.waitForFunction('window.__game.frame');
const r = await p.evaluate(() => { const G = __game, out = [];
  for (let i = 0; i < G.LEVELS.length; i++) { G.enter(i); const w = G.world;
    out.push({ i, name: (w.def || {}).name || 'Vale', start: w.def ? w.def.start : null, goal: w.goal ? [w.goal.x, w.goal.y, w.goal.z, w.goal.r] : null, bounds: w.bounds, killY: w.killY, floorY: w.floorY, day: w.day, night: w.night, startF: w.startF, rules: w.rules,
      lamps: G.lamps.map ? null : null, lampsW: w.lamps.map(l => [l.name, +l.pos.x.toFixed(1), +l.pos.y.toFixed(1), +l.pos.z.toFixed(1), l.r, l.respawn]), inter: (w.inter || []).map(t => [t.label ? t.label() : '?', +t.pos.x.toFixed(1), +t.pos.y.toFixed(1), +t.pos.z.toFixed(1)]),
      events: (w.events || (w.def && w.def.events) || []).map(e => [e.f, e.text]), hasStartOK: !!(w.def && w.def.startOK), intro: w.def && w.def.intro }); }
  return out; });
console.log(JSON.stringify(r, null, 1)); console.log('ERRS', errs); await b.close();
