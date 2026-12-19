import { describe, expect, it } from 'bun:test';
import {
  bilanPepiteLabel,
  missedTreasureCellLabel,
  STATUS_LABELS,
  TICKET,
} from '../../../apps/web/src/content/tickets';

describe('copy du ticket — aide distances et bilan Pépite', () => {
  it('nomme la fin du ticket « Terminé » et explique l’abandon des cases non ouvertes', () => {
    expect(STATUS_LABELS.EXHAUSTED).toBe('Terminé');
    expect(STATUS_LABELS.EXHAUSTED).not.toContain('Épuisé');
    expect(TICKET.exhaustedTitle).toBe('Ticket terminé');
    expect(TICKET.exhaustedTitle).not.toContain('épuisé');
    expect(TICKET.exhaustedDescription).toContain('rejoignent votre collection');
    expect(TICKET.exhaustedDescription).toContain('cases non ouvertes');
    expect(TICKET.exhaustedDescription).toContain('abandonnées');
  });

  it('décrit l’aide de déduction par distances', () => {
    expect(TICKET.distanceHelpTitle).toBe('Repérer la Pépite');
    expect(TICKET.distanceHelpAriaLabel).toBe('Aide pour repérer la Pépite');
    expect(TICKET.distanceHelpBody).toContain('lignes');
    expect(TICKET.distanceHelpBody).toContain('colonnes');
    expect(TICKET.distanceHelpBody).toContain('0 pas');
    expect(TICKET.distanceHelpExampleLabel).toContain('Pépite');
    expect(TICKET.distanceHelpExampleCaption).toBe('Exemple : 0 = Pépite');
    expect(TICKET.missedTreasureBadge).toBe('Pépite manquée');
  });

  it('formule le bilan Pépite trouvée ou manquée', () => {
    expect(bilanPepiteLabel(false, null)).toBeNull();
    expect(bilanPepiteLabel(true, 5)).toBe('Pépite trouvée en case R6.');
    expect(bilanPepiteLabel(false, 15)).toBe(
      'Pépite manquée : elle se cachait en case R16. Recoupez les distances de vos cases révélées pour la repérer au prochain ticket.',
    );
  });

  it('nomme la case de la Pépite manquée', () => {
    expect(missedTreasureCellLabel(0)).toBe('Case 1 : la Pépite se cachait ici.');
    expect(missedTreasureCellLabel(14)).toBe('Case 15 : la Pépite se cachait ici.');
  });
});
