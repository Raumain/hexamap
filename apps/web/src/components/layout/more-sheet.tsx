import { Link, useRouter } from '@tanstack/react-router';
import { type Ref, useId } from 'react';
import { signOut } from '../../lib/auth';
import { useInvalidateSession } from '../../lib/session';
import { Sheet, type SheetHandle } from '../ui/sheet';
import {
  ACCOUNT_NAV,
  isAccountPath,
  isNavItemActive,
  isRulesPath,
  MORE_SHEET,
  RULES_NAV,
  SECONDARY_NAV,
} from './nav-items';

/** Poignée exposée à la barre d'onglets : le cinquième contrôle ferme comme un appui sur le fond. */
export type MoreSheetHandle = SheetHandle;

interface MoreSheetProps {
  pathname: string;
  onClose: () => void;
  /** Seuls les utilisateurs de cabinet authentifiés (jamais invités) voient la sortie. */
  signedIn: boolean;
  ref?: Ref<MoreSheetHandle>;
}

/** La feuille des salles secondaires, ouverte par le cinquième onglet mobile. */
export function MoreSheet({ pathname, onClose, signedIn, ref }: MoreSheetProps) {
  const titleId = useId();
  const router = useRouter();
  const invalidateSession = useInvalidateSession();

  return (
    <Sheet
      ref={ref}
      onClose={onClose}
      labelledBy={titleId}
      motion="rise"
      grip
      containerClassName="fixed inset-0 z-50 md:hidden"
      panelClassName="fixed inset-x-0 bottom-0 z-50 flex max-h-[76vh] flex-col rounded-t-panel border-t border-brass/30 bg-cabinet-raised pt-5 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lifted"
      header={(close) => (
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="font-display text-xl text-vellum">
            {MORE_SHEET.title}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={MORE_SHEET.close}
            className="press active:bg-cabinet-sunk inline-flex min-h-11 min-w-11 items-center justify-center rounded-sheet border border-veil px-2 font-mono text-xs uppercase tracking-[0.14em] text-vellum/70 hover:border-brass/40 hover:text-brass"
          >
            {MORE_SHEET.close}
          </button>
        </div>
      )}
    >
      <ul className="mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {SECONDARY_NAV.map((item) => {
          const active = isNavItemActive(item, pathname);
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                viewTransition
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={[
                  'press active:bg-cabinet-sunk flex min-h-[44px] items-center gap-3 rounded-sheet px-1 text-[13.5px]',
                  active ? 'text-brass' : 'text-vellum/70',
                ].join(' ')}
              >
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
                  <path d={item.glyph} />
                </svg>
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Le compte et les règles ne sont pas des salles : ils vivent en pied. */}
      <div className="mt-3 shrink-0 border-t border-veil pt-3">
        <Link
          to={RULES_NAV.to}
          viewTransition
          onClick={onClose}
          aria-current={isRulesPath(pathname) ? 'page' : undefined}
          className={[
            'press active:bg-cabinet-sunk flex min-h-[44px] items-center gap-3 rounded-sheet px-1 text-[13.5px]',
            isRulesPath(pathname) ? 'text-brass' : 'text-vellum/70 hover:text-brass',
          ].join(' ')}
        >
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
            <path d="M12 6c-2-1.4-4.5-2-7-2v14c2.5 0 5 .6 7 2 2-1.4 4.5-2 7-2V4c-2.5 0-5 .6-7 2zM12 6v14" />
          </svg>
          <span>{RULES_NAV.label}</span>
        </Link>
        <Link
          to={ACCOUNT_NAV.to}
          onClick={onClose}
          aria-current={isAccountPath(pathname) ? 'page' : undefined}
          className={[
            'press active:bg-cabinet-sunk flex min-h-[44px] items-center rounded-sheet px-1 text-[13.5px]',
            isAccountPath(pathname) ? 'text-brass' : 'text-vellum/70 hover:text-brass',
          ].join(' ')}
        >
          {ACCOUNT_NAV.label}
        </Link>
        {signedIn ? (
          <button
            type="button"
            onClick={async () => {
              onClose();
              await signOut();
              invalidateSession();
              await router.navigate({ to: '/login' });
            }}
            className="press active:bg-cabinet-sunk flex min-h-[44px] w-full items-center rounded-sheet px-1 text-left text-[13.5px] text-vellum/70 hover:text-oxide-text"
          >
            {MORE_SHEET.signOut}
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}
