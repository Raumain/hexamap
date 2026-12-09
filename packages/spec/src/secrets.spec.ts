import { describe, expect, it } from 'bun:test';
import type { Rarity } from '@hexamap/shared';
import * as barrel from '@hexamap/shared';
import {
  SECRET_KEYS,
  SECRETS,
  type SecretKey,
  secretByKey,
  tableauSecrets,
  totalSecretPayout,
} from '@hexamap/shared/secrets';

/** Les quatre raretés qu'un tableau uniforme accepte, plus les deux carrés dédiés. */
function quatre(rarity: Rarity): Rarity[] {
  return [rarity, rarity, rarity, rarity];
}

function sorted(keys: readonly SecretKey[]): SecretKey[] {
  return [...keys].sort();
}

describe('Secrets — le catalogue', () => {
  it('déclare exactement dix clés, sans doublon', () => {
    expect(SECRET_KEYS.length).toBe(10);
    expect(new Set(SECRET_KEYS).size).toBe(10);
    expect(SECRETS.length).toBe(SECRET_KEYS.length);
    expect(sorted(SECRETS.map((secret) => secret.key))).toEqual(sorted(SECRET_KEYS));
  });

  it('donne à chaque secret un libellé et une description non vides', () => {
    for (const secret of SECRETS) {
      expect(secret.label.trim().length, `${secret.key} porte un libellé.`).toBeGreaterThan(0);
      expect(
        secret.description.trim().length,
        `${secret.key} porte une description.`,
      ).toBeGreaterThan(0);
    }
  });

  it('verse une prime strictement positive pour chacun', () => {
    for (const secret of SECRETS) {
      expect(secret.payout, `${secret.key} paie plus que zéro.`).toBeGreaterThan(0);
    }
  });

  it('totalise 11 030 écus, une fois par compte et à vie', () => {
    expect(totalSecretPayout()).toBe(11_030);
  });

  it('n’attribue que cinq titres, exactement ceux du contrat', () => {
    const titles = SECRETS.filter((secret) => secret.title !== undefined).map(
      (secret) => [secret.key, secret.title] as const,
    );

    expect(titles.length).toBe(5);
    expect(Object.fromEntries(titles)).toEqual({
      CARRE_OR: 'Le Platine',
      CARRE_MYTHIQUE: 'Le Mythique',
      CADASTRE: 'Cartographe',
      ETERNEL_SECOND: "L'Éternel Second",
      MECENE: 'Le Mécène',
    });
  });

  it('retrouve un secret par sa clé', () => {
    expect(secretByKey('CARRE_OR')?.payout).toBe(1000);
    expect(secretByKey('CADASTRE')?.title).toBe('Cartographe');
    expect(secretByKey('MECENE')?.title).toBe('Le Mécène');
    expect(secretByKey('PERSEVERANCE')?.title).toBeUndefined();
  });
});

describe('Secrets — les prédicats de tableau', () => {
  it('déclenche CARRE_OR sur quatre légendaires, jamais UNIFORME', () => {
    const keys = tableauSecrets({ rarities: quatre('LEGENDAIRE'), multiplier: 1 });

    expect(keys).toContain('CARRE_OR');
    expect(keys, 'UNIFORME exclut légendaire et mythique.').not.toContain('UNIFORME');
  });

  it('déclenche CARRE_MYTHIQUE sur quatre mythiques, jamais UNIFORME', () => {
    const keys = tableauSecrets({ rarities: quatre('MYTHIQUE'), multiplier: 1 });

    expect(keys).toContain('CARRE_MYTHIQUE');
    expect(keys).not.toContain('UNIFORME');
  });

  it('déclenche UNIFORME sur quatre cartes de même rareté, commutative à épique', () => {
    for (const rarity of ['COMMUNE', 'INHABITUELLE', 'RARE', 'EPIQUE'] as const) {
      const keys = tableauSecrets({ rarities: quatre(rarity), multiplier: 1 });
      expect(keys, `Quatre ${rarity} forment l’Uniforme.`).toContain('UNIFORME');
    }
  });

  it('déclenche UNIFORME et CARRE_MAGIQUE ensemble sur quatre épiques en ×5', () => {
    const keys = tableauSecrets({ rarities: quatre('EPIQUE'), multiplier: 5 });

    expect(sorted(keys)).toEqual(['CARRE_MAGIQUE', 'UNIFORME']);
  });

  it('ne déclenche pas CARRE_MAGIQUE hors du multiplicateur ×5', () => {
    const keys = tableauSecrets({ rarities: quatre('EPIQUE'), multiplier: 2.5 });

    expect(keys).toContain('UNIFORME');
    expect(keys).not.toContain('CARRE_MAGIQUE');
  });

  it('ne déclenche rien sur un tableau hétérogène', () => {
    const keys = tableauSecrets({
      rarities: ['COMMUNE', 'RARE', 'EPIQUE', 'LEGENDAIRE'],
      multiplier: 5,
    });

    expect(keys).toEqual([]);
  });

  it('ne déclenche rien sous quatre cartes', () => {
    expect(tableauSecrets({ rarities: ['EPIQUE', 'EPIQUE', 'EPIQUE'], multiplier: 5 })).toEqual([]);
    expect(tableauSecrets({ rarities: [], multiplier: 1 })).toEqual([]);
  });

  it('ne déclenche pas UNIFORME sur quatre légendaires, même en ×5', () => {
    const keys = tableauSecrets({ rarities: quatre('LEGENDAIRE'), multiplier: 5 });

    expect(sorted(keys)).toEqual(['CARRE_OR']);
  });
});

describe('Secrets — le catalogue reste hors du barrel', () => {
  it('n’expose aucun secret par `@hexamap/shared`', () => {
    expect('SECRETS' in barrel, '`SECRETS` ne doit jamais entrer dans le bundle web.').toBe(false);
    expect('SECRET_KEYS' in barrel).toBe(false);
    expect('tableauSecrets' in barrel).toBe(false);
    expect('totalSecretPayout' in barrel).toBe(false);
    expect('secretByKey' in barrel).toBe(false);
  });
});
