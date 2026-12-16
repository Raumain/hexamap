import { describe, expect, it } from 'bun:test';
import {
  INSTALL_DISMISS_KEY,
  INSTALL_DISMISS_MS,
  installDismissedUntil,
  isIosDevice,
  shouldShowInstallPrompt,
} from '@hexamap/shared';

// P2 phase 1 — le prompt d'installation PWA (`.docs/01-architecture.md` §4.10).
// Les règles sont pures : ni horloge implicite ni stockage, donc vérifiables ici
// sans navigateur ni base.

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

describe('Archi §4.10 — règles du prompt d’installation', () => {
  it('la clé de report et le délai sont ceux du contrat', () => {
    expect(INSTALL_DISMISS_KEY).toBe('hexamap.install-dismissed-until');
    expect(INSTALL_DISMISS_MS).toBe(14 * DAY);
  });

  it('le report expire 14 jours après l’instant fourni', () => {
    expect(installDismissedUntil(NOW)).toBe(NOW + 14 * DAY);
  });

  it('la bannière s’affiche quand l’invite native est disponible', () => {
    expect(
      shouldShowInstallPrompt({
        supported: true,
        standalone: false,
        ios: false,
        dismissedUntil: null,
        now: NOW,
      }),
    ).toBe(true);
  });

  it('sans invite native ni iOS, la bannière reste masquée', () => {
    expect(
      shouldShowInstallPrompt({
        supported: false,
        standalone: false,
        ios: false,
        dismissedUntil: null,
        now: NOW,
      }),
    ).toBe(false);
  });

  it('sur iOS, la bannière ouvre les instructions même sans invite native', () => {
    expect(
      shouldShowInstallPrompt({
        supported: false,
        standalone: false,
        ios: true,
        dismissedUntil: null,
        now: NOW,
      }),
    ).toBe(true);
  });

  it('en mode standalone, rien n’est proposé', () => {
    expect(
      shouldShowInstallPrompt({
        supported: true,
        standalone: true,
        ios: true,
        dismissedUntil: null,
        now: NOW,
      }),
    ).toBe(false);
  });

  it('un report futur masque la bannière, même avec invite native ou iOS', () => {
    expect(
      shouldShowInstallPrompt({
        supported: true,
        standalone: false,
        ios: true,
        dismissedUntil: NOW + DAY,
        now: NOW,
      }),
    ).toBe(false);
  });

  it('un report expiré (ou son échéance exacte) rend la bannière éligible', () => {
    expect(
      shouldShowInstallPrompt({
        supported: true,
        standalone: false,
        ios: false,
        dismissedUntil: NOW - 1,
        now: NOW,
      }),
    ).toBe(true);
    expect(
      shouldShowInstallPrompt({
        supported: true,
        standalone: false,
        ios: false,
        dismissedUntil: NOW,
        now: NOW,
      }),
    ).toBe(true);
  });

  it('détecte les iPhone, iPad et iPod', () => {
    expect(
      isIosDevice({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(true);
    expect(isIosDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)' })).toBe(true);
    expect(
      isIosDevice({ userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 16_0 like Mac OS X)' }),
    ).toBe(true);
  });

  it('détecte un iPad tactile présenté comme MacIntel', () => {
    expect(
      isIosDevice({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
    expect(
      isIosDevice({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 1,
      }),
    ).toBe(false);
  });

  it('ne confond pas un navigateur de bureau avec iOS', () => {
    expect(
      isIosDevice({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36',
        platform: 'Linux x86_64',
      }),
    ).toBe(false);
  });
});
