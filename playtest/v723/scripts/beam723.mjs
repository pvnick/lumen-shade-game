import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v723/gfx/beam/'; fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08&capture&q=high&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.frame',{timeout:180000}); await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
for(const mode of ['on','off','on2']){
 await p.evaluate(()=>{const G=__game; G.meter=100; G.setTime(0.31); G.teleport(21000,G.groundAt(21000,30)+0.05,30); G.yaw=Math.PI; G.pitch=0.15; G.dist=8; G.frame(90,false); G.setTime(0.31); G.teleport(21000,G.groundAt(21000,30)+0.05,30);});
 for(let k=0;k<6;k++){ await p.evaluate(m=>{const a=__game.world.v7.antiSun; if(m==='off') a.shade=0; __game.frame(1,true);},mode); await p.screenshot({path:OUT+mode+'_'+k+'.png'}); }
}
await b.close();
