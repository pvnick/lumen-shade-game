// shared harness for the deeper pass: LIVE follow camera (no ?capture), deterministic stepping (?fast), renderOnce for shots (?norender)
import puppeteer from 'puppeteer-core'; import fs from 'fs';
export const DEVS={desktop:{w:1280,h:720},'pixel7-portrait':{w:412,h:915,m:1,ua:'p7'},'pixel7-landscape':{w:915,h:412,m:1,ua:'p7'},'iphone14-portrait':{w:390,h:844,m:1,ua:'i14'},'iphone14-landscape':{w:844,h:390,m:1,ua:'i14'}};
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
export async function open(DEV,{extra='',cine=true,level='v7-first-light',pre=null}={}){
  const D=DEVS[DEV]; const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); if(pre) await p.evaluateOnNewDocument(pre);
  const url=(process.env.BASEURL||'https://lumen-shade-game-preview.pvnick.workers.dev/')+'?v='+(process.env.V||'56698f6')+'&fast&norender'+(cine?'&cine':'')+'&autoplay&level='+level+(D.m?'':'&q=high')+extra;
  await p.goto(url,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step&&__game.renderOnce',{timeout:180000});
  const cdp=await p.createCDPSession(); const ver=await p.evaluate(()=>{const e=document.getElementById('ver'); return e?e.textContent.trim():'?';}); console.log('BUILD',ver,process.env.BASEURL||'live');
  const L={b,p,D,errs,cdp,DEV,ver,
    step:(n,dt=1/30)=>p.evaluate(([n,dt])=>__game.step(dt,n),[n,dt]),
    shot:async(path)=>{await p.evaluate(()=>__game.renderOnce()); await p.screenshot({path});},
    touch:(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:q[2]??i}))}),
    rect:(sel)=>p.evaluate(sel=>{const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(),cs=getComputedStyle(e); return {x:r.x,y:r.y,w:r.width,h:r.height,vis:cs.display!=='none'&&cs.visibility!=='hidden'&&r.width>0};},sel),
    snap:()=>p.evaluate(()=>{const G=__game,OX=21000,c=G.cam; const vis=id=>{const e=document.getElementById(id); if(!e) return ''; const cs=getComputedStyle(e); return (cs.display!=='none'&&cs.visibility!=='hidden'&&+cs.opacity>0.05)?e.innerText.trim():''}; return {t:+G.clockT.toFixed(2),x:+(G.P.pos.x-OX).toFixed(2),z:+G.P.pos.z.toFixed(2),meter:+G.meter.toFixed(1),state:G.state,status:G.status,yaw:+c.yaw.toFixed(2),cam:[+(c.pos.x-OX).toFixed(2),+c.pos.y.toFixed(2),+c.pos.z.toFixed(2)],cd:+c.dist.toFixed(2),hint:vis('hint').slice(0,90),prompt:vis('prompt').slice(0,40),card:vis('lvlCard').slice(0,60),st:G.world.fingers.state().map(s=>s.st.slice(0,2)+Math.round(s.linger*10)/10).join(' '),cine:G.world.cine.active};}),
  };
  return L;
}
