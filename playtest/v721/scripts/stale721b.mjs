import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
const R=await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.54); G.frame(30,false); G.enter(2); G.hideCard(); G.setTime(0.45); G.frame(30,true);
 const o=[]; G.world.group.parent.traverse(l=>{ if(l.isDirectionalLight&&l.intensity<0){ const chain=[]; let n=l; while(n){chain.push([n.type,n.name,n.visible]); n=n.parent;} o.push({int:l.intensity,pos:l.position.toArray().map(Math.round),chain}); } });
 return {o,cur:G.world.group.name,parentGroups:G.world.group.parent.children.filter(c=>c.type==='Group').map(c=>[c.name,c.visible])};});
console.log(JSON.stringify(R)); await b.close();
