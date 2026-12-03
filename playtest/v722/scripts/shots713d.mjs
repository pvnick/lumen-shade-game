import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v713/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const V=[['hedge_front_f30',-8,175.5,0.30,Math.PI],['hedge_front_f44',-8,175.5,0.44,Math.PI],['hedge_side_f44',3.5,180.5,0.44,Math.PI*1.5],['hedge_lamp_f30',0,177,0.30,Math.PI*1.25],['hedge_west_f44',-13,176,0.44,Math.PI],['hedge_back_f44',-8,189,0.44,0]];
for(const [nm,x,z,f,yaw] of V){
 await p.evaluate(([x,z,f,yaw])=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.world.sw[0]=1; G.world.sw[1]=1; G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(10,false); G.yaw=yaw; G.frame(50,true);},[x,z,f,yaw]);
 await p.evaluate(()=>{__game.meter=100;});
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+'v713_ditch_'+nm+'.png'}); console.log(nm, await p.evaluate(()=>__game.state));
}
await b.close();
