import { describe, expect, it } from 'vitest';
import { paletteAccent } from './theme';

describe('paletteAccent', () => {
  it('couleur foncée lisible sur blanc : acceptée, avec ses nuances', () => {
    const p = paletteAccent('#1F4E3D');
    expect(p?.prune).toBe('#1f4e3d');
    expect(p?.dark).toMatch(/^#[0-9a-f]{6}$/);
    expect(p?.soft).toMatch(/^#[0-9a-f]{6}$/);
    expect(p?.dark).not.toBe(p?.prune);
  });
  it('format court #rgb accepté', () => {
    expect(paletteAccent('#123')?.prune).toBe('#112233');
  });
  it('couleur trop claire pour un texte blanc : refusée', () => {
    expect(paletteAccent('#F5D90A')).toBeNull();
    expect(paletteAccent('#ffffff')).toBeNull();
  });
  it('valeur invalide ou absente : refusée', () => {
    expect(paletteAccent('red')).toBeNull();
    expect(paletteAccent('#12345')).toBeNull();
    expect(paletteAccent('')).toBeNull();
    expect(paletteAccent(null)).toBeNull();
    expect(paletteAccent('#123456;background:url(x)')).toBeNull();
  });
});
