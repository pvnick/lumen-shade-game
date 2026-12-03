// Collision sweep: walk Foto into every L1 box/cylinder collider from 4 sides, plus terrain traversal on a grid. desktop = keyboard, phone = real touch stick.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const MOB=DEV!=='desktop'; const L=await open(DEV,{cine:false}); const {p}=L;
await p.evaluate(()=>__game.hideCard()); await L.step(5);
let S=null; if(MOB){ const sc=await L.rect('#stick'); S=[sc.x+sc.w/2,sc.y+sc.h/2]; }
const objs=await p.evaluate(()=>{const W=__game.world,G=__game,OX=21000,o=[]; W.boxes.forEach((b,i)=>{ if(b.water||b.gap) return; o.push({k:'box',i,x:b.x-OX,z:b.z,hw:Math.abs(b.s)>0.5?b.hd:b.hw,hd:Math.abs(b.s)>0.5?b.hw:b.hd,y0:b.y0,y1:b.y1,g:G.groundAt(b.x,b.z)}); }); W.cyls.forEach((c,i)=>o.push({k:'cyl',i,x:c.x-OX,z:c.z,r:c.r,y0:c.y0,y1:c.y1,g:G.groundAt(c.x,c.z)})); return o;});
async function go(secs){ // hold forward for secs
  if(MOB){ await L.touch('touchStart',[[S[0],S[1],1]]); await L.touch('touchMove',[[S[0],S[1]-50,1]]); } 
  const r=await p.evaluate(([secs,mob])=>{const G=__game,OX=21000; if(!mob) G.keys.KeyW=true; const tr=[]; for(let i=0;i<Math.round(secs*30);i++){ G.step(1/30,1); G.meter=100; tr.push([G.P.pos.x-OX,G.P.pos.y,G.P.pos.z,G.groundAt(G.P.pos.x,G.P.pos.z)]); if(G.state==='dead') break;} if(!mob) G.keys.KeyW=false; return {tr,st:G.state};},[secs,MOB]);
  if(MOB) await L.touch('touchEnd',[]); await p.evaluate(()=>{const G=__game; if(G.touch){G.touch.move.x=0;G.touch.move.y=0;} }); return r; }
const sdf=(o,px,pz)=>{ if(o.k==='cyl') return Math.hypot(px-o.x,pz-o.z)-o.r; const dx=Math.abs(px-o.x)-o.hw, dz=Math.abs(pz-o.z)-o.hd; return (dx>0||dz>0)?Math.hypot(Math.max(dx,0),Math.max(dz,0)):Math.max(dx,dz); };
const rows=[];
for(const o of (process.env.SKIPOBJ?[]:objs)){ const ext=o.k==='cyl'?[o.r,o.r]:[o.hw,o.hd];
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const off=2.6; const sx=o.x+dx*(ext[0]+off), sz=o.z+dz*(ext[1]+off); 
    if(Math.abs(sx)>13.5||sz<2||sz>244||o.z>248) continue;
    const ok=await p.evaluate(([sx,sz,dx,dz])=>{const G=__game,OX=21000; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.2); G.hideCard(); G.teleport(OX+sx,G.groundAt(OX+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.step(1/30,10); const px=G.P.pos.x-OX,pz=G.P.pos.z; const off=Math.hypot(px-sx,pz-sz); if(off>0.3) return {valid:false,off}; G.yaw=Math.atan2(dx,dz); return {valid:true,sx:px,sz:pz};},[sx,sz,dx,dz]);
    if(!ok.valid){ rows.push({k:o.k,x:o.x,z:o.z,dir:[dx,dz],valid:false}); continue; }
    // check the start isn't inside another collider
    if(objs.some(q=>q!==o&&sdf(q,ok.sx,ok.sz)<0.3&&q.y1>q.g+0.3)){ rows.push({k:o.k,x:o.x,z:o.z,dir:[dx,dz],valid:false,why:'start near other'}); continue; }
    // face the object: yaw toward it
    await p.evaluate(([tx,tz])=>{const G=__game,OX=21000; const ddx=tx-(G.P.pos.x-OX), ddz=tz-G.P.pos.z; G.yaw=Math.atan2(-ddx,-ddz);},[o.x - dx*0 , o.z]);
    const tgt=[o.x,o.z]; await p.evaluate(([tx,tz])=>{const G=__game,OX=21000; const ddx=tx-(G.P.pos.x-OX), ddz=tz-G.P.pos.z; G.yaw=Math.atan2(-ddx,-ddz);},tgt);
    const r=await go(3.0); if(r.st==='dead'){ rows.push({k:o.k,x:o.x,z:o.z,dir:[dx,dz],valid:false,why:'died'}); continue; }
    let minS=99,maxY=-99,onTop=false,endIn=false;
    for(const [px,py,pz,gy] of r.tr){ const s=sdf(o,px,pz); minS=Math.min(minS,s); maxY=Math.max(maxY,py-gy); }
    const e=r.tr[r.tr.length-1]; const se=sdf(o,e[0],e[2]); onTop=se<0.05&&e[1]>o.y1-0.5; endIn=se<-0.15&&!onTop;
    rows.push({k:o.k,x:+o.x.toFixed(1),z:+o.z.toFixed(1),h:+(o.y1-o.g).toFixed(2),dir:[dx,dz],valid:true,minSdf:+minS.toFixed(2),maxRel:+maxY.toFixed(2),endSdf:+se.toFixed(2),onTop,endIn,dist:+Math.hypot(e[0]-ok.sx,e[2]-ok.sz).toFixed(2)});
  }}
const V=rows.filter(r=>r.valid);
const summ={dev:DEV,ver:L.ver,objects:objs.length,tries:rows.length,valid:V.length,blocked:V.filter(r=>!r.onTop&&r.minSdf>-0.2).length,stoodOnTop:V.filter(r=>r.onTop).length,walkedThrough:V.filter(r=>r.endIn||r.minSdf<=-0.2&&!r.onTop).length};
console.log(L.ver,DEV,'sweep',JSON.stringify(summ));
for(const r of V.filter(r=>r.onTop||r.endIn||r.minSdf<=-0.2)) console.log('  NOTE',JSON.stringify(r));
// terrain grid
const T=[]; 
for(const x of [-8,-3,0,3,8]) for(let z=10;z<=230;z+=10) for(const dz of [1,-1]){
  const ok=await p.evaluate(([x,z,dz])=>{const G=__game,OX=21000; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.2); G.hideCard(); G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.P.vel.set(0,0,0); G.step(1/30,10); const px=G.P.pos.x-OX,pz=G.P.pos.z; if(Math.hypot(px-x,pz-z)>0.3) return {valid:false}; G.yaw=dz>0?Math.PI:0; return {valid:true,sx:px,sz:pz};},[x,z,dz]);
  if(!ok.valid) continue;
  const ahead=objs.filter(q=>q.y1>q.g+0.25&&sdf(q,ok.sx,ok.sz+dz*5)<1.5); if(ahead.length) continue; // only open ground ahead (~5 m)
  const r=await go(2.0); if(process.env.DBG&&T.length<3) console.log('DBG',ok.sx,ok.sz,JSON.stringify(r.tr.slice(0,3)),r.st); if(r.st==='dead') continue; const e=r.tr[r.tr.length-1]; let maxDev=0,fall=0,maxSlope=0; 
  for(let i=0;i<r.tr.length;i++){ const [px,py,pz,gy]=r.tr[i]; maxDev=Math.max(maxDev,py-gy); fall=Math.min(fall,py-gy); if(i>0) maxSlope=Math.max(maxSlope,Math.abs(gy-r.tr[i-1][3])/Math.max(1e-3,Math.hypot(px-r.tr[i-1][0],pz-r.tr[i-1][2]))); }
  T.push({x,z,dz,moved:+Math.hypot(e[0]-ok.sx,e[2]-ok.sz).toFixed(2),dy:+(e[3]-p0(ok,r)).toFixed?0:0,maxAbove:+maxDev.toFixed(2),minBelow:+fall.toFixed(2),maxSlope:+maxSlope.toFixed(2),rise:+(e[3]-r.tr[0][3]).toFixed(2)});
}
function p0(){return 0}
const moved=T.map(t=>t.moved), exp=2*5.6*(MOB?1:1);
const stuck=T.filter(t=>t.moved<2.5), airborne=T.filter(t=>t.maxAbove>0.6), under=T.filter(t=>t.minBelow<-0.15);
console.log(L.ver,DEV,'terrain',JSON.stringify({n:T.length,minMoved:Math.min(...moved),maxMoved:Math.max(...moved),stuck:stuck.length,airborne:airborne.length,belowGround:under.length,maxSlope:Math.max(...T.map(t=>t.maxSlope)),maxRise:Math.max(...T.map(t=>t.rise)),minRise:Math.min(...T.map(t=>t.rise))}));
stuck.slice(0,10).forEach(t=>console.log('  STUCK',JSON.stringify(t)));
fs.mkdirSync('/workspace/lumen-playtest/preview56a7053/collision',{recursive:true}); fs.writeFileSync(`/workspace/lumen-playtest/preview56a7053/collision/sweep_${DEV}.json`,JSON.stringify({summ,rows,T},null,1)); await L.b.close();
