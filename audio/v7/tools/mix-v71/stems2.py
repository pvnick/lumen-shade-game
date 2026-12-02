import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import wave, subprocess, re, json
import os; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'stems.py')).read().split("for t0,d in")[0])   # reuse loaders + fit()
def lufs_I(x):
    pcm=(np.clip(x,-1,1)*32767).astype('<i2')
    with wave.open('_t.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(pcm.tobytes())
    out=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i','_t.wav','-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'I:\s*(-?[\d.]+) LUFS',out)[-1])
res={}
for label,(t0,d) in {'rest at Dawn Shrine (wav 2.6-5.4 s)':(2.6,2.8),'walking in sun (wav 16.5-20.5 s)':(16.5,4.0)}.items():
    f=fit(t0,d); W={k:10**(v/20) for k,v in f['weights_db'].items()}   # power dB -> amplitude
    # weights_db are power gains on band energy (10log) => amplitude = 10^(db/20)
    segs={'music':loopseg(mus,t0-0.379,d),'amb':loopseg(amb,t0-0.318,d),'air':loopseg(air,0,d),'birds':loopseg(birds,0,d)}
    L={k:lufs_I(segs[k]*W[k]) for k in W}
    tot=sum(segs[k]*W[k] for k in W); meas=mix[int(t0*SR):int((t0+d)*SR)]
    res[label]={'fit':f,'stem_LUFS':{k:round(v,1) for k,v in L.items()},'sum_LUFS':round(lufs_I(tot),1),'measured_LUFS':round(lufs_I(meas),1)}
    print(label); print(json.dumps(res[label]))
