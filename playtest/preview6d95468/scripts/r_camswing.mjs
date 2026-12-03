// per-frame camera distance after a 1-frame camera swing onto the trunk side (stile oak spot), 6d95468
import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const tx=9.6,tz=78.6,sx=5.4,sz=77.5; const toTrunk=Math.atan2(-(tx-sx),-(tz-sz));
await p.evaluate(()=>{const G=__game; G.setTime(0.30); G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
for(const nfr of [1,6]){
 await p.evaluate(([sx,sz,yaw])=>{const G=__game; G.world.fingers.reset(); G.teleport(21000+sx,G.groundAt(21000+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[sx,sz,toTrunk]); await L.step(50);
 const out=await p.evaluate(([nfr,y0])=>{const G=__game; const tr=[]; for(let i=0;i<45;i++){ if(i<nfr) G.yaw=y0+Math.PI*(i+1)/nfr; G.step(1/30,1); const c=G.cam.pos,P=G.P.pos; tr.push(+Math.hypot(c.x-P.x,c.y-P.y,c.z-P.z).toFixed(2)); } return tr;},[nfr,toTrunk]);
 console.log(L.ver,DEV,'swing',nfr,'3D cam-Foto dist per frame @30fps:',out.join(' '));
 console.log('  frames<1.0m:',out.filter(d=>d<1.0).length,' frames<1.6m:',out.filter(d=>d<1.6).length,' min',Math.min(...out));
}
await L.close?.(); process.exit(0);
