import {open} from './q8lib.mjs';
const L=await open('pixel7-portrait'); const {p}=L;
const r=await p.evaluate(()=>{const s=__game.solve(1,{margin:25}); return {ok:s&&s.ok, keys:s&&Object.keys(s), n:s&&s.steps&&s.steps.length, steps:(s.steps||[]).map(q=>Object.keys(q).map(k=>k+'='+(Array.isArray(q[k])?q[k].map(v=>typeof v==='number'?+v.toFixed(1):v).join(','):(typeof q[k]==='object'?'obj':q[k]))).join(' '))}});
console.log(r.ok,r.keys,r.n); console.log(r.steps.join('\n'));
console.log(JSON.stringify(await p.evaluate(()=>({st:__game.state,card:__game.cardVisible,lam:__game.lamps&&__game.lamps.length,touch:__game.touch&&Object.keys(__game.touch)}))));
await L.b.close();
