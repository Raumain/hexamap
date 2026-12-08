#!/usr/bin/env python3
"""Génère un fichier .srt par film à partir des temps de voix off."""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DUR = {}
for line in open(os.path.join(ROOT, 'audio', 'vo', 'durations.tsv')):
    parts = line.split()
    if len(parts) == 2:
        DUR[parts[0]] = float(parts[1])

FILMS = {
 '1': [('l1',0.9,'Ta rue existe depuis 1823.'),
       ('l2',4.7,'Des millions de personnes y sont passées.'),
       ('l3',8.0,'Mais sais-tu à quel point elle est rare ?'),
       ('l4',11.8,'Hexamap collectionne les vraies rues, les vrais villages et les vrais départements de France.'),
       ('l5',18.0,'Gratte un ticket. Découvre ta rue.'),
       ('sig',22.4,'Hexamap. Gratuit, dans ton navigateur.')],
 '2': [('l1',0.8,'Ce village compte huit cents habitants.'),
       ('l2',4.0,'Sa rue vaut trois mille points.'),
       ('l3',6.6,'À Paris, la rue la plus banale en vaut moins de mille.'),
       ('l4',10.6,'Pour les rues, la rareté est inversée.'),
       ('l5',14.2,'Plus une rue est unique, plus elle vaut cher.'),
       ('sig',18.0,'Hexamap. Gratuit, dans ton navigateur.')],
 '3': [('l1',0.6,'Région. Département. Commune. Rue.'),
       ('l2',6.2,'Aligne les quatre.'),
       ('l3',8.4,'Ton tableau vaut cinq fois plus.'),
       ('l4',11.4,'C’est le combo parfait d’Hexamap.'),
       ('l5',14.4,'Compose le tableau au plus haut score.'),
       ('l6',17.4,'Classe-toi, gagne des récompenses et bats tes amis.'),
       ('sig',21.2,'Hexamap. Gratuit, dans ton navigateur.')],
 '4': [('l1',0.7,'Trente-quatre mille neuf cents communes.'),
       ('l2',3.7,'Dix-huit régions. Cent un départements.'),
       ('l3',8.1,'Une seule France.'),
       ('l4',10.6,'Chaque lieu que tu collectionnes s’allume sur ta carte.'),
       ('l5',14.6,'Jusqu’où iras-tu ?'),
       ('sig',17.2,'Hexamap. Gratuit, dans ton navigateur.')],
}

def ts(s):
    h=int(s//3600); m=int((s%3600)//60); sec=int(s%60); ms=int(round((s-int(s))*1000))
    if ms==1000: sec+=1; ms=0
    return f'{h:02d}:{m:02d}:{sec:02d},{ms:03d}'

os.makedirs(os.path.join(ROOT,'subtitles'),exist_ok=True)
for fid,lines in FILMS.items():
    out=[]
    for i,(key,start,text) in enumerate(lines):
        name = f'f{fid}_{key}' if key.startswith('l') else ('s_yvette' if fid in '14' else 's_yves')
        end = start + DUR.get(name,1.6) - 0.05
        out.append(f'{i+1}\n{ts(start)} --> {ts(end)}\n{text}\n')
    path=os.path.join(ROOT,'subtitles',f'hexamap-0{fid}.srt')
    open(path,'w').write('\n'.join(out))
    print('srt',path)
