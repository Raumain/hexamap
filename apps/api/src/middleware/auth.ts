import { Elysia } from 'elysia';
import { auth } from '../auth';
import { isAnonymousUser } from '../lib/guest-account';
import { unauthorized } from '../lib/unauthorized';

/**
 * Les seules routes protégées qu'un invité peut emprunter : sa grille, son
 * état/cookie de réclamation et la lecture de sa collection en attente.
 * Tout le reste du cabinet demande un compte enregistré.
 */
function isGuestAllowed(method: string, pathname: string): boolean {
  if (pathname === '/api/v1/tickets' || pathname.startsWith('/api/v1/tickets/')) return true;
  if (pathname === '/api/v1/guest' || pathname.startsWith('/api/v1/guest/')) return true;
  if (method === 'GET' && pathname === '/api/v1/cards') return true;
  if (method === 'GET' && pathname === '/api/v1/collection/cards') return true;
  return false;
}

export const authPlugin = new Elysia({ name: 'auth' })
  .derive({ as: 'scoped' }, async ({ request }) => {
    const session = await auth.api.getSession({ headers: request.headers });
    return { user: session?.user, session: session?.session };
  })
  .onBeforeHandle({ as: 'scoped' }, ({ user, request, status }) => {
    if (!user) {
      return status(401, unauthorized);
    }
    if (isAnonymousUser(user)) {
      const pathname = new URL(request.url).pathname;
      if (!isGuestAllowed(request.method, pathname)) {
        return status(403, {
          code: 'GUEST_REGISTRATION_REQUIRED',
          message: 'Créez un compte pour accéder à cette salle.',
        });
      }
    }
  });
