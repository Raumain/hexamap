/**
 * Règles pures du prompt d'installation PWA (`.docs/01-architecture.md` §4.10).
 *
 * Aucune horloge ni stockage ici : le navigateur fournit `now`, le report est
 * une échéance en millisecondes, et la décision se lit sans effet de bord.
 */

/** Clé de report dans `localStorage`, partagée par le module web et les specs. */
export const INSTALL_DISMISS_KEY = 'hexamap.install-dismissed-until';

/** Report de 14 jours après « Plus tard » ou la fermeture de la bannière. */
export const INSTALL_DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

export interface InstallPromptState {
  /** Un événement `beforeinstallprompt` est-il actuellement retenu ? */
  supported: boolean;
  /** L'application est-elle déjà lancée en mode standalone ? */
  standalone: boolean;
  /** Le navigateur est-il un iPhone/iPad (instructions manuelles) ? */
  ios: boolean;
  /** Échéance de report lue dans le stockage, ou `null`. */
  dismissedUntil: number | null;
  now: number;
}

export interface IosDetectionInput {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}

/**
 * Détecte iOS/iPadOS. Les iPad récents se présentent comme un Mac tactile
 * (`MacIntel` avec plusieurs points de contact) : ils suivent la même marche à
 * suivre dans Safari.
 */
export function isIosDevice({
  userAgent,
  platform = '',
  maxTouchPoints = 0,
}: IosDetectionInput): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) return true;
  return platform === 'MacIntel' && maxTouchPoints > 1;
}

/** Échéance écrite lorsque le joueur choisit « Plus tard ». */
export function installDismissedUntil(now: number): number {
  return now + INSTALL_DISMISS_MS;
}

/**
 * La bannière s'affiche quand l'invite native est disponible ou sur iOS, hors
 * mode standalone et hors report encore valide. L'échéance elle-même est déjà
 * éligible : le report expire à `now === dismissedUntil`.
 */
export function shouldShowInstallPrompt({
  supported,
  standalone,
  ios,
  dismissedUntil,
  now,
}: InstallPromptState): boolean {
  if (standalone) return false;
  if (dismissedUntil !== null && Number.isFinite(dismissedUntil) && now < dismissedUntil) {
    return false;
  }
  return supported || ios;
}
