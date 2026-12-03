import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step&&__game.renderOnce');
await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.10); G.teleport(21000,G.groundAt(21000,16)+0.05,16); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;});
for(let i=0;i<40;i++) await p.evaluate(()=>__game.step(1/30,1));
const t=await p.evaluate(()=>{const e=document.getElementById('prompt'); return e?e.innerText:null;});
await p.evaluate(()=>__game.renderOnce()); await p.screenshot({path:'/workspace/lumen-playtest/preview8c/tour/live_z016_desktop.png'});
console.log('live prompt:',JSON.stringify(t), 'stamp', await p.evaluate(()=>document.body.innerText.match(/v7\.\d[^\n]{0,20}/)?.[0])); await b.close();
