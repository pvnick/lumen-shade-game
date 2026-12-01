# Draw circles/arrows/labels on problem areas. Coordinates are fractions of the image size.
from PIL import Image, ImageDraw, ImageFont
import os
S='/workspace/lumen-playtest/shots/'; O='/workspace/lumen-playtest/shots-annotated/'
try: FONT=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except Exception: FONT=ImageFont.load_default()
RED=(255,60,60); YEL=(255,220,0)
def ann(src, out, items, title):
    im=Image.open(S+src).convert('RGB'); W,H=im.size; d=ImageDraw.Draw(im)
    f=FONT if W>=900 else ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 14) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') else FONT
    for it in items:
        k=it[0]
        if k=='o':
            _,x0,y0,x1,y1,lab,lx,ly=it; d.ellipse([x0*W,y0*H,x1*W,y1*H],outline=RED,width=4)
            tx,ty=lx*W,ly*H; d.line([tx,ty,(x0+x1)/2*W,(y0+y1)/2*H if ty<(y0)*H or ty>y1*H else ty],fill=RED,width=3)
            bb=d.textbbox((tx,ty),lab,font=f); d.rectangle([bb[0]-4,bb[1]-3,bb[2]+4,bb[3]+3],fill=(0,0,0)); d.text((tx,ty),lab,fill=YEL,font=f)
        if k=='r':
            _,x0,y0,x1,y1,lab,lx,ly=it; d.rectangle([x0*W,y0*H,x1*W,y1*H],outline=RED,width=4)
            bb=d.textbbox((lx*W,ly*H),lab,font=f); d.rectangle([bb[0]-4,bb[1]-3,bb[2]+4,bb[3]+3],fill=(0,0,0)); d.text((lx*W,ly*H),lab,fill=YEL,font=f)
    bb=d.textbbox((10,H-34),title,font=f); d.rectangle([0,bb[1]-6,W,H],fill=(120,0,0)); d.text((10,H-34),title,fill=(255,255,255),font=f)
    im.save(O+out, quality=88)
A=[
 ('idle_start_5s_L5.png','A1_isles_dies_during_intro.jpg',[('o',0.01,0.02,0.22,0.13,'DEEP SHADE + meter ~20% at 5 s',0.24,0.02),('r',0.22,0.17,0.80,0.49,'intro card still up: player is reading',0.25,0.50)],'B2: Drifting Isles - Foto dies at 6.5 s while the 9 s intro card is on screen'),
 ('L4_near_death.png','A2_temple_entrance_drain.jpg',[('o',0.01,0.03,0.29,0.17,'10% after reading the card',0.30,0.05),('o',0.35,0.15,0.62,0.62,'smoke column hides Foto + the light ahead',0.05,0.62),('o',0.33,0.86,0.99,0.97,'hint collides with footer',0.55,0.78),('o',0.0,0.25,1.0,0.48,'sun stripes 2 m away, never pointed out',0.40,0.24)],'B2/F1: Temple - starts in deep shade; card + smoke hide the escape'),
 ('menu_while_dead.png','A3_menu_while_dead.jpg',[('o',0.0,0.02,0.22,0.15,'meter draining behind menu',0.0,0.17),('o',0.28,0.92,0.72,0.99,'respawned, game running',0.30,0.86)],'B1: L during the death beat - game resumes behind the Levels menu'),
 ('L2_sun.png','A4_canopy_white_floor.jpg',[('o',0.0,0.50,0.46,0.98,'"gloom" forest floor renders white',0.02,0.45),('o',0.78,0.55,1.0,0.95,'white void',0.80,0.50)],'B10: Elder Canopy - forest floor reads as a white void (should be dark gloom)'),
 ('ui_levels.png','A5_levels_menu_clipped.jpg',[('r',0.13,0.0,0.87,0.09,'title cut off at top',0.55,0.10),('r',0.15,0.93,0.32,1.0,'Close cut off',0.34,0.90)],'B11: Levels menu overflows a 960x540 viewport'),
 ('replay_L3_end.png','A6_prism_win_in_shade.jpg',[('o',0.01,0.02,0.21,0.13,'DEEP SHADE at the win',0.23,0.03),('o',0.35,0.92,0.66,0.99,'"shade is drinking Foto\'s light"',0.36,0.86)],'B8: Prism Hollow - the goal chamber reads as deep shade under the win panel'),
 ('resize_tiny.png','A7_tiny_viewport_overlap.jpg',[('o',0.0,0.0,1.0,0.75,'HUD, card, hint, footer overlap',0.02,0.78)],'B7: 320x240 - everything overlaps'),
 ('L4_sun.png','A8_temple_placeholder_block.jpg',[('o',0.25,0.40,0.37,0.58,'untextured block reads as placeholder',0.02,0.62)],'Art: Temple - plain brown 0.9 m blocks look unfinished'),
 ('sheet_L5_route.jpg','A9_isles_waiting_and_bridges.jpg',[('r',0.0,0.33,1.0,0.67,'#5-#8: standing still in the sun ~25 s (7 waits, 1x speed)',0.01,0.34),('o',0.55,0.70,0.74,1.0,'light-bridge looks like plain wood',0.45,0.68),('o',0.0,0.0,0.5,0.12,'cloud reads as a dark rock',0.30,0.12)],'F2: Drifting Isles - 37 s waiting vs 18 s walking; bridges/clouds unreadable'),
 ('sheet_L4_route.jpg','A10_temple_waiting_at_gates.jpg',[('r',0.0,0.67,0.75,1.0,'#9-#11: parked at a shut gate, ~45 s of waits',0.01,0.62)],'F2: Temple - 63% of the optimal run is waiting'),
 ('sheet_L3_route.jpg','A11_prism_waiting_and_guessing.jpg',[('r',0.25,0.33,0.75,0.67,'#6-#7: idle in dapple watching a countdown, no lamp here',0.26,0.30),('r',0.25,0.67,0.75,1.0,'#10-#11: sprint through deep shade to the goal',0.26,0.64)],'F3: Prism Hollow - 1 of 16 crystal combos works; final leg is a shade sprint'),
]
for a in A:
    if os.path.exists(S+a[0]): ann(*a); print('ok',a[1])
    else: print('missing',a[0])
