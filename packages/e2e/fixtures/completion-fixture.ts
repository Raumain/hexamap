/**
 * Fixture du banc E2E pour les récompenses de complétion (P0.5).
 *
 * Elle rend un département du référentiel E2E entièrement possédé par le compte
 * de test : les communes manquantes sont insérées dans `user_cards`, et toute
 * ligne `completion_rewards` du joueur est retirée pour que la récompense soit
 * réellement réclamable. Le nettoyage rend le compte à son état d'avant : les
 * cartes insérées sont supprimées (les cartes préexistantes, comme le combo de
 * La Planche, restent), la monnaie créditée est rendue, et les lignes de
 * grand-livre et notifications de récompense sont effacées.
 *
 * Le module tourne dans le conteneur Playwright (Node), qui résout `packages/db`
 * par chemin relatif — `packages/e2e` ne déclare aucune dépendance vers la base.
 */

import { createDb } from '../../db/src/index';

type Db = ReturnType<typeof createDb>;

interface CommuneRow {
  code_insee: string;
  rarete: 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE' | 'MYTHIQUE';
  score_base: number;
}

export interface CompletionDepartmentFixture {
  code: string;
  nom: string;
  regionCode: string;
  regionNom: string;
  communeCount: number;
  insertedCardIds: string[];
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      '[e2e] DATABASE_URL est absente : la fixture des récompenses de complétion ne peut pas semer.',
    );
  }
  return url;
}

/**
 * Choisit le département E2E de référence (`E2E-D1` s'il existe), sinon le
 * premier département E2E pourvu de communes. Le nombre de communes n'est jamais
 * supposé : un département réduit à une seule commune fonctionne pareil.
 */
async function chooseDepartment(
  db: Db,
): Promise<{ code: string; nom: string; code_region: string; communes: CommuneRow[] }> {
  const departements = await db
    .selectFrom('ref_departements')
    .select(['code', 'nom', 'code_region'])
    .where('code', 'like', 'E2E-%')
    .orderBy('code', 'asc')
    .execute();

  const ordered = [...departements].sort((first, second) => {
    const firstPreferred = first.code === 'E2E-D1' ? 0 : 1;
    const secondPreferred = second.code === 'E2E-D1' ? 0 : 1;
    return firstPreferred - secondPreferred || first.code.localeCompare(second.code);
  });

  for (const departement of ordered) {
    const communes = await db
      .selectFrom('ref_communes')
      .select(['code_insee', 'rarete', 'score_base'])
      .where('code_departement', '=', departement.code)
      .orderBy('code_insee', 'asc')
      .execute();

    if (communes.length > 0) {
      return { ...departement, communes };
    }
  }

  throw new Error(
    '[e2e] Aucun département E2E pourvu de communes : le référentiel du banc est incomplet.',
  );
}

export async function prepareCompletionFixture(
  userId: string,
): Promise<CompletionDepartmentFixture> {
  const db = createDb(databaseUrl());

  try {
    const departement = await chooseDepartment(db);
    const region = await db
      .selectFrom('ref_regions')
      .select('nom')
      .where('code', '=', departement.code_region)
      .executeTakeFirst();

    const communeCodes = departement.communes.map((commune) => commune.code_insee);
    const existing = await db
      .selectFrom('user_cards')
      .select('ref_code')
      .where('user_id', '=', userId)
      .where('category', '=', 'COMMUNE')
      .where('ref_code', 'in', communeCodes)
      .execute();
    const owned = new Set(existing.map((row) => row.ref_code));

    const insertedCardIds: string[] = [];
    const now = new Date();
    for (const commune of departement.communes) {
      if (owned.has(commune.code_insee)) continue;

      const inserted = await db
        .insertInto('user_cards')
        .values({
          user_id: userId,
          category: 'COMMUNE',
          ref_code: commune.code_insee,
          rarity: commune.rarete,
          score: commune.score_base,
          source: 'REWARD',
          acquired_at: now,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      insertedCardIds.push(inserted.id);
    }

    // Le département redevient réclamable ; sa région l'est aussi dès que toutes
    // ses communes sont possédées. Depuis les paliers B18, on retire les codes
    // de paliers `<entité>:<tier>` comme les anciennes lignes historiques sans
    // suffixe, pour le département et pour sa région.
    await db
      .deleteFrom('completion_rewards')
      .where('user_id', '=', userId)
      .where('kind', 'in', ['DEPARTEMENT', 'REGION'])
      .where((eb) =>
        eb.or([
          eb('code', 'in', [departement.code, departement.code_region]),
          eb('code', 'like', `${departement.code}:%`),
          eb('code', 'like', `${departement.code_region}:%`),
        ]),
      )
      .execute();

    console.log(
      `[e2e] Département ${departement.code} prêt pour les récompenses : ${departement.communes.length} commune(s), ${insertedCardIds.length} carte(s) ajoutée(s).`,
    );

    return {
      code: departement.code,
      nom: departement.nom,
      regionCode: departement.code_region,
      regionNom: region?.nom ?? departement.code_region,
      communeCount: departement.communes.length,
      insertedCardIds,
    };
  } finally {
    await db.destroy();
  }
}

/**
 * Annule ce que le spec a semé (cartes insérées) et ce que la réclamation a
 * produit (lignes de récompense, grand-livre, bourse, notifications), pour que
 * les autres specs du banc prolongent un compte inchangé.
 */
export async function cleanupCompletionFixture(
  userId: string,
  fixture: Pick<CompletionDepartmentFixture, 'insertedCardIds' | 'code' | 'regionCode'>,
): Promise<void> {
  const db = createDb(databaseUrl());

  try {
    if (fixture.insertedCardIds.length > 0) {
      await db.deleteFrom('user_cards').where('id', 'in', fixture.insertedCardIds).execute();
    }

    // Le compte du banc ne réclame de récompense de complétion que dans ce spec :
    // effacer toutes ses lignes de récompense couvre aussi la région complétée
    // par ricochet (même quand le département choisi n'a qu'une commune).
    await db.deleteFrom('completion_rewards').where('user_id', '=', userId).execute();

    const ledger = await db
      .selectFrom('currency_ledger')
      .select(['id', 'delta'])
      .where('user_id', '=', userId)
      .where('reason', 'like', 'COMPLETION_REWARD:%')
      .execute();

    if (ledger.length > 0) {
      const credited = ledger.reduce((sum, row) => sum + row.delta, 0);
      await db
        .deleteFrom('currency_ledger')
        .where(
          'id',
          'in',
          ledger.map((row) => row.id),
        )
        .execute();

      const user = await db
        .selectFrom('user')
        .select('currency')
        .where('id', '=', userId)
        .executeTakeFirst();
      if (user) {
        await db
          .updateTable('user')
          .set({ currency: Math.max(0, (user.currency ?? 0) - credited) })
          .where('id', '=', userId)
          .execute();
      }
    }

    await db
      .deleteFrom('notifications')
      .where('user_id', '=', userId)
      .where('kind', '=', 'COMPLETION_REWARD')
      .execute();
  } finally {
    await db.destroy();
  }
}
