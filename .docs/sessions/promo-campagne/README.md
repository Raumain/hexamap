# Hexamap — Campagne « Ta place sur la carte »

**Série de 4 films verticaux · 1080 × 1920 · 30 i/s · H.264 High · français**
Voix off neurale · musique originale · sound design · sous-titres.
Livrés dans `out/`, vignettes dans `covers/`, sous-titres dans `subtitles/`.

---

## 1. L'idée directrice

Hexamap n'est pas un jeu de hasard de plus : c'est **la France réelle, transformée en
collection**. Chaque rue, chaque village, chaque département existe, a une histoire, et
— c'est le renversement — **une rue unique vaut plus cher qu'une rue banale**.

La campagne ne vend pas des « cartes ». Elle vend un **frisson de reconnaissance** :
« ce lieu que je connais, que je traverse, que j'habite — et si je le collectionnais ? »

Quatre angles, quatre films, une seule progression narrative :

1. **L'attachement** — « Ta rue existe depuis 1823. Mais sais-tu à quel point elle est rare ? »
2. **La révélation** — « Ce village de 800 habitants bat Paris… pour ses rues. »
3. **La maîtrise** — « Compose le tableau au plus haut score, classe-toi, gagne, bats tes amis. »
4. **L'ampleur** — « 34 900 communes, 18 régions, 101 départements. Une seule France. »

Le style est celui du **Cabinet de cartographie** (`DESIGN_SYSTEM.md` v4) : pièce
vert-noir, lumière chaude tombée du haut, vélin, laiton, cire, gravures.

---

## 2. Les quatre films

| # | Film | Durée | Accroche | Promesse | Dispositif visuel | Fichier |
| :-: | :--- | ---: | :--- | :--- | :--- | :--- |
| 1 | **Ta rue** | 28 s | « Ta rue existe depuis 1823. » | Mais sais-tu à quel point elle est rare ? | Rue en pose longue → planche grattée → révélation | `out/hexamap-01-ta-rue-1080x1920.mp4` |
| 2 | **Le village qui bat Paris** | 24 s | « Ce village compte 800 habitants. » | La rareté inversée — **pour les rues** | Duel de deux rues, 3 000 pts contre 670 | `out/hexamap-02-le-village-qui-bat-paris-1080x1920.mp4` |
| 3 | **Le combo** | 26 s | « Région. Département. Commune. Rue. » | Le plus haut score : classement, récompenses, amis | Quatre planches, alignement, ×5 | `out/hexamap-03-le-combo-1080x1920.mp4` |
| 4 | **La collection** | 23,5 s | « 34 900 communes. » | Chaque lieu collecté s'allume sur ta carte | Vraie carte de France (96 départements) qui se dore | `out/hexamap-04-la-collection-1080x1920.mp4` |

### Scripts voix off (verbatim)

**Film 1 — voix chaude (Yvette)**
> Ta rue existe depuis 1823. Des millions de personnes y sont passées. Mais sais-tu à quel
> point elle est rare ? Hexamap collectionne les vraies rues, les vrais villages et les
> vrais départements de France. Gratte un ticket. Découvre ta rue. Hexamap. Gratuit,
> dans ton navigateur.

**Film 2 — voix mordante (Yves)**
> Ce village compte huit cents habitants. Sa rue vaut trois mille points. À Paris, la rue
> la plus banale en vaut moins de mille. Pour les rues, la rareté est inversée. Plus une
> rue est unique, plus elle vaut cher. Hexamap. Gratuit, dans ton navigateur.

**Film 3 — voix énergique (Yves)**
> Région. Département. Commune. Rue. Aligne les quatre. Ton tableau vaut cinq fois plus.
> C'est le combo parfait d'Hexamap. Compose le tableau au plus haut score. Classe-toi,
> gagne des récompenses et bats tes amis. Hexamap. Gratuit, dans ton navigateur.

**Film 4 — voix ample (Yvette)**
> Trente-quatre mille neuf cents communes. Dix-huit régions. Cent un départements. Une
> seule France. Chaque lieu que tu collectionnes s'allume sur ta carte. Jusqu'où iras-tu ?
> Hexamap. Gratuit, dans ton navigateur.

### Exactitude produit

- **Le film 2 ne parle que des rues.** La rareté inversée est une mécanique **des rues**
  (nombre de communes où la rue existe). Une **commune** suit sa population, une **région**
  ou un **département** suit son édition de rareté ; le film ne prétend rien d'autre, et
  l'écran l'écrit noir sur blanc : « Rareté inversée — les rues uniquement ».
- **Le film 4 ne montre ni ne nomme les rues.** L'Atlas n'affiche que régions,
  départements et communes : les compteurs et la ligne de statistiques s'y limitent.
- Tous les scores respectent le barème (`.docs/01-architecture.md` §2.2 / §2.4) :
  rue présente dans **1** commune → **3 000 pts** (Mythique) ; dans **3 000** communes →
  **670 pts** (Commune) ; tableau Bretagne (2 000) + Finistère (1 250) + Quimper (2 303) +
  rue (1 500) = **7 053**, ×5 = **35 265 pts**.

---

## 3. Direction artistique

- **Matières** : pièce `#0c1210`, vélin `#efe7d7`, laiton `#c6a15b`, cire `#8e3b2e`.
- **Typographie** : Fraunces (titres), Instrument Sans (textes), JetBrains Mono (chiffres,
  étiquettes). Polices auto-hébergées du jeu.
- **Planches** : reproduites du composant `Card` — quatre gravures (topographique, écu, vue
  de village, spécimen typographique), cadre métallique selon la rareté, sceau de cire à
  l'initiale du palier, score en Fraunces tabulaire.
- **Mouvement** : lent et cher. Entrées `outExpo` (~500–900 ms), révélations `backOut`,
  aucune animation qui rebondit. Grain fixe, poussière déterministe, lumière qui respire.
- **Cadre** : 1080 × 1920, contenu utile entre 120 et 1 560 px ; le bas (210 px) est laissé
  libre pour l'interface des plateformes.

---

## 4. Identité sonore — la voix commande

- **Voix off** : synthèse neurale française de qualité studio — `fr-FR-YvetteNeural`
  (chaleur, films 1 et 4) et `fr-FR-YvesNeural` (mordant, films 2 et 3).
- **Priorité de la voix** : la voix est égalisée (coupe-bas 85 Hz, +3 dB à 2,6 kHz) et
  compressée, puis **la musique et les bruitages sont duckés sous chaque phrase** par
  compression de chaîne latérale. Un bruitage ne passe jamais devant un mot.
- **Musique** : composée pour la campagne, entièrement procédurale (synthèse additive,
  réverbération par convolution, montée finale). Quatre lits distincts — chaud (F1), tendu
  (F2), moteur (F3), ample (F4). **Aucun droit tiers.**
- **Sound design** : whoosh, grattage granulaire, sceaux, ticks de pose, riser, impact ;
  tous placés **sous** le niveau de la voix et duckés avec elle.
- **Niveau** : normalisé à **−14 LUFS**, pic ≤ −1 dBTP (standard des plateformes).

---

## 5. Spécifications techniques

| Paramètre | Valeur |
| :--- | :--- |
| Conteneur | MP4, `+faststart` |
| Vidéo | H.264 High, 1080 × 1920, 30 i/s, yuv420p, BT.709, CRF 17 |
| Audio | AAC-LC, 48 kHz, stéréo, 192 kb/s |
| Durées | 28,0 s · 24,0 s · 26,0 s · 23,5 s |
| Sous-titres | `subtitles/hexamap-0N.srt` (français) |

Compatibles TikTok, Instagram Reels, YouTube Shorts et LinkedIn (format vertical).

---

## 6. Copies sociales

**Film 1 — Ta rue**
> Ta rue existe depuis 1823. Mais sais-tu à quel point elle est rare ? 👁️
> Hexamap collectionne les vraies rues, villages et départements de France.
> Gratuit, dans ton navigateur. → hexamap.fr
> #Hexamap #France #Collection #JeuVideo #Patrimoine #Carte

**Film 2 — Le village qui bat Paris**
> Ce village de 800 habitants bat Paris. Pour ses rues. 🏘️
> Sur Hexamap, une rue unique vaut 3 000 points ; la rue la plus banale de Paris, moins de
> 1 000. La rareté inversée ne s'applique qu'aux rues — et c'est vrai. → hexamap.fr
> #Hexamap #Insolite #Geographie #Jeu #France

**Film 3 — Le combo**
> Région + Département + Commune + Rue = ×5. 🧭
> Compose le tableau au plus haut score, grimpe au classement, gagne des récompenses et
> bats tes amis. → hexamap.fr
> #Hexamap #Gaming #Strategie #Classement #Collection

**Film 4 — La collection**
> 34 900 communes. 18 régions. 101 départements. Une seule France. 🇫🇷
> Chaque lieu que tu collectionnes s'allume sur ta carte. Jusqu'où iras-tu ?
> → hexamap.fr
> #Hexamap #Atlas #Collection #France #Carte

**Bio / lien** : `Hexamap — Collectionnez la France, un lieu à la fois. Gratuit, sans
téléchargement. → hexamap.fr`

---

## 7. Calendrier de lancement (7 jours)

| Jour | Plateforme | Film | Angle |
| :--- | :--- | :--- | :--- |
| J1 | TikTok + Reels | 1 – Ta rue | Émotion, attachement territorial |
| J2 | Shorts | 2 – Le village qui bat Paris | Surprise, contrarian |
| J3 | TikTok | 3 – Le combo | Gaming, classement, récompenses |
| J4 | Reels + Shorts | 4 – La collection | Ampleur, fierté |
| J5 | TikTok | 1 (recut 15 s) | Retargeting, hook raccourci |
| J6 | Reels | 2 (recut 15 s) | Preuve sociale, commentaires |
| J7 | Toutes | 3 ou 4 | Best performer en boost |

Chaque vidéo est publiée **avec ses sous-titres** et un **commentaire épinglé** rappelant
le lien. Le lien est en bio ; l'URL à l'écran reste `hexamap.fr`.

---

## 8. Régénérer

```sh
cd .docs/sessions/promo-campagne

# 1. Voix off (edge-tts, réseau requis)
./tools/vo.sh && ./tools/vo2.sh

# 2. Musique + sound design (numpy via uv)
uv run --with numpy python3 tools/music.py --dur 28 --bpm 70 --root 57 --energy .35 --seed 1 --out audio/music/f1.wav
uv run --with numpy python3 tools/sfx.py audio/sfx

# 3. Mix (voix prioritaire, musique et sfx duckés, −14 LUFS)
python3 tools/build_audio.py 1

# 4. Images (Chromium Playwright)
NODE_PATH=/tmp/opencode/hexamap-promo/node_modules node tools/render.cjs --film 1 --fps 30 --fmt jpeg

# 5. Encodage (libx264 dans Docker)
docker run --rm -v "$PWD":/w jrottenberg/ffmpeg:6.1-alpine -y \
  -framerate 30 -i /w/frames/film1/f%05d.jpg -i /w/audio/mix/f1.wav \
  -map 0:v:0 -map 1:a:0 -c:v libx264 -profile:v high -level:v 4.2 -pix_fmt yuv420p \
  -preset medium -crf 17 -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 192k -shortest -movflags +faststart /w/out/film1.mp4

# 6. Sous-titres
python3 tools/make_srt.py
```

Les sources de la scène sont dans `src/` (`scene.html`, `films.js`, `france-paths.js`).
La carte du film 4 utilise les **vrais tracés des 96 départements métropolitains** exportés
de `ref_departements.path_d`.

---

## 9. Livrables

```
out/      4 MP4 prêts à publier
covers/   4 vignettes 1080×1920 + planche de couverture
subtitles/ 4 fichiers .srt
audio/    voix, musique, effets, mix (sources)
src/      moteur de rendu et scènes
tools/    génération (voix, musique, sfx, mix, rendu, srt)
```
