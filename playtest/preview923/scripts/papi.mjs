import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto('https://lumen-shade-game-preview.pvnick.workers.dev/?v=923870b&capture&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
console.log(await p.evaluate(()=>({stamp:[...new Set([...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/v7\.\d/.test(e.textContent||'')&&e.textContent.length<40).map(e=>e.textContent.trim()))], keys:Object.keys(__game).join(',')})));
await p.screenshot({path:'/workspace/lumen-playtest/preview923/shots/title_desktop.png'});
await p.evaluate(()=>{__game.enter(1); __game.hideCard(); __game.frame(5,true);});
console.log(await p.evaluate(()=>{const w=__game.world; return {fingers:!!w.fingers, cine:!!w.cine, st:w.fingers&&w.fingers.state(), cineKeys:w.cine&&Object.keys(w.cine), lamps:(w.lamps||[]).map(l=>[l.name,+(l.pos.x-21000).toFixed(1),+l.pos.z.toFixed(1),l.r])};}));
console.log(errs); await b.close();
