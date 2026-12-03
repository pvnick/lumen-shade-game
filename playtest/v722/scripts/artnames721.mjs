import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&q=high&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step&&__game.world&&__game.world.v7',{timeout:180000}); await new Promise(r=>setTimeout(r,2000));
console.log(JSON.stringify(await p.evaluate(()=>{const G=__game; G.hideCard(); G.step(1/60,5); const c={}; G.world.group.traverse(n=>{ if(/fence|log|Fence|Log/.test(n.name||'')){c[n.name]=(c[n.name]||0)+(n.isInstancedMesh?n.count:1);} }); const gz={}; G.world.v7.movers.forEach(m=>{ if(/Gate/.test(m.id)) gz[m.id]=m.mesh&&m.mesh.position?[m.mesh.position.x-21000,m.mesh.position.y,m.mesh.position.z]:null }); return {c,gz,lamps:G.lamps.map(l=>[l.name,l.pos&&l.pos.x-21000,l.pos&&l.pos.z])};})));
await b.close();
