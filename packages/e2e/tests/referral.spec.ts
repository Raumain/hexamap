import { expect, type Locator, test } from '@playwright/test';
import { REFERRAL_ROOM } from '../../../apps/web/src/content/referral';
import { isReferralCode } from '../../shared/src/referral';
import { E2E_PASSWORD } from './fixtures/auth';

// Le parrainage se prouve sur deux surfaces seulement : le lien personnel du
// Compte, et l'inscription d'un filleul qui arrive par ce lien. Aucun cas ne
// dépend de l'autre — chacun ouvre `/compte` pour son propre compte et lit ce
// qu'il lui faut.
//
// Le banc tourne derrière `https://hexamap.test` (voir `playwright.config.ts`) :
// l'origine vient de `E2E_BASE_URL`, jamais d'une adresse écrite en dur.

const ORIGIN = process.env.E2E_BASE_URL ?? 'https://hexamap.test';

/** Lit le lien affiché dans la section, qui est le seul `<code>` qu'elle porte. */
async function readLink(section: Locator): Promise<string> {
  const link = section.locator('code');
  await expect(link).toBeVisible();
  return (await link.textContent())?.trim() ?? '';
}

/**
 * Vérifie la forme du lien et rend son code. Le code est contrôlé par la règle
 * partagée `isReferralCode`, et non par une expression recopiée ici.
 */
function codeOf(link: string): string {
  expect(link.startsWith(`${ORIGIN}/register?ref=`)).toBe(true);

  const match = /\/register\?ref=([^&\s]+)$/.exec(link);
  if (match === null) {
    throw new Error(`Lien de parrainage inattendu : ${link}`);
  }

  const code = match[1] ?? '';
  if (!isReferralCode(code)) {
    throw new Error(`Code de parrainage invalide : ${code}`);
  }
  return code;
}

test('parrainage — le lien unique est affiché dans le compte', async ({ page }) => {
  await page.goto('/compte');

  const section = page.getByRole('region', { name: REFERRAL_ROOM.title });
  await expect(section).toBeVisible();

  const link = await readLink(section);
  codeOf(link);

  // Le presse-papiers n'est pas ouvert par défaut dans un contexte Playwright :
  // l'autorisation est accordée avant le clic, sans quoi l'état rendu serait
  // « indisponible » et non « copié ».
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.bringToFront();

  await section.getByRole('button', { name: REFERRAL_ROOM.copy }).click();
  await expect(section.getByRole('status')).toHaveText(REFERRAL_ROOM.copied);

  // Le code est créé paresseusement côté serveur, une fois : un rechargement
  // doit rendre exactement le même lien.
  await page.reload();
  const reloaded = page.getByRole('region', { name: REFERRAL_ROOM.title });
  await expect(reloaded).toBeVisible();
  expect(await readLink(reloaded)).toBe(link);
});

test('parrainage — un compte neuf réclamé depuis le lien', async ({ page }) => {
  await page.goto('/compte');

  const section = page.getByRole('region', { name: REFERRAL_ROOM.title });
  await expect(section).toBeVisible();
  const code = codeOf(await readLink(section));

  // Identité unique à chaque exécution : les deux passages de `--repeat-each`
  // et un éventuel retry ne heurtent ni l'unicité du pseudo ni celle du
  // courriel. Le horodatage est pris **dans** le cas, pas au chargement du
  // module, sinon deux passages partageraient la même identité.
  const stamp = `${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 5)}`;
  const pseudo = `e2e-ref-${stamp}`;
  const email = `${pseudo}@hexamap.test`;

  const browser = page.context().browser();
  if (browser === null) {
    throw new Error('Navigateur Playwright indisponible pour ouvrir un second contexte.');
  }

  // Un contexte neuf : aucune session, aucun stockage — exactement un filleul
  // qui arrive par le lien pour la première fois.
  const context = await browser.newContext({
    baseURL: ORIGIN,
    ignoreHTTPSErrors: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });

  // `browser.newContext()` hérite du `storageState` de la configuration : sans
  // ce vidage, le contexte arriverait avec la session du parrain et
  // l'inscription redirigerait vers l'accueil au lieu du formulaire.
  await context.clearCookies();

  try {
    const recruit = await context.newPage();
    await recruit.goto(`/register?ref=${code}`);
    await expect(recruit.getByRole('heading', { name: 'Inscription' })).toBeVisible();
    // L'invitation mémorisée est rendue sur la seule page d'inscription, avant
    // que le compte n'existe : c'est ce qui prouve que le `?ref=` a été lu.
    await expect(recruit.getByText(REFERRAL_ROOM.registerInvite)).toBeVisible();

    await recruit.getByLabel(/^Pseudo/).fill(pseudo);
    await recruit.getByLabel(/^Adresse e-mail/).fill(email);
    await recruit.getByLabel(/^Mot de passe/).fill(E2E_PASSWORD);
    await recruit.getByLabel(/^Confirmation du mot de passe/).fill(E2E_PASSWORD);
    await recruit.getByRole('button', { name: "S'inscrire" }).click();

    // L'inscription réussie mène à la salle d'accueil, session ouverte.
    await recruit.waitForURL((url) => url.pathname === '/releve', { timeout: 30_000 });
    await expect(recruit.getByRole('heading', { name: `Bienvenue, ${pseudo}.` })).toBeVisible({
      timeout: 30_000,
    });
  } finally {
    await context.close();
  }

  // Le filleul a réclamé le code dans la transaction de l'inscription : le
  // parrain doit le voir dans son compteur d'invités, sans attendre une
  // qualification (qui exige six tickets grattés).
  await page.reload();
  const refreshed = page.getByRole('region', { name: REFERRAL_ROOM.title });
  await expect(refreshed).toBeVisible();

  const invited = refreshed.getByText(/^\d+\s+filleuls? invités?$/);
  await expect(invited).toBeVisible();
  const count = Number.parseInt((await invited.textContent())?.trim() ?? '', 10);
  expect(count).toBeGreaterThanOrEqual(1);
});
