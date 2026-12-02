import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import itertools, json
SR=44100
import sys
mix=load(sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.wav') else 'mix.wav')   # playtest/v71/audio/mix.wav
def psd_bands(x, edges):
    x=x*np.hanning(len(x)); X=np.abs(np.fft.rfft(x))**2/len(x)
    f=np.fft.rfftfreq(len(x),1/SR)
    return np.array([X[(f>=lo)&(f<hi)].sum() for lo,hi in zip(edges[:-1],edges[1:])])
edges=[150,300,600,1200,2400,4800,9600,16000]
def avg_psd(x,win=SR):
    n=len(x)//win
    return sum(psd_bands(x[i*win:(i+1)*win],edges) for i in range(n))/max(n,1)
mus=load(R+'music/first-light.mp3'); amb=load(R+'ambience/first-light.mp3')
air=load(R+'ambience/vale.mp3',af='highpass=f=450,lowpass=f=5500'); birds=load(R+'v7/sfx/l1-dawn-birds.mp3')
def loopseg(x,start,dur): 
    n=int(dur*SR); idx=(int(start*SR)+np.arange(n))%len(x); return x[idx]
stems={'music':lambda t0,d:avg_psd(loopseg(mus,t0-0.379,d)),'amb':lambda t0,d:avg_psd(loopseg(amb,t0-0.318,d)),
       'air':lambda t0,d:avg_psd(air),'birds':lambda t0,d:avg_psd(birds)}
def fit(t0,d):
    y=avg_psd(mix[int(t0*SR):int((t0+d)*SR)])
    names=list(stems); A=np.stack([stems[n](t0,d) for n in names],1)
    # weighted by 1/y (log-ish fit)
    W=1/np.maximum(y,1e-30)
    best=None
    for r in range(1,5):
        for sub in itertools.combinations(range(4),r):
            Asub=A[:,sub]*W[:,None]; sol,res,_,_=np.linalg.lstsq(Asub,y*W,rcond=None)
            if (sol<0).any(): continue
            err=((Asub@sol-y*W)**2).sum()
            if best is None or err<best[0]: best=(err,sub,sol)
    err,sub,sol=best
    pred=A[:,sub]@sol
    out={'window':[t0,t0+d],'weights_db':{names[i]:round(10*np.log10(s),1) for i,s in zip(sub,sol)},'fit_err_db_rms':round(float(np.sqrt(np.mean((10*np.log10(pred/y))**2))),2)}
    # band levels of components in total
    tot=y.sum()
    out['share_pct']={names[i]:round(100*float((A[:,i]*s).sum()/pred.sum()),1) for i,s in zip(sub,sol)}
    return out
for t0,d in [(2.6,2.8),(3.5,2.5),(9.5,2.0),(12.0,3.0),(16.5,4.0)]:
    print(json.dumps(fit(t0,d)))
