import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const res=[];
for(const f of [0.45,0.49,0.51,0.515,0.525,0.55]){
 const p=await b.newPage(); await p.setViewport({width:1280,height:720});
 await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
 await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
 await p.evaluate((f)=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000,G.groundAt(21000,230)+0.05,230); G.frame(10,false); G.meter=100; G.setTime(f); G.yaw=Math.PI; G.pitch=0.4; G.dist=6; G.frame(90,true); G.meter=100;},f);
 const info=await p.evaluate(()=>{const o=[]; __game.world.group.traverse(m=>{ if(m.isMesh&&m.geometry.attributes.aWin&&m.material.uniforms&&m.name==='UmbralBand_Veil'){ o.push([m.material.uniforms.uF.value,+m.material.uniforms.uOn.value.toFixed(2),m.visible]);}}); return {o,f:+__game.f.toFixed(3)};});
 await new Promise(r=>setTimeout(r,300)); await p.screenshot({path:OUT+'v721_gateB_f'+Math.round(f*1000)+'.png'}); console.log(f,JSON.stringify(info)); res.push([f,info]); await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/v721/l1/gateB721.json',JSON.stringify(res)); await b.close();
