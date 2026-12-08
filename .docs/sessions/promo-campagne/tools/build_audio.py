#!/usr/bin/env python3
"""Bande-son v2 : la voix commande. Musique et bruitages sont duckés sous chaque
phrase par compression de chaîne latérale, puis l'ensemble est normalisé à −14 LUFS."""
import subprocess, sys, os

FILMS = {
 '1': dict(dur=28.0, music='f1',
   vo=[('l1',0.9,'l1'),('l2',4.7,'l2'),('l3',8.0,'l3'),('l4',11.8,'l4'),('l5',18.0,'l5'),('sig',22.4,'s_yvette')],
   sfx=[('whoosh',0.15,0.30),('scratch',12.0,0.32),('shimmer',15.95,0.30),('impact',16.05,0.32),('whoosh',21.8,0.30)]),
 '2': dict(dur=24.0, music='f2',
   vo=[('l1',0.8,'l1'),('l2',4.0,'l2'),('l3',6.6,'l3'),('l4',10.6,'l4'),('l5',14.2,'l5'),('sig',18.0,'s_yves')],
   sfx=[('whoosh',0.15,0.30),('stamp',3.95,0.32),('stamp',6.65,0.28),('impact',10.6,0.32),('whoosh',18.0,0.30)]),
 '3': dict(dur=26.0, music='f3',
   vo=[('l1',0.6,'l1'),('l2',6.2,'l2'),('l3',8.4,'l3'),('l4',11.4,'l4'),('l5',14.4,'l5'),('l6',17.4,'l6'),('sig',21.2,'s_yves')],
   sfx=[('tick',0.9,0.36),('tick',2.0,0.36),('tick',3.2,0.36),('tick',4.4,0.36),
        ('whoosh',6.2,0.30),('riser',8.4,0.24),('impact',10.5,0.32),
        ('tick',17.5,0.32),('tick',18.4,0.32),('tick',19.3,0.32),('whoosh',21.2,0.30)]),
 '4': dict(dur=23.5, music='f4',
   vo=[('l1',0.7,'l1'),('l2',3.7,'l2'),('l3',8.1,'l3'),('l4',10.6,'l4'),('l5',14.6,'l5'),('sig',17.2,'s_yvette')],
   sfx=[('whoosh',0.15,0.30),('impact',7.9,0.28),('riser',10.4,0.24),('shimmer',13.8,0.30),('whoosh',17.2,0.30)]),
}

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print('STDERR:', r.stderr[-1800:]); raise SystemExit(1)

def build(fid):
    p = FILMS[fid]; dur = p['dur']
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.makedirs(os.path.join(root,'audio','mix'), exist_ok=True)
    inputs = ['-i', os.path.join(root,'audio','music',p['music']+'.wav')]
    flt = []; idx = 1; vo_labels = []
    for key, t, fn in p['vo']:
        name = f"f{fid}_{key}" if key.startswith('l') else fn
        inputs += ['-i', os.path.join(root,'audio','vo',name+'.mp3')]
        ms = int(round(t*1000)); lab = f'vo{key}'
        flt.append(f'[{idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,'
                   f'adelay={ms}|{ms}[{lab}]')
        vo_labels.append(f'[{lab}]'); idx += 1
    # bus voix : léger nettoyage + compression, puis silence jusqu'à la fin
    flt.append(''.join(vo_labels) + f'amix=inputs={len(vo_labels)}:normalize=0,'
               f'highpass=f=90,acompressor=threshold=-18dB:ratio=3:attack=6:release=160,'
               f'volume=1.15,apad=whole_dur={dur}[vo]')
    flt.append('[vo]asplit=3[vod][vof][vom]')

    # musique, duckée par la voix
    flt.append('[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=0.42[mus]')
    flt.append('[mus][vod]sidechaincompress=threshold=0.015:ratio=14:attack=6:release=260[musd]')

    # bruitages, duckés eux aussi par la voix
    sfx_labels = []
    for name, t, vol in p['sfx']:
        inputs += ['-i', os.path.join(root,'audio','sfx',name+'.wav')]
        ms = int(round(t*1000)); lab = f's{idx}'
        flt.append(f'[{idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,'
                   f'volume={vol},adelay={ms}|{ms}[{lab}]')
        sfx_labels.append(f'[{lab}]'); idx += 1
    flt.append(''.join(sfx_labels) + f'amix=inputs={len(sfx_labels)}:normalize=0,'
               f'apad=whole_dur={dur}[sfx]')
    flt.append('[sfx][vof]sidechaincompress=threshold=0.012:ratio=14:attack=4:release=160[sfxd]')

    flt.append('[musd][vom][sfxd]amix=inputs=3:normalize=0[pre]')
    flt.append('[pre]loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.97[out]')

    out = os.path.join(root,'audio','mix',f'f{fid}.wav')
    cmd = ['ffmpeg','-y','-hide_banner','-loglevel','warning'] + inputs + [
        '-filter_complex',';'.join(flt),'-map','[out]','-ar','48000','-ac','2',
        '-c:a','pcm_s16le','-t',str(dur),out]
    run(cmd); print('mixé', out)

if __name__ == '__main__':
    if len(sys.argv) > 1: build(sys.argv[1])
    else:
        for fid in FILMS: build(fid)
