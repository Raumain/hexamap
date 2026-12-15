import type { WelcomeState } from '@hexamap/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { CURRENT_RELEASE_ID, releaseById } from '../../content/releases';
import {
  clearNewAccountSession,
  isNewAccountSession,
  isReleaseNoteSeen,
  isReleaseNotesBlockedPath,
  markReleaseNoteSeen,
  shouldShowReleaseNotes,
} from '../../lib/release-notes';
import { useSessionState } from '../../lib/session';
import { isWelcomeGiftDismissed, welcomeQueryOptions } from '../../lib/welcome';
import { ReleaseNotesDialog } from './release-notes-dialog';

interface ReleaseOwnerState {
  userId: string;
  releaseId: string;
}

/** Consomme le marqueur de compte neuf une seule fois : vu, puis effacé. */
function consumeNewAccountMarker(): boolean {
  if (!isNewAccountSession()) return false;
  markReleaseNoteSeen(CURRENT_RELEASE_ID);
  clearNewAccountSession();
  return true;
}

function isWelcomePending(data: WelcomeState | undefined): boolean {
  return data?.enabled === true && data.eligible === true && !isWelcomeGiftDismissed();
}

function isClosedForUser(state: ReleaseOwnerState | null, userId: string): boolean {
  return state?.userId === userId && state.releaseId === CURRENT_RELEASE_ID;
}

/**
 * Déclencheur automatique des notes de version. Monté dans la coquille : il
 * attend la session, la requête du carnet de bienvenue et une route autorisée.
 * Un compte tout juste inscrit ne voit pas la note (elle est marquée vue sans
 * s’afficher) ; un carnet de bienvenue en attente reste prioritaire. La
 * fermeture et l’ouverture sont rattachées à l’utilisateur courant.
 */
export function ReleaseNotesGate() {
  const session = useSessionState();
  const authenticated = session.status === 'authenticated' && !session.isGuest;
  const userId = session.status === 'authenticated' && !session.isGuest ? session.user.id : null;
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const welcomeQuery = useQuery({
    ...welcomeQueryOptions,
    enabled: authenticated,
  });
  const [openState, setOpenState] = useState<ReleaseOwnerState | null>(null);
  const [closedState, setClosedState] = useState<ReleaseOwnerState | null>(null);

  const welcomeData = welcomeQuery.data;
  const welcomePendingQuery = welcomeQuery.isPending;

  useEffect(() => {
    if (!authenticated || userId === null) {
      setOpenState(null);
      return;
    }

    // Un état ouvert hérité d’un autre compte ne s’applique jamais au courant.
    setOpenState((current) => (current !== null && current.userId !== userId ? null : current));

    if (consumeNewAccountMarker()) {
      setOpenState(null);
      return;
    }

    if (isClosedForUser(closedState, userId)) return;

    if (isReleaseNotesBlockedPath(pathname)) {
      setOpenState(null);
      return;
    }

    if (welcomePendingQuery) return;

    const welcomePending = isWelcomePending(welcomeData);
    if (welcomePending) return;

    const shouldOpen = shouldShowReleaseNotes({
      releaseId: CURRENT_RELEASE_ID,
      seen: isReleaseNoteSeen(CURRENT_RELEASE_ID),
      authenticated: true,
      isNewAccount: false,
      welcomePending,
      now: new Date(),
    });
    if (shouldOpen) {
      setOpenState((current) =>
        current?.userId === userId && current.releaseId === CURRENT_RELEASE_ID
          ? current
          : { userId, releaseId: CURRENT_RELEASE_ID },
      );
    }
  }, [authenticated, userId, closedState, pathname, welcomePendingQuery, welcomeData]);

  const openReleaseId =
    openState && userId !== null && openState.userId === userId ? openState.releaseId : null;
  const release = openReleaseId ? releaseById(openReleaseId) : undefined;
  if (!release) return null;

  return (
    <ReleaseNotesDialog
      release={release}
      onClose={() => {
        markReleaseNoteSeen(release.id);
        if (userId !== null) {
          setClosedState({ userId, releaseId: release.id });
        }
        setOpenState(null);
      }}
    />
  );
}
