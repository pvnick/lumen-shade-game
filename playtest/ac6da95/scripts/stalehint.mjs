// A hint flashed in one level survives a level switch (e.g. the Vale's "Sun Beacon" line shows in the Drifting Isles).
import { open, shot } from './lib.mjs';
const { b, p } = await open('?capture&q=low', { w: 960, h: 540 });
await p.waitForFunction('window.__game.frame');
const r = await p.evaluate(() => { const G = __game; G.startGame(0); G.frame(10, false); G.startGame(5); document.getElementById('lvlCard').classList.add('hidden'); G.frame(30); return { level: G.world.def.name, hint: document.getElementById('hint').textContent }; });
await shot(p, 'stale_hint_isles'); console.log(JSON.stringify(r)); await b.close();
