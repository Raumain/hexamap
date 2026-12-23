import { env } from '../env';

/**
 * Rendus HTML et texte des courriels transactionnels Hexamap.
 *
 * Les gabarits suivent la direction artistique du cabinet : fond sombre,
 * feuille de vélin, laiton, serif Fraunces, sans Instrument Sans et mono
 * JetBrains Mono (repli système partout). La mise en page reste en tableaux
 * `role="presentation"` et styles en ligne pour rester compatible avec les
 * clients de messagerie ; le bloc `<style>` ne sert qu'aux polices et à la
 * requête mobile. Les textes alternatifs sont fournis par le même module.
 */

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

export interface MailRenderInput {
  url: string;
  /** Le sceau PNG encodé en base64, ou `null` pour un en-tête sans image. */
  sealBase64: string | null;
}

interface MailCopy {
  subject: string;
  preheader: string;
  eyebrow: string;
  title: string;
  introduction: string;
  ctaLabel: string;
  expiryNote: string;
}

const TAGLINE = 'Collectionnez les régions, départements, communes et rues de France.';
const FOOTER_BRAND = 'HEXAMAP · LE CABINET DE CARTOGRAPHIE';
const FOOTER_AUTO = 'Courriel automatique — merci de ne pas y répondre.';
const EYEBROW = 'SALLE XI · LE SEUIL';

const PASSWORD_RESET_COPY: MailCopy = {
  subject: 'Réinitialisez votre mot de passe',
  preheader:
    'Choisissez un nouveau mot de passe pour votre compte Hexamap — ce lien expire dans 1 heure.',
  eyebrow: EYEBROW,
  title: 'Réinitialisez votre mot de passe',
  introduction:
    'Une demande de réinitialisation a été faite pour votre compte Hexamap. Choisissez un nouveau mot de passe en ouvrant le lien ci-dessous.',
  ctaLabel: 'Réinitialiser mon mot de passe',
  expiryNote:
    'Votre mot de passe actuel reste inchangé tant que vous n’avez pas choisi le nouveau. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.',
};

const VERIFICATION_COPY: MailCopy = {
  subject: 'Vérifiez votre adresse électronique',
  preheader: 'Confirmez votre adresse électronique pour sécuriser l’accès à votre cabinet Hexamap.',
  eyebrow: EYEBROW,
  title: 'Vérifiez votre adresse électronique',
  introduction:
    'Confirmez votre adresse électronique pour sécuriser l’accès à votre cabinet et recevoir les prochaines correspondances.',
  ctaLabel: 'Vérifier mon adresse',
  expiryNote:
    'Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre adresse restera inchangée.',
};

const FONT_DISPLAY = "'Fraunces', Georgia, 'Times New Roman', serif";
const FONT_SANS = "'Instrument Sans', Helvetica, Arial, sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Courier New', Courier, monospace";

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\u0027', '&#39;');
}

function fontStyles(): string {
  const origin = escapeHtml(env.PUBLIC_ORIGIN);
  return [
    "@font-face{font-family:'Fraunces';src:url('" +
      `${origin}/fonts/Fraunces-latin.woff2` +
      "') format('woff2');font-weight:100 900;font-style:normal;font-display:swap;}",
    "@font-face{font-family:'Instrument Sans';src:url('" +
      `${origin}/fonts/InstrumentSans-latin.woff2` +
      "') format('woff2');font-weight:100 900;font-style:normal;font-display:swap;}",
    "@font-face{font-family:'JetBrains Mono';src:url('" +
      `${origin}/fonts/JetBrainsMono-latin.woff2` +
      "') format('woff2');font-weight:100 800;font-style:normal;font-display:swap;}",
    '@media only screen and (max-width:640px){',
    '.mail-outer{padding:14px 8px !important;}',
    '.mail-shell{width:100% !important;max-width:100% !important;}',
    '.mail-sheet-cell{padding-left:10px !important;padding-right:10px !important;}',
    '.mail-pad{padding-left:20px !important;padding-right:20px !important;}',
    '.mail-header{padding-left:20px !important;padding-right:20px !important;}',
    '.mail-footer{padding-left:20px !important;padding-right:20px !important;}',
    '.mail-title{font-size:25px !important;line-height:1.2 !important;}',
    '}',
  ].join('');
}

function preheaderBlock(text: string): string {
  const filler = '&nbsp;&#847;&zwnj;'.repeat(18);
  return (
    '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;' +
    'line-height:1px;color:#070c0a;opacity:0;">' +
    `${escapeHtml(text)}${filler}</div>`
  );
}

function headerBlock(sealBase64: string | null): string {
  const sealCell =
    sealBase64 !== null
      ? '<td width="56" valign="middle" style="padding-right:14px;">' +
        '<img src="cid:hexamap-seal" width="40" height="40" alt="" ' +
        'style="display:block;width:40px;height:40px;border:0;border-radius:6px;"></td>'
      : '';
  return [
    '<tr><td class="mail-header" style="padding:28px 36px 0 36px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">',
    '<tr>',
    sealCell,
    '<td valign="middle">',
    `<div style="font-family:${FONT_DISPLAY};font-size:20px;line-height:1;font-weight:700;` +
      'letter-spacing:0.18em;color:#efe7d7;">HEXAMAP</div>',
    `<div style="margin-top:7px;font-family:${FONT_MONO};font-size:10px;line-height:1;` +
      'font-weight:500;letter-spacing:0.22em;color:#c6a15b;">CABINET DE CARTOGRAPHIE</div>',
    '</td>',
    '</tr>',
    '</table>',
    '</td></tr>',
    headerRule(),
  ].join('');
}

function headerRule(): string {
  return [
    '<tr><td style="padding:20px 36px 22px 36px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">',
    '<tr>',
    '<td style="border-top:1px solid #c6a15b;font-size:1px;line-height:1px;">&nbsp;</td>',
    `<td width="30" align="center" style="width:30px;font-family:${FONT_DISPLAY};font-size:11px;` +
      'line-height:11px;color:#c6a15b;">&#9670;</td>',
    '<td style="border-top:1px solid #c6a15b;font-size:1px;line-height:1px;">&nbsp;</td>',
    '</tr>',
    '</table>',
    '</td></tr>',
  ].join('');
}

function shortRule(): string {
  return (
    '<table role="presentation" width="56" cellpadding="0" cellspacing="0" border="0" ' +
    'style="margin:18px 0 0 0;"><tr><td width="56" height="2" bgcolor="#c6a15b" ' +
    'style="width:56px;height:2px;background-color:#c6a15b;font-size:1px;line-height:1px;">' +
    '&nbsp;</td></tr></table>'
  );
}

function ctaBlock(copy: MailCopy, safeUrl: string): string {
  return [
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0 0;">',
    '<tr>',
    '<td align="center" bgcolor="#6e5120" style="background-color:#6e5120;border:1px solid #c6a15b;border-radius:2px;">',
    `<a href="${safeUrl}" target="_blank" rel="noopener" style="display:inline-block;` +
      'padding:14px 26px;' +
      `font-family:${FONT_SANS};font-size:15px;font-weight:700;line-height:1.2;` +
      'color:#efe7d7;text-decoration:none;letter-spacing:0.01em;">' +
      `${escapeHtml(copy.ctaLabel)}</a>`,
    '</td>',
    '</tr>',
    '</table>',
  ].join('');
}

function expiryBlock(copy: MailCopy): string {
  return [
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
      'style="margin:24px 0 0 0;">',
    '<tr><td bgcolor="#e3d7bd" style="background-color:#e3d7bd;border-left:3px solid #8e3b2e;' +
      'padding:14px 16px;">',
    `<p style="margin:0;font-family:${FONT_SANS};font-size:14px;line-height:1.55;color:#4a4237;">` +
      '<strong style="color:#1a1712;">Ce lien expire dans 1 heure.</strong> ' +
      `${escapeHtml(copy.expiryNote)}</p>`,
    '</td></tr>',
    '</table>',
  ].join('');
}

function fallbackLinkBlock(safeUrl: string): string {
  return [
    `<p style="margin:18px 0 0 0;font-family:${FONT_MONO};font-size:12px;line-height:1.55;` +
      'color:#615545;">',
    'Le bouton ne s’ouvre pas ? Copiez ce lien dans votre navigateur :',
    '<br>',
    `<a href="${safeUrl}" target="_blank" rel="noopener" style="color:#6e5120;` +
      `text-decoration:underline;word-break:break-all;">${safeUrl}</a>`,
    '</p>',
  ].join('');
}

function sheetBlock(copy: MailCopy, safeUrl: string): string {
  return [
    '<tr><td class="mail-sheet-cell" style="padding:0 20px 24px 20px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
      'bgcolor="#efe7d7" style="background-color:#efe7d7;border:1px solid #cbb995;border-radius:2px;">',
    '<tr><td class="mail-pad" style="padding:34px 32px 28px 32px;">',
    `<div style="font-family:${FONT_MONO};font-size:11px;line-height:1;font-weight:500;` +
      `letter-spacing:0.2em;color:#6e5120;">${escapeHtml(copy.eyebrow)}</div>`,
    `<h1 class="mail-title" style="margin:12px 0 0 0;font-family:${FONT_DISPLAY};` +
      'font-size:30px;line-height:1.22;font-weight:600;color:#1a1712;">' +
      `${escapeHtml(copy.title)}</h1>`,
    shortRule(),
    `<p style="margin:18px 0 0 0;font-family:${FONT_SANS};font-size:16px;line-height:1.65;` +
      `color:#4a4237;">${escapeHtml(copy.introduction)}</p>`,
    ctaBlock(copy, safeUrl),
    expiryBlock(copy),
    fallbackLinkBlock(safeUrl),
    '</td></tr>',
    '</table>',
    '</td></tr>',
  ].join('');
}

function footerBlock(): string {
  return [
    '<tr><td class="mail-footer" style="padding:0 36px 28px 36px;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">',
    '<tr><td style="border-top:1px solid #24312b;font-size:1px;line-height:1px;">&nbsp;</td></tr>',
    '</table>',
    `<p style="margin:16px 0 0 0;font-family:${FONT_MONO};font-size:10.5px;line-height:1.5;` +
      `letter-spacing:0.18em;color:#7b8a80;">${FOOTER_BRAND}</p>`,
    `<p style="margin:8px 0 0 0;font-family:${FONT_SANS};font-size:12.5px;line-height:1.55;` +
      `color:#7b8a80;">${TAGLINE}</p>`,
    `<p style="margin:6px 0 0 0;font-family:${FONT_SANS};font-size:11.5px;line-height:1.55;` +
      `color:#7b8a80;">${FOOTER_AUTO}</p>`,
    '</td></tr>',
  ].join('');
}

function buildHtml(copy: MailCopy, url: string, sealBase64: string | null): string {
  const safeUrl = escapeHtml(url);
  return [
    '<!doctype html>',
    '<html lang="fr">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="x-apple-disable-message-reformatting">',
    '<meta name="color-scheme" content="light only">',
    '<meta name="supported-color-schemes" content="light only">',
    `<title>${escapeHtml(copy.subject)}</title>`,
    `<style>${fontStyles()}</style>`,
    '</head>',
    '<body style="margin:0;padding:0;width:100%;background-color:#070c0a;-webkit-text-size-adjust:100%;">',
    preheaderBlock(copy.preheader),
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
      'bgcolor="#070c0a" style="background-color:#070c0a;">',
    '<tr><td class="mail-outer" align="center" style="padding:32px 16px;">',
    '<table role="presentation" class="mail-shell" width="600" cellpadding="0" cellspacing="0" ' +
      'border="0" bgcolor="#0c1210" style="width:600px;max-width:600px;background-color:#0c1210;' +
      'border:1px solid #24312b;border-top:3px solid #c6a15b;border-radius:2px;">',
    headerBlock(sealBase64),
    sheetBlock(copy, safeUrl),
    footerBlock(),
    '</table>',
    '</td></tr>',
    '</table>',
    '</body>',
    '</html>',
  ].join('\n');
}

function buildText(copy: MailCopy, url: string): string {
  return [
    'HEXAMAP — Cabinet de cartographie',
    '──────────────────────────────────',
    '',
    'Bonjour,',
    '',
    copy.introduction,
    '',
    `${copy.ctaLabel} :`,
    url,
    '',
    `Ce lien expire dans 1 heure. ${copy.expiryNote}`,
    '',
    '—',
    FOOTER_BRAND,
    TAGLINE,
    FOOTER_AUTO,
  ].join('\n');
}

function renderMail(copy: MailCopy, input: MailRenderInput): RenderedMail {
  return {
    subject: copy.subject,
    text: buildText(copy, input.url),
    html: buildHtml(copy, input.url, input.sealBase64),
  };
}

export function renderPasswordResetMail(input: MailRenderInput): RenderedMail {
  return renderMail(PASSWORD_RESET_COPY, input);
}

export function renderVerificationMail(input: MailRenderInput): RenderedMail {
  return renderMail(VERIFICATION_COPY, input);
}
