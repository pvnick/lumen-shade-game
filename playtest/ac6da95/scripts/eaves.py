import json,math
A=json.load(open('/workspace/lumen-playtest/ac6da95/art/art.json')); B=A['colliders']['boxes']; Cy=A['colliders']['cyls']
EXT={k:v for k,v in json.load(open('/workspace/lumen-playtest/ac6da95/logs/cottage_bounds.json')).items()}
WALL={'Cottage_Small':(4,4),'Cottage_Medium':(6,5),'Cottage_Long':(6,4),'Cottage_Wide':(6,6),'Cottage_Large':(8,6)}
def fit(n,w,d,rot):
    ww,wd=WALL[n]; sx,sz=(d/ww,w/wd) if rot else (w/ww,d/wd); return dict(n=n,sx=sx,sz=sz,rot=rot,stretch=max(sx,sz)/min(sx,sz))
def pick(w,d):
    near=lambda a,b:abs(a-b)<=0.35; P=math.pi/2
    for (a,b,n,r) in [(6,5,'Cottage_Medium',0),(8,6,'Cottage_Large',0),(6,8,'Cottage_Large',P),(6,6,'Cottage_Wide',0),(7,6,'Cottage_Large',0),(6,7,'Cottage_Large',P),(7,5,'Cottage_Medium',0)]:
        if near(w,a) and near(d,b): return fit(n,w,d,r)
C=[[-11,-70,7,6,3.4,0.1],[11,-71,6,6,3.2,-0.15],[-15,-58,6,7,3.6,0.3],[8,-59,7,5,3.4,0],[-10,-50,6,6,3.8,-0.2],[17,-53,6,8,3.6,0.1],[-19,-40,7,6,3.4,0.2],[15,-37,8,6,4.4,-0.1],[-8,-30,6,6,3.4,0],[21,-27,6,6,3.4,0.4],[-24,-27,6,5,3.2,-0.3],[-24,-74,6,6,3.4,0.5],[24,-64,6,6,3.6,-0.4]]
out=[]
for i,(x,z,w,d,h,yaw) in enumerate(C):
    p=pick(w,d); e=EXT[p['n']]; Y=yaw+p['rot']; c,s=math.cos(Y),math.sin(Y)
    hx=e['max'][0]*p['sx']; hz=e['max'][2]*p['sz']  # model-space half extents incl. eaves
    # world footprint half-extent along the cottage's own axes (after the extra pi/2 the axes swap)
    ex_w,ex_d=(hz,hx) if p['rot'] else (hx,hz)
    over=(ex_w-w/2, ex_d-d/2)
    hits=[]
    def inside(px,pz,r=0):
        lx=c*(px-x)-s*(pz-z); lz=s*(px-x)+c*(pz-z)   # same convention as colBox (c=cos yaw, s=sin yaw)
        lx2=math.cos(yaw)*(px-x)-math.sin(yaw)*(pz-z); lz2=math.sin(yaw)*(px-x)+math.cos(yaw)*(pz-z)
        return abs(lx2)<=ex_w+r and abs(lz2)<=ex_d+r and not (abs(lx2)<=w/2 and abs(lz2)<=d/2)
    for cy in Cy:
        if cy['y1']>h-0.2 and inside(cy['x'],cy['z'],cy['r']): hits.append(('cyl',round(cy['x'],1),round(cy['z'],1),cy['r'],round(cy['y1'],1)))
    for b in B:
        if abs(b['x']-x)<0.01 and abs(b['z']-z)<0.01: continue
        if b['y1']>h-0.2:
            for (dx,dz) in [(0,0),(b['hw'],b['hd']),(-b['hw'],b['hd']),(b['hw'],-b['hd']),(-b['hw'],-b['hd'])]:
                px=b['x']+b['c']*dx+b['s']*dz; pz=b['z']-b['s']*dx+b['c']*dz
                if inside(px,pz): hits.append(('box',round(b['x'],1),round(b['z'],1),round(b['y1'],1))); break
    out.append(dict(i=i,x=x,z=z,wall=(w,d,h),model=p['n'],rot=round(p['rot'],2),sx=round(p['sx'],3),sz=round(p['sz'],3),eaveOverhang=[round(v,2) for v in over],roofTop=round(e['max'][1],2),occluderTop=round(h+h*0.75*0.55,2),hits=hits))
for o in out: print(o)
json.dump(out,open('/workspace/lumen-playtest/ac6da95/art/eaves.json','w'),indent=1)
