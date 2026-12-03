import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [tag,W,H,mob] of [['desk',1280,720,false],['p7p',412,915,true]]){
const p=await b.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&capture&autoplay&level=v7-first-light&q='+(mob?'mobile':'high'),{waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.frame');
const r=await p.evaluate(()=>{const G=__game; G.hideCard(); G.frame(30,true); const m=()=>{const c=G.cam.pos,q=G.P.pos; return {want:+G.cam.dist.toFixed(2), actual:+Math.hypot(c.x-q.x,c.y-q.y,c.z-q.z).toFixed(2), camY:+(c.y-q.y).toFixed(2), pitch:+G.cam.pitch.toFixed(2), yaw:+G.cam.yaw.toFixed(2), P:[+(q.x-21000).toFixed(1),+q.y.toFixed(1),+q.z.toFixed(1)]};};
 const o={spawn:m()}; for(const [n,x,z] of [['shrine12',0,12],['brook32',0,32],['stile78',0,78],['spine100',-2.5,100],['crest212',0,212],['lee227',0,227],['goal250',0,250]]){ G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=Math.PI; G.frame(40,true); o[n]=m(); } return o;});
console.log(tag,JSON.stringify(r)); await p.close(); }
await b.close();
