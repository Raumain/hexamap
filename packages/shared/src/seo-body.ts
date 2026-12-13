/**
 * Le corps prérendu des pages publiques — modèle et rendu.
 *
 * Module **pur** : aucune entrée-sortie — ni base, ni réseau, ni environnement
 * (même modèle que `seo-meta.ts`). Ses seuls imports viennent du package
 * partagé. L'API le consomme juste avant de servir `index.html`, et le banc de
 * spécifications le lit sans rien monter. Les textes reprennent ceux que le
 * front rend déjà (`content/home.ts`, `content/rarete.ts`, `content/legal.ts`) :
 * la spec de parité verrouille le `<h1>`, pas la prose.
 */

import { RARITY, RARITY_LABELS, RARITY_WEIGHTS, type Rarity } from './rarity';

export interface SeoBodyLink {
  href: string;
  label: string;
}

export interface SeoBodySection {
  title: string;
  paragraphs?: string[];
  items?: string[];
  /** Des liens nommés, rendus dans la même liste que les `items`. */
  links?: SeoBodyLink[];
}

export interface SeoBodyModel {
  h1: string;
  chapeau: string;
  sections: SeoBodySection[];
  links: SeoBodyLink[];
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Un poids de tirage au format français : une décimale, virgule décimale.
 * Écrit à la main plutôt qu'avec `Intl` : la sortie ne dépend ni de la locale
 * du processus ni de la version d'ICU du runtime.
 */
function formatRarityWeight(weight: number): string {
  return weight.toFixed(1).replace('.', ',');
}

/**
 * Les six paliers de `/rarete`, dérivés de `RARITY_WEIGHTS` : un changement de
 * poids se propage à la page indexable et casse la spec dédiée.
 */
function rarityWeightItems(): string[] {
  return RARITY.map(
    (rarity) =>
      `${RARITY_LABELS[rarity]} : ${formatRarityWeight(RARITY_WEIGHTS[rarity])} % des tirages.`,
  );
}

/** Échappe tout ce qui pourrait sortir d'un nœud texte ou d'un attribut. */
export function escapeSeoText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/** Une liste d'items et de liens nommés ; vide si les deux le sont. */
function renderList(items: string[], links: SeoBodyLink[]): string[] {
  if (items.length === 0 && links.length === 0) return [];

  const parts: string[] = ['<ul>'];
  for (const item of items) {
    parts.push(`<li>${escapeSeoText(item)}</li>`);
  }
  for (const link of links) {
    parts.push(`<li><a href="${escapeSeoText(link.href)}">${escapeSeoText(link.label)}</a></li>`);
  }
  parts.push('</ul>');
  return parts;
}

function renderSection(section: SeoBodySection): string {
  const parts: string[] = ['<section>', `<h2>${escapeSeoText(section.title)}</h2>`];
  for (const paragraph of section.paragraphs ?? []) {
    parts.push(`<p>${escapeSeoText(paragraph)}</p>`);
  }
  parts.push(...renderList(section.items ?? [], section.links ?? []));
  parts.push('</section>');
  return parts.join('');
}

/**
 * Rend le fragment HTML complet. Toute valeur du modèle est échappée, y compris
 * les `href` : une chaîne venue de la base ne peut pas casser un attribut.
 */
export function renderSeoBody(model: SeoBodyModel): string {
  const parts: string[] = ['<main data-seo-body>'];
  parts.push(`<h1>${escapeSeoText(model.h1)}</h1>`);
  parts.push(`<p>${escapeSeoText(model.chapeau)}</p>`);

  for (const section of model.sections) {
    parts.push(renderSection(section));
  }

  if (model.links.length > 0) {
    parts.push('<nav aria-label="Liens">');
    parts.push(...renderList([], model.links));
    parts.push('</nav>');
  }

  parts.push('</main>');
  return parts.join('');
}

/**
 * Le corps des pages publiques sans donnée de base. Toute autre URL rend
 * `null` : les salles `noindex` gardent leur racine vide, et les pages
 * géographiques attendent la phase 2.
 */
export function staticSeoBody(pathname: string): SeoBodyModel | null {
  switch (pathname) {
    case '/':
      return {
        // Identique au `<h1>` de `routes/index.tsx` (`HOME_PAGE.title`).
        h1: 'La France se collectionne, case par case.',
        chapeau:
          'Un ticket à gratter toutes les vingt minutes. Seize cases, une Pépite, et des milliers de lieux réels — régions, départements, communes, rues — à réunir en tableaux.',
        sections: [
          {
            title: 'Le Relevé Topographique',
            paragraphs: [
              'La grille compte seize cases et quatre coups au départ. Une carte garantie Rare ou mieux dort sous la grille, et chaque case révélée annonce la distance qui vous en sépare.',
            ],
          },
          {
            title: 'Quatre façons de tenir un territoire',
            items: [
              'Les 18 régions, chacune dans une édition de rareté.',
              'Les 101 départements, sur la même échelle d’éditions.',
              'Près de 34 900 communes, dont la rareté suit la population.',
              'Environ 450 000 odonymes, à la rareté inversée.',
            ],
          },
          {
            title: 'La France se dessine depuis vos cartes',
            paragraphs: [
              'L’Atlas compose la carte de France à partir des lieux que vous possédez déjà, de la région au département puis à la commune.',
            ],
          },
        ],
        links: [
          { href: '/rarete', label: 'Le barème complet des raretés' },
          { href: '/regions', label: 'Explorer les régions' },
          { href: '/register', label: 'Ouvrir le cabinet' },
        ],
      };
    case '/rarete':
      return {
        // Identique au `<h1>` de `routes/rarete.tsx` (`RARETE.title`).
        h1: 'Les Raretés',
        chapeau:
          'Pourquoi une commune est « Peu commune », pourquoi une rue peut valoir plus qu’une métropole : les six paliers, leurs seuils et les deux formules.',
        sections: [
          {
            title: 'Les six paliers',
            paragraphs: [
              'Chaque case grattée tire d’abord une catégorie, puis un palier de rareté, puis une carte au hasard dans ce palier. Les six poids se partagent le tirage.',
            ],
            items: rarityWeightItems(),
          },
          {
            title: 'Les deux formules',
            paragraphs: [
              'Score d’une commune : 100 × log₁₀(max(P, 10))², où P est la population, avec un plancher à 10 habitants.',
              'Score d’une rue : 3 000 ÷ (1 + log₁₀(max(N, 1))), où N est le nombre de communes qui portent ce nom de voie.',
            ],
          },
        ],
        links: [
          { href: '/regions', label: 'Les régions de France' },
          { href: '/', label: 'Découvrir Hexamap' },
        ],
      };
    case '/mentions-legales':
      return {
        // Identique au `<h1>` de `routes/mentions-legales.tsx`
        // (`MENTIONS_LEGALES.title`, rendu par `components/legal/legal-document.tsx`).
        h1: 'Mentions légales',
        chapeau:
          'Les informations d’identification exigées pour un service en ligne édité en France.',
        sections: [
          {
            title: 'Éditeur et hébergeur',
            paragraphs: [
              'Hexamap est édité par un particulier, éditeur non professionnel du jeu. Le service est hébergé par OVH SAS, 2 rue Kellermann, 59100 Roubaix, France.',
            ],
          },
          {
            title: 'Sources de données',
            paragraphs: [
              'Les données publiques sont utilisées sous Licence Ouverte 2.0 (Etalab) ; la Base Adresse Nationale vient de l’IGN, de La Poste et d’Etalab, les populations de l’INSEE, les contours d’IGN Admin Express.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Revenir à l’accueil' }],
      };
    case '/confidentialite':
      return {
        // Identique au `<h1>` de `routes/confidentialite.tsx`
        // (`CONFIDENTIALITE.title`, rendu par `components/legal/legal-document.tsx`).
        h1: 'Politique de confidentialité',
        chapeau:
          'Ce que le service conserve, pourquoi, combien de temps, et comment exercer ses droits.',
        sections: [
          {
            title: 'Ce qui est conservé',
            paragraphs: [
              'Données de compte, de session et de jeu, ainsi que la préférence de son gardée dans le navigateur. Aucune mesure d’audience, aucun traceur publicitaire.',
            ],
          },
          {
            title: 'Vos droits',
            paragraphs: [
              'Les droits d’accès, de rectification, d’effacement, de limitation, d’opposition et de portabilité s’exercent auprès de l’éditeur ; une réclamation peut être adressée à la CNIL.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Revenir à l’accueil' }],
      };
    case '/register':
      return {
        // Identique au `<h1>` de `routes/register.tsx`.
        h1: 'Inscription',
        chapeau: 'Rejoignez Hexamap et commencez votre collection.',
        sections: [
          {
            title: 'Ce qu’ouvre un compte',
            items: [
              'Un premier bordereau topographique et son carnet de charges.',
              'Le Relevé, la collection et les tableaux.',
              'Les médailles et le grand-livre des écus.',
            ],
          },
        ],
        links: [{ href: '/', label: 'Découvrir Hexamap' }],
      };
    default:
      return null;
  }
}

/* ------------------------------------------------------------------------- *
 * Les pages géographiques : l'index des régions, une région, un département.
 *
 * Les textes reprennent ceux que le front rend déjà (`content/geo.ts` et les
 * pages `regions_.$code.tsx` / `departements_.$code.tsx`) : le corps servi doit
 * être le même que celui que React affichera une seconde plus tard, sinon le
 * lecteur voit deux versions. Aucune section n'est inventée : chronique,
 * départements, communes les plus cotées, voisins — rien d'autre.
 * ------------------------------------------------------------------------- */

/** Une commune telle que le référentiel la donne : la rareté est encore une clé. */
export interface GeoCommuneInput {
  nom: string;
  rarity: Rarity;
  population?: number;
  score?: number;
}

/** La commune au moment du rendu : son libellé de rareté est déjà résolu. */
export interface SeoGeoCommune {
  nom: string;
  rarityLabel: string;
  population?: number;
  score?: number;
}

export interface SeoGeoRegion {
  code: string;
  nom: string;
}

/**
 * La chronique d'un lieu. Le crédit fait partie de la donnée, pas de la mise en
 * forme : une chronique sans licence ni source ne doit pas pouvoir s'afficher.
 */
export interface SeoChronique {
  resume: string;
  faits: Array<{ label: string; valeur: string }>;
  sourceTitre: string | null;
  sourceUrl: string;
  licence: string;
}

export interface GeoRegionInput {
  code: string;
  nom: string;
  departments: Array<{ code: string; nom: string; communes?: number }>;
  /** Total des communes de la région, tous paliers confondus. */
  communes: number;
  topCommunes: GeoCommuneInput[];
  chronique?: SeoChronique | null;
}

export interface GeoDepartementInput {
  code: string;
  nom: string;
  /** Total des communes du département, tous paliers confondus. */
  communes: number;
  region: SeoGeoRegion;
  topCommunes: GeoCommuneInput[];
  neighbours: SeoGeoRegion[];
  chronique?: SeoChronique | null;
}

// Mêmes règles de comptage que `content/geo.ts` : le singulier se déduit du
// suffixe, et le nombre reste brut (le front n'y met pas de séparateur).
const NUMBER_FORMAT = new Intl.NumberFormat('fr-FR');

function communesCount(count: number): string {
  return count === 1 ? '1 commune' : `${count} communes`;
}

function departementsCount(count: number): string {
  return count === 1 ? '1 département' : `${count} départements`;
}

function toSeoCommune(commune: GeoCommuneInput): SeoGeoCommune {
  const resolved: SeoGeoCommune = {
    nom: commune.nom,
    rarityLabel: RARITY_LABELS[commune.rarity],
  };
  if (commune.population !== undefined) resolved.population = commune.population;
  if (commune.score !== undefined) resolved.score = commune.score;
  return resolved;
}

/** « Lyon — Mythique · 522 250 habitants · 3 500 pts », comme la fiche React. */
function communeItem(commune: SeoGeoCommune): string {
  const parts = [commune.rarityLabel];
  if (commune.population !== undefined) {
    parts.push(`${NUMBER_FORMAT.format(commune.population)} habitants`);
  }
  if (commune.score !== undefined) {
    parts.push(`${NUMBER_FORMAT.format(commune.score)} pts`);
  }
  return `${commune.nom} — ${parts.join(' · ')}`;
}

/**
 * La chronique et son crédit. La licence, le titre de la source et l'URL sont
 * une obligation (CC BY-SA 4.0) : la section ne peut pas être rendue sans eux.
 */
function chroniqueSection(chronique: SeoChronique): SeoBodySection {
  const source = chronique.sourceTitre ?? 'Wikipédia en français';
  const section: SeoBodySection = {
    title: 'La chronique du lieu',
    paragraphs: [chronique.resume, `Source : ${source}, sous licence ${chronique.licence}.`],
  };
  if (chronique.faits.length > 0) {
    section.items = chronique.faits.map((fait) => `${fait.label} : ${fait.valeur}`);
  }
  return section;
}

function chroniqueLink(chronique: SeoChronique): SeoBodyLink {
  return { href: chronique.sourceUrl, label: 'Lire la source de la chronique' };
}

function topCommunesSection(topCommunes: GeoCommuneInput[]): SeoBodySection[] {
  if (topCommunes.length === 0) return [];
  return [
    {
      title: 'Les communes les plus cotées',
      items: topCommunes.map((commune) => communeItem(toSeoCommune(commune))),
    },
  ];
}

/** `/regions/:code` : le nom, les comptes, la chronique, les départements, le classement. */
export function regionSeoBody(input: GeoRegionInput): SeoBodyModel {
  const sections: SeoBodySection[] = [];
  if (input.chronique) sections.push(chroniqueSection(input.chronique));

  if (input.departments.length > 0) {
    sections.push({
      title: 'Les départements',
      links: input.departments.map((department) => ({
        href: `/departements/${department.code}`,
        label:
          department.communes === undefined
            ? department.nom
            : `${department.nom} — ${communesCount(department.communes)}`,
      })),
    });
  }

  sections.push(...topCommunesSection(input.topCommunes));

  const links: SeoBodyLink[] = [{ href: '/regions', label: 'Toutes les régions' }];
  if (input.chronique) links.push(chroniqueLink(input.chronique));

  return {
    h1: input.nom,
    chapeau: `${departementsCount(input.departments.length)} · ${communesCount(input.communes)}`,
    sections,
    links,
  };
}

/** `/departements/:code` : le nom, les comptes, la chronique et ses repères, le classement, les voisins. */
export function departementSeoBody(input: GeoDepartementInput): SeoBodyModel {
  const sections: SeoBodySection[] = [];
  if (input.chronique) sections.push(chroniqueSection(input.chronique));

  sections.push(...topCommunesSection(input.topCommunes));

  if (input.neighbours.length > 0) {
    sections.push({
      title: 'Départements voisins',
      links: input.neighbours.map((neighbour) => ({
        href: `/departements/${neighbour.code}`,
        label: neighbour.nom,
      })),
    });
  }

  const links: SeoBodyLink[] = [
    { href: `/regions/${input.region.code}`, label: `Revenir à la région ${input.region.nom}` },
    { href: '/regions', label: 'Toutes les régions' },
  ];
  if (input.chronique) links.push(chroniqueLink(input.chronique));

  return {
    h1: input.nom,
    // Même sous-ligne que `departements_.$code.tsx` : comptes, puis la région.
    chapeau: `${communesCount(input.communes)} · région ${input.region.nom}`,
    sections,
    links,
  };
}

/** `/regions` : le titre de l'index, son chapeau, et les régions liées. */
export function regionsIndexSeoBody(regions: SeoGeoRegion[]): SeoBodyModel {
  return {
    // Identiques à `GEO.regionsTitle` et `GEO.regionsSubtitle` (`content/geo.ts`).
    h1: 'Les régions de France',
    chapeau: 'Chaque région, ses départements, ses communes et leur rareté.',
    sections: [
      {
        title: 'Les régions',
        links: regions.map((region) => ({
          href: `/regions/${region.code}`,
          label: region.nom,
        })),
      },
    ],
    links: [{ href: '/', label: 'Découvrir Hexamap' }],
  };
}
