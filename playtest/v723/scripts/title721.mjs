import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:60000,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const res=[];
async function trial(name,mode,mobile,url){
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,160)));
  await p.setViewport(mobile?{width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1}:{width:1280,height:720});
  await p.goto(url,{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game',{timeout:180000}); await new Promise(r=>setTimeout(r,1500));
  const st0=await p.evaluate(()=>({state:__game.state,hidden:document.getElementById('start')&&getComputedStyle(document.getElementById('start')).display}));
  const t0=Date.now(); let clickMs=null,err=null;
  try{
    if(mode==='click') await p.click('#playBtn'); else if(mode==='tap') await p.tap('#playBtn'); else if(mode==='enter') await p.keyboard.press('Enter');
    clickMs=Date.now()-t0;
  }catch(e){err=String(e).slice(0,120);}
  let playMs=null,loops=0; const tw=Date.now();
  while(Date.now()-tw<60000){ let s; try{ s=await p.evaluate(()=>__game.state);}catch(e){ s='evalErr'; } if(s==='play'){playMs=Date.now()-t0;break;} await new Promise(r=>setTimeout(r,100)); loops++; }
  const after=await p.evaluate(()=>({state:__game.state,pos:__game.P?[+(__game.P.pos.x-21000).toFixed(1),+__game.P.pos.z.toFixed(1)]:null,ac:window.__ac||null,cardVisible:(()=>{const e=document.getElementById('start'); return e?getComputedStyle(e).display:null;})()})).catch(e=>({err:String(e).slice(0,80)}));
  await new Promise(r=>setTimeout(r,1200));
  const move=await p.evaluate(()=>{const G=__game; const z0=G.P.pos.z; G.keys.KeyW=true; return z0;}).catch(()=>null); await new Promise(r=>setTimeout(r,1500)); const z1=await p.evaluate(()=>{const z=__game.P.pos.z; __game.keys.KeyW=false; return z;}).catch(()=>null);
  res.push({name,st0,clickMs,err,playMs,after,movedZ:(z1!=null&&move!=null)?+(z1-move).toFixed(2):null,errs}); console.log(JSON.stringify(res.at(-1)));
  await ctx.close();
}
const U='https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&level=v7-first-light';
const U2='https://lumen-shade-game.pvnick.workers.dev/?v=82606ad';
await trial('desktop click Play (L1 deep link)','click',false,U);
await trial('desktop Enter (L1 deep link)','enter',false,U);
await trial('desktop click Play (plain title)','click',false,U2);
await trial('desktop Enter (plain title)','enter',false,U2);
await trial('phone tap Play','tap',true,U);
await b.close(); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/title721.json',JSON.stringify(res,null,1));
