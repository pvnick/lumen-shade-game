// Linger / grab fairness probe on the preview. node plinger.mjs <dev>
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV=process.argv[2]||'desktop';
const D={desktop:{w:1280,h:720},'pixel7-portrait':{w:412,h:915,m:1,ua:'p7'},'pixel7-landscape':{w:915,h:412,m:1,ua:'p7'},'iphone14-portrait':{w:390,h:844,m:1,ua:'i14'},'iphone14-landscape':{w:844,h:390,m:1,ua:'i14'}}[DEV];
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
const OUT='/workspace/lumen-playtest/preview923/linger/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const BASE='https://lumen-shade-game-preview.pvnick.workers.dev/?v=923870b&capture&autoplay&level=v7-first-light'+(D.m?'':'&q=high');
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
await p.evaluate(()=>{const G=__game; G.hideCard(); G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.frame(10,false);
  window.__snap=()=>{const G=__game,w=G.world; const vis=id=>{const e=document.getElementById(id); if(!e) return ''; const cs=getComputedStyle(e); return (cs.display!=='none'&&cs.visibility!=='hidden'&&+cs.opacity>0.05)?e.innerText.trim():''};
    const OX=21000; const st=w.fingers.state(); return {t:+G.clockT.toFixed(2),x:+(G.P.pos.x-OX).toFixed(2),z:+G.P.pos.z.toFixed(2),meter:+G.meter.toFixed(1),status:G.status,state:G.state,hit:w.fingers.dynHitWorld(G.P.pos.x,G.P.pos.z),grab:w.fingers.grabbedWorld(G.P.pos.x,G.P.pos.z),st:st.map(s=>s.st+':'+s.linger).join(' '),hint:vis('hint').slice(0,70)};};
  // pick a lit standing spot ~4.3 m from the trunk, outside static shade and hold spots
  window.__spot=(tx,tz)=>{const G=__game,OX=21000; let best=null; const a0=tx>0?Math.PI:0; for(let r of [4.3,3.6,5.0]) for(const da of [0,0.25,-0.25,0.5,-0.5,0.8,-0.8,1.1,-1.1]){ const a=a0+da;const x=tx+Math.cos(a)*r,z=tz+Math.sin(a)*r; const zz=G.world.v7.zoneAt(new G.P.pos.constructor(OX+x,G.groundAt(OX+x,z),z),G.clockT,G.world.sw); if(zz&&zz.hit) continue; if(Math.abs(x)>15) continue; return [x,z,a,r];} return null;};
});
// calibrate move direction
const cal=await p.evaluate(()=>{const G=__game; const out=[]; for(const yaw of [0,Math.PI/2,Math.PI]){ G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.yaw=yaw; G.frame(3,false); const a=G.P.pos.clone(); G.keys.KeyW=true; G.frame(30,false); G.keys.KeyW=false; G.frame(5,false); out.push([yaw,+(G.P.pos.x-a.x).toFixed(2),+(G.P.pos.z-a.z).toFixed(2)]);} return out;});
console.log('cal',JSON.stringify(cal));
const speed=Math.hypot(cal[0][1],cal[0][2])/1.0;
const SRC=[['stileOak',9.6,78.6],['spineOak',-9.8,108],['introOak',-12.2,144],['meadowOak',12.8,151],['act3S',-13.2,220]];
const R={dev:DEV,cal,speed,oaks:{}};
for(const [id,tx,tz] of SRC){
  const spot=await p.evaluate(([tx,tz])=>__spot(tx,tz),[tx,tz]); if(!spot){R.oaks[id]={spot:null}; continue;}
  const o={spot,idle:[],react:{}};
  const place=()=>p.evaluate(([x,z])=>{const G=__game; G.keys.KeyW=false; G.world.fingers.reset(); G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.frame(2,false); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(2,false);},spot);
  // A) idle timeline 12 s, shots at state changes
  await place(); let last=''; let k=0; await p.evaluate(([x,z,tx,tz])=>{const G=__game; G.yaw=Math.atan2(-(tx-x),-(tz-z))+Math.PI; G.pitch=0.55; G.dist=9;},[spot[0],spot[1],tx,tz]);
  for(let i=0;i<(process.env.IDLE&&!process.env.IDLE.includes(id)?0:130);i++){ const s=await p.evaluate(()=>{__game.frame(3,false); return __snap();}); o.idle.push(s); const me=s.st.split(' ')[SRC.findIndex(q=>q[0]===id)].split(':')[0]; if(me!==last || i%15===0){ await p.evaluate(()=>__game.frame(1,true)); await p.screenshot({path:OUT+id+'_idle_'+String(i).padStart(3,'0')+'_'+me+'.png'}); last=me; } if(s.state!=='play') break; }
  // B) reaction tests: d seconds after stir begins, walk directly away from the trunk
  for(const [d,frac] of [[0.3,1],[1.0,1],[1.8,1],[2.3,1],[2.8,1],[3.4,1],[1.0,0.85],[1.8,0.85],[2.3,0.85]]){
    await place(); const idx=SRC.findIndex(q=>q[0]===id);
    // wait for stir
    let t0=null; for(let i=0;i<60;i++){ const st=await p.evaluate(i=>{__game.frame(3,false); return __game.world.fingers.state()[i].st;},idx); if(st==='stir'){t0=i;break;} }
    const m0=await p.evaluate(()=>__game.meter); const pos0=await p.evaluate(()=>[__game.P.pos.x-21000,__game.P.pos.z]);
    await p.evaluate(([d])=>__game.frame(Math.round(d*30),false),[d]);
    const atGo=await p.evaluate(i=>({st:__game.world.fingers.state()[i].st,meter:__game.meter,grab:__game.world.fingers.grabbedWorld(__game.P.pos.x,__game.P.pos.z)}),idx);
    await p.evaluate(([x,z,tx,tz])=>{const G=__game; const dx=x-tx,dz=z-tz; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true;},[spot[0],spot[1],tx,tz]);
    let maxGrab=false, minM=100, tl=[], fLoss=0, prevM=null;
    for(let i=0;i<40;i++){ const s=await p.evaluate((frac)=>{const G=__game; for(let j=0;j<3;j++){ G.keys.KeyW=((G.__fc=(G.__fc||0)+1)%20)<20*frac; G.frame(1,false);} return __snap();},frac); tl.push(s); if(s.grab||s.hit){ maxGrab=true; if(prevM!==null) fLoss+=Math.max(0,prevM-s.meter);} prevM=s.meter; minM=Math.min(minM,s.meter); if(s.state!=='play') break; }
    await p.evaluate(()=>{__game.keys.KeyW=false;});
    o.react[d+'@'+frac]={stirAfter:t0===null?null:+(t0*0.1+0.1).toFixed(1),atGo,touched:maxGrab,meterLoss:+(m0-minM).toFixed(1),fingerLoss:+fLoss.toFixed(1),endState:tl[tl.length-1].state,moved:+Math.hypot(tl[tl.length-1].x-pos0[0],tl[tl.length-1].z-pos0[1]).toFixed(1),firstTouchAt:tl.findIndex(s=>s.hit||s.grab),end:tl[tl.length-1]};
  }
  // C) hold under a full grab: how much light does one grab cost? (stand still the whole time)
  await place(); const idx=SRC.findIndex(q=>q[0]===id); let mStart=await p.evaluate(()=>__game.meter), mMin=100, dead=false;
  for(let i=0;i<120;i++){ const s=await p.evaluate(()=>{__game.frame(3,false); return __snap();}); mMin=Math.min(mMin,s.meter); if(s.state!=='play'){dead=true;break;} }
  o.fullGrabCost={loss:+(mStart-mMin).toFixed(1),dead};
  R.oaks[id]=o; console.log(id, JSON.stringify({spot,react:Object.fromEntries(Object.entries(o.react).map(([d,v])=>[d,[v.atGo.st,v.touched,v.fingerLoss,v.meterLoss,v.moved]])),full:o.fullGrabCost}));
}
// D) walking past / exploring near stileOak at full speed and at 50% (slow) pace: does it stir?
R.walkby={};
for(const [lab,frac] of [['full',1],['half',0.5]]){
  await p.evaluate(()=>{const G=__game; G.keys.KeyW=false; G.world.fingers.reset(); G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.frame(2,false); G.teleport(21000+4.0,G.groundAt(21004,74)+0.05,74);});
  let stirred=false; const tl=[];
  for(let i=0;i<80;i++){ const s=await p.evaluate(([i,frac])=>{const G=__game; // zig-zag north-south along x=4 between z 72 and 86
      const z=G.P.pos.z; if(!window.__dir) window.__dir=1; if(z>85) window.__dir=-1; if(z<73) window.__dir=1; G.yaw=window.__dir>0?Math.PI:0; G.keys.KeyW=(i%10)<10*frac; G.frame(3,false); return __snap();},[i,frac]); tl.push(s); if(/stir/.test(s.st.split(' ')[0])) {stirred=true;} }
  await p.evaluate(()=>{__game.keys.KeyW=false;});
  R.walkby[lab]={stirred,firstStir:tl.findIndex(s=>/stir/.test(s.st.split(' ')[0])),meterMin:Math.min(...tl.map(s=>s.meter))};
}
console.log('walkby',JSON.stringify(R.walkby));
R.errs=errs; fs.writeFileSync(OUT+'linger.json',JSON.stringify(R,null,1)); console.log('errs',errs.length); await b.close();
