import { type Kysely, sql } from 'kysely';

/**
 * Le balayage des orphelines cesse d'être quadratique — correctif de performance
 * de `orphan_user_cards()`, sans changement de comportement.
 *
 * **Ce que la version de `0014` coûtait.** La garde de rue comparait
 * `o.id::text = uc.ref_code` : la conversion portait sur le côté **référentiel**,
 * donc Postgres ne pouvait pas employer la clé primaire de `ref_odonymes` et
 * balayait la table entière pour chaque carte. Mesuré sur un référentiel réel de
 * 1 017 779 odonymes, `select count(*) from orphan_user_cards()` prenait 25,5 s,
 * ce qui faisait expirer `packages/spec/src/ref-integrity.spec.ts` (limite 5 s).
 *
 * **Ce que fait la nouvelle version.** La conversion porte sur le côté **carte**
 * (`uc.ref_code::bigint`), gardée par un `case` sur `^[0-9]{1,18}$` : un
 * `ref_code` non numérique n'est jamais converti — il reste signalé comme
 * orphelin, exactement comme avant — et une référence numérique rend le parcours
 * indexé. La borne `{1,18}` évite un dépassement de `bigint`.
 *
 * `create or replace function` est idempotent par nature : rejouer la migration
 * ne change rien, et `down` restaure mot pour mot la définition de `0014`.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create or replace function orphan_user_cards()
    returns table (id uuid, user_id text, category text, ref_code text)
    language sql stable as $$
      select uc.id, uc.user_id, uc.category::text, uc.ref_code
      from user_cards uc
      where (uc.category = 'REGION'      and not exists (select 1 from ref_regions      r where r.code      = uc.ref_code))
         or (uc.category = 'DEPARTEMENT' and not exists (select 1 from ref_departements d where d.code      = uc.ref_code))
         or (uc.category = 'COMMUNE'     and not exists (select 1 from ref_communes     c where c.code_insee = uc.ref_code))
         or (uc.category = 'RUE'         and case
               when uc.ref_code ~ '^[0-9]{1,18}$'
                 then not exists (select 1 from ref_odonymes o where o.id = uc.ref_code::bigint)
               else true
             end)
    $$;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    create or replace function orphan_user_cards()
    returns table (id uuid, user_id text, category text, ref_code text)
    language sql stable as $$
      select uc.id, uc.user_id, uc.category::text, uc.ref_code
      from user_cards uc
      where (uc.category = 'REGION'
              and not exists (select 1 from ref_regions r where r.code = uc.ref_code))
         or (uc.category = 'DEPARTEMENT'
              and not exists (select 1 from ref_departements d where d.code = uc.ref_code))
         or (uc.category = 'COMMUNE'
              and not exists (select 1 from ref_communes c where c.code_insee = uc.ref_code))
         or (uc.category = 'RUE'
              and not exists (select 1 from ref_odonymes o where o.id::text = uc.ref_code))
    $$;
  `.execute(db);
}
