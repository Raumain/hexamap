import { Link, useRouterState } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { useSessionState } from '../../lib/session';
import { MoreSheet, type MoreSheetHandle } from './more-sheet';
import { isNavItemActive, isSecondaryRoom, MORE_SHEET, PRIMARY_NAV } from './nav-items';

function TabGlyph({ path, strokeWidth = 1.3 }: { path: string; strokeWidth?: number }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

/** Les quatre onglets de la barre basse et la feuille des salles secondaires (DESIGN_SYSTEM.md §9.2). */
export function BottomTabBar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const sessionState = useSessionState();
  const [open, setOpen] = useState(false);
  const plusRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<MoreSheetHandle>(null);

  function close() {
    setOpen(false);
    plusRef.current?.focus();
  }

  // Une session non vérifiée n'est pas une session absente : `loading`, `unavailable`
  // et invité ne montent pas la feuille des salles secondaires.
  const signedIn = sessionState.status === 'authenticated' && !sessionState.isGuest;
  const secondaryActive = isSecondaryRoom(pathname);

  return (
    <>
      <nav
        aria-label="Salles du cabinet"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-veil bg-cabinet-raised/95 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
      >
        {PRIMARY_NAV.map((item) => {
          const active = isNavItemActive(item, pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              viewTransition
              aria-current={active ? 'page' : undefined}
              className={[
                'press active:bg-cabinet-sunk relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2',
                active ? 'text-brass' : 'text-vellum/70',
              ].join(' ')}
            >
              {active ? (
                <span className="absolute inset-x-3 top-0 h-[2px] rounded-full bg-brass" />
              ) : null}
              <TabGlyph path={item.glyph} />
              <span className="font-mono text-xs uppercase tracking-[0.1em]">{item.short}</span>
            </Link>
          );
        })}

        {signedIn ? (
          <button
            ref={plusRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => (open ? sheetRef.current?.requestClose() : setOpen(true))}
            className={[
              'press active:bg-cabinet-sunk relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2',
              secondaryActive ? 'text-brass' : 'text-vellum/70',
            ].join(' ')}
          >
            {secondaryActive ? (
              <span className="absolute inset-x-3 top-0 h-[2px] rounded-full bg-brass" />
            ) : null}
            <TabGlyph path="M6 12h.01M12 12h.01M18 12h.01" strokeWidth={2.2} />
            <span className="font-mono text-xs uppercase tracking-[0.1em]">
              {MORE_SHEET.control}
            </span>
          </button>
        ) : null}
      </nav>

      {open ? (
        <MoreSheet ref={sheetRef} pathname={pathname} onClose={close} signedIn={signedIn} />
      ) : null}
    </>
  );
}
