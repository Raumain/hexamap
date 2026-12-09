import { Link } from '@tanstack/react-router';
import { type Ref, useId } from 'react';
import { Sheet, type SheetHandle } from '../ui/sheet';
import {
  ACCOUNT_NAV,
  isAccountPath,
  isNavItemActive,
  MORE_SHEET,
  SECONDARY_NAV,
} from './nav-items';

/** Poignée exposée à la barre d'onglets : le cinquième contrôle ferme comme un appui sur le fond. */
export type MoreSheetHandle = SheetHandle;

interface MoreSheetProps {
  pathname: string;
  onClose: () => void;
  ref?: Ref<MoreSheetHandle>;
}

/** La feuille des salles secondaires, ouverte par le cinquième onglet mobile. */
export function MoreSheet({ pathname, onClose, ref }: MoreSheetProps) {
  const titleId = useId();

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
            className="press active:bg-cabinet-sunk inline-flex min-h-11 min-w-11 items-center justify-center rounded-[2px] border border-veil px-2 font-mono text-[9px] uppercase tracking-[0.14em] text-vellum/70 hover:border-brass/40 hover:text-brass"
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
                  'press active:bg-cabinet-sunk flex min-h-[44px] items-center gap-3 rounded-[2px] px-1 text-[13.5px]',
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

      {/* Le compte n'est pas une salle : il vit en pied, comme dans le rail desktop. */}
      <div className="mt-3 shrink-0 border-t border-veil pt-3">
        <Link
          to={ACCOUNT_NAV.to}
          onClick={onClose}
          aria-current={isAccountPath(pathname) ? 'page' : undefined}
          className={[
            'press active:bg-cabinet-sunk flex min-h-[44px] items-center rounded-[2px] px-1 text-[13.5px]',
            isAccountPath(pathname) ? 'text-brass' : 'text-vellum/70 hover:text-brass',
          ].join(' ')}
        >
          {ACCOUNT_NAV.label}
        </Link>
      </div>
    </Sheet>
  );
}
