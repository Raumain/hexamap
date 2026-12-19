/**
 * L'image de partage d'une carte, composée au navigateur.
 *
 * Aucune chaîne de rendu serveur n'est ajoutée : le canvas dessine les jetons du
 * cabinet, la rareté du domaine partagé et le blason déjà servi par l'API.
 *
 * Le texte partagé **ne lie jamais `/card/:id`** : cette route répond
 * `403 CARD_NOT_VISIBLE` à un tiers, et un lien mort vaut moins que l'accueil.
 * L'invitation se termine donc par l'URL fournie par l'appelant — le lien de
 * parrainage du joueur, ou l'origine publique en repli.
 *
 * Confidentialité : l'image ne porte que le nom du lieu, la catégorie, la
 * référence publique, la rareté, le score, le blason et le pseudo affichable
 * du propriétaire. Jamais de courriel, de solde, d'identifiant de possession.
 */

import {
  CARD_SHARE_HEIGHT,
  CARD_SHARE_MIME,
  CARD_SHARE_WIDTH,
  type CardShareFacts,
  type Category,
  cardShareFileName,
  cardShareInvitation,
  formatShareCount,
  type Rarity,
} from '@hexamap/shared';
import { CARD_DETAIL } from '../content/card-detail';
import { trackCardShare } from './analytics';
import { CATEGORY_META } from './category-theme';
import { RARITY_THEME } from './rarity-theme';
import { copyShareText, downloadImage, shareImage, shareTextWithUrl } from './share';
import {
  bodyFont,
  canvasToBlob,
  displayFont,
  drawText,
  fitCanvasText,
  loadShareFonts,
  monoFont,
  readShareTokens,
  type ShareTokens,
  withAlpha,
  wrapCanvasText,
} from './share-canvas';

export interface CardShareCard {
  nom: string;
  category: Category;
  refCode: string;
  rarity: Rarity;
  score: number;
  blasonUrl: string | null;
  ownerPseudo: string | null;
}

export type CardShareOutcome = 'shared' | 'cancelled' | 'fallback-copied' | 'fallback' | 'error';

// ---------------------------------------------------------------------------
// Géométrie de l'image 1080 × 1350.
// ---------------------------------------------------------------------------

const CANVAS_WIDTH = CARD_SHARE_WIDTH;
const CANVAS_HEIGHT = CARD_SHARE_HEIGHT;
const CENTER_X = CANVAS_WIDTH / 2;

const PLATE_LEFT = 150;
const PLATE_TOP = 200;
const PLATE_WIDTH = 780;
const PLATE_HEIGHT = 975;
const PLATE_RIGHT = PLATE_LEFT + PLATE_WIDTH;
const PLATE_BOTTOM = PLATE_TOP + PLATE_HEIGHT;

const METAL_INSET = 8;
const RULE_INSET = 20;
const CONTENT_INSET = 52;
const CONTENT_LEFT = PLATE_LEFT + CONTENT_INSET;
const CONTENT_RIGHT = PLATE_RIGHT - CONTENT_INSET;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_LEFT;

const BRAND_BASELINE = 108;
const BRAND_RULE_Y = 132;
const HEADER_BASELINE = 268;
const HEADER_RULE_Y = 292;
const BLASON_SIZE = 190;
const BLASON_TOP = 318;

const NAME_BAND_TOP = 540;
const NAME_BAND_BOTTOM = 790;
const NAME_SIZES = [84, 76, 68, 60, 54, 48] as const;
const NAME_MAX_LINES = 3;

const RARITY_BASELINE = 842;
const FOOTER_RULE_Y = 992;
const SEAL_CENTER_Y = 1068;
const SEAL_RADIUS = 54;
const SCORE_BASELINE = 1092;
const SCORE_SIZE = 64;
const SCORE_UNIT_SIZE = 22;
/** Le blanc entre le nombre et son unité : une espace fine, jamais un collage. */
const SCORE_UNIT_GAP = 14;
/** L'unité remonte au-dessus de la ligne de base, comme un exposant de bas de casse. */
const SCORE_UNIT_RISE = 6;

const COLLECTION_BASELINE = 1244;
const INVITATION_BASELINE = 1288;

// ---------------------------------------------------------------------------
// La toile : pièce, lumière, cadre.
// ---------------------------------------------------------------------------

/** L'encre d'une planche : le noir du cabinet, posé sur le vélin. */
function plateInk(tokens: ShareTokens, alpha: number): string {
  return withAlpha(tokens.cabinet, alpha);
}

function line(
  ctx: CanvasRenderingContext2D,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): void {
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
}

function paintBackdrop(ctx: CanvasRenderingContext2D, tokens: ShareTokens): void {
  ctx.fillStyle = tokens.cabinet;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const halo = ctx.createRadialGradient(CENTER_X, 20, 0, CENTER_X, 20, 820);
  halo.addColorStop(0, withAlpha(tokens.brassPale, 0.14));
  halo.addColorStop(0.6, withAlpha(tokens.brassPale, 0.04));
  halo.addColorStop(1, withAlpha(tokens.brassPale, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 760);

  const vignette = ctx.createRadialGradient(
    CENTER_X,
    CANVAS_HEIGHT / 2,
    260,
    CENTER_X,
    CANVAS_HEIGHT / 2,
    960,
  );
  vignette.addColorStop(0, withAlpha(tokens.cabinet, 0));
  vignette.addColorStop(1, withAlpha(tokens.cabinet, 0.9));
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function paintFrame(ctx: CanvasRenderingContext2D, tokens: ShareTokens): void {
  ctx.strokeStyle = withAlpha(tokens.brass, 0.5);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, CANVAS_WIDTH - 80, CANVAS_HEIGHT - 80);

  ctx.strokeStyle = withAlpha(tokens.brass, 0.22);
  ctx.lineWidth = 1;
  ctx.strokeRect(47, 47, CANVAS_WIDTH - 94, CANVAS_HEIGHT - 94);
}

// ---------------------------------------------------------------------------
// Le texte espacé — `letterSpacing` quand le contexte l'offre, sinon à la main.
// ---------------------------------------------------------------------------

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign,
  tracking: number,
): void {
  const target: { letterSpacing?: string } = ctx;
  if ('letterSpacing' in target) {
    target.letterSpacing = `${tracking}px`;
    drawText(ctx, text, x, y, font, color, align);
    target.letterSpacing = '0px';
    return;
  }

  // Repli : chaque lettre est posée à sa mesure augmentée du pas.
  ctx.font = font;
  const chars = [...text];
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total =
    widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, widths.length - 1);
  const start = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;

  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let cursor = start;
  for (const [index, char] of chars.entries()) {
    ctx.fillText(char, cursor, y);
    cursor += (widths[index] ?? 0) + tracking;
  }
}

function paintBrand(ctx: CanvasRenderingContext2D, tokens: ShareTokens): void {
  drawTrackedText(
    ctx,
    'HEXAMAP',
    CENTER_X,
    BRAND_BASELINE,
    monoFont(500, 26),
    tokens.brass,
    'center',
    12,
  );
  ctx.strokeStyle = withAlpha(tokens.brass, 0.5);
  ctx.lineWidth = 1.5;
  line(ctx, CENTER_X - 60, BRAND_RULE_Y, CENTER_X + 60, BRAND_RULE_Y);
}

// ---------------------------------------------------------------------------
// La planche.
// ---------------------------------------------------------------------------

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string | CanvasGradient,
): void {
  roundedRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  color: string,
  width2: number,
): void {
  roundedRectPath(ctx, x, y, width, height, radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = width2;
  ctx.stroke();
}

function hexagonPath(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  ctx.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3;
    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintSeal(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  metal: string,
  initial: string,
): void {
  const centerX = CONTENT_LEFT + SEAL_RADIUS;
  hexagonPath(ctx, centerX, SEAL_CENTER_Y, SEAL_RADIUS);
  ctx.fillStyle = metal;
  ctx.fill();

  hexagonPath(ctx, centerX, SEAL_CENTER_Y, SEAL_RADIUS - 9);
  ctx.fillStyle = tokens.vellum;
  ctx.fill();

  drawText(
    ctx,
    initial,
    centerX,
    SEAL_CENTER_Y + 16,
    displayFont(600, 44),
    plateInk(tokens, 0.85),
    'center',
  );
}

interface NameLayout {
  size: number;
  lines: string[];
}

/**
 * Le nom tient en trois lignes maximum : la taille descend tant qu'il déborde,
 * puis la dernière ligne est rognée avec une ellipsis. Le contexte porte déjà
 * la police au moment de chaque mesure.
 */
function layoutName(ctx: CanvasRenderingContext2D, nom: string): NameLayout {
  for (const size of NAME_SIZES) {
    ctx.font = displayFont(600, size);
    const lines = wrapCanvasText(ctx, nom, CONTENT_WIDTH, NAME_MAX_LINES);
    const fits =
      lines.length <= NAME_MAX_LINES &&
      lines.every((line) => ctx.measureText(line).width <= CONTENT_WIDTH);
    if (fits) return { size, lines };
  }

  const size = NAME_SIZES[NAME_SIZES.length - 1] ?? 48;
  ctx.font = displayFont(600, size);
  const all = wrapCanvasText(ctx, nom, CONTENT_WIDTH);
  if (all.length > NAME_MAX_LINES) {
    const head = all.slice(0, NAME_MAX_LINES - 1);
    const tail = all.slice(NAME_MAX_LINES - 1).join(' ');
    return { size, lines: [...head, fitCanvasText(ctx, tail, CONTENT_WIDTH)] };
  }
  return { size, lines: all.map((line) => fitCanvasText(ctx, line, CONTENT_WIDTH)) };
}

function paintName(ctx: CanvasRenderingContext2D, tokens: ShareTokens, nom: string): void {
  const layout = layoutName(ctx, nom);
  const lineHeight = Math.round(layout.size * 1.12);
  const blockHeight = layout.lines.length * lineHeight;
  const bandCenter = (NAME_BAND_TOP + NAME_BAND_BOTTOM) / 2;
  const firstBaseline = bandCenter - blockHeight / 2 + layout.size * 0.78;

  layout.lines.forEach((text, index) => {
    drawText(
      ctx,
      text,
      CENTER_X,
      firstBaseline + index * lineHeight,
      displayFont(600, layout.size),
      plateInk(tokens, 0.92),
      'center',
    );
  });
}

function paintRarityLabel(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  rarity: Rarity,
): void {
  const label = RARITY_THEME[rarity].label.toLocaleUpperCase('fr-FR');
  ctx.font = monoFont(500, 26);
  const labelWidth = ctx.measureText(label).width;

  drawText(ctx, label, CENTER_X, RARITY_BASELINE, monoFont(500, 26), tokens.brassDeep, 'center');

  const gap = labelWidth / 2 + 18;
  const ruleY = RARITY_BASELINE - 9;
  ctx.strokeStyle = withAlpha(tokens.brassDeep, 0.5);
  ctx.lineWidth = 1;
  line(ctx, CENTER_X - gap - 78, ruleY, CENTER_X - gap, ruleY);
  line(ctx, CENTER_X + gap, ruleY, CENTER_X + gap + 78, ruleY);
}

function paintPlateFooter(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  card: CardShareCard,
): void {
  const theme = RARITY_THEME[card.rarity];

  ctx.strokeStyle = withAlpha(tokens.brassDeep, 0.3);
  ctx.lineWidth = 1;
  line(ctx, CONTENT_LEFT, FOOTER_RULE_Y, CONTENT_RIGHT, FOOTER_RULE_Y);

  paintSeal(ctx, tokens, theme.metal, theme.initial);

  // « 750 pts » : le nombre d'abord, son unité après. Le groupe — nombre,
  // espace, unité — est mesuré puis posé pour finir exactement à la marge
  // droite, sans jamais dessiner l'unité avant le nombre.
  const score = formatShareCount(card.score);
  const unit = CARD_DETAIL.scoreUnit;
  const scoreFont = displayFont(600, SCORE_SIZE);
  const unitFont = monoFont(500, SCORE_UNIT_SIZE);

  ctx.font = scoreFont;
  const scoreWidth = ctx.measureText(score).width;
  ctx.font = unitFont;
  const unitWidth = ctx.measureText(unit).width;

  const startX = CONTENT_RIGHT - (scoreWidth + SCORE_UNIT_GAP + unitWidth);
  drawText(ctx, score, startX, SCORE_BASELINE, scoreFont, plateInk(tokens, 0.9), 'left');
  drawText(
    ctx,
    unit,
    startX + scoreWidth + SCORE_UNIT_GAP,
    SCORE_BASELINE - SCORE_UNIT_RISE,
    unitFont,
    plateInk(tokens, 0.6),
    'left',
  );
}

async function loadBlason(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    // Un blason absent du volume n'est pas une erreur : la planche reste nue.
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function paintPlate(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  card: CardShareCard,
  blason: HTMLImageElement | null,
): void {
  const metal = RARITY_THEME[card.rarity].metal;

  ctx.save();
  ctx.shadowColor = withAlpha(tokens.cabinet, 0.85);
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  fillRoundRect(ctx, PLATE_LEFT, PLATE_TOP, PLATE_WIDTH, PLATE_HEIGHT, 10, metal);
  ctx.restore();

  const vellumGradient = ctx.createLinearGradient(0, PLATE_TOP, 0, PLATE_BOTTOM);
  vellumGradient.addColorStop(0, tokens.vellum);
  vellumGradient.addColorStop(1, tokens.vellum2);
  fillRoundRect(
    ctx,
    PLATE_LEFT + METAL_INSET,
    PLATE_TOP + METAL_INSET,
    PLATE_WIDTH - 2 * METAL_INSET,
    PLATE_HEIGHT - 2 * METAL_INSET,
    6,
    vellumGradient,
  );

  strokeRoundRect(
    ctx,
    PLATE_LEFT + RULE_INSET,
    PLATE_TOP + RULE_INSET,
    PLATE_WIDTH - 2 * RULE_INSET,
    PLATE_HEIGHT - 2 * RULE_INSET,
    4,
    withAlpha(metal, 0.6),
    1.5,
  );

  const category = CATEGORY_META[card.category].label.toLocaleUpperCase('fr-FR');
  drawText(ctx, category, CONTENT_LEFT, HEADER_BASELINE, monoFont(500, 20), plateInk(tokens, 0.72));
  drawText(
    ctx,
    card.refCode,
    CONTENT_RIGHT,
    HEADER_BASELINE,
    monoFont(500, 20),
    plateInk(tokens, 0.55),
    'right',
  );

  ctx.strokeStyle = plateInk(tokens, 0.18);
  ctx.lineWidth = 1;
  line(ctx, CONTENT_LEFT, HEADER_RULE_Y, CONTENT_RIGHT, HEADER_RULE_Y);

  if (blason !== null) {
    ctx.drawImage(blason, CENTER_X - BLASON_SIZE / 2, BLASON_TOP, BLASON_SIZE, BLASON_SIZE);
  }

  paintName(ctx, tokens, card.nom);
  paintRarityLabel(ctx, tokens, card.rarity);
  paintPlateFooter(ctx, tokens, card);
}

// ---------------------------------------------------------------------------
// Sous la planche, et l'orchestration.
// ---------------------------------------------------------------------------

function displayPseudo(pseudo: string | null): string | null {
  const trimmed = pseudo?.trim() ?? '';
  if (trimmed.length === 0 || trimmed.includes('@')) return null;
  return trimmed;
}

function paintUnderPlate(
  ctx: CanvasRenderingContext2D,
  tokens: ShareTokens,
  pseudo: string | null,
): void {
  const author = displayPseudo(pseudo);
  if (author !== null) {
    drawText(
      ctx,
      `Collection de ${author}`,
      CENTER_X,
      COLLECTION_BASELINE,
      bodyFont(500, 30),
      withAlpha(tokens.vellum, 0.82),
      'center',
    );
  }

  drawText(
    ctx,
    CARD_DETAIL.shareInvitationLine,
    CENTER_X,
    INVITATION_BASELINE,
    bodyFont(400, 24),
    withAlpha(tokens.vellum, 0.6),
    'center',
  );
}

/**
 * Compose l'image 1080 × 1350 dans un canvas hors écran. Le
 * `devicePixelRatio` est ignoré : la sortie est exactement la constante
 * partagée, jamais une image deux fois plus grande sur un écran dense.
 */
async function composeCardShareImage(card: CardShareCard): Promise<Blob> {
  const tokens = readShareTokens();
  await loadShareFonts();

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Le navigateur ne fournit pas de contexte de dessin.');

  const blason = card.blasonUrl === null ? null : await loadBlason(card.blasonUrl);

  paintBackdrop(ctx, tokens);
  paintFrame(ctx, tokens);
  paintBrand(ctx, tokens);
  paintPlate(ctx, tokens, card, blason);
  paintUnderPlate(ctx, tokens, card.ownerPseudo);

  return canvasToBlob(canvas, CARD_SHARE_MIME);
}

function cardShareFacts(card: CardShareCard): CardShareFacts {
  return {
    nom: card.nom,
    categoryLabel: CATEGORY_META[card.category].label,
    rarity: card.rarity,
    score: card.score,
  };
}

/**
 * Compose l'image, la remet au partage natif, et retombe sur le téléchargement
 * plus la copie du texte quand le navigateur ne sait pas partager un fichier.
 *
 * `url` est choisie par l'appelant — le lien de parrainage du joueur, ou
 * l'origine publique en repli : le module ne décide jamais de la destination.
 *
 * Ne lève jamais : une composition impossible rend `error`, que l'appelant
 * annonce. Une annulation ne produit aucune mesure — ce n'est pas un partage.
 */
export async function shareCardImage(card: CardShareCard, url: string): Promise<CardShareOutcome> {
  let blob: Blob;
  try {
    blob = await composeCardShareImage(card);
  } catch {
    return 'error';
  }

  const filename = cardShareFileName(card.nom);
  const file = new File([blob], filename, { type: CARD_SHARE_MIME });
  const text = cardShareInvitation(cardShareFacts(card), url);

  const outcome = await shareImage(file, text, CARD_DETAIL.shareTitle, url);
  if (outcome === 'shared') {
    trackCardShare(true);
    return 'shared';
  }
  if (outcome === 'cancelled') return 'cancelled';

  const copied = await copyShareText(shareTextWithUrl(text, url));
  downloadImage(blob, filename);
  trackCardShare(false);
  return copied ? 'fallback-copied' : 'fallback';
}
