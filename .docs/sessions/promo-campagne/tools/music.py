#!/usr/bin/env python3
"""Musique cinématique originale pour la campagne Hexamap.
Synthèse entièrement procédurale (numpy) — aucune œuvre tierce, aucun droit.
Un lit musical par film : drone, nappe, pulsation, cloches, montée finale.
"""
import argparse, math
import numpy as np

SR = 48000

def midi_hz(m): return 440.0 * 2 ** ((m - 69) / 12)

def env_adsr(n, a, d, s, r, sus=0.7):
    a=int(a*SR); d=int(d*SR); r=int(r*SR); s=max(0,n-a-d-r)
    e=np.ones(n,dtype=np.float64)
    if a>0: e[:a]=np.linspace(0,1,a)
    if d>0: e[a:a+d]=np.linspace(1,sus,d)
    e[a+d:a+d+s]=sus
    if r>0: e[n-r:]=np.linspace(sus,0,r)
    return e

def add(buf, sig, at):
    i=int(at*SR); j=min(len(buf), i+len(sig))
    if i<len(buf): buf[i:j]+=sig[:j-i]

def pad_note(freq, dur, amp=1.0, detune=0.0):
    n=int(dur*SR); t=np.arange(n)/SR
    sig=np.zeros(n)
    for h,ha in [(1,1.0),(2,0.5),(3,0.28),(4,0.14),(5,0.07)]:
        f=freq*h*(1+detune)
        if f>SR/2*0.9: continue
        sig+=ha*np.sin(2*np.pi*f*t + h*0.7)
    return sig*amp

def bell(freq,dur,amp=1.0):
    n=int(dur*SR);t=np.arange(n)/SR
    e=np.exp(-t*4.2)
    return amp*(np.sin(2*np.pi*freq*t)+0.5*np.sin(2*np.pi*freq*2.01*t)+0.2*np.sin(2*np.pi*freq*2.99*t))*e

def tick(amp=1.0):
    n=int(0.05*SR); t=np.arange(n)/SR
    noise=np.random.default_rng(3).standard_normal(n)
    # passe-bas simple
    lp=np.zeros(n);a=0.15
    for i in range(1,n): lp[i]=lp[i-1]+a*(noise[i]-lp[i-1])
    return amp*lp*np.exp(-t*60)

def sweep_lp(x, cut):
    y=np.empty_like(x);acc=0.0
    for i in range(len(x)):
        a=1-math.exp(-2*math.pi*max(40.0,float(cut[i]))/SR)
        acc+=a*(x[i]-acc);y[i]=acc
    return y

def reverb(x, decay=0.8, mix=0.28, seed=11):
    rng=np.random.default_rng(seed)
    L=int(decay*SR)
    t=np.arange(L)/SR
    imp=rng.standard_normal(L)*np.exp(-t*3.2)
    # FFT convolution
    n=1
    while n < len(x)+L: n*=2
    X=np.fft.rfft(x,n); H=np.fft.rfft(imp,n)
    wet=np.fft.irfft(X*H,n)[:len(x)]
    wet/= (np.max(np.abs(wet))+1e-9)
    wet*=np.max(np.abs(x))
    return (1-mix)*x + mix*wet

def build(dur, bpm, root, energy, seed=1):
    rng=np.random.default_rng(seed)
    n=int(dur*SR)
    L=np.zeros(n);R=np.zeros(n)
    beat=60.0/bpm
    bar=beat*4

    # progression mineure : i – VI – III – VII
    prog=[0,8,3,10]
    chord_len=bar*2
    t=0.0; ci=0
    # nappes
    while t<dur:
        rel=prog[ci%len(prog)]
        base=root+rel
        tones=[base, base+3, base+7, base+10, base+12]
        seg=min(chord_len+1.4, dur-t+1.0)
        for k,m in enumerate(tones):
            f=midi_hz(m)
            pan=(-0.5+ k/ (len(tones)-1)) if len(tones)>1 else 0
            e=env_adsr(int(seg*SR),0.9,0.6,0.0,1.2,sus=0.55)
            sL=pad_note(f,seg,amp=0.09,detune=+0.0016)*e
            sR=pad_note(f,seg,amp=0.09,detune=-0.0016)*e
            gl=math.cos((pan+1)*math.pi/4); gr=math.sin((pan+1)*math.pi/4)
            add(L, sL*gl, t); add(R, sR*gr, t)
        # grave
        fb=midi_hz(base-12)
        sb=np.sin(2*np.pi*fb*np.arange(int(seg*SR))/SR)*env_adsr(int(seg*SR),0.4,0.3,0.0,0.8,sus=0.6)*0.16
        add(L,sb,t);add(R,sb,t)
        t+=chord_len; ci+=1

    # pulsation / battement
    bt=0.0;i=0
    while bt<dur-0.2:
        amp=0.05+0.05*energy
        s=tick(amp)
        add(L,s,bt);add(R,s,bt)
        # grosse caisse douce sur temps 1
        if i%4==0:
            nn=int(0.36*SR);tt=np.arange(nn)/SR
            k=np.sin(2*np.pi*(58+30*np.exp(-tt*18))*tt)*np.exp(-tt*7)*0.30*(0.6+energy)
            add(L,k,bt);add(R,k,bt)
        bt+=beat;i+=1

    # cloches éparses
    nb=int(dur/ (bar*2))
    for j in range(nb+1):
        at=bar*(2*j)+bar*0.5+rng.random()*0.4
        if at>=dur-0.6: continue
        m=root+12+rng.choice([0,3,7,10,12])
        b=bell(midi_hz(m),2.4,0.05+0.03*rng.random())
        add(L,b,at);add(R,b,at*1.0)

    # montée finale
    rise=max(0.0,dur-3.0)
    rn=int(min(3.0,dur-rise)*SR)
    if rn>0:
        tt=np.arange(rn)/SR
        noise=rng.standard_normal(rn)
        sweep=sweep_lp(noise, 400+6000*(tt/max(tt[-1],1e-6)))
        sweep*= (tt/tt[-1])**2 *0.22
        add(L,sweep,rise);add(R,sweep,rise)
        sh=np.sin(2*np.pi*(midi_hz(root)*2)*(tt/tt[-1])**0.5*2)*0.05*(tt/tt[-1])
        add(L,sh,rise);add(R,sh,rise)

    # réverbération + léger élargissement
    L=reverb(L,0.9,0.30,seed=seed);R=reverb(R,0.9,0.30,seed=seed+1)
    # normalisation douce
    peak=max(np.max(np.abs(L)),np.max(np.abs(R)),1e-9)
    g=0.72/peak
    L*=g;R*=g
    # fondu entrée/sortie
    fi=int(0.35*SR); fo=int(min(1.0,dur)*SR)
    L[:fi]*=np.linspace(0,1,fi);R[:fi]*=np.linspace(0,1,fi)
    L[-fo:]*=np.linspace(1,0,fo);R[-fo:]*=np.linspace(1,0,fo)
    return np.stack([L,R],axis=1)

def write_wav(path,x):
    import wave,struct
    x=np.clip(x,-1,1)
    data=(x*32767).astype('<i2')
    with wave.open(path,'wb') as w:
        w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR)
        w.writeframes(data.tobytes())

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--dur',type=float,required=True)
    ap.add_argument('--bpm',type=float,default=72)
    ap.add_argument('--root',type=int,default=57)
    ap.add_argument('--energy',type=float,default=0.5)
    ap.add_argument('--seed',type=int,default=1)
    ap.add_argument('--out',required=True)
    a=ap.parse_args()
    x=build(a.dur,a.bpm,a.root,a.energy,a.seed)
    write_wav(a.out,x)
    print('écrit',a.out,x.shape,'pic',float(np.max(np.abs(x))))
