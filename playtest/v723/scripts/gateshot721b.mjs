import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
const base=process.env.GB||'https://lumen-shade-game.pvnick.workers.dev/';
await p.goto(base+'?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const tag=process.env.TAG||'v721';
const V=[['gate_lee_f45',0,230,0.45,Math.PI,0.4,6],['gate_lee_f51',0,230,0.51,Math.PI,0.4,6],['gate_lee_f52',0,230,0.522,Math.PI,0.4,6],['gate_lee_f55',0,230,0.55,Math.PI,0.4,6],['gate_hi_f45',0,226,0.45,Math.PI,0.9,9],['gate_hi_f55',0,226,0.55,Math.PI,0.9,9],['gate_lee_f49',0,230,0.49,Math.PI,0.4,6],['gate_lee_f53',0,230,0.53,Math.PI,0.4,6],['gate_crest_f45',0,212,0.45,Math.PI,0.45,8],['gate_side_f45',-10,238,0.45,Math.PI*1.5,0.45,8]];
for(const [nm,x,z,f,yaw,pitch,dist] of V){
 await p.evaluate(([x,z,f,yaw,pitch,dist])=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(10,false); G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.frame(50,true);},[x,z,f,yaw,pitch,dist]);
 await p.evaluate(()=>{__game.meter=100;});
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+tag+'_'+nm+'.png'}); console.log(nm, await p.evaluate(()=>__game.state));
}
await b.close();
