import { db } from '../db';

/**
 * Les vitrines publiques, lues dans le schéma existant. Deux colonnes seulement
 * — identifiant public et date de réglage : ni adresse électronique, ni solde,
 * ni carte (§2.9).
 *
 * **La jointure est externe à dessein.** Une ligne `user_profiles` absente vaut
 * « vitrine publique » : c'est la règle de `loadPlayerProfile`
 * (`profileRow?.profile_public === false`), et la quasi-totalité des joueurs
 * n'ouvre jamais l'écran de réglages. Une jointure interne les aurait tous
 * exclus — le sitemap servi en production ne listait alors aucune vitrine,
 * alors que `/players/:id` les servait. Seul un `profile_public = false`
 * explicite retire un compte du plan.
 *
 * **Le sitemap ne promeut que les vitrines qui ont à montrer.** Une inscription
 * ouvrait sinon une URL `/players/<uuid>` qui rendait une page vide au titre
 * générique « La Vitrine — Hexamap » : des milliers de pages creuses au même
 * titre, c'est du *thin content*, et cela dilue le budget de crawl. Une vitrine
 * est donc retenue si elle possède au moins une carte **ou** si sa bio porte un
 * texte non vide. Une vitrine vide reste atteignable et indexable par ses liens ;
 * elle n'est simplement pas annoncée.
 *
 * Le `exists` se résout en sonde d'index, pas en parcours complet : mesuré sur
 * 400 000 cartes, le plan rend `Index Only Scan using user_cards_owner_idx` avec
 * `Index Cond: (user_id = u.id)`. PostgreSQL ne peut pas en faire un nœud de
 * semi-jointure ici, le prédicat vivant dans un `OR` : il en fait un `SubPlan`
 * corrélé, ce qui est
 * exactement la sonde voulue — une lecture d'index par candidat, jamais un
 * balayage de `user_cards`.
 */
function publishedShowcases() {
  return db
    .selectFrom('user')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
    .where('user_profiles.profile_public', 'is not', false)
    .where((eb) =>
      eb.or([
        eb.exists(
          eb
            .selectFrom('user_cards')
            .select('user_cards.id')
            .whereRef('user_cards.user_id', '=', 'user.id'),
        ),
        eb.and([
          eb('user_profiles.bio', 'is not', null),
          eb(eb.fn('btrim', [eb.ref('user_profiles.bio')]), '!=', ''),
        ]),
      ]),
    );
}

/**
 * Le compte des vitrines publiques est mémorisé brièvement côté processus :
 * `/sitemap-index.xml` et chaque partition `showcases-*` l'interrogent, et un
 * `COUNT` avec `EXISTS` corrélé coûte cher à chaque requête. Un écart de
 * quelques dizaines de secondes sur la naissance d'une partition est sans
 * conséquence — le plan reste valide et se complète au rafraîchissement suivant.
 */
const PUBLIC_SHOWCASE_COUNT_TTL_MS = 30_000;

let publicShowcaseCountCache: { value: number; expiresAt: number } | null = null;

export async function countPublicShowcases(): Promise<number> {
  const cached = publicShowcaseCountCache;
  if (cached !== null && Date.now() < cached.expiresAt) {
    return cached.value;
  }
  const row = await publishedShowcases()
    .select((eb) => eb.fn.countAll<string>().as('count'))
    .executeTakeFirstOrThrow();
  const count = Number(row.count);
  publicShowcaseCountCache = {
    value: count,
    expiresAt: Date.now() + PUBLIC_SHOWCASE_COUNT_TTL_MS,
  };
  return count;
}

interface PublicShowcase {
  id: string;
  updatedAt: Date | null;
}

export async function loadPublicShowcases(
  offset: number,
  limit: number,
): Promise<PublicShowcase[]> {
  const rows = await publishedShowcases()
    .select(['user.id as id', 'user_profiles.updated_at as updated_at'])
    // Les vitrines réglées récemment d'abord, puis l'identifiant : le tri est
    // total, donc la borne garde toujours le même sous-ensemble. Un compte sans
    // ligne de réglages n'a pas de date — il vient en tête du tri descendant, ce
    // qui est stable et suffisant.
    .orderBy('user_profiles.updated_at', 'desc')
    .orderBy('user.id', 'asc')
    .offset(offset)
    .limit(limit)
    .execute();

  return rows.map((row) => ({
    id: row.id,
    updatedAt: row.updated_at,
  }));
}
