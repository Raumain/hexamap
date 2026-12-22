import { useState } from 'react';
import { formatReleaseDate, RELEASE_NOTES_UI } from '../../content/release-notes';
import { currentRelease, RELEASES, releaseById } from '../../content/releases';
import { markReleaseNoteSeen } from '../../lib/release-notes';
import { ReleaseNotesDialog } from '../release-notes/release-notes-dialog';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { AccountSection } from './account-section';

/**
 * L’accès permanent aux notes de version dans « Mon compte ». Le dialogue
 * s’ouvre à la demande et sa fermeture marque la version lue, comme le
 * déclencheur automatique.
 */
export function ReleaseNotesSection() {
  const latest = currentRelease();
  const previous = RELEASES.filter((release) => release.id !== latest.id);
  const [openReleaseId, setOpenReleaseId] = useState<string | null>(null);
  const openRelease = openReleaseId ? releaseById(openReleaseId) : undefined;

  function closeDialog(): void {
    if (openRelease) {
      markReleaseNoteSeen(openRelease.id);
    }
    setOpenReleaseId(null);
  }

  return (
    <>
      <AccountSection
        title={RELEASE_NOTES_UI.account.title}
        description={RELEASE_NOTES_UI.account.description}
      >
        <div className="rounded-sheet border border-veil/70 bg-cabinet-sunk px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <time
              dateTime={latest.date}
              className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/55"
            >
              {formatReleaseDate(latest.date)}
            </time>
            <span className="rounded-sheet border border-brass/40 px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-brass">
              {RELEASE_NOTES_UI.account.latestBadge}
            </span>
          </div>
          <p className="mt-1 break-words text-[15px] text-vellum">{latest.title}</p>
        </div>

        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => setOpenReleaseId(latest.id)}
        >
          {RELEASE_NOTES_UI.account.open}
        </button>

        {previous.length > 0 ? (
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-vellum/65">
              {RELEASE_NOTES_UI.account.previousTitle}
            </h3>
            <ul className="space-y-2">
              {previous.map((release) => (
                <li
                  key={release.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-sheet border border-veil/70 bg-cabinet-sunk px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55">
                      {formatReleaseDate(release.date)}
                    </span>
                    <span className="block break-words text-[14px] text-vellum">
                      {release.title}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={outlineButtonClass}
                    onClick={() => setOpenReleaseId(release.id)}
                  >
                    {RELEASE_NOTES_UI.account.openPrevious}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </AccountSection>

      {openRelease ? <ReleaseNotesDialog release={openRelease} onClose={closeDialog} /> : null}
    </>
  );
}
