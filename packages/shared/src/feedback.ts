/**
 * Domaine du signalement joueur : un bug ou une suggestion, avec une capture
 * d'écran facultative, transmis sous forme d'issue GitHub publique.
 */
export const FEEDBACK_TYPES = ['bug', 'suggestion'] as const;

export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_MESSAGE_MIN = 10;
export const FEEDBACK_MESSAGE_MAX = 4000;

export const FEEDBACK_SCREENSHOT_MAX_BYTES = 2_000_000;
export const FEEDBACK_SCREENSHOT_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export type FeedbackScreenshotMime = (typeof FEEDBACK_SCREENSHOT_MIMES)[number];

/** Plafond de signalements par joueur et par heure. */
export const FEEDBACK_RATE_LIMIT_PER_HOUR = 5;

const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_SEGMENT = /^[0-9a-f]{16,}$/i;
const OPAQUE_SEGMENT = /^[A-Za-z0-9._~-]{16,}$/;
const LONG_OPAQUE_SEGMENT = /^[A-Za-z0-9._~-]{24,}$/;

function isOpaqueSegment(segment: string): boolean {
  if (UUID_SEGMENT.test(segment) || HEX_SEGMENT.test(segment)) return true;
  if (!OPAQUE_SEGMENT.test(segment)) return false;
  if (LONG_OPAQUE_SEGMENT.test(segment)) return true;
  return /\d/.test(segment) && /[A-Za-z]/.test(segment);
}

/**
 * Nettoie la page publiée dans une issue publique : retire query et fragment,
 * puis masque tout segment opaque qui ressemble à un identifiant (UUID, hex
 * long, jeton alphanumérique) en `:id`. Un motif de route TanStack
 * (`/players/$playerId`) traverse la fonction sans être modifié.
 */
export function sanitizeFeedbackPage(page: string): string {
  const path = page.trim().split(/[?#]/, 1)[0] ?? '';
  if (!path) return '';
  return path
    .split('/')
    .map((segment) => (isOpaqueSegment(segment) ? ':id' : segment))
    .join('/');
}
