import fs from 'fs'; import {open} from './r8lib.mjs';
const L=await open('desktop',{cine:false}); const {p}=L;
for(const [x,z,side] of [[-13.4,143.3,-1],[13.9,150.3,1],[10.8,78,1]]){
 const out=await p.evaluate(([x,z,side])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.2); G.hideCard();
  const sx=x+side*3.2; G.teleport(OX+sx,G.groundAt(OX+sx,z)+0.05,z); G.P.vel.set(0,0,0); const a=[G.P.pos.x-OX,G.P.pos.z]; G.step(1/30,3); const b=[+(G.P.pos.x-OX).toFixed(2),+G.P.pos.z.toFixed(2),+G.P.pos.y.toFixed(2)];
  G.yaw=Math.atan2(side,-0)  ; G.keys.KeyW=true; const tr=[];
  for(let i=0;i<60;i++){G.step(1/30,1); G.meter=100; if(i%4==0) tr.push([+(G.P.pos.x-OX-x).toFixed(2),+(G.P.pos.z-z).toFixed(2),+(G.P.pos.y-G.groundAt(G.P.pos.x,G.P.pos.z)).toFixed(2)]);}
  G.keys.KeyW=false; return {a,b,tr};},[x,z,side]); console.log(x,z,side,JSON.stringify(out));}
await L.b.close();
