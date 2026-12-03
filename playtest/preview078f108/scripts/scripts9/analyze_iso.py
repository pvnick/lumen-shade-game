import json, numpy as np, sys
sys.path.insert(0,'/workspace/lumen-playtest/scripts8')
SR=48000
R=json.load(open('take_p7_iso.json')); f=R['final']; x=np.fromfile('take_p7_iso.f32',dtype='<f4').reshape(-1,2); t0=f['t0']; m=x.mean(axis=1)
def db(v): return 20*np.log10(max(v,1e-9))
def rms(a): return float(np.sqrt(np.mean(a**2)+1e-18))
def win(a,ct,dur): i=int((ct-t0)*SR); return a[max(0,i):i+int(dur*SR)]
def env(a,ms=20): n=int(SR*ms/1000); k=len(a)//n; return np.sqrt((a[:k*n].reshape(k,n)**2).mean(axis=1)+1e-18)
def hp(a,fc=150): X=np.fft.rfft(a); fr=np.fft.rfftfreq(len(a),1/SR); X[fr<fc]=0; return np.fft.irfft(X,len(a))
def spk(a,ms=300):
    n=int(SR*ms/1000); best=-200
    for i in range(0,max(1,len(a)-n),n//4): best=max(best,db(rms(a[i:i+n])))
    return best
def centroid(a): X=np.abs(np.fft.rfft(a*np.hanning(len(a)))); fr=np.fft.rfftfreq(len(a),1/SR); return float((X*fr).sum()/(X.sum()+1e-12))
marks=f['marks']; bed=win(m,1.5,3.0); bed_db=db(rms(bed))
rows=[]
for k,mk in enumerate(marks):
    nm=mk['m']
    if not (nm.startswith('iso:') or nm.startswith('isoold:')): continue
    ct=mk['ct']; D=4.0
    w=win(m,ct-0.02,D); fl=db(rms(win(m,ct-0.9,0.8))); e=env(w,20)
    thr=10**((max(fl,-60)+6)/20); idx=np.where(e>thr)[0]
    ons=None if len(idx)==0 else round(idx[0]*0.02-0.0,2)
    last=None
    if len(idx):
        last=idx[0]
        for i in idx[1:]:
            if i-last<=8: last=i
            else: break
    rows.append(dict(mark=nm,ct=round(ct,2),floor=round(fl,1),peak300=round(spk(w[:int(2.2*SR)]),1),rms_active=round(db(rms(w[:int(((last+1)*0.02) *SR)])) if last is not None else -99,1),sample_peak=round(db(np.abs(win(x,ct-0.02,D)).max()),1),
      peak300_hp150=round(spk(hp(w[:int(2.2*SR)])),1),over_floor=round(spk(w[:int(2.2*SR)])-fl,1),onset_s=ons,audible_until_s=(None if last is None else round((last+1)*0.02,2)),centroid=round(centroid(w[:int(2.2*SR)])),
      LR_dB=round(db(rms(win(x[:,0],ct-0.02,2.0)))-db(rms(win(x[:,1],ct-0.02,2.0))),1)))
for r in rows: print(r)
# cue starts per mark (doubles) 
def starts(ct,w=2.5):
    return [(round(a['ct']-ct,2),a['name'].split('/')[-1],a['rate']) for a in f['starts'] if ct-0.02<=a['ct']<=ct+w and not a['loop']], [(round(a['ct']-ct,2),a['type']) for a in f['osc'] if ct-0.02<=a['ct']<=ct+w]
print()
for mk in marks:
    if mk['m'].startswith('iso:') :
        s,o=starts(mk['ct'],3.0); print(mk['m'],'buffers',s,'osc',o)
print('hooks',[(h['ct'],h['ph'],h['pan']) for h in f['hooks']])
print('bed',round(bed_db,1),'take peak',round(db(np.abs(x).max()),1),'clip',int((np.abs(x)>=0.999).sum()))
json.dump(rows,open('audio_iso_analysis.json','w'),indent=1,default=float)
# plot
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig,ax=plt.subplots(1,1,figsize=(12,4.5))
for mk,c in [('iso:stir','#3a3'),('iso:close','#d80'),('iso:release','#06c'),('isoold:creep','#c33'),('isoold:warn','#999'),('isoold:die','#444')]:
    ct=[q['ct'] for q in marks if q['m']==mk][0]; ee=env(win(m,ct-0.1,3.0),20); ax.plot(np.arange(len(ee))*0.02-0.1,20*np.log10(ee+1e-9),label=mk,color=c,lw=1.3)
ax.set_ylim(-80,-15); ax.set_xlim(-0.1,3.0); ax.grid(alpha=.3); ax.legend(ncol=3); ax.set_xlabel('s from cue'); ax.set_ylabel('dBFS (20 ms RMS)'); ax.set_title('078f108 shade-finger cues in isolation vs old cues (Pixel 7 emulation, master tap)')
plt.tight_layout(); plt.savefig('../shots/audio_iso_levels.png',dpi=90)
