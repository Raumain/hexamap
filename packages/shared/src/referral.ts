/**
 * Le parrainage — le code unique, le mois UTC et la borne mensuelle.
 *
 * L'alphabet fait trente-deux caractères : `byte & 31` tire donc uniformément, puisque 32
 * divise 256, et il omet `l`, `o`, `0` et `1` pour qu'un code se lise et se recopie sans
 * ambiguïté. Aucune dépendance, aucune locale : le mois est une arithmétique UTC.
 */

/** Alphabet des codes : trente-deux caractères, sans `l`, `o`, `0` ni `1`. */
export const REFERRAL_CODE_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** Longueur d'un code de parrainage. */
export const REFERRAL_CODE_LENGTH = 10;

const REFERRAL_CODE_PATTERN = /^[abcdefghijkmnpqrstuvwxyz23456789]{10}$/;

/** Compose un code depuis les dix premiers octets ; lève si l'entrée est trop courte. */
export function referralCodeFromBytes(bytes: Uint8Array): string {
  if (bytes.length < REFERRAL_CODE_LENGTH) {
    throw new Error(
      `Un code de parrainage exige ${REFERRAL_CODE_LENGTH} octets, reçu ${bytes.length}.`,
    );
  }

  let code = '';
  for (let index = 0; index < REFERRAL_CODE_LENGTH; index += 1) {
    const byte = bytes[index];
    if (byte === undefined) {
      throw new Error('Un code de parrainage exige dix octets.');
    }

    code += REFERRAL_CODE_ALPHABET.charAt(byte & 31);
  }

  return code;
}

/** Vrai si `value` est un code bien formé, casse et espaces compris comme significatifs. */
export function isReferralCode(value: unknown): value is string {
  return typeof value === 'string' && REFERRAL_CODE_PATTERN.test(value);
}

/** Ramène un code saisi à sa forme canonique, ou `null` s'il n'est pas valide. */
export function normalizeReferralCode(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return isReferralCode(normalized) ? normalized : null;
}

/** Lien d'inscription, sans double slash quand l'origine en porte déjà un. */
export function referralLink(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/register?ref=${code}`;
}

/** Premier jour du mois UTC qui contient `at`, à minuit. */
export function referralMonthStart(at: Date): Date {
  return new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
}

/** Libellé `YYYY-MM` du mois UTC qui contient `at`. */
export function referralMonthKey(at: Date): string {
  const month = String(at.getUTCMonth() + 1).padStart(2, '0');
  return `${at.getUTCFullYear()}-${month}`;
}

/** La prime reste due tant que le parrain n'a pas atteint son plafond du mois. */
export function canRewardReferral(rewardedThisMonth: number, cap: number): boolean {
  return rewardedThisMonth < cap;
}
