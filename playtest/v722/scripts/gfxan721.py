import sys,os,re,json,glob,numpy as np
from PIL import Image
D=sys.argv[1]; out=[]
def L(p):
    a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32); return a
groups={}
for f in sorted(glob.glob(D+'/L*_k[0-9].png')):
    m=re.match(r'(L\d+_\w+?_f\d+)_k(\d)\.png',os.path.basename(f)); groups.setdefault(m.group(1),[]).append(f)
def stats(a):
    H=a.shape[0]; lum=a@np.array([.2126,.7152,.0722])
    g=a[int(H*0.5):]; gl=lum[int(H*0.5):]
    black=(gl<10).mean(); dark=((gl>=10)&(gl<60))
    if dark.sum()>500:
        px=g[dark]; r,gg,b=px.mean(0); purple=float(b/(r+gg+b+1e-6)); 
    else: purple=None
    return black,float(dark.mean()),purple
rows=[]
for k,fl in groups.items():
    A=[L(f) for f in fl]
    st=[stats(a) for a in A]
    d=[np.abs(A[i+1]-A[i]).mean(2) for i in range(len(A)-1)]
    # block flicker: 16x16 blocks whose mean lum change >35
    fl_blocks=0; mx=0
    for x in d:
        H,W=x.shape; bh,bw=H//16*16,W//16*16
        b=x[:bh,:bw].reshape(bh//16,16,bw//16,16).mean((1,3)); fl_blocks=max(fl_blocks,int((b>35).sum())); mx=max(mx,float(b.max()))
    rows.append(dict(key=k,black=[round(s[0],4) for s in st],blackSpread=round(max(s[0] for s in st)-min(s[0] for s in st),4),dark=[round(s[1],3) for s in st],purple=[None if s[2] is None else round(s[2],3) for s in st],flickBlocks=fl_blocks,maxBlockDiff=round(mx,1),meanDiff=round(float(np.mean([x.mean() for x in d])),2)))
json.dump(rows,open(D+'/analysis.json','w'),indent=1)
rows.sort(key=lambda r:-r['flickBlocks'])
print('top flicker'); [print(r['key'],r['flickBlocks'],r['maxBlockDiff'],r['meanDiff'],r['black']) for r in rows[:8]]
rows.sort(key=lambda r:-r['blackSpread']); print('black spread'); [print(r['key'],r['blackSpread'],r['black']) for r in rows[:6]]
rows.sort(key=lambda r:-max(r['black'])); print('most black'); [print(r['key'],max(r['black']),r['purple']) for r in rows[:8]]
# tod sweep
tod=sorted(glob.glob(D+'/L*_tod_f*.png')); 
print('tod'); 
for f in tod:
    s=stats(L(f)); print(os.path.basename(f),round(s[0],3),round(s[1],3),None if s[2] is None else round(s[2],3))
mv=sorted(glob.glob(D+'/L*_move_k*.png')); prev=None
print('move diffs'); 
for f in mv:
    a=L(f)
    if prev is not None:
        x=np.abs(a-prev).mean(2); H,W=x.shape; b=x[:H//16*16,:W//16*16].reshape(H//16,16,W//16,16).mean((1,3)); print(os.path.basename(f),round(float(x.mean()),2),int((b>35).sum()),round(stats(a)[0],3))
    prev=a
