import { describe, expect, it } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '@hexamap/api/app';
import { env } from '@hexamap/api/env';
import { buildSeoHead } from '@hexamap/api/lib/seo-html';
import { CIRCLES_ENABLED, DEFAULT_OG_IMAGE_PATH } from '@hexamap/shared';

// L'application est construite une seule fois pour toute la suite : les fixtures
// `web-dist` reproduisent la sortie d'un build Vite minimal.
const app = createApp({
  webDistDir: fileURLToPath(new URL('../fixtures/web-dist', import.meta.url)),
  serveWeb: true,
});

const request = (path: string) => app.handle(new Request(`http://localhost${path}`));

const JSON_LD_RE = /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

type JsonLdNode = Record<string, unknown>;

interface JsonLdGraph {
  '@context'?: string;
  '@graph'?: JsonLdNode[];
}

/** Extrait le JSON-LD du HTML servi, en exigeant qu'il y ait exactement un bloc. */
function jsonLdOf(html: string): JsonLdGraph {
  const scripts = [...html.matchAll(JSON_LD_RE)].map((match) => match[1] ?? '');
  expect(scripts.length, 'Un seul script JSON-LD doit être servi').toBe(1);
  return JSON.parse(scripts[0] ?? 'null') as JsonLdGraph;
}

function nodesOf(html: string): JsonLdNode[] {
  return jsonLdOf(html)['@graph'] ?? [];
}

function breadcrumbOf(html: string): JsonLdNode | undefined {
  return nodesOf(html).find((node) => node['@type'] === 'BreadcrumbList');
}

describe('Archi §6.1 — service du front construit par l’API', () => {
  it('sert index.html sur la racine', async () => {
    const response = await request('/');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    expect(body).toContain('id="root"');
    expect(response.headers.get('etag')).toBeTruthy();
  });

  it('sert index.html sur une route cliente valide', async () => {
    const response = await request('/collection');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    expect(body).toContain('id="root"');
  });

  // `/index.html` servait auparavant un document nu en 200, sans canonical ni
  // prérendu : c'est un doublon de la racine, désormais redirigé vers `/`.
  it('redirige /index.html vers / en 301', async () => {
    const response = await request('/index.html');

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.get('cache-control')).toContain('public');
  });

  // Une image de partage déclarée dans le `<head>` mais refusée par la liste
  // blanche MIME est un aperçu vide sur tous les réseaux : la table d'extensions
  // et `DEFAULT_OG_IMAGE_PATH` doivent rester d'accord.
  it('Archi §6.1 — l’image de partage est réellement servie en JPEG', async () => {
    const response = await request(DEFAULT_OG_IMAGE_PATH);

    expect(response.status, 'L’image OG doit être servie, jamais 404').toBe(200);
    expect(response.headers.get('content-type')).toBe('image/jpeg');
  });

  // `/home` est une route cliente — la vitrine publique — et traverse donc le
  // repli SPA comme `/collection`. Tant que `home` figurait dans `SYSTEM_ROOTS`,
  // l'API servant le SPA répondait `404 ROUTE_NOT_FOUND` et la page était
  // inatteignable par URL directe : ce cas interdit la régression.
  it('Archi §6.1 — /home traverse le repli SPA comme une route cliente', async () => {
    const response = await request('/home');
    const body = await response.text();

    expect(response.status, 'La vitrine publique doit répondre 200, jamais 404').toBe(200);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    expect(body, 'Le repli SPA doit rendre index.html').toContain('id="root"');
  });

  // C34 — les routes de récupération de mot de passe sont des routes clientes
  // déclarées par le routeur : elles doivent traverser le repli SPA, jamais 404.
  it('C34 — les routes de mot de passe oublié et de réinitialisation répondent 200', async () => {
    for (const path of ['/mot-de-passe-oublie', '/reinitialisation']) {
      const response = await request(path);
      const body = await response.text();

      expect(response.status, `${path} doit répondre 200, jamais 404`).toBe(200);
      expect(response.headers.get('content-type')).toStartWith('text/html');
      expect(body, `${path} doit rendre index.html`).toContain('id="root"');
    }
  });

  it('sert les assets avec un cache immuable', async () => {
    const response = await request('/assets/app-fixture.js');
    const cacheControl = response.headers.get('cache-control') ?? '';

    expect(response.status).toBe(200);
    expect(cacheControl).toContain('immutable');
    expect(cacheControl).toContain('max-age=31536000');
    expect(response.headers.get('etag')).toBeTruthy();
  });

  // ROADMAP A1 : une extension de la liste blanche désigne un fichier réel. Un
  // chunk périmé tombait sinon sur la coquille, et le navigateur échouait en
  // `Unexpected token '<'` derrière un 200 indiagnosticable.
  it('Archi §6.1 — un asset absent répond 404, jamais la coquille', async () => {
    const response = await request('/assets/nope.js');
    const contentType = response.headers.get('content-type') ?? '';
    const body = await response.text();

    expect(response.status, 'Un asset absent doit répondre 404, pas 200').toBe(404);
    expect(contentType, 'La réponse doit être du JSON, jamais du HTML').toContain(
      'application/json',
    );
    expect(
      (JSON.parse(body) as { code?: string }).code,
      'Le corps doit porter le code stable ROUTE_NOT_FOUND',
    ).toBe('ROUTE_NOT_FOUND');
  });

  it('sert index.html sans cache', async () => {
    const response = await request('/');

    expect(response.headers.get('cache-control')).toContain('no-cache');
  });

  it('Archi §6.1 — le service worker n’est jamais mis en cache', async () => {
    const response = await request('/sw.js');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toStartWith('text/javascript');
    expect(response.headers.get('cache-control')).toBe('no-cache');
  });

  it('laisse la route de santé à l’API', async () => {
    const response = await request('/api/v1/health');
    const body = (await response.json()) as { status?: string };

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(body.status).toBe('ok');
  });

  it('répond 404 JSON sur une route API inconnue', async () => {
    const response = await request('/api/v1/inexistant');
    const body = (await response.json()) as { code?: string };

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('json');
    expect(body.code).toBeTruthy();
  });

  it('ne sert jamais la coquille SPA sous /api/auth', async () => {
    const response = await request('/api/auth/ok');

    expect(response.headers.get('content-type') ?? '').not.toStartWith('text/html');
  });

  it('laisse /blasons à l’API (pas de repli SPA)', async () => {
    const response = await request('/blasons/x.svg');
    const body = (await response.json()) as { code?: string };

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toContain('json');
    expect(body.code).toBeTruthy();
  });

  it('sert le manifeste avec son type dédié', async () => {
    const response = await request('/manifest.webmanifest');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/manifest+json');
  });

  it('refuse une évasion de répertoire encodée', async () => {
    const response = await request('/assets/%2e%2e/%2e%2e/etc/passwd');

    expect(response.status).toBe(404);
  });

  // La garde des racines système reste utile : `home` a quitté la liste pour
  // redevenir une route cliente, les autres racines ne sont jamais des salles.
  it('Archi §6.1 — /etc/passwd reste refusé', async () => {
    const response = await request('/etc/passwd');
    const contentType = response.headers.get('content-type') ?? '';
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(contentType, 'Le refus doit être du JSON, jamais index.html').toContain(
      'application/json',
    );
    expect((JSON.parse(body) as { code?: string }).code).toBe('ROUTE_NOT_FOUND');
  });

  it('ne masque pas la documentation OpenAPI', async () => {
    const response = await request('/api/docs');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).not.toContain('id="root"');
  });

  // Better Auth est monté en `ALL /*` : sans délégation explicite, la route
  // `GET /*` du repli SPA capterait les lectures de session et l'application
  // resterait bloquée sur l'écran de connexion.
  it('rend les lectures de session à Better Auth', async () => {
    const response = await request('/api/auth/get-session');
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('json');
    expect(body).not.toContain('ROUTE_NOT_FOUND');
  });

  // Le document servi n'est plus `index.html` verbatim : chaque navigation
  // reçoit un en-tête bâti depuis la table SEO partagée, lisible par un robot
  // qui n'exécute pas le JavaScript.
  it('Archi §6.1 — le HTML servi pour / porte titre, canonique, Open Graph et JSON-LD', async () => {
    const response = await request('/');
    const body = await response.text();
    const origin = env.PUBLIC_ORIGIN;

    const title = body.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    expect(title.trim().length, 'Le titre servi ne doit pas être vide').toBeGreaterThan(0);
    // Le titre statique du build a été retiré : un seul `<title>`, jamais deux.
    expect(body.match(/<title\b/gi)?.length).toBe(1);

    expect(body).toContain(`<link rel="canonical" href="${origin}/">`);
    expect(body).toContain('<meta name="robots" content="index, follow">');
    expect(body).toContain(
      `<meta property="og:image" content="${origin}${DEFAULT_OG_IMAGE_PATH}">`,
    );
    expect(body).toContain('<meta property="og:image:width" content="1200">');
    expect(body).toContain('<meta property="og:image:height" content="630">');
    expect(body).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(body).toContain('<script type="application/ld+json">');
    expect(body).toContain('"@type":"WebSite"');
    expect(body).toContain('"@type":"VideoGame"');
  });

  it('Archi §6.1 — un If-None-Match de / ne fait pas servir /rarete', async () => {
    const root = await request('/');
    const etag = root.headers.get('etag') ?? '';
    const response = await app.handle(
      new Request('http://localhost/rarete', { headers: { 'if-none-match': etag } }),
    );
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain(`<link rel="canonical" href="${env.PUBLIC_ORIGIN}/rarete">`);
    expect(body).toContain('"@type":"BreadcrumbList"');
  });

  it('Archi §6.1 — deux pages n’ont pas le même ETag', async () => {
    const root = await request('/');
    const collection = await request('/collection');
    const rootEtag = root.headers.get('etag');
    const collectionEtag = collection.headers.get('etag');

    expect(rootEtag).toBeTruthy();
    expect(collectionEtag).toBeTruthy();
    expect(rootEtag).not.toBe(collectionEtag);
  });

  it('Archi §6.1 — une salle derrière session est noindex', async () => {
    const response = await request('/collection');
    const body = await response.text();

    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    // Une page `noindex` ne déclare aucune canonique : les deux directives se
    // contredisent, et un moteur peut alors ignorer la seconde.
    expect(body).not.toContain('rel="canonical"');
  });

  it('Archi §6.1 — un chemin inconnu répond 404, noindex et sans canonique', async () => {
    const response = await request('/route-inconnue');
    const body = await response.text();

    expect(response.status, 'Une route inconnue ne doit plus être un soft 404').toBe(404);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    // La coquille reste servie pour que le routeur affiche sa page introuvable.
    expect(body).toContain('id="root"');
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).toContain('<title>Hexamap — Cabinet de cartographie</title>');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('E43 — /cercles suit le commutateur de visibilité', async () => {
    const response = await request('/cercles');
    const body = await response.text();

    if (CIRCLES_ENABLED) {
      expect(response.status).toBe(200);
      expect(body).toContain('<title>Les Cercles — Hexamap</title>');
      expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
      return;
    }

    expect(response.status, 'Une route masquée ne doit pas être un soft 404').toBe(404);
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).not.toContain('<title>Les Cercles — Hexamap</title>');
  });

  it('C29 — un code géographique invalide répond 404, noindex et sans canonique', async () => {
    const response = await request('/regions/ZZ');
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toStartWith('text/html');
    expect(body).toContain('id="root"');
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).not.toContain('<main data-seo-body>');
  });

  it('C29 — une archive au libellé invalide répond 404, noindex et sans canonique', async () => {
    const response = await request('/archives/palmares/libelle-invalide');
    const body = await response.text();

    expect(response.status).toBe(404);
    expect(body).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(body).not.toContain('rel="canonical"');
    expect(body).toContain('<title>Archive introuvable — Hexamap</title>');
    expect(body).not.toContain('<main data-seo-body>');
  });

  // L'origine canonique vient de `PUBLIC_ORIGIN`, jamais de l'en-tête `Host` :
  // un hôte forgé ne doit pas devenir une canonique.
  it('Archi §6.1 — la canonique vient de PUBLIC_ORIGIN, jamais de l’hôte demandé', async () => {
    const response = await app.handle(new Request('http://hote-forge.example/'));
    const body = await response.text();

    expect(body).toContain(`href="${env.PUBLIC_ORIGIN}/"`);
    expect(body).not.toContain('hote-forge.example');
  });

  it('Archi §6.1 — une origine canonique définie n’expose jamais localhost', () => {
    const head = buildSeoHead('/rarete', { origin: 'https://hexamap.example.com' });

    expect(head).toContain('rel="canonical" href="https://hexamap.example.com/rarete"');
    expect(head).toContain('property="og:image" content="https://hexamap.example.com/og/');
    expect(head).not.toContain('localhost');
  });

  it('Archi §6.1 — sans jeton de vérification, aucune balise n’est posée', () => {
    const head = buildSeoHead('/', { origin: 'https://hexamap.example.com' });

    expect(head).not.toContain('google-site-verification');
    expect(head).not.toContain('msvalidate.01');
  });

  it('Archi §6.1 — un jeton de vérification est injecté quand il est défini', () => {
    const head = buildSeoHead('/', {
      origin: 'https://hexamap.example.com',
      googleVerification: 'jeton-google',
      bingVerification: 'jeton-bing',
    });

    expect(head).toContain('<meta name="google-site-verification" content="jeton-google">');
    expect(head).toContain('<meta name="msvalidate.01" content="jeton-bing">');
  });

  // ROADMAP A10 — les salles derrière session (hors `/defis`, retirée par
  // E42, et `/cercles`, masquée par E43). Le serveur et le client lisent la
  // même table (`seoPageForPath`) : le `<head>` servi doit porter le bon titre,
  // rester noindex et ne déclarer aucune canonique.
  it('A10 — les salles privées portent leur titre en noindex, sans canonique', () => {
    const rooms: readonly (readonly [string, string])[] = [
      ['/atelier', 'L’Atelier — Hexamap'],
      ['/quetes', 'Les Quêtes — Hexamap'],
      ...(CIRCLES_ENABLED ? ([['/cercles', 'Les Cercles — Hexamap']] as const) : []),
      ['/patrimoine', 'Le Patrimoine — Hexamap'],
      ['/souhaits', 'Mes Souhaits — Hexamap'],
    ];
    const origin = 'https://hexamap.example.com';

    for (const [path, title] of rooms) {
      const head = buildSeoHead(path, { origin });
      expect(head, `${path} : titre servi`).toContain(`<title>${title}</title>`);
      expect(head, `${path} : robots`).toContain(
        '<meta name="robots" content="noindex, nofollow">',
      );
      expect(head, `${path} : aucune canonique`).not.toContain('rel="canonical"');
      expect(head, `${path} : pas le repli de marque`).not.toContain(
        '<title>Hexamap — Cabinet de cartographie</title>',
      );
    }
  });
});

describe('C30 — graphe JSON-LD unique et pages de collection', () => {
  const origin = env.PUBLIC_ORIGIN;

  it('sert un seul WebSite et l’Organization complète sur /', async () => {
    const response = await request('/');
    const graph = jsonLdOf(await response.text());
    expect(graph['@context']).toBe('https://schema.org');

    const nodes = graph['@graph'] ?? [];
    expect(nodes.filter((node) => node['@type'] === 'WebSite')).toHaveLength(1);
    const organizations = nodes.filter((node) => node['@type'] === 'Organization');
    expect(organizations).toHaveLength(1);
    expect(organizations[0]).toMatchObject({
      '@id': `${origin}/#organization`,
      name: 'Hexamap',
      url: `${origin}/`,
      logo: `${origin}/icons/pwa-512x512.png`,
    });
    expect(nodes.some((node) => node['@type'] === 'VideoGame')).toBe(true);
  });

  it('émet le fil d’Ariane de /rarete', async () => {
    const response = await request('/rarete');
    const breadcrumb = breadcrumbOf(await response.text());
    expect(breadcrumb).toBeDefined();
    expect(breadcrumb?.['@id']).toBe(`${origin}/rarete#breadcrumb`);
    expect(breadcrumb?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Rareté', item: `${origin}/rarete` },
    ]);
  });

  it('émet le fil d’Ariane d’une région et d’un département', () => {
    const region = breadcrumbOf(
      buildSeoHead('/regions/84', {
        origin,
        page: {
          path: '/regions/:code',
          title: 'Région test — Hexamap',
          description: 'Description de la région.',
          indexable: true,
          breadcrumb: 'Finistère',
        },
      }),
    );
    expect(region?.['@id']).toBe(`${origin}/regions/84#breadcrumb`);
    expect(region?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Régions', item: `${origin}/regions` },
      { '@type': 'ListItem', position: 3, name: 'Finistère', item: `${origin}/regions/84` },
    ]);

    const departement = breadcrumbOf(
      buildSeoHead('/departements/29', {
        origin,
        page: {
          path: '/departements/:code',
          title: 'Département test — Hexamap',
          description: 'Description du département.',
          indexable: true,
          breadcrumb: 'Finistère',
        },
      }),
    );
    expect(departement?.['@id']).toBe(`${origin}/departements/29#breadcrumb`);
    expect(departement?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Finistère',
        item: `${origin}/departements/29`,
      },
    ]);
  });

  it('émet le fil d’Ariane des archives du Palmarès', () => {
    const index = breadcrumbOf(buildSeoHead('/archives/palmares', { origin }));
    expect(index?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Archives du Palmarès',
        item: `${origin}/archives/palmares`,
      },
    ]);

    const week = breadcrumbOf(buildSeoHead('/archives/palmares/2026-W49', { origin }));
    expect(week?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${origin}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Archives du Palmarès',
        item: `${origin}/archives/palmares`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'semaine 49 de 2026',
        item: `${origin}/archives/palmares/2026-W49`,
      },
    ]);
  });

  it('sert une CollectionPage et un ItemList sur /regions et /archives/palmares', async () => {
    for (const path of ['/regions', '/archives/palmares']) {
      const response = await request(path);
      const nodes = nodesOf(await response.text());
      const collection = nodes.find((node) => node['@type'] === 'CollectionPage');
      expect(collection, `${path} doit porter une CollectionPage`).toBeDefined();
      const mainEntity = collection?.mainEntity as JsonLdNode | undefined;
      expect(mainEntity?.['@type'], `${path} : ItemList attendu`).toBe('ItemList');
    }
  });

  it('remplit l’ItemList depuis collectionItems', () => {
    const head = buildSeoHead('/regions', {
      origin,
      collectionItems: [{ name: 'Bretagne', path: '/regions/53' }],
    });
    const collection = nodesOf(head).find((node) => node['@type'] === 'CollectionPage');
    expect(collection?.['@id']).toBe(`${origin}/regions#collection`);
    expect(collection?.url).toBe(`${origin}/regions`);

    const list = collection?.mainEntity as JsonLdNode | undefined;
    expect(list?.['@type']).toBe('ItemList');
    expect(list?.['@id']).toBe(`${origin}/regions#list`);
    expect(list?.numberOfItems).toBe(1);
    expect(list?.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Bretagne', url: `${origin}/regions/53` },
    ]);
  });

  it('échappe un </script> dans le JSON-LD injecté', () => {
    const head = buildSeoHead('/regions', {
      origin,
      page: {
        path: '/regions',
        title: 'Titre',
        description: '</script><script>alert(1)</script>',
        indexable: true,
      },
    });

    expect(head.split('</script>').length - 1, 'Un seul </script> doit fermer le JSON-LD').toBe(1);
    expect(head).toContain('\\u003c/script\\u003e');
    const graph = jsonLdOf(head);
    expect(graph['@context']).toBe('https://schema.org');
  });
});
