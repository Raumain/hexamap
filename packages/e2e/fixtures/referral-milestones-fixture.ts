/**
 * Fixture du parrainage progressif E2E : un filleul qualifié et rémunéré, avec
 * son premier palier `FIRST_TABLEAU` atteint.
 *
 * Les identités sont uniques à chaque exécution : le pseudo du filleul vient du
 * spec, l'identifiant est horodaté et suffixé au hasard. Une ligne laissée par
 * un passage antérieur portant le même pseudo est retirée avant insertion, pour
 * rester idempotent.
 *
 * Le fichier vit hors de `scripts/import`, dont la règle locale interdit d'y
 * écrire des données de jeu ; il est exécuté par le spec dans le conteneur
 * Playwright, qui rejoint `packages/db` et `packages/shared` par chemin relatif.
 */

import { createDb } from '../../db/src/index';
import { REFERRAL_CODE_LENGTH, referralCodeFromBytes } from '../../shared/src/referral';

export interface ReferralMilestoneSeed {
  readonly referredId: string;
  readonly pseudo: string;
  readonly code: string;
}

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('[e2e] DATABASE_URL manquant pour la fixture du parrainage progressif.');
  }
  return url;
}

/** Un code de dix caractères tiré de l'alphabet partagé, sans ambiguïté. */
function freshReferralCode(): string {
  const bytes = new Uint8Array(REFERRAL_CODE_LENGTH);
  for (let index = 0; index < REFERRAL_CODE_LENGTH; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  return referralCodeFromBytes(bytes);
}

/**
 * Insère pour `referrerId` un filleul unique portant `followerPseudo`, une
 * attribution qualifiée et rémunérée, et le palier `FIRST_TABLEAU` atteint.
 * `STREAK_7` reste volontairement absent : le spec prouve ainsi qu'un palier
 * atteint et un palier à venir se distinguent à l'écran.
 */
export async function seedReferralMilestoneFollower(
  referrerId: string,
  followerPseudo: string,
): Promise<ReferralMilestoneSeed> {
  const db = createDb(databaseUrl());

  try {
    const seed = await db.transaction().execute(async (trx) => {
      const stale = await trx
        .selectFrom('user')
        .select('id')
        .where('pseudo', '=', followerPseudo)
        .executeTakeFirst();

      if (stale !== undefined) {
        await trx.deleteFrom('referral_milestones').where('referred_id', '=', stale.id).execute();
        await trx.deleteFrom('referrals').where('referred_id', '=', stale.id).execute();
        await trx.deleteFrom('user').where('id', '=', stale.id).execute();
      }

      const referrerCode = await trx
        .selectFrom('user_referral_codes')
        .select('code')
        .where('user_id', '=', referrerId)
        .executeTakeFirst();

      const code = referrerCode?.code ?? freshReferralCode();
      const referredId = `e2e-ref-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const email = `${followerPseudo}@hexamap.test`;
      const now = new Date();

      await trx
        .insertInto('user')
        .values({
          id: referredId,
          name: followerPseudo,
          email,
          emailVerified: false,
          image: null,
          createdAt: now,
          updatedAt: now,
          pseudo: followerPseudo,
          currency: 0,
          last_seen_at: null,
        })
        .execute();

      await trx
        .insertInto('referrals')
        .values({
          referred_id: referredId,
          referrer_id: referrerId,
          code,
          created_at: now,
          qualified_at: now,
          rewarded_at: now,
        })
        .execute();

      await trx
        .insertInto('referral_milestones')
        .values({
          referred_id: referredId,
          milestone: 'FIRST_TABLEAU',
          awarded_at: now,
        })
        .execute();

      return { referredId, pseudo: followerPseudo, code };
    });

    console.log(
      `[e2e] Filleul de parrainage prêt pour ${referrerId} : ${seed.pseudo} (${seed.referredId}).`,
    );
    return seed;
  } finally {
    await db.destroy();
  }
}
