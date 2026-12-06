import {
  ATLAS_SHARE_KINDS,
  type AtlasShare,
  type AtlasShareKind,
  referralLink,
  SHARE_IMAGE_MIME,
  SHARE_KIND_LABELS,
  shareDescription,
  shareFileName,
  shareInvitation,
} from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { ATLAS_SHARE, coveragePercent, shareCountsLine } from '../content/atlas';
import { trackAtlasShare } from '../lib/analytics';
import { atlasSummaryQueryOptions } from '../lib/atlas';
import {
  atlasShareQueryOptions,
  composeAtlasShareImage,
  sortShareRegions,
} from '../lib/atlas-share';
import { referralQueryOptions } from '../lib/referral';
import { copyShareText, downloadImage, shareImage } from '../lib/share';
import { outlineButtonClass, primaryButtonClass } from './ui/button-classes';
import { OverlayPortal } from './ui/overlay-portal';

/**
 * Le bouton « Partager » de L'Atlas : il ne charge rien avant d'ouvrir la
 * modale, et la modale réutilise les requêtes de la salle (TanStack déduplique).
 */
export function AtlasShareButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={primaryButtonClass}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {ATLAS_SHARE.action}
      </button>
      {open ? <AtlasShareDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

interface AtlasShareDialogProps {
  onClose: () => void;
}

function AtlasShareDialog({ onClose }: AtlasShareDialogProps) {
  const titleId = useId();
  const panelId = useId();
  const share = useQuery(atlasShareQueryOptions());
  const summary = useQuery(atlasSummaryQueryOptions());
  // Le même résumé que celui du Compte : TanStack déduplique. Tant qu'il n'est
  // pas là — ou si la route échoue —, l'origine de la page reste le repli.
  const referral = useQuery(referralQueryOptions());
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const shareUrl = referral.data ? referralLink(origin, referral.data.code) : origin;

  const [kind, setKind] = useState<AtlasShareKind>('MAP');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'composing' | 'ready' | 'error'>('composing');
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const runRef = useRef(0);

  const shareData = share.data ?? null;
  const summaryData = summary.data ?? null;
  const dataReady = shareData !== null && summaryData !== null;
  const ready = status === 'ready' && blobRef.current !== null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const composeNow = useCallback(async () => {
    if (shareData === null || summaryData === null) return;

    const run = runRef.current + 1;
    runRef.current = run;
    setStatus('composing');
    setPreviewUrl(null);
    setAnnouncement(null);
    blobRef.current = null;

    try {
      const blob = await composeAtlasShareImage(kind, shareData, summaryData, shareUrl);
      if (runRef.current !== run) return;
      const url = URL.createObjectURL(blob);
      if (objectUrlRef.current !== null) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = url;
      blobRef.current = blob;
      setPreviewUrl(url);
      setStatus('ready');
    } catch {
      if (runRef.current !== run) return;
      setStatus('error');
    }
  }, [kind, shareData, summaryData, shareUrl]);

  useEffect(() => {
    void composeNow();
    return () => {
      runRef.current += 1;
      if (objectUrlRef.current !== null) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      blobRef.current = null;
    };
  }, [composeNow]);

  async function handleShare(): Promise<void> {
    const blob = blobRef.current;
    if (blob === null || shareData === null) return;

    const file = new File([blob], shareFileName(kind), { type: SHARE_IMAGE_MIME });
    const text = shareInvitation(shareData.pseudo, shareData.counts, shareUrl);

    setAnnouncement(null);
    const outcome = await shareImage(file, text, SHARE_KIND_LABELS[kind]);
    if (outcome === 'shared') {
      trackAtlasShare(kind, true);
      return;
    }
    // Une annulation est un geste du joueur : elle n'est pas un partage.
    if (outcome === 'cancelled') return;

    const copied = await copyShareText(text);
    downloadImage(blob, shareFileName(kind));
    trackAtlasShare(kind, false);
    setAnnouncement(copied ? ATLAS_SHARE.statusDownloadedCopied : ATLAS_SHARE.statusDownloaded);
  }

  function handleDownload(): void {
    const blob = blobRef.current;
    if (blob === null) return;
    downloadImage(blob, shareFileName(kind));
    trackAtlasShare(kind, false);
    setAnnouncement(ATLAS_SHARE.statusDownloaded);
  }

  function handleRetry(): void {
    if (share.isError) void share.refetch();
    if (summary.isError) void summary.refetch();
    void composeNow();
  }

  function handleTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = ATLAS_SHARE_KINDS.indexOf(kind);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next =
      ATLAS_SHARE_KINDS[(index + step + ATLAS_SHARE_KINDS.length) % ATLAS_SHARE_KINDS.length] ??
      kind;
    setKind(next);
  }

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-50" role="presentation">
        <div className="absolute inset-0 bg-cabinet/80" onClick={onClose} aria-hidden="true" />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-x-3 top-1/2 z-50 max-h-[90vh] -translate-y-1/2 overflow-y-auto rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted md:inset-x-auto md:left-1/2 md:w-[600px] md:-translate-x-1/2 md:p-6"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl text-vellum">
              {ATLAS_SHARE.modalTitle}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className={`${outlineButtonClass} min-w-11 px-3`}
            >
              {ATLAS_SHARE.close}
            </button>
          </div>

          <div
            role="tablist"
            aria-label={ATLAS_SHARE.tabsLabel}
            onKeyDown={handleTabKeyDown}
            className="mt-4 flex flex-wrap gap-2"
          >
            {ATLAS_SHARE_KINDS.map((candidate) => {
              const selected = candidate === kind;
              return (
                <button
                  key={candidate}
                  type="button"
                  role="tab"
                  id={`${panelId}-tab-${candidate}`}
                  aria-selected={selected}
                  aria-controls={`${panelId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setKind(candidate)}
                  className={[
                    'inline-flex min-h-11 items-center justify-center rounded-[2px] border px-4 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors duration-150',
                    selected
                      ? 'border-brass bg-brass/10 text-brass'
                      : 'border-veil text-vellum/70 hover:border-brass/40 hover:text-brass',
                  ].join(' ')}
                >
                  {SHARE_KIND_LABELS[candidate]}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`${panelId}-panel`}
            aria-labelledby={`${panelId}-tab-${kind}`}
            className="mt-4"
          >
            {share.isPending || summary.isPending ? (
              <p className="text-sm text-vellum/70">{ATLAS_SHARE.loading}</p>
            ) : null}

            {share.isError || summary.isError ? (
              <div className="space-y-3 rounded-sheet border border-danger/45 bg-danger/10 p-4">
                <p role="alert" className="text-sm text-vellum">
                  {ATLAS_SHARE.error}
                </p>
                <button type="button" onClick={handleRetry} className={outlineButtonClass}>
                  {ATLAS_SHARE.retry}
                </button>
              </div>
            ) : null}

            {dataReady && shareData !== null ? (
              <div className="space-y-4">
                <div className="flex min-h-[240px] items-center justify-center rounded-sheet border border-veil bg-cabinet-sunk p-3">
                  {status === 'composing' ? (
                    <p className="text-sm text-vellum/70">{ATLAS_SHARE.composing}</p>
                  ) : null}

                  {status === 'error' ? (
                    <div className="space-y-3 text-center">
                      <p role="alert" className="text-sm text-vellum">
                        {ATLAS_SHARE.error}
                      </p>
                      <button type="button" onClick={handleRetry} className={outlineButtonClass}>
                        {ATLAS_SHARE.retry}
                      </button>
                    </div>
                  ) : null}

                  {status === 'ready' && previewUrl !== null ? (
                    <img
                      src={previewUrl}
                      alt={shareDescription(kind, shareData.counts)}
                      className="mx-auto max-h-[46vh] w-auto max-w-full rounded-[2px] border border-veil"
                    />
                  ) : null}
                </div>

                <div className="space-y-3">
                  <p className="text-xs text-vellum/70">{shareCountsLine(shareData.counts)}</p>
                  {kind === 'STATS' ? <ShareCompletenessList share={shareData} /> : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleShare();
                    }}
                    disabled={!ready}
                    className={primaryButtonClass}
                  >
                    {ATLAS_SHARE.shareImage}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={!ready}
                    className={outlineButtonClass}
                  >
                    {ATLAS_SHARE.downloadImage}
                  </button>
                </div>

                <p role="status" aria-live="polite" className="min-h-[1.25rem] text-xs text-brass">
                  {announcement ?? ''}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}

function ShareCompletenessList({ share }: { share: AtlasShare }) {
  const regions = sortShareRegions(share.regions);

  return (
    <section>
      <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-vellum/60">
        {ATLAS_SHARE.completenessTitle}
      </h3>
      {regions.length === 0 ? (
        <p className="mt-2 text-xs text-vellum/70">{ATLAS_SHARE.emptyRegions}</p>
      ) : (
        <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-vellum/70">
          {regions.map((region) => (
            <li key={region.code} className="flex items-baseline justify-between gap-3">
              <span className="truncate">{region.nom}</span>
              <span className="font-mono tabular-nums text-brass">
                {coveragePercent(region.communesOwned, region.communesTotal)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
