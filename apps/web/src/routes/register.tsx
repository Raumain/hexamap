import { PSEUDO_MAX_LENGTH, pseudoErrorMessage, validatePseudo } from '@hexamap/shared';
import { useForm } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, Navigate, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '../components/button';
import { FormError } from '../components/form-error';
import { HexSeal } from '../components/layout/hex-seal';
import { TextField } from '../components/text-field';
import { DECOUVERTE } from '../content/decouverte';
import { REFERRAL_ROOM } from '../content/referral';
import { REGISTER } from '../content/register';
import { track } from '../lib/analytics';
import { signUp } from '../lib/auth';
import { claimPendingGuestDiscovery } from '../lib/guest';
import { claimPendingReferral, pendingReferralCode, rememberReferralCode } from '../lib/referral';
import { markNewAccountSession } from '../lib/release-notes';
import { isGuestUser, useInvalidateSession, useSession } from '../lib/session';

export const Route = createFileRoute('/register')({
  component: RegisterPage,
});

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SignUpError {
  readonly code?: string;
  readonly message?: string;
  readonly status?: number;
  readonly statusText?: string;
}

function pseudoFieldError(value: string): string | undefined {
  if (value.trim().length === 0) return 'Pseudo requis.';
  const validation = validatePseudo(value);
  return validation.ok ? undefined : pseudoErrorMessage(validation.problem);
}

function signUpErrorMessage(error: SignUpError): string {
  const badRequest =
    error.code === 'PSEUDO_INVALID' ||
    error.code === 'BAD_REQUEST' ||
    error.statusText === 'BAD_REQUEST' ||
    error.status === 400;
  if (badRequest && typeof error.message === 'string' && error.message.trim().length > 0) {
    return error.message;
  }
  if (error.status === 422 || error.code === 'USER_ALREADY_EXISTS') {
    return 'Un compte existe déjà avec cette adresse e-mail.';
  }
  return "L'inscription a échoué. Veuillez réessayer.";
}

function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSession();
  const invalidateSession = useInvalidateSession();
  const [formError, setFormError] = useState<string | null>(null);
  const [handlingAuth, setHandlingAuth] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);
  // L’invitation d’arrivée est mémorisée au montage, une seule fois : la
  // réclamation se fera après l’inscription, avec la session ouverte.
  const [invitationCode] = useState(() => rememberReferralCode(window.location.search));

  async function finishAuth(): Promise<void> {
    const outcome = await claimPendingGuestDiscovery(queryClient);
    if (outcome.kind === 'error') {
      setHandlingAuth(false);
      setClaimError(outcome.message);
      return;
    }
    if (outcome.kind === 'success' && !outcome.alreadyClaimed && outcome.cardsTransferred > 0) {
      setClaimError(null);
      setClaimSuccess(DECOUVERTE.cardsRecovered(outcome.cardsTransferred));
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    await router.navigate({ to: '/releve' });
  }

  function retryGuestClaim(): void {
    setClaimError(null);
    setHandlingAuth(true);
    void finishAuth();
  }

  const form = useForm({
    defaultValues: { pseudo: '', email: '', password: '', confirmPassword: '' },
    onSubmit: async ({ value }) => {
      setFormError(null);
      const { error } = await signUp.email({
        email: value.email,
        password: value.password,
        name: value.pseudo,
        pseudo: value.pseudo,
      });
      if (error) {
        setFormError(signUpErrorMessage(error));
        return;
      }
      markNewAccountSession();
      setHandlingAuth(true);
      invalidateSession();
      // L’invitation se lit avant la réclamation : celle-ci vide le code une
      // fois l’attribution écrite. La mesure ne porte qu’un drapeau.
      const invited = pendingReferralCode() !== null;
      await claimPendingReferral();
      track('signup', { ref: invited });
      await finishAuth();
    },
  });

  const sessionUser = session.data?.user;
  if (sessionUser && !isGuestUser(sessionUser) && !handlingAuth && !claimError && !claimSuccess) {
    return <Navigate to="/releve" />;
  }

  return (
    <section className="grid items-center gap-10 lg:min-h-[70vh] lg:grid-cols-2">
      <div className="hidden lg:flex lg:flex-col lg:gap-6">
        <HexSeal size={72} className="text-brass" />
        <p className="max-w-md font-display text-3xl italic leading-[1.25] text-vellum">
          « Un cabinet de cartographie, ouvert sur la France. »
        </p>
        <div className="brass-rule w-24" />
        <p className="max-w-sm text-[15px] leading-relaxed text-vellum/75">
          Une fiche d'admission, un pseudo, et le cabinet vous ouvre son premier bordereau
          topographique.
        </p>
      </div>

      <div className="vellum rounded-sheet p-6 md:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brass-deep">
          SALLE XI · LE SEUIL
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink">
          Inscription
        </h1>
        <div className="brass-rule mt-5 w-16" />
        <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">
          Rejoignez Hexamap et commencez votre collection.
        </p>
        {invitationCode !== null ? (
          <p className="mt-3 rounded-sheet border border-brass/30 bg-brass/5 px-3 py-2 font-mono text-[11px] uppercase leading-relaxed tracking-[0.14em] text-brass-deep">
            {REFERRAL_ROOM.registerInvite}
          </p>
        ) : null}
        <div
          role="note"
          className="mt-3 rounded-sheet border border-brass/30 bg-brass/5 px-3 py-2 text-sm leading-relaxed text-ink-soft"
        >
          <p className="font-medium text-ink">{REGISTER.emailNoticeTitle}</p>
          <p className="mt-1">{REGISTER.emailNotice}</p>
        </div>

        <div className="mt-6 space-y-5">
          <FormError message={formError} />
          {claimSuccess ? (
            <div
              role="status"
              className="rounded-sheet border border-brass/40 bg-brass/10 px-4 py-3 text-sm text-ink"
            >
              <p className="font-display text-base text-ink">{DECOUVERTE.claimSuccessTitle}</p>
              <p className="mt-1 text-ink-soft">{claimSuccess}</p>
            </div>
          ) : null}
          {claimError ? (
            <div
              role="alert"
              className="space-y-3 rounded-sheet border border-oxide/40 bg-oxide/5 p-4"
            >
              <FormError message={claimError} />
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  isPending={handlingAuth}
                  onClick={retryGuestClaim}
                >
                  {DECOUVERTE.retryClaim}
                </Button>
                <Link
                  to="/releve"
                  className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] text-brass-deep underline underline-offset-2 hover:text-ink"
                >
                  {DECOUVERTE.continueToCabinet}
                </Link>
              </div>
            </div>
          ) : null}

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void form.handleSubmit();
            }}
            className="space-y-5"
          >
            <form.Field
              name="pseudo"
              validators={{
                onChange: ({ value }) => pseudoFieldError(value),
                onBlur: ({ value }) => pseudoFieldError(value),
                onSubmit: ({ value }) => pseudoFieldError(value),
              }}
            >
              {(field) => (
                <TextField
                  label="Pseudo"
                  type="text"
                  autoComplete="username"
                  maxLength={PSEUDO_MAX_LENGTH}
                  required
                  error={field.state.meta.errors.find((e) => typeof e === 'string')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>

            <form.Field
              name="email"
              validators={{
                onChange: ({ value }) => {
                  if (!value) return 'Adresse e-mail requise.';
                  if (!emailRegex.test(value)) return 'Adresse e-mail invalide.';
                  return undefined;
                },
              }}
            >
              {(field) => (
                <TextField
                  label="Adresse e-mail"
                  type="email"
                  autoComplete="email"
                  required
                  error={field.state.meta.errors.find((e) => typeof e === 'string')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>

            <form.Field
              name="password"
              validators={{
                onChange: ({ value }) => {
                  if (!value) return 'Mot de passe requis.';
                  if (value.length < 8)
                    return 'Le mot de passe doit contenir au moins 8 caractères.';
                  return undefined;
                },
              }}
            >
              {(field) => (
                <TextField
                  label="Mot de passe"
                  type="password"
                  autoComplete="new-password"
                  required
                  error={field.state.meta.errors.find((e) => typeof e === 'string')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>

            <form.Field
              name="confirmPassword"
              validators={{
                onChangeListenTo: ['password'],
                onChange: ({ value, fieldApi }) => {
                  if (!value) return 'Confirmation du mot de passe requise.';
                  if (value !== fieldApi.form.state.values.password)
                    return 'Les mots de passe ne correspondent pas.';
                  return undefined;
                },
              }}
            >
              {(field) => (
                <TextField
                  label="Confirmation du mot de passe"
                  type="password"
                  autoComplete="new-password"
                  required
                  error={field.state.meta.errors.find((e) => typeof e === 'string')}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>

            <form.Subscribe
              selector={(s) => ({ isSubmitting: s.isSubmitting, canSubmit: s.canSubmit })}
            >
              {({ isSubmitting, canSubmit }) => (
                <Button
                  type="submit"
                  isPending={isSubmitting}
                  disabled={!canSubmit}
                  className="w-full"
                >
                  S'inscrire
                </Button>
              )}
            </form.Subscribe>
          </form>

          <p className="text-sm text-ink-soft">
            Vous avez déjà un compte ?{' '}
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center text-brass-deep underline underline-offset-2 transition-colors duration-150 hover:text-ink"
            >
              Se connecter
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
