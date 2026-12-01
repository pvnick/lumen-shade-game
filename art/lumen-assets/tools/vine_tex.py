import numpy as np
from PIL import Image, ImageFilter
D='/workspace/lumen-assets/vine-tex/'; W=D+'web/'
import os; os.makedirs(W,exist_ok=True)
def key(src,dst,size=1024):
    im=np.asarray(Image.open(D+src).convert('RGB').resize((size,size),Image.LANCZOS)).astype(np.float32)
    bg=np.median(np.concatenate([im[:8].reshape(-1,3),im[-8:].reshape(-1,3),im[:,:8].reshape(-1,3),im[:,-8:].reshape(-1,3)]),0)
    d=np.linalg.norm(im-bg,axis=2)
    a=np.clip((d-40)/60,0,1)
    # despill: pull bg colour out of semi-transparent edges
    for c in range(3):
        im[...,c]=np.where(a>0.001,(im[...,c]-bg[c]*(1-a))/np.maximum(a,0.05),0)
    im=np.clip(im,0,255)
    A=Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    out=Image.fromarray(im.astype(np.uint8)).convert('RGBA'); out.putalpha(A)
    # bleed colour into transparent area to avoid dark fringes when mipmapping
    rgb=out.convert('RGB'); mask=np.asarray(A)>8
    arr=np.asarray(rgb).astype(np.float32)
    for _ in range(12):
        bl=np.asarray(Image.fromarray(arr.astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(np.float32)
        arr=np.where(mask[...,None],arr,bl)
    out=Image.fromarray(arr.astype(np.uint8)).convert('RGBA'); out.putalpha(A)
    out.save(D+dst); out.resize((512,512),Image.LANCZOS).save(W+dst.replace('.png','.webp'),quality=88,alpha_quality=90,method=6)
    print(dst,'bg',bg)
def seamless(src,dst,size=1024,blend=160):
    im=np.asarray(Image.open(D+src).convert('RGB').resize((size,size),Image.LANCZOS)).astype(np.float32)
    # cross-fade with half-offset copy near the edges -> tiles in both directions
    sh=np.roll(np.roll(im,size//2,0),size//2,1)
    y=np.arange(size); e=np.minimum(y,size-1-y); w1=np.clip(e/blend,0,1)
    w=np.minimum(w1[:,None],w1[None,:])[...,None]
    out=im*w+sh*(1-w)
    Image.fromarray(out.astype(np.uint8)).save(D+dst); return out
def normal(arr,dst,strength=3.0):
    g=arr.mean(2)/255.0; g=np.asarray(Image.fromarray((g*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)/255
    dx=(np.roll(g,-1,1)-np.roll(g,1,1))*strength; dy=(np.roll(g,-1,0)-np.roll(g,1,0))*strength
    n=np.stack([-dx,dy,np.ones_like(g)],2); n/=np.linalg.norm(n,axis=2,keepdims=True)
    Image.fromarray(((n*0.5+0.5)*255).astype(np.uint8)).resize((512,512),Image.LANCZOS).save(W+dst,quality=90,method=6)
key('vine_leaves_raw.jpg','vine_leaves.png'); key('vine_flowers_raw.jpg','vine_flowers.png')
m=seamless('vine_moss_raw.jpg','vine_moss.png')
b=np.asarray(Image.open(D+'vine_bark.png').convert('RGB')).astype(np.float32)
for name,arr in [('vine_bark',b),('vine_moss',m)]:
    Image.fromarray(arr.astype(np.uint8)).resize((512,512),Image.LANCZOS).save(W+name+'.webp',quality=86,method=6)
    normal(arr,name+'_n.webp')
# half-offset seam check sheets
for n in ['vine_bark','vine_moss']:
    a=np.asarray(Image.open(D+n+'.png').convert('RGB')); s=a.shape[0]
    Image.fromarray(np.tile(a,(2,2,1))).resize((1024,1024)).save(D+n+'_tile2x2_check.jpg',quality=80)
