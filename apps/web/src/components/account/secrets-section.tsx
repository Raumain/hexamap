import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { SECRETS_ROOM } from '../../content/secrets';
import { accountProfileQueryKey } from '../../lib/account';
import { playerProfileQueryKey } from '../../lib/player-profile';
import {
  secretErrorMessage,
  secretsQueryKey,
  secretsQueryOptions,
  setProfileTitle,
  type UnlockedSecret,
} from '../../lib/secrets';
import { AccountSection } from '../account/account-section';
import { FormError } from '../form-error';

const payoutFormatter = new Intl.NumberFormat('fr-FR');

interface Notice {
  readonly tone: 'success' | 'error';
  readonly message: string;
}

function SecretNotice({ notice }: { notice: Notice | null }) {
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

/** Un secret n'ouvre le sélecteur que s'il porte un titre. */
type TitledSecret = UnlockedSecret & { title: string };

function hasTitle(secret: UnlockedSecret): secret is TitledSecret {
  return secret.title !== undefined;
}

interface SecretsSectionProps {
  /** Le propriétaire : ses vues profil et vitrine se relisent après un choix. */
  userId: string;
}

/**
 * La salle privée des secrets, réservée au propriétaire.
 *
 * Elle n'existe **qu'à partir du premier secret acquis** : tant que la liste
 * est vide — ou pendant la lecture, ou sur une erreur qui ne peut pas dire si
 * un secret existe — elle ne rend rien du tout. Aucun compteur, aucune grille
 * vide, aucun indice sur le nombre de secrets restants.
 */
export function SecretsSection({ userId }: SecretsSectionProps) {
  const queryClient = useQueryClient();
  const query = useQuery(secretsQueryOptions());
  const selectId = useId();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (key: string | null) => setProfileTitle(key),
    onSuccess: () => {
      setNotice({ tone: 'success', message: SECRETS_ROOM.activeTitleSuccess });
      void queryClient.invalidateQueries({ queryKey: secretsQueryKey });
      void queryClient.invalidateQueries({ queryKey: accountProfileQueryKey });
      void queryClient.invalidateQueries({ queryKey: playerProfileQueryKey(userId) });
    },
    onError: (error) => setNotice({ tone: 'error', message: secretErrorMessage(error) }),
  });

  if (query.isPending || query.isError) {
    return null;
  }

  const secrets = query.data.secrets;
  if (secrets.length === 0) {
    return null;
  }

  const titled = secrets.filter(hasTitle);
  const activeKey = titled.find((secret) => secret.title === query.data.activeTitle)?.key ?? '';
  // Pendant l'écriture, le choix affiché est celui du joueur, pas encore celui
  // du serveur ; une fois la requête close, la donnée relue reprend la main.
  const selected = pendingKey ?? activeKey;

  function choose(next: string) {
    setNotice(null);
    setPendingKey(next);
    mutation.mutate(next === '' ? null : next, {
      onSettled: () => setPendingKey(null),
    });
  }

  return (
    <AccountSection title={SECRETS_ROOM.title} description={SECRETS_ROOM.description}>
      {titled.length > 0 ? (
        <div>
          <label
            htmlFor={selectId}
            className="block font-mono text-[10px] uppercase tracking-[0.18em] text-vellum/65"
          >
            {SECRETS_ROOM.activeTitleLabel}
          </label>
          <select
            id={selectId}
            value={selected}
            disabled={mutation.isPending}
            onChange={(event) => choose(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-[2px] border border-veil bg-cabinet-sunk px-3 py-2 font-display text-[15px] text-vellum outline-none transition-colors duration-150 focus:border-brass focus:ring-2 focus:ring-brass/25 disabled:opacity-60"
          >
            <option value="">{SECRETS_ROOM.activeTitleNone}</option>
            {titled.map((secret) => (
              <option key={secret.key} value={secret.key}>
                {secret.title}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-sm leading-relaxed text-vellum/60">
            {SECRETS_ROOM.activeTitleHint}
          </p>
        </div>
      ) : null}

      <SecretNotice notice={notice} />

      <ul className="space-y-3">
        {secrets.map((secret) => (
          <li key={secret.key} className="rounded-[2px] border border-veil/70 bg-cabinet-sunk p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="font-display text-[17px] text-vellum">{secret.label}</p>
              <p className="font-mono text-[11px] tabular-nums text-brass">
                {SECRETS_ROOM.payoutLabel} · {payoutFormatter.format(secret.payout)} écus
              </p>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-vellum/70">{secret.description}</p>
            {secret.title ? (
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-vellum/55">
                  {SECRETS_ROOM.titleLabel} ·
                </span>
                <span className="font-display text-[15px] italic text-brass">{secret.title}</span>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </AccountSection>
  );
}
