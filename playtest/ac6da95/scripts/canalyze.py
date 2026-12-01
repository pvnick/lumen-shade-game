import json,sys,collections,math
L=sys.argv[1]; d=json.load(open(f'/workspace/lumen-playtest/ac6da95/collision/c2_L{L}.json'))
print('bake',d['bake'])
pens=[c for c in d['cres'] if any((not q.get('skip')) and (not q.get('died')) and q['best']<c['half']-0.25 and q['bestY']<c['y1']-0.3 and q['bestY']+1.0>c['y0'] for q in c['r'])]
print('collider penetrations',len(pens))
for c in pens[:20]: print('  ',c['t'],c['i'],round(c['x'],1),round(c['z'],1),'y',round(c['y0'],2),round(c['y1'],2),'hw/hd',round(c.get('hw',c['half']),2),round(c.get('hd',c['half']),2),[(q.get('best'),q.get('bestY'),'S' if q.get('sprint') else 'W') for q in c['r'] if not q.get('skip')])
pops=[c for c in d['cres'] if c['maxUp']>0.3 or c['jit']>2]; print('step pops / jitter',len(pops))
for c in pops[:10]: print('  ',c['t'],round(c['x'],1),round(c['z'],1),c['y1'],c['maxUp'],c['jit'])
conf=[c for c in d['conf'] if c['reached']]
# cluster confirmed spots by 2-cell adjacency
pts=[(c['x'],c['z'],c) for c in conf]; seen=set(); cl=[]
for i,(x,z,c) in enumerate(pts):
    if i in seen: continue
    st=[i]; seen.add(i); g=[]
    while st:
        j=st.pop(); g.append(pts[j][2])
        for k,(x2,z2,_) in enumerate(pts):
            if k not in seen and abs(x2-pts[j][0])<=2.6 and abs(z2-pts[j][1])<=2.6: seen.add(k); st.append(k)
    cl.append(g)
cl.sort(key=len,reverse=True)
print('confirmed reachable clip/inside spots',len(conf),'clusters',len(cl))
for g in cl[:25]:
    xs=[c['x'] for c in g]; zs=[c['z'] for c in g]; ms=collections.Counter(c['mesh'] for c in g).most_common(2); ks=collections.Counter(c['kind'] for c in g)
    print(f"  n={len(g)} x {min(xs)}..{max(xs)} z {min(zs)}..{max(zs)} ph {sorted(set(c['ph'] for c in g))[:3]} dv/top {[ (c['dv'],c['top']) for c in g[:3]]} kinds {dict(ks)} mesh {ms}")
rows=d['rows']; print('kinds',collections.Counter(r['kind'] for r in rows))
for k in ['sink','float','float-nomesh','hole-fall']:
    rr=[r for r in rows if r['kind']==k]
    if rr: print(k,len(rr),collections.Counter(r['mesh'] for r in rr).most_common(3), [(r['x'],r['z'],r['ph'],r['dv'],r['top']) for r in rr[:6]])
print('coplanar',len(d['cop']),collections.Counter((c[4],c[5]) for c in d['cop']).most_common(5), d['cop'][:3])
