import { buildRarityRows, type DictionaryCategory, type Rarity } from '@hexamap/shared';
import { Elysia, t } from 'elysia';
import { db } from '../db';
import { HttpError } from '../lib/http-error';
import { authPlugin } from '../middleware/auth';

/**
 * Le dictionnaire du référentiel — une lecture complète, réservée au développement.
 *
 * Aucune donnée de joueur, aucun tirage : les entités et leurs liens. Les volumes
 * (1 017 779 odonymes, 34 869 communes) interdisent toute liste complète : chaque
 * surface est paginée et le total est compté côté serveur.
 */

const raritySchema = t.Union([
  t.Literal('COMMUNE'),
  t.Literal('INHABITUELLE'),
  t.Literal('RARE'),
  t.Literal('EPIQUE'),
  t.Literal('LEGENDAIRE'),
  t.Literal('MYTHIQUE'),
]);

const categorySchema = t.Union([
  t.Literal('REGION'),
  t.Literal('DEPARTEMENT'),
  t.Literal('COMMUNE'),
  t.Literal('RUE'),
]);

const entitySummarySchema = t.Object({
  category: categorySchema,
  refCode: t.String(),
  nom: t.String(),
  rarete: t.Union([raritySchema, t.Null()]),
  scoreBase: t.Union([t.Integer(), t.Null()]),
  population: t.Union([t.Integer(), t.Null()]),
  nbCommunes: t.Union([t.Integer(), t.Null()]),
  codeDepartement: t.Union([t.String(), t.Null()]),
  departementNom: t.Union([t.String(), t.Null()]),
  codeRegion: t.Union([t.String(), t.Null()]),
  regionNom: t.Union([t.String(), t.Null()]),
});

const rarityRowSchema = t.Object({
  rarity: raritySchema,
  score: t.Integer(),
  origin: t.Union([t.Literal('TIRAGE'), t.Literal('RENOVATION')]),
  fusion: t.Union([t.Object({ target: raritySchema, score: t.Integer() }), t.Null()]),
});

const linkKindSchema = t.Union([t.Literal('COMMUNE'), t.Literal('RUE'), t.Literal('DEPARTEMENT')]);

const errorSchema = t.Object({ code: t.String(), message: t.String() });

const paginationQuery = {
  limit: t.Optional(t.Integer({ minimum: 1, maximum: 50 })),
  offset: t.Optional(t.Integer({ minimum: 0 })),
};

const DEFAULT_LIMIT = 25;

interface EntitySummary {
  category: DictionaryCategory;
  refCode: string;
  nom: string;
  rarete: Rarity | null;
  scoreBase: number | null;
  population: number | null;
  nbCommunes: number | null;
  codeDepartement: string | null;
  departementNom: string | null;
  codeRegion: string | null;
  regionNom: string | null;
}

type SummaryExtra = Partial<Omit<EntitySummary, 'category' | 'refCode' | 'nom'>>;

const EMPTY_EXTRA = {
  rarete: null,
  scoreBase: null,
  population: null,
  nbCommunes: null,
  codeDepartement: null,
  departementNom: null,
  codeRegion: null,
  regionNom: null,
} as const;

function entitySummary(
  seed: { category: DictionaryCategory; refCode: string; nom: string },
  extra: SummaryExtra = {},
): EntitySummary {
  return { ...EMPTY_EXTRA, ...seed, ...extra };
}

function patternOf(q: string): string | null {
  const term = q.trim();
  return term.length === 0 ? null : `%${term}%`;
}

function entityNotFound(): HttpError {
  return new HttpError(404, 'ENTITY_NOT_FOUND', "Cette entité n'existe pas dans le référentiel.");
}

interface Page {
  items: EntitySummary[];
  total: number;
}

interface SearchInput {
  q: string;
  limit: number;
  offset: number;
}

interface LinksInput {
  q: string;
  limit: number;
  offset: number;
}

async function searchRegions({ q, limit, offset }: SearchInput): Promise<Page> {
  const pattern = patternOf(q);
  const list = db.selectFrom('ref_regions').select(['code', 'nom']);
  const count = db.selectFrom('ref_regions').select((eb) => eb.fn.countAll<string>().as('count'));

  const [rows, total] = await Promise.all([
    (pattern === null ? list : list.where('nom', 'ilike', pattern))
      .orderBy('nom', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    (pattern === null ? count : count.where('nom', 'ilike', pattern)).executeTakeFirstOrThrow(),
  ]);

  return {
    items: rows.map((row) =>
      entitySummary({ category: 'REGION', refCode: row.code, nom: row.nom }),
    ),
    total: Number(total.count),
  };
}

async function searchDepartements({ q, limit, offset }: SearchInput): Promise<Page> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('ref_departements as d')
    .innerJoin('ref_regions as r', 'r.code', 'd.code_region')
    .select(['d.code', 'd.nom', 'd.code_region', 'd.population', 'r.nom as regionNom']);
  const count = db
    .selectFrom('ref_departements as d')
    .select((eb) => eb.fn.countAll<string>().as('count'));

  const filteredList =
    pattern === null
      ? list
      : list.where((eb) => eb.or([eb('d.nom', 'ilike', pattern), eb('d.code', 'ilike', pattern)]));
  const filteredCount =
    pattern === null
      ? count
      : count.where((eb) => eb.or([eb('d.nom', 'ilike', pattern), eb('d.code', 'ilike', pattern)]));

  const [rows, total] = await Promise.all([
    filteredList.orderBy('d.nom', 'asc').offset(offset).limit(limit).execute(),
    filteredCount.executeTakeFirstOrThrow(),
  ]);

  return {
    items: rows.map((row) =>
      entitySummary(
        { category: 'DEPARTEMENT', refCode: row.code, nom: row.nom },
        {
          population: row.population,
          codeRegion: row.code_region,
          regionNom: row.regionNom,
        },
      ),
    ),
    total: Number(total.count),
  };
}

async function searchCommunes({ q, limit, offset }: SearchInput): Promise<Page> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('ref_communes as c')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .select([
      'c.code_insee',
      'c.nom',
      'c.rarete',
      'c.score_base',
      'c.population',
      'c.code_departement',
      'c.code_region',
      'd.nom as departementNom',
      'r.nom as regionNom',
    ]);
  const count = db
    .selectFrom('ref_communes as c')
    .select((eb) => eb.fn.countAll<string>().as('count'));

  const [rows, total] = await Promise.all([
    (pattern === null
      ? list
      : list.where((eb) =>
          eb.or([
            eb('c.nom', 'ilike', pattern),
            eb('c.code_insee', 'ilike', pattern),
            eb('c.code_postal', 'ilike', pattern),
          ]),
        )
    )
      .orderBy('c.nom', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    (pattern === null
      ? count
      : count.where((eb) =>
          eb.or([
            eb('c.nom', 'ilike', pattern),
            eb('c.code_insee', 'ilike', pattern),
            eb('c.code_postal', 'ilike', pattern),
          ]),
        )
    ).executeTakeFirstOrThrow(),
  ]);

  return {
    items: rows.map((row) =>
      entitySummary(
        { category: 'COMMUNE', refCode: row.code_insee, nom: row.nom },
        {
          rarete: row.rarete,
          scoreBase: row.score_base,
          population: row.population,
          codeDepartement: row.code_departement,
          departementNom: row.departementNom,
          codeRegion: row.code_region,
          regionNom: row.regionNom,
        },
      ),
    ),
    total: Number(total.count),
  };
}

async function searchRues({ q, limit, offset }: SearchInput): Promise<Page> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('ref_odonymes')
    .select(['id', 'nom_affichage', 'nb_communes', 'rarete', 'score_base']);
  const count = db.selectFrom('ref_odonymes').select((eb) => eb.fn.countAll<string>().as('count'));

  const filteredList =
    pattern === null
      ? list
      : list.where((eb) =>
          eb.or([eb('nom_affichage', 'ilike', pattern), eb('nom_normalise', 'ilike', pattern)]),
        );
  const filteredCount =
    pattern === null
      ? count
      : count.where((eb) =>
          eb.or([eb('nom_affichage', 'ilike', pattern), eb('nom_normalise', 'ilike', pattern)]),
        );

  const [rows, total] = await Promise.all([
    filteredList.orderBy('nom_affichage', 'asc').offset(offset).limit(limit).execute(),
    filteredCount.executeTakeFirstOrThrow(),
  ]);

  return {
    items: rows.map((row) =>
      entitySummary(
        { category: 'RUE', refCode: row.id, nom: row.nom_affichage },
        {
          rarete: row.rarete,
          scoreBase: row.score_base,
          nbCommunes: row.nb_communes,
        },
      ),
    ),
    total: Number(total.count),
  };
}

const SEARCHERS: Record<DictionaryCategory, (input: SearchInput) => Promise<Page>> = {
  REGION: searchRegions,
  DEPARTEMENT: searchDepartements,
  COMMUNE: searchCommunes,
  RUE: searchRues,
};

interface EntityDetail {
  entity: EntitySummary;
  rarityRows: ReturnType<typeof buildRarityRows>;
}

async function loadRegion(refCode: string): Promise<EntityDetail> {
  const row = await db
    .selectFrom('ref_regions')
    .select(['code', 'nom'])
    .where('code', '=', refCode)
    .executeTakeFirst();
  if (row === undefined) throw entityNotFound();

  return {
    entity: entitySummary({ category: 'REGION', refCode: row.code, nom: row.nom }),
    rarityRows: buildRarityRows({ category: 'REGION' }),
  };
}

async function loadDepartement(refCode: string): Promise<EntityDetail> {
  const row = await db
    .selectFrom('ref_departements as d')
    .innerJoin('ref_regions as r', 'r.code', 'd.code_region')
    .select(['d.code', 'd.nom', 'd.population', 'd.code_region', 'r.nom as regionNom'])
    .where('d.code', '=', refCode)
    .executeTakeFirst();
  if (row === undefined) throw entityNotFound();

  return {
    entity: entitySummary(
      { category: 'DEPARTEMENT', refCode: row.code, nom: row.nom },
      {
        population: row.population,
        codeRegion: row.code_region,
        regionNom: row.regionNom,
      },
    ),
    rarityRows: buildRarityRows({ category: 'DEPARTEMENT', population: row.population }),
  };
}

async function loadCommune(refCode: string): Promise<EntityDetail> {
  const row = await db
    .selectFrom('ref_communes as c')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .select([
      'c.code_insee',
      'c.nom',
      'c.rarete',
      'c.score_base',
      'c.population',
      'c.code_departement',
      'c.code_region',
      'd.nom as departementNom',
      'r.nom as regionNom',
    ])
    .where('c.code_insee', '=', refCode)
    .executeTakeFirst();
  if (row === undefined) throw entityNotFound();

  return {
    entity: entitySummary(
      { category: 'COMMUNE', refCode: row.code_insee, nom: row.nom },
      {
        rarete: row.rarete,
        scoreBase: row.score_base,
        population: row.population,
        codeDepartement: row.code_departement,
        departementNom: row.departementNom,
        codeRegion: row.code_region,
        regionNom: row.regionNom,
      },
    ),
    rarityRows: buildRarityRows({
      category: 'COMMUNE',
      baseRarity: row.rarete,
      baseScore: row.score_base,
    }),
  };
}

async function loadRue(refCode: string): Promise<EntityDetail> {
  // `ref_odonymes.id` est un bigint : un identifiant non numérique doit être un
  // 404, pas une erreur de cast PostgreSQL.
  if (!/^\d+$/.test(refCode)) throw entityNotFound();
  const row = await db
    .selectFrom('ref_odonymes')
    .select(['id', 'nom_affichage', 'nb_communes', 'rarete', 'score_base'])
    .where('id', '=', refCode)
    .executeTakeFirst();
  if (row === undefined) throw entityNotFound();

  return {
    entity: entitySummary(
      { category: 'RUE', refCode: row.id, nom: row.nom_affichage },
      {
        rarete: row.rarete,
        scoreBase: row.score_base,
        nbCommunes: row.nb_communes,
      },
    ),
    rarityRows: buildRarityRows({
      category: 'RUE',
      baseRarity: row.rarete,
      baseScore: row.score_base,
    }),
  };
}

const LOADERS: Record<DictionaryCategory, (refCode: string) => Promise<EntityDetail>> = {
  REGION: loadRegion,
  DEPARTEMENT: loadDepartement,
  COMMUNE: loadCommune,
  RUE: loadRue,
};

interface LinksPage {
  kind: 'COMMUNE' | 'RUE' | 'DEPARTEMENT';
  total: number;
  limit: number;
  offset: number;
  items: EntitySummary[];
}

async function rueLinks(refCode: string, { q, limit, offset }: LinksInput): Promise<LinksPage> {
  if (!/^\d+$/.test(refCode)) throw entityNotFound();
  const pattern = patternOf(q);
  const list = db
    .selectFrom('commune_odonymes as co')
    .innerJoin('ref_communes as c', 'c.code_insee', 'co.code_insee')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .where('co.odonyme_id', '=', refCode);
  const count = db
    .selectFrom('commune_odonymes as co')
    .innerJoin('ref_communes as c', 'c.code_insee', 'co.code_insee')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('co.odonyme_id', '=', refCode);

  const [rows, total] = await Promise.all([
    (pattern === null ? list : list.where('c.nom', 'ilike', pattern))
      .select([
        'c.code_insee',
        'c.nom',
        'c.rarete',
        'c.score_base',
        'c.population',
        'c.code_departement',
        'c.code_region',
        'd.nom as departementNom',
        'r.nom as regionNom',
      ])
      .orderBy('c.population', 'desc')
      .orderBy('c.nom', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    (pattern === null ? count : count.where('c.nom', 'ilike', pattern)).executeTakeFirstOrThrow(),
  ]);

  return {
    kind: 'COMMUNE',
    total: Number(total.count),
    limit,
    offset,
    items: rows.map((row) =>
      entitySummary(
        { category: 'COMMUNE', refCode: row.code_insee, nom: row.nom },
        {
          rarete: row.rarete,
          scoreBase: row.score_base,
          population: row.population,
          codeDepartement: row.code_departement,
          departementNom: row.departementNom,
          codeRegion: row.code_region,
          regionNom: row.regionNom,
        },
      ),
    ),
  };
}

async function communeLinks(refCode: string, { q, limit, offset }: LinksInput): Promise<LinksPage> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('commune_odonymes as co')
    .innerJoin('ref_odonymes as o', 'o.id', 'co.odonyme_id')
    .where('co.code_insee', '=', refCode);
  const count = db
    .selectFrom('commune_odonymes as co')
    .innerJoin('ref_odonymes as o', 'o.id', 'co.odonyme_id')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('co.code_insee', '=', refCode);
  const filterList =
    pattern === null
      ? list
      : list.where((eb) =>
          eb.or([eb('o.nom_affichage', 'ilike', pattern), eb('o.nom_normalise', 'ilike', pattern)]),
        );
  const filterCount =
    pattern === null
      ? count
      : count.where((eb) =>
          eb.or([eb('o.nom_affichage', 'ilike', pattern), eb('o.nom_normalise', 'ilike', pattern)]),
        );

  const [rows, total] = await Promise.all([
    filterList
      .select(['o.id', 'o.nom_affichage', 'o.nb_communes', 'o.rarete', 'o.score_base'])
      .orderBy('o.nom_affichage', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    filterCount.executeTakeFirstOrThrow(),
  ]);

  return {
    kind: 'RUE',
    total: Number(total.count),
    limit,
    offset,
    items: rows.map((row) =>
      entitySummary(
        { category: 'RUE', refCode: row.id, nom: row.nom_affichage },
        { rarete: row.rarete, scoreBase: row.score_base, nbCommunes: row.nb_communes },
      ),
    ),
  };
}

async function departementLinks(
  refCode: string,
  { q, limit, offset }: LinksInput,
): Promise<LinksPage> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('ref_communes as c')
    .innerJoin('ref_departements as d', 'd.code', 'c.code_departement')
    .innerJoin('ref_regions as r', 'r.code', 'c.code_region')
    .where('c.code_departement', '=', refCode);
  const count = db
    .selectFrom('ref_communes')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('code_departement', '=', refCode);
  const filterList =
    pattern === null
      ? list
      : list.where((eb) =>
          eb.or([
            eb('c.nom', 'ilike', pattern),
            eb('c.code_insee', 'ilike', pattern),
            eb('c.code_postal', 'ilike', pattern),
          ]),
        );
  const filterCount =
    pattern === null
      ? count
      : count.where((eb) =>
          eb.or([
            eb('nom', 'ilike', pattern),
            eb('code_insee', 'ilike', pattern),
            eb('code_postal', 'ilike', pattern),
          ]),
        );

  const [rows, total] = await Promise.all([
    filterList
      .select([
        'c.code_insee',
        'c.nom',
        'c.rarete',
        'c.score_base',
        'c.population',
        'c.code_departement',
        'c.code_region',
        'd.nom as departementNom',
        'r.nom as regionNom',
      ])
      .orderBy('c.nom', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    filterCount.executeTakeFirstOrThrow(),
  ]);

  return {
    kind: 'COMMUNE',
    total: Number(total.count),
    limit,
    offset,
    items: rows.map((row) =>
      entitySummary(
        { category: 'COMMUNE', refCode: row.code_insee, nom: row.nom },
        {
          rarete: row.rarete,
          scoreBase: row.score_base,
          population: row.population,
          codeDepartement: row.code_departement,
          departementNom: row.departementNom,
          codeRegion: row.code_region,
          regionNom: row.regionNom,
        },
      ),
    ),
  };
}

async function regionLinks(refCode: string, { q, limit, offset }: LinksInput): Promise<LinksPage> {
  const pattern = patternOf(q);
  const list = db
    .selectFrom('ref_departements as d')
    .innerJoin('ref_regions as r', 'r.code', 'd.code_region')
    .where('d.code_region', '=', refCode);
  const count = db
    .selectFrom('ref_departements')
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .where('code_region', '=', refCode);
  const filterList =
    pattern === null
      ? list
      : list.where((eb) => eb.or([eb('d.nom', 'ilike', pattern), eb('d.code', 'ilike', pattern)]));
  const filterCount =
    pattern === null
      ? count
      : count.where((eb) => eb.or([eb('nom', 'ilike', pattern), eb('code', 'ilike', pattern)]));

  const [rows, total] = await Promise.all([
    filterList
      .select(['d.code', 'd.nom', 'd.population', 'd.code_region', 'r.nom as regionNom'])
      .orderBy('d.code', 'asc')
      .offset(offset)
      .limit(limit)
      .execute(),
    filterCount.executeTakeFirstOrThrow(),
  ]);

  return {
    kind: 'DEPARTEMENT',
    total: Number(total.count),
    limit,
    offset,
    items: rows.map((row) =>
      entitySummary(
        { category: 'DEPARTEMENT', refCode: row.code, nom: row.nom },
        {
          population: row.population,
          codeRegion: row.code_region,
          regionNom: row.regionNom,
        },
      ),
    ),
  };
}

const LINKERS: Record<
  DictionaryCategory,
  (refCode: string, input: LinksInput) => Promise<LinksPage>
> = {
  REGION: regionLinks,
  DEPARTEMENT: departementLinks,
  COMMUNE: communeLinks,
  RUE: rueLinks,
};

export const dictionaryRoutes = new Elysia({ name: 'routes.dictionary', prefix: '/dictionary' })
  .use(authPlugin)
  .get(
    '/search',
    async ({ query }) => {
      const limit = query.limit ?? DEFAULT_LIMIT;
      const offset = query.offset ?? 0;
      const page = await SEARCHERS[query.category]({
        q: query.q ?? '',
        limit,
        offset,
      });
      return { items: page.items, total: page.total, limit, offset };
    },
    {
      query: t.Object({
        category: categorySchema,
        q: t.Optional(t.String()),
        ...paginationQuery,
      }),
      response: {
        200: t.Object({
          items: t.Array(entitySummarySchema),
          total: t.Integer(),
          limit: t.Integer(),
          offset: t.Integer(),
        }),
      },
    },
  )
  .get('/:category/:refCode', async ({ params }) => LOADERS[params.category](params.refCode), {
    params: t.Object({ category: categorySchema, refCode: t.String() }),
    response: {
      200: t.Object({ entity: entitySummarySchema, rarityRows: t.Array(rarityRowSchema) }),
      404: errorSchema,
    },
  })
  .get(
    '/:category/:refCode/links',
    async ({ params, query }) => {
      const limit = query.limit ?? DEFAULT_LIMIT;
      const offset = query.offset ?? 0;
      return LINKERS[params.category](params.refCode, { q: query.q ?? '', limit, offset });
    },
    {
      params: t.Object({ category: categorySchema, refCode: t.String() }),
      query: t.Object({ q: t.Optional(t.String()), ...paginationQuery }),
      response: {
        200: t.Object({
          kind: linkKindSchema,
          total: t.Integer(),
          limit: t.Integer(),
          offset: t.Integer(),
          items: t.Array(entitySummarySchema),
        }),
        404: errorSchema,
      },
    },
  );
