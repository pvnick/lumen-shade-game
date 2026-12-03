// Is the linger timer proximity-based? Walk tangentially inside the reach at several stick deflections (real touch) and idle.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV='pixel7-portrait'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const sc=await L.rect('#stick'); const S=[sc.x+sc.w/2,sc.y+sc.h/2];
const OAK=[-9.8,108], R0=4.8; const out={ver:L.ver,dev:DEV,oak:OAK,r:R0,runs:[]};
async function run(name,defl,secs=3.4){
  await p.evaluate(()=>{const G=__game; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
  // start at the east side of the oak, tangent line x = OAK.x+R0 (north-south), walk along +z
  const speed=defl*5.6; const z0=OAK[1]-speed*secs/2; const x=OAK[0]+R0;
  await p.evaluate(([x,z0])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.meter=100; G.teleport(OX+x,G.groundAt(OX+x,z0)+0.05,z0); G.P.vel.set(0,0,0); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;},[x,z0]); await L.step(4);
  const sp=await L.snap(); const tr=[]; let stirT=null, maxLg=0, minD=99, maxD=0;
  if(defl>0){ await L.touch('touchStart',[[S[0],S[1],1]]); await L.touch('touchMove',[[S[0],S[1]-50*defl,1]]); }
  for(let i=0;i<Math.round(secs*30);i++){ await p.evaluate(()=>{__game.step(1/30,1); __game.meter=100;}); const q=await p.evaluate(()=>{const G=__game; const s=G.world.fingers.state()[1]; return {z:G.P.pos.z,x:G.P.pos.x-21000,lg:s.linger,st:s.st};}); const d=Math.hypot(q.x-OAK[0],q.z-OAK[1]); minD=Math.min(minD,d); maxD=Math.max(maxD,d); maxLg=Math.max(maxLg,q.lg); if(!stirT&&q.st==='stir') stirT=+((i+1)/30).toFixed(2); if(i%15==0) tr.push([+((i+1)/30).toFixed(1),+q.lg.toFixed(2),q.st,+d.toFixed(1)]); }
  if(defl>0) await L.touch('touchEnd',[]);
  const r={name,defl,speed:+speed.toFixed(2),maxLinger:+maxLg.toFixed(2),stirAt:stirT,dist:[+minD.toFixed(1),+maxD.toFixed(1)],tr}; out.runs.push(r); console.log(name,JSON.stringify({...r,tr:r.tr.map(t=>t.join('/')).join(' ')}));
}

async function runSG(name,goS,stopS,cycles){
  await p.evaluate(()=>{const G=__game; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
  const x=OAK[0]+R0, z0=OAK[1]-1.5; await p.evaluate(([x,z0])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.teleport(OX+x,G.groundAt(OX+x,z0)+0.05,z0); G.P.vel.set(0,0,0); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;},[x,z0]); await L.step(4);
  let stirT=null,maxLg=0,t=0; const tr=[];
  for(let c=0;c<cycles&&!stirT;c++){
    await L.touch('touchStart',[[S[0],S[1],1]]); await L.touch('touchMove',[[S[0],S[1]-20,1]]);   // ~40% stick
    for(let i=0;i<Math.round(goS*30);i++){ await p.evaluate(()=>{__game.step(1/30,1);}); t+=1/30; const q=await p.evaluate(()=>{const s=__game.world.fingers.state()[1]; return {lg:s.linger,st:s.st};}); maxLg=Math.max(maxLg,q.lg); if(q.st==='stir'&&!stirT) stirT=+t.toFixed(2); }
    await L.touch('touchEnd',[]);
    // walk back (south) so we stay inside the reach: reverse stick for the same time, then stand
    await L.touch('touchStart',[[S[0],S[1],1]]); await L.touch('touchMove',[[S[0],S[1]+20,1]]); await p.evaluate(()=>{__game.yaw=Math.PI;});
    await L.touch('touchEnd',[]);
    for(let i=0;i<Math.round(stopS*30)&&!stirT;i++){ await p.evaluate(()=>{__game.step(1/30,1);}); t+=1/30; const q=await p.evaluate(()=>{const s=__game.world.fingers.state()[1]; return {lg:s.linger,st:s.st};}); maxLg=Math.max(maxLg,q.lg); if(q.st==='stir'&&!stirT) stirT=+t.toFixed(2); }
    tr.push([c,+maxLg.toFixed(2)]);
    await p.evaluate(([x,z0])=>{const G=__game,OX=21000; G.teleport(OX+x,G.groundAt(OX+x,z0)+0.05,z0); G.P.vel.set(0,0,0);},[x,z0]);
  }
  const r={name,goS,stopS,cycles,maxLinger:+maxLg.toFixed(2),stirAt:stirT,cyc:tr}; out.runs.push(r); console.log(name,JSON.stringify(r));
}
await run('idle',0); await run('crawl 0.5 m/s (9%)',0.09); await run('crawl 1.1 m/s (20%)',0.2); await run('slow 40%',0.4); await run('walk 60%',0.6); await run('full stick 100%',1.0,3.0); await runSG('stop-and-go 1.0s walk / 0.5s stand x8',1.0,0.5,8); await runSG('stop-and-go 0.5s walk / 2.0s stand x6',0.5,2.0,6); await runSG('stop-and-go 0.3s nudge / 1.5s stand x8',0.3,1.5,8);
fs.mkdirSync('/workspace/lumen-playtest/preview078f108/linger',{recursive:true}); fs.writeFileSync('/workspace/lumen-playtest/preview078f108/linger/linger.json',JSON.stringify(out,null,1)); await L.b.close();
