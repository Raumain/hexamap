# Visuels — Stories Instagram P1

Cinq stories **1080 × 1920**, purement textuelles (sans voix off ni bande-son), prêtes à importer
dans Instagram. Chaque story est livrée en deux formats : **JPG qualité 93** (prêt à publier) et
**PNG** (master).

| Fichier | Story | Rôle | Interaction à ajouter dans Instagram |
| :--- | :--- | :--- | :--- |
| `01-defis-du-cadastre.jpg` / `.png` | 1 | Les Défis du Cadastre et les duels entre amis | Sticker lien « Relever le défi du jour » → `/defis` |
| `02-cercles-de-cartographes.jpg` / `.png` | 2 | Les Cercles : cartes distinctes et paliers de rareté | Sondage « Vous avez déjà un cercle ? » — Oui / Pas encore |
| `03-le-patrimoine.jpg` / `.png` | 3 | Le Patrimoine : fragments et monuments | Sticker question « Quel monument vous tente le plus ? » |
| `04-encheres-et-fonte.jpg` / `.png` | 4 | Enchères et fonte des doublons | Sondage « Que faites-vous de vos doubles ? » — Enchères / Fonte |
| `05-revelations-animees.jpg` / `.png` | 5 | Révélations animées et CTA | Sticker lien « Entrer au cabinet » → `/` |

- Les textes exacts, surtitres, directions visuelles, alt texts, décomptes de mots et la
  couverture des nouveautés P1 sont dans le brief [`../stories-p1.md`](../stories-p1.md).
- Aucune URL ni aucun sticker n'est imprimé dans les images : les interactions se posent dans
  l'application Instagram dans la bande basse libre **y ≈ 1420 → 1560 px** (position conseillée
  y ≈ 1440–1520), sous la plaque de CTA qui s'arrête à y = 1400 px.
- Zones sûres respectées : texte utile et éléments lisibles dans **x = 64 → 1016**,
  **y = 280 → 1580**. Le rendu est vérifié par audit automatique à chaque régénération
  (dimensions, zones sûres, largeur des lignes, bande sticker vide, corps ≥ 48 px, sceaux compris).
- Charte P0 reprise : fond vert-noir `#0C1210`, lumière chaude, vélin `#EFE7D7`, encre `#1A1712`,
  laiton `#C6A15B` / `#8A6A2F`, cire `#8E3B2E`, verdigris `#4E7C6A` ; polices locales du dépôt
  (`apps/web/public/fonts/` : Fraunces, Instrument Sans, JetBrains Mono) ; grain fixe discret ;
  aucun néon, aucun emoji, aucune image ou police distante.
- Sources et rendu : `src/stories.html` et `src/render.cjs`. Le rendu passe uniquement par Docker
  (image Playwright avec Chromium, sans module npm supplémentaire, sans réseau) :

```sh
docker run --rm --network none \
  -v "$PWD":/work -w /work \
  mcr.microsoft.com/playwright:v1.65.1-noble \
  node .docs/sessions/etude-concurrence/stories-p1/src/render.cjs
```

Le script écrit les dix fichiers dans ce dossier et échoue si une ligne sort de la zone sûre,
dépasse 952 px de large, empiète la bande sticker ou descend sous 48 px de corps.
