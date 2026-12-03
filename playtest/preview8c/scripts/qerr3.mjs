import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [n,u,delay] of [['preview',  'https://lumen-shade-game-preview.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',0],['live','https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',0],['preview+3s','https://lumen-shade-game-preview.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',3000],['live+3s','https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',3000],['preview-normal-immediate','https://lumen-shade-game-preview.pvnick.workers.dev/?autoplay&level=v7-first-light',0],['live-normal-immediate','https://lumen-shade-game.pvnick.workers.dev/?autoplay&level=v7-first-light',0]]){
 const p=await b.newPage(); await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1}); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.goto(u,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game',{timeout:60000}); await new Promise(r=>setTimeout(r,delay+300));
 const cdp=await p.createCDPSession();
 const s=await p.waitForFunction(()=>{const e=document.getElementById('stick'); if(!e) return null; const b=e.getBoundingClientRect(); return b.width>0?[b.x+b.width/2,b.y+b.height/2]:null},{timeout:30000}).then(h=>h.jsonValue()).catch(()=>null);
 if(s){ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:s[0],y:s[1],id:1}]}); await new Promise(r=>setTimeout(r,2500)); await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
 console.log(n,'stick',!!s,JSON.stringify([...new Set(e)])); await p.close(); }
await b.close();
