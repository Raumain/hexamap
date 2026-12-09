import { ATLAS_SHARE_KINDS, type AtlasShareKind } from './atlas-share';

/**
 * Le contrat de la mesure d'audience.
 *
 * Umami est chargé par `apps/web/index.html`, auto-hébergé et sans cookie. Ce
 * module ne connaît ni le navigateur ni le réseau : il ferme le vocabulaire des
 * événements et n'autorise, pour chacun, qu'une charge utile nommée. Un champ
 * inconnu est écarté, donc une adresse électronique passée par mégarde ne peut
 * pas atteindre le collecteur.
 */

export const ANALYTICS_EVENTS = ['signup', 'atlas_share', 'card_share'] as const;

export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export type AnalyticsValue = string | number | boolean;

export type AnalyticsData = Readonly<Record<string, AnalyticsValue>>;

type FieldKind = 'boolean' | 'share-kind';

const EVENT_FIELDS: Readonly<Record<AnalyticsEvent, Readonly<Record<string, FieldKind>>>> = {
  signup: { ref: 'boolean' },
  atlas_share: { kind: 'share-kind', native: 'boolean' },
  card_share: { native: 'boolean' },
};

export function isAnalyticsEvent(value: string): value is AnalyticsEvent {
  return (ANALYTICS_EVENTS as readonly string[]).includes(value);
}

export function isAtlasShareAnalyticsKind(value: string): value is AtlasShareKind {
  return (ATLAS_SHARE_KINDS as readonly string[]).includes(value);
}

/**
 * Ne garde que les champs déclarés pour l'événement, au bon type. Un champ
 * absent reste absent : un événement sans propriété n'en porte aucune.
 */
export function analyticsPayload(
  event: AnalyticsEvent,
  data: AnalyticsData = {},
): Readonly<Record<string, AnalyticsValue>> {
  const fields = EVENT_FIELDS[event];
  const payload: Record<string, AnalyticsValue> = {};

  for (const [key, field] of Object.entries(fields)) {
    const value = data[key];
    if (value === undefined) continue;

    if (field === 'boolean' && typeof value === 'boolean') {
      payload[key] = value;
      continue;
    }
    if (field === 'share-kind' && typeof value === 'string' && isAtlasShareAnalyticsKind(value)) {
      payload[key] = value;
    }
  }

  return payload;
}
