from PIL import Image, ImageDraw, ImageFont
import os, json
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
R0='/workspace/lumen-playtest/'; S=R0+'v713/shots/'; M=R0+'v713/mobile/'; O=R0+'v713/shots-annotated/'
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
G='#3ddc84'; Rr='#ff4d4d'; Y='#ffd54d'
def ann(src,out,boxes,title,col,lines=()):
    im=Image.open(src).convert('RGB'); sc=1280/im.width
    if sc!=1: im=im.resize((1280,int(im.height*sc)),Image.LANCZOS)
    d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1,c) in boxes:   # source-pixel coords
        d.rectangle([x0*sc,y0*sc,x1*sc,y1*sc],outline=c,width=4)
    txt=[title]+list(lines); w=max(d.textlength(t,font=F) for t in txt)+24; h=30*len(txt)+12
    d.rectangle([0,im.height-h,w,im.height],fill=(0,0,0))
    for i,t in enumerate(txt): d.text((12,im.height-h+8+30*i),t,fill=col if i==0 else 'white',font=F)
    im.save(O+out+'.png'); im.save(O+out+'.jpg',quality=88)
# before/after black rectangle
a=Image.open(R0+'v712/shots/v712_ditch_bellB_f30.png').convert('RGB'); b=Image.open(S+'v713_ditch_bellB_f30.png').convert('RGB')
a=a.resize((960,540)); b=b.resize((960,540)); c=Image.new('RGB',(1920,590),'black'); c.paste(a,(0,50)); c.paste(b,(960,50)); d=ImageDraw.Draw(c)
d.rectangle([358*0.75*1.25,200*0.75*1.25+50,488*0.75*1.25,242*0.75*1.25+50],outline=Rr,width=4)
d.text((10,10),'v7.1.2: black rectangle by the bell (red box)',fill=Rr,font=F); d.text((970,10),'v7.1.3: same view, same time of day - rectangle gone',fill=G,font=F)
c.save(O+'N1_black_rectangle_gone_PASS.png'); c.save(O+'N1_black_rectangle_gone_PASS.jpg',quality=88)
ann(S+'v713_ditch_hedge_front_f44.png','N2_new_hedge_reads_as_black_pit_ART',[(355*1.25,222*1.25,670*1.25,285*1.25,Y)],'N2 PASS (extent) / ART note: new hedge is a flat black slab, not a purple veil',Y,['Visual == lethal 6x5 m box (x -11..-5, z 178..183). Pale rim, black fill: reads as a hole'])
ann(S+'v713_ditch_bellA_f30.png','B10_ditch_bell_clear_PASS',[],'B10/N1 PASS: ditch, bell and south bank with no stray lethal strip',G,['Walking stops at z 188.54 for all x; old bypasses still blocked']) if os.path.exists(S+'v713_ditch_bellA_f30.png') else None
ann(M+'pixel7-landscape_L1_start.png','N4_landscape_evLine_vs_toast_PASS',[(333,58,568,86,G),(577,108,852,131,G)],'N4 PASS: "Next: window" line clear of the level toast (Pixel 7 landscape)',G,['hudOverlaps [] on all 4 devices (v7.1.2: evLine~lvlToast)'])
ann(M+'iphone14-landscape_L1_start.png','N4_iphone14_landscape_PASS',[],'N4 PASS: iPhone 14 landscape L1 start, no overlap',G)
ann(S+'start_desktop.png','B1_spawn_camera_7m_PASS',[],'B1 PASS: camera 7.41 m at spawn (stamp v7.1.3 · 985947c bottom left)',G)
ann(S+'prompt71_desk_jump.png','B3_desktop_prompt_vs_goal_PASS',[],'B3 PASS: prompt (y 62-137) clears the goal pill',G)
ann(S+'prompt71_p7l_jump.png','B4_landscape_prompt_vs_meter_PASS',[(200,10,575,85,G)],'B4 PASS: Pixel 7 landscape prompt clear of Restart/Gfx/Menu',G)
# charts
W=json.load(open(R0+'v713/l1/window713.json'))
fig,ax=plt.subplots(figsize=(11,3.6))
for lab,col,y in (('walk','tab:blue',1),('sprint','tab:orange',0)):
    xs=[r['f0'] for r in W if r['label']==lab]; ok=[r['state']!='dead' for r in W if r['label']==lab]
    ax.scatter(xs,[y]*len(xs),c=['g' if o else 'r' for o in ok],s=60,marker='o' if lab=='walk' else 's')
ax.axvline(0.473,color='purple',ls='--'); ax.text(0.4735,1.35,'Hold-Rest skip target (Lee, f 0.473)\nfrom safe patch',color='purple',fontsize=8)
ax.axvline(0.393,color='teal',ls=':'); ax.text(0.394,-0.55,'suggested "front clear" mark ~0.393',color='teal',fontsize=8)
ax.set_yticks([0,1]); ax.set_yticklabels(['sprint','walk']); ax.set_ylim(-0.8,1.8); ax.set_xlabel('departure from patch (-2,184), day fraction f'); ax.set_title('N3 trap: survival leaving the safe patch for bell + Crestwatch (green = alive, red = died)')
plt.tight_layout(); plt.savefig(O+'N3_skip_target_outside_bell_window_FAIL.png',dpi=110); plt.close()
T=json.load(open(R0+'v713/l1/twosuns713.json'))['sections']+json.load(open(R0+'v713/l1/twosuns713_b.json'))['sections']
fig,ax=plt.subplots(figsize=(11,4.2))
for nm,col,off in (('plan','tab:green',0.0),('direct','tab:red',-0.12),('lee_hug','tab:blue',0.12),('westlane','gray',-0.24)):
    for r in sorted([r for r in T if r['label']==nm],key=lambda r:r['f0']):
        won=r['state']=='levelwon'; ax.scatter(r['f0'],off,color=col,s=40+(r['minM'] if won else 0)*3,marker='o' if won else 'x',linewidths=2)
ax.set_ylim(-0.32,0.42); ax.set_yticks([0,-0.12,0.12,-0.24]); ax.set_yticklabels(['solver nodes','straight (0,z)','lee hug','west lane']);
for x,t in ((0.43,'LD claim: f 0.43'),(0.52,'Go mark 0.52')): ax.axvline(x,color='k',ls=':'); ax.text(x+0.002,0.36,t,fontsize=8)
ax.axvline(0.47,color='k',ls=':'); ax.text(0.472,0.30,'East Ridge 0.47',fontsize=8)
ax.set_title('Two Suns: no-wait sprint from Crestwatch (0,210). Filled = won (size ~ min meter), x = died'); ax.set_xlabel('f at departure'); plt.tight_layout(); plt.savefig(O+'TwoSuns_nowait_sprint_windows.png',dpi=110)
for f in os.listdir(O):
    if f.endswith('.png'): Image.open(O+f).convert('RGB').save(O+f[:-4]+'.jpg',quality=88)
print(sorted(os.listdir(O)))
