import numpy as np, subprocess, json, sys
from scipy.signal import butter, sosfiltfilt
SR=48000
RAW='/workspace/lumen-audio/raw/l1/'
def load(name, ch=2):
    r=subprocess.run(["ffmpeg","-v","error","-i",RAW+name+".raw.mp3","-f","f32le","-ac",str(ch),"-ar",str(SR),"-"],capture_output=True).stdout
    return np.frombuffer(r,dtype=np.float32).reshape(-1,ch).T.copy()
def hp(y,f,o=4): return sosfiltfilt(butter(o,f,'high',fs=SR,output='sos'),y,axis=-1)
def lp(y,f,o=4): return sosfiltfilt(butter(o,f,'low',fs=SR,output='sos'),y,axis=-1)
def loopfix(y,xf):
    n=int(xf*SR); N=y.shape[-1]
    t=np.linspace(0,np.pi/2,n)
    fo,fi=np.cos(t),np.sin(t)
    head=y[...,:n]*fi+y[...,N-n:]*fo
    return np.concatenate([head,y[...,n:N-n]],axis=-1)
def env_db(x,win=0.03):
    n=int(win*SR); m=np.sqrt(np.convolve((x**2),np.ones(n)/n,'same')); return 20*np.log10(m+1e-9)
def write(path,y,br='96k',ch=None):
    y=np.clip(y,-1,1).astype(np.float32)
    raw=y.T.tobytes()
    subprocess.run(["ffmpeg","-y","-v","error","-f","f32le","-ar",str(SR),"-ac",str(y.shape[0]),"-i","-","-ar","48000","-b:a",br,path],input=raw,check=True)
def gate(y,thr_db,rel=0.25,att=0.05,floor=0.12):
    e=env_db(y.mean(0),0.03)
    g=np.clip((e-thr_db)/6.0,0,1); g=floor+(1-floor)*g
    # smooth
    a=np.exp(-1/(att*SR)); r=np.exp(-1/(rel*SR)); out=np.empty_like(g); s=g[0]
    for i,v in enumerate(g):
        c=a if v>s else r; s=c*s+(1-c)*v; out[i]=s
    return y*out
def lufs(path):
    p=subprocess.run(["ffmpeg","-hide_banner","-nostats","-i",path,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr
    I=[l for l in p.splitlines() if 'I:' in l and 'LUFS' in l][-1].split()[1]
    return float(I)
def bands(y):
    m=y.mean(0); S=np.abs(np.fft.rfft(m*np.hanning(len(m))))**2; f=np.fft.rfftfreq(len(m),1/SR); t=S.sum()
    return {k:round(S[(f>=a)&(f<b)].sum()/t*100,1) for k,(a,b) in {'<150':(0,150),'150-400':(150,400),'400-1k':(400,1000),'1-2.5k':(1000,2500),'2.5-6k':(2500,6000),'>6k':(6000,24000)}.items()}
def seam(y):
    # jump at wrap vs typical sample diff
    d=np.abs(y[...,0]-y[...,-1]).max(); typ=np.abs(np.diff(y,axis=-1)).mean()
    return float(d), float(typ)
if __name__=='__main__':
    OUT=sys.argv[1]
    rep={}
    # birds
    y=load('l1-dawn-birds'); y=hp(y,1600); y=lp(y,9500)
    e=env_db(y.mean(0)); thr=np.percentile(e,50)+8
    y=gate(y,thr)
    y=loopfix(y,2.0)
    pk=np.abs(y).max(); y=y*(10**(-4/20)/pk)
    write(OUT+'/l1-dawn-birds.mp3',y); rep['l1-dawn-birds']={'dur':y.shape[-1]/SR,'gate_thr_db':float(thr),'lufs':lufs(OUT+'/l1-dawn-birds.mp3'),'bands':bands(y),'seam':seam(y)}
    # dread bed
    y=load('l1-dread-bed',1); y=hp(y,200); y=loopfix(y,1.5)
    pk=np.abs(y).max(); y=y*(10**(-3/20)/pk)
    write(OUT+'/l1-dread-bed.mp3',y); rep['l1-dread-bed']={'dur':y.shape[-1]/SR,'lufs':lufs(OUT+'/l1-dread-bed.mp3'),'bands':bands(y),'seam':seam(y)}
    # shadow sweep
    y=load('l1-shadow-sweep',1); y=hp(y,220); y=lp(y,3200)
    n=int(.08*SR); y[...,:n]*=np.linspace(0,1,n); y[...,-n:]*=np.linspace(1,0,n)
    pk=np.abs(y).max(); y=y*(10**(-3.5/20)/pk)
    write(OUT+'/l1-shadow-sweep.mp3',y,'96k'); rep['l1-shadow-sweep']={'dur':y.shape[-1]/SR,'lufs':lufs(OUT+'/l1-shadow-sweep.mp3'),'bands':bands(y)}
    print(json.dumps(rep,indent=1))
    json.dump(rep,open(OUT+'/pp-report.json','w'),indent=1)
