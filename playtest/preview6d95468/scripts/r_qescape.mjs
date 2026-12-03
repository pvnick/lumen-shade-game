// Real-touch escape during a stir: stick directions / partial deflection / Sprint held, various reaction delays. node qescape.mjs <dev>
import {open} from './r8lib.mjs'; import fs from 'fs';
const DEV=process.argv[2]||'pixel7-portrait'; const OUT=`/workspace/lumen-playtest/preview6d95468/escape/${DEV}/${process.env.OAK||'spineOak'}_`; fs.mkdirSync(`/workspace/lumen-playtest/preview6d95468/escape/${DEV}/`,{recursive:true});
const L=await open(DEV,{cine:false}); const {p}=L;
await p.evaluate(()=>__game.hideCard()); await L.step(5);
const sc=await L.rect('#stick'), sp=await L.rect('#tSprint'); const S=[sc.x+sc.w/2,sc.y+sc.h/2], SP=[sp.x+sp.w/2,sp.y+sp.h/2];
const TR=[-9.8,108];
let spot=[-5.5,108]; const OAK=process.env.OAK||'spineOak'; const OAKS={spineOak:[-9.8,108,1],stileOak:[9.6,78.6,0],introOak:[-12.2,144,2]}; const TRK=OAKS[OAK]; TR[0]=TRK[0]; TR[1]=TRK[1]; const SIDX=TRK[2];
const cands=[];
await p.evaluate(()=>{const G=__game; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
for(let a=0;a<360;a+=15){ const r=4.3, x=TR[0]+Math.cos(a*Math.PI/180)*r, z=TR[1]+Math.sin(a*Math.PI/180)*r; if(Math.abs(x)>14) continue;
  await p.evaluate(([x,z])=>{const G=__game; G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z);},[x,z]); await L.step(4); const q=await L.snap(); await L.step(2); const q2=await L.snap(); if(q.status==='sun'&&q2.status==='sun'&&q2.meter>=q.meter-0.01) cands.push([+x.toFixed(1),+z.toFixed(1),a]); }
console.log('lit candidates',JSON.stringify(cands));
// prefer the candidate nearest the route line x=-4 (stile: x=0) at the same side as the path
const rx=OAK==='stileOak'?0:-4; cands.sort((u,v)=>Math.abs(u[0]-rx)-Math.abs(v[0]-rx)); spot=cands.length?[cands[0][0],cands[0][1]]:spot; console.log('spot',spot);
const R={dev:DEV,oak:OAK,spot,cands,trials:[]};
const MODES={
  back:   {w:null, vec:(my,fx,fz)=>[0,1], defl:1,   sprint:false, note:'stick straight down (away from trunk, camera faces trunk)'},
  side:   {vec:()=>[1,0],  defl:1, sprint:false, note:'stick hard right (strafe, along the hand)'},
  north:  {north:true, defl:1, sprint:false, note:'thumb toward the route heading (north), full'},
  north50:{north:true, defl:0.5, sprint:false, note:'thumb toward route heading, half deflection'},
  sprintN:{north:true, defl:1, sprint:true, note:'north + Sprint held'},
  sprintB:{vec:()=>[0,1], defl:1, sprint:true, note:'back + Sprint held'},
};
const tl=(q)=>q;
async function trial(modeName,d){
  const M=MODES[modeName];
  await p.evaluate(()=>{const G=__game; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
  await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
  const yaw=Math.atan2(-(TR[0]-spot[0]),-(TR[1]-spot[1]));
  await p.evaluate(([x,z,yaw])=>{const G=__game; G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[spot[0],spot[1],yaw]); await L.step(8);
  // wait for stir (first source is stile; spine is index 1)
  let tStir=null; for(let i=0;i<80;i++){ await L.step(3); const q=await L.snap(); if(q.st.split(' ')[SIDX].startsWith('st')){ tStir=q.t; break; } }
  if(tStir===null) return {mode:modeName,d,err:'no stir'};
  const t0=tStir; await L.step(Math.round(d*30));
  // apply touch
  const q0=await L.snap(); let vec;
  if(M.north){ const my=q0.yaw; const dx=0,dz=1; const fx=-Math.sin(my),fz=-Math.cos(my),rx=Math.cos(my),rz=-Math.sin(my); vec=[dx*rx+dz*rz, -(dx*fx+dz*fz)]; } else vec=M.vec();
  const pts=[[S[0],S[1],1]]; if(M.sprint) pts.push([SP[0],SP[1],2]);
  await L.touch('touchStart',pts);
  const mv=[[S[0]+vec[0]*50*M.defl,S[1]+vec[1]*50*M.defl,1]]; if(M.sprint) mv.push([SP[0],SP[1],2]);
  await L.touch('touchMove',mv);
  let hitSt=null,hit=false,fl=0,prev=q0.meter,minM=q0.meter,firstHit=null,clearAt=null,far=0; const trace=[];
  for(let i=0;i<70;i++){ await L.step(2); const q=await L.snap(); const g=await p.evaluate(()=>__game.world.fingers.grabbedWorld(__game.P.pos.x,__game.P.pos.z)||__game.world.fingers.dynHitWorld(__game.P.pos.x,__game.P.pos.z)); if(g){ hit=true; if(firstHit===null){ firstHit=+(q.t-t0).toFixed(2); hitSt=q.st.split(' ')[SIDX].slice(0,2); } fl+=Math.max(0,prev-q.meter);} prev=q.meter; minM=Math.min(minM,q.meter); const dtr=Math.hypot(q.x-TR[0],q.z-TR[1]); if(clearAt===null&&dtr>7.7) clearAt=+(q.t-t0).toFixed(2); far=Math.max(far,dtr); trace.push([+(q.t-t0).toFixed(2),q.x,q.z,q.st.split(' ')[SIDX],g?1:0,q.meter]); if(q.state!=='play') break; }
  await L.touch('touchEnd',[]);
  return {mode:modeName,d,delay:d,caught:hit,firstHit,hitSt,fingerLoss:+fl.toFixed(1),minMeter:minM,clearNearZoneAt:clearAt,maxDistFromTrunk:+far.toFixed(1),endState:trace[trace.length-1][3],dead:(await p.evaluate(()=>__game.state))!=='play',trace:trace.filter((_,i)=>i%5===0)};
}
for(const m of Object.keys(MODES)){ for(const d of [0.6,1.2,1.8,2.2,2.6]){ const r=await trial(m,d); R.trials.push(r); console.log(m.padEnd(8),d,JSON.stringify({caught:r.caught,hitAt:r.firstHit,hitSt:r.hitSt,loss:r.fingerLoss,clear:r.clearNearZoneAt,max:r.maxDistFromTrunk,err:r.err})); } }
fs.writeFileSync(OUT+'escape.json',JSON.stringify(R,null,1)); console.log('errs',L.errs.length); await L.b.close();
