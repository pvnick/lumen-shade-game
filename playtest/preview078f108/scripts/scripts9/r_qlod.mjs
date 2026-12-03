import {open} from './r8lib.mjs'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/preview078f108/lod/'; fs.mkdirSync(OUT,{recursive:true});
for(const [dev,q] of [['pixel7-portrait',''],['pixel7-portrait','&q=high'],['pixel7-portrait','&q=low']]){
  const L=await open(dev,{extra:q,cine:false}); const {p}=L; const tag=dev+(q?q.replace('&q=','_'):'_default');
  for(const [id,tx,tz] of [['introOak',-12.2,144],['meadowOak',12.8,151],['stileOak',9.6,78.6]]){
    const ux=(-3-tx)>0?1:-1; const fx=tx+ux*5, fz=tz; const yaw=Math.atan2(-(tx-fx),-(tz-fz));
    await p.evaluate(()=>{const G=__game; G.hideCard(); G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
    await p.evaluate(([fx,fz,yaw])=>{const G=__game; G.teleport(21000+fx,G.groundAt(21000+fx,fz)+0.05,fz); G.yaw=yaw; G.hideCard(); G.pitch=0.5; G.dist=8;},[fx,fz,yaw]); await L.step(20);
    const info=await p.evaluate(()=>({q:__game.quality,tris:__game.fpsStats&&__game.fpsStats.tris}));
    await L.shot(OUT+tag+'_'+id+'.png'); console.log(tag,id,JSON.stringify(info));
  }
  await L.b.close();
}
