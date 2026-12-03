from PIL import Image, ImageDraw, ImageFont
import os, textwrap
V='/workspace/lumen-playtest/preview923/'; O=V+'shots-annotated/'; os.makedirs(O,exist_ok=True)
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; F=ImageFont.truetype(FB,18); FS=ImageFont.truetype(FB,14)
G='#3ddc84'; R='#ff4d4d'; Y='#ffd54d'; P='#c070ff'
def save(im,out): im.convert('RGB').save(O+out+'.jpg',quality=88)
def grid(items,out,cols,cellw,caption):
  ims=[]
  for p,lab,col,boxes in items:
    im=Image.open(p).convert('RGB'); k=cellw/im.width; im=im.resize((cellw,int(im.height*k)),Image.LANCZOS); d=ImageDraw.Draw(im)
    for (x0,y0,x1,y1) in boxes: d.rectangle([x0*k,y0*k,x1*k,y1*k],outline=col,width=4)
    ims.append((im,lab,col))
  h=max(i[0].height for i in ims); rows=(len(ims)+cols-1)//cols; W=cellw*cols
  capl=[l for t in caption.split('\n') for l in textwrap.wrap(t,int(W/10.5))]; top=26*len(capl)+12
  labh=40
  c=Image.new('RGB',(W,top+rows*(h+labh)),'black'); d=ImageDraw.Draw(c)
  for i,t in enumerate(capl): d.text((10,6+26*i),t,fill='white',font=F)
  for i,(im,lab,col) in enumerate(ims):
    x=(i%cols)*cellw; y=top+(i//cols)*(h+labh)
    for j,l in enumerate(textwrap.wrap(lab,int(cellw/8.3))[:2]): d.text((x+6,y+3+18*j),l,fill=col,font=FS)
    c.paste(im,(x,y+labh))
  save(c,out)
C=V+'cine/'; GF=V+'gfx/'
grid([(C+'pixel7-portrait/cine_03_t1.27.png','Pixel 7 portrait t1.3 s: evil sun cut off at left edge, golden sun off-screen',R,[(0,280,60,420)]),
      (C+'pixel7-portrait/cine_10_t4.07.png','t4.1 s shot B: hand reaches toward... no Foto in frame',R,[(300,250,412,650)]),
      (C+'iphone14-portrait/cine_14_t5.67.png','iPhone 14 portrait t5.7 s: same, Foto off-screen',R,[(300,250,390,650)]),
      (C+'desktop/cine_12_t4.87.png','Desktop t4.9 s (reference): Foto, lamp ring and the reaching hand all in frame',G,[])],
     'PREV1_cutscene_portrait_framing_BUG',4,412,'BUG (Medium, [Coder]): the Stile cutscene is framed for landscape. On portrait phones shot A clips the evil sun and drops the golden sun, and shot B (2.3-6.8 s) never shows Foto. Preview 923870b, ?capture&cine, real mobile viewport.')
grid([(C+'desktop/cine_02_t0.87.png','During the cutscene: lamp hint "Press E to wait" while E SKIPS the cutscene; "Something stirs in the west..." never shows',R,[(110,650,1010,705)]),
      (C+'desktop/post_3.png','Right after: card "Hold E to rest" + prompt "Press E: wait here" + hint "Keep moving" at the same time',R,[(425,60,850,135),(315,640,965,695)]),
      (C+'pixel7-portrait/post_3.png','Pixel 7 portrait: the same 3 messages stack over Foto',R,[(40,300,380,700)])],
     'PREV2_stile_tutorial_text_conflict',3,560,'Tutorial clarity (Medium, [Level Designer] wording + [Coder] sequencing): at the Stile the lamp lesson and the new shade lesson talk over each other, and one tells you to wait while the other says keep moving. Same lesson, just ordered: lamp card, then cutscene, then "the shade reaches for Foto if he lingers by a shadow; lamps are safe".')
grid([(GF+'desktop/stileOak_0_idle.png','Desktop: idle by the Stile oak (linger counts 3 s)',G,[]),
      (GF+'desktop/stileOak_2_stir_mid.png','Stir: fingers reach (2.4 s), hint + creep cue; never touches Foto',G,[]),
      (GF+'desktop/stileOak_4_close.png','Close 0.7 s on where Foto stood',Y,[]),
      (GF+'desktop/stileOak_5_hold.png','Hold 2 s: Foto dims, about 21%/s drain',Y,[]),
      (GF+'pixel7-portrait/stileOak_2_stir_mid.png','Pixel 7 portrait stir: the reach is faint on Mobile quality',Y,[]),
      (GF+'iphone14-landscape/stileOak_5_hold.png','iPhone 14 landscape hold',G,[])],
     'PREV3_grab_sequence_KEEP',3,560,'KEEP: the grab reads clearly and is fair. Escape works when you react up to 2.8 s after the stir starts, at full and 85% stick, on every preset. One idle grab costs 60-71% light and is never lethal from full. On phones the stir is low-contrast; give it support from sound and HUD, not a new finger look.')
grid([(C+'desktop/cine_12_t4.87.png','Desktop: meter, dial, goal pill, Graphics label, distance line, controls hint all visible during the cutscene',Y,[(0,0,260,140),(1080,0,1280,140),(900,640,1280,700)]),
      (C+'iphone14-landscape/cine_12_t4.87.png','iPhone 14 landscape: stick, Jump/Rest/Use/Sprint and HUD over the cinematic',Y,[(0,240,230,390),(700,180,844,390)])],
     'PREV4_HUD_over_cutscene',2,640,'Polish (Medium, [Coder]): the HUD and touch controls stay up during the Stile cutscene. Hide them, or letterbox, so it reads as a scene. Keep only the skip prompt.')
grid([(GF+'desktop/introOak_2_stir_mid.png','L1 shade fingers: grey-green (mean mid-shade 83,94,63)',G,[]),
      (GF+'desktop/hedge_f44.png','L1 hedges and walls: ordinary shadows violet-blue (52,44,68)',P,[]),
      (GF+'desktop/crest_f30.png','L1 Crestwatch: violet bad-sun grade + burn tint (103,83,67)',P,[]),
      (GF+'desktop/L3_start.png','L3 start: purple-black umbral bands',P,[])],
     'PREV5_shade_palette_two_languages_in_L1',2,640,'G3 polish (Medium, [Concept Designer] + [Art]): L1 now uses two shade palettes, grey-green fingers and violet everything else, and L2-L8 stay purple. Keep the fingers as they are. Decide which other shade surfaces should follow them, or state the rule (e.g. violet = bad sun only).')
grid([(GF+'desktop/rock_10.8.png','Desktop: Foto walked through the Stile oak stones',R,[]),
      (GF+'pixel7-portrait/rock_10.8.png','Pixel 7 portrait: Foto standing inside a stone',R,[])],
     'PREV6_hero_oak_stones_walkthrough_BUG',2,560,'BUG (Low, [Coder]): the two stones at each hero oak (Rock_A, visual only) have no collider. The sweep flags inside at (10.5,79.5) and (-13.5,143.5), and a straight walk passes through them.')
print('ok')
