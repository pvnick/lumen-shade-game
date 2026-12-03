import {open} from './q8lib.mjs';
const L=await open('pixel7-portrait'); const {p}=L; const t0=Date.now(); const stamp=()=>Math.round((Date.now()-t0)/1000);
p.on('pageerror',e=>console.log('ERR@'+stamp(),e.message.slice(0,60)));
await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.158); G.teleport(21000,G.groundAt(21000,70)+0.05,70);});
await L.step(30); console.log('stepped',stamp());
const SC=await L.rect('#stick'); await L.touch('touchStart',[[SC.x+SC.w/2,SC.y+SC.h/2,1]]); await L.touch('touchMove',[[SC.x+SC.w/2,SC.y+SC.h/2-40,1]]); console.log('touch',stamp());
for(let i=0;i<60;i++){ await L.step(3); }
console.log('walked',stamp(), await p.evaluate(()=>[__game.P.pos.z, __game.world.cine.active])); await new Promise(r=>setTimeout(r,4000)); console.log('end',stamp(),L.errs.length);
await L.touch('touchEnd',[]); await L.b.close();
