import { currentWeekLabel, evaluateTableau } from '@hexamap/shared';
import { db } from '../db';
import {
  badgesByTableau,
  type CardReferences,
  geographyOf,
  listedCards,
} from '../lib/tableau-projection';
import {
  type CardRow,
  indexCards,
  isComplete,
  scoresOf,
  selectionOf,
} from '../lib/tableau-validation';
import { loadCardBadges } from './card-detail';
import { type PalmaresConfig, readPalmaresConfig } from './config';
import { resolveCardNoms } from './draw';
import { loadOwnedCardRowsFrom } from './tableau-cards';
import { eligibilityOf, loadCompositionCrowns, signatureOfSelected } from './tableau-composition';
import { loadGeographyReferences } from './tableau-geography';

/** Les 200 dernières écritures du joueur, score figé inclus. */
function listUserTableaux(userId: string) {
  return db
    .selectFrom('tableaux')
    .select([
      'id',
      'name',
      'created_at',
      'score',
      'region_card_id',
      'departement_card_id',
      'commune_card_id',
      'rue_card_id',
    ])
    .where('user_id', '=', userId)
    .orderBy('created_at', 'desc')
    .limit(200)
    .execute();
}

type ListedTableau = Awaited<ReturnType<typeof listUserTableaux>>[number];

/** Badges de semaine des tableaux listés, du plus récent au plus ancien. */
function loadWeekBadges(userId: string, tableauIds: string[]) {
  return db
    .selectFrom('user_badges')
    .select(['source_tableau_id', 'badge_key', 'period_kind', 'period_label'])
    .where('user_id', '=', userId)
    .where('period_kind', '=', 'WEEK')
    .where('source_tableau_id', 'in', tableauIds)
    .orderBy('earned_at', 'desc')
    .execute();
}

/** Contexte de liste d'un joueur : toutes les lectures faites avant l'enrichissement. */
async function loadTableauListBase(userId: string) {
  const tableaux = await listUserTableaux(userId);

  if (tableaux.length === 0) {
    return { empty: true as const };
  }

  const weekBadges = await loadWeekBadges(
    userId,
    tableaux.map((tableau) => tableau.id),
  );

  // Une seule requête `user_cards` pour toutes les cartes référencées
  // (revérifie la possession : une FK ne garantit pas l'appartenance).
  const cardIds = tableaux
    .flatMap((tableau) => [
      tableau.region_card_id,
      tableau.departement_card_id,
      tableau.commune_card_id,
      tableau.rue_card_id,
    ])
    .filter((id): id is string => id !== null);
  const cardRows = await loadOwnedCardRowsFrom(db, userId, cardIds);
  const noms = await resolveCardNoms(db, cardRows);
  // Les badges des cartes de toute la liste se lisent en un appel, comme les noms.
  const cardBadges = await loadCardBadges(
    db,
    cardRows.map((row) => row.id),
  );
  // Résolution des référentiels en 4 requêtes max, puis index en Map O(1).
  const references = await loadGeographyReferences(db, cardRows);

  return {
    empty: false as const,
    tableaux,
    weekBadges,
    cardRows,
    noms,
    cardBadges,
    references,
  };
}

/** Contexte partagé par toutes les écritures d'une liste : une seule lecture. */
interface EnrichContext {
  cardsById: Map<string, CardRow>;
  refs: CardReferences;
  crowns: Map<string, string>;
  palmaresConfig: PalmaresConfig;
  targetWeek: string;
}

/** Écriture listée enrichie : sélection, géographie, évaluation, éligibilité. */
function enrichTableau(tableau: ListedTableau, context: EnrichContext) {
  const { cardsById, refs, crowns, palmaresConfig, targetWeek } = context;
  const cards = selectionOf(cardsById, {
    REGION: tableau.region_card_id ?? undefined,
    DEPARTEMENT: tableau.departement_card_id ?? undefined,
    COMMUNE: tableau.commune_card_id ?? undefined,
    RUE: tableau.rue_card_id ?? undefined,
  });
  const geography = geographyOf(cards, refs);
  const evaluation = evaluateTableau(scoresOf(cards), geography);
  const complete = isComplete(cards);
  const eligibility = eligibilityOf(
    crowns.get(signatureOfSelected(cards)) ?? null,
    targetWeek,
    palmaresConfig,
  );
  return { tableau, cards, evaluation, complete, eligibility };
}

/** Cas d'usage `GET /tableaux` : liste enrichie des écritures du joueur. */
export async function listTableauxForUser(userId: string) {
  const base = await loadTableauListBase(userId);

  if (base.empty) {
    return { items: [] };
  }

  // Une seule lecture des badges de semaine pour toute la liste : la carte
  // `(user_id, period_kind)` borne le parcours, la Map évite un N+1.
  const badgesByTableauId = badgesByTableau(base.weekBadges);
  const cardsById = indexCards(base.cardRows);
  const palmaresConfig = await readPalmaresConfig(db);
  const crowns = await loadCompositionCrowns(db, userId);
  const targetWeek = currentWeekLabel();

  const enrichContext: EnrichContext = {
    cardsById,
    refs: base.references,
    crowns,
    palmaresConfig,
    targetWeek,
  };
  const enriched = base.tableaux.map((tableau) => enrichTableau(tableau, enrichContext));

  // Le total vient de la colonne **figée** à l'écriture : aucune lecture ne recalcule.
  enriched.sort(
    (a, b) =>
      b.tableau.score - a.tableau.score ||
      b.tableau.created_at.getTime() - a.tableau.created_at.getTime(),
  );

  const items = enriched.map(({ tableau, cards, evaluation, complete, eligibility }) => ({
    id: tableau.id,
    name: tableau.name,
    createdAt: tableau.created_at.toISOString(),
    complete,
    total: tableau.score,
    alignment: evaluation.alignment,
    eligibility,
    badge: badgesByTableauId.get(tableau.id) ?? null,
    cards: listedCards(cards, base.noms, base.cardBadges),
  }));

  return { items };
}
