# Dreamy recolours of source textures (fed to Blender before export)
import numpy as np
from PIL import Image, ImageFilter
QN='/workspace/lumen-assets/src/q_nature/glTF/'; QV='/workspace/lumen-assets/src/q_village/Medieval Village MegaKit[Standard]/Textures/'; O='/workspace/lumen-assets/src/restyled/'
rng=np.random.default_rng(3)
def lowfreq(h,w,cells=6,seed=0):
    r=np.random.default_rng(seed); g=r.random((cells,cells)).astype(np.float32)
    return np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((w,h),Image.BICUBIC)).astype(np.float32)/255
def leaves(src,dst,pal,seed,accent=None):
    im=np.asarray(Image.open(QN+src).convert('RGBA')).astype(np.float32)/255; h,w=im.shape[:2]; a=im[...,3]
    t=lowfreq(h,w,5,seed); t2=lowfreq(h,w,11,seed+1)
    P=[np.array(c,np.float32)/255 for c in pal]
    col=np.where(t[...,None]<0.5, P[0]*(1-t[...,None]*2)+P[1]*(t[...,None]*2), P[1]*(2-t[...,None]*2)+P[2]*(t[...,None]*2-1))
    if accent is not None:
        m=np.clip((t2-0.78)*6,0,1)[...,None]; col=col*(1-m)+np.array(accent,np.float32)/255*m
    # soft inner glow: blobs brighter in the middle, darker at the rim (painterly volume)
    inner=np.asarray(Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w/90))).astype(np.float32)/255
    yy=np.linspace(1.08,0.9,h)[:,None,None]
    col=col*(0.72+0.38*inner[...,None])*yy
    out=np.dstack([np.clip(col,0,1),a]); Image.fromarray((out*255).astype(np.uint8)).save(O+dst)
leaves('Leaves_NormalTree.png','Leaves_Oak_Dream.png',[(150,196,140),(186,214,150),(128,184,160)],1,accent=(236,214,240))
leaves('Leaves_TwistedTree.png','Leaves_Elder_Dream.png',[(110,178,170),(150,206,190),(170,170,220)],2,accent=(255,214,190))
def hue(src,dst,target_rgb,keep=0.25,bright=1.0,size=None):
    im=Image.open(src).convert('RGB');
    if size: im=im.resize((size,size),Image.LANCZOS)
    a=np.asarray(im).astype(np.float32)/255; L=(a*np.array([0.3,0.59,0.11])).sum(2,keepdims=True)
    L=(L-L.mean())*1.0+L.mean()
    out=a*keep+(L/ max(L.mean(),1e-3))*np.array(target_rgb,np.float32)/255*(1-keep)*bright
    Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).save(dst)
hue(QV+'T_RoundTiles_BaseColor.png',O+'Roof_Dream.png',(158,136,168),keep=0.3,size=1024)   # dusty plum-lilac tiles
hue(QV+'T_Plaster_BaseColor.png',O+'Plaster_Dream.png',(238,226,214),keep=0.35,size=1024)
hue(QV+'T_WoodTrim_BaseColor.png',O+'WoodTrim_Dream.png',(150,118,112),keep=0.45,size=1024)
print('ok')
def pastel(src,dst,desat=0.35,lift=0.15,tint=(1.0,1.0,1.0)):
    im=Image.open(src).convert('RGBA'); a=np.asarray(im).astype(np.float32)/255; rgb=a[...,:3]
    L=(rgb*np.array([0.3,0.59,0.11])).sum(2,keepdims=True)
    rgb=rgb*(1-desat)+L*desat; rgb=rgb*(1-lift)+lift; rgb*=np.array(tint)
    Image.fromarray((np.dstack([np.clip(rgb,0,1),a[...,3:]])*255).astype(np.uint8)).save(dst)
# 2026-11-30 polish: foliage leaves/grass read darker than the pastel palette -> more lift, more desaturation, mint tilt
pastel(QN+'Leaves.png',O+'Leaves_Dream.png',0.45,0.38,(0.94,1.04,1.0))
pastel(QN+'Grass.png',O+'Grass_Dream.png',0.4,0.28,(0.94,1.04,1.0))
pastel(QN+'Flowers.png',O+'Flowers_Dream.png',0.2,0.18,(1.0,0.97,1.03))
print('pastel ok')
