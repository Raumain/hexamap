import {
  isNotificationKind,
  NOTIFICATION_FAMILIES,
  type NotificationFamily,
  RARITY_LABELS,
  type Rarity,
} from '@hexamap/shared';
import {
  type InfiniteData,
  type UseInfiniteQueryResult,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { createFileRoute, Link, Navigate } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { FormError } from '../components/form-error';
import { TradeOffersPanel } from '../components/trade/trade-offers-panel';
import { PlayerNameInText } from '../components/ui/player-name';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { GUICHIET } from '../content/guichet';
import {
  markAllRead,
  markRead,
  type NotificationItem,
  type NotificationsFilter,
  type NotificationsPage,
  notificationsErrorMessage,
  notificationsInfiniteQueryOptions,
  notificationsQueryKey,
  unreadQueryKey,
} from '../lib/notifications';
import { useSessionState } from '../lib/session';

const PRIMARY_ACTION =
  'inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-brass-deep bg-brass px-4 font-mono text-xs uppercase tracking-[0.16em] text-cabinet shadow-brass transition-colors duration-150 hover:bg-brass-pale focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_ACTION =
  'inline-flex min-h-[44px] items-center justify-center rounded-[2px] border border-veil px-3 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 transition-colors duration-150 hover:border-brass/40 hover:text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60 disabled:cursor-not-allowed disabled:opacity-60';

const CHIP =
  'inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[2px] border px-3 font-mono text-xs uppercase tracking-[0.14em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/60';

const CHIP_ON = 'border-brass-deep bg-brass text-cabinet';
const CHIP_OFF = 'border-veil text-vellum/70 hover:border-brass/40 hover:text-brass';

const DAY_MS = 24 * 60 * 60 * 1000;

interface Notice {
  tone: 'success' | 'error';
  message: string;
}

type GuichetFilter = 'all' | 'unread' | NotificationFamily;

type BucketKey = 'today' | 'week' | 'older';

const BUCKET_ORDER: readonly BucketKey[] = ['today', 'week', 'older'];

/** Ce que la salle reçoit de `useInfiniteQuery` : la forme est passée telle quelle aux vues. */
type NotificationsQuery = UseInfiniteQueryResult<InfiniteData<NotificationsPage, unknown>>;

export const Route = createFileRoute('/guichet')({
  component: GuichetPage,
});

function GuichetPage() {
  const session = useSessionState();

  return (
    <section className="space-y-10">
      <header>
        <h1 className="mt-3 font-display text-4xl tracking-tight text-vellum md:text-5xl">
          {GUICHIET.title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-vellum/70">{GUICHIET.subtitle}</p>
        <div className="brass-rule mt-5 w-24" />
      </header>

      {session.status === 'loading' ? (
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
          {GUICHIET.loadingSession}
        </p>
      ) : session.status === 'unavailable' ? (
        <SessionUnavailable onRetry={session.retry} />
      ) : session.status === 'anonymous' ? (
        <Navigate to="/login" />
      ) : (
        <GuichetBody />
      )}
    </section>
  );
}

function GuichetBody() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [filter, setFilter] = useState<GuichetFilter>('all');

  const notificationsQuery = useInfiniteQuery(
    notificationsInfiniteQueryOptions(toServerFilter(filter)),
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: notificationsQueryKey });
    void queryClient.invalidateQueries({ queryKey: unreadQueryKey });
  };

  const readMutation = useMutation({
    mutationFn: markRead,
    onSuccess: () => setNotice({ tone: 'success', message: GUICHIET.feedback.markedOne }),
    onError: (error) => setNotice({ tone: 'error', message: notificationsErrorMessage(error) }),
    onSettled: invalidate,
  });

  const readAllMutation = useMutation({
    mutationFn: markAllRead,
    onSuccess: (result) =>
      setNotice({ tone: 'success', message: GUICHIET.markAllDone(result.marked) }),
    onError: (error) => setNotice({ tone: 'error', message: notificationsErrorMessage(error) }),
    onSettled: invalidate,
  });

  const pages = notificationsQuery.data?.pages ?? [];
  // Le compteur vient du serveur, la page la plus récente est en tête : chaque
  // page porte le compte de son instant de lecture, donc la première est la plus
  // fraîche. Il n'est jamais recalculé depuis les lignes affichées.
  const unread = pages.length === 0 ? 0 : (pages[0]?.unread ?? 0);
  const busy = readMutation.isPending || readAllMutation.isPending;
  // Le panneau des offres reste dans sa famille : sous `Tout` ou `Non lues`, il
  // doublait les avis de troc et alourdissait la salle sans rien apprendre.
  const showTradeOffers = filter === 'TRADE';
  const hasItems = pageItems(notificationsQuery).length > 0;

  return (
    <div className="space-y-8">
      <GuichetCounter unread={unread} busy={busy} onMarkAll={() => readAllMutation.mutate()} />
      <NoticeLine notice={notice} />
      {showTradeOffers ? <TradeOffersPanel /> : null}
      {filter !== 'all' || hasItems ? (
        <FilterBar filter={filter} unread={unread} onChange={setFilter} />
      ) : null}
      <NotificationsArea
        query={notificationsQuery}
        filter={filter}
        busy={busy}
        onMarkRead={(id) => readMutation.mutate(id)}
      />
    </div>
  );
}

/** Le serveur filtre : les lignes rendues sont déjà celles du filtre courant. */
function pageItems(query: NotificationsQuery): NotificationItem[] {
  return (query.data?.pages ?? []).flatMap((page) => page.items);
}

/** Compteur de la salle et geste global : l'unique action de masse du Guichet. */
function GuichetCounter({
  unread,
  busy,
  onMarkAll,
}: {
  unread: number;
  busy: boolean;
  onMarkAll: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/55">
        {unread === 0 ? GUICHIET.bell.announce(0) : `${unread} ${GUICHIET.unreadSuffix(unread)}`}
      </p>
      {unread > 0 ? (
        <button type="button" disabled={busy} onClick={onMarkAll} className={PRIMARY_ACTION}>
          {GUICHIET.markAll}
        </button>
      ) : null}
    </div>
  );
}

/** Retour d'action : une seule ligne, sa couleur porte le ton du verdict. */
function NoticeLine({ notice }: { notice: Notice | null }) {
  const tone = notice?.tone === 'error' ? 'text-oxide-text' : 'text-brass';

  return (
    <p
      aria-live="polite"
      className={`min-h-[18px] font-mono text-[11px] uppercase tracking-[0.14em] ${tone}`}
    >
      {notice?.message ?? ''}
    </p>
  );
}

/** Annonce polie : le changement de filtre n'est jamais silencieux pour un lecteur d'écran. */
function liveMessageOf(filter: GuichetFilter, count: number): string {
  if (count > 0) return GUICHIET.countLabel(count);
  if (filter === 'all') return GUICHIET.emptyTitle;
  const label = filter === 'unread' ? GUICHIET.filters.unread : GUICHIET.families[filter];
  return GUICHIET.emptyFilter.announce(label);
}

/** Les branches de la liste : chargement, erreur, état vide, seaux, pagination. */
function NotificationsArea({
  query,
  filter,
  busy,
  onMarkRead,
}: {
  query: NotificationsQuery;
  filter: GuichetFilter;
  busy: boolean;
  onMarkRead: (id: string) => void;
}) {
  const items = pageItems(query);
  const buckets = bucketByDate(items, new Date());
  // `keepPreviousData` maintient la page précédente : le changement de filtre
  // n'affiche plus la ligne de chargement, il se signale par une baisse
  // d'opacité, sans déplacer un seul pixel.
  const refreshing = query.isFetching && !query.isPending;
  const listTone = refreshing ? 'opacity-60' : 'opacity-100';

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {query.isPending || query.isError ? '' : liveMessageOf(filter, items.length)}
      </p>

      {/*
        Hauteur réservée : un résultat filtré très court ne peut pas effondrer le
        document, donc le défilement n'est jamais recalé par le navigateur. Le
        bloc reste un flux normal (aucun positionnement absolu), il grandit avec
        son contenu.
      */}
      <div
        className={`min-h-[50vh] space-y-6 transition-opacity duration-200 ${listTone}`}
        aria-busy={refreshing}
      >
        {query.isPending ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/60">
            {GUICHIET.loading}
          </p>
        ) : query.isError ? (
          <div className="space-y-4 rounded-sheet border border-oxide/40 bg-cabinet-raised p-6">
            <FormError message={notificationsErrorMessage(query.error)} />
            <button type="button" onClick={() => void query.refetch()} className={SECONDARY_ACTION}>
              {GUICHIET.retry}
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState filter={filter} />
        ) : (
          <div className="space-y-6">
            {buckets.map((bucket) => (
              <Bucket
                key={bucket.key}
                title={GUICHIET.buckets[bucket.key]}
                count={bucket.items.length}
              >
                {bucket.items.map((item) => (
                  <NotificationRow key={item.id} item={item} busy={busy} onMarkRead={onMarkRead} />
                ))}
              </Bucket>
            ))}
          </div>
        )}

        {!query.isPending && !query.isError && query.hasNextPage ? (
          <button
            type="button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
            className={SECONDARY_ACTION}
          >
            {GUICHIET.showMore}
          </button>
        ) : null}
      </div>
    </>
  );
}

/** `all` vide rend l'état vide complet : seul un filtre a son propre message. */
function EmptyState({ filter }: { filter: GuichetFilter }) {
  if (filter !== 'all') {
    return (
      <section className="rounded-[2px] border border-veil bg-cabinet-raised/60 p-4">
        <p className="text-sm leading-relaxed text-vellum/60">{emptyFilterLabel(filter)}</p>
      </section>
    );
  }

  return (
    <section className="rounded-sheet border border-veil bg-cabinet-raised p-6">
      <h2 className="font-display text-lg text-vellum">{GUICHIET.emptyTitle}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/60">
        {GUICHIET.emptyBody}
      </p>
    </section>
  );
}

function FilterBar({
  filter,
  unread,
  onChange,
}: {
  filter: GuichetFilter;
  unread: number;
  onChange: (next: GuichetFilter) => void;
}) {
  const unreadLabel =
    unread > 0 ? `${GUICHIET.filters.unread} (${unread})` : GUICHIET.filters.unread;

  return (
    <fieldset
      aria-label={GUICHIET.filters.label}
      className="m-0 -mx-4 flex min-w-0 flex-nowrap gap-2 overflow-x-auto border-0 px-4 pb-3 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
    >
      <FilterChip active={filter === 'all'} onClick={() => onChange('all')}>
        {GUICHIET.filters.all}
      </FilterChip>
      <FilterChip active={filter === 'unread'} onClick={() => onChange('unread')}>
        {unreadLabel}
      </FilterChip>
      {NOTIFICATION_FAMILIES.map((family) => (
        <FilterChip key={family} active={filter === family} onClick={() => onChange(family)}>
          {GUICHIET.families[family]}
        </FilterChip>
      ))}
    </fieldset>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
    >
      {children}
    </button>
  );
}

function Bucket({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="rounded-sheet border border-veil bg-cabinet-raised p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg text-vellum">{title}</h2>
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
          {GUICHIET.countLabel(count)}
        </span>
      </div>
      <ul className="mt-4 space-y-2">{children}</ul>
    </section>
  );
}

function NotificationRow({
  item,
  busy,
  onMarkRead,
}: {
  item: NotificationItem;
  busy: boolean;
  onMarkRead: (id: string) => void;
}) {
  const unread = item.readAt === null;
  const playerId = stringField(item.payload, 'playerId');
  const issueUrl =
    item.kind === 'FEEDBACK_ISSUE' ? safeGithubUrl(stringField(item.payload, 'url')) : null;

  return (
    <li
      data-unread={unread ? 'true' : 'false'}
      className={`flex flex-col gap-3 rounded-[2px] border-y border-r border-l-2 bg-cabinet-sunk/40 p-3 sm:flex-row sm:items-center sm:justify-between ${
        unread ? 'border-veil border-l-brass' : 'border-veil border-l-veil'
      }`}
    >
      <div className="min-w-0 space-y-1">
        <p className="flex items-start gap-2 text-[14px] leading-snug text-vellum">
          {unread ? (
            <span
              aria-hidden="true"
              className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-brass"
            />
          ) : null}
          <span className="min-w-0">
            <NotificationDescription item={item} />
          </span>
        </p>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/65">
          <time dateTime={item.createdAt}>{formatWhen(item.createdAt)}</time>
          {' · '}
          {unread ? GUICHIET.unreadLabel : GUICHIET.readLabel}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {item.kind === 'WISHLIST_MATCH' ? (
          <Link to="/market" className={SECONDARY_ACTION}>
            {GUICHIET.actions.viewMarket}
          </Link>
        ) : null}
        {issueUrl ? (
          <a href={issueUrl} target="_blank" rel="noopener noreferrer" className={SECONDARY_ACTION}>
            {GUICHIET.actions.viewIssue}
          </a>
        ) : null}
        {playerId ? (
          <Link
            to="/players/$playerId"
            params={{ playerId }}
            className={SECONDARY_ACTION}
            aria-label={`${GUICHIET.actions.viewPlayer} — ${stringField(item.payload, 'pseudo') ?? GUICHIET.unknownPseudo}`}
          >
            {GUICHIET.actions.viewPlayer}
          </Link>
        ) : null}
        {unread ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onMarkRead(item.id)}
            aria-label={`${GUICHIET.actions.markRead} — ${describeNotification(item)}`}
            className={SECONDARY_ACTION}
          >
            {GUICHIET.actions.markRead}
          </button>
        ) : null}
      </div>
    </li>
  );
}

interface BucketGroup {
  key: BucketKey;
  items: NotificationItem[];
}

/** Traduit le filtre de la salle en paramètres serveur : le serveur recoupe, pas le client. */
function toServerFilter(filter: GuichetFilter): NotificationsFilter {
  if (filter === 'unread') return { unread: true };
  if (filter === 'all') return {};
  return { family: filter };
}

/** L'ordre reçu est déjà du plus récent au plus ancien ; le seau le conserve. */
function bucketByDate(items: readonly NotificationItem[], now: Date): BucketGroup[] {
  const groups: BucketGroup[] = BUCKET_ORDER.map((key) => ({ key, items: [] }));
  const byKey = new Map<BucketKey, BucketGroup>(groups.map((group) => [group.key, group]));

  for (const item of items) {
    byKey.get(bucketOf(item.createdAt, now))?.items.push(item);
  }

  return groups.filter((group) => group.items.length > 0);
}

/** Minuit local du jour courant : le seau `today` suit le calendrier, pas 24 h glissantes. */
function bucketOf(iso: string, now: Date): BucketKey {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'older';

  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= midnight) return 'today';
  if (midnight - date.getTime() <= 7 * DAY_MS) return 'week';
  return 'older';
}

/** `all` vide rend l'état vide complet : seul un filtre a son propre message. */
function emptyFilterLabel(filter: Exclude<GuichetFilter, 'all'>): string {
  return filter === 'unread'
    ? GUICHIET.emptyFilter.unread
    : GUICHIET.emptyFilter.family(GUICHIET.families[filter]);
}

/** Une clé absente ou d'un type inattendu ne fait jamais échouer le rendu. */
function stringField(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

const GITHUB_ISSUE_PREFIX = 'https://github.com/';

/** Seule une URL GitHub d'issue devient un lien cliquable ; tout le reste est ignoré. */
function safeGithubUrl(url: string | null): string | null {
  return url?.startsWith(GITHUB_ISSUE_PREFIX) ? url : null;
}

function numberField(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** La rareté d'une charge utile non fiable ne devient un libellé que connue. */
function rarityLabelOf(value: unknown): string | null {
  if (typeof value !== 'string' || !Object.hasOwn(RARITY_LABELS, value)) return null;
  return RARITY_LABELS[value as Rarity];
}

/**
 * Le texte d'un avis. Quand il nomme un joueur, le titre de profil se pose juste
 * après le pseudo ; un avis sans nom (vente, médaille) garde sa phrase entière.
 */
function NotificationDescription({ item }: { item: NotificationItem }) {
  const pseudo = stringField(item.payload, 'pseudo');

  if (pseudo === null) {
    return <>{describeNotification(item)}</>;
  }

  return (
    <PlayerNameInText
      render={() => describeNotification(item)}
      pseudo={pseudo}
      title={stringField(item.payload, 'title')}
    />
  );
}

/**
 * Les `MARKET_*` nomment désormais la carte vendue et sa rareté : la charge utile
 * porte `cardName` et `rarity`, tous deux facultatifs et jamais crus sur parole.
 */
function describeNotification(item: NotificationItem): string {
  const { payload } = item;
  if (!isNotificationKind(item.kind)) {
    return GUICHIET.descriptions.unknown;
  }

  switch (item.kind) {
    case 'FRIEND_REQUEST':
      return GUICHIET.descriptions.FRIEND_REQUEST(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
      );
    case 'FRIEND_ACCEPTED':
      return GUICHIET.descriptions.FRIEND_ACCEPTED(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
      );
    case 'ACHIEVEMENT':
      return GUICHIET.descriptions.ACHIEVEMENT(
        stringField(payload, 'label') ?? GUICHIET.unknownLabel,
        numberField(payload, 'payout'),
      );
    case 'MARKET_SOLD':
      return GUICHIET.descriptions.MARKET_SOLD(
        numberField(payload, 'price'),
        stringField(payload, 'buyerPseudo'),
        stringField(payload, 'cardName'),
        rarityLabelOf(payload.rarity),
      );
    case 'MARKET_BOUGHT':
      return GUICHIET.descriptions.MARKET_BOUGHT(
        numberField(payload, 'price'),
        stringField(payload, 'sellerPseudo'),
        stringField(payload, 'cardName'),
        rarityLabelOf(payload.rarity),
      );
    case 'WISHLIST_MATCH':
      return GUICHIET.descriptions.WISHLIST_MATCH(
        stringField(payload, 'cardName'),
        rarityLabelOf(payload.rarity),
        numberField(payload, 'price'),
        stringField(payload, 'sellerPseudo'),
      );
    case 'TRADE_OFFER':
      return GUICHIET.descriptions.TRADE_OFFER(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
      );
    case 'TRADE_ACCEPTED':
      return GUICHIET.descriptions.TRADE_ACCEPTED;
    case 'TRADE_DECLINED':
      return payload.withdrawn === true
        ? GUICHIET.descriptions.TRADE_WITHDRAWN
        : GUICHIET.descriptions.TRADE_DECLINED;
    case 'TRADE_EXPIRED':
      return GUICHIET.descriptions.TRADE_EXPIRED;
    case 'DUEL_RECEIVED':
      return GUICHIET.descriptions.DUEL_RECEIVED(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
      );
    case 'REFERRAL_REWARDED':
      return GUICHIET.descriptions.REFERRAL_REWARDED(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
        numberField(payload, 'ecus') ?? 0,
        numberField(payload, 'bonusCharges') ?? 0,
      );
    case 'DAILY_REWARD':
      return GUICHIET.descriptions.DAILY_REWARD(
        stringField(payload, 'reward'),
        numberField(payload, 'ecus'),
        numberField(payload, 'bonusCharges'),
      );
    case 'COMPLETION_REWARD':
      return GUICHIET.descriptions.COMPLETION_REWARD(
        stringField(payload, 'kind'),
        stringField(payload, 'nom'),
        numberField(payload, 'ecus'),
        numberField(payload, 'palier'),
      );
    case 'REFERRAL_MILESTONE':
      return GUICHIET.descriptions.REFERRAL_MILESTONE(
        stringField(payload, 'pseudo') ?? GUICHIET.unknownPseudo,
        stringField(payload, 'label') ?? GUICHIET.unknownMilestone,
        numberField(payload, 'ecus'),
        numberField(payload, 'bonusCharges'),
      );
    case 'FEEDBACK_ISSUE': {
      const url = stringField(payload, 'url');
      return GUICHIET.descriptions.FEEDBACK_ISSUE(safeGithubUrl(url) !== null);
    }
    default:
      return GUICHIET.descriptions.unknown;
  }
}

/** Date relative courte, absolue au-delà d'une semaine. */
function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const minutes = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (minutes < 1) return GUICHIET.when.now;
  if (minutes < 60) return GUICHIET.when.minutes(minutes);

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return GUICHIET.when.hours(hours);

  const days = Math.floor(hours / 24);
  if (days < 7) return GUICHIET.when.days(days);

  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(date);
}
