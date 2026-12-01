# Numbered contact sheets for the v6.3 multimodal review (only images; the reviewer runs read-only in that folder).
from PIL import Image, ImageDraw, ImageFont
import sys, os
A='/workspace/lumen-playtest/v6.3/'; R=A+'review/'; os.makedirs(R, exist_ok=True)
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
def sheet(name, items, cols=3, cw=560):
    ims=[]
    for p,lab in items:
        im=Image.open(A+p).convert('RGB'); s=cw/im.width; im=im.resize((cw,int(im.height*s))); ims.append((im,lab))
    rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]; H=sum(max(i.height for i,_ in r)+32 for r in rows)
    W=Image.new('RGB',(cw*cols,H),(20,20,20)); d=ImageDraw.Draw(W); y=0; n=1
    for r in rows:
        h=max(i.height for i,_ in r)
        for k,(im,lab) in enumerate(r):
            W.paste(im,(k*cw,y+32)); d.text((k*cw+6,y+5),f'#{n} {lab}',fill=(255,230,120),font=F); n+=1
        y+=h+32
    W.save(R+name,quality=85); print(name,W.size)
w=sys.argv[1:]
if 'mobile' in w: sheet('sheet_mobile.jpg',[
 ('mobile/iphone-portrait_title.png','iPhone portrait title'),('mobile/iphone-landscape_title.png','iPhone landscape title'),('mobile/iphone-portrait_tutorial_card.png','portrait tutorial card'),
 ('mobile/iphone-landscape_tutorial_card.png','landscape tutorial card'),('mobile/iphone-portrait_menu_scrolled.png','portrait: Menu button -> Levels list (scrolled)'),('mobile/iphone-landscape_menu_from_tMenu.png','landscape: Levels list from Menu button'),
 ('mobile/iphone-portrait_L3_end.png','portrait: Prism solved panel'),('mobile/pixel-landscape_L4_start.png','Pixel landscape: Temple card'),('mobile/pixel-portrait_L5_start.png','Pixel portrait: Isles card'),
 ('mobile/iphone-portrait_after_restart.png','portrait: after tapping Restart'),('mobile/iphone-landscape_vale_dead.png','landscape: Vale death screen'),('mobile/pixel-landscape_L0_end.png','Pixel landscape: Vale finished')],cols=3,cw=440)
if 'collision' in w: sheet('sheet_collision.jpg',[(f'collision/compare/{i}.png',i.replace('_',' ')+' (left before, right v6.3)') for i in ['L1_terrain_sink_wide','L5_goal_isle_edge_t3','L2_rockC_walkthrough','L4_sundial_sand_sink','L0_box1x1_clip','L2_floor_sink_wide','L2_bridge_rope_start','L2_mushroom_shelf']]+[('flicker/compare/zf_high_back.png','Isles ground flicker heat, before vs v6.3'),('flicker/compare/zf_low_side.png','Isles ground flicker heat Low, before vs v6.3')],cols=2,cw=900)
if 'art' in w: sheet('sheet_art_states.jpg',[(f'art/states_L{l}_{k}.png',f'L{l} {k}') for l in (0,2,3,4) for k in ('sun','dapple','shade')]+[('art/states_L5_sun.png','L5 sun'),('art/states_L2_start.png','L2 Canopy start (High)'),('art/states_L1_sun.png','L1 tutorial sun')],cols=3,cw=480)
