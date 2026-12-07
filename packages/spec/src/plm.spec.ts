import { describe, expect, it } from 'bun:test';
import { resolveCommuneCode } from '@hexamap/shared';

// La BAN publie Paris, Lyon et Marseille par arrondissement (75101-75120,
// 69381-69389, 13201-13216), alors que le référentiel ne connaît que les
// communes 75056, 69123 et 13055. Sans repli, aucune ligne PLM n'entre dans
// `commune_odonymes` (aucune rue liée) et `nb_communes` compte des
// arrondissements au lieu de communes, donc la rareté et le score sont faux.

describe('Import — les arrondissements PLM sont une seule commune', () => {
  it('replie Paris, Lyon et Marseille sur leur commune racine', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['75101', '75056'],
      ['75120', '75056'],
      ['69381', '69123'],
      ['69389', '69123'],
      ['13201', '13055'],
      ['13216', '13055'],
    ];

    for (const [code, expected] of cases) {
      expect(resolveCommuneCode(code), `${code} → ${expected}`).toBe(expected);
    }
  });

  it('est idempotente sur une commune racine', () => {
    for (const code of ['75056', '69123', '13055']) {
      expect(resolveCommuneCode(code), `${code} ne bouge pas`).toBe(code);
    }
  });

  it('laisse une commune ordinaire intacte', () => {
    expect(resolveCommuneCode('29019')).toBe('29019');
  });

  it('laisse intactes les bornes hors des trois plages', () => {
    for (const code of ['75100', '75121', '69380', '69390', '13200', '13217']) {
      expect(resolveCommuneCode(code), `${code} est hors plage`).toBe(code);
    }
  });

  it('laisse intactes les entrées non conformes', () => {
    for (const code of ['', 'E2E-C-RARE-0', '7510', '075101']) {
      expect(resolveCommuneCode(code), `« ${code} » est rendu tel quel`).toBe(code);
    }
  });
});
