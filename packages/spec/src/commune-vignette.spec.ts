import { describe, expect, it } from 'bun:test';
import { communeVignette } from '../../../apps/web/src/lib/commune-vignette';

// La vue communale est une fonction pure du code INSEE : déterministe, sans
// aléatoire au rendu, et deux communes différentes ne produisent jamais la même
// silhouette (§7.2).

describe('vignette — la vue communale est déterministe depuis le code INSEE', () => {
  it('produit des crêtes et une silhouette non vides', () => {
    const lyon = communeVignette('69123');

    expect(lyon.ridges.length).toBeGreaterThan(0);
    expect(lyon.roofline.length).toBeGreaterThan(0);
  });

  it('distingue deux communes différentes', () => {
    const lyon = communeVignette('69123');
    const rennes = communeVignette('35238');

    // Deux communes différentes ne produisent jamais la même vue (§7.2).
    expect(lyon.ridges).not.toBe(rennes.ridges);
    expect(lyon.roofline).not.toBe(rennes.roofline);
  });

  it('redonne exactement la même vue pour un même code', () => {
    const lyon = communeVignette('69123');
    const rennes = communeVignette('35238');

    // Aucun aléatoire au rendu : le même code redonne exactement la même vue.
    expect(communeVignette('69123')).toEqual(lyon);
    expect(communeVignette('35238')).toEqual(rennes);
  });
});
