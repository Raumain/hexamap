import { type Kysely, sql } from 'kysely';
import { type Migration, type MigrationProvider, Migrator } from 'kysely/migration';
import * as init from '../migrations/0001_init';
import * as auth from '../migrations/0002_auth';
import * as game from '../migrations/0003_game';
import * as reference from '../migrations/0004_reference';
import * as rateLimit from '../migrations/0005_rate_limit';
import * as marketRelist from '../migrations/0006_market_relist';
import * as blasons from '../migrations/0007_blasons';
import * as entityContours from '../migrations/0008_entity_contours';
import * as scratchCharges from '../migrations/0009_scratch_charges';
import * as friendships from '../migrations/0010_friendships';
import * as achievements from '../migrations/0011_achievements';
import * as profiles from '../migrations/0012_profiles';
import * as shop from '../migrations/0013_shop';
import * as refIntegrity from '../migrations/0014_ref_integrity';
import * as atlasPaths from '../migrations/0015_atlas_paths';
import * as notifications from '../migrations/0016_notifications';
import * as tradeOffers from '../migrations/0017_trade_offers';
import * as cardSource from '../migrations/0018_card_source';
import * as tableauScore from '../migrations/0019_tableau_score';
import * as push from '../migrations/0020_push';
import * as viewBox from '../migrations/0021_view_box';
import * as postalCode from '../migrations/0022_postal_code';
import * as scratchRegen from '../migrations/0023_scratch_regen';
import * as orphanScan from '../migrations/0024_orphan_scan';
import * as palmaresCompetitif from '../migrations/0025_palmares_competitif';
import * as referral from '../migrations/0026_referral';
import * as secrets from '../migrations/0027_secrets';
import * as chroniques from '../migrations/0028_chroniques';
import * as userCardKind from '../migrations/0029_user_card_kind';
import * as ticketRevealsCardSnapshot from '../migrations/0030_ticket_reveals_card_snapshot';
import * as palmaresTheme from '../migrations/0031_palmares_theme';
import * as dailyQuests from '../migrations/0032_daily_quests';
import * as welcomeGift from '../migrations/0033_welcome_gift';
import * as wishlist from '../migrations/0034_wishlist';
import * as completionRewards from '../migrations/0035_completion_rewards';
import * as referralMilestones from '../migrations/0036_referral_milestones';
import * as guestDiscovery from '../migrations/0037_guest_discovery';
import * as geoChallenges from '../migrations/0038_geo_challenges';
import * as circles from '../migrations/0039_circles';
import * as marketAuctions from '../migrations/0040_market_auctions';
import * as duplicateMelt from '../migrations/0041_duplicate_melt';
import * as monuments from '../migrations/0042_monuments';
import * as p1SchemaCatchup from '../migrations/0043_p1_schema_catchup';
import * as monumentsCollection from '../migrations/0044_monuments_collection';
import * as ticketSeed from '../migrations/0045_ticket_seed';
import * as equilibrageAtelier from '../migrations/0046_equilibrage_atelier';
import * as completionTiers from '../migrations/0047_completion_tiers';
import * as ticketBatchIndex from '../migrations/0048_ticket_batch_index';
import * as patrimoineTheme from '../migrations/0049_patrimoine_theme';
import * as feedbackImages from '../migrations/0050_feedback_images';
import type { Database } from './schema';

/**
 * Source unique de la liste des migrations. `0014` et `0015` ont été ajoutées par
 * les phases 33 et 34 ; leur oubli ici laisserait la base à moitié migrée, donc la
 * liste est aussi exportée (`migrationNames`) pour que `prepare.ts` puisse vérifier
 * l'intégrité de `kysely_migration` avant que les workers ne s'en servent.
 */
const migrations: Record<string, Migration> = {
  '0001_init': init,
  '0002_auth': auth,
  '0003_game': game,
  '0004_reference': reference,
  '0005_rate_limit': rateLimit,
  '0006_market_relist': marketRelist,
  '0007_blasons': blasons,
  '0008_entity_contours': entityContours,
  '0009_scratch_charges': scratchCharges,
  '0010_friendships': friendships,
  '0011_achievements': achievements,
  '0012_profiles': profiles,
  '0013_shop': shop,
  '0014_ref_integrity': refIntegrity,
  '0015_atlas_paths': atlasPaths,
  '0016_notifications': notifications,
  '0017_trade_offers': tradeOffers,
  '0018_card_source': cardSource,
  '0019_tableau_score': tableauScore,
  '0020_push': push,
  '0021_view_box': viewBox,
  '0022_postal_code': postalCode,
  '0023_scratch_regen': scratchRegen,
  '0024_orphan_scan': orphanScan,
  '0025_palmares_competitif': palmaresCompetitif,
  '0026_referral': referral,
  '0027_secrets': secrets,
  '0028_chroniques': chroniques,
  '0029_user_card_kind': userCardKind,
  '0030_ticket_reveals_card_snapshot': ticketRevealsCardSnapshot,
  '0031_palmares_theme': palmaresTheme,
  '0032_daily_quests': dailyQuests,
  '0033_welcome_gift': welcomeGift,
  '0034_wishlist': wishlist,
  '0035_completion_rewards': completionRewards,
  '0036_referral_milestones': referralMilestones,
  '0037_guest_discovery': guestDiscovery,
  '0038_geo_challenges': geoChallenges,
  '0039_circles': circles,
  '0040_market_auctions': marketAuctions,
  '0041_duplicate_melt': duplicateMelt,
  '0042_monuments': monuments,
  '0043_p1_schema_catchup': p1SchemaCatchup,
  '0044_monuments_collection': monumentsCollection,
  '0045_ticket_seed': ticketSeed,
  '0046_equilibrage_atelier': equilibrageAtelier,
  '0047_completion_tiers': completionTiers,
  '0048_ticket_batch_index': ticketBatchIndex,
  '0049_patrimoine_theme': patrimoineTheme,
  '0050_feedback_images': feedbackImages,
};

/** Les noms dans l'ordre alphabétique, c'est-à-dire l'ordre d'exécution attendu. */
export const migrationNames: readonly string[] = Object.keys(migrations).sort((a, b) =>
  a.localeCompare(b),
);

/**
 * Verrou consultatif PostgreSQL, stable entre processus et entre machines.
 * Il tient sur **une seule connexion** : `pg_advisory_lock` est un verrou de
 * session, donc l'acquérir sur une connexion du pool et le relâcher sur une autre
 * le laisserait fui. `db.connection()` épingle la session pour toute la durée.
 */
const MIGRATION_LOCK_KEY = 2_147_483_000;

class StaticMigrationProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return migrations;
  }
}

/**
 * Applique les migrations manquantes, **un seul processus à la fois par base**.
 *
 * `bun test` exécute les fichiers de spécification en parallèle, et douze d'entre
 * eux appellent `runMigrations` sur la même base : sans sérialisation, deux
 * migrateurs lisent le même état « rien n'est appliqué », puis écrivent chacun leur
 * tour dans `kysely_migration` — la liste enregistrée ne correspond plus à l'ordre
 * du code et Kysely refuse ensuite de démarrer (`corrupted migrations`). Le verrou
 * consultatif est pris **avant** la lecture de l'état, donc il n'y a plus de
 * lecture-écriture entrelacée.
 */
export async function runMigrations(db: Kysely<Database>): Promise<void> {
  await db.connection().execute(async (connection) => {
    await sql`select pg_advisory_lock(${MIGRATION_LOCK_KEY})`.execute(connection);

    try {
      const migrator = new Migrator({
        db: connection,
        provider: new StaticMigrationProvider(),
      });

      const { error, results } = await migrator.migrateToLatest();

      for (const result of results ?? []) {
        if (result.status === 'Success') {
          console.log(`[db] migration ${result.migrationName} appliquée`);
        }

        if (result.status === 'Error') {
          console.error(`[db] migration ${result.migrationName} en échec`);
        }
      }

      if (error) {
        throw error;
      }
    } finally {
      await sql`select pg_advisory_unlock(${MIGRATION_LOCK_KEY})`.execute(connection);
    }
  });
}
