// Spine-oak stones (-11,107.2) (-10.9,109.1): approach from the open (west / north / south) sides at several radii.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L;
const R={dev:DEV,ver:L.ver,tries:[]};
await p.evaluate(()=>{const G=__game; G.hideCard(); G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
for(const [x,z] of [[-11.0,107.2],[-10.9,109.1]]) for(const d of [1.5,2.0,2.8]) for(let k=0;k<16;k++){ const ang=k*Math.PI/8;
  const out=await p.evaluate(([x,z,ang,d])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.2); G.hideCard(); const sx=x+Math.cos(ang)*d, sz=z+Math.sin(ang)*d; if(Math.abs(sx)>14.3) return {valid:false,why:'bounds'};
    G.teleport(OX+sx,G.groundAt(OX+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.step(1/30,12); const sp=[G.P.pos.x-OX,G.P.pos.z]; const off=Math.hypot(sp[0]-sx,sp[1]-sz); if(off>0.3) return {valid:false,why:'pushed '+off.toFixed(2)};
    const dx=x-sp[0], dz=z-sp[1]; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; let minD=9,maxRel=0; for(let i=0;i<60;i++){G.step(1/30,1); G.meter=100; const px=G.P.pos.x-OX,pz=G.P.pos.z; minD=Math.min(minD,Math.hypot(px-x,pz-z)); maxRel=Math.max(maxRel,G.P.pos.y-G.groundAt(G.P.pos.x,G.P.pos.z));} G.keys.KeyW=false; return {valid:true,minD:+minD.toFixed(2),maxRel:+maxRel.toFixed(2)};},[x,z,ang,d]);
  R.tries.push({rock:[x,z],d,deg:k*22.5,...out}); }
const v=R.tries.filter(t=>t.valid); 
for(const rk of [[-11.0,107.2],[-10.9,109.1]]){ const vv=v.filter(t=>t.rock[0]===rk[0]); console.log(L.ver,DEV,'spine stone',rk.join(','),'valid',vv.length,'blocked(minD>=0.8)',vv.filter(t=>t.minD>=0.8&&t.maxRel<0.3).length,'minD range',vv.length?Math.min(...vv.map(t=>t.minD))+'..'+Math.max(...vv.map(t=>t.minD)):'-','stood on top',vv.filter(t=>t.maxRel>=0.3).length,'walk-through(minD<0.5)',vv.filter(t=>t.minD<0.5).length); }
fs.mkdirSync('/workspace/lumen-playtest/preview6d95468/collision',{recursive:true}); fs.writeFileSync(`/workspace/lumen-playtest/preview6d95468/collision/spine_stones_${DEV}.json`,JSON.stringify(R,null,1)); await L.b.close();
