import {
  INSTALL_DISMISS_KEY,
  installDismissedUntil,
  isIosDevice,
  shouldShowInstallPrompt,
} from '@hexamap/shared';

/**
 * L'état d'installation du navigateur, en mémoire seulement pour l'événement
 * natif : `beforeinstallprompt` n'est jamais sérialisé. Le report, lui, vit dans
 * `localStorage` sous `INSTALL_DISMISS_KEY`.
 */

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

const INSTALL_INSTALLED_KEY = 'hexamap.install-installed';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let ios = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Un stockage indisponible (navigation privée stricte) ne casse pas l'écran.
  }
}

function readDismissedUntil(): number | null {
  const raw = readStorage(INSTALL_DISMISS_KEY);
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function readInstalled(): boolean {
  return readStorage(INSTALL_INSTALLED_KEY) === '1';
}

function markInstalled(): void {
  installed = true;
  deferredPrompt = null;
  writeStorage(INSTALL_INSTALLED_KEY, '1');
  emit();
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
  } catch {
    // `matchMedia` absent sur un environnement de test minimal.
  }
  return Reflect.get(window.navigator, 'standalone') === true;
}

function asBeforeInstallPromptEvent(event: Event): BeforeInstallPromptEvent | null {
  if (!('prompt' in event) || typeof event.prompt !== 'function') return null;
  if (!('userChoice' in event)) return null;
  return event as BeforeInstallPromptEvent;
}

/** Enregistre les écouteurs une seule fois, dès l'import du module. */
function registerInstallListeners(): void {
  if (typeof window === 'undefined') return;

  ios = isIosDevice({
    userAgent: window.navigator.userAgent,
    platform: window.navigator.platform,
    maxTouchPoints: window.navigator.maxTouchPoints,
  });
  installed = readInstalled();

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    const promptEvent = asBeforeInstallPromptEvent(event);
    if (promptEvent === null) return;
    event.preventDefault();
    deferredPrompt = promptEvent;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    markInstalled();
  });

  try {
    window.matchMedia('(display-mode: standalone)').addEventListener('change', () => emit());
  } catch {
    // Un navigateur sans écouteur de media query garde la lecture directe.
  }
}

registerInstallListeners();

export function isInstallAvailable(): boolean {
  return deferredPrompt !== null;
}

export function shouldShowInstall(): boolean {
  if (installed || readInstalled()) return false;
  return shouldShowInstallPrompt({
    supported: isInstallAvailable(),
    standalone: isStandaloneDisplay(),
    ios,
    dismissedUntil: readDismissedUntil(),
    now: Date.now(),
  });
}

export function subscribeToInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function promptInstall(): Promise<InstallOutcome> {
  const promptEvent = deferredPrompt;
  if (promptEvent === null) return 'unavailable';

  // L'événement ne se consomme qu'une fois : on le retire avant d'appeler
  // l'invite native pour qu'un second appui ne puisse pas la rappeler.
  deferredPrompt = null;

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      markInstalled();
      return 'accepted';
    }
    dismissInstall(Date.now());
    emit();
    return 'dismissed';
  } catch {
    emit();
    return 'dismissed';
  }
}

export function dismissInstall(now: number = Date.now()): void {
  writeStorage(INSTALL_DISMISS_KEY, String(installDismissedUntil(now)));
  emit();
}
