from PIL import Image, ImageDraw, ImageFont
import os, json, numpy as np
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R0='/workspace/lumen-playtest/'; V=R0+'v723/'; GF=V+'gfx/'; O=V+'shots-annotated/'; S=V+'shots/'
os.makedirs(O,exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
G='#3ddc84'; Rr='#ff4d4d'; Y='#ffd54d'; P='#c070ff'
def save(im,out): im.save(O+out+'.png'); im.convert('RGB').save(O+out+'.jpg',quality=88)
def lstat(p):
  a=np.asarray(Image.open(p).convert('RGB')).astype(float); h=a.shape[0]; L=a@[0.2126,0.7152,0.0722]; lo=L[h//2:]
  return (lo<10).mean()*100, lo.mean()
def grid(items,out,cols=2,w=640,caption=None,aspect=None):
  ims=[]
  for p,lab,col in items:
    im=Image.open(p).convert('RGB'); k=w/im.width; ims.append((im.resize((w,int(im.height*k)),Image.LANCZOS),lab,col))
  h=max(i[0].height for i in ims); rows=(len(ims)+cols-1)//cols; import textwrap; capl=[l for t in caption.split('\n') for l in textwrap.wrap(t,int(w*cols/11.5))] if caption else []; top=28*len(capl)+12 if caption else 0
  c=Image.new('RGB',(w*cols,(h+36)*rows+top),'black'); d=ImageDraw.Draw(c)
  for i,t in enumerate(capl): d.text((10,8+28*i),t,fill='white',font=F)
  for i,(im,lab,col) in enumerate(ims):
    x=(i%cols)*w; y=top+(i//cols)*(h+36); c.paste(im,(x,y+36)); d.rectangle([x,y,x+w,y+36],fill=(0,0,0)); d.text((x+8,y+8),lab,fill=col,font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',15))
  save(c,out)
D=GF+'desktop/'; J=json.load(open(D+'gfx723.json'))
def lab(p,pre): b,m=lstat(p); return f'{pre}  ground near-black {b:.1f}%  mean {m:.0f}'
# 1 G1 desktop after L1 -> Next vs fresh
items=[]
for i,L,nm in [(0,2,'L2 Elder Canopy'),(1,3,'L3 Gloamcap'),(3,5,'L5 Temple')]:
  items+= [(D+f'chain{i}_frame1.png',lab(D+f'chain{i}_frame1.png',f'{nm}: 1st frame after L1 win -> Next'),G),(D+f'fresh_L{L}_frame1.png',lab(D+f'fresh_L{L}_frame1.png',f'{nm}: fresh deep link, 1st frame'),G)]
grid(items,'G1_after_L1_Next_vs_fresh_L2_L3_L5_PASS',caption='G1 v7.2.3 PASS (desktop High). L1 won at f 0.548 (inverse-sun shade 0.84, the old stale-light case), then the in-game Next button L1->L2->L3->L4->L5.\nScene after each Next: no negative light; old bad-sun light still in graph but hidden, intensity 0, no shadow. Floor textures missing image: 0 on frame 1.\nv7.2.1/v7.2.2: same path left a -1.25 light (b3f9aa) parented to v7-first-light and darkened the ground.')
# 2 G1 phones: L2 and L5 chain vs fresh
items=[]
for dev in ['pixel7-portrait','pixel7-landscape','iphone14-portrait','iphone14-landscape']:
  d=GF+dev+'/'; items+=[(d+'chain0_frame1.png',lab(d+'chain0_frame1.png',f'{dev} L2 after L1+Next'),G),(d+'fresh_L2_frame1.png',lab(d+'fresh_L2_frame1.png',f'{dev} L2 fresh'),G)]
grid(items,'G1_phones_L2_after_L1_Next_vs_fresh_PASS',cols=4,w=360,caption='G1 phones (Mobile quality, isMobile+hasTouch): L2 first frame after L1 win -> Next vs fresh deep link. No negative light, 0 textures without image, ground matches.\nL3/L4/L5 via Next and L3/L5 via enter() after an L1 ON-window exit: same result on all 4 viewports (gfx/<device>/gfx723.json).')
# 3 G2 ON vs OFF (v723)
O2=GF+'onoff/'
items=[]
for nm,t in [('crest_f30','Crestwatch f 0.30'),('crest_f66','Crestwatch f 0.66'),('lee_f55','Lee f 0.55'),('meadow_f31','Lit meadow f 0.31')]:
  items+=[(O2+nm+'_on.png',lab(O2+nm+'_on.png',t+' as shipped (violet grade 1.0)'),P),(O2+nm+'_off.png',lab(O2+nm+'_off.png',t+' grade forced ~0'),G)]
grid(items,'G2_violet_grade_ON_vs_OFF_PASS',caption='G2 v7.2.3 PASS (desktop High). Inverse-sun windows: ON = as shipped (antiSun.shade 1), OFF = shade forced to ~0 for the same frame.\nGround near-black stays at the OFF level; violet tint lands on shaded/dark-mid pixels (walls, wall shadow, rocks); lit meadow and sky not washed.')
# 4 before/after v721 vs v723 same view
B=R0+'v721/gfx/alsweep/'
items=[]
for f in ['48','66','30']:
  items+=[(B+f'crest_f{f}_on.png',lab(B+f'crest_f{f}_on.png',f'BEFORE v7.2.1 f 0.{f}: -1.25 anti-light'),Rr),(D+f'crest_f{f}.png',lab(D+f'crest_f{f}.png',f'AFTER v7.2.3 f 0.{f}: violet grade'),G)]
grid(items,'G2_before_after_crestwatch_v721_vs_v723',caption='G2 before/after at Crestwatch (desktop High, Foto at z 210 looking north). Lower-half near-black: v7.2.1 22.0% / 23.6% / 7.9% at f 0.48 / 0.66 / 0.30;\nv7.2.3 1.1% / 0.1% / 1.1% (v7.2.1 with the light forced off: 1.0% / 0.2% / 1.0%). v7.2.2 was identical to v7.2.1 here.')
# 5 pulse timeline
P_=J['pulse']; fig,ax=plt.subplots(2,1,figsize=(12,6),sharex=False)
for k,(lab_) in enumerate(['offEdge','onEdge']):
  pts=[x for x in P_ if x['lab']==lab_]
  ax[k].plot([x['f'] for x in pts],[x['shade'] for x in pts],'m-',label='antiSun.shade (grade amount)'); ax[k].plot([x['f'] for x in pts],[x['tgt'] for x in pts],'k--',lw=0.8,label='target')
  sh=[x for x in pts if x.get('shot')]; m=[lstat(D+f"pulse_{lab_}_{x['k']:03d}.png")[1]/255 for x in sh]
  ax[k].plot([x['f'] for x in sh],m,'go-',ms=3,label='ground mean luma /255'); ax[k].set_ylim(-0.05,1.05); ax[k].legend(loc='center right',fontsize=8)
  ax[k].set_title(f'{lab_}: frame-by-frame (desktop High) - eased over ~1.5 game s, max ground step 3.2/255 per 3 frames (v7.2.1: 3-frame pop at -1.25)',fontsize=9)
ax[1].set_xlabel('game f'); plt.tight_layout(); plt.savefig(O+'G2_pulse_timeline_eased_PASS.png',dpi=90); Image.open(O+'G2_pulse_timeline_eased_PASS.png').convert('RGB').save(O+'G2_pulse_timeline_eased_PASS.jpg',quality=88)
# 6 phones crest
items=[]
for dev in ['pixel7-portrait','pixel7-landscape','iphone14-portrait','iphone14-landscape']:
  d=GF+dev+'/'; items+=[(d+'crest_f30.png',lab(d+'crest_f30.png',f'{dev} f0.30 ON'),P),(d+'crest_f37.png',lab(d+'crest_f37.png',f'{dev} f0.37 OFF'),G)]
grid(items,'G2_phones_crestwatch_ON_vs_OFF_PASS',cols=4,w=360,caption='G2 phones, Crestwatch, as shipped: inverse-sun window ON (f 0.30) vs OFF (f 0.37). Near-black ground <=0.4% on all 4 viewports (v7.2.1 phones: GFX4).')
# 7 N8 / N11
grid([(S+'v723_hedge_top_f44.png','N8 hedge overhead f 0.44: still green topiary on black panel',Y),(S+'v723_hedge_oblique_f44_west.png','N8 oblique',Y),
      (S+'v723_gatetop_f530.png','N11 f 0.538 after Go: rim line + dark pool remain',Y),(S+'v723_gatetop_f700.png','N11 f 0.708',Y)],'N8_N11_unchanged_v723',cols=2,w=640,caption='N8 / N11 unchanged in v7.2.3 (no art or level-data changes in 524acfc..f74d12c).')
print('ok')
