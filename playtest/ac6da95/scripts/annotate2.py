# Annotated shots for REPORT_ac6da95-art-audio.md (coordinates are fractions of the image size).
from PIL import Image, ImageDraw, ImageFont
import os
A='/workspace/lumen-playtest/ac6da95/'; O=A+'shots-annotated/'
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
RED=(255,60,60); YEL=(255,220,0)
def ann(src, out, items, title, extend=0):
    im=Image.open(A+src).convert('RGB'); W,H=im.size
    if extend: c=Image.new('RGB',(W,H+extend),(60,0,0)); c.paste(im,(0,0)); im=c
    d=ImageDraw.Draw(im); f=ImageFont.truetype(FB, 20 if W>=800 else 14); H0=H
    for it in items:
        k,x0,y0,x1,y1,lab,lx,ly=it; box=[x0*W,y0*H0,x1*W,y1*H0]
        (d.ellipse if k=='o' else d.rectangle)(box,outline=RED,width=4)
        bb=d.textbbox((lx*W,ly*H0),lab,font=f); d.rectangle([bb[0]-4,bb[1]-3,bb[2]+4,bb[3]+3],fill=(0,0,0)); d.text((lx*W,ly*H0),lab,fill=YEL,font=f)
    H=im.height; bb=d.textbbox((10,H-30),title,font=f); d.rectangle([0,bb[1]-6,W,H],fill=(120,0,0)); d.text((10,H-30),title,fill=(255,255,255),font=f)
    im.save(O+out, quality=88); print('ok', out)
ann('mobile/iphone-landscape_title.png','M1_landscape_title_no_play.jpg',[('r',0.12,0.88,0.88,0.995,'Play/Levels are at y 411-454 of a 390 px screen',0.14,0.80)],'M1: landscape phone - Play button below the fold, panel does not scroll',extend=60)
ann('mobile/iphone-landscape_levels_menu.png','M2_landscape_levels_menu.jpg',[('r',0.08,0.0,0.92,0.06,'title + intro cut off (top -117)',0.10,0.07),('r',0.12,0.93,0.88,0.995,'last levels + Close below the fold, no scroll',0.14,0.86)],'M2: landscape Levels menu - Close unreachable by touch',extend=60)
ann('mobile/iphone-portrait_tutorial_card.png','M3_portrait_hud_keyboard_copy.jpg',[('o',0.55,0.04,0.80,0.12,'sun dot over status + meter',0.40,0.135),('r',0.53,0.915,0.99,0.95,'Jump covers quality label',0.30,0.87),('r',0.13,0.95,0.97,0.985,'R / L / Q keyboard-only actions',0.13,0.90)],'M3: portrait HUD overlaps + keyboard-only copy',extend=40)
ann('mobile/iphone-landscape_tutorial_card.png','M4_landscape_card_over_controls.jpg',[('r',0.07,0.53,0.95,0.70,'9 s intro card under F/E/joystick, no tap-to-dismiss',0.10,0.47)],'M4: level card overlaps touch controls',extend=40)
ann('flicker/zf/high_back/zf_heat.png','C1_isles_zfight_heat.jpg',[('o',0.15,0.45,0.75,0.98,'magenta = flicker inside the box-top overlap (blue)',0.02,0.38)],'C1: Drifting Isles - island-top BoxGeometry vs Island_A/B art top 0.4-0.5 mm apart = z-fighting')
ann('collision/shots/L5_goal_isle_edge_t12.png','C2_isles_falls_through_visible_grass.jpg',[('o',0.35,0.25,0.95,0.95,'Foto 2.4 m below the rim, still under visible grass',0.02,0.10)],'C2: Drifting Isles goal island - art extends 2.5 m past the collider; Foto falls through')
ann('collision/shots/L1_terrain_sink_wide.png','C3_tutorial_terrain_slab.jpg',[('o',0.50,0.30,1.0,0.95,'terrain plane rises 0.4-0.9 m through the corridor; Foto is inside it',0.02,0.10)],'C3: First Light - terrain mesh pokes through the corridor floor 3 m from the start')
ann('collision/shots/L2_floor_sink_wide.png','C4_canopy_floor_sink.jpg',[('o',0.15,0.20,0.75,0.95,'floor terrain 0.25-0.76 m above physics',0.02,0.10)],'C4: Elder Canopy floor - Foto sinks into the terrain bulges')
ann('collision/shots/L0_lowrock_dodeca.png','C5_vale_rock_walkthrough.jpg',[('o',0.40,0.35,0.80,0.80,'no collider: Foto walks into the rock',0.02,0.10)],'C5: Sunlit Vale - small path rocks have no collider')
ann('art/states_L2_start.png','A1_canopy_bloom_blowout.jpg',[('o',0.25,0.05,0.80,0.95,'24% of the centre clipped to white: pale leaves + bloom, Foto invisible',0.02,0.30)],'A1: Elder Canopy start on High - pale broad leaves near the camera blow out')
