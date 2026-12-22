import { useForm } from '@tanstack/react-form';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/button';
import { FormError } from '../components/form-error';
import { HexSeal } from '../components/layout/hex-seal';
import { TextField } from '../components/text-field';
import { PASSWORD_RESET } from '../content/password-reset';
import { requestPasswordReset } from '../lib/auth';

export const Route = createFileRoute('/mot-de-passe-oublie')({
  component: ForgotPasswordPage,
});

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const linkClass =
  'inline-flex min-h-11 items-center text-brass-deep underline underline-offset-2 transition-colors duration-150 hover:text-ink';

interface AuthErrorInfo {
  readonly status?: number;
  readonly code?: string;
}

function forgotErrorMessage(error: AuthErrorInfo): string {
  if (error.status === 503 || error.code === 'PASSWORD_RESET_DISABLED') {
    return PASSWORD_RESET.forgot.disabled;
  }
  return PASSWORD_RESET.forgot.genericError;
}

function ForgotPasswordPage() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const form = useForm({
    defaultValues: { email: '' },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const { error } = await requestPasswordReset({
          email: value.email.trim(),
          redirectTo: `${window.location.origin}/reinitialisation`,
        });
        if (!mountedRef.current) return;
        if (error) {
          setFormError(forgotErrorMessage(error));
          return;
        }
        setSent(true);
      } catch {
        if (mountedRef.current) {
          setFormError(PASSWORD_RESET.forgot.genericError);
        }
      }
    },
  });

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
          {PASSWORD_RESET.forgot.eyebrow}
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink">
          {PASSWORD_RESET.forgot.title}
        </h1>
        <div className="brass-rule mt-5 w-16" />
        <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">
          {PASSWORD_RESET.forgot.description}
        </p>

        <div className="mt-6 space-y-5">
          {sent ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-sheet border border-brass/40 bg-brass/10 px-4 py-3 text-sm text-ink"
            >
              <p className="leading-relaxed">{PASSWORD_RESET.forgot.success}</p>
            </div>
          ) : (
            <>
              <FormError message={formError} />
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
                  name="email"
                  validators={{
                    onChange: ({ value }) => {
                      if (!value) return PASSWORD_RESET.forgot.emailRequired;
                      if (!emailRegex.test(value)) return PASSWORD_RESET.forgot.emailInvalid;
                      return undefined;
                    },
                  }}
                >
                  {(field) => (
                    <TextField
                      label={PASSWORD_RESET.forgot.emailLabel}
                      type="email"
                      autoComplete="email"
                      placeholder={PASSWORD_RESET.forgot.emailPlaceholder}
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
                      {PASSWORD_RESET.forgot.submit}
                    </Button>
                  )}
                </form.Subscribe>
              </form>
            </>
          )}

          <p className="text-sm text-ink-soft">
            <Link to="/login" className={linkClass}>
              {PASSWORD_RESET.forgot.backToLogin}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
