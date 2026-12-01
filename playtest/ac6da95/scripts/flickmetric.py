import sys,glob,json,numpy as np
from PIL import Image
d=sys.argv[1]; fs=sorted(glob.glob(d+'/[0-9]*.png'))
F=[np.asarray(Image.open(f).convert('L'),dtype=np.int16) for f in fs]
T=40; flips=np.zeros(F[0].shape,np.int32)
for a,b,c in zip(F,F[1:],F[2:]):
    d1=b-a; d2=c-b; flips+=((np.abs(d1)>T)&(np.abs(d2)>T)&(np.sign(d1)!=np.sign(d2)))
H,W=flips.shape; ground=flips[H//2:,:]  # lower half ~ ground
hot=(flips>=2)
# heatmap overlay on the middle frame
base=np.asarray(Image.open(fs[len(fs)//2]).convert('RGB')).copy()
m=hot; base[m]=[255,0,255]
Image.fromarray(base).save(d+'/heat.png')
ys,xs=np.nonzero(hot)
print(json.dumps({'frames':len(F),'flipPx':int((flips>0).sum()),'hotPx':int(hot.sum()),'hotPctLowerHalf':round(100*float((ground>=2).mean()),3),'maxFlips':int(flips.max()),'bbox':[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())] if len(xs) else None}))
