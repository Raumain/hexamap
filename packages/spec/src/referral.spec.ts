import { describe, expect, it } from 'bun:test';
import {
  canRewardReferral,
  isReferralCode,
  normalizeReferralCode,
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  referralCodeFromBytes,
  referralLink,
  referralMonthKey,
  referralMonthStart,
} from '@hexamap/shared';

/** Des octets déterministes : chaque valeur de 0 à 255, puis on recommence. */
function deterministicBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = index % 256;
  }
  return bytes;
}

describe('Parrainage — l’alphabet du code', () => {
  it('fait trente-deux caractères, tous distincts', () => {
    expect(REFERRAL_CODE_ALPHABET).toHaveLength(32);
    expect(new Set(REFERRAL_CODE_ALPHABET).size).toBe(32);
    expect(REFERRAL_CODE_LENGTH).toBe(10);
  });

  it('n’offre jamais l, o, 0 ni 1', () => {
    for (const forbidden of ['l', 'o', '0', '1']) {
      expect(REFERRAL_CODE_ALPHABET).not.toContain(forbidden);
    }

    // 256 codes tirés d'octets 0..255 : aucun caractère interdit ne peut apparaître.
    const bytes = deterministicBytes(2560);
    for (let offset = 0; offset + REFERRAL_CODE_LENGTH <= bytes.length; offset += 10) {
      const code = referralCodeFromBytes(bytes.subarray(offset, offset + REFERRAL_CODE_LENGTH));
      expect(code).toHaveLength(REFERRAL_CODE_LENGTH);
      expect(code).toMatch(/^[abcdefghijkmnpqrstuvwxyz23456789]{10}$/);
      expect(code).not.toMatch(/[lo01]/);
    }
  });
});

describe('Parrainage — le code depuis les octets', () => {
  it('est déterministe et indexe l’alphabet par `byte & 31`', () => {
    const bytes = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const expected = bytes.reduce(
      (code, byte) => code + REFERRAL_CODE_ALPHABET.charAt(byte & 31),
      '',
    );

    expect(referralCodeFromBytes(bytes)).toBe(expected);
    expect(referralCodeFromBytes(bytes)).toBe(referralCodeFromBytes(bytes));
    // 32 et 0 tombent sur la même entrée : le masque est bien `& 31`.
    expect(referralCodeFromBytes(new Uint8Array(10))).toBe(
      referralCodeFromBytes(Uint8Array.from(Array.from({ length: 10 }, () => 32))),
    );
  });

  it('ignore les octets au-delà du dixième', () => {
    const short = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    const padded = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 200, 201]);

    expect(referralCodeFromBytes(padded)).toBe(referralCodeFromBytes(short));
  });

  it('lève quand il manque des octets', () => {
    expect(() => referralCodeFromBytes(new Uint8Array(9))).toThrow();
    expect(() => referralCodeFromBytes(new Uint8Array(0))).toThrow();
  });
});

describe('Parrainage — validation et normalisation', () => {
  it('accepte un code bien formé', () => {
    expect(isReferralCode('abcdefghjk')).toBe(true);
    expect(isReferralCode('23456789ab')).toBe(true);
  });

  it('refuse une longueur fausse, une majuscule, un caractère interdit ou un non-texte', () => {
    expect(isReferralCode('abcdefghj')).toBe(false);
    expect(isReferralCode('abcdefghjkl')).toBe(false);
    expect(isReferralCode('ABCDEFGHJK')).toBe(false);
    expect(isReferralCode('abcdefghj0')).toBe(false);
    expect(isReferralCode('abcdefghjo')).toBe(false);
    expect(isReferralCode(1234567890)).toBe(false);
    expect(isReferralCode(null)).toBe(false);
  });

  it('normalise la casse et les espaces, ou rend null', () => {
    expect(normalizeReferralCode('  ABCDEFGHJK  ')).toBe('abcdefghjk');
    expect(normalizeReferralCode('abcd efghjk')).toBeNull();
    expect(normalizeReferralCode('abc')).toBeNull();
    expect(normalizeReferralCode(42)).toBeNull();
    expect(normalizeReferralCode(undefined)).toBeNull();
  });
});

describe('Parrainage — le lien d’inscription', () => {
  it('colle `/register?ref=` sans doubler le slash final', () => {
    expect(referralLink('https://hexamap.fr', 'abcdefghjk')).toBe(
      'https://hexamap.fr/register?ref=abcdefghjk',
    );
    expect(referralLink('https://hexamap.fr/', 'abcdefghjk')).toBe(
      'https://hexamap.fr/register?ref=abcdefghjk',
    );
    expect(referralLink('https://hexamap.fr///', 'abcdefghjk')).toBe(
      'https://hexamap.fr/register?ref=abcdefghjk',
    );
  });
});

describe('Parrainage — le mois UTC', () => {
  it('ramène au premier jour du mois à minuit', () => {
    expect(referralMonthStart(new Date('2026-03-17T13:45:12.345Z')).toISOString()).toBe(
      '2026-03-01T00:00:00.000Z',
    );
  });

  it('bascule au bord du 31 décembre 23:59 UTC', () => {
    const lastInstant = new Date('2026-12-31T23:59:59.999Z');

    expect(referralMonthStart(lastInstant).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(referralMonthKey(lastInstant)).toBe('2026-12');

    const nextMonth = new Date('2027-01-01T00:00:00.000Z');
    expect(referralMonthStart(nextMonth).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(referralMonthKey(nextMonth)).toBe('2027-01');
  });

  it('complète le mois sur deux chiffres', () => {
    expect(referralMonthKey(new Date('2026-01-05T00:00:00.000Z'))).toBe('2026-01');
    expect(referralMonthKey(new Date('2026-10-05T00:00:00.000Z'))).toBe('2026-10');
  });
});

describe('Parrainage — la borne mensuelle', () => {
  it('autorise sous le plafond, refuse au plafond et au-delà', () => {
    expect(canRewardReferral(0, 10)).toBe(true);
    expect(canRewardReferral(9, 10)).toBe(true);
    expect(canRewardReferral(10, 10)).toBe(false);
    expect(canRewardReferral(11, 10)).toBe(false);
  });

  it('refuse tout quand le plafond est nul', () => {
    expect(canRewardReferral(0, 0)).toBe(false);
  });
});
