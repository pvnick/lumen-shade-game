# Re-fit of the v7.1 stem model (tools/mix-v71/stems2.py) to a v7.1.x capture (v7.2 copy).  Offsets come from the capture's own AudioBufferSourceNode.start log.
import sys, os, json, wave, subprocess, re, itertools, numpy as np
os.environ['LUMEN_AUDIO_ROOT']='/workspace/lumen-v722-clone/audio'
sys.path.insert(0,'/workspace/lumen-v722-clone/audio/v7/tools/mix-v71')
from lib import *
SR=44100
W0=float(sys.argv[2]) if len(sys.argv)>2 else 5.0       # wav origin (capture time of mix.wav sample 0)
log=json.load(open(sys.argv[3] if len(sys.argv)>3 else 'audio_log.json'))
st={}
for s in log['starts']:
    if s['name'] in ('/audio/music/first-light.mp3','/audio/ambience/first-light.mp3'): st.setdefault(s['name'],[]).append(s['t'])
mus_off=st['/audio/music/first-light.mp3'][0]-W0; amb_off=st['/audio/ambience/first-light.mp3'][0]-W0
print('music loop starts at wav',round(mus_off,3),'amb at',round(amb_off,3))
mix=load(sys.argv[1])
mus=load(R+'music/first-light.mp3'); amb=load(R+'ambience/first-light.mp3')
air=load(R+'ambience/vale.mp3',af='highpass=f=450,lowpass=f=5500'); birds=load(R+'v7/sfx/l1-dawn-birds.mp3')
def psd_bands(x,edges):
    x=x*np.hanning(len(x)); X=np.abs(np.fft.rfft(x))**2/len(x); f=np.fft.rfftfreq(len(x),1/SR)
    return np.array([X[(f>=lo)&(f<hi)].sum() for lo,hi in zip(edges[:-1],edges[1:])])
edges=[150,300,600,1200,2400,4800,9600,16000]
def avg_psd(x,win=SR):
    n=len(x)//win; return sum(psd_bands(x[i*win:(i+1)*win],edges) for i in range(n))/max(n,1)
def loopseg(x,start,dur):
    n=int(dur*SR); idx=(int(start*SR)+np.arange(n))%len(x); return x[idx]
stems={'music':lambda t0,d:avg_psd(loopseg(mus,t0-mus_off,d)),'amb':lambda t0,d:avg_psd(loopseg(amb,t0-amb_off,d)),'air':lambda t0,d:avg_psd(air),'birds':lambda t0,d:avg_psd(birds)}
def fit(t0,d):
    y=avg_psd(mix[int(t0*SR):int((t0+d)*SR)]); names=list(stems); A=np.stack([stems[n](t0,d) for n in names],1); Wt=1/np.maximum(y,1e-30); best=None
    for r in range(1,5):
        for sub in itertools.combinations(range(4),r):
            As=A[:,sub]*Wt[:,None]; sol,_,_,_=np.linalg.lstsq(As,y*Wt,rcond=None)
            if (sol<0).any(): continue
            err=((As@sol-y*Wt)**2).sum()
            if best is None or err<best[0]: best=(err,sub,sol)
    err,sub,sol=best; pred=A[:,sub]@sol
    return {'window':[t0,t0+d],'weights_db':{names[i]:round(10*np.log10(s),1) for i,s in zip(sub,sol)},'fit_err_db_rms':round(float(np.sqrt(np.mean((10*np.log10(pred/y))**2))),2)}
def lufs_I(x):
    pcm=(np.clip(x,-1,1)*32767).astype('<i2')
    with wave.open('_t.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(pcm.tobytes())
    out=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i','_t.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s*(-?[\d.]+) LUFS',out)[-1])
res={}
wins=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}
for label,(t0,d) in wins.items():
    f=fit(t0,d); Wg={k:10**(v/20) for k,v in f['weights_db'].items()}
    segs={'music':loopseg(mus,t0-mus_off,d),'amb':loopseg(amb,t0-amb_off,d),'air':loopseg(air,0,d),'birds':loopseg(birds,0,d)}
    L={k:lufs_I(segs[k]*Wg[k]) for k in Wg}
    tot=sum(segs[k]*Wg[k] for k in Wg); meas=mix[int(t0*SR):int((t0+d)*SR)]
    beds=sum(segs[k]*Wg[k] for k in Wg if k!='music')
    res[label]={'fit':f,'stem_LUFS':{k:round(v,1) for k,v in L.items()},'beds_LUFS':round(lufs_I(beds),1) if any(k!='music' for k in Wg) else None,'sum_LUFS':round(lufs_I(tot),1),'measured_LUFS':round(lufs_I(meas),1)}
    if res[label]['beds_LUFS'] is not None and 'music' in L: res[label]['beds_minus_music_LU']=round(res[label]['beds_LUFS']-L['music'],1)
    print(label); print(json.dumps(res[label]))
json.dump(res,open(os.environ.get('RES','stems3_result.json'),'w'),indent=1)
