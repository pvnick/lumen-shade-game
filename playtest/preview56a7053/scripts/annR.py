from PIL import Image, ImageDraw, ImageFont
import json
B='/workspace/lumen-playtest/preview8c/'; O=B+'shots-annotated/'
import os; os.makedirs(O,exist_ok=True)
try: F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',17); F2=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',14); FS=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13)
except Exception: F=F2=FS=ImageFont.load_default()
RED=(255,60,60); GRN=(60,220,90); YEL=(255,220,0)
def lab(d,xy,t,col=RED,f=F):
    x,y=xy; w=d.textlength(t,font=f); d.rectangle((x-3,y-2,x+w+3,y+f.size+3),fill=(0,0,0)); d.text((x,y),t,fill=col,font=f)
def box(d,b,col=RED,w=4): d.rectangle(b,outline=col,width=w)
def banner(im,t,col=YEL):
    d=ImageDraw.Draw(im); d.rectangle((0,0,im.width,26),fill=(0,0,0)); d.text((8,4),t,fill=col,font=F2); return im
# Q1: phone oak LOD
a=Image.open(B+'lod/pixel7-portrait_default_meadowOak.png').convert('RGB').crop((0,60,412,760))
b=Image.open(B+'lod/pixel7-portrait_high_meadowOak.png').convert('RGB').crop((0,60,412,760))
c=Image.open(B+'cam/pixel7-portrait/meadowOak_behind2.2.png').convert('RGB').crop((0,60,412,760))
S=Image.new('RGB',(412*3+20,700+60),(20,20,20))
for i,(im,t,col) in enumerate([(a,'Pixel 7, Mobile quality (default)',RED),(b,'same view, High quality',GRN),(c,'Mobile, camera 4 m behind trunk',RED)]):
    S.paste(im,(i*(412+10),60)); d=ImageDraw.Draw(S); d.text((i*(412+10)+6,6),t,fill=col,font=F2)
d=ImageDraw.Draw(S)
box(d,(60,64,260,230),RED); lab(d,(66,236),'trunk = shattered shards',RED,FS)
box(d,(422+60,64,422+260,230),GRN); lab(d,(422+66,236),'High: clean bark trunk',GRN,FS)
box(d,(844+90,70,844+300,700),RED); lab(d,(844+96,300),'LOD1 oak trunk torn open',RED,FS)
d.text((6,30),'Q1  [Art] hero oak (Tree_Oak_A_LOD1, scale 1.45) breaks on Mobile/Low quality',fill=YEL,font=F2)
S.save(O+'Q1_mobile_oak_trunk_shards_BUG.jpg',quality=88)
# Q2: camera through trunk, desktop
im=Image.open(B+'cam/desktop/introOak_behind2.2.png').convert('RGB'); d=ImageDraw.Draw(im)
box(d,(556,0,737,640),RED); lab(d,(745,30),'trunk fills 1/7 of the screen',RED)
box(d,(520,330,780,620),YEL); lab(d,(520,300),'Foto hidden behind the trunk (only a tail tip)',YEL)
lab(d,(20,600),'Intro oak, desktop, default camera (pitch .36, dist 7). Camera is 4.3 m behind the trunk, the follow ray ignores trunk colliders (noCam).',YEL,FS)
banner(im,'Q2  [Coder] follow camera passes through the hero-oak trunk: Foto vanishes while the hand closes')
im.save(O+'Q2_camera_through_trunk_hides_Foto.jpg',quality=88)
# Q3: canopy
im=Image.open(B+'cam/desktop/meadowOak_wide3_p0.8.png').convert('RGB'); d=ImageDraw.Draw(im)
box(d,(480,0,1280,445),RED); lab(d,(500,460),'canopy seen from above: flat grey-white slab, mean RGB (188,190,187)',RED)
box(d,(100,200,300,330),GRN); lab(d,(100,336),'grass mean (154,160,109)',GRN)
lab(d,(20,690),'Meadow oak, desktop, camera pitch 0.8 / dist 13 (player-reachable). Foto is under the canopy edge.',YEL,FS)
banner(im,'Q3  [Art] hero-oak canopy reads pale grey-white when the camera is raised or pulled out')
im.save(O+'Q3_canopy_pale_from_above.jpg',quality=88)
# Q4: escape matrix image
R=json.load(open(B+'escape/pixel7-portrait/spineOak_escape.json')); R2=json.load(open(B+'escape/pixel7-portrait/stileOak_escape.json'))
ds=[0.6,1.2,1.8,2.2,2.6]; modes=[('back','stick straight back (away from trunk)'),('side','stick sideways (strafe)'),('north','stick toward route heading, full'),('north50','route heading, HALF deflection'),('sprintN','route heading + Sprint held'),('sprintB','back + Sprint held')]
W=1180;H=120+len(modes)*44*2+80
img=Image.new('RGB',(W,H),(18,18,24)); d=ImageDraw.Draw(img)
d.text((12,8),'Q4  Real-touch escape during a stir (Pixel 7 portrait, CDP touch, camera faces the trunk, Foto 4.3 m out)',fill=YEL,font=F)
d.text((12,34),'Cell = light lost to the fingers (%), "C" = hand contact. Column = seconds after the stir started that the thumb moved. Stir 2.4 s, close 0.7 s.',fill=(220,220,220),font=F2)
def table(y0,R,title):
    d.text((12,y0),title,fill=GRN,font=F)
    x0=330; 
    for j,dd in enumerate(ds): d.text((x0+j*140+40,y0+26),f'{dd}s',fill=YEL,font=F2)
    for i,(m,nm) in enumerate(modes):
        y=y0+50+i*38; d.text((12,y+8),nm,fill=(230,230,230),font=F2)
        ts={t['d']:t for t in R['trials'] if t['mode']==m}
        for j,dd in enumerate(ds):
            t=ts.get(dd); x=x0+j*140
            if not t or 'err' in t: col=(60,60,60); txt='n/a'
            else:
                if not t['caught']: col=(30,110,50); txt='clear 0'
                elif t['fingerLoss']<5: col=(150,130,20); txt=f"C  {t['fingerLoss']:.0f}%"
                else: col=(170,60,30); txt=f"C  {t['fingerLoss']:.0f}%"
            d.rectangle((x,y,x+130,y+32),fill=col); d.text((x+14,y+8),txt,fill=(255,255,255),font=F2)
table(70,R,f"Spine oak, lit spot {R['spot']}")
table(70+50+len(modes)*38+30,R2,f"Stile oak, lit spot {R2['spot']}")
img.save(O+'Q4_touch_escape_matrix.jpg',quality=90)
print('ok')
