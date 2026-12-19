import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readMailEnv } from '../env';

/**
 * Transport de courriel du dépôt.
 *
 * Trois cas, dans cet ordre :
 * - hors production, `MAIL_OUTBOX_DIR` est défini et non vide : le message est
 *   écrit tel quel dans ce répertoire (un fichier JSON par message, permissions
 *   600), sans aucun appel réseau. C'est le transport des tests et du banc
 *   local. En production (`NODE_ENV=production`), la variable est ignorée : les
 *   liens et jetons ne doivent jamais être écrits sur disque par inadvertance.
 * - sinon, `RESEND_API_KEY` et `MAIL_FROM` sont tous deux définis et non vides :
 *   le message part vers l'API Resend.
 * - sinon, aucun transport n'est configuré et l'envoi échoue proprement.
 *
 * Le contenu des messages est toujours aussi capturé en mémoire (borne de 50)
 * pour les specs. Aucune URL de lien, aucun jeton et aucune clé d'API n'est
 * journalisé.
 */

export interface CapturedMail {
  to: string;
  url: string;
  capturedAt: string;
}

const VERIFICATION_SUBJECT = 'Vérifiez votre adresse électronique';
const PASSWORD_RESET_SUBJECT = 'Réinitialisez votre mot de passe';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

interface ResendConfig {
  apiKey: string;
  from: string;
}

interface MailContent {
  to: string;
  url: string;
  subject: string;
  text: string;
  html: string;
}

interface MailSettings {
  /** Le répertoire d'écriture, ou `null` quand l'outbox n'est pas configurée. */
  outboxDir: string | null;
  /** La clé Resend et l'expéditeur, ou `null` si l'un des deux manque. */
  resend: ResendConfig | null;
}

/**
 * Relit le transport à l'appel via `readMailEnv()` (source validée unique,
 * partagée avec le schéma de démarrage dans `env.ts`).
 */
function mailSettings(): MailSettings {
  const { MAIL_OUTBOX_DIR, RESEND_API_KEY, MAIL_FROM } = readMailEnv();
  // L'outbox écrit des fichiers JSON (liens et jetons en clair) sans réseau :
  // réservé au développement et aux tests. En production, `MAIL_OUTBOX_DIR` est
  // ignorée pour qu'elle ne prime jamais sur Resend et qu'aucun courriel ne
  // soit écrit sur disque ; sans Resend, le transport reste non configuré et
  // les routes en amont répondent 503. `NODE_ENV` est relu à l'appel, comme les
  // autres variables, et non figé au démarrage.
  const rawDir = process.env.NODE_ENV === 'production' ? undefined : MAIL_OUTBOX_DIR;
  const dir = rawDir?.trim();
  const outboxDir = dir !== undefined && dir.length > 0 ? dir : null;

  const apiKey = RESEND_API_KEY?.trim();
  const from = MAIL_FROM?.trim();
  const resend =
    apiKey !== undefined && apiKey.length > 0 && from !== undefined && from.length > 0
      ? { apiKey, from }
      : null;

  return { outboxDir, resend };
}

/** Vrai si l'outbox ou Resend est configuré. */
export function mailTransportConfigured(): boolean {
  const { outboxDir, resend } = mailSettings();
  return outboxDir !== null || resend !== null;
}

/** Borne dure : un processus de test ne doit pas accumuler indéfiniment. */
const MAX_CAPTURED = 50;

const captured: CapturedMail[] = [];

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\u0027', '&#39;');
}

function buildMailHtml({
  title,
  introduction,
  linkLabel,
  url,
}: {
  title: string;
  introduction: string;
  linkLabel: string;
  url: string;
}): string {
  const safeUrl = escapeHtml(url);
  return [
    '<!doctype html>',
    '<html lang="fr">',
    '<head><meta charset="utf-8"></head>',
    '<body>',
    `<p>${escapeHtml(title)}</p>`,
    `<p>${escapeHtml(introduction)}</p>`,
    `<p><a href="${safeUrl}">${escapeHtml(linkLabel)}</a></p>`,
    '<p>Ce lien expire dans 1 heure. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p>',
    '</body>',
    '</html>',
  ].join('\n');
}

async function deliver(mail: MailContent, logLabel: string): Promise<void> {
  const { outboxDir: dir, resend: configuredResend } = mailSettings();
  const resend = dir === null ? configuredResend : null;

  if (dir === null && resend === null) {
    throw new Error(
      'Aucun transport de courriel configuré : renseignez MAIL_OUTBOX_DIR ' +
        '(dev/tests, ignoré en production) ou RESEND_API_KEY et MAIL_FROM.',
    );
  }

  const sentAt = new Date().toISOString();

  if (dir !== null) {
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${crypto.randomUUID()}.json`);
    await writeFile(
      file,
      `${JSON.stringify({ to: mail.to, url: mail.url, subject: mail.subject, sentAt }, null, 2)}\n`,
      { mode: 0o600 },
    );
    console.log(`[courriel] ${logLabel} — message écrit dans l’outbox.`);
  } else if (resend !== null) {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resend.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resend.from,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Resend a refusé le courriel (HTTP ${response.status})`);
    }
    console.log(`[courriel] ${logLabel} — message confié à Resend.`);
  }

  captured.push({ to: mail.to, url: mail.url, capturedAt: sentAt });
  if (captured.length > MAX_CAPTURED) {
    captured.splice(0, captured.length - MAX_CAPTURED);
  }
}

export async function sendVerificationMail({
  to,
  url,
}: {
  to: string;
  url: string;
}): Promise<void> {
  const text = [
    'Bonjour,',
    '',
    'Pour vérifier votre adresse électronique, ouvrez ce lien :',
    url,
    '',
    'Ce lien expire dans 1 heure.',
    '',
    'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.',
  ].join('\n');
  const html = buildMailHtml({
    title: 'Vérifiez votre adresse électronique',
    introduction: 'Pour vérifier votre adresse électronique, ouvrez le lien ci-dessous.',
    linkLabel: 'Vérifier mon adresse',
    url,
  });
  await deliver({ to, url, subject: VERIFICATION_SUBJECT, text, html }, 'vérification');
}

export async function sendPasswordResetMail({
  to,
  url,
}: {
  to: string;
  url: string;
}): Promise<void> {
  const text = [
    'Bonjour,',
    '',
    'Pour réinitialiser votre mot de passe, ouvrez ce lien :',
    url,
    '',
    'Ce lien expire dans 1 heure.',
    '',
    'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.',
  ].join('\n');
  const html = buildMailHtml({
    title: 'Réinitialisez votre mot de passe',
    introduction: 'Pour réinitialiser votre mot de passe, ouvrez le lien ci-dessous.',
    linkLabel: 'Réinitialiser mon mot de passe',
    url,
  });
  await deliver({ to, url, subject: PASSWORD_RESET_SUBJECT, text, html }, 'réinitialisation');
}

/** Vide la boîte et rend les messages accumulés depuis le dernier appel. */
export function drainCapturedMail(): CapturedMail[] {
  return captured.splice(0, captured.length);
}
