import { registerSW } from 'virtual:pwa-register';

/** Signature renvoyée par `registerSW` : recharger la page après activation. */
export type UpdateServiceWorker = (reloadPage?: boolean) => Promise<void>;

let updateServiceWorker: UpdateServiceWorker | undefined;
let updateWaiting = false;

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** Enregistre le service worker une seule fois et renvoie la fonction de mise à jour. */
export function registerPwa(): UpdateServiceWorker | undefined {
  if (updateServiceWorker) return updateServiceWorker;

  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      updateWaiting = true;
      emit();
    },
    // Aucun log côté front (`suspicious/noConsole` en `error` sur `apps/web`) :
    // un enregistrement de service worker qui échoue n'est pas bloquant, la
    // l'application reste utilisable en ligne, et rien ne l'afficherait.
  });

  return updateServiceWorker;
}

export function isPwaUpdateWaiting(): boolean {
  return updateWaiting;
}

export function subscribeToPwaUpdate(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Active la nouvelle version (le service worker attend un `skipWaiting`). */
export function applyPwaUpdate(): void {
  void updateServiceWorker?.(true);
}

export function dismissPwaUpdate(): void {
  updateWaiting = false;
  emit();
}
