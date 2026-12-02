import subprocess,numpy as np
import os
R=os.environ.get('LUMEN_AUDIO_ROOT','/workspace/lumen-audio-main-wt/audio')+'/'   # audio/ of origin/main (the audio branch has no music/ or ambience/ mp3s)
def load(p,sr=44100,af=None,ss=None,t=None):
    cmd=['ffmpeg','-v','error']
    if ss is not None: cmd+=['-ss',str(ss)]
    if t is not None: cmd+=['-t',str(t)]
    cmd+=['-i',p]
    if af: cmd+=['-af',af]
    cmd+=['-f','f32le','-ac','1','-ar',str(sr),'-']
    return np.frombuffer(subprocess.run(cmd,capture_output=True).stdout,dtype=np.float32)
def fftconv(a,b):
    n=len(a)+len(b)-1; N=1<<(n-1).bit_length()
    return np.fft.irfft(np.fft.rfft(a,N)*np.fft.rfft(b,N),N)[:n]
def xcorr(seg,s):
    c=fftconv(seg,s[::-1]); c=c[len(s)-1:len(seg)]
    return c
