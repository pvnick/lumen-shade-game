// Follow camera vs the five hero-oak trunks: is Foto visible while the hand closes, and how long is he hidden while the pull-in catches up?
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const OAKS={stileOak:[9.6,78.6,0],spineOak:[-9.8,108,1],introOak:[-12.2,144,2],meadowOak:[12.8,151,3],lastOak:[-13.2,220,4]};
const OUT='/workspace/lumen-playtest/preview6d95468/cam/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true}); const R={dev:DEV,ver:L.ver,oaks:{}};
const TRUNK_VIS=0.6;
await p.evaluate((TV)=>{ window.__occ=()=>{const G=__game,OX=21000,c=G.cam,tg=window.__tg; const ax=G.P.pos.x-OX,az=G.P.pos.z,bx=c.pos.x-OX,bz=c.pos.z,dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1; let t=((tg[0]-ax)*dx+(tg[1]-az)*dz)/l2; t=Math.max(0,Math.min(1,t)); const d=Math.hypot(ax+dx*t-tg[0],az+dz*t-tg[1]); return {occ:d<TV&&t>0.0&&Math.hypot(bx-ax,bz-az)>Math.hypot(tg[0]-ax,tg[1]-az),d:+d.toFixed(2),cd:+Math.hypot(bx-ax,bz-az).toFixed(2)}; }; },TRUNK_VIS);
const refill=async()=>{ await p.evaluate(()=>{const G=__game; if(G.state==='dead'&&G.respawn) G.respawn(); G.world.fingers.reset(); G.teleport(21000,G.groundAt(21000,10)+0.05,10); G.P.vel.set(0,0,0);}); await L.step(40); };
for(const [id,[tx,tz,si]] of Object.entries(OAKS)){
  const res={}; R.oaks[id]=res;
  await p.evaluate(([tx,tz])=>{const G=__game; if(G.state==='dead') G.respawn&&G.respawn(); window.__tg=[tx,tz]; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);},[tx,tz]); await L.step(25);
  // lit spot at r=4.3 nearest the route
  const rx=id==='stileOak'?0:-4; const cands=[];
  await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
  for(let a=0;a<360;a+=15){ const x=tx+Math.cos(a*Math.PI/180)*4.3, z=tz+Math.sin(a*Math.PI/180)*4.3; if(Math.abs(x)>14.5) continue;
    await p.evaluate(([x,z])=>{const G=__game; G.world.fingers.reset(); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.P.vel.set(0,0,0);},[x,z]); await L.step(4); const q=await L.snap(); await L.step(2); const q2=await L.snap();
    if(q.status==='sun'&&q2.status==='sun'&&q2.meter>=q.meter-0.01&&Math.hypot(q2.x-x,q2.z-z)<0.3) cands.push([x,z]); }
  cands.sort((u,v)=>Math.abs(u[0]-rx)-Math.abs(v[0]-rx)); let lit=true; if(!cands.length){ lit=false; for(let a=0;a<360;a+=45){ const x=tx+Math.cos(a*Math.PI/180)*4.3, z=tz+Math.sin(a*Math.PI/180)*4.3; if(Math.abs(x)<=14.5) cands.push([x,z]); } cands.sort((u,v)=>Math.abs(u[0]-rx)-Math.abs(v[0]-rx)); } const [sx,sz]=cands[0]; res.spot=[+sx.toFixed(1),+sz.toFixed(1)]; res.lit=lit;
  const toTrunk=Math.atan2(-(tx-sx),-(tz-sz));
  await refill();
  // A) steady worst case: camera on the trunk side (trunk between camera and Foto), idle through stir/close/hold
  await p.evaluate(([sx,sz,yaw])=>{const G=__game; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.step(1/30,4); G.teleport(21000+sx,G.groundAt(21000+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[sx,sz,toTrunk+Math.PI]); await L.step(40);
  const rows=[]; const shots={}; 
  for(let i=0;i<30*12;i++){ const r=await p.evaluate(([si])=>{const G=__game; G.step(1/30,1); const s=G.world.fingers.state()[si]; return {st:s.st.slice(0,2),...__occ(),m:+G.meter.toFixed(0)};},[si]); rows.push(r);
    for(const [k,when] of [['stir_late','st'],['close','cl'],['hold','ho']]){ if(r.st===when&&!shots[k]){ const prev=rows.length>1?rows[rows.length-2].st:''; if(k==='stir_late'){ if(rows.filter(x=>x.st==='st').length<60) continue; } else if(k==='hold'){ if(rows.filter(x=>x.st==='ho').length<20) continue; } shots[k]=1; await L.shot(OUT+id+'_A_'+k+'.png'); } }
    if(r.st==='co') break; }
  const nOcc=rows.filter(r=>r.occ).length; const minCd=Math.min(...rows.map(r=>r.cd)); const cl=rows.filter(r=>r.st==='cl'||r.st==='ho');
  res.steady={playState:await p.evaluate(()=>__game.state),frames:rows.length,occludedFrames:nOcc,camDistMin:minCd,camDistAtHold:cl.length?cl[cl.length-1].cd:null,occludedDuringCloseHold:cl.filter(r=>r.occ).length,meterEnd:rows[rows.length-1].m,states:[...new Set(rows.map(r=>r.st))].join(',')};
  console.log(L.ver,id,'spot',res.spot,JSON.stringify(res.steady));
  // B) swing: camera on the open side, then the camera is swung to the trunk side in 1 / 6 / 15 frames
  res.swing={};
  for(const nfr of [1,6,15]){
    await refill(); await p.evaluate(([sx,sz,yaw])=>{const G=__game; G.world.fingers.reset(); G.teleport(21000+sx,G.groundAt(21000+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[sx,sz,toTrunk]); await L.step(50);
    const out=await p.evaluate(([nfr,y0])=>{const G=__game; const tr=[]; for(let i=0;i<60;i++){ if(i<nfr) G.yaw=y0+Math.PI*(i+1)/nfr; G.step(1/30,1); tr.push(__occ()); } return tr;},[nfr,toTrunk]);
    const o=out.filter(r=>r.occ).length; res.swing[nfr]={occludedFrames:o,occludedSec:+(o/30).toFixed(2),minCd:Math.min(...out.map(r=>r.cd)),maxCd:Math.max(...out.map(r=>r.cd))};
    if(nfr===1) await L.shot(OUT+id+'_B_swing1_end.png');
  }
  console.log(L.ver,id,'swing',JSON.stringify(res.swing));
  // C) strafe past the trunk with the camera on the trunk side (yaw looks away from the trunk): the trunk crosses the Foto->camera line
  res.strafe={};
  const side=sx>tx?1:-1; // Foto east of trunk (side=1): camera offset points west (-x)
  for(const [nm,key] of [['walk3',0.54],['run5.6',1.0]]){
    await refill(); const out=await p.evaluate(async ([tx,tz,side,defl])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.step(1/30,4);
      const fx=tx+side*3.6, fz=tz-4.2; G.teleport(OX+fx,G.groundAt(OX+fx,fz)+0.05,fz); G.P.vel.set(0,0,0);
      // camera offset u=(sin yaw, cos yaw) must point from Foto toward the trunk: u=(-side,0) -> yaw=atan2(-side,0)
      G.yaw=Math.atan2(-side,0); G.pitch=0.36; G.dist=7; G.step(1/30,40);
      const z0=G.P.pos.z; const t=G.touch; t.isTouch=true; t.move.x=0; t.move.y=0; G.keys.KeyD=true; G.step(1/30,2); const dz=G.P.pos.z-z0; G.keys.KeyD=false; const keyFwd=dz>0?'KeyD':'KeyA';
      G.teleport(OX+fx,G.groundAt(OX+fx,fz)+0.05,fz); G.P.vel.set(0,0,0); G.step(1/30,30);
      // strafe speed: use stick x deflection (touch) to scale; fall back to keys at full speed
      const tr=[]; if(defl<1){ t.move.x=(keyFwd==='KeyD'?1:-1)*defl; } else { G.keys[keyFwd]=true; }
      for(let i=0;i<75;i++){ G.step(1/30,1); const o=__occ(); const c=G.cam; tr.push([+(G.P.pos.z-tz).toFixed(2),o.occ?1:0,o.cd]); }
      G.keys.KeyA=false; G.keys.KeyD=false; t.move.x=0; return {keyFwd,tr};},[tx,tz,side,key]);
    const occ=out.tr.filter(r=>r[1]).length; res.strafe[nm]={occludedFrames:occ,occludedSec:+(occ/30).toFixed(2),minCd:Math.min(...out.tr.map(r=>r[2])),maxCd:Math.max(...out.tr.map(r=>r[2])),occAtZ:out.tr.filter(r=>r[1]).map(r=>r[0]).join(',')};
  }
  console.log(L.ver,id,'strafe',JSON.stringify(res.strafe));
}
fs.writeFileSync(OUT+'camtrunk.json',JSON.stringify(R,null,1)); console.log(L.errs.length); await L.b.close();
