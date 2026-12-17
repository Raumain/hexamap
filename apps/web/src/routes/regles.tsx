import { createFileRoute, Link } from '@tanstack/react-router';
import { LEGAL_LINKS, LEGAL_PAGES_ENABLED } from '../content/legal';
import { REGLES } from '../content/regles';

export const Route = createFileRoute('/regles')({
  component: ReglesPage,
});

const CARD = 'rounded-sheet border border-veil bg-cabinet-raised px-4 py-5';
const HEADING = 'font-display text-lg font-semibold text-vellum';

function ReglesPage() {
  return (
    <section>
      <header>
        <p className="salon-eyebrow">{REGLES.eyebrow}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-vellum md:text-5xl">
          {REGLES.title}
        </h1>
        <div className="brass-rule mt-5 w-24" />
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-vellum/70">
          {REGLES.subtitle}
        </p>
      </header>

      <div className="mt-8 grid items-start gap-6 md:grid-cols-2">
        {REGLES.sections.map((section) => (
          <article key={section.id} className={CARD}>
            <h2 className={HEADING}>{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-[13px] leading-relaxed text-vellum/70">
                {paragraph}
              </p>
            ))}
            {'items' in section ? (
              <ul className="mt-3 flex flex-col gap-2">
                {section.items.map((item) => (
                  <li
                    key={item}
                    className="flex items-baseline gap-2 text-[13px] leading-relaxed text-vellum/70"
                  >
                    <span aria-hidden="true" className="font-mono text-brass">
                      ·
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>

      <footer className="mt-12 border-t border-veil pt-8">
        <nav
          aria-label={REGLES.footer.navLabel}
          className="flex flex-wrap items-center gap-x-5 gap-y-1"
        >
          <Link
            to="/"
            className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
          >
            {REGLES.footer.discovery}
          </Link>
          <Link
            to="/decouverte"
            className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
          >
            {REGLES.footer.discoveryWithoutAccount}
          </Link>
          <Link
            to="/rarete"
            className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
          >
            {REGLES.footer.rarete}
          </Link>
          <Link
            to="/register"
            className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-brass transition-colors duration-150 hover:text-brass-pale"
          >
            {REGLES.footer.register}
          </Link>
          {LEGAL_PAGES_ENABLED
            ? LEGAL_LINKS.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className="inline-flex min-h-11 items-center font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/65 transition-colors duration-150 hover:text-brass"
                >
                  {link.label}
                </Link>
              ))
            : null}
        </nav>
      </footer>
    </section>
  );
}
