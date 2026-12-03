import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,out=[]; for(let i=1;i<=8;i++){ G.enter(i); G.hideCard(); const mins=[]; let neg=0,minI=0; for(let f=0.05;f<0.97;f+=0.03){ G.setTime(f); G.step(1/30,4); const sc=G.world.group.parent; sc.traverse(o=>{ if(o.isDirectionalLight&&o.intensity<0){neg++; minI=Math.min(minI,o.intensity);} }); } out.push([i,G.world.id,neg,+minI.toFixed(2)]); } return out;});
console.log(JSON.stringify(R)); await b.close();
