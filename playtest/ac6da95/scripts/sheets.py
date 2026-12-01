# Numbered contact sheets for the multimodal review (only images; the reviewer runs read-only in this folder).
from PIL import Image, ImageDraw, ImageFont
import sys, os
A='/workspace/lumen-playtest/ac6da95/'; R=A+'review/'
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
def sheet(name, items, cols=3, cw=560):
    ims=[]
    for p,lab in items:
        im=Image.open(A+p).convert('RGB'); s=cw/im.width; im=im.resize((cw,int(im.height*s))); ims.append((im,lab))
    rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]; H=sum(max(i.height for i,_ in r)+34 for r in rows)
    W=Image.new('RGB',(cw*cols,H),(20,20,20)); d=ImageDraw.Draw(W); y=0; n=1
    for r in rows:
        h=max(i.height for i,_ in r)
        for k,(im,lab) in enumerate(r):
            W.paste(im,(k*cw,y+34)); d.text((k*cw+6,y+5),f'#{n} {lab}',fill=(255,230,120),font=F); n+=1
        y+=h+34
    W.save(R+name,quality=85); print(name,W.size)
which=sys.argv[1:]
if 'mobile' in which: sheet('sheet_mobile.jpg',[
 ('mobile/iphone-portrait_title.png','iPhone portrait 390x844 title'),('mobile/iphone-landscape_title.png','iPhone landscape 844x390 title (Play below fold)'),('mobile/iphone-landscape_title_after_swipe.png','landscape title after 3 touch swipes'),
 ('mobile/iphone-portrait_tutorial_card.png','portrait: tutorial card + touch controls'),('mobile/iphone-landscape_tutorial_card.png','landscape: tutorial card over controls'),('mobile/pixel-portrait_L3_start.png','Pixel portrait: Prism Hollow start'),
 ('mobile/iphone-landscape_levels_menu.png','landscape Levels menu (Close off-screen)'),('mobile/iphone-landscape_L2_end.png','landscape level-solved panel'),('mobile/iphone-portrait_vale_dead.png','portrait: Vale death / Rekindle'),
 ('mobile/pixel-landscape_L5_end.png','Pixel landscape: Isles solved'),('mobile/iphone-portrait_L0_end.png','portrait: Vale finished by touch'),('mobile/pixel-portrait_L4_start.png','Pixel portrait: Temple start')],cols=3,cw=480)
if 'collision' in which: sheet('sheet_collision.jpg',[
 ('flicker/zf/high_back/mask_shown.png','Isles start island, High, normal render'),('flicker/zf/high_back/zf_heat.png','blue = island-top box pixels; magenta = flicker'),('collision/shots/L5_goal_isle_edge_t12.png','Isles goal island: Foto falls through visible grass edge'),
 ('collision/shots/L1_terrain_sink_wide.png','Tutorial start: green terrain slab through corridor edge, Foto buried'),('collision/shots/L2_floor_sink_wide.png','Canopy floor: terrain bulge over Foto'),('collision/shots/L0_lowrock_dodeca.png','Vale: Foto walked into a rock'),
 ('collision/shots/L0_box1x1_clip.png','Vale: Foto inside a plank/crate'),('collision/shots/L4_sundial_sand_wide.png','Temple: sundial sand 0.3 m above physics'),('collision/shots/L2_rockC_walkthrough_wide.png','Canopy: walked into Rock_C')],cols=3,cw=560)
if 'art' in which: sheet('sheet_art_states.jpg',[(f'art/states_L{l}_{k}.png',f'L{l} {k}') for l in (0,2,3,4) for k in ('sun','dapple','shade')]+[('art/states_L5_sun.png','L5 sun'),('art/cottage_0_front.png','Vale cottage 0 (Large)'),('art/cottage_3_side.png','Vale cottage 3 (Medium)')],cols=3,cw=480)
if 'cottage' in which: sheet('sheet_cottages.jpg',[(f'art/cottage_{i}_{s}.png',f'cottage {i} {s}') for i in (1,2,5,6,7,9,10,11,12) for s in ('front',)],cols=3,cw=480)
