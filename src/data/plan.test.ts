import { describe, expect, it } from 'vitest';
import { DUREE_TABLE_MIN, conflitsDuJour, etatTable, occupe, tablesPour } from './plan';
import type { Reservation, TableSalle } from './schemas';

let n = 0;
const r = (p: Partial<Reservation> = {}): Reservation => ({
  id: `r${++n}`,
  jour: '2026-12-04',
  heure: '19:00',
  service: 'soir',
  personnes: 2,
  nom: 'Martin',
  telephone: '0612345678',
  statut: 'confirmee',
  origine: 'telephone',
  creeeLe: '2026-12-01T10:00:00.000Z',
  ...p,
});
const tables: TableSalle[] = [
  { id: 't-1', nom: 'Table 1', places: 2 },
  { id: 't-3', nom: 'Table 3', places: 4 },
  { id: 't-4', nom: 'Table 4', places: 4 },
  { id: 't-6', nom: 'Table 6', places: 6 },
  { id: 't-10', nom: 'Table 10', places: 2 },
];

describe('occupe', () => {
  it('une table est prise 1 h 45 à partir de l’heure de la réservation', () => {
    expect(DUREE_TABLE_MIN).toBe(105);
    const resa = r({ heure: '19:00' });
    expect(occupe(resa, '19:00')).toBe(true);
    expect(occupe(resa, '20:30')).toBe(true);
    expect(occupe(resa, '20:45')).toBe(false);
    expect(occupe(resa, '18:30')).toBe(false);
  });
});

describe('etatTable', () => {
  it('libre, réservée, ou en conflit quand deux réservations s’y chevauchent', () => {
    const rs = [r({ tableIds: ['t-3'], heure: '19:00', nom: 'Gauthier' }), r({ tableIds: ['t-6'], heure: '19:30' }), r({ tableIds: ['t-6'], heure: '20:00' })];
    expect(etatTable(tables[0]!, rs, '2026-12-04', '20:00')).toEqual({ etat: 'libre', reservations: [] });
    expect(etatTable(tables[1]!, rs, '2026-12-04', '20:00')).toMatchObject({ etat: 'reservee', reservations: [{ nom: 'Gauthier' }] });
    expect(etatTable(tables[3]!, rs, '2026-12-04', '20:00').etat).toBe('conflit');
  });
  it('les réservations annulées ou no-show libèrent la table ; un autre jour ne compte pas', () => {
    const rs = [r({ tableIds: ['t-3'], statut: 'annulee' }), r({ tableIds: ['t-3'], statut: 'absente' }), r({ tableIds: ['t-3'], jour: '2026-12-05' })];
    expect(etatTable(tables[1]!, rs, '2026-12-04', '19:00').etat).toBe('libre');
  });
});

describe('tablesPour', () => {
  it('seulement les tables assez grandes et libres sur toute la durée, les plus petites d’abord', () => {
    const resa = r({ id: 'nouvelle', heure: '20:00', personnes: 3 });
    const rs = [resa, r({ tableIds: ['t-3'], heure: '21:30' }), r({ tableIds: ['t-4'], heure: '18:15' }), r({ tableIds: ['t-6'], heure: '22:00' })];
    // t-3 : 21:30 chevauche 20:00–21:45 → prise ; t-4 : 18:15–20:00 se termine pile à 20:00 → libre.
    expect(tablesPour(resa, tables, rs).map((t) => t.id)).toEqual(['t-4', 't-6']);
  });
  it('sa propre table reste proposée (on peut la garder)', () => {
    const resa = r({ id: 'placee', tableIds: ['t-3'], personnes: 4 });
    expect(tablesPour(resa, tables, [resa]).map((t) => t.id)).toEqual(['t-3', 't-4', 't-6']);
  });
  it('tri par places puis par numéro (Table 10 après Table 1)', () => {
    expect(tablesPour(r({ personnes: 1 }), tables, []).map((t) => t.id)).toEqual(['t-1', 't-10', 't-3', 't-4', 't-6']);
  });
});

describe('conflitsDuJour', () => {
  it('les réservations qui se chevauchent sur une même table', () => {
    const a = r({ tableIds: ['t-6'], heure: '19:30' });
    const b = r({ tableIds: ['t-6'], heure: '20:00' });
    const c = r({ tableIds: ['t-6'], heure: '21:30' });
    const d = r({ tableIds: ['t-3'], heure: '20:00' });
    expect([...conflitsDuJour([a, b, c, d])].sort()).toEqual([a.id, b.id, c.id].sort());
  });
});
