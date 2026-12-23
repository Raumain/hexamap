# Intégration

## Services externes

- Stripe : boutique d'écus ; `apps/api/src/services/stripe-payments.ts`, routes `apps/api/src/routes/shop.ts` ; webhook `POST /api/v1/shop/webhook` avec vérification de signature (`STRIPE_WEBHOOK_SECRET`, `constructEventAsync`) ; provider injectable (`paymentProvider`) remplacé par un faux en specs ; six variables `STRIPE_*` obligatoires en production ; sans clés la boutique est désactivée (`ShopDisabledError`).
- Web Push : notifications « La Sonnette » via `web-push` et clés VAPID ; abonnements `/api/v1/push` ; envoi vers les endpoints des services de push du navigateur ; balayage périodique in-process (`apps/api/src/index.ts`), désactivé sans paire VAPID.
- Mail : envoi réseau via Resend (`fetch` sur `https://api.resend.com/emails`) dans `apps/api/src/lib/mailer.ts`, configuré par `RESEND_API_KEY` (`re_...`) + `MAIL_FROM` (expéditeur d'un domaine vérifié) ; en développement et en test, `MAIL_OUTBOX_DIR` écrit chaque message en JSON et prime sur Resend (ignoré en production). Better Auth expose la réinitialisation du mot de passe (`sendResetPassword`) et le changement d'adresse (`changeEmail`) ; sans transport configuré, ces parcours répondent `503 PASSWORD_RESET_DISABLED` / `503 EMAIL_VERIFICATION_DISABLED` et `GET /api/v1/account/capabilities` annonce `emailVerification: false`. Le lien `verify-email` du changement d'adresse porte un `callbackURL` absolu sur l'origine frontend (`${PUBLIC_ORIGIN}/compte?emailChange=ok`) : succès comme jeton invalide/expiré (ajout de `error=INVALID_TOKEN`) atterrissent ainsi sur la page `/compte`, qui affiche le message correspondant.
- Open Data : import hors runtime via la CLI `@hexamap/import` (voir `data.md`).

## Conventions d'appel

- Stripe : SDK serveur, webhook sur corps brut + signature, aucune clé commitée.
- Push : clés VAPID uniquement en env (générées par `bun run --cwd apps/api vapid:generate`), validation d'endpoint (résolveur de host injectable).
- Mail : Resend en production ; outbox fichier (`MAIL_OUTBOX_DIR`) en développement et en test.
- Le graphe macro des outils et accès est dans `ecosystem.md`.
