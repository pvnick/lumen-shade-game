import numpy as np, subprocess, wave, sys
SR=44100; D=3.3
t=np.arange(int(SR*D))/SR
f0=261.63
# [ratio, amp, decay_s]  hand-tuned church-bell partials (hum, prime, tierce, quint, nominal ...)
P=[(0.5,0.30,2.8),(1.0,1.00,2.4),(1.19,0.78,1.9),(1.5,0.34,1.5),(2.0,0.60,1.3),(2.51,0.28,0.9),(3.0,0.22,0.7),(4.07,0.12,0.5),(5.4,0.06,0.3)]
x=np.zeros_like(t)
rng=np.random.default_rng(7)
for r,a,dc in P:
    f=f0*r
    env=np.exp(-t/dc)*(1-np.exp(-t/0.004))        # 4 ms strike
    x+=a*env*np.sin(2*np.pi*f*t+rng.uniform(0,6.28))
    if r in (1.0,2.0):                               # slow beating shimmer
        x+=0.35*a*env*np.sin(2*np.pi*(f+0.9)*t+rng.uniform(0,6.28))
# strike: short band-limited noise tick (clapper), 2-4 kHz
n=rng.standard_normal(len(t))*np.exp(-t/0.012)
spec=np.fft.rfft(n); fr=np.fft.rfftfreq(len(n),1/SR); spec[(fr<1800)|(fr>4500)]=0; n=np.fft.irfft(spec,len(n))
x+=0.45*n/np.abs(n).max()
# fade tail
fade=np.clip((D-t)/0.5,0,1); x*=fade
x=x/np.abs(x).max()*0.89   # -1 dBFS
pcm=(x*32767).astype('<i2')
import os; OUT=os.environ.get('OUT','.')
with wave.open(OUT+'/bell.wav','wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
subprocess.run(['ffmpeg','-y','-v','error','-i',OUT+'/bell.wav','-codec:a','libmp3lame','-b:a','64k','-ar','44100',OUT+'/bell.mp3'],check=True)
