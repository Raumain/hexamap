import type { PalmaresBadgeKey, PalmaresPeriodKind } from '@hexamap/shared';
import { badgePeriodLabel, PALMARES_BADGE_LABELS } from '@hexamap/shared';

interface PalmaresBadgeProps {
  /** Le métal du podium ; `OR` pour le sommet du jour. */
  metal: PalmaresBadgeKey;
  periodKind: PalmaresPeriodKind;
  /** Le libellé serveur de la période (`2026-W49`, `2026-12-03`). */
  periodLabel: string;
  size?: number;
  className?: string;
}

/**
 * Le badge de concours (DESIGN_SYSTEM.md §7.7) — une pastille teintée du métal et
 * son hexagone plein. Un seul nœud DOM : l'hexagone est un `::before`
 * (`.palmares-badge` de `styles.css`). Distinct du sceau de rareté et du sceau de
 * fonte : trois marques, trois composants, trois rôles. Le libellé de période est
 * le seul à être calculé, par `badgePeriodLabel` ; aucune date n'est dérivée ici.
 */
export function PalmaresBadge({
  metal,
  periodKind,
  periodLabel,
  size,
  className = '',
}: PalmaresBadgeProps) {
  const label = `${PALMARES_BADGE_LABELS[metal]} — ${badgePeriodLabel(periodKind, periodLabel)}`;

  return (
    <span
      role="img"
      aria-label={label}
      data-metal={metal}
      className={`palmares-badge shrink-0 ${className}`}
      style={{ width: size ?? 20, height: size ?? 20 }}
    />
  );
}
