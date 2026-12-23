import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { readMailEnv } from '../env';
import { renderPasswordResetMail, renderVerificationMail } from './mail-templates';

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

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;
const SEAL_FILE = 'hexamap-seal.png';
const SEAL_CONTENT_ID = 'hexamap-seal';

interface ResendConfig {
  apiKey: string;
  from: string;
}

interface ResendAttachment {
  filename: string;
  content: string;
  content_type: string;
  content_id: string;
}

interface ResendPayload {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: ResendAttachment[];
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

/** Candidats couvrant les sources (dev) et le bundle (prod, `/app/assets`). */
function sealCandidates(): string[] {
  return [
    resolve(import.meta.dir, '../../assets/mail', SEAL_FILE),
    resolve(import.meta.dir, '../assets/mail', SEAL_FILE),
    resolve(process.cwd(), 'apps/api/assets/mail', SEAL_FILE),
    resolve(process.cwd(), 'assets/mail', SEAL_FILE),
  ];
}

let cachedSeal: string | null | undefined;

/**
 * Charge le sceau PNG en base64 une seule fois par processus. Un fichier absent
 * ou illisible dégrade l'en-tête en monogramme textuel sans faire échouer
 * l'envoi.
 */
async function loadSealBase64(): Promise<string | null> {
  if (cachedSeal !== undefined) return cachedSeal;
  for (const candidate of sealCandidates()) {
    try {
      cachedSeal = (await readFile(candidate)).toString('base64');
      return cachedSeal;
    } catch {
      // Candidat absent : on tente le suivant.
    }
  }
  cachedSeal = null;
  return cachedSeal;
}

function sealAttachment(sealBase64: string): ResendAttachment {
  return {
    filename: SEAL_FILE,
    content: sealBase64,
    content_type: 'image/png',
    content_id: SEAL_CONTENT_ID,
  };
}

function resendPayload(mail: MailContent, from: string, sealBase64: string | null): ResendPayload {
  const payload: ResendPayload = {
    from,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  };
  if (sealBase64 !== null) {
    payload.attachments = [sealAttachment(sealBase64)];
  }
  return payload;
}

async function deliver(
  mail: MailContent,
  logLabel: string,
  sealBase64: string | null,
): Promise<void> {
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
    const payload = resendPayload(mail, resend.from, sealBase64);
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resend.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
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
  // L'outbox n'embarque pas le HTML : inutile de lire le sceau pour elle.
  const { outboxDir, resend } = mailSettings();
  const sealBase64 = outboxDir === null && resend !== null ? await loadSealBase64() : null;
  const rendered = renderVerificationMail({ url, sealBase64 });
  await deliver(
    { to, url, subject: rendered.subject, text: rendered.text, html: rendered.html },
    'vérification',
    sealBase64,
  );
}

export async function sendPasswordResetMail({
  to,
  url,
}: {
  to: string;
  url: string;
}): Promise<void> {
  const { outboxDir, resend } = mailSettings();
  const sealBase64 = outboxDir === null && resend !== null ? await loadSealBase64() : null;
  const rendered = renderPasswordResetMail({ url, sealBase64 });
  await deliver(
    { to, url, subject: rendered.subject, text: rendered.text, html: rendered.html },
    'réinitialisation',
    sealBase64,
  );
}

/** Vide la boîte et rend les messages accumulés depuis le dernier appel. */
export function drainCapturedMail(): CapturedMail[] {
  return captured.splice(0, captured.length);
}
