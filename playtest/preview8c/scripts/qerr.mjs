import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [n,u] of [['preview','https://lumen-shade-game-preview.pvnick.workers.dev/?q=high'],['live','https://lumen-shade-game.pvnick.workers.dev/?q=high'],['preview-fastnorender','https://lumen-shade-game-preview.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light'],['live-fastnorender','https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light']]){
 const p=await b.newPage(); await p.setViewport({width:1280,height:720}); const e=[]; p.on('pageerror',x=>e.push(x.message)); p.on('console',m=>{if(m.type()==='error') e.push('console:'+m.text().slice(0,100));});
 await p.goto(u,{waitUntil:'load',timeout:180000}); await new Promise(r=>setTimeout(r,12000));
 try{ await p.click('#playBtn'); }catch(x){} await new Promise(r=>setTimeout(r,8000));
 console.log(n,JSON.stringify([...new Set(e)])); await p.close(); }
await b.close();
