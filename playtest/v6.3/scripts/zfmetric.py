import sys,glob,json,numpy as np
from PIL import Image
d=sys.argv[1]; L=lambda f: np.asarray(Image.open(f).convert('RGB'),dtype=np.int16)
A=L(d+'/mask_hidden.png'); B=L(d+'/mask_shown.png'); M=(np.abs(A-B).max(2)>12)
fs=sorted(glob.glob(d+'/[0-9]*.png')); F=[L(f).mean(2) for f in fs]; T=25; fl=np.zeros(M.shape,np.int32)
for a,b,c in zip(F,F[1:],F[2:]):
    d1=b-a; d2=c-b; fl+=((np.abs(d1)>T)&(np.abs(d2)>T)&(np.sign(d1)!=np.sign(d2)))
hot=fl>=2; img=L(fs[len(fs)//2]).astype(np.uint8).copy(); img[M&~hot]=(img[M&~hot]*0.5+np.array([0,80,160])).clip(0,255).astype(np.uint8); img[hot&M]=[255,0,255]; img[hot&~M]=[255,160,0]
Image.fromarray(img).save(d+'/zf_heat.png')
print(json.dumps({'maskPx':int(M.sum()),'maskPct':round(100*M.mean(),2),'hotInMask':int((hot&M).sum()),'hotOutMask':int((hot&~M).sum()),'hotPctOfMask':round(100*(hot&M).sum()/max(1,M.sum()),2),'hotPctOutside':round(100*(hot&~M).sum()/max(1,(~M).sum()),2)}))
