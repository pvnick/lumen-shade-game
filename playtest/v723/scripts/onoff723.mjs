import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v723/gfx/onoff/'; fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08&capture&q=high&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.frame',{timeout:180000}); await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
const R=[];
for(const [nm,x,z,pitch,f] of [['crest_f30',0,210,0.45,0.30],['crest_f31',0,210,0.45,0.31],['crest_f54',0,210,0.45,0.54],['crest_f66',0,210,0.45,0.66],['crest_f84',0,210,0.45,0.84],['lee_f55',0,230,0.35,0.55],['meadow_f31',0,30,0.15,0.31],['sky_f31',0,210,-0.25,0.31]]){
  for(const mode of ['on','off']){
    const s=await p.evaluate(([x,z,pitch,f,mode])=>{const G=__game,a=G.world.v7.antiSun; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=Math.PI; G.pitch=pitch; G.dist=8; G.frame(90,false); G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z);
      if(mode==='off'){ for(let i=0;i<4;i++){ a.shade=0; G.frame(1,i===3);} } else G.frame(4,true); return {f:G.f,shade:a.shade,tgt:a.shadeTarget};},[x,z,pitch,f,mode]);
    await p.screenshot({path:OUT+nm+'_'+mode+'.png'}); R.push({nm,mode,...s});
  }
}
fs.writeFileSync(OUT+'onoff.json',JSON.stringify(R,null,1)); console.log(JSON.stringify(R)); await b.close();
