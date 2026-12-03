import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [tag,W,H,mob] of [['desk',1280,720,false],['p7p',412,915,true]]){
const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&autoplay&level=v7-first-light&q='+(mob?'mobile':'high'),{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
const r=await p.evaluate(async()=>{const G=__game,OX=21000; G.hideCard(); const o={}; const m=()=>{const c=G.cam.pos,q=G.P.pos; return {d:+Math.hypot(c.x-q.x,c.y-q.y,c.z-q.z).toFixed(2),P:[+(q.x-OX).toFixed(1),+q.y.toFixed(1),+q.z.toFixed(1)]};};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 G.step(1/30,90); await wait(400); G.step(1/30,30); o.spawn=m();
 for(const [n,x,z] of [['crest',0,212],['stile',0,82],['spinegate',0,135],['hedgewatch',0,178]]){ G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.yaw=Math.PI; G.step(1/30,60); await wait(300); G.step(1/30,30); o[n]=m(); }
 G.die(); G.step(1/30,40); G.step(1/30,120); if(G.state!=='play'){ G.respawn&&G.respawn(); } G.step(1/30,60); await wait(300); G.step(1/30,30); o.afterRespawn={state:G.state,...m()};
 G.teleport(OX,G.groundAt(OX,212)+0.05,212); G.step(1/30,5); G.die(); G.step(1/30,130); if(G.state!=='play'){G.respawn&&G.respawn();} G.step(1/30,90); await wait(300); G.step(1/30,30); o.afterRespawnAtCrest={state:G.state,cp:G.checkpoint,...m()}; return o;});
console.log(tag,JSON.stringify(r)); await ctx.close(); }
await b.close();
