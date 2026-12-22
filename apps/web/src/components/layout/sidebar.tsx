import { useQuery } from '@tanstack/react-query';
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import { useState } from 'react';
import { FEEDBACK_UI } from '../../content/feedback';
import { CURRENCY, priceLabel } from '../../content/market';
import { accountProfileQueryOptions } from '../../lib/account';
import { signOut } from '../../lib/auth';
import { useInvalidateSession, useSessionState } from '../../lib/session';
import { FeedbackDialog } from '../feedback/feedback-dialog';
import { PlayerName } from '../ui/player-name';
import { HexSeal } from './hex-seal';
import {
  ACCOUNT_NAV,
  isNavItemActive,
  isRulesPath,
  PRIMARY_NAV,
  RULES_NAV,
  SECONDARY_NAV,
} from './nav-items';
import { NotificationBell } from './notification-bell';

function NavGlyph({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={path} />
    </svg>
  );
}

/** Le rail de cabinet, desktop uniquement (DESIGN_SYSTEM.md §9.1). */
export function Sidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const router = useRouter();
  const sessionState = useSessionState();
  const invalidateSession = useInvalidateSession();
  // Une session non vérifiée n'est pas une session absente : seul `authenticated`
  // non invité rend un utilisateur de cabinet.
  const user =
    sessionState.status === 'authenticated' && !sessionState.isGuest
      ? sessionState.user
      : undefined;
  // Même requête que la salle du Compte : la clé est partagée, la pastille suit
  // le titre sans ouvrir un appel dédié au rail. Si la requête échoue, le titre
  // reste absent : c'est une dégradation volontaire du rail, qui n'affiche aucun
  // repli ni erreur à la place.
  const profileQuery = useQuery({
    ...accountProfileQueryOptions(),
    enabled: user !== undefined,
  });
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-veil bg-cabinet-raised pl-[env(safe-area-inset-left)] md:flex">
      <div className="pt-[env(safe-area-inset-top)]">
        <div className="flex items-start justify-between gap-2 px-5 pb-5 pt-6">
          <Link
            to="/releve"
            viewTransition
            className="flex min-h-11 min-w-0 items-center gap-3 text-brass"
          >
            <HexSeal size={30} />
            <span className="flex flex-col">
              <span className="font-mono text-xs uppercase tracking-[0.3em] text-vellum">
                Hexamap
              </span>
              <span className="font-display text-[11px] italic leading-tight text-vellum/70">
                Cabinet de cartographie
              </span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-0.5">
            {user ? (
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                aria-label={FEEDBACK_UI.trigger}
                title={FEEDBACK_UI.triggerHint}
                className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-sheet text-vellum/55 transition-colors duration-150 hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 8v5m0 3h.01M10.3 3.9 2.6 17.4A2 2 0 0 0 4.3 20.4h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                </svg>
              </button>
            ) : null}
            <NotificationBell className="-mr-1.5" />
          </div>
        </div>
      </div>

      <div className="brass-rule mx-5 opacity-60" />

      <nav aria-label="Salles du cabinet" className="mt-5 flex-1 overflow-y-auto px-3">
        {user ? (
          <>
            <ul className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const active = isNavItemActive(item, pathname);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      viewTransition
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'press group relative flex items-center gap-3 rounded-[3px] px-3 py-2.5 text-[13.5px]',
                        active
                          ? 'bg-cabinet text-vellum'
                          : 'text-vellum/70 hover:bg-cabinet/60 hover:text-vellum',
                      ].join(' ')}
                    >
                      {active ? (
                        <span className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-brass" />
                      ) : null}
                      <span className={active ? 'text-brass' : 'text-vellum/60'}>
                        <NavGlyph path={item.glyph} />
                      </span>
                      <span className="font-medium">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="brass-rule mx-2 my-4 opacity-40" />

            <ul className="space-y-0.5">
              {SECONDARY_NAV.map((item) => {
                const active = isNavItemActive(item, pathname);
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      viewTransition
                      aria-current={active ? 'page' : undefined}
                      className={[
                        'press active:bg-cabinet-sunk flex items-center gap-3 rounded-[3px] px-3 py-2 text-[12.5px]',
                        active ? 'text-brass' : 'text-vellum/65 hover:text-vellum/80',
                      ].join(' ')}
                    >
                      <NavGlyph path={item.glyph} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* Les règles ne sont pas une salle : un repère en pied de liste, pour
                retrouver les explications depuis n'importe où dans le cabinet. */}
            <div className="brass-rule mx-2 my-3 opacity-40" />
            <ul>
              <li>
                <Link
                  to={RULES_NAV.to}
                  viewTransition
                  aria-current={isRulesPath(pathname) ? 'page' : undefined}
                  className="press active:bg-cabinet-sunk flex min-h-11 items-center gap-3 rounded-[3px] px-3 py-2 text-[12.5px] text-brass hover:text-brass-pale"
                >
                  <NavGlyph path="M12 6c-2-1.4-4.5-2-7-2v14c2.5 0 5 .6 7 2 2-1.4 4.5-2 7-2V4c-2.5 0-5 .6-7 2zM12 6v14" />
                  <span>{RULES_NAV.label}</span>
                </Link>
              </li>
            </ul>
          </>
        ) : (
          <p className="px-3 font-display text-[13px] italic leading-relaxed text-vellum/65">
            Le cabinet ouvre ses tiroirs à qui s'y présente.
          </p>
        )}
      </nav>

      <div className="border-t border-veil px-4 py-4">
        {user ? (
          <>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-vellum/60">
                {CURRENCY.label}
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[12px] font-medium tabular-nums text-brass">
                <span className="inline-block h-2 w-2 rounded-full bg-brass shadow-brass-ring" />
                {priceLabel(user.currency ?? 0)}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <PlayerName
                className="min-w-0 truncate font-display text-[13px] text-vellum/75"
                pseudo={user.pseudo ?? user.name}
                title={profileQuery.data?.title ?? null}
              />
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  invalidateSession();
                  await router.navigate({ to: '/login' });
                }}
                className="press inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] text-vellum/55 hover:text-oxide-text"
              >
                Sortir
              </button>
            </div>
            <Link
              to={ACCOUNT_NAV.to}
              aria-current={pathname === ACCOUNT_NAV.to ? 'page' : undefined}
              className={`press mt-2 inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none ${
                pathname === ACCOUNT_NAV.to ? 'text-brass' : 'text-vellum/55 hover:text-brass'
              }`}
            >
              {ACCOUNT_NAV.label}
            </Link>
          </>
        ) : (
          <Link
            to="/login"
            className="press active:bg-brass/10 inline-flex min-h-11 items-center justify-center rounded-sheet border border-brass/50 px-3 py-2 font-mono text-xs uppercase tracking-[0.18em] text-brass hover:bg-brass/10"
          >
            Entrer
          </Link>
        )}
      </div>
      {user ? <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} /> : null}
    </aside>
  );
}
