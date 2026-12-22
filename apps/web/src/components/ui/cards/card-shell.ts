import type { PalmaresBadgeKey, PalmaresPeriodKind, Rarity } from '@hexamap/shared';
import type { CSSProperties } from 'react';
import {
  MONUMENT_THEME,
  type MonumentTheme,
  type PlateTreatment,
  RARITY_THEME,
  type RarityTheme,
} from '../../../lib/rarity-theme';

/**
 * Source d'une carte, telle que la rend l'API (`user_cards.source`).
 * Type local : `@hexamap/shared` ne porte pas `CardSource`, et le web n'importe pas
 * `@hexamap/db`. Il ne sert qu'à poser `data-source` et à choisir la marque de fusion.
 */
export type CardSource = 'TICKET' | 'MARKET' | 'REWARD' | 'CRAFT' | 'BASE';

/**
 * Le badge de concours d'une planche, tel que l'API le rend sur chaque carte.
 * `label` n'est pas repris : `PalmaresBadge` le recompose depuis `periodKind` et
 * `periodLabel`, et une planche ne porte **qu'un** badge (le plus prestigieux,
 * puis le plus récent — l'API le garantit).
 */
export interface CardBadgeProp {
  key: PalmaresBadgeKey;
  periodKind: PalmaresPeriodKind;
  periodLabel: string;
}

const numberFormatter = new Intl.NumberFormat('fr-FR');

interface CardShellBaseOptions {
  locked?: boolean;
  decorative?: boolean;
  /** `plate` désigne la planche de musée : sa hauteur vient de son contenu, jamais d'un ratio. */
  ratio?: 'card' | 'plate';
  className?: string;
  source?: CardSource;
}

export type CardShellOptions =
  | (CardShellBaseOptions & { rarity: Rarity; monument?: false })
  | (CardShellBaseOptions & { rarity?: null; monument: true });

export interface CardShellProps {
  className: string;
  style: CSSProperties & Record<'--plate-metal', string>;
  'aria-hidden'?: true;
  'data-source'?: CardSource;
  /**
   * Traitement du métal (`etain` … `electrum`, ou `monument` fixe). Il pilote en
   * CSS la silhouette du vélin, l'anneau frappé et la gravure de coin — sans un
   * nœud de plus.
   */
  'data-treatment': PlateTreatment;
}

/**
 * Le carton de montage commun aux quatre planches et au monument
 * (DESIGN_SYSTEM.md §7.1, §7.8).
 * La rareté est portée par l'épaisseur et la couleur du filet, jamais par un fond.
 * Un monument reçoit un carton fixe en verdigris, sans palier.
 */
export function cardShellProps(options: CardShellOptions): CardShellProps {
  const { locked = false, decorative = false, ratio = 'card', className = '', source } = options;
  const theme: RarityTheme | MonumentTheme =
    options.monument === true ? MONUMENT_THEME : RARITY_THEME[options.rarity];

  // Lueur par traitement : un halo de métal statique (aucun filtre) qui monte
  // d'un cran à chaque palier. La rareté se lit d'un coup d'œil, même à 56 px.
  // Le monument garde une lueur fixe, sans concourir avec la rampe de rareté.
  const haloByTreatment: Record<PlateTreatment, string> = {
    etain: `0 0 0 1px ${theme.metal}22`,
    cuivre: `0 0 0 1px ${theme.metal}3a, 0 0 14px -8px ${theme.metal}66`,
    argent: `0 0 0 1px ${theme.metal}48, 0 0 16px -8px ${theme.metal}70`,
    email: `0 0 0 1px ${theme.metal}55, 0 0 20px -8px ${theme.metal}78`,
    or: `0 0 0 2px ${theme.metal}60, 0 0 24px -8px ${theme.metal}88`,
    electrum: `0 0 0 2px ${theme.metal}70, 0 0 28px -6px ${theme.metal}a6`,
    monument:
      '0 0 0 1px color-mix(in srgb, var(--color-verdigris) 28%, transparent), 0 0 14px -8px color-mix(in srgb, var(--color-verdigris) 55%, transparent)',
  };
  const halo = haloByTreatment[theme.treatment];

  const frame = decorative ? 'aspect-[4/5]' : ratio === 'plate' ? 'min-h-[19rem]' : 'aspect-[5/7]';

  const classes = [
    'exhibit plate-edge group/card relative flex select-none flex-col overflow-hidden rounded-sheet p-[5px]',
    frame,
    locked ? 'opacity-60 saturate-[0.35]' : '',
    theme.treatment === 'electrum' ? 'sheen' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    className: classes,
    style: {
      borderStyle: 'solid',
      borderWidth: theme.borderWidth,
      borderColor: theme.metal,
      // Le carton est une plaque de métal massif : une silhouette découpée laisse
      // voir le métal, jamais le fond sombre. Le gaufrage vient de deux jetons CSS.
      boxShadow: `inset 0 1px 0 var(--plate-bevel-light), inset 0 -1px 0 var(--plate-bevel-dark), ${halo}, var(--shadow-lifted)`,
      // Le métal passe au filet intérieur via `.plate-field`.
      '--plate-metal': theme.metal,
    },
    ...(decorative ? { 'aria-hidden': true as const } : {}),
    ...(source ? { 'data-source': source } : {}),
    'data-treatment': theme.treatment,
  };
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return numberFormatter.format(value);
}

export function formatPopulation(population: number | null | undefined): string {
  return formatNumber(population);
}

/** Finition de la gravure : encre brune, jamais noire. */
const _ENGRAVING = 'text-ink';
