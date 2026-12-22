import { addWeeks, DAY_MS } from '@hexamap/shared';
import { SECRET_KEYS, type SecretKey, secretByKey } from '@hexamap/shared/secrets';
import { sql } from 'kysely';
import { db } from '../db';
import { isGuestAccount } from '../lib/guest-account';
import { HttpError } from '../lib/http-error';
import type { Executor } from './draw';

const PAYOUTS_KEY = 'ACHIEVEMENT_PAYOUTS_ENABLED';

/**
 * Un secret débloqué, tel qu'il peut sortir d'un endpoint. La prime est incluse
 * parce que le secret est **déjà acquis** : elle n'apprend rien sur un secret
 * verrouillé et permet à la révélation d'afficher le montant versé.
 */
export interface UnlockedSecret {
  key: SecretKey;
  label: string;
  description: string;
  payout: number;
  title?: string;
}

/** Un secret inconnu du catalogue est ignoré, jamais levé. */
function isSecretKey(value: string): value is SecretKey {
  return (SECRET_KEYS as readonly string[]).includes(value);
}

function toUnlocked(key: string): UnlockedSecret | null {
  if (!isSecretKey(key)) {
    return null;
  }
  const definition = secretByKey(key);
  if (!definition) {
    return null;
  }
  return {
    key: definition.key,
    label: definition.label,
    description: definition.description,
    payout: definition.payout,
    ...(definition.title === undefined ? {} : { title: definition.title }),
  };
}

/**
 * Le libellé public d'un titre stocké. Une clé sortie du catalogue, ou un
 * secret qui ne porte pas de titre, rend `null` sans lever : un titre effacé du
 * catalogue ne doit jamais casser la vitrine d'un joueur.
 */
export function secretTitle(key: string | null): string | null {
  if (key === null || !isSecretKey(key)) {
    return null;
  }
  return secretByKey(key)?.title ?? null;
}

/**
 * Le titre actif du joueur, résolu en libellé. Le titre est public **une fois
 * choisi** ; `null` est l'état par défaut et ne révèle donc rien.
 */
export async function loadActiveTitle(exec: Executor, userId: string): Promise<string | null> {
  const row = await exec
    .selectFrom('user_profiles')
    .select('title')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return secretTitle(row?.title ?? null);
}

/**
 * `VENDREDI_13` : le jour local (Europe/Paris par défaut) est un vendredi dont
 * le quantième vaut 13, et l'heure locale vaut 13 h 13.
 *
 * Le calcul passe par `Intl.DateTimeFormat` : aucune dépendance, et le fuseau
 * est explicite pour ne pas dépendre du fuseau du conteneur. La locale
 * `en-US` ne sert qu'à obtenir des étiquettes stables (`Fri`), pas à produire
 * du texte visible.
 */
export function isVendredi13(now: Date, timeZone = 'Europe/Paris'): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes): string | undefined =>
    parts.find((part) => part.type === type)?.value;
  return (
    value('weekday') === 'Fri' &&
    value('day') === '13' &&
    value('hour') === '13' &&
    value('minute') === '13'
  );
}

/**
 * `PERSEVERANCE` : les 100 derniers tickets du joueur ne portent aucune
 * révélation de carte mythique.
 *
 * `ticket_reveals.card_user_id` est nullable (les stations n'ont pas de carte) :
 * la jointure interne écarte donc naturellement ces lignes. La borne basse est
 * stricte — moins de 100 tickets ne débloque rien — et l'ordre est départagé par
 * `id` pour rester déterministe à `created_at` égal.
 */
export async function hasPerseverance(exec: Executor, userId: string): Promise<boolean> {
  const recent = await exec
    .selectFrom('tickets')
    .select('id')
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .orderBy('id', 'desc')
    .limit(100)
    .execute();

  if (recent.length < 100) {
    return false;
  }

  const mythic = await exec
    .selectFrom('ticket_reveals')
    .innerJoin('user_cards', 'user_cards.id', 'ticket_reveals.card_user_id')
    .select('ticket_reveals.ticket_id')
    .where(
      'ticket_reveals.ticket_id',
      'in',
      recent.map((ticket) => ticket.id),
    )
    .where('user_cards.rarity', '=', 'MYTHIQUE')
    .executeTakeFirst();

  return mythic === undefined;
}

/**
 * Les catégories du Cadastre. Une carte COMMUNE ou RUE ne comble rien : la
 * règle est stricte par catégorie, sans couverture croisée.
 */
const CADASTRE_CATEGORIES = ['REGION', 'DEPARTEMENT'] as const;

/**
 * `CADASTRE` : le joueur possède une carte de **chaque** région et une carte de
 * **chaque** département du référentiel, quelle que soit la rareté.
 *
 * Le dénominateur est le référentiel, jamais un nombre en dur : un référentiel
 * vide ne débloque rien (`refs.length > 0`). Les cartes du joueur sont lues une
 * fois, puis comparées en mémoire aux deux référentiels — aucune requête par
 * carte. Une carte DÉPARTEMENT ne vaut pas pour sa région, et inversement.
 */
export async function hasCadastre(exec: Executor, userId: string): Promise<boolean> {
  const owned = await exec
    .selectFrom('user_cards')
    .select(['category', 'ref_code'])
    .where('user_id', '=', userId)
    .where('category', 'in', CADASTRE_CATEGORIES)
    .distinct()
    .execute();

  const regionsOwned = new Set<string>();
  const departementsOwned = new Set<string>();
  for (const card of owned) {
    if (card.category === 'REGION') {
      regionsOwned.add(card.ref_code);
    } else {
      departementsOwned.add(card.ref_code);
    }
  }

  const [refRegions, refDepartements] = await Promise.all([
    exec.selectFrom('ref_regions').select('code').execute(),
    exec.selectFrom('ref_departements').select('code').execute(),
  ]);

  const covers = (refs: readonly { code: string }[], ownedCodes: Set<string>): boolean =>
    refs.length > 0 && refs.every((ref) => ownedCodes.has(ref.code));

  return covers(refRegions, regionsOwned) && covers(refDepartements, departementsOwned);
}

/**
 * Évalue le Cadastre après une acquisition de carte, dans la transaction de
 * l'appelant. Centralisé pour que chaque site d'acquisition (grattage, marché,
 * Atelier, troc) applique exactement la même règle sans la dupliquer.
 *
 * Rend les secrets réellement débloqués par cette évaluation — vide si le
 * Cadastre n'est pas complet ou s'il était déjà acquis. L'appelant peut ainsi
 * les révéler au joueur sans relire `user_secrets`.
 */
export async function evaluateCadastre(trx: Executor, userId: string): Promise<UnlockedSecret[]> {
  if (await isGuestAccount(trx, userId)) {
    return [];
  }
  if (!(await hasCadastre(trx, userId))) {
    return [];
  }
  return unlockSecrets(trx, userId, ['CADASTRE']);
}

/**
 * Lit l'interrupteur du robinet. Même lecture exacte que
 * `services/achievements.ts` : seule la valeur booléenne `true` ouvre le
 * robinet, une configuration illisible le laisse fermé.
 */
async function readPayoutsEnabled(exec: Executor): Promise<boolean> {
  const row = await exec
    .selectFrom('game_config')
    .select('value')
    .where('key', '=', PAYOUTS_KEY)
    .executeTakeFirst();
  if (!row) {
    throw new HttpError(503, 'GAME_CONFIG_MISSING', 'Configuration de jeu incomplète.');
  }
  return row.value === true;
}

/**
 * Débloque les secrets demandés et verse leur prime, dans la transaction de
 * l'appelant. La ligne `user` est verrouillée, puis chaque clé est insérée en
 * `on conflict do nothing returning` : seule une ligne réellement créée
 * autorise le versement, donc un rejeu ne paie jamais deux fois.
 *
 * Le robinet `ACHIEVEMENT_PAYOUTS_ENABLED` fermé n'insère rien et ne paie
 * rien : le secret reste verrouillé, comme une médaille non versée.
 */
export async function unlockSecrets(
  trx: Executor,
  userId: string,
  keys: readonly SecretKey[],
): Promise<UnlockedSecret[]> {
  if (await isGuestAccount(trx, userId)) {
    return [];
  }
  // Dédoublonnage en conservant l'ordre, puis élimination des clés hors
  // catalogue : une condition d'appel ne doit jamais annuler la transaction
  // du joueur.
  const candidates = [...new Set(keys)].filter((key) => secretByKey(key) !== undefined);
  if (candidates.length === 0) {
    return [];
  }

  await trx.selectFrom('user').select('id').where('id', '=', userId).forUpdate().execute();

  const payoutsEnabled = await readPayoutsEnabled(trx);
  if (!payoutsEnabled) {
    return [];
  }

  const unlocked: UnlockedSecret[] = [];
  let total = 0;

  for (const key of candidates) {
    const inserted = await trx
      .insertInto('user_secrets')
      .values({ user_id: userId, secret_key: key })
      .onConflict((oc) => oc.columns(['user_id', 'secret_key']).doNothing())
      .returning('secret_key')
      .executeTakeFirst();

    // Une clé déjà débloquée ne repaie pas.
    if (!inserted) {
      continue;
    }

    const secret = toUnlocked(key);
    if (!secret) {
      continue;
    }
    unlocked.push(secret);
    total += secret.payout;
  }

  if (unlocked.length === 0) {
    return [];
  }

  // `reason` reste neutre (`SECRET`) : un historique visible ne doit pas
  // vendre la mèche en nommant la condition débloquée.
  await trx
    .insertInto('currency_ledger')
    .values(
      unlocked.map((secret) => ({
        user_id: userId,
        delta: secret.payout,
        reason: 'SECRET',
      })),
    )
    .execute();

  // Le marché ne lit que `"user".currency` : la colonne suit le grand-livre
  // dans la même transaction.
  await trx
    .updateTable('user')
    .set({ currency: sql<number>`coalesce(currency, 0) + ${total}` })
    .where('id', '=', userId)
    .execute();

  return unlocked;
}

/**
 * `ETERNEL_SECOND` : le joueur a terminé deuxième de trois semaines ISO
 * **consécutives**, la semaine de référence incluse.
 *
 * Les libellés attendus viennent de `addWeeks` (le helper du Palmarès), jamais
 * d'un décrément de chaîne : un passage d'année ou de semaine 1 est résolu
 * comme partout ailleurs. `addWeeks` d'un libellé invalide le rend inchangé,
 * donc une entrée malformée ne peut pas fabriquer trois libellés distincts par
 * accident — la vérification « exactement trois lignes, toutes ARGENT » la
 * rejette.
 */
export async function hasEternelSecond(
  exec: Executor,
  userId: string,
  referenceWeek: string,
): Promise<boolean> {
  const expected = [referenceWeek, addWeeks(referenceWeek, -1), addWeeks(referenceWeek, -2)];
  const rows = await exec
    .selectFrom('user_badges')
    .select(['period_label', 'badge_key'])
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('period_label', 'in', expected)
    .execute();

  if (rows.length !== expected.length) {
    return false;
  }

  return expected.every((label) =>
    rows.some((row) => row.period_label === label && row.badge_key === 'ARGENT'),
  );
}

/**
 * Évalue l'Éternel second après l'écriture des badges d'une semaine close, dans
 * la transaction du règlement. Un joueur au badge OR ou BRONZE cette semaine ne
 * peut pas satisfaire la condition : les trois semaines doivent être ARGENT.
 */
export async function evaluateEternelSecond(
  trx: Executor,
  userId: string,
  referenceWeek: string,
): Promise<void> {
  if (!(await hasEternelSecond(trx, userId, referenceWeek))) {
    return;
  }
  await unlockSecrets(trx, userId, ['ETERNEL_SECOND']);
}

/**
 * `MECENE` : une carte légendaire cédée pour un seul écu. Prédicat pur, pour
 * que la route de vente et la spec parlent de la même règle.
 */
export function isMeceneSale(input: { rarity: string; price: number }): boolean {
  return input.rarity === 'LEGENDAIRE' && input.price === 1;
}

/**
 * Évalue le Mécène dans la transaction de la vente, après que l'acheteur a
 * réellement payé : la prime va au **vendeur**, une seule fois.
 */
export async function evaluateMecene(
  trx: Executor,
  sellerId: string,
  sale: { rarity: string; price: number },
): Promise<void> {
  if (!isMeceneSale(sale)) {
    return;
  }
  await unlockSecrets(trx, sellerId, ['MECENE']);
}

/** Trente jours en millisecondes : la seule unité de la condition du Revenant. */
export const REVENANT_GAP_MS = 30 * DAY_MS;

/**
 * `REVENANT` : plus de trente jours séparent la dernière activité du retour.
 * La comparaison est faite en millisecondes, donc sans ambiguïté de fuseau. Une
 * première visite (`last_seen_at` nul) ne débloque rien.
 */
export function isRevenantGap(lastSeenAt: Date | string | null, now: Date): boolean {
  if (lastSeenAt === null) {
    return false;
  }
  const previous = lastSeenAt instanceof Date ? lastSeenAt : new Date(lastSeenAt);
  return now.getTime() - previous.getTime() > REVENANT_GAP_MS;
}

/**
 * Enregistre l'activité de session d'un joueur, dans la transaction de
 * l'appelant.
 *
 * La détection vient **avant** l'écriture : une session créée après plus de
 * trente jours d'absence débloque le Revenant, puis `last_seen_at` reçoit la
 * date du retour. Un joueur inconnu est ignoré sans lever.
 */
export async function recordSessionActivity(
  trx: Executor,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  const row = await trx
    .selectFrom('user')
    .select('last_seen_at')
    .where('id', '=', userId)
    .forUpdate()
    .executeTakeFirst();

  if (!row) {
    return;
  }

  if (isRevenantGap(row.last_seen_at, now)) {
    await unlockSecrets(trx, userId, ['REVENANT']);
  }

  await trx.updateTable('user').set({ last_seen_at: now }).where('id', '=', userId).execute();
}

/**
 * Les secrets déjà débloqués d'un joueur, libellés résolus par le catalogue.
 * Seules les clés présentes dans `user_secrets` sortent : rien de verrouillé,
 * aucun total, aucune clé inconnue.
 */
export async function listUnlockedSecrets(
  exec: Executor,
  userId: string,
): Promise<UnlockedSecret[]> {
  const rows = await exec
    .selectFrom('user_secrets')
    .select('secret_key')
    .where('user_id', '=', userId)
    .orderBy('unlocked_at', 'asc')
    .execute();

  const secrets: UnlockedSecret[] = [];
  for (const row of rows) {
    const secret = toUnlocked(row.secret_key);
    if (secret) {
      secrets.push(secret);
    }
  }
  return secrets;
}

/** Titre actif pour les routes, lu sur la base racine. */
export async function loadActiveTitleForUser(userId: string): Promise<string | null> {
  return loadActiveTitle(db, userId);
}

/** Secrets débloqués pour les routes, lus sur la base racine. */
export async function listUnlockedSecretsForUser(userId: string): Promise<UnlockedSecret[]> {
  return listUnlockedSecrets(db, userId);
}
