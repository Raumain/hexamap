import { type createDb, sql } from '@hexamap/db';

type SpecDb = ReturnType<typeof createDb>;

export interface FailOnInsertTriggerOptions {
  /** Suffixe unique (préfixe de spec) pour ne jamais gêner une autre spec. */
  name: string;
  table: string;
  column: string;
  value: string;
}

/**
 * Installe un trigger PostgreSQL qui fait échouer toute insertion dont
 * `column = value`. Sert à provoquer une vraie erreur SQL (et pas un simple
 * `throw` JS) dans les crédits annexes, puis à vérifier qu'un SAVEPOINT les
 * isole de la transaction principale. Rend la fonction de nettoyage.
 */
export async function installFailOnInsertTrigger(
  db: SpecDb,
  options: FailOnInsertTriggerOptions,
): Promise<() => Promise<void>> {
  const functionName = `spec_fail_${options.name}`;
  const triggerName = `spec_fail_${options.name}`;
  const literal = `'${options.value.replaceAll("'", "''")}'`;

  await sql
    .raw(`
    create or replace function ${functionName}() returns trigger
    language plpgsql as $$
    begin
      if new.${options.column} = ${literal} then
        raise exception 'échec forcé par la spec B21' using errcode = 'P0001';
      end if;
      return new;
    end;
    $$
  `)
    .execute(db);

  await sql.raw(`drop trigger if exists ${triggerName} on ${options.table}`).execute(db);
  await sql
    .raw(`
    create trigger ${triggerName} before insert on ${options.table}
    for each row execute function ${functionName}()
  `)
    .execute(db);

  let cleaned = false;
  return async () => {
    if (cleaned) return;
    cleaned = true;
    await sql.raw(`drop trigger if exists ${triggerName} on ${options.table}`).execute(db);
    await sql.raw(`drop function if exists ${functionName}()`).execute(db);
  };
}
