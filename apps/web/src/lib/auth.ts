import type { auth } from '@hexamap/api/auth';
import { anonymousClient, inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL || window.location.origin,
  basePath: '/api/auth',
  plugins: [inferAdditionalFields<typeof auth>(), anonymousClient()],
});

export const { signIn, signUp, signOut, getSession, requestPasswordReset, resetPassword } =
  authClient;

/** Ouvre une vraie session Better Auth anonyme (P0.5). */
export function signInAnonymously() {
  return authClient.signIn.anonymous();
}

export type SessionUser = typeof authClient.$Infer.Session.user;
