import type { Executor } from '../services/draw';

/** Vrai quand le compte est un invité Better Auth (`user.isAnonymous`). */
export function isAnonymousUser(
  user: { isAnonymous?: boolean | null } | null | undefined,
): boolean {
  return user?.isAnonymous === true;
}

/** Lit `user.isAnonymous` sans exposer le reste du compte. */
export async function isGuestAccount(exec: Executor, userId: string): Promise<boolean> {
  const row = await exec
    .selectFrom('user')
    .select('isAnonymous')
    .where('id', '=', userId)
    .executeTakeFirst();
  return row?.isAnonymous === true;
}
