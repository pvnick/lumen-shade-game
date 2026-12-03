// Graphics check: full render frame sequences (consecutive frames at the same spot, time-of-day sweep, moving sequence)
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV=process.env.DEV||'desktop'; const LV=(process.env.LV||'1').split(',').map(Number); const FS=(process.env.FS||'0.12,0.3,0.5,0.7,0.88').split(',').map(Number);
const OUT=`/workspace/lumen-playtest/v721/gfx/${DEV}/`; fs.mkdirSync(OUT,{recursive:true});
const IDS={0:'vale',1:'v7-first-light',2:'v7-elder-canopy',3:'v7-gloamcap-hollow',4:'v7-prism-hollow',5:'v7-temple-sundial',6:'v7-hourpipe-gallery',7:'v7-drifting-isles',8:'v7-rimeglass-crevasse'};
const VP={desktop:[1280,720,false],pixel7:[412,915,true],iphone14:[390,844,true]}[DEV];
const UA={desktop:undefined,pixel7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',iphone14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'}[DEV];
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const meta=[];
for(const lv of LV){
 const p=await b.newPage(); if(UA)await p.setUserAgent(UA); await p.setViewport({width:VP[0],height:VP[1],isMobile:VP[2],hasTouch:VP[2],deviceScaleFactor:1});
 const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 const q=DEV==='desktop'?'&q=high':'';
 await p.goto(`https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=${IDS[lv]}${q}`,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
 await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
 const info=await p.evaluate(()=>{const G=__game; return {quality:G.quality, lamps:G.world.lamps.map(l=>[+l.pos.x.toFixed(1),+l.pos.z.toFixed(1),l.name||l.label||'']), start:[G.P.pos.x,G.P.pos.z]};});
 console.log('L'+lv,DEV,'quality',info.quality,'lamps',info.lamps.length);
 const spots=[[info.start[0],info.start[1],'start']].concat(info.lamps.map((l,i)=>[l[0],l[1],'lamp'+i]));
 const sel=spots.filter((s,i)=>i===0||i%2===1||i===spots.length-1).slice(0,5);
 const shot=async(tag)=>{ await new Promise(r=>setTimeout(r,60)); await p.screenshot({path:OUT+tag+'.png'}); };
 const place=(x,z,f,yawTo)=>p.evaluate(([x,z,f,yawTo])=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.teleport(x,G.groundAt(x,z)+0.05,z); G.frame(70,false); G.meter=100; G.yaw=yawTo; G.pitch=0.42; G.dist=7; G.frame(1,true); G.meter=100;},[x,z,f,yawTo]);
 // 1 consecutive frames at each spot/f
 for(let si=0;si<sel.length;si++){ const [x,z,nm]=sel[si]; const nxt=spots[Math.min(spots.length-1,spots.findIndex(s=>s[2]===nm)+1)]; const yawTo=Math.atan2(-(nxt[0]-x),-(nxt[1]-z)); const yaw=(nxt[0]===x&&nxt[1]===z)?Math.PI:yawTo;
  for(const f of FS){ await place(x,z,f,yaw); for(let k=0;k<3;k++){ if(k)await p.evaluate(()=>{__game.meter=100;__game.frame(1,true);__game.meter=100;}); await shot(`L${lv}_${nm}_f${Math.round(f*100)}_k${k}`); } meta.push({lv,dev:DEV,spot:nm,x,z,f,kind:'seq'}); } }
 // 2 time-of-day sweep at spot 1
 const [sx,sz,snm]=sel[Math.min(1,sel.length-1)];
 for(let f=0;f<0.96;f+=0.05){ await place(sx,sz,f,Math.PI); await shot(`L${lv}_tod_f${String(Math.round(f*100)).padStart(2,'0')}`); meta.push({lv,dev:DEV,spot:'tod',x:sx,z:sz,f,kind:'tod'}); }
 // 3 moving sequence (walk forward, one shot per frame)
 const [mx,mz]=sel[0]; const nx=spots[1]||[mx,mz+10]; const yawM=Math.atan2(-(nx[0]-mx),-(nx[1]-mz));
 await place(mx,mz,0.3,yawM);
 for(let k=0;k<14;k++){ await p.evaluate((yy)=>{const G=__game;G.yaw=yy;G.keys.KeyW=true;G.meter=100;G.frame(1,true);G.meter=100;},yawM); await shot(`L${lv}_move_k${String(k).padStart(2,'0')}`); }
 await p.evaluate(()=>{__game.keys.KeyW=false;});
 meta.push({lv,dev:DEV,kind:'move',errs});
 await p.close();
}
fs.writeFileSync(OUT+'meta.json',JSON.stringify(meta,null,1)); await b.close();
