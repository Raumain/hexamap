import { type ReactNode, useId } from 'react';
import { ACCOUNT_ROOM } from '../../content/account';
import { useSoundPreference } from '../../lib/sound-preference';
import { SoundToggle } from '../sound-toggle';

/**
 * Le châssis d’une section de « Mon compte » : un titre, une phrase, et le
 * contenu. Il vit hors de la route pour que les sections composées — comme le
 * parrainage — le partagent sans le recopier.
 */
export interface AccountSectionProps {
  title: string;
  description: string;
  children: ReactNode;
  danger?: boolean;
}

export function AccountSection({
  title,
  description,
  children,
  danger = false,
}: AccountSectionProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={`rounded-sheet border p-5 md:p-6 ${
        danger ? 'border-oxide/45 bg-cabinet-raised' : 'border-veil bg-cabinet-raised'
      }`}
    >
      <h2
        id={headingId}
        className={`font-display text-xl font-semibold ${danger ? 'text-oxide-text' : 'text-vellum'}`}
      >
        {title}
      </h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/70">{description}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}

/**
 * Réglage des « Retours sonores » : la préférence unifiée vit dans
 * `localStorage`, se reflète immédiatement et reste désactivée par défaut.
 */
export function SoundPreferenceToggle() {
  const { enabled, setEnabled } = useSoundPreference();

  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block font-mono text-[11px] uppercase tracking-[0.18em] text-vellum/65">
          {ACCOUNT_ROOM.preferences.soundLabel}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-vellum/60">
          {ACCOUNT_ROOM.preferences.soundHint}
        </span>
      </span>
      <SoundToggle
        enabled={enabled}
        onToggle={() => setEnabled(!enabled)}
        labelOn={ACCOUNT_ROOM.preferences.soundOn}
        labelOff={ACCOUNT_ROOM.preferences.soundOff}
      />
    </div>
  );
}
