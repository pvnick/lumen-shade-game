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
def rmsw(m,t0,a,b):
    i0=int((a-t0)*SR); i1=int((b-t0)*SR); seg=m[max(0,i0):i1]; return round(db(np.sqrt(np.mean(seg**2)+1e-18)),1)
res={}
BUILDS=[('078f108 (0013)','preview078f108/audio'),('ae537b4 (0014)','preview56a7053/audio'),('6d95468 (0015)','preview6d95468/audio')]
for tag,d in BUILDS:
    R,x=load(d); t0=R['final']['t0']; mono=x.mean(axis=1); m=bp(mono,300,4000); m2=bp(mono,400,2000)
    ch=[c for c in R['final']['trans'] if c['id']=='spineOak']
    T={}
    for c in ch:
        if c['st'] in('stir','close','hold','retract','cool') and c['st'] not in T and c['ct']>30: T[c['st']]=c['ct']
    r={'t':T,'bed_300_4k':pk(m,t0,t0+1.0,t0+3.5),'bed_400_2k_rms':rmsw(m2,t0,t0+1.0,t0+3.5)}
    r['stir_peak']=pk(m,t0,T['stir'],T['stir']+2.4)
    r['bump_before_close(1.0s before)']=pk(m,t0,T['close']-1.0,T['close'])
    r['last_0.5s_of_stir']=pk(m,t0,T['close']-0.5,T['close'])
    r['close_peak(0-1.0s)']=pk(m,t0,T['close'],T['close']+1.0)
    r['close_minus_bump_dB']=round(r['close_peak(0-1.0s)']-r['bump_before_close(1.0s before)'],1)
    r['stir_tail_minus_stir_peak_dB']=round(r['last_0.5s_of_stir']-r['stir_peak'],1)
    r['hold_peak_300_4k']=pk(m,t0,T['hold'],T['retract'])
    # hold shimmer in 400-2k: RMS over the hold phase (close+1.0 .. retract) vs RMS over the pre-grab quiet bed just before stir and early bed
    r['hold_400_2k_rms']=rmsw(m2,t0,T['hold']+0.2,T['retract']-0.1)
    r['hold_minus_bed_400_2k_dB']=round(r['hold_400_2k_rms']-r['bed_400_2k_rms'],1)
    # bed just before stir (idle, same position, same time-of-day) 
    r['prestir_400_2k_rms']=rmsw(m2,t0,T['stir']-1.3,T['stir']-0.1)
    r['hold_minus_prestir_bed_dB']=round(r['hold_400_2k_rms']-r['prestir_400_2k_rms'],1)
    r['release_peak(0-1.2s)']=pk(m,t0,T['retract'],T['retract']+1.2)
    r['peak_dBFS_take']=round(db(float(np.max(np.abs(x)))),2); r['clip_ge_0.999']=int((np.abs(x)>=0.999).sum())
    res[tag]=r; print(tag); [print('  ',k,v) for k,v in r.items()]
json.dump(res,open('preview6d95468/audio/compare_0015_vs_0014_vs_0013.json','w'),indent=1,default=float)
