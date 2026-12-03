import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
console.log(JSON.stringify(await p.evaluate(()=>__game.LEVELS.map((l,i)=>[i,l.id||l.name,l.name]))));
await b.close();
