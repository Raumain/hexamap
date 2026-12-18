# Audit UI/UX — Hexamap (mobile d'abord)

> Méthode : lecture statique du dépôt, sans serveur, sans modification, sans lecture des autres fichiers `audits/*.md`. Les ratios de contraste sont calculés à partir des jetons hexadécimaux de `apps/web/src/styles.css` (valeurs d'alpha composées sur le fond `--color-cabinet` ou `--color-cabinet-raised`). Là où le code ne permet pas de conclure, le constat est marqué **INFÉRENCE** ou **OPINION**, et les inconnues sont listées en section 6.

---

## 0. Intention reconstituée

### Ce que l'appli semble être

**FAIT VÉRIFIÉ.** Hexamap est un jeu web (PWA) de collection de lieux réels de France — régions, départements, communes, rues, plus des monuments — présenté comme un « Cabinet de cartographie » (`apps/web/index.html:44`, `apps/web/src/content/home.ts:5-12`). Le cœur du jeu est un ticket à gratter de 16 cases (grille 4 × 4) où le joueur dépense des « grattages » (4 par ticket, plus des panneaux) pour révéler des cartes, des panneaux (Station-service, Belvédère, Rénovation) et une « Pépite » garantie Rare ou mieux (`apps/web/src/content/home.ts:55-70`, `apps/web/src/content/tickets.ts`). Autour de cette boucle gravitent des charges à régénération (6 au départ, +1 toutes les 20 min), des tableaux à synergies géographiques, un Atlas, un marché, des amis, cercles, quêtes, défis, palmarès, médailles, atelier de fusion, boutique et parrainage (`apps/web/src/components/layout/nav-items.ts:41-177`, `apps/web/src/routes/index.tsx:574-592`). L'application s'adresse à un public francophone, mobile en priorité (coquille `md:hidden` sur la barre basse et l'en-tête mobile, `apps/web/src/components/layout/app-shell.tsx:39-97`, `apps/web/src/components/layout/bottom-tab-bar.tsx:47`), et promet une découverte « sans compte » avec deux tickets d'essai avant inscription (`apps/web/src/content/decouverte.ts:7-24`). Le ton est celui d'un cabinet savant : vocabulaire de salles, vélin, laiton, gravure, typographies Fraunces / Instrument Sans / JetBrains Mono (`apps/web/src/styles.css:9-91`).

### Boucle réelle (ce que le code permet aujourd'hui)

1. **Vitrine `/`** : très longue page marketing en 11 sections, avec CTA principal « Ouvrir le cabinet » qui pointe vers `/decouverte` pour un visiteur anonyme, ou « Reprendre la partie » vers `/releve` pour un compte authentifié (`apps/web/src/routes/index.tsx:64-101`, `apps/web/src/routes/index.tsx:574-592`, `apps/web/src/routes/index.tsx:245-250`). Aucun lien « Se connecter » dans l'en-tête de la vitrine (`apps/web/src/routes/index.tsx:46-61`).
2. **`/decouverte`** : à l'arrivée, une session anonyme Better Auth est ouverte automatiquement par un `useEffect` (`apps/web/src/routes/decouverte.tsx:865-871`), puis le premier ticket d'essai est créé sans clic (`apps/web/src/routes/decouverte.tsx:873-879`). L'écran affiche ensuite titre, intro, trois encarts de promesse, puis seulement la grille du ticket (`apps/web/src/routes/decouverte.tsx:633-675`).
3. **Grattage** : chaque case non révélée est un `<button>` contenant un canvas de métal ; le pointeur gratte via Pointer Events avec `touch-none`, capture du pointeur, un seul pointeur à la fois (`apps/web/src/components/scratch-cell.tsx:765-820`, `apps/web/src/components/scratch-cell.tsx:856-901`). À **65 % de couverture effacée** (`packages/shared/src/ui.ts:11`), la case s'estompe, une requête serveur `scratch` part, un overlay « Révélation… » s'affiche, puis la case est remplacée par la carte ou le panneau révélé ; la Pépite déclenche une modale de célébration (`apps/web/src/components/scratch-cell.tsx:610-615`, `apps/web/src/components/scratch-cell.tsx:689-694`, `apps/web/src/routes/tickets.$ticketId.tsx:79-100`, `apps/web/src/routes/tickets.$ticketId.tsx:588-649`). Le clavier (Entrée/Espace) révèle directement la case, sans gratter (`apps/web/src/components/scratch-cell.tsx:846-852`).
4. **Création de compte** : après deux tickets d'essai, ou à tout moment, l'inscription (`/register`) ou la connexion (`/login`) tente de réclamer les cartes d'essai puis redirige vers `/releve` (`apps/web/src/routes/register.tsx:41-78`, `apps/web/src/routes/login.tsx:33-63`).
5. **Cabinet — `/releve`** : jauge de charges, bouton « Obtenir un ticket » (ou « Reprendre mon ticket ») ; l'écran de jeu réel est `/tickets/$ticketId` avec grille, compteur de grattages, bouton son, carnet de bord et panneau de ticket soldé (`apps/web/src/routes/releve.tsx:137-232`, `apps/web/src/routes/tickets.$ticketId.tsx:166-220`).
6. **Le reste** : collection (`/collection`), planche (`/tableau`), atlas (`/atlas`), comptoir, amis, cercles, etc. sont accessibles par la barre basse (4 onglets + « Plus » pour les salles secondaires) ou le rail desktop (`apps/web/src/components/layout/nav-items.ts:41-90`, `apps/web/src/components/layout/bottom-tab-bar.tsx:45-92`).

### Niveau de confiance

| Point | Confiance | Justification |
|---|---|---|
| Rôle du produit et promesse | **CLAIR** | Copy, titres, CTA et structure des routes concordent (`routes/index.tsx`, `content/home.ts`, `routes/decouverte.tsx`). |
| Boucle d'arrivée → grattage → inscription | **CLAIR** | Le code des routes et du composant `ScratchCell` tranche. |
| Auto-ouverture de session anonyme : choix assumé ou reste de chantier ? | **AMBIGU** | Le commentaire l'annonce comme voulu (`decouverte.tsx:865-867`), mais la copie prévoit un bouton « Essayer gratuitement » qui n'est pas atteignable dans le flux normal (`decouverte.tsx:153-158`). Les deux lectures coexistent. |
| Son de révélation : voulu comme réglage séparé ou oubli d'unification ? | **AMBIGU** | Deux clés de préférence distinctes et deux UI distinctes (`lib/preferences.ts:15`, `packages/shared/src/reveal.ts:12`), sans documentation d'intention vérifiable dans le code. |
| Contenu backend (tirages, fréquence réelle de 5–6 grattages, données de prod) | **INDÉCHIFFABLE** | Non lisible depuis le front seul ; voir section 6. |
| Intention des règles de jeu détaillées | **INFÉRENCE** | Les règles sont écrites dans la copy, mais l'audit UI/UX ne vérifie pas leur application serveur. |

### Trous (ce que le produit devrait définir et qui n'est nulle part dans le code inspecté)

- **Aucun tutoriel de geste dans le ticket lui-même** : la seule explication du grattage est dans la vitrine, très loin en amont (`routes/index.tsx:177-201`) et dans un sous-titre (`content/tickets.ts:57`). Rien n'indique dans la grille comment gratter, ni qu'un appui simple fonctionne.
- **Aucune gestion explicite de l'état hors ligne au niveau UI** : le service worker sert la coquille hors ligne (`sw.ts:71-92`), mais `/api/` est `NetworkOnly` (`sw.ts:43`) ; aucun bandeau « vous êtes hors ligne » n'existe dans les composants inspectés.
- **Aucun consentement / information avant la création du compte anonyme** sur `/decouverte`.
- **Pas de cohérence définie entre les multiples familles de boutons** (voir constat P3).
- **Pas de définition d'une politique de thème** : l'application est sombre uniquement (`styles.css:165-171`), avec un mode jour limité aux cartes Monument ; ce n'est pas forcément un trou, mais aucune décision n'est lisible côté UI.

---

## 1. Périmètre réellement couvert

**Lu en détail :**

- `apps/web/index.html`, `apps/web/public/manifest.webmanifest`, `apps/web/vite.config.ts`, `apps/web/dist/index.html` (structure du build).
- `apps/web/src/main.tsx`, `apps/web/src/routes/__root.tsx`, `routes/index.tsx` (vitrine), `routes/home.tsx`, `routes/decouverte.tsx`, `routes/releve.tsx`, `routes/tickets.$ticketId.tsx`, `routes/login.tsx`, `routes/register.tsx`, `routes/collection.tsx` (partiel : structure, filtres, compteurs, styles de boutons), `routes/atlas.tsx` (bloc gestes `900-1120`), `routes/regles.tsx` (grep ciblé).
- Composants : `scratch-cell.tsx` (intégral), `revealed-cell.tsx`, `revealed-cell-modal.tsx`, `welcome-gift-dialog.tsx`, `charges-meter.tsx`, `text-field.tsx`, `button.tsx`, `form-error.tsx`, `card-share-button.tsx`, `layout/app-shell.tsx`, `layout/bottom-tab-bar.tsx`, `layout/more-sheet.tsx`, `layout/sidebar.tsx` (partiel), `layout/nav-items.ts`, `layout/notification-bell.tsx`, `layout/pwa-update-prompt.tsx`, `ui/sheet.tsx`, `ui/not-found.tsx`, `ui/rarity-badge.tsx`, `ui/button-classes.ts`, `account/account-section.tsx` (partiel : son), `tableau/*` (grep ciblé).
- Styles : `apps/web/src/styles.css` intégral (2191 lignes).
- Libs : `lib/scratch-audio.ts`, `lib/preferences.ts`, `lib/reveal-feedback.ts`, `lib/pwa.ts`, `lib/guest.ts` (partiel), `lib/tickets.ts`, `lib/api.ts`, `lib/atlas-gesture.ts` (partiel), `sw.ts` intégral.
- Contenus : `content/home.ts`, `content/decouverte.ts`, `content/tickets.ts`, `content/welcome.ts`, `content/not-found.ts`.
- Constantes partagées : `packages/shared/src/ui.ts` (seuil de grattage, rayon du pinceau).
- Vérifications ciblées par grep : tailles de police (`text-[8px]`, `[9px]`, `[10px]`), tailles de cibles (`min-h-*`, `h-9`, `h-10`), `100vh`, `prefers-reduced-motion`, préférences sonores, `aria-*`.

**Non inspecté en détail (trous du périmètre) :**

- La plupart des salles secondaires : `boutique`, `market` (au-delà des grep de boutons), `friends`, `cercles`, `defis`, `quetes`, `atelier`, `patrimoine`, `palmares`, `archives`, `dictionnaire`, `souhaits`, `guichet`, `notifications`, `card.$cardId`, `tableau`/`tableaux` (au-delà de grep), `players.$playerId`, `mentions-legales`, `confidentialite`.
- Le code backend (`apps/api`, `packages/db`) : seule la consommation côté front a été lue.
- Les tests e2e (`packages/e2e/tests/*.spec.ts`, y compris `mobile.spec.ts`) : présence constatée, aucun test exécuté ni lu en tant que preuve.
- Le bundle JS minifié de `dist/assets` : non lu.
- Aucun rendu navigateur, aucune capture, aucun Lighthouse, aucun serveur lancé.

---

## 2. Verdict en 5 lignes maximum

1. Le socle technique du geste central (canvas, DPR, capture de pointeur, débris, `prefers-reduced-motion`, clavier) et la PWA sont sérieux et vérifiables ; ce n'est pas un prototype vide.
2. Mais le premier parcours mobile est décevant : `/` est une vitrine interminable sans « Se connecter », le CTA crée silencieusement une session anonyme à l'arrivée sur `/decouverte`, et la grille à gratter est enterrée sous le contenu.
3. Le plaisir manque là où il devrait être maximal : la découverte sans compte est muette (aucun son de révélation, aucun réglage), le son est éclaté entre deux réglages distincts, et sur iOS le vibreur n'existe pas.
4. L'accessibilité mobile est en dessous de l'état de l'art : champs à 15 px (zoom iOS), typographie 8–10 px généralisée, contrastes faibles, cibles < 44 px, modales `Sheet` sans piège de focus ni verrou de scroll ; et une erreur réseau lors d'un grattage laisse la case inerte au clavier.
5. La direction artistique et les jetons sont cohérents, mais la dette de composants (boutons, libellés d'attente « Envoi… », pastilles de grattage plafonnées à 4) se voit à l'usage. **Aucun constat P0.**

---

## 3. Constats

### [P1] 1. La session anonyme est créée automatiquement à l'arrivée sur `/decouverte`, sans bouton ni consentement

- **Preuve** : `apps/web/src/routes/decouverte.tsx:865-871` — `// Arriver sur /decouverte suffit : la session anonyme s'ouvre d'elle-même, puis le premier ticket d'essai est créé sans second clic.` + `useEffect(() => { if (session.status !== 'anonymous' || autoStartRef.current) return; ... startMutation.mutate(); })`. Le bouton déclaré `startCta: 'Essayer gratuitement'` (`content/decouverte.ts:13`) n'est rendu que si `startError` est non nul et hors attente (`decouverte.tsx:153-158`) ; en pratique il n'apparaît jamais au premier passage. Le second ticket est lui aussi créé automatiquement (`decouverte.tsx:873-879`).
- **Conséquence** (FAIT VÉRIFIÉ pour le comportement, INFÉRENCE pour le ressenti) : un visiteur qui suit « Ouvrir le cabinet » depuis la vitrine, ou qui ouvre directement `/decouverte`, reçoit un compte anonyme et un cookie sans action explicite, alors que la vitrine promettait d'« ouvrir le cabinet » et que la page promet « essayer gratuitement ». Un joueur déjà inscrit mais déconnecté qui clique le CTA principal de `/` se retrouve invité, puis doit trouver « Se connecter » dans l'en-tête de la découverte (`decouverte.tsx:60-65`). Le parcours de connexion est plus long que le parcours de jeu.
- **Correction proposée** : rendre le démarrage explicite (un vrai bouton « Essayer gratuitement » sur `/decouverte` ou directement depuis le CTA de `/`), ne créer la session qu'au clic, et ajouter un lien « Se connecter » dans l'en-tête de `/`.
- **Effort** : S

### [P1] 2. L'action centrale (la grille à gratter) est enterrée sous le contenu sur mobile

- **Preuve** : `apps/web/src/routes/decouverte.tsx:633-675` rend dans l'ordre `<header>` (eyebrow, h1, règle, intro, tickets restants), puis `<DiscoveryHighlights />`, puis le couple `TicketSection` / `CardsAside`. `DiscoveryHighlights` est une grille `grid gap-3 sm:grid-cols-3` (`decouverte.tsx:118-132`), donc **empilée en 3 cartes pleine largeur sous 640 px** ; le champ `main` a `py-10` (`decouverte.tsx:75`). **INFÉRENCE** : à 375 × 667/812, le haut de la grille tombe autour de 750–900 px, sous la ligne de flottaison, sans indice d'ancrage.
- **Conséquence** : après avoir déjà lu la vitrine, l'utilisateur doit re-lire trois promesses puis défiler pour trouver ce qu'il est venu faire. « Combien de temps avant de comprendre quoi faire » : plusieurs écrans de texte avant le premier geste.
- **Correction proposée** : placer `TicketSection` immédiatement après le titre/intro (voire dans le premier écran), déplacer les encarts de promesse après la grille ou les réduire à une ligne, et ramener le focus/scroll sur le ticket créé.
- **Effort** : S

### [P1] 3. Après un échec de requête de grattage, la case reste vide et le clavier ne peut plus réessayer

- **Preuve** : `apps/web/src/components/scratch-cell.tsx:689-694` — `dissolveAndReveal` pose `firedRef.current = true`, appelle `estomperLaCase` (opacité 0 sur les canvas) puis `onRevealRef.current(index)`. En cas d'échec API, la route supprime la cellule de son propre ensemble (`apps/web/src/routes/tickets.$ticketId.tsx:97-99`) et affiche `messageErreur(mutation.error)` (`tickets.$ticketId.tsx:179`), mais **le composant `ScratchCell` n'est jamais remis à zéro par la route**. Le réarmement n'existe que dans `onPointerDown` (`scratch-cell.tsx:765-773` : `if (firedRef.current) { firedRef.current = false; rearmerLaCase(...); }`). Le handler clavier, lui, sort immédiatement : `scratch-cell.tsx:846-852` — `if (firedRef.current) return; revealRef.current?.();`. Le même schéma existe côté découverte (`routes/decouverte.tsx:853-862` : seul `firedCells.current.delete` est fait côté route).
- **Conséquence** : sur erreur réseau/serveur, la case est visuellement vide (métal effacé), porte encore `aria-label="Case X, non révélée"`, et **un utilisateur clavier/tactile assisté ne peut plus jamais la révéler** (Entrée/Espace sans effet) ; au doigt, il faut retoucher la case pour la réarmer, sans indication que c'est possible. L'erreur affichée est le message brut (`error.message`, `tickets.$ticketId.tsx:255-258`) au lieu du mapping `ticketErrorMessage` utilisé ailleurs.
- **Correction proposée** : exposer une prop ou un callback d'échec qui remet `firedRef` à faux et appelle `rearmerLaCase` (canvas + débris), et traiter le clavier exactement comme le pointeur (réarmer puis révéler). Utiliser la même copie d'erreur que `/decouverte`.
- **Effort** : S

### [P1] 4. Champs de saisie à 15 px (et moins) : zoom automatique iOS au focus

- **Preuve** : `apps/web/src/components/text-field.tsx:25` — `text-[15px]` sur tous les `TextField` (connexion, inscription, etc.). Même valeur en dur dans `apps/web/src/routes/compte.tsx:508` (`text-[15px]`), `apps/web/src/routes/friends.tsx:193` (`text-[15px]`), `apps/web/src/components/account/secrets-section.tsx:117` (`text-[15px]`), et encore plus petit dans les filtres : `apps/web/src/routes/collection.tsx:302` (`text-[13px]`), `apps/web/src/routes/market.index.tsx:49` (`text-[13px]`), `apps/web/src/routes/market.mine.tsx:49` (`text-[13px]`), `apps/web/src/components/card-picker.tsx:30` (`text-[13px]`).
- **Conséquence** (FAIT VÉRIFIÉ pour la règle Safari iOS < 16 px, INFÉRENCE pour l'effet exact sur la mise en page de ce site) : sur iPhone, ouvrir le clavier zoome la page, décale la modale/le panneau et oblige à dézoomer après la saisie. Les filtres de collection et de comptoir sont les plus exposés.
- **Correction proposée** : porter la taille de police des champs à 16 px minimum sous 768 px (ou partout), sans utiliser `maximum-scale=1` qui casserait l'accessibilité du zoom.
- **Effort** : XS

### [P1] 5. Les modales `Sheet` n'ont ni piège de focus, ni focus initial, ni verrouillage du scroll de fond

- **Preuve** : `apps/web/src/components/ui/sheet.tsx:307-308` pose `role="dialog" aria-modal="true"`, mais le seul comportement clavier est l'écoute d'`Escape` (`sheet.tsx:193-199`). Aucun `inert`, aucun piège de Tab, aucune sauvegarde/restauration du focus, aucun `overflow: hidden` sur `document.body`. `apps/web/src/components/layout/more-sheet.tsx` utilise `Sheet` sans gestion de focus ; `apps/web/src/components/layout/bottom-tab-bar.tsx:71-77` ouvre la feuille sans y déplacer le focus (le focus de retour n'est géré qu'à la fermeture, `bottom-tab-bar.tsx:33-36`). À l'inverse, `apps/web/src/components/welcome-gift-dialog.tsx:133-162` implémente bien un piège de Tab complet, ce qui prouve que le standard existe dans le projet mais n'a pas été mutualisé dans `Sheet`.
- **Conséquence** : au clavier ou au lecteur d'écran, ouvrir « Autres salles », le détail d'une case (`RevealedCellModal`, `sheet.tsx` utilisé dans `revealed-cell-modal.tsx`) ou la célébration de Pépite laisse le focus derrière la modale et permet de tabuler dans la page masquée. Sur mobile, le fond continue de défiler sous la feuille pendant qu'on manipule le contenu.
- **Correction proposée** : centraliser dans `Sheet` le focus initial, le piège de Tab, la restitution du focus et le verrou de scroll (avec option pour le dialogue de bienvenue déjà pourvu), et l'utiliser pour `MoreSheet`, `RevealedCellModal` et `CelebrationPepite`.
- **Effort** : S/M

### [P2] 6. Typographie 8–10 px généralisée, y compris pour des informations utiles

- **Preuve** : 76 occurrences de `text-[9px]` et 376 de `text-[10px]` dans `apps/web/src/components` et `routes` ; exemples : onglets de la barre basse `bottom-tab-bar.tsx:66,87` (`text-[9px]`), compteurs de catégories de la collection `collection.tsx:667` (`font-mono text-[8px] uppercase tracking-[0.12em]`), connecteur du tableau `tableau/alignment-connector.tsx:36` (`text-[8px]`), badges de statut `tickets.$ticketId.tsx:678` (`text-[9px]`), liens de navigation secondaire du Relevé `releve.tsx:166-184` (`text-[10px]`), pieds de page `app-shell.tsx:149,156` (`text-[9px]`). Le CSS de base `.salon-eyebrow` est à 10 px (`styles.css:338-345`).
- **Conséquence** : sur un écran de 375 px, les libellés mono majuscules avec interlettrage à 8–10 px sont difficiles à lire sans zoom (et le zoom casse la mise en page). Les onglets de navigation et les compteurs sont des informations fonctionnelles, pas de la décoration.
- **Correction proposée** : fixer un plancher de 11 px pour les métadonnées et 12–13 px pour les libellés interactifs ; réserver 9–10 px aux seuls sur-titres décoratifs d'ambiance, avec un ratio de contraste renforcé.
- **Effort** : M (systémique)

### [P2] 7. Contrastes insuffisants sur plusieurs textes et états, selon les jetons réels

- **Preuve** : calculs sur les valeurs de `styles.css:11-49` (alpha composé sur le fond réel) :
  - `text-oxide` (#8e3b2e) sur `--color-cabinet` (#0c1210) : **2,54:1** — utilisé pour le message de charge indisponible, `routes/releve.tsx:321` (`text-[11px] text-oxide`).
  - `text-danger` (#b4463a) sur `--color-cabinet-raised` (#131b17) : **3,24:1** — `components/form-error.tsx:11` (fond `danger/15` par-dessus, encore plus proche du texte), messages d'erreur en 11 px.
  - `text-vellum/45` (#efe7d7 à 45 % sur #0c1210) : **3,90:1** — légende de héros `routes/index.tsx:103` (10 px).
  - `text-vellum/35` : **2,83:1** — sources en pied de vitrine `routes/index.tsx:559` (9 px).
  - `text-brass-deep` (#8a6a2f) sur vélin (#efe7d7) : **4,08:1** — labels de cases révélées `revealed-cell.tsx:32` (10 px), badge de statut actif `tickets.$ticketId.tsx:680` (9 px), `text-brass-deep` sur onglets de compte.
  - `--color-brass` (#c6a15b) sur vélin : **1,97:1** — risque sur toute utilisation de `text-brass` sur fond `.vellum` (les badges de distance sont sur fond `bg-cabinet`, cas favorable).
- **Conséquence** : plusieurs textes informatifs et tous les messages d'erreur échouent au seuil WCAG AA 4,5:1 pour texte normal ; les erreurs de formulaire (11 px, rouge sombre sur sombre) sont parmi les plus critiques.
- **Correction proposée** : éclaircir `--color-danger` et `--color-oxide` pour leur usage texte sur fonds sombres, remplacer `text-vellum/35` et `/45` par ≥ `/55` (5,25:1) sur petit texte, et assombrir `brass-deep` sur vélin ou passer à `ink-faint` (5,15:1).
- **Effort** : S

### [P2] 8. Nombreuses cibles tactiles sous 44 px

- **Preuve** (FAIT VÉRIFIÉ par les classes) :
  - Cloche de notifications `components/layout/notification-bell.tsx:27` : `h-9 w-9` = **36 × 36 px** (en-tête mobile et rail desktop).
  - Invitation PWA `components/layout/pwa-update-prompt.tsx:37,44` : boutons `py-2 text-[10px]` sans hauteur minimale, ≈ 30–32 px.
  - Boutons de la collection `routes/collection.tsx:305,312` : `min-h-10` (40 px) ; comptoir/mes offres `routes/market.index.tsx:52,55`, `market.mine.tsx:52,55` : `min-h-9` (36 px) et `min-h-10` (40 px) ; filtres de rareté `components/card-picker.tsx:36` : `min-h-8` (32 px).
  - Liens sans hauteur minimale : « Entrer » de l'en-tête mobile `components/layout/app-shell.tsx:86-91` (`text-[10px]` seul), « Se connecter » de `/decouverte` `routes/decouverte.tsx:60-64`, liens secondaires du Relevé `routes/releve.tsx:164-184` (`inline-flex items-center`, pas de `min-h-11`), liens Pépite `routes/tickets.$ticketId.tsx:542-554`.
  - À l'inverse, les onglets bas (`min-h-[56px]`, `bottom-tab-bar.tsx:58`), les boutons `Button` (`min-h-11`, `button.tsx:24`) et les boutons de son (`min-h-[44px]`, `tickets.$ticketId.tsx:433`) sont corrects : le problème est l'incohérence, pas l'absence de règle.
- **Conséquence** : sur 375 px, les contrôles les plus fréquents du quotidien (cloche, liens de navigation du tableau de bord, actions du marché) sont plus petits que le doigt et sujets aux clics erronés.
- **Correction proposée** : appliquer `min-h-11 min-w-11` (ou au minimum 44 px de zone cliquable via padding) à tout élément interactif, en priorité dans l'en-tête, les listes et les formulaires ; remplacer les variantes locales par défaut par un composant unique.
- **Effort** : S/M

### [P2] 9. La découverte sans compte est silencieuse et le réglage du son est éclaté entre deux préférences

- **Preuve** :
  - `routes/decouverte.tsx:281-285` rend `<ScratchCell index={cell.index} … />` sans la prop `sound` ; celle-ci vaut `false` par défaut (`components/scratch-cell.tsx:519`), donc `scratchTone` n'est jamais appelé pendant le grattage (`scratch-cell.tsx:677-680`). Aucun `playRevealFeedback` n'est appelé dans `DecouvertePage` (seul `tickets.$ticketId.tsx:93` le fait). Aucun bouton son n'existe dans `DecouverteShell` / `TicketBoard`.
  - Deux réglages indépendants, tous deux désactivés par défaut : son du grattoir `hexamap.scratch.sound` (`lib/preferences.ts:15`, lu dans `tickets.$ticketId.tsx:59`, basculé par `BoutonSon` `tickets.$ticketId.tsx:425-451`) ; « Retour sonore des révélations » `hexamap.reveal-sound` (`packages/shared/src/reveal.ts:12`, `lib/scratch-audio.ts:197-203`, UI dans `components/account/account-section.tsx:52-78`, libellé `content/account.ts:79-80`). Le commentaire de `lib/scratch-audio.ts:195-196` dit explicitement « Préférence … distincte du son du grattoir ».
  - Le vibreur est appelé sans réglage (`components/scratch-cell.tsx:681-684`, `navigator.vibrate(8)` toutes les 120 ms) ; **INFÉRENCE plateforme** : l'API Vibration n'est pas supportée sur iOS Safari (iPhone), donc une partie du public mobile n'a ni son (par défaut) ni vibration.
- **Conséquence** : l'action centrale — le plaisir du grattage et de la révélation — est muette dans le tunnel d'acquisition ; le réglage qui la rend audible sur compte est caché dans `/compte`, pas sur l'écran de jeu, et le réglage du son du grattoir n'existe pas en découverte. Un utilisateur qui active « le son » sur le ticket n'obtient pas le son de révélation, et inversement.
- **Correction proposée** : unifier les deux préférences dans un seul réglage « Retours sonores » exposé sur l'écran de jeu (et sur `/decouverte`), activable avant/pendant le grattage ; ajouter un repli visuel au vibreur (pulsation du badge) sur iOS.
- **Effort** : S/M

### [P2] 10. L'indicateur de grattages est plafonné à 4 alors qu'un panneau peut en ajouter 2

- **Preuve** : `routes/tickets.$ticketId.tsx:384-400` — `{[0, 1, 2, 3].map((pin) => … pin < remaining ? 'bg-brass' : 'border …' )}`. Or `Station-service` donne « +2 grattages » (`content/tickets.ts:37-40`), donc `scrapesRemaining` peut valoir 5 ou 6 après un panneau. Le libellé texte, lui, est dynamique (`scrapesLabel(remaining)`).
- **Conséquence** : incohérence visible dès le premier Station-service : le texte dit « 6 grattages restants » tandis que la rangée de points affiche 4 points pleins. L'utilisateur ne voit pas combien de coups il a réellement gagnés.
- **Correction proposée** : rendre le nombre de pastilles dynamique (`Math.max(4, remaining)` ou afficher les pastilles dépassant 4 dans une variante « bonus »), ou dériver l'affichage du seul libellé.
- **Effort** : XS

### [P2] 11. Aucun lien « Se connecter » sur la vitrine `/` ; un joueur existant passe par une session invitée

- **Preuve** : `routes/index.tsx:46-61` — `HomeHeader` ne contient que le logo et le tagline ; les CTA (`routes/index.tsx:84-101`) envoient l'anonyme vers `/decouverte` et l'authentifié vers `/releve`. Le lien « Entrer » n'existe que dans `components/layout/app-shell.tsx:85-91`, or `AppShell` court-circuite la coquille pour `/` et `/decouverte` (`app-shell.tsx:114-121`) — donc il n'est jamais monté sur la vitrine. Le lien « Se connecter » de `/decouverte` (`decouverte.tsx:60-65`) n'apparaît qu'après avoir déjà créé l'invité (voir constat 1).
- **Conséquence** : un joueur qui revient sans cookie n'a aucun accès direct à la connexion depuis la page d'accueil et déclenche une nouvelle session anonyme en voulant jouer, ce qui complique la récupération de son compte.
- **Correction proposée** : ajouter « Se connecter » dans l'en-tête de la vitrine (à côté du CTA), sur le modèle de `/decouverte`.
- **Effort** : XS

### [P2] 12. Les liens légaux sont absents de `/decouverte`, au moment même où un cookie est posé

- **Preuve** : le pied de `DecouverteShell` (`routes/decouverte.tsx:79-91`) ne contient que le texte de marque et « Retour à la vitrine ». `LEGAL_LINKS` est rendu uniquement dans `HomeFooter` (`routes/index.tsx:542-557`) et dans le pied de `AppShell` (`components/layout/app-shell.tsx:140-155`), mais `AppShell` ne monte pas la coquille sur `/decouverte` (`app-shell.tsx:114-121`). `DecouverteShell` n'importe pas `content/legal`.
- **Conséquence** : dans le tunnel d'essai sans compte, l'utilisateur ne peut atteindre ni mentions légales ni confidentialité depuis la page, alors que c'est précisément là que la session anonyme est ouverte automatiquement.
- **Correction proposée** : ajouter les liens légaux au pied de `DecouverteShell` (comme sur la vitrine et le cabinet).
- **Effort** : XS

### [P2] 13. Tous les boutons en attente affichent « Envoi… », quel que soit leur libellé

- **Preuve** : `apps/web/src/components/button.tsx:47` — `{isPending ? 'Envoi…' : children}`. Ce composant est utilisé notamment pour « Obtenir un ticket » (`routes/releve.tsx:311-319`), « Ouvrir un nouveau ticket » (`tickets.$ticketId.tsx:359-364`), les reprises/renvois de quête, etc.
- **Conséquence** : le bouton principal change de sens pendant l'attente (« Obtenir un ticket » → « Envoi… ») ; sur une action qui crée un ticket et navigue, le mot « Envoi » est inexact et inquiète sur l'action en cours. Les boutons du dialogue de bienvenue gèrent déjà leur propre libellé (`content/welcome.ts:33-34`), ce qui montre que l'information existe ailleurs.
- **Correction proposée** : ajouter une prop `pendingLabel` (facultative) à `Button` et l'utiliser sur les actions de création / réclamation ; à défaut, ne pas remplacer le libellé et afficher seulement `aria-busy`.
- **Effort** : XS

### [P2] 14. Avant le premier geste : une vitrine de 11 sections, sans tutoriel in situ, et un vocabulaire qui change

- **Preuve** : `routes/index.tsx:574-592` empile `Hero`, `DecouverteEntry`, `Gesture` (4 étapes), `Categories`, `Atlas`, `Synergy`, `Palmares`, `Atelier`, `Cabinet`, `ReglesDesSalles`, `Metals`. La même page nomme l'action « Le Relevé Topographique » (`content/home.ts:52-54`) et le CTA « Ouvrir le cabinet » (`content/home.ts:13`), puis la page suivante s'appelle « Découverte sans compte » (`content/decouverte.ts:9-10`), et l'écran de jeu reprend « LE RELEVÉ » (`tickets.$ticketId.tsx:269`). Aucune indication du geste « gratter » dans `TicketBoard`/`GrilleGratte` au-delà du sous-titre `Grattez les cases…` (`content/tickets.ts:57`, `tickets.$ticketId.tsx:168`).
- **Conséquence** (**OPINION** sur l'effet, FAIT sur le contenu) : la promesse est claire mais diluée ; le joueur doit lire plusieurs écrans de règles avant de comprendre qu'il s'agit d'un jeu de grattage, puis le nom de l'écran change trois fois (« cabinet », « découverte », « relevé »), ce qui brouille le repérage.
- **Correction proposée** : réduire la vitrine à un premier écran promesse + aperçu + CTA, déplacer les sections détaillées en `/regles` ou derrière « En savoir plus » ; harmoniser le vocabulaire de l'entrée (le CTA doit annoncer l'écran réellement atteint).
- **Effort** : M

### [P3] 15. Le manifest PWA force l'orientation portrait

- **Preuve** : `apps/web/public/manifest.webmanifest:10` — `"orientation": "portrait"`. Le reste du manifest est correct : `start_url`, `scope`, `display: standalone`, icônes 64/192/512/maskable, `theme_color` et `background_color` sombres cohérents avec `index.html:6`.
- **Conséquence** : en PWA installée sur tablette ou téléphone en paysage, la rotation est bloquée alors que l'Atlas (carte large + gestes pincer/glisser) et la planche gagneraient au paysage. Choix défendable pour un jeu mobile vertical, mais non documenté dans le code.
- **Correction proposée** : si le produit est mobile vertical d'abord, conserver ; sinon retirer la contrainte et tester l'Atlas/la grille en paysage.
- **Effort** : XS

### [P3] 16. L'information « Édition » d'une case révélée n'est accessible qu'au survol (`title`)

- **Preuve** : `components/revealed-cell.tsx:32,61-63` — le bandeau de 16 px affiche seulement `Éd.` (ou `Jumelé`, tronqué), et le nom complet n'est passé que dans l'attribut `title={edition ?? mark}`. Sur tactile, `title` n'est pas consultable. Le commentaire du fichier (`revealed-cell.tsx:41-44`) reconnaît lui-même la troncature de « Jumelé ».
- **Conséquence** : sur mobile, impossible de lire l'édition d'une région/département ou de confirmer le statut « Jumelé » sans ouvrir le détail de la case (où l'information n'est pas explicitement reprise non plus). L'info clé de collection se perd dans un bandeau trop étroit.
- **Correction proposée** : afficher l'édition dans le détail modal (accessible au tap) ou remplacer « Éd. » par une pastille lisible, et ajouter un `aria-label` complet sur le bandeau.
- **Effort** : XS

### [P3] 17. Dette de composants : familles de boutons et jetons dupliqués

- **Preuve** :
  - Cinq familles de boutons coexistent avec des hauteurs, rayons et tailles de texte différents : `Button` (`min-h-11`, `rounded-[2px]`, `text-[11px]`, `components/button.tsx:24`), `primaryButtonClass`/`outlineButtonClass` (`min-h-11`, `text-[10px]`, `components/ui/button-classes.ts:8-11`), `plateLinkClass`/`primaryLinkClass` (`min-h-11`, `routes/releve.tsx:35`, `routes/decouverte.tsx:40`), `min-h-10`/`min-h-9` locaux dans `collection.tsx:305-312`, `market.*.tsx:52-55`, `card-picker.tsx:36`, et des boutons ponctuels `rounded-sm border-2` (`tickets.$ticketId.tsx:333`, `363`).
  - Tokens de métal dupliqués en dur dans le canvas : `FOIL_FALLBACK`, `FOIL_DEEP_FALLBACK`, `FOIL_HI_FALLBACK` (`components/scratch-cell.tsx:35-37`) recopient `--color-foil*` (`styles.css:34-36`), avec un commentaire d'alignement manuel.
- **Conséquence** : les écarts de cible tactile et de style ne sont pas corrigeables en un seul endroit ; un changement de palette dans `@theme` peut désynchroniser le rendu du métal gratté.
- **Correction proposée** : faire évoluer les variantes locales vers `Button`/`button-classes` au fil des écrans ; générer les fallbacks canvas depuis les mêmes constantes partagées ou centraliser les couleurs de foil dans `packages/shared`.
- **Effort** : M

*(Bilan des constats : 0 P0, 5 P1, 9 P2, 3 P3.)*

---

## 4. Écart entre ce que l'appli prétend être et ce qu'elle fait

| Ce que le code / la copie suggère | Ce qui se passe réellement | Où est la cassure |
|---|---|---|
| « Ouvrir le cabinet » depuis la vitrine (`content/home.ts:13`) | Ouvre `/decouverte` et **crée automatiquement une session anonyme + un ticket**, sans bouton ni explication. Le « cabinet » n'est pas atteint. | `routes/index.tsx:97-99` → `routes/decouverte.tsx:865-879` |
| « Essayer gratuitement » / « Ouvrez votre essai en un geste » (`content/decouverte.ts:13`, `:95-98`) | Le bouton n'apparaît quasiment jamais (auto-start) ; le seul geste demandé est de faire défiler la page jusqu'à la grille. | `routes/decouverte.tsx:153-158, 865-871` |
| « Découverte sans compte : deux tickets d'essai à gratter » (`content/decouverte.ts:7-24`) | C'est bien le cas, mais **sans aucun son** de grattage ni de révélation, sans réglage, et la grille est sous trois encarts de promesse. | `routes/decouverte.tsx:281-285, 633-675` ; `components/scratch-cell.tsx:519,677-680` |
| Un réglage unique « son » sur l'écran de jeu et un réglage « Retour sonore des révélations » dans le compte | Deux préférences séparées, toutes deux désactivées par défaut, aucune n'est découverte depuis l'autre écran ; activer le son du grattoir ne déclenche pas le son de révélation. | `lib/preferences.ts:15`, `packages/shared/src/reveal.ts:12`, `account/account-section.tsx:52-78`, `lib/reveal-feedback.ts:73-80` |
| Les points du compteur de grattages montrent les coups restants | Le composant n'en dessine que 4 au maximum, même quand un Station-service en ajoute 2 (texte « 6 grattages restants »). | `routes/tickets.$ticketId.tsx:384-400` ; `content/tickets.ts:37-40` |
| Un bouton en attente garde son libellé | Tout bouton `Button` affiche « Envoi… » pendant sa mutation, y compris « Obtenir un ticket » et « Ouvrir un nouveau ticket ». | `components/button.tsx:47` |
| La vitrine renvoie vers le cabinet et ses pages légales ; le visiteur peut se connecter | Aucun « Se connecter » sur `/` ; les liens légaux disparaissent sur `/decouverte` ; un compte existant déconnecté est traité comme un nouvel invité au CTA. | `routes/index.tsx:46-61,542-557` ; `routes/decouverte.tsx:79-91` ; `components/layout/app-shell.tsx:114-121` |
| Les champs se remplissent confortablement sur mobile | 15 px (et 13 px pour les filtres) déclenchent le zoom iOS et déplacent la mise en page. | `components/text-field.tsx:25` ; `routes/collection.tsx:302` ; `routes/market.index.tsx:49` |
| Les modales sont des dialogues accessibles | `aria-modal="true"` est posé mais le focus n'est ni déplacé ni piégé dans la plupart des `Sheet`, et le fond défile. | `components/ui/sheet.tsx:307-308` ; `components/layout/more-sheet.tsx` |
| En cas d'échec réseau, on peut réessayer sa case | La case se vide, l'erreur s'affiche, mais au clavier la case reste définitivement inerte ; au doigt il faut retoucher sans indication. | `components/scratch-cell.tsx:765-773, 846-852` ; `routes/tickets.$ticketId.tsx:97-99` |

---

## 5. Ce qui est déjà bon — à ne pas toucher

**FAIT VÉRIFIÉ :**

- **Le moteur de grattage canvas** : rendu métal en 8 couches déterministes, tampon de pinceau avec plateau et bord déchiqueté, DPR pris en compte, un seul `requestAnimationFrame` en vol, `ResizeObserver` qui préserve l'état gratté, lecture de couverture limitée (échantillonnage `SCRATCH_COVERAGE_STRIDE = 2`, contrôle au plus toutes les 120 ms), particules plafonnées à 40 (`components/scratch-cell.tsx:14-31, 422-479, 610-761` ; `packages/shared/src/ui.ts`).
- **La gestion tactile propriétaire** : `touch-none` sur la case et le canvas, capture du pointeur, un seul pointeur à la fois, gestion de `pointercancel`/`pointerleave`, un appui immobile efface bien, pas de scroll parasite pendant le grattage (`scratch-cell.tsx:765-820, 863-887`). L'Atlas a lui aussi un geste soigné : pincement, glisser, double-tap avec différé du clic, suppression du clic fantôme (`lib/atlas-gesture.ts`, `routes/atlas.tsx:900-1106`), `touch-action: none` limité à la carte (`styles.css:756-758`).
- **Alternative clavier et annonces** : chaque case non révélée est un vrai `<button>` avec `aria-label`, `aria-busy`, révélation par Entrée/Espace ; `aria-live="polite"` pour les révélations ; les cases verrouillées exposent un texte `sr-only` (`scratch-cell.tsx:846-901` ; `routes/decouverte.tsx:677-679` ; `routes/tickets.$ticketId.tsx:209-211`).
- **`prefers-reduced-motion` réellement implémenté des deux côtés** : côté JS, pas de gravats, pas de transition d'estompage, pas de ton de révélation (`scratch-cell.tsx:88-91, 485-495, 636-641, 652-653` ; `lib/reveal-feedback.ts`) ; côté CSS, neutralisation exhaustive des entrées de salle, sheens, overlays, halos, révélation Monument et transitions (`styles.css:2090-2191`). Les View Transitions sont conditionnées à la préférence (`styles.css:2090-2106`).
- **Safe areas et viewport** : `viewport-fit=cover` (`index.html:5`), `100dvh` et non `100vh` (`styles.css:204-205`, `app-shell.tsx:126`, `decouverte.tsx:44`), en-têtes avec `env(safe-area-inset-top)`, barre basse avec `env(safe-area-inset-bottom)` et gouttières `gutter-safe` (`styles.css:1405-1416`, `app-shell.tsx:45`, `bottom-tab-bar.tsx:47`). Aucun `100vh` trouvé dans le code.
- **Jetons de design uniques** : tout passe par `@theme` dans `styles.css:9-91` (couleurs, polices, rayons, ombres, easing), aucun `tailwind.config.ts` ; polices auto-hébergées avec `font-display: swap` et préchargement des deux principales (`index.html`).
- **Détail tactile sur les cartes** : le soulèvement au survol est réservé à `@media (hover: hover) and (pointer: fine)`, l'appui est rétroactif par `.press:active` et `.exhibit:active` (`styles.css:730-751, 1352-1362`) ; les planches utilisent des container queries et dégradent proprement sous 110 px / 80 px (`styles.css:501-543`).
- **Sheet** : fermeture par Échap, appui sur le voile, glissement depuis le bord bas avec seuil de distance/vitesse, sortie animée respectant `prefers-reduced-motion`, pas de `scale` cassant le centrage des dialogues `fade` (`components/ui/sheet.tsx:130-232, 255-327`). Le dialogue de bienvenue a, lui, focus initial, piège de Tab, restauration et confirmation par `aria-live` (`components/welcome-gift-dialog.tsx:95-172`).
- **États de chargement / vide / erreur** : présents sur la découverte, le relevé, le ticket (squelette `LoadingBoard`, `tickets.$ticketId.tsx:710-729`), la collection, avec messages dédiés et boutons Réessayer ; écrans « indisponible » de session (`SessionUnavailable`) ; page 404 en français avec coquille unique (`_root.tsx`).
- **PWA** : manifest complet et cohérent (icônes + maskable + apple-touch), service worker écrit à la main qui précache la coquille, ne sert le `index.html` hors ligne qu'en échec réseau (`NetworkOnly` sur `/api/`, `StaleWhileRevalidate` avec expiration sur `/blasons/`), et ne force jamais `skipWaiting` : l'invitation de mise à jour est explicite (`sw.ts:40-95`, `components/layout/pwa-update-prompt.tsx`, `lib/pwa.ts`).
- **Divers** : `html lang="fr"`, `aria-current="page"` sur les onglets et la navigation, focus visible global sur `:focus-visible`, icônes décoratives `aria-hidden`, bouton de partage et Réglages avec libellés accessibles.

---

## 6. Ce que je n'ai pas pu vérifier

- **Fluidité réelle du grattage** sur mobile modeste : FPS, coût de `getImageData` par case et latence serveur ressentie. Non mesuré ; il faudrait profiler sur un appareil 375 px (ex. iPhone SE / Android milieu de gamme) avec `Performance` et un réseau bridé.
- **Rendu visuel effectif** : je n'ai lancé ni serveur ni navigateur, donc pas de capture à 375 px, pas de Lighthouse, pas de mesure de LCP/CLS/INP, pas de vérification du FOUC blanc avant chargement du CSS, ni du comportement réel des `color-mix()` / `clip-path` sur WebKit.
- **Ratios de contraste sur fonds composés** : calculés sur les jetons plats ; les zones avec dégradés, `color-mix` ou superpositions (`vellum-2/40`, `bg-brass/10`) n'ont pas été mesurées au pixel ; à confirmer au contrasteur sur captures.
- **Comportements iOS spécifiques** : zoom au focus (règle connue, pas observée ici), absence de l'API Vibration, déverrouillage audio WebKit, capture de pointeur, `dvh` avec barre d'outils Safari.
- **Parcours hors ligne réel et installabilité** : non testés (Lighthouse PWA, installation, push reçu, clic notification).
- **Les salles secondaires listées en section 1** n'ont pas été auditées en profondeur ; des constats analogues (tailles, contrastes, focus) peuvent s'y trouver.
- **Contenu et équilibrage côté serveur** : taux de rareté, nombre réel de grattages gagnés, qualité des blasons/illustrations, données de production, analytics — **non vérifiable depuis la codebase**.
- **Tests e2e existants** (`packages/e2e/tests/mobile.spec.ts`, `core-loop.spec.ts`, etc.) : non exécutés ; leur contenu n'a pas servi de source de vérité.

---

## 7. Plan d'action — top 10 par impact / effort

| # | Action | Réf. constat | Effort | Pourquoi en premier |
|---|---|---|---|---|
| 1 | Passer tous les champs à ≥ 16 px sous 768 px | 4 | XS | Une ligne de style supprime le zoom iOS sur tous les formulaires et filtres ; impact mobile immédiat, risque quasi nul. |
| 2 | Réarmer la case et autoriser le clavier après échec de grattage | 3 | S | Répare une impasse d'accessibilité et rend l'erreur récupérable sans rechargement. |
| 3 | Centraliser focus trap + focus initial + restitution + verrou de scroll dans `Sheet` | 5 | S/M | Corrige d'un coup `MoreSheet`, `RevealedCellModal`, `CelebrationPepite` ; harmonise avec le dialogue de bienvenue. |
| 4 | Remonter la grille du ticket au-dessus des encarts sur `/decouverte` | 2 | S | Le visiteur atteint l'action centrale dans le premier écran ; aucune dépendance technique. |
| 5 | Rendre l'essai explicite (bouton réel) + ajouter « Se connecter » sur `/` + liens légaux dans `/decouverte` | 1, 11, 12 | S | Supprime la création de compte anonyme silencieuse, raccourcit le retour des joueurs, rétablit l'accès légal. |
| 6 | Corriger les contrastes des jetons texte (`oxide`, `danger`, `vellum/35-45`, `brass-deep` sur vélin) | 7 | S | Rend lisibles erreurs et métadonnées, sans refonte. |
| 7 | Porter les cibles tactiles à ≥ 44 px (cloche, liens de tête, liens secondaires du Relevé, boutons marché/collection/filtres) | 8 | S/M | Réduit les faux clics sur les contrôles quotidiens ; profite de la refonte des boutons. |
| 8 | Unifier le son en un seul réglage, l'exposer sur le ticket et sur `/decouverte`, ajouter un retour visuel au vibreur | 9 | S/M | Rend enfin audible le plaisir du grattage dans le tunnel d'acquisition et supprime la confusion des deux réglages. |
| 9 | Relever le plancher typographique (≥ 11 px métadonnées, ≥ 12–13 px interactif) | 6 | M | Améliore la lisibilité globale à 375 px ; systémique mais mécanique (tokens/classes). |
| 10 | Micro-corrections groupées : indicateur de grattages dynamique, `pendingLabel` sur `Button`, info « Édition » accessible au tap, fallbacks foil partagés | 10, 13, 16, 17 | XS | Lots rapides qui suppriment des incohérences visibles à faible risque, à faire par petits commits. |
