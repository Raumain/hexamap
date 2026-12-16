import {
  isFrameUnlocked,
  type PinnedCard,
  PROFILE_FRAMES,
  type ProfileFrameKey,
  PSEUDO_MAX_LENGTH,
  pseudoErrorMessage,
  validatePseudo,
} from '@hexamap/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useRouter } from '@tanstack/react-router';
import { type ReactNode, useCallback, useId, useMemo, useState } from 'react';
import { AccountSection, RevealSoundToggle } from '../components/account/account-section';
import { ReferralSection } from '../components/account/referral-section';
import { ReleaseNotesSection } from '../components/account/release-notes-section';
import { SecretsSection } from '../components/account/secrets-section';
import { Button } from '../components/button';
import { CollectionFiltersPanel } from '../components/collection/collection-filters';
import { FormError } from '../components/form-error';
import { PushOptin } from '../components/push/push-optin';
import { TextField } from '../components/text-field';
import { outlineButtonClass } from '../components/ui/button-classes';
import { Card } from '../components/ui/Card';
import { PalmaresBadge } from '../components/ui/palmares-badge';
import { PlayerName } from '../components/ui/player-name';
import { SessionUnavailable } from '../components/ui/session-unavailable';
import {
  ACCOUNT_BIO_MAX_LENGTH,
  ACCOUNT_PASSWORD_MIN_LENGTH,
  ACCOUNT_ROOM,
  PIN_MAX,
} from '../content/account';
import { PASSPORT_COMMUNE_COEUR } from '../content/passport';
import { BADGE_METAL_ORDER, badgeKindLabel, badgeMetalLabel } from '../content/player-profile';
import { PUSH_ROOM } from '../content/push';
import {
  type AccountProfile,
  accountCapabilitiesQueryOptions,
  accountErrorMessageOf,
  accountProfileQueryKey,
  accountProfileQueryOptions,
  changePassword,
  deleteAccount,
  requestEmailChange,
  saveAccountProfile,
  setAccountCommuneCoeur,
  setAccountFrame,
  setAccountPins,
  updatePseudo,
} from '../lib/account';
import type { SessionUser } from '../lib/auth';
import { type CollectionCard, collectionQueryOptions } from '../lib/collection';
import {
  type CollectionFilters,
  EMPTY_COLLECTION_FILTERS,
  filterCollectionCards,
} from '../lib/collection-search';
import {
  type CommuneCoeur,
  passportCommuneSearchQueryOptions,
  passportErrorMessage,
} from '../lib/passport';
import { playerProfileErrorMessage, playerProfileQueryOptions } from '../lib/player-profile';
import { useInvalidateSession, useSessionState } from '../lib/session';

export const Route = createFileRoute('/compte')({
  component: AccountPage,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Notice {
  readonly tone: 'success' | 'error';
  readonly message: string;
}

function AccountPage() {
  const session = useSessionState();

  if (session.status === 'loading') {
    return <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.loadingSession}</p>;
  }

  if (session.status === 'unavailable') {
    return <SessionUnavailable onRetry={session.retry} />;
  }

  if (session.status === 'anonymous') {
    return <Navigate to="/login" />;
  }

  return <AccountRoom user={session.user} />;
}

/**
 * Le corps de la salle, monté seulement une fois la session établie : la lecture
 * des capacités est un hook, et un hook ne se place jamais après un retour
 * anticipé.
 */
function AccountRoom({ user }: { user: SessionUser }) {
  const pseudo = user.pseudo ?? user.name;
  // La confirmation demande le pseudo **de la base**, jamais le repli `name` :
  // le serveur compare à `user.pseudo`, et un pseudo absent ne peut pas être
  // recopié.
  const confirmationPseudo = user.pseudo ?? '';
  const capabilities = useQuery(accountCapabilitiesQueryOptions());
  const profileQuery = useQuery(accountProfileQueryOptions());
  const deletionOpen = capabilities.data?.deletion === true;

  return (
    <section>
      <header>
        <p className="salon-eyebrow">{ACCOUNT_ROOM.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {ACCOUNT_ROOM.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {ACCOUNT_ROOM.subtitle}
        </p>
      </header>

      <div className="mt-8 space-y-6">
        <IdentitySection
          currentPseudo={pseudo}
          title={profileQuery.data?.title ?? null}
          userId={user.id}
        />
        <ProfileSection />
        <EmailSection user={user} />
        <PasswordSection />
        <FrameSection />
        <PinsSection />
        <CommuneCoeurSection />
        <AccountSection
          title={ACCOUNT_ROOM.preferences.title}
          description={ACCOUNT_ROOM.preferences.description}
        >
          <RevealSoundToggle />
        </AccountSection>
        <BadgesSection userId={user.id} />
        <SecretsSection userId={user.id} />
        <ReferralSection />
        <AccountSection title={PUSH_ROOM.title} description={PUSH_ROOM.description}>
          <PushOptin />
        </AccountSection>
        <ReleaseNotesSection />
        <ExportSection />
        {deletionOpen && confirmationPseudo.length > 0 ? (
          <DangerSection pseudo={confirmationPseudo} />
        ) : (
          <p className="px-1 font-mono text-[11px] leading-relaxed text-vellum/55">
            {ACCOUNT_ROOM.danger.closed}
          </p>
        )}
      </div>
    </section>
  );
}

function CurrentValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-[2px] border border-veil/70 bg-cabinet-sunk px-3 py-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/55">{label}</p>
      <p className="mt-1 break-words text-[15px] text-vellum">{value}</p>
    </div>
  );
}

/** Les messages sont annoncés : `alert` pour un refus, `status` pour un succès. */
function NoticeLine({ notice }: { notice: Notice | null }) {
  if (!notice) return null;

  if (notice.tone === 'error') {
    return <FormError message={notice.message} />;
  }

  return (
    <p
      role="status"
      aria-live="polite"
      className="rounded-[2px] border border-verdigris/45 bg-verdigris/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-verdigris"
    >
      {notice.message}
    </p>
  );
}

function IdentitySection({
  currentPseudo,
  title,
  userId,
}: {
  currentPseudo: string;
  title: string | null;
  userId: string;
}) {
  const [value, setValue] = useState(currentPseudo);
  const [notice, setNotice] = useState<Notice | null>(null);
  const invalidateSession = useInvalidateSession();

  const validation = validatePseudo(value);
  const unchanged = value.trim() === currentPseudo;
  const liveError =
    value.trim().length > 0 && !validation.ok ? pseudoErrorMessage(validation.problem) : undefined;
  const canSubmit = validation.ok && !unchanged;

  const mutation = useMutation({
    mutationFn: (pseudo: string) => updatePseudo(pseudo),
    onSuccess: (pseudo) => {
      setValue(pseudo);
      setNotice({ tone: 'success', message: ACCOUNT_ROOM.identity.success });
      void invalidateSession();
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  return (
    <AccountSection
      title={ACCOUNT_ROOM.identity.title}
      description={ACCOUNT_ROOM.identity.description}
    >
      <CurrentValue
        label={ACCOUNT_ROOM.identity.currentLabel}
        value={<PlayerName pseudo={currentPseudo} title={title} />}
      />

      {/* La vitrine attend l'identifiant utilisateur, jamais le pseudo ; le
          lecteur lui-même y accède même si sa vitrine est privée. */}
      <Link to="/players/$playerId" params={{ playerId: userId }} className={outlineButtonClass}>
        {ACCOUNT_ROOM.identity.viewProfile}
      </Link>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);
          if (!validation.ok) return;
          mutation.mutate(validation.pseudo);
        }}
        className="space-y-4"
      >
        <TextField
          tone="dark"
          label={ACCOUNT_ROOM.identity.label}
          autoComplete="username"
          maxLength={PSEUDO_MAX_LENGTH}
          value={value}
          error={liveError}
          onChange={(event) => setValue(event.target.value)}
        />
        <p className="text-sm leading-relaxed text-vellum/60">
          {unchanged ? ACCOUNT_ROOM.identity.unchanged : ACCOUNT_ROOM.identity.hint}
        </p>

        <NoticeLine notice={notice} />

        <Button type="submit" size="sm" isPending={mutation.isPending} disabled={!canSubmit}>
          {ACCOUNT_ROOM.identity.submit}
        </Button>
      </form>
    </AccountSection>
  );
}

function EmailSection({ user }: { user: SessionUser }) {
  const [value, setValue] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const invalidateSession = useInvalidateSession();

  const trimmed = value.trim();
  const liveError =
    trimmed.length > 0 && !EMAIL_PATTERN.test(trimmed) ? ACCOUNT_ROOM.email.invalid : undefined;
  // Le champ reste éditable en permanence : aucune confirmation d'adresse n'est
  // demandée, donc rien ne ferme le formulaire et rien ne le bloque.
  const canSubmit = trimmed.length > 0 && EMAIL_PATTERN.test(trimmed);

  const mutation = useMutation({
    mutationFn: (newEmail: string) => requestEmailChange(newEmail),
    onSuccess: () => {
      setValue('');
      setNotice({ tone: 'success', message: ACCOUNT_ROOM.email.success });
      void invalidateSession();
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  return (
    <AccountSection title={ACCOUNT_ROOM.email.title} description={ACCOUNT_ROOM.email.description}>
      <CurrentValue label={ACCOUNT_ROOM.email.currentLabel} value={user.email} />

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);
          if (!canSubmit) return;
          mutation.mutate(trimmed);
        }}
        className="space-y-4"
      >
        <TextField
          tone="dark"
          type="email"
          label={ACCOUNT_ROOM.email.label}
          placeholder={ACCOUNT_ROOM.email.placeholder}
          autoComplete="email"
          value={value}
          error={liveError}
          onChange={(event) => setValue(event.target.value)}
        />

        <NoticeLine notice={notice} />

        <Button type="submit" size="sm" isPending={mutation.isPending} disabled={!canSubmit}>
          {ACCOUNT_ROOM.email.submit}
        </Button>
      </form>
    </AccountSection>
  );
}

function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);

  const tooShort = newPassword.length > 0 && newPassword.length < ACCOUNT_PASSWORD_MIN_LENGTH;
  const mismatch = confirmation.length > 0 && confirmation !== newPassword;
  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length >= ACCOUNT_PASSWORD_MIN_LENGTH &&
    confirmation === newPassword;

  const mutation = useMutation({
    mutationFn: () =>
      changePassword({
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmation('');
      setNotice({ tone: 'success', message: ACCOUNT_ROOM.password.success });
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  return (
    <AccountSection
      title={ACCOUNT_ROOM.password.title}
      description={ACCOUNT_ROOM.password.description}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);

          // Le mot de passe actuel est refusé ici comme sur le serveur : pas de
          // requête pour apprendre ce que le formulaire sait déjà.
          if (currentPassword.length === 0) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.password.currentRequired });
            return;
          }
          if (newPassword.length < ACCOUNT_PASSWORD_MIN_LENGTH) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.password.tooShort });
            return;
          }
          if (newPassword !== confirmation) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.password.mismatch });
            return;
          }

          mutation.mutate();
        }}
        className="space-y-4"
      >
        <TextField
          tone="dark"
          type="password"
          label={ACCOUNT_ROOM.password.currentLabel}
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <TextField
          tone="dark"
          type="password"
          label={ACCOUNT_ROOM.password.newLabel}
          autoComplete="new-password"
          value={newPassword}
          error={tooShort ? ACCOUNT_ROOM.password.tooShort : undefined}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <TextField
          tone="dark"
          type="password"
          label={ACCOUNT_ROOM.password.confirmLabel}
          autoComplete="new-password"
          value={confirmation}
          error={mismatch ? ACCOUNT_ROOM.password.mismatch : undefined}
          onChange={(event) => setConfirmation(event.target.value)}
        />

        <NoticeLine notice={notice} />

        <Button type="submit" size="sm" isPending={mutation.isPending} disabled={!canSubmit}>
          {ACCOUNT_ROOM.password.submit}
        </Button>
      </form>
    </AccountSection>
  );
}

function ProfileSection() {
  const query = useQuery(accountProfileQueryOptions());

  return (
    <AccountSection
      title={ACCOUNT_ROOM.profile.title}
      description={ACCOUNT_ROOM.profile.description}
    >
      {query.isPending ? (
        <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.profile.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={accountErrorMessageOf(query.error)} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {ACCOUNT_ROOM.retry}
          </button>
        </div>
      ) : (
        <ProfileForm bio={query.data.bio} profilePublic={query.data.profilePublic} />
      )}
    </AccountSection>
  );
}

interface ProfileFormProps {
  bio: string | null;
  profilePublic: boolean;
}

/**
 * Les badges du Palmarès arrivent dans le même payload que la vitrine : aucune
 * requête dédiée n'est tirée ici, et le métal est toujours nommé — la pastille
 * seule ne se lit pas.
 */
function BadgesSection({ userId }: { userId: string }) {
  const query = useQuery(playerProfileQueryOptions(userId));

  return (
    <AccountSection title={ACCOUNT_ROOM.badges.title} description={ACCOUNT_ROOM.badges.description}>
      {query.isPending ? (
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {ACCOUNT_ROOM.badges.loading}
        </p>
      ) : query.isError ? (
        <FormError message={playerProfileErrorMessage(query.error)} />
      ) : query.data.badges.length === 0 ? (
        <p className="font-display italic text-vellum/60">{ACCOUNT_ROOM.badges.empty}</p>
      ) : (
        <div className="space-y-5">
          {BADGE_METAL_ORDER.map((metal) => {
            const badges = query.data.badges.filter((badge) => badge.key === metal);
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
                      <span className="min-w-0 flex-1 truncate text-[14px] text-vellum">
                        {badgeMetalLabel(badge.key)} · {badge.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                        {badgeKindLabel(badge.periodKind)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </AccountSection>
  );
}

/** Sélecteur de commune de cœur : recherche référentielle, choix immédiat, retrait. */
function CommuneCoeurSection() {
  const query = useQuery(accountProfileQueryOptions());

  return (
    <AccountSection
      title={PASSPORT_COMMUNE_COEUR.sectionTitle}
      description={PASSPORT_COMMUNE_COEUR.sectionDescription}
    >
      {query.isPending ? (
        <p className="text-sm text-vellum/70">{PASSPORT_COMMUNE_COEUR.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={accountErrorMessageOf(query.error)} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {ACCOUNT_ROOM.retry}
          </button>
        </div>
      ) : (
        <CommuneCoeurEditor current={query.data.communeCoeur} />
      )}
    </AccountSection>
  );
}

function CommuneCoeurEditor({ current }: { current: CommuneCoeur | null }) {
  const queryClient = useQueryClient();
  const [searchText, setSearchText] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const searchId = useId();
  const searchQuery = useQuery(passportCommuneSearchQueryOptions(searchText));

  const mutation = useMutation({
    mutationFn: (codeInsee: string | null) => setAccountCommuneCoeur(codeInsee),
    onSuccess: (commune) => {
      void queryClient.invalidateQueries({ queryKey: accountProfileQueryKey });
      setSearchText('');
      setNotice({
        tone: 'success',
        message: commune
          ? PASSPORT_COMMUNE_COEUR.success(commune.nom)
          : PASSPORT_COMMUNE_COEUR.removed,
      });
    },
    onError: (error) => {
      setNotice({ tone: 'error', message: passportErrorMessage(error) });
    },
  });

  const choose = (codeInsee: string) => {
    setNotice(null);
    mutation.mutate(codeInsee);
  };

  return (
    <div className="space-y-4">
      <CurrentValue
        label={PASSPORT_COMMUNE_COEUR.currentLabel}
        value={current ? current.nom : PASSPORT_COMMUNE_COEUR.none}
      />

      <div>
        <label
          htmlFor={searchId}
          className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
        >
          {PASSPORT_COMMUNE_COEUR.searchLabel}
        </label>
        <input
          id={searchId}
          type="search"
          value={searchText}
          placeholder={PASSPORT_COMMUNE_COEUR.searchPlaceholder}
          autoComplete="off"
          onChange={(event) => setSearchText(event.target.value)}
          className="mt-1.5 h-11 w-full min-w-0 rounded-[2px] border border-veil bg-cabinet-sunk px-3 text-[15px] text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25"
        />
        <p className="mt-1.5 font-mono text-[10px] text-vellum/55">
          {PASSPORT_COMMUNE_COEUR.searchHint}
        </p>

        {searchText.trim().length >= 2 ? (
          <div className="mt-2">
            <CommuneCoeurSearchResults
              pending={searchQuery.isPending}
              errored={searchQuery.isError}
              error={searchQuery.error}
              items={searchQuery.data ?? []}
              busy={mutation.isPending}
              onChoose={choose}
            />
          </div>
        ) : null}
      </div>

      {current ? (
        <button
          type="button"
          className={outlineButtonClass}
          disabled={mutation.isPending}
          onClick={() => {
            setNotice(null);
            mutation.mutate(null);
          }}
        >
          {PASSPORT_COMMUNE_COEUR.remove}
        </button>
      ) : null}

      <NoticeLine notice={notice} />
    </div>
  );
}

function CommuneCoeurSearchResults({
  pending,
  errored,
  error,
  items,
  busy,
  onChoose,
}: {
  pending: boolean;
  errored: boolean;
  error: unknown;
  items: readonly { readonly codeInsee: string; readonly nom: string }[];
  busy: boolean;
  onChoose: (codeInsee: string) => void;
}) {
  if (pending) return <p className="text-sm text-vellum/60">{PASSPORT_COMMUNE_COEUR.searching}</p>;
  if (errored) return <FormError message={passportErrorMessage(error)} />;
  if (items.length === 0) {
    return <p className="text-sm text-vellum/60">{PASSPORT_COMMUNE_COEUR.searchEmpty}</p>;
  }

  return (
    <ul className="max-h-60 space-y-1 overflow-y-auto rounded-[2px] border border-veil bg-cabinet-sunk p-1">
      {items.map((item) => (
        <li key={item.codeInsee}>
          <button
            type="button"
            disabled={busy}
            aria-label={PASSPORT_COMMUNE_COEUR.choose(item.nom)}
            onClick={() => onChoose(item.codeInsee)}
            className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-[2px] px-2 text-left text-[14px] text-vellum hover:bg-cabinet-raised focus-visible:outline-2 focus-visible:outline-brass disabled:opacity-50"
          >
            <span className="min-w-0 break-words">{item.nom}</span>
            <span aria-hidden="true" className="shrink-0 font-mono text-[10px] text-vellum/50">
              {item.codeInsee}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ProfileForm({ bio, profilePublic }: ProfileFormProps) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(bio ?? '');
  const [isPublic, setIsPublic] = useState(profilePublic);
  const [notice, setNotice] = useState<Notice | null>(null);
  const bioFieldId = useId();

  const mutation = useMutation({
    mutationFn: () =>
      saveAccountProfile({
        bio: value.trim() || null,
        profilePublic: isPublic,
      }),
    onSuccess: (profile) => {
      queryClient.setQueryData(accountProfileQueryKey, profile);
      setNotice({ tone: 'success', message: ACCOUNT_ROOM.profile.success });
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setNotice(null);
        mutation.mutate();
      }}
      className="space-y-4"
    >
      <div>
        <label
          htmlFor={bioFieldId}
          className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
        >
          {ACCOUNT_ROOM.profile.bioLabel}
        </label>
        <textarea
          id={bioFieldId}
          rows={4}
          maxLength={ACCOUNT_BIO_MAX_LENGTH}
          value={value}
          placeholder={ACCOUNT_ROOM.profile.bioPlaceholder}
          onChange={(event) => setValue(event.target.value)}
          className="mt-1.5 w-full rounded-[2px] border border-veil bg-cabinet-sunk px-3 py-2 text-[15px] leading-relaxed text-vellum outline-none transition-colors duration-150 placeholder:text-vellum/55 focus:border-brass focus:ring-2 focus:ring-brass/25"
        />
        <p className="mt-1.5 flex items-baseline justify-between gap-3 font-mono text-[10px] tabular-nums text-vellum/55">
          <span>{ACCOUNT_ROOM.profile.bioHint}</span>
          <span>
            {value.length} / {ACCOUNT_BIO_MAX_LENGTH}
          </span>
        </p>
      </div>

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(event) => setIsPublic(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-brass"
        />
        <span className="min-w-0">
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65">
            {ACCOUNT_ROOM.profile.publicLabel}
          </span>
          <span className="mt-1 block text-sm leading-relaxed text-vellum/60">
            {ACCOUNT_ROOM.profile.publicHint}
          </span>
        </span>
      </label>

      <NoticeLine notice={notice} />

      <Button type="submit" size="sm" isPending={mutation.isPending}>
        {ACCOUNT_ROOM.profile.submit}
      </Button>
    </form>
  );
}

function frameLabelOf(key: ProfileFrameKey | null): string | null {
  if (key === null) return null;
  return PROFILE_FRAMES.find((frame) => frame.key === key)?.label ?? key;
}

/** Le cadre de profil : trois paliers gagnables, seuils visibles, retrait possible. */
function FrameSection() {
  const query = useQuery(accountProfileQueryOptions());
  const cardsQuery = useQuery(collectionQueryOptions);

  return (
    <AccountSection title={ACCOUNT_ROOM.frame.title} description={ACCOUNT_ROOM.frame.description}>
      {query.isPending ? (
        <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.frame.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={accountErrorMessageOf(query.error)} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {ACCOUNT_ROOM.retry}
          </button>
        </div>
      ) : (
        <FrameEditor
          current={query.data.frame}
          cards={cardsQuery.data?.items}
          cardsPending={cardsQuery.isPending}
          cardsError={cardsQuery.isError}
          cardsErrorValue={cardsQuery.error}
          onRetryCards={() => void cardsQuery.refetch()}
        />
      )}
    </AccountSection>
  );
}

function FrameEditor({
  current,
  cards,
  cardsPending,
  cardsError,
  cardsErrorValue,
  onRetryCards,
}: {
  current: ProfileFrameKey | null;
  cards: readonly CollectionCard[] | undefined;
  cardsPending: boolean;
  cardsError: boolean;
  cardsErrorValue: unknown;
  onRetryCards: () => void;
}) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<Notice | null>(null);
  const distinctCount = useMemo(() => {
    if (cards === undefined) return 0;
    const keys = new Set<string>();
    for (const card of cards) {
      keys.add(`${card.category}:${card.refCode}:${card.rarity}`);
    }
    return keys.size;
  }, [cards]);

  const mutation = useMutation({
    mutationFn: (frame: ProfileFrameKey | null) => setAccountFrame(frame),
    onSuccess: (frame) => {
      queryClient.setQueryData<AccountProfile>(accountProfileQueryKey, (old) =>
        old ? { ...old, frame } : old,
      );
      void queryClient.invalidateQueries({ queryKey: accountProfileQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      setNotice({
        tone: 'success',
        message: frame
          ? ACCOUNT_ROOM.frame.success(frameLabelOf(frame) ?? frame)
          : ACCOUNT_ROOM.frame.removed,
      });
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  const cardsUnavailable = cardsPending || cardsError;
  const choose = (value: ProfileFrameKey | null) => {
    setNotice(null);
    mutation.mutate(value);
  };

  return (
    <div className="space-y-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
        {ACCOUNT_ROOM.frame.current(frameLabelOf(current))}
      </p>

      {cardsPending ? (
        <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.frame.loadingCards}</p>
      ) : cardsError ? (
        <div className="space-y-3">
          <FormError message={ACCOUNT_ROOM.frame.cardsError} />
          <p className="text-sm text-vellum/70">{accountErrorMessageOf(cardsErrorValue)}</p>
          <button type="button" className={outlineButtonClass} onClick={onRetryCards}>
            {ACCOUNT_ROOM.retry}
          </button>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-vellum/65">
          {ACCOUNT_ROOM.frame.distinctHint(distinctCount)}
        </p>
      )}

      <fieldset className="space-y-2">
        <legend className="font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65">
          {ACCOUNT_ROOM.frame.chooseLabel}
        </legend>
        <FrameOption
          frameKey={null}
          label={ACCOUNT_ROOM.frame.none}
          threshold={null}
          checked={current === null}
          unlocked
          disabled={mutation.isPending}
          onSelect={() => choose(null)}
        />
        {PROFILE_FRAMES.map((frame) => (
          <FrameOption
            key={frame.key}
            frameKey={frame.key}
            label={frame.label}
            threshold={frame.threshold}
            checked={current === frame.key}
            unlocked={isFrameUnlocked(frame.key, distinctCount)}
            disabled={
              mutation.isPending || cardsUnavailable || !isFrameUnlocked(frame.key, distinctCount)
            }
            onSelect={() => choose(frame.key)}
          />
        ))}
      </fieldset>

      <p
        role="status"
        aria-live="polite"
        className="min-h-[16px] font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55"
      >
        {mutation.isPending ? ACCOUNT_ROOM.frame.saving : ''}
      </p>
      <NoticeLine notice={notice} />
    </div>
  );
}

function FrameOption({
  frameKey,
  label,
  threshold,
  checked,
  unlocked,
  disabled,
  onSelect,
}: {
  frameKey: ProfileFrameKey | null;
  label: string;
  threshold: number | null;
  checked: boolean;
  unlocked: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const inputId = useId();
  const descriptionId = useId();
  const isFrame = frameKey !== null && threshold !== null;

  return (
    <label
      htmlFor={inputId}
      className={`flex min-h-11 items-start gap-3 rounded-[2px] border p-3 transition-colors duration-150 ${
        checked ? 'border-brass/70 bg-brass/5' : 'border-veil/70'
      } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <input
        id={inputId}
        type="radio"
        name="profile-frame"
        value={frameKey ?? 'NONE'}
        checked={checked}
        disabled={disabled}
        aria-describedby={descriptionId}
        onChange={onSelect}
        className="mt-1 h-4 w-4 shrink-0 accent-brass"
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          {frameKey !== null ? (
            <span aria-hidden="true" className="profile-frame-swatch" data-frame={frameKey} />
          ) : null}
          <span className="font-display text-[15px] text-vellum">{label}</span>
          {isFrame ? (
            <span
              className={`font-mono text-[9px] uppercase tracking-[0.14em] ${
                unlocked ? 'text-verdigris' : 'text-vellum/55'
              }`}
            >
              {unlocked ? ACCOUNT_ROOM.frame.unlocked : ACCOUNT_ROOM.frame.locked}
            </span>
          ) : null}
        </span>
        <span id={descriptionId} className="mt-1 block text-xs leading-relaxed text-vellum/60">
          {isFrame && threshold !== null
            ? ACCOUNT_ROOM.frame.threshold(threshold)
            : ACCOUNT_ROOM.frame.noneHint}
        </span>
      </span>
    </label>
  );
}

/** Les cartes épinglées : sélection ordonnée parmi les cartes possédées. */
function PinsSection() {
  const query = useQuery(accountProfileQueryOptions());

  return (
    <AccountSection title={ACCOUNT_ROOM.pins.title} description={ACCOUNT_ROOM.pins.description}>
      {query.isPending ? (
        <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.pins.loading}</p>
      ) : query.isError ? (
        <div className="space-y-4">
          <FormError message={accountErrorMessageOf(query.error)} />
          <button type="button" className={outlineButtonClass} onClick={() => void query.refetch()}>
            {ACCOUNT_ROOM.retry}
          </button>
        </div>
      ) : (
        <PinsEditor currentPins={query.data.pins} />
      )}
    </AccountSection>
  );
}

function PinsEditor({ currentPins }: { currentPins: readonly PinnedCard[] }) {
  const cardsQuery = useQuery(collectionQueryOptions);
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<CollectionFilters>(EMPTY_COLLECTION_FILTERS);
  const [notice, setNotice] = useState<Notice | null>(null);
  const changeFilters = useCallback((next: CollectionFilters) => setFilters(next), []);

  const mutation = useMutation({
    mutationFn: (input: { ids: string[]; successMessage: string }) => {
      return setAccountPins(input.ids).then((pins) => ({
        pins,
        successMessage: input.successMessage,
      }));
    },
    onSuccess: ({ pins, successMessage }) => {
      queryClient.setQueryData<AccountProfile>(accountProfileQueryKey, (old) =>
        old ? { ...old, pins } : old,
      );
      void queryClient.invalidateQueries({ queryKey: accountProfileQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      setNotice({ tone: 'success', message: successMessage });
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  const available = useMemo(() => {
    const cards = cardsQuery.data?.items ?? [];
    const pinned = new Set(currentPins.map((pin) => pin.userCardId));
    const candidates = cards.filter((card) => !pinned.has(card.id));
    const matches = filterCollectionCards(candidates, filters);
    return {
      total: matches.length,
      items: matches,
      availableCount: candidates.length,
      cardsCount: cards.length,
    };
  }, [cardsQuery.data, currentPins, filters]);

  const save = (ids: string[], successMessage: string) => {
    setNotice(null);
    mutation.mutate({ ids, successMessage });
  };

  const move = (index: number, offset: number) => {
    const nextIndex = index + offset;
    const current = currentPins[index];
    const target = currentPins[nextIndex];
    if (current === undefined || target === undefined) return;
    const ids = currentPins.map((pin) => pin.userCardId);
    ids[index] = target.userCardId;
    ids[nextIndex] = current.userCardId;
    save(ids, ACCOUNT_ROOM.pins.orderSaved);
  };

  const removePin = (pin: PinnedCard) => {
    save(
      currentPins
        .filter((candidate) => candidate.userCardId !== pin.userCardId)
        .map((c) => c.userCardId),
      ACCOUNT_ROOM.pins.removed,
    );
  };

  const addPin = (cardId: string) => {
    save([...currentPins.map((pin) => pin.userCardId), cardId], ACCOUNT_ROOM.pins.saved);
  };

  const pinnedFull = currentPins.length >= PIN_MAX;

  return (
    <div className="space-y-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass">
        {ACCOUNT_ROOM.pins.limit(currentPins.length)}
      </p>

      {currentPins.length === 0 ? (
        <p className="rounded-sheet border border-dashed border-veil bg-cabinet-sunk p-4 text-sm leading-relaxed text-vellum/70">
          {ACCOUNT_ROOM.pins.empty}
        </p>
      ) : (
        <PinnedList
          pins={currentPins}
          busy={mutation.isPending}
          onMove={move}
          onRemove={removePin}
        />
      )}

      <PinCandidateSection
        cardsCount={available.cardsCount}
        availableCount={available.availableCount}
        total={available.total}
        items={available.items}
        pending={cardsQuery.isPending}
        failed={cardsQuery.isError}
        errorValue={cardsQuery.error}
        onRetry={() => void cardsQuery.refetch()}
        filters={filters}
        onFiltersChange={changeFilters}
        busy={mutation.isPending}
        pinnedFull={pinnedFull}
        onAdd={addPin}
      />

      <p
        role="status"
        aria-live="polite"
        className="min-h-[16px] font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55"
      >
        {mutation.isPending ? ACCOUNT_ROOM.pins.saving : ''}
      </p>
      <NoticeLine notice={notice} />
    </div>
  );
}

function PinnedList({
  pins,
  busy,
  onMove,
  onRemove,
}: {
  pins: readonly PinnedCard[];
  busy: boolean;
  onMove: (index: number, offset: number) => void;
  onRemove: (pin: PinnedCard) => void;
}) {
  return (
    <ol aria-label={ACCOUNT_ROOM.pins.listLabel} className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {pins.map((pin, index) => (
        <li key={pin.userCardId} className="min-w-0 space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
            {ACCOUNT_ROOM.pins.position(pin.position)}
          </p>
          <Card
            type={pin.category}
            rarity={pin.rarity}
            name={pin.nom}
            score={pin.score}
            refCode={pin.refCode}
            blasonUrl={pin.blasonUrl}
            blasonCredit={pin.blasonCredit}
            variant="compact"
            className="w-full"
          />
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              className={`${outlineButtonClass} min-w-11 px-2`}
              aria-label={ACCOUNT_ROOM.pins.moveUpAria(pin.nom)}
              disabled={busy || index === 0}
              onClick={() => onMove(index, -1)}
            >
              <span aria-hidden="true">↑</span>
            </button>
            <button
              type="button"
              className={`${outlineButtonClass} min-w-11 px-2`}
              aria-label={ACCOUNT_ROOM.pins.moveDownAria(pin.nom)}
              disabled={busy || index === pins.length - 1}
              onClick={() => onMove(index, 1)}
            >
              <span aria-hidden="true">↓</span>
            </button>
            <button
              type="button"
              className={`${outlineButtonClass} px-2`}
              aria-label={ACCOUNT_ROOM.pins.removeAria(pin.nom)}
              disabled={busy}
              onClick={() => onRemove(pin)}
            >
              {ACCOUNT_ROOM.pins.remove}
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}

function PinCandidateSection({
  cardsCount,
  availableCount,
  total,
  items,
  pending,
  failed,
  errorValue,
  onRetry,
  filters,
  onFiltersChange,
  busy,
  pinnedFull,
  onAdd,
}: {
  cardsCount: number;
  availableCount: number;
  total: number;
  items: readonly CollectionCard[];
  pending: boolean;
  failed: boolean;
  errorValue: unknown;
  onRetry: () => void;
  filters: CollectionFilters;
  onFiltersChange: (next: CollectionFilters) => void;
  busy: boolean;
  pinnedFull: boolean;
  onAdd: (cardId: string) => void;
}) {
  if (pending) {
    return <p className="text-sm text-vellum/70">{ACCOUNT_ROOM.pins.loadingCards}</p>;
  }

  if (failed) {
    return (
      <div className="space-y-3">
        <FormError message={ACCOUNT_ROOM.pins.cardsError} />
        <p className="text-sm text-vellum/70">{accountErrorMessageOf(errorValue)}</p>
        <button type="button" className={outlineButtonClass} onClick={onRetry}>
          {ACCOUNT_ROOM.retry}
        </button>
      </div>
    );
  }

  if (cardsCount === 0) {
    return <p className="text-sm text-vellum/65">{ACCOUNT_ROOM.pins.noCards}</p>;
  }

  return (
    <div className="space-y-3">
      <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65">
        {ACCOUNT_ROOM.pins.candidatesTitle}
      </h3>
      <CollectionFiltersPanel
        filters={filters}
        onChange={(next) => onFiltersChange(next)}
        searchId="account-pins-filter-search"
      />
      <PinCandidateOutcome
        availableCount={availableCount}
        total={total}
        items={items}
        busy={busy}
        pinnedFull={pinnedFull}
        onAdd={onAdd}
        onResetFilters={() => onFiltersChange(EMPTY_COLLECTION_FILTERS)}
      />
    </div>
  );
}

function PinCandidateOutcome({
  availableCount,
  total,
  items,
  busy,
  pinnedFull,
  onAdd,
  onResetFilters,
}: {
  availableCount: number;
  total: number;
  items: readonly CollectionCard[];
  busy: boolean;
  pinnedFull: boolean;
  onAdd: (cardId: string) => void;
  onResetFilters: () => void;
}) {
  if (availableCount === 0) {
    return <p className="text-sm text-vellum/65">{ACCOUNT_ROOM.pins.allPinned}</p>;
  }

  if (total === 0) {
    return (
      <div className="border-y border-veil px-4 py-10 text-center">
        <p className="font-display text-lg italic text-vellum/60">
          {ACCOUNT_ROOM.pins.filteredEmptyTitle}
        </p>
        <p className="mt-2 font-display text-base italic text-vellum/60">
          {ACCOUNT_ROOM.pins.filteredEmptyDescription}
        </p>
        <button type="button" onClick={onResetFilters} className={`mt-5 ${outlineButtonClass}`}>
          {ACCOUNT_ROOM.pins.resetFilters}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {pinnedFull ? (
        <p className="rounded-[2px] border border-brass/40 bg-cabinet-sunk/60 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-brass">
          {ACCOUNT_ROOM.pins.maxReached}
        </p>
      ) : null}
      <p
        aria-live="polite"
        className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55"
      >
        {ACCOUNT_ROOM.pins.results(total)}
      </p>
      <ul
        aria-label={ACCOUNT_ROOM.pins.candidatesListLabel}
        className="grid max-h-[32rem] grid-cols-2 gap-3 overflow-y-auto rounded-sheet border border-veil bg-cabinet-sunk p-3 md:max-h-[36rem] md:grid-cols-5"
      >
        {items.map((card) => (
          <li key={card.id} className="flex min-w-0 flex-col gap-2">
            <Card
              type={card.category}
              rarity={card.rarity}
              name={card.nom}
              score={card.score}
              refCode={card.refCode}
              blasonUrl={card.blasonUrl}
              blasonCredit={card.blasonCredit}
              locked={card.locked}
              variant="compact"
              source={card.source}
              badge={card.badge}
              className="w-full"
            />
            <button
              type="button"
              className={`${outlineButtonClass} w-full px-2`}
              aria-label={ACCOUNT_ROOM.pins.addAria(card.nom)}
              disabled={busy || pinnedFull}
              onClick={() => onAdd(card.id)}
            >
              {ACCOUNT_ROOM.pins.add}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExportSection() {
  return (
    <AccountSection title={ACCOUNT_ROOM.export.title} description={ACCOUNT_ROOM.export.description}>
      {/* Même origine, cookies inclus : un lien de téléchargement suffit. */}
      <a href="/api/v1/account/export" download className={outlineButtonClass}>
        {ACCOUNT_ROOM.export.submit}
      </a>
      <p className="text-sm leading-relaxed text-vellum/60">{ACCOUNT_ROOM.export.hint}</p>
    </AccountSection>
  );
}

function DangerSection({ pseudo }: { pseudo: string }) {
  const router = useRouter();
  const invalidateSession = useInvalidateSession();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      deleteAccount({
        password,
        confirmation: confirmation.trim(),
      }),
    onSuccess: async () => {
      setNotice({ tone: 'success', message: ACCOUNT_ROOM.danger.success });
      await invalidateSession();
      await router.navigate({ to: '/' });
    },
    onError: (error) => setNotice({ tone: 'error', message: accountErrorMessageOf(error) }),
  });

  return (
    <AccountSection
      title={ACCOUNT_ROOM.danger.title}
      description={ACCOUNT_ROOM.danger.description}
      danger
    >
      <p
        role="note"
        className="rounded-[2px] border border-oxide/45 bg-oxide/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-oxide"
      >
        {ACCOUNT_ROOM.danger.warning}
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setNotice(null);

          if (password.length === 0) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.danger.passwordRequired });
            return;
          }
          if (confirmation.trim().length === 0) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.danger.confirmationRequired });
            return;
          }
          if (confirmation.trim() !== pseudo) {
            setNotice({ tone: 'error', message: ACCOUNT_ROOM.danger.mismatch });
            return;
          }

          mutation.mutate();
        }}
        className="space-y-4"
      >
        <TextField
          tone="dark"
          type="password"
          label={ACCOUNT_ROOM.danger.passwordLabel}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <TextField
          tone="dark"
          type="text"
          label={ACCOUNT_ROOM.danger.confirmationLabel}
          autoComplete="off"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />

        <NoticeLine notice={notice} />

        <Button type="submit" size="sm" variant="danger" isPending={mutation.isPending}>
          {ACCOUNT_ROOM.danger.submit}
        </Button>
      </form>
    </AccountSection>
  );
}
