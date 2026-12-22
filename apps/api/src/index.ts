import { app } from './app';
import { env } from './env';
import { startAuctionScheduler } from './services/auction-scheduler';
import { startGuestCleanupScheduler } from './services/guest-cleanup-scheduler';
import { startPalmaresScheduler } from './services/palmares-scheduler';
import { startPushScheduler } from './services/push-scheduler';

app.listen(env.PORT);

// Journal de démarrage (production uniquement) : l'opérateur vérifie dans les
// logs que le CIDR de la bordure est bien celui attendu. Aucun secret ici.
if (env.NODE_ENV === 'production') {
  console.log(`[hexamap] mandataires de confiance : ${env.TRUSTED_PROXIES}`);
}

// La Sonnette : balayage push périodique in-process. `null` sans paire VAPID —
// la fonctionnalité est éteinte, le processus démarre quand même. Le planificateur
// n'est jamais monté par `app.ts`, sinon chaque spécification ferait tourner une
// horloge.
const scheduler = startPushScheduler();

// Le Palmarès : travail périodique (thème de la semaine et règlements), sous sa
// propre clé de verrou (`2_147_483_044`, La Sonnette garde `2_147_483_043`).
// Même règle : jamais depuis `app.ts`.
const palmaresScheduler = startPalmaresScheduler();

// Enchères encadrées : règlement périodique des enchères échues, sous sa
// propre clé de verrou (`2_147_483_045`). Jamais depuis `app.ts`.
const auctionScheduler = startAuctionScheduler();

// Découverte sans compte : purge horaire des invités inactifs depuis 72 h.
const guestCleanupScheduler = startGuestCleanupScheduler();

function shutdown(): void {
  scheduler?.stop();
  palmaresScheduler.stop();
  auctionScheduler.stop();
  guestCleanupScheduler.stop();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

console.log(`[hexamap] API prête sur http://localhost:${env.PORT}`);
