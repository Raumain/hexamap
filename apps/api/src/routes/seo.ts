import { palmaresArchivePath, sitemapPaths } from '@hexamap/shared';
import { Elysia } from 'elysia';
import { db } from '../db';
import { env } from '../env';
import { listGeoIndex } from '../services/geo';
import { listCommuneSeoPages } from '../services/geo-seo';
import { loadArchiveWeeks } from '../services/palmares-archive';

/**
 * `robots.txt` et `sitemap.xml` sont deux **routes**, pas deux fichiers de
 * `WEB_DIST_DIR`. Un fichier statique serait faux dès la première nouvelle
 * vitrine, et le build l'écraserait : `static.ts` refuse d'ailleurs toute
 * extension hors de sa liste blanche, où `xml` ne figure pas.
 *
 * Aucune URL absolue n'est écrite en dur : l'origine vient de `PUBLIC_ORIGIN`
 * (I-005, `.docs/01-architecture.md` §2.9 pour ce qu'une vitrine ne montre
 * jamais).
 */

/**
 * Les pages publiques fixes viennent de la table partagée
 * (`packages/shared/src/seo-meta.ts`) : l'API et le web ne peuvent pas
 * diverger sur ce qui s'indexe. Une vitrine privée n'y entre jamais.
 */

/**
 * Borne du sitemap. Un sitemap de protocole accepte 50 000 URL par fichier ;
 * la borne basse garde la réponse légère et rend le tri déterministe. Au-delà,
 * il faudra un index de sitemaps — hors périmètre de cette phase.
 */
const PUBLIC_SHOWCASES_LIMIT = 5000;

/** Limite du protocole sitemap : 50 000 URL par fichier. */
const SITEMAP_MAX_URLS = 50_000;

const CACHE_CONTROL = 'public, max-age=3600';

/**
 * Les salles derrière session ne sont **pas** listées en `Disallow` : un moteur
 * qui ne peut pas lire une page ne peut pas non plus lire son `noindex`, et la
 * page resterait indexable par ses liens entrants. Le refus d'indexation est
 * donc porté par la balise `robots` des routes (`.docs/sessions/seo-fond`),
 * pas par ce fichier. Seules les ressources qui ne sont pas des pages sont
 * écartées ici.
 *
 * `/api/` reste **explorable** : Googlebot doit pouvoir lire les réponses JSON
 * (pages géographiques, session) pour rendre le SPA. Ces réponses portent
 * `X-Robots-Tag: noindex` côté API et ne sont donc jamais indexées comme pages.
 */
function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Images de blasons : jamais des pages.',
    'Disallow: /blasons/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

/** Échappement XML des cinq entités : une URL peut porter `&`. */
function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Le `lastmod` du protocole est une date W3C. `toISOString().slice(0, 10)`
 * donne `YYYY-MM-DD` en UTC, sans dépendre du fuseau du serveur.
 */
function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

interface SitemapEntry {
  loc: string;
  lastmod: string | null;
}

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
 * `Index Cond: (user_id = u.id)` (`user_id, category`, `.docs/02-database.md`
 * §4.2). PostgreSQL ne peut pas en faire un nœud de semi-jointure ici, le
 * prédicat vivant dans un `OR` : il en fait un `SubPlan` corrélé, ce qui est
 * exactement la sonde voulue — une lecture d'index par candidat, jamais un
 * balayage de `user_cards`.
 */
async function loadPublicShowcases(origin: string): Promise<SitemapEntry[]> {
  const rows = await db
    .selectFrom('user')
    .leftJoin('user_profiles', 'user_profiles.user_id', 'user.id')
    .select(['user.id as id', 'user_profiles.updated_at as updated_at'])
    // `is not false` couvre les deux états publics — `true` et `null` — en une
    // seule expression, et n'exclut que le refus explicite.
    .where('user_profiles.profile_public', 'is not', false)
    // « A du contenu » : une carte, ou une bio qui n'est pas que des espaces.
    // `btrim` est indispensable — une bio de trois espaces n'affiche rien et ne
    // doit donc pas suffire à annoncer une page.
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
    )
    // Les vitrines réglées récemment d'abord, puis l'identifiant : le tri est
    // total, donc la borne garde toujours le même sous-ensemble. Un compte sans
    // ligne de réglages n'a pas de date — il vient en tête du tri descendant, ce
    // qui est stable et suffisant.
    .orderBy('user_profiles.updated_at', 'desc')
    .orderBy('user.id', 'asc')
    .limit(PUBLIC_SHOWCASES_LIMIT)
    .execute();

  return rows.map((row) => ({
    loc: `${origin}/players/${row.id}`,
    lastmod: row.updated_at ? dateOnly(row.updated_at) : null,
  }));
}

function renderSitemap(entries: SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const lastmod = entry.lastmod === null ? '' : `<lastmod>${entry.lastmod}</lastmod>`;
    return `  <url><loc>${escapeXml(entry.loc)}</loc>${lastmod}</url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export const seoRoutes = (origin: string = env.PUBLIC_ORIGIN) =>
  new Elysia({ name: 'routes.seo' })
    .get('/robots.txt', ({ set }) => {
      set.headers['Content-Type'] = 'text/plain; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      return robotsTxt(origin);
    })
    .get('/sitemap.xml', async ({ set }) => {
      const fixed: SitemapEntry[] = sitemapPaths().map((path) => ({
        loc: `${origin}${path}`,
        lastmod: null,
      }));

      // Une panne de lecture ne casse pas la route : un sitemap réduit aux pages
      // fixes reste valide, et un moteur préfère un plan partiel à un `500`. Une
      // vitrine manquante sera retrouvée au passage suivant — la réponse est
      // mise en cache une heure, pas un an.
      let showcases: SitemapEntry[] = [];
      try {
        showcases = await loadPublicShowcases(origin);
      } catch (error) {
        console.warn('[seo] sitemap réduit aux pages fixes', error);
      }

      // Les archives du Palmarès : une URL par semaine **réglée**, jamais la
      // semaine en cours — elle n'a pas de gagnant, donc pas de page.
      let archives: SitemapEntry[] = [];
      try {
        archives = (await loadArchiveWeeks()).map((week) => ({
          loc: `${origin}${palmaresArchivePath(week.label)}`,
          lastmod: dateOnly(week.settledAt),
        }));
      } catch (error) {
        console.warn('[seo] sitemap sans les archives du Palmarès', error);
      }

      // Les pages géographiques : 18 régions et 101 départements. `lastmod` est
      // omis — `ref_*` ne porte aucun horodatage, et on n'invente pas une date.
      let geo: SitemapEntry[] = [];
      try {
        const { regions, departements } = await listGeoIndex();
        geo = [
          ...regions.map((row) => ({ loc: `${origin}/regions/${row.code}`, lastmod: null })),
          ...departements.map((row) => ({
            loc: `${origin}/departements/${row.code}`,
            lastmod: null,
          })),
        ];
      } catch (error) {
        console.warn('[seo] sitemap sans les pages géographiques', error);
      }

      // Le SEO longue traîne : les communes éligibles (top `SEO_COMMUNE_LIMIT`,
      // borne portée par `geo-seo.ts`). Un échec de lecture laisse le reste du
      // plan intact, comme pour les vitrines ou les archives.
      let communes: SitemapEntry[] = [];
      try {
        const rows = await listCommuneSeoPages();
        communes = rows.map((row) => ({ loc: `${origin}/communes/${row.code}`, lastmod: null }));
      } catch (error) {
        console.warn('[seo] sitemap sans les pages communes', error);
      }

      set.headers['Content-Type'] = 'application/xml; charset=utf-8';
      set.headers['Cache-Control'] = CACHE_CONTROL;
      const entries = [...fixed, ...geo, ...communes, ...archives, ...showcases].slice(
        0,
        SITEMAP_MAX_URLS,
      );
      return renderSitemap(entries);
    });
