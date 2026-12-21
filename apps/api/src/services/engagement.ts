import type { Executor } from './draw';

/**
 * Identifiants, parmi `cardIds`, engagés dans une annonce ouverte, un troc en
 * attente ou une enchère ouverte du propriétaire. Pendant de `isCardEngaged`
 * (services/auctions.ts) pour exposer l'éligibilité aux enchères côté client ;
 * les tableaux restent exposés séparément par `usedInTableaux`.
 */
export async function loadEngagedCardIds(
  exec: Executor,
  ownerId: string,
  cardIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(cardIds)];
  if (ids.length === 0) return new Set();
  const wanted = new Set(ids);
  const [listed, traded, auctioned] = await Promise.all([
    exec
      .selectFrom('market_listings')
      .select('user_card_id')
      .where('status', '=', 'OPEN')
      .where('user_card_id', 'in', ids)
      .execute(),
    exec
      .selectFrom('trade_offers')
      .select(['offered_card_id', 'requested_card_id'])
      .where('status', '=', 'PENDING')
      .where((eb) => eb.or([eb('offered_card_id', 'in', ids), eb('requested_card_id', 'in', ids)]))
      .execute(),
    exec
      .selectFrom('market_auctions')
      .select('user_card_id')
      .where('status', '=', 'OPEN')
      .where('seller_id', '=', ownerId)
      .where('user_card_id', 'in', ids)
      .execute(),
  ]);
  const engaged = new Set<string>();
  for (const row of listed) {
    if (wanted.has(row.user_card_id)) engaged.add(row.user_card_id);
  }
  for (const row of traded) {
    if (wanted.has(row.offered_card_id)) engaged.add(row.offered_card_id);
    if (wanted.has(row.requested_card_id)) engaged.add(row.requested_card_id);
  }
  for (const row of auctioned) {
    if (wanted.has(row.user_card_id)) engaged.add(row.user_card_id);
  }
  return engaged;
}
