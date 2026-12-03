import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [tag,W,H,mob] of [['p7l',915,412,true],['i14l',844,390,true],['desk',1280,720,false]]){
const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&capture&autoplay&level=v7-first-light&q='+(mob?'mobile':'high'),{waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{const G=__game; G.hideCard(); G.frame(10,false); G.setTime(0.12); G.teleport(21000+3,G.groundAt(21003,30)+0.05,30); G.yaw=Math.PI; G.frame(30,true);});
await p.screenshot({path:`/workspace/lumen-playtest/v713/shots/prompt71_${tag}_jump.png`}); await ctx.close(); }
await b.close();
