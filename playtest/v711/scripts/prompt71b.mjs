import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [tag,W,H,mob,mode] of [['desk1440',1440,900,false,'capture'],['p7p',412,915,true,'capture'],['p7p-fast',412,915,true,'fast&norender']]){
const p=await b.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob});
await p.goto(`https://lumen-shade-game.pvnick.workers.dev/?${mode}&autoplay&level=v7-first-light`+(mob?'&q=mobile':''),{waitUntil:'load'}); await p.waitForFunction('window.__game&&(__game.frame||__game.step)');
const r=await p.evaluate(()=>{const G=__game; G.hideCard(); const adv=n=>G.frame?G.frame(n,false):G.step(1/30,n); adv(10); const o={};
 o.s0={state:G.state,introHold:G.introHold,menu:G.menuOpen,card:G.cardVisible,prompt:G.v7.prompt,fired:G.v7.firedEvents};
 G.teleport(21000,G.groundAt(21000,32)+0.05,32); adv(15);
 const e=document.getElementById('trigPrompt'); o.s1={state:G.state,introHold:G.introHold,card:G.cardVisible,prompt:JSON.stringify(G.v7.prompt||null).slice(0,200),fired:JSON.stringify(G.v7.firedEvents||null).slice(0,300),cls:e.className,text:e.textContent.slice(0,80)}; return o;});
console.log(tag,JSON.stringify(r)); await p.close(); }
await b.close();
