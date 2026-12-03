import puppeteer from 'puppeteer-core';
const UA='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [n,u] of [['preview','https://lumen-shade-game-preview.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light'],['live','https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light'],['preview-normal','https://lumen-shade-game-preview.pvnick.workers.dev/'],['live-normal','https://lumen-shade-game.pvnick.workers.dev/']]){
 const p=await b.newPage(); await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1}); const e=[]; p.on('pageerror',x=>e.push(x.message));
 await p.goto(u,{waitUntil:'load',timeout:180000}); await new Promise(r=>setTimeout(r,8000));
 const cdp=await p.createCDPSession();
 if(n.endsWith('normal')){ const r=await p.evaluate(()=>{const e=document.getElementById('playBtn'); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2]}); if(r){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r[0],y:r[1],id:1}]}); await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});} await new Promise(r=>setTimeout(r,8000)); }
 const s=await p.evaluate(()=>{const e=document.getElementById('stick'); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2]});
 if(s){ await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:s[0],y:s[1],id:1}]}); await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:s[0],y:s[1]-40,id:1}]}); await new Promise(r=>setTimeout(r,3000)); await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
 await new Promise(r=>setTimeout(r,3000)); console.log(n,'stick',!!s,JSON.stringify([...new Set(e)])); await p.close(); }
await b.close();
