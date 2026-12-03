import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
console.log(await p.evaluate(()=>Object.keys(__game).filter(k=>/scene|three|THREE|root|world/i.test(k)).join(',')+' | '+Object.keys(window).filter(k=>/scene|THREE|__/i.test(k)).join(',')));
await b.close();
