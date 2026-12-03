import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV=process.argv[2]||'desktop';
const D={desktop:{w:1280,h:720},'pixel7-portrait':{w:412,h:915,m:1,ua:'p7'},'pixel7-landscape':{w:915,h:412,m:1,ua:'p7'},'iphone14-portrait':{w:390,h:844,m:1,ua:'i14'},'iphone14-landscape':{w:844,h:390,m:1,ua:'i14'}}[DEV];
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
const OUT=(process.env.OUTROOT||'/workspace/lumen-playtest/preview6d95468/colour/')+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const BASE=(process.env.BASEURL||'https://lumen-shade-game-preview.pvnick.workers.dev/')+'?v='+(process.env.V||'6d95468')+'&capture&autoplay&level=v7-first-light'+(D.m?'':'&q=high');
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
await p.evaluate(()=>{__game.hideCard(); __game.frame(5,false);});
const R={dev:DEV,grab:{}};
const st=()=>p.evaluate(()=>({f:+__game.f.toFixed(3),meter:+__game.meter.toFixed(1),status:__game.status,st:__game.world.fingers.state().map(s=>s.st).join(',')}));
for(const [id,x,z,yaw] of [['stileOak',5.43,77.54,Math.PI],['introOak',-9.2,147.1,Math.PI],['meadowOak',9.03,148.94,Math.PI]]){
  await p.evaluate(([x,z,yaw])=>{const G=__game; G.keys.KeyW=false; G.world.fingers.reset(); G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.frame(2,false); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=yaw; G.pitch=0.8; G.dist=10; G.frame(3,true);},[x,z,yaw]);
  const seq=[]; 
  for(const [lab,fr] of [['0_idle',0],['1_stir_start',95],['2_stir_mid',36],['3_stir_late',30],['4_close',12],['5_hold',30],['6_retract',60],['7_cool',30]]){ await p.evaluate(fr=>{ if(fr>1) __game.frame(fr-1,false); __game.frame(1,true);},fr); const s=await st(); seq.push([lab,s]); await p.screenshot({path:OUT+id+'_'+lab+'.png'}); }
  R.grab[id]=seq;
}
// rock walk-through at the Stile oak and intro oak
R.rocks=[];
for(const [x,z] of [[10.8,78.0],[-13.4,143.3]]){ const r=await p.evaluate(([x,z])=>{const G=__game; G.world.fingers.reset(); G.setTime(0.2); G.teleport(21000+x-2.5,G.groundAt(21000+x-2.5,z)+0.05,z); G.yaw=-Math.PI/2; G.frame(2,false); G.keys.KeyD=false; G.keys.KeyW=true; G.frame(20,false); G.keys.KeyW=false; G.pitch=0.5; G.dist=5; G.yaw=Math.PI; G.frame(2,true); return [+(G.P.pos.x-21000).toFixed(2),+G.P.pos.z.toFixed(2)];},[x,z]); R.rocks.push({rock:[x,z],foto:r}); await p.screenshot({path:OUT+'rock_'+x+'.png'}); }
if(true){
  // B-GR1 lee (f 0.55) + N11 after Go + N10 dial + hedge (N8) + G3 L1 band
  for(const [nm,x,z,yaw,pitch,dist,f] of [['lee_f55',0,230,Math.PI,0.35,8,0.55],['n11_after_go_f54',0,229,Math.PI,0.3,8,0.54],['crest_f30',0,210,Math.PI,0.45,8,0.30],['hedge_f44',0,160,Math.PI,0.6,12,0.44],['hedge_top_f44',0,170,Math.PI,1.3,22,0.44],['wall_f20',2,108,Math.PI,0.36,7,0.2],['wall_f40',2,112,Math.PI,0.5,9,0.4],['umbral_f30',0,215,Math.PI,0.6,10,0.30]]){
    await p.evaluate(([x,z,yaw,pitch,dist,f])=>{const G=__game; G.world.fingers.reset(); G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.frame(60,false); G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(4,true); G.meter=100;},[x,z,yaw,pitch,dist,f]);
    await p.screenshot({path:OUT+nm+'.png'}); }
  // G3: other levels' umbral bands
  for(const [L,nm] of [[3,'L3_start'],[2,'L2_start'],[5,'L5_start']]){ await p.evaluate(L=>{__game.enter(L); __game.hideCard(); __game.frame(60,true);},L); await p.screenshot({path:OUT+nm+'.png'}); }
}
R.errs=errs; fs.writeFileSync(OUT+'shots.json',JSON.stringify(R,null,1)); console.log(JSON.stringify(R)); await b.close();
