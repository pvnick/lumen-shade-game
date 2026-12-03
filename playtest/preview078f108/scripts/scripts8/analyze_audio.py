import json, numpy as np, wave, sys
SR=48000
def load(tag):
    R=json.load(open(f'take_{tag}.json')); f=R['final']
    x=np.fromfile(f'take_{tag}.f32',dtype='<f4').reshape(-1,2)
    return R,f,x
def db(v): return 20*np.log10(max(v,1e-9))
def rms(a): return float(np.sqrt(np.mean(a**2)+1e-18))
def hp(x,fc=150,sr=SR):
    # FFT brickwall-ish high-pass for the 'phone speaker' band view
    n=len(x); X=np.fft.rfft(x); fr=np.fft.rfftfreq(n,1/sr); X[fr<fc]=0; return np.fft.irfft(X,n)
def mono(x): return x.mean(axis=1)
def win(x,t0,ct,dur,pre=0.0):
    a=int((ct-t0)*SR); return x[max(0,a):a+int(dur*SR)]
def env(m,ms=20):
    n=int(SR*ms/1000); k=len(m)//n; return np.sqrt((m[:k*n].reshape(k,n)**2).mean(axis=1)+1e-18)
def short_peak_rms(m,ms=300):
    n=int(SR*ms/1000); best=-200;
    for i in range(0,max(1,len(m)-n),n//4): best=max(best,db(rms(m[i:i+n])))
    return best
def band(m,lo,hi):
    X=np.abs(np.fft.rfft(m*np.hanning(len(m))))**2; fr=np.fft.rfftfreq(len(m),1/SR); return float(X[(fr>=lo)&(fr<hi)].sum())
def centroid(m):
    X=np.abs(np.fft.rfft(m*np.hanning(len(m)))); fr=np.fft.rfftfreq(len(m),1/SR); return float((X*fr).sum()/(X.sum()+1e-12))
def onset(m,t_ref,bed_db,thr=6,ms=10):
    e=env(m,ms); b=10**((bed_db+thr)/20); idx=np.where(e>b)[0]; return None if len(idx)==0 else idx[0]*ms/1000
out={}
R,f,x=load('p7'); t0=f['t0']; m=mono(x); N=len(x)
out['take_s']=round(N/SR,2); out['sr']=SR
out['peak_dBFS']=round(db(np.abs(x).max()),2); out['clip_samples_ge_0.999']=int((np.abs(x)>=0.999).sum())
pk=int(np.abs(x).max(axis=1).argmax()); out['peak_at_ct']=round(t0+pk/SR,2)
marks={mm['m']:mm['ct'] for mm in f['marks']}
bed=m[int((1.0-t0)*SR):int((4.0-t0)*SR)]; bed_db=db(rms(bed)); out['bed_rms_dBFS_1-4s']=round(bed_db,2); out['bed_peak_dBFS']=round(db(np.abs(x[int((1.0-t0)*SR):int((4.0-t0)*SR)]).max()),2)
out['bed_rms_dBFS_hp150']=round(db(rms(hp(bed))),2)
def meas(name,ct,dur,ref_bed=bed_db):
    w=win(m,t0,ct,dur); ws=win(x,t0,ct,dur); wh=hp(w)
    # pre-bed just before the cue (0.6 s) for local floor
    pre=win(m,t0,ct-0.7,0.6); floor=db(rms(pre))
    o=onset(win(m,t0,ct-0.05,dur+0.05),ct,floor,thr=6)
    tot=band(w,20,20000)+1e-18
    return dict(cue=name,ct=round(ct,3),dur=dur,floor_dBFS=round(floor,1),rms_dBFS=round(db(rms(w)),1),peak300_dBFS=round(short_peak_rms(w),1),samplepeak_dBFS=round(db(np.abs(ws).max()),1),
      rms_hp150_dBFS=round(db(rms(wh)),1),peak300_hp150=round(short_peak_rms(wh),1),over_floor_dB=round(short_peak_rms(w)-floor,1),onset_ms=(None if o is None else round((o-0.05)*1000)),
      centroid_hz=round(centroid(w)),frac_below_250=round(band(w,20,250)/tot,3),
      pan_LR_dB=round(db(rms(ws[:,0]))-db(rms(ws[:,1])),1))
rows=[]
for nm in ['creep','warn','lamp-rest','rekindle','tick','land','die']:
    rows.append(meas('old:'+nm,marks['sfx:'+nm],2.5))
rows.append(meas('old:footsteps(4)',marks['sfx:footsteps'],2.0))
# grab cues; windows are the visual phase durations (+tail)
tr=[t for t in f['trans'] if t['id']=='spineOak']
def tt(st,n=0): return [t['ct'] for t in tr if t['st']==st][n]
H=f['hooks']
def hk(ph,n=0): return [h['ct'] for h in H if h['ph']==ph][n]
rows.append(meas('NEW finger-stir (idle grab; phase 2.4s)',hk('stir',0),2.4))
rows.append(meas('NEW finger-close (phase 0.7s +1.3 tail)',hk('close',0),2.0))
rows.append(meas('NEW finger-release (retract 1.2s +0.8)',hk('release',0),2.0))
rows.append(meas('NEW finger-stir (escape run)',hk('stir',1),1.8))
rows.append(meas('NEW finger-release (escape: Foto leaves)',hk('release',1),2.0))
Rc,fc,xc=load('p7_cine'); t0c=fc['t0']; mc=mono(xc)
bedc=mc[int((0.4-t0c)*SR):int((1.0-t0c)*SR)]
out['rows']=rows
# cutscene cues
def measc(name,ct,dur):
    w=win(mc,t0c,ct,dur); pre=win(mc,t0c,ct-0.5,0.4); fl=db(rms(pre))
    return dict(cue=name,ct=round(ct,3),floor_dBFS=round(fl,1),rms_dBFS=round(db(rms(w)),1),peak300_dBFS=round(short_peak_rms(w),1),samplepeak_dBFS=round(db(np.abs(win(xc,t0c,ct,dur)).max()),1),over_floor_dB=round(short_peak_rms(w)-fl,1))
crow=[measc('NEW stir in cutscene',fc['hooks'][0]['ct'],2.4),measc('NEW release at cutscene end',fc['hooks'][1]['ct'],2.0)]
out['cine_rows']=crow; out['cine_peak_dBFS']=round(db(np.abs(xc).max()),2); out['cine_clip']=int((np.abs(xc)>=0.999).sum())
# phase timing table
out['phase_timing_idle_grab']={ 'stir_start':round(tt('stir'),3),'stir_hook':round(hk('stir',0),3),'close_start':round(tt('close'),3),'close_hook':round(hk('close',0),3),'hold_start':round(tt('hold'),3),'retract_start':round(tt('retract'),3),'release_hook':round(hk('release',0),3),'durations':{'stir':round(tt('close')-tt('stir'),2),'close':round(tt('hold')-tt('close'),2),'hold':round(tt('retract')-tt('hold'),2)}}
# audibility windows: time after cue start while env is >6 dB over floor
def audible(ct,floor_ct):
    w=win(m,t0,ct-0.05,4.0); fl=db(rms(win(m,t0,ct-0.7,0.6))); e=env(w,20); thr=10**((fl+6)/20); idx=np.where(e>thr)[0]
    if len(idx)==0: return None
    # last index above thr within contiguous sets (allow 100 ms gaps)
    last=idx[0]; 
    for i in idx[1:]:
        if i-last<=5: last=i
        else: break
    return round((idx[0]*0.02-0.05),2), round(((last+1)*0.02-0.05),2)
out['audible_span_s_from_cue']={k:audible(*v) for k,v in {'stir':(hk('stir',0),0),'close':(hk('close',0),0),'release':(hk('release',0),0),'old_creep':(marks['sfx:creep'],0)}.items()}
# starts in each cue window (doubles check)
def starts_in(ct,w=1.2):
    s=[(a['ct'],a['name'].split('/')[-1],a['rate']) for a in f['starts'] if ct-0.02<=a['ct']<=ct+w and not a['loop']]
    o=[(a['ct'],a['type'],a['f']) for a in f['osc'] if ct-0.02<=a['ct']<=ct+w]
    return {'buffers':s,'osc':o}
out['starts']={k:starts_in(v) for k,v in {'stir':hk('stir',0),'close':hk('close',0),'release':hk('release',0)}.items()}
out['hook_counts']={ph:sum(1 for h in H if h['ph']==ph) for ph in ['stir','close','release']}
out['trans_counts']={st:sum(1 for t in tr if t['st']==st) for st in ['stir','close','hold','retract']}
json.dump(out,open("audio_analysis.json","w"),indent=1,default=float)
for r in rows: print(r)
print('cine',crow)
print({k:v for k,v in out.items() if k not in('rows','cine_rows','starts')})
print(json.dumps(out['starts'],indent=0)[:1500])
# mix.wav: idle grab sequence from 1.5 s before stir to 2.5 s after cooldown start
def wav(path,arr):
    a=np.clip(arr,-1,1); pcm=(a*32767).astype('<i2')
    with wave.open(path,'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
a=int((hk('stir',0)-1.5-t0)*SR); b=int((tt('cool')+2.5-t0)*SR); wav('mix.wav',x[a:b]); out['mix_wav_s']=round((b-a)/SR,1)
wav('mix_full_p7.wav',x)
a=int((hk('stir',1)-1.5-t0)*SR); b=int((hk('release',1)+3.5-t0)*SR); wav('mix_escape_p7.wav',x[a:b])
a=int((fc['hooks'][0]['ct']-1.5-t0c)*SR); b=int((fc['hooks'][1]['ct']+3-t0c)*SR); wav('mix_cutscene_p7.wav',xc[a:b])
# comparison clip: old creep cue then new grab (for the human listen)
print('wav saved', out['mix_wav_s'])
# plot
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig,ax=plt.subplots(2,1,figsize=(13,7),gridspec_kw={'height_ratios':[3,2]})
A=hk('stir',0)-1.5; B=tt('cool')+2.5
seg=m[int((A-t0)*SR):int((B-t0)*SR)]; e=env(seg,20); tx=A+np.arange(len(e))*0.02
ax[0].plot(tx,20*np.log10(e+1e-9),lw=1,color='#444'); ax[0].plot(tx,20*np.log10(env(hp(seg),20)+1e-9),lw=1,color='#c33',label='>150 Hz (phone band)'); ax[0].plot(tx,20*np.log10(e+1e-9),lw=0.8,color='#444',label='full band')
for nm,t,c in [('stir',tt('stir'),'#3a3'),('close',tt('close'),'#d80'),('hold',tt('hold'),'#a0a'),('retract / release cue',tt('retract'),'#06c'),('cooldown',tt('cool'),'#888')]:
    ax[0].axvline(t,color=c,ls='--'); ax[0].text(t+0.03,-20,nm,rotation=90,color=c,fontsize=8,va='top')
ax[0].set_ylim(-90,-15); ax[0].set_ylabel('dBFS (20 ms RMS, mono)'); ax[0].legend(loc='upper right'); ax[0].set_title('56698f6 Pixel 7 portrait: idle grab at the spine oak, master output tap (not Neon-reviewed)')
# old creep vs new stir comparision
for nm,ct,c in [('old creep (c2efc99 stir)',marks['sfx:creep'],'#c33'),('new finger-stir',hk('stir',0),'#3a3'),('new finger-close',hk('close',0),'#d80'),('new finger-release',hk('release',0),'#06c'),('old warn',marks['sfx:warn'],'#888'),('old die',marks['sfx:die'],'#444')]:
    s=win(m,t0,ct-0.1,2.6); ee=env(s,20); ax[1].plot(np.arange(len(ee))*0.02-0.1,20*np.log10(ee+1e-9),label=nm,color=c,lw=1.2)
ax[1].set_xlim(-0.1,2.5); ax[1].set_ylim(-90,-15); ax[1].set_xlabel('s from cue start'); ax[1].set_ylabel('dBFS'); ax[1].legend(ncol=3,fontsize=8); ax[1].grid(alpha=.3)
plt.tight_layout(); plt.savefig('../shots/audio_levels_p7.png',dpi=90)
json.dump(out,open("audio_analysis.json","w"),indent=1,default=float)
