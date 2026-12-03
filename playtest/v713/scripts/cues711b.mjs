import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game');
const R=await p.evaluate(()=>{const G=__game,OX=21000;
 G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(0.12);
 G.teleport(OX+2.4,G.groundAt(OX+2.4,58.3)+0.05,58.3);G.step(1/30,3);
 const rows=[]; const c=()=>{const w=G.world; return w&&w._gateCues?w._gateCues.slice():'nocues';};
 G.press('interact'); for(let i=0;i<40;i++){ G.step(1/60,1); rows.push([i+1,c(),G.sfxLog.slice(-2).join(',')]); }
 return rows;}); console.log(JSON.stringify(R)); await b.close();
