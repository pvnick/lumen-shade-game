// Follow-camera behaviour near hero-oak trunks: walk away from the trunk with the camera behind (trunk behind the camera line), and run past
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const TR={spineOak:[-9.8,108],stileOak:[9.6,78.6],introOak:[-12.2,144]};
const R={dev:DEV,ver:L.ver,runs:[]};
for(const [id,[tx,tz]] of Object.entries(TR)){
 for(const [mode,start,vecAng] of [['walk_away_east',[tx+2.4,tz],0],['walk_away_south',[tx,tz+2.6],Math.PI/2],['run_past_route_side',[tx+2.8,tz-9],Math.PI/2]]){
  const out=await p.evaluate(([tx,tz,sx,sz,ang,mode])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.3); G.hideCard(); G.meter=100; G.teleport(OX+sx,G.groundAt(OX+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.step(1/30,3);
    // camera behind Foto relative to the walking direction; yaw so forward=(cos ang,sin ang): forward=(-sin yaw,-cos yaw)
    const fx=Math.cos(ang), fz=Math.sin(ang); G.yaw=Math.atan2(-fx,-fz); G.pitch=0.36; G.dist=7; G.step(1/30,40); G.keys.KeyW=true; const tr=[]; let prev=null,maxJump=0,minD=99;
    for(let i=0;i<60;i++){ G.step(1/30,1); G.meter=100; const c=G.cam; const d=Math.hypot(c.pos.x-G.P.pos.x,c.pos.z-G.P.pos.z); const dh=Math.hypot(G.P.pos.x-OX-tx,G.P.pos.z-tz); if(prev!==null) maxJump=Math.max(maxJump,Math.abs(d-prev)); prev=d; minD=Math.min(minD,d); if(i%6==0) tr.push([+(i/30).toFixed(1),+d.toFixed(2),+dh.toFixed(1)]); }
    G.keys.KeyW=false; return {tr,maxJump:+maxJump.toFixed(2),minD:+minD.toFixed(2)};},[tx,tz,start[0],start[1],vecAng,mode]);
  R.runs.push({oak:id,mode,...out}); console.log(L.ver,id,mode,'camDist(t,d,distToTrunk):',out.tr.map(t=>t.join('/')).join(' '),'maxStep',out.maxJump,'min',out.minD);
 }}
fs.writeFileSync('/workspace/lumen-playtest/preview6d95468/cam/camwalk_'+DEV+'.json',JSON.stringify(R,null,1)); await L.b.close();
