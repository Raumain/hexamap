# 08 — Journal des sessions (archive)

> Archive des entrées retirées de `.docs/03-active-task.md`. On ne l'ouvre que pour
> retrouver une décision passée ; le travail en cours vit dans `03`.
> Dernière mise à jour : 2026-12-16.

---
### 2026-12-09 — Le contexte de démarrage passe de 405 Ko à 12 Ko

Arbre `main`, non commité. Réorganisation documentaire et outillage : aucune règle de jeu, aucune
migration, aucun fichier de `apps/` ni de `packages/`.

**Le diagnostic, mesuré et non supposé.** La base OpenCode (`opencode.db`) porte les tokens réels
par message. Le contexte de première requête est passé de **51 558** (18/11) à **137 146** (09/12)
tokens pour une session principale, et de **35 652** à **131 277** pour un sous-agent : **+160 %**.
Sur 194 M de cache-read quotidiens, 57 démarrages payaient chacun ce préambule.

**La cause.** Le journal de session s'écrivait dans le fichier réinjecté : `03-active-task.md` a
grossi de 33,7 à 212,7 Ko, dont **81 % d'entrées de journal** (57 entrées, 22/11 → 09/12). Le
fichier « tâche active » ne contenait d'ailleurs **aucune tâche active** — treize lots clos.

**Ce qui change.**
- `.docs/03-active-task.md` : 216 063 → 2 370 octets. Les treize cartes closes partent dans
  `.docs/08-journal.md`, section « Cartes de tâches archivées » ; la table garde une ligne par lot,
  et les huit points ouverts de la v2 restent visibles dans `03`.
- `.docs/01-architecture.md` et `.docs/02-database.md` **ne sont plus injectés** : ils restent la
  source de vérité sur disque, récupérés par section.
- `.docs/INDEX.md` (neuf) : table « si je touche X, je lis Y §Z » **et** coût de chaque section.
  Généré par `scripts/docs-index.ts` (`bun run docs:index`), donc jamais périmé à la main.
- `AGENTS.md` : 6,8 → 5,2 Ko. Tables de pointeurs, suppression de la lecture obligatoire de
  `07-roadmap-v2.md`, et **contradiction levée** entre « ne pas commiter sans demande » (règle 8) et
  le paragraphe Git qui enchaînait commits et push sans condition.
- `scripts/ci-check.ts` gagne une **étape `1/6 Documentation`** : `docs:check` échoue si l'index est
  périmé **ou** si le contexte injecté dépasse 20 000 octets. Le budget est une porte, pas un
  avertissement.
- Config globale `~/.config/opencode/opencode.json` : le serveur MCP GitHub est désactivé
  (`enabled: false`). Zéro appel GitHub sur 5 000 messages analysés ; ses 44 schémas d'outils étaient
  chargés à chaque requête, y compris dans chaque sous-agent. `gh` 2.97 reste disponible en shell.

**Dédoublonnage de `02-database.md` (même jour).** Le §6 « Types Kysely » était la **copie
intégrale** de `packages/db/src/schema.ts` (8,8 Ko) : il est remplacé par un renvoi qui nomme les
trois formes d'une même vérité (contrat §4/§5 pour décider, migrations pour la base, `schema.ts` pour
le compilateur) et conserve la seule règle qui n'existait nulle part ailleurs — `bigserial` typé
`Generated<string>` par le driver `pg`. Le §7.1, en revanche, **n'était pas une copie** : c'est la
couche comportementale (transaction, ordre, idempotence, sémantique d'un horodatage). Seules huit
puces qui répétaient un index ou un `CHECK` du §4/§5 ont été retirées, et un préambule dit désormais
où vit le mécanique. `02` passe de 82 903 à 74 125 octets.

**Réglage du harnais (même jour).** `~/.config/opencode/opencode.json`, sur l'agent `fast` seul :
`mode: subagent`, `steps: 12`, un `prompt` court de reconnaissance en lecture seule, quatre outils
coupés (`webfetch`, `websearch`, `todowrite`, `question`) et `permission` en `deny` pour
`edit`/`write`/`bash`/`external_directory`. Deux témoins mesurés dans la même session : démarrage
**6 293** et **6 328** tokens, contre **120 250 – 126 254** avant les coupes, soit **−95 %**. Le
témoin fonctionnel a lu un fichier et rendu son nombre de lignes exact (183) : remplacer le `prompt`
ne lui a pas fait perdre sa capacité d'exploration. `instructions` n'est réglable qu'en **global**
(vérifié dans le schéma `AgentConfig`) ; le levier par agent est `tools`, qui retire le schéma de la
requête, tandis que `permission` bloque l'appel sans alléger la requête.

Étendu ensuite à `medium` (`steps: 40`, `todowrite`/`question`/`task` coupés) et `heavy`
(`steps: 60`), sur la même preuve : sur 8 988 appels de `medium`, `todowrite`, `question` et `task`
n'apparaissent **jamais**, et `heavy` n'a été échantillonné que sur 74 appels, donc on n'y coupe rien.
**Erreur trouvée par la mesure** : `websearch` avait été coupé sur `medium` alors qu'il l'utilise
14 fois ; il est rétabli. Démarrages mesurés, contre la moyenne réelle des sessions antérieures du
même agent : `fast` 63 818 → **6 310** (−90 %), `medium` 84 942 → **22 408** (−74 %), `heavy`
80 008 → **22 806** (−71 %). Les deux témoins fonctionnels ont lu un fichier et rendu un fait exact
(`docs:index` ligne 24, absence de budget dans `INDEX.md`) ; `heavy` a en revanche affirmé que le
seuil de 20 000 octets figurait dans `AGENTS.md`, ce qui est faux — il n'y a que dans `03`. Un
sous-agent reste à vérifier, jamais à croire.

**Mesures, dans Docker.** `bun run lint` vert (473 fichiers) ; `typecheck` vert sur les six
workspaces ; `docs:check` vert — **12 395 octets injectés** (`AGENTS.md` 5 153, `INDEX.md` 4 872,
`03` 2 370) pour un budget de 20 000, soit **≈ 3,3 k tokens contre ≈ 109 k**, **−96 %**.

**Non fait, et pourquoi.** Le `ci:check` complet n'a pas été rejoué : l'arbre de travail porte le
chantier en cours d'un autre agent, et la porte mesurerait son travail inachevé. Les étapes lanceur,
lint, typecheck et documentation sont vertes séparément.

**Ce que ce lot ne résout pas.** Le corpus reste dupliqué (le DDL de `02` §4, les types Kysely §6 et
les invariants §7.1 recopient `schema.ts` et les migrations). Il n'est simplement plus payé à chaque
session. Réduire le multiplicateur — 50 sous-agents × 131 k — demande un réglage du harnais, pas du
dépôt : `instructions` n'est réglable que globalement.

---

### 2026-12-09 — Le partage du Cartel ne déborde plus l'en-tête

Arbre `main`, non commité. Purement web et banc : aucun contrat d'API, aucune migration.

**Défaut trouvé par le titulaire, sur mobile.** « Le bouton est trop gros, le texte affiché une
fois cliqué fait déborder le nom de la salle. » À 390 px, l'en-tête du Cartel est un
`flex justify-between` : l'eyebrow à gauche, une colonne `shrink-0` à droite qui portait le bouton
**et** son annonce. L'annonce la plus longue (« Image téléchargée et texte copié : collez-les dans
votre réseau préféré. ») élargissait cette colonne et **recouvrait** « SALLE VI · LE CARTEL ». Le
bouton lui-même, une boîte bordée `outlineButtonClass` de 44 px, pesait à côté d'un texte mono de
10 px.

**Correction.** L'annonce **sort de la colonne de droite** : `CardShareButton` ne rend plus le
`<p>` et reçoit `onStatus?: (message: string) => void`, que la route branche sur un `useState` ;
le `<p role="status" aria-live="polite">` est monté par la route, **pleine largeur, sous la rangée
d'en-tête et au-dessus du `<h1>`** (`min-h-[1.25rem] break-words`), toujours présent pour que le
lecteur d'écran annonce le changement. Le bouton devient une **icône sans cadre ni fond** au repos
(`inline-flex min-h-11 min-w-11`, `text-brass/85`, survol laiton), **44 × 44 px conservés** —
l'accessibilité ne se négocie pas —, dans le vocabulaire du bouton « ← Retour » voisin ;
`outlineButtonClass` n'est plus importé par le composant. La rangée passe en
`flex items-center justify-between gap-3`, l'eyebrow reçoit `min-w-0` (il peut se replier) et le
groupe de droite resserre son écart à `gap-1`. Le libellé `shareDownloadedCopied` est raccourci en
« Image téléchargée et texte copié. » ; `shareDownloaded` reste « Image téléchargée. ».

**Le banc verrouille l'état vu par le titulaire.** `card-share.spec.ts` mesure désormais, à
390 px, que l'eyebrow reste lisible, qu'il ne passe pas sous le bouton de partage, que l'annonce
se place **sous** la rangée (jamais par-dessus), qu'elle ne sort pas de la fenêtre et que
`documentElement.scrollWidth === clientWidth` **après** l'annonce. Le cas du repli force la branche
`fallback-copied` — le presse-papiers, refusé en HTTPS headless, y est simulé — : c'est la plus
longue annonce, celle qui débordait, et elle n'était jusqu'ici pas exercée. Deux captures à
390 px : `card-share-entete-390.png` (au repos, remplacée) et `card-share-annonce-390.png`
(l'annonce affichée).

**Mesuré, dans Docker, sur l'état final.** `ci:check` vert aux cinq étapes — lint **472** fichiers,
typecheck sur les six workspaces, base préparée (migrations sérialisées), **945 spécifications** sur
**60 fichiers**, 0 échec (**6 648 `expect()`**), p95 du résumé d'Atlas **26,5 ms** pour un seuil de
200 ms, charge d'un département de 900 communes **360 927 octets**. Banc **ciblé**
`card-share.spec.ts` : 3 cas, 0 échec. Banc E2E **complet sur base neuve** (`down -v`, puis
`up -d --build`) : **201 cas, 0 échec, 0 instable** — `chromium` 135, `pwa` 8, `Pixel 7` 29,
`iPhone 13` 29.

**Preuve visuelle (règle 10).** La capture `card-share-annonce-390.png` relue : l'eyebrow
« — SALLE VI · LE CARTEL » tient sur une ligne, les deux cibles de 44 px (partage, puis
« ← RETOUR ») à droite, et « Image téléchargée et texte copié. » seule sur sa ligne **sous** la
rangée, sans chevauchement ni débordement horizontal.

---

### 2026-12-09 — Le Cartel partage une image de sa carte

Arbre `main`, non commité. Purement web : aucun contrat d'API, aucune migration, aucune
visibilité de carte modifiée.

**Ce qui est livré.** Un bouton icône de 44 px à droite de l'en-tête du Cartel
(`components/card-share-button.tsx`), `aria-label` et `title` « Partager cette carte »,
`aria-busy` et `disabled` pendant la composition, une annonce `role="status"` sous lui. L'image
1080 × 1350 est composée au canvas par `lib/card-share.ts` depuis les jetons de `styles.css` et
`RARITY_ACCENT_HEX` : carton de métal à la rareté, vélin, blason, nom auto-ajusté sur trois
lignes, sceau hexagonal et score. La plomberie générique (jetons, polices, découpe, chargement
d'image, encodage) est extraite dans `lib/share-canvas.ts` ; `lib/atlas-share.ts` l'importe sans
changer de comportement. Le partage natif est tenté, le repli télécharge et copie le texte, une
annulation n'émet rien, et l'image ne lie jamais `/card/:id` (`403 CARD_NOT_VISIBLE` pour un
tiers) : l'invitation finit sur l'origine. Six clés ajoutées à `CARD_DETAIL` (plus la ligne
d'invitation de l'image), contrat au §4.11 de `.docs/01-architecture.md`.

**Mesuré, dans Docker.** `bun run typecheck` vert sur les six workspaces ; `bun run lint` vert
(471 fichiers) ; `bun run --cwd apps/web build` vert (API, web, service worker `dist/sw.js`, PWA).

**Mesuré, dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base préparée,
**945 spécifications** sur 60 fichiers, 0 échec (6 652 `expect()`), p95 du résumé d'Atlas
**45,4 ms** pour un seuil de 200 ms. Banc E2E **complet sur base neuve** (`down -v`, puis
`up -d --build`) : **201 cas, 0 échec, 0 instable** — `chromium` 135, `pwa` 8, `Pixel 7` 29,
`iPhone 13` 29 — dont les trois cas neufs de `packages/e2e/tests/card-share.spec.ts` : le partage
natif reçoit **un seul** `File`, `image/png`, dont la signature et l'en-tête IHDR disent
**1080 × 1350** ; le repli télécharge un `hexamap-….png` (PNG relu) et annonce « Image
téléchargée. » ; et l'en-tête du Cartel porte le bouton à côté de « Retour » à 1280 px comme à
390 px, sans débordement horizontal (`scrollWidth === clientWidth`). Le texte partagé ne contient
jamais `/card/` et finit par l'origine.

**Rejoué sur l'état final** (après `CARD_DETAIL.scoreUnit` dans l'en-tête du Cartel) : mêmes
comptes stables — **945 spécifications** sur 60 fichiers, **201 cas** E2E — pour **6 651
`expect()`**, un p95 de **36,2 ms** et un lint à **472 fichiers**.

**Preuve visuelle (règle 10).** `.docs/sessions/partage-carte/captures/` :
`carte-partagee-1080x1350.png` — l'image réellement remise au partage par le banc, 551 945 octets,
relue : carton d'argent (Rare), en-tête `COMMUNE` / `E2E-C-RARE-0`, blason du banc, nom sur deux
lignes, « RARE » entre ses filets, sceau `R` et le score **« 750 pts »** — nombre puis unité —
puis « Collection de e2e-… » et la ligne d'invitation ; `card-share-entete-1280.png` et
`card-share-entete-390.png` — l'icône de partage à gauche de « ← Retour ».

**Défaut corrigé sur relecture visuelle.** Le premier rendu posait l'unité à *gauche* du nombre
(« pts 750 ») : le pied mesurait le score puis reculait le libellé de sa largeur. Le groupe est
désormais mesuré dans l'ordre — nombre, blanc, unité — puis posé pour finir exactement à la marge
droite, l'unité légèrement remontée, et le mot vient de `CARD_DETAIL.scoreUnit`, que le Cartel
emploie aussi. Image recapturée, cas E2E ciblé rejoué (3/3).

**Écarts.** La carte photographiée est une fixture du banc (`E2E-C-RARE-0`, 750 pts) : la base E2E
ne contient aucune commune réelle, donc le blason est celui de son référentiel de test. La branche
`fallback-copied` (presse-papiers accordé) n'est pas exercée — en HTTPS headless,
`navigator.clipboard.writeText` est refusé, comme pour le partage de L'Atlas — et l'annonce
assertée est donc exactement « Image téléchargée. ». L'annulation n'a pas son propre cas ici : le
même module `lib/share.ts` la verrouille déjà par `atlas-share.spec.ts`.

### 2026-12-09 — Les huit surfaces superposées passent par un seul châssis

Arbre `main`, non commité.

**La demande.** « Il faut partout » : le même geste que la feuille « Plus » pour le tiroir des
planches (ajouter une région, un département, une commune, une rue) et pour les propositions de
troc — puis pour les autres.

**Un inventaire avant une ligne de code.** Huit surfaces, quatre ancrages : collé en bas à toute
largeur (feuille des salles, tiroir d'emplacement), bas sur mobile et centré au-delà (troc,
confirmation d'achat), centré verticalement (partage de L'Atlas, suppression d'un tableau,
révélation, célébration). Chacune réécrivait son voile, son `Échap` et sa fermeture. La primitive
`components/ui/sheet.tsx` prend la mécanique, les appelants gardent leur mise en page : aucun
`panelClassName` n'a changé, et les huit surfaces se relisent à l'identique.

**Deux vrais défauts trouvés par le banc, pas par le typecheck.**
1. **Le voile passait devant les panneaux centrés non positionnés** : `fixed inset-0`, il se peignait
   au-dessus d'un panneau statique posé dans une grille de centrage, et Playwright le voyait
   intercepter chaque clic (`sheet-veil … intercepts pointer events`) sur la modale de célébration
   et sur le partage d'Atlas. Il porte désormais `-z-10` : le conteneur forme un contexte
   d'empilement, le voile reste au-dessus de la page et sous tous ses enfants.
2. **L'entrée animée faisait mesurer des panneaux en vol.** Deux cas de géométrie (tiroir dans la
   fenêtre, lignes qui ne se recouvrent pas) lisaient `boundingBox()` pendant les 240 ms de montée :
   `458,56` puis `482,27` pour un plafond de `421`. Les helpers attendent maintenant l'arrêt
   (`transform → 'none'`, ou `opacity → '1'` pour un fondu) — aucune assertion relâchée.

**Un défaut d'hygiène du banc, révélé par le même passage.** `palmares.spec.ts` a échoué une fois
sur « la salle retient le meilleur tableau du joueur » : une autre spec laissait un tableau au même
compte, de score supérieur, qui coiffait le tableau aligné soumis. Le cas nettoie désormais les
tableaux du joueur avant de soumettre, comme `palmares-competitif.spec.ts`. Le défaut était latent,
pas causé par ce lot.

**Quatre cas neufs.** « la feuille des salles secondaires monte du bas » (parcourt l'animation :
`getAnimations()`, pause, `currentTime` 0 → 120 → 240, montée strictement monotone et course égale
à la hauteur, plus une image figée à mi-course) ; « un glissement vers le bas referme la feuille » ;
« un glissement trop court laisse la feuille ouverte » (retour élastique) ; « le tiroir de sélection
se referme au glissement ». Les deux gestes sont réels sur les deux moteurs — CDP sur Chromium,
souris sur WebKit — et `dragSheetDown` part du centre de la poignée, jamais d'un décalage fixe.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 466 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 588 `expect()`), p95
du résumé d'Atlas **30,6 ms** pour 200 ms. Banc E2E complet sur base neuve (`down -v`,
`up -d --build`) : **198 cas, 0 échec, 0 instable** (`chromium` 132, `pwa` 8, `Pixel 7` 29,
`iPhone 13` 29).

**Ce qui n'est pas fait.** Un panneau centré ne se tire pas vers le bas — il n'a pas de course, et
le laisser suivre le doigt serait un mensonge ; il s'efface. La page derrière un overlay continue
de défiler (comportement antérieur, hors périmètre). Et le glissement ne part que de la poignée et
de l'en-tête : glisser la **liste** vers le bas demanderait `touch-action: none` sur elle, donc un
défilement réécrit à la main.

### 2026-12-09 — La feuille « Plus » monte et se referme au doigt

Arbre `main`, non commité.

**La demande.** Le menu du bouton « Plus » apparaissait d'un coup. Il devait monter du bas avec une
animation douce, et se fermer en le faisant descendre au doigt sur mobile.

**Deux mouvements, deux natures.** L'entrée est un `@keyframes` (`.sheet-enter`, 240 ms,
`var(--ease-cabinet)`, `backwards`) : une feuille qui naît à `translateY(100%)` n'a pas besoin
d'état pour démarrer. La sortie est une **transition écrite par le composant**, parce qu'elle part
parfois du doigt : `requestClose(fromOffset)` reprend la feuille là où le glissement l'a laissée,
calcule sa durée sur la course restante, fait fondre le voile, et n'appelle `onClose` qu'à la fin.
Sous `prefers-reduced-motion`, elle est immédiate. Le cinquième contrôle passe par la même poignée
(`MoreSheetHandle`) pour ne pas démonter la feuille d'un coup quand on rappuie dessus.

**Le défaut que le banc a trouvé n'était pas dans le test.** Le premier glissement échouait sur
Pixel 7, puis sur iPhone 13 après correction du premier. Deux sondes successives ont nommé la
cause, sans la deviner : la première a montré que la feuille était encore **en vol** au moment où
le test mesurait sa boîte (le doigt partait dans la liste) ; la seconde, sur WebKit, a montré un
`pointerdown` reçu puis **aucun** `pointermove` — le premier mouvement de 50 px sortait d'une zone
de 64 px, et WebKit n'accordait pas la capture de pointeur, donc le geste se terminait sur un `<a>`.
Le correctif est dans le composant, pas dans le cas : les `pointermove`/`pointerup`/`pointercancel`
sont écoutés sur `window` en phase de capture et filtrés par `pointerId`. Un vrai iPhone aurait eu
le même défaut.

**Trois cas neufs, dont un qui mesure le mouvement.** « la feuille monte du bas » parcourt
l'animation (`getAnimations()`, pause, `currentTime` 0 → 120 → 240), asserte que la position décroît
strictement et que la course vaut la hauteur de la feuille, puis fige une image à mi-course. « un
glissement vers le bas referme la feuille » joue un vrai geste — CDP sur Chromium, souris sur
WebKit — et vérifie le démontage et le retour du focus. « un glissement trop court laisse la feuille
ouverte » prouve le retour élastique : la feuille revient à son ordonnée d'origine. Le helper
`dragSheetDown` attend l'arrivée de la feuille et part du **centre de la poignée**, jamais d'un
décalage fixe.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 465 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 597 `expect()`), p95
du résumé d'Atlas **13,6 ms** pour 200 ms. Banc E2E complet sur base neuve : **196 cas, 0 échec,
0 instable** (`chromium` 132, `pwa` 8, `Pixel 7` 28, `iPhone 13` 28).

**Captures relues.** `.docs/sessions/feuille-montante/captures/feuille-a-mi-course-pixel7.png` et
`-iphone13.png`. Sur la première, la ligne de la salle « Chaque bordereau porte seize cases de
carbone et… » se lit au-dessus du bord de la feuille et « Mon compte » est coupé par le bas de la
fenêtre : la feuille est plus bas que son arrivée, donc elle monte. Les deux moteurs donnent la même
image.

**Ce qui n'est pas fait.** La feuille ne verrouille pas le défilement de la page derrière elle —
comportement antérieur, hors périmètre, et le voile couvre l'écran. Seuls la poignée et l'en-tête
sont saisissables : glisser la liste vers le bas ferme la feuille sur iOS, mais le permettre
demanderait `touch-action: none` sur la liste, donc un défilement réécrit à la main, ce que la
salle n'a pas.

### 2026-12-09 — Le Cartel ne déborde plus sur mobile

Arbre `main`, non commité. Deux classes Tailwind, aucun fichier de `packages/`, aucune migration,
aucune route.

**Le défaut.** Sur `/card/:id`, une carte dont le blason porte un crédit long — l'URL
`https://commons.wikimedia.org/wiki/File:Blason_département_Bouches-du-Rhône.svg` — élargissait la
page : `documentElement.scrollWidth` valait **422 px** pour un viewport de 390 px, d'où un
défilement horizontal, un vide à droite et une gouttière droite visuellement mangée.

**La cause, mesurée et non devinée.** Le crédit est un `<p>` de `text-[9px]` monospace dont le
dernier mot est une URL sans espace. Ce jeton insécable fixait le `min-content` du bloc
`CardMount` à ≈ 402 px. La colonne gauche de la grille (`div.lg:sticky…`) n'avait pas `min-w-0` :
son minimum automatique valait donc son `min-content`, et la piste unique de la grille s'élargissait
à 402 px. Les quatre autres cartes essayées (commune longue, région longue, rue CRAFT + badge,
département) ne débordaient pas : seul le crédit de blason déclenchait le défaut.

**Le correctif.** `min-w-0` sur la colonne gauche de la grille (comme la droite l'avait déjà), pour
qu'une piste puisse rétrécir quelle que soit sa donnée ; `break-words` sur le crédit du Cartel **et**
sur celui de la modale de révélation (`components/revealed-cell-modal.tsx`), qui portait la même
absence de garde. Le crédit reste lisible en entier, sur trois lignes.

**Mesuré dans Docker, au navigateur.** Quatre cartes (département à crédit long, commune au nom
long, rue CRAFT avec badge, région longue) × quatre largeurs (320, 360, 390, 414) :
`scrollWidth === clientWidth` partout, avant comme après rechargement, et le crédit replie à la
largeur de sa boîte. `ci:check` vert aux cinq étapes — **932 spécifications** sur 59 fichiers,
0 échec (6 583 `expect()`), p95 du résumé d'Atlas **38,0 ms** pour 200 ms. Banc E2E complet sur
base neuve (`down -v`, `up -d --build`) : **190 cas, 190 passés, 0 échec**.

### 2026-12-09 — Le rattrapage des scores de rénovation

Branche `fix/backfill-renovation-score`, partie de `main`. Rien n'est commité : le découpage
appartient au titulaire.

**Le défaut, sans base.** `resolveCardMeta` applique `renovationBonus` depuis le correctif du
2026-12-07 ; les cartes COMMUNE/RUE révélées avant portent encore `score_base` malgré une rareté
élevée d'un palier. Le score est donc inférieur de 200 à 1 500 points au barème.

**La décision est pure, l'écriture est gardée.** `evaluateRenovationBackfill` tranche carte par
carte : corrigeable par la voie référentielle (`score = score_base`, palier suivant exact) ou, quand
la base du référentiel a bougé, par la voie du barème (`palier(score) = rareté − 1`) ;
`ALREADY_CORRECTED` rend le rejeu idempotent ; `TIER_GAP`, `BOUNDARY` et `NOT_A_BASE`
sont signalés sans être touchés ; CRAFT, région et département sont exclus. Le service ne réécrit jamais
`tableaux.score` d'une semaine close et, avant `user_cards.score`, il règle les jours passés
concernés (le classement quotidien lit la carte, pas le tableau), tout sous
`pg_advisory_xact_lock` sur la clé de l'ordonnanceur. La CLI est en dry-run par défaut.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes : lint 465 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 586 `expect()`),
p95 du résumé d'Atlas **34,9 ms** pour un seuil de 200 ms, charge d'un département de 900 communes
**360 927 octets**. La revue indépendante n'a trouvé aucun bloquant et un défaut de robustesse,
corrigé : le `::bigint` des rues est désormais gardé dans un `case` (comme `orphan_user_cards`),
et la spec sème une rue rénovée corrigée et une rue au `ref_code` non numérique qui ne lève pas.

**Rapport à blanc sur la base de dev.** 532 cartes balayées, **0 corrigeable par le référentiel,
3 corrigeables par le barème**, **16 déjà correctes, 0 ambiguë** — les 3 s'écriraient sous
`--apply` (les rues dont la base du référentiel avait bougé, jusqu'ici signalées ambiguës), le
reste est reconnu à jour ou déjà corrigé. Aucun tableau de la semaine courante ne cite une carte
corrigée, et aucun jour passé n'est figé sur ce jeu. Le `--apply` appartient au titulaire.

**Non fait, et pourquoi.** Le banc E2E n'est pas rejoué : le lot n'ajoute ni route, ni écran, ni
chemin de données traversé par un navigateur, et le backfill n'écrit jamais sur la base E2E. La
vérification visuelle n'a pas d'objet, faute de surface.

### 2026-12-09 — L'anneau du Cartel suit l'arc de l'électrum

Branche `fix/mythique-anneau-arc`, partie de `main` (`c154c46`).

**Le défaut.** Sur une carte MYTHIQUE, `data-treatment="electrum"` courbe le vélin (`.plate-field`,
`border-radius: 36% 36% 3px 3px / 12% 12% 3px 3px`, plus le `clip-path` à chanfrein bas). Les quatre
filets guillochés de `.cartel-plate::before` restaient un rectangle : celui du haut filait droit
**sous** la courbure, et ses extrémités tombaient hors du rognage latéral. L'anneau cessait de se
lire comme un cadre sur ce seul palier.

**Le correctif** est une règle, placée juste après `.cartel-plate::before` dans `@layer utilities` :
`[data-treatment="electrum"] > .cartel-plate::before` remet `background: none` — le raccourci efface
bien les quatre bandes — et pose une bordure `1px dotted var(--plate-corner)` au **même rayon** que
la planche. La bordure est la seule forme que le navigateur fait tourner avec le rayon de bordure ;
son pas est un peu plus serré que les bandes à 1 px sur 4 px, c'est le prix d'un tracé qui tourne.
Aucune couleur littérale, aucun jeton ajouté, aucun composant TSX, aucune migration. Les autres
paliers ne bougent pas : leur sommet est droit ou chanfreiné, et les bandes y sont justes.

**Vérifié à l'œil, hors application.** Les règles réelles ont été rendues dans un banc isolé
(Chromium headless, mêmes déclarations) : le pointillé passe d'une ligne droite sous l'arc à une
courbe qui l'épouse. Aucune capture sur une vraie planche Mythique : la base de développement
n'expose ni carte Mythique ni session utilisable, et le banc E2E ne couvre pas ce cas — c'est le
seul contrôle restant, sur le Cartel d'une Mythique. `bun run lint` (Docker) est vert (459 fichiers).

Fichiers : `apps/web/src/styles.css`, `DESIGN_SYSTEM.md` §7.1, cette entrée.

### 2026-12-09 — L'achat du Comptoir passe par une confirmation

Arbre `main`, lot livré sur `feat/market-confirmation-achat` ; le découpage appartient au titulaire.

**Le défaut.** `onBuy` appelait `buyMutation.mutate(listing.id)` directement : le premier appui sur
« Acquérir » débitait le solde et transférait la carte, sans retour. Un achat par erreur était
irréversible, et le seul rempart était un second clic impossible.

**La feuille.** `components/market/confirm-buy-dialog.tsx` reprend le motif de `propose-trade`
(`OverlayPortal`, `role="dialog"`, `aria-modal`, `aria-labelledby`/`aria-describedby` par `useId`,
`Escape` dans un `useEffect`, focus rendu à la fermeture). Deux écarts voulus : le **focus initial
va sur « Annuler »** — un Entrée réflexe ne doit pas acheter —, et la fermeture rend le focus au
bouton déclencheur, capté par une ref posée dans la route (`onBuy(trigger)` transmet
`event.currentTarget`, un appui tactile ne focalisant pas toujours le bouton). L'erreur de la
mutation s'affiche **dans** la feuille (`role="alert"`, `marketErrorMessage`) ; le bandeau global de
la salle ne réapparaît qu'une fois la feuille refermée, pour ne pas doubler l'annonce aux lecteurs
d'écran.

**Aucun texte en dur.** Cinq clés et un formateur ajoutés à `MARKET` (`buyConfirmTitle`,
`buyConfirmWarning`, `buyConfirmConfirm`, `buyConfirmCancel`, `priceLabel`, `pointsLabel`). Une
sixième, `buyConfirmClose`, a été retirée avec son bouton « Fermer » : il faisait doublon avec
« Annuler » et n'ajoutait rien, le dialogue se fermant déjà par « Annuler », `Escape` et le clic sur
le fond. Aucune couleur littérale : `cabinet`, `vellum`, `brass`, `danger`, `shadow-lifted`.

**Le banc : la fixture n'est pas touchée.** `market-fixture.ts` ne porte qu'**une** annonce, que le
cas « double-appui » consomme déjà (route réelle, achat possible dès que le solde le permet) ;
l'ajouter au fixture aurait fait disputer une seule ligne à deux cas parallèles. `market-buy.spec.ts`
sème donc sa propre annonce du vendeur E2E (prix 421, nettoyage des restes puis insertion),
crédite l'acheteur du **prix exact** et restaure son solde au teardown ; il n'écrit aucun
référentiel. Il asserte les quatre temps : le clic ouvre la feuille **sans requête** et le focus est
sur « Annuler », « Annuler » ferme et rend le focus, `Escape` ferme sans acheter, puis « Acheter »
envoie exactement une requête et l'annonce quitte la salle. `mobile.spec.ts` a été **réécrit** sans
être relâché : il ouvre la feuille, vérifie que `buyCalls` vaut 0 à l'ouverture, puis double-clique
le bouton d'achat de la feuille (`/Acheter|Achat…/`, puisque son libellé change pendant l'attente)
et exige `buyCalls === 1`.

**Mesuré dans Docker.** `lint` vert (458 fichiers, après un premier passage rouge sur un seul
retour à la ligne de `market-buy.spec.ts`), `typecheck` vert sur les six workspaces, `build` web vert
(API, web, service worker, PWA), `bun test packages/spec` **896 pass / 0 fail** (57 fichiers,
6 456 `expect()`, p95 du résumé d'Atlas 103,8 ms). Banc E2E ciblé sur base neuve (`down -v`,
`up -d --build`) : **3 cas, 0 échec, 0 instable** (chromium 1, Pixel 7 1, iPhone 13 1).

**Ce qui n'est pas fait.** Le banc E2E **complet** n'a pas été rejoué, seul le sous-ensemble marché
(3 cas) l'a été ; le changement ne touche ni requête, ni donnée, ni route d'API, et le double-appui
couvre le seul cas voisin. Aucune capture à 390 px de la feuille : la feuille est en `max-w-md` et
`p-4`, donc plus étroite que la fenêtre à 390 px, et le banc mobile n'ouvre pas la feuille.


### 2026-12-08 — Retours du 2026-12-08 · angles et libellés

Branche `feat/cabinet-vivant`, **non commité**. Purement web et documentaire : aucun fichier de
`packages/`, aucune migration, aucune route, aucun nœud DOM ajouté (le retrait en **retire**).

**Les ornements sortent du papier.** `.plate-field` perdait son texte sous une bande guillochée de
10 px en tête et huit équerres de coin. L'en-tête d'une planche s'écrit à 3,5–4,5 % du papier, donc
la bande et les équerres se superposaient au libellé et au code. Ils sont **supprimés** : il reste
les deux lumières chaudes, la fibre diagonale (des matières), le gaufrage et le filet intérieur du
métal. `--plate-corner` reste déclarée, c'est le cadre du Cartel qui la consomme.

**Le Cartel garde ses ornements, son texte s'en écarte.** L'anneau guilloché est à `inset: 4px`, les
fleurons à `inset: 7px` + 10 px. Le rembourrage passe de `px-[5%] pt-[4%] pb-[4%]` à
`px-[6.5%] pt-[5.5%] pb-[5%]` : à 300 px, les fleurons occupent les 17 derniers pixels et le texte
commence à 19,5 px ; à 460 px, 17 contre 29,9 px. Aucun texte ne touche plus un ornement.

**Les textes qui n'apportaient rien disparaissent.** « Spécimen » (en-tête d'une Rue), le paragraphe
« Gravure · La vue » du Cartel, et **toute la ligne d'édition** (`Édition … · N° … · Hexamap`) qui
répétait le code déjà en en-tête et la rareté déjà au pied. Conséquence : le champ `plate` de
`CATEGORY_META` n'avait plus d'utilisateur, il est retiré du type et des quatre entrées. Le repli
« Écu » d'un Département sans blason suit la même règle et disparaît : ce n'est pas une donnée. Le
bloc CSS `.cartel-body::before` (et son `flex-wrap`) est supprimé avec `data-edition`.

**Fichiers.** `apps/web/src/styles.css`, `components/ui/cards/{detailed-plate,rue-card,
departement-card,card-shell}.tsx`/`.ts`, `lib/category-theme.ts`, `DESIGN_SYSTEM.md` §7,
`.docs/01-architecture.md` §4.9, ce journal.

**Budget DOM.** Aucun nœud ajouté : « Spécimen », « Gravure · … », la ligne d'édition et « Écu »
étaient des nœuds ou des pseudo-éléments de moins. Les planches restent à **16 / 17 / 16 / 17**
nœuds non-SVG pour Région, Département, Commune, Rue (limite 18) ; le Cartel reste sous 26.

**Le mot « rue » du Cartel suit la même règle.** La colonne du sceau affichait « rue » en italique,
en doublon de l'en-tête « RUE » (les autres catégories y portent leur blason). Elle disparaît pour
une Rue : la colonne n'est plus rendue, le titre prend toute la largeur. Un nœud de moins.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 430 `expect()`), p95 du résumé d'Atlas **23,6 ms**
pour 200 ms. `bun run build` vert, feuille **85,33 Ko bruts / 16,06 Ko gzip** (elle perd 2,5 Ko avec
les ornements retirés). Le budget DOM ne peut que baisser : le lot retire quatre textes et un
pseudo-élément, les planches restent **≤ 16 nœuds** pour une limite de 18.

**Ajustement de l'arc mythique (même jour).** Le sommet du vélin électrum passe de
`42% 42% … / 14% 14% …` à `36% 36% … / 12% 12% …` : la courbe est un peu moins haute, l'en-tête
et le blason restent sous l'arc (rembourrage de 12 % conservé). Capture `mythique-arc.png`.

**Filets amincis (même jour).** L'échelle `borderWidth` passe de `1/2/2/3/3/4` à **`1/1/2/2/2/3`** :
dans les listes, les cadres se lisaient trop lourds. L'anneau de métal de 2 px n'est conservé que
pour l'électrum (3 px de filet) ; les paliers à 2 px retrouvent un anneau de 1 px, sans quoi il
mangeait le motif à 56 px. La rareté reste lisible par la couleur, la lueur et la silhouette.

**Captures relues (règle 10).** `planche-1…4.png` : plus de bande ni d'équerres sur le vélin, les
libellés « RÉGION »/« RUE » et les codes ne touchent plus un ornement. `cartel-planche.png` montre
le Cartel d'une Commune réelle (Wolfgantzen, obtenue par un compte de sonde) : en-tête, gravure,
blason, cartouche et pied sont dégagés des fleurons, et il n'y a plus ni ligne d'édition, ni
« Gravure ». La branche « Rue » du Cartel (colonne du sceau retirée) est vérifiée par le typecheck
et par revue, pas par une capture : le tirage du compte de sonde n'a pas rendu de rue.

### 2026-12-08 — Les planches deviennent des objets frappés

Branche `feat/cabinet-vivant`, **non commité**. Aucun fichier de `packages/`, aucune migration,
aucune route, aucune dépendance : uniquement `apps/web` et la documentation.

**Le cadre ne ressemble plus à une bordure.** `styles.css` remplace le biseau neutre de
`.plate-edge::after` par un `conic-gradient` de douze arrêts teinté par `--plate-metal` (reflet
d'acier), à 2 px sur `email`/`or`/`electrum`, 1 px ailleurs. `.plate-field` devient du papier
gaufré : deux lumières chaudes, une fibre, une bande guillochée de 10 px, huit équerres de coin
et un gaufrage, tous en dégradés — zéro nœud. `cardShellProps` pose `data-treatment`, qui choisit
la silhouette `cqi` du vélin : rectangle (étain), chanfreins 2/3/4/5 cqi, encoches en V (émail,
or), sommet en arc (électrum, avec 12 % de rembourrage pour que l'en-tête ne soit jamais rogné).

**Les gravures sont refaites.** `components/ui/cards/engravings.tsx` centralise les quatre
dessins, partagés par la planche compacte et le Cartel : topographie avec rose des vents à huit
branches, écu avec lambrequins et couronne, village déterministe à neuf-douze bâtiments (clocher,
rivière, sillons, oiseaux), spécimen typographique avec tampon et signature. Les hachures passent
par `<pattern>` ; les traits fins restent `non-scaling-stroke`. `commune-vignette.ts` expose les
nouvelles géométries, toujours sans aléatoire au rendu.

**Le Cartel.** Cadre orné en pseudo-éléments (anneau guilloché, fleurons d'angle), ligne
d'édition lue depuis `data-edition`, double filet à fleuron, zone de gravure agrandie et grand
sceau. **Aucun nœud React ajouté** : le budget de 26 reste tenu par construction, comme celui de
18 des planches (16/17/16/17 avant, inchangés).

**Fichiers.** `apps/web/src/styles.css`, `components/ui/cards/{card-shell,engravings,
region-card,departement-card,commune-card,rue-card,detailed-plate}.tsx`,
`lib/commune-vignette.ts`, `DESIGN_SYSTEM.md` §7, `.docs/01-architecture.md` §4.9, ce journal.

**Non fait (règle 10).** Aucune exécution : `ci:check`, le budget DOM et les captures sont à
jouer dans Docker par le titulaire. Le budget est structurellement inchangé (aucun élément
ajouté), mais il n'a pas été re-mesuré ici.

### 2026-12-08 — Ajustements du 2026-12-08 : marque du ticket, halo, cadres

Branche `feat/cabinet-vivant`, **non commité**. Purement web et cosmétique : aucun fichier
de `packages/`, aucune migration, aucune route, aucun nœud DOM ajouté.

**La marque du ticket était fausse.** Le support métallique d'une case dessinait
`HEXAGONE` (`scratch-cell.tsx`) ; il porte désormais `HEXAMAP`, centré par `textAlign`
comme avant (aucune largeur calculée ni `letterSpacing`, donc rien d'autre à ajuster).
La seule autre occurrence affichable de « HEXAGONE » n'existe pas : les autres sont des
commentaires et le mot « hexagone » au sens géométrique (sceaux). La fixture
`packages/spec/fixtures/web-dist/index.html` n'a pas été touchée.

**Le halo de révélation ne se voyait jamais.** `.reveal-halo::after` était en
`z-index: -1` dans un contexte `isolation: isolate` : le fond opaque de la planche
(`bg-vellum`) le recouvrait. Il passe au-dessus du contenu (`z-index: 1`, toujours sous
le bouton d'ouverture en `z-10`) et devient un **anneau** (transparent au centre,
color-mix de laiton sur le pourtour) : 460 ms `var(--ease-cabinet)`, `scale(0.88)` →
`scale(1.12)`, crête d'opacité 0,9, `forwards`. L'animation ne touche que `opacity` et
`transform`, `pointer-events: none` reste, et la branche `prefers-reduced-motion` coupe
l'animation.

**Les planches manquaient de relief.** Quatre changements sans un nœud de plus :
l'échelle des filets (`borderWidth` 1 / 2 / 2 / 3 / 3 / 4), une lueur de métal par
traitement en `box-shadow` statique (aucun filtre, `var(--shadow-lifted)` conservée), une
bande d'édition de 3 px et un filet intérieur via `.plate-field` (métal passé par
`--plate-metal`, typé sans `any`), et un anneau de métal net dans le sceau (`::before`).
La classe `.plate-field` est posée sur le `<div>` de vélin des quatre planches **et** de
leurs variantes `decorative`. `detailed-plate.tsx` (Le Cartel) n'a pas été enrichi : sa
composition en quatre zones réservées se passerait mal d'une bande en tête qui
concurrencerait la bande de gravure.

**Assertions.** Aucune n'encode l'ancienne échelle : `design-system.spec.ts` asserte
seulement `borderTopWidth >= 1`, ce qui reste vrai. Le budget de ≤ 18 nœuds est inchangé
(classes et pseudo-éléments uniquement). Contraste : le centre de la planche reste du
vélin clair, donc le libellé de catégorie et le score gardent `text-ink`.

**Fichiers.** `apps/web/src/components/scratch-cell.tsx`,
`apps/web/src/lib/rarity-theme.ts`, `apps/web/src/components/ui/cards/card-shell.ts`,
`region-card.tsx`, `departement-card.tsx`, `commune-card.tsx`, `rue-card.tsx`,
`apps/web/src/styles.css`, `DESIGN_SYSTEM.md` §7, `.docs/01-architecture.md` §4.9, ce
journal.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 441 `expect()`), p95 du résumé d'Atlas **32,4 ms**
pour 200 ms. `bun run build` vert (feuille 78,94 Ko bruts / 15,09 Ko gzip ; service worker et PWA
générés).

**Le halo, vérifié pour de vrai.** La sonde de navigateur lit le pseudo calculé
(`background-image` = anneau, `opacity: 0.9`, `z-index: 1`, animation `reveal-halo` en cours) ;
l'animation figée à 40 ms et 120 ms montre l'anneau de laiton par-dessus le vélin
(`.docs/sessions/cabinet-vivant/captures/halo-fige-40ms.png`, `halo-fige-120ms.png`). Les
premières captures « manquées » venaient de la latence de la capture elle-même : à 460 ms de
fondu, l'instantané tombait après la fin. La marque du ticket (`HEXAMAP` gravé sur le support)
n'a pas pu être photographiée sans ouvrir un vrai ticket ; elle est vérifiée par le code et par
l'absence de toute autre occurrence affichable. Captures de planches :
`planche-1.png` … `planche-4.png` (Mythique, Épique, Légendaire, Rare).

**Correctifs sur captures (même jour).** Trois défauts vus sur captures réelles, plus un
typecheck rouge. Le carton devient une **plaque de métal massif** (`background-image` à cinq
arrêts sur `--plate-metal`, `p-[5px]`, gaufrage `inset` clair/sombre) : une silhouette découpée
laisse voir du métal, plus le fond noir de la salle. Les encoches en V des silhouettes sont
supprimées et l'échelle des chanfreins ramenée à 1,5–3 cqi (électrum : arc + chanfrein bas
2,5 cqi). La gravure reçoit `.plate-art`, un masque qui la dissout sous le nom et le score
(`#000 0 58% → transparent 82%`, neutralisé dans le bandeau d'une Commune et la zone du
Cartel), et son encre monte à 0,42 (hachures 0,12–0,18). Au Cartel, la ligne d'édition quitte
la gravure pour une rangée pleine largeur entre deux filets (`.cartel-body::before`), et le
libellé de pied devient « Gravure · La vue ». Le typecheck est réparé sans toucher au dessin :
deux tableaux de points passent en constantes typées `Array<[number, number]>`. Aucun nœud DOM
ajouté.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes après formatage Biome : **894
spécifications** sur 56 fichiers, 0 échec (6 439 `expect()`), p95 du résumé d'Atlas **31,2 ms**
pour 200 ms. `bun run build` vert (feuille 87,84 Ko bruts / 16,32 Ko gzip ; `Card-*.js` passe à
49,24 Ko, les gravures vivant désormais dans un module partagé). **Budget DOM mesuré au
navigateur** : 16 / 17 / 16 / 17 nœuds non-SVG pour Région, Département, Commune, Rue — la limite
est 18.

**Captures relues (règle 10).** `planche-1.png` (Mythique : plaque d'or et sommet en arc),
`planche-2.png` (Épique : plaque d'émail et chanfreins), `planche-3.png`, `planche-4.png`.
Les découpes laissent voir **du métal**, plus du noir, et
`plate-art` dissout la gravure sous le nom. Le Cartel a été photographié sur une **vraie carte**,
obtenue par un compte de sonde créé en base de développement (`sonde.<horodatage>@hexamap.local`,
un ticket, une carte) : `cartel-planche.png` montre la ligne « ÉDITION … · N° … · HEXAMAP » hors
de la gravure, le cartouche, la silhouette et le pied. Ces comptes de sonde restent en base de
développement et peuvent être supprimés sans conséquence ; ils ne touchent aucun référentiel.

### 2026-12-08 — Le Cabinet vivant : lumière, traversée et ornements

Branche `feat/cabinet-vivant`, **non commité**. Lot purement cosmétique : l'esthétique du
cabinet est conservée au pixel, seuls des ornements s'ajoutent. Aucune dépendance, aucune
migration, aucune route.

**Le constat.** Les planches, le vélin et les métaux étaient posés, mais la pièce était
statique : aucun relief sur le cadre d'une planche, aucun liseré de cire au sceau, aucune
transition entre les salles, et la barre de défilement gardait le gris du navigateur.

**Ce qui s'ajoute, sans un nœud de plus.** `apps/web/src/styles.css` reçoit la lumière de pièce
(`body::before`, deux cônes laiton/verdigris, dérive au défilement par `animation-timeline`),
la barre de défilement de laiton, les fleurons du `.brass-rule`, le trait du `.salon-eyebrow`,
le biseau de métal frappé des planches (`.plate-edge`, exclu de `.sheen` pour ne pas lui disputer
`::after`), le liseré de cire irrégulier du sceau (`.rarity-seal`) et le halo de révélation
(`.reveal-halo`). `apps/web/src/main.tsx` active `defaultViewTransition` (TanStack Router 1.171
l'accepte : `defaultViewTransition?: boolean | ViewTransitionOptions` dans `router-core`).

**Fichiers.** `apps/web/src/styles.css`, `apps/web/src/main.tsx`,
`apps/web/src/components/ui/cards/card-shell.ts` (classe `plate-edge`),
`apps/web/src/components/ui/rarity-seal.tsx` (classe + variable `--seal-metal`),
`apps/web/src/components/revealed-cell.tsx` (classe `reveal-halo`), `DESIGN_SYSTEM.md` §10.1,
`.docs/01-architecture.md` §4.9, ce journal.

**Garde-fous tenus.** Aucune couleur littérale dans les composants TSX ; aucun `filter`,
`backdrop-filter` ni `mix-blend-mode` ajouté ; budget DOM inchangé (tout est pseudo-élément) ;
`.enter-salon` neutralisé sous View Transitions, donc `main` garde `transform: none` après
l'entrée ; chaque animation est coupée sous `prefers-reduced-motion: reduce`.

**Correctifs après revue indépendante (même jour).** La traversée passe d'un défaut global à un
opt-in : `defaultViewTransition` quitte `createRouter`, et seuls les `<Link>` de salle du rail, de
la barre basse et de la feuille portent `viewTransition` — les quatre `navigate(..., { replace: true })`
de L'Atlas et les écritures de recherche du Cadastre n'en déclenchent donc plus, ce qui figeait la
carte dans un snapshot. `.vt-enabled`, posée seulement si `'startViewTransition' in document`,
remplace la règle `@supports` qui éteignait `.enter-salon`. L'ombre du sceau quitte le TSX pour
`.rarity-seal` (plus aucune couleur littérale dans `rarity-seal.tsx`), le liseré de cire revient à
`inset: -2px` pour ne pas mordre le cadre, `.plate-edge` pose `position: relative` et son pseudo
`box-sizing: border-box`, le halo de révélation passe derrière le contenu (`isolation` + `z-index:
-1`, crête à 0,7), `room-drift` reçoit `animation-duration: auto` pour que la dérive ne soit pas
résolue à `0s`, et la barre de défilement aligne Firefox et Chromium sur la même recette laiton,
un peu plus contrastée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes, par deux fois (avant et après les correctifs
de revue) : lint, typecheck, base préparée, **894 spécifications** sur 56 fichiers, 0 échec
(6 427 `expect()`), p95 du résumé d'Atlas **13,6 ms** puis **22,3 ms** pour un seuil de 200 ms.
`bun run build` vert (API 3,91 Mo ; web, service worker et PWA ; feuille 77,26 Ko bruts /
14,85 Ko gzip). Vérification navigateur : `document.startViewTransition` présent, `html.vt-enabled`
posée, un clic sur un lien de salle déclenche **exactement une** View Transition, `<main>` rend
`transform: none`, aucune erreur console. Captures relues (règle 10) dans
`.docs/sessions/cabinet-vivant/captures/` : `planche-1.png` à `planche-4.png`,
`cartel-planche.png`, `mythique-arc.png` et `halo-fige-40ms.png`. Le banc E2E complet n'a pas été rejoué :
le lot ne touche ni requête, ni donnée, ni parcours métier, et `design-system.spec.ts` (budget DOM)
reste inchangé — à jouer avant la fusion.

### 2026-12-08 — La campagne promo, quatre films verticaux

`.docs/sessions/promo-campagne/` — quatre films 1080 × 1920, 30 i/s, H.264 High, avec
voix off neuronale française, musique originale et sound design génératifs, sous-titres.
Aucun fichier de `apps/`, `packages/` ni migration n'est touché : c'est un livrable de
communication, pas une phase produit.

**Fait sans dépendance externe au runtime.** La voix vient d'`edge-tts`
(`fr-FR-YvetteNeural`, `fr-FR-YvesNeural`) ; la musique et les effets sont synthétisés en
numpy (`tools/music.py`, `tools/sfx.py`), donc **libres de tout droit tiers**. Le mix est
normalisé à −14 LUFS avec ducking de la musique par la voix (`tools/build_audio.py`).
Le rendu est une page HTML pilotée par `seek(t)` (`src/films.js`), capturée par
Chromium/Playwright en JPEG via CDP, encodée en x264 dans l'image Docker
`jrottenberg/ffmpeg` — le ffmpeg de l'hôte n'a pas libx264.

**Authenticité.** Les planches reproduisent le composant `Card` (vélin, cadre métallique
par rareté, sceau de cire, quatre gravures). Les scores affichés respectent le barème réel
(rue à 1 commune = 3 000 ; à 3 000 communes = 670 ; tableau Bretagne/Finistère/Quimper =
7 053 ×5 = 35 265). Le film « Atlas » utilise les **96 tracés réels de
`ref_departements.path_d`** exportés de la base, pas une silhouette schématique.

**Les quatre angles.** « Ta rue » (attachement, 28 s) · « Le village qui bat Paris »
(rareté inversée **des rues**, 24 s) · « Le combo » (classement, récompenses, amis, 26 s) ·
« La collection » (régions, départements, communes — **sans rues**, 23,5 s). Copies
sociales, calendrier de lancement et commandes de régénération dans le README de la
session. Rien n'est commité.

**Révision après retours (même jour).** La voix passait sous les bruitages : elle est
désormais égalisée (+3 dB à 2,6 kHz), compressée, et **musique comme effets sont duckés
sous chaque phrase** par compression de chaîne latérale, effets abaissés à 0,24–0,36.
Le film 1 troque « jamais vue en carte » contre « mais sais-tu à quel point elle est
rare ? », transition vers le film 2. Le film 2 précise que la rareté inversée ne vaut
**que pour les rues** (« Rues : rareté inversée — les rues uniquement ») : communes,
régions et départements ne suivent pas cette règle. Le film 3 finit sur le classement,
les récompenses et les amis. Le film 4 retire toute mention des rues, absentes de
l'Atlas. Durées recalculées : 28 · 24 · 26 · 23,5 s.

### 2026-12-08 — Les dépendances montent, le troc retrouve sa carte

Branche `chore/deps-majeures`, partie de `main` (`95ac5bb`). Quatre commits, un par sujet :
les montées mineures, le schéma Biome, `web-push` 4, `stripe` 23.

**Le lot mineur d'abord.** `bun update --filter '*'` monte tout ce qui reste dans sa majeure :
TanStack (`react-query` 5.108.7, `react-router` 1.171.0, `react-virtual` 3.14.32, `react-form`,
`router-cli`/`router-plugin`), Better Auth 1.7.30 sur les deux workspaces, `postgres` 4.2.0,
`vite` 8.4.2, `@vitejs/plugin-react` 6.3.1, `@types/react` 19.3.3, `@playwright/test` 1.65.2.
Le verrou ne re-résout que des versions : aucun ajout, aucun retrait, aucune majeure. Le
`$schema` de `biome.json` suit le CLI en 2.6.10, sans quoi chaque `lint` rappelait l'écart.

**Le piège de `web-push` 4 n'était pas dans les types.** Le paquet est passé en ESM pur et
n'exporte que des symboles nommés (`sendNotification`, `setVapidDetails`, `generateVAPIDKeys`),
sans défaut. `import webpush from 'web-push'` compilait encore — les `@types` sont restés en 3.x
et `esModuleInterop` accepte un défaut synthétique — mais aurait rendu `undefined` à l'exécution :
l'envoi de La Sonnette serait mort **sans qu'aucun test ne le voie**, le banc n'ayant pas de
service de push. `push-sender.ts` importe donc nominalement, et la sonde `vapid:generate` charge
réellement le module.

**`stripe` 18 → 23 sans une ligne de code.** Cinq majeures d'un coup et rien à changer :
`new Stripe()` (v22 fait de l'import une vraie classe), les paramètres de session
(`invoice_creation`, `custom_text`, `consent_collection`), `constructEventAsync`,
`checkout.sessions.create/list` et le filtre `payment_intent` sont intacts. Les deux ruptures de
la montée ne nous touchent pas : `payment_method_types` retiré de `SessionCreateParams` (jamais
employé) et l'abandon de Node 18 (sans objet sous Bun). Une sonde d'exécution a vérifié ce que
les spécifications ne peuvent pas — elles injectent un faux prestataire : constructeur de classe,
webhook signé vérifié, paramètres acceptés. Elle a aussi montré que le SDK bascule sous Bun sur
`SubtleCryptoProvider`, où `generateTestHeaderString` **synchrone** lève : c'est la confirmation
que `constructEventAsync` n'était pas un confort.

**Le banc a trouvé un défaut qui n'était pas celui du lot.** Le premier passage complet a laissé
tomber `trade.spec.ts` (« une proposition s'accepte »), deux fois de suite. Le cas passe **seul**
(2/2) : ce n'était pas la montée. Le helper `pickCard` posait la molette au centre de la modale en
pariant que ce point tombait sur la liste défilante ; avec 36 cartes dont une vingtaine à 2 500 pts,
la carte cherchée (2 000 pts) sortait du rendu virtuel et rien ne défilait — le snapshot d'échec
montre la liste restée en haut. Le défilement est désormais ancré sur la dernière ligne rendue
(`scrollIntoView`), donc indépendant de la géométrie de la modale.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes (894 spécifications, 0 échec, p95 du résumé
d'Atlas 21,4 / 28,6 / 41,6 ms selon le passage), `build` vert (API 3,54 → 3,91 Mo), et deux bancs
E2E complets sur base neuve : **189 cas, 0 échec, 0 instable** — le premier après le correctif du
troc, le second sur la branche entière.

**Ce qui reste ouvert.** Le client Stripe n'épingle pas `apiVersion` : la montée fait donc passer
le SDK de `2025-04-30.basil` à `2026-11-18.endive`. Les champs lus sont stables et la boutique est
fermée, mais sa réouverture demandera de trancher entre épingler la version ou suivre le SDK.

### 2026-12-07 — Le réimport PLM et la mémoire partagée de PostgreSQL

Le réimport `--merge` après le correctif PLM a échoué **à la toute fin**, sur le seul élagage :
`PostgresError: could not resize shared memory segment "/PostgreSQL.…" to 108 508 896 bytes:
No space left on device`, `code: '53100'`, routine `dsm_impl_posix`. Le disque de l'hôte avait
407 Go libres : la faute n'était pas là.

**La cause.** PostgreSQL alloue ses plans parallèles dans `/dev/shm`
(`dynamic_shared_memory_type = posix`, `max_parallel_workers_per_gather = 2`), et Docker ne donne
que **64 Mo** par défaut (`df -h /dev/shm` → `64.0M`). L'anti-join de
`pruneUnreferencedReferenceRows` (`packages/db/src/reference-integrity.ts`) parcourt
`ref_odonymes` (1 025 684 lignes) en parallèle et demande un segment d'environ **104 Mo**, au-delà
des 64 Mo.

**La preuve, avant.** Un script temporaire rejouant exactement l'élagage avec le `keep` complet
(aucune suppression possible) a reproduit l'échec sur la base existante :
`could not resize shared memory segment … to 108 698 624 bytes: No space left on device`, code
`53100`, sortie `1`. Les données PLM étaient déjà écrites avant l'échec — `commune_odonymes`
comptait 2 191 078 liens, `ref_odonymes` 1 025 684 lignes, **1 629 liens pour Lyon (`69123`)**,
et `rue vauban` (id 18925) était bien liée à Lyon.

**Le correctif.** `shm_size: 1gb` sur le service `db` de `compose.yml`,
`docker-compose.prod.yml` et `docker-compose.e2e.yml` (commenté, contrat au §6.1 de
`.docs/01-architecture.md`). `docker compose up -d db` recrée le conteneur ; le volume nommé
`pgdata` persiste, donc les données restent (`ref_odonymes` toujours à 1 025 684,
`commune_odonymes` à 2 191 078).

**La preuve, après.** `df -h /dev/shm` → **1.0G** (1 023 Mo disponibles). Le même script rejoué
termine en `0` : `keep 1025684` puis `result { deleted: 0, preserved: 0 }`. Le script temporaire a
été supprimé, et `git status` n'en garde aucune trace.

### 2026-12-07 — Les arrondissements PLM sont une seule commune

Branche `fix/import-plm-arrondissements`, partie de `main` (`3d3a175`). Le découpage tient en trois
commits : le correctif d'import, le `shm_size` du service `db`, puis les docs.

**Le défaut était à l'entrée du pipeline, pas dans le tirage.** `collectOdonymes` ne gardait que les
codes INSEE présents dans `communeCodes` (`geo.api.gouv.fr`), qui ne contient que les communes
racines. La BAN publiant Paris, Lyon et Marseille par arrondissement (`75101-75120`,
`69381-69389`, `13201-13216`), toutes ces lignes tombaient dans `unknownCommunes` : aucune rue PLM
n'était liée dans `commune_odonymes`, donc aucune carte Paris, Lyon ou Marseille n'avait de rue
compatible — le symptôme « rue Vauban » de la production.

**La règle.** `resolveCommuneCode` (`packages/shared/src/commune-code.ts`) replie les trois plages
sur `75056`, `69123` et `13055`, et rend toute autre entrée inchangée. Le repli est appliqué
**avant** le filtre, donc `commune_odonymes` gagne ses liens et `nb_communes` compte des communes :
les neuf arrondissements de Lyon valent `1`. `code_insee_ancienne_commune` n'est pas employé — le
dépôt n'a aucune table de successeur commune ancienne → commune nouvelle, le repli serait
inopérant.

**Mesuré dans Docker.** `lint` vert sur 455 fichiers, `typecheck` vert sur les six workspaces et sur
`scripts/import`, `bun test packages/spec` **896 pass / 0 fail** sur 57 fichiers (6 458 `expect()`),
dont les cinq cas neufs de `plm.spec.ts` (six repliements, idempotence, commune ordinaire, six
bornes hors plage, quatre entrées non conformes). Aucune assertion existante touchée.

**Ce qui reste.** Le réimport `--merge` en production est ce qui matérialise le correctif en base :
le code seul ne réécrit ni `commune_odonymes` ni `ref_odonymes.nb_communes`.

### 2026-12-07 — Le troc montre toute la collection

Branche `feat/troc-collection-complete`, partie de `main` (`9300ba6`). Rien n'est commité : le
découpage appartient au titulaire.

**La demande tenait en deux phrases : toute la collection, et de quoi s'y retrouver.** Le dialogue
ne rendait que les cinquante plus hautes cartes libres de l'ami, et rien pour chercher, filtrer ou
trier. La route ne tronque plus : elle rend toute la collection libre, ordonnée `score desc,
acquired_at desc, id asc`, et porte `total` — le vrai compte de cartes libres d'avant son garde-fou
de 5 000, le même plafond que `GET /cards`.

**L'anti-join corrige un défaut, pas seulement une limite.** Le filtre des offres `PENDING`
tournait côté JavaScript sur la page déjà tronquée : une carte engagée au score bas sortait du
`LIMIT 50` et n'était donc jamais exclue — elle n'était simplement jamais montrée. L'exclusion est
désormais un `not exists` SQL appliqué à toutes les candidates. La spec sème soixante cartes,
engage la moins bien classée, et vérifie qu'elle est absente des cinquante-neuf rendues.

**Le sélecteur est un module pur, réutilisé par les deux camps.** `trade-picker.ts` délègue le
filtrage à `collection-search.ts` du Cadastre (même normalisation des accents, même règle : une rue
ne se cherche que par son nom) et ajoute cinq tris stables sur une copie.
`card-picker-toolbar.tsx` ne porte que la présentation : recherche, `select` de tri, bouton
`aria-expanded` + `aria-controls` révélant deux `fieldset` de puces (`aria-pressed`, et
`role="checkbox"` pour la rareté comme au Cadastre), « Tout effacer », et la ligne vivante
« N cartes sur M ». L'état vit dans `propose-trade.tsx`, une instance par étape, remise à zéro à
chaque ouverture.

**Ce que le serveur ne reçoit pas.** Aucun paramètre `q`, `categorie` ou `sort` : les noms sont
déjà résolus dans la charge utile, et un filtre serveur joindrait les quatre tables de référentiel
pour rien. C'est écrit au §2.9.

**Mesuré dans Docker.** `bun run lint` vert (453 fichiers), `typecheck` vert sur les six
workspaces, `bun test packages/spec` **891 pass / 0 fail** sur 56 fichiers (6 429 `expect()`), dont
les 16 cas neufs de `trade-picker.spec.ts` et le cas des soixante cartes. p95 du résumé d'Atlas
**107,5 ms** pour 200 ms ; charge d'un département de 900 communes 360 927 octets.

Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) : **189 cas,
189 passés, 0 échec, 0 instable** — `chromium` 131, `pwa` 8, `Pixel 7` 25, `iPhone 13` 25. Le cas
neuf `le troc cherche, filtre et trie dans la collection de l’ami` passe du premier coup (5,0 s) :
il couvre la recherche, les puces de rareté et le tri du sélecteur sur une fixture portée à six
cartes pour l’ami, et prend ses deux captures (1280 px et 390 px). `une proposition s’accepte et les
deux cartes changent de main` reste vert, et `mobile — gratter au doigt révèle la case` passe cette
fois sans retry. Aucune assertion n’a été retirée ni relâchée.

### 2026-12-07 — La Rénovation donne aussi des points

Branche `feat/renovation-score`, partie de `main` (`121ac91`). Rien n'est commité : le découpage
appartient au titulaire.

**Le défaut.** Un panneau Rénovation élevait la rareté d'une COMMUNE ou d'une RUE d'un palier, mais
`resolveCardMeta` rendait toujours `row.score_base` : le libellé d'édition changeait, le score non.
La formule de tableau ne voyait donc aucun gain pour la carte la plus concernée par le panneau.

**La règle.** `renovationBonus(from, to)` (`packages/shared/src/scoring.ts`) vaut
`max(0, EDITION_SCORE[to] − EDITION_SCORE[from])`. `resolveCardMeta` lit désormais `rarete` dans
`ref_communes` et `ref_odonymes` et rend `score_base + renovationBonus(row.rarete, rarity)` sur les
seules branches COMMUNE et RUE. REGION et DEPARTEMENT sont intactes : leur score est déjà le barème
d'édition. Aucun plafond n'est appliqué — la commune légendaire la plus peuplée vaut ≈ 4 414, la rue
la plus rare ≈ 3 806, un tableau parfait ≈ 76 740 (contre ≈ 70 630 avant). Le commentaire normatif de
`drawCommune`/`drawRue` est réécrit.

**Les specs.** Cinq différentiels exacts, `from === to` → 0, descendant → 0 dans `scoring.spec.ts`.
Nouveau `renovation-score.spec.ts` : vrai PostgreSQL, préfixe `randomUUID`, semis et nettoyage
ciblés (aucun `TRUNCATE`), et `resolveCardMeta` importé de `@hexamap/api/services/draw` — cinq cas
(commune rénovée, commune intacte, rue rénovée, région et département en non-régression).

**Aucun autre chemin d'octroi.** `grep` des insertions `user_cards` et des `source: 'REWARD'` :
le seul écrivain de production qui élève une rareté est `routes/tickets.ts` (`rarityUp` quand
`renovation_pending`), qui passe par `resolveCardMeta`. Les médailles, le marché et les fixtures
n'élèvent aucune rareté.

**Mesuré dans Docker.** `ci:check` vert aux **cinq** étapes — lint, typecheck, base préparée,
**872 spécifications** sur 54 fichiers, 0 échec (6 366 `expect()`), p95 du résumé d'Atlas
**42,8 ms** pour un seuil de 200 ms, charge d'un département de 900 communes à 360 927 octets.

**Vérification visuelle.** Non faite : le changement est un calcul serveur figé à l'insertion, sans
surface ni mise en page modifiée ; les cinq cas d'intégration et les huit cas purs de
`renovationBonus` le couvrent, et `ci:check` est vert.

### 2026-12-06 — L'Atlas au doigt, les filets s'affinent et la carte se pilote

Sur l'arbre de travail, non commité. La carte de L'Atlas se lisait mal sur un téléphone et ne répondait à aucun geste : ses filets gardaient les valeurs du bureau, et le doigt ne pouvait ni glisser, ni pincer, ni zoomer.

**Un jeu de largeurs mobile, et pas un réglage global.** Les tracés portent `vector-effect: non-scaling-stroke` : une largeur de trait s'exprime donc en pixels écran constants, quelle que soit la taille rendue de la carte. Une valeur calibrée sur une carte de 1280 px est environ trois fois plus épaisse relativement sur une carte de 390 px. `apps/web/src/styles.css` garde donc les attributs de présentation du bureau et ajoute, sous `@media (max-width: 767px)`, un jeu propre à la carte principale (`svg.atlas-map`, jamais les encarts d'outre-mer) : région possédée **1,4** / non possédée **0,8** ; département **1,2** / **0,6** ; commune **1** /
**0,6** ; anneau de sélection **2,5** ; contour de zone ouverte et contour fantôme **2,5**. Aucune
valeur ne descend sous 0,6 px. **Le premier jeu mobile restait encore trop lourd** dans l'émulation
DevTools du titulaire : les 2 / 1,2 px de la région et les 1,7 px du département s'y lisaient comme
des traits appuyés. Les six valeurs ont donc été **halvées une seconde fois** ; seuls les nombres
ont changé, jamais le sélecteur ni les attributs de présentation du bureau. `.atlas-map { touch-action: none }` réserve le geste à la carte, le reste de la page défile normalement. Mesuré dans le navigateur, sur le banc, à 390 px : le `stroke-width` calculé vaut **1,4 / 0,8** pour
la région, **1,2 / 0,6** pour le département, **1 / 0,6** pour la commune, **2,5** pour l'anneau de
sélection, **2,5** pour le contour de zone ouverte et **2,5** pour le contour fantôme. Le banc ne
sème qu'un département sans possession, et il vit dans un **encart** (`E2E-OM-D1`, hors
`svg.atlas-map`) : la règle mobile du département manquant est donc mesurée sur un tracé réel de la
carte principale dont on bascule `data-possession` le temps d'une lecture — la largeur de l'encart,
elle, reste **1,5** aux deux tailles, et c'est le contrat (les encarts gardent les attributs du
bureau). À 1280 px, les attributs du bureau sont intacts : **3,5 / 2** pour la région, **3** pour le
département possédé, **2,5 / 1,25** pour la commune, **3,5** pour l'anneau, **5** pour le contour de
zone ouverte.

**Le geste.** Il vit dans `apps/web/src/routes/atlas.tsx`, en `ref` et `requestAnimationFrame` uniquement : aucun état React ne suit un mouvement de pointeur. Un doigt glisse au-delà de 8 px, deux pincent autour de leur milieu, un double appui (≤ 320 ms, ≤ 30 px d'écart) zoome ×2 autour du point touché, et un second double appui au plus près (`ATLAS_MAX_ZOOM`, 6) ramène le cadre. Le cadre de base est celui du niveau — `levelBaseViewBox`, la boîte de la région ou du département ouverte —, jamais le cadre national : remonter ne réutilise pas le zoom d'un autre niveau. La capture de pointeur n'est posée qu'une fois le glissement avéré, sinon elle redirigerait le clic de compatibilité et un appui simple ne sélectionnerait plus une commune ; un `click` écouté en phase de capture est étouffé après un glissement ou une pince. Sur un appui **tactile ou stylet** posé sur une entité, ce `click` est en plus différé (≈ 340 ms, voir plus bas) puis rejoué explicitement depuis `data-entity-kind`/`data-entity-code` par les mêmes `openRegion`, `openDepartement` et `toggleCommune` ; un second appui dans la fenêtre annule le report et zoome. Un clic **souris** n'est jamais différé, et le minuteur en attente est annulé au changement de niveau comme au démontage. Sous `prefers-reduced-motion: reduce`, le cadre est posé d'un coup, sans interpolation. `mapDisplaced` fait apparaître « Recentrer la carte », qui restaure le cadre du niveau et s'efface. Les maths pures — `panBox`, `zoomBoxAt`, `viewBoxToBox`, `boxToViewBox`, `clampBox`, `minBoxWidth`, `ATLAS_MAX_ZOOM` — vivent dans `apps/web/src/lib/atlas-gesture.ts` et sont verrouillées par `packages/spec/src/atlas-gesture.spec.ts` (14 cas).

**Mesuré dans Docker.** `bun run lint` vert (449 fichiers), `typecheck` vert sur les six workspaces, `bun test packages/spec` **862 pass / 0 fail** sur 54 fichiers (6 388 `expect()`), dont les 14 cas de geste. Banc E2E : `tests/atlas.spec.ts` **26/26** (24 cas + les 2 cas d'appui réel), et suite complète **188 cas passés**, 0 échec, 0 instable — `chromium` 130, `pwa` 8, `Pixel 7` 25, `iPhone 13` 25. Le cas du double appui a d'abord mesuré une largeur intermédiaire (884 sur un vol de 480 ms) : il attend désormais l'arrivée exacte (`toBeCloseTo(500, 0)`) au lieu de se contenter de « moins de 1 000 » ; aucune assertion n'a été relâchée.

**Seconde passe après l'émulation DevTools.** Les filets mobiles ont été halvés une seconde fois, et
la mesure a été refaite sur le banc reconstruit (`down -v`, `up -d --build`). `bun run lint` vert
(449 fichiers), `typecheck` vert sur les six workspaces, `tests/atlas.spec.ts` **26/26**, 0 échec.
Aucune assertion de largeur n'a bougé : les deux seules qui lisent un `stroke-width` — l'anneau
(`>= 3,5`) et le contour de zone ouverte (`>= 4`) — tournent à **1280 px** (le projet `chromium` est
`Desktop Chrome`, et le cas de l'anneau force `1280 × 1600`), donc elles gardent les valeurs du
bureau ; les cas tactiles du bloc `390 px` ne lisent que le `viewBox` et la sélection, jamais une
largeur. **Un cas E2E dépendait du tirage** : « l'objectif ouvre le département » présumait
`E2E-D[12]`, mais le `global-setup` gratte des tickets et le compte possède parfois une commune
d'outre-mer (`E2E-OM-C1`, quatre copies observées) ; `E2E-OM-D1` (1 / 2) devient alors l'objectif
légitime, plus proche de la complétude que `E2E-D1`. Le cas lit maintenant le département que le
panneau **nomme** et asserte que l'action ouvre exactement celui-là, titre compris : plus fort que
l'ancien code figé, aucune assertion retirée.

**Captures relues (règle 10)**, dans `.docs/sessions/atlas-mobile-zoom/captures/` :
`atlas-contours-390-v2.png` (département ouvert, six communes en grille 2 × 3 sous le panneau
« Prochain objectif »), `atlas-zoom-390-v2.png` (zone agrandie, « Recentrer la carte » visible) et
`atlas-contours-1280-v2.png` (référence bureau, anneau de sélection sur `E2E-C-RARE-0`). Le
référentiel du banc ne sème que 3 régions, 3 départements et 14 communes, en quads de 0,04° près du
centre : la vue nationale est donc presque vide et ne permet pas de juger la finesse sur une France
entière. **Verdict.** À 390 px, les filets de 0,6 px (communes et départements non possédés, 0,8
pour la région) se lisent désormais comme des hairlines sur les aplats sombres **sans disparaître** ;
le contour doré de la zone ouverte (2,5 px) reste le seul trait franchement appuyé, et l'anneau de
sélection (2,5 px) garde sa lisibilité. Rien n'est trop faible pour être lu, et l'écart avec la
référence bureau — 2,5 / 1,25 pour les communes, 5 px pour le contour — se voit immédiatement. Une
ancienne capture du premier jeu mobile (`atlas-contours-390.png`, 1,4 / 0,75) reste à côté pour
comparer, mais il n'existe toujours **aucune capture « avant »** aux largeurs du bureau.

**Ce qui est couvert, et ce qui reste.** Le double appui réel sur une zone remplie est désormais couvert : deux `touchscreen.tap` réels au centre d'un tracé de département zooment (la largeur du `viewBox` passe de 1 000 à 500) sans ouvrir le niveau — le titre reste « La France entière », l'adresse ne gagne pas `?departement=`, aucune commune n'est sélectionnée, et 450 ms après le geste rien n'a été rejoué ; un appui simple réel ouvre toujours le département, une fois le report écoulé. Le prix est assumé et écrit : un appui tactile isolé sur une entité répond après **≈ 340 ms** au lieu d'immédiatement, et ce report dépasse volontairement la fenêtre de double appui de 320 ms. La pince, elle, reste pilotée par des `PointerEvent` synthétiques — Chromium n'expose pas de pince à `page.touchscreen` —, mais le double appui et l'appui simple sont de vrais gestes. Il n'existe toujours pas de capture « avant » : l'affinage des filets est prouvé par les `stroke-width` calculés à 390 et 1280, pas par une comparaison d'images, et le référentiel du banc ne porte pas une France complète.

### 2026-12-06 — Le bouton « Recharger » de la PWA fonctionne

**Le défaut était dans le worker, pas dans le bouton.** `apps/web/src/sw.ts` n'écoutait aucun
message : le client postait bien `SKIP_WAITING` via `virtual:pwa-register`, mais le worker en
attente ne l'entendait pas, `skipWaiting` n'était jamais appelé, donc aucune activation, aucun
`controllerchange` et aucun rechargement. La chaîne se rompait à la dernière jonction.

**Le correctif.** Un écouteur `message` ne réagit qu'à `SKIP_WAITING`, pose un drapeau et appelle
`self.skipWaiting()` ; `clients.claim` n'est réclamé que sur `activate` quand ce drapeau est posé.
Un premier chargement n'est donc toujours pas contrôlé : l'invitation reste le seul chemin, et
l'installation reste proposée, jamais imposée. Les cinq routes `NetworkOnly`, `/blasons/` en
`StaleWhileRevalidate`, la `NavigationRoute` et les gestionnaires `push`/`notificationclick`
restent intacts.

**Mesuré dans Docker.** `lint` vert sur 447 fichiers, `typecheck` vert sur les six workspaces —
`apps/web` compile aussi `tsconfig.sw.json` —, `build` vert (API, web, service worker, PWA).
Banc E2E `pwa.spec.ts` sur la pile de production : **8 cas, 0 échec**, dont le cas neuf qui lit la
source servie de `sw.js` et y constate `SKIP_WAITING`, `skipWaiting` et `clients.claim`. Aucun
rechargement réel n'est asserté : il faudrait une seconde version compilée du worker.

### 2026-12-06 — L'Atlas au centre, quatre médailles de territoire

Branche `feat/atlas-central`, qui porte déjà les deux lots précédents (non commitée).

**La demande tenait en une phrase : L'Atlas doit dire quoi faire ensuite.** Il montrait où l'on
est ; il montre désormais ce qui manque. Le panneau « Prochain objectif » nomme le département
incomplet dont il manque le moins de communes — « Il vous manque 12 communes dans le Finistère
(34 / 46). » — avec son pourcentage de couverture, les deux compteurs de complétude
(`départements complets` / `régions complètes`) et un lien vers
`/collection?q=<code>` pour aller les chercher. **Aucune requête neuve** : `summary.departements[]`
porte déjà `communesOwned` et `communesTotal`, et `summary.regions[]` la même paire. Le panneau se
place après l'en-tête et avant la carte, donc la descente garde son titre à focus et son recadrage.

**Le catalogue gagne quatre médailles, et son total change de nature.** `communesOwned` et
`ruesOwned` rejoignent les métriques, calculées en deux `count(ref_code).distinct()` filtrés par
catégorie — mêmes requêtes que `regionsOwned`, aucune jointure sur le référentiel, les doublons ne
gonflent rien. Quatre primes `COLLECTION` de 60, 180, 60 et 180 écus portent le catalogue de 37 à
**41 médailles** et de 6 000 à **6 480 écus**. L'invariant du §2.8 change avec lui : le catalogue ne
vaut plus exactement un `PACK_6000`, il le dépasse de 8 %, parce qu'une médaille de territoire se
collectionne et ne s'achète pas.

**Deux assertions de spec réécrites, aucune supprimée.** C'est le contrat qui bouge, pas le test qui
gêne : `achievements.spec.ts` passe à « 41 entrées » et « 6 480 écus », avec les quatre lignes
ajoutées au tableau attendu (clé, seuil, montant) ; `packs.spec.ts` garde `PACK_6000 === 6000` et
asserte que le catalogue lui est strictement supérieur. Chaque réécriture porte son commentaire.

**Mesuré dans Docker.** `bun run typecheck` vert sur les six workspaces. `bun test packages/spec` :
**848 pass, 0 fail**, 6 276 `expect()`, 53 fichiers — quatre cas neufs (un par médaille du tableau
attendu), aucun cas retiré. p95 du résumé d'Atlas **50,6 ms** pour un seuil de 200 ms.

**La porte et le banc, joués après les trois lots.** `ci:check` vert aux cinq étapes — lint,
typecheck, base préparée, **846 spécifications** sur 52 fichiers, 0 échec (2 cas de mesure de
charge en sus), p95 du résumé d'Atlas **15,8 ms** pour un seuil de 200 ms, charge d'un département
de 900 communes à 360 927 octets. Banc E2E complet sur base neuve (`down -v`, `up -d --build`) :
**176 cas, 0 échec, 0 instable** — `chromium` 119, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25.

**Vérifié dans un navigateur (règle 10).** Deux captures relues,
`.docs/sessions/atlas-central/captures/atlas-objectif-1280.png` et `atlas-objectif-390.png` : le
panneau nomme « Il vous manque 1 commune dans Département E2E B (5 / 6) », affiche 83,3 %, le lien
vers les cartes manquantes et les deux compteurs (`1 / 3 départements complets`,
`1 / 3 régions complètes`). À 390 px, le rail devient la barre à quatre onglets — Relevé · Cadastre ·
Planche · **Atlas** — et « Plus » porte Le Comptoir ; le panneau se replie sans débordement
horizontal. La carte est vide dans le banc parce que ses fixtures n'ont pas de `path_d` : c'est une
limite du référentiel E2E, pas de la phase, et le tracé réel est couvert par les cas d'Atlas.

**Ce que la phase ne fait pas.** Elle n'ajoute pas de médaille « un département complété » : la
seule définition déductible des données (`communesOwned === communesTotal`) demande de posséder
jusqu'à 900 communes, et la compter exigerait une jointure sur les 34 900 lignes du référentiel à
chaque évaluation de médaille. L'objectif est donc **affiché** par l'Atlas, sans prime, et les
primes de territoire portent sur les compteurs de communes et de rues possédées.

**Correctifs après la première livraison (2026-12-06).** Trois défauts signalés par le titulaire,
tous reproduits puis corrigés :
1. **Le lien du Cadastre débordait en bureau.** La piste `nom` fait 140 px et la planche la remplit
   entièrement (`shrink-0`) ; le lien, frère du `CardLink` avec `min-w-0`, s'écrasait et sortait sous
   la catégorie de la planche. La planche et le lien sont désormais dans un `flex flex-col` de la
   largeur de la piste : le lien passe **sous** la planche, dans sa colonne, sans déborder. La
   hauteur de ligne reste fixée par le contenu et remesurée par `measureElement`.
2. **Une rue n'a plus de lien.** Une rue ne porte aucun département déductible : le lien ouvrait
   l'Atlas sur la France sans contexte. Il n'est plus rendu pour `category === 'RUE'`, ni en mobile
   ni en bureau. `atlasSearchForCard` n'a pas bougé — d'autres appelants s'en servent.
3. **La zone ouverte est teintée.** L'entité ouverte n'était marquée que par un contour de laiton.
   Un tracé `data-map-zone="open"` en `fill-indigo` à 22 % est rendu **avant** les entités, donc
   sous elles ; le contour de laiton à 5 px reste **après**. Peindre l'aplat avec le contour aurait
   masqué les communes enfants — mesuré à la première capture, corrigé avant livraison, et le cas
   E2E de contraste des communes reste vert (`atlas.spec.ts` 15/15). Le contour fantôme du zoom
   reste sans remplissage. Une cinquième ligne de légende dit la teinte.

**Mesuré après correctifs.** `ci:check` et `bun test packages/spec` : **848 pass, 0 fail**. Banc E2E
complet sur base neuve : **182 cas, 0 échec** (176 avant les six cas neufs de l'Atlas). Captures relues :
`atlas-zone-ouverte-1280.png` (département teinté, contour de laiton, communes visibles),
`cadastre-lien-1280.png` (lien sous la planche, dans la piste), `cadastre-rue-1280.png` (aucun lien
sur une rue) et `cadastre-lien-390.png` (lien dans la ligne de métadonnées, sans débordement).

**La commune devient sélectionnable (2026-12-06).** Le titulaire ne reconnaissait pas la commune
qu'il venait de cliquer : au niveau département, son nom était un **lien vers le Cadastre** — cliquer
changeait de salle — et les tracés de commune ne portaient aucun gestionnaire. Il n'existait donc
aucun état de sélection. Désormais :
- cliquer un tracé **ou** le nom d'une commune la sélectionne ; un second clic la désélectionne, et
  tout changement de niveau remet la sélection à zéro ;
- la commune sélectionnée porte `data-selected="true"` et un **anneau de vélin de 3,5 px**, qui ne
  touche pas son remplissage : la possession (or pâle ou vélin très clair) reste lisible, l'anneau
  dit seulement « c'est celle-là » ;
- une ligne `role="status"` nomme la commune (« Commune sélectionnée : … — possédée (3
  exemplaires). ») avec l'état que la carte porte déjà, et un lien Cadastre distinct ;
- la table rejoint les autres niveaux : le nom est un bouton `aria-pressed`, la ligne sélectionnée
  porte `aria-current`, et un lien « Cadastre » occupe la colonne de couverture. Aucune destination
  n'est perdue.
- Une sixième ligne de légende dit l'anneau.

**La fixture du banc était irréaliste, et c'est ce qui a caché le défaut.** `scripts/import/src/e2e-seed.ts`
posait toutes les entités sur une trame côte à côte (pas de 0,05°) : les communes n'étaient pas
*dedans* leur département mais **à côté**, donc le zoom du département les coupait, et Playwright
refusait même de cliquer un tracé hors viewport. Les six communes sont maintenant réparties en
grille 2 × 3 **dans** le quadrilatère de leur département (marge 0,0035°, écart 0,003°), contrôlé en
base : 14/14 contenues, 0 chevauchement. Le cas E2E clique désormais un tracé au **vrai pointeur**.

**Mesuré.** `bun test packages/spec` **848 pass, 0 fail** ; `atlas.spec.ts` **16/16**, `geo.spec.ts`
**2/2** (vérifiés après ré-ensemencement). Captures relues : `atlas-commune-1280.png` et
`atlas-commune-390.png` — les six communes se lisent dans le département, celle qui est sélectionnée
porte l'anneau clair, la ligne de statut la nomme et sa ligne de table est surlignée.

**Le lien profond sélectionne enfin sa commune.** « Voir sur la carte » depuis Le Cadastre ne
transmettait que `?departement=<code>` : l'Atlas ouvrait le département sans savoir de quelle commune
il parlait, donc sans anneau — le clic direct sélectionnait, le lien profond non. `AtlasSearch` gagne
`commune`, `atlasSearchForCard` transmet le `refCode` d'une commune, et l'Atlas la sélectionne **une
fois le détail du département chargé** (une `ref` consommée une seule fois, jamais rejouée par un
rendu). Une commune absente du détail ne casse rien : le département reste ouvert, rien n'est
sélectionné. Le rendu est celui du clic direct — même état, même anneau, même ligne de statut.
Capturé : `atlas-arrivee-commune-1280.png`, où `E2E-C-RARE-0` arrive entourée et nommée sans aucun
clic. Le cas E2E vérifie en plus qu'un clic ultérieur **retire** la sélection, et que le lien du
Cadastre porte bien `commune=` dans son `href`.

**La sélection vit dans l'adresse.** Cliquer une commune mettait à jour la carte mais pas l'URL, qui
n'était lue qu'au montage : impossible de recharger la vue, de la partager, ou de la retrouver. Le
`useState` de sélection et la `ref` différée sont supprimés ; la commune sélectionnée se **dérive**
de `search.commune`, et seulement si elle appartient au département affiché. Chaque clic écrit
l'adresse (`commune=`, retiré au second clic), `openRegion`/`openDepartement`/`goBack` écrivent le
paramètre de leur niveau et retirent `commune`. Tout est en `replace: true` : aucun clic ne crée
d'entrée d'historique, donc pas de pile d'URL à désynchroniser de la pile de niveaux ; la remontée
reste la commande de la salle. Une sonde E2E compte les requêtes `/atlas/departements/` et prouve
qu'un clic ne les augmente pas : écrire l'adresse ne recharge rien. Un rechargement de
`?departement=X&commune=Y` sélectionne toujours la commune (cas de lien profond conservé).

**Le clic ne remonte plus la page.** Écrire l'adresse à chaque clic déclenchait la réinitialisation
de défilement du routeur : on cliquait une commune sous la carte et on se retrouvait en haut, ce qui
rendait la salle inutilisable. Les quatre navigations internes de L'Atlas (`openRegion`,
`openDepartement`, `toggleCommune`, `goBack`) portent `resetScroll: false`. La descente conserve
donc la position de lecture, et le recadrage de la carte reste porté par le `viewBox`, jamais par la
fenêtre. Deux cas E2E mesurent `window.scrollY` avant et après un clic — l'un depuis la table,
l'autre depuis un tracé — et exigent un écart inférieur à 4 px.

**L'objectif vise un département entamé, et mène quelque part.** La règle d'origine retenait le
département dont il manquait le moins de communes, **sans regarder si le joueur y possédait quoi que
ce soit** : le plus petit département de France gagnait toujours, même jamais touché. Désormais,
parmi les départements incomplets, seuls ceux où le joueur possède **au moins une commune** sont
candidats, et le plus proche de la complétude l'emporte. Quand il n'a rien nulle part, le panneau
change de titre (« Point de départ ») au lieu de faire croire à une progression entamée.

Le lien « Chercher les communes manquantes au Cadastre » était un contresens : le Cadastre ne montre
que les cartes **possédées**, donc les manquantes n'y sont jamais. Il devient un bouton « Voir les
communes manquantes » qui **ouvre le département dans L'Atlas** — là où la table nomme chaque
commune absente — et un lien « Aller au Relevé », seule source de cartes neuves. Rien vers Le
Comptoir : la salle ne cherche que les annonces ouvertes, aucun filtre par commune, elle ne peut pas
cibler une manquante. Capturé : `atlas-objectif-panneau.png` et sa version 390 px.


### 2026-12-06 — Les pages géographiques, 119 URLs qui portent un fait

**Le grain est la décision, pas le code.** Une page par commune aurait produit 34 900 pages
au même titre — le *thin content* exact que le sitemap des vitrines venait d'être corrigé
pour éviter. 18 régions et 101 départements suffisent : chacun porte un classement réel, la
répartition des raretés et les départements voisins.

**Trois routes publiques, aucune table de joueur.** `GET /api/v1/geo/regions`,
`/geo/regions/:code`, `/geo/departements/:code`, montées dans `buildPublicRoutes`. Les
totaux viennent de `group by` : une région de 900 communes se lit en trois instructions,
jamais neuf cents.

**Le titre servi a demandé un vrai branchement.** `buildSeoHead` est synchrone et le nom de
la région vit en base : `services/geo-seo.ts` résout le descripteur **avant** l'injection,
avec un index de 119 noms gardé dix minutes, et `injectSeoHead` accepte désormais une option
`page`. Une base indisponible rend un titre générique, jamais un `500`. Côté navigateur,
`seoForPath` rend `null` sur ces chemins, comme pour la vitrine : la page écrit son titre
quand la donnée est là.

**Deux trous évités.** Le code de département accepte `2A` et `2B` — un `^[0-9]{2}$` aurait
exclu la Corse. Et le sitemap n'écrit aucun `lastmod` : `ref_*` n'a pas d'horodatage, on
n'invente pas une fraîcheur.

**Mesuré.** `ci:check` vert (842 spécifications, 52 fichiers), banc E2E **176 cas, 0 échec**.
Captures relues (règle 10) : `.docs/sessions/pages-geo/captures/geo-departement-1280.png` et
`geo-departement-390.png` — le classement dans l'ordre du serveur (3 500, 1 600, 400), la
rareté et la population lisibles, aucun débordement horizontal à 390 px.

### 2026-12-06 — La mesure déclarée, les archives publiées

**Umami était déjà là, mais mesurait des pages vues.** `apps/web/index.html` chargeait
`stats.hexamap.fr/script.js` depuis longtemps ; **aucun `umami.track()` n'existait** dans le
dépôt. Deux événements suffisent : `signup` (`ref: boolean`, lu avant la réclamation
d'invitation) et `atlas_share` (`kind`, `native`), jamais sur une annulation. Le vocabulaire est
fermé par `packages/shared/src/analytics.ts`, et la charge utile est une **liste blanche** — un
champ non déclaré est écarté, donc aucune adresse électronique ne peut atteindre le collecteur
par mégarde. `track()` est un no-op si le collecteur est absent, bloqué ou en erreur.

**Le rejeu de session est retiré.** Le second script du collecteur enregistrait des parcours
individuels : l'exemption qui couvre une statistique anonyme sans cookie ne le couvre pas. Une
ligne retirée, la mesure agrégée intacte.

**`palmares_settlements.winners` était écrit et jamais relu.** La salle recalcule, donc une
fonte tardive peut réécrire l'affichage d'une semaine déjà payée. La route publique
`GET /api/v1/archives/palmares/:label` lit désormais le **règlement gelé** et joint pseudo,
planches et badge à la lecture. Un tableau supprimé laisse le rang, le joueur et le score avec
`cards: []` — la page n'écrit jamais « supprimé ». Le web ajoute `/archives/palmares` (index) et
`/archives/palmares/<label>` (podium), indexables, sans session, et ne lie la vitrine que si
`profile_public`.

**Les titres ne coûtent aucune lecture.** `palmares-archive.ts` nomme la période (« semaine 49
de 2026 ») ; le `<head>` servi et le titre du navigateur dérivent du même module, donc aucune
base interrogée à chaque navigation.

**Mesuré.** `ci:check` vert (835 spécifications, 51 fichiers, 0 échec), banc E2E **174 cas**.
Le banc a trouvé une erreur dans mon propre cas d'archive — la fixture règle la semaine
**courante**, pas la précédente — corrigée, 2/2. Capture relue (règle 10) :
`.docs/sessions/palmares-archives/captures/archives-palmares-1280.png` — le podium, les trois
métaux et les quatre planches par rang. **Pas de capture à 390 px** : la planche et son
enroulement deux par deux sont ceux de la salle du Palmarès, déjà couverts à 390 px par
`palmares-competitif.spec.ts`, et l'archive réutilise le même composant sans changer une
largeur.

### 2026-12-06 — Le troc montre ses planches

**La demande du titulaire.** « Quand on fait ou on reçoit une demande de troc, il faudrait voir les
cartes entières et pas juste les noms, pour voir la rareté entre autres. » Les offres du Guichet
n'affichaient qu'une phrase (`« A » contre « B »`), et le dialogue de proposition une miniature
décorative de 70 px.

**Le serveur n'avait rien à changer.** `tradeCardSchema` (`routes/trades.ts`) porte déjà `category`,
`rarity`, `refCode`, `score`, `blasonUrl` et `blasonCredit`, et `toOffers` (`services/trade.ts`)
résout noms et blasons en deux lectures groupées. La modification est purement web.

**Ce qui change.**
- Les offres reçues et envoyées rendent deux `Card variant="compact"` de 120 px (140 à partir de
  `md`), chacune sous son rôle : « Il propose » / « Il demande » pour une offre reçue, « Vous
  proposez » / « Vous demandez » pour une envoyée. `TROC.against` disparaît avec la phrase qu'il
  séparait.
- Le dialogue de proposition passe de la miniature `decorative` à la planche entière ; le nom n'est
  plus écrit une seconde fois, la rareté reste dite par `RarityBadge` à côté.
- `CardChoiceList` mesure désormais ses lignes (`data-index` + `virtualizer.measureElement`,
  `ROW_ESTIMATE` 86 → 176) : une planche de 120 px fait ~150 px de haut, et l'estimation fixe aurait
  fait chevaucher les rangs.

**Un défaut trouvé par le banc, pas par le typecheck.** La planche est un `<article title="<crédit du
blason>">` : son nom accessible vient du `title`, pas de son contenu, si bien que le `<h3>` du nom
sortait du nom accessible du bouton. `getByRole('button', { name: /Commune E2E MYTHIQUE 1/ })` ne
trouvait plus rien. Le bouton porte désormais `aria-label={pickableCardLabel(card)}`, le libellé déjà
employé par Le Comptoir (« Nom — Rareté — 1 200 pts »). Aucune assertion E2E n'a été touchée.

**Mesuré dans Docker.** `lint` vert sur les fichiers modifiés (les 6 erreurs restantes sont les SVG
de `.docs/sessions/tiktok/`, artefacts non suivis, hors diff et laissés intacts), `typecheck` vert
sur les six workspaces, `bun test packages/spec` **809 pass / 1 fail** — `atlas.spec.ts` « une
géométrie absente… » expiré à 5 s sous la suite parallèle, **vert seul en 4,76 s**, la contention
déjà consignée au §5 de « Ce qui reste ». Banc E2E : le cas du troc, copié pour ajouter des captures
puis supprimé, **1 passed** sur l'image de production recompilée.

**Preuve visuelle (règle 10).** `.docs/sessions/troc-planches/captures/` : `guichet-offres-1280.png`,
`guichet-offres-390.png`, `dialogue-etape-offre.png`, `dialogue-pret.png`. Les deux planches
(Légendaire 2 000, Mythique 3 500) se lisent avec leur sceau et leur blason, côte à côte sur bureau
comme à 390 px sans débordement ; le dialogue montre la planche sélectionnée, son liseré de laiton et
le résumé « … » contre « … ».

**Reste ouvert.** Les planches d'une offre ne sont pas liées au Cartel : une offre close n'est pas
garantie visible par `/cards/:id`, et un lien mort serait pire que l'absence de lien. Rien n'est
commité : la branche `fix/troc-planches` porte le diff.

### 2026-12-05 — Le pilote TikTok, seconde version : rendu, pas filmé

**Le verdict du titulaire.** La première version — capture d'écran réelle avec des sous-titres —
était « pas folle », et pour une raison de fond : un assemblage de captures n'est pas un film.
Elle montrait aussi **deux fois Locronan**, puisque le ticket pré-révèle une case et que le
grattage retombait dessus.

**Pas de modèle vidéo.** Le catalogue expose 35 modèles de génération, **tous image**. Aucun
texte→vidéo. La pièce est donc **rendue** : une page HTML de 1080 × 1920 pilotée par une seule
fonction `seek(t)`, capturée image par image (516 images à 30 i/s) et encodée. Typographie
Fraunces du jeu, planches réelles extraites en 3× avec fond transparent, cartes en perspective,
grattage au canvas (support métallique peint, reflet qui balaie, chemin serpentin effacé en
`destination-out` à trois épaisseurs de brosse).

**Ce que la version corrige.** Le doublon disparaît par construction : rien n'est tiré au hasard.
Le support « SPÉCIMEN » de la planche Rue est hors cadre par un `clip-path` de 9,5 %. Le geste
est un vrai effacement, pas un masque qui glisse.

**Mesuré.** 17,2 s, 1080 × 1920, 30 i/s, **H.264 High@4.0 + AAC LC stéréo (silence)**, BT.709,
base 1/90000, 4,3 Mo, muet. Aucune erreur de page pendant la capture. Les 516 PNG intermédiaires
(770 Mo) sont supprimés après encodage.

**Le premier encodage ne s'ouvrait pas dans Kdenlive.** Le ffmpeg de l'hôte n'a pas `libx264` :
la sortie était un H.264 **Baseline sans piste audio**, que MLT refuse d'importer. Le livrable est
réencodé dans une image Docker (`jrottenberg/ffmpeg`) en High@4.0, yuv420p, BT.709 déclaré, avec
une piste AAC silencieuse et une base de temps standard. Vérifié par `ffmpeg -f null -` : décodage
complet, aucune erreur.

**Ce qui n'est toujours pas là.** Pas de musique (droits), pas de voix off, une seule accroche.

### 2026-12-05 — Le pilote TikTok « Le terroir » (première version, remplacée)

**Le livrable.** `.docs/sessions/tiktok/hexamap-terroir-1080x1920.mp4` : 17 s, 1080 × 1920,
30 i/s, H.264, **muet et sous-titré** (la piste se choisit dans TikTok). Six plans, un seul
message : « Ta rue existe depuis 1823. Tu ne l'as jamais vue en carte. »

**Aucune image fabriquée.** Tout vient d'une capture du jeu réel, sur le banc : accueil public,
ouverture d'un ticket, grattage au doigt, révélation de **Locronan, 900 pts**. Les métadonnées
qui rendent ce genre de chose possible — le partage, l'accueil public — sont celles des phases
précédentes.

**Deux pièges, tous deux réels.** `recordVideo.size` ne met pas la page à l'échelle : il fixe
le canevas et colle la page en 1:1 dans le coin, d'où 540 px de contenu dans 1080 px de gris.
Capture refaite en 720 × 1280 (sous le point de rupture `md:`), agrandie ×1,5 au montage. Et le
libellé d'une case révélée vit dans un `span.sr-only`, pas dans un `aria-label` : un sélecteur
par rôle ne trouve que les cases non révélées.

**Le banc a été rendu à son état d'origine.** Un référentiel réel (Bretagne, Finistère, Quimper,
Lyon, rues réelles) a été semé pour que le tirage ne rende pas « Commune E2E COMMUNE 1 » ; il
est supprimé et le `seed` rejoué, sinon les prochains cas E2E tireraient sur des communes
inattendues.

**Ce qui n'est pas couvert.** Pas de musique (droits), pas de voix off (pas d'outil ici), une
seule variante d'accroche. Les deux autres angles se découpent depuis les mêmes rushes.

### 2026-12-05 — Le sitemap ne promeut que les vitrines qui ont du contenu

**Le problème posé par le titulaire.** Le `sitemap.xml` listait **tous** les comptes dont
`profile_public` n'est pas explicitement faux, jusqu'à 5 000. Chaque inscription ouvrait donc une
URL `/players/<uuid>` qui, pour un compte neuf, ne montrait rien et portait le titre générique
« La Vitrine — Hexamap » : des milliers de pages creuses au même titre, du *thin content* qui
dilue le budget de crawl.

**La règle retenue (option A).** Une vitrine n'est annoncée que si elle possède **au moins une
carte** ou une **bio non vide** (`btrim`, sinon trois espaces suffiraient). Une vitrine vide reste
**atteignable et indexable** par ses liens — elle n'est simplement plus promue. Le contrat vit au
§2.9 de `.docs/01-architecture.md`.

**L'écart mesuré, et il compte.** Le `EXISTS` vit dans un `OR` : PostgreSQL ne peut pas en faire
un nœud de semi-jointure (il ne le peut qu'en conjonction de premier niveau), il produit un
`SubPlan` corrélé. C'est exactement l'effet voulu — une sonde d'index par candidat. Vérifié sur un
schéma jetable de 20 000 comptes et 400 000 cartes : `Index Only Scan using user_cards_owner_idx`,
`Index Cond: (user_id = u.id)`, aucun balayage complet. Le commentaire du fichier le dit tel quel
plutôt que d'affirmer une semi-jointure fausse.

**Spécifications.** `seo.spec.ts` sème deux cartes (une vitrine publique, une sans ligne de
réglages — c'est le contenu qui compte, pas le réglage) et deux comptes neufs : une vitrine vide
qui doit **sortir** du plan, une bio seule qui doit y **entrer**. Le cas « toutes les vitrines
fermées » re-sème la bio, sinon il laissait un état incohérent. **14 cas verts**, 82 `expect()`,
aucune assertion retirée.

**Mesuré dans Docker.** `lint` 425 fichiers, `typecheck` six workspaces, `build` API (3,51 Mo),
banc E2E **complet 172 cas, 0 échec**.

### 2026-12-05 — La rose des vents de l'image de partage

**Le défaut.** L'image Open Graph rendue par le modèle génératif portait « N / R / C / B » : les
quatre lettres de la rose des vents étaient fausses, et le défaut ne se voyait qu'en zoomant
l'emblème. Corrigé sur `main`, en hotfix, avant que la campagne de partage ne s'appuie dessus.

**La correction, déterministe.** Pas de seconde génération — le modèle avait déjà raté les
lettres une fois. Les trois lettres fausses ont été recouvertes par un échantillon de la gravure
voisine, puis redessinées en `Noto Serif` : **O** à l'ouest, **E** à l'est, **S** au sud, **N**
inchangé, à la graisse et à l'encre du N d'origine. Vérifié à la taille réelle : l'emblème fait
90 px sur une carte de partage, les retouches n'y sont pas visibles.

**À savoir.** `apps/web/public/og/hexamap-1200x630.jpg` est le seul exemplaire ; la fixture
`packages/spec/fixtures/web-dist/og/` (un dégradé) ne sert qu'à prouver la liste blanche MIME.
Les robots sociaux gardent l'ancienne image en cache : à rafraîchir depuis le Post Inspector de
LinkedIn (ou équivalent) après déploiement.

### 2026-12-05 — Le tiroir de La Planche trie par rareté

**Ce qui change.** Le tiroir de sélection de La Planche trie ses lignes — une par groupe catégorie / référence / rareté — par compatibilité **puis par rareté décroissante** (Mythique en tête, Commune en dernier). Sans extrémité choisie (`considered = false`), la liste est simplement triée par rareté décroissante, sans pastille. À rareté et compatibilité égales, l'ordre reçu est conservé : le tri secondaire s'applique à une copie, et `Array.prototype.sort` est stable.

**Où vit la règle.** `apps/web/src/lib/tableau-drawer.ts` trie les lignes par `RARITY.indexOf` avant de les passer à `rankCardsByCompatibility` ; le domaine partagé n'est pas touché. Le bandeau de tri (`content/tableau.ts`, `routes/tableau.tsx`) dit la vérité : « Triées par compatibilité puis par rareté » quand une extrémité est choisie, « Triées par rareté » sinon, et « Aucune carte compatible — triées par rareté » quand aucune ne l'est.

**Spécifications.** `tableau-drawer.spec.ts` gagne trois cas : compatibles d'abord et rareté décroissante dans chaque camp, liste entière par rareté sans sélection, stabilité à rareté égale. Le cas « deux éditions du même lieu » change d'ordre attendu (Mythique devant Légendaire) — la seule assertion ajustée, justifiée par le nouveau contrat, aucune supprimée. `tableau.spec.ts` (`rankCardsByCompatibility`) est inchangé et vert.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — **790 spécifications** sur 47 fichiers, 0 échec (6 030 `expect()`), p95 du résumé d'Atlas **53,8 ms** pour un seuil de 200 ms. `lint` (421 fichiers) et `typecheck` (six workspaces) verts ; cas ciblés `tableau-drawer` + `tableau` : **45 pass, 0 fail**.

**Vérification visuelle (règle 10).** Non faite. La pile de dev tourne (`api`, `db`, `web`), mais l'ordre du tiroir demande une session connectée avec un tableau contraignant et des cartes de plusieurs raretés — aucune session ni fixture de ce type n'était disponible ici. L'ordre est une fonction pure entièrement couverte par les spécifications, et le changement ne touche ni la mise en page ni le nombre de nœuds du DOM, seulement l'ordre des lignes.

### 2026-12-04 — Le Jour classe tous les joueurs

**Ce qui change.** L'onglet « Le Jour » du Palmarès ne rend plus seulement les ex æquo du sommet : il
rend **tous** les joueurs ayant gratté le jour UTC, chacun avec sa meilleure carte, triés `score
desc, revealed_at asc, card_id asc` et **sans plafond** — la route ignore `limit` pour
`period=day`. Le rang est un rang de compétition (les ex æquo partagent celui du premier : 1, 1, 3…),
jamais affiché. Le badge OR reste réservé au rang 1, et le règlement ne paie toujours que les
premiers.

**Le contrat d'abord.** `.docs/01-architecture.md` §2.5 gagne la règle d'affichage (tous les
joueurs) distincte de la règle de paiement (ex æquo du sommet), et `.docs/02-database.md` §7.1
remplace « tous les ex æquo sont premiers » par la même distinction. Aucun montant, aucune table,
aucune migration ne bouge.

**La forme qui protège `settleDay`.** `collectDayEntries` rend désormais `entries` (tous les
joueurs) **et** `winners` (les seuls ex æquo du sommet). `settleDay` consomme `collection.winners`
et jamais `entries` : la liste affichée peut grandir sans élargir un paiement. `loadPalmaresDay`
perd son paramètre `limit` (signature `(now, viewerId)`), calcule le rang de compétition côté
serveur et laisse `total` au nombre de joueurs distincts. Côté web, `DayBoard` rend la liste reçue
telle quelle et ne monte `PalmaresBadge metal="OR"` que si `entry.rank === 1` ; les libellés
deviennent « Le classement du jour » et « N joueurs en compétition » (singulier compris). La place
du badge est **réservée** (un conteneur de 20 px) : sans elle, le nom des joueurs non premiers
glisserait de 32 px vers la gauche et la liste serait en dents de scie — la capture pleine page l'a
montré avant correction.

**Spécifications.** Le cas « une entrée par joueur » vérifie désormais qu'un joueur moins bien classé
est rendu, après le sommet, avec un rang supérieur à 1 et un ordre strictement décroissant. Le cas
des ex æquo devient « le jour classe tous les joueurs, les ex æquo du sommet restent premiers » :
trois joueurs semés (3 600, 3 600, 1 200), `total === items.length` (preuve d'absence de plafond),
rang de compétition `1, 1, above+1` calculé sur la réponse. Le cas de règlement ajoute un troisième
joueur à 1 200 et prouve qu'il ne touche **ni** écu, **ni** badge, **ni** charge, et que
`palmares_settlements.winners` ne porte que les deux premiers. Aucune assertion existante n'a été
retirée.

**Banc E2E.** `packages/e2e/fixtures/palmares-fixture.ts` sème un `e2e-jour-suiveur` à 1 600 points
(suppression ciblée, idempotente) et le cas du jour asserte la liste complète : total égal au
nombre de lignes, ordre décroissant, deux ex æquo premiers, suiveur présent sans `[data-metal]`.
Le cas du badge du gagnant reste vert.

**Mesuré dans Docker, deux fois.** Le premier passage a trouvé un vrai défaut : le cas E2E réécrit
n'était pas formaté par Biome (une signature passée sur deux lignes), donc `ci:check` tombait à
l'étape 1. Corrigé par `biome format --write`, puis rejoué **vert aux cinq étapes** sur l'état final
— **787 spécifications** sur 47 fichiers, 0 échec (6 032 `expect()`), p95 du résumé d'Atlas
**50,4 ms** pour 200 ms, mesuré pendant que le banc tournait (la contention est donc déjà payée).
`bun run build` vert (API, web, service worker, PWA). Banc E2E **complet** sur la pile déjà
montée : **166 cas, 0 échec, 0 instable** — `chromium` 109, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25,
dont les 7 cas du Palmarès compétitif et le cas du jour réécrit, vert aussi en ciblé **7/7**.

**Le rang s'affiche.** À la demande du titulaire, le numéro est écrit `#N` à côté du nom, dans le
même vocabulaire que le classement de la semaine (`sr-only` « Rang N » + `#N`). Les ex æquo
partagent le numéro : deux joueurs à 3 600 pts sont `#1`, le suivant `#3`. Le contrat des deux
documents est aligné (le rang n'est plus « jamais affiché »), et le cas E2E du jour vérifie que
chaque premier porte `#1` et que le suiveur porte son propre numéro.

**Preuve visuelle (règle 10).** Capture pleine page relue, `palmares-jour` : à 1280 px, l'en-tête
annonce « 11 joueurs en compétition », les deux ex æquo du sommet portent seuls l'or à 3 600 pts,
puis les joueurs à 2 500 et le suiveur à 1 600 pts s'enchaînent sans badge, noms alignés sur ceux
des premiers. La vue en viewport seule ne montrait que le sommet : c'est la capture pleine page qui
a rendu le décalage de 32 px visible, et il a été corrigé avant le passage final.

Rien n'est commité : le découpage appartient au titulaire.

### 2026-12-04 — Le Parrainage, le lien unique qui paie au sixième ticket

Branche `feat/v2-47-parrainage`, partie de `main` (`bdc7d7b`, fusion de la phase 46). Rien n'est
commité ; le découpage appartient au titulaire.

**Trois décisions du titulaire, posées avant le code.** 50 écus par filleul qualifié — entre les 25
prudents et les 100 attractifs —, un plafond de **10 filleuls rémunérés par mois UTC** (500 écus au
plus), et **1 charge bonus pour le filleul** plutôt que 50 écus ou rien. Les trois vivent dans
`game_config` (`REFERRAL_*`) et se règlent sans migration.

**Le lien est unique parce qu'il est un code, pas une URL.** `user_referral_codes` est clé par
`user_id` et porte un `code` unique de dix caractères, tiré d'un alphabet de 32 sans `l`, `o`, `0`
ni `1` : un octet masqué à `31`, donc sans biais, et `32^10 ≈ 1,1·10^15` valeurs. Le code naît
**paresseusement** au premier `GET /api/v1/referral` — un joueur qui ne partage pas ne consomme pas
de ligne — et le lien est `/register?ref=<code>`.

**L'attribution n'est pas un crochet d'authentification.** Better Auth n'expose que
`user.create.before` ; l'inscription dépose le `?ref=` dans `sessionStorage`, puis le client appelle
`POST /api/v1/referral/claim` avec la session ouverte. `referrals` est clé par `referred_id` : le
premier code réclamé gagne, un second ne réécrit jamais l'attribution. L'auto-parrainage est refusé
par le service **et** par un `CHECK`, et un compte plus vieux que sept jours ne peut plus réclamer.

**La qualification est constatée au grattage.** `qualifyReferral` est appelée dans la transaction
de `POST /tickets/:id/scratch`, après la révélation : elle compte
`count(distinct ticket_reveals.ticket_id)` joint sur `tickets.user_id`, donc une carte achetée ou
transférée ne compte pas. `qualified_at` n'est écrit qu'une fois, sous `FOR UPDATE`, et
`rewarded_at` dans le même `update … where qualified_at is null`. La prime porte
`REFERRAL:<referred_id>` derrière `currency_ledger_referral_uniq` : un rejeu ne paie pas deux fois.
Au-delà du plafond mensuel, le filleul reste qualifié mais n'est jamais payé — pas de report, pas
de dette. `REFERRAL_PAYOUTS_ENABLED = false` coupe les écus **et** la charge bonus, sans retirer un
acquis.

**Le filleul reçoit sa charge bonus dans la même transaction**, par `creditBonusCharges` : hors
plafond, hors régénération, consommée avant le seau normal. Le parrain est prévenu dans Le Guichet
par un dixième `kind`, `REFERRAL_REWARDED`.

**Deux surfaces, aucune troisième.** La section « Parrainage » de `/compte` porte le lien, le
bouton de copie, les compteurs (invités, qualifiés, primes du mois) et les règles ; le partage de
`/atlas` remplace l'URL nue de ses deux images et de son texte par ce lien. Le filleul voit le
bandeau « Vous arrivez par une invitation » avant que son compte n'existe.

**Une seule spec existante touchée, et c'est le contrat qui a bougé.**
`notifications.spec.ts` figeait neuf `kind` ; le dixième (`REFERRAL_REWARDED`) est documenté au
§4.10 avant le code. Le test passe de neuf à dix, sans assertion affaiblie. `schema.ts`, le
contenu et le `switch` du Guichet suivent, sinon le typecheck web échoue.

**Un défaut trouvé par le test local, pas par la suite.** Le parrain ne voyait pas ses écus : la
ligne `REFERRAL:<id>` de +50 était bien dans le grand-livre, mais `"user".currency` n'avait pas
bougé (7 700 contre 7 750 de grand-livre). Or le solde affiché et le marché lisent cette colonne,
pas le grand-livre. `qualifyReferral` insère désormais la ligne avec `.returning('id')` et
n'incrémente la colonne **que si une ligne a réellement été écrite**, dans la même transaction — un
rejeu ne recrédite rien. Le même oubli existait au Palmarès (`payLedger`, phase 44) : il est corrigé
de la même façon, et deux assertions neuves prouvent que la colonne suit le grand-livre des deux
côtés. La ligne de dev a été réconciliée (7 700 → 7 750). La charge bonus du filleul, elle, était
bien versée : 7 tickets grattés en moins de deux minutes depuis 6 charges de départ prouvent qu'une
septième charge — la bonus — a été consommée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — **787 spécifications** sur 47 fichiers,
0 échec (6 005 `expect()`), p95 du résumé d'Atlas **36,0 ms** pour 200 ms. Banc E2E complet sur base
neuve (`down -v`, `up -d --build`), rejoué après le correctif : **166 cas, 0 échec** — `chromium` 109,
`pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont « le lien unique est affiché dans le compte » et « un
compte neuf réclamé depuis le lien », rejoués `--repeat-each=2` (4/4).

**Captures relues (règle 10)**, dans `.docs/sessions/parrainage/captures/` :
`parrainage-1280.png`, `parrainage-390.png`, `inscription-ref-390.png`. Le lien complet, les trois
compteurs (« 1 filleul invité », « 0 filleul qualifié », « 0 prime sur 10 ce mois-ci ») et les
quatre règles se lisent à 1280 px ; à 390 px, le lien se replie sans débordement ; l'inscription
affiche le bandeau d'invitation au-dessus des champs.

**Écarts consignés.** L'API ne rend pas `monthlyCap` : le web le dérive de
`rewardedThisMonth + remainingThisMonth`, et le contrat ne promet que le solde restant. Une
réclamation refusée est silencieuse pour le joueur — le compte est créé, l'attribution est perdue —
parce que rien ne doit bloquer l'inscription. Enfin la récompense est en écus, alors que
`.docs/06-cadre-juridique.md` recommande cartes ou charges : la boutique est fermée, aucun achat
n'est requis, et le plafond mensuel borne l'écart.

### 2026-12-04 — Le Partage de L'Atlas

Branche `feat/v2-46-partage-atlas`, partie de `main` (`a217214`, fusion de la phase 45), pour la
même raison qu'elle : `v2` local est en retard. Rien n'est commité ; le découpage appartient au
titulaire.

**La demande contredisait la feuille de route, et c'est elle qui a bougé.** `.docs/07-roadmap-v2.md`
écartait « le partage d'image et Open Graph » (l.22 et l.599), au motif qu'un rendu côté serveur
demande une chaîne absente de la pile. La phase 46 retient la moitié qui tient dans la pile : l'image
est **composée dans le navigateur**, le serveur ne rend aucun pixel. L'Open Graph côté serveur reste
dehors et fera l'objet d'une phase séparée. `§4.11` de `.docs/01-architecture.md` fixe le contrat.

**Deux images, un endpoint, aucun pixel serveur.** `GET /api/v1/atlas/share` rend, en **une seule
instruction**, le pseudo, quatre `{ owned, total }` et les régions. `owned` est
`count(distinct user_cards.ref_code)` : un lieu possédé une fois, doublons exclus ; `total` est le
nombre de lignes du référentiel. `MAP` et `STATS` sont des PNG 1080 × 1350 composés au canvas depuis
les `pathD` et `viewBox` déjà servis — aucune géométrie recalculée, aucune API Open Data au runtime.
Les couleurs sont lues par `getComputedStyle` sur les jetons (un canvas ne résout pas une propriété
personnalisée), les polices attendues par `document.fonts.load`, et le SVG de la carte est écrit en
attributs de présentation, sans classe Tailwind.

**Le partage est progressif.** `navigator.canShare({ files })` puis `navigator.share` ; à défaut,
téléchargement du PNG et copie de l'invitation. Un `AbortError` est une annulation, jamais une erreur
affichée. L'invitation ne porte que le pseudo, les compteurs et l'URL : jamais le courriel, le solde,
un identifiant de carte, `grid` ni `treasure_index`, et un pseudo qui contient `@` n'est pas rendu.

**La carte a demandé deux reprises visuelles.** Le premier rendu laissait la France presque noire :
les départements non possédés passent de 0,16–0,48 à 0,42–0,70 d'opacité, et la possession reste
dorée. La seconde a retiré la silhouette de secours (`france-outline.ts`, une esquisse volontairement
approximative) que la première reprise avait posée sous les tracés : superposée aux `path_d` importés,
elle se décalait et faisait apparaître une France fantôme autour des zones détenues. Elle ne sert
plus que de **repli** quand aucun tracé n'existe, comme dans la salle ; la France est formée par les
départements eux-mêmes. Une preuve à taille réelle a été composée avec le
référentiel complet et les 333 cartes du compte de dev, via une interception des deux routes dans le
banc : `.docs/sessions/partage-atlas/captures/carte-reference-complete.png` et
`statistiques-reference-complete.png`. Elle a aussi révélé « 1 Régions » (accord corrigé) et des noms
de région tronqués (colonne élargie à 235 px, police 17 px).

**Défaut ancien trouvé par la suite complète (règle 9).** Le premier banc a laissé tomber deux cas de
`market-sell.spec.ts` : le compte portait **deux** `E2E-C-RARE-0`, l'une du combo (`REWARD`), l'autre
tirée par un ticket (`TICKET`). Le test supposait la commune unique, ce que la règle du jeu
n'interdit pas. Les deux cas lisent maintenant le compte du tiroir et vérifient qu'une vente en
retire exactement une ; un cas neuf sème une seconde copie et prouve la branche. Aucune assertion
n'a été effacée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 409 fichiers, typecheck, base,
**759 spécifications** sur 44 fichiers, 0 échec (5 097 `expect()`), p95 du résumé d'Atlas **21,9 ms**
pour 200 ms. Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) :
**164 cas, 0 échec** — `chromium` 107, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont 6 cas neufs de
partage (modale, PNG 1080 × 1350 des deux images, compteurs réels, partage natif simulé, annulation
silencieuse, 390 px) et le cas de régression du marché. Les cas du partage ont été rejoués
`--repeat-each=2` : 12 passages, 0 instable.

**Captures relues (règle 10).** Dans `.docs/sessions/partage-atlas/captures/` :
`carte-reference-complete.png`, `statistiques-reference-complete.png`, `modale-carte-1280.png`,
`modale-statistiques-1280.png`, `modale-390.png`. La carte complète montre la France, la possession
en or et les cinq encarts d'outre-mer ; les statistiques montrent les quatre tuiles, les 18 régions
et leurs barres sans troncature ; à 390 px, les onglets passent sur deux lignes sans débordement.

### 2026-12-04 — La fonte élève l'emplacement du tableau

Branche `feat/v2-45-fonte-eleve-tableau`, partie de `main` (`202a4f8`), qui porte tout le travail
v2 : `v2` local est 21 commits derrière et 0 devant, donc partir de `v2` aurait ressuscité un état
ancien. Rien n'est commité ; le découpage appartient au titulaire.

**Le diagnostic a corrigé la prémisse.** Le code ne verrouille pas les cartes d'un tableau
(`locked` reste réservé à la vente) : c'est **L'Atelier seul** qui les refusait, et le marché comme
le troc ne vérifient pas l'appartenance à un tableau. Le défaut était donc double — la fonte
bloquée, et une carte de tableau vendable qui laisse `tableaux.score` figé. La phase corrige le
premier, pas le second, sur décision explicite.

**La règle livrée.** Une copie posée dans un tableau est libre. La carte produite a la même
catégorie et le même `ref_code` que les trois copies consommées : elle reprend l'emplacement dans
tous les tableaux **du joueur** qui la citaient, `tableaux.score` est réécrit par `evaluateTableau`
dans la transaction, la composition élevée est réenregistrée et hérite de `last_crowned_period` —
sinon une fonte permettrait de rejouer le combo sans attendre `S+2`. Un tableau d'une **semaine
close** est réglé (`settleWeek`) avant la réécriture : le versement est figé, la liste historique
se relit depuis `tableaux.score`.

**Défaut trouvé par la spec.** `settleWeek(trx, …)` promettait d'exécuter en ligne dans une
transaction existante ; son garde `exec instanceof Kysely` est vrai pour un `Transaction` (Kysely
0.29 la fait hériter de `Kysely`), donc il lançait une transaction imbriquée que Kysely refuse. Le
cas de la semaine close l'a vu rouge en `500`. Le garde lit désormais `!exec.isTransaction`.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 403 fichiers, typecheck, base,
**740 spécifications** sur 43 fichiers, 0 échec (4 961 `expect()`), p95 du résumé d'Atlas **14,8 ms**
pour un seuil de 200 ms. Un premier passage a laissé l'étape 5 expirer à 30 s — le défaut de
contention déjà consigné : le test rejoué seul mesure **74,2 ms**. Banc E2E complet sur base neuve
(`down -v`, `up -d --build`, `run --rm playwright`) : **157 cas, 0 échec, 0 instable** — `chromium`
100, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25, dont le cas neuf « la fonte élève la carte d'un
tableau ».

**Vérifié dans un navigateur (règle 10).** `packages/e2e/test-results/atelier-tableau-eleve.png`,
prise par le cas neuf après la fonte à 1280 px : la règle dit qu'une copie de tableau est
consommable, le bandeau `role="status"` annonce « Fusion réussie : une carte Épique de Commune E2E
RARE 1, 1 700 pts dont 450 de fonte. » puis « **1 tableau mis à jour · 750 → 1 700 pts** », et la
grappe suivante reste lisible. La mise en page ne bouge pas ; aucun texte sous 10 px.

**Écarts consignés.** La liste historique d'une semaine close peut montrer la carte élevée alors
que son versement est figé, parce que `loadPalmares` recalcule chaque semaine depuis
`tableaux.score` et ne lit jamais `palmares_settlements.winners`. Le cas de spec de la semaine
close prouve que le règlement est écrit **avant** la réécriture. Enfin, une fonte ne touche que les
tableaux du joueur : la carte d'un tiers (après une vente) reste le trou de `on delete set null`.

### 2026-12-03 — Phase 44, Le Palmarès compétitif (lots 1 à 6)

Branche `feat/v2-44-palmares-competitif`, partie de `v2`. Six lots, une migration
(`0025_palmares_competitif`), aucune modification de `main`. Le lot 6 clôt la phase par le banc E2E
et la mesure ; les cinq premiers ont écrit le contrat, le domaine, la migration, l'API et le web.

**Ce que la phase livre.** Le Palmarès à deux onglets (`?period=week|day`) : la semaine classe **une
entrée par joueur** (son meilleur tableau éligible), le jour rend **tous les ex æquo** du sommet avec
leur planche. Une composition couronnée est inéligible en `S` et `S+1`, de retour en `S+2`, et la
couronne est **personnelle** (`(user_id, signature)`). Le règlement est idempotent
(`palmares_settlements`, `currency_ledger_palmares_uniq`) et paie 60/30/10 écus, 3 et 1 charges
bonus, 10 écus par premier du jour ; `PALMARES_PAYOUTS_ENABLED = false` garde les badges et coupe
écus et charges. Les badges or/argent/bronze sont posés sur l'objet (tableau ou carte), survivent à
sa suppression et vivent sur Le Palmarès, Le Cartel, Le Compte et La Vitrine — **jamais** dans une
planche compacte. Le carnet gagne un second seau (`bonus_charges`) hors plafond, hors régénération,
consommé en premier, et La Sonnette ne sonne plus sur un carnet qui peut encore gratter.

**Le lot 6.** `packages/e2e/fixtures/palmares-fixture.ts` sème un podium de semaine déjà réglé
(trois joueurs stables, tableaux, badges, grand-livre, règlement) et une égalité au sommet du jour,
en SQL, après le référentiel — suppression ciblée de ses seuls identifiants, aucun `TRUNCATE`.
`packages/e2e/tests/palmares-competitif.spec.ts` couvre les deux onglets (URL et retour arrière), le
podium et l'entrée unique, l'ex æquo du jour (deux planches, budget de 18 nœuds), le badge sur La
Vitrine et son absence de toute planche compacte, la modification (`PATCH`, `/tableaux/candidates`
observé, score refigé) puis la suppression confirmée avec un badge qui survit, la composition
couronnée qui affiche `retryFromPeriod` tel quel, et le seau bonus (distinct, sans compte à rebours,
consommé avant).

**Trois cas de banc réécrits, aucun relâché.** `charges.spec.ts` reçoit `bonusCharges: 0` dans ses
mocks (le second seau les rendait faux, sans toucher une assertion) ; `palmares.spec.ts` passe de
« deux tableaux, deux rangs » à « une entrée par joueur » en conservant la stabilité, le score figé,
le cartel et les règles de lien ; `core-loop.spec.ts` ouvre une case **révélée** (le tirage décidait
du résultat : une case voilée ou un Belvédère ne portent pas le titre attendu).

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 402 fichiers, typecheck six
workspaces, base de test 25 migrations, **730 spécifications** sur 43 fichiers (0 échec, 4 863
`expect()`), p95 du résumé d'Atlas **21,2 ms** pour un seuil de 200 ms. Banc E2E complet sur base
neuve (`down -v` puis `up -d --build`) : **155 cas, 0 échec, 0 instable** — `chromium` 98, `pwa` 7,
`Pixel 7` 25, `iPhone 13` 25. Le service `seed` rejoué une seconde fois ne duplique rien (3 joueurs,
3 tableaux, 3 badges, 3 lignes de grand-livre, 14 cartes, 2 tickets, 2 révélations, 2 règlements).

**Écarts assumés.** Les scores du podium sont semés au-dessus du plafond réel (72 000 / 71 000 /
70 000 pour ≈ 68 600) afin que le podium ne dépende pas des tableaux que le banc soumet lui-même.
Le règlement semé est écrit directement dans `palmares_settlements` : le cas prouve la lecture d'un
podium payé, pas le battement de l'ordonnanceur (verrouillé par `packages/spec`). Le badge ne descend
pas dans les listes de planches (la Rue est à 18 nœuds). La boutique est déjà fermée : aucune
récompense du Palmarès ne dépend d'un achat.

**Défaut consigné, non corrigé (hors périmètre du lot 6).** L'en-tête du jour dit « N joueurs au
sommet » alors que `total` compte **tous** les joueurs ayant gratté aujourd'hui : mesuré `total = 5`
pour `items = 2`. L'expression fautive vit dans `apps/web` (`palmaresDayCountLabel(palmares.total)`),
interdit à ce lot ; le cas E2E n'asserte donc pas cette égalité et le défaut est écrit dans
`review.md` plutôt que masqué.

**Captures relues (règle 10)**, dans `.docs/sessions/palmares-competitif/captures/` :
`palmares-semaine-1280.png`, `palmares-semaine-390.png`, `palmares-jour-1280.png`,
`vitrine-badge-1280.png`, `carnet-bonus-1280.png`. Le podium à trois métaux, la colonne mobile sans
débordement, les deux ex æquo à 3 600 pts avec leur planche, « Or · S49 2026 » sur la vitrine sans
badge dans les planches, et le carnet « 24 charges au total » + « 2 charges bonus » sans compte à
rebours se lisent sur les images. `palmares-jour-1280.png` est aussi ce qui a révélé le défaut
ci-dessus.

**Suite.** La phase est complète sur sa branche, non fusionnée ; la PR de phase appartient au
lanceur, qui accumule la vague.

### 2026-12-01 — Le toucher répond

Branche `feat/mobile-press`, partie de `feat/v2-atelier` (`73471e6`). Rien n'est commité : le
découpage appartient au titulaire. Demande de départ : « ajouter des micro-interactions »,
précisée sur mobile.

**Le défaut n'était pas un manque d'animation, c'était un vocabulaire inaudible.** L'audit a
trouvé **une seule** occurrence d'état d'appui dans tout `apps/web/src` (`active:translate-y-px`,
`button-classes.ts:11`) et, partout ailleurs, des `hover:` — qui ne se déclenchent jamais au
doigt. Onglets de la barre basse, lignes et pied de la feuille « Plus », rail, planches : un appui
ne rendait donc **aucun retour** avant que la navigation ne change l'écran. **Une erreur de diagnostic, corrigée par la capture.** J'avais conclu que le solde d'écus n'avait
aucune surface mobile, parce qu'il n'apparaît dans `sidebar.tsx` que sous `hidden md:flex`. C'est
faux : `app-shell.tsx:32` le rend dans l'en-tête mobile (`priceLabel(user.currency ?? 0)`), et la
capture de la feuille « Plus » à 390 px affiche bien « 0 écus » en haut à droite. Le solde est donc
un moment d'engagement **atteignable au téléphone** ; il n'a simplement pas été traité dans cette
tranche, faute de temps, et non faute de surface. C'est la prochaine micro-interaction évidente —
et la relecture visuelle est ce qui a rattrapé la conclusion, pas le raisonnement.

**Un seul propriétaire pour l'appui.** `.press` vit dans `@layer utilities` de `styles.css` :
`transform 120 ms var(--ease-cabinet)` et `scale(0.985)` sur `:active`. Elle remplace
`transition-colors duration-150` sur les éléments qui la reçoivent, donc elle transitionne aussi
`background-color`, `border-color` et `color` à 150 ms linear — un sur-ensemble de la doctrine
§10, et non un écart : sans cela, les fondus de survol de « Sortir », « Mon compte » et de la
fermeture auraient disparu. Elle est appliquée aux deux onglets de `bottom-tab-bar.tsx`, aux
lignes, au pied et à la fermeture de `more-sheet.tsx`, aux cinq éléments de `sidebar.tsx`. Le
bouton de fermeture de la feuille, qui était `px-2 py-1` avec une encre de 9 px, passe à
`min-h-11 min-w-11` : la cible devient 44 px, l'encre reste petite.

**Le survol tactile des planches était un vrai défaut, pas un manque.** `.exhibit:hover` n'était
pas protégé : sur un écran tactile, un appui laissait la carte **levée de 3 px**, de façon
collante. Le bloc est désormais sous `@media (hover: hover) and (pointer: fine)`, et
`.exhibit:active` s'enfonce (`translateY(-1px) scale(0.985)`) — avec
`transition-duration: 120ms`, parce que les 320 ms du survol sont un soulèvement, pas un appui.
`card-link.tsx` a été **laissé sans** `press` : la planche porte déjà son état, et deux
`scale(0.985)` se composaient en ≈ 0,97.

**La charge qui part.** `charges-meter.tsx` gagne une extinction d'un seul coup quand `charges`
**diminue** (jamais sur une hausse, jamais sur un refetch à valeur identique) : une `ref` de la
valeur précédente, un effet dépendant de `[charges]`, un minuteur de 260 ms nettoyé au démontage.
Le point de conception qui a demandé une reprise : `animation-fill-mode: backwards` avec des
images clés `opacity 0.35 → 1`, de sorte que **l'état final est l'état de repos**. Un premier jet
en `both` obligeait à poser `opacity-[0.35]` au repos sur les puces dépensées — il assombrissait
un composant qu'on ne demandait pas à redessiner — et retirer la classe au bout du minuteur
produisait sinon un saut. Sous `prefers-reduced-motion`, `transform: none` et `animation: none` :
le retour subsiste par le seul changement de fond, instantané.

**Un échec ancien, corrigé plutôt que toléré (règle 9).** La passe complète du banc a laissé
tomber *« une case révélée affiche nom, rareté et score sans chevauchement »* : le score débordait
de **12,5 px** sous la case. Le cas est dépendant du tirage (la catégorie de la carte révélée
varie), ce qui explique qu'il passait seul et tombait en série. Mesuré aux dimensions réelles de
la case (planche 62 px de large, 77 px de contenu) : **Région 0, Commune 0, Rue 0, Département
20 px** de débordement. La cause n'est pas le `CraftSeal` — les fixtures sont `TICKET`, le pied
mesure 17,4 px avec ou sans sceau — mais **l'écu du Département** : 18 (en-tête) + 34 (écu) +
22 (nom sur deux lignes) + 17,4 (pied) = 97 px dans 77 px.

Le correctif déplace la géométrie de l'écu dans `.plate-ecu` (`styles.css`, `@layer components`,
parce qu'un `flex` d'`@layer utilities` écraserait le `display: none`) et l'efface sous
`@container (max-width: 80px)`. **Le seuil n'est pas 110 px**, et c'est le piège : une planche de
120 px (La Planche, Le Cadastre) n'expose que **110 px** de conteneur à cause de son cadre de 3 px
et de son filet de rareté, si bien qu'un seuil de 110 px tuait l'écu partout, y compris là où il
tient. Le compte de nœuds est inchangé — le nœud reste, seul `display` bascule — donc le budget de
18 tient par construction, et il a été **re-mesuré**, pas supposé. `.docs/01-architecture.md` §4.9
remplace la phrase « le plancher de l'écu descend de 46 à 34 px », qui décrivait une correction
qui ne suffisait pas.

**Décision assumée :** la case garde l'écu **absent** sous 80 px plutôt qu'un écu rétréci,
parce que le nom, le score et le sceau de rareté sont la lecture d'identité et que l'écu, lui,
répète un code déjà porté par le pied. Le cas E2E n'a **pas** été rendu déterministe : le
correctif vaut pour les quatre catégories, ce qui est plus fort qu'une fixture figée.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base de test,
**635 spécifications** sur 36 fichiers, 0 échec, p95 du résumé d'Atlas à **28,7 ms** pour un seuil
de 200 ms (32,2 ms au premier passage, avant le correctif de l'écu — la porte a été rejouée sur
l'état final, pas reprise d'un état intermédiaire). Deux cas neufs dans `packages/e2e/tests/mobile.spec.ts` (« un appui sur un onglet rend
un retour » : `transform` non nul à l'appui, `none` au relâchement, URL inchangée ; « sous
mouvement réduit, l'appui ne translate pas » : `transform: none` et fond modifié), verts sur
`Pixel 7` et `iPhone 13`. `design-system.spec.ts` **14/14**, dont le budget de 18 nœuds par planche
et l'invariant `main` sans transform après l'entrée en salle — celui que le `scale` de `.press`
aurait pu casser. Le cas du débordement, rejoué `--repeat-each=3` sur les deux projets mobiles :
**6/6**. `DESIGN_SYSTEM.md` §10 gagne un paragraphe sur le retour d'appui et sur la règle
`@media (hover: hover)` ; aucune renumérotation.

**Vérifié dans un navigateur (règle 10).** Cinq captures à 390 px, relues, pas seulement
assertées. `press-rest.png` et `press-active.png`, même cadrage sur `nav[aria-label="Salles du
cabinet"]` : au repos la barre est d'un seul tenant ; pendant l'appui, l'onglet « Cadastre » porte
une dalle sombre (`active:bg-cabinet-sunk`) et s'enfonce légèrement — le retour se lit, il n'est
pas confondu avec l'état actif, qui reste l'onglet « Relevé » souligné de laiton. C'est exactement
ce qui manquait. `sheet-390.png` montre la feuille à 390 px : les neuf salles, le pied « Mon
compte » et le bouton « Fermer » dont la boîte fait désormais 44 px sans grossir l'encre.
`cadastre-390.png` cadre une planche Rue de 120 px : en-tête, « Spécimen », nom, « Occurrences »,
« 100 PTS » et le sceau tiennent, aucun texte ne tombe sous 10 px, rien ne déborde.
`releve-390.png` est en place pour le carnet de charges.

**Banc complet :** **149 cas passés, 0 échec, 0 instable** — dont les deux cas qui vacillaient les
sessions précédentes (« market — un double-appui n'achète qu'une fois » et « une case révélée
affiche nom, rareté et score sans chevauchement »), et les deux cas neufs sur les deux projets
mobiles.

### 2026-12-01 — L'Atelier, la salle de la fonte

Branche `feat/v2-atelier`, partie de `main` (`3ba108d`). Le choix de la base n'était pas
théorique : `v2` était **21 commits derrière `main` et 0 devant** (`main..v2` vide), donc partir de
`v2` aurait ressuscité un état ancien. Rien n'est commité : le découpage est proposé, pas imposé.

**La phase 41 est rouverte comme salle, pas comme panneau** — c'est le motif exact de son retrait
du 2026-11-25. La conception vit dans `.docs/11-atelier.md`, le découpage dans
`.docs/12-plan-atelier.md`, et les deux sont écrits avant le code. Cinq arbitrages la distinguent de
la phase 41 : la **salle** `/atelier` et son lien depuis Le Cadastre ; le **score du barème plus un
bonus de fonte** ; la consommation de **trois copies exactement** au lieu de tout le groupe ; les
copies **engagées écartées** au lieu du groupe bloqué ; une **marque visuelle** sur les cartes
produites.

**Le score est le seul point qui a demandé une démonstration.** La formule est
`EDITION_SCORE[cible] + round(0,6 × moyenne des scores consommés)`, et le 0,6 n'est pas un goût :
la fenêtre utile est `(0,556 ; 0,600]`. En dessous de 0,556, une fonte `COMMUNE → INHABITUELLE`
d'une commune de 999 hab. (900 pts) rendrait moins que chacune des copies détruites ; au-dessus de
0,600, une fonte `ÉPIQUE → LÉGENDAIRE` d'une commune de 99 999 hab. (2 500 pts) dépasserait le
barème Mythique. 0,6 est la seule valeur ronde de l'intervalle, et le test de propriété le vérifie
sur les quatre bandes de score réalistes, pas sur quatre exemples choisis à la main.

L'objection de la « carte chimère » est tombée sur un fait : **le jeu produit déjà des cartes hors
référentiel depuis toujours**, et `resolveCardMeta` recalcule même le score à la nouvelle rareté
pour une région ou un département après un bonus de rénovation. L'écart restant — une commune
fondue vaut le barème de son palier, une commune rénovée garde le score de son lieu — est assumé et
écrit : *la rénovation change l'édition d'une carte, l'Atelier crée une carte*.

**Les copies engagées ne bloquent plus le groupe.** L'ancienne règle refusait tout groupe touché
par un tableau, alors que `.docs/01-architecture.md` §2.5 dit qu'une carte peut appartenir à autant
de tableaux que le joueur le souhaite. Le serveur prend désormais les **trois copies libres les
plus anciennes** et n'échoue que s'il n'en trouve pas trois ; une copie en vente, en troc ou posée
dans une planche est écartée, jamais détruite.

**Le sceau de fonte coûte un nœud.** Le premier jet était un filet de laiton et son rivet, en
pseudo-élément, plus des mentions textuelles dans l'en-tête et la ligne éditoriale du Cartel :
**zéro nœud**, et un premier défaut trouvé en relisant le CSS — le filet occupait les deux
pseudo-éléments et **éteignait le cône de lumière** de la planche exposée. Le titulaire a renversé
la décision : une carte fondue doit rester **identique à une carte normale, à un sceau près**. Le
filet, le rivet et les mentions sont donc supprimés, remplacés par un `CraftSeal` — une pastille de
cire d'oxyde et son hexagone de vélin, `role="img"` et `aria-label="Fondue à l’Atelier"` —, posé
dans le pied des quatre planches compactes et du Cartel, avant le sceau de rareté, et en absolu sur
la vignette `decorative`. L'hexagone est un `::before` : la pastille seule coûte **un** nœud. La
planche Rue était déjà à 17 sans lui et serait montée à 19 ; le filet sous son nom est donc passé
en `::after` (`.name-block`), ce qui rend exactement le nœud que le sceau consomme. Mesuré
(racine incluse, internes `<svg>` exclus, blason compris) : Région 16 → 17, Département 17 → 18,
Commune 16 → 17, **Rue 17 → 18**.

**Un défaut ancien corrigé au passage, sur la règle 9.** Sur la base de développement,
`ref-integrity.spec.ts` expirait : `orphan_user_cards()` comparait `o.id::text` côté référentiel,
ce qui interdisait la clé primaire de `ref_odonymes` — **25,5 s** sur 1 017 779 odonymes. La
migration `0024_orphan_scan` remplace la fonction par un comparateur numérique gardé
(`^[0-9]{1,18}$` puis `o.id = uc.ref_code::bigint`, dans un `case` pour que la conversion ne soit
jamais évaluée sur une référence non numérique). Mesuré : **5,0 ms**, en `Index Only Scan`.

**Mesuré dans Docker.** `typecheck` et `lint` verts ; lots A et B : **31 spécifications**
(15 pures, sans base, et 16 d'intégration) ; suite complète **637 pass / 0 fail** sur la base de
développement comme sur une base neuve. Banc E2E complet, base neuve : **145 cas, 0 échec, 0
instable, 0 ignoré** (137 auparavant, plus 5 cas d'Atelier, 2 mobiles et 1 de design system). Le
budget de 18 nœuds par planche reste asserté **sans avoir été touché** : le nouveau cas vérifie en
plus que la planche fondue porte un `[role="img"]` nommé, que son hexagone est un `::before` (avec
`clip-path`), qu'une planche ordinaire n'en porte aucun, et il mesure lui-même le budget de la
planche fondue — Rue à **18 nœuds**, la limite exacte.
Captures : `packages/e2e/test-results/atelier-1280.png` et `atelier-390.png`, relues — le rivet se
lit, rien ne déborde à 390 px, et une grappe incomplète n'offre pas d'action.

**Écarts consignés.** La marque ne suit pas encore `source` dans Le Comptoir, La Planche, Le
Palmarès ni La Vitrine : ces contrats ne le rendent pas, et l'ajouter aurait élargi la phase à
quatre schémas de réponse — le Cartel, atteignable depuis chacune de ces listes, porte la mention
écrite. Les références E2E `E2E-C-RARE-2` à `-5` n'ont pas de ligne `ref_communes` : la salle les
rend sans nom, ce qui prouve au passage qu'elle tient sur des cartes hors référentiel (BUG-002).
Enfin la commande du banc est `npx --no-install playwright test` et non `playwright test` : le
service n'a pas `node_modules/.bin` dans son `PATH`, aucun fichier n'a été modifié pour autant.

### 2026-12-01 — « Mon compte » atteignable depuis le téléphone

Branche `fix/mobile-compte`, partie de `main` (`cc43b60`). Le défaut n'était pas un écran cassé
mais une **porte absente** : sur un téléphone, `/compte` n'était atteignable par aucune
affordance. Le seul lien de l'application vivait dans le pied du rail (`sidebar.tsx`), et ce pied
est rendu sous `hidden … md:flex` — masqué exactement là où il aurait servi. La feuille « Plus »
(`more-sheet.tsx`), seule porte mobile vers les salles secondaires, n'itérait que
`SECONDARY_NAV`, où `/compte` n'a jamais figuré. Un `grep` le confirmait : **un seul**
`to="/compte"` dans `apps/web/src`, dans un conteneur masqué sous `md`. Le compte existait, la
route existait, il manquait le chemin.

**Le compte n'est pas une salle, et c'est ce qui décide de l'emplacement.** `SECONDARY_NAV` et
`SalonPath` décrivent des salles : un titre de salon, une entrée de liste, une notion de salle
courante. Le compte n'en est pas une — pas de titre, pas de nav-item, aucune raison d'entrer dans
l'énumération des salles. Le titulaire a donc tranché pour un **lien en pied de feuille**, séparé
de la liste par un filet, là où le rail de bureau place déjà le sien ; pas une entrée de liste de
plus, qui aurait mélangé deux vocabulaires et laissé croire que le compte est une salle
secondaire.

**Le correctif.** `nav-items.ts` gagne `ACCOUNT_NAV = { to: '/compte', label: 'Mon compte' }` —
seul endroit du libellé, désormais consommé par les deux pieds — et `isAccountPath`, appelée en
tête de `isSecondaryRoom` pour que `/compte` sache qu'il a été atteint depuis la feuille : c'est
ce qui allume le contrôle « Plus ». `more-sheet.tsx` rend le lien **hors de l'`<ul>`**, en pied,
avec `aria-current="page"`, fermeture au clic et `min-h-[44px]` ; l'`<ul>` reçoit
`min-h-0 flex-1 overflow-y-auto` pour que le pied ne pousse jamais la liste hors du
`max-h-[76vh]` de la feuille. `sidebar.tsx` consomme `ACCOUNT_NAV` au lieu de ses littéraux :
rendu identique.

**Un premier jet à 9 px, corrigé comme illisible.** La première version avait copié le pied du
rail — mono, `text-[9px]`, majuscules espacées — dans la feuille. À 9 px sur un téléphone, ce
n'est plus une affordance, c'est un filet de poussière : le lien passe donc à **13,5 px** et à
l'encre des entrées de la même feuille (`text-vellum/70`, `text-brass` quand il est la page
courante). Le compromis est assumé : la symétrie avec le rail perd contre la lisibilité dans une
feuille qui s'ouvre au pouce.

`DESIGN_SYSTEM.md` §9.2 gagne **une phrase** sur ce pied, et son pendant à §9.1 : le compte
n'entre pas dans `SECONDARY_NAV`, donc il ne doit pas se lire comme une salle.

**La preuve est un cas E2E, pas une capture.** `packages/e2e/tests/mobile.spec.ts` —
« mobile — “Mon compte” est atteint depuis le pied de la feuille » : il ouvre la feuille par
`openMoreSheet`, asserte le lien visible et sa cible tactile à 44 px au moins, clique, vérifie
l'URL `/compte`, le `h1` « Mon compte », la feuille refermée et le contrôle « Plus » actif. Il
tourne sur les deux projets mobiles du banc, `Pixel 7` et `iPhone 13`.

**Mesuré dans Docker sur `main`**, pas hérité de la mesure faite sur `v2` : la base porte la
régénération à vingt minutes, le compte est donc rejoué sur cet arbre. `ci:check` vert aux cinq
étapes — lint, typecheck, base de test, **604 spécifications** sur 34 fichiers, 0 échec — et p95
du résumé d'Atlas à **20,0 ms** pour un seuil de 200 ms. Banc E2E complet sur base neuve
(`down -v`, `up -d --build`, `run --rm playwright`, `down -v`) : **137 cas**, dont **136 passés
du premier coup** et `seo.spec.ts` (« I-005 », deux salles publiques portent des titres
différents) **instable une fois, repassé au retry** — l'instabilité déjà consignée les 26 et
27 novembre, et non une régression : aucune métadonnée de salle n'a été touchée ici. Le cas neuf
est vert sur les deux projets mobiles, `Pixel 7` et `iPhone 13`, vérifié par un second passage
ciblé (`playwright test mobile.spec.ts --grep "Mon compte"` : 2 passed).

### 2026-12-01 — Une charge toutes les vingt minutes

Branche `chore/regen-20min`, partie de `main` (`fb8636a`). `v2` est en retard sur `main`, donc
`main` est la bonne base pour ce correctif de règle. Rien n'est commité : le porteur se charge du
découpage.

**Décision produit, pas ajustement de test.** Le porteur a ramené le délai de régénération d'une
charge de ticket de trente à vingt minutes. La règle change, donc les fichiers qui la portent
changent — y compris `packages/spec`. C'est un changement de règle assumé : aucune assertion n'a
été neutralisée, aucun cas n'a été passé en `skip`, et pas une ligne n'a été réécrite « pour faire
passer » quoi que ce soit.

**La valeur reste dans `game_config`.** `0009_scratch_charges.ts` sème `1800000` et **reste
intacte** : une migration livrée ne se réécrit jamais. `0023_scratch_regen.ts` ajoute un `UPDATE`
de `SCRATCH_REGEN_MS` à `'1200000'::jsonb` (et `down` remet `'1800000'`), enregistré dans
`packages/db/src/migrator.ts`. Un `UPDATE` sur une clé absente ne fait rien : la migration ne peut
pas réintroduire une config manquante, et `services/config.ts` continue de lever
`503 GAME_CONFIG_MISSING` s'il la lit absente. Aucun code métier ne portait la constante (vérifié :
`services/charges.ts` et `services/config.ts` ne contiennent aucune durée en dur).

**Ce qui a suivi la règle.** `packages/spec/src/charges.spec.ts` (`REGEN` et deux littéraux des
`expect` de `GET /charges`), `packages/spec/src/push.spec.ts` (le `REGEN` des fixtures),
`packages/e2e/tests/charges.spec.ts` (les deux mocks de route **et** l'assertion de compte à
rebours `/29:5\d|30:00/` → `/19:5\d|20:00/`, qui dérivait du délai sans citer la constante),
`apps/web/src/content/home.ts` (« toutes les trente minutes » → « toutes les vingt minutes », deux
textes). Documentation : `.docs/01-architecture.md` §2.6, `.docs/02-database.md` §4.1 et le tableau
de statut §2, `ROADMAP.md`. `.docs/08-journal.md`, `.docs/sessions/**` et
`scripts/agents/prompts/**` restent tels quels : ils décrivent le passé.

**Mesuré, dans Docker.** `db:migrate` applique `0023_scratch_regen`, et la base rend
`SCRATCH_REGEN_MS | 1200000`. Une seconde exécution de `db:migrate` n'applique rien (Kysely la sait
déjà passée) et le rejeu direct de l'`UPDATE` donne `UPDATE 1` pour la même valeur : l'idempotence
est vérifiée, pas supposée. `ci:check` vert aux cinq étapes — lint, typecheck, base de test
(**23 migrations, dans l'ordre**), **604 spécifications** sur 34 fichiers, 0 échec, et mesure de
charge du résumé d'Atlas à **22,3 ms**, **12,5 ms** et **17,4 ms** sur trois passages pour un seuil
de 200 ms.
Banc E2E complet, base remise à zéro (`down -v` puis `up -d --build`) : **135 cas, 0 échec**.

**Un faux positif à consigner.** Un premier passage du banc, joué sur une base E2E **réutilisée**
sans `down -v`, a fait tomber `market-sell.spec.ts` deux fois : le tiroir trouvait **deux**
`E2E-C-RARE-0` au lieu d'une, reste d'un passage précédent. Sur la base neuve, les 135 cas passent.

### 2026-11-27 — Le Cadastre se trie sur mobile

Hotfix web, branche `main`. Le Cadastre masquait son `<thead>` sous `md` et toutes les
cellules au-delà de la première : sur un téléphone, aucun en-tête à cliquer, donc **aucun
tri**, alors que la colonne « Exemplaires » existait au bureau et que la ligne de
métadonnées mobile affichait déjà « N exemplaires ». Le tri manquait, pas la donnée.

**Un contrôle, pas un filtre.** Le correctif ajoute un `<select>` « Trier par » rendu
seulement sous `md` (`md:hidden`), posé **au-dessus** du `<table>` — jamais dedans — et
piloté par le `SortingState` unique de `CollectionTable`, dans les deux sens : `sorting`
nourrit la valeur, la valeur nourrit `setSorting`. Le bureau garde ses en-têtes cliquables
comme seul point d'entrée ; le select y est masqué, donc aucun doublon. Un `<label htmlFor>`
visible accompagne le champ, cible de 44 px (`min-h-11`), jetons de la barre d'instruments
(`bg-cabinet-sunk`, `border-veil`, `text-vellum`) : aucune couleur littérale, aucun effet.

**Le contrat d'URL n'a pas bougé.** `collection-search.ts` et
`packages/spec/src/collection-search.spec.ts` sont intacts : le tri reste un état local,
comme le tri d'en-tête qu'il double. Les deux conversions pures vivent dans
`apps/web/src/lib/collection-sort.ts` (`sortingToValue`, `valueToSorting`) et lisent la
liste du menu dans `apps/web/src/content/collection.ts` (`COLLECTION_SORT`), source unique
des valeurs : une valeur inconnue retombe sur l'ordre d'origine, jamais sur un identifiant
de colonne inventé. Neuf cas neufs dans `packages/spec/src/collection-sort.spec.ts`.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes : lint, typecheck, base de test,
**604 spécifications** (34 fichiers, 0 échec), mesure de charge p95 **14,6 ms** pour un
seuil de 200 ms. Le premier passage, banc E2E encore debout, a mesuré p95 **888,5 ms** et
échoué : c'est la contention déjà consignée (« Ce qui reste » §5), et le passage refait
banc arrêté est vert. Banc E2E : `cadastre.spec.ts` **13 cas verts** sur `chromium` — le banc
n'a pas de projet mobile pour ce fichier (`testMatch: /mobile\.spec\.ts/`), le cas neuf
force donc un viewport de 390 px, comme son voisin ; le nom exact est « cadastre — le tri
par exemplaires est atteignable sur mobile ». Il constate le select visible et le `<thead>`
masqué, choisit « Exemplaires (décroissant) », lit les libellés « N exemplaires » des seules
lignes montées et asserte une suite non croissante contenant au moins un groupe > 1, sans
débordement horizontal, puis que le select est masqué à 1 280 px. Banc complet :
**134 cas verts**, plus `seo.spec.ts` (« deux salles publiques portent des titres
différents ») instable une fois et repassé au retry — instabilité déjà consignée le
26 novembre, aucune métadonnée touchée ici.

`DESIGN_SYSTEM.md` §8.2 gagne **une phrase** sur le mobile. Aucune migration, donc
`.docs/02-database.md` est inchangé. Rien n'est commité, sur demande explicite du titulaire.

### 2026-11-26 — Le Palmarès montre les planches de ses tableaux (hotfix sur `main`)

La salle listait les quatre lieux d'un tableau classé en texte (« Région — Île-de-France »…),
seule information qu'un contrat ne rendant que `{ cardId, category, nom }` permettait d'écrire.
Elle rend désormais les **cartes elles-mêmes**, comme Le Cadastre et La Planche.

`GET /api/v1/palmares` enrichit chaque carte de `refCode`, `rarity`, `score`, `blasonUrl` et
`blasonCredit` : `user_cards` est lu avec `rarity` et `score`, et `resolveCardAssets` complète
les blasons **en un appel pour toute la page**. Noms et blasons restent deux lectures agrégées,
jamais une requête par entrée. Aucune migration, aucune formule : le score d'une carte est
celui de `user_cards`, le score du tableau reste `tableaux.score` figé, et le rang reste
l'unique `ORDER BY` serveur.

À l'écran, `PalmaresPlate` rend **la même planche que Le Cadastre** : `variant="compact"`,
`w-[120px]` sur mobile et `md:w-[140px]`, la largeur exacte de `routes/collection.tsx`. Les planches
ne sont donc pas `decorative` — elles portent leur en-tête, leur nom, leur score et leur sceau,
parce que 120 px passent le seuil de 110 px sous lequel `.plate-optional` masque le texte
(`styles.css`). Quatre planches ne tiennent pas sur une ligne de téléphone : elles s'enroulent
deux par deux (`flex flex-wrap gap-3`), et chaque ligne de classement garde sa hauteur de son
contenu. **La règle de visibilité ne bouge pas** : `/cards/:id` répond `CARD_NOT_VISIBLE` sur la
carte d'un tiers, donc seules nos cartes sont liées (`CardLink`), celles d'un autre joueur sont
rendues nues, sans lien. La liste imbriquée de cartes (`<ul><li>`) disparaît : un rang = un `<li>`
de l'`<ol>`, comme avant.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes (lint, typecheck, base de test,
**595 spécifications**, mesure de charge p95 21 ms) ; banc E2E complet : **133 cas verts**, plus
`seo.spec.ts` — « deux salles publiques portent des titres différents » — **instable une fois**
(repassé au retry, puis vert isolément : aucune métadonnée de salle n'a été touchée par ce
changement). Deux captures (1280 px et 390 px) montrent les planches à 140 px et 120 px, sans
débordement horizontal, sans ligne qui déborde de sa boîte et sans planche qui sort de sa ligne
(`scrollHeight` et `getBoundingClientRect` mesurés). Aucune spec, aucun cas E2E n'a été modifié :
le type local de `palmares.spec.ts` ne décrit que les trois champs d'origine et l'E2E ne lit
jamais le contenu des planches, donc l'enrichissement de `cards[]` ne cassait aucune assertion
gelée.

**Données de démonstration.** `scripts/palmares-demo.ts` (nouveau, dev uniquement, aucune
migration) pose quatre joueurs jetables (`demo-palmares-*@hexamap.local`, tableaux préfixés
`Démo — `) et, sur demande, un tableau composé des cartes d'un compte réel :

```sh
docker compose --profile tools run --rm dev bun run scripts/palmares-demo.ts --attach <courriel-ou-pseudo>
docker compose --profile tools run --rm dev bun run scripts/palmares-demo.ts --clear
```

Le script part des communes réelles les plus peuplées qui portent un blason, **lit** la rareté et
le score de la commune et de la rue dans le référentiel, prend le score du tableau dans
`evaluateTableau`, et ne supprime jamais que les lignes qu'il a signées (`--clear` ramène la base
de dev de 8 à 3 tableaux, vérifié). Deux constats de la base de développement, consignés : les
fixtures E2E y ont fuité (BUG-001) et écrasaient le classement par leurs 900 000 hab. — le script
les exclut ; et `commune_odonymes` n'y contient que leurs 60 liens, donc le lien rue ↔ commune est
lu et vaut `false` pour une ville réelle — multiplicateur honnête (×2,5) plutôt qu'un ×5 de
complaisance. Les blasons ne s'affichent pas en dev : le volume `blasons` n'est pas rempli par un
import `--lite`, et `CardBlason` retombe silencieusement sur la vignette de village.

Hotfix laissé sur `main`, **non commité** sur demande explicite du titulaire.

### 2026-11-26 — Le troc devient proposable depuis les amis

Branche `feat/v2-troc-depuis-amis`. Le diagnostic d'abord : `POST /api/v1/trades`
fonctionnait, mais aucun chemin atteignable ne pouvait le nourrir. Le seul bouton
`ProposeTrade` vivait dans Le Cartel, et `GET /cards/:id` ne révèle une carte d'autrui
que si elle est en vente (`locked`) ou déjà engagée dans une offre `PENDING` — exactement
les deux états que `proposeTrade` refuse en `409 CARD_LOCKED` / `409 CARD_ALREADY_IN_TRADE`.
Rester sur sa propre carte rend `400 TRADE_SELF_OFFER`. Les quatre chemins échouaient donc,
et le banc proposait par l'API.

La surface ajoutée est amicale et fermée : `GET /api/v1/trades/friends/:friendId/cards`
ouvre la collection **troquable** d'un ami `ACCEPTED` — `403 FRIEND_REQUIRED` sinon,
`400 FRIEND_SELF` pour soi-même, `404 USER_NOT_FOUND` pour un joueur disparu. Elle exclut
`locked = true` et toute carte citée par une offre `PENDING`, offerte ou demandée (les deux
index partiels rendent tout autre état impossible), et rend au plus 50 cartes triées par
score. `loadFriendTradeCards` réutilise `pairCondition` de `services/friends.ts`,
`resolveCardNoms`/`resolveCardAssets` et `toCard` — aucune résolution de nom dupliquée.
Aucune migration. `proposeTrade` n'est pas touché : la surface respecte ses règles, elle
ne les relâche pas.

Côté navigateur, `ProposeTradeDialog` est exporté et piloté par `open`/`onOpenChange`
(Le Cartel garde son bouton et son wrapper). `FriendTradePanel` s'ajoute à chaque ami
accepté dans `/friends` : il liste les cartes de l'ami (planche `w-14`, nom, rareté, score),
puis ouvre le dialogue de proposition déjà existant pour la carte choisie. La vitrine
publique ne rend rien de tout cela.

Mesuré dans Docker : `ci:check` vert aux cinq étapes, **594 spécifications** (22 dans
`trade.spec.ts`, dont 5 neuves) ; banc E2E, cas du troc rejoué sur le seul projet
`chromium`, 1 passed — la proposition part cette fois du produit (`/friends`, liste de
l'ami, dialogue, propre carte), et l'acceptation déplace toujours les deux cartes.

### 2026-11-26 — Pages légales sans vente, suppression de compte ouverte

Branche `feat/v2-legal-sans-vente`, partie de `v2` (`59e7dce`). Deux demandes du titulaire, une
dans chaque sens : retirer du droit la boutique qui n'existe plus, et rendre effective la
suppression de compte que le droit décrivait déjà.

**Les pages légales ne vendent plus rien.** La boutique est éteinte (`SHOP_ENABLED = false`), la
CGV retirée, l'éditeur non professionnel ; `apps/web/src/content/legal.ts` décrivait pourtant
encore Stripe, des packs d'écus, des factures, un médiateur de la consommation et un achat réservé
aux majeurs. Disparaissent : la clause Stripe du stockage, le bloc « Le paiement », le bloc
« Médiation de la consommation » et sa constante, la conservation décennale des factures
(`L. 123-22`), l'achat de packs dans « Mineurs », la mention de carte bancaire, la conversion des
écus en euros et les pièces comptables. Restent les seules phrases vraies : hébergement OVHcloud,
jeu de divertissement sans gain en argent réel, grand-livre supprimé avec le compte. `LAST_UPDATED`
passe au 26 novembre 2026.

**La suppression de compte n'attend plus un interrupteur.** Le mécanisme existait de bout en bout
(`DELETE /api/v1/account`, `DangerSection`, `capabilities.deletion`) mais restait invisible :
`ACCOUNT_DELETION_ENABLED` valait `false` par défaut, et `.env` ne le posait pas. La condition
documentée — les pages légales publiées — est remplie (`LEGAL_PAGES_ENABLED = true`) : le défaut
passe à `true`, la variable devenant l'échappatoire (`false` referme, `503
ACCOUNT_DELETION_DISABLED`). `packages/spec/src/account.spec.ts` exerce désormais les deux états
**explicitement** (`'false'` au lieu d'une variable absente) et gagne un cas qui verrouille le
défaut ouvert ; aucun cas gelé n'est supprimé. `.docs/05-deploiement.md` §7 suit.

**Mesuré, dans Docker.** `ci:check` vert : **592 spécifications**, 0 échec, mesure de charge
p95 31,7 ms pour un seuil de 200 ms. Banc E2E complet vert : **134 cas**. La revue a corrigé deux
choses que le premier jet laissait : un commentaire qui annonçait `403` là où la route répond
`503`, et deux formulations encore financières (« coordonnée de carte de crédit », « pièces
comptables ») que le grep de la phase n'attrapait pas.

### 2026-11-25 — Le Cadastre s'épure, L'Atelier repart en v3

Branche `feat/v2-cadastre-epure`, partie de `v2` (`f747d98`). Quatre demandes du titulaire,
trois dans Le Cadastre, une qui en sort.

**Le filtre « Département » disparaît.** Il était le seul filtre du Cadastre qui demandait une
donnée serveur : le `<select>` était alimenté par `atlasSummaryQueryOptions()`, donc une requête
`/atlas/summary` était tirée à l'ouverture du panneau pour lister 101 codes. Le retrait emporte
la clé `departement` du contrat d'URL (`CollectionFilters`, `CollectionSearchWire`,
`parseCollectionSearch`, `serializeCollectionSearch`), `isDepartementCode`, `matchesDepartement`
et les trois libellés. Un `?departement=75` qui traîne devient une **clé inconnue** : la
normalisation existante l'écarte et réécrit l'adresse — c'est verrouillé par un cas de spec
(« un code de département entrant n'est plus un filtre ») et par un cas E2E (l'URL revient à
`/collection`, aucune `combobox` « Département », la liste reste entière). **Écart assumé** : le
lien « Voir les cartes au Cadastre » de L'Atlas posait `search={{ departement }}` ; il pose
désormais `search={{ q: code }}`. La recherche par code retrouve le département *et* ses communes
(les codes INSEE sont préfixés par le code du département), donc le parcours survit — il est
prouvé par `cadastre — le parcours depuis L'Atlas` et `atlas — le département mène au Cadastre`,
tous deux réécrits. La catégorie « Département » reste, elle : c'est un filtre à puces, sans
requête.

**Filtrer ne remonte plus la page.** `CollectionTable` montait un `useWindowVirtualizer` et, dès
que le nombre de lignes changeait, appelait `rowVirtualizer.scrollToOffset(0)` — c'est-à-dire un
défilement de la **fenêtre** vers le haut de page. Le remplacement ne bouge la fenêtre que si
l'en-tête de la liste est **sorti par le haut du viewport** (`getBoundingClientRect().top < 0`),
et il le ramène à 12 px du bord, sans animation. Un clic sur un filtre visible ne déplace donc
rien. **Ce comportement n'a pas de cas E2E** : le panneau de filtres vit en haut de page, si bien
que tout clic y ramène la vue et que l'assertion ne distinguerait plus l'ancien du nouveau. La
vérification est faite dans le navigateur (captures desktop 1280 px et mobile 390 px), et le
journal le dit comme le demande la règle 10.

**Les exemplaires ont une colonne.** La puce `×N`, minuscule, n'apparaissait qu'au-delà d'un
exemplaire et jamais sur mobile. Le tableau gagne une septième colonne **« Exemplaires »**, entre
le score et la date, qui dit toujours ce qu'elle compte — « 1 exemplaire », « 3 exemplaires » —
en laiton mono tabulaire, triable. Sur mobile, où les colonnes au-delà de la première sont
masquées, le même libellé rejoint la ligne de métadonnées sous le nom. `gridTemplate` passe à
sept pistes ; la capture montre `1 exemplaire` sur une ligne et `4 exemplaires` sur l'autre, sans
débordement horizontal (1280 et 390 mesurés à `documentElement.scrollWidth === clientWidth`).
Le tiroir de La Planche et le Cartel gardent la marque compacte `×3`, qui est leur vocabulaire.

**L'Atelier est retiré du produit.** Ce n'était pas une salle : un panneau `<CraftPanel>` monté
dans Le Cadastre et une route `POST /cards/craft` dans `routes/cards.ts`. Disparaissent donc le
panneau, `apps/web/src/lib/atelier.ts`, `apps/api/src/services/atelier.ts`, le bloc `ATELIER` et
ses quatre formateurs, la route et son schéma, plus `packages/spec/src/atelier.spec.ts`,
`packages/e2e/tests/atelier.spec.ts` et `packages/e2e/fixtures/atelier-fixture.ts` (vérifié : seul
consommateur). **Le socle reste** : migration `0018_card_source`, `CRAFT` dans `CardSource`,
`t.CRAFT` dans les schémas de réponse, et `packages/shared/src/atelier.ts` — `craftGroupKey` est
le pivot de la fonctionnalité **exemplaires**, qui reste livrée et verte. Aucune migration n'est
touchée : une migration livrée ne se réécrit pas. `.docs/02-database.md` §4.2 et
`.docs/07-roadmap-v2.md` (phase 41) disent désormais que la valeur existe sans écrivain.

**Mesuré, dans Docker.** `ci:check` vert aux cinq étapes : lint, typecheck, base de test (21
migrations), **544 spécifications** et 0 échec (le compte baisse de 4 : `atelier.spec.ts` disparaît
et trois cas département sont remplacés par un cas de non-filtre), puis mesure de charge (p95 du
résumé d'Atlas à 10,0 ms pour un seuil de 200 ms). Banc E2E complet vert : **118 cas**, 0 échec,
sur `chromium`, `pwa`, `Pixel 7` et `iPhone 13` — dont les huit cas du Cadastre, le parcours
d'Atlas réécrit et `trois identiques font une ligne, deux éditions en font deux` qui lit maintenant
« 3 exemplaires ».

Rien n'est commité : la branche porte le diff, le titulaire décide du découpage.

### 2026-11-25 — Atlas, descente région et possession lisible

Demande du titulaire sur `/atlas` : rendre la possession immédiatement lisible et
ouvrir la région. La descente passe à **trois niveaux** (national → région →
département) par une pile `AtlasLevel` : remonter dépile d'exactement un niveau,
et le libellé du retour nomme le parent (`Revenir à la région …`) ou la France
entière. Le clic sur une région de la carte fait ce que fait sa ligne de table, et
la table équivalente suit la sélection — au national régions et départements, en
région ses seuls départements (nouvelle `RegionTable`), au département ses
communes, inchangé.

Le **conteneur ouvert porte un contour de laiton** (`path[data-map-outline="true"]`,
tracé au-dessus de ses enfants, `pointer-events: none`, sans `data-entity-code`
pour que la parité lignes/tracés tienne). Une entité possédée s'éclaire désormais
d'un **fond doré clair** (`fill-brass-pale`) au lieu du vert sombre : département
et commune possédés se lisent à l'aplat, le vert restant la couverture des
non possédées. La région reste un contour, doré quand elle est possédée. Aucune
couleur littérale : uniquement les jetons de `styles.css`.

Les **contours sont épaissis** pour se voir : région 3,5 px (possédée) et 2 px
(manquante), département 3 / 1,5, commune 2,5 / 1,25, cadre de l'entité ouverte
**5**. Tous restent des pixels écran (`vector-effect: non-scaling-stroke`), donc
lisibles même très zoomés ; aucun remplissage n'a bougé.

Le **recadrage est animé**, et c'est lui qui fait le zoom : un seul `<svg>`
persiste du national au département (aucun remontage), et à chaque descente son
`viewBox` est interpolé **480 ms** par `requestAnimationFrame` (easing cubique
`1 − (1 − t)³`) jusqu'à un cadre **carré et centré** sur la boîte du tracé cliqué
(`getBBox()`, marge de 12 %). Ce carré n'est pas cosmétique : avec
`preserveAspectRatio` `meet` dans un viewport carré, l'échelle perçue vaut
`S / max(width, height)`, et un cadre allongé la ferait reculer au milieu du vol —
le « dézoom avant rezoom ». Pour la même raison, le **centre** est interpolé en
linéaire et la **taille en logarithme** : le plan se resserre à vitesse constante,
et la largeur des frames ne remonte jamais (verrouillé par le banc).
La prop React reste `transition.from` pendant tout le vol, donc un re-rendu (le
détail du département qui arrive) ne réécrit pas l'attribut. La carte du niveau
précédent reste dessinée sous la nouvelle (`data-ghost`, sans `data-entity-*`,
retirée à la fin), ce qui supprime l'impression de rafraîchissement. Hors
métropole (DROM), le cadre reste **exactement** celui du groupe — c'est le repère
où ses tracés sont projetés — et le changement de repère s'applique d'un coup,
sans interpolation. Sous `prefers-reduced-motion: reduce`, aucune animation : le
cadre est posé immédiatement. Limite assumée : sur la carte, une région ne se
clique que sur son **contour** (le tracé ne remplit pas) ; la ligne de table reste
le chemin accessible et fiable, et les cas E2E passent par elle.

Cinq cas E2E ajoutés (région ouverte, fond plus clair, cadre doré + communes,
zoom sans remontage — marqueur DOM et sonde de frames —, cadre immédiat sous
mouvement réduit). La possession n'étant pas devinable depuis le code, les
contre-épreuves sont lues dans le DOM (`data-possession="false"`) — `E2E-C-COMMUNE-0`
peut être tirée par le ticket du compte, et un cas qui la supposerait libre
deviendrait faux une fois sur deux.

### 2026-11-22 — Phase 32, Le Socle (vague 1, 348 specs · 72 E2E)

Le découpage par route demandé par le brief était **déjà fait** (`autoCodeSplitting: true` depuis
`eb18205`) : le gain restant était le vendor absorbé par le chunk d'entrée (478,09 Ko bruts /
145,61 Ko gzip avant la phase), et c'est là que porte le lot. Le 404 a reçu un composant français,
et le navigateur a trouvé un vrai défaut que le typecheck n'aurait jamais vu : le composant de
repli rendu **dans l'`Outlet`** de la route qui gère le défaut produisait deux `<main>`, deux rails
et deux barres d'onglets.
`0014_ref_integrity` protège là où le dégât se produit : gardes `TRUNCATE` sur les trois tables de
référentiel, `--merge` + `pruneUnreferencedReferenceRows` dans l'import, `orphan_user_cards()`, et
`isFrenchRegionCode` avant la première écriture. **Écart mesuré, pas négocié** : la FK
`(category, ref_code)` et le `CHECK` sur `ref_regions.code` du brief sont inatteignables sans
réécrire `packages/spec` — les fixtures fabriquent volontairement de l'hors-référentiel, dont le
référentiel `E2E-*` du banc entier. BUG-001 est écrit comme **procédure d'opérateur**, non exécuté.

### 2026-11-22 — Phase 33, la donnée de l'Atlas (vague 2, 371 specs · 75 E2E)

L'audit demandé a renversé le brief : `geom` valait `NULL` sur **18/18 régions, 99/99 départements
et 34 509/34 509 communes**, et aucun écrivain du dépôt ne la remplissait (`gouv.ts` la posait à
`null` en dur ; `blasons.ts` téléchargeait une vraie géométrie pour la projeter en SVG 100 × 100
sans jamais la persister). La chaîne a donc été rendue vraie de bout en bout : l'import enregistre
la géométrie, `0015_atlas_paths` dérive `path_d`. Couverture métropolitaine obtenue : 13 régions,
96 départements et 34 740 communes tracés ; les 129 communes d'outre-mer sont classées
`out_of_viewbox` et non « manquantes ». Seconde passe : **0 tracé réécrit**, l'étape est idempotente.
Les 6 + 6 + 36 lignes « sans géométrie » sont des fixtures de spec fuitées dans la base de
développement (BUG-001), pas des trous de référentiel.

### 2026-11-22 — Phase 38, La Vitrine, la planche (vague 2, 371 specs · 75 E2E)

`loadBestTableau` **jetait** les quatre cartes après le calcul du score, et un tableau troué était
purement ignoré : la salle rend désormais les quatre positions, `null` compris. Les quatre
emplacements coûtent **une seule instruction** (CTE `showcase_slots`, `blasonOf` côté TS),
invariante au nombre de cartes ; la page entière reste à 12 instructions en régime établi, le total
littéral « une requête » n'est donc pas atteint. Deux défauts trouvés en revue, pas en
implémentation : `t.Array(t.Union([objet, t.Null()]))` répondait `422` sur un tableau troué, et la
fixture E2E désignait le compte principal par trois codes stables seulement, donc cassait après un
réensemencement. **Écart** : population d'une commune et occurrences d'une rue affichent `—`, faute
de champ au contrat ; le SQL brut de la requête dévie d'`apps/api/AGENTS.md`, avec le précédent du
même fichier.

### 2026-11-22 — Phase 34, l'API de l'Atlas (vague 3, 408 specs · 82 E2E)

`GET /api/v1/atlas/summary` et `GET /api/v1/atlas/departements/:code`, **une instruction SQL
chacune** (mesuré par un journal Kysely, `toHaveLength(1)`), schémas `response` fermés.
p95 mesuré à **30,0 ms** sur 2 000 cartes et 20 appels, pour un seuil asserté à 200 ms ; la charge
d'un département de 900 communes pèse 337 527 octets. **Écarts consignés** : le plafond de 60 Ko par
département du brief est hors d'atteinte (166 715 octets de `path_d` pour le département 62, 8,5 Mio
de somme nationale) et le critère n'est pas coché ; le SQL brut compose dans un `selectNoFrom`
Kysely, faute de pouvoir exprimer `json_agg` dans le constructeur typé sans rouvrir le N+1 interdit.

### 2026-11-22 — Phase 37, Les Comptes (vague 3, 408 specs · 82 E2E)

Changement de pseudo, courriel et suppression de compte, avec la réauthentification par mot de passe
puis la saisie du pseudo en confirmation. `packages/spec/src/account.spec.ts` : 23 cas ;
`packages/e2e/tests/account.spec.ts` : 7 cas. La spec est d'abord passée rouge
(`Cannot find module '@hexamap/api/lib/mailer'`), puis le cas d'ordre de la suppression a lui aussi
été vu rouge (`400` reçu, `401` attendu). **La reprise a trouvé un vrai défaut** : `deleteAccount`
vérifiait la confirmation du pseudo **avant** le mot de passe, donc deux champs faux rendaient
`400 CONFIRMATION_MISMATCH` au lieu de `401 INVALID_PASSWORD`, et une session volée apprenait le
pseudo sans connaître le mot de passe — `verifyPassword` remonté avant toute lecture de compte.
Écart noté pour plus tard, non corrigé : une cascade `on delete cascade` ferait échouer le webhook
de remboursement Stripe arrivé après une suppression de compte ; la boutique est éteinte, le cas est
inatteignable, mais il devra tolérer un compte disparu le jour de sa réouverture.

### 2026-11-22 — Phase 35, L'Atlas, la salle (vague 4, 418 specs · 92 E2E)

Trois niveaux en descente guidée : national, département, commune (qui ne s'ouvre pas mais mène au
Cadastre). Le SVG est **purement décoratif** (`aria-hidden`, `role="presentation"`, aucun
gestionnaire de pointeur) : toute l'interaction vit dans la table équivalente, ce qui tient à la fois
« aucun état React par mouvement de pointeur » et « le SVG ne porte aucune information exclusive ».
`/assemblage` ne rend plus de teaser : un `beforeLoad` redirige vers `/atlas` en conservant la
recherche. Huit cas E2E neufs. **Écart assumé** : `nav-items.ts` annonce encore « L'Assemblage » —
le fichier appartient à la phase 39, la dette est basculée là-bas.

### 2026-11-22 — Phase 39, Le Guichet (vague 4, 418 specs · 92 E2E)

Table `notifications` (`0016_notifications`), une seule fonction d'émission `emitNotification`
appelée **dans la transaction existante** de cinq sites (demande d'ami, acceptation, médaille, vente,
achat) ; aucune contrainte `CHECK` sur `kind`, la liste fermée vivant dans `packages/shared`. Deux
lectures distinctes — liste paginée et compteur — pour que la cloche, montée sur toutes les pages, ne
télécharge pas trente charges utiles toutes les 60 s. La purge est un balayage **borné au lecteur**
dans `GET /notifications` ; le compteur ignore l'expiré au lieu de purger, donc pastille et salle ne
peuvent pas diverger. Le curseur porte la microseconde et est validé structurellement : six curseurs
invalides répondent `422` au lieu de `500`. Deux cas E2E ajoutés (84 au total sur la branche, la
vague en portait déjà 82).

### 2026-11-22 — Phase 36, Le Cadastre filtrable (vague 5, 469 specs · 101 E2E)

Phase entièrement web : `collection-search.ts` (module pur, 34 cas de spec) et un format d'URL
normalisé `?categorie=…&rarete=…&departement=…&q=…`, listes triées dans l'ordre du domaine, pour que
deux URL équivalentes soient **identiques à la chaîne**. Trois bugs réels trouvés par le travail : le
sérialiseur par défaut du routeur décode en JSON (`?departement=99` arrivait en `number`), un
`stringifySearch` qui oublie son `?` produit `/collectioncategorie=REGION` et fait disparaître la
salle, et le panneau avait supprimé la puce « Toutes » dont `global-setup.ts` a besoin — rétablie,
parce que c'était l'affordance manquante et non une concession au test. Virtualisation inchangée :
une ligne vaut 213 px sous deux jeux de filtres différents. **Friction consignée** : `departement`
n'accepte pas les codes `E2E-D1` du banc, donc un lien depuis un département de test arrive sur un
Cadastre nu.

### 2026-11-22 — Phase 40, Le Troc (vague 5, 469 specs · 101 E2E)

`0017_trade_offers`, `packages/shared/src/trade.ts` (durée 7 jours), service et routes (proposition,
acceptation atomique, refus, annulation, deux boîtes), garde `CARD_IN_TRADE` sur la mise en vente,
17 cas de spec et un banc E2E. L'expiration est un balayage **paresseux borné à l'utilisateur** : le
runtime n'a aucun ordonnanceur, et un balayage global ferait payer à un lecteur les offres des
autres. `locked` n'est jamais posé par le troc ; deux gardes symétriques suffisent.
**Écarts assumés** : le premier troc ne s'invente pas dans l'interface seule — il n'existe aucun
annuaire de joueurs, donc pas de découverte d'une carte à demander ; l'annulation notifie par
`TRADE_DECLINED` avec `withdrawn: true` faute de `kind` déclaré. **Défaut préexistant trouvé, non
corrigé** : `0014_ref_integrity` crée trois triggers sans `drop trigger if exists`, donc le test de
rejouabilité de `.docs/02-database.md` §8 échoue en `42710` — la rejouabilité de `0017` a été
prouvée séparément.

### 2026-11-22 — Phase 41, L'Atelier (vague 6, 487 specs · 102 E2E)

`0018_card_source` (`source` à quatre valeurs, `CRAFT` inclus), règle pure dans
`packages/shared/src/atelier.ts` (seuil 3, palier suivant, `craftGroupKey`), fusion sous transaction
avec `SELECT … FOR UPDATE` ordonné par `id`. **Aucun aléatoire** : la fusion n'ouvre rien, elle
transforme trois exemplaires identiques en une carte du palier suivant, donc aucun angle « coffre à
butin » et aucun test statistique. Un groupe de six reste **une** fusion ; toute la grappe est
consommée. Les cartes engagées dans un tableau, une annonce ouverte ou une offre `PENDING` sont
refusées (`409 CARD_ENGAGED`), parce que les colonnes de `tableaux` sont en `on delete set null` et
qu'une offre tomberait par cascade. **Écart assumé** : le score produit est l'`EDITION_SCORE` du
palier visé, donc une commune ÉPIQUE très peuplée peut valoir plus que la LÉGENDAIRE produite.

### 2026-11-22 — Phase 42, Le Palmarès (vague 7, 506 specs · 103 E2E)

`0019_tableau_score` fige le score dans une colonne — une colonne, pas une table d'instantanés —
avec rétro-remplissage SQL borné (`score is null`), puis `not null` et défaut `0` ; la formule est
recopiée **une seule fois**, dans la migration, parce que `packages/db` ne dépend pas de
`@hexamap/shared`. Semaine **ISO 8601** en UTC (`2027-W53` répond `400` au lieu de déborder), et
départage total `score desc, created_at asc, id asc` : plus d'ex æquo partagé, classement identique
entre deux lectures. `0014_ref_integrity` reçoit la garde `drop trigger if exists` qui la rend
rejouable. **Écarts** : `GET /tableaux` recalcule encore son total (voir « Ce qui reste » §3) ; la
salle ne montre que la semaine courante et 20 lignes quand `total` en annonce davantage ; la revue
laisse neuf points `suggestion`, aucun `deal-breaker`.

### 2026-11-22 — Phase 43, La Sonnette (vague 8, 548 specs · 105 E2E)

`0020_push` et six modules côté API, la paire VAPID générée par un script qui **n'écrit aucun
fichier** et lue **à l'appel** — c'est ce qui permet à la fonctionnalité de s'éteindre proprement
sans casser le démarrage. `push_preferences` est séparée de `push_subscriptions` parce que le
désabonnement supprime la ligne d'abonnement. Le quota (`last_sent_on`, en `text`) et l'anti-doublon
(`last_notified_charge_at`) sont deux colonnes distinctes ; un envoi **tenté** consomme le jour,
après qu'un abonnement durablement cassé se soit fait réessayer toutes les 60 s indéfiniment. Un
battement émet **deux `SELECT`**, jamais une requête par utilisateur : 0,15 ms et 21 lignes lues
dans le régime réel (20 000 abonnements). Le service worker passe à `injectManifest`, ce qui a obligé
à **réécrire** le cas 4 de `pwa.spec.ts` (aucune assertion relâchée). **Ce que la session ne prouve
pas** : la livraison réelle d'une poussée, faute de service de push dans le banc.

### 2026-11-22 — Session : orchestration, reprises et conflits

Les douze phases sont passées par un lanceur unique, une branche par phase, accumulées en huit
vagues, avec `ci:check` et le banc E2E complet mesurés sur chaque branche d'accumulation avant de
passer à la suivante. Les phases ont été distribuées en respectant deux fichiers partagés — une
seule migration et un seul propriétaire de `components/layout/` par vague.

**Trois phases perdues, trois récupérées.** La 35 a été perdue **deux fois** et la 42 **une fois** :
des sessions se sont arrêtées en attendant un sous-agent, l'une sans committer, l'autre en laissant
un worktree en vrac. Le travail n'était jamais détruit — un worktree modifié survit à la mort de sa
session —, mais **rien n'était prouvé** : une sortie de session morte (« all green ») est une
déclaration, pas une preuve. Chaque reprise a donc commencé par relire le diff puis rejouer les
mesures, jamais par croire le journal. C'est ce qui a produit le huitième correctif du lanceur :
interdiction de finir un tour en attendant un sous-agent.

**Deux conflits.**
1. **La base de test corrompue du 19 novembre.** Une phase a retiré sa ligne de `kysely_migration`
   puis appelé `runMigrations` pour prouver la rejouabilité d'une migration. Dès qu'une migration
   **postérieure** existe, la liste exécutée n'est plus le préfixe de l'ordre du code : Kysely lève
   `corrupted migrations` avant toute réapplication, et la base reste cassée pour les autres
   fichiers de spec. Corrigé en appelant directement `up()` du module de migration, sans perdre une
   assertion — et en sérialisant `runMigrations` par `pg_advisory_lock` (correctif 3 du lanceur).
2. **`DESIGN_SYSTEM.md`.** Deux phases de la même vague y écrivaient leur section en même temps ;
   l'une a dû prendre la sous-section suivante libre (§8.9 plutôt que §8.6) plutôt que renuméroter,
   ce qui a donné un diff plus petit et un conflit sans arbitrage. C'est ce qui a fait ajouter un
   seul propriétaire de `components/layout/` par vague.

**La porte est restée verte sur du vide, et c'est le vrai enseignement.** Un `ci:check` vert sur une
branche ne dit rien de la phase : il prouve la branche. Il est vert sur la base quand la phase n'est
pas encore là, vert quand un correctif n'a pas été appliqué, vert quand un worktree est resté sur le
commit d'intégration précédent. Toutes les preuves consignées plus haut ont donc été **re-mesurées
sur la branche d'accumulation** de chaque vague, et non reprises d'un journal de session — y compris
celles des phases dont la session morte avait déjà annoncé des chiffres. Plusieurs reprises ont
trouvé un défaut réel que la porte verte n'avait pas signalé : l'ordre de la réauthentification de
la phase 37, la garde d'idempotence de `0014` pour la phase 42, le rejeu de la spec du Palmarès pour
la phase 43. C'est la preuve que la porte verte ne suffisait pas.

**Portée de cette consolidation.** Aucun fichier de `apps/`, de `packages/spec` ni de migration n'a
été touché ; aucune branche n'a été fusionnée ni poussée. Cette entrée est écrite sur `v2`, qui ne
contient encore aucun code de la v2 : elle décrit ce que porte `feat/v2-wave-8`.

### 2026-11-22 — Fusion des huit vagues dans `v2`, et trois défauts attrapés au passage

**Ce qui a été fusionné.** Les huit vagues sont arrivées dans `v2` par `feat/v2-wave-8`
(`ca0d0d0`), qui porte les douze phases. Les pull requests de vague #71, #72, #76, #77 et #78 ont
été fusionnées ; #73, #74 et #75, dont le contenu était déjà passé par la vague 8, ont été
**fermées avec explication** plutôt que laissées en conflit — une PR ouverte qui ne peut plus
fusionner laisse croire qu'elle attend encore une action.

**Pourquoi les PR ne suffisaient pas.** Fusionner une PR met à jour sa **base**, jamais sa tête :
après #71–#78, les branches de vague avaient divergé les unes des autres, et `v2` n'aurait
contenu que la vague 1. Les vagues sont cumulatives par construction ; la seule intégration juste
est la dernière branche, fusionnée une fois.

**Décisions du titulaire sur l'identité légale.** Le SIREN est retiré des trois documents — avec
lui la qualité de micro-entrepreneur et la mention « TVA non applicable, article 293 B du CGI »,
qui tombent ensemble : un éditeur non professionnel ne les porte pas. Le domicile, le téléphone et
l'adresse électronique restent `nd` et seront publiés tels quels, par décision explicite. Le
bandeau provisoire est **retiré** : il promettait une complétion qui n'aura pas lieu. La fermeture
de compte est ouverte par `.env.example` (`ACCOUNT_DELETION_ENABLED=true`), le défaut du code
restant `false` parce qu'une spécification exerce les deux états en supprimant la variable.

**Trois défauts attrapés, tous par un contrôle différent de celui qu'on attendait.**
1. `web-push`, dépendance ajoutée par la phase 43, manquait dans `node_modules` : la fusion
   manuelle avait omis l'étape que le lanceur fait désormais tout seul. Typecheck rouge.
2. Une résolution de conflit a **dupliqué** `export const PUBLISHER = {` — la ligne était en
   contexte, hors des marqueurs. Fichier syntaxiquement invalide.
3. Et le plus instructif : **les 106 cas E2E passaient sur ce fichier cassé**, alors que le lint
   a vu l'erreur en 180 ms. Une suite de navigateur teste un produit qui démarre ; elle ne dit
   rien de la validité de tous les fichiers. C'est exactement pourquoi la porte a quatre étapes
   et s'arrête à la première.

**Ce qui n'est pas prouvé.** Aucune poussée de notification réelle (pas de service de push dans
le banc). `GET /tableaux` recalcule encore son total alors que `tableaux.score` existe. Sur une
route appariée qui lève `notFound()`, la page française s'affiche **sans `<main>`**, alors qu'une
URL inconnue en rend un : défaut de structure préexistant, consigné dans le cas E2E et **non
figé** par une assertion. Enfin `market — un double-appui n'achète qu'une fois` a vacillé deux
fois sur les huit passages de la vague 8, sans explication.

# Le cadre juridique écrit, et les surfaces commerciales éteintes

## Statut

- **Phase** : hors phase numérotée — cadre juridique, rédaction des trois documents légaux,
  retrait de la boutique et des pages légales tant que l'éditeur n'est pas immatriculé
- **État** : code terminé, `lint` (**253 fichiers**), `typecheck` (**6 workspaces**), `build`
  et `bun test packages/spec` (**343 pass, 0 fail, 1989 `expect()`, 18 fichiers**) verts dans
  Docker ; **banc E2E non rejoué**
- **Priorité** : P1 — la boutique ne peut pas encaisser avant l'immatriculation
- **Mis à jour** : 2026-11-22
- **Branche** : `chore/retrait-boutique-et-pages-legales`
- **Livraison** : deux commits, branche poussée, PR ouverte vers `main`

## Objectif

Le titulaire du produit n'a ni société ni SIREN. Or deux constats rendent la situation
incohérente dès qu'un euro entre : l'article 1-1 de la LCEN impose à un éditeur **professionnel**
— et une contrepartie économique, même modeste, suffit à le devenir — de publier nom, prénoms,
domicile, téléphone et numéro d'immatriculation ; et Stripe n'ouvre pas de compte encaissement à
une personne physique sans SIRET. La session écrit donc le cadre juridique, rédige les trois
documents, puis **éteint** les surfaces qui supposent une activité commerciale, sans rien
supprimer.

## Ce qui a changé

| Fichier | Changement |
| :--- | :--- |
| `.docs/06-cadre-juridique.md` | **Nouveau.** Note de cadrage : LCEN art. 1-1 / 1-2 issus de l'article 48 de la loi SREN, RGPD, CGV et rétractation, TVA, DSA, jeu d'argent, accessibilité, attributions Open Data. En-tête « État de vérification » séparant **quatre points vérifiés à la source** de **cinq points non vérifiés**. |
| `apps/web/src/content/legal.ts` | Les trois documents sont **rédigés** : confidentialité (11 sections, cookies inclus), CGV (12 sections), mentions légales (9 sections, OVH SAS / 2 rue Kellermann / 59100 Roubaix / 1007, art. 1-1, I, 4° et 5°). `PUBLISHER` regroupe les **six** repères d'identité en un seul point d'édition ; `CONSUMER_MEDIATOR` est le septième. `LEGAL_PAGES_ENABLED = false` et `SHOP_ENABLED = false`. |
| `apps/web/src/components/legal/legal-document.tsx` | `LegalSegment` porte `paragraphs: string[]` (plusieurs `<p>` par section) et `LegalDocument` gagne `banner?`, pour que le bandeau « Texte provisoire » ne s'affiche que là où il est vrai. |
| `routes/{cgv,mentions-legales,confidentialite}.tsx` | `throw notFound()` quand `LEGAL_PAGES_ENABLED` est faux — un **404**, pas une redirection : rediriger vers l'accueil laisserait croire que la page vit ailleurs. |
| `routes/{boutique.index,boutique.succes}.tsx` | `throw notFound()` quand `SHOP_ENABLED` est faux. La mention de consentement de la boutique, qui renvoyait aux CGV, est retirée avec ses liens. |
| `components/layout/nav-items.ts` | `SECONDARY_NAV_BASE` privée, `SECONDARY_NAV` filtrée à la source : `PRIMARY_NAV` est intact, donc les quatre onglets, leur ordre et le cinquième contrôle « Plus » ne bougent pas. |
| `components/layout/app-shell.tsx`, `routes/home.tsx` | Le bloc de liens légaux du pied de page et le lien « Découvrir la Boutique » deviennent conditionnels ; la section boutique de la vitrine et le CTA secondaire du héros disparaissent. |
| `content/boutique.ts`, `content/home.ts` | Libellés, packs et messages d'erreur **conservés** : repasser les deux bascules à `true` restitue tout. |

## Ce qui reste intact

`components/shop/**`, `lib/shop.ts`, `packages/shared/src/{packs,payments}.ts`,
`apps/api/**`, `packages/spec`, `packages/db` : aucun changement. La route serveur de la
boutique continue de répondre `503 SHOP_DISABLED` sans clés Stripe : c'est la protection qui
subsiste tant que le statut n'existe pas. `routeTree.gen.ts` n'a jamais été édité à la main ;
les trois routes légales et les deux routes de boutique restent déclarées, l'inhabilitation se
fait au rendu.

## Ce qui reste à faire, par ordre de dépendance

1. **Immatriculation** — micro-entrepreneur, guichet unique INPI. Sans SIREN, rien d'autre.
2. **Les sept repères** de `content/legal.ts` : nom, prénoms, domicile, téléphone, courriel,
   SIREN, médiateur de la consommation.
3. **Deux bascules à `true`** et le `banner: LEGAL_BANNER` retiré des CGV et des mentions.
4. **Trois promesses du texte que le code ne tient pas** : la purge à 6 mois avec courriel
   d'avertissement à 30 jours (ni script, ni SMTP — le point A9 n'est pas tranché), les journaux
   à 90 jours (Docker tourne en rotation par taille), et **l'achat réservé aux majeurs** (aucun
   champ d'âge, aucune case de déclaration).
5. **Enregistrer l'URL des CGV dans le Dashboard Stripe** puis activer
   `SHOP_REQUIRE_TOS_CONSENT`, avant la première vente.

## Vérification (Docker uniquement)

```
bun run lint                                 253 fichiers, aucune correction
bun run typecheck                            6 workspaces, propre
bun run build                                index-CvGIS3vT.js 478.09 kB / 145.61 kB gzip,
                                             63 entrées de précache
bun test packages/spec                       343 pass, 0 fail, 18 fichiers
```

Greps de contrôle : aucun `to="/boutique"` hors fichiers de route ; aucun `to="/cgv"`,
`to="/mentions-legales"` ni `to="/confidentialite"` ; `git diff --stat packages/spec
packages/db apps/api` vide.

## Journal

### 2026-11-22 — La loi dit non, alors on éteint la caisse

**La décision, qui n'est pas technique.** Le titulaire veut vendre des packs d'écus tout en
restant un particulier. Ce n'est pas possible : la qualification d'éditeur non professionnel
(art. 1-1, II LCEN) se perd dès la moindre contrepartie économique, et Stripe exige un numéro
d'identification d'entreprise. Plutôt que de publier des mentions légales fausses ou de laisser
une boutique qui échoue en `503`, les deux surfaces sont **éteintes derrière une bascule** —
réversibles en une ligne, sans perte de code.

**Ce qui a été vérifié à la source, et ce qui ne l'a pas été.** Les seuils de TVA 2026
(85 000 € / 37 500 €, majorés 93 500 € / 41 250 €) et la loi n° 2025-1044 du 3 novembre 2025 qui
abroge le seuil unique à 25 000 € sont confirmés sur Legifrance et service-public ; les articles
1-1 et 1-2 de la LCEN aussi. En revanche l'ordonnance n° 2026-2, le décret n° 2026-3, la portée
générale du bouton de rétractation et l'abrogation différée de l'article 293 B restent marqués
**non vérifiés** dans la note : ils sont repris d'une recherche secondaire, pas d'une lecture
du texte.

**Ce que le texte promet et que le code ne fait pas encore.** Trois écarts sont consignés tels
quels plutôt que lissés : la purge à 6 mois n'a ni script ni file d'envoi, les journaux ne sont
pas bornés dans le temps, et l'achat réservé aux majeurs n'est vérifié nulle part. Publier la
politique de confidentialité en l'état décrirait un service qui n'est pas celui qui tourne.

**Le choix du 404 plutôt que de la redirection.** `/cgv` renvoie « introuvable », pas
l'accueil : une redirection silencieuse vers Le Seuil serait un comportement incompréhensible
pour un joueur qui a gardé le lien.

**Ce qui n'est pas prouvé.** Le banc E2E n'a pas été rejoué : aucune assertion existante ne
couvre `/cgv`, `/mentions-legales`, `/confidentialite` ni `/boutique`, et les pages ne sont donc
prouvées que par la compilation. Aucune vérification visuelle dans un navigateur n'a été faite —
ni le 404, ni le pied de page à 390 px après retrait des liens.

**Portée** : `.docs/06-cadre-juridique.md` (nouveau), `apps/web/src/content/{legal,boutique,home}.ts`,
`apps/web/src/components/legal/legal-document.tsx`,
`apps/web/src/components/layout/{app-shell,nav-items}.tsx`,
`apps/web/src/routes/{cgv,mentions-legales,confidentialite,boutique.index,boutique.succes,home}.tsx`
et ce fichier. Aucune migration, aucun changement de schéma ni de contrat d'API, aucune
dépendance nouvelle.

---

# Les planches du ticket lisibles, et la vitrine qui montre ses blasons

## Statut

- **Phase** : hors phase numérotée — lisibilité des planches dans la case d'un ticket,
  copie de `/home`, blasons de `/home`, et réparation de `GET /home`
- **État** : code terminé, `ci:check` vert (**343 specs, 18 fichiers, 0 échec**), `build` vert,
  banc E2E rejoué **trois fois** sur cette branche (dont deux après la dernière retouche) :
  **68 passés, 0 ignoré, 0 échec, 0 flaky**
- **Priorité** : P2
- **Mis à jour** : 2026-11-21
- **Branche** : `fix/planches-ticket-vitrine`
- **Livraison** : trois commits atomiques sur `fix/planches-ticket-vitrine` (API, web, mémoire),
  branche poussée sur `origin`, PR ouverte vers `main`, aucun fusionnement

## Objectif

Trois corrections visibles, plus une quatrième imposée par la mesure. Dans une case de ticket,
une planche révélée perdait son pied et son sceau : le libellé de catégorie, les replis
d'en-tête et la ligne de population mangeaient la hauteur d'une case de 71 × 118 px. La
vitrine `/home` annonçait « Gratuit. Aucune installation. … décidés par le serveur », trois
promesses qui ne parlaient pas au joueur, et ses quatre planches d'exemple n'avaient aucun
blason alors que le serveur en sert pour les régions, départements et communes. Enfin, le banc
a révélé que `GET /home` répondait **404** dans l'image de production : la vitrine était
inatteignable par URL directe.

## Ce qui a changé

| Fichier | Changement |
| :--- | :--- |
| `apps/web/src/components/ui/cards/card-blason.tsx` | **Nouveau.** Propriétaire unique du blason d'en-tête : géométrie `clamp(18px,18cqi,44px)`, `mix-blend-multiply` conservé sur le vélin, et repli **silencieux** — `url` nulle ou image absente du volume rend le `fallback` de l'appelant à la place de l'image, jamais l'icône d'image cassée. |
| `region-card.tsx`, `departement-card.tsx`, `commune-card.tsx` | Le blason passe par `CardBlason` ; le libellé de catégorie et les replis d'en-tête (code de référence, « Écu ») reçoivent `plate-optional`, donc s'effacent sous 110 px. |
| `departement-card.tsx` | Le plancher de l'écu passe de **46 à 34 px** (`h-[clamp(34px,42cqi,88px)]`) : le pied et le sceau tiennent dans la case d'un ticket. |
| `commune-card.tsx` | Le bandeau de vue perd `h-[38%]` pour `.plate-band` ; la ligne de population reçoit `plate-optional`. |
| `rue-card.tsx` | Le libellé de catégorie et la mention « Spécimen » reçoivent `plate-optional`. La rue garde son absence de blason : `ref_odonymes` n'en porte aucun. |
| `styles.css` | `.plate-band` porte la hauteur du bandeau de vue d'une Commune — **38 %** au repos, **30 %** sous `@container (max-width: 110px)`, les deux valeurs en `@layer components` parce qu'un `h-[38%]` d'`@layer utilities` l'emporterait. Le commentaire de `.plate-optional` énumère désormais ce qui s'efface. |
| `revealed-cell.tsx` | `p-1.5` → `p-1` : 4 px rendus à la planche dans une case déjà étroite. |
| `tickets.$ticketId.tsx` | Grille et `LoadingBoard` : `gap-2` → `gap-1.5`, soit 4 px de largeur de case gagnés à 390 px. |
| `content/home.ts` | `heroCaption` devient l'astuce « Ajouter à l'écran d'accueil » (aucune occurrence de « gratuit », « installation » ni « serveur ») ; `synergyBody` ne dit plus « vérifié sur la carte » ; `synergyNote` parle de la géographie réelle ; `heroPlates` porte `blasonUrl`. |
| `routes/home.tsx` | Le héros et le barème passent `blasonUrl` aux quatre planches (`plateFor(type)` résout la planche du héros, d'où six `<img>` sur la page : trois au héros, trois au barème). |
| `apps/api/src/static.ts` | `home` quitte `SYSTEM_ROOTS` (voir le journal) : `GET /home` répond `200 text/html`. La garde de préfixe `resolve()` sous `root` est inchangée, et `/etc/passwd` répond toujours `404` JSON. |
| `packages/e2e/fixtures/blasons/{regions/53,departements/29,communes/29232}.svg` | **Nouveaux.** Fixtures schématiques — un écu, deux ou trois traits, aucune armoirie officielle — pour que le banc montre de vrais blasons sur `/home`. |
| `packages/spec/src/static.spec.ts` | Deux cas : `Archi §6.1 — /home traverse le repli SPA comme une route cliente` (rouge si `home` revient dans `SYSTEM_ROOTS`) et `Archi §6.1 — /etc/passwd reste refusé`. |

## Critères d'acceptation

1. [x] Sous 110 px, une planche garde le nom, le score, le sceau et le blason éventuel ; le pied
       et le sceau restent dans la boîte de la planche (mesuré : `footerBottom` et `sealBottom`
       à 459 px pour un `boxBottom` à 464 px dans une case de 57 × 79 px).
2. [x] Aucun texte visible sous 10 px sous 110 px de conteneur (mesuré : `minFont` = 10 à 240 px
       de fenêtre, cases de 95 px).
3. [x] Les trois blasons de `/home` sont chargés (`naturalWidth > 0`) et visibles.
4. [x] La ligne du héros contient « Ajouter à l'écran d'accueil » et aucune des trois formules
       retirées.
5. [x] `GET /home` répond `200 text/html`, `/collection` reste `200`, `/etc/passwd` reste `404`
       JSON, `/api/v1/health` reste `200` JSON.
6. [x] Le banc complet reste à **68 passés, 0 ignoré, 0 échec** ; aucun `skip` ajouté, aucune
       assertion retirée.
7. [x] `ci:check` vert (343 specs) et `build` vert.
8. [x] Aucune migration, aucun changement de schéma ni de contrat d'API, aucune dépendance
       nouvelle, `routeTree.gen.ts` jamais édité à la main. `packages/spec` gagne **deux**
       cas : un cas de régression pour `GET /home` (rouge si `home` revient dans
       `SYSTEM_ROOTS`), plus le refus explicite des racines système (`/etc/passwd`).

## Journal

### 2026-11-21 — Le pied des planches, les blasons de la vitrine, et un `404` qui n'était pas celui qu'on croyait

**Le diagnostic, et l'hypothèse qui était fausse.** Le run précédent avait vu `GET /home`
rendre un `404 ROUTE_NOT_FOUND`. L'hypothèse de départ — un spec qui interroge `request.get`
au lieu de `page.goto`, donc sans en-tête `Accept: text/html` — a été **réfutée par la
mesure** : `packages/e2e/tests/_capture.spec.ts` n'appelait que `page.goto('/home')`, et une
requête portant explicitement `Accept: text/html` répondait quand même `404`. La cause est
ailleurs : `apps/api/src/static.ts` refuse tout premier segment présent dans `SYSTEM_ROOTS`
**avant** d'atteindre le repli SPA, et cette liste contenait `home`. `/collection` n'y figure
pas, d'où le `200`. La vitrine était donc inatteignable par URL directe dans l'image de
production — un vrai défaut, pas un faux positif du banc. `home` quitte la liste avec un
commentaire qui dit pourquoi ; la garde de préfixe `resolve()` sous `root` continue de refuser
toute sortie de l'arborescence, et `/etc/passwd` répond toujours `404` JSON. Preuve mesurée sur
l'image du banc, par `fetch` depuis le conteneur `api` : `/home` `200` en `text/html` (avec et
sans `Accept: text/html`), `/collection` `200`, `/etc/passwd` `404` JSON, `/api/v1/health`
`200` JSON.

**Le correctif est désormais verrouillé par un cas rouge-avant-vert.** `packages/spec/src/static.spec.ts`
porte `Archi §6.1 — /home traverse le repli SPA comme une route cliente` — `200`, `text/html`,
corps portant le marqueur `id="root"` de la fixture `web-dist` —, posé juste après le cas
`/collection`. Discrimination prouvée, deux exécutions du seul fichier : avec `'home'` remis
dans `SYSTEM_ROOTS`, **15 pass, 1 fail** sur ce cas ; fichier rétabli à l'identique (`sha1sum`
`979a3cacd6f6a53138a72fc1d424dd42dd955b76` avant **et** après la manipulation, aucun
commentaire ni variable laissée derrière), **16 pass, 0 fail**. Un second cas,
`Archi §6.1 — /etc/passwd reste refusé`, assied que le retrait n'a pas ouvert la garde : `404`
JSON `ROUTE_NOT_FOUND`. Le cas existant « refuse une évasion de répertoire encodée » reste
intact — il n'assertait que le statut, jamais le code stable.

**Ce que la case de ticket coûtait.** Le pied et le sceau d'une planche révélée sortaient de la
boîte. Quatre classes suffisent à rendre la hauteur : le libellé de catégorie, les replis
d'en-tête et la ligne de population passent en `plate-optional`, l'écu du Département descend
de 46 à 34 px, `.plate-band` ramène le bandeau de vue d'une Commune de 38 % à 30 % sous 110 px,
et la grille du ticket récupère 4 px de largeur (`gap-1.5`) comme la case en récupère 4
(`p-1`).

**Ce que `card-blason.tsx` règle, et pourquoi un composant plutôt qu'une copie.** Trois
gabarits rendaient le même `<img>` et deux rendaient leur repli à la main. Le composant unique
porte la géométrie et le repli : une image absente du volume tombe sur le `fallback` au lieu de
l'icône cassée, et ce repli est rendu **à la place** de l'image, jamais dans une enveloppe de
plus — le budget de 18 nœuds non-SVG n'a pas bougé.

**La vitrine dit maintenant ce qu'elle fait.** « Gratuit. Aucune installation. … décidés par le
serveur » parlait au développeur ; la ligne parle désormais du geste du joueur, « Ajouter à
l'écran d'accueil ». `synergyBody` perd « sur la carte » et « par le serveur » — la note juste
en dessous dit déjà « vérifié sur la géographie réelle », donc aucun doublon.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint  ✓ 2/4 Typecheck  ✓ 3/4 Base de données  ✓ 4/4 Spécifications
  343 pass, 0 fail, 1973 expect() calls, Ran 343 tests across 18 files

docker compose --profile tools run --rm dev bun run build
  ✓ built in 1.14s — index-BLJcMdB-.js 465.63 kB bruts / 140.72 kB gzip, 62 entrées de précache

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  trois passes complètes, dont deux après la dernière retouche :
  68 passed (2.2m / 2.2m / 2.1m) — 0 ignoré, 0 échec, 0 flaky
  chromium 21 · pwa 7 · Pixel 7 20 · iPhone 13 20
```

**Ce que l'œil a vérifié.** Captures à 390 px (`ticket-390.png`, `home-390.png`) et 1280 px
(`home-1280.png`), plus une mesure de conteneur étroit (`home-240-planches.png`), toutes dans
`packages/e2e/.auth/captures/` (ignoré par git) :

- dans la case du ticket, la planche rendue en 57 × 79 px garde son blason, son nom sur deux
  lignes, son score et son sceau ; le pied s'arrête 5 px au-dessus du bord ;
- à 390 px, les quatre planches du héros gardent leur pied et leur sceau, et les quatre
  catégories sont visibles (Bretagne, Finistère, Quimper, Rue des Écoles) ; à 240 px de fenêtre
  (cases de 95 px), `minFont` remonte à 10 ;
- à 1280 px comme à 390 px, Bretagne, Finistère et Quimper portent un blason — dans le héros
  **et** dans le barème —, la rue n'en a pas ;
- la ligne du héros affiche « Astuce : depuis votre téléphone, « Ajouter à l'écran d'accueil »
  pose le cabinet près de vos autres applications — il s'ouvre ensuite d'un seul appui, en
  plein écran. »

**Ce qui n'est pas prouvé, et qui est écrit comme tel.** À 390 px, une planche du héros rend
encore du texte à **7 px** : ce sont les étiquettes de `plate-optional` (libellé de catégorie,
unité `pts`, « INSEE », « Spécimen ») que `clamp(7px,…)` autorise. C'est **antérieur à cette
session** — aucune de ces classes n'a été introduite ici — et cela contredit la phrase « aucun
texte visible ne descend sous 10 px » de `.docs/01-architecture.md` §4.9, qui n'est donc vraie
que sous 110 px de conteneur, où ces étiquettes s'effacent. Le défaut n'est pas corrigé : le
corriger demanderait de relever le plancher de `clamp()` dans les quatre gabarits, ce qui
changerait la densité de toutes les planches de l'application. Et le banc n'a pas été rejoué
avec un ticket neuf à quatre catégories révélées : le compte du banc épuise ses grattages avant,
donc la capture du ticket montre une commune et un panneau, pas quatre catégories. Les quatre
sortes de planches sont prouvées sur `/home`, pas dans une case.

**Portée** : `apps/web/src/components/ui/cards/card-blason.tsx` (nouveau),
`apps/web/src/components/ui/cards/{region,departement,commune,rue}-card.tsx`,
`apps/web/src/components/revealed-cell.tsx`, `apps/web/src/routes/{home,tickets.$ticketId}.tsx`,
`apps/web/src/content/home.ts`, `apps/web/src/styles.css`, `apps/api/src/static.ts`,
`packages/e2e/fixtures/blasons/**` (nouveaux), `packages/spec/src/static.spec.ts` (deux cas de
régression), `.docs/01-architecture.md` §4.9 et ce fichier. Aucune migration, aucun changement
de schéma ni de contrat d'API, aucune dépendance nouvelle, `apps/api/src/static.ts` rendu
identique à son état d'entrée (le `sha1sum` le prouve). Aucun commit.

---

# La page de suivi d'import s'en va

## Statut

- **Phase** : hors phase numérotée — retrait de la page web `/import-status`
- **État** : code terminé, `ci:check` vert (**341 specs, 18 fichiers, 0 échec**), `build` vert,
  banc E2E rejoué **68 passés, 0 ignoré, 0 échec, 0 flaky**
- **Priorité** : P3
- **Mis à jour** : 2026-11-21
- **Branche** : `feat/planche-compatibilite`
- **Livraison** : rien de commité

## Objectif

La salle « Les Archives » était un panneau de suivi d'import qui se déclarait lui-même
« Outil de développement — cette page peut être supprimée une fois l'import terminé ». Le
référentiel est importé depuis longtemps : plus personne ne l'ouvre, et pour lire un
`status.json` elle imposait une session, un écran et une entrée de navigation. La décision est
donc **page web seulement** : l'écran disparaît, l'API et son statut restent — un outil
d'exploitation n'a pas besoin d'une salle.

## Ce qui a changé

- `apps/web/src/routes/import-status.tsx` — supprimé.
- `apps/web/src/components/layout/nav-items.ts` — `/import-status` quitte `SalonPath`,
  `SECONDARY_NAV` et `SALON_TITLES`. `isNavItemActive` n'avait aucune branche dessus.
- `apps/web/src/routeTree.gen.ts` — régénéré par `tsr generate`, jamais édité à la main :
  plus aucune occurrence de `/import-status`.
- `packages/e2e/tests/mobile.spec.ts` — `SECONDARY_LABELS` ne contient plus « Les Archives » ;
  le docblock et le commentaire de la section 9 ne citent plus la salle ni `DESIGN_SYSTEM.md`
  §9.1. La boucle de visibilité des salles secondaires est intacte, aucune assertion retirée.
- `DESIGN_SYSTEM.md` — ligne de salle du tableau §2, section « 8.6 Les Archives » supprimée
  avec renumérotation (`8.7` → `8.6` Le Cartel, `8.8` → `8.7` Les Amis, `8.9` → `8.8` La
  Vitrine, renvois internes compris), §9.1 (entrées secondaires), §9.2 (« les entrées de
  `SECONDARY_NAV` à `min-h-[44px]` », sans inventaire ni nombre) et ordre de livraison.
- `.docs/01-architecture.md` §4.9 — la liste des salles nommées perd « Les Archives ». La
  règle §4.1 sur `/api/v1/import-status` et la preuve de compression §6.1 sont **inchangées**.
- `scripts/bootstrap.sh` — les deux `echo` qui annonçaient `http://localhost:5174/import-status`
  sont supprimés ; `rm -f /data/import-status/status.json` reste, l'import écrit toujours son
  statut.
- `apps/web/src/components/ui/cards/detailed-plate.tsx` et `apps/web/src/styles.css` — deux
  commentaires renvoyaient au Cartel en `§8.7` : ils suivent la renumérotation en `§8.6`.

## Ce qui reste

- `apps/api/src/routes/import-status.ts`, son montage dans `apps/api/src/app.ts`,
  `IMPORT_STATUS_DIR` dans `apps/api/src/env.ts`, le cas `401` de
  `packages/spec/src/compression.spec.ts`, le volume `importstatus` et `scripts/import/**` :
  **conservés sur décision explicite**. `GET /api/v1/import-status` exige toujours une session,
  donc le statut reste lisible par un outil d'exploitation.
- `apps/web/src/lib/import-status.ts` est **conservé sur disque** et n'a plus d'importateur.
  C'est assumé : le fichier n'est plus mort par oubli, il l'est par choix.

## Vérification

Tout dans Docker, jamais sur l'hôte.

```
docker compose --profile tools run --rm dev bun run --cwd apps/web generate
  $ tsr generate — routeTree.gen.ts sans aucune occurrence de /import-status

docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint  ✓ 2/4 Typecheck  ✓ 3/4 Base de données  ✓ 4/4 Spécifications
  341 pass, 0 fail, 1971 expect() calls, Ran 341 tests across 18 files [18.35s]

docker compose --profile tools run --rm dev bun run build
  ✓ built in 1.84s — index-QD7SRDzo.js 465.63 kB bruts / 140.73 kB gzip,
  62 entrées de précache

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test \
  tests/mobile.spec.ts --project="Pixel 7" --project="iPhone 13"
  40 passed (1.6m) — 0 ignoré, 0 échec

docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  68 passed (2.3m) — 0 ignoré, 0 échec, 0 flaky
```

Deux retouches de **commentaire seulement** (`detailed-plate.tsx`, `styles.css`) sont arrivées
après la construction de l'image E2E : `ci:check` et `build` ont donc été rejoués après elles,
le banc E2E non — un commentaire ne change aucun comportement observable. Les greps de contrôle
sont vides : `Archives|import-status` dans `DESIGN_SYSTEM.md`, `Les Archives` dans
`.docs/01-architecture.md`, `import-status` dans `nav-items.ts` et `routeTree.gen.ts`.

---

# Le tri par compatibilité — le tiroir range ses cartes

## Statut

- **Phase** : hors phase numérotée — tri par compatibilité du tiroir de sélection
- **État** : code terminé, `ci:check` vert (**341 specs, 18 fichiers, 0 échec**), `build` vert ;
  une troisième passe du banc avait révélé un **flaky** (deux exemplaires du même `ref_code` dans
  le tiroir), corrigé : la fixture passe désormais en dernier et les clics visent `.first()`. Le
  cas est rejoué **6/6** en `--repeat-each=6`, puis **deux passes complètes consécutives** à
  **68 passés, 0 ignoré, 0 échec, 0 flaky**
- **Priorité** : P2
- **Mis à jour** : 2026-11-21
- **Branche** : `feat/planche-compatibilite`, partie de `feat/planche-musee` (elle-même hors
  `main`, pour ne pas déclencher de déploiement)
- **Livraison** : rien de commité

## Objectif

Composer une planche demandait de fouiller sa collection à l'aveugle : le tiroir listait les
cartes éligibles dans l'ordre d'acquisition, sans dire lesquelles s'aligneraient avec ce qui
était déjà posé. Choisir la région « Mayotte » puis ouvrir l'emplacement « Département »
n'aidait en rien à trouver Mayotte. Le tiroir trie désormais les **compatibles en tête** et les
marque, sans jamais masquer les autres.

## Étapes

### 1. Le contrat — deux tables et deux fonctions pures
- [x] `packages/shared/src/tableau.ts` : `TABLEAU_LINK_SLOTS` (quel lien relie quels deux
      emplacements), `TABLEAU_CANDIDATE_LINKS` (quels liens une carte candidate peut valider,
      par emplacement visé).
- [x] `hasConstrainingSelection(slot, filled)` : le tri n'a de sens que si l'**autre** extrémité
      d'un lien est choisie — sans cette exclusion, `REGION` se contraindrait elle-même.
- [x] `rankCardsByCompatibility(cards, compatibleIds)` : deux passes, tri stable, entrée jamais
      mutée.

### 2. Le serveur — `GET /api/v1/tableaux/candidates`
- [x] `apps/api/src/routes/tableaux.ts` : `{ slot, considered, cardIds }`, schéma `response`
      TypeBox obligatoire, `401`/`403`/`400` en `errorSchema`.
- [x] L'identifiant de l'emplacement visé est **ignoré** (remplacement d'une carte posée).
- [x] Court-circuit `considered: false` **avant** toute requête au référentiel.
- [x] Les six contraintes du tableau ci-dessous, cumulatives (`DEPARTEMENT`, `COMMUNE`).
- [x] `locked` volontairement non filtré : l'endpoint décrit la compatibilité, pas l'éligibilité.

### 3. Le tiroir
- [x] `apps/web/src/lib/tableaux.ts` : `tableauCandidatesQueryKey`, `fetchTableauCandidates`,
      `tableauCandidatesQueryOptions` — `enabled` tant que le tiroir est ouvert **et** qu'une
      extrémité contraignante est choisie, donc aucune requête inutile.
- [x] `apps/web/src/routes/tableau.tsx` : `ranked` remplace `eligible` devant le virtualiseur
      (`count`, `getItemKey`, rendu, compteur, liste vide) ; `NO_COMPATIBLE_IDS` stable pour ne
      pas relancer les `useMemo` du tiroir.
- [x] `apps/web/src/content/tableau.ts` : `compatible`, `compatibilitySort`,
      `compatibilityNone`, et `compatibilityReason(slot, filled)` qui ne cite que les liens
      réellement contraignants.
- [x] La pastille vit sur la ligne d'identité existante : la hauteur de ligne ne change pas,
      donc `DRAWER_ROW_ESTIMATE` (86) reste juste.

### 4. Mémoire
- [x] `.docs/01-architecture.md` §2.5.
- [x] Ce fichier.

## Contrat des contraintes

| Emplacement visé | Extrémité choisie | Contrainte |
| :--- | :--- | :--- |
| `REGION` | `DEPARTEMENT` | `ref_code = departementRegionCode` |
| `DEPARTEMENT` | `REGION` | `ref_code` ∈ départements dont `code_region = regionCode` |
| `DEPARTEMENT` | `COMMUNE` | `ref_code = communeDepartementCode` |
| `COMMUNE` | `DEPARTEMENT` | `ref_code` ∈ communes dont `code_departement = departementCode` |
| `COMMUNE` | `RUE` | ∃ ligne `commune_odonymes` (code_insee = `ref_code`, odonyme = rue) |
| `RUE` | `COMMUNE` | ∃ ligne `commune_odonymes` (code_insee = commune, odonyme = `ref_code`) |

Une donnée de référence absente rend la liste **vide**, jamais un faux positif, et
`considered` reste `true` : on ne peut pas comparer, ce n'est pas la même chose que « rien à
comparer ».

## Critères d'acceptation

1. [x] Poser la région « Mayotte » puis ouvrir l'emplacement Département place ses départements
       en tête, avec la pastille « Compatible » ; les autres départements restent listés.
2. [x] Aucune pastille et aucun tri quand aucune extrémité d'un lien n'est choisie
       (`considered: false`) : la région seule ne classe ni les communes ni les rues.
3. [x] Une rue n'est compatible que si son odonyme existe réellement dans la commune choisie
       (`commune_odonymes`), jamais sur une ressemblance de nom.
4. [x] `GET /tableaux/candidates` exige une session (`401`), ne renvoie que les cartes du
       demandeur, et répond `403 CARD_NOT_OWNED` pour une carte étrangère.
5. [x] L'identifiant de l'emplacement visé est ignoré : remplacer une carte ne la contraint pas
       par elle-même.
6. [x] Aucun changement de schéma, aucune migration, aucune dépendance nouvelle.
7. [x] `ci:check` vert ; `build` vert.
8. [x] Banc E2E rejoué sur cette branche : deux passes consécutives à **68 passés, 0 ignoré,
       0 échec, 0 flaky**, dont le cas navigateur du tiroir (`tests/tableau.spec.ts`).

## Journal

### 2026-11-21 — Le tiroir est enfin regardé jouer

**Ce que la règle 10 d'`AGENTS.md` reprochait.** Le tri par compatibilité était prouvé par
neuf cas d'intégration serveur et **jamais vu tourner** : le bandeau, la pastille et l'ordre
n'existaient que dans l'attendu d'un `bun:test`. Un cas navigateur manquait, et il ne pouvait
pas exister sans garantie de données : `global-setup.ts` gratte jusqu'à huit tickets et le
compte de démonstration ne possédait pas toujours une région ni un département (observé :
`["COMMUNE","RUE"]`).

**Ce que la fixture ajoute, et pourquoi une contre-épreuve.** `packages/e2e/fixtures/tableau-fixture.ts`
(`ensureComboCards`) insère `E2E-R1` → `E2E-D1` → `E2E-C-RARE-0` et l'odonyme réellement
rattaché à cette commune, lu par `nom_normalise` (`e2e-rue-inhabituelle-0` rendu exactement
par le seed en minuscules) et **prouvé** par une requête sur `commune_odonymes` avant
l'insertion — un combo invalide échoue bruyamment. Deux cartes **hors-zone** l'accompagnent
(`E2E-D2`, `e2e-rue-commune-0`) : sans elles, retirer le tri aurait pu passer par hasard,
simplement parce que le compte ne possédait aucune carte non compatible. Elles portent
`acquired_at` à dix minutes dans le futur, puisque `GET /cards` trie par `acquired_at desc` :
ce sont donc elles, et non le combo, qui occupent la tête sans tri.

**Ce que le cas a réellement mesuré, rouge d'abord.** En remplaçant `ranked` par `eligible`
dans `apps/web/src/routes/tableau.tsx`, image du banc reconstruite, le cas rend :
`Locator: getByRole('dialog').locator('button[data-index="0"]')` — `Expected substring:
"Département E2E A"` / `Received string: "E2E-D2Département E2E BDépartement · E2E-D2R750"`.
La contre-épreuve occupe la première ligne et **aucune pastille** n'apparaît. Code rétabli,
`sha1sum` du fichier identique à l'octet près (`47a8190…`), le même cas passe en 1,8 s.

**Ce que le cas asserte.** Sur `/tableau` : la région seule n'affiche **pas** le bandeau
(`considered: false`, aucune extrémité de lien choisie) ; après avoir posé la région, ouvrir le
département montre « Triées par compatibilité », `Département E2E A` en première ligne avec la
pastille, et `Département E2E B` toujours listé plus bas — le tiroir trie, il ne filtre pas.
La commune est choisie via la recherche (la liste des communes est longuement virtualisée),
puis la rue : le bandeau, la pastille en première ligne, puis la recherche qui borne la liste à
`Rue E2E INHABITUELLE 0` et confirme la pastille — c'est la preuve, dans le navigateur, que la
jointure `commune_odonymes` fonctionne : le compte peut posséder d'autres odonymes compatibles,
donc l'index 0 seul ne nommerait pas la bonne rue. Une capture (`tiroir-compatible`) est jointe.

**Ce qui n'a pas bougé.** Aucun fichier de `packages/spec`, aucune migration, aucun contrat
d'API, aucune dépendance nouvelle. `docker-compose.e2e.yml` ne gagne qu'un `DATABASE_URL` sur le
service `playwright` (le conteneur est déjà sur le réseau `e2e`), et `global-setup.ts` appelle
la fixture **après** `register` : le combo existe avant que les specs démarrent.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint  ✓ 2/4 Typecheck  ✓ 3/4 Base de données  ✓ 4/4 Spécifications
  341 pass, 0 fail, 18 fichiers
docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright   # 68 passed (2.2m)
docker compose -f docker-compose.e2e.yml run --rm playwright   # 68 passed (2.2m)
```

**Ce que la troisième passe a trouvé — et pourquoi deux passes vertes ne prouvaient rien.**
La troisième passe complète a rendu `67 passed, 1 failed` sur ce même cas, en
`strict mode violation` : `getByRole('dialog').getByRole('button', { name: /Commune E2E RARE 0/ })`
résolvait **deux** lignes, `[data-index="0"]` et `[data-index="1"]`, portant le même nom et le
même `ref_code` mais des scores différents (200 et 750) — donc une carte venue d'un ticket et une
venue de la fixture. Le mécanisme est une course d'ordre : `ensureComboCards` jouait **avant**
`collectCards`, et le grattage peut redonner une carte que la fixture venait d'insérer, parce que
`user_cards` n'a **aucune unicité sur `ref_code`** — deux tickets peuvent tirer la même commune,
et le tiroir les liste toutes les deux. Le tirage étant aléatoire, le défaut n'apparaissait
qu'une fois sur trois : deux passes vertes n'étaient pas une preuve, seulement une absence
d'observation. Un `retry` ou un timeout élargi auraient masqué le symptôme en laissant la cause.

**Les deux corrections.** La fixture devient le **dernier mot** : `global-setup.ts` l'appelle une
seconde fois **après** `collectCards` et avant l'écriture de `account.json`. Puisqu'elle supprime
puis insère par `(user_id, category, ref_code)`, ce second appel déduplique exactement ce que le
grattage a pu ajouter. Le premier appel est conservé, et pour une raison mécanique : sans lui,
`collectCards` chercherait une région (8 % par ticket) et un département (17 %) dans un carnet
qui ne compte que `SCRATCH_CHARGE_CAP = 6` charges ; à zéro charge le bouton « Obtenir un ticket »
change de nom accessible (`Obtenir un ticket — …`), donc la septième tentative attendrait 30 s et
ferait échouer la préparation. Et côté cas, tous les locators qui **cliquent** une ligne du
tiroir visent désormais `.first()` — région et commune —, ainsi que l'assertion « `Département
E2E B` reste listé », qui porte sur la présence et non sur l'unicité. Ce n'est pas une assertion
affaiblie : c'est la reconnaissance qu'un joueur peut posséder plusieurs exemplaires d'un lieu,
ce que `user_cards` autorise explicitement. Les assertions d'identité en première ligne
(`Département E2E A`, pastille `Compatible`) sont inchangées, elles lisent le texte de
`button[data-index="0"]`.

**Preuve de stabilité, et non espoir.** Le cas seul, rejoué six fois de suite sur la même pile
(`--repeat-each=6`), rend **6/6 vert** en 21,5 s : c'est la répétition qui manquait, puisqu'il
reproduisait le défaut une fois sur trois. Puis deux passes complètes consécutives après
reformatage, sur l'arbre livré : **68 passés, 0 ignoré, 0 échec, 0 flaky** chacune.

**Portée** : `packages/e2e/fixtures/tableau-fixture.ts` (nouveau),
`packages/e2e/tests/tableau.spec.ts` (nouveau), `packages/e2e/global-setup.ts`,
`docker-compose.e2e.yml` et ce fichier. Aucun commit.

### 2026-11-21 — Les quatre cas ignorés passent enfin

**L'état d'avant.** Le banc rendait `66 tests, 62 passed, 4 skipped`, 0 échec : quatre cas
n'avaient jamais tourné, et un `skip` qui ne s'ouvre pas est un échec déguisé.

**Le marché — le `skip` masquait une assertion morte.** Le cas cherchait un bouton
« Acquérir » alors que `content/market.ts` disait `buy: 'Acheter'`. Le `skip` se déclenchait donc
sur l'absence du bouton **et** sur l'absence d'annonce : deux causes empilées dans une seule
garde, dont la seconde était fausse depuis le début. Livré :
`packages/e2e/fixtures/market-fixture.ts` (vendeur `e2e-seller`, carte `E2E-C-EPIQUE-0`, annonce
`OPEN` à 10 écus, `delete` puis `insert` idempotents), enchaînée par le service `seed` après le
référentiel ; `MARKET.buy` passe à « Acquérir », aligné sur Le Cartel (`card-detail.ts`) et sur
`DESIGN_SYSTEM.md` §8.5 et son tableau de vocabulaire — un seul mot pour une seule action.

**Le blason du Cartel — le cas visait un tirage au sort.** « La première planche de la
collection » pouvait être une rue, et une rue n'a jamais de blason : `resolveCardAssets` rend
`null` pour `RUE`. Le cas ne pouvait donc pas être fiable. `blason_url` et `blason_credit` sont
ajoutés au référentiel E2E, `packages/e2e/fixtures/blasons/**` est monté en lecture seule sur
`/data/blasons` du service `api`, et le cas vise désormais une **commune**.

**Le multiplicateur.** Les gardes sont remplacés par des assertions nommées, et `placeCards`
parcourt les quatre emplacements — il n'en posait qu'un, donc le multiplicateur n'était jamais
vérifié dans la configuration qu'il décrivait.

**Les reliquats tombés.** `usedElsewhere` du tiroir disparaît : il était inatteignable, puisque
`eligible` ne garde que la catégorie de l'emplacement, donc aucune autre carte de `selection` ne
peut porter le même `id`. Le garde `scrollable` de `mobile.spec.ts` devient une assertion. Et il
ne reste plus **aucun `test.skip`** dans `packages/e2e/tests/`.

**Compteurs** : `67 passed, 0 skipped, 0 failed` à la première passe complète.

### 2026-11-21 — Un flaky révèle un faux délogement, et douze routes cessent de confondre panne et déconnexion

**Le fait.** `[iPhone 13] mobile — gratter au doigt révèle la case` a flanché une fois. La trace
montre la page rendue : `/login` (Salle VI · Le Seuil), alors que le cookie de session était
valide. Le joueur n'était pas déconnecté, il était **éjecté**.

**Le mécanisme.** `useSession` est une requête TanStack. À la première tentative échouée,
`status` passe à `'error'` avec `data === undefined` **pendant que les retries tournent** : donc
`isPending` vaut `false`, et le garde `if (!session.data?.user) <Navigate to="/login" />` éjecte
un joueur authentifié. Une erreur de transport n'est pas une déconnexion.

**La correction.** `useSessionState()` à quatre états (`loading` / `anonymous` /
`authenticated` / `unavailable`), `SessionUnavailable` avec « Réessayer », les **douze** routes
converties, et la coquille alignée : `sidebar.tsx` et `bottom-tab-bar.tsx` ne déduisent plus
l'absence de session de `!data?.user`, seule une réponse aboutie sans utilisateur vaut
« anonyme ». `loading` et `unavailable` ne montent rien, comme avant — mais la décision est
désormais explicite au lieu d'être un effet de bord.

**Ce que le cas E2E a appris.** Le scénario littéral — une seule lecture avortée — **passe aussi
avant le correctif**, parce que TanStack garde `status: 'pending'` pendant les retries. Le cas
n'est discriminant qu'en avortant **les quatre tentatives**, ce qu'il fait, et il instrumente
`history.pushState`/`replaceState` pour qu'une redirection fugace vers `/login` ne se cache pas
derrière un retour ultérieur. Rouge avant (`expected visible`, panneau absent), vert après.

**La cause réelle, mesurée et non déduite.** Le flake est revenu à la première passe de contrôle,
et la trace l'a nommé sans ambiguïté : les **quatre** lectures de session ont été refusées en
**`429`** (`1-trace.network` : `429` à 17:23:10, 11, 13 et 17, puis succès à la reprise). Le
limiteur de débit de Better Auth était donc bien le coupable, et le premier relevé qui
l'innocentait mesurait la mauvaise chose : `rateLimit.count` ne porte que la fenêtre **en cours**,
donc il affichait `18` (puis `22`) *après* la remise à zéro, jamais le pic. Une rafale de 120
requêtes sur la route donne `75 × 200` puis `45 × 429`, avec `count` bloqué à `100` : le plafond
par défaut est **100 par fenêtre et par IP**, et le banc l'atteint — un navigateur seul, non.
Autrement dit, n'importe quel joueur derrière un NAT partagé pouvait être éjecté pour une raison
qui n'a rien à voir avec ses identifiants.

**La correction du limiteur.** `apps/api/src/auth.ts` relève le plafond pour la seule route
`/get-session` (`customRules: { '/get-session': { window: 10, max: 1000 } }`), avec la raison
écrite sur place. Une lecture de session est un `GET` bon marché, monté à chaque chargement de
page ; les routes qui gardent les identifiants (connexion, inscription) gardent leurs règles par
défaut. Aucune assertion n'a été touchée, aucun délai d'attente n'a été ajouté.

**Vérification** : deux passes consécutives du banc complet après correctif rendent
`67 passed`, `0 failed`, `0 skipped`, `0 flaky` — dont `[iPhone 13] mobile — gratter au doigt
révèle la case`, le cas qui flanchait.

**Portée** : `.docs/01-architecture.md` §4.5, `apps/api/src/auth.ts`,
`apps/web/src/lib/session.ts`, `apps/web/src/components/ui/session-unavailable.tsx`,
`apps/web/src/content/session.ts`, les douze routes,
`apps/web/src/components/layout/{sidebar,bottom-tab-bar}.tsx` (les deux lisent désormais
`useSessionState()` : `loading` et `unavailable` ne montent rien, comme avant, mais par décision
explicite et non par `!data?.user`), `packages/e2e/tests/session.spec.ts`. Aucune migration, aucun
changement de schéma ni de contrat d'API.

### 2026-11-21 — Une carte n'est plus exclusive à un tableau

**La règle de jeu change, décision du titulaire du produit.** `POST /api/v1/tableaux` refusait
un `409` d'exclusivité à toute carte déjà engagée dans un autre tableau du même joueur. Cette
exclusivité disparaît : une carte appartient à autant de tableaux que le joueur le souhaite,
sans aucune limite. Une carte est un objet de collection, pas un pion ; l'exclusivité obligeait
le joueur à détruire un tableau pour en composer un autre, alors que le score est recalculé à
la lecture et que rien ne dépend de l'unicité d'appartenance. `locked` reste réservé à la vente
et continue d'être refusé (`403 CARD_NOT_OWNED`), avec le `SELECT … FOR UPDATE` qui protège sa
lecture.

**La spec a été réécrite parce que la règle a changé, pas pour faire passer
l'implémentation.** Le cas « GDD §3.C — rejouer le même POST renvoyait un `409` sans
dupliquer » encodait l'ancien contrat : il est devenu
`Archi §2.5 — une carte peut appartenir à plusieurs tableaux : rejouer le même POST crée un
second tableau`, et il assied deux lignes `tableaux` distinctes pointant les quatre mêmes
`user_cards.id`, avec le même `total` dans les deux réponses. Deux cas s'y ajoutent : trois
`POST` identiques créent trois tableaux (la limite n'existe pas au-delà de deux), et une carte
verrouillée reste refusée `403 CARD_NOT_OWNED` même lorsqu'elle figure déjà dans un tableau. Le
cas « des ids dupliqués renvoient 400 INVALID_CARD_SET » est **intact** : deux emplacements qui
reçoivent le même identifiant restent une erreur, ce n'est pas la même règle. Aucun autre cas
n'a été affaibli.

**Ce qui n'a pas bougé.** Aucune migration, aucun changement de schéma : `tableaux` accepte
déjà plusieurs lignes vers la même `user_cards.id`, et il n'existe aucun index d'unicité sur
ces colonnes à retirer. L'invariant « une carte ne peut être dans qu'une seule annonce
**ouverte** » de `.docs/02-database.md` §7.1 concerne le marché, pas les tableaux : il est
laissé tel quel.

**Portée** : `apps/api/src/routes/tableaux.ts`, `apps/web/src/lib/tableaux.ts`,
`packages/spec/src/tableaux.spec.ts`, `.docs/01-architecture.md` §2.5 et ce fichier. Aucun
commit. Vérification : suite complète de `packages/spec` (**341 pass, 0 fail, 18 fichiers,
1988 `expect()`**), `typecheck` et `lint` verts. **Le banc E2E n'a pas été rejoué** : la
modification ne change aucune route, aucun rendu et aucun libellé de l'interface, seulement le
code d'erreur que l'API n'émet plus. Aucune vérification visuelle n'a donc été faite.

### 2026-11-21 — Le tiroir range ses cartes, et la rue cesse d'être une devinette

**Ce que la question posait, et ce qu'elle supposait de faux.** « Les premières cartes devraient
être les départements de Mayotte » est faisable, mais **pas côté navigateur** : la liste de
collection (`GET /api/v1/cards`) ne transporte aucun code géographique — ni `code_region`, ni
`code_departement`, ni `code_insee`. Seule la fiche `/cards/:id` les expose, et l'aller les
chercher carte par carte aurait fait N requêtes pour un tiroir. La question sur les rues, elle,
avait la bonne intuition : `user_cards.ref_code` d'une rue porte l'identifiant d'**odonyme**, et
« cette rue existe-t-elle dans cette commune » est une jointure `commune_odonymes` — une donnée
que le client ne possède pas et ne peut pas déduire d'un nom. C'est le seul emplacement que le
navigateur ne peut pas trancher seul, et c'est ce qui a décidé l'architecture : un endpoint
serveur, pas un tri client.

**Pourquoi un endpoint plutôt qu'enrichir `/cards`.** Enrichir la collection aurait demandé
trois colonnes additives dans un schéma `additionalProperties: false`, un contrat modifié pour
tous les appelants, et laissé le cas de la rue sans réponse. `GET /tableaux/candidates` répond
uniquement des **identifiants de cartes possédées** — une centaine d'octets — et laisse
`/cards` intact. Il réutilise `resolveGeography`, déjà propriétaire de la géographie d'une
sélection pour `/preview` : une seule implémentation, deux lecteurs.

**Le tri ne cache rien, et c'est une décision de jeu.** Une carte non compatible reste
listée, simplement après les compatibles. Trier n'est pas filtrer : un joueur peut vouloir poser
une carte hors-zone pour d'autres raisons que le multiplicateur, et un tiroir qui masque ce que
le joueur possède est un tiroir qui lui ment sur sa collection. Corollaire assumé : quand la
commune choisie ne contient aucun des odonymes possédés, le tiroir l'écrit — sinon l'absence de
pastille se lirait comme une panne du tri.

**Ce que le premier modèle a raté, et qui a été corrigé avant de coder.** La version naïve
comptait « contraint » dès qu'une carte *d'un autre emplacement* était choisie — y compris
l'emplacement visé lui-même, puisqu'il figure dans `selection` quand on rouvre le tiroir pour
remplacer. Une région posée se serait donc classée par rapport à elle-même, et un remplacement
n'aurait jamais proposé que la carte déjà posée. D'où deux garde-fous distincts : le client
annule l'identifiant de l'emplacement visé avant d'appeler, et le serveur l'ignore de son côté —
les deux, parce que le client peut mentir.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun test packages/spec/src/tableaux.spec.ts
  avant la route : 15 pass, 9 fail — Expected: 200  Received: 404
  après          : 57 pass, 0 fail (les deux fichiers de spécification du sujet)

docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  339 pass, 0 fail, 1951 expect() calls, 18 fichiers

docker compose --profile tools run --rm dev bun run build
  ✓ built in 1.13s — chunk `tableau-4q818-42.js` 26.14 kB / 5.86 kB gzip, 66 entrées de précache
```

**Ce qui n'est pas prouvé, et qui est écrit comme tel.** Le **banc E2E n'a pas été rejoué** : la
géographie du semis de test ne contient qu'une région, un département, une commune et un
odonyme, donc elle ne peut pas démontrer un *tri* (il n'y a rien à trier). Les neuf cas
d'intégration le démontrent, avec une seconde géographie et deux comptes. Aucune vérification
visuelle du tiroir n'a été faite dans un navigateur : la pastille n'a pas été vue, seulement
compilée et lintée.

**Portée** : `packages/shared/src/tableau.ts`, `apps/api/src/routes/tableaux.ts`,
`apps/web/src/lib/tableaux.ts`, `apps/web/src/routes/tableau.tsx`,
`apps/web/src/content/tableau.ts`, `packages/spec/src/tableau.spec.ts`,
`packages/spec/src/tableaux.spec.ts`, `.docs/01-architecture.md` §2.5 et ce fichier. Aucune
migration, aucun changement de schéma, aucune dépendance nouvelle, `/cards` et son contrat
intacts. Aucun commit.

---

# La planche de musée — une composition distincte pour Le Cartel

## Statut

- **Phase** : hors phase numérotée — composition `detailed` du Cartel
- **État** : code terminé, `lint`/`typecheck`/`spec`/`build` verts ; banc E2E **non rejoué**
- **Priorité** : P2
- **Mis à jour** : 2026-11-21
- **Branche** : à créer, `feat/planche-musee`, depuis `main`

## Objectif

Le Cartel ne rend plus une planche de liste agrandie mais une **composition distincte** :
`apps/web/src/components/ui/cards/detailed-plate.tsx`, quatre zones empilées et réservées.
Le blason et la gravure n'occupent plus jamais la même surface, et aucun mode de fusion n'est
employé : un contour transparent se confondait avec la gravure. **Les listes ne changent pas
d'un nœud** — les quatre gabarits redeviennent exactement ce qu'ils étaient, sans prop
`detailed`.

## Étapes

### 1. Le châssis accepte une seconde géométrie
- [x] `cards/card-shell.ts` : `CardShellOptions` gagne `ratio?: 'card' | 'plate'` (défaut
      `'card'`). `decorative` garde `aspect-[4/5]`, `plate` reçoit `min-h-[19rem]` **sans**
      classe de ratio — la planche de musée est pilotée par son contenu, donc un nom long ou
      une ligne de données de plus ne déborde jamais. Comportement inchangé pour tous les
      appelants existants, qui omettent `ratio`.

### 2. La nouvelle composition
- [x] `cards/detailed-plate.tsx` : en-tête (catégorie à gauche, référence à droite) ; bande de
      gravure `h-[clamp(96px,42cqi,190px)]` qui ne porte **que** la gravure de la catégorie,
      en `preserveAspectRatio="xMidYMid slice"` et `opacity` de 0,16 à 0,26 ; cartouche à deux
      colonnes (sceau de largeur fixe `clamp(56px,26cqi,140px)`, puis lecture : nom en
      20–34 px, filet de laiton, lignes de données, nom de planche) ; pied (score + « pts »,
      `RaritySeal` et le libellé de rareté en toutes lettres).
- [x] Sceau par catégorie : socle circulaire pour la Région et la Commune, écu `SHIELD` pour le
      Département, simple mot « rue » en italique pour la Rue (aucun blason n'existe).
- [x] Gravures recopiées **à l'identique** des quatre gabarits ; `communeVignette` reste le seul
      générateur de la silhouette communale.

### 3. L'aiguillage
- [x] `Card.tsx` : `variant === 'detailed'` retourne `DetailedPlate` **avant** les quatre
      branches ; `CardProps` inchangé et transmis tel quel. `detailed` disparaît de l'objet
      `shared`.
- [x] Les quatre gabarits perdent la prop `detailed` ; `DepartementCard` reperd `population` et
      `regionName`, `CommuneCard` reperd `departementName` et `regionName` et garde
      `population`, qui précède ce travail.

### 4. Mémoire
- [x] `DESIGN_SYSTEM.md` §7.1 : la puce « deux densités » devient « deux compositions ».
- [x] `.docs/01-architecture.md` §4.9 : la puce « Une planche, deux densités » devient « Deux
      compositions, un seul vocabulaire ».
- [x] Ce fichier.

## Critères d'acceptation

1. [x] `detailed-plate.tsx` rend quatre zones distinctes, sans recouvrement entre la gravure
       `<svg>` et le blason `<img>`, et ne contient **aucun** `mix-blend-mode`.
2. [x] `Card.tsx` aiguille `variant === 'detailed'` vers `DetailedPlate` et ne passe plus
       `detailed` aux quatre gabarits.
3. [x] Les quatre gabarits sont revenus à leur balisage d'origine, sans prop `detailed`.
4. [x] `card-shell.ts` expose `ratio` optionnel, défaut identique au comportement antérieur.
5. [x] Aucun fichier de `packages/spec`, `packages/db`, `apps/api` ni aucune migration touché.
6. [x] Aucune dépendance nouvelle ; jetons uniquement ; aucun texte visible sous 10 px ;
       aucun `filter`, `backdrop-filter` ni `mix-blend-mode` dans la nouvelle composition.
7. [x] `lint`, `typecheck`, `bun test packages/spec` et `build` passent dans Docker.
8. [ ] Banc E2E rejoué sur cette branche.

## Journal

### 2026-11-21 — La planche du Cartel change de nature

**Ce que la première tentative a raté, et pourquoi le refus est juste.** La densité `detailed`
existait depuis la phase 14 et ne faisait que grossir la planche des listes en y ajoutant un
médaillon. Le joueur l'a rejetée : « c'est trop similaire, le contour et le blason semblent se
superposer au dessin ». La cause n'est pas une question de goût. Le serveur replie
`contour_url` dans `blasonUrl` par `blasonOf` : pour beaucoup de communes, et pour la plupart
des entités sans armoiries, ce que l'on appelle « blason » est en réalité un **contour
transparent**, une line-art. Posé sur la gravure de catégorie avec `mix-blend-multiply`, deux
dessins se mélangent et l'on ne lit plus ni l'un ni l'autre. Aucun réglage d'opacité ne répare
cela : le défaut est structurel, deux gravures sur la même surface.

**La réponse : des zones réservées.** `detailed-plate.tsx` est une composition neuve, en quatre
bandes empilées. La gravure vit dans une bande à hauteur fixe, sans un caractère au-dessus
d'elle. Le blason descend dans le cartouche, dans une colonne de largeur fixe, à côté du nom —
donc à côté du texte, jamais dessus. Et le fichier n'emploie **aucun** mode de fusion : c'est
la règle qui rend le défaut impossible à réintroduire, pas seulement absent aujourd'hui.

**Ce que la réversion a coûté.** Les quatre gabarits portaient des branches `detailed` mortes
une fois l'aiguillage déplacé ; elles sont supprimées, la prop `detailed` avec elles, et
`DepartementCard` reperd `population` et `regionName`, `CommuneCard` reperd `departementName`
et `regionName`. `population` reste sur `CommuneCard` : elle y était avant ce travail. Le
`git diff` de ces quatre fichiers ne montre donc que des suppressions par rapport au commit
précédent.

**Le plancher de lisibilité.** La spécification autorisait deux étiquettes à
`clamp(8px,…)`. Le plancher de 10 px a été préféré : les quatre étiquettes concernées (nom de
planche, libellé de rareté, `pts`, en-tête et lignes de données) sont écrites
`clamp(10px,…,11px)` ou `clamp(10px,…,12px)`. Aucun texte visible ne descend sous 10 px.

**Ce qui n'est pas prouvé, et qui est écrit comme tel.** Le budget de **26 nœuds non-SVG** est
compté à la main sur le balisage — 22 nœuds avec un blason et deux lignes de données, 20 pour
une Région —, pas mesuré dans un navigateur. Un cas E2E
(`planche du Cartel — le blason ne recouvre jamais la gravure`) vérifie la disjonction des
boîtes et l'absence de mode de fusion, mais le **banc n'a pas été rejoué** sur cette branche.

**Vérification (Docker uniquement)** — `bun run lint`, `bun run typecheck`,
`bun test packages/spec`, `bun run build`.

**Portée** : `apps/web/src/components/ui/cards/detailed-plate.tsx` (nouveau),
`apps/web/src/components/ui/Card.tsx`, `apps/web/src/components/ui/cards/card-shell.ts`,
`apps/web/src/components/ui/cards/{region,departement,commune,rue}-card.tsx`,
`packages/e2e/tests/design-system.spec.ts`, `DESIGN_SYSTEM.md` §7.1,
`.docs/01-architecture.md` §4.9 et ce fichier. Aucune migration, aucun changement de schéma ni
de contrat d'API, aucune dépendance nouvelle, `packages/spec` intact. Aucun commit.

---

# Le grattage réaliste — grattoir, métal et son

## Statut

- **Phase** : hors phase numérotée — refonte du moteur de grattage et bascule du son
- **État** : terminé — livré sur la branche
- **Priorité** : P1
- **Mis à jour** : 2026-11-21
- **Branche** : `feat/scratch-realism`, partie de `main` (`f2f15b4`)
- **Livraison** : branche poussée sur `origin`, aucun fusionnement

## Objectif

Le grattage effaçait : une gomme ronde tracée au `lineTo`, un aplat gris, aucun retour
sensoriel. La phase donne au geste sa physique — un tampon estampillé qui voile en une passe
et efface en deux, une profondeur qui suit la vitesse, un support de métal gravé —, ajoute des
gravats et un son synthétisé, et expose enfin ce son au joueur. Le serveur reste le seul juge
de ce qui est révélé.

## Étapes

### 1. Moteur — le tampon remplace le trait
- [x] `apps/web/src/components/scratch-cell.tsx` : tampon de pinceau hors écran (décroissance
      `(1 − d/R)^1.6`, grain, douze encoches de bord), estampillé tous les
      `scratchStampSpacing(radius)` au lieu d'un `lineTo`.
- [x] `scratchStampAlpha(speed, pressure)` module la profondeur ; un appui immobile garde une
      longueur nulle donc une profondeur pleine, pour que le tap tactile révèle toujours.
- [x] `paint()` reconstruit le métal depuis les trois jetons `--color-foil*` lus par
      `getComputedStyle`, avec dégradé vertical, bande spéculaire, grain 96 × 96 déterministe
      (`mulberry32` semé par l'index), sérigraphie à 2 %, biseau et vignette.
- [x] Couverture mesurée un pixel sur deux (`SCRATCH_COVERAGE_STRIDE = 2`), décision inchangée.

### 2. Ornements — gravats, son, dissolution
- [x] Gravats sur un second canvas `pointer-events-none`, ignorés sous `prefers-reduced-motion`.
- [x] `apps/web/src/lib/scratch-audio.ts` : bruit blanc bouclé, filtre passe-bande piloté par
      `scratchAudioTone(speed)`, aucun fichier audio, aucun réseau, chaque entrée gardée.
- [x] La feuille se dissout en 220 ms avant la révélation, sans transition sous mouvement réduit.

### 3. La bascule du son, exposée au joueur
- [x] `apps/web/src/content/tickets.ts` : `TICKET.soundOn` / `TICKET.soundOff`.
- [x] `apps/web/src/routes/tickets.$ticketId.tsx` : `useState(false)` pour l'état grossier,
      contrôle de 44 × 44 px dans l'en-tête de la grille, `aria-pressed`, libellé français
      inversé selon l'état, glyphe SVG `aria-hidden`, `sound={sound}` passé à chaque
      `ScratchCell` — prop qui reste optionnelle, un seul site d'appel.

### 4. Contrat et mémoire
- [x] `.docs/01-architecture.md` §4.6 : bloc normatif ajouté, puces antérieures intactes.
- [x] `.docs/03-active-task.md` : cette entrée.

## Critères d'acceptation

1. [x] La bascule est atteignable au clavier, mesure au moins 44 × 44 px, porte `aria-pressed`
       et un nom accessible français issu de `content/tickets.ts`.
2. [x] Chaque `ScratchCell` de la route reçoit `sound` ; la prop reste optionnelle et le seul
       autre site d'appel n'existe pas.
3. [x] Le son est **éteint par défaut** : aucun contexte audio n'est créé tant que le joueur
       n'a pas activé la bascule.
4. [x] Les puces antérieures de §4.6 sont intactes au caractère près ; le bloc ajouté dit
       *pourquoi*, pas seulement *quoi*.
5. [x] `SCRATCH_REVEAL_THRESHOLD` (0,4) et `scratchBrushRadius` sont inchangés.
6. [x] `lint`, `typecheck`, `bun test packages/spec` et `build` passent dans Docker.
7. [x] Banc E2E rejoué sur cette branche : **65 exécutés, 62 passés, 3 ignorés, 0 échec**.

## Journal

### 2026-11-21 — Le grattoir prend sa physique, le son devient réglable

**Ce qui a été exécuté, et dans quel conteneur.** Les quatre commandes ont été jouées par
`docker compose --profile tools run --rm dev`, jamais sur l'hôte : `bun run lint`,
`bun run typecheck`, `bun test packages/spec`, `bun run build`. Aucune dépendance n'a été
ajoutée : le son est du Web Audio natif, les gravats du canvas 2D.

**Ce que la bascule coûte en état React.** Un unique `useState(false)` dans la route. Il ne
touche pas au canvas : la prop `sound` est recopiée dans une `ref` du composant, exactement
comme `onReveal` l'était déjà, donc aucune image de grattage ne déclenche de rendu React et
§4.6 tient. Le contrôle vit dans la ligne d'en-tête existante, groupé avec `StatusBadge` pour
que la justification entre les deux bords survive.

**Ce qui n'est pas prouvé, et qui est écrit comme tel.** Le **banc E2E n'a pas été rejoué**
sur cette branche : les nouveaux chemins (tampon, gravats, dissolution, bascule) sont couverts
par `packages/spec/src/ui.spec.ts` pour les formules pures, pas par un parcours navigateur. Le
son lui-même n'est vérifié par aucune assertion — un contexte audio refusé reste muet, donc
l'échec est invisible par construction.

**Portée** : `apps/web/src/components/scratch-cell.tsx`, `apps/web/src/lib/scratch-audio.ts`,
`apps/web/src/routes/tickets.$ticketId.tsx`, `apps/web/src/content/tickets.ts`,
`packages/shared/src/ui.ts`, `packages/spec/src/ui.spec.ts`, `.docs/01-architecture.md` §4.6 et
ce fichier. Aucune migration, aucun changement de schéma ni de contrat d'API, aucune
dépendance nouvelle.

### 2026-11-21 — Le banc casse la brosse, puis la valide

**Ce que la première passe a trouvé, et qu'elle n'était pas un flottement.** Contre une image de
production reconstruite, `mobile — gratter au doigt révèle la case` a échoué de façon
déterministe sur Pixel 7 et sur iPhone 13, en trois exécutions : les neuf appuis de référence
produisaient **3,99 %** de couverture mesurée pour un seuil à 40 %. Un diagnostic jetable a
montré que le geste effaçait bien — l'alpha moyen passait de 255 à 215 —, mais que chaque appui
n'ajoutait que **~0,45 %** des pixels sous `alpha < 128`.

**Le mécanisme.** Le tampon était une décroissance radiale pure, `(1 − d/R)^1.6` ; ce produit ne
dépasse 0,5 qu'en dessous de `t = 0,35`, donc à peine un tiers du rayon comptait comme effacé, et
un appui portait `π(0,35 × 18)² ≈ 125 px²` sur 8 378 — pas les 12 % qu'offre un disque
entièrement opaque. L'ancien moteur au `lineTo` effaçait à pleine opacité sur un `lineWidth` de
36, et c'est exactement pour cela qu'il passait. La phrase de la documentation, « une passe
voile, deux passes effacent », était par conséquent fausse sur les deux points.

**La correction.** Le tampon porte désormais un plateau — pleine opacité jusqu'à `t ≤ 0,68`,
bordure `((1 − t)/0,32)^1,1` —, tracé en vingt arrêts de dégradé pour que le genou ne se lise pas
comme un anneau, et `createGrain` écrit une alpha de 0,5 à 1,0 au lieu de 0,35 à 1,0, si bien que
la multiplication `destination-in` ne perce plus le cœur. Le voile d'un geste rapide ne vient plus
que de `scratchStampAlpha`. Le seuil, `scratchBrushRadius` et le contrat partagé n'ont pas été
touchés.

**Ce qui a été prédit avant d'être cru.** Un modèle de la géométrie exacte de la case
(71 × 118 px) et des neuf appuis de référence donnait **57,1 %** de couverture attendue, 7,25 %
par appui et 14,49 % pour deux appuis au même point : ni un appui simple ni un appui double ne
peuvent révéler une case à eux seuls. Le premier `r_eff` atteignant 48 % se situe à `0,69R`, à
l'intérieur de la bande atteignable `0,68R–0,83R`.

**Ce que le banc a dit ensuite.** Contre une image reconstruite après le correctif, avec le
`mtime` du bundle prouvé postérieur à la source et le plateau confirmé présent dans le chunk
servi : **65 exécutés, 62 passés, 3 ignorés, 0 échec**, sur chromium (18/17/1), pwa (7/7),
Pixel 7 (20/19/1) et iPhone 13 (20/19/1). Les trois ignorés sont les cas de toujours — le
double-appui du marché sur les deux projets tactiles et le multiplicateur piloté par le serveur
sur chromium. Le cas de grattage tactile passe désormais sur les deux appareils.

**Le seul flottement, consigné comme tel.** `mobile — les salles secondaires sont atteintes en
deux appuis` a échoué une fois sur iPhone 13 — `getByRole('button', { name: 'Plus', exact: true })`
introuvable —, puis a passé à la reprise et sur une exécution isolée. C'est la course de
résolution de session déjà consignée au journal de la phase 21 : le cinquième contrôle ne se
monte que derrière `useSession()`. Le changement ne touche que des pixels de canvas, les deux
faits sont sans rapport.

**Portée** : `apps/web/src/components/scratch-cell.tsx`, `apps/web/src/lib/scratch-audio.ts`,
`apps/web/src/routes/tickets.$ticketId.tsx`, `apps/web/src/content/tickets.ts`,
`packages/shared/src/ui.ts`, `packages/spec/src/ui.spec.ts`, `apps/web/src/styles.css` (trois
jetons `--color-foil*` du `@theme`), `.docs/01-architecture.md` §4.6 et ce fichier. Aucune
migration, aucun changement de schéma ni de contrat d'API, aucune dépendance nouvelle.

### 2026-11-21 — Le seuil monte à 65 %, le son se souvient, le bordereau soldé reste à l'écran

**A — le contrat du seuil change, volontairement.** `SCRATCH_REVEAL_THRESHOLD` passe de `0,4` à
`0,65`, et le cas de spec qui le verrouille s'intitule désormais « le seuil de révélation est à
65 % ». Ce n'est pas un test affaibli pour faire passer du code : c'est l'inverse — le seuil est
**relevé**. À 40 %, une case s'ouvrait si tôt que le geste était déjà fini avant que le joueur ait
eu le temps d'y prendre plaisir ; le grattage n'avait plus de durée. §4.6 d'`01-architecture.md`
dit maintenant 65 % aux trois endroits qui citaient le seuil — la puce du seuil, celle de la
couverture mesurée un pixel sur deux, celle du contrat verrouillé — et porte la raison du
déplacement.

**A-bis — la grille E2E suit, sans être relâchée.** Neuf appuis ne franchissaient plus 65 % : le
modèle (disque de rayon effectif `0,83 × R`, `R = 18`, rogné à la case de 71 × 118 px) donnait
**63,4 %**. Deux appuis de plus, symétriques sur le bord haut — `[0.2, 0.1]` et `[0.8, 0.1]` —,
portent le modèle à **74,0 %** (73,1 % en mesurant un pixel sur deux), soit neuf points de marge
sur le seuil. Le seuil n'a pas été touché et aucune assertion n'a été assouplie : la table passe
de neuf à onze positions, et les deux cas qui la consomment sortent dès que la case se révèle.

**B — la préférence de son est mémorisée.** `apps/web/src/lib/preferences.ts` est le premier usage
de `localStorage` du dépôt, donc il est défensif : `typeof window` gardé, `try/catch` autour de
l'accès (la navigation privée de Safari lève), seuls `'true'` et `'false'` reconnus, rien d'autre
écrit. La clé `hexamap.scratch.sound` n'a qu'un propriétaire, `SOUND_PREFERENCE_KEY`. La route
initialise par initialiseur paresseux `useState(() => readStoredFlag(…, false))` — le défaut reste
**éteint** — et persiste dans l'effet qui pilote déjà `setScratchAudioEnabled(sound)` : un seul
endroit réconcilie la préférence et le graphe audio. Aucun `AudioContext` n'est créé à la lecture :
`setScratchAudioEnabled(true)` ne fait qu'armer le drapeau, le contexte naît au premier geste dans
`ensureGraph`, qui rend `null` tant que le module n'est pas activé.

**C — un bordereau soldé ne détruit plus sa planche.** Le `onSuccess` de la mutation de grattage
écrivait la réponse autoritaire (`setQueryData(ticketQueryKey, data.ticket)`) puis **invalidait
inconditionnellement** `['tickets','current']`. Sur le dernier coup, le serveur vient de commiter
`status = 'EXHAUSTED'` ; la route `GET /api/v1/tickets/current` filtre `.where('status','=','ACTIVE')`
et répond donc `404`, que `fetchCurrentTicket` traduit en `null`. La route tombait alors dans sa
branche `if (!ticket)` : la carte générique « Aucun ticket actif » d'un compte neuf, à la place de
la planche et du panneau « Ce bordereau est soldé. » — pourtant **frères dans le même JSX**, donc
rien n'était à remettre en page, seulement à ne pas effacer. L'invalidation est désormais
conditionnelle : elle ne sert qu'à réconcilier un ticket encore `ACTIVE`, et se tait dès que la
réponse n'est plus active, puisque `setQueryData` détient déjà la vérité. Conséquence assumée : un
bordereau soldé reste jusqu'à 15 s (`staleTime`) dans le cache de `['tickets','current']` ;
`CurrentTicketCta` ne considère donc plus que `activeTicket` (`status === 'ACTIVE'`) comme « en
cours » et retombe sinon sur l'invitation à obtenir un ticket, au lieu d'annoncer « Votre ticket
est en cours » avec « 0 grattages restants ».

**Ce qui n'a pas bougé.** Aucun `useState` dans `scratch-cell.tsx`, aucun handler `onMouse*`/
`onTouch*`, une seule frame en vol, vidage synchrone avant le test de couverture, ni `filter` ni
`backdrop-filter` ni `mix-blend-mode` ; `scratchBrushRadius`, `scratchStampAlpha`, le tampon et le
graphe de `scratch-audio.ts` sont intacts. Aucun changement d'API, aucune dépendance nouvelle.

**Ce que le banc a mesuré.** Contre une image de production reconstruite, avec le `mtime` du
bundle prouvé postérieur de 12 min 47 s à la plus récente source d'`apps/web` et `>= .65` confirmé
présent dans le chunk servi : **65 exécutés, 62 passés, 3 ignorés, 0 échec** — chromium 18/17/1,
pwa 7/7, Pixel 7 20/19/1, iPhone 13 20/19/1. Les trois ignorés sont ceux de toujours — le
double-appui du marché sur les deux projets tactiles, le multiplicateur piloté par le serveur sur
chromium. Le flottement de `mobile — les salles secondaires sont atteintes en deux appuis` sur
iPhone 13, vu dans deux des trois passes complètes, est la course de résolution de session déjà
consignée au journal de la phase 21 : il ne découle pas de ce travail.

**La grille d'appuis a été recalibrée, pas élargie au hasard.** Le premier modèle était optimiste
parce qu'il supposait un rayon effectif déterministe. Une simulation consciente du grain, qui
rééchantillonne le grain du tampon en **bilinéaire** — le navigateur dessine le tampon tourné et
mis à l'échelle —, reproduit les **3,99 %** mesurés sur l'ancien tampon à **4,06 %**, et les
**57,1 %** précédemment crus à 57,7 %. Sur ce modèle calibré, neuf appuis donnaient 57,96 % ± 1,23
et onze 68,45 % ± 1,24, soit 3,4 points seulement au-dessus du nouveau seuil de 65 % : trop
mince. Treize appuis culminent à 75,9 % quel que soit le placement. Les quatorze retenus — les
neuf d'origine, les deux ajoutés sur la bande haute, trois les reflétant sur la bande basse —
donnent **80,1 % ± 1,2**, une marge de quinze points. Un appui est un tampon immobile, donc
`scratchStampAlpha(0)` vaut 1 et le geste révèle toujours.

**Un cas E2E a dû suivre le contrat, et il s'est durci.** `core-loop.spec.ts` assertait, après le
dernier grattage, le `Obtenir un ticket` de la carte générique — précisément le changement de
comportement que C supprime. Le cas assert désormais le titre soldé **et** que la planche
`Grille du ticket` est toujours à l'écran avec au moins une planche révélée, puis l'action réelle
du panneau, `Ouvrir un nouveau ticket`. L'ancienne alternative
`Ce bordereau est soldé|Aucun ticket actif` a disparu : la carte générique est maintenant rejetée,
non tolérée. Rien n'a été supprimé ni assoupli.

**Le bordereau soldé remonte au-dessus de la planche, sans changer un mot.** Les deux actions
« Ouvrir un nouveau ticket » et « Consulter la collection » vivaient **sous** la planche
(`Grille topographique`), elle-même suivie du carnet de bord : sur téléphone, il fallait donc
faire défiler un écran entier — un plateau de quatre lignes puis le carnet — au moment précis où
le joueur n'avait plus rien à gratter. Le panneau est monté juste après l'en-tête et avant les
quatre points, dans la même `<section className="space-y-6">`, donc le rythme vertical reste porté
par la section et aucun `mt-*` n'a été ajouté. Le texte est **inchangé au caractère près** —
`core-loop.spec.ts` assert le titre `Ce bordereau est soldé.` et le bouton `Ouvrir un nouveau
ticket` par leur nom, et le titre reste un `h2` sous le `h1` de la salle. La planche reste
**sous** le panneau, et non supprimée : c'est ce qui donne son sens au correctif précédent, qui
la laissait survivre à l'épuisement — le joueur voit d'abord l'issue et la sortie, puis contemple
son relevé, et les autres éléments (points, planche, carnet) gardent leur ordre relatif.

**Portée** : `packages/shared/src/ui.ts`, `packages/spec/src/ui.spec.ts`,
`packages/e2e/tests/mobile.spec.ts`, `packages/e2e/tests/core-loop.spec.ts`,
`apps/web/src/lib/preferences.ts` (nouveau), `apps/web/src/routes/tickets.$ticketId.tsx`,
`apps/web/src/routes/index.tsx`, `.docs/01-architecture.md` §4.6 et ce fichier. Aucune migration,
aucun changement de schéma ni de contrat d'API, aucune dépendance nouvelle.

---

# Durcissement de déploiement et ouverture de la boutique

## Statut

- **Phase** : hors phase numérotée — durcissement Dokploy, boutique Stripe et volet légal
- **État** : code et documentation terminés sur la branche ; **rien n'est fusionné**, aucune PR
- **Priorité** : P0 (avant le premier joueur)
- **Mis à jour** : 2026-11-20
- **Branche** : `chore/deploy-hardening`, partie de `main` (`2049da8`)
- **Livraison** : cinq commits poussés sur `origin/chore/deploy-hardening`

## Objectif

Rendre la pile réellement déployable sur un VPS (Dokploy), ouvrir la boutique au lancement
plutôt que la repousser, et livrer la **structure** des pages légales sans écrire à la place du
juriste. Aucune table, aucune colonne, aucun contrat d'API modifié.

## Ce qui est fermé

### Dokploy et production (commits antérieurs de la branche)

| Sujet | Ce qui a changé |
| :--- | :--- |
| **URLs et secrets fail-closed** | `docker-compose.prod.yml` exige `PROD_FRONTEND_URL`, `PROD_APP_URL`, `PROD_BETTER_AUTH_URL` et les six `STRIPE_*` par `:?` : une variable absente arrête l'interpolation avec un message explicite, plus jamais une valeur vide injectée en silence. |
| **Port exposé, pas publié** | `WEB_BIND_ADDRESS` pilote la liaison du port, et `expose: 3000` remplace la publication : Traefik joint le conteneur sur son port interne. |
| **Variante Dokploy** | `docker-compose.dokploy.yml` est un *override* : seul `api` rejoint le réseau externe `dokploy-network`, `db` reste sur `backend` (`internal: true`). Le fichier n'est jamais monté seul. |
| **Sauvegarde nommable** | `scripts/backup.sh` accepte `-p`/`--project-name` : la sauvegarde vise explicitement la pile de production, sans dépendre du répertoire courant. |

### Boutique et légal (cette série de commits)

| Sujet | Ce qui a changé | Preuve |
| :--- | :--- | :--- |
| **Seul un paiement encaissé crédite** | `creditPurchase` ignore tout `checkout.session.completed` dont `payment_status` ne vaut pas `paid`. La garde vit dans la route, donc elle vaut pour tout prestataire. | `shop.spec.ts` : « une session au paiement en attente ne crédite rien » (0 ligne de grand-livre, solde 0) et « une session payée crédite comme avant » (1 ligne, 500 écus). |
| **Panne du prestataire en 502** | `toProviderError` traduit une erreur Stripe en `ShopProviderError` ; la route répond `502 SHOP_PROVIDER_ERROR`, message français, seuls `type` et `code` journalisés. Le front mappe le code sur un libellé français. `SHOP_DISABLED` reste un `503`. | `shop.spec.ts` : « une panne du prestataire répond 502 SHOP_PROVIDER_ERROR sans écrire » — le message ne contient pas l'identifiant `price_…` et aucune ligne n'est écrite. |
| **Facture et consentement** | `invoice_creation.enabled` est activée à chaque session, `custom_text.submit` porte la mention de renoncement à la rétractation, et `consent_collection.terms_of_service` est piloté par `SHOP_REQUIRE_TOS_CONSENT` (éteint par défaut). | Aucun cas de spécification : le faux prestataire ne rend pas les options de session. Vérifié par lecture du code, pas par un test. |
| **Pages légales provisoires** | `/cgv`, `/mentions-legales`, `/confidentialite` rendent trois documents dont chaque section porte un repère `[À COMPLÉTER — …]`, sous un bandeau « Texte provisoire — à compléter avant la mise en vente. ». Liens en pied de page et depuis La Boutique, titres dans `nav-items.ts`. | `apps/web/src/content/legal.ts` ne contient **aucune prose juridique** : titres et repères seulement. |

## Critères d'acceptation

1. [x] Une session `unpaid` n'écrit aucune ligne de `currency_ledger` et laisse le solde à 0.
2. [x] Une erreur du prestataire répond `502 SHOP_PROVIDER_ERROR`, sans fuite de la clé ni du
       `price_…`, et sans écriture comptable.
3. [x] `invoice_creation` et le consentement CGV sont demandés au checkout ; l'interrupteur est
       éteint par défaut.
4. [x] Les trois routes légales existent, sont liées, et n'exposent que des repères à compléter.
5. [x] `docker-compose.prod.yml` refuse de s'interpoler sans URL publique ni clé Stripe.
6. [x] `ci:check` vert — **310 spécifications, 18 fichiers, 0 échec** — et `build` vert
       (**465,83 kB** bruts / **140,78 kB** gzip, **65 entrées** de précache).
7. [ ] Texte juridique définitif : livrable du titulaire du site.
8. [ ] Dashboard Stripe : produits, prix, webhook, URL de CGV — gestes d'hébergement.
9. [ ] Phase 305 : rejouer les migrations avec `0013` (jamais exercé), un achat réussi, un
       remboursement et le plafond `429` en navigateur.
10. [ ] Banc E2E rejoué sur cette branche.

## Journal

### 2026-11-20 — Boutique ouverte, durcissement consigné

**Ce qui a été mesuré, et sur quel arbre.** `ci:check` a rendu **310 pass, 0 fail, 18 fichiers**
et `build` a produit un chunk principal de **465,83 kB** bruts / **140,78 kB** gzip avec **65
entrées** de précache. Ces trois chiffres viennent de la session précédente, sur cet arbre
exact ; ils n'ont **pas** été rejoués après les commits de documentation, qui ne touchent ni le
code ni la configuration de build.

**Ce que le découpage en commits a coûté.** Trois fichiers portaient deux sujets à la fois —
la route de boutique, le module partagé `payments.ts` et l'adaptateur Stripe. Ils ont donc été
staged par état intermédiaire plutôt que par `git add -p` : chaque commit porte un arbre
cohérent, le suivant ajoute la couche manquante. Un commit « 502 » dont la spec dépendrait d'un
champ ajouté deux commits plus loin serait rouge à la lecture.

**Ce qui n'est pas prouvé, et qui est écrit comme tel.** Aucune spécification ne couvre
`invoice_creation` ni l'interrupteur de consentement : la seule preuve est la lecture de
l'adaptateur. Le texte juridique n'existe pas — le dépôt livre des titres et des repères, jamais
une clause. Les migrations n'ont pas été rejouées avec `0013`, aucun achat réussi n'a été joué
dans un navigateur, et le banc E2E n'a pas été relancé sur cette branche.

**Portée** : `apps/api/src/routes/shop.ts`, `apps/api/src/services/stripe-payments.ts`,
`apps/api/src/env.ts`, `packages/shared/src/payments.ts`, `packages/spec/src/shop.spec.ts`,
`packages/spec/src/helpers/fake-payment-provider.ts`, `apps/web/src/lib/shop.ts`,
`apps/web/src/content/boutique.ts`, `apps/web/src/content/legal.ts`,
`apps/web/src/components/legal/legal-document.tsx`,
`apps/web/src/routes/{cgv,confidentialite,mentions-legales}.tsx`,
`apps/web/src/routes/boutique.index.tsx`, `apps/web/src/components/layout/{app-shell,nav-items}.ts`,
`apps/web/src/routeTree.gen.ts`, `.env.example`, `.docs/01-architecture.md` §2.8,
`.docs/05-deploiement.md` §7 et ce fichier. Aucune migration, aucun changement de schéma.

---

# Phase A (suite) — Les sept bloçants de pré-déploiement

## Statut

- **Phase** : A — pré-déploiement, sept constats qui n'étaient couverts ni par A1, ni par la
  passe A3/A5/A6/A7 de `chore/pre-deploy-hardening`
- **État** : Terminé côté code et côté preuve ; **banc E2E non rejoué sur cette branche** au
  moment d'écrire
- **Priorité** : P0 (avant le premier joueur)
- **Mis à jour** : 2026-11-20
- **Branche** : `fix/pre-deploy-blockers`, partie de `main` propre et égale à `origin/main`
  (`2049da8`)
- **Livraison** : rien de commité, aucune PR ouverte

## Objectif

Fermer sept défauts qui laissaient passer une carte hors des règles, une progression
inatteignable, une configuration de production silencieusement fausse et une route
d'exploitation ouverte. Chacun part d'un cas **rouge** écrit avant le correctif, sauf la
garde de démarrage sur `TRUSTED_PROXIES`, qui n'a pas de rouge possible parce qu'elle est un
avertissement et non un refus.

## Ce qui est fermé

| Défaut | Ce qui a changé | Preuve |
| :--- | :--- | :--- |
| **Jumelé au-delà de Rare** | `apps/api/src/services/ticket.ts` : `communesWithOdonymeAny` — la seule source de jumelés sans prédicat `rarete` — et son appel dans la branche RUE sont supprimés. Une case `TWIN` ne peut plus être ÉPIQUE, LÉGENDAIRE ou MYTHIQUE ; le vivier national filtré fournit toujours le second jumelé et la garde `503` sous deux jumelés est intacte. | `packages/spec/src/tickets.spec.ts`, cas « un jumelé ne dépasse jamais la rareté RARE, même quand la Pépite est une rue » : rouge avant (`Expected to contain "MYTHIQUE"` / `Received ["INHABITUELLE","RARE"]`), vert après. |
| **Médailles sociales inatteignables** | `apps/api/src/services/achievements.ts` : `collectMetrics` rendait `friendsAccepted: null` en dur, donc les trois médailles SOCIAL ne pouvaient jamais frapper. Il compte désormais les lignes `friendships` au statut `ACCEPTED`, dans les deux sens, dans la même transaction que la prime. `profileComplete` reste `null` : aucune médaille n'en dépend. | `packages/spec/src/achievements.spec.ts`, deux cas : dix amitiés `ACCEPTED` débloquent `SOCIAL_FIRST_FRIEND` et `SOCIAL_FRIENDS_10` une seule fois, une ligne de grand-livre chacune ; `PENDING` et `DECLINED` ne débloquent rien. Rouge avant (`Expected: 10  Received: null`), vert après. |
| **Secret d'exemple accepté** | `.env.example` ramené à `change-me`, donc refusé par la longueur minimale de 32 ; `apps/api/src/env.ts` gagne un `superRefine` qui refuse le littéral d'exemple **même rallongé**. La commande d'amorçage du `README.md` passe à `openssl rand -base64 48`. | Preuve par import de `env.ts` : l'ancien littéral de 43 caractères est refusé, une valeur aléatoire de 48 caractères est acceptée. |
| **Mot de passe PostgreSQL par défaut** | `docker-compose.prod.yml` : `${POSTGRES_PASSWORD:?…}` et `${DATABASE_URL:?…}`, comme `BETTER_AUTH_SECRET`. Plus de mot de passe implicite en production. `compose.yml` et `docker-compose.e2e.yml` intacts. | Interpolation jouée avec `--env-file /dev/null` : code 1 et trois erreurs d'interpolation bruyantes ; avec des valeurs fournies, code 0 et l'URL rendue attendue. |
| **`/api/v1/import-status` public** | La route quitte `buildPublicRoutes` pour `buildProtectedRoutes`, après `authPlugin`, chemin inchangé. Le front (`apps/web/src/lib/import-status.ts`, `routes/import-status.tsx`) gagne `ImportStatusAccessError` et un panneau « Accès réservé » ; le sondage s'arrête sur une erreur d'accès. | `packages/spec/src/compression.spec.ts` encodait le comportement public : il assert désormais `401` + `UNAUTHORIZED`, et son cas de compression de module est retargeté sur le `404` public de `playerRoutes` pour que la preuve survive. |
| **`AUTH_COOKIE_SECURE=false` en production** | Refusé par `superRefine` dans `apps/api/src/env.ts`. | Vérifié par import : la production refuse, le développement accepte. `docker-compose.e2e.yml` porte `AUTH_COOKIE_SECURE: "true"`, donc le banc reste valide. |
| **`TRUSTED_PROXIES` vide** | `apps/api/src/auth.ts` émet un avertissement français au démarrage quand `NODE_ENV=production` et que la variable est blanche. Volontairement **pas** un refus : une bordure sans mandataire reste un déploiement légitime. `.docs/05-deploiement.md` §5 documente les exemples CIDR IPv4 et IPv6 et le fait que le CIDR est celui de la bordure. | Aucun cas rouge possible : c'est un avertissement. La doc est la preuve. |

## Ce qui reste à l'opérateur, sur l'hôte

Inchangé par cette branche : **A2** (référentiel importé), **A3** (preuve que
`session.ipAddress` est renseignée derrière la bordure), **A4** (un vrai secret en
production), **A5** (exercice de restauration), **A8** (TLS) et **A9** (décision SMTP). Ce
sont des gestes d'hébergement, pas du code : aucun n'est coché ici.

## Critères d'acceptation

1. [x] Une case `TWIN` ne porte jamais une rareté supérieure à `RARE`, y compris quand la
       Pépite est une rue ; la garde `503` sous deux jumelés reste en place.
2. [x] Les trois médailles SOCIAL frappent sur des amitiés `ACCEPTED`, une seule fois, avec
       exactement une ligne de `currency_ledger` par prime.
3. [x] Un secret d'exemple est refusé au démarrage, quelle que soit sa longueur.
4. [x] `docker-compose.prod.yml` refuse de s'interpoler sans mot de passe PostgreSQL ni
       `DATABASE_URL`.
5. [x] `/api/v1/import-status` répond `401 UNAUTHORIZED` sans session, et le front affiche
       « Accès réservé » au lieu de boucler.
6. [x] `AUTH_COOKIE_SECURE=false` est refusé en production et accepté en développement.
7. [x] `TRUSTED_PROXIES` vide en production produit un avertissement au démarrage, pas un
       arrêt.
8. [x] `ci:check` vert, `build` vert.
9. [ ] Banc E2E rejoué sur cette branche.

## Journal

### 2026-11-20 — Sept constats fermés, un banc non rejoué

**Ce qui a été mesuré, et avec quels chiffres.**

```
docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint  ✓ 2/4 Typecheck  ✓ 3/4 Base de données  ✓ 4/4 Spécifications
  307 pass, 0 fail, 1816 expect() calls, Ran 307 tests across 18 files

docker compose --profile tools run --rm dev bun run build
  ✓ green — chunk principal 461.19 kB bruts / 139.20 kB en gzip, 60 entrées de précache
```

L'interpolation de `docker-compose.prod.yml` a été jouée dans les deux sens, avec
`--env-file /dev/null` : `exit 1` et trois erreurs d'interpolation explicites sans valeurs,
`exit 0` et l'URL attendue avec des valeurs fournies.

**Ce qui n'a pas été prouvé, et qui est écrit comme tel.** Le **banc E2E n'a pas été rejoué
sur cette branche** au moment d'écrire ces lignes : un run séparé a été dispatché. Les sept
correctifs sont donc prouvés par `bun:test` et par des vérifications d'import, pas par un
parcours navigateur. Les points d'hébergement A2, A3, A4, A5, A8 et A9 restent entiers.

**Le seul constat qui n'a pas eu de rouge.** L'avertissement `TRUSTED_PROXIES` est un
message, pas un refus : rien ne peut être rouge avant lui. Le choix de ne pas faire échouer
le démarrage est délibéré — une bordure sans mandataire est un déploiement légitime, et
transformer un avertissement en arrêt aurait bloqué un cas valide pour couvrir un cas douteux.

**Le compromis de la spec de compression.** `packages/spec/src/compression.spec.ts` assertait
que `/api/v1/import-status` était public ; la route fermée rendait ce cas faux **par
construction**, et le corriger en le supprimant aurait retiré la preuve de compression de
module qu'il portait. Le cas est donc retargeté sur le `404` public de `playerRoutes` : la
preuve de compression survit, et elle porte désormais sur une route qui reste publique.

**Une limite connue, non corrigée.** Le `401` de la garde n'est pas compressé : Elysia ne
déclenche pas `onAfterHandle` sur un court-circuit d'`onBeforeHandle`. C'est le comportement
d'avant la phase, pas une régression introduite ici, et la charge utile d'un `401` est de
toute façon sous le seuil de 1 024 octets.

**Portée** : `apps/api/src/services/ticket.ts`, `apps/api/src/services/achievements.ts`,
`apps/api/src/env.ts`, `apps/api/src/auth.ts`, `apps/api/src/app.ts` (montage de la route),
`apps/web/src/lib/import-status.ts`, `apps/web/src/routes/import-status.tsx`, `.env.example`,
`README.md`, `docker-compose.prod.yml`, `docs/05-deploiement.md`, deux specs
(`tickets.spec.ts`, `achievements.spec.ts`) et `compression.spec.ts`. Aucune migration, aucun
changement de schéma ni de contrat d'API, aucune dépendance nouvelle. Rien de commité.

---

# Phase A — Pré-déploiement : A3, A6, A7 et le runbook

## Statut

- **Phase** : A — pré-déploiement, constats A3, A5, A6 et A7 de `ROADMAP.md` §2.A
- **État** : Terminé côté code ; vérifications hôte en attente
- **Priorité** : P0 (avant le premier joueur)
- **Mis à jour** : 2026-11-20
- **Branche** : `chore/pre-deploy-hardening`, empilée sur `fix/a1-asset-404`

## Objectif

Fermer ce qui, dans les neuf constats de la vérification de production du 2026-11-20, se corrige
dans le dépôt, et transformer la check-list d'hébergement en procédure exécutable. Ce qui ne peut
être fait que sur l'hôte n'est **pas** coché : c'est écrit, pas prouvé.

## Ce qui est fermé

| Constat | Ce qui a changé |
| :--- | :--- |
| **A7** | Les valeurs par défaut des volumes de production passent à `hexamap_prod_blasons` et `hexamap_prod_importstatus`. Elles désignaient auparavant **exactement** les volumes du projet de développement, sans aucun avertissement. Les variables restent surchargeables. |
| **A6** | `logging: json-file`, `max-size: 10m`, `max-file: 5` sur `db` **et** `api` : 50 Mio au plus par service. |
| **A3** | `advanced.ipAddress` porte `ipAddressHeaders: ['x-forwarded-for']` et `trustedProxies`, alimenté par `TRUSTED_PROXIES` (nouvelle variable, vide par défaut). L'option existe bien dans Better Auth 1.7.25 (`@better-auth/core` `init-options.d.mts:252`), vérifié dans le conteneur avant d'être écrite. |
| **A5** | `scripts/backup.sh` : `pg_dump -Fc` **plus** l'archivage des deux volumes que la base ne contient pas, avec rétention et échec bruyant si la pile de production ne tourne pas. |

## Ce qui reste à faire, sur l'hôte

- **A3** : `TRUSTED_PROXIES` renseigné avec le CIDR de la bordure, `X-Forwarded-For` transmis,
  et `session.ipAddress` non vide — la commande est dans `.docs/05-deploiement.md` §5. **Aucune
  preuve n'existe dans le dépôt** : le banc e2e n'a pas de mandataire, donc il ne peut pas la
  produire.
- **A5** : planifier `scripts/backup.sh` et jouer **un** exercice de restauration.
- **A2, A4, A8, A9** : référentiel importé, secret à forte entropie, TLS, décision SMTP.

## Journal

### 2026-11-20 — Trois constats fermés et un script de sauvegarde

**Ce qui a été vérifié avant d'écrire.** L'option `advanced.ipAddress` n'a pas été supposée : la
version installée est `better-auth@1.7.25`, et le grep dans le conteneur a trouvé
`ipAddressHeaders?: string[]` dans `@better-auth/core/dist/types/init-options.d.mts:252` ainsi que
la lecture `options.advanced?.ipAddress?.trustedProxies` dans `dist/context/create-context.mjs:91`.
C'est aussi la source du message d'avertissement d'A3 : `dist/api/rate-limiter/index.mjs:245`
replie explicitement sur « a single shared per-path bucket » quand aucune IP n'est résolue.

**La liste vide est le choix, pas un oubli.** `trustedProxies` reste `[]` tant que
`TRUSTED_PROXIES` n'est pas posé. Croire `X-Forwarded-For` sans savoir qui l'écrit laisserait
n'importe quel client choisir son IP, donc contourner le rate limiting — pire que le seau
partagé.

**A7 n'était pas cosmétique.** `compose.yml` ne nomme pas ses volumes : Docker les préfixe par le
nom du projet, soit `hexamap_blasons` et `hexamap_importstatus`. `docker-compose.prod.yml`
déclarait ces deux mêmes noms **en dur**, avec un commentaire présentant le partage comme
volontaire. Un hôte de production montait donc les données du poste de développement. Le correctif
ne touche que les valeurs par défaut, et le commentaire dit désormais comment partager un volume
si on le veut vraiment.

**Le script de sauvegarde traite le trou d'A5.** Un `pg_dump` seul aurait laissé dehors les
blasons — 251 Mo sur la base de développement — et l'état de l'import. Les volumes sont donc
archivés par un conteneur `alpine` jetable qui les monte en lecture seule. Le garde-fou vérifie
d'abord que le service `db` de la pile visée tourne : sans lui, `docker compose exec` échouerait
sur un message Docker obscur.

**Ce qui a été exécuté, et contre quoi.**

```
sh -n scripts/backup.sh                                    → OK
garde-fou, pile e2e arrêtée (COMPOSE_FILE=docker-compose.e2e.yml)
  → « ERREUR : le service « db » de la pile de production n'est pas démarré. », EXIT=1
chemin complet, pile de développement (COMPOSE_FILE=compose.yml)
  → hexamap-<h>.dump            26 118 665 o
  → hexamap-<h>-blasons.tar.gz 251 606 690 o
  → hexamap-<h>-importstatus.tar.gz      424 o
```

Les artefacts ont été supprimés après vérification, et `backups/` est entré dans `.gitignore` :
le script écrit par défaut dans le dépôt, une sauvegarde n'a rien à y faire.

**Ce qui n'a pas été exécuté.** Aucun exercice de restauration : il exige de créer une base de
travail, et la procédure est écrite (`05-deploiement.md` §3) sans avoir été jouée. Aucune
vérification d'A3 sur un hôte réel : il n'y a pas de mandataire sur cette machine.

**Portée** : `docker-compose.prod.yml`, `apps/api/src/auth.ts`, `apps/api/src/env.ts`,
`scripts/backup.sh` (nouveau), `.docs/05-deploiement.md` (nouveau), `.env.example`, `.gitignore`,
`ROADMAP.md` §2.A et §4, ce fichier. Aucune migration, aucun changement de schéma, aucun contrat
d'API modifié, aucune dépendance nouvelle.

---

# Phase B — La Boutique : planification prête (2026-11-20)

## Statut

- **Phase** : B — La Boutique (Stripe, packs d'écus)
- **État** : planifié ; code métier non commencé
- **Priorité** : P1, **bloqué par le juridique** pour la mise en production
- **Branche** : `chore/phase-b-orchestration` — PR #35, brouillon
- **Exécution** : `./scripts/agents/run-phase-b.sh` (4 vagues, 6 sessions)

## Décisions

- **Prix** : le catalogue des 37 médailles passe de **65 950 à 6 000 écus**. Un catalogue
  complet vaut un `PACK_6000` (44,99 €), pas onze. Aucun historique de `currency_ledger` n'est
  réécrit ; les comptes existants gardent leur solde.
- **Packs** : 500 / 4,99 €, 1 200 / 9,99 €, 2 500 / 19,99 €, 6 000 / 44,99 €, rapport écus/€
  strictement croissant.
- **Graphe** : 300 (économie + catalogue) et 301 (migration `0013_shop`) en parallèle depuis
  `main` ; 302 (checkout + webhook) depuis `agents/boutique-wave-1` ; 303 (remboursements +
  plafond) et 304 (front) en parallèle depuis `agents/boutique-wave-2` ; 305 (QA + e2e + docs)
  depuis `agents/boutique-wave-3`. La branche `agents/boutique-wave-4` remonte vers `main`
  manuellement.
- **Porte** : sans les six variables `STRIPE_*`, le checkout répond `503 SHOP_DISABLED`. Aucune
  clé, aucun paiement réel tant que CGV, rétractation, TVA, consentement parental et DPA ne sont
  pas réglés.

## Journal

### 2026-11-20 — Le runner et les briefs sont prêts

**Ce qui a été fait, sans écrire de code métier.** `scripts/agents/run.sh` accepte `PLAN` et
`WAVE_PREFIX` (défauts inchangés). `scripts/agents/phases-b.tsv` porte les six phases,
`run-phase-b.sh` isole la chaîne en `agents/boutique-wave-*`, et les briefs `300.md` → `305.md`
sont self-contained. Le dry-run valide le graphe et les bases de PR. Le guide
`.docs/sessions/la-boutique/stripe-setup.md` couvre produits, prix, clés, webhook, tests et
passage en live.

**Ce que la revue de prix a mesuré.** À 6 000 écus = 44,99 €, les 65 950 écus de médailles valent
≈ 494 €, et les 6 450 écus d'un compte de test ≈ 48 €. La division par ~11 ramène le catalogue
complet à un pack baleine. Le tableau normatif est dans `prompts/300.md` ; `achievements.ts` sera
modifié par la phase 300, pas par cette PR de planification.

**Vérification** : `bun run ci:check` vert, **268 spécifications / 15 fichiers**. La suite
assert encore 65 950 : c'est l'état d'avant la phase 300, qui passera la spec à 6 000.

---

# Phase A — Pré-déploiement : A1 (asset absent)

## Statut

- **Phase** : A — pré-déploiement, constat A1 de `ROADMAP.md` §2.A
- **État** : Terminé
- **Priorité** : P0 (avant le premier joueur)
- **Mis à jour** : 2026-11-20
- **Branche** : `fix/a1-asset-404`

## Objectif

`GET /assets/nope.js` répondait `200 text/html` : un asset absent de la liste blanche tombait
dans le repli SPA. Un chunk périmé échouait alors en `Unexpected token '<'` derrière un `200`
indiagnosticable. Une extension de la liste blanche désigne un fichier réel : sans fichier, la
réponse est `404 ROUTE_NOT_FOUND`, jamais la coquille.

## Règle retenue

- La garde de forme reste la première : `..`, backslash, chemin absolu, segment vide ou `.`,
  racine système, et extension **hors** liste blanche répondent `404`.
- Une extension **dans** `CONTENT_TYPES` mais sans fichier sous `WEB_DIST_DIR` répond `404`
  JSON, **avant** le repli SPA.
- Un chemin sans extension (`/`, `/cadastre`, `/assemblage`) reste une route cliente : `200`
  `text/html` depuis `index.html`. `/api`, `/api/*`, `/blasons/*` et `/api/auth/*` inchangés.

## Critères d'acceptation

1. [x] `GET /assets/nope.js` répond `404`, `content-type` JSON, corps `{ code: 'ROUTE_NOT_FOUND' }`.
2. [x] Le cas est rouge avant correction — `Expected: 404`, `Received: 200` — et vert après.
3. [x] `/`, `/collection`, `/index.html`, `/sw.js`, `/manifest.webmanifest` et
       `/assets/app-fixture.js` servent toujours leur fichier.
4. [x] `/api/v1/health`, `/api/docs`, `/api/auth/get-session` et `/blasons/x.svg` inchangés.
5. [x] `ci:check` vert.

## Journal

### 2026-11-20 — A1 fermé : l'asset absent cesse de mentir

**Le constat, mesuré.** Le cas rouge a été écrit avant tout changement de `static.ts` et joué
seul : `Expected: 404`, `Received: 200`, sur `/assets/nope.js`. Le défaut n'était pas une
supposition de revue, il était reproductible en une requête.

**La cause.** La liste blanche `CONTENT_TYPES` ne gouvernait que la **branche fichier**
(`if (await file.exists())`) : une extension autorisée dont le fichier manquait sautait le bloc
en silence et atteignait le repli, qui rend `index.html`. La garde de forme, elle, ne refusait
que les extensions **absentes** de la table.

**Le correctif, au plus étroit.** Trois lignes avant le repli : `!isRoot && contentType !==
undefined` ⇒ `404 notFound`. Aucun remaniement du handler, aucune nouvelle branche de service,
la politique de cache et l'ETag intacts. Le commentaire de `CONTENT_TYPES` a été corrigé au
passage : il annonçait qu'une extension absente de la table « retombe sur la coquille SPA »,
alors que la garde de forme la refuse depuis toujours.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun test packages/spec/src/static.spec.ts
  avant : 13 pass, 1 fail — Expected: 404  Received: 200
  après : 14 pass, 0 fail, 36 expect() calls, 1 fichier
```

**Portée** : `apps/api/src/static.ts`, `packages/spec/src/static.spec.ts`, `ROADMAP.md` §2.A,
ce fichier. Aucune migration, aucun schéma, aucun contrat d'API, aucune dépendance nouvelle.

---

# Planification — pré-déploiement, boutique Stripe, L'Assemblage (2026-11-20)

## Statut

- **État** : Planification terminée ; seule la salle de teaser est implémentée
- **Priorité** : P0 (A — avant le premier joueur), P1 (B, C)
- **Branche** : aucune — travail non commité sur `main`
- **Détail** : `ROADMAP.md` §2 (tracks A, B, C)

## Ce qui est fait

1. **Vérification de l'image de production** (`ROADMAP.md` §2.A), dans Docker uniquement :
   image `target: prod` construite (180 Mo, `USER bun`), démarrée avec
   `docker-compose.prod.yml` contre un **volume PostgreSQL 16 vierge**. 12/12 migrations
   appliquées au démarrage, 24 tables, 6 clés de `game_config`, inscription `200`, carnet à
   **6/6**, tirage `503 REFERENCE_DATA_MISSING` **sans consommer la charge**, CORS refusé à une
   origine inconnue, bundle `260 233` → `81 494` (gzip) / `76 664` (brotli), assets `immutable`,
   `index.html` `no-cache`, ETag → `304`, `/api/auth/get-session` non masqué par le repli SPA.
2. **Neuf constats** A1 → A9 consignés dans `ROADMAP.md` §2.A, aucun corrigé.
   Le seul qui soit un défaut à spécifier d'abord est **A1** : une ressource versionnée absente
   renvoie `200 text/html` (`/assets/nope.js`), donc un chunk périmé échoue en
   `Unexpected token '<'` au lieu d'un `404`.
3. **La check-list d'hébergement** (`ROADMAP.md` §2.A.2), indépendante du prestataire :
   calcul et image (x86_64 ou `--platform linux/amd64`), persistance, origine unique et TLS,
   secrets, exploitation (sauvegarde, rotation des journaux, sonde), produit et légal.
4. **Le plan Stripe** (`ROADMAP.md` §2.B) : quatre packs d'écus, Checkout hébergé, webhook signé,
   idempotence portée par la base, remboursements, plafond quotidien, tests sans réseau.
5. **Le contrat de données corrigé** : `.docs/02-database.md` §4.6 — l'unicité de
   `PURCHASE:<ref>` ne peut pas être une vérification avant insertion ; l'index partiel
   `currency_ledger_purchase_uniq` est documenté, et `PURCHASE_REFUND:<ref>` entre dans la liste
   fermée des motifs.
6. **La salle `L'Assemblage`** (`/assemblage`), teaser de la V2 : contenu, module de tracé pur,
   entrée dans `SECONDARY_NAV`, titre dans `SALON_TITLES`, un cas Playwright. `ci:check` vert,
   **267 spécifications / 15 fichiers**.

## Ce qui reste à faire

| Point | Premier pas | État |
| :--- | :--- | :--- |
| A — pré-déploiement | **A1** : une spec rouge dans `static.spec.ts`, puis la garde d'extension dans `static.ts` | À faire |
| A — hébergement | Choisir le prestataire, puis parcourir `ROADMAP.md` §2.A.2 | À faire |
| B — boutique | **30.1** : migration de l'index unique, avant toute route de paiement | À faire, bloqué par le juridique |
| C — carte de France | **31.1** : chemins précalculés à l'import (`path_d`) | À faire |

## Journal

### 2026-11-20 — Trois chantiers cadrés, un seul entamé

**Ce qui a été mesuré, pas supposé.** La vérification de production a été jouée sur un
référentiel vide, avec un `postgres:16-alpine` neuf et un volume anonyme : c'est la seule
configuration qui prouve quelque chose, la base de développement portant déjà les données. Deux
comportements ont été observés qui n'étaient documentés nulle part : un tirage impossible
**rend** la charge (la transaction annule la dépense), et le repli SPA attrape les chemins portant
une extension, ce qui est A1.

**Ce qui a été tu volontairement.** Aucun pack n'est implémenté, aucune migration d'index n'est
écrite, aucun chemin de carte n'est précalculé : la demande était de cadrer, et chaque point
s'ouvrira dans une session neuve. Le teaser est la seule exception, parce qu'il devait être
visible.

**Portée** : `ROADMAP.md`, `.docs/02-database.md` §4.6 et §4.1 (liste des motifs),
`.docs/03-active-task.md`, `apps/web` (quatre fichiers) et `packages/e2e/tests/mobile.spec.ts`.
Aucune migration, aucune dépendance nouvelle, `packages/spec`, `packages/db`, `packages/shared`
et `apps/api` intacts. Aucun commit.

---

# Maintenance — migrations rejouables (2026-11-20)

## Statut

- **État** : Terminé
- **Priorité** : P0
- **Mis à jour** : 2026-11-20
- **Branche** : `fix/migrations-rejouables`

## Objectif

La base de développement portait `0011_achievements` exécutée **avant** `0009_scratch_charges` et
`0010_friendships`, qui n'existaient pas encore sur `main`. Kysely refuse alors la séquence :
« expected previously executed migration 0011_achievements to be at index 8 but
0009_scratch_charges was found in its place ». Tous les `up` deviennent **rejouables** : la table
`kysely_migration` peut être supprimée et l'ensemble rejoué sans erreur ni perte de données.

## Étapes

- [x] `0007`, `0008` : colonnes ajoutées en SQL `add column if not exists` — Kysely 0.29
      n'expose pas `ifNotExists()` sur `alterTable().addColumn()`.
- [x] `0009` : `create table if not exists`, `drop table if exists`.
- [x] `0010`, `0011` : `ifNotExists()` ajouté aux index qui en manquaient.
- [x] `0012` : `ifNotExists()` sur `user_profiles`.
- [x] `.docs/02-database.md` §1 règle 8 et §8 étape 8 : la rejouabilité devient une règle.

## Journal

### 2026-11-20 — La séquence de migrations redevient valide

**La cause.** Deux branches de phase ont été exécutées directement sur la base de développement
avant leur fusion. `0011_achievements` y a été appliquée seule, puis `main` a introduit `0009` et
`0010`, qui s'intercalent alphabétiquement avant elle. Kysely vérifie que l'historique exécuté est
un préfixe de la liste des fichiers : il refuse, non parce que le SQL échouerait, mais parce que
l'ordre enregistré ne peut plus être reproduit.

**Le remède.** Les migrations ne sont plus seulement idempotentes par endroits : chaque `up` est
rejouable. La table de suivi est supprimée, les douze migrations sont rejouées, puis rejouées une
seconde fois pour prouver la stabilité.

**Ce que la reprise a réellement fait.** Aucune ligne existante n'a disparu : `user` 236,
`user_cards` 337, `tickets` 86, `commune_odonymes` 2 178 763, `user_achievements` 11, toutes
identiques avant et après. `game_config` passe de 1 à 6 clés : `0009` sème les cinq clés exigées
au démarrage, `on conflict do nothing` préserve la valeur déjà présente. Les tables nouvelles
(`user_scratch_charges`, `friendships`, `blocks`, `user_profiles`) sont créées vides. `0012`
dédoublonne les pseudos avant l'index unique — 237 comptes de test renommés `…-<rang>`, aucun
compte supprimé — puis `user_pseudo_lower_idx` est créé.

**Vérification (Docker uniquement)**
```
docker compose exec db pg_dump -Fc → /tmp/opencode/hexamap-dev-20261120-142232.dump (25 Mo)
drop table kysely_migration; drop table kysely_migration_lock;
docker compose --profile tools run --rm dev bun run db:migrate   # 12/12 appliquées
docker compose --profile tools run --rm dev bun run db:migrate   # rejoué après un second drop, 12/12
  comptes de lignes identiques, 0 doublon de pseudo, 12 migrations enregistrées
docker compose --profile tools run --rm dev bun run ci:check
  ✓ Lint ✓ Typecheck ✓ Base de données ✓ Spécifications — 267 pass, 15 fichiers
```

**Portée** : six migrations, `.docs/02-database.md`, ce fichier. Aucune donnée supprimée ; la
sauvegarde reste dans `/tmp/opencode/`. Aucun commit.

---

# Phase 26 — Le Carnet (charges de grattage)

## Statut

- **Phase** : 26 — Le Carnet (charges de grattage)
- **État** : Contrat de données figé — implémentation non commencée
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/phase-26-le-carnet` (à créer)

---

## Contrat déjà figé (2026-11-19)

La phase 26 ne commence pas par une découverte : le contrat est écrit et fait foi.

- `.docs/01-architecture.md` **§2.6** porte les quatre règles du carnet (limite sur la
  génération, solde dérivé, transaction unique, absence de sondage) et la formule normative qui
  conserve le reste fractionnaire.
- `.docs/01-architecture.md` **§2.8** nomme la monnaie (**écu**), **§2.9** fixe les règles des
  amis et de la vitrine, et **§4.1** étend le serveur autoritaire au carnet, aux médailles et à
  la monnaie.
- `.docs/02-database.md` **§4.7** porte `user_scratch_charges`, **§4.1** les six clés de
  `game_config`, **§7.1** les invariants, **§6** les types Kysely. Statut **Contrat** : le DDL
  est écrit, aucune migration ne l'a appliqué.

Toute divergence pendant l'implémentation commence par une modification de ces deux documents.

## Objectif

Un compte ne génère pas un ticket à la demande : il **dépense une charge**. Plafond 6, une
charge toutes les 30 minutes, régénération suspendue au plafond, compte neuf au plafond. Le
ticket reste unique et actif : `tickets_one_active_per_user` n'est **pas** touché.

## Étapes

### 1. Spec-first — cas rouges
- [ ] `packages/spec/src/charges.spec.ts` : la formule dérivée, le reste fractionnaire conservé
      (deux lectures successives ne « volent » pas de minutes), le figeage au plafond,
      l'armement du compte à rebours à la dépense depuis le plafond, `nextChargeAt` nul au
      plafond, `SCRATCH_CHARGE_CAP` lu depuis `game_config` (un plafond à 8 fonctionne sans
      changement de code), et le refus `409 NO_CHARGE_LEFT` quand le carnet est vide.
- [ ] Cas d'intégration : deux générations concurrentes avec une seule charge restante →
      une seule réussit (vrai PostgreSQL, schéma isolé).

### 2. Migration
- [ ] `packages/db/migrations/0009_scratch_charges.ts` : `user_scratch_charges` exactement comme
      `.docs/02-database.md` §4.7, **sans** borne haute dans le `CHECK`.
- [ ] `packages/db/src/migrator.ts` : import + clé `'0009_scratch_charges'`.
- [ ] `packages/db/src/schema.ts` : `UserScratchChargeTable` et l'entrée `Database`.
- [ ] Semis des six clés de `game_config` (§4.1), avec erreur explicite si une clé manque.
- [ ] Statut de la table passé à **Migrée** dans `.docs/02-database.md` §2.

### 3. Service
- [ ] `apps/api/src/services/charges.ts` : lecture dérivée, `INSERT … ON CONFLICT DO NOTHING`
      paresseux, `SELECT … FOR UPDATE`, dépense, `nextChargeAt`.
- [ ] Un seul propriétaire de la formule : aucune copie dans la route, aucune dans le front.

### 4. API
- [ ] `GET /api/v1/charges` → `{ charges, cap, nextChargeAt, regenMs }`, schéma `response`
      TypeBox obligatoire (il alimente Eden Treaty).
- [ ] La génération de ticket consomme une charge dans **sa** transaction ; `409 NO_CHARGE_LEFT`
      avec un message français.

### 5. Front
- [ ] Le Relevé affiche le carnet (six points) et le compte à rebours, alimenté par
      `charges` + `nextChargeAt`, remis à zéro localement et resynchronisé à chaque mutation.
      Aucun `setInterval` de sondage vers `/charges`.

### 6. Preuve
- [ ] `docker compose --profile tools run --rm dev bun run ci:check` vert.
- [ ] Banc E2E : le carnet se vide, le compte à rebours s'affiche, le bouton se désarme à zéro.

## Critères d'acceptation

1. [ ] Un compte neuf dispose de `SCRATCH_START_CHARGES` charges, au plafond.
2. [ ] Une charge se régénère toutes les `SCRATCH_REGEN_MS` et le solde est **dérivé** :
       aucun compteur incrémenté par une requête.
3. [ ] Le plafond est lu dans `game_config` : le passer à 8 ne demande aucune migration.
4. [ ] Deux lectures consécutives ne perdent aucune minute vers la charge suivante.
5. [ ] Au plafond, la régénération est suspendue et `nextChargeAt` vaut `null`.
6. [ ] Deux générations concurrentes avec une charge restante : une seule passe.
7. [ ] `tickets_one_active_per_user` et l'unicité du ticket actif sont intacts.
8. [ ] Aucun sondage : `/charges` n'est pas appelé en boucle, aucun solde en cache du worker.

## Journal

### 2026-11-19 — Contrat de l'économie figé, implémentation non commencée

**Ce qui a été décidé et écrit, pas codé.** Les phases 26 à 30 sont planifiées dans
`ROADMAP.md` §2, et le contrat de données des trois premières est figé dans les deux documents
de mémoire : `user_scratch_charges` (§4.7), `user_achievements` (§4.8), `friendships`, `blocks`,
`user_profiles` et l'index `user_pseudo_lower_idx` (§4.9), toutes au statut **Contrat**.

**Trois faits vérifiés qui ont changé le contrat.**

1. `tickets_one_active_per_user` est un index unique partiel sur `status = 'ACTIVE'` : stocker
   six tickets aurait exigé de le supprimer. Le carnet banke donc des **charges**, pas des
   tickets, et l'invariant du ticket unique survit.
2. L'inscription ne passe par **aucun** `databaseHooks` Better Auth — `user.currency` tombe à 0
   par défaut de colonne, et aucune ligne annexe n'est créée. La ligne de charges est donc créée
   **paresseusement** (`ON CONFLICT DO NOTHING`) et non à l'inscription.
3. `currency_ledger` n'a aujourd'hui que deux motifs écrits, `MARKET_BUY` et `MARKET_SELL`
   (`apps/api/src/routes/market.ts:443`). La liste fermée du §4.6 les reprend tels quels et
   ajoute `ACHIEVEMENT:<key>` et `PURCHASE:<provider_ref>`.

**Deux pièges documentés avant d'être rencontrés.** Avancer `last_regen_at` de `g × regen` et
non jusqu'à `now` : sinon chaque lecture avale la fraction de minute en cours et le carnet
dérive. Et ne pas écrire le plafond dans un `CHECK` : un réglage de jeu deviendrait une
migration.

**Portée** : `ROADMAP.md`, `.docs/01-architecture.md` (§2.6, §2.8, §2.9, §4.1),
`.docs/02-database.md` (§2, §4.1, §4.6 à §4.9, §6, §7.1), ce fichier. Aucune migration, aucun
fichier de code, aucun commit.

---

# Phase 25 — Les encoches latérales

## Statut

- **Phase** : 25 — Les encoches latérales (insets de zone sûre)
- **État** : Terminé
- **Priorité** : P3
- **Mis à jour** : 2026-11-19
- **Branche** : `chore/polish-p2-p3`

---

## Objectif

Les six usages d'`env()` du dépôt traitaient tous `top` ou `bottom` : en **paysage**, sur un
appareil à encoche, le rail, l'en-tête, la barre basse, la feuille des salles secondaires et
l'invitation de mise à jour passaient sous la découpe. `safe-area-inset-left` et
`-right` n'existaient **nulle part**. À domaine, schéma et contrats d'API constants.

## Étapes

### 1. Spec-first — un cas rouge
- [x] `packages/e2e/tests/pwa.spec.ts`, cas 7 « les marges de zone sûre sont appliquées » :
      deux assertions ajoutées sur `safe-area-inset-left` et `safe-area-inset-right`.
- [x] Lancé avant correction : `1 failed`, sur
      « La marge gauche de zone sûre est compilée ».

### 2. La gouttière du contenu
- [x] `apps/web/src/styles.css` : utilitaire `.gutter-safe` dans `@layer utilities` —
      `padding-inline: max(<gouttière>, env(safe-area-inset-*))`, 20 px en base et 40 px à
      partir de `48rem`.
- [x] `app-shell.tsx` : `main` et `footer` quittent `px-5 md:px-10` pour `gutter-safe`.

### 3. Rail, barres, feuille, invitation
- [x] `sidebar.tsx` : `pl-[env(safe-area-inset-left)]` sur l'`<aside>`.
- [x] `app-shell.tsx` : `md:pl-[calc(232px+env(safe-area-inset-left))]` sur le conteneur de
      contenu, sans quoi le rail décalé recouvre `main` ; en-tête mobile en
      `pl-[max(1rem,…left)] pr-[max(1rem,…right)]`.
- [x] `bottom-tab-bar.tsx` : `pl`/`pr` d'encoche sur le `<nav>`.
- [x] `more-sheet.tsx` : `p-5` remplacé par `pt-5` + `pl`/`pr` en `max()`, `pb` inchangé.
- [x] `pwa-update-prompt.tsx` : `inset-x-4` remplacé par `left`/`right` en `max()`, avec
      `md:left-auto` pour conserver le placement de bureau.

### 4. Preuve
- [x] Cas 7 vert sur le projet `pwa`.
- [x] Banc complet : 58 tests, 55 passés, 3 ignorés, aucun flaky.
- [x] `ci:check` vert — 159 spécifications, 11 fichiers.

## Critères d'acceptation

1. [x] `safe-area-inset-left` et `safe-area-inset-right` sont compilés dans la feuille servie.
2. [x] `viewport-fit=cover` reste présent dans `index.html`.
3. [x] Le cas est rouge avant correction et vert après.
4. [x] Le portrait et le bureau sont inchangés : `env()` y vaut `0`, donc chaque `max()`
       rend la gouttière d'origine à l'identique.
5. [x] Banc complet 58 / 55 / 3, `ci:check` 159 spécifications, aucun flaky.
6. [x] Aucune migration, aucun schéma, aucun contrat d'API, aucune dépendance nouvelle.

## Journal

### 2026-11-19 — Phase 25 exécutée : le paysage cesse de rogner

**Le constat, vérifié et non supposé.** Un `grep` sur tout le dépôt : zéro occurrence de
`safe-area-inset-left` ou `-right`, six occurrences de `top`/`bottom`. Le ROADMAP disait
« five `env()` uses » ; il y en a six, la sixième étant le `top-[calc(3.5rem+…)]` de la
barre de filtres du Cadastre.

**Pourquoi `max()` et non deux classes.** Écrire `pl-[env(…)]` à côté d'un `px-5` existant
dépend de l'ordre de tri de Tailwind : `px-5` est un raccourci **logique**, `pl-*` un
longhand **physique**, et rien ne garantit lequel gagne. Une déclaration unique en `max()`
supprime la question. Elle a un second mérite : quand `env()` vaut `0`, `max(1.25rem, 0)`
rend `1.25rem` — la gouttière d'origine, au pixel près, sans branche conditionnelle.

**Un utilitaire plutôt que douze classes.** `main` et `footer` partageaient exactement
`px-5 md:px-10` : c'est le seul cas où une classe commune se justifie. Les autres endroits
sont ponctuels et restent en valeurs arbitraires inline, à la manière du dépôt.

**Un défaut assumé, consigné.** La barre de filtres collante de `collection.tsx` déborde de
`main` par `-mx-5 md:-mx-10`. Sur un écran en paysage à encoche, la gouttière de `main`
s'élargit mais la barre déborde toujours de 20 px : elle paraît donc légèrement en retrait,
**sans jamais rogner de texte**. Réparer cela demanderait un second utilitaire négatif
(`min(-1.25rem, calc(env(…) * -1))`) pour un cas d'affichage marginal — non retenu.

**Ce que la preuve ne prouve pas.** `env()` vaut toujours `0` sous Playwright. Le cas 7 est
donc **structurel** : il établit que les déclarations survivent à la compilation et que
`viewport-fit=cover` est là — il n'établit pas que la géométrie est juste. La vérification
visuelle en paysage sur un appareil à encoche **reste à faire** ; elle n'a pas été faite ici.

**Vérification (Docker uniquement)**
```
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/pwa.spec.ts --project=pwa -g "marges de zone"
  avant correction : 1 failed — La marge gauche de zone sûre est compilée

docker compose --profile tools run --rm dev bun run ci:check
  ✓ 1/4 Lint  ✓ 2/4 Typecheck  ✓ 3/4 Base de données  ✓ 4/4 Spécifications
  159 pass, 0 fail, 811 expect() calls, Ran 159 tests across 11 files

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  58 tests, 55 passed, 3 skipped, aucun flaky
```

**Les trois ignorés, tous par construction** : le multiplicateur de la plaque
(`design-system.spec.ts`, ignoré depuis la phase 14) et le double-appui sur les deux projets
tactiles (parké en phase 24). `58 = 56 + 2` : la phase 23 comptait 56 tests et 53 passés,
plus ses deux cas de tiroir.

**Le compte d'`expect()` n'est pas un invariant.** Deux passages consécutifs, arbre
identique, ont rendu **811** puis **815** assertions pour 159 tests et 11 fichiers : les
assertions vivent parfois dans une boucle sur le référentiel. Les chiffres stables sont
**159 spécifications** et **11 fichiers** — constat déjà consigné aux phases 21 et 22.

**Portée** : aucune migration, aucun schéma, aucun contrat d'API, aucune dépendance nouvelle,
`packages/spec`, `packages/db` et `packages/shared` intacts. Aucun commit.

---
---

# Historique — Phase 24 — Le mode d'emploi (README PWA)

## Statut

- **Phase** : 24 — Le mode d'emploi (README PWA)
- **État** : Terminé
- **Priorité** : P2
- **Mis à jour** : 2026-11-19
- **Branche** : `chore/polish-p2-p3`

---

## Objectif

`README.md` documentait l'installation d'Hexamap nulle part. Les seuls faits PWA vivaient
**dans la section Playwright** — un paragraphe sur le contexte sécurisé et une demi-ligne
citant `pwa.spec.ts` —, et le mot « manifeste » n'y apparaissait jamais. Le ROADMAP
demandait une section : installation, hors-ligne, et la règle « les tickets et les soldes ne
sont jamais mis en cache » avec la raison du `NetworkOnly` par méthode. Documentation pure :
aucune ligne de code.

## Étapes

### 1. La section
- [x] `README.md` : `## Installation (PWA)` insérée entre « Déploiement (production) » et
      « Tests de bout en bout (Playwright) » — l'installation découle du build de production,
      qui est la seule origine locale qui la permette.
- [x] Cinq sous-sections : le tableau manifeste / icônes / service worker / preuve ;
      « Installer » (la condition de contexte sécurisé) ; « Hors ligne » (préache de la
      coquille, `navigateFallback`) ; « Ce qui n'est jamais mis en cache » (tableau des cinq
      méthodes) ; « Mettre à jour » (`skipWaiting: false`).
- [x] §Tests de bout en bout : le paragraphe du contexte sécurisé réduit à sa raison
      mécanique, avec renvoi à la nouvelle section.

### 2. Ce qui a été vérifié avant d'écrire
- [x] `apps/web/vite.config.ts` : les cinq `NetworkOnly`, `manifest: false`,
      `StaleWhileRevalidate` (200 entrées, 30 jours), `skipWaiting`/`clientsClaim` à `false`,
      `devOptions.enabled: false` — chaque affirmation de la section vient du fichier, pas
      de la mémoire.
- [x] `apps/web/index.html` : `viewport-fit=cover` ligne 5, `theme-color` `#0c1210`.

### 3. La mémoire
- [x] `ROADMAP.md` §2 : l'entrée P2 disparaît, « install from the dev server » est absorbé
      par la section README, et les trois items restants passent en « Parked » avec leur
      raison.
- [x] `ROADMAP.md` §4 : la ligne des specs `Plan §5.6` passe de `158 / 0` à `159 / 0`.

## Critères d'acceptation

1. [x] Le mot « manifeste » et l'expression « contexte sécurisé » sont expliqués dans une
       section dédiée, plus seulement dans la section Playwright.
2. [x] Le tableau des cinq méthodes HTTP est présent, avec la raison du découpage.
3. [x] La règle « tickets et soldes jamais mis en cache » est énoncée explicitement.
4. [x] L'installation sur une IP LAN en HTTP est déclarée impossible, et `:8080` déclarée
       possible.
5. [x] Aucun chiffre de build recopié : pas de « 46 entrées de précache », qui change à
       chaque build.
6. [x] Aucun fichier de code modifié par cette phase.

## Journal

### 2026-11-19 — Phase 24 exécutée : le mode d'emploi

**Ce que la section remplace.** La section Playwright portait, seule, l'explication du
contexte sécurisé. C'était le mauvais endroit : elle répondait à « pourquoi le banc est en
HTTPS », alors que la question du lecteur est « pourquoi le bouton Installer n'apparaît
pas ». La nouvelle section porte la réponse, et Playwright ne garde que sa raison mécanique.

**Le seul chiffre volontairement absent.** La phase 17 consignait « 46 entrées de
précache ». Ce nombre change à chaque build dès qu'un chunk apparaît : l'écrire dans le
README produirait une phrase fausse au premier commit de code. La section décrit donc *ce
qui* est précaché, jamais *combien*.

**Le lien avec « install from the dev server ».** L'entrée du ROADMAP n'était pas un
travail : `devOptions.enabled: false` est un choix, et il n'y avait qu'à l'écrire. La
section le fait en une phrase, ce qui ferme l'entrée sans toucher au code.

**La découverte qui a réorganisé le ROADMAP.** En cherchant à écrire pourquoi le double-appui
ne peut pas être testé, la cause exacte est apparue : `apps/api/src/auth.ts` donne
`currency: 0` à l'inscription, et `market.ts` est le **seul** écrivain de `currency_ledger`.
Aucun compte ne peut donc payer, jamais. La section « Known gap — the market has no faucet »
a été ajoutée à `ROADMAP.md` §2 et les trois items restants sont passés en « Parked » avec
leur raison, plutôt que supprimés en silence.

**Vérification** : documentation seule. `ci:check` reste vert (159 spécifications) et ne
prouve rien sur ce contenu ; la vérification réelle est le recoupement ligne à ligne avec
`vite.config.ts` et `index.html`, consigné à l'étape 2.

**Portée** : `README.md`, `ROADMAP.md`, ce fichier. Aucun fichier de code. Aucun commit.

---

# Historique — Phase 23 — Les lignes du tiroir (BUG-008)

## Statut

- **Phase** : 23 — Les lignes du tiroir (BUG-008)
- **État** : Terminé
- **Priorité** : P2
- **Mis à jour** : 2026-11-19
- **Branche** : `fix/bug-008-tiroir-lignes`

---

## Objectif

Dans le tiroir de sélection de La Planche, une ligne déclarait sa hauteur (`h-16`, 64 px) tandis
que sa planche la tenait de sa largeur (`w-14`, `decorative`, donc `aspect-[4/5]` : 70 px), et le
virtualiseur recevait 64 px en estimation comme en mesure : deux planches voisines se recouvraient
de 6 px. La ligne ne déclare plus sa hauteur, elle est dimensionnée par sa planche plus 16 px de
`py-2`, et le pas du virtualiseur suit la mesure. À domaine et contrats d'API constants : aucune
migration, aucune dépendance nouvelle.

## Étapes

### 1. Spec-first — un cas rouge
- [x] `packages/e2e/tests/mobile.spec.ts` : « mobile — deux planches du tiroir ne se recouvrent
      pas », joué sur les deux projets tactiles, avec l'aide `measureDrawerRows`
      (`button[data-index]` et son `article.exhibit`).
- [x] Lancé sur `Pixel 7` contre l'image d'avant correction : rouge, `Expected: >= 74,
      Received: 64`.

### 2. La ligne
- [x] `apps/web/src/routes/tableau.tsx` : `h-16` retiré, `py-2` ajouté — la ligne reçoit sa
      hauteur de son contenu.
- [x] `DRAWER_ROW_ESTIMATE = 86` déclarée au-dessus de `CardDrawer`, consommée par
      `estimateSize`, documentée comme une estimation d'avant-mesure qui doit valoir la mesure.
- [x] `items-center`, `measureElement`, `data-index`, `overscan: 8`, `w-14`, `aspect-[4/5]` et
      `transition-colors` inchangés ; aucun `transition-all`.

### 3. La preuve et la mémoire
- [x] `mobile.spec.ts` vert sur les deux projets tactiles ; banc complet 58 tests, 56 passés,
      2 ignorés, aucun flaky.
- [x] `.docs/04-bugs.md` ferme BUG-008 ; `.docs/01-architecture.md` §4.9 porte la règle ;
      `ROADMAP.md` §2 perd son entrée.
- [x] Aucune migration, aucun changement de schéma ni de contrat d'API, `packages/spec` intact.

## Critères d'acceptation

1. [x] Deux planches consécutives du tiroir ne se recouvrent plus : le bas de l'une précède le
       haut de l'autre.
2. [x] L'écart vertical entre deux planches est compris entre 4 et 32 px.
3. [x] La ligne mesure au moins 44 px (cible tactile).
4. [x] Le pas du virtualiseur est supérieur ou égal à la hauteur mesurée de la ligne.
5. [x] `aspect-[4/5]`, `w-14`, `measureElement` et `data-index` intacts ; aucun `transition-all`.
6. [x] Le cas est rouge sur le code d'avant correction et vert après.
7. [x] `ci:check` vert — 159 spécifications, 11 fichiers — et banc complet sans flaky.
8. [x] Aucune migration, aucun schéma, aucune dépendance nouvelle.

## Journal

### 2026-11-19 — Phase 23 exécutée : les lignes du tiroir reprennent leur planche

**Le constat.** Ouvrir un emplacement de La Planche montrait des planches collées : `h-16`
(64 px) déclarait la hauteur d'une ligne dont la planche, `w-14` en `aspect-[4/5]`, mesurait
70 px. `items-center` la centrait, elle débordait de 3 px en haut et en bas, et la ligne suivante
commençant 64 px plus bas, **deux planches voisines se recouvraient de 6 px**. `measureElement`
mesurait le bouton — dont la hauteur était imposée — donc le virtualiseur ne pouvait pas
découvrir les 70 px.

**Ce que la fiche appelait un écart de mesures était un doublon.** La hauteur de ligne était
*déclarée*, la hauteur de planche *dérivée de sa largeur* : deux mesures indépendantes, et c'est
celle qui mentait qui était mesurée. Réaligner les deux nombres (`h-[76px]` +
`estimateSize: () => 76`) aurait corrigé l'occurrence en laissant la classe de défaut intacte,
pour 6 px de respiration seulement. La ligne ne déclare donc plus sa hauteur : elle reçoit celle
de son contenu, et `estimateSize` ne sert plus qu'à l'estimation d'avant-mesure.

**Le prix assumé.** 86 px au lieu de 64 : environ sept lignes visibles au lieu de huit dans un
tiroir de 76 vh. L'objet de la salle reste lisible, ce qui est le sujet de la fiche.

**Deux observations de banc.** Le compte E2E ne possède pas forcément les quatre catégories — le
run mesuré comptait 49 cartes et zéro région : le cas parcourt donc les quatre emplacements et
tolère un tiroir vide, au lieu de supposer seize cartes réparties sur quatre catégories. Et un
run du banc a rendu `/collection` sur la page de connexion, session non résolue ; le cas est hors
du périmètre du tiroir et le run complet suivant a été vert sans flaky. Il reste une observation,
pas une régression corrigée.

**Vérification (Docker uniquement)**
```
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/mobile.spec.ts --project="Pixel 7" -g "deux planches du tiroir"
  avant correction : 1 failed — Expected: >= 74  Received: 64

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  58 tests, 56 passed, 2 skipped, aucun flaky

docker compose --profile tools run --rm dev bun run ci:check
  1/4 Lint  2/4 Typecheck  3/4 Base de données  4/4 Spécifications
  159 pass, 0 fail, 808 expect() calls, 11 fichiers
```

**Le compte d'`expect()` n'est pas un invariant.** 808 assertions pour 159 tests et 11 fichiers :
comme consigné aux phases 20 et 21, la mesure fluctue d'une exécution à l'autre, parce que
certaines assertions vivent dans une boucle sur le référentiel. Les chiffres stables sont **159
spécifications** et **11 fichiers**.

**Portée** : aucune migration, aucun changement de schéma ni de contrat d'API, aucune dépendance
nouvelle, `packages/spec`, `packages/db` et `packages/shared` intacts. Aucun commit.

---

# Historique — Phase 22 — Les Planches lisibles (BUG-006)

## Statut

- **Phase** : 22 — Les Planches lisibles (BUG-006)
- **État** : Terminé
- **Priorité** : P2
- **Mis à jour** : 2026-11-19
- **Branche** : `fix/bug-006-plates-illegibles`

---

## Objectif

À 390 px, une planche doit rester une planche. La case grattée rend la carte **entière**, plus la
variante `decorative` : la gravure porte elle-même son en-tête, son nom, son sceau de rareté et son
score, et c'est la largeur de la case qui la dimensionne. Un bandeau de 16 px, au-dessus d'elle et
dans la case, garde `Jumelé` et la distance de pas hors de l'illustration. Le registre du
Cadastre agrandit sa planche au lieu de la comprimer, et la charge utile de révélation gagne le
blason que la case ne transmettait pas. À domaine, schéma et contrats d'API constants : aucune
migration, aucune dépendance nouvelle.

---

## Étapes

### 1. Le blason dans le contrat
- [x] Le contrat de la charge utile de révélation est verrouillé avant toute implémentation :
      `maskedCardSchema` porte déjà `refCode`, la phase constate que les deux constructeurs ne
      remplissent ni `blasonUrl` ni `blasonCredit`.
- [x] Le cas de spécification est écrit rouge d'abord, dans `packages/spec`, sur la forme de la
      charge utile — le repli `blason_url ?? contour_url` devient une propriété du contrat, pas
      une convention de chaque gabarit.

### 2. Le blason dans la réponse
- [x] Le repli `blason_url ?? contour_url` quitte ses trois copies en ligne de
      `apps/api/src/services/draw.ts` pour une aide unique, `blasonOf`, partagée par
      `resolveCardAssets` et `resolveCardMeta`.
- [x] Les deux constructeurs remplissent la charge utile : `routes/tickets.ts` pour la réponse de
      grattage, `loadMaskedTicket` de `services/ticket.ts` pour la lecture persistée. Un champ
      ajouté à `maskedCardSchema` est produit par les deux, jamais par un seul.

### 3. La case révélée
- [x] `components/revealed-cell.tsx` rend la planche **entière**, plus la variante `decorative` :
      en-tête, nom, pied, `RaritySeal` et score sont lus sur la carte, comme au Cadastre. Elle est
      posée en `h-auto w-full` dans un conteneur `flex-1` : c'est la largeur de la case qui la
      dimensionne.
- [x] Un **bandeau de 16 px** (`h-4`) surmonte la planche, à l'intérieur de la case : marque
      `Jumelé` à gauche sur les cases `TWIN`, distance de pas à droite, les deux en
      `text-[10px]`. Rien ne recouvre plus la gravure.
- [x] La grille du ticket **reste `grid-cols-4` à toute largeur** : quatre colonnes sont la
      géométrie du domaine (`index = ligne * 4 + colonne`), dont dépend la distance de pas
      annoncée par la pastille. Ce sont les cases qui gagnent de la hauteur, pas la grille qui perd
      une colonne : `ScratchCell`, `LockedCell`, case révélée et placeholders de chargement
      partagent `aspect-[3/5]` — aucune ligne irrégulière.
- [x] À la demande de l'utilisateur, la ligne « Bordereau <id> » et l'astuce clavier
      (« sélectionnez une case et appuyez sur Entrée ou Espace pour la révéler ») quittent la salle
      du ticket : la promesse ne tenait pas sur téléphone. Le compteur de coups en quatre points
      reste, désormais aligné à droite ; le gestionnaire `onKeyDown` et l'anneau `focus-visible`
      restent aussi, parce que `packages/e2e/global-setup.ts` gratte ses fixtures par `focus()`
      puis `press('Enter')`.

### 4. Le registre lisible
- [x] Le Cadastre passe sa planche de 84/96 px à **120/140 px**, sa première piste de grille de 96
      à 140 px, et sa foulée de virtualiseur de 152/142 à **220/192** — `measureElement` et
      l'estimation s'accordent.
- [x] `flex-wrap` sur la rangée de pastilles et étiquette remontée de `text-[9px]` à `text-[10px]`,
      deux corrections imposées par le banc (voir le journal).
- [x] La Rue garde son absence d'image : `ref_odonymes` n'a aucune colonne de blason,
      `resolveCardAssets` rend `null` pour `RUE`, et la légende porte déjà l'identité.

### 5. La preuve et la mémoire
- [x] `packages/e2e/tests/mobile.spec.ts` : `mobile — une case révélée affiche nom, rareté et score
      sans chevauchement` et `mobile — le registre montre une planche lisible`, joués sur les deux
      projets tactiles, chacun attachant une capture (`case-revelee-390.png`, `registre-390.png`).
- [x] `.docs/04-bugs.md` ferme BUG-006, `.docs/01-architecture.md` §4.9 porte la règle
      décorative-et-légende, `ROADMAP.md` §2 perd son entrée.
- [x] `.docs/02-database.md` et `packages/db/migrations/` restent intacts : la charge utile est
      additive, aucune colonne, aucune table, aucune migration.

---

## Critères d'acceptation

1. [x] La planche révélée garde sa proportion de carte à 390 px — `hauteur / largeur` à 0,06 près
       de `7 / 5` — et son nom, son sceau de rareté et son score restent à l'intérieur de la case.
2. [x] Aucun texte visible de la case ne descend sous 10 px.
3. [x] À 390 px, le registre du Cadastre montre une planche d'au moins **120 px**, de rapport 7/5 à
       0,05 près, et la page ne défile pas horizontalement.
4. [x] Les trois sortes de cases partagent `aspect-[3/5]` : aucune ligne irrégulière dans la grille.
5. [x] Le tableau affiché reste **4 × 4** à toute largeur — 16 cases, 4 colonnes distinctes, 4 lignes
       distinctes — verrouillé par `mobile.spec.ts` : « La grille affichée doit rester 4 × 4, sinon
       la distance à la pépite ne correspond plus à ce que le joueur voit. »
6. [x] La charge utile de révélation porte `blasonUrl` et `blasonCredit`, produits par les deux
       constructeurs, et le repli `blason_url ?? contour_url` n'a qu'un propriétaire, `blasonOf`.
7. [x] `mobile.spec.ts` vert sur les deux projets tactiles ; banc complet : **56 tests, 53 passés,
       3 ignorés**, aucun flaky.
8. [x] `ci:check` vert — `1/4 Lint`, `2/4 Typecheck`, `3/4 Base de données`, `4/4 Spécifications`,
       **159 spécifications, 11 fichiers**.
9. [x] Aucune migration, aucun changement de schéma, aucune dépendance nouvelle.

---

## Journal

### 2026-11-19 — Phase 22 exécutée : Les Planches lisibles livrées

**Le constat.** À 390 px, une case grattée accordait 64 × 50 px à une planche dont le contenu a un
plancher structurel de 41 px de texte, plus un écu de Département de 46 px : le contenu débordait et
`overflow-hidden` le coupait. Le registre du Cadastre rendait la même planche à 84 px.

**Ce qui a été fait.** La case grattée ne rend plus une planche porteuse de texte : elle monte la
miniature `decorative` existante (`aria-hidden`, `aspect-[4/5]`, hauteur bornée à `w-auto`), la
distance de pas en pastille absolue de coin, et une légende **hors** de `article.exhibit` —
nom en `text-[10px]` avec `line-clamp-2`, blason de 14 px quand il existe, `RaritySeal`
(`size={16}`), marque `Jumelé`, score en `text-[10px]` et `tabular-nums`. La grille du ticket
**reste `grid-cols-4` à toute largeur**, et les trois sortes de cases passent de `aspect-[4/5]` à
`aspect-[2/3]`. Le Cadastre agrandit sa planche de 84/96 à **120/140 px**, sa piste de 96 à 140 px,
sa foulée de 152/142 à **220/192**.

**Ce que la charge utile cachait.** `refCode` était déjà dans le contrat : le défaut tenait à
`revealed-cell.tsx`, qui ne le transmettait pas, d'où l'écu Département imprimant le repli `'—'` de
`Card.tsx:43`. Le repli `blason_url ?? contour_url` vivait en trois copies dans `draw.ts` ; il n'a
plus qu'un propriétaire, `blasonOf`, partagé par `resolveCardAssets` et `resolveCardMeta`, et les
deux constructeurs — `routes/tickets.ts` et `loadMaskedTicket` — remplissent `blasonUrl` et
`blasonCredit`.

**Deux corrections que le banc a imposées, pas le plan.** L'élargissement de la planche du Cadastre
faisait naître un débordement horizontal de **2 px** à 320 px : un test existant l'a attrapé avant
livraison, la rangée de pastilles a reçu `flex-wrap` et son étiquette est remontée de `text-[9px]` à
`text-[10px]`. Ce n'est pas un choix de conception, c'est le filet qui a fonctionné. Et
`design-system.spec.ts`, cas « canvas — aucun filtre… », interrogeait `count()` avant que la requête
du ticket n'ait répondu : le défaut était **préexistant**, il n'est apparu que parce que le nouveau
cas laisse un ticket actif derrière lui. Corrigé par un localisateur `.or()` patient — la leçon déjà
consignée en phase 20, qui n'avait alors pas été appliquée partout. Deux miniatures décoratives
portaient enfin un texte fixe sous 10 px (`departement-card.tsx:44` à 8 px, `rue-card.tsx:52` à
9 px), toutes deux passées à `text-[10px]`.

**Le budget de nœuds n'a pas bougé, par construction.** La légende est **sœur** de
`article.exhibit` : le plafond de ≤ 18 nœuds non-SVG, mesuré sur la planche elle-même par
`design-system.spec.ts`, ne compte pas un élément qu'elle n'englobe pas. Aucun gabarit n'a été
alourdi pour devenir lisible.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  [hexamap] ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  159 pass, 0 fail, 810 expect() calls, Ran 159 tests across 11 files

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  56 tests, 53 passed, 3 skipped, aucun flaky
  chromium  14 passed, 1 skipped
  pwa        7 passed
  Pixel 7   16 passed, 1 skipped
  iPhone 13 16 passed, 1 skipped
```

Avant la phase, le même banc annonçait **52 tests, 49 passés, 3 ignorés** — `chromium` 14/1, `pwa` 7,
`Pixel 7` 14/1, `iPhone 13` 14/1 : les deux cas neufs, joués sur les deux projets tactiles, portent
le delta de quatre exécutions.

**Le compte d'`expect()` n'est pas un invariant.** 810 assertions pour 159 tests et 11 fichiers :
comme l'a consigné la phase 21, la mesure fluctue d'une exécution à l'autre, parce que les
assertions vivent parfois dans une boucle sur le référentiel. Les chiffres stables sont **159
spécifications** et **11 fichiers**.

**Portée** : aucune migration, aucun changement de schéma, aucune dépendance nouvelle,
`.docs/02-database.md` et `packages/db/migrations/` intacts. Aucun commit.

### 2026-11-19 — Correction après revue

**La faute.** L'entrée précédente célébrait un tableau en trois colonnes sous `sm`. C'était une
erreur : le ticket est un plateau 4 × 4 (`index = ligne * 4 + colonne`) et la pastille de coin
annonce la distance de pas calculée sur cette géométrie. À 390 px, le tableau se rendait
3 + 3 + 3 + 3 + 3 + 1, et trois colonnes visibles valent quatre colonnes logiques : la pastille
décrivait un plateau que le joueur ne voyait pas.

**La correction garde la géométrie du domaine et donne de la hauteur aux cases.** La grille
redevient `grid-cols-4` à toute largeur, et les trois sortes de cases passent de `aspect-[4/5]` à
`aspect-[2/3]` : sur une case d'environ 78 px de large, c'est la hauteur qui porte la légende, pas
la largeur qui gagne une colonne. Les micro-tailles suivent les 66 px utiles — nom en `text-[10px]`
sur deux lignes, blason de 14 px, `RaritySeal` (`size={16}`), score en `text-[10px]` — et aucun
texte visible ne descend sous 10 px.

**La géométrie est désormais assertée.** Le cas `mobile — une case révélée affiche nom, rareté et
score sans chevauchement` relève les seize cases, arrondit leurs décalages au pixel et exige
exactement 4 colonnes distinctes et 4 lignes distinctes, avec le message « La grille affichée doit
rester 4 × 4, sinon la distance à la pépite ne correspond plus à ce que le joueur voit. » Une
retouche responsive future ne peut donc plus rejouer le défaut en silence.

**Deux retraits demandés par l'utilisateur.** La ligne « Bordereau <id> » — les huit premiers
caractères de l'UUID du ticket, en majuscules, écrits en ligne dans le JSX sans clé `TICKET.*` — et
l'astuce clavier ne sont plus rendues : la promesse « sélectionnez une case et appuyez sur Entrée
ou Espace » ne tenait pas sur téléphone. Le compteur de coups en quatre points reste, désormais
aligné à droite ; le gestionnaire `onKeyDown` et son anneau `focus-visible` restent aussi, parce que
`packages/e2e/global-setup.ts` gratte ses fixtures par `focus()` puis `press('Enter')`.

**Vérification rejouée (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  [hexamap] ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  159 pass, 0 fail — 159 tests, 11 fichiers

docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  56 tests, 53 passed, 3 skipped, aucun flaky
  chromium 14 passed, 1 skipped | pwa 7 passed
  Pixel 7 16 passed, 1 skipped | iPhone 13 16 passed, 1 skipped
```

### 2026-11-19 — La carte reprend la case

**La légende était un mauvais échange.** Elle achetait de la lisibilité avec la taille de la carte.
À quatre colonnes, la largeur de la case est fixée par la fenêtre et la planche ne peut jamais la
dépasser : la légende dépensait donc 30 à 55 px de la seule dimension encore libre, la hauteur, et
la carte s'écrasait. Rendre la case à sa planche rend à la carte sa proportion.

**Ce qui a changé.** `components/revealed-cell.tsx` ne monte plus la variante `decorative` : il rend
la planche entière, en `h-auto w-full` dans un conteneur `flex-1`. La planche est dimensionnée par
sa largeur, jamais par sa hauteur — un `h-full` accompagné d'un `aspect-[5/7]` produisait une
planche de 70 px dans une boîte de 66 px, et `flex-shrink` cassait le rapport. Un bandeau de 16 px
reste au-dessus d'elle, dans la case : `Jumelé` à gauche, distance de pas à droite, les deux
en 10 px. Les trois sortes de cases et les placeholders de chargement partagent `aspect-[3/5]`, et
la grille reste `grid-cols-4` à toute largeur.

**La Rue a dû être complétée.** Elle est désormais la seule surface de lecture de la case : son
pied affiche le score — il imprimait l'ornement « Rue de France » et aucun score, donc une rue
révélée n'en montrait aucun —, son nom descend à un plancher de 10 px
(`clamp(13px,8.6cqi,21px)` → `clamp(10px,8.6cqi,21px)`), et son bloc « Occurrences » rejoint la
densité seconde.

**Ce que la largeur impose.** Sous `@container (max-width: 110px)`, la classe `.plate-optional`
déclarée dans `styles.css` efface la densité seconde — l'unité `pts`, le code de référence d'une
région ou d'une commune, les occurrences d'une rue. Sans elle, le pied poussait le sceau de rareté
hors de la planche sur un écran de 390 px : le banc a attrapé un débordement de 10 px avant
livraison.

**Le banc assert la proportion.** La boîte de la planche révélée doit garder `hauteur / largeur` à
0,06 près de `7 / 5` — « La planche doit garder sa proportion de carte, sinon elle redevient une
vignette. » Le plancher de 60 px de large s'écrit `Math.min(60, cellBox.width - 16)`, parce que
60 px n'est pas atteignable à 390 px.

**Vérification rejouée (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  [hexamap] ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  159 pass, 0 fail — 159 tests, 11 fichiers

docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  56 tests, 53 passed, 3 skipped, aucun flaky
  chromium 14 passed, 1 skipped | pwa 7 passed
  Pixel 7 16 passed, 1 skipped | iPhone 13 16 passed, 1 skipped
```

---
---

# Historique — Phase 21 — Les Salles retrouvées (BUG-005)

## Statut

- **Phase** : 21 — Les Salles retrouvées (BUG-005)
- **État** : Terminé
- **Priorité** : P2
- **Mis à jour** : 2026-11-19
- **Branche** : `fix/bug-005-salles-secondaires-mobile`

---

## Objectif

Sur téléphone, un joueur pouvait composer une planche depuis **La Planche** (`/tableau`) mais
aucun chemin ne menait à **Les Planches** (`/tableaux`) ni à **Mes Offres** (`/market/mine`) :
les deux salles n'existaient que dans le rail, masqué sous `md`. La barre basse expose
désormais un cinquième contrôle **Plus** qui ouvre une feuille des salles secondaires, la
salle courante s'annonce par `aria-current`, et les trois routes sont atteintes en deux appuis
depuis `/`. À domaine et contrats d'API constants.

---

## Étapes

### 1. Spec-first — cinq cas rouges
- [x] `mobile.spec.ts` : `/tableaux` et `/market/mine` atteints en deux appuis depuis `/`,
      cible du contrôle **Plus** ≥ 44 px, `Les Planches` éteint sur `/tableau` et allumé sur
      `/tableaux`, Échap ferme et rend le focus, aucun cinquième contrôle sans session.
- [x] Lancés sur le seul projet « Pixel 7 » avant toute implémentation : 4 échecs sur la même
      cause, « element(s) not found » sur `getByRole('button', { name: 'Plus', exact: true })`.

### 2. La feuille
- [x] `components/layout/more-sheet.tsx` (créé, 87 lignes) : `OverlayPortal` → voile
      `bg-cabinet/80` → `role="dialog" aria-modal="true"`, géométrie reprise de `CardDrawer`,
      `pb-[calc(1.25rem+env(safe-area-inset-bottom))]`, poignée `aria-hidden`, titre nommé par
      `useId()`, bouton `aria-label="Fermer"`, écoute d'Échap avec nettoyage, trois entrées de
      `SECONDARY_NAV` à `min-h-[44px]`.

### 3. La barre
- [x] `nav-items.ts` : `MORE_SHEET` et `isSecondaryRoom(pathname)`, sur l'égalité stricte
      d'`isNavItemActive` laissée intacte — c'est elle qui distingue déjà `/tableau` de
      `/tableaux`.
- [x] `bottom-tab-bar.tsx` : cinquième `<button>` monté derrière `useSession()`,
      `aria-haspopup="dialog"` / `aria-expanded`, filet de laiton quand `isSecondaryRoom`,
      retour de focus au contrôle à la fermeture.
- [x] `TabGlyph` gagne un `strokeWidth` optionnel (défaut `1.3`, inchangé pour les quatre
      salles ; `2.2` pour les trois points).

### 4. Banc et vérification
- [x] `mobile.spec.ts` : 28 passés, 2 ignorés sur les deux projets tactiles.
- [x] `design-system.spec.ts` : 11 passés, 1 ignoré.
- [x] `bun run lint` : 164 fichiers, aucune correction.
- [x] `ci:check` : les quatre étapes vertes, 158 spécifications, **794** `expect()` au dernier
      passage (le nombre d'assertions fluctue d'une exécution à l'autre, voir le journal).
- [x] Banc complet sur les quatre projets : 49 passés, 3 ignorés.

---

## Critères d'acceptation

1. [x] Depuis `/`, `/tableaux` et `/market/mine` sont atteints en deux appuis sur téléphone.
2. [x] Le contrôle **Plus** mesure au moins 44 px, comme les quatre onglets.
3. [x] `Les Planches` ne s'allume pas sur `/tableau` et s'allume sur `/tableaux`.
4. [x] Échap ferme la feuille et rend le focus au contrôle qui l'a ouverte.
5. [x] Aucun cinquième contrôle sans session ouverte, en parité avec le rail.
6. [x] `mobile.spec.ts` (28 passés, 2 ignorés) et `design-system.spec.ts` (11 passés,
       1 ignoré) verts ; `ci:check` vert à 158 spécifications.
7. [x] Aucune migration, aucun changement de schéma ni de contrat d'API, aucune dépendance
       nouvelle, `packages/spec` intact.

---

## Journal

### 2026-11-19 — Phase 21 exécutée : Les Salles retrouvées livrées

**Le constat.** À 390 px, la barre basse exposait exactement quatre liens — Relevé, Cadastre,
Planche, Comptoir — et `/tableaux` comme `/market/mine` ne s'atteignaient qu'en saisissant
l'URL. Le joueur pouvait écrire une planche sans jamais pouvoir la relire. Les cinq cas
rouges de la phase 1 l'ont dit avant toute correction, tous sur la même ligne : le bouton
`Plus` n'existait pas.

**La cause, et ce qu'elle cachait.** `SECONDARY_NAV` est le seul propriétaire des salles
secondaires et le rail est `hidden md:flex` : sous 768 px, personne ne les rendait. Le défaut
de nommage aggravait le silence — **La Planche** (composer) est une salle principale,
**Les Planches** (relire) une salle secondaire, et rien ne signalait que la seconde existât.

**Ce que la revue a trouvé : une asymétrie de visibilité.** `sidebar.tsx` enveloppe **tout**
son bloc de navigation — principal et secondaire — dans `{user ? … : « Le cabinet ouvre ses
tiroirs… »}`, alors que la barre basse se rend sans condition. Le cinquième contrôle est donc
monté derrière `useSession()` : rendre la feuille à un visiteur anonyme aurait exposé trois
salles que le rail lui cache. La parité est verrouillée par un cas anonyme.

**Pourquoi un cinquième onglet plutôt que le menu de compte.** L'en-tête mobile ne porte
aucune affordance de compte — seulement la bourse et `Entrer` (`app-shell.tsx:16-47`) : un
menu serait à inventer, et sortir d'une barre de navigation est plus découvrable que de
cacher trois salles derrière un contrôle de compte. Quatre salles restent dans la zone du
pouce ; le cinquième contrôle ouvre, il ne navigue pas, donc c'est un `button` et non un
`Link` — sans `aria-current`, qui désignerait à tort une destination.

**Pourquoi la feuille recouvre la barre au lieu de s'empiler dessus.** S'empiler coudrait le
`bottom` de la feuille à la hauteur mesurée de la barre, que `min-h-[56px]` rend variable
alors que `DESIGN_SYSTEM.md` §9.2 la déclare à 64 px. Recouvrir réutilise la géométrie
éprouvée de `CardDrawer` (`rounded-t-panel`, `max-h-[76vh]`, `shadow-lifted`) sans aucune
constante partagée. La feuille passe par `OverlayPortal`, comme les deux overlays de route :
un `transform` résiduel sur un ancêtre ne peut plus la déplacer.

**`exact: true` sur le localisateur `Plus`.** `pwa-update-prompt.tsx` porte un bouton
« Plus tard » ; sans correspondance exacte, la comparaison par sous-chaîne de Playwright
aurait pu attraper l'un pour l'autre. Le nom accessible du contrôle est nu.

**Un cas vert par construction.** Le cas anonyme vérifie l'absence du cinquième contrôle —
que le code n'a jamais monté. Il garde la règle, il ne prouve aucune régression corrigée :
il n'a pas d'observation rouge derrière lui, contrairement aux quatre autres.

**La leçon de banc.** `docker-compose.e2e.yml` joue une image `target: prod`, donc le banc
sert `apps/web/dist` figé au dernier build. La première exécution verte après l'implémentation
a échoué pour cette seule raison : le serveur rendait encore l'ancien bundle. Reconstruire
l'image du banc après **tout** changement dans `apps/web` fait partie de la commande, pas des
précautions.

**Vérification (Docker uniquement)**
```
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/mobile.spec.ts --project="Pixel 7"
  phase 1, rouge : 4 failed, 1 skipped, 10 passed (2.2m)
  échec commun : element(s) not found sur getByRole('button', { name: 'Plus', exact: true })

docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/mobile.spec.ts
  2 skipped
  28 passed (1.2m)

docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/design-system.spec.ts
  1 skipped
  11 passed (33.1s)

docker compose --profile tools run --rm dev bun run lint
  Checked 164 files in 105ms. No fixes applied.

docker compose --profile tools run --rm dev bun run ci:check
  [hexamap] ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  158 pass, 0 fail, 794 expect() calls, Ran 158 tests across 11 files

docker compose -f docker-compose.e2e.yml up -d --build db api proxy
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test
  52 tests, 49 passed, 3 skipped (1.5m)
  chromium  14 passed, 1 skipped (core-loop 3, design-system 12)
  pwa        7 passed
  Pixel 7   14 passed, 1 skipped (mobile 15 cas)
  iPhone 13 14 passed, 1 skipped (mobile 15 cas)
```

**Le compte d'`expect()` n'est pas un invariant.** Le même arbre, `packages/spec` intact, a
affiché **804** puis **794** `expect()` à quelques minutes d'intervalle, pour 158 tests et
11 fichiers dans les deux cas. Les assertions sont comptées à l'exécution : celles qui vivent
dans une boucle sur les lignes du référentiel dépendent des données tirées. L'entrée de la
phase 20 annonçait 792 ; ce n'est pas une régression, c'est la même mesure instable, prise un
autre jour. Les chiffres stables sont **158 spécifications** et **11 fichiers** — ce sont eux
qui doivent être cités, le compte d'assertions seulement comme observation datée.

**Deux écarts connus, non traités ici.** `DESIGN_SYSTEM.md` §9.1 rend `/import-status`
conditionnelle (« si l'utilisateur y a droit ») alors que ni le rail ni la feuille ne portent
ce contrôle de droit : la feuille garde la parité avec le rail, l'écart est consigné au
registre. Et le cas anonyme reste une garde, pas une preuve (voir plus haut).

**Portée** : aucune migration, aucun changement de schéma ni de contrat d'API, aucune
dépendance nouvelle, `packages/spec` intact. Aucun commit.

---
---

# Historique — Phase 20 — Les Overlays ancrés (BUG-007)

## Statut

- **Phase** : 20 — Les Overlays ancrés (BUG-007)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `fix/bug-007-overlays-viewport`

---

## Objectif

Le défaut n'appartenait à aucun composant : il tenait à un ancêtre de mise en page. `<main>`
portait `.enter-salon` en `animation-fill-mode: both`, donc conservait
`transform: translateY(0)` après l'entrée en salle — et un `transform`, même nul, fait de
`<main>` le bloc conteneur de **tout** descendant `position: fixed`. Le tiroir de La Planche
s'ouvrait au bas de la page et non au bas de l'écran, et la modale de Pépite se dimensionnait
sur le document. La phase corrige la cause (`.enter-salon` en `backwards`) et rend les deux
overlays structurellement insensibles à toute récidive (`OverlayPortal`), à domaine et contrats
d'API constants.

---

## Étapes

### 1. Spec-first — trois cas rouges
- [x] `mobile.spec.ts` : « le tiroir de sélection reste dans la fenêtre après défilement »,
      joué sur les deux projets tactiles ; rouge à `-27.25` px.
- [x] `design-system.spec.ts` : « main ne conserve aucun transform après l'entrée en salle »,
      rouge sur `matrix(1, 0, 0, 1, 0, 0)` au lieu de `none`.
- [x] `design-system.spec.ts` : « le tiroir est rendu hors de main et dégage le rail », rouge
      sur `inMain === true`.

### 2. Correction d'un mot
- [x] `styles.css:286` : `both` → `backwards`. Les keyframes `enter-salon` et le bloc
      `prefers-reduced-motion` sont inchangés.

### 3. Portail des overlays
- [x] `components/ui/overlay-portal.tsx` : `createPortal(children, document.body)`.
- [x] `routes/tableau.tsx` (tiroir) et `routes/tickets.$ticketId.tsx` (modale de Pépite) :
      seule la racine retournée est enveloppée, aucun changement d'`aria-*`, de focus, d'état
      ni de classe.
- [x] Décalage de bureau : `md:left-[232px]` dégage désormais le rail (232 px) au lieu de
      s'ajouter au `md:pl-[232px]` de `<main>` (≈ 464 px).

### 4. Banc et vérification
- [x] `mobile.spec.ts` + `design-system.spec.ts` : 29 passed, 3 skipped.
- [x] Banc complet : **39 passed, 3 skipped** (chromium 14 / 1, pwa 7, Pixel 7 9 / 1,
      iPhone 13 9 / 1).
- [x] `bun run ci:check` : lint, typecheck, ping PostgreSQL, 158 spécifications, 792
      `expect()` — vert.

---

## Critères d'acceptation

1. [x] Après défilement, la boîte du tiroir reste dans la fenêtre (`box.y >= 0`).
2. [x] `getComputedStyle(main).transform === 'none'` après l'entrée en salle.
3. [x] Le tiroir est rendu hors de `<main>` et dégage le rail de 232 px ; la modale de Pépite
       emprunte le même portail.
4. [x] Banc complet : 39 passed, 3 skipped (chromium 12 → 14, Pixel 7 8 → 9,
       iPhone 13 8 → 9, pwa 7 inchangé).
5. [x] `ci:check` vert : 158 spécifications, 792 `expect()`.
6. [x] Aucune migration, aucun changement de schéma ni de contrat d'API, aucune dépendance
       nouvelle.

---

## Journal

### 2026-11-19 — Phase 20 exécutée : Les Overlays ancrés livrés

**Le constat.** À 390 px, ouvrir un emplacement vide de La Planche après avoir fait défiler la
page plaçait le tiroir à `-27.25` px du haut de la fenêtre : il s'ouvrait bien, mais sous la
ligne de flottaison. Le cas E2E l'a dit avant toute correction, sur les deux projets tactiles.

**La cause.** `styles.css:286` : `animation: enter-salon 180ms var(--ease-cabinet) both`.
`fill-mode: both` conserve la dernière image clé, donc `<main>` gardait
`transform: translateY(0)` indéfiniment et devenait le bloc conteneur des descendants
`position: fixed`. Les keyframes se terminant déjà sur l'état naturel, remplacer `both` par
`backwards` ne change **rien à l'image** : l'animation est identique, le `transform` disparaît
seulement à la fin. Un mot, et `main` cesse d'être un bloc conteneur.

**Ce que la fiche de bug disait de travers.** L'entrée affirmait que le défaut disparaissait
sous `prefers-reduced-motion: reduce`, grâce à un `transform: none` forcé. C'est faux :
`styles.css:351-363` ne raccourcit que `animation-duration` à 1 ms pour `.enter-salon`, et le
`transform: none` de `:361` ne vise que `.exhibit` / `.exhibit:hover`. Une animation de 1 ms
remplit encore sa dernière image clé : le défaut était **permanent à tous les réglages de
mouvement**, jamais intermittent. Le registre a été corrigé, pas seulement complété.

**Le portail, pour la classe de bug et pas seulement pour l'occurrence.** `OverlayPortal`
(`createPortal(children, document.body)`) enveloppe la racine retournée des deux overlays de
route. Rien d'autre n'a bougé : ni `aria-modal`, ni la gestion d'`Escape`, ni le clic sur le
fond, ni le retour de focus. Le tiroir et la modale ne dépendent plus de la forme de l'arbre.

**Un défaut collatéral révélé par le portail.** `md:left-[232px]` du tiroir s'ajoutait au
`md:pl-[232px]` de `<main>` : ≈ 464 px de décalage sur bureau, invisible tant que le tiroir
était ancré sur `main`. Rendu dans `document.body`, il dégage correctement le rail de 232 px.

**Leçon de fixture.** `count()` n'attend pas : compter les boutons avant que la requête de
collection n'ait répondu faisait échouer l'ouverture du tiroir pour une raison sans rapport.
Les deux specs passent par un unique localisateur patient —
`getByRole('button', { name: /Emplacement libre/ }).or(getByRole('button', { name: 'Modifier' })).first()`.

**Ce qui n'a pas été touché.** `.enter-plate` conserve `both` : c'est un ornement de feuille,
jamais ancêtre d'un élément `fixed`. Le rail, la barre d'onglets et l'invitation de mise à jour
sont frères de `<main>` et n'ont jamais été concernés. BUG-004 reste corrigé : sa modale
retrouve sa géométrie de fenêtre par la même cause racine, ses sorties sont intactes.

**Vérification (Docker uniquement)**
```
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/mobile.spec.ts tests/design-system.spec.ts
  29 passed, 3 skipped
banc complet (chromium, pwa, Pixel 7, iPhone 13)
  39 passed, 3 skipped
docker compose --profile tools run --rm dev bun run ci:check
  1/4 Lint  2/4 Typecheck  3/4 Base de données  4/4 Spécifications — 158 specs, 792 expect()
```

**Portée** : aucune migration, aucun changement de schéma ni de contrat d'API, aucune
dépendance nouvelle, aucun changement dans `packages/spec`. Aucun commit.

---
---

# Historique — Phase 19 — L'Installation vérifiée (suite PWA de bout en bout)

## Statut

- **Phase** : 19 — L'Installation vérifiée (suite PWA de bout en bout)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/pwa-e2e-suite`

---

## Objectif

La couche PWA livrée en phase 17 n'avait aucune preuve : le manifeste, le service worker, le
précache et l'invalidation des appels d'API n'étaient vérifiés qu'à la main. Le banc e2e servait
`http://hexamap.test:3000`, donc une origine non sécurisée où `navigator.serviceWorker` n'existe
pas et où le worker ne peut pas s'enregistrer : aucune suite n'était possiblement probante. La
phase déplace la bordure du banc derrière Caddy en HTTPS avec une AC interne et ajoute 7 cas
d'installation et de comportement hors ligne, à domaine et contrats d'API constants.

---

## Étapes

### 1. Bordure TLS et contexte sécurisé
- [x] `scripts/e2e/Caddyfile` : `tls internal`, `reverse_proxy api:3000`, `encode` laissé
      désactivé pour que la compression mesurée reste celle de l'API.
- [x] `docker-compose.e2e.yml` : service `proxy` sur le réseau du banc (aucun port publié), l'alias
      `hexamap.test` déplacé de `api` vers `proxy` — deux adresses DNS pour la même origine
      envoyaient des requêtes HTTP nues sur une origine `https`.
- [x] `AUTH_COOKIE_SECURE: "true"` : plus aucune dérogation, les cookies `Secure` sont réellement
      exercés.

### 2. Configuration Playwright
- [x] `packages/e2e/playwright.config.ts` : `ignoreHTTPSErrors: true` global ; `global-setup.ts`,
      qui construit son contexte à la main, le répète explicitement.
- [x] `testIgnore` en tableau, pour que `chromium` continue de ne jouer que les parcours de bureau.
- [x] Projet `pwa` : `serviceWorkers: 'allow'` et `launchOptions.args:
      ['--ignore-certificate-errors']`.
- [x] `baseURL`, `E2E_BASE_URL`, `FRONTEND_URL`, `APP_URL` et `BETTER_AUTH_URL` passent en
      `https://hexamap.test`.

### 3. Suite `pwa.spec.ts`
- [x] 7 cas : manifeste conforme ; le worker s'installe et contrôle ; la coquille est précachée ;
      les appels d'API ne viennent jamais du cache ; un lien profond hors ligne retombe sur la
      coquille ; aucun appel d'API dans une cache ; les marges de zone sûre sont appliquées.

### 4. Revalidation des suites existantes
- [x] Les trois suites (`core-loop`, `mobile`, `design-system`) rejouées sur la nouvelle origine,
      sans régression.

---

## Critères d'acceptation

1. [x] `tests/pwa.spec.ts` : 7/7 verts.
2. [x] Banc complet : 35 passed, 3 skipped (chromium 12/1, pwa 7, Pixel 7 8/1, iPhone 13 8/1).
3. [x] `ci:check` vert : lint, typecheck, ping PostgreSQL, 158 spécifications.
4. [x] Aucune migration, aucun changement de schéma ni de contrat d'API.
5. [x] `packages/spec`, `packages/db` et `packages/shared` intacts.

---

## Journal

### 2026-11-19 — Phase 19 exécutée : L'Installation vérifiée livrée

**Le constat bloquant.** Une suite PWA était impossible sur le banc tel qu'il était : `http://`
n'est pas un contexte sécurisé, donc `navigator.serviceWorker` n'est même pas exposé et
`navigator.serviceWorker.register()` n'a rien à enregistrer. Le banc a donc reçu une bordure
Caddy en `https://hexamap.test` avec une AC interne. Le premier effet collatéral a été l'alias :
posé sur `api`, il produisait deux adresses DNS pour la même origine et des requêtes HTTP nues
sur une origine `https`. Il appartient désormais au `proxy`.

**`ignoreHTTPSErrors` ne suffit pas pour le worker.** L'option de Playwright passe par CDP et
couvre les requêtes du document, des ressources et des `fetch`. Le téléchargement du **script**
du worker emprunte la pile réseau de Chrome et n'y passe pas : l'enregistrement échouait en
`SecurityError: An SSL certificate error occurred when fetching the script`. Le seul projet `pwa`
ajoute donc `launchOptions.args: ['--ignore-certificate-errors']`. La conséquence est localisée
au projet qui en a besoin, pas répandue sur tout le banc.

**Le rechargement est obligatoire.** `clientsClaim: false` est un choix assumé de la phase 17 :
le worker ne prend pas le contrôle du document qui l'a enregistré. Le premier chargement a donc
`controller === null`, et le cas 2 le constate explicitement avant de recharger. Sans ce
rechargement, tous les cas hors ligne seraient verts pour la mauvaise raison — ils testeraient
le réseau, pas la cache.

**Les cookies `Secure` n'ont posé aucun problème.** `AUTH_COOKIE_SECURE=true` remplace la
dérogation `false` du banc HTTP : l'inscription, la session et le parcours critique passent sans
changement, puisque l'origine est désormais `https`.

**Écart de motif `NetworkOnly`.** Le worker généré est minifié : la classe Workbox y est aliasée
et l'appel sans argument perd ses parenthèses, d'où `registerRoute(/\/api\//,new s.NetworkOnly,"GET")`.
Le motif du cas 4 tolère donc le préfixe du module et la liste d'arguments vide, et le couplage à
la sortie de Workbox reste localisé à ce fichier.

**Boucle redondante retirée.** Le cas 6 itérait une seconde fois les caches pour ne regarder que
celles des blasons, alors que la première boucle les couvre déjà. La boucle unique reste, avec le
commentaire sur la StaleWhileRevalidate des blasons.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run lint
  162 fichiers, aucune correction
docker compose --profile tools run --rm dev bun run typecheck
  6 workspaces, propre
docker compose -f docker-compose.e2e.yml run --rm playwright npx --no-install playwright test tests/pwa.spec.ts
  7 passed (29.8s)
banc complet
  35 passed, 3 skipped (1.2m)
```

**Portée** : aucune migration, aucun changement de schéma ni de contrat d'API, aucun changement
dans `packages/spec`, `packages/db` ou `packages/shared`. Aucun commit.

---
---

# Historique — Phase 18 — L'Économie des octets (compression de production)

## Statut

- **Phase** : 18 — L'Économie des octets (compression de production)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/compression-production`

---

## Objectif

La production n'a plus de Nginx : plus rien ne comprimait le bundle du SPA ni le JSON de l'API.
Le risque « Removing nginx loses gzip/brotli » était **réalisé**, pas théorique, et le bundle
de 255 Kio partait tel quel. L'API porte désormais gzip et brotli elle-même, dans son propre
processus, à domaine métier et contrat d'API constants : aucune migration, aucun changement de
schéma, aucune dépendance déclarée (`node:zlib` et `Bun.gzipSync` sont des builtins).

---

## Étapes

### 1. Spec-first
- [x] `packages/spec/src/compression.spec.ts` : 14 cas `Archi §6.1 — `, écrits **rouges** avant
      toute implémentation — 7 en échec, 5 verts.
- [x] Fixtures versionnées dans `packages/spec/fixtures/web-dist/assets/` : `big-fixture.js`
      (au-dessus du seuil), `small-fixture.js` (en dessous), `image-fixture.png` (type non
      compressible).

### 2. Politique pure
- [x] `apps/api/src/lib/compression.ts` : `COMPRESSION_MIN_BYTES = 1024`, `negotiateEncoding`
      (q-values lues, `br` prioritaire à qualité égale, `q=0` exclut, `identity` neutre, bornes
      `[0, 1]`), `isCompressibleType`, `compressBytes`, `appendVary`. Aucun état, aucune
      entrée-sortie.

### 3. Cache borné
- [x] `apps/api/src/lib/compression-cache.ts` : 64 entrées, éviction FIFO, clé
      `${chemin absolu}\0${taille}\0${mtime}\0${encodage}` ; la lecture du fichier se fait dans
      la fermeture de calcul, donc un succès de cache ne touche pas le disque.

### 4. Assets statiques
- [x] `static.ts` et `routes/blasons.ts` compressent eux-mêmes, avec le cache indexé sur le
      `mtime`.
- [x] `routes/blasons.ts` devient une **fabrique** (`blasonRoutes(root)`), pour que le banc
      puisse injecter une racine de fixtures.

### 5. Hook JSON
- [x] `apps/api/src/lib/compression-plugin.ts` : `onAfterHandle` `as: 'global'`, monté dans
      `createApp` avant les modules de routes. `HEAD` court-circuité avant la négociation, pas
      de double encodage, en-têtes reconstruits par `append` pour qu'un `Set-Cookie` répété
      survive.

### 6. ETag faible
- [x] `W/"<taille>-<mtime>"` : un validateur faible désigne des représentations sémantiquement
      équivalentes, ce qui est exactement le rapport gzip / identité. Aucun `304` ne porte de
      `Content-Encoding`.

### 7. Corrections de revue
- [x] F1 à F8 traitées (voir journal).

### 8. Vérification en production
- [x] Images et en-têtes mesurés sur l'image de production, pas sur le banc de développement.

---

## Critères d'acceptation

1. [x] Bundle principal : `255 461` → `80 243` octets en gzip (−68,6 %) et `75 518` en brotli
       (−70,4 %) ; `index.html` `1 527` → `652`.
2. [x] `Accept-Encoding` négocié par q-values, `br` prioritaire, `gzip` en repli, `q=0` et
       `identity` sans compression.
3. [x] Aucune compression sous `COMPRESSION_MIN_BYTES = 1024` : le `null` de 4 octets de
       `/api/auth/get-session` part verbatim.
4. [x] Jamais `png`, `webp`, `woff2`, `woff` ni `ico` recompressés.
5. [x] `Vary: Accept-Encoding` sur les deux variantes, `Origin` réajouté sur les statiques
       compressées, aucun `Vary` écrasé.
6. [x] `HEAD` sans corps et sans encodage ; `304` sans corps ni `Content-Encoding`.
7. [x] Le hook tourne aussi sur les handlers Better Auth montés et répond `Vary: Origin`.
8. [x] `packages/spec/src/compression.spec.ts` : 14 cas verts ; `ci:check` vert à 158 specs.
9. [x] Aucune migration, aucun changement de schéma ni de contrat d'API, aucune dépendance
       nouvelle.

---

## Journal

### 2026-11-19 — Phase 18 exécutée : L'Économie des octets livrée

**Spec d'abord.** `compression.spec.ts` a été écrit avant l'implémentation et lancé rouge :
7 cas en échec, 5 verts. Le `Vary` a été volontairement laissé hors de la phase 0 pour que le
jeu rouge reste signifiant — sans lui, des cas auraient pu passer pour de mauvaises raisons.

**Ce que le banc ne pouvait pas voir.** La passe sur l'image de production a trouvé un écart
que les specs ne testaient pas : les assets compressés répondaient `Vary: accept-encoding`
alors que la variante identité répondait `Vary: Origin, accept-encoding`. `cors` pose
`Vary: Origin` dans son propre `onAfterHandle`, qui n'atteint jamais la `Response` fabriquée
dans le handler de route. La dimension `Origin` est donc réajoutée explicitement sur les
réponses statiques compressées ; sans elle, un cache partagé pouvait servir l'en-tête CORS
d'une origine à une autre.

**Ce que la revue a trouvé.** Le hook JSON tamponnait le corps d'une `Response` puis retournait
`undefined` quand la charge restait sous le seuil : Elysia réémettait un flux consommé et
`/api/auth/get-session` répondait `500 TypeError: Body object should not be disturbed or
locked` sous n'importe quel `Accept-Encoding` de navigateur. Le défaut n'a été vu que parce
que la vérification de l'authentification était **imposée** : la suite de specs n'envoie aucun
`Accept-Encoding` sur cette route. Le hook rend désormais les octets tamponnés dans une
`Response` neuve même lorsqu'il renonce à compresser.

**ETag.** Rendu faible plutôt que dupliqué par codage : le cas 7 garde son assertion unique et
le validateur reste correct au sens de la RFC 9110.

**`Bun.gzipSync`.** La fonction exige un tableau adossé à un `ArrayBuffer` :
`Uint8Array<ArrayBufferLike>` est refusé. Résolu par le typage (`Uint8Array<ArrayBuffer>`) et
une copie, jamais par un cast.

**Blasons.** Ils n'avaient **aucune** couverture de chemin nominal avant cette phase :
`blasonRoutes` est devenue une fabrique pour injecter la racine de fixtures.

**Correction documentaire.** `.docs/01-architecture.md` §4.7 annonçait un cache immuable sur
`/blasons` (`max-age=2592000, immutable`) que le code n'a jamais servi : il répond
`public, max-age=3600, must-revalidate`. Le document a été corrigé, pas le code.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  1/4 Lint  2/4 Typecheck  3/4 Base de données  4/4 Spécifications — 158 specs
curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' :8080/assets/<hash>.js
  → content-encoding: gzip, content-length: 80243, vary: origin, accept-encoding
curl -s -o /dev/null -D -                            :8080/assets/<hash>.js
  → aucun content-encoding, content-length: 255461
curl -s --compressed :8080/assets/<hash>.js | cmp - <(curl -s :8080/assets/<hash>.js)
  → identique
```

La vérification se fait **en `GET`, jamais en `HEAD`** : une réponse `HEAD` n'a pas de corps, donc
jamais de `Content-Encoding` — `curl -sI` validerait un en-tête qu'il ne peut pas produire.

**Portée** : aucune migration, aucun changement de schéma ni de contrat d'API, aucune
dépendance nouvelle, aucun commit.

---
---

# Historique — Phase 17 — L'Installation (application installable)

## Statut

- **Phase** : 17 — L'Installation
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/phase-17-installation`

---

## Objectif

Rendre le cabinet installable : Chrome refusait l'installation faute de manifeste, d'icônes et
de service worker. Domaine, API et base inchangés ; seule la couche web est concernée.

## Étapes

### 1. Dépendances et service worker
- [x] `vite-plugin-pwa@2.0.0` + pairs déclarés (`workbox-build@7.4.1`, `workbox-window@7.4.1`,
      `@vite-pwa/assets-generator@2.0.0`), installés dans Docker.
- [x] `vite.config.ts` : `VitePWA` en `generateSW`, `registerType: 'prompt'`, `injectRegister: false`,
      `manifest: false`, `filename: 'sw.js'`.
- [x] `runtimeCaching` : **une entrée `NetworkOnly` par méthode HTTP** (`GET`, `POST`, `PUT`,
      `PATCH`, `DELETE`) sur `/api/`. Une entrée Workbox ne couvre qu'une méthode : sans cela,
      les mutations Eden (POST) n'auraient aucune route explicite.
- [x] `/blasons/` en `StaleWhileRevalidate` (`maxEntries: 200`, 30 jours).
- [x] `globPatterns` inclut `html` : `navigateFallback: '/index.html'` exige que la page soit
      précachée, sinon Workbox lève `non-precached-url` à l'installation.

### 2. Manifeste et icônes
- [x] `public/manifest.webmanifest` statique : `standalone`, `portrait`, `#0c1210` en fond et en
      thème, icônes 64/192/512 + maskable 512 + favicon SVG `sizes: any`.
- [x] `pwa-assets.config.ts` + `bunx pwa-assets-generator` : `minimal2023Preset` dérivé du
      favicon hexagonal, sortie dans `public/icons/` (le générateur écrit à côté de la source et
      n'a pas de dossier de sortie : `assetName` préfixe `icons/`). PNG versionnés.
- [x] `index.html` : manifeste, `apple-touch-icon` 180, trois `apple-mobile-web-app-*`, favicon ICO.

### 3. Enregistrement et invitation
- [x] `src/lib/pwa.ts` : magasin minimal autour de `registerSW`, `registerPwa()` renvoie la
      fonction de mise à jour.
- [x] `components/layout/pwa-update-prompt.tsx` : `role="status"`, « Nouvelle version
      disponible », *Recharger* / *Plus tard*, au-dessus de la barre d'onglets
      (`bottom-20 md:bottom-6`) avec `env(safe-area-inset-bottom)`.
- [x] Monté dans `app-shell.tsx` ; `registerPwa()` appelé dans `main.tsx` après le rendu ;
      `vite-plugin-pwa/client` référencé dans `vite-env.d.ts`.

### 4. Hygiène
- [x] `biome.json` exclut `apps/web/dev-dist`, `**/sw.js`, `**/workbox-*.js`.
- [x] `.gitignore` : `apps/web/dev-dist`.

## Critères d'acceptation

1. [x] `dist/manifest.webmanifest`, `dist/sw.js`, `dist/workbox-*.js` produits par le build.
2. [x] Le manifeste déclare `standalone` et les icônes 192/512/maskable.
3. [x] `index.html` lie le manifeste et `apple-touch-icon`.
4. [x] Cinq routes `NetworkOnly` (une par méthode) et deux motifs dans `navigateFallbackDenylist`.
5. [x] Aucun cache des mutations `/api/`, aucun `skipWaiting`/`clientsClaim` : la mise à jour est
       proposée, jamais imposée.

## Journal

### 2026-11-19 — Phase 17 exécutée : L'Installation livrée

**Déviation assumée (vérifiée dans le service worker généré)**
- La consigne initiale excluait `**/index.html` du précache tout en gardant
  `navigateFallback: '/index.html'`. Le build passe, mais `dist/sw.js` contient alors
  `createHandlerBoundToURL("/index.html")` **sans** entrée de précache correspondante : Workbox
  lève `non-precached-url` à l'installation et le worker ne s'active jamais. `globPatterns`
  inclut donc `html` et l'exclusion a disparu — 46 entrées de précache, dont `index.html`.

**Vérification (Docker)**
```
docker compose --profile tools run --rm dev bun run --cwd apps/web typecheck
  tsr generate && tsc --noEmit   (aucune erreur)
docker compose --profile tools run --rm dev bun run --cwd apps/web build
  ✓ built in 969ms
  PWA v2.0.0  mode generateSW  precache 46 entries (1221.47 KiB)
  files generated  dist/sw.js  dist/workbox-433ac1a8.js
docker compose --profile tools run --rm dev bunx biome check apps/web biome.json
  Checked 64 files in 48ms. No fixes applied.
```

**Portée** : aucune migration, aucun changement de contrat d'API, aucune dépendance à l'exécution
(les quatre paquets sont des devDependencies). Aucun commit.

---
---

# Historique — Phase 16 — Le Geste (ergonomie tactile et moteur de grattage)

## Statut

- **Phase** : 16 — Le Geste (ergonomie tactile et moteur de grattage)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/phase-16-le-geste`

---

## Objectif

Rendre le grattage fiable au doigt et solder les restes de la phase mobile du `ROADMAP.md`
(§Phase 14), à domaine et contrats d'API constants. La coquille, la navigation basse,
`viewport-fit=cover`, le Cadastre virtualisé et les grilles du Comptoir ayant été livrés par
les phases 14 et 15, la phase porte sur le **moteur de grattage** : un seul dessin par image,
un rayon dérivé de la case, un redimensionnement non destructif, et la preuve E2E sur deux
appareils.

## Ce que le ROADMAP demandait et qui était déjà livré

| Demande (`ROADMAP.md` §14.3) | Constat avant la phase |
| :--- | :--- |
| `AppShell`, rail `md:`, barre d'onglets, `CurrencyPill` | Livré en phase 14 (`layout/app-shell.tsx`, `sidebar.tsx`, `bottom-tab-bar.tsx`) |
| `viewport-fit=cover` dans `index.html` | Déjà présent |
| Cadastre mobile condensé (colonnes masquées, rail de filtres, virtualisation) | Livré (`collection.tsx`, `useWindowVirtualizer`, cellules `hidden md:block`) |
| Grilles du Comptoir et de Mes Offres | Déjà `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3` |
| Tableau en 2×2 sur mobile | Sans objet : les emplacements sont une pile verticale, le tiroir est une feuille basse pleine largeur |
| Garde anti-double-appui du marché | Déjà côté serveur (`FOR UPDATE` + `409 LISTING_NOT_OPEN`, prouvé par `market.spec.ts`) ; seule l'attente visuelle manquait |

---

## Étapes

### 1. Spec-first — géométrie du pinceau
- [x] `packages/shared/src/ui.ts` : `SCRATCH_REVEAL_THRESHOLD = 0.4` et
      `scratchBrushRadius(w, h)` = `clamp(18, 40, round(min(w, h) × 0,18))`, exportés par le baril.
- [x] `packages/spec/src/ui.spec.ts` : trois cas `Archi §4.6 — `.

### 2. Moteur de grattage
- [x] `components/scratch-cell.tsx` : import des deux constantes partagées, suppression de
      `BRUSH_SIZE` et `REVEAL_THRESHOLD` locaux.
- [x] Rayon recalculé dans `paint()` depuis le rectangle de la case ; `lineWidth = rayon × 2`,
      arc de rayon `rayon` (l'ancienne constante était un diamètre).
- [x] Un seul `requestAnimationFrame` en vol ; `flush()` trace `dernier point → point courant`,
      incrémente le compteur et teste la couverture tous les 6 coups.
- [x] `stopDrawing` vide le trait en attente **avant** `checkCoverage()` ; la frame est annulée au démontage.
- [x] `ResizeObserver` non destructif : copie du tampon, repeinture, réapplication sous
      transformation identité quand des coups ont déjà été portés.
- [x] `select-none cursor-crosshair` sur le canvas, `select-none` sur le bouton.

### 3. Ergonomie restante
- [x] `layout/sidebar.tsx` : `pt-[env(safe-area-inset-top)]` sur le bloc de marque.
- [x] `content/market.ts` + `routes/market.index.tsx` : libellé « Achat… » sur la seule ligne
      en vol, `touch-manipulation`. Aucune garde client ajoutée.

### 4. E2E mobile
- [x] `packages/e2e/playwright.config.ts` : projets `chromium` (`testIgnore`), `Pixel 7` et
      `iPhone 13` (`testMatch`), pour que les suites existantes ne tournent qu'une fois.
- [x] `packages/e2e/tests/mobile.spec.ts` : 9 cas (navigation, débordement à 412 et 320 px,
      cibles ≥ 44 px, grattage tactile, absence de défilement, registre condensé, double-appui).

### 5. Mémoire
- [x] `.docs/01-architecture.md` §4.6 : dessin par image, rayon dérivé, redimensionnement non destructif.
- [x] `ROADMAP.md` : statut d'exécution de la phase 14.
- [x] Cette entrée.

---

## Critères d'acceptation

1. [x] `scratch-cell.tsx` contient **0** `useState`, **0** handler `onMouse*`/`onTouch*`, et un
       `requestAnimationFrame` avec son `cancelAnimationFrame` de nettoyage.
2. [x] Le rayon du pinceau suit la taille de la case (18 px à 76 px, 25 px à 140 px, borné 18–40)
       et le seuil reste à 40 %.
3. [x] Une rotation en cours de grattage conserve la zone déjà effacée.
4. [x] Aucun débordement horizontal à 412 px et 320 px sur Le Relevé, Le Cadastre, Le Comptoir
       et La Planche.
5. [x] Les cibles de la barre d'onglets mesurent au moins 44 px.
6. [x] Aucune dépendance nouvelle, aucune migration, aucun changement de contrat d'API.
7. [x] `ci:check` vert : lint, typecheck, ping PostgreSQL, 143 spécifications.

---

## Journal

### 2026-11-19 — Phase 16 exécutée : Le Geste livré

**Spec-first**
- `packages/shared/src/ui.ts` : la géométrie du pinceau quitte le composant. `ui.spec.ts`
  verrouille le seuil à 0,4, la croissance avec la case (76 → 18, 140 → 25) et les bornes
  (10 → 18, 400 → 40).

**Moteur**
- L'ancienne `BRUSH_SIZE = 26` était un **diamètre** (13 px de rayon) ; la fonction partagée
  rend un **rayon**, d'où `lineWidth = rayon × 2` et un arc de rayon `rayon`. Sur une case
  mobile de ~78 px, le pinceau passe de 13 à 18 px de rayon : le geste est plus facile qu'avant,
  pas plus exigeant.
- `flush()` trace `dernier point → point courant` : la fusion des échantillons ne crée aucun trou,
  puisque le segment couvre tout le trajet. `stopDrawing` vide la frame en attente avant de
  tester la couverture, ce qui interdit le blocage à 39 %.
- Le redimensionnement réapplique la copie sous `setTransform(1,0,0,1,0,0)` : sans cela la
  transformation DPR posée par `paint()` aurait décalé et agrandi l'image restaurée.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run ci:check
  [hexamap] ✓ 1/4 Lint   ✓ 2/4 Typecheck   ✓ 3/4 Base de données   ✓ 4/4 Spécifications
  143 pass, 0 fail, 751 expect() calls, 10 fichiers
```
Les deux échecs historiques `Plan §5.6 — un référentiel totalement vide reste une erreur explicite`
passent désormais ; ils n'avaient pas la cause supposée (timeout) et sont tombés avec le reste
de la suite sur une base saine.

Banc E2E (`docker-compose.e2e.yml`, image de production) :
```
chromium   12 passed, 1 skipped
Pixel 7     8 passed, 1 skipped
iPhone 13   8 passed, 1 skipped
découverte : 31 tests dans 3 fichiers (core-loop et design-system sous chromium seulement)
```
Le cas ignoré de `chromium` est la comparaison du multiplicateur, déjà ignorée en phase 14.

**Écarts assumés**
- **Marché à une colonne sous `sm`** : le ROADMAP demandait deux colonnes à 412 px. Avec une
  vignette de 132 px, deux colonnes écraseraient chaque fiche à ~185 px. La grille reste
  `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4`, et le test E2E verrouille
  l'absence de débordement plutôt qu'un nombre de colonnes.
- **Pas d'`overscroll-behavior` sur `body`** : la grille de grattage porte déjà `overscroll-none`.
  Une contention globale empêcherait le repli iOS mais gênerait la virtualisation de fenêtre du
  Cadastre et le défilement général.
- **Le grattage E2E se fait par appuis tactiles**, pas par un glissement synthétique :
  l'API `page.touchscreen` de Playwright n'expose que `tap`, et un glissement CDP fusionné donne
  une couverture instable (8 % à 39 %). Le glissement réel reste couvert par le test de
  non-défilement. Le geste continu est vérifié à la main sur appareil.
- **Le double-appui ne s'auto-vérifie pas encore** : `global-setup.ts` n'inscrit qu'un compte,
  donc aucune annonce d'un autre joueur n'existe sur le banc. Le test est écrit, intercepte la
  route avec 1,2 s de latence et s'ignore tant que la fixture croisée manque.
- **`collection.tsx` et les grilles du marché n'ont pas été retouchés** : déjà responsives.

**Portée**
- Aucune migration, aucun changement de schéma, aucun changement de contrat d'API.
- Aucune dépendance nouvelle.
- Aucun commit.

---
---

# Historique — Phase 15 — Le Cartel (fiche de planche)

## Statut

- **Phase** : 15 — Le Cartel (fiche de planche)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-19
- **Branche** : `feat/phase-15-cartel`

---

## Objectif

Donner à chaque planche une **salle** : `/card/$cardId` affiche la fiche complète d'une carte
possédée — le montage, le cartel, le lieu, les réserves, et l'action de vente ou d'achat quand
elle a lieu d'être. Toute vignette de l'application y mène : Le Cadastre, Le Comptoir, Mes
Offres, La Planche. La salle lit une seule réponse serveur (`GET /api/v1/cards/:id`) et ne
recalcule rien.

---

## Étapes

### 1. Client et libellés
- [x] `apps/web/src/lib/card-detail.ts` : `cardDetailQueryKey`, `CardDetailApiError`,
      `fetchCardDetail`, `CardDetail`, `cardDetailQueryOptions`, `cardDetailErrorMessage`
      (`CARD_NOT_VISIBLE`, `CARD_NOT_FOUND`), calqué sur `lib/market.ts`.
- [x] `apps/web/src/content/card-detail.ts` : `CARD_DETAIL`, `CARD_SOURCE_LABELS`, `stateLabel`.

### 2. La salle
- [x] `apps/web/src/components/ui/card-link.tsx` : `CardLink` (passe-plat typé vers
      `/card/$cardId`) et `cardLinkLabel`.
- [x] `apps/web/src/routes/card.$cardId.tsx` : garde de session identique aux autres salles
      (`isPending` → ligne mono, sans utilisateur → `/login`), états chargement / erreur
      avec `Réessayer` / succès.
- [x] Deux colonnes à partir de `lg` : à gauche le montage (`lg:sticky`), à droite quatre
      feuilles — cartel (vélin), lieu (carton sombre), réserves (tuiles pointillées
      « À paraître »), mise à l'offre (formulaire, annonce en cours, verrou, ou `Acquérir`).

### 3. Les planches deviennent cliquables
- [x] `routes/collection.tsx` (cellule `nom` du registre).
- [x] `routes/market.index.tsx` (`ListingCard`), `routes/market.mine.tsx` (`MyListingCard`).
- [x] `routes/tableau.tsx` (`SlotRow`) : le lien enveloppe la planche seule, jamais les boutons
      Modifier/Retirer ; l'épingle de laiton reste hors du lien.
- [x] Inchangés volontairement : `components/revealed-cell.tsx` (la charge utile de révélation
      ne porte pas `user_cards.id`) et `components/tableau/combo-board.tsx` (planche déjà dans
      un `<button>` : contenu interactif imbriqué interdit).

### 4. Navigation et documentation
- [x] `components/layout/nav-items.ts` : `salonForPath('/card/…')` → `'Le Cartel'`.
- [x] `DESIGN_SYSTEM.md` §2 (ligne de salle) et §8.7 (Le Cartel).
- [x] Cette entrée.

---

## Critères d'acceptation

1. [x] `/card/$cardId` rend la fiche depuis `GET /api/v1/cards/:id`, sans requête
       supplémentaire ni recalcul côté navigateur.
2. [x] Chaque planche du Cadastre, du Comptoir, de Mes Offres et de La Planche mène à la fiche.
3. [x] Une planche du joueur, ni verrouillée ni en vente, propose un formulaire « Mettre à
       l'offre » fonctionnel (prix entier 1 → 1 000 000, validation identique à Mes Offres).
4. [x] Une planche d'autrui en vente propose « Acquérir » avec le même jeu d'invalidations que
       Le Comptoir.
5. [x] Mobile et desktop occupent toute la largeur, sans défilement horizontal ; cibles
       tactiles ≥ 44 px.
6. [x] Uniquement les jetons du `@theme`, libellés français, aucune dépendance nouvelle.
7. [x] `lint`, `typecheck`, `bun test packages/spec`, `build` passent dans Docker.

---

## Journal

### 2026-11-19 — Phase 15 exécutée : Le Cartel livré

**Ce qui a été construit**
- `lib/card-detail.ts` : client de la fiche (même extraction d'erreur Eden que `lib/market.ts`,
  clé de requête `['cards', 'detail', id]`, `staleTime` 15 s, `retry: false`).
- `content/card-detail.ts` : tous les libellés de la salle, `CARD_SOURCE_LABELS` et `stateLabel`.
- `components/ui/card-link.tsx` : `CardLink` + `cardLinkLabel`, anneau de laiton au focus.
- `routes/card.$cardId.tsx` : le montage (`enter-plate`, cône de lumière, code de référence
  entre deux filets, attribution du blason) et les quatre feuilles. Le formulaire de vente
  invalide `myListings`, `marketListings`, `collection`, `collectionStats`, `tableauxList` et
  la fiche ; l'achat ajoute la session. Chaque panneau porte son propre `useMutation`, donc
  aucun hook conditionnel.
- Quatre registres rendent la planche cliquable (`CardLink` porte la largeur, la planche garde
  ses classes) ; `salonForPath` nomme la salle.

**Vérification (Docker uniquement)**
```
docker compose --profile tools run --rm dev bun run lint
  Checked 146 files in 105ms. No fixes applied.

docker compose --profile tools run --rm dev bun run typecheck
  tsc --noEmit × 6 workspaces (dont `tsr generate && tsc --noEmit` sur apps/web)

docker compose --profile tools run --rm dev bun test packages/spec
  140 pass, 0 fail, 746 expect() calls, 9 fichiers

docker compose --profile tools run --rm dev bun run build
  ✓ built in 869ms — chunk `card._cardId-CDcK01i0.js` 21,62 kB
```
- Pile de développement (`docker compose ps`) : `api`, `db`, `web` en marche. La route
  `/card/$cardId` figure dans `routeTree.gen.ts` (généré par `tsr generate`, jamais édité à la
  main) et Vite sert le module (`200` sur `/src/routes/card.$cardId.tsx`) ainsi que la page
  (`200` sur `/card/<id>`) sans redémarrage.

**Correctif BUG-004 (2026-11-19)**
- La modale « Pépite découverte » n'est plus dérivée de `ticket.treasureFound` : elle
  s'ouvre uniquement sur l'effet `TREASURE_FOUND` de la mutation de grattage, se ferme
  par bouton, `Escape` ou clic sur le fond, rend le focus à la grille, et laisse une
  ligne non bloquante « Pépite trouvée » quand le ticket est revisité. Fichiers :
  `apps/web/src/routes/tickets.$ticketId.tsx`, `apps/web/src/content/tickets.ts`,
  `.docs/04-bugs.md`. Aucune évolution d'API ni de schéma.

**Portée**
- Aucune migration, aucune évolution du schéma. Le seul contrat d'API concerné est
  `GET /api/v1/cards/:id`, déjà livré et laissé intact.
- `components/revealed-cell.tsx` et `components/tableau/combo-board.tsx` restent sans lien,
  pour les raisons consignées ci-dessus.
- Aucun commit.

---
---

# Historique — Phase 14 — Le Cabinet de cartographie (design system v4)

## Statut

- **Phase** : 14 — Le Cabinet de cartographie (design system v4)
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-18
- **Branche** : `feat/phase-14-cabinet`

---

## Objectif

Remplacer la direction « papier IGN + signalétique routière » de la phase 13 par celle du
**cabinet de cartographie** décrite par `DESIGN_SYSTEM.md` (révision 4) : une pièce sombre,
des planches de vélin, du laiton et de la cire, la rareté rendue par le métal du cadre et non
par une pastille de couleur. La refonte couvre la documentation, la coquille de navigation et
tous les écrans, à domaine et contrats d'API constants.

---

## Étapes

### 1. Jetons, polices et coquille
- [x] `apps/web/src/styles.css` : unique bloc `@theme` (pièce, vélin, encre, laiton, cire, six métaux, rayons, ombres, durées), grain fixe `body::after`, `.vellum`, utilitaires de planche.
- [x] Six `@font-face` auto-hébergées sous `apps/web/public/fonts/` — Fraunces, Instrument Sans, JetBrains Mono, chacune en deux sous-ensembles (`latin`, `latin-ext`) ; `index.html` précharge les deux `latin` et déclare `viewport-fit=cover`.
- [x] `components/layout/app-shell.tsx` + `sidebar.tsx` (rail desktop) + `bottom-tab-bar.tsx` (onglets mobiles), zones de sécurité `env(safe-area-inset-*)`, un seul `main` par route.

### 2. Rareté en métaux
- [x] `RARITY_ACCENT_HEX` (`packages/shared/src/rarity.ts`) porte les six métaux (étain, cuivre, argent, émail, or, électrum) ; `RARITY_LABELS` porte les libellés français.
- [x] `apps/web/src/lib/rarity-theme.ts` n'ajoute que l'initiale du sceau, l'épaisseur du filet et l'encre lisible.
- [x] `components/ui/rarity-seal.tsx` : unique marque de rareté ; `rarity-badge.tsx` reste le libellé inline.

### 3. Les quatre planches
- [x] `components/ui/Card.tsx` aiguille vers `region-card.tsx`, `departement-card.tsx`, `commune-card.tsx`, `rue-card.tsx`, sur le châssis commun `cards/card-shell.ts`.
- [x] `apps/web/src/lib/commune-vignette.ts` : silhouette de village déterministe depuis le code INSEE.
- [x] Budget DOM ≤ 18 nœuds non-SVG par planche (internes d'un `<svg>` exclus).

### 4. Les salles
- [x] Le Relevé (`/`), Le Cadastre (`/collection`), La Planche (`/tableau`), Le Comptoir (`/market`), Le Seuil (`/login`, `/register`), Les Archives (`/import-status`).

### 5. Qualité
- [x] `packages/e2e/tests/design-system.spec.ts` réécrit pour la v4 : fond `cabinet`, couche de grain, quatre gravures distinctes, budget ≤ 18 nœuds, déterminisme de la vignette communale, multiplicateur piloté par le serveur.

---

## Critères d'acceptation

1. [x] Aucune trace de la direction routière (EB10, plaque émaillée, liseré rouge de commune) dans `apps/web`.
2. [x] Un seul bloc `@theme`, six `@font-face`, aucun `tailwind.config.ts`.
3. [x] Six métaux de rareté alignés entre `packages/shared`, `rarity-theme.ts` et les specs.
4. [x] Quatre planches aux gravures distinctes, toutes ≤ 18 nœuds non-SVG.
5. [x] Coquille unique (rail desktop, barre basse mobile) et un seul `main` par route.
6. [x] Les effets restent interdits dans les listes virtualisées et autour du canvas de grattage.

---

## Journal

### 2026-11-18 — Phase 14 exécutée : cabinet de cartographie livré

**Vérification** (dans le conteneur)
- `bun run lint` : propre, 139 fichiers.
- `bun run typecheck` : propre sur les six workspaces.
- `bun test packages/spec` : **133 pass, 0 fail**.
- `bun run build` : OK.
- `playwright test` (banc `docker-compose.e2e.yml`, image de production) : **12 pass,
  1 skip**. Parcours critique, CORS, et huit contrôles du design system (fond, grain,
  Fraunces, chiffres tabulaires, quatre gravures, budget ≤ 18 nœuds, vignette déterministe,
  absence de filtre dans la liste et autour du canvas). Le cas ignoré est la comparaison du
  multiplicateur, qui exige une collection plaçable dans le tiroir de démonstration.

**Corrections trouvées par le banc**
- La planche forçait `w-full` sur sa racine : les vignettes `w-11` du registre étaient
  écrasées et la carte occupait toute la ligne. La largeur est désormais portée par l'appelant.
- Le libellé accessible de la case de grattage est « Case N, non révélée » ; les sélecteurs
  E2E du parcours clavier ont suivi.
- Le parcours critique s'exécute dans un contexte vierge (`storageState` vide), l'inscription
  redirigeant un utilisateur déjà connecté.
- La plaque de calcul lit `preview.alignment` et `preview.total` : plus aucun recalcul
  d'alignement ni de total dans le navigateur.
- La plaque Rue tombe à 17 nœuds pour rester sous le budget même en variante détaillée ; la
  Commune affiche son code INSEE à défaut de population.

**Ajustements du 2026-11-18 (retour utilisateur)**
- **Contraste.** `--color-ink-faint` assombri à `#6a5e4c` ; plus aucun texte utile sous
  `text-vellum/55` sur la pièce ; la pastille de rareté passe en **aplat de métal** avec texte
  éclairci par `color-mix`, ce qui garantit ≥ 4,5:1 pour les six paliers (l'émail était
  illisible). La rareté reste toujours nommée, jamais portée par la couleur seule.
- **Taille.** `.exhibit` ouvre un conteneur (`container-type: inline-size`) et toutes les
  tailles internes (nom, étiquettes, blason, sceau) passent en `cqi` bornés par `clamp()`.
  Une seule planche, lisible de 56 px à 320 px, au lieu d'une vignette appauvrie.
- **Cohérence et blasons.** Le registre n'utilise plus `decorative` : il affiche la planche
  entière, comme Le Comptoir et La Planche. Le serveur servant déjà `blason_url ?? contour_url`
  dans `blasonUrl`, le contour apparaît quand il existe ; le blason est visible sur les trois
  catégories qui en portent.
- **Espace.** Colonne de contenu portée à `max-w-[1600px]`, registre à 152 px de ligne et
  hauteur calculée sur `100dvh`, Comptoir à quatre colonnes en `2xl`, chapiteau du Relevé à
  240 px.
- **Favicon.** `apps/web/public/favicon.svg` (hexagone de laiton), déclaré dans `index.html`.

**Ajustements du 2026-11-19 (Cadastre mobile)**
- **Un seul défilement.** Le registre quitte le conteneur à hauteur fixe pour
  `useWindowVirtualizer` : la fenêtre est l'unique zone de défilement. Plus de barre
  imbriquée, plus de `calc(100dvh - …)` à recalculer.
- **Mobile.** L'en-tête de colonnes et les colonnes secondaires sont masqués sous `md` ; la
  ligne devient une colonne unique d'environ 142 px qui montre la planche (84 px), le nom,
  `Catégorie · score pts`, la pastille de rareté, la date et l'état verrouillé. **Aucun
  défilement horizontal.**
- **Filtres.** Sur mobile : recherche pleine largeur avec loupe, puis onglets de catégorie,
  puis rareté ; sur desktop, l'ordre inverse. La barre reste collante sous l'en-tête de salle
  (`calc(3.5rem + env(safe-area-inset-top))`) et devient **opaque** pour qu'aucune ligne ne
  passe derrière. Les compteurs passent en quatre colonnes dès le mobile.
- **Vérifié** en captures 390 × 844 et 1600 × 1000 : un seul défilement, lignes rendues après
  défilement, aucune colonne coupée.

**Portée**
- Aucune modification de domaine métier, de migration ou de contrat d'API. Aucun commit.

---
---

# Historique — Phase 13 — Design system IGN & signalétique routière

> Archive. La direction papier IGN et signalétique routière a été remplacée par le cabinet de
> cartographie (phase 14). Le journal ci-dessous décrit l'état au 2026-11-18.

## Statut

- **Phase** : 13 — Design system IGN & signalétique routière française
- **État** : Terminé — couverture E2E écrite, exécution à valider sur la pile Docker
- **Priorité** : P1
- **Mis à jour** : 2026-11-18
- **Branche** : `feat/phase-13-design-system`

---

## Objectif

Passer l'interface d'un thème sombre « SaaS » à la direction **cartographie IGN + panneaux
routiers français** décrite par `DESIGN_SYSTEM.md`, sans toucher au domaine ni aux contrats
de l'API. Les jetons, les polices, les quatre gabarits de carte, le tableau de combo et
l'ensemble des routes web sont repris ; la rareté reste une donnée du domaine partagé.

À la fin de cette phase :
- `apps/web/src/styles.css` porte l'unique bloc `@theme`, les quatre `@font-face` et le
  `@layer base` ; les classes `card-foil` / `card-glow` / `card-holo` / `card-glitch` ont
  disparu, avec leurs keyframes et le bloc `prefers-reduced-motion`.
- Les polices sont auto-hébergées sous `apps/web/public/fonts/`, sans CDN au runtime.
- Six paliers de rareté dans `packages/shared`, un seul `RarityBadge`, quatre gabarits
  procéduraux mesurés sous 12 nœuds.
- Le tableau de combo lit l'alignement du serveur et ne recalcule rien.
- Toute l'application est passée en mode papier clair : plus de dégradé, de mode de fusion,
  de `backdrop-blur`, d'ombre floutée ni de `transition-all`.

Cette phase **n'écrit pas de nouveau comportement métier** : elle change l'habillage et
extrait des composants, à comportement constant.

---

## À lire avant de coder

1. `DESIGN_SYSTEM.md` — §3 (jetons, polices), §3.2 (rareté), §5 (gabarits et budget),
   §6.3 (tableau de combo).
2. `.docs/01-architecture.md` §4.5 (frontend), §4.9 (design system) et §6.1 (une seule origine).
3. `packages/shared/src/rarity.ts` et `packages/shared/src/tableau.ts`.

---

## Étapes

### 1. Jetons et polices
- [x] Remplacer le thème sombre de `apps/web/src/styles.css` par un unique bloc `@theme` (surfaces, encres, accents `sign-*`, trois `--shadow-tactile-*` à 0 px de flou).
- [x] Ajouter `@layer base` (`body` sur `--color-canvas`, `--color-ink`, `--font-sans`) et les pseudo-éléments `.rue-plaque::before/::after`.
- [x] Supprimer `.card-foil`, `.card-glow`, `.card-holo`, `.card-glitch`, leurs keyframes et le bloc `prefers-reduced-motion` devenu inutile.
- [x] Poser quatre `@font-face` : Space Grotesk et JetBrains Mono, chacune en `latin` + `latin-ext` avec `unicode-range`, `font-display: swap`.
- [x] Versionner les cinq fichiers sous `apps/web/public/fonts/` (`SpaceGrotesk-latin.woff2`, `SpaceGrotesk-latin-ext.woff2`, `JetBrainsMono-latin.woff2`, `JetBrainsMono-latin-ext.woff2`, `OFL.txt` — SIL OFL, sous-ensembles Fontsource).
- [x] Précharger les deux fichiers `latin` seulement depuis `apps/web/index.html`. Aucun CDN.
- [x] Activer `css.parser.tailwindDirectives: true` dans `biome.json` : sans quoi Biome 2.6 ne parse pas `@theme` et l'étape 1 de `ci:check` échoue.

### 2. Rareté et thème
- [x] `packages/shared/src/rarity.ts` : exporter `RARITY_LABELS` (`INHABITUELLE` = « Peu commune ») et `RARITY_ACCENT_HEX`.
- [x] `packages/spec/src/rarity.spec.ts` : parité six paliers, libellés exacts, format hexadécimal, `RARITY_WEIGHTS` somme à 100.
- [x] Créer `apps/web/src/lib/rarity-theme.ts` (`RARITY_THEME`, libellé et accent réexportés depuis shared).
- [x] Créer `apps/web/src/lib/category-theme.ts` : il absorbe `CATEGORY_ACCENT` et les anciens motifs SVG par catégorie.
- [x] Supprimer `apps/web/src/components/ui/card-styles.ts` et les cinq copies locales de `RarityBadge`.
- [x] Créer `apps/web/src/components/ui/rarity-badge.tsx` : l'unique badge de rareté.

### 3. Gabarits de carte
- [x] Créer le châssis commun `apps/web/src/components/ui/cards/card-shell.ts`.
- [x] `region-card.tsx` : courbes de niveau IGN en SVG, `bg-paper`, blason en calque de fond.
- [x] `departement-card.tsx` : bouclier octogonal en `clip-path`, code en filigrane, blason en calque de fond, pied `DÉP. · {score} pts`.
- [x] `commune-card.tsx` : cartouche EB10 à liseré rouge, puce population, un `<img>` de blason.
- [x] `rue-card.tsx` : plaque émaillée, `bg-sign-blue` pour `COMMUNE`/`INHABITUELLE`, `bg-sign-green` à partir de `RARE`, deux rivets en pseudo-éléments.
- [x] Transformer `apps/web/src/components/ui/Card.tsx` en aiguilleur sur `type`, en conservant `CardProps` (`variant` ne pilote que le pied).
- [x] Mesurer les quatre gabarits : Région 11, Département 9, Commune 10 (11 avec le blason), Rue 6.

### 4. Tableau de combo
- [x] Extraire `apps/web/src/components/tableau/combo-board.tsx` (`grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4`).
- [x] Extraire `alignment-connector.tsx` : ligne SVG entre cases à partir de `lg`, badges `✓ Aligné` / `✗ Hors-zone`, plus `AlignmentLinkList` pour le rendu sous `lg`.
- [x] Extraire `multiplier-panel.tsx` : `×N` en `font-mono tabular-nums`, `aria-live`.
- [x] Dériver chaque état de `alignment.breakdown[].valid` et `alignment.multiplier` ; ne jamais itérer `alignment.links`, qui est un nombre.
- [x] Retirer les halos floutés et le `scale-[1.02]` de `MULTIPLIER_TIERS` ; quatre paliers conservés.

### 5. Balayage de l'application
- [x] Migrer toutes les routes et les composants partagés (`button`, `text-field`, `form-error`, `revealed-cell`, `scratch-cell`) du slate sombre vers les jetons clairs.
- [x] Supprimer dégradés, modes de fusion, `backdrop-blur`, ombres floutées, `rounded-2xl/3xl`, `transition-all` et `animate-pulse`.
- [x] Remplacer les couleurs littérales des composants par les jetons de `styles.css`.

### 6. E2E et qualité
- [x] Écrire `packages/e2e/tests/design-system.spec.ts` : fond papier, aucun dégradé ni `backdrop-filter`, chiffres mono tabulaires, quatre gabarits distincts, budget ≤ 12 nœuds (internes SVG exclus), multiplicateur piloté par le serveur.
- [ ] Exécuter la suite Playwright dans le conteneur : à valider sur la pile Docker.
- [ ] `bun run lint`, `bun run typecheck`, `bun test packages/spec`, `bun run build` : à rejouer dans le conteneur après la phase.

### 7. Documentation
- [x] `.docs/01-architecture.md` §4.9 : jetons, rareté, gabarits, budget, blason, tableau, interdits.
- [x] `DESIGN_SYSTEM.md` : Revision 3 (comptes mesurés, deux rivets, politique du blason, sous-ensembles de police, `alignment.links`).
- [x] `README.md` : sous-section « Design system ».
- [x] `.docs/03-active-task.md` : cette entrée.

---

## Critères d'acceptation

1. [x] Un seul bloc `@theme` et quatre `@font-face` dans `styles.css` ; aucun fichier de configuration Tailwind.
2. [x] Les polices sont servies depuis `apps/web/public/fonts/` ; aucune requête tierce au runtime.
3. [x] Six paliers de rareté alignés entre `packages/shared`, `rarity-theme.ts` et les specs.
4. [x] Les quatre gabarits rendent des structures distinctes, tous à ≤ 12 nœuds (racine + non-SVG).
5. [x] Aucun dégradé, mode de fusion, `backdrop-blur`, ombre floutée ni `transition-all` dans `apps/web`.
6. [x] Le tableau de combo n'a aucun calcul d'alignement ni de multiplicateur côté navigateur.
7. [ ] La suite `design-system.spec.ts` est verte dans le conteneur Playwright.

---

## Journal

### 2026-11-18 — Phase 13 exécutée : design system IGN livré

**Jetons et polices**
- `apps/web/src/styles.css` : un `@theme` (surfaces `surface`/`paper`/`muted`/`border`, encres
  `ink`/`ink-secondary`/`ink-muted`/`ink-inverse`, accents `sign-blue|green|red|ochre|gold`,
  `--shadow-tactile-sm|tactile|tactile-lg` à 0 px de flou), quatre `@font-face` en deux
  sous-ensembles (`latin`, `latin-ext`) avec `unicode-range`, un `@layer base` et les rivets
  `.rue-plaque::before/::after`.
- Suppression de `.card-foil`, `.card-glow`, `.card-holo`, `.card-glitch`, de leurs keyframes et
  du bloc `prefers-reduced-motion`.
- `apps/web/public/fonts/` : quatre `woff2` (Space Grotesk, JetBrains Mono, chacun `latin` +
  `latin-ext`) et `OFL.txt`. `index.html` précharge les deux `latin` uniquement.
- `biome.json` : `css.parser.tailwindDirectives: true`, indispensable pour que Biome 2.6 parse
  `@theme`.

**Domaine et thème**
- `packages/shared/src/rarity.ts` : `RARITY_LABELS` et `RARITY_ACCENT_HEX` exportés ;
  `packages/spec/src/rarity.spec.ts` verrouille six paliers, libellés, hex et poids à 100.
- `apps/web/src/lib/rarity-theme.ts` et `apps/web/src/lib/category-theme.ts` remplacent
  `card-styles.ts` (supprimé). Un seul `rarity-badge.tsx` remplace cinq copies locales.

**Gabarits**
- `cards/card-shell.ts` plus `region-card.tsx`, `departement-card.tsx`, `commune-card.tsx`,
  `rue-card.tsx` ; `Card.tsx` devient un aiguilleur sur `type`, `CardProps` inchangé.
- Budget mesuré, racine incluse et internes SVG exclus : Région **11**, Département **9**,
  Commune **10** (**11** avec le blason), Rue **6**. Les 10/7/9/6 du §5 d'origine étaient faux
  pour le Département et la Commune.
- Blason : calque `background-image` pour Région et Département (zéro nœud), un `<img>` dans le
  cartouche EB10 pour la Commune, aucun pour la Rue.

**Tableau de combo**
- `components/tableau/` : `combo-board.tsx`, `alignment-connector.tsx` (ligne SVG + `✓ Aligné` /
  `✗ Hors-zone`, `AlignmentLinkList`), `multiplier-panel.tsx` (`×N` en `font-mono tabular-nums`,
  `aria-live`). Connecteurs à partir de `lg` seulement ; sous `lg`, la liste `✓`/`✗` par case.
- `alignment.links` est un **nombre** ; le détail vient de `alignment.breakdown[].valid` et le
  multiplicateur de `alignment.multiplier`, tous produits par le serveur.
- `MULTIPLIER_TIERS` garde ses quatre paliers, sans halo flouté ni `scale-[1.02]`.

**Balayage**
- Toutes les routes et les composants partagés (`button`, `text-field`, `form-error`,
  `revealed-cell`, `scratch-cell`) sont passés sur les jetons clairs. Plus de dégradé, de mode
  de fusion, de `backdrop-blur`, d'ombre floutée, de `rounded-2xl/3xl`, de `transition-all` ni
  d'`animate-pulse`.

**Écarts assumés**
- **Deux rivets** sur la plaque de rue, pas quatre : CSS ne positionne pas un `box-shadow`
  relativement au coin opposé sans unités de conteneur, et l'astuce `999px` du §5.4 dessinait un
  trait hors cadre. Quatre rivets coûteraient deux nœuds de plus.
- Le pied du Département lit **`DÉP. · {score} pts`** pour que le score reste visible.
- La carte Rue **n'affiche pas de score**, conformément au §5.4.
- La **population de la Commune** et le **nombre de communes de la Rue** restent masqués tant que
  la charge utile ne porte pas `ref_commune.population` et `ref_odonyme.nb_communes`.

**Vérification**
- `packages/e2e/tests/design-system.spec.ts` **écrit** : fond papier, absence de dégradé et de
  `backdrop-filter`, chiffres mono tabulaires, quatre gabarits distincts, budget ≤ 12 nœuds
  (internes SVG exclus), multiplicateur serveur.
- Aucun résultat de test n'est consigné ici : la suite Playwright et `ci:check` sont **à exécuter**
  dans le conteneur. Ne pas lire cette entrée comme une validation verte.

**Portée**
- Aucune modification de domaine métier, de migration ou de contrat d'API. Aucun commit.

---

## Suite

Deux suivis, hors phase 13 :
- **Champs de charge utile (spec-first).** Exposer `ref_commune.population` et
  `ref_odonyme.nb_communes` dans les réponses de cartes pour remplir la puce population et le
  compteur d'occurrences. Commencer par `.docs/02-database.md` et `packages/spec`, ensuite le
  select et le type Eden.
- **Phase 14 — coquille mobile.** `app-shell`, barre latérale, barre d'onglets basse et
  `env(safe-area-inset-*)` : le §6.1 de `DESIGN_SYSTEM.md` décrit la cible, pas le code livré.

---
---

# Historique — Phase 12 — Documentation de la production mono-conteneur

> Archive. La phase 12 a documenté la production à un seul conteneur ; la phase 13 a repris
> la branche pour le design system. Le journal ci-dessous décrit l'état au 2026-11-18.

## Statut

- **Phase** : 12 — Documentation de la production mono-conteneur
- **État** : Terminé
- **Priorité** : P1
- **Mis à jour** : 2026-11-18
- **Branche** : `docs/phase-12-production-mono-conteneur`

---

## Objectif

Aligner la mémoire projet sur ce qui est réellement livré : la production tient dans
**un seul conteneur applicatif** qui sert l'API et le SPA construit, et le garde-fou
local est `bun run ci:check`. C'est une phase de **documentation uniquement**.

À la fin de cette tâche :
- `README.md` ne décrit plus de conteneur web ni de Nginx, et documente les quatre
  étapes du `Dockerfile`, `ci:check` et sa base de test dédiée.
- `.docs/01-architecture.md` §6.1 décrit les deux topologies : deux conteneurs en
  développement, un seul en production.
- `.docs/03-active-task.md` consigne la phase et son journal.

L'implémentation est déjà faite et vérifiée ; cette phase n'écrit que de la prose.

---

## À lire avant de coder

1. `README.md` (sections « Démarrage », « Vérification avant PR », « Déploiement »).
2. `.docs/01-architecture.md` §4.5 (origine unique), §4.8 (tests) et §6.1 (topologie réseau).

---

## Étapes

### 1. `README.md`
- [x] Remplacer la topologie de production (db + api + web derrière Nginx) par le conteneur de bord unique.
- [x] Ajouter le tableau des quatre étapes du `Dockerfile` : `deps`, `dev`, `build`, `prod`.
- [x] Ajouter la section `bun run ci:check` : les quatre étapes, l'exigence `TEST_DATABASE_URL` et les trois refus.
- [x] Dire explicitement que **le développement reste à deux conteneurs** (API + Vite pour le HMR) et que **la production en a un**.
- [x] Corriger la commande du banc E2E (`db api`, plus de `web`) et documenter `docker compose -f docker-compose.prod.yml up -d --build` avec le port 8080.

### 2. `.docs/01-architecture.md`
- [x] §6.1 scindée en « Développement — `compose.yml` » et « Production — un seul conteneur de bord ».
- [x] Documenter la règle d'exclusion `/api`, `/api/*`, `/blasons/*` et pourquoi elle est vérifiée dans le handler plutôt que par l'ordre des routes.
- [x] Documenter `apps/api/src/static.ts` : garde de chemin, liste blanche d'extensions, politique de cache, ETag, en-têtes de sécurité.
- [x] Documenter `WEB_DIST_DIR` / `SERVE_WEB` et `createApp(options)`.
- [x] Documenter le garde-fou `ci:check` et sa base de test dédiée (§4.8), et rappeler qu'en production l'API et le SPA partagent l'origine (§4.5).
- [x] Mettre à jour la date du document.

### 3. `.docs/03-active-task.md`
- [x] Entrée Phase 12 (checklist + journal), Phase 11 conservée en historique.

---

## Critères d'acceptation

1. [x] Aucune instruction restante qui fasse passer par un conteneur `web` ou par Nginx en production.
2. [x] Les trois documents décrivent la même topologie : un conteneur applicatif, port 8080.
3. [x] `ci:check`, ses quatre étapes et ses trois refus sont décrits.
4. [x] La distinction développement (deux conteneurs) / production (un seul) est explicite.
5. [x] Aucun fichier de code, `Dockerfile`, compose, `.github/`, `scripts/`, `apps/` ou `packages/` modifié.

---

## Journal

### 2026-11-18 — Phase 12 exécutée : documentation alignée

**Ce qui était faux**
- `README.md` décrivait encore db + api + web derrière Nginx, avec `Dockerfile.api`,
  `Dockerfile.web`, et un `up -d --build db api web` pour le banc E2E.

**Ce qui a été écrit**
- `README.md` : conteneur de bord unique (`api` publie `${WEB_HOST_PORT:-8080}` →
  `3000`, rattaché à `backend` + `public`), tableau des étapes
  `deps`/`dev`/`build`/`prod`, section « Vérification avant PR » (`ci:check`, quatre
  étapes, `TEST_DATABASE_URL`, refus de `NODE_ENV=production` et d'une base de test
  égale à `DATABASE_URL`), et la règle « dev = deux conteneurs, prod = un ».
- `.docs/01-architecture.md` §6.1 : deux topologies, le pourquoi du plugin
  `static.ts`, l'exclusion `/api` et `/blasons` vérifiée dans le handler, le
  partage de cache (assets hachés immuables / `index.html` `no-cache`),
  `WEB_DIST_DIR` et `SERVE_WEB`, et `createApp(options)` avec un 404 JSON global.
  §4.8 porte désormais `ci:check`.

**Vérification**
- Les deux cas `Plan §5.6` qui échouaient à la phase 11 sont **verts** : le fixture
  remplace la suppression de 1,0 M / 2,2 M lignes dans la transaction par un
  `TRUNCATE` transactionnel.
- Suite de spécifications : **122 tests verts**, dont les 11 cas `Archi §6.1 — `
  de `packages/spec/src/static.spec.ts`.
- `bun run ci:check` : `1/4 Lint`, `2/4 Typecheck`, `3/4 Base de données`,
  `4/4 Spécifications` — 4/4 vertes.

**Portée**
- Aucune modification de code, `Dockerfile`, compose, `.github/`, `scripts/`,
  `apps/` ou `packages/`. Aucun commit.

---

## Commandes

```sh
docker compose --profile tools run --rm dev bun run ci:check
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.e2e.yml run --rm playwright
```

## Interdits
- Ne jamais réintroduire un conteneur `web` en production : le SPA est servi par l'API (`SERVE_WEB=true`).
- Ne pas faire pointer `TEST_DATABASE_URL` sur `DATABASE_URL` : `ci:check` le refuse, et le contourner détruirait les référentiels de développement.
- Ne JAMAIS utiliser une image Docker node:XX pour l'API. Utiliser exclusivement oven/bun.
- Ne pas désactiver le CSRF ou alléger le CORS "pour que ça marche plus vite".

---

## Suite

La V1 est complète et tient dans un conteneur de production.
- Réduire le bundle web (> 500 kB, avertissement Vite) par découpage dynamique.
- Ajouter le TLS (reverse proxy HTTPS) devant `api` : `useSecureCookies` l'exige en
  production réelle, et `PROD_FRONTEND_URL` doit alors être en `https://`.

---
---

# Historique — Phase 11 — Durcissement, E2E, Déploiement, Release

> Archive. `Dockerfile.api`, `Dockerfile.web` et `apps/web/nginx.conf` ont depuis été
> fusionnés dans le `Dockerfile` racine (phase 12) ; le journal ci-dessous décrit
> l'état du dépôt au 2026-11-18, avant cette fusion.

## Statut

- **Phase** : 11 — Durcissement, E2E, Déploiement, Release
- **État** : Terminé
- **Priorité** : P0
- **Mis à jour** : 2026-11-18
- **Branche** : `chore/phase-11-release`

---

## Objectif

Finaliser la préparation pour la production. Configurer les conteneurs Docker définitifs (multi-stage avec Bun), écrire les tests de bout en bout (E2E) avec Playwright, verrouiller la sécurité (CORS, Rate Limit, Cookies) et rédiger la documentation légale de distribution des données.

À la fin de cette tâche :
- Les fichiers `Dockerfile.api` et `Dockerfile.web` sont créés et optimisés.
- Un `docker-compose.prod.yml` permet de lancer la stack complète (DB + API + Web) simulée en production.
- Les tests Playwright valident le parcours critique (Inscription -> Ticket -> Grattage -> Collection -> Marché).
- Le `README.md` inclut les mentions légales obligatoires pour l'utilisation de la BAN et de l'INSEE.

---

## À lire avant de coder

1. `.docs/01-architecture.md` (Sections 11 et 12 pour les risques, mitigations et la Definition of Done globale).

> Note : le document s'arrête à la section 7 dans sa version actuelle. Les règles de
> durcissement effectivement suivies sont la section 6.1 (topologie réseau Docker) et
> les règles d'architecture 4.x.

---

## Étapes

### 1. Dockerisation de Production
- [x] Créer `Dockerfile.api` : Image de base `oven/bun:alpine`, multi-stage (install, build, run).
- [x] Créer `Dockerfile.web` : Build Vite avec Bun, puis servir statiquement avec Caddy ou Nginx dans un second stage.
- [x] Créer `docker-compose.prod.yml` orchestrant PostgreSQL, l'API et le Web.
- [x] Ajouter les scripts de santé (`healthcheck`) sur le conteneur API (`GET /api/v1/health`).

### 2. Sécurité & Production Better Auth
- [x] Dans `apps/api/src/auth.ts`, forcer `useSecureCookies: true` si `NODE_ENV === 'production'`.
- [x] Vérifier que le middleware CORS (`@elysiajs/cors`) est strictement limité au domaine du frontend en production, avec `credentials: true`.
- [x] S'assurer que le stockage du Rate Limiter Better Auth est bien configuré sur la base de données.

### 3. Tests End-to-End (Playwright)
- [x] Installer Playwright dans un nouveau paquet `packages/e2e` ou directement à la racine.
- [x] Écrire `core-loop.spec.ts` : Inscription, génération d'un ticket, grattage complet, vérification de l'inventaire. Utiliser des sélecteurs liés à l'accessibilité (`getByRole`, `getByText` en français).
- [x] Tous les tests sont joués dans une base de données dédiée, jamais sur la base de donnée locale pour éviter de supprimer tous les imports des scripts

### 4. Documentation Légale
- [x] Mettre à jour `README.md` (ou créer `LEGAL.md`) avec les attributions obligatoires : "Licence Ouverte v2.0 (Etalab)", Base Adresse Nationale (BAN), Institut National de la Statistique et des Études Économiques (INSEE) et les blasons Wikimedia Commons.

### 5. Qualité Finale
- [x] `bun run typecheck`
- [x] `bun run lint`
- [x] `bun test` (tous les tests specs).

---

## Critères d'acceptation

1. [x] `docker compose -f docker-compose.prod.yml up --build` démarre l'application complète sans erreur.
2. [x] Les tests Playwright passent localement avec succès.
3. [x] Les attributs légaux de l'Open Data sont explicitement écrits dans la documentation.
4. [x] L'API refuse les requêtes d'une origine non listée (CORS) en mode production.

---

## Journal

### 2026-11-18 — Phase 11 exécutée

**Docker**
- `Dockerfile.api` : `base` (`oven/bun:1`, install + cache partagé), `dev` (watch),
  `build` (bundle API + script de migration), `prod` (`oven/bun:alpine`, utilisateur
  `bun`, bundle autonome sans `node_modules`, `HEALTHCHECK` sur `/api/v1/health`).
- `Dockerfile.web` : `oven/bun:1` pour `bun run build`, `nginx:1.27-alpine` pour servir
  `dist/` (gzip, cache immuable des assets, repli SPA, proxy `/api` et `/blasons`).
- `docker-compose.prod.yml` : db + api + web, réseau `backend` interne, seul le web
  publie un port (`WEB_HOST_PORT`, 8080 par défaut), migrations appliquées au
  démarrage (`scripts/prod-entrypoint.sh`, `RUN_MIGRATIONS=0` pour désactiver),
  `depends_on: service_healthy` + `service_completed_successfully` correctement chaînés.

**Sécurité**
- `FRONTEND_URL` devient la source de vérité CORS en production. `apps/api/src/env.ts`
  la valide et la rend **obligatoire** dès `NODE_ENV=production`.
- `apps/api/src/app.ts` : liste blanche stricte (`FRONTEND_URL` + `TRUSTED_ORIGINS`),
  `credentials: true`, en-tête `Access-Control-Allow-Origin` absent pour toute autre
  origine. Vérifié par test Playwright et en curl sur la pile de production.
- `apps/api/src/auth.ts` : `trustedOrigins` dérivé des mêmes origines, dédoublonné ;
  `useSecureCookies` forcé en production, surchargeable par `AUTH_COOKIE_SECURE`
  uniquement pour le banc E2E en HTTP simple ; rate limiter `storage: 'database'`.

**E2E**
- `packages/e2e` : config Playwright (1 worker, locale `fr-FR`, traces à l'échec) et
  `tests/core-loop.spec.ts` (inscription → ticket → grattage complet → collection →
  marché + 2 tests CORS). Sélecteurs uniquement `getByRole`/`getByLabel`.
- `docker-compose.e2e.yml` : base `hexamap_e2e` dédiée (volume `hexamap_e2e_pgdata`,
  supprimé par `down -v`), API en image de production, `scripts/import/src/e2e-seed.ts`
  pour un référentiel minimal déterministe, runner `mcr.microsoft.com/playwright:v1.65.1-noble`.
- 3 tests verts : parcours critique (2,7 s) + CORS autorisé/refusé.

**Documentation**
- `README.md` : section « Mentions légales et Open Data » (BAN, INSEE, Licence Ouverte
  v2.0 Etalab, IGN Admin Express, Wikimedia Commons/Wikidata) et section
  « Déploiement » / « Tests de bout en bout ».

**Qualité**
- `bun run lint` : 0 erreur (112 fichiers).
- `bun run typecheck` : 6 paquets, 0 erreur (dont `packages/e2e`).
- `bun run build` : OK (API + web).
- `bun test packages/spec` : 110 pass, 2 échecs **préexistants**
  (`Plan §5.6 — un référentiel totalement vide reste une erreur explicite` et son hook,
  timeout 5 s) ; reproduits à l'identique sur le commit de référence avant modification.

---

# Cartes de tâches archivées (2026-12-09)

> Contenu retiré de `.docs/03-active-task.md` : ces lots sont clos. Leur statut, leurs lots
> et leurs mesures sont conservés tels quels. `03` ne porte plus que la tâche en cours.

# Le Cartel partage une image de sa carte

**Statut : livré sur `main` (arbre de travail), non commité.** Journal complet et écarts détaillés :
`.docs/08-journal.md`, entrée du 2026-12-09.

**Correctif mobile (2026-12-09, même arbre).** L'annonce du partage était rendue dans la colonne
`shrink-0` de l'en-tête : à 390 px, le texte long recouvrait « SALLE VI · LE CARTEL ». Elle est
désormais montée **pleine largeur sous la rangée d'en-tête** (prop `onStatus` sur
`CardShareButton`, état dans la route), et le bouton devient une **icône sans cadre** de
44 × 44 px conservés. Deux captures à 390 px :
`.docs/sessions/partage-carte/captures/card-share-entete-390.png` (au repos) et
`card-share-annonce-390.png` (annonce affichée). Banc ciblé `card-share` rejoué : 3/3, puis, sur
l'état final, `ci:check` et le banc complet rejoués (chiffres dans « Mesures »).

Le Cartel remet une image PNG **1080 × 1350** au partage natif, avec repli téléchargement et copie
du texte ; le texte ne lie jamais `/card/:id` et finit par l'origine.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `packages/shared/src/card-share.ts`, `packages/spec/src/share-card.spec.ts`, `.docs/01-architecture.md` §4.11 |
| 2 | la composition | `apps/web/src/lib/share-canvas.ts`, `apps/web/src/lib/card-share.ts`, `apps/web/src/components/card-share-button.tsx`, `apps/web/src/routes/card.$cardId.tsx`, `apps/web/src/content/card-detail.ts` |
| 3 | le banc et la preuve | `packages/e2e/tests/card-share.spec.ts`, `.docs/sessions/partage-carte/captures/` |

**Mesures, dans Docker (état final).** `ci:check` vert aux cinq étapes — lint 472 fichiers,
typecheck six workspaces, base préparée, **945 spécifications** sur 60 fichiers, 0 échec
(6 648 `expect()`), p95 du résumé d'Atlas **26,5 ms** pour un seuil de 200 ms. Banc E2E complet
sur base neuve : **201 cas, 0 échec, 0 instable** — `chromium` 135, `pwa` 8, `Pixel 7` 29,
`iPhone 13` 29.

**Écarts.** Carte photographiée = fixture du banc (`E2E-C-RARE-0`, 750 pts), faute de commune
réelle en base E2E ; branche `fallback-copied` non exercée (presse-papiers refusé en HTTPS
headless) ; l'annulation n'a pas de cas propre, `atlas-share.spec.ts` la verrouille sur le même
module `lib/share.ts`.

---

# Les surfaces superposées montent et se referment au doigt

**Statut : implémenté sur `main` (arbre de travail), non commité.**

Huit surfaces superposées partageaient huit mécaniques recopiées, aucune animée. Elles passent
toutes par une primitive unique, `apps/web/src/components/ui/sheet.tsx` : voile, entrée, sortie,
`Échap`, appui sur le fond et **fermeture au glissement vers le bas** sur mobile.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | la primitive | `apps/web/src/components/ui/sheet.tsx` (neuf), `apps/web/src/styles.css` (`.overlay-enter`, `.overlay-enter-mobile`, `.overlay-enter-fade`, `@keyframes overlay-fade-in`, neutralisation sous `prefers-reduced-motion`) |
| 2 | les huit surfaces | `components/layout/more-sheet.tsx`, `routes/tableau.tsx`, `components/trade/propose-trade.tsx`, `components/market/confirm-buy-dialog.tsx`, `routes/tableaux.tsx`, `components/atlas-share.tsx`, `components/revealed-cell-modal.tsx`, `routes/tickets.$ticketId.tsx` |
| 3 | le câblage | `components/layout/bottom-tab-bar.tsx` (`SheetHandle`) |
| 4 | le contrat | `DESIGN_SYSTEM.md` §8.3, `.docs/01-architecture.md` §4.9 |
| 5 | le banc | `packages/e2e/tests/mobile.spec.ts` (quatre cas neufs), attentes d'arrêt dans `design-system.spec.ts` et `atlas-share.spec.ts`, hygiène de `palmares.spec.ts` |

**Ce que la primitive possède, et ce qu'elle ne possède pas.** Elle porte le châssis : voile,
panneau, entrée, sortie, `Échap`, appui sur le fond, glissement, poignée optionnelle, verrou de
fermeture pour une mutation en vol. Chaque appelant garde son **ancrage, ses classes et son
contenu** — un `panelClassName` recopié à l'identique, un `header={(close) => …}` et des enfants.
Aucune surface n'a changé de largeur, de hauteur ni de vocabulaire.

**Trois entrées, parce qu'il y a trois ancrages.** `overlay-enter` monte du bas pour un panneau
collé au bord bas à toute largeur (feuille des salles, tiroir d'emplacement). `overlay-enter-mobile`
monte sur mobile et **n'apparaît qu'en fondu au-delà de `48rem`**, là où le panneau devient centré :
une translation combattrait le `transform` qui le centre. `overlay-enter-fade` ne fait que le fondu,
pour les panneaux centrés à toute largeur.

**La sortie est une transition, jamais une animation.** Elle part d'un clic comme d'un doigt, donc
la primitive la calcule : descente de la course restante si le panneau est collé au bord bas,
fondu sinon — et **jamais un `transform` sur un panneau centré**, qui écraserait son centrage.
Sous `prefers-reduced-motion`, la fermeture est immédiate.

**Le geste écoute `window`, et n'existe que pour un panneau posé en bas.** C'est `motion` qui le
décide, jamais une mesure de géométrie (un panneau dans un conteneur rembourré n'est jamais à un
pixel du bord). Les `pointermove`/`pointerup`/`pointercancel` sont filtrés par `pointerId` ;
posés sur l'élément, ils se perdaient au premier mouvement ample — la zone de préhension fait
64 px, et **WebKit n'accorde pas la capture de pointeur**. Seuils : 28 % de la hauteur, ou
0,55 px/ms ; en deçà, retour élastique de 220 ms.

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 466 fichiers, typecheck six
workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 588 `expect()`),
p95 du résumé d'Atlas **30,6 ms** pour un seuil de 200 ms. **Banc E2E complet : 198 cas, 0 échec,
0 instable** — `chromium` 132, `pwa` 8, `Pixel 7` 29, `iPhone 13` 29.

**Vérification visuelle (règle 10).** `.docs/sessions/feuille-montante/captures/` :
`feuille-a-mi-course-pixel7.png` et `-iphone13.png` (la feuille figée à mi-course, le texte de la
salle se lit au-dessus de son bord), et `tiroir-ouvert-390.png` (le tiroir d'emplacement au repos
à 390 px : poignée, en-tête, recherche, deux planches, aucun débordement).

# Rattrapage des scores de rénovation

**Statut : implémenté sur `fix/backfill-renovation-score` (depuis `main`), non commité.**

Les cartes COMMUNE/RUE rénovées **avant** le correctif du 2026-12-07 portaient encore `score_base`
alors que leur rareté avait déjà été élevée d'un palier. Le lot rattrape ces scores (jamais de
baisse) sans jamais payer rétroactivement : une semaine close n'est jamais réécrite, et les jours
passés concernés sont réglés **avant** la correction.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine pur | `packages/shared/src/renovation-backfill.ts` (neuf), `packages/shared/src/index.ts` |
| 2 | la spec pure | `packages/spec/src/renovation-backfill.spec.ts` (neuf) |
| 3 | l'orchestration | `apps/api/src/services/renovation-backfill.ts` (neuf) |
| 4 | la CLI | `apps/api/src/scripts/backfill-renovation.ts` (neuf), `apps/api/package.json` (`backfill:renovation`) |
| 5 | la spec d'intégration | `packages/spec/src/renovation-backfill-api.spec.ts` (neuf) |
| 6 | le contrat | `.docs/01-architecture.md` §2.4 |

**Dry-run par défaut.** `bun run --cwd apps/api backfill:renovation` liste ; `--apply` écrit ;
`--card <id>` (répétable) restreint à des cartes. Aucune migration, aucune colonne.

**En production** : `docker compose -f docker-compose.prod.yml exec api bun /app/backfill-renovation.js` (dry-run), puis `--apply` ; `--no-infer` coupe la voie du barème (seules les corrections référentielles sont écrites). Le bundle est livré à côté de `db-migrate.js`.

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 465 fichiers, typecheck sur les
six workspaces, base préparée, **932 spécifications** sur 59 fichiers, 0 échec (6 586 `expect()`),
p95 du résumé d'Atlas **34,9 ms** pour un seuil de 200 ms, charge d'un département de 900 communes
**360 927 octets**. Rapport à blanc sur la base de dev : **532 cartes balayées, 0 corrigeable par
le référentiel, 3 corrigeables par le barème** (les rues dont la base du référentiel avait bougé,
jusqu'ici signalées ambiguës), **16 déjà correctes, 0 ambiguë**, 0 tableau de la semaine courante
concerné, 0 jour figé.

# L'achat du Comptoir se confirme

**Statut : livré sur `feat/market-confirmation-achat` (depuis `main`), PR #127 vers `main`.**
L'achat partait au premier clic sur
« Acquérir » : un appui par erreur débitait le solde sans retour. Le clic ouvre désormais une
feuille de confirmation ; seul le bouton « Acheter » de cette feuille envoie la requête.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | la feuille de confirmation | `apps/web/src/components/market/confirm-buy-dialog.tsx` (neuf) |
| 2 | le câblage | `apps/web/src/routes/market.index.tsx` (`buyTarget`, `buyTriggerRef`, `handleBuyOpenChange`, `onBuy(trigger)`) |
| 3 | les libellés | `apps/web/src/content/market.ts` (`buyConfirm*`, `priceLabel`, `pointsLabel`) |
| 4 | le banc | `packages/e2e/tests/market-buy.spec.ts` (neuf), `packages/e2e/tests/mobile.spec.ts` (double-appui rejoué à travers la feuille) |

**La feuille.** `OverlayPortal`, `role="dialog"`, `aria-modal="true"`, titre et avertissement liés
par `useId` (`aria-labelledby` / `aria-describedby`), fermeture par « Annuler », `Escape` et clic
sur le fond. Le focus initial va sur **« Annuler »**, jamais sur l'achat : un
Entrée réflexe ne doit pas débiter le solde ; à la fermeture, il revient au bouton « Acquérir »
d'origine (la ref de la route, ou l'élément actif capturé à l'ouverture, un appui tactile ne
focalisant pas toujours le bouton). Pendant la requête, les deux boutons sont désactivés, l'achat
porte `aria-busy` et affiche « Achat… ». Un échec laisse la feuille ouverte et affiche
`marketErrorMessage` **dans** la feuille ; le bandeau global ne sert plus qu'une fois la feuille
refermée. Aucune couleur littérale : uniquement les jetons (`cabinet`, `vellum`, `brass`, `danger`).

**Mesures, dans Docker.** `bun run lint` vert (458 fichiers), `bun run typecheck` vert sur les six
workspaces, `bun run --cwd apps/web build` vert (API, web, service worker, PWA), `bun test
packages/spec` **896 pass / 0 fail** sur 57 fichiers (6 456 `expect()`, p95 du résumé d'Atlas
103,8 ms pour 200 ms). Banc E2E ciblé sur base neuve (`down -v`, `up -d --build`), **3 cas, 0
échec** : le cas neuf `market-buy.spec.ts` et le double-appui de `mobile.spec.ts`, rejoué à travers
la feuille, sur `Pixel 7` et `iPhone 13`.

**Vérification visuelle (règle 10).** La capture du cas neuf,
`packages/e2e/test-results/market-buy-…/confirmer-achat-1280.png`, a été relue : titre, rappel de
la carte (nom, catégorie et code, sceau Rare, score), prix « 421 écus » en laiton, avertissement,
« Annuler » et « Acheter », fond voilé, aucun débordement à 1280 px. Aucune capture à 390 px n'a
été prise : le banc mobile exécute le double-appui, pas la feuille, et la feuille est en
`max-w-md` + `p-4`, donc plus étroite que la fenêtre à 390 px par construction.

---

# Correctif — Les arrondissements PLM sont une seule commune

**Statut : livré sur `fix/import-plm-arrondissements` (depuis `main`, `3d3a175`).**

**Le problème.** La BAN publie les adresses de Paris, Lyon et Marseille **par arrondissement**
(`75101-75120`, `69381-69389`, `13201-13216`). `collectOdonymes` filtrait sur les seules communes
racines connues de `ref_communes` (`75056`, `69123`, `13055`), donc **toutes** ces lignes étaient
jetées en `unknownCommunes` : `commune_odonymes` restait quasi vide pour ces trois villes, et aucune
rue du jeu n'était compatible avec une carte Paris, Lyon ou Marseille — le défaut signalé en
production (« rue Vauban » incompatible avec Lyon). Second effet, silencieux : `nb_communes`, qui
pilote `rarete` et `score_base` par `rueRarity`/`rueScore`, comptait des arrondissements — un nom de
voie porté par les neuf arrondissements de Lyon valait `9` au lieu de `1`.

**La règle.** Un arrondissement est un toponyme d'adressage, pas une commune. `resolveCommuneCode`
(`packages/shared/src/commune-code.ts`) replie un code à cinq chiffres des trois plages sur sa
commune racine, et rend toute autre entrée inchangée (commune déjà racine, code de fixture `E2E-*`,
chaîne vide, longueur non conforme). `collectOdonymes` l'applique **avant** le test d'appartenance ;
le `Set` de liens et `stats.unknownCommunes` voient donc le code replié.

**Fichiers.** `packages/shared/src/commune-code.ts` (neuf), `packages/shared/src/index.ts`,
`scripts/import/src/ban.ts`, `packages/spec/src/plm.spec.ts` (neuf), `.docs/01-architecture.md`
§4.7, `.docs/02-database.md` §5, ce fichier. Aucune migration, aucun fichier de `apps/`.

**Réimport en production** (non destructif, aucun `TRUNCATE`) :

```sh
docker compose --profile tools run --rm dev bun run --cwd scripts/import start --merge
```

**Mesures, dans Docker.** `bun run lint` vert (455 fichiers), `typecheck` vert sur les six
workspaces et sur `scripts/import`, `bun test packages/spec` **896 pass / 0 fail** sur 57 fichiers
(6 458 `expect()`), dont les cinq cas neufs de `plm.spec.ts`.

**Vérification visuelle (règle 10).** Non faite, et sans objet : le correctif est une règle pure de
pipeline d'import, sans écran ni requête runtime ; il est couvert par les cas de `plm.spec.ts`.

---

# Le troc montre toute la collection

**Statut : implémenté sur `feat/troc-collection-complete` (depuis `main`, `9300ba6`), non commité.**

La proposition de troc ne montrait que les cinquante plus hautes cartes de l'ami, sans recherche,
filtre ni tri. Elle rend désormais **toute la collection libre**, avec son vrai total, et les deux
listes du dialogue — celle de l'ami comme la sienne — partagent un sélecteur : recherche par nom ou
code public, filtres par catégorie et par rareté, cinq tris. Aucune migration.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | l'API sans plafond de cinquante | `apps/api/src/services/trade.ts` (`loadFriendTradeCards` → `{ cards, total }`, anti-join `PENDING` avant troncature, plafond 5 000), `apps/api/src/routes/trades.ts` |
| 2 | le sélecteur partagé | `apps/web/src/lib/trade-picker.ts`, `apps/web/src/components/trade/card-picker-toolbar.tsx`, `apps/web/src/components/trade/propose-trade.tsx`, `apps/web/src/content/trade.ts`, `apps/web/src/lib/trade.ts` |
| 3 | les spécifications | `packages/spec/src/trade-picker.spec.ts` (neuf), `packages/spec/src/trade.spec.ts` |
| 4 | le contrat | `.docs/01-architecture.md` §2.9 |
| 5 | le cas E2E | `packages/e2e/fixtures/trade-fixture.ts` (six cartes pour l’ami), `packages/e2e/tests/trade.spec.ts` |

**La régression que le plafond cachait.** L'ancien `LIMIT 50` s'appliquait **avant** le filtre des
offres `PENDING` : une carte engagée au score bas n'était jamais rendue, donc jamais filtrée non
plus. La spec sème soixante cartes et engage la moins bien classée pour verrouiller l'anti-join.

---

# Correctif — La Rénovation donne des points

**Statut : implémenté sur `feat/renovation-score` (depuis `main`, `121ac91`), non commité.**

Une carte COMMUNE ou RUE révélée après un panneau Rénovation montait de rareté mais gardait son
`score_base`. Elle gagne désormais le **différentiel du barème d'édition**, sans plafond :
`score_carte = score_base + renovationBonus(palierIntrinsèque, nouveauPalier)`. REGION et
DEPARTEMENT ne changent pas — leur score est déjà `EDITION_SCORE[palier]`.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine | `packages/shared/src/scoring.ts` (`renovationBonus`) |
| 2 | l'API | `apps/api/src/services/draw.ts` (`resolveCardMeta`, branches COMMUNE et RUE) |
| 3 | les specs | `packages/spec/src/scoring.spec.ts`, `packages/spec/src/renovation-score.spec.ts` (neuf) |
| 4 | le contrat | `.docs/01-architecture.md` §2.4 / §2.6 / §2.10, `.docs/02-database.md` §4.2 |

Les cinq différentiels : +200, +350, +500, +750, +1 500. Nouveaux maxima : commune ≈ 4 414, rue
≈ 3 806, tableau parfait ≈ 76 740 (≈ 70 630 avant). 3 600 et 3 000 restent des exemples, jamais un
plafond.

# Phase 52 — L'Atlas au centre

**Statut : livrée sur `feat/atlas-central`, non commitée.**

**Ce que la phase ajoute.** Trois lots qui ne demandent **ni migration, ni table, ni colonne** :
le catalogue des médailles gagne quatre primes de territoire, le calcul les nourrit depuis
`user_cards`, et L'Atlas devient l'écran d'objectifs — le prochain département à compléter, les
compteurs de complétude et le lien vers les cartes manquantes du Cadastre.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le domaine | `packages/shared/src/achievements.ts` : métriques `communesOwned`, `ruesOwned` ; médailles `COLLECTION_COMMUNES_25` (60), `COLLECTION_COMMUNES_150` (180), `COLLECTION_RUES_25` (60), `COLLECTION_RUES_150` (180) |
| 2 | le calcul | `apps/api/src/services/achievements.ts` : deux `count(ref_code).distinct()` filtrés par catégorie, sur le modèle de `regionsOwned`, sans jointure sur le référentiel |
| 3 | L'Atlas au centre | `apps/web/src/routes/atlas.tsx` (panneau « Prochain objectif »), `apps/web/src/content/atlas.ts` (libellés) — **aucune requête neuve**, tout se déduit de `summary.departements[]` et `summary.regions[]` |

**L'invariant économique change, et c'est décidé.** Le catalogue ne vaut plus exactement un
`PACK_6000` : 37 médailles pour 6 000 écus deviennent **41 médailles pour 6 480 écus**, soit 8 %
au-dessus du plus gros pack. L'écart est volontaire — une médaille de territoire se collectionne,
elle ne s'achète pas ; un pack qui donnerait le catalogue complet rendrait la chasse au territoire
achetable. `ACHIEVEMENT_PAYOUT_TOTAL` reste calculé par `reduce`, jamais codé en dur.

**Deux assertions réécrites, aucune affaiblie — le contrat change.**
`packages/spec/src/achievements.spec.ts` passe à « 41 entrées » et « 6 480 écus », avec les quatre
nouvelles lignes du tableau attendu ; `packages/spec/src/packs.spec.ts` asserte que `PACK_6000`
reste à 6 000 et que le catalogue lui est **strictement supérieur**. Aucun autre cas n'a bougé.

---

# Phase 51 — Les pages géographiques (base `main`)

**Statut : livrée sur `feat/seo-pages-geo`, non fusionnée.**

**Ce que la phase ajoute.** Trois routes **publiques** (`/geo/regions`,
`/geo/regions/:code`, `/geo/departements/:code`), montées hors `authPlugin`, qui ne lisent
que le référentiel : 18 régions, 101 départements, leurs compteurs de rareté et le
classement de leurs communes. Aucune table de joueur, donc aucune question de
confidentialité et une réponse cachable.

**Le piège écarté, et c'est le cœur de la phase.** Une page par commune aurait produit
34 900 pages creuses au même titre — exactement ce que le sitemap des vitrines venait d'être
corrigé pour éviter. Le grain retenu est celui qui porte un fait unique : le classement des
communes d'un département par rareté.

**Le titre servi vient de la base, sans coûter une lecture par navigation.**
`services/geo-seo.ts` garde un index de 119 noms et de leurs compteurs pendant dix minutes,
`buildSeoHead` gagne une option `page` déjà résolue, et `static.ts` la remplit avant
l'injection. Côté navigateur, `seoForPath` rend `null` sur ces chemins : la page écrit son
titre quand la donnée est là, comme la vitrine.

**Deux détails qui auraient laissé un trou.** Le code de département accepte `2A` et `2B` ;
un `^[0-9]{2}$` aurait exclu la Corse. Et le sitemap n'écrit **aucun `lastmod`** sur ces
pages : `ref_*` n'a pas d'horodatage, on n'invente pas une fraîcheur.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base préparée,
**842 spécifications** sur 52 fichiers, 0 échec, p95 du résumé d'Atlas **39,3 ms** pour un
seuil de 200 ms. Banc E2E complet sur base neuve : **176 cas, 0 échec, 0 instable** — dont
les 2 cas neufs des pages géographiques (région → département, et tenue à 390 px).

---

# Phase 50 — Les archives du Palmarès (base `main`)

**Statut : livrée sur `feat/seo-archives-palmares`, non fusionnée.**

**Le défaut corrigé au passage.** `palmares_settlements.winners` était **écrit et jamais
relu** : la salle recalcule depuis `tableaux`, donc une fonte tardive peut réécrire
l'affichage d'une semaine déjà payée. L'archive publiée ne peut pas se permettre cette
divergence — elle cite un gagnant que le grand-livre doit confirmer.

**Ce que la phase ajoute.** Une route **publique** `GET /api/v1/archives/palmares/:label`
(montée dans `buildPublicRoutes`, hors `authPlugin`), qui lit le règlement gelé et joint le
pseudo, les quatre planches et le badge **à la lecture**, en lectures groupées. Le règlement
ne conserve que `{ rank, userId, tableauId | cardId, score }` : un tableau supprimé depuis
laisse le rang, le joueur et le score, avec `cards: []` — la page reste vraie et n'écrit
jamais « supprimé ». Une période non réglée répond `404` : c'est la ligne de règlement qui ouvre
l'archive, jamais la seule clôture de la semaine.

**Les titres ne coûtent aucune lecture.** `packages/shared/src/palmares-archive.ts` valide les
libellés (`2027-W53` a la forme, `isoWeekRange` tranche l'existence) et compose « Le Palmarès —
semaine 49 de 2026 ». Le `<head>` servi (`seo-html.ts`) et le titre du navigateur (`lib/seo.ts`)
dérivent du **même** module : aucune base interrogée à chaque navigation, donc aucun cache à
invalider.

**Le web.** `/archives/palmares` liste les semaines réglées ; `/archives/palmares/<label>` rend
le podium et les planches, sans session, et ne lie la vitrine que si `profile_public`. Les deux
routes portent le vocabulaire des archives (`content/palmares.ts`) et se lisent à 390 px.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base préparée,
**835 spécifications** sur 51 fichiers, 0 échec (6 193 `expect()`), p95 du résumé d'Atlas
**52,4 ms** pour un seuil de 200 ms. Banc E2E complet sur base neuve : **174 cas**, dont les
deux cas neufs des archives. Le premier passage a **trouvé un défaut dans mon propre cas** :
la fixture du Palmarès règle la semaine **courante**, pas la précédente, et l'assertion d'URL
échouait sur `2026-W49`. Corrigé (`currentWeekLabel()`), les deux cas repassent 2/2 ; les 173
autres cas étaient verts du premier coup. Aucune assertion n'a été retirée.

---

# Phase 49 — La mesure (base `main`)

**Statut : livrée sur `chore/analytics-evenements`, non fusionnée.**

**Le constat n'était pas « il manque un outil ».** Umami était déjà chargé par
`apps/web/index.html` (`stats.hexamap.fr`, auto-hébergé) mais **aucun événement n'était
déclaré** : on mesurait des pages vues, pas un tunnel d'acquisition. Deux événements
suffisent — `signup` et `atlas_share` — et le troisième candidat, « premier grattage »,
a été écarté : il demanderait un signal serveur que la réponse de grattage ne porte pas,
et l'inventer côté client produirait un chiffre faux.

**Le contrat est partagé, pas recopié.** `packages/shared/src/analytics.ts` ferme le
vocabulaire (`ANALYTICS_EVENTS`) et la charge utile de chaque événement. La charge utile
est une **liste blanche** : `signup` ne retient que `ref` (booléen), `atlas_share` que
`kind` et `native`. Un champ non déclaré est écarté, donc aucune adresse électronique ne
peut atteindre le collecteur par mégarde. `apps/web/src/lib/analytics.ts` n'ajoute que le
collecteur : `track()` est un no-op si `window.umami` est absent, bloqué ou en erreur.

**Décision de confidentialité.** Le second script du collecteur (rejeu de session) est
retiré de `index.html` : l'exemption qui couvre une statistique anonyme sans cookie ne
couvre pas l'enregistrement d'un parcours individuel. La mesure agrégée n'en dépend pas.

**L'attribution est une convention, pas un espoir.** TikTok ne transmet pas de référent
exploitable depuis une bio : chaque vidéo porte
`?utm_source=tiktok&utm_medium=bio&utm_campaign=<id-de-spec>`, une campagne par vidéo.
`?ref=` reste réservé au parrainage.

**Mesuré dans Docker.** `ci:check` vert aux cinq étapes — lint 432 fichiers, typecheck,
base préparée, **818 spécifications** sur 49 fichiers, 0 échec (6 125 `expect()`), p95 du
résumé d'Atlas **37,4 ms** pour un seuil de 200 ms. Le même banc E2E que la phase 50 couvre
ce lot : aucun parcours n'est cassé par un collecteur absent ou bloqué.

---

# Phase 48 — La découvrabilité SEO (base `main`)

**Statut : livrée sur `feat/seo-decouvrabilite`, non commitée.** `main` est la branche
vivante ; `v2` est obsolète (176 fichiers et 22 943 lignes en retard) et n'est pas touchée.

**Le défaut trouvé avant d'écrire une ligne.** `hexamap.fr` servait le **tableau de bord**
sur `/`, et renvoyait tout visiteur anonyme vers `/login`. La page de présentation vivait sur
`/home`, et le `sitemap.xml` annonçait `/` — une URL en `noindex`. La porte d'entrée du jeu
était un formulaire de connexion, et le seul contenu public n'était pas celui qui était
annoncé aux moteurs.

**La bascule.** `/` rend la présentation publique, `/home` redirige vers `/`, `/releve` rend
le tableau de bord, `/login` reste Le Seuil. Seize cas E2E visaient l'ancien tableau de bord
sur `/` et ont été repointés vers `/releve`, sans alléger une assertion.

**Ce que la phase ajoute.** Une table de métadonnées unique dans
`packages/shared/src/seo-meta.ts` (consommée par le web **et** par l'API), et surtout des
métadonnées **servies** : `apps/api/src/lib/seo-html.ts` retire le titre, la description et
la canonique statiques du `index.html` de repli, puis injecte titre, description, canonique
absolue, `robots`, Open Graph, Twitter et un second bloc JSON-LD (`WebSite` partout,
`VideoGame` sur `/`, `BreadcrumbList` sur `/rarete`). L'origine vient de `PUBLIC_ORIGIN`,
jamais de l'en-tête `Host`. Le repli SPA porte désormais un ETag qui inclut le hachage du
chemin : sans lui, un `If-None-Match` aurait servi la page A pour la page B.

**Origine canonique.** `PUBLIC_ORIGIN` avait pour défaut `http://localhost:8080` et n'était
pas définie en production : `robots.txt` et `sitemap.xml` auraient annoncé `localhost`. Le
défaut est désormais l'origine de `APP_URL`, et `docker-compose.prod.yml` pose
`PUBLIC_ORIGIN: ${PROD_APP_URL}`.

**Deux corrections de contrat.** Une page `noindex` ne porte plus de canonique (les deux
directives se contredisent) ; et le retour du 404, libellé « Revenir au Seuil », menait un
joueur connecté sur son tableau de bord — le libellé devient « Revenir au cabinet », et le cas
est couvert des deux côtés (connecté → `/releve`, anonyme → `/login`).

**Mesuré dans Docker.** `lint` 425 fichiers, `typecheck` six workspaces, **52 spécifications**
sur `static` + `seo` + `seo-meta` + `compression` (37 après le retrait de la canonique
`noindex`), `build` API + web + service worker + PWA. Banc E2E **complet 172 cas, 0 échec,
0 instable**, joué deux fois — avant et après la correction de la canonique. Le premier
passage avait trouvé le seul vrai défaut de la bascule (le retour du 404).

**Preuve visuelle (règle 10).** `.docs/sessions/seo-decouvrabilite/captures/accueil-1280.png`
et `accueil-390.png` : la présentation publique à la racine, sans débordement horizontal à
390 px. Le HTML servi est lu sur l'API réelle du banc : `og:image` absolu en 1200 × 630,
canonique `https://hexamap.test/`, `noindex` sur `/collection` et sur un chemin inconnu,
`sitemap.xml` limité aux pages indexables.

**Ce qui reste.** Le jeton Search Console (`GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`)
est câblé mais vide : il appartient à l'exploitant. Les archives du Palmarès et une page par
région restent à décider — ce sont des salles, pas du réglage SEO.

---

# La v2 — implémentée, non fusionnée

## Statut

- **Phase** : v2.0 et v2.1 — les douze phases (32 à 43) sont **fusionnées dans `v2`**
- **État** : `v2` est poussée à `9f8bf9c` et **vérifiée sur place** — `ci:check` vert
  (**548 spécifications**, 28 fichiers, 0 échec) et banc E2E complet (**106 cas**). Aucune pull
  request ouverte. Les huit vagues sont fusionnées (#71, #72, #76, #77, #78) ou fermées avec
  explication (#73, #74, #75, dont le contenu est arrivé par `feat/v2-wave-8`).
- **Priorité** : P1
- **Mis à jour** : 2026-12-03
- **Branche** : `v2` — c'est elle qui porte la v2 ; `main` n'a rien reçu
- **Accumulation** : `feat/v2-wave-1` … `feat/v2-wave-8` ; `feat/v2-wave-8` porte les douze
  phases et a été fusionnée dans `v2` (`ca0d0d0`)
- **Phase 44 (v2.1)** : Le Palmarès compétitif est **livré sur
  `feat/v2-44-palmares-competitif`, non fusionné** — six lots, migration `0025_palmares_competitif`,
  `ci:check` vert (730 spécifications, 43 fichiers) et banc E2E complet vert (155 cas, base neuve).
  La PR de phase appartient au lanceur.

## Objectif

Trois demandes ouvertes côté produit, et une quatrième à moitié construite : **voir sa collection
sur une carte** (L'Atlas, trois niveaux, descente guidée), **être prévenu de ce qui arrive** (Le
Guichet et sa cloche, puis La Sonnette), **gérer son compte et échanger** (Les Comptes, La Vitrine,
Le Troc, L'Atelier, Le Palmarès), avec **Le Cadastre filtrable** alimenté par la carte. Écartés et
restés écartés : enchères, guildes, objectifs hebdomadaires, partage d'image, rues sur la carte,
comparaison inter-joueurs, chat, SSE et websockets.

## Les douze phases

| Phase | Salle / objet | Branche | Migration | PR |
| --- | --- | --- | --- | --- |
| 32 | Le Socle | `feat/v2-32-socle` | `0014_ref_integrity` | #59 → `v2` |
| 33 | la donnée de l'Atlas | `feat/v2-33-assemblage-data` | `0015_atlas_paths` | #61 |
| 34 | l'API de l'Atlas | `feat/v2-34-assemblage-api` | — | #62 |
| 35 | L'Atlas (la salle) | `feat/v2-35-assemblage-salle` | — | #65 |
| 36 | Le Cadastre filtrable | `feat/v2-36-cadastre` | — | #67 |
| 37 | Les Comptes | `feat/v2-37-comptes` | — | #63 |
| 38 | La Vitrine, la planche | `feat/v2-38-vitrine-planche` | — | #60 |
| 39 | Le Guichet | `feat/v2-39-guichet` | `0016_notifications` | #64 |
| 40 | Le Troc | `feat/v2-40-troc` | `0017_trade_offers` | #66 |
| 41 | L'Atelier | `feat/v2-41-atelier` | `0018_card_source` | #68 |
| 42 | Le Palmarès | `feat/v2-42-palmares` | `0019_tableau_score` | #69 |
| 43 | La Sonnette | `feat/v2-43-sonnette` | `0020_push` | #70 |

Les douze pull requests sont **en brouillon**. Seule #59 cible `v2` ; les onze autres ciblent la
branche d'accumulation de leur vague parente, dans l'ordre des vagues. Aucune n'a été fusionnée.

## Phase 44 — Le Palmarès compétitif (v2.1)

**Statut : livrée sur `feat/v2-44-palmares-competitif`, non fusionnée.** La phase ajoute une salle
à deux onglets (La Semaine, Le Jour), la couronne de composition personnelle et inéligible deux
semaines, les badges or/argent/bronze posés sur l'objet gagné, le règlement idempotent (écus et
charges bonus) et le second seau de charges.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/02-database.md` §4.13, `.docs/01-architecture.md` §2.5/§2.6/§2.8, `.docs/07-roadmap-v2.md` |
| 2 | le domaine et ses specs pures | `packages/shared/src/palmares.ts`, `tableau-signature.ts`, `badges.ts`, specs |
| 3 | la migration | `0025_palmares_competitif`, `packages/db/src/schema.ts`, `migrator.ts` |
| 4 | l'API et le règlement | `routes/palmares.ts`, `services/palmares*.ts`, charges bonus, badges |
| 5 | le web | deux onglets, `PalmaresBadge`, La Planche modifiable, carnet à deux seaux |
| 6 | le banc E2E et la mesure | `packages/e2e/fixtures/palmares-fixture.ts`, `tests/palmares-competitif.spec.ts` |

Mesures du lot 6, dans Docker : `ci:check` vert (**730 spécifications**, 43 fichiers, 0 échec ;
p95 du résumé d'Atlas 21,2 ms) et banc E2E complet vert sur base neuve (**155 cas** : `chromium` 98,
`pwa` 7, `Pixel 7` 25, `iPhone 13` 25), 0 échec, 0 instable. Détail, écarts et défaut consigné dans
`.docs/sessions/palmares-competitif/{plan,review,journal}.md`.

## Phase 45 — La fonte élève l'emplacement (v2.2)

**Statut : livrée sur `feat/v2-45-fonte-eleve-tableau`, non fusionnée.** Une copie posée dans un
tableau n'est plus « engagée » pour L'Atelier : la fonte la consomme, et la carte produite — même
catégorie, même `ref_code`, rareté supérieure — reprend l'emplacement dans tous les tableaux du
joueur qui la citaient. Le score du tableau est réécrit par `evaluateTableau` dans la transaction,
la composition élevée est réenregistrée et hérite de la couronne, et un tableau d'une semaine close
est réglé (`settleWeek`) avant la réécriture.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/01-architecture.md` §2.5/§2.10, `.docs/02-database.md` §4.4/§7.1, `.docs/11-atelier.md` §5/§5.1/§6/§9 |
| 2 | l'API et la fonte | `services/atelier.ts`, `routes/atelier.ts` (`tableaux`), `services/palmares-settlement.ts` (garde `isTransaction`) |
| 3 | les spécifications | `packages/spec/src/atelier-api.spec.ts` (trois cas réécrits, deux cas neufs) |
| 4 | l'écran | `apps/web/src/routes/atelier.tsx`, `content/atelier.ts` |
| 5 | le banc | `packages/e2e/fixtures/atelier-fixture.ts`, `tests/atelier.spec.ts` |

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint, typecheck, base, **740
spécifications** sur 43 fichiers, 0 échec, p95 du résumé d'Atlas **14,8 ms** pour 200 ms. Banc E2E
complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) : **157 cas, 0 échec,
0 instable** — `chromium` 100, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25.

**Défaut trouvé et corrigé.** `settleWeek(trx, …)` promettait d'exécuter en ligne dans une
transaction existante, mais son garde `exec instanceof Kysely` est vrai pour un `Transaction`
(Kysely 0.29 la fait hériter de `Kysely`) : il tentait une transaction imbriquée, que Kysely
refuse. Le garde lit désormais `!exec.isTransaction`.

**Ce qui n'est pas traité.** La vente ou le troc d'une carte posée dans un tableau n'est pas
corrigé : la carte quitte la collection, l'emplacement se vide (`on delete set null`) et
`tableaux.score` reste figé — défaut antérieur, hors périmètre de cette phase.

## Phase 46 — Le Partage de L'Atlas (v2.3)

**Statut : livrée sur `feat/v2-46-partage-atlas`, non fusionnée.**

**Objectif.** Un bouton « Partager » sur `/atlas` compose deux images PNG 1080 × 1350 dans le
navigateur — « Ma carte de France » et « Mes statistiques » — et les remet au partage natif, avec
un repli téléchargement et copie du texte. Les statistiques comptent les lieux **uniques** possédés
(`count(distinct user_cards.ref_code)`) et la complétude par région. Aucune chaîne de rendu serveur
n'est ajoutée : l'Open Graph côté serveur reste hors périmètre et fera l'objet d'une phase séparée.

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat et le domaine | `.docs/01-architecture.md` §4.11, `.docs/07-roadmap-v2.md`, `.docs/03-active-task.md`, `packages/shared/src/atlas-share.ts`, `packages/shared/src/index.ts`, `packages/spec/src/share-atlas.spec.ts` |
| 2 | l'API | `apps/api/src/routes/atlas.ts` (`GET /atlas/share`), `apps/api/src/services/atlas.ts`, `packages/spec/src/atlas-api.spec.ts` |
| 3 | le web | `apps/web/src/routes/atlas.tsx`, `apps/web/src/lib/atlas-share.ts`, `apps/web/src/content/atlas.ts` |
| 4 | le banc E2E | `packages/e2e/tests/atlas-share.spec.ts` |

**Mesures, dans Docker.** `ci:check` vert aux cinq étapes — lint 409 fichiers, typecheck, base,
**759 spécifications** sur 44 fichiers, 0 échec (5 097 `expect()`), p95 du résumé d'Atlas **21,9 ms**
pour 200 ms. Banc E2E complet sur base neuve (`down -v`, `up -d --build`, `run --rm playwright`) :
**164 cas, 0 échec** — `chromium` 107, `pwa` 7, `Pixel 7` 25, `iPhone 13` 25 — dont les 6 cas neufs
du partage et 1 cas de régression du marché.

**Preuve visuelle (règle 10).** Deux images composées à taille réelle avec le référentiel complet et
le compte de dev, dans `.docs/sessions/partage-atlas/captures/` :
`carte-reference-complete.png` et `statistiques-reference-complete.png`. Trois captures du banc :
`modale-carte-1280.png`, `modale-statistiques-1280.png`, `modale-390.png`.

**Défaut ancien corrigé au passage (règle 9).** `market-sell.spec.ts` supposait que la commune
`E2E-C-RARE-0` du combo était **unique** ; un tirage de ticket a produit une seconde copie, et deux
cas sont tombés. La règle du jeu autorise les doublons : les cas lisent désormais le compte du tiroir
et vérifient qu'une vente en retire exactement une, plus un cas de régression qui sème une seconde
copie et prouve la branche. Aucune assertion n'a été supprimée.

**Ce qui reste dehors.** L'Open Graph côté serveur, les métadonnées sociales et tout rendu d'image
hors du navigateur : un robot social n'exécute pas le JavaScript, et la chaîne de rendu serveur
n'existe pas.

## Phase 47 — Le Parrainage (v2.4)

**Statut : livrée sur `feat/v2-47-parrainage`, non fusionnée.** `ci:check` vert (**787
spécifications**, 47 fichiers, 0 échec, 6 005 `expect()`, p95 du résumé d'Atlas **36,0 ms** pour
200 ms) et banc E2E complet vert sur base neuve (**166 cas** : `chromium` 109, `pwa` 7, `Pixel 7`
25, `iPhone 13` 25), dont les deux cas neufs du parrainage.

**Objectif.** Chaque joueur reçoit un **lien de partage unique** (`/register?ref=CODE`). Quand un
filleul inscrit par ce lien a **gratté au moins 6 tickets distincts**, le parrain touche **50 écus**
et le filleul **1 charge bonus**, au plus **10 filleuls rémunérés par parrain et par mois UTC**.
Aucun achat n'est requis ; `REFERRAL_PAYOUTS_ENABLED` coupe écus et charges sans rien retirer.

**Décisions du titulaire (2026-12-04).** 50 écus par filleul (ni 25 ni 100), plafond de 10 par mois
(et non aucun), cadeau au filleul : 1 charge bonus (et non 50 écus ni rien).

| Lot | Objet | Fichiers |
| --- | --- | --- |
| 1 | le contrat | `.docs/02-database.md` §4.1/§4.6/§4.10/§4.14, `.docs/01-architecture.md` §2.8/§2.11, `.docs/07-roadmap-v2.md` |
| 2 | le domaine pur | `packages/shared/src/referral.ts`, `packages/spec/src/referral.spec.ts` |
| 3 | la migration | `0026_referral`, `packages/db/src/schema.ts`, `migrator.ts`, spec de rejeu |
| 4 | l'API | `services/referral.ts`, `routes/referral.ts`, `routes/tickets.ts`, `services/config.ts`, spec |
| 5 | le web | `routes/register.tsx`, `routes/compte.tsx`, `lib/referral.ts`, `lib/atlas-share.ts`, contenu |
| 6 | le banc | `packages/e2e/tests/referral.spec.ts` |

## Preuves par vague

Mesures faites **dans Docker**, sur la branche d'accumulation de chaque vague, par `ci:check`
(lint, typecheck, préparation de la base, spécifications) **et** par le banc E2E complet, avant
d'accumuler la vague suivante.

| Vague | Phases | Specs | E2E |
| --- | --- | ---: | ---: |
| 1 | 32 | 348 | 72 |
| 2 | 33 · 38 | 371 | 75 |
| 3 | 34 · 37 | 408 | 82 |
| 4 | 35 · 39 | 418 | 92 |
| 5 | 36 · 40 | 469 | 101 |
| 6 | 41 | 487 | 102 |
| 7 | 42 | 506 | 103 |
| 8 | 43 | 548 | 105 |

Le compte d'`expect()` n'est pas un invariant (certaines assertions vivent dans une boucle sur le
référentiel) : les chiffres stables sont le nombre de **spécifications** et le nombre de **cas
E2E**. Aucun `skip`, aucun `.fixme`, aucun délai relâché n'a été ajouté sur ces huit passages.

## Les huit défauts du lanceur corrigés

Aucun ne vivait dans le code du jeu ; tous venaient de l'outillage qui enchaîne les phases.

1. **Réinstallation des dépendances après une fusion** — une fusion qui touche `package.json` ou le
   verrou laissait un `node_modules` périmé, et la phase suivante échouait au typecheck.
2. **Réutilisation d'un worktree existant à la reprise** — `--keep` laissait les worktrees en
   place ; une relance retrouvait le chemin occupé et `git worktree add` échouait en `fatal: already
   used by worktree`, alors que le lanceur venait d'annoncer « reprise ». L'arbre est désormais
   réutilisé quand il est déjà monté sur la branche demandée.
3. **Migrations sérialisées et base préparée avant les workers** — `runMigrations` prend un
   `pg_advisory_lock` tenu sur une seule connexion, et la base de test est préparée une fois,
   sérialement, avant que les fichiers de spec ne s'exécutent en parallèle.
4. **`prepare` renommé `db:prepare`** — `prepare` est un crochet de cycle de vie npm : le nommer
   ainsi le faisait exécuter par tout `bun install`, et cassait le build de l'image.
5. **Refus d'une phase sans commit** — une session qui rendait la main sans avoir committé laissait
   une branche identique à sa base, où `ci:check` est vert parce qu'il n'y a rien à casser. Le
   lanceur compte désormais les commits au-delà de la branche de base et refuse la phase à zéro.
6. **Refus d'accumuler un worktree non propre** — le complément du précédent : une session peut
   aussi laisser du travail **sur le disque**. `ci:check` le voit et passe au vert, la fusion ne
   transporte que la branche, et le travail disparaît. Le contrôle a lieu **après la session et
   avant l'accumulation**, et nomme les fichiers en cause.
7. **Message de conflit de fusion corrigé** — le message annonçait une résolution qui n'avait pas
   eu lieu (voir la session, plus bas).
8. **Interdiction de finir un tour en attendant un sous-agent** — une session qui s'arrêtait en
   attendant un sous-agent rendait la main sans rien committer, et le lanceur croyait la phase
   finie.

## Ce qui reste à faire

1. **Relire `v2`** — c'est l'état de référence désormais, et il a été mesuré sur place, pas sur
   une branche. Les douze pull requests de phase sont fusionnées ou fermées ; les branches de
   phase ont été supprimées sur l'origine après fusion.
2. **`main` n'a rien reçu** : une release fusionne `v2` dans `main`, sur demande explicite,
   jamais automatiquement.
3. **`GET /tableaux` recalcule encore le score** alors que `tableaux.score` existe depuis `0019` :
   deux surfaces, deux valeurs possibles pour le même tableau. Le Palmarès ne lit que la colonne
   figée ; unifier demanderait de toucher une attente gelée de `packages/spec/src/tableaux.spec.ts`.
   À trancher avant que la divergence ne devienne réelle.
4. **La suppression de compte reste derrière `LEGAL_PAGES_ENABLED`** tant que la PR #58 (documents
   légaux) n'est pas fusionnée : on ne publie pas une suppression de compte dont la politique de
   confidentialité répond `404`.
5. **Le test de charge de l'Atlas (`p95 ≤ 200 ms`) a expiré une fois sous contention** — p95 mesuré
   **23 ms** en vague 3, **61 ms** aujourd'hui. Il faudra réduire la concurrence des fichiers de
   spec ou isoler ce test de mesure.
6. **`market — un double-appui n'achète qu'une fois` a été instable une fois** (2 appels au lieu de
   1, passé au retry) : à surveiller, non expliqué.
7. **Le service `dev` monte `./node_modules:/app/node_modules`**, donc le `bun install` du lanceur
   installe dans le `node_modules` de l'arbre principal et pas dans celui du worktree. Sans effet
   aujourd'hui, latent sinon.
8. **L'Atelier est livré sur `feat/v2-atelier`, non commité** : conception (`.docs/11-atelier.md`),
   plan (`.docs/12-plan-atelier.md`), lots A à E verts. Il attend son découpage de commits et sa
   pull request vers sa base (`main` — `v2` était 21 commits derrière et 0 devant).

---

# L'invitation de carte finit par le lien de parrainage

## Statut

Clos — code, banc ciblé, banc complet et `ci:check` verts.

## Objectif

Le partage d'une carte depuis Le Cartel terminait son texte par l'origine nue. Il doit finir par le
lien de parrainage du joueur (`…/register?ref=<code>`), avec repli silencieux sur l'origine quand la
route échoue.

## Ce qui a changé

- `apps/web/src/lib/referral.ts` — `referralShareUrl(queryClient, origin)` résout le lien au geste :
  `queryClient.fetchQuery(referralQueryOptions())` puis `referralLink`. Toute erreur ou tout code
  absent rend l'origine, sans annonce et sans blocage.
- `apps/web/src/components/card-share-button.tsx` — le clic résout le lien (`useQueryClient`) avant
  de composer : la page d'une carte ne crée aucun code de parrainage à l'ouverture.
- `apps/web/src/lib/card-share.ts` — `shareCardImage(card, url)` reçoit l'URL choisie ; le module ne
  lit plus `window.location.origin`. La phrase de `cardShareInvitation` est inchangée.
- `packages/e2e/tests/card-share.spec.ts` — le cas natif et le cas de repli exigent
  `/register?ref=` suivi de dix caractères de l'alphabet (relus par `isReferralCode`), et l'absence
  de `/card/`. Le presse-papiers simulé retient désormais le texte copié pour le vérifier.
- `.docs/01-architecture.md` — §4.11 : l'invitation finit par le lien du joueur, repli sur
  l'origine ; §2.11 : Le Cartel rejoint L'Atlas parmi les surfaces de partage.
- `.docs/INDEX.md` régénéré (`bun run docs:index`) pour que l'étape « Documentation » de la gate
  reste verte.

## Vérification (Docker uniquement)

1. `bun run typecheck` — vert.
2. `bun run lint` — vert, après reformatage de la signature de `shareCardImage` sur une ligne.
3. `packages/e2e/tests/card-share.spec.ts` sur base neuve — 3/3 verts.
4. `bun run ci:check` — gatekeeper vert (945 specs et 2 mesures de charge).
5. Banc E2E complet sur base neuve — 201/201 verts (10,3 min).

---

## 2026-12-09 — Les Easter eggs, dix succès secrets

Dix succès invisibles avant déblocage, qui versent des écus **une seule fois par compte** et parfois
un titre. Aucun catalogue, aucun compteur, aucun indice : la découverte ouvre une modale, puis une
section privée du profil.

## Ce qui a changé

- Migration `0027_secrets` — `user_secrets` (clé primaire `(user_id, secret_key)`),
  `user_profiles.title`, `user.last_seen_at`. Contrat en `02` §4.15, §2 et §4.6
  (`reason = SECRET`, neutre).
- `packages/shared/src/secrets.ts` — dix définitions et quatre prédicats de tableau, **hors du
  barrel** : un test prouve que `@hexamap/shared` n'en expose aucun, donc le web ne l'embarque pas.
- `apps/api/src/services/secrets.ts` — `unlockSecrets` (verrou `user`, `on conflict do nothing
  returning`, grand-livre, une mise à jour du solde, interrupteur des versements) et les conditions
  du grattage, du Cadastre, du Palmarès, du marché et de la session.
- Hooks : tableaux, grattage, acquisition de carte, règlement du Palmarès, vente au marché,
  création de session. `GET /secrets` privé ; `PATCH /profile/title` validé contre `user_secrets` ;
  la réponse `201` des tableaux porte `unlocked`.
- Front : titre avant le pseudo, section « Secrets » invisible tant qu'aucun secret n'est trouvé,
  modale de révélation, sélecteur de titre.
- Total : **11 030 écus à vie**, cinq titres.

## Décisions

- Le score remarquable (repdigit, suite) est **impossible** : tout score est un multiple de 25.
  Remplacé par Le Carré magique (×5 avec quatre épiques).
- Le Cadastre se compte par catégorie : la carte Gironde ne vaut pas la carte Nouvelle-Aquitaine.
- `UNIFORME` se débloque sur quatre communes (9 % des mains), assumé, une fois 250 écus.
- `VENDREDI_13` exige la minute 13 h 13 : c'est un mythe, pas une récompense atteignable.
- Une spec existante a été resserrée (`palmares-competitif.spec.ts` filtre `PALMARES`) parce qu'un
  tableau de quatre communes débloque désormais `UNIFORME` ; `account.spec.ts` accueille `title`.

## Vérification (Docker uniquement)

1. `bun run ci:check` — **6/6**, 999 specs, 2 mesures de charge, p95 Atlas 19,1 ms.
2. Aucun import de `@hexamap/shared/secrets` dans `apps/web`.
3. **Vérification navigateur non faite** : aucun navigateur disponible dans la session. Le
   déblocage est prouvé par `secrets-api.spec.ts`, `secrets-title.spec.ts`,
   `secrets-conditions.spec.ts` et `secrets-5b.spec.ts` ; la modale et la section privée restent à
   voir à l'écran.
4. Aucun commit : la livraison n'a pas été demandée.

### Décision finale — le Cadastre reste strict (18 régions, 101 départements)

La couverture géographique a été essayée puis rejetée : elle débloquait le secret avec 33 cartes de
département, parce que les cartes de commune couvraient les départements manquants. La règle finale
est « une carte RÉGION pour chacune des 18 régions **et** une carte DÉPARTEMENT pour chacun des 101
départements, quelle que soit la rareté » ; communes et rues ne comptent pas. Le référentiel de dev a
été nettoyé de ses lignes de test (`fe52d8a6`, `ee368bb0`) et annonce désormais 18 et 101. Tests et
description à jour, `ci:check` 6/6, 1001 specs.

Le déblocage de `Raumain` et son versement de 3 000 écus ont été annulés pour rester cohérents avec
la règle. Le compte garde `UNIFORME` et `CARRE_MYTHIQUE`, 8 régions sur 18 et 33 départements sur
101. Les 18 cartes `DEPARTEMENT` et les 6 cartes hautes en `source='REWARD'` restent comme jeu de
test : elles se retirent par `delete from user_cards where user_id=(…'raumain') and source='REWARD'`.

---
## 2026-12-10 — Correctif : la mesure ne charge que sur le domaine public

### Ce qui a changé

- Le collecteur Umami n'est plus chargé par `apps/web/index.html` : `installAnalytics()`
  (`apps/web/src/lib/analytics.ts`) l'installe, et seulement si `isAnalyticsHost()` reconnaît
  l'hôte courant. Une build locale, une prévisualisation et le banc e2e (`hexamap.test`) n'émettent
  donc plus de hits au vrai Umami.
- `recorder.js` est retiré : le rejeu de session n'était pas censé être chargé, le code rejoint
  enfin la documentation.
- `ANALYTICS_HOSTS` et `isAnalyticsHost()` vivent dans `packages/shared/src/analytics.ts` et sont
  couverts par `packages/spec/src/analytics.spec.ts` : casse et point racine tolérés, suffixes
  trompeurs (`nothexamap.fr`, `hexamap.fr.evil.com`, `hexamap.fr:443`) refusés.

### Vérification (Docker uniquement)

- `bun test packages/spec/src/analytics.spec.ts` — 16 pass, 0 fail.
- `bun run typecheck` — vert.
- `.docs/INDEX.md` régénéré par `bun run docs:index`.
- Aucun commit : la livraison n'a pas été demandée.

---
## 2026-12-10 — La Chronique du lieu

Chaque région, département et commune porte désormais un court récit : un résumé d'article
Wikipédia FR et jusqu'à trois repères chiffrés de Wikidata, rendus dans un bloc dédié sous le
Cartel.

### Ce qui a changé

- Migration `0028_chroniques` — `ref_chroniques` (clé polymorphe `(ref_type, ref_code)`,
  `resume`, `faits` jsonb, `source_titre`, `source_url`, `licence`, `wikidata_id`, `fetched_at`).
  Contrat en `02` §4.16 ; la migration est rejouable et une spec la rejoue deux fois.
- `packages/shared/src/chronique.ts` — le résumé est nettoyé (appels de note retirés, espaces
  normalisés) et coupé à la dernière phrase complète sous 600 caractères ; un extrait de moins de
  80 caractères est ignoré. `faits` est borné à trois entrées ordonnées superficie → altitude →
  gentilé, sans libellé anglais et sans valeur « — ».
- `scripts/import/src/chroniques.ts` — le seul module qui parle à `query.wikidata.org`,
  `fr.wikipedia.org` et `www.wikidata.org`. Écriture en upsert, lots de 20 (limite de
  `prop=extracts`), retry borné (408/425/429/5xx et réseau, `Retry-After` honoré).
- API : la fiche de carte porte la chronique ; le Cartel la rend sous la planche, jamais sur la
  gravure ni le blason.
- Sous-commande `--chroniques` (`bun run --cwd scripts/import chroniques`), omissible dans le
  pipeline principal par `--skip-chroniques`.

### Décisions

- Wikipédia FR sous **CC BY-SA 4.0** : `source_url` est obligatoire, `source_titre` facultatif, et
  le crédit accompagne le texte. Wikidata sous **CC0**.
- Périmètre **18 régions / 101 départements / 34 869 communes** ; les rues n'ont pas de chronique.
- La pagination SPARQL avance **par curseur** (`?code` strictement supérieur au dernier code reçu,
  tri sur `?code`), jamais par `OFFSET` : un décalage se décale quand la fenêtre bouge, un curseur
  non. Le code de reprise est le plus grand code déjà écrit, lu dans la base, donc un import
  interrompu repart où il s'est arrêté ; `--force` repart de zéro. Un curseur non fiable est
  échappé, jamais injecté brut.

### L'incident, et son correctif

L'import des communes a heurté des `5xx` de `query.wikidata.org` sur de gros lots : le corps
n'était pas du JSON mais une page d'erreur, et le module pouvait la lire comme un résultat vide —
la commune passait sans chronique et sans trace. Le correctif lit le corps de façon défensive
(aperçu borné, journalisé), traite `5xx` comme réessayable avec recul et gigue, et ventile l'échec
par cause au lieu de compter un succès. Le référentiel n'a pas été touché.

### État de l'import

18 régions et 101 départements sont importés. Les communes restent à relancer : la reprise par
curseur repart du plus grand code déjà écrit, donc un second passage ne refait pas le travail
acquis.

### Vérification (Docker uniquement)

- `bun run ci:check` — **6/6**, **1 034 specs** sur 69 fichiers, 0 échec ; contexte injecté
  15,4 Ko / 19,5 Ko ; `p95` du résumé d'Atlas 74,4 ms sous contention, seuil 200 ms.
- `bun test packages/spec/src/chroniques.spec.ts` — 23 tests (migration rejouable, contraintes
  §4.16, découpe du texte, repères bornés, arguments, curseur, reprise).
- **Vérification navigateur non faite** : aucun navigateur dans la session ; le bloc du Cartel est
  couvert par le typecheck et la spec API, pas par un regard.

---

## 2026-12-10 — Dette de complexité : les 39 fichiers grandfatés sont payés

Suite directe de la gate : `biome.json` portait une entrée `overrides[]` nommant 39 fichiers dont
la complexité cognitive dépassait 15 (59 fonctions, de 16 à 86). La liste est désormais **vide**.

### La méthode

Un tableau de bord de suivi n'était pas le sujet : le chantier est mécanique mais long, donc une
session OpenCode par lot, **séquentielles**, dans l'arbre courant (aucun worktree, aucune branche,
aucun commit). Douze lots, groupés par cohésion (lib API, services, routes, composants, routes
web, specs, e2e), la plus lourde étant `atlas.tsx` (76), puis `friends.ts` (63) et
`tickets.spec.ts` (62).

Le contrat de chaque lot était mesuré, pas déclaré : la session devait retirer ses fichiers de la
liste grandfatée **et** repasser `biome check` sur eux (règle de nouveau active), `tsc --noEmit`,
puis les specs les couvrant. La boucle n'avançait pas si la mesure ne suivait pas.

### Ce qui a été trouvé

Trois relectures indépendantes (API 17 fichiers, front 15, specs/e2e 7) n'ont trouvé **qu'un écart
de comportement réel** : `requestedSlots` (`routes/tableaux.ts`) filtrait `id === undefined` là où
l'ancien code filtrait sur la véracité — un `?regionCardId=` **vide** serait devenu un
`403 CARD_NOT_OWNED` au lieu d'être ignoré. Corrigé, sémantique d'origine rétablie sur les quatre
emplacements.

Les autres retours étaient des nits d'extraction (paramètres > 4, duplication d'un chargeur
d'en-têtes), appliqués dans une passe de finition.

### Deux points ouverts, assumés

1. **Duplication des chargeurs de référentiels** : `routes/tableaux.ts` (`loadCardReferences`),
   `services/tableaux.ts` (`loadGeographyReferences`) et `services/profile.ts`
   (`chargerReferentiels`) réimplémentent les mêmes requêtes `ref_regions` / `ref_departements` /
   `ref_communes` / `commune_odonymes`. Le refactor en ajoute une troisième forme. Un
   `services/reference-loader.ts` partagé serait la bonne réponse ; hors périmètre de la
   complexité, donc noté plutôt que fait.
2. **Trois `biome-ignore` a11y préexistaient** (`atlas.tsx`, `collection.tsx`,
   `card-picker-toolbar.tsx`) alors que `GATE-NOTES.md` affirmait « zéro annotation ». La doc est
   corrigée et les trois sont listés avec leur justification ; les remplacer par du balisage
   sémantique est un travail d'interface séparé.

### Vérification (Docker uniquement)

- `bun run gate` — **exit 0**, `=== gate: verte en 85s ===`, 9 couches vertes,
  **1 032 specs / 0 échec**, 7 058 assertions, `biome` 0 erreur et **0 diagnostic de complexité**,
  `perf` `p95 = 37,2 ms`.
- Un passage intermédiaire a fait expirer `perf` (27,7 s de test) : la pile e2e tournait encore.
  Rejouée seule, `p95 = 40,2 ms`. C'est la sensibilité à la contention déjà documentée (§10.6),
  pas une régression.
- **Vérification navigateur non faite** : les routes web refactorisées sont couvertes par le
  typecheck et les specs, pas par un regard.

---

## 2026-12-11 — Guichet : familles, rangement par date, avis de vente détaillés

La salle empilait un panneau par `kind` : dix sections, la plupart à moitié vides, illisibles
dès qu'une semaine d'avis s'accumulait, et pires sur mobile.

### Ce qui change

- **Familles** — `packages/shared/src/notifications.ts` porte `NOTIFICATION_FAMILIES`
  (`SOCIAL`/`MARKET`/`TRADE`/`REWARD`), `NOTIFICATION_FAMILY` (table exhaustive
  `Record<NotificationKind, NotificationFamily>`) et `isNotificationFamily`. La salle classe par
  famille, jamais par `kind` brut.
- **Rangement** — `apps/web/src/routes/guichet.tsx` : une barre de filtres (`Tout`, `Non lues`,
  puis une puce par famille) et trois seaux de date (`Aujourd’hui`, `Ces 7 jours`, `Plus tôt`).
  Les lignes non lues gagnent un filet de laiton à gauche.
- **Filtres côté serveur** — la première version filtrait les pages déjà chargées : avec beaucoup
  d'avis, « Comptoir » pouvait annoncer « aucun avis » alors qu'il en existait. La relecture l'a
  relevé ; `GET /notifications` porte donc `family` et `unread`, appliqués **avant** la pagination
  keyset, et chaque filtre a sa clé de requête TanStack. `isNotificationFamily` garde le paramètre
  (422 sinon) ; un `kind` inconnu reste visible sous `Tout`/`Non lues`.
- **Avis de vente** — `MARKET_SOLD` porte `cardName` et `rarity`, `MARKET_BOUGHT` gagne
  `sellerPseudo` en plus. Le nom est résolu au point d'émission par le même helper que l'annonce
  (`resolveCardNoms`), sans requête supplémentaire, et n'est jamais écrit `null`. La phrase nomme
  désormais la carte et sa rareté : « Votre carte « X » (Légendaire) est partie pour 120 écus à
  Y. » Les avis déjà en base, sans `cardName`, gardent la phrase générique.
- **Pas de saut de page** — changer de filtre ne démonte plus la liste : `placeholderData:
  keepPreviousData` garde la page précédente pendant la requête, le conteneur réserve
  `min-h-[50vh]`, et une baisse d'opacité signale le rafraîchissement sans déplacer un pixel.
  Aucun `scrollTo` n'est appelé : c'est la hauteur du document qui reste stable.
- **Le panneau des offres suit sa famille** — `Offres reçues` / `Offres envoyées` ne s'affiche
  plus que sous `Échanges` : sous `Tout` et `Non lues`, il doublait les avis de troc et alourdissait
  la salle. Contrepartie assumée : une offre en attente n'est plus visible à l'ouverture, seulement
  après avoir choisi `Échanges`.
- **Copie** — `apps/web/src/content/guichet.ts` : `sections` et `otherSection` disparaissent,
  remplacés par `families`, `filters`, `buckets`, `emptyFilter`.

### Vérification (Docker uniquement)

- `bun run gate` — **exit 0**, `=== gate: verte en 51s ===`, **1 036 specs / 0 échec**,
  7 117 assertions, `perf` `p95 = 13,7 ms`.
- `packages/spec/src/notifications.spec.ts` : +4 specs — familles exhaustives, achat réel qui
  prouve `cardName`/`rarity`/`sellerPseudo` des deux côtés, `family`/`unread` filtrés côté serveur,
  et pagination filtrée sans fuite. Deux pseudos de test dépassaient 24 caractères (Better Auth
  répond 400) : raccourcis.
- **Vérification navigateur non faite** : aucun navigateur dans la session. Les sélecteurs E2E
  du Guichet sont réécrits (plus de section « Demandes d’ami »), mais la salle n'a pas été
  regardée à l'écran, ni sur mobile.

### Reste ouvert

- Les `TRADE_*` ne nomment toujours pas la carte échangée : leur charge utile n'est pas enrichie,
  à faire si le besoin se confirme.
- Un avis de vente ne porte pas `playerId` : le bouton « Voir le joueur » n'apparaît donc pas
  pour l'acheteur, même quand son pseudo est affiché.

## Copie — retrait du syndrome LLM (2026-12-12)

Audit de toute la copie visible, puis nettoyage en trois lots validés : mécanique (sur-titres,
doublons, chaînes utilitaires), médailles, et méta-commentaires/vitrine/vocabulaire serveur.
Environ 50 fichiers touchés, aucun commit.

- **Sur-titres** : `Mes ventes`, `Mes tableaux`, `LE GUICHIET`, `Tableau enregistré`,
  `Un secret se révèle`, `Le cabinet · La Boutique` — supprimés ou réduits au nom de salle.
- **Médailles** : 37 `description` qui ne faisaient que conjuguer le `label` supprimées ;
  le champ devient optionnel, `apps/api/src/services/achievements.ts` projette `?? ''`, et
  `routes/achievements.tsx` ne rend le paragraphe que s'il existe. Les critères réels
  (six paliers, rue unique, combo ×5, 10 000 écus de ventes) sont conservés.
- **Remplissage** : `pour le moment`, `pour l'instant`, `ici`, `ci-dessous` retirés des
  états vides et sous-titres ; les positions de type « ci-dessous » disparaissent aussi
  de `home.ts` et `rarete.ts`.
- **Vocabulaire serveur** : « le serveur tire », « importés », « côté serveur », « message
  signé » (webhook) reformulés pour le joueur.
- **Doublons** : `SESSION.loading` (16 occurrences) et `FALLBACK_MESSAGE` (19 fichiers `lib/`)
  centralisés dans `apps/web/src/content/` ; `INVERTED_RULE`, `FRIENDSHIP_ACCEPTED` partagés.
  `description`/`detail` de panneaux fusionnés ; clés et rendus orphelins supprimés.
- **SEO** : `/boutique/succes`, `/assemblage`, titres région/département différenciés sans
  élision fautive (`Île-de-France`, `La Réunion`) ; l'Atlas passe de « communes de » à
  « communes : » pour ses labels `sr-only`.
- **Relecture indépendante** : un défaut public trouvé (élision SEO), une assertion e2e
  devenue vide, un doublon et des placeholders résiduels — tous corrigés avant la gate finale.
- **Vérification** : `bun run gate` — **1 036 specs / 0 échec** ; le test de charge Atlas
  (p95 ≤ 200 ms) échoue quand il suit la suite complète (683 ms puis 3 814 ms) mais passe
  seul à **139,6 ms** : flake déjà documenté, non imputable au diff.
- **Reste** : vérification navigateur (aucun navigateur en session) et livraison sur demande.
  `apps/web/src/content/messages.ts` n'est pas suivi par git (nouveau fichier) : un commit
  devra l'ajouter explicitement.

### Suivi — compteur du Cadastre

La liste est virtualisée, pas paginée : « N cartes affichées sur M cartes · K groupes » et
« M cartes au total » se répétaient, et les groupes n'étaient pas définis à l'écran.
`collectionGroupsLabel` et `cardsShownLabel` sont supprimés ; seul `collectionTotalLabel`
(« M cartes au total ») reste. Les props `visibleCount`/`groupCount`/`total` du panneau de
filtres disparaissent, le helper e2e `counterLine` et son assertion aussi. L'`aria-live` qui
annonçait le nombre filtré part avec la ligne : à rétablir en `sr-only` si l'annonce lecteur
d'écran est jugée nécessaire.

## 2026-12-12 — Exemplaires : meilleur score, vente explicite, origine du score

### Le problème

La vignette de collection montrait « une carte, 3 exemplaires, un score » sans dire quel
exemplaire portait ce score. `groupExemplaires` retenait le plus récent, et `ExemplaireEntry`
n'avait même pas de `score`. À la vente, la fiche envoyait `card.id` du représentant : on pouvait
vendre un autre exemplaire que celui regardé. Enfin, une carte rénovée et une carte de base
étaient indistinguables : `source` est écrasé à `MARKET` à l'achat et le score seul est ambigu.

### Ce qui a changé

- `groupExemplaires` : représentant = **meilleur score** ; égalité → le plus récent ; sans score
  → le plus récent. `score` ajouté à `ExemplaireEntry`. Contrat modifié dans
  `packages/spec/src/exemplaires.spec.ts`.
- Fiche carte : section « Exemplaires (N) » (score, origine, date, « En vente »), vente liée à un
  exemplaire choisi ; la carte consultée reste toujours candidate. Plus de repli sur
  `exemplaires[0]`.
- `user_cards.kind` : `BASE` / `RENOVATED` / `CRAFT` / `UNKNOWN`, immuable, `default 'BASE'`,
  migration `0029_user_card_kind`. L'octroi pose `RENOVATED` si `renovationBonus > 0`, l'Atelier
  `CRAFT`, la vente ne touche pas `kind`. Backfill au mieux : `CRAFT` exact, `TICKET`/`REWARD`
  rénovée si la rareté dépasse le référentiel, `MARKET` ambigu → `UNKNOWN`, référence absente →
  `UNKNOWN`.
- API `GET /cards` et `/cards/:id` exposent `kind` ; badge « Base / Rénovée / Fondue / Origine
  inconnue » sur le cartel et chaque exemplaire.

### Vérification

- `bun run gate` : 1 042 specs + 2 de charge, 0 échec.
- `ci:check` dans Docker : 6/6 vert.
- Migration appliquée sur base vierge (29 migrations), contrainte `kind` vérifiée (23514).
- Vérification navigateur non faite : aucun navigateur dans la session.

### Reste ouvert

- `collection.tsx` n'affiche pas `kind` : un groupe peut mélanger base, rénovée et fondue, et un
  badge de groupe mentirait.
- Les cartes `MARKET` historiques restent « Origine inconnue ».

## 2026-12-12 — Palmarès du jour : l'instantané survit à la fonte

### Le problème

`ticket_reveals.card_user_id` est `on delete set null` et `collectDayEntries` joignait
`user_cards` en interne. Fondre une carte révélée à L'Atelier retirait donc **rétroactivement**
l'entrée du joueur au Palmarès du jour — un classement qui perd un candidat après coup.

### Ce qui a changé

- Migration `0030_ticket_reveals_card_snapshot` : quatre colonnes nullables `card_score`,
  `card_ref_code`, `card_rarity`, `card_category`, backfillées depuis `user_cards` ; les
  révélations orphelines d'avant restent `null` (déjà invisibles, non inventées).
- Écriture au grattage : `services/ticket.ts` (carte offerte), `routes/tickets.ts` (révélation,
  avec la rareté après rénovation), `scripts/palmares-demo.ts` et la fixture e2e.
- `collectDayEntries` ne joint plus `user_cards` : filtre `card_score is not null`, ordre
  inchangé (`card_score desc, revealed_at asc, card_user_id asc` — la dernière clé valait `c.id`).
  `cardId` reste lu dans `card_user_id` ; une carte fondue donne un `cardId` vide (lien 404),
  assumé au §4.13.
- Spec : une carte supprimée laisse l'entrée du jour avec son score (fichier
  `palmares-competitif.spec.ts`, §4.3).

### Vérification

- `bun run typecheck`, `bun test packages/spec`, `bun run lint`, `bun run gate` (Docker).

### Reste ouvert

- Le `cardId` vide d'une carte fondue : la fiche n'est plus atteignable, la réponse garde sa forme.

## Accès aux règles depuis le cabinet

- `RULES_NAV` (« Les règles du jeu » → `/`) ajouté à `nav-items.ts`, à côté de `ACCOUNT_NAV`, avec
  `isRulesPath`. Pas une salle : ni `SalonPath`, ni `SECONDARY_NAV`.
- Repères : pied du rail desktop (filet + glyphe de livre), pied de la feuille « Plus », icône
  44 × 44 dans l'en-tête mobile.
- `Hero` (`routes/index.tsx`) : « Reprendre la partie » → `/releve` si `authenticated`, sinon le CTA
  actuel → `/register`; `resumeCta` ajouté à `HOME_PAGE`. Chargement/indisponible : CTA inchangé.
- Note : `register.tsx` renvoie déjà un joueur connecté vers `/releve` (`<Navigate>`).
- Gate verte : 1 043 tests, 0 échec (docs, lint, typecheck, tests, perf).

## Dictionnaire local des cartes (2026-12-13)

- `/dictionnaire` (recherche paginée des 4 catégories) et `/dictionnaire/$category/$refCode`
  (détail) : `beforeLoad` en `notFound()` hors Vite, jamais dans `PRIMARY_NAV`/`SECONDARY_NAV`.
- Module pur `packages/shared/src/dictionary.ts` (`buildRarityRows`) : il appelle
  `renovationBonus`, `editionScore`, `departementPopulationBonus`, `nextCraftRarity` et
  `craftedScore`, sans recopier une formule. Population absente → bonus minimal de 20.
- API `routes/dictionary.ts` : `search`, `:category/:refCode` (404 `ENTITY_NOT_FOUND`), `links`,
  paginés (25 par défaut, 50 au plus) avec `countAll`. Aucune donnée de joueur.
- Les liens acceptent un filtre `q` (nom, code INSEE ou code postal) appliqué à la page et au
  total ; l'anti-ré-bond de 250 ms repart de la première page.
- Spec `packages/spec/src/dictionary.spec.ts`, 12 cas.
- `secrets-conditions.spec.ts` (Cadastre) reste au bord du délai de 5 s : 4,6 à 5,0 s par cas,
  et les cas en échec changent d'une exécution à l'autre — contention, pas régression.

## Cartes archivées depuis `03-active-task.md` (2026-12-12)

Budget de contexte injecté dépassé : ces deux cartes closes quittent `03`, texte conservé ici.

### Dette de complexité payée — terminée

Statut : **terminée, gate verte (1 032 specs), relectures passées, rien de commité**.

Les 39 fichiers grandfatés à 15 dans `biome.json` ont été refactorisés : 59 fonctions ramenées
sous le seuil, l'override supprimé, la règle active partout sans exception par fichier.
Méthode et chiffres : `GATE-NOTES.md` §5 (section « Dette payée »). Contrôles : gate verte,
trois relectures de diff indépendantes (API, front, specs/e2e), un écart de comportement trouvé
et corrigé (`requestedSlots`). **Reste** : livraison sur demande (branche `feat/quality-gate`),
et deux points ouverts notés au journal — duplication des chargeurs de référentiels, trois
`biome-ignore` a11y préexistants.

### Easter eggs — terminée

Dix succès secrets, invisibles avant déblocage. Statut : **terminée, gate verte (1 011 specs) ;
vérification navigateur en attente**.
La vérité vit dans `packages/shared/src/secrets.ts`, `packages/spec/src/secrets*.spec.ts` et
`.docs/02-database.md` §4.15 — ce fichier ne les répète pas.

- **Décision (2026-12-09)** : le Cadastre exige **une carte RÉGION pour chacune des 18 régions et
  une carte DÉPARTEMENT pour chacun des 101 départements**, quelle que soit la rareté. Communes et
  rues ne comptent pas.
- **Reste** : vérification navigateur (aucun navigateur en session) et livraison sur demande.
- **Ouvert** : `UNIFORME` se débloque sur quatre communes, assumé (une fois, 250 écus) ;
  `VENDREDI_13` exige la minute 13 h 13, il restera donc un mythe.

## Thème de la semaine au Palmarès (2026-12-14)

- Troisième onglet « Le Thème » (`?period=theme`, `PalmaresPeriod = 'week' | 'theme' | 'day'`) :
  deux types géographiques parmi `REGION`, `DEPARTEMENT`, `COMMUNE` (rues exclues), une lettre
  initiale par type, seuils 2/3/30, une seule lettre de secours ; casse, accents et ligatures
  repliés ; OR entre lettres, AND entre contraintes ; qualification filtrée avant le meilleur
  tableau par joueur.
- Thème stocké dans `palmares_themes` (migration `0031_palmares_theme`, 31 migrations), généré de
  façon déterministe, assuré pour la semaine courante seulement (jamais rattrapé) ; `theme` est
  toujours dans la réponse, `null` hors thème ou sans ligne.
- `fetchPalmares` passe `query: { period }` ; clavier/ARIA des trois onglets, bandeau du thème et
  état vide ; badges `THEME` acceptés par les schémas `cards`/`players`, libellé « Thème ».
- Règlement `THEME` idempotent : base hebdo du podium + 15 écus et +1 charge par place
  (`PALMARES_THEME_ECUS_BONUS`, `PALMARES_THEME_CHARGES_BONUS`), ledger
  `PALMARES_THEME:<YYYY-Www>`, badge `THEME`, couronne ; aucun règlement sans thème stocké.
  Sweep WEEK puis THEME ; une couronne de la semaine `label` est neutralisée dans
  `isEligibleForWeek` pour que les deux règlements ne s'excluent pas.
- Bornes UTC inchangées (`isoWeekRange`) : bascule à 1 h à Paris en hiver, 2 h en été, aucune
  coupure codée à 1 h.
- Vérification : gate Docker verte (1 114 specs, 0 échec, 76 fichiers, 2 perf ; 31 migrations ;
  `docs:index` régénéré) ; navigateur (Playwright, image officielle) : thème généré, clavier,
  état vide. Aucun commit ni PR (règle 8).

## Cartes archivées depuis `03-active-task.md` (2026-12-14)

# Tâche en cours — Thème de la semaine au Palmarès

Statut : **phases 0-5 livrées, gate verte (1 114 specs), navigateur vérifié**, branche
`feat/palmares-theme`. Onglet « Le Thème » (`?period=theme`), thème hebdo (`0031`) ; podium
+15 écus +1 charge/place, badge `THEME`. Vérité : `.docs/sessions/palmares-theme/plan.md`.

---

# Tâche en cours — Corps de page rendu côté serveur

Statut : **phases 0-2 livrées, gate verte (1 078 specs)** ; navigateur à vérifier. Branche
`feat/seo-corps` : l'API rend le `<body>` des pages fixes et géographiques (cache dix minutes ;
échec base ⇒ pas de corps), l'injecte dans `#root`, et l'ETag porte l'empreinte du document.
Vérité : `.docs/sessions/seo-corps/plan.md`.

---

# Tâche en cours — Dictionnaire local des cartes

Statut : **implémentée, gate verte**. Page de développement `/dictionnaire` : recherche et
liste paginées des 4 catégories, détail avec rareté de base, rénovations, fusions et liens
géographiques paginés et filtrables (`q`). Hors navigation, `notFound()` hors Vite. Vérité :
`packages/shared/src/dictionary.ts`, `apps/api/src/routes/dictionary.ts`,
`apps/web/src/routes/dictionnaire.index.tsx`, `dictionnaire_.$category.$refCode.tsx`.

---

# Tâche en cours — Accès aux règles depuis le cabinet

Statut : **implémentée, gate verte (1 043 specs), navigateur en attente**. `RULES_NAV` pose
« Les règles du jeu » → `/` comme repère (pied du rail desktop, feuille « Plus », icône 44 px de
l'en-tête mobile). La page `/` offre « Reprendre la partie » → `/releve`, sinon « Ouvrir le
cabinet » → `/register`. Vérité : `nav-items.ts`, `sidebar.tsx`, `more-sheet.tsx`,
`app-shell.tsx`, `routes/index.tsx`.

---

# Tâche en cours — Palmarès du jour : instantané de révélation

Statut : **implémentée, gate verte, navigation en attente**. Branche `feat/palmares-jour-instantane` :
le jour lit l'instantané figé de `ticket_reveals` (migration `0030_ticket_reveals_card_snapshot`),
`PalmaresCard.cardId` nullable n'ouvre `CardLink` que s'il existe. Vérité : `.docs/02-database.md`
§4.13, `apps/api/src/services/palmares.ts`, `packages/spec/src/palmares*.spec.ts`.

---

# Tâche en cours — Exemplaires : meilleur score, vente explicite, origine du score

Statut : **implémentée, gate verte, navigateur en attente**. Branche `feat/exemplaires-origine`.
Le représentant d'un groupe est le **meilleur score** (égalité → plus récent ; sans score → plus
récent) ; la vente choisit un exemplaire **explicitement**. Colonne `user_cards.kind`
(`BASE`/`RENOVATED`/`CRAFT`/`UNKNOWN`), immuable, préservée à la revente ; migration `0029`.
Vérité : `packages/shared/src/exemplaires.ts`, `.docs/02-database.md` §4.2 ; specs
`exemplaires*.spec.ts`, `card-kind*.spec.ts`.

---

# Tâche en cours — Chronique du lieu

Statut : **implémentée, PR ouverte, import régions + départements terminé, communes à relancer**.

Chaque fiche de région, de département et de commune reçoit un court récit de lieu : un résumé
d'article Wikipédia FR de 600 caractères au plus, coupé à la dernière phrase complète, et jusqu'à
trois repères chiffrés (superficie, altitude, gentilé) venus de Wikidata. Le texte est importé une
fois, stocké dans `ref_chroniques`, exposé par l'API sur la fiche de carte et rendu dans un bloc
dédié sous le Cartel. Aucun appel externe ne part du runtime.

- **Décisions** : Wikipédia FR sous **CC BY-SA 4.0**, crédit et lien obligatoires (`source_url`) ;
  repères Wikidata sous **CC0**. Périmètre **18 régions / 101 départements / 34 869 communes** ;
  les rues ne comptent pas. Le bloc est dédié, sous le Cartel, jamais mêlé à la gravure ni au
  blason.
- **Vérité** : `.docs/02-database.md` §4.16, `scripts/import/src/chroniques.ts`,
  `packages/spec/src/chroniques.spec.ts`.

---

---

## P0 — Activation et rétention immédiate (2026-12-14)

- Branche `feat/p0-activation-retention`, créée depuis `docs/plans-concurrence` ; aucun commit,
  push ni PR (règle 8). Les sept sous-phases du plan P0 sont livrées.
- **Filet de sécurité** : `loadTableauScores`, `services/profile.ts` et les métriques
  d'achèvements lisent `tableaux.score` figé ; `GET /tableaux/preview` continue d'évaluer la
  composition courante. Spec rouge puis verte `packages/spec/src/tableau-score.spec.ts`.
  Points ouverts 3 et 4 de `03-active-task.md` clos (comptes supprimés, suppression de compte
  attestée livrée).
- **Quêtes et série (`0032`)** : 3 tables + 5 clés `DAILY_*`, `packages/shared/src/quests.ts`
  (jour Paris, série, palier 7), `services/quests.ts` (progression plafonnée, réclamation
  atomique/idempotente, bonus `ALL_QUESTS`, série unique par jour, `STREAK_7`), routes
  `/quests/daily` et `/quests/daily/:key/claim`, événements branchés sur le grattage
  (`SCRATCH_TWO`), l'insertion de carte (`COLLECT_THREE`) et l'enregistrement de tableau
  (`SAVE_ONE_TABLEAU`), kind `DAILY_REWARD`. Écran `/quetes`, accès et compteur dans Le Relevé,
  salle secondaire rail/feuille mobile.
- **Bienvenue et ticket d'essai (`0033`)** : `user_welcome_grants` + 3 clés `WELCOME_GIFT_*`,
  `GET /welcome` et `POST /welcome/claim` explicites/idempotents sous concurrence, ledger
  `WELCOME_GIFT:<userId>` et `creditBonusCharges`. Modale accessible sur `/releve`
  (`Récupérer`/`Plus tard`, focus trap, Échap, sessionStorage), ticket d'essai DOM 4×4
  déterministe sur `/` (4 cases révélables, 3 cartes, aucun appel API), contenu centralisé.
- **Souhaits et alertes (`0034`)** : `wanted_cards` + index + `WISHLIST_MAX`/`WISHLIST_ALERTS_ENABLED`,
  CRUD `/wishlist` borné à 20 et idempotent, `GET /wishlist/matches` (amis acceptés, au moins
  2 copies libres hors verrou/annonce/troc), notification `WISHLIST_MATCH` à la création d'une
  annonce OPEN (hors vendeur et blocages, lien `/market`), écran `/souhaits`, bouton fiche
  carte, badge Comptoir, affichage Guichet. `/ref` odonyme non numérique renvoie 404, jamais 500.
- **Complétion (`0035`)** : `completion_rewards` + `COMPLETION_*`, calcul par communes
  distinctes (départements puis régions comme l'Atlas), `GET/POST /completion/rewards(/claim)`
  idempotent, 50/250 écus, notification `COMPLETION_REWARD`, section `/atlas` (`details` replié
  pour l'historique). Catalogue des médailles et `ACHIEVEMENT_PAYOUT_TOTAL = 6480` intacts.
- **Parrainage progressif (`0036`)** : `referral_milestones` + `REFERRAL_MILESTONE_*`, paliers
  `FIRST_TABLEAU` (100 écus) et `STREAK_7` (1 charge bonus) uniquement pour un filleul qualifié
  **et** rémunéré (pas de contournement du plafond), déclencheurs hors transaction tableau et
  dans la série de quêtes, notification `REFERRAL_MILESTONE`, `GET /referral/milestones` sans
  changer `GET /referral`, bloc « Progression de vos filleuls » dans `/compte`.
- **Documentation** : `.docs/01-architecture.md` §2.8 (règle amendée), §4.2 (routes P0), §4.10
  (kinds) ; `.docs/02-database.md` §4.1 (16 clés) et §4.17 à §4.21 ; `DESIGN_SYSTEM.md`
  §8.12 à §8.17 et §9.1 ; `INDEX.md` régénéré ; cartes closes archivées dans `08`.
- **Spécifications** : `tableau-score`, `quests`, `quests-api`, `welcome`, `wishlist`,
  `completion-rewards`, `referral-milestones` (49 cas ajoutés). E2E : `quetes`, `welcome`,
  `wishlist`, `completion-rewards` + extensions `referral`. Les specs existantes ajustées à la
  copie/au contrat courants sans relâcher leurs assertions (libellés Atlas/Charges/Troc/Deuxième
  compte, modale de bienvenue dans le parcours critique, `details` du Guichet, sémantique de
  couronne S/S-1 du Palmarès, rareté de la carte badgée).
- **Validation Docker** : `bun run gate` verte (1 167 specs, 0 échec, 83 fichiers, perf
  p95 23,1 ms ; 62 s) ; `docker compose --profile tools run --rm dev bun run ci:check` vert
  (6/6, p95 22,7 ms) ; migrations `0032` à `0036` supprimées puis rejouées deux fois sur une
  base neuve (`hexamap_replay`, 36 migrations) sans erreur ni doublon ; suite E2E complète sur
  base neuve : 215 tests, 214 verts + 1 flaky (`welcome` « Plus tard ») rejoué vert.
- **Navigateur** : parcours P0 vérifié sur le banc E2E (`/`, `/register`, `/releve`, `/quetes`,
  `/souhaits`, `/atlas`, `/compte`, `/palmares?period=theme|day`, `/collection`, `/atelier`) ;
  aucun débordement horizontal à 390 px sur `/releve`, `/quetes`, `/souhaits`, `/atlas`,
  `/compte` ; aucune erreur console. Vivier « navigateur en attente » contrôlé : Palmarès thème
  (onglet sélectionné), corps SSR (`<main data-seo-body>` sur `/`), dictionnaire (dev Vite
  `/dictionnaire`, compte de vérification supprimé ensuite), accès aux règles (lien rail vers
  `/`), instantané du jour (classement du jour rendu), exemplaires (libellés dans Le Cadastre),
  Atelier (salle chargée). Aucun appel externe runtime dans les nouveaux écrans.
- **Points restants** : rien de bloquant pour P0 ; aucun commit/push/PR demandé.

## Quêtes quotidiennes — cinq missions et cibles bornées (2026-12-15)

- Catalogue remplacé par cinq quêtes : `SCRATCH_TICKETS` (3 à 10 tickets distincts grattés),
  `FIND_LEGENDAIRE` (1 légendaire), `FIND_EPIQUES` (1 à 3 épiques), `SAVE_ONE_TABLEAU`
  (1 tableau) et `CRAFT_CARDS` (1 à 3 fontes, soit 3 à 9 cartes consommées).
- Les cibles variables sont tirées de façon déterministe par jour civil et par clé
  (`dailyQuestTarget`, FNV-1a) dans les bornes du catalogue partagé : cible stable au
  rechargement, identique pour tous les joueurs le même jour, renouvelée chaque jour ; aucun
  risque de cible hors de portée. Aucune migration : `user_daily_quests` ne stocke que la
  progression et la réclamation, la cible se déduit du jour.
- Événements branchés : première case grattée d'un ticket (`SCRATCH_TICKETS`, une seule fois par
  ticket même après une station ou un Belvédère), obtention d'une carte par rareté dans
  `insertUserCard`, L'Atelier (`CRAFT_CARDS` + rareté produite), achat au Comptoir et troc
  accepté (rareté reçue).
- UI `/quetes` : libellés et descriptions accordés à la cible du jour (`content/quetes.ts`),
  bonus complet « toutes les quêtes » ; specs `quests`, `quests-api` et E2E `quetes` mises à
  jour, docs `01` §2.8, `02` §4.17 et `DESIGN_SYSTEM.md` §8.12 alignées.

## P0.5 — Découverte sans compte avec récupération des cartes (2026-12-15)

- **Base** : migration rejouable `0037_guest_discovery` (colonne Better Auth
  `"user".isAnonymous`, `guest_discovery_state`, `guest_discovery_claims`, clés
  `GUEST_DISCOVERY_ENABLED`/`TICKETS`/`TICKET_TTL_HOURS`), enregistrée dans `migrator.ts` et
  typée dans `schema.ts` ; `.docs/02-database.md` §4.22.
- **Session et garde-fous** : plugin Better Auth `anonymous` avec
  `disableDeleteAnonymousUser` et pseudo généré `Invite-…` (préfixe refusé aux inscriptions
  normales), cookie de réclamation HMAC HttpOnly `hexamap_guest_claim` (72 h), règle de rate
  limit `/sign-in/anonymous` (30/min par IP), garde `GUEST_REGISTRATION_REQUIRED` (403) sur
  toutes les routes protégées sauf tickets, guest, `GET /cards` et auth. Aucun crédit de quête,
  série, réclamation, secret, Cadastre ni notification pour un invité (garde dans les services
  internes). Tickets invités sans charge, quota 2 sous verrou, TTL 24 h ; `claimGuest`
  transactionnel avec verrous ordonnés, idempotence et unicité de la cible, transfert des
  `user_cards`, suppression de l'invité en cascade, aucun ticket transféré. Nettoyage horaire
  des invités inactifs après 72 h.
- **Front** : `/decouverte` publique hors coquille (`content/decouverte.ts`, `lib/guest.ts`,
  `routes/decouverte.tsx`) réutilisant `ScratchCell`/`RevealedCell` sans état React de Canvas ;
  compteur « X cartes à récupérer », cartes obtenues, CTA « Créer mon compte pour garder mes
  cartes », états chargement/erreur/quota/ticket expiré/session expirée. Aperçu local de `/`
  conservé avec CTA vers `/decouverte`. `useSessionState()` expose `isGuest` ; la coquille
  redirige un invité des salles classiques vers `/decouverte` et le traite comme non connecté
  pour le rail, la barre et la cloche. `register.tsx`/`login.tsx` appellent la réclamation
  invité après le parrainage, affichent « X cartes récupérées », puis naviguent vers `/releve` ;
  un échec conserve cookie/marqueur et propose « Réessayer la récupération ».
- **Tests** : `packages/spec/src/guest-discovery.spec.ts` (12 cas : migration rejouable,
  session/pseudo/cookie, quota sans charges, grattage + cartes, TTL/expiration, garde 403,
  concurrence quota et claim, transfert/bienvenue/parrainage, idempotence et refus, nettoyage) ;
  E2E `packages/e2e/tests/decouverte.spec.ts` (3 cas : deux tickets → inscription → cartes et
  bienvenue ; compte existant avec cookie invité ; mobile 390 px/clavier/console) et
  `welcome.spec.ts` ajusté au nouveau CTA.
- **Documentation** : `01` §2.6/§4.2/§4.4/§4.5, `02` §3/§4.1/§4.18/§4.22, `DESIGN_SYSTEM.md`
  §8.14/§8.14 bis/§9.2, `INDEX.md` régénéré ; plans P1 (0038–0042) et P2 (0043–0044)
  renumérotés sans toucher aux décisions produit. Aucun commit/push/PR demandé.
- **Validation Docker** : `bash scripts/gate.sh` verte en 104 s (semgrep, docs, biome, typecheck,
  madge, knip, base 37 migrations, 1 186 specs / 0 échec, 2 perf / 0 échec) ;
  `docker compose --profile tools run --rm dev bun run ci:check` vert (6/6, 1 186 specs, 2 perf) ;
  E2E ciblé sur base neuve : `decouverte.spec.ts` + `welcome.spec.ts`, 6/6 verts ; miroir
  `0037` appliqué aux deux bases neuves (test et banc E2E). La spec `guest-discovery` sème son
  propre référentiel préfixé pour rester stable en exécution parallèle.

## P0.5 — correctifs accueil et Rénovation (2026-12-15)

- **Page d'accueil** : suppression de l'ancienne démonstration DOM locale (`components/demo-ticket.tsx`
  et `packages/shared/src/demo-ticket.ts`) ; `/` porte désormais une entrée éditoriale
  « Découverte sans compte » avec lien « Essayer gratuitement » vers `/decouverte`. Un invité
  déjà en session sur `/` est redirigé vers `/decouverte` par `app-shell.tsx` ; la vitrine
  anonyme reste inchangée pour les visiteurs sans session.
- **Rénovation sans carte fantôme** : `routes/tickets.ts` distingue `revealRenovation` comme
  `revealStation` ; une case RENOVATION écrit seulement `ticket_reveals` (`card_user_id = null`),
  arme `renovation_pending` et émet `RENOVATION_PENDING`, sans insérer de `user_cards`, sans
  `CARD_ADDED` et sans carte dans la liste des cartes obtenues/récupérées. Régression couverte
  dans `tickets.spec.ts` ; `expectRenovationEffects` reste vert.
- **Specs/E2E** : `welcome.spec.ts` (spec pure et E2E) alignés sur l'entrée `/decouverte` ;
  `welcome` E2E vérifie l'absence de l'ancienne démo et de tout appel de jeu sur `/` ;
  `decouverte.spec.ts` vérifie aussi la redirection d'un invité revenant sur `/`.
- **Validation** : gate verte en 113 s (1 184 specs / 0 échec, 2 perf ; semgrep, docs, biome,
  typecheck, madge, knip) ; E2E ciblé `decouverte` (3/3) et `welcome` (3/3) verts. Les correctifs
  de cette session restent non commités à la demande implicite de ne pas commiter sans accord.

## P0.5 — ajustements directs sur `docs/plans-concurrence` (2026-12-15)

- **Worktree** `hexamap-guest-discovery` supprimé après fusion de la PR #148 dans
  `docs/plans-concurrence` ; modifications faites directement dans l'arbre principal.
- **Accueil** : les boutons « Ouvrir le cabinet » (héros, L'Atlas, L'Atelier) mènent à
  `/decouverte` pour un visiteur non connecté et à `/releve` pour un compte enregistré.
- **Découverte sans second clic** : `/decouverte` ouvre automatiquement la session Better Auth
  anonyme puis crée le premier ticket d'essai dès l'arrivée (aucun bouton « Essayer
  gratuitement » en fonctionnement normal ; il ne reste qu'en secours après erreur).
- **Erreur et 404** : le message « Une erreur est survenue. Réessayez » venait d'un
  `ticketErrorMessage(null)` rendu inconditionnellement sous la grille — corrigé ; le 404 console
  venait de `GET /tickets/current` sur un invité sans ticket actif. Ajout de
  `GET /api/v1/guest/ticket` (200 `{ ticket: MaskedTicket | null }`), utilisé par la découverte
  via `guestTicketQueryOptions` ; fini le 404 et le bruit console avant grattage.
- **Vitrine accessible aux invités** : la redirection invité de `/` vers `/decouverte` a été
  retirée ; seules les salles classiques redirigent. `/` affiche « Continuer la découverte » et
  laisse revenir sur la vitrine.
- **Tests/Docs** : spec `guest-discovery` couvre `guest/ticket`, E2E `welcome` vérifie
  « Ouvrir le cabinet » → `/decouverte` → grille automatique, E2E `decouverte` vérifie le retour
  sur `/` puis la reprise de la découverte et n'a plus de clic d'entrée ; docs `01`
  §4.2/§4.5, `02` §4.22, `DESIGN_SYSTEM.md` §8.14/§8.14 bis/§9.2 alignées.
- **Validation** : gate verte en 112 s (1 184 specs / 0 échec, 2 perf), E2E ciblé 6/6 verts.
  Ajustements non commités (en attente de demande explicite).

## P1 — Social et collection : défis, cercles, enchères, fonte, monuments et révélation (2026-12-15)

- **Périmètre livré (phases 1 à 7, branche `feat/p1-social-collection`, non commitée)** : cinq
  migrations `0038`–`0042` (défis/duels, cercles, enchères, fonte des doublons, monuments),
  modules partagés `geo-challenges`, `circles`, `auction`, `melt`, `monuments`,
  `display-category`, `reveal` ; services `geo-challenges`, `circles`, `auctions` +
  `auction-scheduler`, `melt`, `monuments` ; routes `/api/v1/challenges`, `/circles`,
  `/market/auctions`, `/atelier/melt`, `/monuments` ; écrans `/defis`, `/cercles`,
  `/patrimoine`, onglet « Enchères » du Comptoir et « Mes enchères » sur `/market/mine`,
  section « Fondre les doublons » de `/atelier`, préférence sonore et animation de révélation ;
  clés `game_config` `GEO_*`, `CIRCLES_*`, `AUCTION*`, `DUPLICATE_MELT_*`, `MONUMENTS_*` ;
  specs domaine/API par phase et E2E `defis`, `cercles`, `auctions`, `melt`, `patrimoine`,
  `reveal`.
- **Décisions et écarts assumés** : quatrième édition 2026 = `basilique-fourviere` (le tableau
  produit n'en listait que trois) ; scores de monuments = `EDITION_SCORE` (donc `EPIQUE` 1 250,
  pas 2 000 du tableau) ; fragment `QUESTS` crédité quand toutes les quêtes quotidiennes P0 sont
  réclamées ; `GET /challenges/duel-preview` signé HMAC-SHA256 pour le flux de création de duel ;
  `source = 'BASE'` autorisée pour les cartes de monument ; la migration `0042` porte aussi
  l'élargissement des `CHECK` `user_cards.category` (`MONUMENT`) et `user_cards.source`
  (`BASE`) ; numérotation documentaire §4.23 à §4.27 (le plan nommait §4.22 à §4.26, déjà
  prise par P0.5 et la fonte).
- **Documentation** : `.docs/01-architecture.md` §2.12–§2.15, §4.2 (route fonte ajoutée), §4.5
  (salles P1 et onglet Enchères), §4.6 et §4.9 (mise en scène/son de la révélation) ;
  `.docs/02-database.md` §2, §4.1 et §4.22–§4.27 vérifiés cohérents avec les migrations, les
  index/clés `game_config` et `schema.ts` ; `.docs/11-atelier.md` §5.2, §8.1, §9 et §10 ;
  `DESIGN_SYSTEM.md` §7.8, §8.18–§8.22 et §10.2 ; `.docs/INDEX.md` régénéré. Notes de version
  in-app : entrée `2026-12-15-p1` dans `apps/web/src/content/releases.ts`, `CURRENT_RELEASE_ID`
  basculé sur P1, cinq points (défis/duels, cercles, enchères et fonte, patrimoine, révélation
  sonore optionnelle), CTA `/defis` ; spec `packages/spec/src/release-notes.spec.ts` alignée
  sans affaiblissement (P0 conservée comme version précédente).
- **Preuves de migration** : chaque migration P1 a son test de rejeu `up` deux fois —
  `0038` dans `geo-challenges-api.spec.ts`, `0039` ajouté dans `circles.spec.ts`, `0040` dans
  `auctions.spec.ts`, `0041` dans `melt.spec.ts` (avec `down` symétrique), `0042` dans
  `monuments.spec.ts` (tables, 24 monuments, configuration). Le test de rejeu `0039` et la spec
  `circles` passent (29 pass sur `circles.spec.ts` + `release-notes.spec.ts`) ; le banc E2E
  reconstruit a appliqué les migrations `0038`–`0042` sur un volume PostgreSQL neuf et semé avec
  succès (base de développement non touchée, stack arrêtée par `down -v`). Aucun nouvel appel
  externe runtime ni secret en dur dans les nouveaux fichiers (`rg` ciblé sur `fetch`/`axios`/
  `XMLHttpRequest`/URL et motifs de clés).
- **Validation Docker ciblée** : `docs:check` vert (contexte injecté 18,1 Ko / 19,5 Ko) ;
  `bun run typecheck` vert ; `bun run lint` sans erreur (30 avertissements `noConsole`
  préexistants ou de journalisation) ; `release-notes.spec.ts` + `circles.spec.ts` 29 pass ;
  E2E ciblé `packages/e2e/tests/release-notes.spec.ts` 5/5 vert après reconstruction de l'image
  API du banc.
- **Clôture (gate, CI, E2E, navigateur)** : `bun run gate` verte en 70 s sur base de test
  réinitialisée (42 migrations appliquées depuis zéro, docs, biome, typecheck, madge, knip,
  semgrep, 1 311 specs / 0 échec, 2 perf) ; `docker compose --profile tools run --rm dev
  bun run ci:check` vert (6/6 étapes, 1 311 specs / 0 échec, 2 perf, p95 Atlas 17,6 ms).
  Suite E2E complète dans Docker sur base neuve : **240 passed, 0 failed, 0 flaky, 0 skipped**
  en 10,1 min (`chromium` 174, `pwa` 8, `Pixel 7` 29, `iPhone 13` 29). Trois ajustements E2E
  sans affaiblissement d'assertion : `seo.spec.ts` vérifie l'entrée `/decouverte` de l'accueil
  P0.5 avant `/register` ; `registerFreshPlayerThroughUi` (`fixtures/auth.ts`) re-soumet
  l'inscription après le `X-Retry-After` d'un 429 Better Auth (3/10 s par IP) dans `welcome` et
  `release-notes` ; `mobile.spec.ts` « double-appui marché » sème sa propre annonce par projet
  tactile et restaure son état (cause de l'ancienne instabilité). Vérification navigateur
  desktop 1280×800 + mobile 390×844 via Playwright dans le conteneur `playwright` : 14/14
  écrans conformes (titre visible, zéro erreur console/page/HTTP, aucun débordement
  horizontal, actions principales présentes) pour `/defis`, `/cercles`, `/patrimoine`,
  `/market` (onglet Enchères), `/market/mine`, `/atelier` (fonte), `/releve` + révélation +
  partage (téléchargement PNG et notice « Image téléchargée. ») ; captures dans
  `/tmp/opencode/p1-verification/` et `report.json`. Pile E2E et artefacts temporaires nettoyés
  (`down -v`), base de développement intacte. La branche reste locale, sans commit ni push.

## P1 — Retours utilisateur : détail des duels, aperçu en cache, notifications et règles des salles (2026-12-15)

- **Détail des duels et correction.** `GET /api/v1/challenges/duels/:id` rend au créateur sa
  correction dès l'envoi et à l'adversaire les seules questions tant que le duel est `PENDING`,
  puis la correction complète des deux camps une fois `COMPLETED`, `DECLINED` ou `EXPIRED` ;
  `components/defi-review.tsx` affiche score, réponses de chaque participant et bonnes réponses,
  sans jamais exposer `correctOptionId` dans les options publiques.
- **Aperçu de duel en cache.** `lib/defis.ts` donne à `duelPreviewQueryOptions` un
  `staleTime: Infinity`, un `gcTime` de 30 minutes et `retry: false` : l'aperçu signé par le
  serveur survit au changement d'onglet et au refocus de la fenêtre sans nouveau tirage ; la
  mutation de création invalide la clé `['challenges', 'duels', 'preview', opponentId]`.
- **Notifications.** La création d'un duel émet `DUEL_RECEIVED` pour l'adversaire ; Le Guichet
  l'affiche « <pseudo> vous a défié sur Les Défis. » avec un lien vers `/defis` (déjà couvert
  par `defis.spec.ts`). `WISHLIST_MATCH` reste émis à la mise en vente d'une carte souhaitée.
- **Règles des salles.** Nouveau `apps/web/src/content/rules.ts` (`RULES_HOME` pour la section
  `#regles` de `/` : huit cartes Défis, Cercles, Enchères, fonte des doublons, Patrimoine,
  Quêtes, Souhaits, révélation/son ; `ROOM_RULES` pour les blocs d'aide en salle) et
  `components/ui/room-rules.tsx` (`<details>`/`<summary>` natif, cible 44 px, clavier, lien
  `/#regles`, points en `<p>` sans titre ni `<li>`). Section `ReglesDesSalles` placée entre
  `Cabinet` et `Metals` sur `/` ; `RULES_NAV.hash = 'regles'` transmis au rail, à la feuille
  « Plus » et à l'en-tête mobile (`isRulesPath` reste l'égalité sur `/`). Blocs intégrés à
  `/defis`, `/cercles`, `/patrimoine`, `/quetes`, `/souhaits`, `/atelier` et `/market` ;
  légendes du Patrimoine complétées par l'origine éditoriale (24 monuments, 18 régions, non
  exhaustive) et « Collection et limites » (aucun bonus économique/compétitif, exclusions).
  Documentation `01` §4.5/§4.9, `DESIGN_SYSTEM.md` §8.23, `03` et `INDEX.md` régénéré.
- **Écarts et points restants.** Les seuils des textes de règles sont importés de
  `@hexamap/shared` ; le coût d'ouverture d'un carnet est cité depuis
  `MONUMENTS_DRAW_FRAGMENTS_DEFAULT` (5) alors que la valeur active reste `game_config`
  (`MONUMENTS_DRAW_FRAGMENTS`) — un réglage différent ferait diverger la légende. Constat de
  lecture du service, corrigé ensuite : `playDuel` ne créditait `GEO_DUEL_WIN_ECUS` qu'à
  l'adversaire gagnant (`opponentScore > challenger_score`) et laissait le créateur sans crédit
  lorsqu'il avait le meilleur score, alors que la règle publiée dit « 10 écus au gagnant ».
  Désormais le gagnant réel est crédité (adversaire si `outcome = 'WIN'`, créateur si
  `outcome = 'LOSS'`) via le même ledger idempotent `GEO_DUEL_WIN:<duelId>`, l'égalité ne verse
  rien, et `rewardEcus` reste le gain propre de l'adversaire appelant (couvert par
  `geo-challenges-api.spec.ts`).
- **Validation Docker.** `bun run --cwd apps/web generate` et `typecheck` verts ;
  `packages/e2e` typecheck vert ; `bun run lint` vert (30 avertissements `noConsole`
  préexistants) ; `docs:index` puis `docs:check` verts (contexte injecté 19,2 Ko / 19,5 Ko).
  Banc E2E reconstruit sur volume neuf (`up -d --build db api proxy`) : suite ciblée
  `regles`, `defis`, `cercles`, `patrimoine`, `quetes`, `wishlist`, `atelier`, `melt`,
  `auctions`, `mobile`, `seo`, `design-system`, `welcome` = **114 passed / 0 failed** en 8,2 min
  (dont `regles.spec.ts` 4/4). Pile E2E arrêtée et nettoyée (`down -v`), conteneurs de dev non
  touchés.
- **Validation finale après retours.** `bun run gate` verte en 173 s (1 317 specs / 0 échec,
  2 perf, docs/biome/typecheck/madge/knip/semgrep verts) ; `ci:check` vert (6/6 étapes,
  1 317 specs, p95 Atlas 41,9 ms) ; suite E2E complète sur pile neuve : **244 passed, 0 failed,
  0 flaky, 0 skipped** en 7,0 min (`chromium` 178, `pwa` 8, `Pixel 7` 29, `iPhone 13` 29).
  Le flaky apparu sur `mobile.spec.ts` (« une case révélée affiche nom, rareté et score ») venait
  de la mesure `getBoundingClientRect()` pendant l'animation `reveal-plate` ; le test attend
  désormais la fin des animations avant de mesurer la grille 4 × 4, sans affaiblir l'assertion.
  Pile E2E nettoyée (`down -v`) et artefacts temporaires supprimés. Branche locale, sans commit
  ni push.

## P1 — Retours utilisateur 2 : paliers de cercle, règles simples, icône « ? », badge retiré (2026-12-15)

- **Cercles en paliers.** `CIRCLE_WEEKLY_TIERS` remplace l'objectif unique de 50 références :
  - `ECLAIREUR` (Éclaireurs) : 150 cartes différentes + 3 Épiques → 10 écus par membre ;
  - `EXPLORATEUR` (Explorateurs) : 300 cartes différentes + 8 Épiques + 1 Légendaire → 20 écus ;
  - `MAITRE` (Maîtres cartographes) : 500 cartes différentes + 15 Épiques + 3 Légendaires +
    1 Mythique → 30 écus.
  Les compteurs de rareté (doublons inclus, `MONUMENT` exclu) et les cartes différentes
  (`(category, ref_code)` distincts, `MONUMENT` exclu) sont calculés depuis le lundi 00:00
  Paris. `circle_weekly_claims` porte une colonne `tier` et une PK
  `(circle_id, week_start, user_id, tier)` (migration `0039` idempotente), ledger
  `CIRCLE_WEEKLY:<circle_id>:<week>:<tier>`. `POST /circles/weekly/claim` accepte
  `{ tierId? }` (sans `tierId`, premier palier atteint non réclamé ; 422 `CIRCLE_TIER_UNKNOWN`).
  Les champs legacy `target`/`claimable`/`claimed`/`rewardEcus` restent exposés ; le frontend
  affiche « cartes différentes », les compteurs de rareté et les 3 paliers avec leurs
  réclamations indépendantes. Docs `02` §4.24, `01` §2.13/§4.2, `DESIGN_SYSTEM.md` §8.19.
- **Règles simples et bouton « ? ».** `content/rules.ts` réécrit en français simple sans
  jargon technique (ni serveur/CSS/P1/seed/base de données/référentiel/migration) ni « édition
  2026 » ; `RULES_HOME` (section `#regles` de `/`) et `ROOM_RULES` (7 salles) décrivent comment
  jouer et ce que ça rapporte. `RoomHeader` (`components/ui/room-rules.tsx`) place un bouton
  « ? » de 44 px à droite du `<h1>` de chaque salle (`/defis`, `/cercles`, `/patrimoine`,
  `/quetes`, `/souhaits`, `/atelier`, `/market`), ouvrant/fermant un panneau repliable dans le
  flux (clic, clavier, Échap, focus rendu) ; les gros blocs de règles sous les en-têtes sont
  supprimés. Les légendes Patrimoine et textes de version ont été simplifiés.
- **Patrimoine sans badge d'édition.** Le badge/mention « Édition 2026 » est retiré de
  `MonumentCard`, de la planche détaillée, de la fiche, de `/patrimoine` et des règles ; les
  cartes et la donnée `edition` (API/DB/semis) restent intactes. Tests E2E mis à jour pour
  vérifier l'absence du badge.
- **Validation finale.** `bun run gate` verte (1 319 specs / 0 échec, 2 perf) ; `ci:check`
  vert (6/6 étapes, 1 319 specs, p95 Atlas 11,6 ms) ; suite E2E complète sur pile neuve :
  **244 passed, 0 failed, 0 flaky, 0 skipped** en 6,3 min (`chromium` 178, `pwa` 8, `Pixel 7` 29,
  `iPhone 13` 29) ; `docs:check` vert ; pile E2E nettoyée (`down -v`). Branche locale, sans
  commit ni push.

## P2 — Mobile, collection, SEO : PWA, passeport, albums, pages communes (2026-12-16)

> Session de clôture documentaire et live-ops. Branche `feat/p2-mobile-collection-seo`,
> sans commit ni push. La validation finale complète appartient à la phase 5b.

**Périmètre par phase.**
- **Phase 1 — PWA mobile-first et prompt d'installation.**
  `packages/shared/src/install.ts` (clé `hexamap.install-dismissed-until`, report 14 jours,
  détection iOS, `shouldShowInstallPrompt`, `installDismissedUntil`),
  `apps/web/src/lib/install.ts` (`beforeinstallprompt` gardé en mémoire, `appinstalled`,
  `display-mode: standalone`), `install-prompt.tsx` monté dans `app-shell.tsx` (bannière
  `role="region"`, feuille iOS `role="dialog"`, masquée sur `/tickets/:id`), libellés
  `content/install.ts`. Spec `packages/spec/src/install.spec.ts` ; E2E
  `packages/e2e/tests/install.spec.ts` (6/6, projets `install` et `install-ios`),
  `pwa.spec.ts` (8) et `mobile.spec.ts` (390/320 px) préservés.
- **Phase 2 — Passeport du cartographe et commune de cœur.**
  Migration `0045_passport` (`travel_entries`, index `travel_entries_user_visited_idx`,
  `user_profiles.commune_coeur_code`) ; règles pures `packages/shared/src/passport.ts` ;
  routes `/api/v1/passport` (`GET /`, `POST /entries`, `DELETE /entries/:codeInsee`) et
  `PUT /api/v1/profile/commune-coeur` ; front `/passeport`, sélecteur sur `/compte`,
  affichage sur `/players/$playerId` ; salle `Mon Passeport` dans `nav-items.ts` ; specs
  `passport.spec.ts`, E2E `passeport.spec.ts`.
- **Phase 3 — Albums personnalisés, vitrine épinglée et cadres gagnables.**
  Migration `0046_albums_vitrine` (`user_albums`, `user_album_entries`,
  `user_pinned_cards`, `user_profiles.frame`) ; règles `packages/shared/src/albums.ts` et
  `cosmetics.ts` (5 albums, 50 entrées, 5 épingles ; cadres Cuivre 100 / Argent 1 000 /
  Or 5 000 cartes distinctes, aucun achat) ; routes `/api/v1/albums`, `PUT /profile/pins`,
  `PUT /profile/frame` ; écrans `/albums`, sections cadre/épingles sur `/compte`, vitrine
  `/players/$playerId` avec `.profile-frame[data-frame]` ; salle `Mes Albums` ; specs
  `albums.spec.ts`, E2E `albums.spec.ts` (2/2).
- **Phase 4 — SEO longue traîne.**
  `GET /api/v1/geo/communes/:code` public, 500 communes (`SEO_COMMUNE_LIMIT`) classées par
  population ; `/communes/:code` avec chiffres clés, chronique du lieu, liens internes ;
  `geo-seo.ts` enrichi (`<title>` commune, description, OG `og:title`/`og:description`/
  `og:url`/`og:image`, canonique) ; sitemap à 619 URLs ; `seoForPath` rend `null` pour
  `/communes/*` ; `content/seo.ts`, `lib/geo.ts`, `lib/seo.ts`. E2E `seo.spec.ts`
  (16/16, géo 2/2, not-found 8/8), fixture `commune-seo-fixture.ts`.

**Migrations et écarts assumés.**
- `0043_p1_schema_catchup.ts` existait déjà : les migrations P2 sont `0045_passport.ts` et
  `0046_albums_vitrine.ts` (le plan nommait 0043/0044).
- Documentation DB : le Passeport est §4.28 et les Albums/Vitrine §4.29 ; §4.27 reste
  Monuments.
- **Décision `normalize`.** Pas de `normalize: false` global sur Elysia : les routes P2
  (`passport`, `profile` pour `commune-coeur`/`pins`/`frame`, `albums`) rejettent localement
  les clés inconnues dans un `transform` (`422 VALIDATION`, « Corps invalide. »). `kind`
  (`user_cards.kind`) est ajouté au schéma d'export compte pour rester aligné sur le service.
- **Fixtures E2E.** Communes `95101` et `95102` (région 95, département 951) semées par
  `docker-compose.e2e.yml` pour le Passeport et les pages communes ; carte `E2E-ALB-*`
  pour débloquer le cadre CUIVRE.
- **Front.** `/albums`, `/passeport`, `/communes/:code`, `/compte`, `/players/:id` et prompt
  PWA ; libellés français, jetons `@theme`, cibles 44 px, aucun débordement à 390 px.
- **Notes de version in-app.** Entrée `2026-12-16-p2` dans `apps/web/src/content/releases.ts`
  (cinq points : installation PWA, Passeport/commune de cœur, albums privés, épingles/cadres
  gagnables, pages communes et métadonnées enrichies), `CURRENT_RELEASE_ID` mis à jour ;
  spec `release-notes.spec.ts` ajustée sans retirer d'assertion (P1 et P0 conservées), E2E
  `release-notes.spec.ts` dynamique sur `currentRelease()`.

**Tests E2E ciblés connus (phases 1–4).** `install.spec.ts` 6/6 (`install`/`install-ios`),
`pwa.spec.ts` 8, `mobile.spec.ts` (390/320 px), `passeport.spec.ts`, `albums.spec.ts` 2/2,
`seo.spec.ts` 16/16, géo 2/2, not-found 8/8, `design-system`, `account`, `vitrine` ; lint,
typecheck, build et docs:check verts sur les phases concernées.

**Validation finale 5b — E2E complet.** Suite complète sur pile neuve : **259 tests —
258 passed, 1 flaky, 0 failed, 0 skipped** en **8,6 min** ; le flaky est
`mobile — gratter ne fait pas défiler la page` (projet `iPhone 13`), repassé vert en
isolation. Corrections E2E : blasons SVG des fixtures SEO (`95101`/`95102`, `951`, `95`) ;
le filtre `path_d is not null` introduit dans `services/atlas.ts` cassait 3 specs de
contrat (`atlas-api.spec.ts` attend les régions sans tracé avec `pathD: null` et les
totaux non filtrés) — filtre retiré, l'invariant du banc E2E « un tracé pour chaque
ligne » est conservé en donnant un `path_d` aux fixtures P2 (`commune-seo-fixture.ts`,
`passeport.spec.ts`, `defis.spec.ts`, `geo.spec.ts`).

**Validation finale 5b — rejeu migrations `0044`/`0045`.** Base temporaire neuve
`hexamap_p2_replay` : 45 migrations appliquées, puis suppression des lignes
`kysely_migration` `0045_passport`/`0046_albums_vitrine` et relance deux fois — chaque
reprise applique les deux migrations sans erreur (NOTICE `already exists, skipping` sur
tables, index et colonnes). Contrôle SQL : `travel_entries` (+ index
`travel_entries_user_visited_idx`, PK, CHECK note, FK cascade), `user_albums` (+ index
`user_albums_user_idx`, UNIQUE `(user_id, name)`, CHECK nom), `user_album_entries`
(PK, FK cascade), `user_pinned_cards` (PK, UNIQUE, CHECK position 1–5, FK cascade),
`user_profiles.commune_coeur_code` et `user_profiles.frame` ; 45 lignes dans
`kysely_migration`. Rollback symétrique vérifié : `down` des deux migrations vide les
4 tables et les 2 colonnes, `up` les restaure à l'identique. Base temporaire supprimée.

**Validation finale 5b — gates.** `ci:check` vert (6/6 étapes : Documentation 17,3 Ko /
19,5 Ko, Lint, Typecheck, Base 45 migrations, Spécifications **1 383 pass, 0 fail**,
Mesure de charge **2 pass**, p95 Atlas 21,8 ms sur 2 000 cartes). `gate` verte en **87 s**
(semgrep, docs, biome, typecheck, madge, knip, database 45 migrations, tests
**1 383 pass, 0 fail**, perf **2 pass**, p95 Atlas 14,6 ms). Corrections : exports
orphelins signalés par knip (`SITEMAP_MAX_URLS`, `frameThresholdLabel`,
`distinctCardsLabel`, `communePopulation`, clés de requête albums/passeport,
`AlbumEntryInput`, `GeoChronique`) rendus internes à leur fichier.

**Vérification navigateur desktop / 390 px / 320 px des parcours P2.** Fait en 5b3 via un
spec Playwright temporaire (supprimé ensuite) sur la pile E2E ; 20 captures pleine page et un
`report.json` conservés hors dépôt dans `/tmp/opencode/p2-verification/` (desktop 1280 px,
mobile 390 px, audit 320 px ; les PNG mobiles portent le DPR de l'appareil : Pixel 7 ×2,625,
iPhone 13 ×3). Parcours couverts : bannière `beforeinstallprompt` simulée (Pixel 7, 390 puis
320 px), feuille iOS `Installer sur iPhone` (iPhone 13, 390 puis 320 px, focus et fermeture),
`/passeport` (ajout d'une commune fixture, compteurs 1 commune / 1 département / 1 région,
date et note), commune de cœur sur `/compte` puis vitrine `/players/:id` (commune de cœur
affichée), `/albums` (création d'album et ajout d'une carte possédée), vitrine vue par le
second compte avec cadre CUIVRE, deux épingles dans l'ordre, tableau complet dont la liste
`ol > li` reste à **4**, et `/communes/95101` SSR : titre `Commune SEO Chronique E2E —
Département SEO E2E — Hexamap`, H1, population, chronique, description, `og:title`,
`og:description`, `og:url` (`https://hexamap.test/communes/95101`), `og:image`
(`https://hexamap.test/og/hexamap-1200x630.jpg`) et canonique. Débordement mesuré :
`scrollWidth − innerWidth = 0` à 390 px et à 320 px sur bannière, feuille iOS, `/passeport`,
`/compte`, `/albums`, vitrine et `/communes/95101` (15 mesures). **Bug réel corrigé** :
`/albums` débordait de 37 px à 320 px avec le détail d'un album ouvert, à cause de
`shrink-0` sur le conteneur d'actions de l'en-tête (`AlbumDetailHeader`, `albums.tsx`),
remplacé par `min-w-0` ; un contrôle 320 px a été ajouté à `albums.spec.ts` (étape 3 bis).
**Audit réseau** : requêtes capturées par `page.on('request')` — bannière Android 45,
feuille iOS 50, pages principales 164, vitrine 45, commune 40 — aucune requête externe hors
`https://hexamap.test` (liste externe vide pour chaque parcours ; seuls `data:`/`blob:` et
l'origine du banc apparaissent). Grep ciblé des nouveaux écrans P2 : aucun
`navigator.geolocation`, paiement, B2B ni dépendance i18n (seuls `Intl.DateTimeFormat` /
`Intl.NumberFormat` locaux `fr-FR`/`fr-CA` pour le formatage).
**Régressions de fixtures P2 corrigées dans `atlas.spec.ts`.** La région `95` et le
département `951` semés par `commune-seo-fixture.ts` portent le niveau national à
**4 régions et 4 départements** (statut national mis à jour, commentaire compris) ; le
premier tracé de département cliqué au doigt cible désormais explicitement `E2E-D1` (le code
`95` trie avant `E2E-`) ; le panneau « Prochain objectif » peut légitimement désigner
`Département SEO E2E` (code `951`, 0/2 communes possédées) et l'assertion relie le code
attendu au département nommé (`951` pour ce nom, sinon `E2E-(OM-)?D\d+`). `atlas.spec.ts`
repassé **26/26** en isolation.

**Rejeu E2E complet final (après correctifs P2 et fixture atlas).** Pile neuve (`down -v`,
`up -d db api proxy`, `run --rm playwright`) : **259 tests — 259 passed, 0 failed, 0 flaky,
0 skipped** en **7,7 min** (`EXIT:0`). Le flaky `mobile — gratter ne fait pas défiler la page`
(iPhone 13) ne s'est pas reproduit ; `atlas.spec.ts` 26/26, `albums.spec.ts` 2/2 (avec le
contrôle 320 px), `install.spec.ts` 6/6, `seo.spec.ts` 16/16, `passeport.spec.ts` 2/2,
`pwa.spec.ts`, `mobile.spec.ts` (Pixel 7 et iPhone 13) tous verts.

**Rituel de release P2.**
- [ ] `bun run docs:index` puis `bun run docs:check` verts (index à jour, budget du contexte
  injecté respecté).
- [ ] `lint`, `typecheck`, `build` verts dans Docker.
- [ ] Specs complètes sur base de test.
- [ ] E2E complet dans Docker (desktop, mobile, PWA/install).
- [ ] Migrations `0044`/`0045` rejouées deux fois sur base neuve.
- [ ] Vérification navigateur desktop / 390 px / 320 px des parcours P2.
- [ ] `bun run gate` puis `ci:check` verts.
- [ ] Note de version in-app, statut de `03-active-task.md` et journal à jour.
- [ ] Aucun commit ni fusion sans demande explicite ; branche `feat/p2-mobile-collection-seo`,
  commits atomiques et PR brouillon vers `main` seulement si la livraison est demandée.


## Retours P2 — cartes épinglées visuelles et filtres sur `/compte` (2026-12-16)

Phase 1 du plan `aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/phase-1.md`
(branche `feat/p2-mobile-collection-seo`, non commité). Les tâches 1 à 3 avaient livré le contrat
`PinnedCard` enrichi (`score`, `blasonUrl`, `blasonCredit`), le composant partagé
`components/collection/collection-filters.tsx` et le rendu en `Card` compactes de la section
« Cartes épinglées » de `/compte`.

**Tâche 4 — tests, validation et documentation.**
- `packages/e2e/tests/albums.spec.ts` vérifie désormais les épingles et candidates en planches
  `article.exhibit` (grille, score `pts`), les filtres partagés (catégorie `aria-pressed`,
  rareté `role="checkbox"`, recherche par code puis nom, état vide filtré, réinitialisation,
  compteur de résultats), l'ordre (Monter/Descendre), la limite de cinq épingles (message
  explicite et candidates désactivées), le retrait, la vitrine publique (`ol > li` = 4) et
  l'absence de débordement à 390 px et 320 px ; les actions des épingles sont mesurées à 44 px
  minimum. Les filtres partagés passent à 44 px (`min-h-11`/`h-11`) et le libellé inutilisé
  `ACCOUNT_ROOM.pins.searchLabel` est retiré.
- Validation Docker : specs ciblées `albums`, `profile`, `account` sur `hexamap_test` après
  `db:prepare` — **57 pass, 0 fail** ; `lint` sans erreur (32 avertissements `noConsole`
  préexistants) ; `typecheck` vert ; build de l'image E2E puis specs `albums`, `vitrine`,
  `account`, `mobile`, `design-system` — **86 passed, 0 failed, 0 flaky** en 6,1 min ; pile
  E2E arrêtée (`down -v`).
- Documentation : `DESIGN_SYSTEM.md` §8.25, `.docs/01-architecture.md` §4.2/§4.5, statut `03`,
  `.docs/INDEX.md` régénéré, `docs:check` vert. Phases 2 à 4 restent à traiter.


## Retours P2 — phase 2 : réglage sonore (2026-12-16)

Phase 2 du plan `aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/phase-2.md`
(branche `feat/p2-mobile-collection-seo`, non commité).

**Décision de nommage.** La section `/compte` s'appelait « Préférences d'affichage » alors
qu'elle ne règle qu'un paramètre sonore ; elle devient « Son des révélations », avec la
description simple « Le son des révélations se règle sur cet appareil. » Le libellé de la case
devient « Jouer un son lors des révélations » et l'aide « Un court son accompagne l'ouverture
d'un ticket ou d'une Pépite. Désactivé par défaut. » — sans jargon de synthèse ni promesse
nouvelle. `RevealSoundToggle` expose le libellé comme nom accessible et l'aide par
`aria-describedby` ; la case reste dans une cible d'au moins 44 px, atteignable au clavier.
Le stockage local (`hexamap.reveal-sound`) et le comportement désactivé par défaut sont
inchangés. `packages/e2e/tests/reveal.spec.ts` et `account.spec.ts` visent le nouveau libellé
et vérifient titre, aide, bascule et persistance après rechargement ; `DESIGN_SYSTEM.md` §10.2
et `.docs/01-architecture.md` §4.6 citent désormais le nouveau libellé.


## Retours P2 — phase 3 : vitrine, cartes épinglées sous l'en-tête (2026-12-16)

Phase 3 du plan `aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/phase-3.md`
(branche `feat/p2-mobile-collection-seo`, non commité).

**Décision d'ordre et de rendu.** `/players/$playerId` place désormais
`<PinnedCardsSheet>` juste après `<header>` (nom, cadre, titre, ancienneté, commune de cœur),
avant la bio, les compteurs « Annonces ouvertes »/« Amis », le meilleur tableau, les médailles
et les badges ; la section reste absente quand `pins` est vide. Les épingles sont rendues en
`Card` compactes (`article.exhibit`) dans un `ul` nommé « Cartes épinglées sur la vitrine »,
grille `grid-cols-2` sur mobile à `md:grid-cols-5`, dans l'ordre des positions, alimentées par
les champs déjà enrichis par l'API (`score`, `refCode`, `blasonUrl`, `blasonCredit`). Le
meilleur tableau et sa liste `ol > li` à quatre emplacements restent inchangés ;
`MedalsSheet` et `BadgesSheet` ne sont pas touchés (phase 4).

**Tests.** `packages/e2e/tests/albums.spec.ts` vérifie sur la vitrine les cartes visuelles
(nom, `pts`, sceau `Rareté : Rare`), l'ordre des positions, l'ordre DOM en-tête → cartes
épinglées → bio (bio de fixture posée puis restaurée) → compteurs → meilleur tableau,
`ol > li` = 4 dans la section Meilleur tableau, la grille de 2 colonnes et l'absence de
débordement à 390 px et 320 px. Aucune assertion existante n'est affaiblie.

**Validation Docker.** Specs ciblées `albums` + `profile` sur `hexamap_test` après
`db:prepare` — **32 pass, 0 fail** (444 `expect()`) ; `lint` sans erreur (32 avertissements
`noConsole` préexistants) ; `typecheck` vert ; `build` vert ; `docs:check` vert (contexte
injecté dans le budget de 19,5 Ko) ; E2E ciblés `albums`, `vitrine`, `account`, `mobile`,
`design-system` — **87 passed, 0 failed, 0 flaky** en 7,0 min ; pile E2E arrêtée (`down -v`).
Documentation : `DESIGN_SYSTEM.md` §8.8, `.docs/01-architecture.md` §4.5, statut `03`,
`.docs/INDEX.md` régénéré par `docs:index`.


## Retours P2 — phase 4 : retrait de la section Médailles de la vitrine (2026-12-16)

Phase 4 du plan `aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/phase-4.md`
(branche `feat/p2-mobile-collection-seo`, non commité).

**Décision.** La vitrine `/players/$playerId` ne rend plus `MedalsSheet` ni les clés techniques
`achievements` ; `medalsTitle`/`medalsEmpty` sont retirés de `content/player-profile.ts`, la
description SEO devient « La collection de {pseudo} sur Hexamap : cartes et tableaux. » et la
description `/compte` ne cite plus « vos médailles ». `BadgesSheet`, le contrôle ami, les champs
API `achievements`/`badges`, l'export de compte et `/api/v1/achievements` restent inchangés.

**Tests.** `packages/e2e/fixtures/vitrine-fixture.ts` sème sur le compte principal une médaille
technique (`SCRATCH_TICKETS_1000`) et un badge de concours (`OR`, `DAY 1999-01-01`), puis les
nettoie avec les tableaux. `packages/e2e/tests/vitrine.spec.ts` vérifie l'absence du titre
« Médailles », de l'état vide et de la clé semée, la description SEO sans « médailles », la
feuille « Badges de concours » avec son badge (`Or — 01/01/1999`) et `ol > li` = 4 ; le cas du
tableau troué vérifie aussi l'absence de titre « Médailles » et l'état vide des badges. Le budget
`article.exhibit` (≤ 18 / ≤ 19 nœuds) reste inchangé.

**Validation Docker.** Specs ciblées `profile`, `achievements`, `account` sur `hexamap_test` après
`db:prepare` — **103 pass, 0 fail** (848 `expect()`). `lint` : 0 erreur, 32 avertissements
`noConsole` préexistants ; `typecheck` vert ; `build` vert ; `docs:check` vert (index régénéré,
contexte injecté 15,3 Ko / 19,5 Ko). Pile E2E (`docker-compose.e2e.yml build` puis `up -d`) :
`vitrine`, `albums`, `account`, `mobile`, `design-system` — **88 passed, 0 failed, 0 flaky**
(6,7 min), puis `down -v` et `ps -a` vide. Documentation : `DESIGN_SYSTEM.md` §2 et §8.8,
`.docs/01-architecture.md` §2.9 et §4.5, `.docs/03-active-task.md` (entrées P2 condensées pour
tenir le budget), `.docs/INDEX.md` régénéré.


## Finalisation — plan Retours P2 (2026-12-16)

Plan `aidd_docs/tasks/2026_12/2026_12_16_p2-retours-compte-vitrine/plan.md` passé à
`status: implemented`, phases 1 à 4 `done` ; branche `feat/p2-mobile-collection-seo`, non commité,
aucun push.

**Vérification de clôture.** Aucun fichier parasite (`git diff --check` propre, aucun `*.log`,
`*.orig` ou `*.rej` hors caches) ; plus aucun libellé « Préférences d'affichage » dans le code ni
les docs actifs ; la section « Médailles » n'est plus rendue sur la vitrine (ne restent que les
références légitimes : page `/achievements`, clés techniques API/export, tests d'absence E2E,
journal et plan). Aucune correction applicative n'a été nécessaire.

**Validation finale (Docker).**
- E2E complet (`docker-compose.e2e.yml build`, `up -d`, puis
  `run --rm playwright npx --no-install playwright test`) : **261 passed, 0 failed, 0 flaky,
  0 skipped** en **15,3 min** (261 tests, 1 worker) ; pile arrêtée par `down -v`, `ps -a` E2E vide.
- `bun run ci:check` : **6/6 verts** — Documentation (index à jour, contexte injecté 15,6 Ko /
  19,5 Ko), Lint (0 erreur, 32 avertissements `noConsole` préexistants), Typecheck, Base de
  données (45 migrations), Spécifications (**1384 pass, 0 fail**, 24 727 `expect()`, 154,03 s,
  95 fichiers), Mesure de charge (2 pass, p95 du résumé = 32,8 ms, département 900 communes =
  360 927 octets).
- `bash scripts/gate.sh` : **verte en 171 s** — semgrep, docs (15,6 Ko / 19,5 Ko), biome (0 erreur,
  32 avertissements `noConsole`), typecheck, madge (aucun cycle), knip, database (45 migrations),
  tests (1384 pass, 0 fail, 24 726 `expect()`), perf (2 pass, p95 = 47,4 ms).
- `bun run docs:index` régénéré (4,8 Ko) puis `bun run docs:check` vert.

**Décisions.** Le plan et ses phases sont clos sans modification de contrat : les retours P2
restent limités aux épingles en `Card` filtrables sur `/compte`, au réglage « Son des
révélations » et au retrait de la section Médailles de la vitrine ; API `achievements`/`badges`
et export conservés. `.docs/03-active-task.md` porte le statut « Retours P2 — phases 1 à 4
terminées, validées, non commitées, prêtes pour revue ».

**Fichiers modifiés par la clôture.** `plan.md` (`status: implemented`), `.docs/03-active-task.md`,
`.docs/08-journal.md`, `.docs/INDEX.md` (régénéré). État git : changements du lot P2 et des
retours P2 non commités sur `feat/p2-mobile-collection-seo`.

## Carte d'identité de la vitrine (2026-12-16)

Tâche « en-tête de profil en carte soignée » (branche `feat/profil-entete-carte`, depuis
`feat/p2-mobile-collection-seo` commit `bd2c9cb`, non commité, aucun push).

**Décision de design.** L'en-tête de `/players/$playerId` devient un `<fieldset data-profile-card
class="profile-card profile-frame">` nommé « Carte d'identité » (`PLAYER_PROFILE.identityCardLabel`) :
`fieldset` porte nativement le rôle `group` (Biome refuse `role="group"` sur un `div`), conserve
`.profile-frame[data-frame]` et le nom écrit du cadre. La carte reste dans le `<header>`, hors
`article.exhibit` et hors `ol > li` ; le `<h1>` reste unique, un monogramme `.profile-card-crest`
`aria-hidden` (initiale du pseudo) le précède, et les métadonnées passent en `<dl>` responsive
(Cadre / Commune de cœur) en jetons seuls. La règle `.profile-card` vit après `.profile-frame` :
lumière du haut, fond cabinet, filet et équerres en `::before`/`::after` sans `overflow: hidden`
(fleurons du `.brass-rule`), ombre `--shadow-lifted`. Aucune autre section de la vitrine n'est
déplacée ; bouton retour en cible 44 × 44 px.

**Stats à la place de « Cadre ».** Le libellé « Cadre » et le nom écrit du cadre quittent la
carte d'identité : le `<dl>` devient un composant local `PlayerStats` en tuiles (Cartes possédées
via `player.cardsOwned`, Badges d'or via `goldBadgeCount(player.badges)` qui filtre `key === 'OR'`
sur les badges de concours, et Commune de cœur en pleine largeur si `communeCoeur` existe). Le
cadre reste purement visuel via `.profile-frame[data-frame]`. `PLAYER_PROFILE` gagne
`cardsOwnedLabel` / `goldBadgesLabel` ; `frameLabel` et `profileFrameLabel` sont supprimés
(inutilisés) et aucun champ API n'est ajouté. La fixture `vitrine-fixture.ts` expose
`primaryCardsOwned` et `primaryGoldBadges` lus en base ; `vitrine.spec.ts` et `albums.spec.ts`
remplacent les assertions « Cadre »/« Cuivre » par l'absence de ces textes dans la carte, la
présence et la valeur exacte des deux statistiques, l'absence conditionnelle de la Commune de
cœur et la lisibilité des tuiles à 390/320 px.

**Tests.** `vitrine.spec.ts` ajoute un cas sur la carte (rôle nommé, attribut, monogramme, h1
unique = pseudo, ancienneté, hors `article.exhibit`/`ol`, `ol > li` = 4, absence Médailles) ;
`albums.spec.ts` vérifie sur la vitrine à cadre CUIVRE la carte, `data-frame`, l'absence du
libellé « Cadre » et du nom « Cuivre », les statistiques exactes, l'ancienneté et la carte
visible à 320 px. Aucune assertion existante retirée.

**Validation Docker.** `lint` 0 erreur (32 avertissements `noConsole` préexistants), `typecheck`
vert, `build` vert, `docs:check` vert (index régénéré, contexte injecté 16,9 Ko / 19,5 Ko) ;
specs ciblées `profile`, `albums`, `account` sur `hexamap_test` après `db:prepare` — **57 pass,
0 fail** (633 `expect()`, 20,35 s) ; E2E ciblés `vitrine` + `albums` — **7 passed, 0 failed,
0 flaky** (`vitrine` 5/5 au premier passage, `albums` 2/2 après correction du test sur la valeur
`data-profile-card="true"` rendue par React), pile arrêtée par `down -v`.

**Validation Docker (stats à la place de Cadre).** `docs:check` vert (index régénéré, contexte
injecté 17,1 Ko / 19,5 Ko) ; `lint` 0 erreur (32 avertissements `noConsole` préexistants),
`typecheck` vert, `build` vert ; specs ciblées `profile`, `albums`, `account` sur `hexamap_test`
après `db:prepare` — **57 pass, 0 fail** (633 `expect()`) ; E2E ciblés `vitrine` + `albums` —
**7 passed, 0 failed**, pile arrêtée par `down -v`.

**Alignement mobile de la carte d'identité.** Retour utilisateur sur `/players/$playerId` :
sous le monogramme, une colonne vide à gauche ; liseré perçu décalé à gauche du nom ; « Membre
depuis » d'apparence divergente. La rangée de la carte passe en `flex flex-col items-start gap-3
sm:flex-row sm:items-start sm:gap-4` et la colonne de contenu en `min-w-0 w-full sm:w-auto
sm:flex-1` : sous `sm`, le monogramme s'empile au-dessus du nom, du liseré, de « Membre depuis »
et des statistiques, qui occupent toute la largeur utile et partagent le même bord gauche ; à
partir de `sm`, la composition reste en ligne (carré à gauche, contenu à droite). Dans la carte,
`.profile-card .brass-rule { margin-inline-start: 9px; }` (jeton de décalage, commentaire
français) compense le débordement du fleuron gauche `::before` (`left: -9px`) pour aligner son
bord visible sur l'axe du nom. Le `<h1>` passe à `text-3xl sm:text-4xl md:text-5xl` pour éviter
une casse en trois lignes des pseudos longs à 320 px. `DESIGN_SYSTEM.md` §8.8 précise empilement
mobile, retour en ligne et compensation du liseré. `vitrine.spec.ts` ajoute un cas 320/390 px
(bounding boxes : monogramme au-dessus du contenu, nom/ancienneté/statistiques au même `left` à
1 px, fleuron gauche du liseré aligné, aucun débordement horizontal) et vérifie le retour en
ligne à 1280 px ; aucune assertion existante retirée.

**Validation Docker (alignement mobile).** `lint` 0 erreur (32 avertissements `noConsole`
préexistants), `typecheck` vert, `build` vert, `docs:check` vert (index régénéré, contexte
injecté 17,5 Ko / 19,5 Ko) ; specs ciblées `profile`, `albums`, `account` sur `hexamap_test`
après `db:prepare` — **57 pass, 0 fail** (633 `expect()`) ; E2E ciblés `vitrine` + `albums` +
`mobile` — **66 passed, 0 failed, 0 flaky** ; `vitrine` rejoué après l'ajustement typographique
— **6/6**, pile arrêtée par `down -v`. Captures temporaires 320/390 px de la carte examinées
(monogramme au-dessus, nom, liseré à fleuron aligné, « Membre depuis » et tuiles sur le même
axe, aucun débordement), fichiers temporaires supprimés. Aucun commit, aucun push.

**Bio dans la carte d'identité et ordre sur `/compte`.** Deux retours utilisateur : sur
`/players/$playerId`, la bio quitte sa section `.vellum` séparée et rejoint la carte d'identité
(`p.profile-card-bio`) ; sur `/compte`, « Bio et visibilité » remonte juste après « Identité »,
avant « Courriel » et « Mot de passe ». La carte utilise une grille `.profile-card-layout`
(`grid-template-areas` et `:where()` pour ne pas créer de spécificité descendante) : sous `sm`,
le monogramme occupe la première colonne et la bio la seconde (à sa droite), le bloc identité
passe dessous sur toute la largeur utile ; à partir de `sm`, le monogramme reste à gauche,
l'identité à droite et la bio sous l'identité, sur l'axe gauche du nom. Sans bio, la cellule
libre reste vide et l'empilement d'avant est conservé ; ordre DOM crest → identité → bio (le
`<h1>` reste identifiable, la bio est placée visuellement en grille). Bio en
`font-display text-sm leading-relaxed text-vellum/85 sm:text-base break-words max-w-[68ch]`,
jetons uniquement, aucune animation, `overflow: hidden` toujours absent. Documentation : §8.8 et
§12 de `DESIGN_SYSTEM.md`, `.docs/01-architecture.md` §4.5, `.docs/03-active-task.md`, INDEX
régénéré. Tests : `albums.spec.ts` remplace « épingles avant bio » par « bio dans la carte avant
cartes épinglées », vérifie l'unicité de la bio, et contrôle à 390 et 320 px que la bio est à
droite du monogramme, dans la carte, avant le bloc identité (helper `expectBioInCardBesideCrest`)
sans débordement ; `vitrine.spec.ts` vérifie la bio dans la carte quand elle existe (mobile et
desktop) ; `account.spec.ts` vérifie « Identité » avant « Bio et visibilité » avant « Courriel ».
**Validation Docker.** `lint` 0 erreur (32 avertissements `noConsole` préexistants), `typecheck`
vert, `build` vert, `docs:check` vert (index régénéré, contexte injecté 17,5 Ko / 19,5 Ko) ;
specs ciblées `profile`, `albums`, `account` sur `hexamap_test` après `db:prepare` — **57 pass,
0 fail** (633 `expect()`) ; E2E ciblés `vitrine`, `albums`, `account`, `mobile`,
`design-system` — **91 passed, 0 failed** ; pile arrêtée par `down -v`, `ps -a` E2E vide.
Aucune capture d'écran temporaire n'a été générée pour ce lot : la mise en page est vérifiée par
les bounding boxes E2E à 320/390/1280 px. Aucun commit, aucun push.

**Lien « Voir mon profil public » sur `/compte`.** La section « Identité » reçoit `userId={user.id}`
et rend, juste après le pseudo actuel et avant le formulaire, un `Link` TanStack Router
(`to="/players/$playerId"`, `params={{ playerId: userId }}`) portant `outlineButtonClass` (cible
44 px, focus visible global) et le libellé `ACCOUNT_ROOM.identity.viewProfile` (« Voir mon profil
public »). La vitrine reste accessible à l'utilisateur connecté même si « Vitrine publique » est
décochée (`isSelf`). Documentation : `DESIGN_SYSTEM.md` §8.25, `.docs/01-architecture.md` §4.5,
`.docs/03-active-task.md`, INDEX régénéré. Tests : `account.spec.ts` vérifie dans le cas principal
le nom accessible, `href` `/players/<user.id>`, hauteur ≥ 44 px, puis le clic vers la vitrine
(URL égale au `href`, `[data-profile-card]` et `<h1>` du pseudo visibles) ; un cas 320 px vérifie
l'absence de débordement horizontal et une cible ≥ 44 px.
**Validation Docker.** `lint` 0 erreur (32 avertissements `noConsole` préexistants), `typecheck`
vert, `build` vert, `docs:check` vert (index régénéré, contexte injecté 17,7 Ko / 19,5 Ko) ;
specs ciblées `account`, `profile` sur `hexamap_test` — **38 pass, 0 fail** ; E2E ciblés
`account` (9/9) et `mobile` (66 passed, 1 flaky préexistant « gratter au doigt révèle la case »
passé au retry) ; pile arrêtée par `down -v`. Aucun commit, aucun push.

## Retrait du carnet de voyage et des albums personnalisés (2026-12-17)

Branche `feat/retirer-passeport-albums` (depuis `b722356`), non commitée. Décision produit :
retirer le carnet de voyage (`travel_entries`, `/api/v1/passport`, écran `/passeport`, partagé et
spécifications) et les albums personnalisés (`user_albums`, `user_album_entries`, `/api/v1/albums`,
écran `/albums`, partagé et spécifications), tout en conservant intégralement la commune de cœur
(`user_profiles.commune_coeur_code`, `PUT /api/v1/profile/commune-coeur`, `communeCoeur` sur
`GET/PATCH /profile` et `GET /players/:id`, sélecteur `/compte`, affichage vitrine, code d'erreur
`PASSPORT_COMMUNE_NOT_FOUND` conservé pour stabilité) et les épingles/cadres
(`user_pinned_cards`, `user_profiles.frame`, `PUT /profile/pins`, `PUT /profile/frame`,
`cosmetics.ts`, `PinnedCard`, vitrine, carte d'identité, bio et absence de Médailles).

**Base de données.** Nouvelle migration `packages/db/migrations/0047_retrait_carnet_albums.ts`,
enregistrée dans `packages/db/src/migrator.ts`. `up` supprime uniquement `travel_entries` (et son
index `travel_entries_user_visited_idx`), `user_album_entries`, l'index `user_albums_user_idx` et
`user_albums`, dans l'ordre enfant→parent, avec `drop ... if exists` (rejouable). `down` recrée à
l'identique les DDL, contraintes, clés étrangères et index de `0044` et `0045` sans toucher à
`commune_coeur_code`, `user_pinned_cards` ni `frame`. `packages/db/src/schema.ts` retire
`TravelEntryTable`, `UserAlbumTable`, `UserAlbumEntryTable` et leurs entrées `Database`, en
conservant `UserPinnedCardTable`, `commune_coeur_code` et `frame`. `0044` et `0045` sont restées
immuables.

**Partagé et API.** `packages/shared/src/passport.ts` et `albums.ts` supprimés ;
`packages/shared/src/showcase.ts` porte `PinnedCard` et `ShowcaseCategory = DisplayCategory`,
exporté par l'index ; `cosmetics.ts` inchangé. Suppression de `routes/passport.ts`,
`services/passport.ts`, `routes/albums.ts`, `services/albums.ts` et de leurs montages dans
`app.ts`. Création de `services/commune-coeur.ts` (`CommuneCoeur`, `getCommuneCoeur`,
`setCommuneCoeur`, validation `ref_communes`, `PASSPORT_COMMUNE_NOT_FOUND`) et
`services/showcase.ts` (`listPinnedCards`, `setPins`, `getUserFrame`, `setFrame`). `routes/profile.ts`
et `services/profile.ts` mis à jour, schémas TypeBox fermés et messages français inchangés.

**Web.** Suppression des routes et modules `passeport`/`albums` ; création de
`content/commune-coeur.ts` (`COMMUNE_COEUR`, `COMMUNE_COEUR_ERRORS`) et `lib/commune-coeur.ts`
(`CommuneCoeur`, gestion d'erreur, `communeCoeurSearchQueryOptions`). `lib/account.ts`,
`routes/compte.tsx`, `routes/players.$playerId.tsx` adaptés ; `/passeport` et `/albums` retirés de
`nav-items.ts` et `app-shell.tsx`. `routeTree.gen.ts` régénéré par le build outillé.
`content/releases.ts` : note P2 réécrite sans Passeport ni albums, cinq points conservés, CTA
valide vers `/compte` ; `release-notes.spec.ts` adapté.

**Tests et documentation.** `passport.spec.ts` → `commune-coeur.spec.ts` (PUT, profil, vitrine
publique/privée, 404, retrait, clé inconnue refusée, suppression de compte, recherche communale) ;
`albums.spec.ts` → `showcase.spec.ts` (cadres purs, épingles ordonnées/limites/possession,
cadres 100/1000/5000, 404 sans fuite, invités/anonymes, cascade de compte, sans tables albums).
E2E `passeport.spec.ts` → `commune-coeur.spec.ts` (sélection `/compte`, affichage
`/players/:id`, retrait, mobile 390 sans débordement) ; `albums.spec.ts` → `showcase.spec.ts`
(cadre CUIVRE, filtres et épingles jusqu'à 5, ordre, retrait, limite, vitrine publique, bio,
390/320, sans création d'album ni navigation `/albums`). `vitrine.spec.ts` et `account.spec.ts`
adaptés. Documentation : `.docs/02-database.md` §2, §4.28, §4.29, nouveau §4.30 ;
`.docs/01-architecture.md` §2.16, §4.2, §4.5 ; `DESIGN_SYSTEM.md` §8.24, §8.25, §9.1 ;
`03-active-task.md` ; INDEX régénéré.

**Validation Docker.** `bun run lint` : 0 erreur, 32 avertissements `noConsole` préexistants ;
`bun run typecheck` vert (shared, db, api, web, spec, e2e) ; `bun run build` vert (API + web,
`routeTree.gen.ts` régénéré sans `/passeport` ni `/albums`) ; `bun run docs:index` et
`bun run docs:check` verts (contexte injecté 14,3 Ko / 19,5 Ko). `db:prepare` sur
`hexamap_test` applique 46 migrations dont `0047_retrait_carnet_albums`. Migration 0046 vérifiée
par script Docker sur une base neuve dédiée (`hexamap_migration_check`) : `down` deux fois recrée
`travel_entries`, `user_albums`, `user_album_entries` en conservant `user_pinned_cards`,
`commune_coeur_code` et `frame` ; `up` deux fois les retire à nouveau. Specs ciblées
(`commune-coeur`, `showcase`, `profile`, `account`, `release-notes`) : **66 pass, 0 fail** ; suite
complète `bun test packages/spec/src` : **1366 pass, 0 fail**. E2E Playwright sur le banc dédié :
ciblés `commune-coeur`, `showcase`, `vitrine`, `release-notes` **15/15**, puis suite complète
**264/264** (`showcase.spec.ts` rendu robuste aux rues homonymes semées par les autres suites ;
pile arrêtée par `down -v`). `bash scripts/gate.sh` et `ci:check` verts (le test de charge Atlas,
sensible à la contention, a été relancé et passe à 41,5 ms). Aucun commit, aucun push.

## Retours post-P1 — Monuments en collection pure et pack stories (2026-12-18)

- **Pack stories P1.** Le brief `.docs/sessions/etude-concurrence/stories-p1.md` et ses rendus
  `stories-p1/` portent les retours : story 2 recentrée sur les paliers de rareté des Cercles
  (150/3 Épiques, 300/8 Épiques + 1 Légendaire, 500/15 Épiques + 3 Légendaires + 1 Mythique),
  story 4 limitée aux enchères et à la fonte sans mention des 2 minutes ni de la protection du
  dernier exemplaire, aucune story consacrée au réglage de son. Rendu vérifié via Docker.
- **Monuments sans rareté ni score.** Décision produit : les monuments sont une collection pure,
  chaque monument restant une carte unique personnalisée par ses données. Migration `0044`
  (`packages/db/migrations/0044_monuments_collection.ts`) : suppression de
  `ref_monuments.rarete` et `ref_monuments.score_base`, `user_cards.rarity`/`score` nullables
  pour `MONUMENT` uniquement avec contraintes conditionnelles, valeurs des cartes MONUMENT
  existantes remises à NULL. `0042_monuments` et le semis n'écrivent plus rareté/score.
  `@hexamap/shared` perd `MONUMENT_RARITIES`/`MONUMENT_SCORE` ; l'API `GET/POST /monuments`
  n'expose plus `rarete`/`scoreBase`, le tirage insère sans rareté/score, `GET /cards` et
  `/cards/:id` exposent `null` pour un monument, `byRarity` ignore les monuments et le filtre
  rareté ne les retourne jamais. `resolveCardMeta` ne lit plus `score_base`.
- **Écusson « M ».** Nouveau composant `MonumentSeal` (`role="img"`, `aria-label="Monument"`,
  initiale `M`, verdigris fixe). `MonumentCard` et `DetailedPlate` n'affichent plus ni rareté ni
  score pour un monument ; le carton utilise `MONUMENT_THEME` (verdigris fixe, traitement
  `monument`) au lieu des six métaux de rareté. La collection, la fiche carte et le Cartel
  gèrent `rarity`/`score` nullables ; les flux de jeu (marché, enchères, troc, Tableau, Atelier,
  Palmarès) excluent explicitement les monuments. Documentation `01` §2.15, `02` §4.2/§4.27,
  `DESIGN_SYSTEM.md` §7.8/§8.22 et `INDEX.md` mises à jour.
- **Validation Docker.** `bun run gate` verte en 136 s : 1 321 specs / 0 échec, 2 perf, docs,
  biome, typecheck, madge, knip et semgrep verts (scripts inclus). Suites E2E ciblées
  `patrimoine.spec.ts` + `design-system.spec.ts` sur banc neuf : 18 passed / 0 failed
  (écusson M, verdigris fixe, budget ≤ 18 nœuds, 10 px). Typecheck, lint et build web verts.
  E2E complète non rejouée après le refactor. Base dev : migration `0044` appliquée ; deux
  lignes de migration parasites (`0045_passport`, `0046_albums_vitrine`) absentes du dépôt ont
  été retirées de `kysely_migration` pour débloquer `db:migrate` (aucune table supprimée).
  Travail non commité (branche `docs/stories-p1`, le commit de stories `7146fb1` y figure).

## Refonte visuelle — « Les planches nocturnes du Patrimoine » (2026-12-18)

- **Direction.** Les 24 cartes Monument abandonnent le carton vélin clair des planches
  géographiques pour des affiches nocturnes pleine illustration, sombres et colorées. Châssis
  extérieur verdigris conservé (`data-treatment="monument"`, bordure et écusson « M »), champ
  `.plate-field` écrasé en dégradés `cabinet-sunk`/`indigo`/`verdigris`/`foil-deep`, double
  filet intérieur verdigris + laiton, voile sombre bas et textes vélin/laiton pâle. Aucune
  rareté ni score.
- **24 SVG uniques.** `apps/web/src/components/ui/cards/monument-art/` : `set-1.tsx` à
  `set-4.tsx` (6 monuments chacun), registre `MONUMENT_ART` et wrapper `MonumentEngraving({ code })`
  dans `index.tsx` ; `types.ts` documente le contrat (repère 200×280, fragment sans `<svg>`,
  aucun `<text>`, jetons `var(--color-…)` uniquement, aucun aléatoire/réseau, `id` via `useId()`).
  Chaque scène a sa palette, sa composition et son ornement de cadre (Tour Eiffel, Fourvière,
  Citadelles, Remparts, Carnac, Chambord, Chartres, Calvi, Strasbourg, Place Stanislas, Amiens,
  Mont-Saint-Michel, Abbaye aux Hommes, Dune du Pilat, Phare de Cordouan, Pont du Gard,
  Carcassonne, Château des ducs, Palais des Papes, Fort Delgrès, Fort Saint-Louis, Îles du Salut,
  Piton de la Fournaise, Îlot Mbouzi).
- **Composants.** `MonumentCard` gère désormais compact, `detailed` et `decorative`, avec
  `refCode` et `detailed` ; `Card.tsx` route tous les MONUMENT vers `MonumentCard` avant la
  branche `DetailedPlate`, dont les branches MONUMENT ont été retirées (`DetailedPlateCategory`).
  Ancienne `MonumentEngraving` générique supprimée de `engravings.tsx` ; l'image `imageUrl` n'est
  plus substituée à l'illustration. Budget DOM 13–14 nœuds non-SVG (≤ 18), textes ≥ 10 px.
  `DESIGN_SYSTEM.md` §7.8/§8.22 réécrits.
- **Validation.** `bun run typecheck`, `lint` (30 warnings `noConsole` préexistants) et `build`
  verts ; E2E ciblées `patrimoine.spec.ts` + `design-system.spec.ts` sur banc neuf :
  **18 passed / 0 failed** (écusson M, verdigris, ≤ 18 nœuds, 10 px). Captures visuelles desktop
  1440 px, mobile 390 px et dialogue vérifiées sur les 24 scènes. Gate complète verte en
  130 s : 1 321 specs / 0 échec, 2 perf, docs/biome/typecheck/madge/knip/semgrep verts ;
  détail des 24 scènes et captures non commités.

## Mode jour des cartes Monument (2026-12-18)

- **24 scènes jour.** `set-1-day.tsx` à `set-4-day.tsx` : contreparties diurnes des 24
  illustrations (soleil, ciels celadon/azur, pierres et feuillages clairs, bas de scène
  éclairci vers `jour-brume`/`vellum`), mêmes compositions et ornements adaptés. Nouveaux
  jetons `@theme` `--color-jour-*` dans `styles.css` ; aucun littéral de couleur dans les SVG.
- **Déverrouillage et bascule.** `apps/web/src/lib/monument-mode.ts` persiste la préférence par
  code dans `localStorage` (`hexamap.monument-mode`, `{ [code]: 'day' }`, défaut nuit) et expose
  `useMonumentMode(code, unlocked)` (`useSyncExternalStore`, événement custom + `storage`).
  Tant que le monument n'est pas possédé (`unlocked === false`), la carte reste en nuit et toute
  écriture est ignorée. `MonumentModeToggle` : variante `overlay` (bouton soleil/lune 44 px en
  surimpression sur les cartes possédées de la grille `/patrimoine`, frère du bouton d'ouverture)
  et variante inline (`<fieldset>` « Affichage » Nuit/Jour dans le dialogue et la fiche
  `/card/:id`) ; état verrouillé désactivé avec phrase « Le mode jour se débloque avec ce
  monument. ». Textes français dans `PATRIMOINE.mode`.
- **Rendu et transition.** `MonumentEngraving` accepte `tone="night" | "day"` ; `MonumentCard`
  rend deux couches SVG superposées pour un monument débloqué (nuit dessous, jour au-dessus en
  `opacity: 0`), fond enchaîné sur ~700 ms `var(--ease-cabinet)` avec léger `scale(1.025 → 1)`,
  voiles nuit/jour en fondu 600 ms, thème clair de la carte (`[data-monument-mode="day"]` :
  champ intérieur vélin/brume, textes encre, accents laiton/verdigris) en conservant le carton
  extérieur verdigris et l'écusson M. `prefers-reduced-motion: reduce` supprime transitions et
  scale. `DESIGN_SYSTEM.md` §4/§7.8/§8.22 complétés.
- **Validation.** Typecheck, lint (avertissements `noConsole` préexistants et
  `noDescendingSpecificity` CSS monument), build verts ; E2E ciblées `patrimoine` +
  `design-system` : 18/18 passés (verrouillage/désactivation, overlay, bascule, persistance
  après rechargement, durées de transition, budget ≤ 18 nœuds conservé) ; captures jour
  desktop/mobile/dialogue inspectées sur les 24 scènes. Gate complète verte en 130 s
  (1 321 specs / 0 échec, 2 perf, docs/biome/typecheck/madge/knip/semgrep verts).

## Révélation scénarisée à l'ouverture d'un carnet (2026-12-18)

- **Composant.** `apps/web/src/components/patrimoine/monument-reveal.tsx` (`MonumentReveal`) :
  portail `OverlayPortal`, overlay `z-[60]`, machine à états `sealed` (1 100 ms) → `opening`
  (800 ms) → `revealed` (~820 ms de pose, total ~2,7 s). Carnet fermé verdigris/laiton avec
  sceau de cire « M », anticipation (respiration + micro-tremblement fini, sceau qui pulse,
  cartes fantômes), puis couverture 3D `rotateY`, sceau brisé, rayons, pages et scintillement
  fini ; la `MonumentCard` détaillée du monument jaillit ensuite au centre avec halo, titre
  « Nouveau monument obtenu », reste de fragments et bouton « Continuer » (focus automatique).
  Échap/voile/« Passer l’animation » pendant le suspense sautent à l'état révélé ; après
  révélation, Échap/voile/« Continuer » ferment. Focus mémorisé/restauré, scroll `body`
  verrouillé, `aria-labelledby` + annonce `role="status"`, aucun son ajouté. Textes dans
  `PATRIMOINE.reveal`.
- **Intégration.** `routes/patrimoine.tsx` monte `MonumentReveal` dès le succès du tirage ; le
  bandeau `role="status"` de succès n'est posé qu'à la fermeture par `handleRevealClose` ; la
  grille et les queries sont déjà à jour derrière. Aucun changement API/DB.
- **Mouvement et accessibilité.** Keyframes finies en `transform`/`opacity` uniquement, jetons
  `@theme` exclusivement, `prefers-reduced-motion: reduce` démarre directement en `revealed` et
  neutralise toutes les animations/transformations. `DESIGN_SYSTEM.md` §8.22 et §10.3 complétés.
- **Validation.** Typecheck, lint (avertissements préexistants) et build verts ; E2E
  `patrimoine.spec.ts` + `design-system.spec.ts` : **20/20 passed** (parcours principal avec
  attente de `revealed`, saut par « Passer », scénario reduced motion, fermeture Échap ; budget
  DOM inchangé) ; captures sealed/opening/revealed desktop + mobile vérifiées visuellement.
  Gate complète : verte (1 321 specs / 0 échec, 2 perf, docs/biome/typecheck/madge/knip/semgrep).
  Base dev : 5 fragments recrédités au compte de test `caca@gmail.com` après validation.
