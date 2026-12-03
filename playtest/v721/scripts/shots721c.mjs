import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
for(const [nm,x,z,f,yaw] of [['wallS_f30',-1.5,181,0.30,Math.PI*1.0],['wallS_side_f30',3.5,186,0.30,Math.PI*1.5],['wallN_side_f30',3.5,194,0.30,Math.PI*1.5]]){
 await p.evaluate(([x,z,f,yaw])=>{const G=__game; G.setTime(f); G.world.sw[0]=1; G.world.sw[1]=1; G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(10,false); G.yaw=yaw; G.frame(50,true);},[x,z,f,yaw]);
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+'v721_ditch_'+nm+'.png'}); console.log(nm, await p.evaluate(()=>__game.state));
}
await b.close();
