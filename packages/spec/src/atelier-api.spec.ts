import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { app } from '@hexamap/api/app';
import { createDb, runMigrations } from '@hexamap/db';
import {
  addWeeks,
  CRAFT_THRESHOLD,
  craftedScore,
  craftGroupKey,
  currentWeekLabel,
  DAY_MS,
  EDITION_SCORE,
  type Rarity,
  tableauSignature,
  weekLabelAt,
} from '@hexamap/shared';

const db = createDb(process.env.DATABASE_URL ?? '');

const baseUrl = 'http://localhost:3000';
const origin = 'http://localhost:5174';

const prefix = crypto.randomUUID().slice(0, 8);
const createdUserIds: string[] = [];

interface Player {
  cookie: string;
  userId: string;
}

interface ErrorBody {
  code: string;
  message: string;
}

interface CraftedCardBody {
  id: string;
  category: string;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: string;
  score: number;
  acquiredAt: string;
  source: string;
  locked: boolean;
}

interface CraftBody {
  craftedCard: CraftedCardBody;
  consumed: number;
  remaining: number;
  bonus: number;
  tableaux: Array<{ id: string; previousScore: number; score: number }>;
}

interface GroupBody {
  key: string;
  category: string;
  refCode: string;
  nom: string;
  blasonUrl: string | null;
  blasonCredit: string | null;
  rarity: string;
  targetRarity: string;
  score: number;
  targetScore: number;
  bonus: number;
  total: number;
  free: number;
  blocked: { listed: number; traded: number; tabled: number };
  status: 'READY' | 'NEAR' | 'BLOCKED';
  missing: number;
}

interface GroupsBody {
  threshold: number;
  groups: GroupBody[];
  summary: { ready: number; near: number; blocked: number };
  truncated: boolean;
}

function extractSessionCookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

async function signUp(label: string): Promise<Player> {
  // Pseudo borné à 3–24 caractères (§2.9) : le libellé reste dans l'adresse.
  const pseudo = `${prefix}-${crypto.randomUUID().slice(0, 4)}`;
  const email = `spec-${prefix}-${label}-${crypto.randomUUID()}@hexamap.test`;
  const res = await app.handle(
    new Request(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ email, password: 'motdepasse-123', name: 'Spec', pseudo }),
    }),
  );
  expect(res.status).toBeGreaterThanOrEqual(200);
  expect(res.status).toBeLessThan(300);

  const body = (await res.json()) as { user: { id: string } };
  createdUserIds.push(body.user.id);
  return { cookie: extractSessionCookie(res), userId: body.user.id };
}

async function authFetch(path: string, init: RequestInit = {}, cookie?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('origin')) headers.set('origin', origin);
  if (cookie) headers.set('cookie', cookie);
  return app.handle(new Request(`${baseUrl}${path}`, { ...init, headers }));
}

/** Insère une copie du joueur ; le score explicite sert les cas hétérogènes. */
async function createCard(
  userId: string,
  refCode: string,
  rarity: Rarity = 'RARE',
  score: number = EDITION_SCORE[rarity],
): Promise<string> {
  const inserted = await db
    .insertInto('user_cards')
    .values({
      user_id: userId,
      category: 'COMMUNE',
      ref_code: refCode,
      rarity,
      score,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return inserted.id;
}

/** Signature d'une composition réduite à une commune, telle que la fusion la lit. */
function signatureFor(refCode: string, rarity: Rarity): string {
  return tableauSignature([{ category: 'COMMUNE', ref_code: refCode, rarity }]);
}

function craft(player: Player, body: Record<string, unknown>): Promise<Response> {
  return authFetch(
    '/api/v1/atelier/craft',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    player.cookie,
  );
}

/** `GET /api/v1/atelier` — sans barre oblique finale, volontairement. */
async function groups(player: Player): Promise<GroupsBody> {
  const response = await authFetch('/api/v1/atelier', {}, player.cookie);
  expect(response.status).toBe(200);
  return (await response.json()) as GroupsBody;
}

async function groupRows(
  userId: string,
  refCode: string,
  rarity: Rarity,
): Promise<Array<{ id: string; score: number; source: string; kind: string }>> {
  const rows = await db
    .selectFrom('user_cards')
    .select(['id', 'score', 'source', 'kind'])
    .where('user_id', '=', userId)
    .where('category', '=', 'COMMUNE')
    .where('ref_code', '=', refCode)
    .where('rarity', '=', rarity)
    .orderBy('acquired_at')
    .orderBy('id')
    .execute();
  return rows.map((row) => ({ ...row, score: row.score ?? 0 }));
}

async function listCard(cardId: string, sellerId: string): Promise<void> {
  await db
    .insertInto('market_listings')
    .values({ seller_id: sellerId, user_card_id: cardId, price: 10 })
    .execute();
}

beforeAll(async () => {
  await runMigrations(db);
});

afterAll(async () => {
  if (createdUserIds.length > 0) {
    await db.deleteFrom('user').where('id', 'in', createdUserIds).execute();
  }
  await db.destroy();
});

describe('L’Atelier — la fusion (API)', () => {
  it('trois doublons donnent une carte du palier suivant et consomment trois copies', async () => {
    const player = await signUp('craft-ok');
    const ref = `${prefix}-C-OK`;
    for (let index = 0; index < 3; index += 1) await createCard(player.userId, ref, 'RARE');

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);

    const body = (await response.json()) as CraftBody;
    expect(body.consumed).toBe(CRAFT_THRESHOLD);
    expect(body.remaining).toBe(0);
    expect(body.craftedCard.rarity).toBe('EPIQUE');
    expect(body.craftedCard.source).toBe('CRAFT');
    expect(body.craftedCard.category).toBe('COMMUNE');
    expect(body.craftedCard.refCode).toBe(ref);
    expect(body.craftedCard.locked).toBe(false);

    const expected = craftedScore('EPIQUE', [
      EDITION_SCORE.RARE,
      EDITION_SCORE.RARE,
      EDITION_SCORE.RARE,
    ]);
    expect(body.craftedCard.score).toBe(expected);
    expect(body.bonus).toBe(expected - EDITION_SCORE.EPIQUE);

    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(0);
    const produced = await groupRows(player.userId, ref, 'EPIQUE');
    expect(produced).toHaveLength(1);
    expect(produced[0]?.source).toBe('CRAFT');
    expect(produced[0]?.kind).toBe('CRAFT');
    expect(produced[0]?.score).toBe(expected);
  });

  it('un rejeu immédiat ne produit pas de seconde carte', async () => {
    const player = await signUp('craft-replay');
    const ref = `${prefix}-C-REPLAY`;
    for (let index = 0; index < 3; index += 1) await createCard(player.userId, ref, 'RARE');

    expect(
      (await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' })).status,
    ).toBe(201);

    const replay = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(replay.status).toBe(409);
    const replayBody = (await replay.json()) as ErrorBody;
    expect(replayBody.code).toBe('CRAFT_NOT_ENOUGH');
    expect(replayBody.message).toContain(
      `il faut ${CRAFT_THRESHOLD} exemplaires libres identiques`,
    );
    expect(replayBody.message).toContain('même catégorie, même référence et même rareté');
    expect(replayBody.message).toContain('0 disponibles');

    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(0);
    expect(await groupRows(player.userId, ref, 'EPIQUE')).toHaveLength(1);
  });

  it('deux exemplaires ne suffisent pas et rien n’est consommé', async () => {
    const player = await signUp('craft-not-enough');
    const ref = `${prefix}-C-FEW`;
    await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(409);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('CRAFT_NOT_ENOUGH');
    expect(body.message).toContain(`il faut ${CRAFT_THRESHOLD} exemplaires libres identiques`);
    expect(body.message).toContain('même catégorie, même référence et même rareté');
    expect(body.message).toContain('2 disponibles');
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(2);
    expect(await groupRows(player.userId, ref, 'EPIQUE')).toHaveLength(0);
  });

  it('une rareté différente ne complète pas le seuil : CRAFT_NOT_ENOUGH chiffré', async () => {
    const player = await signUp('craft-mixed-rarity');
    const ref = `${prefix}-C-MIX`;
    await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'EPIQUE');

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(409);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('CRAFT_NOT_ENOUGH');
    expect(body.message).toContain('même catégorie, même référence et même rareté');
    expect(body.message).toContain('2 disponibles');
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(2);
    expect(await groupRows(player.userId, ref, 'EPIQUE')).toHaveLength(1);
  });

  it('six copies donnent deux fusions et un reste de zéro', async () => {
    const player = await signUp('craft-six');
    const ref = `${prefix}-C-SIX`;
    for (let index = 0; index < 6; index += 1) await createCard(player.userId, ref, 'RARE');

    const first = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as CraftBody;
    expect(firstBody.consumed).toBe(3);
    expect(firstBody.remaining).toBe(3);
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(3);

    const second = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(second.status).toBe(201);
    const secondBody = (await second.json()) as CraftBody;
    expect(secondBody.remaining).toBe(0);
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(0);
    expect(await groupRows(player.userId, ref, 'EPIQUE')).toHaveLength(2);
  });

  it('sept copies donnent deux fusions et un reste de une', async () => {
    const player = await signUp('craft-seven');
    const ref = `${prefix}-C-SEVEN`;
    for (let index = 0; index < 7; index += 1) await createCard(player.userId, ref, 'RARE');

    expect(
      (await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' })).status,
    ).toBe(201);
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(4);

    const second = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(second.status).toBe(201);
    expect(((await second.json()) as CraftBody).remaining).toBe(1);
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(1);
  });

  it('LEGENDAIRE et MYTHIQUE sont au plafond : CRAFT_CEILING, rien de touché', async () => {
    const player = await signUp('craft-ceiling');
    const leg = `${prefix}-C-CEIL`;
    const myth = `${prefix}-C-MYTH`;
    for (let index = 0; index < 3; index += 1) {
      await createCard(player.userId, leg, 'LEGENDAIRE');
      await createCard(player.userId, myth, 'MYTHIQUE');
    }

    const legResponse = await craft(player, {
      category: 'COMMUNE',
      refCode: leg,
      rarity: 'LEGENDAIRE',
    });
    expect(legResponse.status).toBe(409);
    const legBody = (await legResponse.json()) as ErrorBody;
    expect(legBody.code).toBe('CRAFT_CEILING');
    expect(legBody.message).toBe(
      'Fusion impossible : Légendaire est le dernier palier produit et Mythique n’est jamais produit par une fusion.',
    );

    const mythResponse = await craft(player, {
      category: 'COMMUNE',
      refCode: myth,
      rarity: 'MYTHIQUE',
    });
    expect(mythResponse.status).toBe(409);
    const mythBody = (await mythResponse.json()) as ErrorBody;
    expect(mythBody.code).toBe('CRAFT_CEILING');
    expect(mythBody.message).toBe(
      'Fusion impossible : Mythique n’est jamais produit par une fusion ; Légendaire est le dernier palier qui peut être produit.',
    );

    expect(await groupRows(player.userId, leg, 'LEGENDAIRE')).toHaveLength(3);
    expect(await groupRows(player.userId, myth, 'MYTHIQUE')).toHaveLength(3);
  });

  it('une copie en vente est écartée : les trois libres fondent, la vente reste ouverte', async () => {
    const player = await signUp('craft-one-listed');
    const ref = `${prefix}-C-LIST1`;
    const listed = await createCard(player.userId, ref, 'RARE');
    const freeScores: number[] = [];
    for (let index = 0; index < 3; index += 1) {
      const id = await createCard(player.userId, ref, 'RARE');
      expect(id).not.toBe(listed);
      freeScores.push(EDITION_SCORE.RARE);
    }
    await listCard(listed, player.userId);

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);
    const body = (await response.json()) as CraftBody;
    expect(body.consumed).toBe(3);
    expect(body.craftedCard.score).toBe(craftedScore('EPIQUE', freeScores));

    const remainingRare = await groupRows(player.userId, ref, 'RARE');
    expect(remainingRare).toHaveLength(1);
    expect(remainingRare[0]?.id).toBe(listed);

    const listing = await db
      .selectFrom('market_listings')
      .select(['status'])
      .where('user_card_id', '=', listed)
      .executeTakeFirstOrThrow();
    expect(listing.status).toBe('OPEN');
  });

  it('deux copies en vente laissent moins de trois libres : CARD_ENGAGED, rien de consommé', async () => {
    const player = await signUp('craft-two-listed');
    const ref = `${prefix}-C-LIST2`;
    const first = await createCard(player.userId, ref, 'RARE');
    const second = await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');
    await listCard(first, player.userId);
    await listCard(second, player.userId);

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(409);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('CARD_ENGAGED');
    expect(body.message).toContain(`Il faut ${CRAFT_THRESHOLD} exemplaires libres`);
    expect(body.message).toContain('il en manque 1');
    expect(body.message).toContain('2 en vente');
    expect(body.message).toContain('0 en troc');

    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(4);
    expect(await groupRows(player.userId, ref, 'EPIQUE')).toHaveLength(0);
  });

  it('la fusion consomme la copie d’un tableau et élève l’emplacement', async () => {
    const player = await signUp('craft-tabled');
    const ref = `${prefix}-C-TAB1`;
    const tabled = await createCard(player.userId, ref, 'RARE');
    for (let index = 0; index < 3; index += 1) await createCard(player.userId, ref, 'RARE');
    const mounted = await db
      .insertInto('tableaux')
      .values({ user_id: player.userId, name: 'Spec', commune_card_id: tabled, score: 500 })
      .returning('id')
      .executeTakeFirstOrThrow();

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);
    const body = (await response.json()) as CraftBody;

    // La copie posée est la plus ancienne : elle est consommée.
    expect(body.tableaux).toHaveLength(1);
    expect(body.tableaux[0]?.id).toBe(mounted.id);
    expect(body.tableaux[0]?.previousScore).toBe(500);
    expect(body.tableaux[0]?.score).toBe(body.craftedCard.score);
    expect(body.tableaux[0]?.score).toBeGreaterThan(500);

    const consumed = await db
      .selectFrom('user_cards')
      .select('id')
      .where('id', '=', tabled)
      .execute();
    expect(consumed).toHaveLength(0);

    const tableau = await db
      .selectFrom('tableaux')
      .select(['commune_card_id', 'score'])
      .where('id', '=', mounted.id)
      .executeTakeFirstOrThrow();
    expect(tableau.commune_card_id).toBe(body.craftedCard.id);
    expect(tableau.score).toBe(body.craftedCard.score);

    const composition = await db
      .selectFrom('tableau_compositions')
      .select('signature')
      .where('user_id', '=', player.userId)
      .execute();
    expect(composition.some((row) => row.signature === signatureFor(ref, 'EPIQUE'))).toBe(true);
  });

  it('trois copies dans trois tableaux : les trois emplacements sont élevés', async () => {
    const player = await signUp('craft-all-tabled');
    const ref = `${prefix}-C-TAB3`;
    const mountedIds: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const id = await createCard(player.userId, ref, 'RARE');
      const mounted = await db
        .insertInto('tableaux')
        .values({
          user_id: player.userId,
          name: `Spec ${index}`,
          commune_card_id: id,
          score: 400 + index,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      mountedIds.push(mounted.id);
    }

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);
    const body = (await response.json()) as CraftBody;

    expect(body.tableaux).toHaveLength(3);
    expect(body.tableaux.map((tableau) => tableau.id).sort()).toEqual([...mountedIds].sort());
    for (const update of body.tableaux) {
      expect(update.score).toBeGreaterThan(update.previousScore);
    }

    const tableaux = await db
      .selectFrom('tableaux')
      .select(['commune_card_id', 'score'])
      .where('id', 'in', mountedIds)
      .execute();
    expect(tableaux).toHaveLength(3);
    for (const tableau of tableaux) {
      expect(tableau.commune_card_id).toBe(body.craftedCard.id);
      expect(tableau.score).toBe(body.craftedCard.score);
    }
    expect(await groupRows(player.userId, ref, 'RARE')).toHaveLength(0);
  });

  it('une copie engagée dans un troc ouvert est écartée, et bloque si elle manque', async () => {
    const proposer = await signUp('craft-trade-a');
    const receiver = await signUp('craft-trade-b');
    const ref = `${prefix}-C-TRADE`;
    const offered = await createCard(proposer.userId, ref, 'RARE');
    await createCard(proposer.userId, ref, 'RARE');
    await createCard(proposer.userId, ref, 'RARE');
    const requested = await createCard(receiver.userId, `${prefix}-C-TRADE-B`, 'RARE');

    await db
      .insertInto('trade_offers')
      .values({
        proposer_id: proposer.userId,
        receiver_id: receiver.userId,
        offered_card_id: offered,
        requested_card_id: requested,
        expires_at: new Date(Date.now() + DAY_MS),
      })
      .execute();

    const response = await craft(proposer, {
      category: 'COMMUNE',
      refCode: ref,
      rarity: 'RARE',
    });
    expect(response.status).toBe(409);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('CARD_ENGAGED');
    expect(body.message).toContain('il en manque 1');
    expect(body.message).toContain('0 en vente');
    expect(body.message).toContain('1 en troc');
    expect(await groupRows(proposer.userId, ref, 'RARE')).toHaveLength(3);
  });

  it('la fusion d’un autre joueur ne touche pas mes cartes', async () => {
    const alice = await signUp('craft-owner-a');
    const bob = await signUp('craft-owner-b');
    const ref = `${prefix}-C-SHARED`;
    for (let index = 0; index < 3; index += 1) await createCard(bob.userId, ref, 'RARE');

    const response = await craft(alice, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(409);
    expect(((await response.json()) as ErrorBody).code).toBe('CRAFT_NOT_ENOUGH');
    expect(await groupRows(bob.userId, ref, 'RARE')).toHaveLength(3);
    expect(await groupRows(alice.userId, ref, 'RARE')).toHaveLength(0);
  });

  it('des scores hétérogènes : le score annoncé égale le score produit', async () => {
    const player = await signUp('craft-hetero');
    const ref = `${prefix}-C-HETERO`;
    await createCard(player.userId, ref, 'RARE', 100);
    await createCard(player.userId, ref, 'RARE', 200);
    await createCard(player.userId, ref, 'RARE', 300);

    const before = await groups(player);
    const key = craftGroupKey({ category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    const announced = before.groups.find((group) => group.key === key);
    expect(announced).toBeDefined();
    expect(announced?.status).toBe('READY');
    expect(announced?.score).toBe(200);
    expect(announced?.targetScore).toBe(craftedScore('EPIQUE', [100, 200, 300]));
    expect(announced?.bonus).toBe((announced?.targetScore ?? 0) - EDITION_SCORE.EPIQUE);

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);
    const body = (await response.json()) as CraftBody;
    expect(body.craftedCard.score).toBe(announced?.targetScore ?? -1);
  });
});

describe('L’Atelier — la fusion élève un tableau', () => {
  it('une semaine close est réglée avant la réécriture du score', async () => {
    const crafter = await signUp('craft-settle');
    const rivalB = await signUp('craft-settle-b');
    const rivalC = await signUp('craft-settle-c');

    const ref = `${prefix}-C-SETTLE`;
    // Une semaine ancienne, jamais réglée par une autre suite : le cas rejouable
    // ne dépend ni de la semaine courante ni d'un règlement laissé derrière lui.
    const createdAt = new Date(Date.now() - 200 * 7 * DAY_MS);
    const previous = weekLabelAt(createdAt);
    await db
      .deleteFrom('palmares_settlements')
      .where('period_kind', '=', 'WEEK')
      .where('period_label', '=', previous)
      .execute();
    const beforeScore = 1_000;

    const tabled = await createCard(crafter.userId, ref, 'RARE');
    await createCard(crafter.userId, ref, 'RARE');
    await createCard(crafter.userId, ref, 'RARE');
    const mounted = await db
      .insertInto('tableaux')
      .values({
        user_id: crafter.userId,
        name: 'Semaine close',
        commune_card_id: tabled,
        score: beforeScore,
        created_at: createdAt,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    const rivals = [
      { player: rivalB, score: 800 },
      { player: rivalC, score: 600 },
    ] as const;
    for (const [index, rival] of rivals.entries()) {
      const card = await createCard(rival.player.userId, `${prefix}-C-SETTLE-${index}`, 'RARE');
      await db
        .insertInto('tableaux')
        .values({
          user_id: rival.player.userId,
          name: `Rival ${index}`,
          commune_card_id: card,
          score: rival.score,
          created_at: createdAt,
        })
        .execute();
    }

    const response = await craft(crafter, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);
    const body = (await response.json()) as CraftBody;

    // Le règlement a eu lieu avant la réécriture : il porte le score d'avant.
    const settlement = await db
      .selectFrom('palmares_settlements')
      .select('winners')
      .where('period_kind', '=', 'WEEK')
      .where('period_label', '=', previous)
      .executeTakeFirst();
    expect(settlement).toBeDefined();
    const winners = (settlement?.winners ?? []) as Array<{ userId: string; score: number }>;
    expect(
      winners.some((winner) => winner.userId === crafter.userId && winner.score === beforeScore),
    ).toBe(true);

    const tableau = await db
      .selectFrom('tableaux')
      .select('score')
      .where('id', '=', mounted.id)
      .executeTakeFirstOrThrow();
    expect(tableau.score).toBe(body.craftedCard.score);
    expect(tableau.score).toBeGreaterThan(beforeScore);
  });

  it('la composition élevée hérite de la couronne de l’ancienne', async () => {
    const player = await signUp('craft-crown');
    const ref = `${prefix}-C-CROWN`;
    const tabled = await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');
    await createCard(player.userId, ref, 'RARE');
    await db
      .insertInto('tableaux')
      .values({ user_id: player.userId, name: 'Spec', commune_card_id: tabled, score: 500 })
      .execute();

    const crown = addWeeks(currentWeekLabel(), -1);
    await db
      .insertInto('tableau_compositions')
      .values({
        user_id: player.userId,
        signature: signatureFor(ref, 'RARE'),
        composition: { slots: [] },
        last_crowned_period: crown,
      })
      .execute();

    const response = await craft(player, { category: 'COMMUNE', refCode: ref, rarity: 'RARE' });
    expect(response.status).toBe(201);

    const elevated = await db
      .selectFrom('tableau_compositions')
      .select('last_crowned_period')
      .where('user_id', '=', player.userId)
      .where('signature', '=', signatureFor(ref, 'EPIQUE'))
      .executeTakeFirstOrThrow();
    expect(elevated.last_crowned_period).toBe(crown);
  });
});

describe('L’Atelier — la salle (GET /api/v1/atelier)', () => {
  it('rend READY, NEAR et BLOCKED dans cet ordre et exclut les paliers plafonnés', async () => {
    const player = await signUp('craft-groups');

    const readyRef = `${prefix}-C-READY`;
    for (let index = 0; index < 3; index += 1) await createCard(player.userId, readyRef, 'RARE');

    const nearRef = `${prefix}-C-NEAR`;
    await createCard(player.userId, nearRef, 'RARE');
    await createCard(player.userId, nearRef, 'RARE');

    const blockedRef = `${prefix}-C-BLOCK`;
    const first = await createCard(player.userId, blockedRef, 'RARE');
    const second = await createCard(player.userId, blockedRef, 'RARE');
    await createCard(player.userId, blockedRef, 'RARE');
    await listCard(first, player.userId);
    await listCard(second, player.userId);

    const ceilingRef = `${prefix}-C-CEIL-G`;
    for (let index = 0; index < 3; index += 1) {
      await createCard(player.userId, ceilingRef, 'LEGENDAIRE');
    }

    const body = await groups(player);
    expect(body.threshold).toBe(CRAFT_THRESHOLD);
    expect(body.truncated).toBe(false);
    expect(body.groups).toHaveLength(3);
    expect(body.summary).toEqual({ ready: 1, near: 1, blocked: 1 });

    expect(body.groups.map((group) => group.status)).toEqual(['READY', 'NEAR', 'BLOCKED']);
    expect(body.groups.some((group) => group.rarity === 'LEGENDAIRE')).toBe(false);

    const ready = body.groups[0];
    expect(ready?.key).toBe(
      craftGroupKey({ category: 'COMMUNE', refCode: readyRef, rarity: 'RARE' }),
    );
    expect(ready?.refCode).toBe(readyRef);
    expect(ready?.targetRarity).toBe('EPIQUE');
    expect(ready?.free).toBe(3);
    expect(ready?.total).toBe(3);
    expect(ready?.missing).toBe(0);
    expect(ready?.score).toBe(EDITION_SCORE.RARE);
    expect(ready?.targetScore).toBe(
      craftedScore('EPIQUE', [EDITION_SCORE.RARE, EDITION_SCORE.RARE, EDITION_SCORE.RARE]),
    );
    expect(ready?.blocked).toEqual({ listed: 0, traded: 0, tabled: 0 });

    const near = body.groups[1];
    expect(near?.refCode).toBe(nearRef);
    expect(near?.status).toBe('NEAR');
    expect(near?.total).toBe(2);
    expect(near?.missing).toBe(1);

    const blocked = body.groups[2];
    expect(blocked?.refCode).toBe(blockedRef);
    expect(blocked?.free).toBe(1);
    expect(blocked?.total).toBe(3);
    expect(blocked?.missing).toBe(2);
    expect(blocked?.blocked).toEqual({ listed: 2, traded: 0, tabled: 0 });
  });

  it('une copie dans un tableau ne bloque plus : free l’inclut, blocked.tabled reste informatif', async () => {
    const player = await signUp('craft-group-tabled');
    const tabledRef = `${prefix}-C-G-TAB`;
    const tabled = await createCard(player.userId, tabledRef, 'RARE');
    await createCard(player.userId, tabledRef, 'RARE');
    await createCard(player.userId, tabledRef, 'RARE');
    await db
      .insertInto('tableaux')
      .values({ user_id: player.userId, name: 'Spec', commune_card_id: tabled })
      .execute();

    // Une copie seule n'est pas une grappe : elle ne doit pas apparaître.
    await createCard(player.userId, `${prefix}-C-ALONE`, 'RARE');

    const body = await groups(player);
    expect(body.groups).toHaveLength(1);
    const group = body.groups[0];
    expect(group?.status).toBe('READY');
    expect(group?.free).toBe(3);
    expect(group?.missing).toBe(0);
    expect(group?.blocked).toEqual({ listed: 0, traded: 0, tabled: 1 });
  });

  it('les deux routes refusent une requête sans session', async () => {
    const list = await authFetch('/api/v1/atelier');
    expect(list.status).toBe(401);
    expect(((await list.json()) as ErrorBody).code).toBe('UNAUTHORIZED');

    const craftResponse = await authFetch('/api/v1/atelier/craft', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: 'COMMUNE', refCode: `${prefix}-C-ANON`, rarity: 'RARE' }),
    });
    expect(craftResponse.status).toBe(401);
    expect(((await craftResponse.json()) as ErrorBody).code).toBe('UNAUTHORIZED');
  });
});
