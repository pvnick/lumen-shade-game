from PIL import Image, ImageDraw, ImageFont
import os, json
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R0='/workspace/lumen-playtest/'; V=R0+'v721/'; S=V+'shots/'; M=V+'mobile/'; O=V+'shots-annotated/'; GF=V+'gfx/'
os.makedirs(O,exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
G='#3ddc84'; Rr='#ff4d4d'; Y='#ffd54d'; P='#c070ff'
def save(im,out): im.save(O+out+'.png'); im.convert('RGB').save(O+out+'.jpg',quality=88)
def ann(src,out,boxes,title,col,lines=()):
    im=Image.open(src).convert('RGB'); sc=1280/im.width
    if sc!=1: im=im.resize((1280,int(im.height*sc)),Image.LANCZOS)
    d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1,c) in boxes: d.rectangle([x0,y0,x1,y1],outline=c,width=4)
    txt=[title]+list(lines); w=max(d.textlength(t,font=F) for t in txt)+24; h=30*len(txt)+12
    d.rectangle([0,im.height-h,w,im.height],fill=(0,0,0))
    for i,t in enumerate(txt): d.text((12,im.height-h+8+30*i),t,fill=col if i==0 else 'white',font=F)
    save(im,out)
def grid(items,out,cols=2,w=800,caption=None):
    # items: (path,label,color,boxes in 1280x720 coords)
    h=int(w*9/16); rows=(len(items)+cols-1)//cols; top=44 if caption else 0
    c=Image.new('RGB',(w*cols,(h+36)*rows+top),'black'); d=ImageDraw.Draw(c)
    if caption: d.text((10,8),caption,fill='white',font=F)
    for i,(p,lab,col,boxes) in enumerate(items):
        x=(i%cols)*w; y=top+(i//cols)*(h+36)
        im=Image.open(p).convert('RGB'); k=w/im.width; im=im.resize((w,int(im.height*k)),Image.LANCZOS); dd=ImageDraw.Draw(im)
        for (x0,y0,x1,y1,cc) in boxes: dd.rectangle([x0*w/1280,y0*w/1280,x1*w/1280,y1*w/1280],outline=cc,width=4)
        c.paste(im,(x,y+36)); d.text((x+8,y+6),lab,fill=col,font=F)
    save(c,out)
# ---- gate before / after Go
grid([(S+'v721_gateB_f450.png','f 0.469: umbral veil gate ON (purple-black veil, white motes, pale rim)',P,[(300,110,1100,190,P)]),
      (S+'v721_gateB_f490.png','f 0.509: still ON (lee wait; ink lifts on the green tick)',P,[(300,110,1100,190,P)]),
      (S+'v721_gateB_f510.png','f 0.529: after Go (>0.52): veil gone',G,[(300,110,1100,190,G)]),
      (S+'v721_gateB_f550.png','f 0.569: gate stays gone (thin rim line + cloud pool are other objects)',Y,[(300,110,1100,190,Y)])],'N9_gate_veil_before_after_Go_PASS',cols=2,w=800,caption='N9 ridge gate (act3RidgeGate, window [0,0.52]), full render, Foto at lee z 230 looking north. Actual f shown (shots advance ~+0.02 f while settling).')
# ---- N8
ann(S+'v721_sh_on_hedge44.png','N8_hedge_green_on_black_panel_ART_unchanged',[(170,165,490,300,Y),(215,50,340,100,Y)],'N8 unchanged (ART): drift hedge = green topiary on a black panel, not a purple veil',Y,['Overhead, f 0.44, full render. Same as v7.2.'])
# ---- anti-light
grid([(S+'v721_al_on_crest80.png','Crestwatch f 0.80: as shipped (anti-light ON)',Rr,[(0,300,780,720,Rr)]),
      (S+'v721_al_off_crest80.png','same frame, anti-light forced off',G,[(0,300,780,720,G)]),
      (S+'v721_al_on_lee55.png','Lee f 0.55: as shipped',Rr,[(780,220,1280,720,Rr)]),
      (S+'v721_al_off_lee55.png','same frame, anti-light off',G,[(780,220,1280,720,G)]),
      (S+'v721_al_on_lane60.png','Hedge lane f 0.60: as shipped',Rr,[]),
      (S+'v721_al_off_lane60.png','same frame, anti-light off',G,[])],'GFX1_antilight_darkens_ground_ON_vs_OFF',cols=2,w=800,caption='G1: negative-intensity shadow-casting "anti-light" (b3f9aa, -1.25) multiplies sun+ambient down: ground/walls go flat black-purple. Same view, same f, only that light toggled.')
# ---- stale
grid([(S+'v721_fresh_L2.png','L2 fresh (deep link): lit ground',G,[]),
      (S+'v721_stale_L2_on.png','L2 after finishing L1 at an "on" window: dark brown/black ground',Rr,[(150,330,980,720,Rr)]),
      (S+'v721_fresh_L3.png','L3 fresh: grey-blue ground',G,[]),
      (S+'v721_stale_L3_on.png','L3 after L1: black ground, orange cast on lamp',Rr,[(200,330,1150,720,Rr)]),
      (S+'v721_fresh_L5.png','L5 fresh',G,[]),
      (S+'v721_stale_L5_on.png','L5 after L1: ground black-purple',Rr,[(300,300,950,720,Rr)])],'GFX2_stale_antilight_after_L1_L2_L3_L5',cols=2,w=800,caption='G2: the anti-light created in L1 is never removed (enterWorld only hides the old group). Left = fresh start, right = same level entered after L1.')
# ---- pop sequence
meta=json.load(open(GF+'alpop/meta.json'))
names=['pop_k0','pop_k1','pop_k2','pop_k3']
items=[(GF+'alpop/%s.png'%n,'frame %d: f %.4f, anti-light intensity %.2f'%(i,meta[i][0],meta[i][1]),Rr if meta[i][1]<0 else G,[]) for i,n in enumerate(names)]
grid(items,'GFX3_antilight_pop_3_frames',cols=2,w=800,caption='G3: the anti-light switches off over 3 frames (-1.25 -> -0.83 -> -0.42 -> 0): the whole scene brightens in a pop; it comes back the same way ~5 game s later (period 20 s).')
# ---- phone
grid([(GF+'alphone/crest_f30_on.png','Pixel 7 crest f 0.30 as shipped',Rr,[]),(GF+'alphone/crest_f30_off.png','anti-light off',G,[]),(GF+'alphone/crest_f48_on.png','Pixel 7 crest f 0.48 as shipped',Rr,[]),(GF+'alphone/crest_f48_off.png','anti-light off',G,[])],'GFX4_phone_antilight_ON_vs_OFF',cols=2,w=500,caption='G4: Pixel 7 (412x915, mobile quality). Darkening happens on phone too (no anti-light shadow there, but the negative light still subtracts).')
# ---- misc existing
ann(M+'pixel7-landscape_L1_start.png','HUD_landscape_PASS',[],'HUD PASS: Pixel 7 landscape L1 start, hudOverlaps [] on all 4 devices',G)
if os.path.exists(S+'title_idle.png'): ann(S+'title_idle.png','Stamp_v721_PASS',[(0,540,260,720,G)],'Stamp PASS: v7.2.1 . 3189c88',G,['Corner stamp bottom-left, title, HUD, levels menu'])
# ---- charts
W=json.load(open(V+'l1/window721.json'))
fig,ax=plt.subplots(2,1,figsize=(11,6),sharex=True)
for a,(lab,ttl) in zip(ax,(('walk','Walk'),('sprint','Sprint'))):
    xs=[r['f0'] for r in W if r['label']==lab]; ys=[r['minM'] for r in W if r['label']==lab]; ok=[r['state']!='dead' for r in W if r['label']==lab]
    a.bar(xs,ys,width=0.004,color=['g' if o else 'r' for o in ok]); a.axhline(31,color='k',ls=':'); a.text(0.3555,33,'min light 31',fontsize=8)
    a.axvline(0.393,color='teal',ls='--'); a.text(0.394,90,'skip stops 0.393 (Clear 0.41 -3 s)',color='teal',fontsize=8)
    a.set_ylabel(ttl+' min light'); a.set_ylim(0,105)
ax[1].set_xlabel('departure f from the lit patch (-2,184); green = survives bell + Crestwatch (23/23 live)')
ax[0].set_title('N6/N7 v7.2.1 LIVE: bell/ditch window by departure time (v7.2: walk 0.38-0.435, sprint 0.375-0.455)',fontsize=10)
plt.tight_layout(); plt.savefig(O+'N6_N7_bell_window_v721_LIVE.png',dpi=110); plt.close()
T=json.load(open(V+'l1/twosuns721.json'))['sections']
labs=[]; [labs.append(r['label']) for r in T if r['label'] not in labs]
fig,ax=plt.subplots(figsize=(11,3.4))
for i,l in enumerate(labs):
    for r in T:
        if r['label']==l: ax.scatter(r['f0'],i,c='r' if r['state']=='dead' else 'g',s=70)
ax.set_yticks(range(len(labs))); ax.set_yticklabels(labs); ax.axvline(0.52,color='g',ls=':'); ax.set_xlim(0.39,0.53)
ax.set_title('N9 v7.2.1 LIVE: no-wait sprint from Crestwatch, f 0.40-0.47: %d/%d die at the gate (v7.2 live: wins at 0.42-0.43 and 0.47)'%(sum(r['state']=='dead' for r in T),len(T)),fontsize=10)
ax.set_xlabel('departure f'); plt.tight_layout(); plt.savefig(O+'N9_TwoSuns_nowait_v721_LIVE.png',dpi=110); plt.close()
LF=json.load(open(V+'l1/leefine721.json'))['fine']
fig,ax=plt.subplots(figsize=(11,3))
for j,x in enumerate((0,3,-3)):
    for r in LF: ax.scatter(r[0],j,c='g' if r[1+j]=='live' else 'r',s=40,marker='s')
ax.set_yticks([0,1,2]); ax.set_yticklabels(['lane x 0','x +3','x -3']); ax.axvline(0.5035,color='teal',ls='--'); ax.text(0.5037,2.3,'skip stops 0.5035',fontsize=8,color='teal'); ax.axvline(0.52,color='g',ls=':'); ax.set_ylim(-0.6,2.8)
ax.set_title('Lee: walk leave f -> survive (green) / die (red). Immediate walk lives from 0.513 (x 0) / 0.514 worst lane; LD said ~0.5125',fontsize=10)
ax.set_xlabel('leave f'); plt.tight_layout(); plt.savefig(O+'N9_lee_leave_fine_v721.png',dpi=110); plt.close()
# anti-light pulse timeline
A=json.load(open(V+'l1/alflip721.json'))
fig,ax=plt.subplots(figsize=(11,3)); ax.step([a[0] for a in A],[a[1][1] for a in A],where='post',color='purple'); ax.set_ylim(-1.5,0.3)
ax.set_title('Anti-light intensity vs f (L1): ON ~15 game s, OFF ~5 s, 3-frame ramps: a global brightness pop every 20 game s',fontsize=10); ax.set_xlabel('f'); ax.set_ylabel('intensity')
plt.tight_layout(); plt.savefig(O+'GFX5_antilight_pulse_timeline.png',dpi=110); plt.close()
for f in os.listdir(O):
    if f.endswith('.png') and not os.path.exists(O+f[:-4]+'.jpg'): Image.open(O+f).convert('RGB').save(O+f[:-4]+'.jpg',quality=88)
print(sorted(os.listdir(O)))
