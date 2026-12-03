import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const id of ['v7-elder-canopy','v7-gloamcap-hollow','v7-temple-sundial','v7-rimeglass-crevasse']){
 const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level='+id,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
 const R=await p.evaluate(()=>{const G=__game; G.hideCard(); const rows=[]; for(let f=0.05;f<0.97;f+=0.1){ G.setTime(f); G.step(1/30,6); const L=[]; G.world.group.parent.traverse(o=>{ if(o.isDirectionalLight)L.push([o.castShadow?'S':'-',+o.intensity.toFixed(2),o.color.getHexString()]); }); rows.push([+f.toFixed(2),L.filter(l=>l[1]!==0).map(l=>l.join(' '))]); } return {id:G.world.id,def:G.world.def&&!!G.world.def.suns&&JSON.stringify(G.world.def.suns).slice(0,200),rows};});
 console.log(id,JSON.stringify(R)); await p.close(); }
await b.close();
