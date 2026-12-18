# Integration

Comment le système s'intègre aux services tiers. La carte de tous les outils autour du projet, dont celui-ci, vit dans la mémoire `ecosystem`.

## External services

- **Stripe** — paiement de packs d'écus : `apps/api/src/services/stripe-payments.ts`, routes `apps/api/src/routes/shop.ts` (checkout et webhook). Entièrement optionnel par variables d'environnement ; la boutique est fermée côté produit et une clé absente ou vide la ferme (`503 SHOP_DISABLED`).
- **Web Push / VAPID** — « La Sonnette », notifications navigateur : `apps/api/src/services/push.ts`, `push-sender.ts`, `apps/api/src/lib/vapid.ts`, `web-push` côté API et service worker côté web. Optionnel et sortant uniquement ; la paire VAPID vit dans l'environnement, jamais en base ni dans le dépôt.
- **Umami** — mesure d'audience côté navigateur : `apps/web/src/lib/analytics.ts`, collecteur auto-hébergé sur `stats.hexamap.fr`. Installé uniquement sur le domaine public ; aucun cookie, aucun événement hors vocabulaire fermé (`signup`, `atlas_share`, `card_share`).

## Calling conventions

- **Stripe** : toutes les variables (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, prix des packs) sont lues à l'appel ; vides ou absentes, la boutique est désactivée proprement. Le webhook lit le corps brut, vérifie `stripe-signature` avec `constructEventAsync` (compatible Bun) et répond `400` sur signature invalide. Seule une session encaissée (`payment_status = paid`) crédite ; une erreur prestataire est traduite en `502 SHOP_PROVIDER_ERROR` sans journaliser la clé.
- **Web Push** : VAPID lu à l'appel ; paire absente ou incomplète, la sonnette s'éteint sans faire échouer le démarrage (les routes répondent un code nommé). L'endpoint est validé avant enregistrement (hôte public, HTTPS résolu) ; l'envoi est sortant, limité au retour d'une charge, sans appel entrant du fournisseur.
- **Umami** : chargé seulement si l'hôte est le domaine public ; script absent, bloqué ou en erreur, `track()` est un no-op sans exception. La charge utile passe par une liste blanche, donc aucune donnée personnelle n'est transmise.
- Aucun autre appel réseau au runtime : l'Open Data gouvernemental n'est consommé que par le pipeline d'import en batch.
