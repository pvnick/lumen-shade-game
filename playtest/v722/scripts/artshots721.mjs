import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const V=[['art_pasture_gate',0,55,0.2,Math.PI,0.3,7],['art_sluice_gate',0,193,0.42,Math.PI,0.3,7],['art_log1',0,43,0.2,Math.PI,0.4,6],['art_fence_meadow',-6,30,0.2,Math.PI*1.25,0.35,8],['art_meadow_clouds',0,100,0.25,Math.PI,0.0,9]];
for(const [nm,x,z,f,yaw,pitch,dist] of V){
 await p.evaluate(([x,z,f,yaw,pitch,dist])=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(10,false); G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.frame(50,true);},[x,z,f,yaw,pitch,dist]);
 await p.evaluate(()=>{__game.meter=100;});
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+'v721_'+nm+'.png'}); console.log(nm, await p.evaluate(()=>__game.state));
}
await b.close();
