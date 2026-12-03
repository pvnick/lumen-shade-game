// v7.2.3 G1/G2 verification on live. Usage: node gfx723.mjs <dev>  (desktop|pixel7-portrait|pixel7-landscape|iphone14-portrait|iphone14-landscape)
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV=process.argv[2]||'desktop';
const D={desktop:{w:1280,h:720},'pixel7-portrait':{w:412,h:915,m:1,ua:'p7'},'pixel7-landscape':{w:915,h:412,m:1,ua:'p7'},'iphone14-portrait':{w:390,h:844,m:1,ua:'i14'},'iphone14-landscape':{w:844,h:390,m:1,ua:'i14'}}[DEV];
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
const OUT='/workspace/lumen-playtest/v723/gfx/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08&capture'+(D.m?'':'&q=high');
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const R={dev:DEV,base:BASE};
async function page(q){ const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.__errs=errs;
  await p.goto(BASE+q,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000}); return p; }
const probe=p=>p.evaluate(()=>{ const G=__game, sc=G.world.group.parent; const L=[]; let maps=0,miss=0;
  sc.traverse(o=>{ if(o.isDirectionalLight) L.push({int:+o.intensity.toFixed(3),col:o.color.getHexString(),vis:o.visible,sh:o.castShadow,par:o.parent&&(o.parent.name||o.parent.type)}); });
  sc.traverseVisible(o=>{ if(o.isMesh&&o.material) for(const m of [].concat(o.material)) for(const k of ['map','normalMap']){ const t=m[k]; if(t&&t.isTexture&&!t.isCanvasTexture){ maps++; if(!t.image) miss++; } } });
  const a=G.world.v7&&G.world.v7.antiSun; return {lvl:G.level,state:G.state,f:+G.f.toFixed(4),L,maps,miss,anti:a?{en:a.enabled,shade:+a.shade.toFixed(3),tgt:+a.shadeTarget.toFixed(3)}:null,q:document.getElementById('qual')?.textContent}; });
const shot=(p,n)=>p.screenshot({path:OUT+n+'.png'});
// --- stamp
{ const p=await page(''); R.stamp=await p.evaluate(()=>[...new Set([...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/v7\.\d/.test(e.textContent||'')).map(e=>e.textContent.trim()))]); await shot(p,'title'); await p.close(); }
// --- L1 Crestwatch sweep + pulse
{ const p=await page('&autoplay&level=v7-first-light'); await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
  const view=async(f,settle=90)=>p.evaluate(([f,settle])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000,G.groundAt(21000,210)+0.05,210); G.yaw=Math.PI; G.pitch=0.45; G.dist=8; G.frame(settle,false); G.setTime(f); G.teleport(21000,G.groundAt(21000,210)+0.05,210); G.frame(4,true); G.meter=100;},[f,settle]);
  R.sweep=[]; const FS=D.m?[0.06,0.18,0.30,0.31,0.37,0.42,0.48,0.54,0.66,0.80,0.90]:[0.06,0.12,0.18,0.24,0.30,0.31,0.36,0.37,0.42,0.48,0.54,0.60,0.66,0.72,0.78,0.80,0.84,0.90,0.96];
  for(const f of FS){ await view(f); const pr=await probe(p); R.sweep.push(pr); await shot(p,'crest_f'+Math.round(f*100)); }
  // meadow / sky shots in on-window (violet wash check)
  for(const [nm,x,z,pitch,f] of [['meadow_f31',0,30,0.15,0.31],['meadow_f37',0,30,0.15,0.37],['lee_f55',0,230,0.35,0.55],['skyup_f31',0,210,-0.25,0.31]]){
    await p.evaluate(([x,z,pitch,f])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=Math.PI; G.pitch=pitch; G.dist=8; G.frame(90,false); G.setTime(f); G.frame(4,true);},[x,z,pitch,f]);
    R['view_'+nm]=await probe(p); await shot(p,nm); }
  // pulse: step frame-by-frame across the off edge (~0.485) and on edge (~0.515)
  R.pulse=[];
  for(const [lab,f0,n] of [['offEdge',0.481,D.m?60:110],['onEdge',0.512,D.m?60:110]]){
    await view(f0,120);
    for(let k=0;k<n;k++){ const pr=await p.evaluate(()=>{__game.frame(1,true); const a=__game.world.v7.antiSun; return {f:+__game.f.toFixed(5),shade:+a.shade.toFixed(4),tgt:+a.shadeTarget.toFixed(3)};}); 
      if(k%(D.m?6:3)===0){ await shot(p,'pulse_'+lab+'_'+String(k).padStart(3,'0')); pr.shot=true; } R.pulse.push({lab,k,...pr}); }
  }
  // --- G1: leave L1 in an ON window via the real UI (win + Next)
  await p.evaluate(()=>{const G=__game; G.meter=100; G.setTime(0.54); G.frame(30,false); G.teleport(21000,G.groundAt(21000,249)+0.05,249); G.keys.KeyW=true; G.yaw=Math.PI; });
  let won=false; for(let i=0;i<60&&!won;i++){ won=await p.evaluate(()=>{__game.meter=100; __game.frame(5,false); return __game.state==='levelwon';}); }
  await p.evaluate(()=>{__game.keys.KeyW=false; __game.frame(3,true);});
  R.L1leave={won, ...(await probe(p))}; await shot(p,'L1_won');
  R.chain=[];
  for(let hop=0;hop<4;hop++){
    const ok=await p.evaluate(()=>{const n=document.getElementById('nextBtn'); if(!n) return 'noNext'; n.click(); return n.textContent;});
    // first drawn frames after Next (decode bug window)
    const first=[]; for(const k of [1,2,5]){ await p.evaluate(k=>__game.frame(k===1?1:(k===2?1:3),true),k); first.push(await probe(p)); await shot(p,'chain'+hop+'_frame'+k); }
    await p.evaluate(()=>{ try{__game.hideCard();}catch(e){} __game.frame(40,true); });
    const settled=await probe(p); await shot(p,'chain'+hop+'_settled');
    R.chain.push({next:ok, first, settled});
    // win this level by teleporting to its goal, to reach the next Next
    const lvl=settled.lvl; if(lvl>=5) break;
    const w=await p.evaluate(()=>{const G=__game, g=G.world.goal; if(!g) return 'nogoal'; G.meter=100; for(let i=0;i<40&&G.state!=='levelwon';i++){ G.meter=100; G.teleport(g.x,G.groundAt(g.x,g.z)+0.1,g.z); G.frame(5,false);} return G.state;});
    R.chain[R.chain.length-1].winTry=w; if(w!=='levelwon') break;
  }
  // fallback: after L1 ON-window exit, enter L3 and L5 directly (same enterWorld path as Levels menu)
  for(const L of [3,5]){
    await p.evaluate(()=>{const G=__game; G.enter(1); G.hideCard(); G.meter=100; G.setTime(0.54); G.frame(60,false); G.frame(2,true);});
    const before=await probe(p);
    await p.evaluate(L=>{__game.enter(L); __game.frame(1,true);},L); const f1=await probe(p); await shot(p,'afterL1_L'+L+'_frame1');
    await p.evaluate(()=>{__game.hideCard(); __game.frame(40,true);}); R['afterL1_L'+L]={before:before.anti, f1, settled:await probe(p)}; await shot(p,'afterL1_L'+L+'_settled');
  }
  R.errsL1=p.__errs; await p.close(); }
// --- fresh deep links for comparison (first frame + settled)
for(const [L,id] of [[2,'v7-elder-canopy'],[3,'v7-gloamcap-hollow'],[5,'v7-temple-sundial']]){
  const p=await page('&autoplay&level='+id); await p.evaluate(()=>__game.frame(1,true)); const f1=await probe(p); await shot(p,'fresh_L'+L+'_frame1');
  await p.evaluate(()=>{__game.hideCard(); __game.frame(40,true);}); R['fresh_L'+L]={f1,settled:await probe(p),errs:p.__errs}; await shot(p,'fresh_L'+L+'_settled'); await p.close(); }
fs.writeFileSync(OUT+'gfx723.json',JSON.stringify(R,null,1)); console.log(JSON.stringify({stamp:R.stamp,L1leave:R.L1leave,chain:R.chain.map(c=>({next:c.next,lvl:c.settled.lvl,neg:c.settled.L.filter(l=>l.int<0),miss1:c.first[0].miss,win:c.winTry}))}));
await b.close();
