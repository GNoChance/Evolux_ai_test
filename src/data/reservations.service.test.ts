import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { couvertsReserves, creneauxDuService, REGLES } from './reservations';
import { ajouterJours } from './rules';
import { genererReservations } from './seed';

describe('migration v1 → v2', () => {
  it('garde les données existantes et ajoute des réservations de démo', async () => {
    const nom = `migr-${Math.random().toString(36).slice(2)}`;
    const v1 = await openDB(nom, 1, {
      upgrade(db) {
        for (const m of ['produits', 'employes', 'points']) db.createObjectStore(m, { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'cle' });
        for (const m of ['creneaux', 'pointages', 'livraisons', 'releves']) db.createObjectStore(m, { keyPath: 'id' }).createIndex('jour', 'jour');
        db.createObjectStore('ventes', { keyPath: 'jour' });
      },
    });
    await v1.put('meta', { cle: 'amorce', valeur: 'x' });
    await v1.put('meta', { cle: 'ventes-v2', valeur: 'x' });
    await v1.put('produits', { id: 'p-test', nom: 'Test', zone: 'sec', unite: 'kg', quantite: 7, seuil: 1, prixAchat: 1 });
    v1.close();
    reinitialiserConnexion();
    const db = await ouvrirDB(nom);
    expect((await db.get('produits', 'p-test'))?.quantite).toBe(7);
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
  });

  it('une base neuve contient des réservations de démo', async () => {
    reinitialiserConnexion();
    const db = await ouvrirDB(`neuve-${Math.random().toString(36).slice(2)}`);
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
  });
});

describe('genererReservations', () => {
  it('reste sous 70 % de la capacité, déjà vues, créneaux valides', () => {
    const rs = genererReservations(new Date(2026, 11, 4, 10, 0));
    expect(rs.length).toBeGreaterThan(20);
    for (const service of ['midi', 'soir'] as const) {
      for (let i = 0; i < 7; i++) {
        const jour = ajouterJours('2026-12-04', i);
        expect(couvertsReserves(rs, jour, service)).toBeLessThanOrEqual(REGLES.services[service].capacite * 0.7);
      }
    }
    expect(rs.every((r) => r.vueLe && creneauxDuService(r.service).includes(r.heure))).toBe(true);
  });
  it('les réservations déjà passées aujourd’hui sont marquées venues', () => {
    const rs = genererReservations(new Date(2026, 11, 4, 15, 0));
    const midi = rs.filter((r) => r.jour === '2026-12-04' && r.service === 'midi');
    expect(midi.length).toBeGreaterThan(0);
    expect(midi.every((r) => r.statut === 'venue')).toBe(true);
  });
});
