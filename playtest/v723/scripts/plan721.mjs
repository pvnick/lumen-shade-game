import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const s=__game.solve(1,{margin:25}); return {ok:s.ok,margin:s.margin,steps:s.steps.map(x=>JSON.stringify(x).slice(0,160))};});
console.log(R.ok,R.margin); R.steps.forEach((s,i)=>console.log(i,s)); await b.close();
