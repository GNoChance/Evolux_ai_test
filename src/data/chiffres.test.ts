import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { bornesPeriode, decalerPeriode, evolution, pourcent, synthese } from './rules';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { servicesLocaux } from './services';
import { genererVentes } from './seed';

describe('bornesPeriode', () => {
  it('jour : compare au même jour de la semaine précédente', () => {
    const b = bornesPeriode('jour', '2026-11-12', '2026-11-12');
    expect(b).toEqual({ debut: '2026-11-12', fin: '2026-11-12', aDate: '2026-11-12', precedente: { debut: '2026-11-05', fin: '2026-11-05' } });
  });
  it('semaine en cours : lundi → dimanche, comparée à date (jeudi contre jeudi)', () => {
    const b = bornesPeriode('semaine', '2026-11-12', '2026-11-12');
    expect(b.debut).toBe('2026-11-09');
    expect(b.fin).toBe('2026-11-15');
    expect(b.aDate).toBe('2026-11-12');
    expect(b.precedente).toEqual({ debut: '2026-11-02', fin: '2026-11-05' });
  });
  it('semaine passée : comparée en entier', () => {
    const b = bornesPeriode('semaine', '2026-11-04', '2026-11-12');
    expect(b.aDate).toBe('2026-11-08');
    expect(b.precedente).toEqual({ debut: '2026-10-26', fin: '2026-11-01' });
  });
  it('mois en cours : du 1er au 12, comparé au 1er–12 du mois précédent', () => {
    const b = bornesPeriode('mois', '2026-11-12', '2026-11-12');
    expect(b.debut).toBe('2026-11-01');
    expect(b.fin).toBe('2026-11-30');
    expect(b.precedente).toEqual({ debut: '2026-10-01', fin: '2026-10-12' });
  });
  it('mois : ne déborde pas d\'un mois précédent plus court', () => {
    const b = bornesPeriode('mois', '2026-03-31', '2026-03-31');
    expect(b.precedente).toEqual({ debut: '2026-02-01', fin: '2026-02-28' });
  });
});

describe('decalerPeriode', () => {
  it('avance et recule selon la période', () => {
    expect(decalerPeriode('jour', '2026-11-12', -1)).toBe('2026-11-11');
    expect(decalerPeriode('semaine', '2026-11-12', 1)).toBe('2026-11-19');
    expect(decalerPeriode('mois', '2026-01-31', -1)).toBe('2025-12-01');
  });
});

describe('synthese / evolution', () => {
  it('additionne CA, services et couverts, calcule le ticket moyen', () => {
    const s = synthese([
      { montant: 1000, objectif: 1200, midi: 400, soir: 600, couvertsMidi: 15, couvertsSoir: 15 },
      { montant: 500, objectif: 800, midi: 500, soir: 0, couvertsMidi: 20, couvertsSoir: 0 },
    ]);
    expect(s).toMatchObject({ ca: 1500, midi: 900, soir: 600, objectif: 2000, couverts: 50 });
    expect(s.ticketMoyen).toBe(30);
  });
  it('pas de couverts : pas de ticket moyen', () => {
    expect(synthese([{ montant: 0, objectif: 100 }]).ticketMoyen).toBeNull();
  });
  it('évolution relative et format', () => {
    expect(evolution(110, 100)).toBeCloseTo(0.1);
    expect(evolution(5, 0)).toBeNull();
    expect(pourcent(0.123)).toBe('+12 %');
    expect(pourcent(-0.05)).toBe('−5 %');
  });
});

describe('ventes : démo et saisie', () => {
  it('la démo couvre ~13 mois, avec midi + soir = montant', () => {
    const v = genererVentes(new Date(2026, 10, 12, 22, 0));
    expect(v).toHaveLength(400);
    for (const x of v) expect((x.midi ?? 0) + (x.soir ?? 0)).toBe(x.montant);
  });

  it('enregistrer remplace le jour, refuse le futur et les montants négatifs', async () => {
    reinitialiserConnexion();
    const s = servicesLocaux(() => ouvrirDB(`test-ca-${Math.random()}`));
    const maintenant = new Date(2026, 10, 12, 23, 0);
    await s.ventes.enregistrer({ jour: '2026-11-12', midi: 820.5, soir: 1430, couvertsMidi: 31, couvertsSoir: 42 }, maintenant);
    const [v] = await s.ventes.periode('2026-11-12', '2026-11-12');
    expect(v).toMatchObject({ montant: 2250.5, midi: 820.5, soir: 1430, couvertsMidi: 31, couvertsSoir: 42 });
    expect(v?.saisiLe).toBeTruthy();
    await expect(s.ventes.enregistrer({ jour: '2026-11-13', midi: 1, soir: 1, couvertsMidi: 1, couvertsSoir: 1 }, maintenant)).rejects.toThrow();
    await expect(s.ventes.enregistrer({ jour: '2026-11-12', midi: -1, soir: 1, couvertsMidi: 1, couvertsSoir: 1 }, maintenant)).rejects.toThrow();
    reinitialiserConnexion();
  });

  it('periode renvoie un jour par date, même sans vente', async () => {
    reinitialiserConnexion();
    const s = servicesLocaux(() => ouvrirDB(`test-ca-${Math.random()}`));
    const jours = await s.ventes.periode('2030-01-01', '2030-01-07');
    expect(jours.map((j) => j.jour)).toEqual(['2030-01-01', '2030-01-02', '2030-01-03', '2030-01-04', '2030-01-05', '2030-01-06', '2030-01-07']);
    expect(jours.every((j) => j.montant === 0 && j.objectif > 0)).toBe(true);
    reinitialiserConnexion();
  });
});
