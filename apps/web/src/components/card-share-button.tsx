import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { CARD_DETAIL } from '../content/card-detail';
import { type CardShareCard, shareCardImage } from '../lib/card-share';
import { referralShareUrl } from '../lib/referral';

interface CardShareButtonProps {
  card: CardShareCard;
  /**
   * Reçoit le message d'une issue qui mérite d'être annoncée. L'annonce est
   * rendue par la route, en pleine largeur sous l'en-tête : dans la colonne de
   * droite elle élargissait un `shrink-0` et chevauchait le nom de la salle à
   * 390 px.
   */
  onStatus?: (message: string) => void;
}

/**
 * Le partage d'une carte depuis Le Cartel : une icône de la taille d'une cible
 * tactile, sans cadre, dans le vocabulaire du bouton « Retour » voisin.
 *
 * L'état React ne sert qu'à la commande grossière — occupé — jamais au dessin :
 * l'image est composée au canvas par `lib/card-share.ts`.
 */
export function CardShareButton({ card, onStatus }: CardShareButtonProps) {
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const label = busy ? CARD_DETAIL.sharePending : CARD_DETAIL.shareAction;

  async function handleShare(): Promise<void> {
    setBusy(true);
    onStatus?.('');
    // Le lien se résout au clic, jamais au montage : la page d'une carte ne
    // crée pas de code de parrainage pour chaque visite. Un échec de la route
    // rend l'origine nue, sans annonce ni blocage.
    const url = await referralShareUrl(queryClient, window.location.origin);
    const outcome = await shareCardImage(card, url);
    setBusy(false);

    switch (outcome) {
      case 'shared':
      case 'cancelled':
        // Le système a parlé, ou le joueur a annulé : aucune annonce.
        return;
      case 'fallback-copied':
        onStatus?.(CARD_DETAIL.shareDownloadedCopied);
        return;
      case 'fallback':
        onStatus?.(CARD_DETAIL.shareDownloaded);
        return;
      case 'error':
        onStatus?.(CARD_DETAIL.shareError);
    }
  }

  return (
    <button
      type="button"
      onClick={() => {
        void handleShare();
      }}
      disabled={busy}
      aria-busy={busy}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[2px] text-brass/85 transition-colors duration-150 hover:text-brass disabled:opacity-40"
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="6" cy="12" r="2.4" />
        <circle cx="18" cy="6" r="2.4" />
        <circle cx="18" cy="18" r="2.4" />
        <path d="M8.2 10.9l7.6-3.8M8.2 13.1l7.6 3.8" />
      </svg>
    </button>
  );
}
