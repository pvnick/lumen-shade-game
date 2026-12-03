import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const V=[['top_f44',-8,174.5,0.44,Math.PI,1.25,16],['top_f30',-8,174.5,0.30,Math.PI,1.25,16],['top_f44_hi',-8,176,0.44,Math.PI,1.25,10],['oblique_f44',-8,170,0.44,Math.PI,0.75,12],['oblique_f44_west',-18,181,0.44,Math.PI*1.5,0.6,10]];
for(const [nm,x,z,f,yaw,pitch,dist] of V){
 await p.evaluate(([x,z,f,yaw,pitch,dist])=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(10,false); G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.frame(50,true);},[x,z,f,yaw,pitch,dist]);
 await p.evaluate(()=>{__game.meter=100;});
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+'v721_hedge_'+nm+'.png'}); console.log(nm, await p.evaluate(()=>__game.state));
}
await b.close();
