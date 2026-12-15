# Visuels — Stories Instagram P0 / P0.5

Images **1080 × 1920**, purement textuelles (sans voix off), prêtes à importer dans Instagram.
Chaque story est livrée en deux formats : **JPG** (qualité 93, prêt à publier) et **PNG** (master).

| Fichier | Story | Rôle | Interaction à ajouter dans Instagram |
| :--- | :--- | :--- | :--- |
| `01-decouverte-sans-compte.jpg` / `.png` | 1 | Accroche — découverte sans compte | Sticker lien « Essayer gratuitement » |
| `02-carnet-de-bienvenue.jpg` / `.png` | 2 | Découverte — carnet de bienvenue | Sondage « Vous l'avez déjà récupéré ? » |
| `03-quetes-et-serie.jpg` / `.png` | 3 | Fonctionnalité — Les Quêtes et la Série | Sondage « Votre série ? » |
| `04-souhaits-et-comptoir.jpg` / `.png` | 4 | Fonctionnalité — Mes Souhaits et alertes | Sticker question « Quelle planche attendez-vous ? » |
| `05-atlas-completion-score.jpg` / `.png` | 5 | Preuve — complétion et score figé | Sticker lien « Ouvrir L'Atlas » |
| `06-entrer-au-cabinet.jpg` / `.png` | 6 | CTA — entrer au cabinet et parrainage | Sticker lien « Entrer au cabinet » |
| `07-relance-j3-quetes.jpg` / `.png` | 7 | Relance J+3 — rappel des Quêtes | Sondage « Votre série ? » |

- Les textes, alt texts et variantes sont dans `../stories-p0.md`.
- Aucune URL ni aucun sticker n'est imprimé dans les images : les interactions sont ajoutées dans
  l'application Instagram, dans la bande basse laissée libre (zone sûre sous y ≈ 1450 px).
- Les sources HTML/CSS et le script de rendu sont dans `src/` :
  `node src/render.cjs` (Playwright + Chromium) régénère les JPG/PNG.
- Les polices sont celles du dépôt (`apps/web/public/fonts/` : Fraunces, Instrument Sans,
  JetBrains Mono) ; la carte de France de la story 5 utilise les tracés de
  `.docs/sessions/promo-campagne/src/france-paths.js`.
