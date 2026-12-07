/**
 * Cartes dédiées au troc E2E.
 *
 * Le banc partage ses comptes : le premier joueur porte le combo de La Planche
 * et le meilleur tableau de la Vitrine, le second compte du banc porte la commune
 * que la Vitrine exige. Un troc consomme une carte, donc il ne peut pas toucher
 * ces fixtures : chaque test reçoit ici ses cartes, sur des références que
 * personne d'autre n'utilise.
 *
 * Le module tourne dans le conteneur Playwright (Node), qui résout `packages/db`
 * par chemin relatif — `packages/e2e` ne déclare aucune dépendance vers la base.
 */

import { type CardCategory, createDb, type Rarity } from '../../db/src/index';

interface FixtureCard {
  category: CardCategory;
  refCode: string;
  rarity: Rarity;
  score: number;
  /** Nom rendu par le référentiel (`ref_communes.nom`), repris par les cas E2E. */
  nom: string;
}

/** Deux communes que ni le combo, ni la Vitrine, ni le marché du banc n'emploient. */
const PROPOSER_CARD: FixtureCard = {
  category: 'COMMUNE',
  refCode: 'E2E-C-LEGENDAIRE-1',
  rarity: 'LEGENDAIRE',
  score: 2000,
  nom: 'Commune E2E LEGENDAIRE 1',
};

const RECEIVER_CARD: FixtureCard = {
  category: 'COMMUNE',
  refCode: 'E2E-C-MYTHIQUE-1',
  rarity: 'MYTHIQUE',
  score: 3500,
  nom: 'Commune E2E MYTHIQUE 1',
};

/**
 * La collection troquable du receveur, au-delà de la carte déjà semée : cinq
 * cartes de plus, six raretés et six scores distincts, sur des références que
 * personne d'autre n'emploie — `E2E-C-RARE-*`, `E2E-C-LEGENDAIRE-0`,
 * `E2E-C-MYTHIQUE-0` et `E2E-C-EPIQUE-0` appartiennent aux autres fixtures.
 *
 * La rareté est celle de la **carte** (`user_cards.rarity`), pas celle du
 * référentiel : la rénovation et L'Atelier produisent déjà des cartes dont
 * l'édition diffère du lieu, et c'est la rareté de la carte que le sélecteur
 * filtre. Six noms et six scores distincts rendent la recherche, les puces de
 * rareté et le tri mesurables sans deviner.
 */
const RECEIVER_EXTRA_CARDS: FixtureCard[] = [
  {
    category: 'COMMUNE',
    refCode: 'E2E-C-COMMUNE-0',
    rarity: 'COMMUNE',
    score: 300,
    nom: 'Commune E2E COMMUNE 0',
  },
  {
    category: 'COMMUNE',
    refCode: 'E2E-C-COMMUNE-1',
    rarity: 'INHABITUELLE',
    score: 800,
    nom: 'Commune E2E COMMUNE 1',
  },
  {
    category: 'COMMUNE',
    refCode: 'E2E-C-INHABITUELLE-0',
    rarity: 'RARE',
    score: 1100,
    nom: 'Commune E2E INHABITUELLE 0',
  },
  {
    category: 'COMMUNE',
    refCode: 'E2E-C-INHABITUELLE-1',
    rarity: 'EPIQUE',
    score: 1600,
    nom: 'Commune E2E INHABITUELLE 1',
  },
  {
    category: 'COMMUNE',
    refCode: 'E2E-C-EPIQUE-1',
    rarity: 'LEGENDAIRE',
    score: 2100,
    nom: 'Commune E2E EPIQUE 1',
  },
];

export interface FriendTradeCard {
  nom: string;
  rarity: Rarity;
  score: number;
}

/** La collection de l'ami telle que l'E2E la voit : la carte du receveur et les cinq autres. */
export const FRIEND_TRADE_CARDS: readonly FriendTradeCard[] = [
  RECEIVER_CARD,
  ...RECEIVER_EXTRA_CARDS,
].map(({ nom, rarity, score }) => ({ nom, rarity, score }));

export interface TradeCards {
  proposerCardId: string;
  receiverCardId: string;
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('[e2e] DATABASE_URL est absente : la fixture du troc ne peut pas semer.');
  }
  return url;
}

/**
 * Sème la carte du proposant et les six cartes du receveur, de façon
 * **idempotente** : chaque référence est propre à la fixture, donc toute carte
 * qui la porte est supprimée avant l'insertion, quel que soit son propriétaire —
 * un troc précédent a pu la déplacer. La liste de suppression couvre les sept
 * références, sinon un second passage dupliquerait. `trade_offers` tombe par
 * cascade avec la carte.
 */
export async function ensureTradeCards(
  proposerId: string,
  receiverId: string,
): Promise<TradeCards> {
  const db = createDb(databaseUrl());

  try {
    const assignments: Array<[string, FixtureCard]> = [
      [proposerId, PROPOSER_CARD],
      [receiverId, RECEIVER_CARD],
      ...RECEIVER_EXTRA_CARDS.map((card): [string, FixtureCard] => [receiverId, card]),
    ];

    let proposerCardId: string | undefined;
    let receiverCardId: string | undefined;

    for (const [index, [userId, card]] of assignments.entries()) {
      await db
        .deleteFrom('user_cards')
        .where('category', '=', card.category)
        .where('ref_code', '=', card.refCode)
        .execute();

      const inserted = await db
        .insertInto('user_cards')
        .values({
          user_id: userId,
          category: card.category,
          ref_code: card.refCode,
          rarity: card.rarity,
          score: card.score,
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      if (index === 0) proposerCardId = inserted.id;
      if (index === 1) receiverCardId = inserted.id;
    }

    if (!proposerCardId || !receiverCardId) {
      throw new Error('[e2e] la fixture du troc n’a pas rendu ses deux cartes.');
    }
    return { proposerCardId, receiverCardId };
  } finally {
    await db.destroy();
  }
}
