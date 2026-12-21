import { Link } from '@tanstack/react-router';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { ROOM_RULES, ROOM_RULES_UI, type RoomRuleKey } from '../../content/rules';

interface RoomHeaderProps {
  readonly room: RoomRuleKey;
  readonly eyebrow: string;
  readonly title: string;
  readonly titleClassName?: string;
  readonly subtitle: string;
  readonly subtitleClassName?: string;
  /** Actions de la salle, placées à droite du titre et du bouton « ? ». */
  readonly actions?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string;
}

/**
 * L'en-tête d'une salle, avec la petite icône « ? » placée juste à droite du
 * titre : elle ouvre et referme le panneau des règles de la salle dans le flux,
 * sans masquer ni déborder la mise en page (DESIGN_SYSTEM.md §8.23).
 *
 * Le bouton est une cible tactile de 44 × 44 px (`min-h-11 min-w-11`), porte
 * `aria-expanded` et `aria-controls`, se ferme au clic ou avec Échap et rend
 * le focus au bouton. Le panneau ne contient que des `<p>` : aucun `h1`/`h2`
 * ni `<li>`, donc aucune collision avec les comptages E2E des salles.
 */
export function RoomHeader({
  room,
  eyebrow,
  title,
  titleClassName = 'text-4xl md:text-5xl',
  subtitle,
  subtitleClassName = 'text-[15px] leading-relaxed text-vellum/70',
  actions,
  children,
  className = '',
}: RoomHeaderProps) {
  const rule = ROOM_RULES[room];
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const heading = (
    <h1
      className={`min-w-0 font-display ${titleClassName} font-semibold tracking-tight text-vellum`}
    >
      {title}
    </h1>
  );
  const rulesButton = (
    <button
      ref={buttonRef}
      type="button"
      aria-label={ROOM_RULES_UI.buttonLabel(title)}
      aria-expanded={open}
      aria-controls={panelId}
      title={ROOM_RULES_UI.summary}
      onClick={() => setOpen((current) => !current)}
      className="group inline-flex min-h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center rounded-full text-brass/70 transition-colors duration-150 hover:text-brass-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-brass/30 font-mono text-[12px] leading-none transition-colors duration-150 group-hover:border-brass/60"
      >
        ?
      </span>
    </button>
  );

  return (
    <header className={className}>
      <p className="salon-eyebrow">{eyebrow}</p>
      {actions === undefined ? (
        <div className="mt-3 flex items-start justify-between gap-3">
          {heading}
          {rulesButton}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1">
            {heading}
            {rulesButton}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        </div>
      )}
      <div className="brass-rule mt-5 w-24" />
      <p className={`mt-4 ${subtitleClassName}`}>{subtitle}</p>
      {children}

      {open ? (
        <section
          id={panelId}
          aria-label={ROOM_RULES_UI.panelLabel(title)}
          className="mt-5 min-w-0 rounded-sheet border border-veil bg-cabinet-raised px-4 py-4 md:px-5"
        >
          <div className="space-y-2.5">
            {rule.points.map((point) => (
              <p
                key={point}
                className="flex min-w-0 items-baseline gap-2.5 text-[13.5px] leading-relaxed text-vellum/70"
              >
                <span aria-hidden="true" className="shrink-0 font-mono text-brass">
                  ·
                </span>
                <span className="min-w-0 break-words">{point}</span>
              </p>
            ))}
          </div>

          <Link
            to="/regles"
            className="mt-3 inline-flex min-h-11 items-center font-mono text-xs uppercase tracking-[0.14em] text-brass transition-colors duration-150 hover:text-brass-pale focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
          >
            {ROOM_RULES_UI.homeLink}
          </Link>
        </section>
      ) : null}
    </header>
  );
}
