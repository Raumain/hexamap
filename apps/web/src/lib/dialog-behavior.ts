/**
 * Le comportement partagé des dialogues modaux : liste des éléments focusables,
 * calcul du déplacement de Tab, pile des dialogues ouverts et verrou de
 * défilement du corps compté par détenteurs.
 *
 * Le module ne touche au DOM qu'à l'appel : l'import reste sûr hors navigateur,
 * et les helpers purs — `planTabMove`, `createDialogStack`,
 * `createBodyScrollLock` — se testent sans environnement de rendu.
 */

/** Éléments qui peuvent recevoir le focus au clavier dans un conteneur. */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Ce que Tab ou Shift+Tab doit faire du focus dans un piège de dialogue. */
export type TabPlan = 'native' | 'focus-first' | 'focus-last' | 'focus-dialog';

/**
 * Décide du déplacement du focus à la tabulation.
 *
 * - `native` : le navigateur continue vers l'élément suivant ou précédent ;
 * - `focus-first` / `focus-last` : le focus boucle au bord du dialogue, ou y
 *   entre s'il se trouvait dehors (`activeIndex < 0`) ;
 * - `focus-dialog` : aucun élément focusable, le focus se replie sur le
 *   panneau lui-même.
 */
export function planTabMove(activeIndex: number, count: number, shiftKey: boolean): TabPlan {
  if (count === 0) return 'focus-dialog';
  if (activeIndex < 0) return shiftKey ? 'focus-last' : 'focus-first';
  if (shiftKey) return activeIndex === 0 ? 'focus-last' : 'native';
  return activeIndex === count - 1 ? 'focus-first' : 'native';
}

/** Les éléments réellement focusables et visibles d'un conteneur, dans l'ordre du DOM. */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.getAttribute('aria-hidden') !== 'true' &&
      !element.matches(':disabled') &&
      element.getAttribute('tabindex') !== '-1' &&
      !element.hidden &&
      element.getClientRects().length > 0,
  );
}

/** Première cible focusable de la salle principale, pour rendre le focus sans déclencheur. */
export function findFallbackFocusInMain(doc: Document = document): HTMLElement | null {
  const main = doc.querySelector<HTMLElement>('main');
  if (!main) return null;
  return getFocusableElements(main)[0] ?? null;
}

/** La pile des dialogues ouverts : seul le dernier monté capte Échap et Tab. */
export interface DialogStack {
  push(token: symbol): void;
  remove(token: symbol): void;
  isTop(token: symbol): boolean;
}

export function createDialogStack(): DialogStack {
  const tokens: symbol[] = [];
  return {
    push(token) {
      tokens.push(token);
    },
    remove(token) {
      const index = tokens.indexOf(token);
      if (index !== -1) tokens.splice(index, 1);
    },
    isTop(token) {
      return tokens.length > 0 && tokens[tokens.length - 1] === token;
    },
  };
}

export const dialogStack = createDialogStack();

/** Ce dont le verrou a besoin : le style du corps du document. */
export interface BodyStyleTarget {
  style: { overflow: string };
}

/** Un verrou de défilement qui compte ses détenteurs. */
export interface BodyScrollLock {
  acquire(): () => void;
}

/**
 * Un verrou `overflow: hidden` partagé par comptage : deux feuilles empilées ne
 * se rendent pas mutuellement le défilement du corps au démontage de la
 * première. La valeur d'origine n'est restaurée qu'au dernier départ.
 */
export function createBodyScrollLock(body: BodyStyleTarget): BodyScrollLock {
  let holders = 0;
  let previousOverflow = '';
  return {
    acquire() {
      if (holders === 0) {
        previousOverflow = body.style.overflow;
        body.style.overflow = 'hidden';
      }
      holders += 1;

      let released = false;
      return () => {
        if (released) return;
        released = true;
        holders -= 1;
        if (holders === 0) body.style.overflow = previousOverflow;
      };
    },
  };
}

// Un verrou par corps de document : un body recréé (tests à documents
// successifs) obtient le sien, tandis qu'un même body partage le même comptage.
const bodyScrollLocks = new WeakMap<BodyStyleTarget, BodyScrollLock>();

/** Acquiert le verrou de défilement de `document.body`, créé à la première demande pour ce corps. */
export function acquireBodyScrollLock(): () => void {
  const body = document.body;
  let lock = bodyScrollLocks.get(body);
  if (!lock) {
    lock = createBodyScrollLock(body);
    bodyScrollLocks.set(body, lock);
  }
  return lock.acquire();
}
