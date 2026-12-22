import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import type { Executor } from '@hexamap/api/services/draw';
import {
  evaluateCadastre,
  hasCadastre,
  hasPerseverance,
  isVendredi13,
} from '@hexamap/api/services/secrets';
import { createDb, runMigrations } from '@hexamap/db';
import { DAY_MS } from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

const PAYOUTS_KEY = 'ACHIEVEMENT_PAYOUTS_ENABLED';
const ROLLBACK = 'SPEC_ROLLBACK';

interface Account {
  cookie: string;
  userId: string;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(): Promise<Account> {
  const email = `spec-${prefix}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        email,
        password: 'motdepasse-123',
        name: 'Spec',
        pseudo: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
      }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);
  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function setPayoutsEnabled(enabled: boolean): Promise<void> {
  await db
    .updateTable('game_config')
    .set({ value: enabled })
    .where('key', '=', PAYOUTS_KEY)
    .execute();
}

/**
 * Sème des tickets clôturés : l'index partiel `tickets_one_active_per_user`
 * n'autorise qu'un ticket ACTIF par joueur, et l'historique n'en a pas besoin.
 */
async function insertTickets(userId: string, count: number, ageMs = 0): Promise<string[]> {
  const base = Date.now() - 1_000_000 + ageMs;
  const values = Array.from({ length: count }, (_, index) => ({
    user_id: userId,
    status: 'EXHAUSTED' as const,
    grid: [],
    treasure_index: 0,
    created_at: new Date(base + index * 1000),
    expires_at: null,
  }));
  const rows = await db.insertInto('tickets').values(values).returning('id').execute();
  return rows.map((row) => row.id);
}

async function insertMythicReveal(userId: string, ticketId: string): Promise<void> {
  const card = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: `MYTH-${crypto.randomUUID().slice(0, 8)}`,
      rarity: 'MYTHIQUE',
      score: 5000,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await db
    .insertInto('ticket_reveals')
    .values({ ticket_id: ticketId, cell_index: 0, card_user_id: card.id, distance: 0 })
    .execute();
}

async function countSecrets(exec: Executor, userId: string, key: string): Promise<number> {
  const row = await exec
    .selectFrom('user_secrets')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('secret_key', '=', key)
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

async function countSecretLedger(exec: Executor, userId: string): Promise<number> {
  const row = await exec
    .selectFrom('currency_ledger')
    .select((eb) => eb.fn.countAll().as('total'))
    .where('user_id', '=', userId)
    .where('reason', '=', 'SECRET')
    .executeTakeFirstOrThrow();
  return Number(row.total);
}

/**
 * Le référentiel synthétique du Cadastre : deux régions, trois départements qui
 * les couvrent, et une commune par département. Il est semé à chaque scénario et
 * le rollback restitue le référentiel partagé.
 */
const SPEC_REGIONS = ['SPEC-R1', 'SPEC-R2'] as const;
const SPEC_DEPARTEMENTS = [
  { code: 'SPEC-D1', region: 'SPEC-R1' },
  { code: 'SPEC-D2', region: 'SPEC-R1' },
  { code: 'SPEC-D3', region: 'SPEC-R2' },
] as const;
const SPEC_COMMUNES = [
  { codeInsee: 'SPEC-C1', departement: 'SPEC-D1', region: 'SPEC-R1' },
  { codeInsee: 'SPEC-C2', departement: 'SPEC-D2', region: 'SPEC-R1' },
  { codeInsee: 'SPEC-C3', departement: 'SPEC-D3', region: 'SPEC-R2' },
] as const;

async function seedReferential(exec: Executor): Promise<void> {
  await exec
    .insertInto('ref_regions')
    .values(SPEC_REGIONS.map((code) => ({ code, nom: code })))
    .execute();
  await exec
    .insertInto('ref_departements')
    .values(
      SPEC_DEPARTEMENTS.map((departement) => ({
        code: departement.code,
        nom: departement.code,
        code_region: departement.region,
        population: 0,
      })),
    )
    .execute();
  await exec
    .insertInto('ref_communes')
    .values(
      SPEC_COMMUNES.map((commune) => ({
        code_insee: commune.codeInsee,
        nom: commune.codeInsee,
        code_departement: commune.departement,
        code_region: commune.region,
        population: 0,
        rarete: 'COMMUNE' as const,
        score_base: 10,
      })),
    )
    .execute();
}

/** Donne au joueur une carte par référence fournie, dans l'ordre reçu. */
async function grantCards(
  exec: Executor,
  userId: string,
  category: 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE',
  refCodes: readonly string[],
): Promise<void> {
  if (refCodes.length === 0) return;
  await exec
    .insertInto('user_cards')
    .values(
      refCodes.map((refCode) => ({
        user_id: userId,
        category,
        ref_code: refCode,
        rarity: 'COMMUNE' as const,
        score: 10,
      })),
    )
    .execute();
}

/**
 * Vide les référentiels que lit le Cadastre. `DELETE` et non `TRUNCATE` : le
 * garde-fou de réimport est un trigger `BEFORE TRUNCATE`, qui laisserait aussi
 * le test dépendant des cartes déjà semées. Le rollback final restitue l'état
 * du worker.
 */
async function emptyReferential(exec: Executor): Promise<void> {
  // Ordre imposé par les FK : `commune_odonymes` cite `ref_communes`, qui cite
  // `ref_departements` et `ref_regions`. Aucun trigger ne garde le `DELETE`.
  await exec.deleteFrom('commune_odonymes').execute();
  await exec.deleteFrom('ref_communes').execute();
  await exec.deleteFrom('ref_departements').execute();
  await exec.deleteFrom('ref_regions').execute();
}

/**
 * Sème une rue présente dans toutes les communes du référentiel et rend son
 * `ref_code` (l'identifiant de l'odonyme, sous forme de texte).
 */
async function seedUbiquitousRue(exec: Executor): Promise<string> {
  const odonyme = await exec
    .insertInto('ref_odonymes')
    .values({
      nom_normalise: `spec-rue-${crypto.randomUUID()}`,
      nom_affichage: 'Rue de la Spec',
      nb_communes: SPEC_COMMUNES.length,
      rarete: 'COMMUNE',
      score_base: 1,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await exec
    .insertInto('commune_odonymes')
    .values(
      SPEC_COMMUNES.map((commune) => ({
        code_insee: commune.codeInsee,
        odonyme_id: odonyme.id,
      })),
    )
    .execute();
  return odonyme.id;
}

/**
 * Exécute un scénario dans une transaction annulée : les cartes semées et le
 * déblocage ne survivent pas au test, sans toucher au référentiel partagé.
 */
async function inRollbackTransaction(run: (trx: Executor) => Promise<void>): Promise<void> {
  try {
    await db.transaction().execute(async (trx) => {
      await run(trx);
      throw new Error(ROLLBACK);
    });
  } catch (error) {
    if (error instanceof Error && error.message === ROLLBACK) {
      return;
    }
    throw error;
  }
}

beforeAll(async () => {
  await runMigrations(db);
  await setPayoutsEnabled(true);
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('Easter eggs — VENDREDI_13 est un vendredi 13 à 13 h 13', () => {
  it('reconnaît le jour et l’heure locales Europe/Paris', () => {
    // Vendredi 13 février 2026, 13 h 13 à Paris (UTC+1).
    expect(isVendredi13(new Date('2026-02-13T12:13:00Z'))).toBe(true);
    // Vendredi 13 août 2027, 13 h 13 à Paris (UTC+2, heure d'été).
    expect(isVendredi13(new Date('2027-08-13T11:13:00Z'))).toBe(true);
  });

  it('refuse un 13 qui n’est pas un vendredi', () => {
    // Jeudi 13 août 2026, 13 h 13 à Paris.
    expect(isVendredi13(new Date('2026-08-13T11:13:00Z'))).toBe(false);
  });

  it('refuse un vendredi qui n’est pas le 13', () => {
    // Vendredi 12 juin 2026, 13 h 13 à Paris.
    expect(isVendredi13(new Date('2026-06-12T11:13:00Z'))).toBe(false);
  });

  it('refuse une heure voisine de 13 h 13', () => {
    expect(isVendredi13(new Date('2026-02-13T12:12:00Z'))).toBe(false);
    expect(isVendredi13(new Date('2026-02-13T12:14:00Z'))).toBe(false);
  });

  it('respecte le fuseau demandé', () => {
    // Le même instant est un vendredi 13 à 13 h 13 à UTC, pas à Paris.
    expect(isVendredi13(new Date('2026-02-13T13:13:00Z'), 'UTC')).toBe(true);
    expect(isVendredi13(new Date('2026-02-13T12:13:00Z'), 'UTC')).toBe(false);
    // 23 h 13 UTC est déjà le 14 à Paris.
    expect(isVendredi13(new Date('2026-02-13T23:13:00Z'))).toBe(false);
  });
});

describe('Easter eggs — PERSEVERANCE sur cent tickets sans mythique', () => {
  it('quatre-vingt-dix-neuf tickets ne suffisent pas', async () => {
    const account = await signUp();
    await insertTickets(account.userId, 99);
    expect(await hasPerseverance(db, account.userId)).toBe(false);
  });

  it('cent tickets sans mythique débloquent', async () => {
    const account = await signUp();
    await insertTickets(account.userId, 100);
    expect(await hasPerseverance(db, account.userId)).toBe(true);
  });

  it('un mythique parmi les cent derniers bloque', async () => {
    const account = await signUp();
    const tickets = await insertTickets(account.userId, 100);
    const middle = tickets[50];
    expect(middle).toBeDefined();
    if (!middle) return;
    await insertMythicReveal(account.userId, middle);
    expect(await hasPerseverance(db, account.userId)).toBe(false);
  });

  it('un mythique plus ancien que les cent derniers ne bloque pas', async () => {
    const account = await signUp();
    const [oldTicket] = await insertTickets(account.userId, 1, -7 * DAY_MS);
    expect(oldTicket).toBeDefined();
    if (!oldTicket) return;
    await insertMythicReveal(account.userId, oldTicket);
    await insertTickets(account.userId, 100);
    expect(await hasPerseverance(db, account.userId)).toBe(true);
  });
});

describe('Easter eggs — CADASTRE en règle stricte par catégorie', () => {
  it('toutes les cartes RÉGION et DÉPARTEMENT débloquent, une seule fois', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      await seedReferential(trx);

      await grantCards(trx, account.userId, 'REGION', SPEC_REGIONS);
      await grantCards(
        trx,
        account.userId,
        'DEPARTEMENT',
        SPEC_DEPARTEMENTS.map((departement) => departement.code),
      );

      expect(await hasCadastre(trx, account.userId)).toBe(true);

      // La prime n'est versée qu'une fois, même évaluée deux fois.
      await evaluateCadastre(trx, account.userId);
      await evaluateCadastre(trx, account.userId);

      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(1);
      expect(await countSecretLedger(trx, account.userId)).toBe(1);
    });
  });

  it('une région manquante ne débloque rien', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      await seedReferential(trx);

      // Tous les départements, mais SPEC-R2 n'a pas sa carte RÉGION.
      await grantCards(trx, account.userId, 'REGION', ['SPEC-R1']);
      await grantCards(
        trx,
        account.userId,
        'DEPARTEMENT',
        SPEC_DEPARTEMENTS.map((departement) => departement.code),
      );

      expect(await hasCadastre(trx, account.userId)).toBe(false);
      await evaluateCadastre(trx, account.userId);
      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(0);
    });
  });

  it('un département manquant ne débloque rien', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      await seedReferential(trx);

      await grantCards(trx, account.userId, 'REGION', SPEC_REGIONS);
      // D3 est omis : sa région est couverte, mais le département ne l'est pas.
      await grantCards(trx, account.userId, 'DEPARTEMENT', ['SPEC-D1', 'SPEC-D2']);

      expect(await hasCadastre(trx, account.userId)).toBe(false);
      await evaluateCadastre(trx, account.userId);
      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(0);
    });
  });

  it('toutes les communes d’un département ne remplacent pas sa carte DÉPARTEMENT', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      await seedReferential(trx);

      await grantCards(trx, account.userId, 'REGION', SPEC_REGIONS);
      await grantCards(trx, account.userId, 'DEPARTEMENT', ['SPEC-D1', 'SPEC-D2']);
      // Toutes les communes de D3 sont possédées : une carte COMMUNE ne compte pas.
      await grantCards(
        trx,
        account.userId,
        'COMMUNE',
        SPEC_COMMUNES.map((commune) => commune.codeInsee),
      );

      expect(await hasCadastre(trx, account.userId)).toBe(false);
      await evaluateCadastre(trx, account.userId);
      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(0);
    });
  });

  it('une carte RUE présente partout ne compte pas', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      await seedReferential(trx);

      // La rue existe dans les trois communes, mais aucune carte RÉGION ni DÉPARTEMENT.
      const rue = await seedUbiquitousRue(trx);
      await grantCards(trx, account.userId, 'RUE', [rue]);

      expect(await hasCadastre(trx, account.userId)).toBe(false);
      await evaluateCadastre(trx, account.userId);
      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(0);
    });
  });

  it('un référentiel vide ne débloque rien, même avec des cartes orphelines', async () => {
    const account = await signUp();

    await inRollbackTransaction(async (trx) => {
      await emptyReferential(trx);
      // Des cartes existent, mais aucun référentiel : `0 === 0` ne doit pas suffire.
      await trx
        .insertInto('user_cards')
        .values([
          {
            user_id: account.userId,
            category: 'REGION',
            ref_code: 'ORPHELIN-R',
            rarity: 'COMMUNE',
            score: 10,
          },
          {
            user_id: account.userId,
            category: 'DEPARTEMENT',
            ref_code: 'ORPHELIN-D',
            rarity: 'COMMUNE',
            score: 10,
          },
          {
            user_id: account.userId,
            category: 'COMMUNE',
            ref_code: 'ORPHELIN-C',
            rarity: 'COMMUNE',
            score: 10,
          },
        ])
        .execute();

      expect(await hasCadastre(trx, account.userId)).toBe(false);
      await evaluateCadastre(trx, account.userId);
      expect(await countSecrets(trx, account.userId, 'CADASTRE')).toBe(0);
    });
  });
});
