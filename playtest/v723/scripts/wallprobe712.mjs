import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o=[];
 for(const f of [0.30,0.40]) for(const z of [184,185,186,187,188.3,191.7,192.5,194,196,197.5]) { const row=[f,z]; for(const x of [-6,-5,-4,-3,-2,-1]) { G.enter(G.level);G.hideCard();G.step(1/30,2);G.world.sw[0]=1;G.setTime(f);G.step(1/30,2); G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.step(1/30,2); const m0=G.meter; G.step(1/30,30); row.push(G.state==='play'?(+(m0-G.meter).toFixed(0)):'DEAD:'+G.deathCause); } o.push(row);} return o;});
console.log('cols x=-6..-1, value = meter lost in 1 s'); for(const r of R) console.log(r.join('\t')); await b.close();
