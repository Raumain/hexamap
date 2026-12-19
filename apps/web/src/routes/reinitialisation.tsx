import { PASSWORD_MIN_LENGTH } from '@hexamap/shared';
import { createFileRoute, Link } from '@tanstack/react-router';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Button } from '../components/button';
import { FormError } from '../components/form-error';
import { HexSeal } from '../components/layout/hex-seal';
import { TextField } from '../components/text-field';
import { PASSWORD_RESET } from '../content/password-reset';
import { resetPassword } from '../lib/auth';

interface ResetSearch {
  token?: string;
  error?: string;
}

export const Route = createFileRoute('/reinitialisation')({
  validateSearch: (search: Record<string, unknown>): ResetSearch => {
    const result: ResetSearch = {};
    if (typeof search.token === 'string' && search.token.length > 0) {
      result.token = search.token;
    }
    if (typeof search.error === 'string' && search.error.length > 0) {
      result.error = search.error;
    }
    return result;
  },
  component: ResetPasswordPage,
});

const linkClass =
  'inline-flex min-h-11 items-center text-brass-deep underline underline-offset-2 transition-colors duration-150 hover:text-ink';

interface ResetErrorInfo {
  readonly status?: number;
  readonly code?: string;
}

function isInvalidTokenError(error: ResetErrorInfo): boolean {
  return (
    error.code === 'INVALID_TOKEN' ||
    error.code === 'TOKEN_EXPIRED' ||
    error.code === 'INVALID_TOKEN_EXPIRED'
  );
}

type ResetOutcome = 'done' | 'invalidToken' | 'error';

function resolveResetOutcome(error: ResetErrorInfo | null | undefined): ResetOutcome {
  if (!error) return 'done';
  if (isInvalidTokenError(error)) return 'invalidToken';
  return 'error';
}

function validateResetInput(newPassword: string, confirmation: string): string | null {
  if (newPassword.length < PASSWORD_MIN_LENGTH) return PASSWORD_RESET.reset.tooShort;
  if (confirmation !== newPassword) return PASSWORD_RESET.reset.mismatch;
  return null;
}

function ResetPasswordPage() {
  const { token, error } = Route.useSearch();
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [tokenRejected, setTokenRejected] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const tooShort = newPassword.length > 0 && newPassword.length < PASSWORD_MIN_LENGTH;
  const mismatch = confirmation.length > 0 && confirmation !== newPassword;
  const canSubmit =
    newPassword.length >= PASSWORD_MIN_LENGTH && confirmation === newPassword && !submitting;
  const linkInvalid = !token || error !== undefined || tokenRejected;

  function applyOutcome(outcome: ResetOutcome): void {
    if (outcome === 'done') {
      setDone(true);
      return;
    }
    if (outcome === 'invalidToken') {
      setTokenRejected(true);
      return;
    }
    setFormError(PASSWORD_RESET.reset.genericError);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!token) return;
    setFormError(null);
    const invalidInput = validateResetInput(newPassword, confirmation);
    if (invalidInput) {
      setFormError(invalidInput);
      return;
    }
    setSubmitting(true);
    try {
      const { error: resetError } = await resetPassword({ newPassword, token });
      if (!mountedRef.current) return;
      applyOutcome(resolveResetOutcome(resetError));
    } catch {
      if (mountedRef.current) {
        setFormError(PASSWORD_RESET.reset.genericError);
      }
    } finally {
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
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
          Ici, chaque département, chaque commune et chaque rue devient une planche que l'on
          conserve, épingle et échange.
        </p>
      </div>

      <div className="vellum rounded-sheet p-6 md:p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-brass-deep">
          {PASSWORD_RESET.reset.eyebrow}
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink">
          {linkInvalid ? PASSWORD_RESET.reset.invalidTitle : PASSWORD_RESET.reset.title}
        </h1>
        <div className="brass-rule mt-5 w-16" />

        <div className="mt-6 space-y-5">
          {done ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-[2px] border border-brass/40 bg-brass/10 px-4 py-3 text-sm text-ink"
            >
              <p className="leading-relaxed">{PASSWORD_RESET.reset.success}</p>
              <p className="mt-2">
                <Link to="/login" className={linkClass}>
                  {PASSWORD_RESET.reset.loginLink}
                </Link>
              </p>
            </div>
          ) : linkInvalid ? (
            <div
              role="alert"
              className="space-y-4 rounded-[2px] border border-oxide/40 bg-oxide/5 p-4"
            >
              <p className="text-sm leading-relaxed text-ink-soft">
                {PASSWORD_RESET.reset.invalidDescription}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link to="/mot-de-passe-oublie" className={linkClass}>
                  {PASSWORD_RESET.reset.requestNew}
                </Link>
                <Link to="/login" className={linkClass}>
                  {PASSWORD_RESET.reset.backToLogin}
                </Link>
              </div>
            </div>
          ) : (
            <>
              <p className="text-[15px] leading-relaxed text-ink-soft">
                {PASSWORD_RESET.reset.description}
              </p>
              <FormError message={formError} />
              <form
                noValidate
                onSubmit={(event) => {
                  void handleSubmit(event);
                }}
                className="space-y-5"
              >
                <TextField
                  label={PASSWORD_RESET.reset.newLabel}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  error={tooShort ? PASSWORD_RESET.reset.tooShort : undefined}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
                <TextField
                  label={PASSWORD_RESET.reset.confirmLabel}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmation}
                  error={mismatch ? PASSWORD_RESET.reset.mismatch : undefined}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
                <Button
                  type="submit"
                  isPending={submitting}
                  disabled={!canSubmit}
                  className="w-full"
                >
                  {PASSWORD_RESET.reset.submit}
                </Button>
              </form>
              <p className="text-sm text-ink-soft">
                <Link to="/login" className={linkClass}>
                  {PASSWORD_RESET.reset.backToLogin}
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
