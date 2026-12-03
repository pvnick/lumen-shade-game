import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE=process.env.BASE||'https://lumen-shade-game.pvnick.workers.dev/'; const OUT='/workspace/lumen-playtest/v721/l1';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(BASE+'?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
await p.evaluate(()=>{ window.G=__game; const G=__game; const OX=21000;
 window.H={
  reset(f=0.08){ G.enter(G.level); G.hideCard(); G.step(1/30,2); if(f!=null) G.setTime(f); for(const k in G.keys) G.keys[k]=false; G.world.sw && G.world.sw.fill && null; },
  P(){const q=G.P.pos; return {x:+(q.x-OX).toFixed(2),y:+q.y.toFixed(2),z:+q.z.toFixed(2),m:+G.meter.toFixed(1),st:G.state,f:+G.f.toFixed(3)}},
  tp(x,z){ G.teleport(OX+x, G.groundAt(OX+x,z)+0.05, z); G.step(1/30,3); },
  // walk toward (x,z); returns trace stats
  walk(x,z,o={}){ const tmax=o.t||30, rec=o.rec; let t=0, stuck=0, lastD=1e9, dmin=1e9, dmax=-1e9, airT=0, hist=[]; let jumped=false;
   G.keys.ShiftLeft=!!o.sprint;
   while(t<tmax){ const q=G.P.pos; const dx=OX+x-q.x, dz=z-q.z, d=Math.hypot(dx,dz); if(d<(o.tol||0.5)) break;
    if(G.state!=='play') break;
    G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true;
    if(o.jumpWhen && !jumped && o.jumpWhen(q)){ G.jump(); jumped=true; }
    G.step(1/30,1); t+=1/30;
    const gy=G.groundAt(q.x,q.z), dy=q.y-gy; 
    if(Math.abs(dy)<0.6){ dmin=Math.min(dmin,dy); dmax=Math.max(dmax,dy);} else airT+=1/30;
    if(rec && (Math.round(t*30)%6===0)) hist.push([+(q.x-OX).toFixed(2),+q.y.toFixed(2),+q.z.toFixed(2),+dy.toFixed(3)]);
    if(Math.round(t*30)%30===0){ if(lastD-d<0.15) stuck++; else stuck=0; lastD=d; if(stuck>=3 && !o.noStuck) break; }
   }
   G.keys.KeyW=false; G.keys.ShiftLeft=false; G.step(1/30,4);
   const q=G.P.pos; return {to:[x,z], reached: Math.hypot(OX+x-q.x,z-q.z)<(o.tol||0.5)+0.3, t:+t.toFixed(2), end:H.P(), dyMin:+dmin.toFixed(3), dyMax:+dmax.toFixed(3), airT:+airT.toFixed(2), hist};
  },
  hold(sec, rest){ if(rest){G.keys.KeyE=true; G.input.restHeld=true; G.press('rest');} G.step(1/30, Math.round(sec*30)); G.keys.KeyE=false; G.input.restHeld=false; return H.P(); },
  prompt(){ const e=document.getElementById('trigPrompt'); if(!e||e.classList.contains('hidden')) return null; return (document.getElementById('trigPromptTitle').textContent+' | '+document.getElementById('trigPromptText').textContent).trim(); },
 };
});
const R={}; const ev=async(name,fn)=>{ try{ R[name]=await p.evaluate(fn); }catch(e){ R[name]={err:String(e).slice(0,300)}; } console.log(name, JSON.stringify(R[name]).slice(0,900)); fs.writeFileSync(OUT+'/l1v71.json',JSON.stringify({R,errs},null,1)); };

// fresh state of gates
await ev('fresh',()=>{H.reset(); return {sw:[...(G.world.sw||[])], movers:G.v7.info.movers.slice(0,2).map(m=>({id:m.id,y:m.p[1],u:m.u})), near:G.nearestInter(), pos:H.P()};});

// Terrain seam / step sweep: walk long N-S lines at different x, from start through act1 (gate opened by sw)
await ev('slopeSweep',()=>{ const out=[]; const lines=[[0,12,34],[ -6,12,34],[6,12,34],[0,50,60],[-3,64,134],[0,64,86],[-5,64,86],[5,64,86],[0,136,160],[-10,138,154],[10,140,154],[0,170,186],[-12,178,186],[0,200,244],[-10,200,215],[12,200,215],[0,248,254],[-8,236,246],[-12,232,245]];
  for(const [x,z0,z1] of lines){ H.reset(0.35); G.world.sw[0]=1; G.world.sw[1]=1; G.step(1/30,40); H.tp(x,z0); const r=H.walk(x,z1,{t:40,noStuck:false}); out.push({x,z0,z1,reached:r.reached,end:r.end,dyMin:r.dyMin,dyMax:r.dyMax,airT:r.airT,t:r.t}); }
  return out; });

// Spine steps at z88.5–90.5 (0.2/0.4/0.2): approach from south at x=-2.5 and x=2
await ev('spineSteps',()=>{ const o=[]; for(const x of [-2.5,0,2,-5]){ H.reset(0.3); H.tp(x,84); const r=H.walk(x,94,{t:15,rec:true}); o.push({x,reached:r.reached,end:r.end,dyMin:r.dyMin,dyMax:r.dyMax,hist:r.hist.filter(h=>h[2]>87&&h[2]<92)}); } return o; });

// Brook: walk straight through without jumping
await ev('brookNoJump',()=>{ const o=[]; for(const x of [0,-6,6]){ H.reset(0.12); H.tp(x,33); const r=H.walk(x,41,{t:15,rec:true}); o.push({x,reached:r.reached,end:r.end,minY:Math.min(...r.hist.map(h=>h[1])),t:r.t}); } return o; });
await ev('brookJump',()=>{ H.reset(0.12); H.tp(0,33); const r=H.walk(0,41,{t:15,jumpWhen:q=>q.z>34.6}); return r; });
// Log1 z47 h0.8: walk into it, then jump, and walk around at x=±10.8
await ev('log1',()=>{ const o={}; H.reset(0.12); H.tp(0,43); o.walkInto=H.walk(0,51,{t:8}); H.reset(0.12); H.tp(0,43); o.jump=H.walk(0,51,{t:8,jumpWhen:q=>q.z>45.6}); H.reset(0.12); H.tp(11.5,43); o.aroundE=H.walk(11.5,51,{t:8}); H.reset(0.12); H.tp(-11.5,43); o.aroundW=H.walk(-11.5,51,{t:8}); o.stand=(()=>{H.reset(0.12); H.tp(0,46.8); G.step(1/30,30); return H.P();})(); return o; });
// Pasture gate: closed walk; fence gap; latch F; then pass
await ev('pastureGate',()=>{ const o={}; H.reset(0.15); H.tp(0,58); o.closedWalk=H.walk(0,66,{t:8}); H.reset(0.15); H.tp(8,58); o.fenceWalk=H.walk(8,66,{t:8}); H.reset(0.15); H.tp(2.4,58.3); o.near=G.nearestInter(); o.prompt=H.prompt(); G.press('interact'); G.step(1/30,60); o.sw=[...G.world.sw]; o.gateY=G.v7.info.movers[0].p[1]; H.tp(0,59); o.openWalk=H.walk(0,66,{t:8}); return o;});
// Log2 at z167 x±2.5: walk into, jump, around (hedges either side)
await ev('log2',()=>{ const o={}; for(const [k,x,j] of [['walkInto',0,0],['jump',0,1],['aroundE',3.4,0],['aroundW',-3.4,0]]){ H.reset(0.3); H.tp(x,163); const r=H.walk(x,171,{t:10,jumpWhen:j?(q=>q.z>165.4):null}); o[k]={reached:r.reached,end:r.end,t:r.t}; } return o; });
// Ditch & bell
await ev('ditch',()=>{ const o={}; H.reset(0.45); H.tp(-7.5,186.5); o.walkThrough=H.walk(-7.5,193,{t:12,rec:true}); o.walkThrough.minY=Math.min(...o.walkThrough.hist.map(h=>h[1])); delete o.walkThrough.hist; H.reset(0.45); H.tp(-7.5,186.5); o.jump=H.walk(-7.5,192.5,{t:12,jumpWhen:q=>q.z>187.8}); o.nearBell=G.nearestInter(); G.press('interact'); G.step(1/30,90); o.sw=[...G.world.sw]; o.gateY=G.v7.info.movers[1].p[1];
  H.reset(0.45); H.tp(-7.5,190); G.step(1/30,30); o.inDitch=H.P(); o.outN=H.walk(-7.5,194,{t:10}); H.reset(0.45); H.tp(-7.5,190); o.outS=H.walk(-7.5,186,{t:10}); return o; });
await ev('sluiceGate',()=>{ const o={}; H.reset(0.45); H.tp(0,195); o.closedWalk=H.walk(0,202,{t:8}); H.reset(0.45); G.world.sw[1]=1; G.step(1/30,90); H.tp(0,195); o.openWalk=H.walk(0,202,{t:8}); return o;});
// Knoll
await ev('knoll',()=>{ const o={}; H.reset(0.6); H.tp(0,243); o.walk=H.walk(0,250,{t:8}); H.reset(0.6); H.tp(0,243); o.jump=H.walk(0,250,{t:8,jumpWhen:q=>q.z>244.8}); H.reset(0.6); H.tp(8,243); o.eastSide=H.walk(8,250,{t:8}); H.reset(0.6); H.tp(-12,243); o.westSide=H.walk(-12,250,{t:8}); return o;});
// Escarpments / bounds: try climbing west & east walls
await ev('bounds',()=>{ const o=[]; for(const [x0,z0,x1,z1] of [[-8,100,-25,100],[-12,20,-30,20],[12,20,30,20],[-14,220,-30,220],[-14,240,-30,240],[13,225,30,225],[0,256,0,275],[0,12,0,-10]]){ H.reset(0.3); G.world.sw[0]=1;G.world.sw[1]=1; H.tp(x0,z0); const r=H.walk(x1,z1,{t:10}); o.push({from:[x0,z0],to:[x1,z1],end:r.end,reached:r.reached}); } return o;});
fs.writeFileSync(OUT+'/l1v71.json',JSON.stringify({R,errs},null,1)); console.log('ERRS',errs.slice(0,5)); await b.close();
