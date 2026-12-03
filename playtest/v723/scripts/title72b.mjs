import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:60000,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=303bfec&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game'); await new Promise(r=>setTimeout(r,1500));
await p.click('#playBtn'); const t0=Date.now();
for(let i=0;i<14;i++){ await new Promise(r=>setTimeout(r,1000)); const s=await p.evaluate(()=>({st:__game.state,z:+__game.P.pos.z.toFixed(1),f:+(__game.clockT/160).toFixed(3),card:!!document.querySelector('#lvlCard:not(.hidden)'),hold:__game.introHold})); console.log((Date.now()-t0)/1000,JSON.stringify(s)); if(i==5) await p.keyboard.down('KeyW'); }
await p.keyboard.up('KeyW'); await b.close();
