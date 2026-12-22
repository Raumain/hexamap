/** Bouton contrôlé des « Retours sonores » : icône haut-parleur, état lisible. */
export function SoundToggle({
  enabled,
  onToggle,
  label,
  tone = 'dark',
}: {
  enabled: boolean;
  onToggle: () => void;
  /** Libellé constant du réglage ; l'état est porté par `aria-pressed`. */
  label: string;
  /** `paper` sur une feuille de vélin, `dark` (par défaut) sur la pièce. */
  tone?: 'paper' | 'dark';
}) {
  const paper = tone === 'paper';
  const stateClass = paper
    ? enabled
      ? 'border-brass-deep text-brass-deep'
      : 'border-brass-deep/75 text-ink-faint hover:border-brass-deep'
    : enabled
      ? 'border-brass text-brass'
      : 'border-brass/35 text-ink-faint hover:border-brass/70';
  const focusClass = paper
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-deep focus-visible:ring-offset-2 focus-visible:ring-offset-vellum'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-cabinet';

  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={label}
      onClick={onToggle}
      className={[
        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm border transition-colors duration-150',
        focusClass,
        stateClass,
      ].join(' ')}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
        className="h-4 w-4"
      >
        <path d="M4 9.5h3l4-3.5v12l-4-3.5H4z" />
        {enabled ? <path d="M15.5 9.2a3.6 3.6 0 0 1 0 5.6" /> : <path d="M18 6 6 18" />}
      </svg>
    </button>
  );
}
