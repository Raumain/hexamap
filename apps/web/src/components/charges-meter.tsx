import { useEffect, useRef, useState } from 'react';
import { bonusChargesLabel, CHARGES, chargesLabel, chargesSummaryLabel } from '../content/tickets';

/** Extinction d'une puce dépensée (DESIGN_SYSTEM.md §10) : un seul coup, jamais de boucle. */
const CHARGE_EXTINGUISH_MS = 260;
const NO_SLOTS: readonly number[] = [];

/** Les rangs des puces qui viennent de s'éteindre : de `charges + 1` à `before`. */
function slotRange(charges: number, before: number): number[] {
  const slots: number[] = [];
  for (let slot = charges + 1; slot <= before; slot += 1) slots.push(slot);
  return slots;
}

interface ChargesMeterProps {
  /** Solde déjà dérivé par `useChargeCountdown`, jamais la valeur brute du serveur. */
  charges: number;
  /** Seau bonus : hors plafond, sans compte à rebours, consommé avant le seau normal. */
  bonusCharges: number;
  cap: number;
  nextChargeAt: string | null;
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Présentation pure du carnet : aucune horloge ici. Le parent rend à chaque tic
 * du hook, donc le compte à rebours est recalculé à l'affichage.
 */
export function ChargesMeter({ charges, bonusCharges, cap, nextChargeAt }: ChargesMeterProps) {
  const countdown =
    nextChargeAt === null ? null : formatCountdown(new Date(nextChargeAt).getTime() - Date.now());
  // Les points sont numérotés une fois pour toutes : leur identité est le rang, jamais l'ordre d'un rendu.
  const slots = Array.from({ length: cap }, (_, slot) => slot + 1);
  const bonusSlots = Array.from({ length: bonusCharges }, (_, slot) => slot + 1);
  const label =
    bonusCharges === 0 ? chargesLabel(charges, cap) : chargesSummaryLabel(charges, bonusCharges);

  const previousCharges = useRef(charges);
  const [extinguished, setExtinguished] = useState<readonly number[]>(NO_SLOTS);

  // Une puce ne s'éteint qu'à la baisse du solde : une hausse rallume, un refetch
  // à valeur identique ne fait rien. Le minuteur est nettoyé au démontage.
  useEffect(() => {
    const before = previousCharges.current;
    previousCharges.current = charges;
    if (charges >= before) return;
    setExtinguished(slotRange(charges, before));
    const timer = window.setTimeout(() => setExtinguished(NO_SLOTS), CHARGE_EXTINGUISH_MS);
    return () => window.clearTimeout(timer);
  }, [charges]);

  return (
    <div className="space-y-2">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
        {CHARGES.title}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5" aria-hidden="true">
          {slots.map((slot) => (
            <span
              key={slot}
              className={[
                'h-2.5 w-2.5 rounded-full',
                slot <= charges ? 'bg-brass' : 'bg-vellum-edge',
                extinguished.includes(slot) ? 'charge-out' : '',
              ].join(' ')}
            />
          ))}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-vellum/75">{label}</span>
        {countdown === null ? null : (
          <span
            role="timer"
            aria-live="off"
            className="font-mono text-[11px] tabular-nums text-vellum/65"
          >
            {CHARGES.nextCharge} {countdown}
          </span>
        )}
      </div>

      {bonusCharges === 0 ? null : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-veil pt-2">
          <span aria-hidden="true" className="flex flex-wrap items-center gap-1.5">
            {bonusSlots.map((slot) => (
              <span key={slot} className="charge-bonus h-2.5 w-2.5 bg-brass" />
            ))}
          </span>
          <span className="font-mono text-[11px] tabular-nums text-brass/85">
            {bonusChargesLabel(bonusCharges)}
          </span>
        </div>
      )}
    </div>
  );
}
