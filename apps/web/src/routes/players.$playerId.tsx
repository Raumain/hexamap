import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Navigate, useRouter } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useSeoHead } from '../components/seo-head';
import { outlineButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { PalmaresBadge } from '../components/ui/palmares-badge';
import { ProfileTitle } from '../components/ui/profile-title';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import { PASSPORT_COMMUNE_COEUR } from '../content/passport';
import {
  BADGE_METAL_ORDER,
  badgeMetalLabel,
  bestTableauLinksLabel,
  goldBadgeCount,
  PLAYER_PROFILE,
} from '../content/player-profile';
import { CATEGORY_LABELS } from '../content/tickets';
import {
  type PlayerProfile,
  playerProfileErrorMessage,
  playerProfileQueryOptions,
} from '../lib/player-profile';
import { BRAND_DESCRIPTION, currentOrigin, noindexHead, publicHead } from '../lib/seo';
import { useSessionState } from '../lib/session';

const scoreFormatter = new Intl.NumberFormat('fr-FR');
const multiplierFormatter = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const longDateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** L'ordre des quatre emplacements est le contrat : index = emplacement. */
const TABLEAU_SLOT_ORDER = ['REGION', 'DEPARTEMENT', 'COMMUNE', 'RUE'] as const;

export const Route = createFileRoute('/players/$playerId')({
  component: PlayerProfilePage,
});

function PlayerProfilePage() {
  const { playerId } = Route.useParams();
  const session = useSessionState();

  if (session.status === 'loading') {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/70">
        {PLAYER_PROFILE.loadingSession}
      </p>
    );
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return <PlayerProfileView playerId={playerId} />;
}

function PlayerProfileView({ playerId }: { playerId: string }) {
  const router = useRouter();
  const profileQuery = useQuery(playerProfileQueryOptions(playerId));

  // La vitrine est la seule page dont le titre dépend de la donnée : elle nomme
  // le joueur par son **pseudo**, et rien d'autre. §2.9 interdit d'afficher ici
  // l'adresse électronique, le solde, les cartes verrouillées ou une vitrine
  // privée — le titre n'en porte donc aucun.
  const pseudo = profileQuery.data?.pseudo ?? null;
  // Une vitrine chargée est publique : canonique **auto-référente absolue** et
  // `index, follow`. Une vitrine introuvable ou privée répond `404` côté API
  // (§2.9) : le document ne s'indexe pas et ne désigne aucune originale, dans
  // le même vocabulaire que `RouteSeoHead` pour un chemin inconnu.
  useSeoHead(
    profileQuery.isError
      ? noindexHead({ title: 'La Vitrine — Hexamap' })
      : publicHead({
          title: pseudo === null ? 'La Vitrine — Hexamap' : `La collection de ${pseudo} — Hexamap`,
          description:
            pseudo === null
              ? BRAND_DESCRIPTION
              : `La collection de ${pseudo} sur Hexamap : cartes et tableaux.`,
          path: `/players/${playerId}`,
          origin: currentOrigin(),
        }),
  );

  if (profileQuery.isPending) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/70">
        {PLAYER_PROFILE.loading}
      </p>
    );
  }

  if (profileQuery.isError) {
    return (
      <section className="space-y-5 rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-8">
        <p role="alert" className="font-display text-lg text-vellum">
          {playerProfileErrorMessage(profileQuery.error)}
        </p>
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className={outlineButtonClass}
        >
          {PLAYER_PROFILE.retry}
        </button>
      </section>
    );
  }

  const player = profileQuery.data;
  const friendState = player.friendState;

  return (
    <section className="space-y-10">
      <header>
        <div className="flex items-start justify-between gap-4">
          <p className="salon-eyebrow">{PLAYER_PROFILE.eyebrow}</p>
          <button
            type="button"
            onClick={() => router.history.back()}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/65 transition-colors duration-150 hover:text-brass"
          >
            <span aria-hidden="true">←</span> {PLAYER_PROFILE.back}
          </button>
        </div>

        <fieldset
          className="profile-card profile-frame mt-4 min-w-0 p-5 md:p-6"
          data-profile-card
          data-frame={player.frame ?? undefined}
          aria-label={PLAYER_PROFILE.identityCardLabel}
        >
          <div className="profile-card-layout">
            <span className="profile-card-crest" aria-hidden="true">
              {profileInitial(player.displayName)}
            </span>
            <div className="profile-card-identity">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="min-w-0 break-words font-display text-3xl font-semibold tracking-tight text-vellum sm:text-4xl md:text-5xl">
                  {player.displayName}
                </h1>
                {player.title ? <ProfileTitle title={player.title} /> : null}
              </div>
              <div className="brass-rule mt-5 w-24" />
              <p className="mt-4 font-mono text-[10px] tabular-nums uppercase tracking-[0.18em] text-vellum/70">
                {PLAYER_PROFILE.memberSinceLabel} {memberSinceLabel(player.memberSince)}
              </p>
              <PlayerStats
                cardsOwned={player.cardsOwned}
                goldBadges={goldBadgeCount(player.badges)}
                communeCoeur={player.communeCoeur}
              />
            </div>
            {player.bio ? (
              <p className="profile-card-bio max-w-[68ch] break-words font-display text-sm leading-relaxed text-vellum/85 sm:text-base">
                {player.bio}
              </p>
            ) : null}
          </div>
        </fieldset>
      </header>

      <PinnedCardsSheet player={player} />

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <CountersSheet player={player} />
        <CompletenessSheet player={player} />
      </div>

      <BestTableauSheet player={player} />

      <BadgesSheet player={player} />

      {friendState !== null && friendState !== 'SELF' ? (
        <FriendControl state={friendState} />
      ) : null}
    </section>
  );
}

function PlayerStats({
  cardsOwned,
  goldBadges,
  communeCoeur,
}: {
  cardsOwned: number;
  goldBadges: number;
  communeCoeur: { nom: string } | null;
}) {
  return (
    <dl className="mt-5 grid grid-cols-2 gap-2 sm:gap-3">
      <div className="min-w-0 rounded-sheet border border-veil bg-cabinet-sunk/30 p-3">
        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
          {PLAYER_PROFILE.cardsOwnedLabel}
        </dt>
        <dd className="mt-1 break-words font-display text-2xl tabular-nums text-vellum">
          {scoreFormatter.format(cardsOwned)}
        </dd>
      </div>
      <div className="min-w-0 rounded-sheet border border-veil bg-cabinet-sunk/30 p-3">
        <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
          {PLAYER_PROFILE.goldBadgesLabel}
        </dt>
        <dd className="mt-1 break-words font-display text-2xl tabular-nums text-vellum">
          {scoreFormatter.format(goldBadges)}
        </dd>
      </div>
      {communeCoeur ? (
        <div className="col-span-2 min-w-0 rounded-sheet border border-veil bg-cabinet-sunk/30 p-3">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
            {PASSPORT_COMMUNE_COEUR.vitrineLabel}
          </dt>
          <dd className="mt-1 break-words font-display text-lg text-vellum">{communeCoeur.nom}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** Initiale du pseudo pour le sceau de la carte d'identité (ornement). */
function profileInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toLocaleUpperCase('fr-FR') : '·';
}

function memberSinceLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : longDateFormatter.format(date);
}

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-sheet border border-veil bg-cabinet-raised p-6 md:p-7">
      <h2 className="font-display text-xl text-vellum">{title}</h2>
      {children}
    </section>
  );
}

function Counter({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-sheet border border-veil bg-cabinet-raised p-4 md:p-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">{label}</p>
      <p className="mt-2 font-display text-3xl tabular-nums text-vellum">
        {scoreFormatter.format(value)}
      </p>
    </div>
  );
}

function CountersSheet({ player }: { player: PlayerProfile }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Counter label={PLAYER_PROFILE.listingsLabel} value={player.openListings} />
      <Counter label={PLAYER_PROFILE.friendsLabel} value={player.friendCount} />
    </div>
  );
}

function CompletenessSheet({ player }: { player: PlayerProfile }) {
  return (
    <Sheet title={PLAYER_PROFILE.completenessTitle}>
      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
        {PLAYER_PROFILE.cardsLabel} · {scoreFormatter.format(player.cardsOwned)}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {player.completeness.map((entry) => (
          <div key={entry.category} className="rounded-[2px] border border-veil-strong/60 p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-vellum/60">
              {CATEGORY_LABELS[entry.category]}
            </p>
            <p className="mt-1 font-display text-lg tabular-nums text-vellum">
              {scoreFormatter.format(entry.owned)}
              <span className="text-vellum/45"> / {scoreFormatter.format(entry.total)}</span>
            </p>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function BestTableauSheet({ player }: { player: PlayerProfile }) {
  const best = player.bestTableau;

  return (
    <Sheet title={PLAYER_PROFILE.bestTableauTitle}>
      {best === null ? (
        <p className="mt-4 font-display italic text-vellum/60">{PLAYER_PROFILE.bestTableauEmpty}</p>
      ) : (
        <div className="mt-5 space-y-5">
          <div className="space-y-2">
            <p className="font-display text-lg text-vellum">{best.name}</p>
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-display text-3xl tabular-nums text-brass">
                {scoreFormatter.format(best.score)}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
                {PLAYER_PROFILE.pts}
              </span>
              <span className="font-mono text-[12px] tabular-nums text-vellum/70">
                ×{multiplierFormatter.format(best.multiplier)}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
                {bestTableauLinksLabel(best.links)}
              </span>
            </p>
          </div>

          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
            {PLAYER_PROFILE.bestTableauCardsLabel}
          </p>

          <ol className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {TABLEAU_SLOT_ORDER.map((category, index) => {
              const slot = best.slots[index] ?? null;
              return (
                <li key={category}>
                  {slot === null ? (
                    <div className="flex aspect-[5/7] w-full flex-col items-center justify-center gap-2 rounded-[2px] border border-dashed border-veil-strong/70 bg-cabinet-sunk/30 p-3 text-center">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/60">
                        {CATEGORY_LABELS[category]}
                      </span>
                      <span className="font-display text-[11px] italic leading-snug text-vellum/45">
                        {PLAYER_PROFILE.bestTableauSlotEmpty}
                      </span>
                    </div>
                  ) : (
                    <Card
                      type={slot.category}
                      rarity={slot.rarity}
                      name={slot.nom}
                      score={slot.score}
                      refCode={slot.refCode}
                      blasonUrl={slot.blasonUrl}
                      variant="compact"
                      badge={slot.badge}
                      className="w-full"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Sheet>
  );
}

function PinnedCardsSheet({ player }: { player: PlayerProfile }) {
  if (player.pins.length === 0) return null;

  return (
    <Sheet title={PLAYER_PROFILE.pinnedCardsTitle}>
      <ul
        aria-label={PLAYER_PROFILE.pinnedCardsAriaLabel}
        className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5"
      >
        {player.pins.map((pin) => (
          <li key={pin.userCardId} className="min-w-0">
            <Card
              type={pin.category}
              rarity={pin.rarity}
              name={pin.nom}
              score={pin.score}
              refCode={pin.refCode}
              blasonUrl={pin.blasonUrl ?? undefined}
              blasonCredit={pin.blasonCredit ?? undefined}
              variant="compact"
              className="w-full"
            />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/**
 * Les badges sont publics par contrat (`.docs/02-database.md` §4.13) : la salle
 * les nomme, et n'ajoute jamais une adresse, un solde ou un état de verrou.
 */
function BadgesSheet({ player }: { player: PlayerProfile }) {
  return (
    <Sheet title={PLAYER_PROFILE.badgesTitle}>
      {player.badges.length === 0 ? (
        <p className="mt-4 font-display italic text-vellum/60">{PLAYER_PROFILE.badgesEmpty}</p>
      ) : (
        <div className="mt-5 space-y-5">
          {BADGE_METAL_ORDER.map((metal) => {
            const badges = player.badges.filter((badge) => badge.key === metal);
            if (badges.length === 0) return null;

            return (
              <div key={metal} className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/65">
                  {badgeMetalLabel(metal)} · {badges.length}
                </p>
                <ul className="space-y-2">
                  {badges.map((badge) => (
                    <li
                      key={`${badge.periodKind}:${badge.periodLabel}`}
                      className="flex items-center gap-3"
                    >
                      <PalmaresBadge
                        metal={badge.key}
                        periodKind={badge.periodKind}
                        periodLabel={badge.periodLabel}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-vellum">
                        {badgeMetalLabel(badge.key)} · {badge.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

function friendActionLabel(state: NonNullable<PlayerProfile['friendState']>): string {
  switch (state) {
    case 'PENDING_SENT':
      return PLAYER_PROFILE.friendPending;
    case 'PENDING_RECEIVED':
      return PLAYER_PROFILE.friendAccept;
    case 'FRIENDS':
      return PLAYER_PROFILE.friendFriends;
    default:
      return PLAYER_PROFILE.friendAdd;
  }
}

function FriendControl({ state }: { state: NonNullable<PlayerProfile['friendState']> }) {
  // Les routes d'amitié appartiennent à la phase 28 : le contrôle est nommé mais reste désarmé.
  return (
    <div>
      <button
        type="button"
        disabled
        title={PLAYER_PROFILE.friendUnavailable}
        className={outlineButtonClass}
      >
        {friendActionLabel(state)}
      </button>
    </div>
  );
}
