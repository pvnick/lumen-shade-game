from PIL import Image, ImageDraw, ImageFont
import os
S='/workspace/lumen-playtest/v712/shots/'; M='/workspace/lumen-playtest/v712/mobile/'; O='/workspace/lumen-playtest/v712/shots-annotated/'
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',19)
G='#3ddc84'; R='#ff4d4d'; Y='#ffd54d'
def ann(src,out,boxes,title,col,lines=()):
    im=Image.open(src).convert('RGB'); sc=max(1,1280/im.width) if im.width<1000 else 1
    if sc!=1: im=im.resize((int(im.width*sc),int(im.height*sc)),Image.LANCZOS)
    d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1,c) in boxes:
        k=1.25 if im.width==1280 else 1; x0,y0,x1,y1=[v*k for v in (x0,y0,x1,y1)]; d.rectangle([x0,y0,x1,y1],outline=c,width=4)
    txt=[title]+list(lines); w=max(d.textlength(t,font=F) for t in txt)+24; h=30*len(txt)+12
    d.rectangle([0,im.height-h,w,im.height],fill=(0,0,0)); 
    for i,t in enumerate(txt): d.text((12,im.height-h+8+30*i),t,fill=col if i==0 else 'white',font=F)
    im.convert('RGB').save(O+out+'.png'); im.convert('RGB').save(O+out+'.jpg',quality=88)
ann(S+'v712_patch_rest_skip.png','B5_safe_light_hold_rest_PASS',[(290,500,730,555,G),(800,70,1010,105,G)],'B5 PASS: hold E on the safe-light patch skips time',G,['Sim clock ~12x real time; it overshoots to the next dawn, not the green tick'])
ann(S+'v712_ditch_bellB_f30.png','BLACK_RECT_near_bell_FAIL',[(358,200,488,242,R)],'FAIL: black rectangle still next to the Sluice Bell',R,['Leftover of umbral wall driftHedgeW. The zone is lethal over the ditch and south bank, undrawn'])
ann(S+'v712_brook_wade_hint.png','B11_brook_too_deep_hint_PASS',[],'B11/prompt PASS: "Too deep to wade. Jump." at the brook edge',G,['Water box is a non-standable gap: pushed back to the bank, no float points'])
ann(S+'v712_ditch_wade_hint.png','B10_ditch_too_deep_hint_PASS',[],'B10 PASS: ditch spans the lane; hint at the bank',G,['Walking stops at z 188.54 for every x; old bypass routes blocked'])
ann(S+'v712_lee_prompt.png','tut_lee_prompt_PASS',[],'tut_lee PASS: "Safe here. Wait for the green tick on the dial, then go."',G)
ann(S+'v712_dial_green.png','dial_marks_violet_green_PASS',[(895,10,1015,62,G)],'East Ridge dial: violet 0.49 (lee) + green 0.52 (go) ticks present',G,['Labels Crossing / East Ridge / Lee / Go crowd on phones'])
ann(S+'v712_spawn_desktop.png','B1_spawn_camera_7m_PASS',[],'B1 PASS: live camera 7.41 m at spawn (v7.1.1 same)',G)
ann(S+'v712_crestwatch_desktop.png','B1_crestwatch_camera_PASS',[],'B1 PASS: live camera 7.41 m at Crestwatch',G)
ann(S+'prompt71_desk_jump.png','B3_desktop_prompt_vs_goal_PASS',[],'B3 PASS: prompt (y 62-137) clears goal pill',G)
ann(S+'prompt71_p7l_jump.png','B4_landscape_prompt_vs_meter_PASS',[(200,10,575,85,G)],'B4 PASS: Pixel 7 landscape prompt clear of Restart/Gfx/Menu',G)
ann(M+'iphone14-landscape_L1_start.png','B7_i14_landscape_evLine_vs_toast_MINOR_FAIL',[(500,78,552,96,Y)],'B7 minor regression: "Next: window" line touches level toast',Y,['hudOverlaps evLine~lvlToast at L1_start (~3 px); Pixel 7 landscape too'])
print(os.listdir(O))
