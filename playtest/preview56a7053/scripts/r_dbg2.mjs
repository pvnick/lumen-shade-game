import {open} from './r8lib.mjs'; const L=await open('desktop',{cine:false}); const {p}=L;
const r=await p.evaluate(()=>{const G=__game,OX=21000; G.hideCard(); G.world.fingers.reset(); G.setTime(0.3);
 const out=[]; const run=(tag,fx,fz,yawAdd)=>{ const tx=-9.8,tz=108; G.teleport(OX+fx,G.groundAt(OX+fx,fz)+0.05,fz); G.yaw=Math.atan2(-(tx-fx),-(tz-fz))+yawAdd; G.pitch=0.36; G.dist=7; const d=[]; for(let i=0;i<40;i++){G.step(1/30,1); if(i%8==7){const c=G.cam; d.push(+Math.hypot(c.pos.x-G.P.pos.x,c.pos.z-G.P.pos.z).toFixed(2));}} out.push([tag,d,[+(G.P.pos.x-OX).toFixed(2),+G.P.pos.z.toFixed(2)]]); };
 run('away(trunk behind cam)',-7.6,108,Math.PI); run('toward',-7.6,108,0); run('away from east side w/ free',-4,108,Math.PI);run('north side away',-9.8,111,Math.PI);
 return out;});
console.log(JSON.stringify(r));
await L.b.close();
