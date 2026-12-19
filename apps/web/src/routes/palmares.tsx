import type { PalmaresBadgeKey } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import type { KeyboardEvent } from 'react';
import { useId, useRef } from 'react';
import { outlineButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { CardLink, cardLinkLabel } from '../components/ui/card-link';
import { PalmaresBadge } from '../components/ui/palmares-badge';
import { PlayerName as NameWithTitle } from '../components/ui/player-name';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  PALMARES,
  palmaresCountLabel,
  palmaresDayCountLabel,
  palmaresDayLabel,
  palmaresPoints,
  palmaresThemeConstraintLabel,
  palmaresThemeCountLabel,
  palmaresWeekLabel,
} from '../content/palmares';
import {
  type Palmares,
  type PalmaresCard,
  type PalmaresEntry,
  type PalmaresPeriod,
  type PalmaresTheme,
  palmaresErrorMessage,
  palmaresQueryOptions,
} from '../lib/palmares';
import { useSessionState } from '../lib/session';

const dayFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

const playerNameClass =
  'inline-flex min-h-11 items-center font-display text-lg text-brass transition-colors duration-150 hover:text-brass-pale';

const tabBaseClass =
  'inline-flex min-h-11 items-center rounded-[2px] px-4 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass';

/** L'onglet actif porte le laiton ; les autres restent à l'encre de la salle. */
function tabStateClass(active: boolean): string {
  return active ? 'bg-brass text-cabinet' : 'text-vellum/65 hover:text-brass';
}

/** Les flèches font le tour des onglets ; Home et End vont aux extrémités. */
function nextPeriodFor(key: string, current: PalmaresPeriod): PalmaresPeriod | null {
  switch (key) {
    case 'ArrowRight':
      if (current === 'week') return 'theme';
      if (current === 'theme') return 'day';
      return 'week';
    case 'ArrowLeft':
      if (current === 'week') return 'day';
      if (current === 'theme') return 'week';
      return 'theme';
    case 'Home':
      return 'week';
    case 'End':
      return 'day';
    default:
      return null;
  }
}

function normalizePeriod(value: unknown): PalmaresPeriod {
  if (value === 'day' || value === 'theme') return value;
  return 'week';
}

export const Route = createFileRoute('/palmares')({
  validateSearch: (search: Record<string, unknown>) => ({
    period: normalizePeriod(search.period),
  }),
  component: PalmaresPage,
});

function PalmaresPage() {
  const session = useSessionState();

  return (
    <section className="space-y-10">
      <header>
        <p className="salon-eyebrow">{PALMARES.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {PALMARES.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
      </header>

      {session.status === 'loading' ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {PALMARES.loadingSession}
        </p>
      ) : session.status === 'unavailable' ? (
        <SessionUnavailable onRetry={session.retry} />
      ) : session.status === 'anonymous' ? (
        <Navigate to="/login" />
      ) : (
        <PalmaresBoard />
      )}
    </section>
  );
}

const TABS: readonly { period: PalmaresPeriod; label: string }[] = [
  { period: 'week', label: PALMARES.tabWeek },
  { period: 'theme', label: PALMARES.tabTheme },
  { period: 'day', label: PALMARES.tabDay },
];

/**
 * L'échelle est portée par l'URL (`?period=day`), pas par un état React : la
 * navigation est un `push`, donc le bouton Retour ramène à l'onglet précédent.
 */
function PalmaresBoard() {
  const { period } = Route.useSearch();
  const navigate = useNavigate({ from: '/palmares' });
  const tabRefs = useRef<Record<PalmaresPeriod, HTMLButtonElement | null>>({
    week: null,
    theme: null,
    day: null,
  });
  const baseId = useId();

  const selectPeriod = (next: PalmaresPeriod) => {
    if (next === period) return;
    void navigate({ to: '/palmares', search: { period: next } });
  };

  // Tablist clavier : flèches et Home/End déplacent l'échelle, puis le focus
  // suit l'onglet devenu actif — jamais l'inverse.
  const onTabsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = nextPeriodFor(event.key, period);
    if (next === null) return;
    event.preventDefault();
    selectPeriod(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={PALMARES.tabsLabel}
        onKeyDown={onTabsKeyDown}
        className="flex items-center gap-2 border-b border-veil pb-2"
      >
        {TABS.map((tab) => {
          const tabId = `${baseId}-${tab.period}-tab`;
          const panelId = `${baseId}-${tab.period}-panel`;
          const active = period === tab.period;
          return (
            <button
              key={tab.period}
              type="button"
              role="tab"
              id={tabId}
              ref={(element) => {
                tabRefs.current[tab.period] = element;
              }}
              aria-selected={active}
              aria-controls={panelId}
              tabIndex={active ? 0 : -1}
              onClick={() => selectPeriod(tab.period)}
              className={`${tabBaseClass} ${tabStateClass(active)}`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {TABS.map((tab) => {
        const tabId = `${baseId}-${tab.period}-tab`;
        const panelId = `${baseId}-${tab.period}-panel`;
        const active = period === tab.period;
        return (
          <div
            key={tab.period}
            role="tabpanel"
            id={panelId}
            aria-labelledby={tabId}
            hidden={!active}
          >
            {active ? <PalmaresPeriodPanel period={tab.period} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Une seule requête, montée une seule fois : l'onglet inactif ne charge rien. */
function PalmaresPeriodPanel({ period }: { period: PalmaresPeriod }) {
  const palmaresQuery = useQuery(palmaresQueryOptions(period));

  if (palmaresQuery.isPending) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
        {PALMARES.loading}
      </p>
    );
  }

  if (palmaresQuery.isError) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <p role="alert" className="font-display text-lg text-vellum">
          {palmaresErrorMessage(palmaresQuery.error)}
        </p>
        <button
          type="button"
          onClick={() => void palmaresQuery.refetch()}
          className={outlineButtonClass}
        >
          {PALMARES.retry}
        </button>
      </section>
    );
  }

  if (period === 'week') return <WeekBoard palmares={palmaresQuery.data} />;
  if (period === 'theme') return <ThemeBoard palmares={palmaresQuery.data} />;
  return <DayBoard palmares={palmaresQuery.data} />;
}

type WeekPeriodKind = 'WEEK' | 'THEME';

function WeekBoard({
  palmares,
  periodKind = 'WEEK',
}: {
  palmares: Palmares;
  periodKind?: WeekPeriodKind;
}) {
  if (palmares.items.length === 0) {
    return periodKind === 'THEME' ? (
      <EmptyState title={PALMARES.themeEmptyTitle} description={PALMARES.themeEmptyDescription} />
    ) : (
      <EmptyState title={PALMARES.emptyTitle} description={PALMARES.emptyDescription} />
    );
  }

  const podium = palmares.items.slice(0, 3);
  const countLabel =
    periodKind === 'THEME'
      ? palmaresThemeCountLabel(palmares.total)
      : palmaresCountLabel(palmares.total);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {palmaresWeekLabel(palmares.week, palmares.current)}
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass/80">
          {countLabel}
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {PALMARES.podiumTitle}
        </h2>
        <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {podium.map((entry, index) => (
            <li
              key={entry.tableauId}
              className="rounded-sheet border border-veil bg-cabinet-raised p-4"
            >
              <div className="flex items-center gap-2">
                <PalmaresBadge
                  metal={podiumMetal(index)}
                  periodKind={periodKind}
                  periodLabel={palmares.week}
                  size={22}
                />
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                  {PALMARES.rankPrefix} {entry.rank}
                </p>
              </div>
              <div className="mt-3">
                <PlayerName player={entry.player} className={playerNameClass} />
              </div>
              <p className="mt-1 font-display text-2xl leading-none tabular-nums text-vellum">
                {palmaresPoints(entry.score)}
              </p>
              <p className="mt-1 font-display text-[13px] text-vellum/75">{entry.name}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {PALMARES.weekListTitle}
        </h2>
        {/* L'ordre du DOM est le rang : aucun tri n'est appliqué côté navigateur. */}
        <ol className="rounded-sheet border border-veil bg-cabinet-raised">
          {palmares.items.map((entry) => (
            <PalmaresWeekRow
              key={entry.tableauId}
              entry={entry}
              week={palmares.week}
              periodKind={periodKind}
            />
          ))}
        </ol>
      </section>
    </div>
  );
}

function ThemeBoard({ palmares }: { palmares: Palmares }) {
  if (palmares.theme === null) {
    return (
      <EmptyState
        title={PALMARES.themeUnavailableTitle}
        description={PALMARES.themeUnavailableDescription}
      />
    );
  }

  return (
    <div className="space-y-8">
      <ThemeBanner theme={palmares.theme} />
      <WeekBoard palmares={palmares} periodKind="THEME" />
    </div>
  );
}

function ThemeBanner({ theme }: { theme: PalmaresTheme }) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8"
    >
      <h2 id={titleId} className="font-display text-xl text-vellum">
        {PALMARES.themeTitle}
      </h2>
      <ul
        aria-label={PALMARES.themeBannerLabel}
        className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-lg text-vellum/85"
      >
        {theme.constraints.map((constraint, index) => (
          <li
            key={`${constraint.slot}:${constraint.letters.join('')}`}
            className="flex items-center gap-3"
          >
            {index > 0 ? (
              <span aria-hidden="true" className="text-brass">
                ·
              </span>
            ) : null}
            <span>{palmaresThemeConstraintLabel(constraint)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PalmaresWeekRow({
  entry,
  week,
  periodKind,
}: {
  entry: PalmaresEntry;
  week: string;
  periodKind: WeekPeriodKind;
}) {
  const metal = rankMetal(entry.rank);

  return (
    <li className="border-b border-veil px-4 py-4 last:border-b-0 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          {metal !== null ? (
            <PalmaresBadge metal={metal} periodKind={periodKind} periodLabel={week} size={20} />
          ) : null}
          <span className="font-mono text-[13px] tabular-nums text-brass">
            <span className="sr-only">
              {PALMARES.rankPrefix} {entry.rank}
            </span>
            <span aria-hidden="true">#{entry.rank}</span>
          </span>
          <PlayerName player={entry.player} className={playerNameClass} />
        </div>

        <p className="font-display text-2xl leading-none tabular-nums text-vellum">
          {palmaresPoints(entry.score)}
        </p>
      </div>

      <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="min-w-0 font-display text-[15px] text-vellum/85">{entry.name}</p>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/50">
          {entryDateLabel(entry.createdAt)}
        </p>
      </div>

      {entry.cards.length > 0 ? (
        <div className="mt-3 border-t border-veil-strong/50 pt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">
            {PALMARES.cardsLabel}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {entry.cards.map((card) => (
              <PalmaresPlate
                key={card.cardId ?? `${card.refCode}:${card.rarity}`}
                card={card}
                linked={entry.yours}
              />
            ))}
          </div>
        </div>
      ) : null}
    </li>
  );
}

function DayBoard({ palmares }: { palmares: Palmares }) {
  if (palmares.items.length === 0) {
    return <EmptyState title={PALMARES.dayEmptyTitle} description={PALMARES.dayEmptyDescription} />;
  }

  const day = palmares.day ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {palmaresDayLabel(day)}
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass/80">
          {palmaresDayCountLabel(palmares.total)}
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
          {PALMARES.dayListTitle}
        </h2>
        {/* Tous les joueurs du jour sont rendus, dans l'ordre du serveur. Seul le
            rang 1 porte l'or : c'est le seul que le règlement récompense. */}
        <ol className="rounded-sheet border border-veil bg-cabinet-raised">
          {palmares.items.map((entry) => (
            <li
              key={`${entry.player.id}:${
                entry.card === null
                  ? entry.tableauId
                  : (entry.card.cardId ?? `${entry.card.refCode}:${entry.card.rarity}`)
              }`}
              className="border-b border-veil px-4 py-4 last:border-b-0 md:px-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <div className="flex min-w-0 items-center gap-3">
                  {/* La place du badge est réservée : sans elle, le nom des joueurs
                      non premiers glisserait de 32 px vers la gauche et la liste
                      serait en dents de scie. */}
                  <span className="flex w-5 shrink-0 justify-center">
                    {entry.rank === 1 ? (
                      <PalmaresBadge metal="OR" periodKind="DAY" periodLabel={day} size={20} />
                    ) : null}
                  </span>
                  {/* Le rang de compétition : les ex æquo partagent le même numéro. */}
                  <span className="font-mono text-[13px] tabular-nums text-brass">
                    <span className="sr-only">
                      {PALMARES.rankPrefix} {entry.rank}
                    </span>
                    <span aria-hidden="true">#{entry.rank}</span>
                  </span>
                  <PlayerName player={entry.player} className={playerNameClass} />
                </div>
                <p className="font-display text-2xl leading-none tabular-nums text-vellum">
                  {palmaresPoints(entry.score)}
                </p>
              </div>

              {entry.card !== null ? (
                <div className="mt-3 border-t border-veil-strong/50 pt-3">
                  <PalmaresPlate card={entry.card} linked={entry.yours} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function PlayerName({ player, className }: { player: PalmaresEntry['player']; className: string }) {
  const pseudo = player.profilePublic ? (
    <Link to="/players/$playerId" params={{ playerId: player.id }} className={className}>
      {player.pseudo}
    </Link>
  ) : (
    // Une vitrine privée répond 404 par dessein (`.docs/01-architecture.md` §2.9).
    <span className={className}>{player.pseudo}</span>
  );

  return <NameWithTitle pseudo={pseudo} title={player.title} />;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-sheet border border-veil bg-cabinet-raised p-10 text-center">
      <h2 className="font-display text-xl text-vellum">{title}</h2>
      <p className="mt-2 text-sm text-vellum/65">{description}</p>
    </div>
  );
}

/** Le métal du podium, par position — trois places, trois métaux. */
function podiumMetal(index: number): PalmaresBadgeKey {
  if (index === 0) return 'OR';
  if (index === 1) return 'ARGENT';
  return 'BRONZE';
}

/** Un rang au-delà du podium ne porte aucun badge : la liste le dit par `null`. */
function rankMetal(rank: number): PalmaresBadgeKey | null {
  if (rank === 1) return 'OR';
  if (rank === 2) return 'ARGENT';
  if (rank === 3) return 'BRONZE';
  return null;
}

/** La largeur des planches du Cadastre, appliquée des deux côtés du lien. */
const PLATE_WIDTH = 'w-[120px] shrink-0 md:w-[140px]';

/**
 * La même planche que dans Le Cadastre : `variant="compact"`, 120 px sur mobile
 * et 140 px à partir de `md`, donc **avec son texte** — sous 110 px de large la
 * planche masque son nom et son score (`.plate-optional`, `styles.css`).
 */
function PalmaresPlate({ card, linked }: { card: PalmaresCard; linked: boolean }) {
  const plate = (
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
  );

  // Le Cartel est la salle du propriétaire : `/cards/:id` répond CARD_NOT_VISIBLE
  // sur la carte d'un autre joueur, donc seules nos cartes sont liées. Une carte
  // fusionnée n'a plus d'identifiant : elle s'affiche sans lien.
  if (linked && card.cardId !== null) {
    return (
      <CardLink cardId={card.cardId} label={cardLinkLabel(card.nom)} className={PLATE_WIDTH}>
        {plate}
      </CardLink>
    );
  }

  return <div className={PLATE_WIDTH}>{plate}</div>;
}

function entryDateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dayFormatter.format(date);
}
