import {open} from './r8lib.mjs'; import fs from 'fs';
const L=await open('desktop',{cine:false,extra:'&q=high'}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const tx=12.8,tz=151; const ux=-1,r=3.0; const fx=tx+ux*(-1)*r*(-1), fz=tz; // route side = toward x=-3 => Foto at tx-3? (ux = sign(-3-tx) = -1)
const FX=tx+(-1)*r; const toTrunk=Math.atan2(-(tx-FX),-(tz-fz));
const setup=async()=>{ await p.evaluate(([fx,fz,yaw])=>{const G=__game; G.world.fingers.reset(); G.hideCard(); G.setTime(0.30); G.teleport(21000+fx,G.groundAt(21000+fx,fz)+0.05,fz); G.yaw=yaw; G.pitch=0.8; G.dist=13;},[FX,fz,toTrunk]); await L.step(25); };
await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
await setup(); await L.shot('/tmp/slab_0_all.png');
const info=await p.evaluate(()=>{const K=__game.K,T=K.THREE; const names={}; K.root.traverse(o=>{ if(o.isMesh){ const n=(o.name||'?')+'|'+(o.material&&o.material.name||''); names[n]=(names[n]||0)+1; } }); return names;});
console.log(JSON.stringify(info));
for(const key of ['Leaves_NormalTree','Tree_Oak_A_inst','Cloud','cloud']){
  await p.evaluate((key)=>{__game.K.root.traverse(o=>{ if(o.isMesh&&((o.name||'').includes(key)||(o.material&&(o.material.name||'').includes(key)))) o.visible=false; });},key);
  await setup(); await L.shot('/tmp/slab_hide_'+key+'.png'); await p.evaluate((key)=>{__game.K.root.traverse(o=>{ if(o.isMesh&&((o.name||'').includes(key)||(o.material&&(o.material.name||'').includes(key)))) o.visible=true; });},key);
}
await L.b.close();
