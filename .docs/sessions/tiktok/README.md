# Pilote TikTok — « Ta rue existe depuis 1823 »

**Livrable** : `hexamap-terroir-1080x1920.mp4` — 17,2 s, 1080 × 1920, 30 i/s, H.264, 9,1 Mo, **muet**.
La piste se choisit dans TikTok au moment de publier.

## Ce que montre la vidéo

| Temps | Plan | Texte |
| --- | --- | --- |
| 0 – 4,2 s | le sceau hexagonal se trace au trait, sur un fond de contours topographiques | « Ta rue existe / depuis 1823. » |
| 4,2 – 9,2 s | les quatre planches montent en volume : Bretagne 3 500, Finistère 1 250, Quimper 2 450, Rue des Écoles 1 000 | « Quatre échelles · une seule France » |
| 9,2 – 14,2 s | la planche Rue passe au centre, un support métallique la recouvre, le geste le gratte, la carte apparaît | — |
| 14,2 – 17,2 s | carton de marque | HEXAMAP · hexamap.fr · *Gratuit · sans téléchargement · sans publicité* |

## Comment c'est fait

**Pas de modèle texte→vidéo** : aucun n'est exposé ici (35 modèles de génération, tous image).
La pièce est donc **rendue**, pas filmée : une page HTML de 1080 × 1920 dont chaque élément est
piloté par une seule fonction `seek(t)`, capturée image par image par Playwright, puis encodée.

```
extract-plates.cjs   →  motion/plates/plate-{0..3}.png   (les vraies planches, 3×, fond transparent)
motion/scene.html    →  la timeline (typo, volume, canvas de grattage)
capture-frames.cjs   →  motion/frames/f0000…f0515.png
ffmpeg               →  hexamap-terroir-1080x1920.mp4
```

Le grattage n'est pas une animation décorative : un canvas peint le support (dégradé métallique,
reflet qui balaie, contours, grain, trame), puis un chemin serpentin est effacé en
`destination-out` avec trois épaisseurs de brosse. C'est le même principe que la feuille du jeu.

### Rejouer

```sh
# les planches (une fois)
docker compose -f docker-compose.e2e.yml run --rm --no-deps \
  -e NODE_PATH=/app/packages/e2e/node_modules \
  playwright node /app/.docs/sessions/tiktok/extract-plates.cjs

# les images
docker compose -f docker-compose.e2e.yml run --rm --no-deps \
  -e NODE_PATH=/app/packages/e2e/node_modules \
  playwright node /app/.docs/sessions/tiktok/capture-frames.cjs

# l'encodage (libx264 dans une image Docker : le ffmpeg de l'hôte n'a pas libx264)
cd .docs/sessions/tiktok/motion
docker run --rm -v "$PWD":/w jrottenberg/ffmpeg:6.1-alpine \
  -framerate 30 -i /w/frames/f%04d.png -f lavfi -t 17.2 \
  -i "anullsrc=channel_layout=stereo:sample_rate=48000" \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -profile:v high -level:v 4.0 -pix_fmt yuv420p -preset slow -crf 17 -g 60 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 128k -shortest -video_track_timescale 90000 -movflags +faststart \
  /w/../hexamap-terroir-1080x1920.mp4
```

Les 516 PNG occupent ~770 Mo : `motion/frames/` se supprime après encodage.

## L'ancienne chaîne, conservée

`capture.cjs` + `montage.sh` + `seed-reel.sql` filment le **vrai jeu** (ticket, grattage au doigt)
et le montent. Résultat : une capture d'écran avec des sous-titres, jugée trop pauvre. Conservé
pour les rushes et pour la méthode de capture (voir les pièges ci-dessous).

## Encodage — ce qu'il faut pour un monteur

Le premier encodage (`libopenh264`, seule option du ffmpeg de l'hôte) produisait un H.264
**Baseline sans piste audio**, que Kdenlive refuse d'importer. Le livrable est donc réencodé :

| Paramètre | Valeur | Pourquoi |
| --- | --- | --- |
| Profil | High@4.0 | le standard attendu par les monteurs |
| Pix fmt | yuv420p, 8 bits | pas de 10 bits ni de 4:2:2 exotique |
| Couleur | BT.709 déclaré | sinon les lecteurs devinent |
| Audio | AAC LC stéréo 48 kHz, **silence** | un clip sans audio casse l'import MLT |
| Base de temps | 1/90000 | la base standard du MP4 |
| Débit | CRF 17 (~2 Mbit/s) | qualité constante, pas de pics |

Vérification : `ffmpeg -i fichier.mp4 -f null -` doit sortir sans erreur.

## Pour le montage

Deux fichiers, deux usages :

| Fichier | Usage |
| --- | --- |
| `hexamap-terroir-1080x1920.mp4` | **publication** (TikTok) — H.264 High@4.0, léger |
| `hexamap-terroir-master.mov` | **montage** (Kdenlive) — ProRes 422 LT + PCM, 109 Mo |

Si le MP4 s'affiche gris avec des bandes vertes dans Kdenlive alors qu'il se lit partout ailleurs,
c'est le décodage matériel (VA-API) qui échoue sur le portrait 1080 × 1920 : désactiver
« décodage matériel / GPU » dans *Configurer Kdenlive → Lecture*, ou monter le `.mov`.

## Pièges rencontrés

- **`recordVideo.size` ne met pas la page à l'échelle** : il fixe le canevas et colle la page en
  1:1 dans le coin. D'où une capture en 720 × 1280 puis un agrandissement ×1,5.
- **Le libellé d'une case révélée est un `span.sr-only`**, pas un `aria-label`.
- **Un tirage n'a qu'une case pré-révélée** : la carte grattée peut être la même, d'où un doublon
  visuel dans la version filmée. La version rendue supprime le problème par construction.

## Ce qui manque

Pas de musique (droits), pas de voix off (aucun outil ici), une seule variante d'accroche.
Les deux autres angles se découpent depuis la même scène en changeant trois lignes de `scene.html`.

## Les vidéos livrées

| Fichier | Scène | Durée | Son |
| --- | --- | ---: | --- |
| `hexamap-terroir-1080x1920.mp4` + `-master.mov` | cartes en volume, grattage | 17,2 s | muet |
| `atlas-collection.mp4` + `-master.mov` + `.srt` | la carte de France qui s'allume, puis le partage | 20 s | muet |

Les `.mp4` et `.mov` ne sont **pas versionnés** (338 Mo) : `.gitignore` les exclut. Le `.srt`,
les specs et les scripts restent, parce qu'ils disent ce que contiennent les vidéos.

## Le lien à mettre en bio — et pourquoi il compte

TikTok ne transmet pas de référent exploitable depuis une bio. Chaque vidéo porte donc sa
campagne, et la mesure (Umami, `signup` / `atlas_share`) suit le reste :

```
https://hexamap.fr/?utm_source=tiktok&utm_medium=bio&utm_campaign=<id-de-spec>
```

| Vidéo | `utm_campaign` |
| --- | --- |
| Le terroir | `terroir-1823` |
| L'Atlas | `atlas-collection` |

Une campagne par vidéo, jamais un lien réutilisé. `?ref=` reste réservé au parrainage : les
deux ne se mélangent pas.
