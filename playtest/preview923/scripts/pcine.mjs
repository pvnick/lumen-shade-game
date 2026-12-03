// Stile cutscene capture + skip + repeat checks on the preview. node pcine.mjs <dev>
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV=process.argv[2]||'desktop';
const D={desktop:{w:1280,h:720},'pixel7-portrait':{w:412,h:915,m:1,ua:'p7'},'pixel7-landscape':{w:915,h:412,m:1,ua:'p7'},'iphone14-portrait':{w:390,h:844,m:1,ua:'i14'},'iphone14-landscape':{w:844,h:390,m:1,ua:'i14'}}[DEV];
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
const OUT='/workspace/lumen-playtest/preview923/cine/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const BASE='https://lumen-shade-game-preview.pvnick.workers.dev/?v=923870b&capture&cine&autoplay&level=v7-first-light'+(D.m?'':'&q=high');
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(BASE,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
const R={dev:DEV};
const snap=()=>p.evaluate(()=>{const G=__game,w=G.world,c=w.cine; const vis=id=>{const e=document.getElementById(id); if(!e) return null; const cs=getComputedStyle(e); return (cs.display!=='none'&&cs.visibility!=='hidden'&&+cs.opacity>0.05)?e.innerText.trim():''}; return {cineT:+c.t.toFixed(2),active:c.active,done:c.done,hint:vis('hint'),prompt:vis('prompt'),f:+G.f.toFixed(4),z:+G.P.pos.z.toFixed(1),meter:+G.meter.toFixed(1),st:w.fingers.state().map(s=>s.st[0]).join(''),sfx:(G.sfxLog||[]).slice(-3).map(s=>s.name||s)};});
const approach=async()=>{ await p.evaluate(()=>{const G=__game; G.hideCard(); G.meter=100; G.setTime(0.20); G.teleport(21000,G.groundAt(21000,72)+0.05,72); G.yaw=Math.PI; G.frame(10,false); G.keys.KeyW=true;});
  for(let i=0;i<120;i++){ const a=await p.evaluate(()=>{__game.frame(3,false); return __game.world.cine.active;}); if(a) break; }
  await p.evaluate(()=>{__game.keys.KeyW=false;}); };
// 1) full cutscene
await approach(); R.full=[]; let k=0;
for(let i=0;i<40;i++){ const s=await snap(); R.full.push(s); if(i%2===0||!s.active){ await p.screenshot({path:OUT+'cine_'+String(k++).padStart(2,'0')+'_t'+s.cineT+'.png'}); } if(!s.active && s.done && i>2){ for(let j=0;j<6;j++){ await p.evaluate(()=>__game.frame(15,true)); const s2=await snap(); R.full.push(s2); await p.screenshot({path:OUT+'post_'+j+'.png'});} break;} await p.evaluate(()=>__game.frame(6,true)); }
// 2) respawn after death: does it replay?
await p.evaluate(()=>{const G=__game; G.die&&G.die('test'); G.frame(30,false);}); await p.evaluate(()=>{__game.press('confirm'); __game.frame(30,false);});
await approach(); R.afterDeath=await snap();
// 3) level restart (enter again): replay? then skip with confirm (Space) after 1 s
await p.evaluate(()=>{__game.enter(1); __game.hideCard(); __game.frame(5,false);}); await approach(); R.afterRestart=await snap();
if(R.afterRestart.active){ await p.evaluate(()=>__game.frame(30,true)); const t0=await snap(); 
  if(D.m){ const r=await p.evaluate(()=>{const e=document.getElementById('tJump'); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];}); R.jumpBtn=r;
    if(r){ await p.touchscreen.tap(r[0],r[1]); } } else { await p.keyboard.press('Space'); }
  await p.evaluate(()=>__game.frame(3,true)); R.skip={before:t0, after:await snap()}; await p.screenshot({path:OUT+'after_skip.png'}); }
R.errs=errs; fs.writeFileSync(OUT+'cine.json',JSON.stringify(R,null,1));
console.log(JSON.stringify({full:R.full.map(s=>[s.cineT,s.active,s.hint&&s.hint.slice(0,60),s.prompt&&s.prompt.slice(0,30),s.st]).filter((x,i)=>i%3===0||!x[1]),afterDeath:R.afterDeath,afterRestart:R.afterRestart,skip:R.skip,errs}));
await b.close();
