/**
 * Fixture de la Vitrine : deux lignes `tableaux`, une **complète** et une
 * **trouée**, pour que la page publique montre réellement des planches.
 *
 * La vitrine n'affichait jusqu'ici qu'un score : `bestTableau` rendait son
 * total, jamais les quatre cartes qui le composent. Le référentiel E2E possède
 * le combo (`E2E-R1` → `E2E-D1` → `E2E-C-RARE-0`, plus l'odonyme réellement
 * rattaché par `commune_odonymes`), mais **aucune ligne `tableaux` n'était
 * semée** : sans cette fixture, la page n'a rien à montrer et le cas navigateur
 * ne prouverait qu'un état vide.
 *
 * La seconde ligne est volontairement trouée — sa seule commune est posée —,
 * parce que le contrat de la phase veut quatre positions quoi qu'il arrive, avec
 * des emplacements vides explicites plutôt qu'un tableau ignoré.
 *
 * Les lignes sont insérées depuis la spec (`beforeAll`), jamais depuis
 * `global-setup.ts` : semées globalement, elles existeraient pendant **tous**
 * les autres cas, y compris ceux qui comptent les tableaux du compte principal.
 * `clearVitrineTableaux()` les retire en `afterAll`.
 *
 * Le fichier vit hors de `scripts/import`, dont la règle locale interdit d'y
 * écrire des données de jeu ; il importe `packages/db` par chemin relatif,
 * comme `tableau-fixture.ts`.
 */

import { createDb } from '../../db/src/index';
import { readAccountFixture } from '../tests/fixtures/auth';
import { readSecondAccountFixture } from './second-account';

/** Nom porté par les deux lignes : c'est la clé d'idempotence du nettoyage. */
export const VITRINE_TABLEAU_NAME = 'Vitrine E2E';

/** Géographie du combo semé par `ensureComboCards` (`global-setup.ts`). */
const REGION_CODE = 'E2E-R1';
const DEPARTEMENT_CODE = 'E2E-D1';
const COMMUNE_CODE = 'E2E-C-RARE-0';
const RUE_NORMALISEE = 'e2e-rue-inhabituelle-0';

export interface VitrineFixture {
  primaryUserId: string;
  secondUserId: string;
}

type Db = ReturnType<typeof createDb>;

/**
 * Insère les deux tableaux de la vitrine, de façon **idempotente** : une
 * suppression ciblée sur `(user_id, name)` précède les insertions, donc un rejeu
 * ne duplique rien.
 *
 * Les identifiants de joueur viennent des fixtures du worker courant, écrites
 * par `global-setup.ts` : chaque worker possède ses propres comptes principal et
 * secondaire, et les lignes semées ne touchent que ceux-là.
 */
export async function ensureVitrineTableaux(): Promise<VitrineFixture> {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('[e2e] DATABASE_URL manquant pour la fixture de la Vitrine.');
  }

  const primaryUserId = readAccountFixture().userId;
  const secondUserId = readSecondAccountFixture().userId;
  const db = createDb(databaseUrl);

  try {
    const rueOdonymeId = await refOdonyme(db, RUE_NORMALISEE);

    await deleteVitrineRows(db, [primaryUserId, secondUserId]);

    const completeCards = {
      region_card_id: await ownedCard(db, primaryUserId, 'REGION', REGION_CODE),
      departement_card_id: await ownedCard(db, primaryUserId, 'DEPARTEMENT', DEPARTEMENT_CODE),
      commune_card_id: await ownedCard(db, primaryUserId, 'COMMUNE', COMMUNE_CODE),
      rue_card_id: await ownedCard(db, primaryUserId, 'RUE', rueOdonymeId),
    };

    await db
      .insertInto('tableaux')
      .values({
        user_id: primaryUserId,
        name: VITRINE_TABLEAU_NAME,
        ...completeCards,
      })
      .execute();

    console.log(
      `[e2e] Tableau complet de la Vitrine prêt pour ${primaryUserId} : 4 cartes posées.`,
    );

    // Le tableau troué ne pose **que** la commune : les trois autres colonnes
    // restent nulles, et c'est cette absence qui doit s'afficher en clair.
    await db
      .insertInto('tableaux')
      .values({
        user_id: secondUserId,
        name: VITRINE_TABLEAU_NAME,
        region_card_id: null,
        departement_card_id: null,
        commune_card_id: await ownedCard(db, secondUserId, 'COMMUNE', COMMUNE_CODE),
        rue_card_id: null,
      })
      .execute();

    console.log(
      `[e2e] Tableau troué de la Vitrine prêt pour ${secondUserId} : commune seule, 3 emplacements vides.`,
    );

    return { primaryUserId, secondUserId };
  } finally {
    await db.destroy();
  }
}

/**
 * Retire les lignes de la Vitrine. Sans effet si les comptes ont disparu ou si
 * les lignes n'ont jamais été créées : un `afterAll` ne doit jamais transformer
 * un nettoyage en échec.
 */
export async function clearVitrineTableaux(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.warn('[e2e] DATABASE_URL manquant : aucun tableau de Vitrine à effacer.');
    return;
  }

  let userIds: string[];
  try {
    userIds = [readAccountFixture().userId, readSecondAccountFixture().userId];
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.warn(
      `[e2e] Comptes du worker introuvables : tableau de Vitrine non effacé (${detail}).`,
    );
    return;
  }

  const db = createDb(databaseUrl);

  try {
    await deleteVitrineRows(db, userIds);
    console.log('[e2e] Tableaux de la Vitrine effacés.');
  } finally {
    await db.destroy();
  }
}

/** Supprime les lignes de la fixture pour les comptes donnés. */
async function deleteVitrineRows(db: Db, userIds: string[]): Promise<void> {
  await db
    .deleteFrom('tableaux')
    .where('user_id', 'in', userIds)
    .where('name', '=', VITRINE_TABLEAU_NAME)
    .execute();
}

/**
 * Identifiant d'une carte **réellement possédée** par `userId`. `orderBy` rend
 * le choix déterministe quand plusieurs exemplaires existent, et l'absence lève
 * une erreur explicite : un trou silencieux ferait mentir le cas « quatre
 * planches ».
 */
async function ownedCard(
  db: Db,
  userId: string,
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE',
  refCode: string,
): Promise<string> {
  const row = await db
    .selectFrom('user_cards')
    .select('id')
    .where('user_id', '=', userId)
    .where('category', '=', category)
    .where('ref_code', '=', refCode)
    .orderBy('acquired_at', 'asc')
    .orderBy('id', 'asc')
    .executeTakeFirst();

  if (row === undefined) {
    throw new Error(
      `[e2e] ${userId} ne possède aucune carte ${category} ${refCode} : ` +
        'rejouez le seed E2E et la fixture des cartes du combo.',
    );
  }

  return row.id;
}

/** Identifiant d'un odonyme du référentiel, ou erreur explicite. */
async function refOdonyme(db: Db, nomNormalise: string): Promise<string> {
  const row = await db
    .selectFrom('ref_odonymes')
    .select('id')
    .where('nom_normalise', '=', nomNormalise)
    .executeTakeFirst();

  if (row === undefined) {
    throw new Error(`[e2e] Odonyme ${nomNormalise} absent du référentiel : rejouez le seed E2E.`);
  }

  return row.id;
}
