import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); p.on('console',m=>{if(/zones|clip/i.test(m.text()))console.log('CONSOLE',m.text().slice(0,300))});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,w=G.world,o={};o.wk=Object.keys(w);o.v7k=w.v7?Object.keys(w.v7):null;o.zk=w.zones?Object.keys(w.zones):null;
 const z=w.zones||(w.v7&&w.v7.zones); if(z){o.vis=z.umbralVisuals; o.clip=z.clipWarnings;}
 return o;});
console.log(JSON.stringify(R,null,0).slice(0,3500)); await b.close();
