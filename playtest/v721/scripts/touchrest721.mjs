import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light&q=mobile',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const cdp=await p.createCDPSession();
const res=[];
async function trial(x,z,f0,label){
 await p.evaluate(([x,z,f0])=>{const G=__game,OX=21000; G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1; G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.step(1/30,5); G.setTime(f0); G.step(1/30,3);},[x,z,f0]);
 const r=await p.evaluate(()=>{const e=document.getElementById('tRest').getBoundingClientRect(); return [e.x+e.width/2,e.y+e.height/2, getComputedStyle(document.getElementById('tRest')).display];});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r[0],y:r[1],id:1}]});
 const o=await p.evaluate(()=>{const G=__game; const c0=G.clockT; G.step(1/30,90); return {gameSec:+(G.clockT-c0).toFixed(1),waiting:G.waiting,hint:document.getElementById('hint')?.textContent,prompt:document.getElementById('prompt')?.textContent,m:+G.meter.toFixed(0),held:JSON.stringify(G.held)};});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 console.log(label,JSON.stringify({vis:r[2],...o}));
}
for(const f of [0.30,0.33,0.36,0.38,0.40,0.42,0.44,0.46]){ await p.reload({waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.step'); await trial(-2,184,f,'drift patch f='+f); }
await p.reload({waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.step'); await trial(0,229,0.40,'lee patch f=.40');
await p.reload({waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.step'); await trial(0,210,0.40,'Crestwatch lamp control');
await b.close();
