// Act-3 oak (act3S): find a time/spot where Foto survives, then watch the grab: camera distance, trunk in frame, prompt.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const OUT='/workspace/lumen-playtest/preview56a7053/cam/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const tx=-13.2,tz=220,si=4; const found=[];
await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
for(let tt=0.12; tt<=0.9; tt+=0.06){
  for(const rad of [4.3,3.4,5.4]) for(let a=0;a<360;a+=30){
    const x=tx+Math.cos(a*Math.PI/180)*rad, z=tz+Math.sin(a*Math.PI/180)*rad; if(Math.abs(x)>14.5) continue;
    const r=await p.evaluate(([x,z,tt])=>{const G=__game,OX=21000; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(tt); G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.P.vel.set(0,0,0); G.step(1/30,6); const a={st:G.status,m:G.meter,x:G.P.pos.x-OX,z:G.P.pos.z,dead:G.state==='dead'}; G.step(1/30,20); return {...a,st2:G.status,m2:G.meter,dead:G.state==='dead'};},[x,z,tt]);
    if(!r.dead&&r.st==='sun'&&r.st2==='sun'&&Math.hypot(r.x-x,r.z-z)<0.3){ found.push({tt:+tt.toFixed(2),x:+x.toFixed(1),z:+z.toFixed(1),rad}); }
  } if(found.length) break; }
console.log(L.ver,DEV,'lit spots at act3S oak:',JSON.stringify(found.slice(0,6)));
const res={dev:DEV,ver:L.ver,found:found.slice(0,6)};
if(found.length){ const f=found[0]; const toTrunk=Math.atan2(-(tx-f.x),-(tz-f.z));
 for(const [name,yaw] of [['openSide',toTrunk],['trunkBehindCam',toTrunk+Math.PI]]){
  await p.evaluate(([x,z,yaw,tt])=>{const G=__game,OX=21000; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(tt); G.teleport(OX,G.groundAt(OX,95)+0.05,95); G.step(1/30,4); G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.P.vel.set(0,0,0); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[f.x,f.z,yaw,f.tt]); await L.step(40);
  const rows=[]; const shot={};
  for(let i=0;i<30*13;i++){ const r=await p.evaluate(([si,tx,tz])=>{const G=__game,OX=21000; G.step(1/30,1); const s=G.world.fingers.state()[si]; const c=G.cam.pos; const e=document.getElementById('prompt'); return {st:s.st.slice(0,2),cd:+Math.hypot(c.x-G.P.pos.x,c.z-G.P.pos.z).toFixed(2),dead:G.state==='dead',prompt:e?e.textContent:'',stat:G.status};},[si,tx,tz]); rows.push(r);
    for(const [k,w,need] of [['A_stir','st',45],['B_close','cl',3],['C_hold','ho',30]]){ if(!shot[k]&&r.st===w&&rows.filter(x=>x.st===w).length>=need){ shot[k]=1; await L.shot(OUT+'lastOak_'+name+'_'+k+'.png'); } }
    if(r.dead||(r.st==='co'&&shot.C_hold)) break; }
  const cl=rows.filter(r=>r.st==='cl'||r.st==='ho');
  res[name]={states:[...new Set(rows.map(r=>r.st))].join(','),dead:rows.some(r=>r.dead),camDistAtHold:cl.length?cl[cl.length-1].cd:null,camDistMin:Math.min(...rows.map(r=>r.cd)),promptDuringGrab:[...new Set(rows.filter(r=>['st','cl','ho'].includes(r.st)).map(r=>r.prompt))]};
  console.log(L.ver,DEV,name,JSON.stringify(res[name]));
 }}
fs.writeFileSync(OUT+'lastoak.json',JSON.stringify(res,null,1)); await L.b.close();
