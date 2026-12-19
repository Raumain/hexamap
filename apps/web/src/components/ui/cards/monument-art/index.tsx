import { type ComponentType, type LazyExoticComponent, lazy, Suspense } from 'react';
import { LazyErrorBoundary } from '../../lazy-error-boundary';
import {
  loadMonumentArtRegistry,
  MONUMENT_ART_SET_BY_CODE,
  type MonumentArtRegistry,
  type MonumentArtSetId,
  type MonumentArtTone,
} from './registry';
import type { MonumentArtScene } from './types';

/** Scène de repli pour un code inconnu ou absent : une architecture nocturne neutre. */
const FallbackMonumentArt: MonumentArtScene = () => (
  <>
    <rect width="200" height="280" fill="var(--color-cabinet-sunk)" />
    <path
      d="M46 226 V154 L100 112 L154 154 V226 Z M78 226 V180 H122 V226 Z"
      fill="var(--color-foil-deep)"
      stroke="var(--color-brass)"
      strokeWidth="1"
    />
    <path d="M0 226 H200" stroke="var(--color-verdigris)" strokeWidth="1.2" />
  </>
);

/** Repli diurne pour un code inconnu : une architecture claire neutre. */
const FallbackMonumentDayArt: MonumentArtScene = () => (
  <>
    <rect width="200" height="280" fill="var(--color-jour-ciel-haut)" />
    <path
      d="M46 226 V154 L100 112 L154 154 V226 Z M78 226 V180 H122 V226 Z"
      fill="var(--color-jour-pierre-ombre)"
      stroke="var(--color-jour-feuille-profonde)"
      strokeWidth="1"
    />
    <path d="M0 226 H200" stroke="var(--color-jour-feuille)" strokeWidth="1.2" />
  </>
);

const MONUMENT_ART_FALLBACK: ComponentType = FallbackMonumentArt;
const MONUMENT_ART_DAY_FALLBACK: ComponentType = FallbackMonumentDayArt;

interface LazySceneProps {
  code: string;
  fallback: ComponentType;
  tone: MonumentArtTone;
  setId: MonumentArtSetId;
}

type LazyScene = LazyExoticComponent<ComponentType<LazySceneProps>>;

/** Registres résolus par les fabriques `lazy`, consultés par le composant module. */
const loadedRegistries = new Map<string, MonumentArtRegistry>();

function registryKey(tone: MonumentArtTone, setId: MonumentArtSetId): string {
  return `${tone}:${setId}`;
}

function MonumentArtSetScene({ code, fallback, tone, setId }: LazySceneProps) {
  const registry = loadedRegistries.get(registryKey(tone, setId));
  const Scene = registry?.[code];
  const Fallback = fallback;
  if (!Scene) {
    return (
      <g data-monument-art-state="fallback">
        <Fallback />
      </g>
    );
  }
  return (
    <g data-monument-art-state="ready">
      <Scene />
    </g>
  );
}

function createLazyScene(tone: MonumentArtTone, setId: MonumentArtSetId): LazyScene {
  return lazy(async () => {
    const registry = await loadMonumentArtRegistry(tone, setId);
    loadedRegistries.set(registryKey(tone, setId), registry);
    return { default: MonumentArtSetScene };
  });
}

/**
 * Huit lots paresseux créés une seule fois au chargement du module : React ne
 * déclenche l'import d'un lot qu'au premier monument qui le demande, puis
 * réutilise la même promesse et le même registre (cf. `registry.ts`).
 */
const NIGHT_SET_SCENES: Record<MonumentArtSetId, LazyScene> = {
  'set-1': createLazyScene('night', 'set-1'),
  'set-2': createLazyScene('night', 'set-2'),
  'set-3': createLazyScene('night', 'set-3'),
  'set-4': createLazyScene('night', 'set-4'),
};

const DAY_SET_SCENES: Record<MonumentArtSetId, LazyScene> = {
  'set-1': createLazyScene('day', 'set-1'),
  'set-2': createLazyScene('day', 'set-2'),
  'set-3': createLazyScene('day', 'set-3'),
  'set-4': createLazyScene('day', 'set-4'),
};

export interface MonumentEngravingProps {
  code?: string | null;
  tone?: 'night' | 'day';
  className?: string;
}

/**
 * L'illustration pleine page d'une planche Monument. Le wrapper fournit le
 * `<svg>` (`viewBox 0 0 200 280`, `slice`) ; la scène du code remplit les
 * internes, hors budget DOM. Un code inconnu rend le motif de repli.
 *
 * Les illustrations sont chargées par lot (`set-1..4`, jour/nuit) à la demande.
 * En attendant le chunk — ou si le réseau échoue — le repli occupe exactement
 * le même cadre SVG : aucun saut de mise en page.
 *
 * `tone="day"` sélectionne le registre diurne (couche superposée, opacité
 * pilotée par CSS selon `data-monument-mode`).
 */
export function MonumentEngraving({
  code,
  tone = 'night',
  className = '',
}: MonumentEngravingProps) {
  const Fallback = tone === 'day' ? MONUMENT_ART_DAY_FALLBACK : MONUMENT_ART_FALLBACK;
  const setId = code ? MONUMENT_ART_SET_BY_CODE[code] : undefined;
  const SetScene = setId ? (tone === 'day' ? DAY_SET_SCENES : NIGHT_SET_SCENES)[setId] : null;

  return (
    <svg
      aria-hidden="true"
      className={`monument-art monument-art--${tone} pointer-events-none absolute inset-0 h-full w-full ${className}`}
      viewBox="0 0 200 280"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      {setId && SetScene && code ? (
        <LazyErrorBoundary
          key={code}
          fallback={
            <g data-monument-art-state="error">
              <Fallback />
            </g>
          }
        >
          <Suspense
            fallback={
              <g data-monument-art-state="loading">
                <Fallback />
              </g>
            }
          >
            <SetScene code={code} fallback={Fallback} tone={tone} setId={setId} />
          </Suspense>
        </LazyErrorBoundary>
      ) : (
        <g data-monument-art-state="fallback">
          <Fallback />
        </g>
      )}
    </svg>
  );
}
