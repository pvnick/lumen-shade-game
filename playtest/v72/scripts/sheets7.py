from PIL import Image, ImageDraw, ImageFont
import sys, os
A='/workspace/lumen-playtest/v7rc/'; R=A+'review/'; os.makedirs(R, exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
def sheet(name, items, cols=4, cw=420):
    ims=[]
    for p,lab in items:
        if not os.path.exists(A+p): continue
        im=Image.open(A+p).convert('RGB'); s=cw/im.width; im=im.resize((cw,int(im.height*s))); ims.append((im,lab))
    rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]; H=sum(max(i.height for i,_ in r)+30 for r in rows)
    W=Image.new('RGB',(cw*cols,H),(20,20,20)); d=ImageDraw.Draw(W); y=0; n=1
    for r in rows:
        h=max(i.height for i,_ in r)
        for k,(im,lab) in enumerate(r):
            W.paste(im,(k*cw,y+30)); d.text((k*cw+5,y+5),f'#{n} {lab}',fill=(255,230,120),font=F); n+=1
        y+=h+30
    W.save(R+name,quality=82); print(name,W.size)
w=sys.argv[1:]
if 'mobile' in w:
  for dev,cols,cw in [('pixel7-portrait',6,300),('iphone14-portrait',6,300),('pixel7-landscape',4,460),('iphone14-landscape',4,460)]:
    it=[(f'mobile/{dev}_{k}.png',k) for k in ('title','tutorial_card','menu_from_tMenu','levels_menu','after_restart')]+[(f'mobile/{dev}_L{l}_{s}.png',f'L{l} {s}') for l in range(1,9) for s in ('start','mid')]+[(f'mobile/{dev}_L8_end.png','L8 end')]
    sheet(f'sheet_mobile_{dev}.jpg',it,cols,cw)
if 'desktop' in w:
  sheet('sheet_desktop_a.jpg',[(f'shots/replay_L{l}_high_{s}.png',f'L{l} {s}') for l in range(1,5) for s in ('start','mid','end')],3,560)
  sheet('sheet_desktop_b.jpg',[(f'shots/replay_L{l}_high_{s}.png',f'L{l} {s}') for l in range(5,9) for s in ('start','mid','end')],3,560)
if 'collision' in w:
  import glob
  fs=sorted(f for f in glob.glob(A+'collision/shots/L*_*_[0-9].png'))
  sheet('sheet_collision_a.jpg',[(f[len(A):],f.split('/')[-1][:-4]) for f in fs[:24]],4,420)
  sheet('sheet_collision_b.jpg',[(f[len(A):],f.split('/')[-1][:-4]) for f in fs[24:48]],4,420)
