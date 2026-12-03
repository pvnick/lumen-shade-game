// Slow, curious player on phones: real CDP touch stick + camera drags, deterministic stepping, LIVE follow camera.
// node qcurious.mjs <dev> <seed> <persona: slow|normal|curious>
import {open} from './r8lib.mjs'; import fs from 'fs';
const DEV=process.argv[2]||'pixel7-portrait', SEED=+process.argv[3]||1, PERSONA=process.argv[4]||'slow';
const OUT=`/workspace/lumen-playtest/preview56a7053/curious/${DEV}/`; fs.mkdirSync(OUT,{recursive:true});
const TAG=`${PERSONA}_s${SEED}`;
let s=SEED*7919+13; const rnd=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const U=(a,b)=>a+(b-a)*rnd();
const L=await open(DEV,{extra:''}); const {p}=L;
const OAKS={stileOak:[9.6,78.6],spineOak:[-9.8,108],introOak:[-12.2,144],meadowOak:[12.8,151]};
const NEAR={stileOak:7.3,spineOak:7.6,introOak:7.5,meadowOak:7.2};
const WP=[[0,76],[-4,80],[-4,100],[-4,116],[-4,134],[-4,140]];
await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.158); G.teleport(21000,G.groundAt(21000,70)+0.05,70); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;}); await L.step(15);
const SC=await L.rect('#stick'); const sc=[SC.x+SC.w/2,SC.y+SC.h/2]; const W=L.D.w,H=L.D.h;
let held=false;
const stickSet=async(x,y)=>{ const pt=[sc[0]+x*50,sc[1]+y*50,1]; if(!held){await L.touch('touchStart',[[sc[0],sc[1],1]]); held=true;} await L.touch('touchMove',[pt]); };
const stickOff=async()=>{ if(held){await L.touch('touchEnd',[]); held=false;} };
const drag=async(dx,dy)=>{ await stickOff(); const x0=W*0.7,y0=H*0.4; await L.touch('touchStart',[[x0,y0,7]]); const n=6; for(let i=1;i<=n;i++){ await L.touch('touchMove',[[x0+dx*i/n,y0+dy*i/n,7]]); await L.step(1);} await L.touch('touchEnd',[]); };
const tapJump=async()=>{ const r=await L.rect('#tJump'); await stickOff(); await L.touch('touchStart',[[r.x+r.w/2,r.y+r.h/2,9]]); await L.step(1); await L.touch('touchEnd',[]); await L.step(1); };
const ev=[]; const T0=await p.evaluate(()=>__game.clockT);
const log=(k,o={})=>{ev.push({k,...o}); };
const SNAP=async()=>{const q=await L.snap(); q.rt=+(q.t-T0).toFixed(1); return q;};
const steer=async(tx,tz,defl)=>{ // thumb direction relative to the (current) camera
  const q=await SNAP(); const dx=tx-q.x,dz=tz-q.z,d=Math.hypot(dx,dz); if(d<0.6) return {q,arrived:true};
  const my=q.yaw; const fx=-Math.sin(my),fz=-Math.cos(my),rx=Math.cos(my),rz=-Math.sin(my); const ux=dx/d,uz=dz/d;
  const iz=ux*fx+uz*fz, ix=ux*rx+uz*rz; const j=(rnd()-0.5)*0.12; await stickSet(Math.max(-1,Math.min(1,(ix)*(defl+j))),Math.max(-1,Math.min(1,-iz*(defl+j)))); return {q,arrived:false}; };
const walk=async(tx,tz,defl,maxT=40)=>{ for(let i=0;i<maxT*10;i++){ const r=await steer(tx,tz,defl); if(r.arrived){ return true;} await L.step(3); await watch(); if(await dead()) return false; } return false; };
const maxLinger={}; const first={}; const camStat={frames:0,through:{},minAGL:99,maxJump:0}; let prevCam=null;
let lastText='', stirSeen={}, shots=0, reading=0, deaths=0;
const stirs=[],grabs=[]; const trace=[]; let lastAct=0; let fLoss=0, prevM=100;
const watch=async()=>{ // per-tick bookkeeping
  const q=await SNAP(); const st=q.st.split(' '); const ids=['stileOak','spineOak','introOak','meadowOak','act3S','act3N'];
  ids.forEach((id,i)=>{ const c=st[i].slice(0,2), l=+st[i].slice(2); if(!maxLinger[id]||l>maxLinger[id]) maxLinger[id]=l; if(c==='st'&&!q.cine&&!stirSeen[id]){ stirSeen[id]=q.rt; stirs.push({id,rt:q.rt,x:q.x,z:q.z}); log('stir',{id,rt:q.rt,x:q.x,z:q.z,hint:q.hint}); } if(c==='id'&&stirSeen[id]&&q.rt-stirSeen[id]>20) stirSeen[id]=0; });
  { camStat.frames++; for(const [id,[ox,oz]] of Object.entries(OAKS)){ const ax=q.x,az=q.z,bx=q.cam[0],bz=q.cam[2],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1; let t=((ox-ax)*dx+(oz-az)*dz)/l2; t=Math.max(0,Math.min(1,t)); const d=Math.hypot(ax+dx*t-ox,az+dz*t-oz); if(d<0.7&&Math.hypot(ax-ox,az-oz)<12){ camStat.through[id]=(camStat.through[id]||0)+1; } } if(prevCam){ const j=Math.hypot(q.cam[0]-prevCam[0],q.cam[1]-prevCam[1],q.cam[2]-prevCam[2]); const mv=Math.hypot(q.x-prevCam[3],q.z-prevCam[4]); if(j-mv>camStat.maxJump) camStat.maxJump=+(j-mv).toFixed(2);} prevCam=[q.cam[0],q.cam[1],q.cam[2],q.x,q.z]; }
  const g=await p.evaluate(()=>__game.world.fingers.grabbedWorld(__game.P.pos.x,__game.P.pos.z)||__game.world.fingers.dynHitWorld(__game.P.pos.x,__game.P.pos.z));
  if(g){ fLoss+=Math.max(0,prevM-q.meter); if(!grabs.length||q.rt-grabs[grabs.length-1].rt>3) {grabs.push({rt:q.rt,x:q.x,z:q.z,meter:q.meter}); log('grab',{rt:q.rt,x:q.x,z:q.z,meter:q.meter});} }
  { const act=q.st.split(' ').some(v=>!/^(id|co)/.test(v)); if(act&&!q.cine){ lastAct=q.rt; } if(!q.cine&&(act||q.rt-lastAct<2)) trace.push({rt:q.rt,x:q.x,z:q.z,st:q.st,hit:!!g,m:q.meter,held:held}); }
  prevM=q.meter; q.__txt=(q.hint+'|'+q.prompt+'|'+q.card); return q; };
const dead=async()=>{ const st=await p.evaluate(()=>__game.state); if(st==='dead'){ deaths++; const dq=await SNAP(); log('death',{rt:dq.rt,x:dq.x,z:dq.z,cause:await p.evaluate(()=>__game.deathCause)}); await stickOff(); await L.step(60); await p.evaluate(()=>{__game.press('confirm');}); await L.step(30); return true;} return false; };
const safeNow=async()=>{const q=await SNAP(); return q.status!=='shade'&&q.meter>70;};
const stirOn=(q)=>!q.cine&&q.st.split(' ').some(v=>/^(st|cl|ho)/.test(v));
let reactFlag=false;
const idle=async(sec,why)=>{ if(!(await safeNow())){ log('skip-pause',{why}); return; } await stickOff(); let t=0; for(let i=0;i<Math.round(sec*10);i++){ await L.step(3); const q=await watch(); if(await dead()) return; t+=0.1; if(stirOn(q)&&why!=='noticed'){ // a person notices the creeping hand (sfx + hint + visual) after a human delay
      const rt=U(0.6,1.4); log('noticed',{rt:q.rt,delay:+rt.toFixed(1),during:why}); for(let k=0;k<Math.round(rt*10);k++){ await L.step(3); await watch(); } reactFlag=true; return; } } log('idle',{why,sec}); };
const shot=async(name)=>{ if(shots<8){ shots++; await L.shot(OUT+TAG+'_'+name+'.png'); } };
// cutscene + reading pauses
const handleCine=async()=>{ const c=await p.evaluate(()=>__game.world.cine.active); if(!c) return false; await stickOff(); const watchFull=PERSONA!=='normal'; let t=0; log('cine',{start:true,watchFull}); await shot('cine'); for(let i=0;i<120&&await p.evaluate(()=>__game.world.cine.active);i++){ await L.step(3); t+=0.1; if(!watchFull&&t>1.5){ await tapJump(); } } log('cine',{end:true,t:+t.toFixed(1)}); return true; };
const defl=PERSONA==='slow'?0.5:PERSONA==='normal'?0.8:0.6;
let nextLook=U(5,9);
let tPlay=0; const tStart=Date.now();
for(let wi=0;wi<WP.length;wi++){
  const [tx,tz]=WP[wi];
  for(let guard=0;guard<500;guard++){
    const r=await steer(tx,tz,defl); if(r.arrived) break;
    await L.step(3); const q=await watch(); if(await dead()) continue;
    if(await handleCine()){ await idle(U(3,5),'read-after-cine'); await shot('after_cine'); continue; }
    const txt=q.__txt; if(txt!==lastText && txt.replace(/\|/g,'')!=='' ){ lastText=txt; log('text',{rt:q.rt,x:q.x,z:q.z,txt:txt.slice(0,70),nearOaks:Object.entries(OAKS).filter(([id,[ox,oz]])=>Math.hypot(q.x-ox,q.z-oz)<NEAR[id]).map(([id])=>id)}); if(!/skip/.test(txt)){ await idle(U(3,6),'read: '+txt.slice(0,50)); } }
    if(q.rt>nextLook){ nextLook=q.rt+U(7,12); await idle(U(1.5,3.5),'look-around'); await drag(U(-120,120),U(-40,40)); await idle(U(0.5,1.5),'look-around'); }
    // curious: detour to stand near the oak and look at it
    if(PERSONA==='curious'){ for(const [id,[ox,oz]] of Object.entries(OAKS)){ if(first[id]) continue; const d=Math.hypot(q.x-ox,q.z-oz); if(d<15&&q.z>=oz-6){ first[id]=1; log('inspect',{id,d:+d.toFixed(1)});
        // walk to ~4.5 m from the trunk toward the path side, then stand and look
        const a=Math.atan2(q.z-oz,q.x-ox); const gx=ox+Math.cos(a)*4.5, gz=oz+Math.sin(a)*4.5; await walk(gx,gz,0.6,15); await idle(U(4,7),'stare at '+id); await shot('inspect_'+id); } } }
    // reaction when a stir is on and the player noticed: human delay 0.6-1.4 s then walk away along path
    const stirNow=!q.cine&&q.st.split(' ').some(v=>v.slice(0,2)==='st'||v.slice(0,2)==='cl'||v.slice(0,2)==='ho');
    if(stirNow){ await shot('stir'); if(!reactFlag){ const rt=U(0.6,1.4); await idle(rt,'noticed'); } reactFlag=false; await walk(-4,q.z+(rnd()<0.8?7:-5),1.0,5); await shot('escaped'); }
    if(q.rt>150||deaths>=3) break;
  }
}
const fin=await SNAP();
const R={dev:DEV,seed:SEED,persona:PERSONA,defl,gameSec:fin.rt,final:fin,stirs,grabs,trace,camStat,fingerLoss:+fLoss.toFixed(1),maxLinger,deaths,events:ev,errs:L.errs,wall:Math.round((Date.now()-tStart)/1000)};
fs.writeFileSync(OUT+TAG+'.json',JSON.stringify(R,null,1)); console.log(JSON.stringify({dev:DEV,seed:SEED,persona:PERSONA,gameSec:fin.rt,stirs:stirs.map(x=>x.id+'@'+x.rt),grabs:grabs.length,fingerLoss:R.fingerLoss,maxLinger,deaths,errs:L.errs.length,wall:R.wall,idle:ev.filter(e=>e.k==='idle').length}));
await L.b.close();
