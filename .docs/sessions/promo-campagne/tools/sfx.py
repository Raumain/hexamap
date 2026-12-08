#!/usr/bin/env python3
"""Sound design procédural pour la campagne Hexamap."""
import math, wave
import numpy as np
SR=48000

def write(path,x):
    x=np.clip(x,-1,1)
    if x.ndim==1: x=np.stack([x,x],axis=1)
    data=(x*32767).astype('<i2')
    with wave.open(path,'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(data.tobytes())

def lp(x,cut):
    y=np.empty_like(x);acc=0.0
    for i in range(len(x)):
        a=1-math.exp(-2*math.pi*max(40.0,float(cut[i]))/SR);acc+=a*(x[i]-acc);y[i]=acc
    return y

def env(n,a,d):
    a=max(1,int(a*SR));d=max(1,int(d*SR));e=np.ones(n)
    e[:a]=np.linspace(0,1,a)
    if d<n: e[-d:]*=np.linspace(1,0,d)
    return e

def whoosh(dur=0.9,seed=1):
    n=int(dur*SR);rng=np.random.default_rng(seed);x=rng.standard_normal(n)
    tt=np.linspace(0,1,n);cut=300+5000*np.sin(np.pi*tt)**2
    x=lp(x,cut);x*=np.sin(np.pi*tt)**1.5
    pan=np.linspace(-0.6,0.6,n)
    L=x*(0.5-0.5*pan);R=x*(0.5+0.5*pan)
    return np.stack([L,R],1)*0.7

def impact(dur=1.1,seed=2):
    n=int(dur*SR);tt=np.arange(n)/SR
    boom=np.sin(2*np.pi*(46+40*np.exp(-tt*20))*tt)*np.exp(-tt*4.5)
    rng=np.random.default_rng(seed);click=rng.standard_normal(n)*np.exp(-tt*60)*0.5
    x=boom*0.9+click
    return np.stack([x,x],1)*0.85

def stamp(dur=0.26):
    n=int(dur*SR);tt=np.arange(n)/SR
    th=np.sin(2*np.pi*80*tt)*np.exp(-tt*22)
    rng=np.random.default_rng(7);c=rng.standard_normal(n)*np.exp(-tt*90)*0.6
    x=th*0.8+c
    return np.stack([x,x],1)*0.7

def tick():
    n=int(0.05*SR);tt=np.arange(n)/SR;rng=np.random.default_rng(9)
    x=rng.standard_normal(n)*np.exp(-tt*180)
    x=lp(x,np.full(n,7000.))
    return np.stack([x,x],1)*0.6

def scratch(dur=3.7,seed=4):
    n=int(dur*SR);rng=np.random.default_rng(seed)
    x=rng.standard_normal(n)
    x=lp(x,1200+900*np.sin(np.arange(n)/SR*3))
    tt=np.linspace(0,1,n)
    inten=np.clip(np.sin(np.pi*tt),0,1)**0.6
    grain=0.55+0.45*np.abs(np.sin(2*np.pi*tt*7+rng.random()*6))
    x*=inten*grain
    return np.stack([x,x],1)*0.55

def shimmer(dur=1.8):
    n=int(dur*SR);tt=np.arange(n)/SR;e=np.exp(-tt*2.2)
    x=(np.sin(2*np.pi*880*tt)+0.6*np.sin(2*np.pi*1320*tt)+0.4*np.sin(2*np.pi*1760*tt))*e
    return np.stack([x,x],1)*0.35

def riser(dur=2.4,seed=5):
    n=int(dur*SR);rng=np.random.default_rng(seed);tt=np.linspace(0,1,n)
    x=rng.standard_normal(n);x=lp(x,300+7000*tt**2)
    x*=tt**2*0.8
    return np.stack([x,x],1)*0.7

if __name__=='__main__':
    import sys,os
    out=sys.argv[1] if len(sys.argv)>1 else 'audio/sfx'
    os.makedirs(out,exist_ok=True)
    for name,sig in [('whoosh',whoosh()),('impact',impact()),('stamp',stamp()),
                     ('tick',tick()),('scratch',scratch()),('shimmer',shimmer()),('riser',riser())]:
        write(os.path.join(out,name+'.wav'),sig);print('sfx',name)
