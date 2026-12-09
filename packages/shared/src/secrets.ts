import type { Rarity } from './rarity';

/**
 * Les succès secrets — catalogue et prédicats purs.
 *
 * **Ce module n'est pas exporté par `src/index.ts`, volontairement.** Le barrel est embarqué dans
 * le bundle web ; un module qui y entrerait livrerait au navigateur les dix conditions et leurs
 * libellés, c'est-à-dire la réponse à un jeu qui n'existe que s'il est découvert. Seul `apps/api`
 * l'importe. `packages/spec` le charge par le chemin explicite `@hexamap/shared/secrets`.
 *
 * Aucune prime n'est versée ici : les prédicats disent seulement *quand* un secret est acquis. Le
 * crédit, l'insertion `user_secrets` et la transaction appartiennent à l'API.
 */

export const SECRET_KEYS = [
  'CARRE_OR',
  'CARRE_MYTHIQUE',
  'UNIFORME',
  'CARRE_MAGIQUE',
  'CADASTRE',
  'ETERNEL_SECOND',
  'PERSEVERANCE',
  'REVENANT',
  'VENDREDI_13',
  'MECENE',
] as const;

export type SecretKey = (typeof SECRET_KEYS)[number];

export interface SecretDefinition {
  key: SecretKey;
  label: string;
  description: string;
  payout: number;
  title?: string;
}

export const SECRETS: readonly SecretDefinition[] = [
  {
    key: 'CARRE_OR',
    label: "Le Carré d'or",
    description: 'Composer un tableau de quatre cartes légendaires.',
    payout: 1000,
    title: 'Le Platine',
  },
  {
    key: 'CARRE_MYTHIQUE',
    label: 'Le Carré mythique',
    description: 'Composer un tableau de quatre cartes mythiques.',
    payout: 5000,
    title: 'Le Mythique',
  },
  {
    key: 'UNIFORME',
    label: "L'Uniforme",
    description: 'Composer un tableau de quatre cartes de même rareté, de commune à épique.',
    payout: 250,
  },
  {
    key: 'CARRE_MAGIQUE',
    label: 'Le Carré magique',
    description: 'Composer un tableau de quatre cartes épiques alignées en ×5.',
    payout: 400,
  },
  {
    key: 'CADASTRE',
    label: 'Le Cadastre',
    description:
      'Posséder une carte RÉGION pour chaque région et une carte DÉPARTEMENT pour chaque département du référentiel, quelle que soit la rareté.',
    payout: 3000,
    title: 'Cartographe',
  },
  {
    key: 'ETERNEL_SECOND',
    label: "L'Éternel second",
    description: 'Terminer deuxième du Palmarès trois semaines consécutives.',
    payout: 500,
    title: "L'Éternel Second",
  },
  {
    key: 'PERSEVERANCE',
    label: 'La Persévérance',
    description: 'Gratter cent tickets consécutifs sans obtenir la moindre mythique.',
    payout: 200,
  },
  {
    key: 'REVENANT',
    label: 'Le Revenant',
    description: 'Revenir après trente jours sans la moindre session.',
    payout: 250,
  },
  {
    key: 'VENDREDI_13',
    label: 'Vendredi 13',
    description: 'Gratter un ticket un vendredi 13 à 13 h 13, heure de Paris.',
    payout: 130,
  },
  {
    key: 'MECENE',
    label: 'Le Mécène',
    description: 'Céder une carte légendaire pour un seul écu.',
    payout: 300,
    title: 'Le Mécène',
  },
];

/** Les raretés qu'un tableau uniforme accepte — légendaire et mythique ont leur propre carré. */
const UNIFORME_RARITIES: readonly Rarity[] = ['COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE'];

/**
 * Les secrets qu'un tableau déclenche. Un tableau peut en déclencher plusieurs : quatre épiques en
 * ×5 sont à la fois `UNIFORME` et `CARRE_MAGIQUE`. Un tableau de quatre légendaires n'est jamais
 * `UNIFORME` — la rareté est hors de son périmètre.
 */
export function tableauSecrets(input: {
  rarities: readonly Rarity[];
  multiplier: number;
}): SecretKey[] {
  const { rarities, multiplier } = input;

  if (rarities.length < 4) {
    return [];
  }

  const four = rarities.slice(0, 4);
  const first = four[0];
  const uniform = four.every((rarity) => rarity === first);
  const found: SecretKey[] = [];

  if (uniform && first === 'LEGENDAIRE') {
    found.push('CARRE_OR');
  }

  if (uniform && first === 'MYTHIQUE') {
    found.push('CARRE_MYTHIQUE');
  }

  if (uniform && first !== undefined && UNIFORME_RARITIES.includes(first)) {
    found.push('UNIFORME');
  }

  if (uniform && first === 'EPIQUE' && multiplier === 5) {
    found.push('CARRE_MAGIQUE');
  }

  return found;
}

export function secretByKey(key: SecretKey): SecretDefinition | undefined {
  return SECRETS.find((secret) => secret.key === key);
}

/** Le total des primes, une fois par compte et à vie : 11 030 écus. */
export function totalSecretPayout(): number {
  return SECRETS.reduce((total, secret) => total + secret.payout, 0);
}
