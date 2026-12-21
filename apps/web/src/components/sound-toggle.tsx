/** Bouton contrôlé des « Retours sonores » : icône haut-parleur, état lisible. */
export function SoundToggle({
  enabled,
  onToggle,
  labelOn,
  labelOff,
}: {
  enabled: boolean;
  onToggle: () => void;
  labelOn: string;
  labelOff: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={enabled ? labelOff : labelOn}
      onClick={onToggle}
      className={[
        'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-sm border transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-vellum',
        enabled
          ? 'border-brass text-brass'
          : 'border-brass/35 text-ink-faint hover:border-brass/70',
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
