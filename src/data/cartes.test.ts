import { describe, expect, it } from 'vitest';
import { actionsCarte } from './reservations';
import { paletteAccent } from './theme';
import type { Reservation } from './schemas';

const resa = (p: Partial<Reservation> = {}): Reservation => ({
  id: 'r1', jour: '2026-12-04', heure: '20:00', service: 'soir', personnes: 4, nom: 'Martin',
  telephone: '0612345678', statut: 'confirmee', origine: 'telephone', creeeLe: '2026-12-01T10:00:00.000Z', ...p,
});
const a = (h: number, m: number) => new Date(2026, 11, 4, h, m);

describe('actionsCarte', () => {
  it('confirmée avant l’heure + 15 min : Arrivés, Appeler', () => {
    expect(actionsCarte(resa(), a(19, 0))).toEqual({ principale: 'arrives', secondaire: 'appeler' });
    expect(actionsCarte(resa(), a(20, 14))).toEqual({ principale: 'arrives', secondaire: 'appeler' });
  });
  it('confirmée 15 min après l’heure : Arrivés, No-show', () => {
    expect(actionsCarte(resa(), a(20, 15))).toEqual({ principale: 'arrives', secondaire: 'no-show' });
  });
  it('venue ou no-show : plus de bouton', () => {
    expect(actionsCarte(resa({ statut: 'venue' }), a(21, 0))).toEqual({ principale: null, secondaire: null });
    expect(actionsCarte(resa({ statut: 'no-show' }), a(21, 0))).toEqual({ principale: null, secondaire: null });
  });
  it('annulée : Rétablir', () => {
    expect(actionsCarte(resa({ statut: 'annulee' }), a(19, 0))).toEqual({ principale: 'retablir', secondaire: null });
  });
  it('sans numéro : pas de bouton Appeler', () => {
    expect(actionsCarte(resa({ telephone: '' }), a(19, 0))).toEqual({ principale: 'arrives', secondaire: null });
  });
});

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
