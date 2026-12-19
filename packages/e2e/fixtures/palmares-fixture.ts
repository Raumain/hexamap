/**
 * Fixture de concours du banc E2E : un podium de semaine **déjà réglé** et une
 * égalité au sommet du jour.
 *
 * Le Palmarès compétitif ne se prouve pas sur des lignes vides : il faut trois
 * joueurs distincts (le seuil `PALMARES_MIN_ENTRIES`), une semaine close qui a
 * payé, des badges posés sur les tableaux gagnants, et deux cartes au **même**
 * score révélées le jour même. Aucune de ces lignes ne peut être créée par
 * l'inscription du `global-setup` : elle n'existe qu'ici, en SQL, après le seed
 * du référentiel et avant le démarrage de Playwright (service `seed` de
 * `docker-compose.e2e.yml`).
 *
 * Les scores de semaine dépassent volontairement le plafond théorique d'un
 * tableau réel (quatre cartes au barème maximal, multiplicateur ×5, soit
 * 68 600 points) : les cas du banc soumettent leurs propres tableaux avec le
 * compte inscrit, et un podium qui dépendrait de leur total changerait d'un
 * passage à l'autre. Un rang 1 à 3 fixe rend l'assertion honnête — c'est le
 * serveur qui classe, pas la fixture.
 *
 * Le fichier vit hors de `scripts/import`, dont la règle locale interdit
 * d'écrire des données de jeu. Il est exécuté par Bun (image `dev`), qui résout
 * `@hexamap/db` et `@hexamap/shared` par chemin relatif — `packages/e2e` ne
 * déclare aucune dépendance vers ces paquets.
 */

import { createDb } from '../../db/src/index';
import { currentWeekLabel } from '../../shared/src/palmares';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('[e2e] DATABASE_URL manquant pour la fixture du Palmarès');
  process.exit(1);
}

/** Référentiel semé par `scripts/import/src/e2e-seed.ts`. */
const REGION_CODE = 'E2E-R1';
const DEPARTEMENT_CODE = 'E2E-D1';
const COMMUNE_CODE = 'E2E-C-RARE-0';
const RUE_NORMALISEE = 'e2e-rue-inhabituelle-0';
/** Commune de l'ex æquo quotidien : rareté et score de barème, jamais recalculés. */
const DAY_COMMUNE_CODE = 'E2E-C-MYTHIQUE-0';
// Au-dessus du plafond réel d'une carte (≈ 4 414) : un tirage concurrent — un
// département mythique à 3 620, observé — ne peut plus détrôner l'ex æquo semé.
const DAY_SCORE = 5_000;
/** Le joueur du jour moins bien classé : rendu au classement, jamais récompensé. */
const DAY_FOLLOWER = {
  id: 'e2e-jour-suiveur',
  pseudo: 'e2e-jour-suiveur',
  score: 1_600,
} as const;

interface PodiumSeed {
  id: string;
  pseudo: string;
  tableauName: string;
  metal: 'OR' | 'ARGENT' | 'BRONZE';
  score: number;
  ecus: number;
  charges: number;
}

/**
 * Les trois identifiants et pseudos sont **stables** : la suppression en
 * cascade remet le banc dans son état, et les cas du banc les nomment.
 * `e2e-podium-or` et `e2e-podium-argent` portent aussi la carte du jour.
 */
const PODIUM: readonly PodiumSeed[] = [
  {
    id: 'e2e-podium-or',
    pseudo: 'e2e-podium-or',
    tableauName: 'Combo du jury — Or',
    metal: 'OR',
    score: 72_000,
    ecus: 60,
    charges: 3,
  },
  {
    id: 'e2e-podium-argent',
    pseudo: 'e2e-podium-argent',
    tableauName: 'Combo du jury — Argent',
    metal: 'ARGENT',
    score: 71_000,
    ecus: 30,
    charges: 1,
  },
  {
    id: 'e2e-podium-bronze',
    pseudo: 'e2e-podium-bronze',
    tableauName: 'Combo du jury — Bronze',
    metal: 'BRONZE',
    score: 70_000,
    ecus: 10,
    charges: 0,
  },
];

/** `YYYY-MM-DD` du jour UTC, la forme que lit le classement quotidien. */
function utcDayLabel(now: Date): string {
  return now.toISOString().slice(0, 10);
}

const db = createDb(databaseUrl);

try {
  const now = new Date();
  const weekLabel = currentWeekLabel(now);
  const dayLabel = utcDayLabel(now);

  // Idempotent : les trois joueurs disparaissent en cascade avec leurs cartes,
  // tableaux, révélations, badges, compositions et lignes de grand-livre. Les
  // règlements ne cascadent pas : ils sont retirés par leur clé.
  for (const player of PODIUM) {
    await db.deleteFrom('user').where('id', '=', player.id).execute();
  }
  await db.deleteFrom('user').where('id', '=', DAY_FOLLOWER.id).execute();
  await db
    .deleteFrom('palmares_settlements')
    .where('period_kind', '=', 'WEEK')
    .where('period_label', '=', weekLabel)
    .execute();
  await db
    .deleteFrom('palmares_settlements')
    .where('period_kind', '=', 'DAY')
    .where('period_label', '=', dayLabel)
    .execute();

  const odonyme = await db
    .selectFrom('ref_odonymes')
    .select('id')
    .where('nom_normalise', '=', RUE_NORMALISEE)
    .executeTakeFirst();

  if (odonyme === undefined) {
    throw new Error(
      `[e2e] odonyme « ${RUE_NORMALISEE} » introuvable : le référentiel E2E n'a pas été semé.`,
    );
  }

  const dailyCard = await db
    .selectFrom('ref_communes')
    .select(['population'])
    .where('code_insee', '=', DAY_COMMUNE_CODE)
    .executeTakeFirst();

  if (dailyCard === undefined) {
    throw new Error(
      `[e2e] commune « ${DAY_COMMUNE_CODE} » introuvable : le référentiel E2E n'a pas été semé.`,
    );
  }

  const winners: {
    rank: number;
    userId: string;
    tableauId: string;
    score: number;
    ecus: number;
    charges: number;
  }[] = [];

  for (const [index, player] of PODIUM.entries()) {
    await db
      .insertInto('user')
      .values({
        id: player.id,
        name: player.pseudo,
        email: `${player.id}@hexamap.test`,
        emailVerified: true,
        pseudo: player.pseudo,
        currency: 0,
        createdAt: now,
        updatedAt: now,
      })
      .execute();

    const cards = await db
      .insertInto('user_cards')
      .values([
        {
          user_id: player.id,
          category: 'REGION',
          ref_code: REGION_CODE,
          rarity: 'RARE',
          score: 750,
        },
        {
          user_id: player.id,
          category: 'DEPARTEMENT',
          ref_code: DEPARTEMENT_CODE,
          rarity: 'RARE',
          score: 750,
        },
        {
          user_id: player.id,
          category: 'COMMUNE',
          ref_code: COMMUNE_CODE,
          rarity: 'RARE',
          score: 750,
        },
        {
          user_id: player.id,
          category: 'RUE',
          ref_code: odonyme.id,
          rarity: 'INHABITUELLE',
          score: 400,
        },
      ])
      .returning(['id', 'category'])
      .execute();

    const byCategory = new Map(cards.map((card) => [card.category, card.id]));

    const tableau = await db
      .insertInto('tableaux')
      .values({
        user_id: player.id,
        name: player.tableauName,
        region_card_id: byCategory.get('REGION') ?? null,
        departement_card_id: byCategory.get('DEPARTEMENT') ?? null,
        commune_card_id: byCategory.get('COMMUNE') ?? null,
        rue_card_id: byCategory.get('RUE') ?? null,
        score: player.score,
        created_at: now,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // La couronne n'est **pas** posée : une composition couronnée en semaine S
    // est inéligible en S et S+1. Ces tableaux doivent rester classés.
    await db
      .insertInto('user_badges')
      .values({
        user_id: player.id,
        period_kind: 'WEEK',
        period_label: weekLabel,
        badge_key: player.metal,
        source_tableau_id: tableau.id,
        source_card_id: null,
        earned_at: now,
      })
      .execute();

    await db
      .insertInto('currency_ledger')
      .values({
        user_id: player.id,
        delta: player.ecus,
        reason: `PALMARES_WEEK:${weekLabel}`,
      })
      .execute();

    winners.push({
      rank: index + 1,
      userId: player.id,
      tableauId: tableau.id,
      score: player.score,
      ecus: player.ecus,
      charges: player.charges,
    });
  }

  await db
    .insertInto('palmares_settlements')
    .values({
      period_kind: 'WEEK',
      period_label: weekLabel,
      winners,
    })
    .execute();

  // L'ex æquo du jour : deux cartes **au même score**, révélées aujourd'hui par
  // deux comptes différents. Le classement lit `ticket_reveals`, jamais
  // `user_cards.acquired_at` : la révélation nomme l'auteur vrai du grattage.
  const dailyPlayers = PODIUM.slice(0, 2);

  for (const player of dailyPlayers) {
    const card = await db
      .insertInto('user_cards')
      .values({
        user_id: player.id,
        category: 'COMMUNE',
        ref_code: DAY_COMMUNE_CODE,
        rarity: 'MYTHIQUE',
        score: DAY_SCORE,
        // Fusion + badge : la carte gagnante porte déjà son sceau de concours,
        // elle porte aussi la marque de fusion (deux sceaux dans le même pied).
        source: 'CRAFT',
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // Le badge du jour est posé sur la carte elle-même (`source_card_id`) : c'est
    // lui qui descend sur la planche du gagnant, pas seulement dans la feuille.
    await db
      .insertInto('user_badges')
      .values({
        user_id: player.id,
        period_kind: 'DAY',
        period_label: dayLabel,
        badge_key: 'OR',
        source_tableau_id: null,
        source_card_id: card.id,
        earned_at: now,
      })
      .execute();

    const ticket = await db
      .insertInto('tickets')
      .values({
        user_id: player.id,
        status: 'EXHAUSTED',
        grid: [],
        treasure_index: 0,
        scrapes_remaining: 0,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    await db
      .insertInto('ticket_reveals')
      .values({
        ticket_id: ticket.id,
        cell_index: 0,
        card_user_id: card.id,
        card_score: DAY_SCORE,
        card_ref_code: DAY_COMMUNE_CODE,
        card_rarity: 'MYTHIQUE',
        card_category: 'COMMUNE',
        distance: 0,
        revealed_at: now,
      })
      .execute();
  }

  // Le joueur du jour moins bien classé : il prouve que le classement rend tous
  // les joueurs, et que le règlement ne paie que le sommet.
  await db
    .insertInto('user')
    .values({
      id: DAY_FOLLOWER.id,
      name: DAY_FOLLOWER.pseudo,
      email: `${DAY_FOLLOWER.id}@hexamap.test`,
      emailVerified: true,
      pseudo: DAY_FOLLOWER.pseudo,
      currency: 0,
      createdAt: now,
      updatedAt: now,
    })
    .execute();

  const followerCard = await db
    .insertInto('user_cards')
    .values({
      user_id: DAY_FOLLOWER.id,
      category: 'COMMUNE',
      ref_code: DAY_COMMUNE_CODE,
      rarity: 'EPIQUE',
      score: DAY_FOLLOWER.score,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  const followerTicket = await db
    .insertInto('tickets')
    .values({
      user_id: DAY_FOLLOWER.id,
      status: 'EXHAUSTED',
      grid: [],
      treasure_index: 0,
      scrapes_remaining: 0,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  await db
    .insertInto('ticket_reveals')
    .values({
      ticket_id: followerTicket.id,
      cell_index: 0,
      card_user_id: followerCard.id,
      card_score: DAY_FOLLOWER.score,
      card_ref_code: DAY_COMMUNE_CODE,
      card_rarity: 'EPIQUE',
      card_category: 'COMMUNE',
      distance: 0,
      revealed_at: now,
    })
    .execute();

  await db
    .insertInto('palmares_settlements')
    .values({
      period_kind: 'DAY',
      period_label: dayLabel,
      winners: dailyPlayers.map((player) => ({
        userId: player.id,
        score: DAY_SCORE,
        ecus: 10,
      })),
    })
    .execute();

  console.log(
    `[e2e] Palmarès prêt : podium ${weekLabel} (${PODIUM.map((p) => p.pseudo).join(', ')}), ` +
      `ex æquo du ${dayLabel} à ${DAY_SCORE} points, suiveur à ${DAY_FOLLOWER.score}.`,
  );
} finally {
  await db.destroy();
}
