import {open} from './r8lib.mjs'; import fs from 'fs';
const DEV=process.argv[2]||'desktop'; const TAG=process.argv[3]||'after'; const OUT='/workspace/lumen-playtest/preview6d95468/cloud/'; fs.mkdirSync(OUT,{recursive:true});
const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const setup=async(f,pitch,dist,fx,fz,yaw)=>{ await p.evaluate(([fx,fz,yaw,f,pitch,dist])=>{const G=__game; G.world.fingers.reset(); G.hideCard(); G.setTime(f); G.teleport(21000+fx,G.groundAt(21000+fx,fz)+0.05,fz); G.yaw=yaw; G.pitch=pitch; G.dist=dist;},[fx,fz,yaw,f,pitch,dist]); await L.step(25); };
await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
const tx=12.8,tz=151,FX=tx-3,toTrunk=Math.atan2(-(tx-FX),0);
const R={};
for(const [nm,f,pitch,dist,fx,fz,yaw] of [['raised_f30',0.30,0.8,13,FX,tz,toTrunk],['raised_f40',0.40,0.8,13,FX,tz,toTrunk],['follow_f30',0.30,0.35,7,FX,tz,Math.PI],['follow_f40_meadowwalk',0.40,0.35,7,3,148,Math.PI],['raised_meadow_f30_far',0.30,0.9,18,FX,tz,Math.PI]]){
  await setup(f,pitch,dist,fx,fz,yaw); await L.shot(OUT+TAG+'_'+DEV+'_'+nm+'.png');
  R[nm]=await p.evaluate(()=>{const K=__game.K; let n=0,t=0; K.root.traverse(o=>{ if(o.isMesh&&((o.name||'').includes('Cloud')||(o.material&&(o.material.name||'').includes('Cloud')))){ n++; if(o.material&&o.material.transparent) t++; } }); return {cloudMeshes:n,transparent:t};});
}
console.log(TAG,DEV,JSON.stringify(R)); await L.b.close();
