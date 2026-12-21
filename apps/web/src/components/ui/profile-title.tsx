interface ProfileTitleProps {
  /** Le libellé résolu par le serveur ; jamais une clé de secret. */
  title: string;
  className?: string;
}

/**
 * Le titre choisi, posé **à droite du pseudo** (voir `PlayerName`). C'est un
 * libellé reçu du serveur :
 * ce composant ne connaît ni le catalogue ni la clé, et n'affiche donc jamais
 * un secret non acquis. La pastille reprend la teinte de laiton des badges
 * existants (DESIGN_SYSTEM.md §7.7) sans ajouter de couleur hors jetons.
 */
export function ProfileTitle({ title, className = '' }: ProfileTitleProps) {
  return (
    <span
      className={`inline-flex items-center rounded-[2px] border border-brass/20 bg-brass/5 px-1.5 py-px font-mono text-[11px] leading-none font-normal uppercase not-italic tracking-[0.12em] text-brass/85 ${className}`}
    >
      <span className="sr-only">Titre : </span>
      {title}
    </span>
  );
}
