/**
 * Le partage d'une image : le chemin progressif du navigateur, sans dépendance.
 *
 * `navigator.share` avec fichier n'existe que sur certains navigateurs ; le
 * repli téléchargement + copie du texte est le comportement normal ailleurs.
 * Aucun de ces helpers ne lève : un partage refusé ou une copie impossible est
 * un état rendu à l'appelant, jamais une erreur affichée.
 */

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported';

export function canShareImage(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] }) === true;
  } catch {
    return false;
  }
}

export async function shareImage(file: File, text: string, title: string): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  if (!canShareImage(file)) return 'unsupported';

  try {
    await navigator.share({ files: [file], text, title });
    return 'shared';
  } catch (error) {
    // Un `AbortError` est une annulation du joueur : ce n'est pas un échec.
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}

export function downloadImage(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Le clic est synchrone, la révocation ne doit pas couper le téléchargement
  // avant que le navigateur ait lu le blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function copyShareText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || navigator.clipboard === undefined) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
