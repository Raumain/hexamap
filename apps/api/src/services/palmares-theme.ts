import {
  buildPalmaresTheme,
  countPalmaresThemeInitials,
  PALMARES_THEME_SLOTS,
  type PalmaresTheme,
  type PalmaresThemeCounts,
  type PalmaresThemeSlot,
  palmaresThemeInitialOfName,
  parsePalmaresTheme,
} from '@hexamap/shared';
import type { Executor } from './draw';

/** Une carte candidate, réduite à son type et à son code de référentiel. */
export interface ThemeCardRef {
  category: string;
  ref_code: string;
}

/**
 * Le thème stocké d'une semaine, ou `null`. Une ligne corrompue est traitée comme absente :
 * `parsePalmaresTheme` refuse toute forme hors contrat, et la génération ne réécrit jamais une
 * ligne existante (`on conflict do nothing`).
 */
export async function readPalmaresTheme(
  exec: Executor,
  label: string,
): Promise<PalmaresTheme | null> {
  const row = await exec
    .selectFrom('palmares_themes')
    .select('constraints')
    .where('period_label', '=', label)
    .executeTakeFirst();
  if (row === undefined) return null;
  return parsePalmaresTheme(row.constraints);
}

/**
 * Le thème d'une semaine, créé au besoin depuis les référentiels. La création est idempotente :
 * deux requêtes concurrentes insèrent la même clé `period_label`, la perdante lit la ligne de la
 * gagnante. `null` quand moins de deux types sont faisables — aucune ligne n'est alors écrite.
 */
export async function ensurePalmaresTheme(
  exec: Executor,
  label: string,
): Promise<PalmaresTheme | null> {
  const existing = await readPalmaresTheme(exec, label);
  if (existing !== null) return existing;

  const regions = await exec.selectFrom('ref_regions').select('nom').execute();
  const departements = await exec.selectFrom('ref_departements').select('nom').execute();
  const communes = await exec.selectFrom('ref_communes').select('nom').execute();
  const counts: PalmaresThemeCounts = {
    REGION: countPalmaresThemeInitials(regions.map((row) => row.nom)),
    DEPARTEMENT: countPalmaresThemeInitials(departements.map((row) => row.nom)),
    COMMUNE: countPalmaresThemeInitials(communes.map((row) => row.nom)),
  };

  const theme = buildPalmaresTheme(label, counts);
  if (theme === null) return null;

  await exec
    .insertInto('palmares_themes')
    .values({
      period_label: label,
      // Le jsonb porte le tableau nu `PalmaresThemeConstraint[]` ; le pilote le sérialise.
      constraints: theme.constraints,
    })
    .onConflict((oc) => oc.column('period_label').doNothing())
    .execute();

  return readPalmaresTheme(exec, label);
}

/**
 * Résout en lot l'initiale normalisée des cartes candidates des types contraints par le thème.
 * Clé de la map : `${category}:${ref_code}`. Seuls les codes distincts des types contraints
 * sont lus, chacun dans son référentiel (`ref_regions.code`, `ref_departements.code`,
 * `ref_communes.code_insee`). Une carte sans ligne de référentiel ou sans initiale est absente.
 */
export async function resolveThemeCardInitials(
  exec: Executor,
  theme: PalmaresTheme,
  cards: readonly ThemeCardRef[],
): Promise<Map<string, string>> {
  const initials = new Map<string, string>();
  const constrained = new Set<PalmaresThemeSlot>(theme.constraints.map((c) => c.slot));

  for (const slot of PALMARES_THEME_SLOTS) {
    if (!constrained.has(slot)) continue;
    const codes = [
      ...new Set(cards.filter((card) => card.category === slot).map((card) => card.ref_code)),
    ];
    if (codes.length === 0) continue;

    let rows: { code: string; nom: string }[];
    if (slot === 'REGION') {
      rows = await exec
        .selectFrom('ref_regions')
        .select(['code', 'nom'])
        .where('code', 'in', codes)
        .execute();
    } else if (slot === 'DEPARTEMENT') {
      rows = await exec
        .selectFrom('ref_departements')
        .select(['code', 'nom'])
        .where('code', 'in', codes)
        .execute();
    } else {
      rows = await exec
        .selectFrom('ref_communes')
        .select(['code_insee as code', 'nom'])
        .where('code_insee', 'in', codes)
        .execute();
    }

    for (const row of rows) {
      const initial = palmaresThemeInitialOfName(row.nom);
      if (initial !== null) {
        initials.set(`${slot}:${row.code}`, initial);
      }
    }
  }

  return initials;
}
