# Visuels — Stories Instagram P1

Quatre stories statiques **1080 × 1920** et la story 3 en **motion design de 16 s**
(1080 × 1920, 30 i/s, piste audio AAC silencieuse), prêtes à importer dans Instagram. Les
stories statiques sont livrées en deux formats : **JPG qualité 93** (prêt à publier) et **PNG**
(master). La story 3 est livrée en **MP4** (H.264 High, yuv420p, bt709) avec son **visuel final
statique** 1080 × 1920 (`03-le-patrimoine-collecte.png` master et `.jpg` qualité 93, la frame
à t = 15,5 s).

| Fichier | Story | Rôle | Interaction à ajouter dans Instagram |
| :--- | :--- | :--- | :--- |
| `01-defis-du-cadastre.jpg` / `.png` | 1 | Les Défis du Cadastre et les duels entre amis | Sticker lien « Relever le défi du jour » → `/defis` |
| `02-cercles-de-cartographes.jpg` / `.png` | 2 | Les Cercles : cartes distinctes et paliers de rareté | Sondage « Vous avez déjà un cercle ? » — Oui / Pas encore |
| `03-le-patrimoine.mp4` + `03-le-patrimoine-collecte.png` / `.jpg` | 3 | Le Patrimoine en motion (16 s) : suspense du carnet, révélation du Château de Chambord nuit → jour, puis mode d'emploi de la collecte en visuel final | Sticker question « Quel monument vous tente le plus ? » sur le visuel final (y ≈ 1440–1520) |
| `04-encheres-et-fonte.jpg` / `.png` | 4 | Enchères et fonte des doublons | Sondage « Que faites-vous de vos doubles ? » — Enchères / Fonte |
| `05-revelations-animees.jpg` / `.png` | 5 | Révélations animées et CTA | Sticker lien « Entrer au cabinet » → `/` |

- Les textes exacts, surtitres, directions visuelles, alt texts, décomptes de mots et la
  couverture des nouveautés P1 sont dans le brief [`../stories-p1.md`](../stories-p1.md) ; la
  story 3 y porte une note sur son passage en motion design 16 s + visuel final collecte.
- Aucune URL ni aucun sticker n'est imprimé dans les images : les interactions se posent dans
  l'application Instagram dans la bande basse libre **y ≈ 1420 → 1560 px** (position conseillée
  y ≈ 1440–1520), sous la plaque de CTA qui s'arrête à y = 1400 px.
- Zones sûres respectées : texte utile et éléments lisibles dans **x = 64 → 1016**,
  **y = 280 → 1580**. Le rendu est vérifié par audit automatique à chaque régénération
  (dimensions, zones sûres, largeur des lignes, bande sticker vide, corps ≥ 48 px pour les
  statiques et ≥ 26 px pour le visuel final, sceaux compris).
- Charte P0 reprise : fond vert-noir `#0C1210`, lumière chaude, vélin `#EFE7D7`, encre `#1A1712`,
  laiton `#C6A15B` / `#8A6A2F`, cire `#8E3B2E`, verdigris `#4E7C6A` ; polices locales du dépôt
  (`apps/web/public/fonts/` : Fraunces, Instrument Sans, JetBrains Mono) ; grain fixe discret ;
  aucun néon, aucun emoji, aucune image ou police distante.
- Sources et rendu des stories statiques 1, 2, 4, 5 : `src/stories.html` et `src/render.cjs`
  (`stories.html` conserve l'ancienne story 3 statique comme archive, retirée de `STORIES`). Le
  rendu passe uniquement par Docker (image Playwright avec Chromium, sans module npm
  supplémentaire, sans réseau) :

```sh
docker run --rm --network none \
  -v "$PWD":/work -w /work \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  node .docs/sessions/etude-concurrence/stories-p1/src/render.cjs
```

Le script écrit les huit fichiers statiques dans ce dossier et échoue si une ligne sort de la
zone sûre, dépasse 952 px de large, empiète la bande sticker ou descend sous 48 px de corps.

- Sources et rendu de la story 3 en motion : `src/patrimoine-motion.html` (scène autonome
  déterministe `window.seek(t)`, `window.DURATION = 16.0`), `src/render-motion.cjs` (CDP
  Chromium, 480 frames 30 i/s, export du visuel final à t = 15,5 s, audit) et
  `src/render-motion.sh` (Playwright + ffmpeg en Docker, `--network none`, nettoyage de
  `.frames`). L'ancien `03-le-patrimoine.jpg` / `.png` a été supprimé, remplacé par le MP4 et
  le visuel final `03-le-patrimoine-collecte.png` / `.jpg` :

```sh
bash .docs/sessions/etude-concurrence/stories-p1/src/render-motion.sh
```

Le script rend et encode `03-le-patrimoine.mp4` (H.264 High 1080 × 1920, 30 i/s, AAC) et échoue
si l'audit du visuel final échoue (dimensions, débordement horizontal, polices chargées, boîtes
x 64–1016 / y 280–1580, bande sticker 1420–1560 vide, CTA bas ≤ 1400, scène figée de 10,6 à
15,5 s, aucune erreur JS).
