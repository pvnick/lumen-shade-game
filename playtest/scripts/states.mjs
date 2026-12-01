// Key-state stills (high quality) for the multimodal review: light classes, near death, rekindle, day->night, UI.
import { open } from './lib.mjs';
const D = '/workspace/lumen-playtest/review/stills/';
const { b, p } = await open('?capture&q=high', { w: 960, h: 540 });
await p.waitForFunction('window.__game.frame');
const s = n => p.screenshot({ path: D + n + '.png' });
const go = (l, f) => p.evaluate((l, f) => { const G = __game; G.startGame(l); document.getElementById('lvlCard').classList.add('hidden'); if (f !== undefined) G.setTime(f); G.frame(2, false); }, l, f);
// find spots of each light class in the Canopy and Temple at their start times
for (const l of [2, 4, 5]) { await go(l); const spots = await p.evaluate(() => { const G = __game, nav = G.world.nav, out = {}; for (const n of nav.nodes) { const e = G.expAt(n.p[0], n.p[1], n.p[2]); const c = e >= 2 ? 'lamp' : e > 0.62 ? 'sun' : e > 0.26 ? 'dapple' : 'shade'; if (!out[c]) out[c] = n.p; } return out; });
  for (const [c, pt] of Object.entries(spots)) { await p.evaluate(pt => { const G = __game; G.teleport(pt[0], pt[1], pt[2]); G.frame(25, false); G.frame(1); }, pt); await s(`L${l}_${c}`); } }
// near death in deep shade (Temple start)
await go(4); await p.evaluate(() => { const G = __game; G.frame(30 * 8, false); G.frame(1); }); await s('L4_near_death');
// rekindle at a lamp after going dark (Canopy)
await go(2); await p.evaluate(() => { const G = __game, L = G.world.lamps[0]; G.teleport(L.pos.x + 0.2, L.pos.y, L.pos.z + 1.6); G.frame(5, false); G.teleport(L.pos.x + 12, L.pos.y, L.pos.z + 6); G.die(); G.frame(15); }); await s('L2_dark_beat');
await p.evaluate(() => { __game.frame(22); }); await s('L2_rekindle');
// day -> night in the Vale and the Isles
for (const [l, fs] of [[0, [0.55, 0.85, 0.97, 1.1]], [5, [0.5, 0.9, 1.05]]]) for (const f of fs) { await go(l, f); await p.evaluate(() => __game.frame(10)); await s(`L${l}_f${f}`); }
// Vale death overlay, level menu, solved screen
await go(0); await p.evaluate(() => { __game.die(); __game.frame(60); }); await s('ui_vale_dead');
await go(1); await p.evaluate(() => __game.levelMenu()); await p.evaluate(() => __game.frame(1)); await s('ui_levels'); await p.evaluate(() => __game.levelMenu());
await p.evaluate(() => { const G = __game, w = G.world; G.teleport(w.goal.x, w.goal.y, w.goal.z); G.frame(30); }); await s('ui_solved');
await b.close(); console.log('done');
