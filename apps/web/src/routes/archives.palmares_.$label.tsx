import type { PalmaresBadgeKey } from '@hexamap/shared';
import {
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveTitle,
  palmaresArchiveUnavailableMeta,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useSeoHead } from '../components/seo-head';
import { outlineButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { PalmaresBadge } from '../components/ui/palmares-badge';
import { PlayerName as NameWithTitle } from '../components/ui/player-name';
import {
  PALMARES_ARCHIVES,
  palmaresArchiveWeekLabel,
  palmaresPoints,
  palmaresSettledLabel,
} from '../content/palmares';
import { type ArchiveWinner, palmaresArchiveQueryOptions } from '../lib/palmares-archive';
import { currentOrigin, noindexHead, publicHead } from '../lib/seo';

export const Route = createFileRoute('/archives/palmares_/$label')({
  component: ArchivePage,
});

/** La place d'un rang, quand la semaine en comptait moins de trois. */
function rankMetal(rank: number): PalmaresBadgeKey | null {
  if (rank === 1) return 'OR';
  if (rank === 2) return 'ARGENT';
  if (rank === 3) return 'BRONZE';
  return null;
}

const PLATE_WIDTH = 'w-[120px] shrink-0 md:w-[140px]';

/**
 * Une semaine close, telle qu'elle a été réglée. Publique : la page ne demande
 * pas de session, ne lit que le règlement, et ne lie la vitrine que si elle est
 * publique — une vitrine privée répond `404` par dessein.
 */
function ArchivePage() {
  const { label } = Route.useParams();
  const archive = useQuery(palmaresArchiveQueryOptions(label));
  const unavailable = palmaresArchiveUnavailableMeta();
  const title = palmaresArchiveTitle(label);
  const description = palmaresArchiveDescription(label);

  // La période n'est connue indexable qu'une fois le règlement confirmé par
  // l'API : une semaine non réglée ou un libellé mal formé retombe en `noindex`
  // sans canonique, comme la réponse HTTP 404 du serveur.
  useSeoHead(
    archive.data !== undefined && title !== null && description !== null
      ? publicHead({
          title,
          description,
          path: `${PALMARES_ARCHIVES_PATH}/${label}`,
          origin: currentOrigin(),
        })
      : archive.isError
        ? noindexHead({ title: unavailable.title, description: unavailable.description })
        : null,
  );

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{PALMARES_ARCHIVES.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {palmaresArchiveTitle(label) ?? palmaresArchiveWeekLabel(label)}
        </h1>
        {archive.data ? (
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
            {PALMARES_ARCHIVES.settledPrefix} {palmaresSettledLabel(archive.data.settledAt)}
          </p>
        ) : null}
        <div className="brass-rule mt-5 w-24" />
      </header>

      {archive.isPending ? (
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {PALMARES_ARCHIVES.loadingArchive}
        </p>
      ) : archive.isError ? (
        <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
          <div>
            <h2 className="font-display text-lg text-vellum">{PALMARES_ARCHIVES.notFoundTitle}</h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void archive.refetch()}
              className={outlineButtonClass}
            >
              {PALMARES_ARCHIVES.retry}
            </button>
            <Link to="/archives/palmares" className={outlineButtonClass}>
              {PALMARES_ARCHIVES.back}
            </Link>
          </div>
        </section>
      ) : (
        <ol data-archive-winners className="space-y-3">
          {archive.data.winners.map((winner) => (
            <ArchiveRow key={`${winner.rank}:${winner.player.id}`} winner={winner} label={label} />
          ))}
        </ol>
      )}

      <Link
        to="/archives/palmares"
        className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
      >
        {PALMARES_ARCHIVES.back}
      </Link>
    </section>
  );
}

function ArchiveRow({ winner, label }: { winner: ArchiveWinner; label: string }) {
  const metal = rankMetal(winner.rank);

  return (
    <li className="rounded-sheet border border-veil bg-cabinet-raised px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          {metal !== null ? (
            <PalmaresBadge metal={metal} periodKind="WEEK" periodLabel={label} size={20} />
          ) : null}
          <span className="font-mono text-[13px] tabular-nums text-brass">
            <span className="sr-only">
              {PALMARES_ARCHIVES.rankPrefix} {winner.rank}
            </span>
            <span aria-hidden="true">#{winner.rank}</span>
          </span>
          <PlayerName player={winner.player} />
        </div>
        <p className="font-display text-2xl leading-none tabular-nums text-vellum">
          {palmaresPoints(winner.score)}
        </p>
      </div>

      {winner.cards.length > 0 ? (
        <div className="mt-3 border-t border-veil-strong/50 pt-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55">
            {PALMARES_ARCHIVES.cardsLabel}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {winner.cards.map((card) => (
              <div key={card.cardId ?? `${card.refCode}:${card.rarity}`} className={PLATE_WIDTH}>
                <Card
                  type={card.category}
                  rarity={card.rarity}
                  name={card.nom}
                  score={card.score}
                  refCode={card.refCode}
                  blasonUrl={card.blasonUrl}
                  blasonCredit={card.blasonCredit}
                  variant="compact"
                  badge={card.badge}
                  className={PLATE_WIDTH}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </li>
  );
}

function PlayerName({ player }: { player: ArchiveWinner['player'] }) {
  const className =
    'inline-flex min-h-11 items-center font-display text-lg text-brass transition-colors duration-150 hover:text-brass-pale';

  const pseudo = player.profilePublic ? (
    <Link to="/players/$playerId" params={{ playerId: player.id }} className={className}>
      {player.pseudo}
    </Link>
  ) : (
    <span className={className}>{player.pseudo}</span>
  );

  return <NameWithTitle pseudo={pseudo} title={player.title} />;
}
