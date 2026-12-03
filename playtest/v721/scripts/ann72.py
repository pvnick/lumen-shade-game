from PIL import Image, ImageDraw, ImageFont
import os, json
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R0='/workspace/lumen-playtest/'; S=R0+'v72/shots/'; M=R0+'v72/mobile/'; O=R0+'v72/shots-annotated/'; LD=R0+'v72ld/shots/'
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
G='#3ddc84'; Rr='#ff4d4d'; Y='#ffd54d'
def ann(src,out,boxes,title,col,lines=()):
    im=Image.open(src).convert('RGB'); sc=1280/im.width
    if sc!=1: im=im.resize((1280,int(im.height*sc)),Image.LANCZOS)
    d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1,c) in boxes: d.rectangle([x0*sc,y0*sc,x1*sc,y1*sc],outline=c,width=4)
    txt=[title]+list(lines); w=max(d.textlength(t,font=F) for t in txt)+24; h=30*len(txt)+12
    d.rectangle([0,im.height-h,w,im.height],fill=(0,0,0))
    for i,t in enumerate(txt): d.text((12,im.height-h+8+30*i),t,fill=col if i==0 else 'white',font=F)
    im.save(O+out+'.png')
def pair(a,b,out,ta,tb,ca=Rr,cb=G,boxa=(),boxb=()):
    A=Image.open(a).convert('RGB').resize((960,540)); B=Image.open(b).convert('RGB').resize((960,540))
    c=Image.new('RGB',(1920,590),'black'); c.paste(A,(0,50)); c.paste(B,(960,50)); d=ImageDraw.Draw(c)
    for bx in boxa: d.rectangle([bx[0]*.75,bx[1]*.75+50,bx[2]*.75,bx[3]*.75+50],outline=ca,width=4)
    for bx in boxb: d.rectangle([960+bx[0]*.75,bx[1]*.75+50,960+bx[2]*.75,bx[3]*.75+50],outline=cb,width=4)
    d.text((10,10),ta,fill=ca,font=F); d.text((970,10),tb,fill=cb,font=F); c.save(O+out+'.png')
# 1 two suns
ann(S+'sky_f85_both.png','Suns_conjunction_dusk_f085_PASS',[(455*1.25,265*1.25,520*1.25,320*1.25,'#c070ff')],'Two suns PASS: counter-sun (violet disc, purple rim) next to the setting gold sun, f 0.85 (conjunction, ~6 deg)',G,['Full render (&q=high). Inverse disc reads as a dark hole with a thin purple rim.'])
ann(S+'sky_f90_both.png','Suns_dusk_f090_PASS',[(475*1.25,235*1.25,535*1.25,285*1.25,'#c070ff')],'Two suns PASS: f 0.90 dusk, counter-sun disc (violet) with gold sun behind the tree',G)
for f in ('f30_evil','f60_both'):
    if os.path.exists(S+'sky_%s.png'%f): ann(S+'sky_%s.png'%f,'Suns_%s'%f,[],'Two suns: '+f,G)
# 2 hedge
ann(S+'v72_hedge_top_f44.png','N8_hedge_reads_green_on_black_panel_ART',[(400*1.25,335*1.25,655*1.25,576*1.25,Y)],'N8 PARTIAL / ART: pad == lethal 6x5 m box, but it reads as green hedge on a black panel, not a purple veil',Y,['Overhead f 0.44: pale rim, black floor, 5 topiary bushes on the north row, only faint violet motes.'])
ann(S+'v72_ditch_hedge_front_f44.png','N2_hedge_front_view',[],'Drift hedge from the lane (f 0.44)',Y)
pair(R0+'v713/shots/v713_ditch_bellB_f30.png',S+'v72_ditch_bellB_f30.png','N1_bell_bank_before_after_PASS','v7.1.3: bell bank','v7.2: bell bank, no dark slab (fence, ditch ribbon, stones, reeds)')
# 3 art
ann(S+'v72_art_pasture_gate.png','Art_pasture_gate_GLB_PASS',[],'Art PASS: Art_Gate_Pasture (modelled wooden gate), 200 OK, no fallback',G)
ann(S+'v72_art_sluice_gate.png','Art_sluice_gate_GLB_PASS',[],'Art PASS: Art_Gate_Sluice',G)
ann(S+'v72_art_fence_meadow.png','Art_fence_meadow_PASS',[],'Art PASS: Fence_Meadow',G)
ann(S+'v72_art_meadow_clouds.png','Art_clouds_PASS',[],'Art PASS: Cloud_Puff / Cloud_Bank',G)
# 4 gate live vs ld
pair(S+'live_gate_lee_f45.png',LD+'ld_gate_lee_f45.png','N9_ridge_gate_live_vs_af78c98','LIVE v7.2 (3a26059): no ridge gate, lee approach open','af78c98 scratch build (preview, NOT live): ink band across the knoll approach',Y,Y,[],[(240,180,1100,300)])
# 5 landscape + spawn
ann(M+'pixel7-landscape_L1_start.png','N4_landscape_PASS',[],'N4 PASS: Pixel 7 landscape L1 start, no HUD overlap',G,['hudOverlaps [] on all 4 devices'])
ann(S+'v72_spawn_desktop.png','B1_spawn_camera_PASS',[],'B1 PASS: camera 7.41 m at spawn; stamp v7.2 . 3a26059',G)
ann(S+'prompt71_desk_jump.png','B3_prompt_PASS',[],'B3 PASS: desktop prompt clear of goal pill',G)
ann(S+'prompt71_p7l_jump.png','B4_prompt_PASS',[],'B4 PASS: Pixel 7 landscape prompt clear of HUD buttons',G)
ann(S+'v72_patch_rest_skip.png','B5_rest_skip',[],'B5: Hold-Rest skip from the safe patch (stops 0.473; Clear mark not in build)',Y)
# charts
def load(p): return json.load(open(p))
fig,axs=plt.subplots(2,1,figsize=(11,5.4),sharex=True)
for ax,(p,ttl) in zip(axs,((R0+'v72/l1/window72.json','LIVE v7.2: leave patch (-2,184) at f -> bell+Crestwatch'),(R0+'v72ld/l1/window72.json','af78c98 scratch (v7.2.1 preview)'))):
    W=load(p)
    for lab,y,mk in (('walk',1,'o'),('sprint',0,'s')):
        xs=[r['f0'] for r in W if r['label']==lab]; ok=[r['state']!='dead' for r in W if r['label']==lab]
        ax.scatter(xs,[y]*len(xs),c=['g' if o else 'r' for o in ok],s=55,marker=mk)
    ax.set_yticks([0,1]); ax.set_yticklabels(['sprint','walk']); ax.set_ylim(-0.7,1.7); ax.set_title(ttl,fontsize=9)
axs[0].axvline(0.473,color='purple',ls='--'); axs[0].text(0.474,1.3,'skip target 0.473 (live)',color='purple',fontsize=8)
axs[1].axvline(0.393,color='teal',ls=':'); axs[1].text(0.394,1.3,'skip target 0.393 (Clear mark)',color='teal',fontsize=8)
axs[1].set_xlabel('departure f (green alive, red died)'); plt.tight_layout(); plt.savefig(O+'N6_N7_bell_window_live_vs_LD.png',dpi=110); plt.close()
def ts(p):
    T=load(p)['sections']; return T
fig,axs=plt.subplots(2,1,figsize=(11,6),sharex=True)
for ax,(p,ttl) in zip(axs,((R0+'v72/l1/twosuns72.json','LIVE v7.2'),(R0+'v72ld/l1/twosuns72.json','af78c98 scratch (v7.2.1 preview)'))):
    T=ts(p); labs=sorted(set(r['label'] for r in T)); 
    for i,nm in enumerate(labs):
        for r in sorted([r for r in T if r['label']==nm],key=lambda r:r['f0']):
            won=r['state']=='levelwon'; ax.scatter(r['f0'],i,color='g' if won else 'r',s=40+(r.get('minM') or 0)*2 if won else 40,marker='o' if won else 'x')
    ax.set_yticks(range(len(labs))); ax.set_yticklabels(labs,fontsize=7); ax.set_title('Two Suns no-wait sprint from Crestwatch: '+ttl,fontsize=9)
    for x in (0.47,0.52): ax.axvline(x,color='k',ls=':')
axs[1].set_xlabel('f at departure (o = won, x = died)'); plt.tight_layout(); plt.savefig(O+'N9_TwoSuns_nowait_live_vs_LD.png',dpi=110); plt.close()
for f in os.listdir(O):
    if f.endswith('.png'): Image.open(O+f).convert('RGB').save(O+f[:-4]+'.jpg',quality=86)
print(sorted(f for f in os.listdir(O) if f.endswith('.jpg')))
