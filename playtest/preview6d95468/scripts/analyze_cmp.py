import json, numpy as np, sys
SR=48000
def load(d):
    R=json.load(open(f'{d}/take_p7.json')); x=np.fromfile(f'{d}/take_p7.f32',dtype='<f4').reshape(-1,2); return R,x
def bp(m,lo,hi):
    n=len(m); X=np.fft.rfft(m); fr=np.fft.rfftfreq(n,1/SR); X[(fr<lo)|(fr>hi)]=0; return np.fft.irfft(X,n)
def db(v): return 20*np.log10(max(v,1e-9))
def pk(m,t0,a,b,ms=300):
    i0=int((a-t0)*SR); i1=int((b-t0)*SR); seg=m[max(0,i0):i1]; n=int(SR*ms/1000); best=-200
    for i in range(0,max(1,len(seg)-n),n//6): best=max(best,db(np.sqrt(np.mean(seg[i:i+n]**2)+1e-18)))
    return round(best,1)
res={}
for tag,d in [('078f108 (= 56a7053 audio)','preview078f108/audio'),('ae537b4 (0014)','preview56a7053/audio')]:
    R,x=load(d); t0=R['final']['t0']; m=bp(x.mean(axis=1),300,4000)
    ch=[c for c in R['final']['trans'] if c['id']=='spineOak']
    T={}
    for c in ch:
        if c['st'] in('stir','close','hold','retract') and c['st'] not in T and c['ct']>30: T[c['st']]=c['ct']
    bed=pk(m,t0,t0+1.0,t0+3.5)
    r={'t':T,'bed_300_4k':bed,
       'stir_peak':pk(m,t0,T['stir'],T['stir']+2.4),
       'bump_before_close(1.0s before close)':pk(m,t0,T['close']-1.0,T['close']),
       'last_0.5s_of_stir':pk(m,t0,T['close']-0.5,T['close']),
       'close_peak(0-1.0s)':pk(m,t0,T['close'],T['close']+1.0),
       'hold_peak':pk(m,t0,T['hold'],T['retract']),
       'release_peak(0-1.2s)':pk(m,t0,T['retract'],T['retract']+1.2)}
    r['close_minus_bump_dB']=round(r['close_peak(0-1.0s)']-r['bump_before_close(1.0s before close)'],1)
    r['close_minus_stir_peak_dB']=round(r['close_peak(0-1.0s)']-r['stir_peak'],1)
    r['stir_tail(last 0.5s)_minus_stir_peak_dB']=round(r['last_0.5s_of_stir']-r['stir_peak'],1)
    r['release_minus_stir_peak_dB']=round(r['release_peak(0-1.2s)']-r['stir_peak'],1)
    res[tag]=r; print(tag); [print('  ',k,v) for k,v in r.items()]

def iso(d):
    R=json.load(open(f'{d}/take_p7_iso.json')); x=np.fromfile(f'{d}/take_p7_iso.f32',dtype='<f4').reshape(-1,2); t0=R['final']['t0']; m=bp(x.mean(axis=1),300,4000); H=R['final']['hooks'][:6]; out=[]
    for h in H:
        ph=h['ph']; dur={'stir':2.4,'close':1.5,'release':1.5}[ph]; fl=pk(m,t0,h['ct']-0.7,h['ct']-0.1,ms=200)
        out.append((ph,round(h['ct'],2),pk(m,t0,h['ct'],h['ct']+dur),fl))
    return out
for tag,d in [('078f108','preview078f108/audio'),('ae537b4','preview56a7053/audio')]:
    o=iso(d); print('ISO',tag,[(a,c,f'over floor {c-f:.1f}') for a,b,c,f in o]); res[tag+' iso']=[(a,float(c),float(f)) for a,b,c,f in o]
json.dump(res,open('preview56a7053/audio/compare_0014_vs_078f108.json','w'),indent=1,default=float)
