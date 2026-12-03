import {open} from './r8lib.mjs'; import fs from 'fs';
const DEV=process.argv[2]||'desktop'; const TAG=process.argv[3]||'after'; const OUT='/workspace/lumen-playtest/preview6d95468/sky/'; fs.mkdirSync(OUT,{recursive:true});
const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
const info=await p.evaluate(()=>{const i=__game.v7.info; return i?JSON.stringify(i).slice(0,600):null;}); console.log('info',info);
for(let k=0;k<8;k++){
  const yaw=k*Math.PI/4;
  await p.evaluate(([yaw])=>{const G=__game; G.world.fingers.reset(); G.hideCard(); G.setTime(0.3); G.meter=100; G.teleport(21000,G.groundAt(21000,209)+0.05,209); G.yaw=yaw; G.pitch=0.0; G.dist=6;},[yaw]); await L.step(20);
  await L.shot(OUT+TAG+'_'+DEV+'_yaw'+k+'.png');
}
await L.b.close();
