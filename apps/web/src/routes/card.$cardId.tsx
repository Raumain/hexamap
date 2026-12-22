import {
  badgePeriodLabel,
  PALMARES_BADGE_LABELS,
  RARITY_LABELS,
  requiresTableauWarning,
} from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useRouter } from '@tanstack/react-router';
import { type ReactNode, useMemo, useState } from 'react';
import { CardShareButton } from '../components/card-share-button';
import { FormError } from '../components/form-error';
import { AuctionCreationForm } from '../components/market/auction-form';
import { sellWarningDialogProps, useSellListingForm } from '../components/market/sell-listing-form';
import { TextField } from '../components/text-field';
import { ProposeTrade } from '../components/trade/propose-trade';
import { outlineButtonClass, primaryButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { MonumentModeToggle } from '../components/ui/monument-mode-toggle';
import { MonumentSeal } from '../components/ui/monument-seal';
import { PalmaresBadge } from '../components/ui/palmares-badge';
import { PlayerName } from '../components/ui/player-name';
import { RaritySeal } from '../components/ui/rarity-seal';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { TableauWarningDialog, TableauWarningNote } from '../components/ui/tableau-warning-dialog';
import {
  CARD_DETAIL,
  CARD_KIND_LABELS,
  CARD_SOURCE_LABELS,
  CARD_SOURCE_SHORT,
  editionNote,
  rueCommunesSample,
  stateLabel,
} from '../content/card-detail';
import { exemplairesCountLabel } from '../content/collection';
import { CURRENCY } from '../content/market';
import { categoryLabelOf } from '../content/tickets';
import { WISHLIST_ROOM } from '../content/wishlist';
import { isAuctionEligibleCard } from '../lib/auction-eligibility';
import { resolveAuctionFormState } from '../lib/auction-form-state';
import {
  type CardDetail,
  cardDetailErrorMessage,
  cardDetailQueryKey,
  cardDetailQueryOptions,
} from '../lib/card-detail';
import { type CollectionCard, collectionQueryKey, collectionQueryOptions } from '../lib/collection';
import {
  buyListing,
  marketErrorMessage,
  marketListingsQueryKey,
  myListingsQueryKey,
} from '../lib/market';
import { sessionQueryKey, useSessionState, useSessionUser } from '../lib/session';
import { tableauxListQueryKey } from '../lib/tableaux';
import { collectionStatsQueryKey } from '../lib/tickets';
import {
  isWished,
  useAddWishlistItem,
  useRemoveWishlistItem,
  wishlistErrorMessage,
  wishlistQueryOptions,
} from '../lib/wishlist';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const shortDateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const coordinateFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

function detailGroupKey(card: {
  category: string;
  refCode: string;
  rarity: string | null;
}): string {
  return `${card.category}:${card.refCode}:${card.rarity ?? '—'}`;
}

function cardSubtitle(card: CardDetail): string {
  const category = categoryLabelOf(card.category);
  if (card.category === 'MONUMENT' || card.rarity === null || card.score === null) return category;
  return `${category} · ${RARITY_LABELS[card.rarity]} · ${scoreFormatter.format(card.score)} ${CARD_DETAIL.scoreUnit}`;
}

export const Route = createFileRoute('/card/$cardId')({
  component: CardDetailPage,
});

function CardDetailPage() {
  const { cardId } = Route.useParams();
  const session = useSessionState();

  if (session.status === 'loading') {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/70">
        {CARD_DETAIL.loadingSession}
      </p>
    );
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return <CardDetailView cardId={cardId} viewerId={session.user.id} />;
}

interface CardDetailViewProps {
  cardId: string;
  viewerId: string;
}

function CardDetailView({ cardId, viewerId }: CardDetailViewProps) {
  const router = useRouter();
  const detailQuery = useQuery(cardDetailQueryOptions(cardId));
  const collectionQuery = useQuery(collectionQueryOptions);
  const [shareNotice, setShareNotice] = useState('');

  const groupKey = useMemo(
    () => (detailQuery.data ? detailGroupKey(detailQuery.data) : null),
    [detailQuery.data],
  );

  const siblings = useMemo<CollectionCard[]>(() => {
    const items = collectionQuery.data?.items ?? [];
    if (groupKey === null) return [];
    return items.filter((item) => detailGroupKey(item) === groupKey);
  }, [collectionQuery.data, groupKey]);

  const partialList =
    (collectionQuery.data?.total ?? 0) > (collectionQuery.data?.items.length ?? 0);
  const exemplaireCount = siblings.length;

  if (detailQuery.isPending) {
    return (
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/70">
        {CARD_DETAIL.loading}
      </p>
    );
  }

  if (detailQuery.isError) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <p role="alert" className="font-display text-lg text-vellum">
          {cardDetailErrorMessage(detailQuery.error)}
        </p>
        <button
          type="button"
          onClick={() => void detailQuery.refetch()}
          className={outlineButtonClass}
        >
          {CARD_DETAIL.retry}
        </button>
      </section>
    );
  }

  const card = detailQuery.data;
  const isOwn = card.owner.id === viewerId;
  const shareCategory = card.category === 'MONUMENT' ? null : card.category;
  const wishlistCategory = card.category === 'MONUMENT' ? null : card.category;

  return (
    <section className="space-y-10">
      <header>
        <div className="flex items-center justify-between gap-3">
          <p className="salon-eyebrow min-w-0">{CARD_DETAIL.eyebrow}</p>
          <div className="flex shrink-0 items-center gap-1">
            {shareCategory === null || card.rarity === null || card.score === null ? null : (
              <CardShareButton
                card={{
                  nom: card.nom,
                  category: shareCategory,
                  refCode: card.refCode,
                  rarity: card.rarity,
                  score: card.score,
                  blasonUrl: card.blasonUrl,
                  ownerPseudo: card.owner.pseudo,
                }}
                sharePath={`/partage/carte/${card.id}`}
                onStatus={setShareNotice}
              />
            )}
            <button
              type="button"
              onClick={() => router.history.back()}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/65 transition-colors duration-150 hover:text-brass"
            >
              <span aria-hidden="true">←</span> {CARD_DETAIL.back}
            </button>
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="mt-2 min-h-[1.25rem] break-words text-xs text-brass"
        >
          {shareNotice}
        </p>

        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {card.nom}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/70">
          {cardSubtitle(card)}
        </p>
        {wishlistCategory === null ? null : (
          <CardWishlistButton category={wishlistCategory} refCode={card.refCode} />
        )}
      </header>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <CardMount card={card} isOwn={isOwn} />
        </div>

        <div className="min-w-0 space-y-6">
          <CartelSheet card={card} exemplaireCount={exemplaireCount} />
          <ExemplairesSheet exemplaires={siblings} partial={partialList} />
          {card.chronique ? <ChroniqueSheet chronique={card.chronique} /> : null}
          <DistinctionsSheet badges={card.badges} />
          <PlaceSheet card={card} />
          <ReservesSheet />
          <OfferSheet card={card} isOwn={isOwn} exemplaires={siblings} />
        </div>
      </div>

      <div>
        <Link
          to="/collection"
          className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.18em] text-brass transition-colors duration-150 hover:text-brass-pale"
        >
          {CARD_DETAIL.goCollection}
        </Link>
      </div>
    </section>
  );
}

function CardWishlistButton({
  category,
  refCode,
}: {
  category: Exclude<CardDetail['category'], 'MONUMENT'>;
  refCode: string;
}) {
  const wishlistQuery = useQuery(wishlistQueryOptions());
  const addMutation = useAddWishlistItem();
  const removeMutation = useRemoveWishlistItem();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const wished = isWished(wishlistQuery.data?.items, category, refCode);
  const busy = addMutation.isPending || removeMutation.isPending;
  const disabled = busy || wishlistQuery.isPending;

  const toggle = () => {
    setNotice(null);
    const identity = { category, refCode };
    if (wished) {
      removeMutation.mutate(identity, {
        onSuccess: () => setNotice({ tone: 'success', message: WISHLIST_ROOM.feedback.removed }),
        onError: (error) => setNotice({ tone: 'error', message: wishlistErrorMessage(error) }),
      });
      return;
    }
    addMutation.mutate(identity, {
      onSuccess: (result) =>
        setNotice({
          tone: 'success',
          message: result.added
            ? WISHLIST_ROOM.feedback.added
            : WISHLIST_ROOM.feedback.alreadyWished,
        }),
      onError: (error) => setNotice({ tone: 'error', message: wishlistErrorMessage(error) }),
    });
  };

  let label: string = WISHLIST_ROOM.actions.add;
  if (busy) label = wished ? WISHLIST_ROOM.actions.removing : WISHLIST_ROOM.actions.adding;
  else if (wished) label = WISHLIST_ROOM.actions.removeLong;

  return (
    <div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={disabled}
          aria-busy={disabled || undefined}
          className={wished ? outlineButtonClass : primaryButtonClass}
        >
          {label}
        </button>
      </div>
      <p
        aria-live="polite"
        className={`mt-2 min-h-[1.25rem] break-words text-xs ${
          notice?.tone === 'error' ? 'text-oxide-text' : 'text-brass'
        }`}
      >
        {notice?.message ?? ''}
      </p>
    </div>
  );
}

function CardMount({ card, isOwn }: { card: CardDetail; isOwn: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-sheet border border-veil bg-cabinet-raised p-5 sm:p-8 md:p-10">
      <div aria-hidden="true" className="light-cone pointer-events-none absolute inset-0" />
      <div className="enter-plate relative mx-auto w-full max-w-[260px] sm:max-w-[300px] lg:max-w-[340px] xl:max-w-[380px]">
        <Card
          type={card.category}
          rarity={card.category === 'MONUMENT' ? undefined : card.rarity}
          name={card.nom}
          score={card.category === 'MONUMENT' ? undefined : card.score}
          refCode={card.refCode}
          codeDepartement={card.detail.codeDepartement}
          codeRegion={card.detail.codeRegion}
          population={card.detail.population}
          occurrenceCount={card.detail.nbCommunes}
          departementName={card.detail.nomDepartement}
          regionName={card.detail.nomRegion}
          description={card.detail.description}
          edition={card.detail.edition}
          imageUrl={card.detail.imageUrl}
          imageCredit={card.detail.imageCredit}
          blasonUrl={card.blasonUrl}
          blasonCredit={card.blasonCredit}
          locked={card.locked}
          dayUnlocked={card.category === 'MONUMENT' ? isOwn : undefined}
          variant="detailed"
          source={card.source}
          badge={card.badges[0] ?? null}
        />
      </div>
      {card.category === 'MONUMENT' ? (
        <div className="relative mt-5 flex justify-center">
          <MonumentModeToggle code={card.refCode} unlocked={isOwn} variant="inline" />
        </div>
      ) : null}
      <div className="relative mt-6 flex items-center justify-center gap-3">
        <div aria-hidden="true" className="brass-rule w-10 opacity-60" />
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-brass">
          {card.refCode}
        </p>
        <div aria-hidden="true" className="brass-rule w-10 opacity-60" />
      </div>
      {card.blasonCredit ? (
        <p className="relative mt-3 break-words text-center font-mono text-[11px] leading-relaxed text-vellum/55">
          {card.blasonCredit}
        </p>
      ) : null}
    </div>
  );
}

function CartelRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

/** L'origine du score, lisible sur fond clair (Cartel) comme sur fond sombre (Exemplaires). */
function CardKindBadge({
  kind,
  tone = 'dark',
}: {
  kind: CollectionCard['kind'];
  tone?: 'light' | 'dark';
}) {
  const palette =
    tone === 'light' ? 'border-ink/25 text-ink-soft' : 'border-brass/40 text-brass/80';
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] ${palette}`}
    >
      {CARD_KIND_LABELS[kind]}
    </span>
  );
}

function CartelRatingRows({
  card,
  editionCategory,
}: {
  card: CardDetail;
  editionCategory: 'REGION' | 'DEPARTEMENT' | null;
}) {
  if (card.category === 'MONUMENT' || card.rarity === null) return null;
  return (
    <>
      <CartelRow label={editionCategory ? CARD_DETAIL.editionLabel : CARD_DETAIL.rarityLabel}>
        <span className="inline-flex items-baseline gap-2">
          <RaritySeal rarity={card.rarity} size={20} />
          <span className="text-[15px] text-ink">{RARITY_LABELS[card.rarity]}</span>
        </span>
      </CartelRow>
      {card.score === null ? null : (
        <CartelRow label={CARD_DETAIL.scoreLabel}>
          <span className="font-display text-3xl tabular-nums text-ink">
            {scoreFormatter.format(card.score)}
          </span>
        </CartelRow>
      )}
    </>
  );
}

function EditionNote({
  category,
  rarity,
}: {
  category: 'REGION' | 'DEPARTEMENT';
  rarity: CardDetail['rarity'];
}) {
  if (rarity === null) return null;
  return (
    <p className="mt-4 border-t border-ink/12 pt-4 text-[12px] leading-relaxed text-ink-soft">
      {editionNote(category, rarity)}{' '}
      <Link to="/rarete" className="text-brass-deep underline underline-offset-2 hover:text-ink">
        {CARD_DETAIL.editionLink}
      </Link>
    </p>
  );
}

function CartelSheet({ card, exemplaireCount }: { card: CardDetail; exemplaireCount: number }) {
  // Une région et un département n'ont pas de rareté intrinsèque : leur palier est
  // l'édition de la carte. Une commune et une rue gardent leur lecture.
  const editionCategory =
    card.category === 'REGION' || card.category === 'DEPARTEMENT' ? card.category : null;

  return (
    <section className="vellum rounded-sheet p-6 md:p-8">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-brass-deep">
        {CARD_DETAIL.cartelTitle}
      </p>

      <dl className="mt-5 divide-y divide-ink/12">
        <CartelRow label={CARD_DETAIL.categoryLabel}>
          <span className="inline-flex items-center gap-2">
            {card.category === 'MONUMENT' ? <MonumentSeal size={20} /> : null}
            <span className="text-[15px] text-ink">{categoryLabelOf(card.category)}</span>
          </span>
        </CartelRow>

        <CartelRatingRows card={card} editionCategory={editionCategory} />

        <CartelRow label={CARD_DETAIL.exemplairesLabel}>
          <span className="text-[14px] text-ink-soft">
            {exemplairesCountLabel(exemplaireCount)}
          </span>
        </CartelRow>

        <CartelRow label={CARD_DETAIL.refLabel}>
          <span className="font-mono text-[13px] tabular-nums text-ink-soft">{card.refCode}</span>
        </CartelRow>

        <CartelRow label={CARD_DETAIL.acquiredLabel}>
          <span className="font-mono text-[12px] tabular-nums text-ink-soft">
            {dateFormatter.format(new Date(card.acquiredAt))}
          </span>
        </CartelRow>

        <CartelRow label={CARD_DETAIL.sourceLabel}>
          <span className="text-[14px] text-ink-soft">{CARD_SOURCE_LABELS[card.source]}</span>
        </CartelRow>

        <CartelRow label={CARD_DETAIL.kindLabel}>
          <CardKindBadge kind={card.kind} tone="light" />
        </CartelRow>

        <CartelRow label={CARD_DETAIL.stateLabel}>
          <span className="text-[14px] text-ink-soft">
            {stateLabel(card.locked, card.listing !== null)}
          </span>
        </CartelRow>

        {card.category === 'MONUMENT' && card.detail.edition ? (
          <CartelRow label={CARD_DETAIL.editionLabel}>
            <span className="text-[14px] text-ink-soft">{card.detail.edition}</span>
          </CartelRow>
        ) : null}
      </dl>

      {card.category === 'MONUMENT' && card.detail.description ? (
        <div className="mt-4 border-t border-ink/12 pt-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
            {CARD_DETAIL.descriptionLabel}
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
            {card.detail.description}
          </p>
        </div>
      ) : null}

      {card.category === 'MONUMENT' && card.detail.imageCredit ? (
        <div className="mt-4 border-t border-ink/12 pt-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
            {CARD_DETAIL.creditLabel}
          </p>
          <p className="mt-2 font-mono text-[11px] leading-relaxed text-ink-soft">
            {card.detail.imageCredit}
          </p>
        </div>
      ) : null}

      {editionCategory ? <EditionNote category={editionCategory} rarity={card.rarity} /> : null}
    </section>
  );
}

function ChroniqueSheet({ chronique }: { chronique: NonNullable<CardDetail['chronique']> }) {
  return (
    <section
      aria-labelledby="chronique-du-lieu"
      className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-7"
    >
      <h2 id="chronique-du-lieu" className="font-display text-xl text-vellum">
        {CARD_DETAIL.chroniqueTitle}
      </h2>

      <p className="mt-4 text-[13px] leading-relaxed text-vellum/60">{chronique.resume}</p>

      {chronique.faits.length > 0 ? (
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          {chronique.faits.map((fait) => (
            <div key={fait.label} className="min-w-0">
              <dt className="font-mono text-[11px] uppercase tracking-[0.2em] text-brass">
                {fait.label}
              </dt>
              <dd className="mt-1 font-mono text-[13px] tabular-nums text-vellum">{fait.valeur}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <p className="mt-5 text-[11px] leading-relaxed text-vellum/60">
        <a
          href={chronique.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${CARD_DETAIL.chroniqueCredit} ${CARD_DETAIL.chroniqueExternalHint}`}
          className="text-brass underline underline-offset-2 transition-colors duration-150 hover:text-brass-pale"
        >
          {CARD_DETAIL.chroniqueCredit}
        </a>
        {chronique.sourceTitre !== null ? <span> · {chronique.sourceTitre}</span> : null}
      </p>

      <p className="mt-1 text-[11px] leading-relaxed text-vellum/60">
        {CARD_DETAIL.chroniqueFactsCredit}
      </p>
    </section>
  );
}

function DistinctionsSheet({ badges }: { badges: CardDetail['badges'] }) {
  if (badges.length === 0) return null;

  return (
    <section className="vellum rounded-sheet p-6 md:p-8">
      <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-brass-deep">
        {CARD_DETAIL.distinctionsTitle}
      </h2>
      <ul className="mt-4 space-y-3">
        {badges.map((badge) => (
          <li
            key={`${badge.periodKind}:${badge.periodLabel}:${badge.key}`}
            className="flex items-center gap-3"
          >
            <PalmaresBadge
              metal={badge.key}
              periodKind={badge.periodKind}
              periodLabel={badge.periodLabel}
              size={22}
            />
            <span className="text-[14px] text-ink-soft">
              {PALMARES_BADGE_LABELS[badge.key]} ·{' '}
              {badgePeriodLabel(badge.periodKind, badge.periodLabel)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PlaceBlock {
  label: string;
  value: string;
}

type CardDetailFields = CardDetail['detail'];

function blocPopulation(detail: CardDetailFields): PlaceBlock | null {
  if (detail.population === null) {
    return null;
  }

  return {
    label: CARD_DETAIL.populationLabel,
    value: `${scoreFormatter.format(detail.population)} hab.`,
  };
}

function blocDepartement(detail: CardDetailFields): PlaceBlock | null {
  if (detail.codeDepartement === null && detail.nomDepartement === null) {
    return null;
  }

  const nom = detail.nomDepartement ?? detail.codeDepartement ?? '—';
  const code = detail.nomDepartement !== null ? detail.codeDepartement : null;

  return {
    label: CARD_DETAIL.departementLabel,
    value: code === null || code === nom ? nom : `${nom} (${code})`,
  };
}

function blocRegion(detail: CardDetailFields): PlaceBlock | null {
  if (detail.nomRegion === null) {
    return null;
  }

  return { label: CARD_DETAIL.regionLabel, value: detail.nomRegion };
}

function blocDecalageRue(card: CardDetail, detail: CardDetailFields): PlaceBlock | null {
  if (card.category !== 'RUE' || detail.nbCommunes === null) {
    return null;
  }

  const count = scoreFormatter.format(detail.nbCommunes);

  return {
    label: CARD_DETAIL.occurrencesLabel,
    value: detail.nbCommunes === 1 ? `${count} commune` : `${count} communes`,
  };
}

function blocCoordonnees(detail: CardDetailFields): PlaceBlock | null {
  if (detail.latitude === null || detail.longitude === null) {
    return null;
  }

  return {
    label: CARD_DETAIL.coordinatesLabel,
    value: `${coordinateFormatter.format(detail.latitude)}°, ${coordinateFormatter.format(detail.longitude)}°`,
  };
}

function placeBlocks(card: CardDetail): PlaceBlock[] {
  const { detail } = card;
  const blocs = [
    blocPopulation(detail),
    blocDepartement(detail),
    blocRegion(detail),
    blocDecalageRue(card, detail),
    blocCoordonnees(detail),
  ];

  return blocs.filter((bloc): bloc is PlaceBlock => bloc !== null);
}

const rueCommuneLinkClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-[1px] border border-brass/50 px-3 font-mono text-xs uppercase tracking-[0.12em] text-brass transition-colors duration-150 hover:border-brass hover:text-brass-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

function RueCommunesList({ card }: { card: CardDetail }) {
  if (card.category !== 'RUE') {
    return null;
  }
  const communes = card.detail.communes;
  if (communes === null || communes.length === 0) {
    return null;
  }
  const total = card.detail.nbCommunes;

  return (
    <div className="mt-5 border-t border-veil pt-5">
      <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
        {CARD_DETAIL.rueCommunesTitle}
      </h3>
      {total !== null && total > communes.length ? (
        <p className="mt-2 font-mono text-[11px] text-vellum/60">
          {rueCommunesSample(communes.length, total)}
        </p>
      ) : null}
      <ul className="mt-3 space-y-3">
        {communes.map((commune) => (
          <li
            key={commune.codeInsee}
            className="flex flex-col gap-2 rounded-sheet border border-veil/70 bg-cabinet/40 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="min-w-0 break-words text-[13px] text-vellum">
              {commune.nom}
              <span className="text-vellum/65">
                {' '}
                · {commune.nomDepartement} ({commune.codeDepartement}) · {commune.nomRegion}
              </span>
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                to="/atlas"
                search={{ departement: commune.codeDepartement, commune: commune.codeInsee }}
                className={rueCommuneLinkClass}
              >
                {CARD_DETAIL.rueCommuneAtlasLink}
                <span className="sr-only"> — {commune.nom}</span>
              </Link>
              <Link
                to="/collection"
                search={{ commune: commune.codeInsee }}
                className={rueCommuneLinkClass}
              >
                {CARD_DETAIL.rueCommuneCadastreLink}
                <span className="sr-only"> — {commune.nom}</span>
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlaceSheet({ card }: { card: CardDetail }) {
  const blocks = placeBlocks(card);
  const hasCommunes = card.category === 'RUE' && (card.detail.communes?.length ?? 0) > 0;

  return (
    <section className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-7">
      <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.placeTitle}</h2>

      {blocks.length === 0 && !hasCommunes ? (
        <p className="mt-4 font-display italic text-vellum/60">{CARD_DETAIL.placeEmpty}</p>
      ) : (
        <>
          {blocks.length > 0 ? (
            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {blocks.map((block) => (
                <div key={block.label} className="min-w-0">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
                    {block.label}
                  </p>
                  <p className="mt-1 font-mono text-[13px] tabular-nums text-vellum">
                    {block.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
          <RueCommunesList card={card} />
        </>
      )}
    </section>
  );
}

const RESERVES = [CARD_DETAIL.reserveMarket, CARD_DETAIL.reserveHolders] as const;

function ReservesSheet() {
  return (
    <section className="border-t border-veil pt-6">
      <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.reservesTitle}</h2>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {RESERVES.map((label) => (
          <div
            key={label}
            className="flex flex-col justify-between gap-3 rounded-sheet border border-dashed border-veil-strong/60 p-4"
          >
            <p className="font-display text-[15px] text-vellum/75">{label}</p>
            <span className="inline-flex w-fit items-center rounded-full border border-brass/30 px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-brass/85">
              {CARD_DETAIL.reservePending}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

type SellCandidate = {
  id: string;
  score: number;
  source: keyof typeof CARD_SOURCE_SHORT;
  acquiredAt?: string | null;
  usedInTableaux: boolean;
  locked: boolean;
  engaged: boolean;
};

/** Une date manquante ou invalide rend une chaîne vide, jamais une exception. */
function formatAcquiredAt(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return shortDateFormatter.format(date);
}

function exemplaireOptionLabel(exemplaire: SellCandidate): string {
  const date = formatAcquiredAt(exemplaire.acquiredAt);
  const base = `${scoreFormatter.format(exemplaire.score)} ${CARD_DETAIL.scoreUnit} · ${
    CARD_SOURCE_SHORT[exemplaire.source]
  }`;
  return date === '' ? base : `${base} · ${date}`;
}

function exemplaireSellingLabel(exemplaire: SellCandidate): string {
  return `${scoreFormatter.format(exemplaire.score)} ${CARD_DETAIL.scoreUnit} · ${
    CARD_SOURCE_SHORT[exemplaire.source]
  }`;
}

function ExemplairesSheet({
  exemplaires,
  partial,
}: {
  exemplaires: CollectionCard[];
  partial: boolean;
}) {
  if (exemplaires.length === 0) return null;

  return (
    <section
      aria-labelledby="exemplaires-title"
      className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-7"
    >
      <h2 id="exemplaires-title" className="font-display text-xl text-vellum">
        {CARD_DETAIL.exemplairesTitle} ({exemplaires.length})
      </h2>

      {partial ? (
        <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
          {CARD_DETAIL.exemplairesPartial}
        </p>
      ) : null}

      <div className="mt-5 grid grid-cols-[auto_1fr_auto] gap-x-4 border-b border-veil/40 pb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
        <span>{CARD_DETAIL.exemplaireScoreHeader}</span>
        <span>{CARD_DETAIL.exemplaireSourceHeader}</span>
        <span className="text-right">{CARD_DETAIL.exemplaireDateHeader}</span>
      </div>

      <ul className="divide-y divide-veil/40">
        {exemplaires.map((exemplaire) => (
          <li
            key={exemplaire.id}
            className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-4 gap-y-1 py-3"
          >
            <span className="font-display text-lg tabular-nums text-vellum">
              {exemplaire.score === null ? (
                '—'
              ) : (
                <>
                  {scoreFormatter.format(exemplaire.score)}
                  <span className="ml-1 font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
                    {CARD_DETAIL.scoreUnit}
                  </span>
                </>
              )}
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-2 text-[13px] text-vellum/70">
              <span>{CARD_SOURCE_SHORT[exemplaire.source]}</span>
              <CardKindBadge kind={exemplaire.kind} />
            </span>
            <span className="font-mono text-[11px] tabular-nums text-vellum/55">
              {formatAcquiredAt(exemplaire.acquiredAt)}
            </span>
            {exemplaire.locked ? (
              <span className="col-span-3 font-mono text-[11px] uppercase tracking-[0.14em] text-brass/85">
                {CARD_DETAIL.exemplaireListed}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

interface OfferSheetProps {
  card: CardDetail;
  isOwn: boolean;
  exemplaires: CollectionCard[];
}

function OwnOfferSheet({ card, exemplaires }: { card: CardDetail; exemplaires: CollectionCard[] }) {
  const [notice, setNotice] = useState<'listed' | 'auctioned' | null>(null);
  const listing = card.listing;

  return (
    <div className="space-y-4">
      {notice !== null ? (
        <p
          role="status"
          className="font-mono text-[11px] uppercase tracking-[0.16em] text-verdigris-text"
        >
          {notice === 'listed' ? CARD_DETAIL.marketSuccess : CARD_DETAIL.auctionSuccess}
        </p>
      ) : null}

      {listing && listing.status === 'OPEN' ? (
        <ListedPanel card={card} listing={listing} />
      ) : card.locked ? (
        <LockedPanel />
      ) : (
        <div className="space-y-4">
          <SellForm
            card={card}
            exemplaires={exemplaires.filter((exemplaire) => !exemplaire.locked)}
            onListed={() => setNotice('listed')}
          />
          <CardAuctionForm
            card={card}
            exemplaires={exemplaires}
            onAuctioned={() => setNotice('auctioned')}
          />
        </div>
      )}
    </div>
  );
}

function OfferSheet({ card, isOwn, exemplaires }: OfferSheetProps) {
  const listing = card.listing;

  // Marché et troc sont des flux de jeu : un monument n'y entre jamais.
  if (card.category === 'MONUMENT') return null;

  if (isOwn) return <OwnOfferSheet card={card} exemplaires={exemplaires} />;

  if (listing && listing.status === 'OPEN') {
    return <BuyPanel card={card} listing={listing} />;
  }

  // Une carte verrouillée est en vente : le troc la refuse (`409 CARD_LOCKED`),
  // donc aucun bouton n'est offert. Reste le cas où la carte est visible parce
  // qu'une offre ouverte engage le visiteur : il peut contre-proposer.
  if (card.locked) return null;

  return (
    <ProposeTrade
      requestedCardId={card.id}
      requestedCardName={card.nom}
      requestedCardUsedInTableaux={card.usedInTableaux}
    />
  );
}

/**
 * La carte consultée est toujours candidate : elle est possédée et non
 * verrouillée (sinon le formulaire n'est pas rendu), même quand la collection
 * est vide, en chargement ou en erreur. Les exemplaires du groupe complètent la
 * liste, dédoublonnés par id. Marché exclut les monuments et les lignes sans
 * score : rien n'est inventé.
 */
function buildSellCandidates(
  card: CardDetail,
  exemplaires: readonly CollectionCard[],
): SellCandidate[] {
  const byId = new Map<string, SellCandidate>();
  if (card.category !== 'MONUMENT' && card.rarity !== null && card.score !== null) {
    byId.set(card.id, {
      id: card.id,
      score: card.score,
      source: card.source,
      acquiredAt: card.acquiredAt,
      usedInTableaux: card.usedInTableaux,
      locked: card.locked,
      engaged: card.engaged,
    });
  }
  for (const exemplaire of exemplaires) {
    if (exemplaire.locked) continue;
    if (
      exemplaire.category === 'MONUMENT' ||
      exemplaire.rarity === null ||
      exemplaire.score === null
    ) {
      continue;
    }
    if (!byId.has(exemplaire.id)) {
      byId.set(exemplaire.id, {
        id: exemplaire.id,
        score: exemplaire.score,
        source: exemplaire.source,
        acquiredAt: exemplaire.acquiredAt,
        usedInTableaux: exemplaire.usedInTableaux,
        locked: exemplaire.locked,
        engaged: exemplaire.engaged,
      });
    }
  }
  return [...byId.values()];
}

interface ExemplaireSelectProps {
  label: string;
  candidates: readonly SellCandidate[];
  selectedId: string;
  onChange: (cardId: string) => void;
}

function ExemplaireSelect({ label, candidates, selectedId, onChange }: ExemplaireSelectProps) {
  if (candidates.length <= 1) return null;
  return (
    <label className="block space-y-2">
      <span className="font-mono text-xs uppercase tracking-[0.16em] text-vellum/70">{label}</span>
      <select
        value={selectedId}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-sheet border border-veil-strong bg-cabinet px-3 py-2 font-mono text-base text-vellum focus-visible:outline focus-visible:outline-2 focus-visible:outline-brass"
      >
        {candidates.map((exemplaire) => (
          <option key={exemplaire.id} value={exemplaire.id}>
            {exemplaireOptionLabel(exemplaire)}
          </option>
        ))}
      </select>
    </label>
  );
}

function SellForm({
  card,
  exemplaires,
  onListed,
}: {
  card: CardDetail;
  exemplaires: CollectionCard[];
  onListed: () => void;
}) {
  const [selectedId, setSelectedId] = useState('');

  const candidates = useMemo(() => buildSellCandidates(card, exemplaires), [exemplaires, card]);

  // Aucun repli implicite sur un autre exemplaire : le choix explicite, sinon
  // la carte consultée, sinon rien (la vente reste alors impossible).
  const selected =
    candidates.find((candidate) => candidate.id === selectedId) ??
    candidates.find((candidate) => candidate.id === card.id) ??
    null;

  const sell = useSellListingForm({
    selected: selected === null ? null : { ...selected, nom: card.nom },
    onListed,
    invalidateExtra: (queryClient, listedCardId) => {
      void queryClient.invalidateQueries({ queryKey: tableauxListQueryKey });
      void queryClient.invalidateQueries({ queryKey: cardDetailQueryKey(card.id) });
      if (listedCardId !== card.id) {
        void queryClient.invalidateQueries({ queryKey: cardDetailQueryKey(listedCardId) });
      }
    },
  });

  const selectedInTableau = selected !== null && requiresTableauWarning([selected]);

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sell.submit();
        }}
        className="space-y-5 rounded-sheet border border-brass/30 bg-cabinet-raised p-6 md:p-7"
      >
        <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.marketTitle}</h2>

        <ExemplaireSelect
          label={CARD_DETAIL.exemplaireChooseLabel}
          candidates={candidates}
          selectedId={selected?.id ?? ''}
          onChange={setSelectedId}
        />

        {selected !== null ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
            {CARD_DETAIL.sellingExemplaire} · {exemplaireSellingLabel(selected)}
          </p>
        ) : (
          <p
            role="status"
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-brass/80"
          >
            {CARD_DETAIL.sellingUnavailable}
          </p>
        )}

        <TableauWarningNote
          show={selectedInTableau}
          message={CARD_DETAIL.marketTableauWarningInline}
        />

        <TextField
          tone="dark"
          label={CARD_DETAIL.marketPriceLabel}
          inputMode="numeric"
          type="number"
          min={1}
          step={1}
          placeholder={CARD_DETAIL.marketPricePlaceholder}
          value={sell.price}
          error={sell.priceError ?? undefined}
          onChange={(event) => sell.onPriceChange(event.target.value)}
        />

        <FormError message={sell.dialogError} />

        <button
          type="submit"
          disabled={!sell.formValid || sell.isPending}
          aria-busy={sell.isPending || undefined}
          className={primaryButtonClass}
        >
          {sell.isPending ? CARD_DETAIL.marketPending : CARD_DETAIL.marketSubmit}
        </button>
      </form>
      <TableauWarningDialog
        {...sellWarningDialogProps(sell, {
          title: CARD_DETAIL.marketTableauWarningTitle,
          description: CARD_DETAIL.marketTableauWarningDescription,
          cardsLabel: CARD_DETAIL.marketTableauWarningCardsLabel,
          confirmLabel: CARD_DETAIL.marketTableauWarningConfirm,
          pendingLabel: CARD_DETAIL.marketTableauWarningPending,
          cancelLabel: CARD_DETAIL.marketTableauWarningCancel,
        })}
      />
    </>
  );
}

function AuctionNotice({ children }: { children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-sheet border border-brass/30 bg-cabinet-raised p-6 md:p-7">
      <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.auctionTitle}</h2>
      {children}
    </section>
  );
}

function CardAuctionForm({
  card,
  exemplaires,
  onAuctioned,
}: {
  card: CardDetail;
  exemplaires: CollectionCard[];
  onAuctioned: () => void;
}) {
  const queryClient = useQueryClient();
  const collectionQuery = useQuery(collectionQueryOptions);
  const [selectedId, setSelectedId] = useState('');

  // Comme pour l'API, une carte verrouillée, utilisée dans un tableau ou
  // engagée dans une annonce, un troc ou une enchère n'est pas proposée.
  const baseCandidates = useMemo(() => buildSellCandidates(card, exemplaires), [exemplaires, card]);
  const candidates = useMemo(
    () => baseCandidates.filter((candidate) => isAuctionEligibleCard(candidate)),
    [baseCandidates],
  );

  // L'API protège le dernier exemplaire d'une référence (catégorie + code) :
  // la collection complète compte les copies, même verrouillées.
  const refCopies = useMemo(() => {
    const ids = new Set<string>();
    for (const item of collectionQuery.data?.items ?? []) {
      if (item.category === card.category && item.refCode === card.refCode) ids.add(item.id);
    }
    if (card.category !== 'MONUMENT') ids.add(card.id);
    for (const exemplaire of exemplaires) {
      if (exemplaire.category === card.category && exemplaire.refCode === card.refCode) {
        ids.add(exemplaire.id);
      }
    }
    return ids.size;
  }, [collectionQuery.data, exemplaires, card.category, card.refCode, card.id]);

  const selected =
    candidates.find((candidate) => candidate.id === selectedId) ??
    candidates.find((candidate) => candidate.id === card.id) ??
    candidates[0] ??
    null;

  const state = resolveAuctionFormState({
    collectionPending: collectionQuery.isPending,
    collectionError: collectionQuery.isError,
    refCopies,
    baseCandidateCount: baseCandidates.length,
    eligibleCandidateCount: candidates.length,
    hasSelected: selected !== null,
    cardUsedInTableaux: card.usedInTableaux,
  });

  if (state === 'loading') {
    return (
      <AuctionNotice>
        <p role="status" className="text-[13px] leading-relaxed text-vellum/65">
          {CARD_DETAIL.auctionCollectionLoading}
        </p>
      </AuctionNotice>
    );
  }

  if (state === 'error') {
    return (
      <AuctionNotice>
        <p role="alert" className="text-[13px] leading-relaxed text-vellum/65">
          {CARD_DETAIL.auctionCollectionError}
        </p>
        <button
          type="button"
          onClick={() => void collectionQuery.refetch()}
          className={outlineButtonClass}
        >
          {CARD_DETAIL.retry}
        </button>
      </AuctionNotice>
    );
  }

  if (state === 'last-copy') {
    return (
      <AuctionNotice>
        <p className="text-[13px] leading-relaxed text-vellum/65">{CARD_DETAIL.auctionLastCopy}</p>
      </AuctionNotice>
    );
  }

  if (state === 'ineligible') {
    return (
      <AuctionNotice>
        <p className="text-[13px] leading-relaxed text-vellum/65">
          {CARD_DETAIL.auctionIneligible}
        </p>
      </AuctionNotice>
    );
  }

  if (state === 'tableau-unavailable' || state === 'unavailable') {
    return (
      <AuctionNotice>
        <p className="text-[13px] leading-relaxed text-vellum/65">
          {state === 'tableau-unavailable'
            ? CARD_DETAIL.auctionTableauUnavailable
            : CARD_DETAIL.auctionUnavailable}
        </p>
      </AuctionNotice>
    );
  }

  if (selected === null) {
    return (
      <AuctionNotice>
        <p className="text-[13px] leading-relaxed text-vellum/65">
          {CARD_DETAIL.auctionIneligible}
        </p>
      </AuctionNotice>
    );
  }

  function handleCreated(): void {
    setSelectedId('');
    onAuctioned();
    void queryClient.invalidateQueries({ queryKey: ['cards', 'detail'] });
  }

  return (
    <AuctionCreationForm
      title={CARD_DETAIL.auctionTitle}
      selected={{
        id: selected.id,
        nom: card.nom || card.refCode,
      }}
      onCreated={handleCreated}
      selector={
        <>
          <ExemplaireSelect
            label={CARD_DETAIL.auctionExemplaireLabel}
            candidates={candidates}
            selectedId={selected.id}
            onChange={setSelectedId}
          />
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
            {CARD_DETAIL.auctionExemplaireStatus} · {exemplaireSellingLabel(selected)}
          </p>
        </>
      }
    />
  );
}

function ListedPanel({
  card,
  listing,
}: {
  card: CardDetail;
  listing: NonNullable<CardDetail['listing']>;
}) {
  return (
    <section className="space-y-4 rounded-sheet border border-brass/30 bg-cabinet-raised p-6 md:p-7">
      <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.listedTitle}</h2>

      <p className="flex items-baseline gap-2">
        <span className="font-display text-3xl tabular-nums text-brass">
          {scoreFormatter.format(listing.price)}
        </span>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {CURRENCY.unit}
        </span>
      </p>

      <p className="font-mono text-[11px] tabular-nums text-vellum/55">
        {dateFormatter.format(new Date(listing.createdAt))}
      </p>

      <Link
        to="/market"
        search={{ tab: 'mine' }}
        aria-label={`${CARD_DETAIL.listedManage} — ${card.nom}`}
        className={outlineButtonClass}
      >
        {CARD_DETAIL.listedManage}
      </Link>
    </section>
  );
}

function LockedPanel() {
  return (
    <section className="space-y-3 rounded-sheet border border-brass/30 bg-cabinet-raised p-6 md:p-7">
      <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.lockedTitle}</h2>
      <p className="text-[13px] leading-relaxed text-vellum/65">{CARD_DETAIL.lockedHint}</p>
    </section>
  );
}

function BuyPanel({
  card,
  listing,
}: {
  card: CardDetail;
  listing: NonNullable<CardDetail['listing']>;
}) {
  const viewerId = useSessionUser()?.id ?? null;
  const queryClient = useQueryClient();

  const buyMutation = useMutation({
    mutationFn: buyListing,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: marketListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: myListingsQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionQueryKey });
      void queryClient.invalidateQueries({ queryKey: collectionStatsQueryKey });
      void queryClient.invalidateQueries({ queryKey: tableauxListQueryKey });
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
      void queryClient.invalidateQueries({ queryKey: cardDetailQueryKey(card.id) });
    },
  });

  return (
    <section className="space-y-4 rounded-sheet border border-brass/30 bg-cabinet-raised p-6 md:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-xl text-vellum">{CARD_DETAIL.listedTitle}</h2>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {CARD_DETAIL.sellerLabel} ·{' '}
          {viewerId && card.owner.id !== viewerId ? (
            <PlayerName
              pseudo={
                <Link
                  to="/players/$playerId"
                  params={{ playerId: card.owner.id }}
                  aria-label={`Voir la vitrine de ${card.owner.pseudo ?? CARD_DETAIL.anonymous}`}
                  className="text-brass underline underline-offset-4 transition-colors duration-150 hover:text-brass-pale"
                >
                  {card.owner.pseudo ?? CARD_DETAIL.anonymous}
                </Link>
              }
              title={card.owner.title}
            />
          ) : (
            <PlayerName
              pseudo={card.owner.pseudo ?? CARD_DETAIL.anonymous}
              title={card.owner.title}
            />
          )}
        </p>
      </div>

      <p className="flex items-baseline gap-2">
        <span className="font-display text-3xl tabular-nums text-brass">
          {scoreFormatter.format(listing.price)}
        </span>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {CURRENCY.unit}
        </span>
      </p>

      <FormError message={buyMutation.error ? marketErrorMessage(buyMutation.error) : null} />

      <button
        type="button"
        onClick={() => buyMutation.mutate(listing.id)}
        disabled={buyMutation.isPending}
        aria-busy={buyMutation.isPending || undefined}
        aria-label={`${CARD_DETAIL.buy} — ${card.nom}`}
        className={primaryButtonClass}
      >
        {buyMutation.isPending ? CARD_DETAIL.buying : CARD_DETAIL.buy}
      </button>
    </section>
  );
}
