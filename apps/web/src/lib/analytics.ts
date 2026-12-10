import {
  type AnalyticsData,
  type AnalyticsEvent,
  type AtlasShareKind,
  analyticsPayload,
  isAnalyticsHost,
} from '@hexamap/shared';

/**
 * La mesure d'audience, côté navigateur.
 *
 * Le collecteur Umami est installé par ce module, et seulement sur le domaine
 * public. Une mesure ne casse jamais un parcours : script absent (bloqué, hors
 * ligne, refusé) ou collecteur en erreur laissent la fonction muette, sans
 * exception.
 */

interface UmamiTracker {
  track: (name: string, data?: Record<string, unknown>) => unknown;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const UMAMI_ORIGIN = 'https://stats.hexamap.fr';
const UMAMI_WEBSITE_ID = '7e7ae756-b061-483e-b979-a0d76e5710a5';

let analyticsInstalled = false;

/**
 * Installe le collecteur Umami, et lui seul : le rejeu de session
 * (`recorder.js`) n'est délibérément jamais chargé, car l'exemption de
 * consentement qui couvre une statistique anonyme ne couvre pas
 * l'enregistrement d'un parcours individuel.
 *
 * Rien n'est chargé hors du domaine public : une build locale, une
 * prévisualisation ou le banc e2e (`hexamap.test`) restent muets.
 */
export function installAnalytics(): void {
  if (analyticsInstalled) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!isAnalyticsHost(window.location.hostname)) return;

  analyticsInstalled = true;

  const script = document.createElement('script');
  script.defer = true;
  script.src = `${UMAMI_ORIGIN}/script.js`;
  script.dataset.websiteId = UMAMI_WEBSITE_ID;
  document.head.append(script);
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
