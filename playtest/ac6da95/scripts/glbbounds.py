import json,struct,sys,numpy as np
def load(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; return json.loads(b[20:20+n])
def bounds(g,names):
    out={}
    nodes=g['nodes']
    def mat(nd):
        M=np.eye(4)
        if 'matrix' in nd: return np.array(nd['matrix']).reshape(4,4).T
        T=np.eye(4); T[:3,3]=nd.get('translation',[0,0,0])
        x,y,z,w=nd.get('rotation',[0,0,0,1]); R=np.eye(4)
        R[:3,:3]=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]
        S=np.diag(list(nd.get('scale',[1,1,1]))+[1]); return T@R@S
    def walk(i,M,acc):
        nd=nodes[i]; M=M@mat(nd)
        if 'mesh' in nd:
            for pr in g['meshes'][nd['mesh']]['primitives']:
                a=g['accessors'][pr['attributes']['POSITION']]; mn,mx=np.array(a['min'],float),np.array(a['max'],float)
                if a.get('normalized'):
                    d={5120:127,5121:255,5122:32767,5123:65535}[a['componentType']]; mn/=d; mx/=d
                for cx in [mn[0],mx[0]]:
                    for cy in [mn[1],mx[1]]:
                        for cz in [mn[2],mx[2]]: acc.append((M@[cx,cy,cz,1])[:3])
        for c in nd.get('children',[]): walk(c,M,acc)
    for i,nd in enumerate(nodes):
        if nd.get('name') in names:
            acc=[]; walk(i,np.eye(4),acc); a=np.array(acc)
            # walk applied this node's own transform; strip translation of the root
            t=np.array(nd.get('translation',[0,0,0])); a=a-t
            out[nd['name']]={'min':a.min(0).round(3).tolist(),'max':a.max(0).round(3).tolist()}
    return out
g=load(sys.argv[1]); print(json.dumps(bounds(g,set(sys.argv[2].split(',')))))
