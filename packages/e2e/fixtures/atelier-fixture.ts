/**
 * Cartes dédiées à L'Atelier E2E.
 *
 * Le banc partage son compte principal : il porte le combo de La Planche, les
 * cartes du marché et du troc. Une fusion **consomme** des cartes, donc elle ne
 * peut pas toucher ces fixtures — chaque cas reçoit sa propre référence, et
 * aucune d'elles n'est utilisée ailleurs dans le banc.
 *
 * Cinq références, une par sujet :
 *
 * - `E2E-C-RARE-1` : trois copies identiques, la grappe qui fusionne.
 * - `E2E-C-RARE-2` : deux copies, l'état `NEAR` (« il manque 1 exemplaire »).
 * - `E2E-C-RARE-3` : quatre copies, dont deux seront mises en vente par la vraie
 *   route du marché — la grappe reste listée, bloquée.
 * - `E2E-C-RARE-4` : trois copies laissées **intactes**, le contrôle négatif de
 *   la marque de fusion.
 * - `E2E-C-RARE-5` : trois copies consommées par le banc de design system, qui
 *   est ainsi jouable seul, sans dépendre de l'ordre des fichiers.
 *
 * Le semis est idempotent — suppression ciblée puis insertion —, et la
 * connexion est détruite à chaque appel. Le module tourne dans le conteneur
 * Playwright (Node), qui résout `packages/db` par chemin relatif :
 * `packages/e2e` ne déclare aucune dépendance vers la base.
 */

import { createDb } from '../../db/src/index';

export const ATELIER_CATEGORY = 'COMMUNE' as const;
export const ATELIER_RARITY = 'RARE' as const;

/** Score d'une commune RARE au barème : la base de la moyenne consommée. */
export const ATELIER_SCORE = 750;

export const ATELIER_REFS = {
  /** La grappe qui fond. */
  craft: 'E2E-C-RARE-1',
  /** L'état proche : deux copies. */
  near: 'E2E-C-RARE-2',
  /** La grappe bloquée : quatre copies, deux mises en vente. */
  blocked: 'E2E-C-RARE-3',
  /** Le contrôle négatif : trois copies jamais touchées. */
  intact: 'E2E-C-RARE-4',
  /** Le sujet du banc de design system, forgié par la vraie route. */
  mark: 'E2E-C-RARE-5',
} as const;

export type AtelierRef = (typeof ATELIER_REFS)[keyof typeof ATELIER_REFS];

/**
 * Le nom du tableau que le banc pose sous une grappe. Il est **propre à la
 * fixture** : le nettoyage le retrouve par son nom, et un tableau validé par un
 * cas précédent ne reste jamais en base.
 */
export const ATELIER_TABLEAU_NAME = 'E2E — fusion élève';

export const ATELIER_TABLEAU_NAMES = [ATELIER_TABLEAU_NAME] as const;

export interface AtelierGroup {
  refCode: AtelierRef;
  ids: string[];
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('[e2e] DATABASE_URL est absente : la fixture de L’Atelier ne peut pas semer.');
  }
  return url;
}

/**
 * Sème `count` copies strictement identiques sur `refCode`, de façon
 * **idempotente** : toute carte portant cette référence est supprimée avant
 * l'insertion, y compris une carte `CRAFT` laissée par une fusion précédente.
 *
 * Les `acquired_at` sont échelonnés pour que la fusion consomme toujours les
 * mêmes copies — celles dont la salle annonce le score.
 */
export async function seedAtelierGroup(
  userId: string,
  refCode: AtelierRef,
  count: number,
): Promise<AtelierGroup> {
  const db = createDb(databaseUrl());

  try {
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('category', '=', ATELIER_CATEGORY)
      .where('ref_code', '=', refCode)
      .execute();

    const ids: string[] = [];
    const now = Date.now();
    for (let index = 0; index < count; index += 1) {
      const inserted = await db
        .insertInto('user_cards')
        .values({
          user_id: userId,
          category: ATELIER_CATEGORY,
          ref_code: refCode,
          rarity: ATELIER_RARITY,
          score: ATELIER_SCORE,
          acquired_at: new Date(now - index * 1_000),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      ids.push(inserted.id);
    }

    return { refCode, ids };
  } finally {
    await db.destroy();
  }
}

/**
 * Pose un tableau **partiel** qui cite `cardId` à l'emplacement `commune` :
 * aucun lien territorial (les trois autres slots sont vides), donc un score de
 * tableau égal au score de cette seule carte.
 *
 * Idempotent : le tableau du même nom est supprimé avant l'insertion. Le score
 * est lu sur la carte, jamais recopié — la fusion doit pouvoir prouver qu'elle
 * l'a fait monter, pas qu'il valait déjà ce qu'elle écrit.
 */
export async function seedAtelierTableau(
  userId: string,
  cardId: string,
  name: string,
): Promise<string> {
  const db = createDb(databaseUrl());

  try {
    await db
      .deleteFrom('tableaux')
      .where('user_id', '=', userId)
      .where('name', '=', name)
      .execute();

    const card = await db
      .selectFrom('user_cards')
      .select('score')
      .where('id', '=', cardId)
      .executeTakeFirstOrThrow();
    if (card.score === null) throw new Error('[e2e] Carte de jeu sans score pour le tableau.');

    const inserted = await db
      .insertInto('tableaux')
      .values({
        user_id: userId,
        name,
        region_card_id: null,
        departement_card_id: null,
        commune_card_id: cardId,
        rue_card_id: null,
        score: card.score,
        created_at: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return inserted.id;
  } finally {
    await db.destroy();
  }
}

/**
 * Retire les tableaux du banc du joueur donné, par leur nom. À appeler
 * **avant** de supprimer les cartes : `commune_card_id` est en
 * `on delete set null`, donc un tableau vidé de sa carte survivrait au
 * nettoyage au lieu d'être supprimé.
 */
export async function clearAtelierTableaux(userId: string): Promise<void> {
  const db = createDb(databaseUrl());

  try {
    await db
      .deleteFrom('tableaux')
      .where('user_id', '=', userId)
      .where('name', 'in', ATELIER_TABLEAU_NAMES)
      .execute();
  } finally {
    await db.destroy();
  }
}

/**
 * Retire les cartes du banc pour le joueur donné, sans toucher aux copies des
 * autres workers. Les tableaux passent d'abord, sinon la carte citée
 * disparaîtrait en laissant la ligne derrière elle.
 */
export async function clearAtelierCards(userId: string): Promise<void> {
  await clearAtelierTableaux(userId);

  const db = createDb(databaseUrl());

  try {
    await db
      .deleteFrom('user_cards')
      .where('user_id', '=', userId)
      .where('category', '=', ATELIER_CATEGORY)
      .where('ref_code', 'in', Object.values(ATELIER_REFS))
      .execute();
  } finally {
    await db.destroy();
  }
}

export default {
  seedAtelierGroup,
  seedAtelierTableau,
  clearAtelierCards,
  clearAtelierTableaux,
  ATELIER_REFS,
  ATELIER_TABLEAU_NAME,
};
