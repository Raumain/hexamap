# Intégration

## Services externes

- Stripe : boutique d'écus ; `apps/api/src/services/stripe-payments.ts`, routes `apps/api/src/routes/shop.ts` ; webhook `POST /api/v1/shop/webhook` avec vérification de signature (`STRIPE_WEBHOOK_SECRET`, `constructEventAsync`) ; provider injectable (`paymentProvider`) remplacé par un faux en specs ; six variables `STRIPE_*` obligatoires en production ; sans clés la boutique est désactivée (`ShopDisabledError`).
- Web Push : notifications « La Sonnette » via `web-push` et clés VAPID ; abonnements `/api/v1/push` ; envoi vers les endpoints des services de push du navigateur ; balayage périodique in-process (`apps/api/src/index.ts`), désactivé sans paire VAPID.
- Mail : pas de transport réseau ; la vérification d'email écrit des fichiers JSON dans `MAIL_OUTBOX_DIR` (`apps/api/src/lib/mailer.ts`).
- Open Data : import hors runtime via la CLI `@hexamap/import` (voir `data.md`).

## Conventions d'appel

- Stripe : SDK serveur, webhook sur corps brut + signature, aucune clé commitée.
- Push : clés VAPID uniquement en env (générées par `bun run --cwd apps/api vapid:generate`), validation d'endpoint (résolveur de host injectable).
- Mail : outbox fichier en développement et en test.
- Le graphe macro des outils et accès est dans `ecosystem.md`.
