import {
  type AnalyticsData,
  type AnalyticsEvent,
  type AtlasShareKind,
  analyticsPayload,
} from '@hexamap/shared';

/**
 * La mesure d'audience, côté navigateur.
 *
 * Le collecteur Umami est chargé par `index.html`. Une mesure ne casse jamais
 * un parcours : script absent (bloqué, hors ligne, refusé) ou collecteur en
 * erreur laissent la fonction muette, sans exception.
 */

interface UmamiTracker {
  track: (name: string, data?: Record<string, unknown>) => unknown;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

export function track(event: AnalyticsEvent, data: AnalyticsData = {}): void {
  if (typeof window === 'undefined') return;

  const tracker = window.umami;
  if (tracker === undefined || typeof tracker.track !== 'function') return;

  try {
    tracker.track(event, analyticsPayload(event, data));
  } catch {
    // Un collecteur en échec ne fait jamais échouer l'action mesurée.
  }
}

/** Le partage d'une image de L'Atlas, natif ou par repli téléchargement. */
export function trackAtlasShare(kind: AtlasShareKind, native: boolean): void {
  track('atlas_share', { kind, native });
}

/** Le partage de l'image d'une carte depuis Le Cartel, natif ou par repli. */
export function trackCardShare(native: boolean): void {
  track('card_share', { native });
}
