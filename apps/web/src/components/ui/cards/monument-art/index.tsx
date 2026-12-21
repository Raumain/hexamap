import { type ComponentType, useEffect, useState } from 'react';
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

interface SceneProps {
  code: string;
  fallback: ComponentType;
  tone: MonumentArtTone;
  setId: MonumentArtSetId;
}

type SceneState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; registry: MonumentArtRegistry };

/** Registres déjà résolus, pour afficher la scène sans repasser par le chargement. */
const loadedRegistries = new Map<string, MonumentArtRegistry>();

function registryKey(tone: MonumentArtTone, setId: MonumentArtSetId): string {
  return `${tone}:${setId}`;
}

/**
 * Charge le lot au montage puis affiche la scène du code. Contrairement à un
 * `React.lazy` créé une fois pour toutes, chaque remontage rappelle
 * `loadMonumentArtRegistry` : après un échec réseau (promesse rejetée retirée du
 * cache), un remontage relance donc l'import au lieu de rester en erreur.
 */
function MonumentArtSetScene({ code, fallback, tone, setId }: SceneProps) {
  const key = registryKey(tone, setId);
  const [state, setState] = useState<SceneState>(() => {
    const registry = loadedRegistries.get(key);
    return registry ? { status: 'ready', registry } : { status: 'loading' };
  });

  useEffect(() => {
    const cached = loadedRegistries.get(key);
    if (cached) {
      setState((current) =>
        current.status === 'ready' && current.registry === cached
          ? current
          : { status: 'ready', registry: cached },
      );
      return;
    }
    let cancelled = false;
    loadMonumentArtRegistry(tone, setId).then(
      (registry) => {
        loadedRegistries.set(key, registry);
        if (!cancelled) setState({ status: 'ready', registry });
      },
      () => {
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, tone, setId]);

  const Fallback = fallback;
  if (state.status === 'loading') {
    return (
      <g data-monument-art-state="loading">
        <Fallback />
      </g>
    );
  }
  if (state.status === 'error') {
    return (
      <g data-monument-art-state="error">
        <Fallback />
      </g>
    );
  }
  const Scene = state.registry[code];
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
 * le même cadre SVG : aucun saut de mise en page. Après un échec, le lot est
 * retiré du cache et un remontage relance l'import.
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

  return (
    <svg
      aria-hidden="true"
      className={`monument-art monument-art--${tone} pointer-events-none absolute inset-0 h-full w-full ${className}`}
      viewBox="0 0 200 280"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      {setId && code ? (
        <MonumentArtSetScene
          key={`${tone}:${setId}:${code}`}
          code={code}
          fallback={Fallback}
          tone={tone}
          setId={setId}
        />
      ) : (
        <g data-monument-art-state="fallback">
          <Fallback />
        </g>
      )}
    </svg>
  );
}
