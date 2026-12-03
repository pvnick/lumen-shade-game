import {open} from './q8lib.mjs';
const L=await open('desktop'); const {p}=L;
console.log(await p.evaluate(()=>{const G=__game; G.hideCard(); G.meter=50; const m1=G.meter; G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,70)+0.05,70); G.yaw=Math.PI; G.pitch=0.5; G.dist=7; return {m1,hasFrame:!!G.frame}}));
await L.step(10); console.log(JSON.stringify(await L.snap()));
await L.shot('/workspace/lumen-playtest/preview8c/shots/t1.png');
await p.evaluate(()=>{__game.keys.KeyW=true}); await L.step(60); await p.evaluate(()=>{__game.keys.KeyW=false}); console.log(JSON.stringify(await L.snap()));
await L.shot('/workspace/lumen-playtest/preview8c/shots/t2.png');
console.log(L.errs); await L.b.close();
