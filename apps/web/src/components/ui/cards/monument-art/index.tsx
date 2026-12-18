import type { ComponentType } from 'react';
import {
  AlignementsCarnacArt,
  BasiliqueFourviereArt,
  ChateauChambordArt,
  CitadelleBesanconArt,
  RempartsSaintMaloArt,
  TourEiffelArt,
} from './set-1';
import {
  AlignementsCarnacDayArt,
  BasiliqueFourviereDayArt,
  ChateauChambordDayArt,
  CitadelleBesanconDayArt,
  RempartsSaintMaloDayArt,
  TourEiffelDayArt,
} from './set-1-day';
import {
  CathedraleAmiensArt,
  CathedraleChartresArt,
  CathedraleStrasbourgArt,
  CitadelleCalviArt,
  MontSaintMichelArt,
  PlaceStanislasArt,
} from './set-2';
import {
  CathedraleAmiensDayArt,
  CathedraleChartresDayArt,
  CathedraleStrasbourgDayArt,
  CitadelleCalviDayArt,
  MontSaintMichelDayArt,
  PlaceStanislasDayArt,
} from './set-2-day';
import {
  AbbayeAuxHommesArt,
  ChateauDucsBretagneArt,
  CiteCarcassonneArt,
  DuneDuPilatArt,
  PhareCordouanArt,
  PontDuGardArt,
} from './set-3';
import {
  AbbayeAuxHommesDayArt,
  ChateauDucsBretagneDayArt,
  CiteCarcassonneDayArt,
  DuneDuPilatDayArt,
  PhareCordouanDayArt,
  PontDuGardDayArt,
} from './set-3-day';
import {
  FortDelgresArt,
  FortSaintLouisArt,
  IlesDuSalutArt,
  IlotMbouziArt,
  PalaisDesPapesArt,
  PitonFournaiseArt,
} from './set-4';
import {
  FortDelgresDayArt,
  FortSaintLouisDayArt,
  IlesDuSalutDayArt,
  IlotMbouziDayArt,
  PalaisDesPapesDayArt,
  PitonFournaiseDayArt,
} from './set-4-day';
import type { MonumentArtScene } from './types';

/**
 * Registre des 24 illustrations du Patrimoine (direction artistique « Les
 * planches nocturnes du Patrimoine »). Les clés sont les codes exacts des
 * monuments (`monuments.code`), tels que le serveur les expose.
 */
const MONUMENT_ART: Record<string, ComponentType> = {
  'tour-eiffel': TourEiffelArt,
  'basilique-fourviere': BasiliqueFourviereArt,
  'citadelle-besancon': CitadelleBesanconArt,
  'remparts-saint-malo': RempartsSaintMaloArt,
  'alignements-carnac': AlignementsCarnacArt,
  'chateau-chambord': ChateauChambordArt,
  'cathedrale-chartres': CathedraleChartresArt,
  'citadelle-calvi': CitadelleCalviArt,
  'cathedrale-strasbourg': CathedraleStrasbourgArt,
  'place-stanislas': PlaceStanislasArt,
  'cathedrale-amiens': CathedraleAmiensArt,
  'mont-saint-michel': MontSaintMichelArt,
  'abbaye-aux-hommes': AbbayeAuxHommesArt,
  'dune-du-pilat': DuneDuPilatArt,
  'phare-cordouan': PhareCordouanArt,
  'pont-du-gard': PontDuGardArt,
  'cite-carcassonne': CiteCarcassonneArt,
  'chateau-ducs-bretagne': ChateauDucsBretagneArt,
  'palais-des-papes': PalaisDesPapesArt,
  'fort-delgres': FortDelgresArt,
  'fort-saint-louis': FortSaintLouisArt,
  'iles-du-salut': IlesDuSalutArt,
  'piton-fournaise': PitonFournaiseArt,
  'ilot-mbouzi': IlotMbouziArt,
};

/**
 * Registre des 24 illustrations « version jour », débloquées par la possession
 * du monument (`monument-mode.ts`). Mêmes codes et même contrat que le registre
 * nocturne.
 */
const MONUMENT_ART_DAY: Record<string, ComponentType> = {
  'tour-eiffel': TourEiffelDayArt,
  'basilique-fourviere': BasiliqueFourviereDayArt,
  'citadelle-besancon': CitadelleBesanconDayArt,
  'remparts-saint-malo': RempartsSaintMaloDayArt,
  'alignements-carnac': AlignementsCarnacDayArt,
  'chateau-chambord': ChateauChambordDayArt,
  'cathedrale-chartres': CathedraleChartresDayArt,
  'citadelle-calvi': CitadelleCalviDayArt,
  'cathedrale-strasbourg': CathedraleStrasbourgDayArt,
  'place-stanislas': PlaceStanislasDayArt,
  'cathedrale-amiens': CathedraleAmiensDayArt,
  'mont-saint-michel': MontSaintMichelDayArt,
  'abbaye-aux-hommes': AbbayeAuxHommesDayArt,
  'dune-du-pilat': DuneDuPilatDayArt,
  'phare-cordouan': PhareCordouanDayArt,
  'pont-du-gard': PontDuGardDayArt,
  'cite-carcassonne': CiteCarcassonneDayArt,
  'chateau-ducs-bretagne': ChateauDucsBretagneDayArt,
  'palais-des-papes': PalaisDesPapesDayArt,
  'fort-delgres': FortDelgresDayArt,
  'fort-saint-louis': FortSaintLouisDayArt,
  'iles-du-salut': IlesDuSalutDayArt,
  'piton-fournaise': PitonFournaiseDayArt,
  'ilot-mbouzi': IlotMbouziDayArt,
};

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
 * `tone="day"` sélectionne le registre diurne (couche superposée, opacité
 * pilotée par CSS selon `data-monument-mode`).
 */
export function MonumentEngraving({
  code,
  tone = 'night',
  className = '',
}: MonumentEngravingProps) {
  const registry = tone === 'day' ? MONUMENT_ART_DAY : MONUMENT_ART;
  const fallback = tone === 'day' ? MONUMENT_ART_DAY_FALLBACK : MONUMENT_ART_FALLBACK;
  const Scene = (code ? registry[code] : undefined) ?? fallback;
  return (
    <svg
      aria-hidden="true"
      className={`monument-art monument-art--${tone} pointer-events-none absolute inset-0 h-full w-full ${className}`}
      viewBox="0 0 200 280"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      <Scene />
    </svg>
  );
}
