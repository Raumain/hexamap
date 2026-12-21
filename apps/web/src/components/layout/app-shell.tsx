import { CIRCLES_ENABLED } from '@hexamap/shared';
import { Link, Navigate, useRouterState } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { FEEDBACK_UI } from '../../content/feedback';
import { LEGAL_LINKS, LEGAL_PAGES_ENABLED } from '../../content/legal';
import { CURRENCY, priceLabel } from '../../content/market';
import { useSessionState } from '../../lib/session';
import { FeedbackDialog } from '../feedback/feedback-dialog';
import { ReleaseNotesGate } from '../release-notes/release-notes-gate';
import { BottomTabBar } from './bottom-tab-bar';
import { HexSeal } from './hex-seal';
import { isRulesPath, RULES_NAV, salonForPath } from './nav-items';
import { NotificationBell } from './notification-bell';
import { PwaUpdatePrompt } from './pwa-update-prompt';
import { Sidebar } from './sidebar';

function isClassicCabinetPath(pathname: string): boolean {
  const roots = [
    '/releve',
    '/collection',
    '/tableau',
    '/tableaux',
    '/atelier',
    '/friends',
    '/guichet',
    '/quetes',
    ...(CIRCLES_ENABLED ? ['/cercles'] : []),
    '/patrimoine',
    '/souhaits',
    '/market',
    '/achievements',
    '/atlas',
    '/palmares',
    '/boutique',
    '/compte',
    '/tickets',
  ];
  return roots.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

function MobileHeader() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const session = useSessionState();
  const user = session.status === 'authenticated' && !session.isGuest ? session.user : undefined;
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-veil bg-cabinet/90 pt-[env(safe-area-inset-top)] backdrop-blur-sm md:hidden">
        <div className="flex h-14 items-center justify-between gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          <Link to="/releve" className="flex min-h-11 min-w-0 items-center gap-2.5 text-brass">
            <HexSeal size={22} />
            <span className="truncate font-display text-[17px] font-semibold leading-none text-vellum">
              {salonForPath(pathname)}
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              to={RULES_NAV.to}
              viewTransition
              aria-label={RULES_NAV.label}
              title={RULES_NAV.label}
              aria-current={isRulesPath(pathname) ? 'page' : undefined}
              className={`press active:bg-cabinet-sunk inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none ${
                isRulesPath(pathname) ? 'text-brass' : 'text-vellum/70'
              }`}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 6c-2-1.4-4.5-2-7-2v14c2.5 0 5 .6 7 2 2-1.4 4.5-2 7-2V4c-2.5 0-5 .6-7 2zM12 6v14" />
              </svg>
            </Link>
            {user ? (
              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                aria-label={FEEDBACK_UI.trigger}
                title={FEEDBACK_UI.triggerHint}
                className="press active:bg-cabinet-sunk inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] text-vellum/55 hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
              >
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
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
            <NotificationBell />
            {user ? (
              <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-brass">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-brass" />
                {priceLabel(user.currency ?? 0)}
                <span className="sr-only">{CURRENCY.label}</span>
              </span>
            ) : (
              <Link
                to="/login"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center font-mono text-xs uppercase tracking-[0.16em] text-brass"
              >
                Entrer
              </Link>
            )}
          </div>
        </div>
      </header>
      {user ? <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} /> : null}
    </>
  );
}

/** La coquille du cabinet : rail, en-tête mobile, contenu, barre basse. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const session = useSessionState();
  const isGuest = session.status === 'authenticated' && session.isGuest;

  // Un invité ne circule pas dans les salles classiques du cabinet : il reste
  // sur la Découverte tant qu'il n'a pas créé de compte. La vitrine `/` lui
  // reste accessible.
  if (isGuest && isClassicCabinetPath(pathname)) {
    return <Navigate to="/decouverte" replace />;
  }

  // La présentation publique et la découverte portent leur propre coquille
  // (en-tête, `<main>`, pied) : le rail et la barre d'onglets ne s'y montent pas.
  if (pathname === '/' || pathname === '/decouverte') {
    return (
      <>
        {children}
        <PwaUpdatePrompt />
      </>
    );
  }

  const year = new Date().getFullYear();

  return (
    <div className="min-h-dvh">
      <Sidebar />
      <MobileHeader />

      <div className="md:pl-[calc(232px+env(safe-area-inset-left))]">
        <main
          key={pathname}
          className="enter-salon gutter-safe mx-auto w-full max-w-[1600px] pb-28 pt-6 md:pb-16 md:pt-10"
        >
          {children}
        </main>

        <footer className="gutter-safe mx-auto w-full max-w-[1600px] pb-28 md:pb-10">
          <div className="brass-rule opacity-25" />
          {LEGAL_PAGES_ENABLED ? (
            <nav
              className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2"
              aria-label="Informations légales"
            >
              {LEGAL_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.18em] text-vellum/60 transition-colors duration-150 hover:text-brass"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          ) : null}
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/65">
            Hexamap · Cabinet de cartographie · {year}
          </p>
        </footer>
      </div>

      <BottomTabBar />
      <ReleaseNotesGate />
      <PwaUpdatePrompt />
    </div>
  );
}
