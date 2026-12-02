import numpy as np, subprocess, re, sys
y=np.fromfile('/workspace/lumen-audio/v7-test/l1-out/l1.f32',dtype=np.float32); SR=48000
def lufs(x):
    open('/tmp/seg.f32','wb').write(x.tobytes())
    r=subprocess.run("ffmpeg -nostats -v verbose -f f32le -ar 48000 -ac 1 -i /tmp/seg.f32 -af ebur128=framelog=verbose:peak=true -f null - 2>&1",shell=True,capture_output=True,text=True).stdout
    Ms=[float(v) for v in re.findall(r'M:\s*(-?[0-9.]+)\s+S:',r) if float(v)>-80]; I=re.findall(r'I:\s+(-?[0-9.]+) LUFS',r)
    return (max(Ms) if Ms else -99, float(I[-1]) if I else -99)
def bands(x):
    S=np.abs(np.fft.rfft(x*np.hanning(len(x))))**2; f=np.fft.rfftfreq(len(x),1/SR); t=S.sum()+1e-20
    return "<150 %.1f%% 150-400 %.0f%% 400-1k %.0f%% 1-2.5k %.0f%% >2.5k %.0f%%"%tuple(S[(f>=a)&(f<b)].sum()/t*100 for a,b in [(0,150),(150,400),(400,1000),(1000,2500),(2500,24000)])
for name,a,b in [('act1 birds+air',1,9),('post b3 (t=14-19)',14,19),('b4 .65 (24-27)',24,27),('b5 .9 (31-36)',31,36),('resolve bloom (36-39)',36,39),('trace after (44-49)',44,49)]:
    x=y[int(a*SR):int(b*SR)]; M,I=lufs(x); print(f"{name:26s} M {M:6.1f} I {I:6.1f} peak {20*np.log10(np.abs(x).max()+1e-9):6.1f}  {bands(x)}")
