import { type ReactNode, useId } from 'react';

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
        className={`font-display text-xl font-semibold ${danger ? 'text-oxide' : 'text-vellum'}`}
      >
        {title}
      </h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-vellum/70">{description}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}
