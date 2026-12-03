import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
for(const [tag,W,H,mob] of [['desk',1280,720,false],['desk1440',1440,900,false],['p7p',412,915,true],['p7l',915,412,true],['i14p',390,844,true],['i14l',844,390,true]]){
const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&capture&autoplay&level=v7-first-light&q='+(mob?'mobile':'high'),{waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.frame');
const r=await p.evaluate(()=>{const G=__game; G.hideCard(); G.frame(10,false); const res=[];
 const R=id=>{const e=document.getElementById(id); if(!e||e.classList.contains('hidden')) return null; const s=getComputedStyle(e); if(s.display==='none'||s.visibility==='hidden'||+s.opacity<0.05) return null; const r=e.getBoundingClientRect(); return r.width?[r.x,r.y,r.right,r.bottom].map(Math.round):null;};
 const ov=(a,b)=>a&&b&&a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
 for(const [n,z] of [['walk',16],['jump',32],['use',57],['lamps',82],['rest',135],['drift',178],['ridge',210]]){ G.teleport(21000,G.groundAt(21000,z)+0.05,z); G.frame(12,false); const tp=R('trigPrompt'); const o={n,tp,txt:document.getElementById('trigPromptText').textContent}; for(const id of ['goalCallout','lvlToast','hud','meterWrap','music','dayDial','clock','tMenu','tQual','tRestart','hint','prompt','ver']){ const rr=R(id); if(ov(tp,rr)) (o.hits=o.hits||[]).push(id);} res.push(o);} return res;});
console.log(tag,JSON.stringify(r.map(o=>[o.n,o.tp,o.hits||[],o.tp?o.txt.slice(0,50):'']))); await p.close(); }
await b.close();
