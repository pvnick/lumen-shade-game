# Waveform / gain timeline / SFX starts for an audio.mjs run (arg: run dir with mix.wav + audio_log.json)
import numpy as np, wave, json, sys
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
D=sys.argv[1]
w=wave.open(D+'/mix.wav'); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
d=json.load(open(D+'/audio_log.json')); t0=d['recT0']; t=np.arange(len(x))/sr+t0
fig,ax=plt.subplots(3,1,figsize=(18,10),sharex=True)
win=2400; r=np.sqrt(np.convolve(x**2,np.ones(win)/win,'same'))[::480]; tt=t[::480]
ax[0].plot(tt,20*np.log10(r+1e-6),lw=0.6); ax[0].set_ylabel('mix RMS dBFS (50 ms)'); ax[0].set_ylim(-80,0)
for m in d['marks']:
    for a in ax: a.axvline(m['t'],color='r',lw=0.5,alpha=0.5)
    ax[0].text(m['t'],-3,m['m'][:20],rotation=90,fontsize=7,va='top')
for s in d['starts']:
    if not s['loop']: ax[1].plot([s['t']],[0],'|',ms=20); ax[1].text(s['t'],0.3,s['name'].replace('sfx/','').replace('.mp3','')+' ['+str(s['surf'])+']',rotation=90,fontsize=6,va='bottom')
ax[1].set_ylim(-1,4); ax[1].set_ylabel('SFX starts [surface]')
G=d['gains']; tg=[g['t'] for g in G]
for k in sorted(set(k for g in G for k in (g['day'] or {}))): ax[2].plot(tg,[(g['day'] or {}).get(k,np.nan) for g in G],label='day:'+k,lw=1)
for k in sorted(set(k for g in G for k in (g['amb'] or {}))): ax[2].plot(tg,[(g['amb'] or {}).get(k,np.nan) for g in G],'--',label='amb:'+k,lw=0.8)
ax[2].plot(tg,[g['lv']['master'] for g in G],'k:',label='master'); ax[2].legend(fontsize=6,ncol=4); ax[2].set_ylabel('gains'); ax[2].set_xlabel('AudioContext time (s)')
plt.tight_layout(); plt.savefig(D+'/audio_timeline.png',dpi=80)
m=[g for g in G if 265<=g['t']<=277]
if m:
    fig,ax=plt.subplots(1,1,figsize=(12,4))
    for k in sorted(set(k for g in m for k in (g['day'] or {}))): ax.plot([g['t'] for g in m],[(g['day'] or {}).get(k,np.nan) for g in m],label='day:'+k)
    for k in sorted(set(k for g in m for k in (g['amb'] or {}))): ax.plot([g['t'] for g in m],[(g['amb'] or {}).get(k,np.nan) for g in m],'--',label='amb:'+k)
    ax.legend(fontsize=7); ax.set_title('rapid world switch 1 -> 3 -> 5 -> 2 at 300 ms intervals'); plt.tight_layout(); plt.savefig(D+'/audio_rapid_switch.png',dpi=90)
print('ok')
