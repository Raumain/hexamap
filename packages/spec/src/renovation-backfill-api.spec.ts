import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { runRenovationBackfill } from '@hexamap/api/services/renovation-backfill';
import { createDb, runMigrations, sql } from '@hexamap/db';
import { communeScore } from '@hexamap/shared';

/**
 * Archi §2.4 — le rattrapage des scores de rénovation (intégration, base réelle).
 *
 * Base réelle, semis et nettoyage ciblés par préfixe (aucun TRUNCATE). Toutes
 * les dates sont **fixées** (`now` = 2027-03-15, lundi de la semaine ISO 11) :
 * les libellés de jour et de semaine ne croisent jamais ceux des autres specs,
 * et le règlement d'un jour passé est reproductible.
 */

const db = createDb(process.env.DATABASE_URL ?? '');

const prefix = crypto.randomUUID().slice(0, 8);
const userId = `spec-${prefix}-user`;
const email = `spec-${prefix}@hexamap.test`;
const pseudo = `spec-${prefix.slice(0, 6)}`;

const regionCode = `${prefix}-R1`;
const departementCode = `${prefix}-D1`;
const communeLegendaire = `${prefix}-C1`;
const communeRare = `${prefix}-C2`;
/** Odonyme réel semé pour la branche RUE ; la seconde référence est invalide à dessein. */
const odonymeRenove = `${prefix}-rue-renovee`;
const rueRefInvalide = `${prefix}-rue-invalide`;
/** Commune dont la base du référentiel a bougé : RARE, mais `score_base` = 1 783. */
const communeBasePerimee = `${prefix}-C3`;
/** Base réelle d'un palier RARE, obtenue par `communeScore(7 470)` ≈ 1 500. */
const BASE_PERIMEE_SCORE = communeScore(7_470);
/** `score_base` du référentiel, volontairement **différent** de la base réelle. */
const SCORE_BASE_REFERENTIEL = 1_783;

/** Lundi de la semaine ISO 11 de 2027 : la « semaine courante » du rattrapage. */
const NOW = new Date('2027-03-15T12:00:00.000Z');
/** J−3 : un jour passé encore réglable, dans la fenêtre de l'ordonnanceur. */
const REVEAL_AT = '2027-03-12T10:00:00.000Z';
const DAY_LABEL = '2027-03-12';
const CURRENT_WEEK_CREATED_AT = '2027-03-15T10:00:00.000Z';
const CLOSED_WEEK_CREATED_AT = '2027-03-01T10:00:00.000Z';

let legendaireCardId: string;
let rareCardId: string;
let craftCardId: string;
/** RUE rénovée : `ref_code` = `ref_odonymes.id`, base 1 500, élevée d'un palier. */
let rueRenoveeCardId: string;
/** RUE dont `ref_code` n'est pas numérique : la jointure ne doit jamais la caster. */
let rueInvalideCardId: string;
/** COMMUNE rénovée dont la base du référentiel a bougé → correction par le barème. */
let inversionCardId: string;
/** COMMUNE à une borne de palier (1 368) → ambiguë, jamais touchée. */
let boundaryCardId: string;
let currentTableauId: string;
let closedTableauId: string;

async function insertCard(
  category: string,
  refCode: string,
  rarity: string,
  score: number,
  source: string,
): Promise<string> {
  const result = await sql<{ id: string }>`
    insert into user_cards (user_id, category, ref_code, rarity, score, source)
    values (${userId}, ${category}, ${refCode}, ${rarity}, ${score}, ${source})
    returning id
  `.execute(db);
  const id = result.rows[0]?.id;
  if (id === undefined) {
    throw new Error('carte de test non insérée');
  }
  return id;
}

beforeAll(async () => {
  await runMigrations(db);

  // Rejeu d'une exécution précédente interrompue : on repart d'un jour non réglé.
  await sql`
    delete from palmares_settlements
    where period_kind = 'DAY' and period_label = ${DAY_LABEL}
  `.execute(db);

  await sql`
    insert into "user" (id, name, email, "emailVerified", pseudo, currency)
    values (${userId}, 'Spec', ${email}, false, ${pseudo}, 0)
  `.execute(db);

  await sql`
    insert into ref_regions (code, nom)
    values (${regionCode}, ${`Région ${regionCode}`})
  `.execute(db);
  await sql`
    insert into ref_departements (code, nom, code_region, population)
    values (${departementCode}, ${`Département ${departementCode}`}, ${regionCode}, 150000)
  `.execute(db);
  await sql`
    insert into ref_communes
      (code_insee, nom, code_departement, code_region, population, rarete, score_base)
    values
      (${communeLegendaire}, ${`Commune ${communeLegendaire}`}, ${departementCode}, ${regionCode}, 150000, 'LEGENDAIRE', 2900),
      (${communeRare}, ${`Commune ${communeRare}`}, ${departementCode}, ${regionCode}, 8000, 'RARE', 1000),
      (${communeBasePerimee}, ${`Commune ${communeBasePerimee}`}, ${departementCode}, ${regionCode}, 8000, 'RARE', ${SCORE_BASE_REFERENTIEL})
  `.execute(db);

  // La carte corrigeable : base 2 900, élevée en Mythique, score encore au base.
  legendaireCardId = await insertCard('COMMUNE', communeLegendaire, 'MYTHIQUE', 2900, 'TICKET');
  // Une carte à jour : rareté intrinsèque = rareté de la carte.
  rareCardId = await insertCard('COMMUNE', communeRare, 'RARE', 1000, 'TICKET');
  // Une carte de L'Atelier : jamais corrigée, même à +1 palier.
  craftCardId = await insertCard('COMMUNE', communeLegendaire, 'MYTHIQUE', 2900, 'CRAFT');

  // Voie du barème inversé : la base du référentiel (1 783) a bougé, le score
  // porte encore la vraie base RARE (≈ 1 500), rareté ÉPIQUE ⇒ correction +500.
  inversionCardId = await insertCard(
    'COMMUNE',
    communeBasePerimee,
    'EPIQUE',
    BASE_PERIMEE_SCORE,
    'TICKET',
  );
  // Borne de palier : 1 368 est à la fois base INHABITUELLE et RARE ⇒ ambiguë.
  boundaryCardId = await insertCard('COMMUNE', communeBasePerimee, 'EPIQUE', 1368, 'TICKET');

  // Branche RUE : un odonyme réel, joint par son `id` sérialisé en texte. Base
  // 1 500 (présent dans 10 communes), rénové en Épique ⇒ +500 de différentiel.
  const odonyme = await sql<{ id: string }>`
    insert into ref_odonymes (nom_normalise, nom_affichage, nb_communes, rarete, score_base)
    values (${odonymeRenove}, ${`Rue ${odonymeRenove}`}, 10, 'RARE', 1500)
    returning id
  `.execute(db);
  const odonymeId = odonyme.rows[0]?.id;
  if (odonymeId === undefined) {
    throw new Error('odonyme de test non inséré');
  }
  rueRenoveeCardId = await insertCard('RUE', odonymeId, 'EPIQUE', 1500, 'TICKET');
  // Une rue au `ref_code` non numérique : la garde `case` empêche le cast `22P02`.
  rueInvalideCardId = await insertCard('RUE', rueRefInvalide, 'EPIQUE', 1500, 'TICKET');

  const current = await sql<{ id: string }>`
    insert into tableaux (user_id, commune_card_id, score, created_at)
    values (${userId}, ${legendaireCardId}, 2900, ${CURRENT_WEEK_CREATED_AT})
    returning id
  `.execute(db);
  const closed = await sql<{ id: string }>`
    insert into tableaux (user_id, commune_card_id, score, created_at)
    values (${userId}, ${legendaireCardId}, 5555, ${CLOSED_WEEK_CREATED_AT})
    returning id
  `.execute(db);
  currentTableauId = current.rows[0]?.id ?? '';
  closedTableauId = closed.rows[0]?.id ?? '';

  // Un ticket et une révélation du J−3 : la carte corrigée gagne ce jour-là au
  // score d'avant correction (2 900).
  const ticket = await sql<{ id: string }>`
    insert into tickets (user_id, grid, treasure_index, scrapes_remaining)
    values (${userId}, '[]'::jsonb, 0, 0)
    returning id
  `.execute(db);
  const ticketId = ticket.rows[0]?.id;
  if (ticketId === undefined) {
    throw new Error('ticket de test non inséré');
  }
  await sql`
    insert into ticket_reveals (
      ticket_id, cell_index, card_user_id, distance, revealed_at,
      card_category, card_ref_code, card_rarity, card_score
    )
    values (
      ${ticketId}, 0, ${legendaireCardId}, 0, ${REVEAL_AT},
      'COMMUNE', ${communeLegendaire}, 'MYTHIQUE', 2900
    )
  `.execute(db);
});

afterAll(async () => {
  await sql`
    delete from palmares_settlements
    where period_kind = 'DAY' and period_label = ${DAY_LABEL}
  `.execute(db);
  // La suppression du compte emporte cartes, tickets, tableaux et grand-livre (cascade).
  await db.deleteFrom('user').where('id', '=', userId).execute();
  await db.deleteFrom('ref_communes').where('code_insee', 'like', `${prefix}-%`).execute();
  await db.deleteFrom('ref_departements').where('code', 'like', `${prefix}-%`).execute();
  await db.deleteFrom('ref_regions').where('code', 'like', `${prefix}-%`).execute();
  // Après les cartes : `user_cards.ref_code` n'a aucune FK, mais aucune ligne semée
  // de `commune_odonymes` ne cite cet odonyme, donc rien d'autre à défaire.
  await db.deleteFrom('ref_odonymes').where('nom_normalise', 'like', `${prefix}-%`).execute();
  await db.destroy();
});

async function scoreOf(cardId: string): Promise<number> {
  const row = await db
    .selectFrom('user_cards')
    .select('score')
    .where('id', '=', cardId)
    .executeTakeFirst();
  return row?.score ?? -1;
}

async function tableauScore(id: string): Promise<number> {
  const row = await db
    .selectFrom('tableaux')
    .select('score')
    .where('id', '=', id)
    .executeTakeFirst();
  return row?.score ?? -1;
}

describe('Archi §2.4 — le rattrapage corrige sans payer rétroactivement', () => {
  it('dry-run : compte la correction sans écrire', async () => {
    const report = await runRenovationBackfill(db, {
      apply: false,
      cardIds: [legendaireCardId, rareCardId, craftCardId],
      now: NOW,
    });

    expect(report.correctable).toBe(1);
    expect(report.corrected).toBe(0);
    expect(report.daysFrozen).toHaveLength(0);
    // La carte n'a pas bougé tant qu'on n'applique pas.
    expect(await scoreOf(legendaireCardId)).toBe(2900);
  });

  it('apply : corrige une rue rénovée et ne caste jamais un ref_code non numérique', async () => {
    // Dry-run : la rue non numérique n'entre même pas dans le balayage (jointure
    // gardée par `case`), et sa présence ne fait pas lever le cast.
    const dry = await runRenovationBackfill(db, {
      apply: false,
      cardIds: [rueRenoveeCardId, rueInvalideCardId],
      now: NOW,
    });
    expect(dry.scanned).toBe(1);
    expect(dry.correctable).toBe(1);
    expect(dry.corrected).toBe(0);
    expect(await scoreOf(rueRenoveeCardId)).toBe(1500);
    expect(await scoreOf(rueInvalideCardId)).toBe(1500);

    const report = await runRenovationBackfill(db, {
      apply: true,
      cardIds: [rueRenoveeCardId, rueInvalideCardId],
      now: NOW,
    });

    // La rue RARE → ÉPIQUE gagne +500 (barème d'édition), la non numérique reste.
    expect(report.scanned).toBe(1);
    expect(report.correctable).toBe(1);
    expect(report.corrected).toBe(1);
    expect(report.ambiguous).toHaveLength(0);
    expect(await scoreOf(rueRenoveeCardId)).toBe(2000);
    expect(await scoreOf(rueInvalideCardId)).toBe(1500);
  });

  it('apply : corrige, recalcule la semaine courante, gèle le jour passé', async () => {
    const report = await runRenovationBackfill(db, {
      apply: true,
      cardIds: [legendaireCardId, rareCardId, craftCardId],
      now: NOW,
    });

    // Rapport : une correction, un tableau de la semaine courante, un jour gelé.
    expect(report.correctable).toBe(1);
    expect(report.corrected).toBe(1);
    expect(report.ambiguous).toHaveLength(0);
    expect(report.tableauxRecomputed).toBe(1);
    expect(report.daysFrozen).toEqual([DAY_LABEL]);

    // La carte légendaire passe de 2 900 à 4 400 (+1 500 de rénovation).
    expect(await scoreOf(legendaireCardId)).toBe(4400);
    // La commune Rare non rénovée ne bouge pas.
    expect(await scoreOf(rareCardId)).toBe(1000);
    // La carte de L'Atelier n'est jamais touchée.
    expect(await scoreOf(craftCardId)).toBe(2900);

    // Le tableau de la semaine courante est recalculé au nouveau score.
    const currentScore = await tableauScore(currentTableauId);
    expect(currentScore).toBe(4400);
    expect(currentScore).toBeGreaterThan(2900);

    // Le tableau d'une semaine close n'est jamais réécrit.
    expect(await tableauScore(closedTableauId)).toBe(5555);

    // Le jour passé a été figé AVANT la correction : le gagnant garde l'ancien score.
    const settled = await sql<{ winners: unknown }>`
      select winners from palmares_settlements
      where period_kind = 'DAY' and period_label = ${DAY_LABEL}
    `.execute(db);
    const winners = (settled.rows[0]?.winners ?? []) as Array<{
      rank: number;
      userId: string;
      cardId: string;
      score: number;
    }>;
    const ours = winners.find((winner) => winner.cardId === legendaireCardId);
    expect(ours).toBeDefined();
    expect(ours?.score).toBe(2900);
    expect(await scoreOf(legendaireCardId)).toBe(4400);
  });

  it('rejeu : ne corrige plus rien et n’écrit pas deux fois', async () => {
    const report = await runRenovationBackfill(db, {
      apply: true,
      cardIds: [legendaireCardId, rareCardId, craftCardId],
      now: NOW,
    });

    expect(report.corrected).toBe(0);
    expect(report.alreadyCorrected).toBeGreaterThanOrEqual(1);
    expect(report.daysFrozen).toHaveLength(0);
    expect(await scoreOf(legendaireCardId)).toBe(4400);
    expect(await tableauScore(closedTableauId)).toBe(5555);

    // Le règlement du jour n'a pas été rejoué : une seule ligne, l'ancien score.
    const countRows = await sql<{ count: number }>`
      select count(*)::int as count from palmares_settlements
      where period_kind = 'DAY' and period_label = ${DAY_LABEL}
    `.execute(db);
    expect(countRows.rows[0]?.count).toBe(1);

    const settledRows = await sql<{ winners: unknown }>`
      select winners from palmares_settlements
      where period_kind = 'DAY' and period_label = ${DAY_LABEL}
    `.execute(db);
    const winners = (settledRows.rows[0]?.winners ?? []) as Array<{
      cardId: string;
      score: number;
    }>;
    expect(winners.find((winner) => winner.cardId === legendaireCardId)?.score).toBe(2900);
  });
});

describe('Archi §2.4 — le barème rattrape une base de référentiel périmée', () => {
  it('dry-run : reconnaît la rénovation par le barème (INVERSION) sans écrire', async () => {
    const dry = await runRenovationBackfill(db, {
      apply: false,
      cardIds: [inversionCardId],
      now: NOW,
    });

    expect(dry.scanned).toBe(1);
    expect(dry.correctable).toBe(1);
    expect(dry.correctableByOrigin).toEqual({ reference: 0, inversion: 1 });
    expect(dry.corrected).toBe(0);
    expect(dry.correctedByOrigin).toEqual({ reference: 0, inversion: 0 });
    // La carte n'a pas bougé tant qu'on n'applique pas.
    expect(await scoreOf(inversionCardId)).toBe(BASE_PERIMEE_SCORE);
  });

  it('--no-infer : coupe la voie barème et n’écrit rien', async () => {
    const dry = await runRenovationBackfill(db, {
      apply: false,
      infer: false,
      cardIds: [inversionCardId],
      now: NOW,
    });

    expect(dry.correctable).toBe(0);
    expect(dry.correctableByOrigin).toEqual({ reference: 0, inversion: 0 });
    expect(await scoreOf(inversionCardId)).toBe(BASE_PERIMEE_SCORE);
  });

  it('apply : écrit le différentiel du barème (+500) et le compte par origine', async () => {
    const report = await runRenovationBackfill(db, {
      apply: true,
      cardIds: [inversionCardId],
      now: NOW,
    });

    expect(report.correctable).toBe(1);
    expect(report.corrected).toBe(1);
    expect(report.correctableByOrigin).toEqual({ reference: 0, inversion: 1 });
    expect(report.correctedByOrigin).toEqual({ reference: 0, inversion: 1 });
    // ÉPIQUE d'un palier RARE : +500 de barème, exactement.
    expect(await scoreOf(inversionCardId)).toBe(BASE_PERIMEE_SCORE + 500);
  });

  it('une borne de palier est ambiguë (BOUNDARY) et jamais touchée', async () => {
    const dry = await runRenovationBackfill(db, {
      apply: false,
      cardIds: [boundaryCardId],
      now: NOW,
    });

    expect(dry.correctable).toBe(0);
    expect(dry.ambiguous).toHaveLength(1);
    expect(dry.ambiguous[0]?.reason).toBe('BOUNDARY');

    const applied = await runRenovationBackfill(db, {
      apply: true,
      cardIds: [boundaryCardId],
      now: NOW,
    });
    expect(applied.corrected).toBe(0);
    expect(await scoreOf(boundaryCardId)).toBe(1368);
  });
});
