import { DEFAULT_OG_IMAGE_PATH, shareCardMeta } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { CardShareButton } from '../components/card-share-button';
import { useSeoHead } from '../components/seo-head';
import { outlineButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { CARD_DETAIL } from '../content/card-detail';
import { SHARE_CARD } from '../content/share-card';
import type { CardShareCard } from '../lib/card-share';
import { currentOrigin, noindexHead } from '../lib/seo';
import { copyShareText } from '../lib/share';
import { type SharedCard, shareCardErrorMessage, shareCardQueryOptions } from '../lib/share-card';

const scoreFormatter = new Intl.NumberFormat('fr-FR');

export const Route = createFileRoute('/partage/carte/$cardId')({
  component: SharedCardPage,
});

function SharedCardPage() {
  const { cardId } = Route.useParams();
  const query = useQuery(shareCardQueryOptions(cardId));
  const origin = currentOrigin();
  const card = query.data ?? null;

  const meta =
    card === null
      ? null
      : shareCardMeta({
          cardId: card.id,
          nom: card.nom,
          categoryLabel: card.categoryLabel,
          rarityLabel: card.rarityLabel,
          score: card.score,
          pseudo: card.ownerPseudo,
        });

  // Pendant le chargement, `null` laisse intact le `<head>` prérendu serveur.
  // Une carte absente reste `noindex` sans canonique ; une carte trouvée reste
  // `noindex` mais désigne son propre original et son image Open Graph dédiée.
  // Une carte déjà en cache conserve son rendu et ses métadonnées même si un
  // refetch de fond échoue (`query.isError` avec `card !== null`).
  useSeoHead(
    card !== null && meta !== null
      ? noindexHead({
          title: meta.title,
          description: meta.description,
          canonical: `${origin}/partage/carte/${card.id}`,
          url: `${origin}/partage/carte/${card.id}`,
          ogImage: `${origin}${meta.ogImage ?? DEFAULT_OG_IMAGE_PATH}`,
          ogImageAlt: meta.ogImageAlt,
        })
      : query.isError
        ? noindexHead({
            title: 'Carte partagée introuvable — Hexamap',
            description: SHARE_CARD.errorDescription,
          })
        : null,
  );

  if (card === null && query.isPending) {
    return (
      <p role="status" className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/70">
        {SHARE_CARD.loading}
      </p>
    );
  }

  if (card === null) {
    return (
      <ShareCardError
        message={query.isError ? shareCardErrorMessage(query.error) : SHARE_CARD.errorDescription}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return <SharedCardView card={card} origin={origin} />;
}

function ShareCardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-vellum">{SHARE_CARD.errorTitle}</h1>
        <p role="alert" className="mt-2 text-sm text-vellum/70">
          {message}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onRetry} className={outlineButtonClass}>
          {SHARE_CARD.retry}
        </button>
        <Link to="/" className={outlineButtonClass}>
          {SHARE_CARD.discoverLink}
        </Link>
        <Link to="/regions" className={outlineButtonClass}>
          {SHARE_CARD.regionsLink}
        </Link>
      </div>
    </section>
  );
}

function SharedCardView({ card, origin }: { card: SharedCard; origin: string }) {
  const [notice, setNotice] = useState<string | null>(null);
  const details = [
    card.categoryLabel,
    card.rarityLabel,
    card.score === null ? null : `${scoreFormatter.format(card.score)} ${CARD_DETAIL.scoreUnit}`,
  ].filter((value): value is string => value !== null && value.length > 0);
  const owner = card.ownerPseudo ?? SHARE_CARD.ownerFallback;
  const link = `${origin}/partage/carte/${card.id}`;

  return (
    <section className="space-y-10">
      <header>
        <div className="flex items-start justify-between gap-4">
          <p className="salon-eyebrow">{SHARE_CARD.eyebrow}</p>
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/65 transition-colors duration-150 hover:text-brass"
          >
            <span aria-hidden="true">←</span> {SHARE_CARD.back}
          </Link>
        </div>

        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {card.nom}
        </h1>
        <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.14em] text-brass">
          {details.join(' · ')}
        </p>
      </header>

      <SharedCardPlate card={card} />

      <dl className="grid gap-2 rounded-sheet border border-veil bg-cabinet-raised p-5 sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {SHARE_CARD.ownerLabel}
        </dt>
        <dd className="text-[14px] text-vellum">{owner}</dd>
      </dl>

      <PlaceLinks region={card.region} departement={card.departement} />

      <ShareActions card={card} link={link} notice={notice} onNotice={setNotice} />

      <nav className="flex flex-wrap gap-2">
        <Link to="/" className={outlineButtonClass}>
          {SHARE_CARD.discoverLink}
        </Link>
        <Link to="/regions" className={outlineButtonClass}>
          {SHARE_CARD.regionsLink}
        </Link>
      </nav>
    </section>
  );
}

function SharedCardPlate({ card }: { card: SharedCard }) {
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
          variant="detailed"
        />
      </div>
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

function PlaceLinks({
  region,
  departement,
}: {
  region: SharedCard['region'];
  departement: SharedCard['departement'];
}) {
  if (region === null && departement === null) return null;

  return (
    <nav aria-label={SHARE_CARD.placeLinksLabel} className="flex flex-wrap gap-2">
      {region === null ? null : (
        <Link to="/regions/$code" params={{ code: region.code }} className={outlineButtonClass}>
          {SHARE_CARD.regionLink} — {region.nom}
        </Link>
      )}
      {departement === null ? null : (
        <Link
          to="/departements/$code"
          params={{ code: departement.code }}
          className={outlineButtonClass}
        >
          {SHARE_CARD.departementLink} — {departement.nom}
        </Link>
      )}
    </nav>
  );
}

function sharePayloadFor(card: SharedCard): CardShareCard | null {
  if (card.category === 'MONUMENT' || card.rarity === null || card.score === null) {
    return null;
  }
  return {
    nom: card.nom,
    category: card.category,
    refCode: card.refCode,
    rarity: card.rarity,
    score: card.score,
    blasonUrl: card.blasonUrl,
    ownerPseudo: card.ownerPseudo,
  };
}

function ShareActions({
  card,
  link,
  notice,
  onNotice,
}: {
  card: SharedCard;
  link: string;
  notice: string | null;
  onNotice: (message: string | null) => void;
}) {
  const payload = sharePayloadFor(card);

  async function handleCopyLink(): Promise<void> {
    const copied = await copyShareText(link);
    onNotice(copied ? SHARE_CARD.linkCopied : SHARE_CARD.linkCopyFailed);
  }

  return (
    <section aria-label={SHARE_CARD.actionsLabel} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {payload === null ? (
          card.category === 'MONUMENT' ? (
            <button
              type="button"
              onClick={() => {
                void handleCopyLink();
              }}
              className={outlineButtonClass}
            >
              {SHARE_CARD.copyLink}
            </button>
          ) : null
        ) : (
          <CardShareButton
            card={payload}
            sharePath={`/partage/carte/${card.id}`}
            onStatus={(message) => onNotice(message.length === 0 ? null : message)}
          />
        )}
      </div>
      <p role="status" aria-live="polite" className="min-h-[1.25rem] text-xs text-brass">
        {notice ?? ''}
      </p>
    </section>
  );
}
