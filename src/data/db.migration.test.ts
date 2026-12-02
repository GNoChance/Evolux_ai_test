import 'fake-indexeddb/auto';
import { openDB, type IDBPDatabase } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';

/** Toutes les tables attendues après la fusion réservations + prise de commande. */
const TOUTES = ['articles', 'clients', 'commandes', 'creneaux', 'employes', 'livraisons', 'meta', 'mouvements', 'pointages', 'points', 'produits', 'releves', 'reservations', 'tables', 'ventes'];

const PRODUIT = { id: 'p-test', nom: 'Test', zone: 'sec', unite: 'kg', quantite: 7, seuil: 1, prixAchat: 1 };

function tablesV1(db: IDBPDatabase) {
  db.createObjectStore('produits', { keyPath: 'id' });
  db.createObjectStore('employes', { keyPath: 'id' });
  db.createObjectStore('creneaux', { keyPath: 'id' }).createIndex('jour', 'jour');
  db.createObjectStore('pointages', { keyPath: 'id' }).createIndex('jour', 'jour');
  db.createObjectStore('livraisons', { keyPath: 'id' }).createIndex('jour', 'jour');
  db.createObjectStore('points', { keyPath: 'id' });
  db.createObjectStore('releves', { keyPath: 'id' }).createIndex('jour', 'jour');
  db.createObjectStore('ventes', { keyPath: 'jour' });
  db.createObjectStore('meta', { keyPath: 'cle' });
}

let nom: string;
beforeEach(() => {
  reinitialiserConnexion();
  nom = `migration-${Math.random().toString(36).slice(2)}`;
});

describe('ouverture de la base fusionnée', () => {
  it('base neuve : toutes les tables', async () => {
    const db = await ouvrirDB(nom);
    expect([...db.objectStoreNames].sort()).toEqual(TOUTES);
    db.close();
  });

  it('navigateur resté sur la production (v2 = réservations) : garde ses réservations, gagne la prise de commande', async () => {
    const ancienne = await openDB(nom, 2, {
      upgrade(db) {
        tablesV1(db);
        db.createObjectStore('reservations', { keyPath: 'id' }).createIndex('jour', 'jour');
      },
    });
    for (const cle of ['amorce', 'ventes-v2', 'reservations-v1']) await ancienne.put('meta', { cle, valeur: 'x' });
    await ancienne.put('produits', PRODUIT);
    await ancienne.put('reservations', { id: 'r-garde', jour: '2026-12-04', heure: '20:00' });
    ancienne.close();

    const db = await ouvrirDB(nom);
    expect([...db.objectStoreNames].sort()).toEqual(TOUTES);
    expect(await db.get('reservations', 'r-garde')).toBeDefined();
    expect((await db.getAll('articles')).length).toBeGreaterThan(0);
    expect(await db.get('mouvements', 'mv-initial-p-test')).toBeDefined();
    db.close();
  });

  it('navigateur venu de la branche prise de commande (v3 sans réservations) : gagne les réservations, garde ses commandes', async () => {
    const ancienne = await openDB(nom, 3, {
      upgrade(db) {
        tablesV1(db);
        db.createObjectStore('articles', { keyPath: 'id' });
        db.createObjectStore('tables', { keyPath: 'id' });
        db.createObjectStore('commandes', { keyPath: 'id' });
        const m = db.createObjectStore('mouvements', { keyPath: 'id' });
        m.createIndex('produitId', 'produitId');
        m.createIndex('date', 'date');
      },
    });
    for (const cle of ['amorce', 'ventes-v2', 'commande-v1', 'stock-v1', 'tva-v1']) await ancienne.put('meta', { cle, valeur: 'x' });
    await ancienne.put('commandes', { id: 'c-garde' });
    ancienne.close();

    const db = await ouvrirDB(nom);
    expect([...db.objectStoreNames].sort()).toEqual(TOUTES);
    expect(await db.get('commandes', 'c-garde')).toBeDefined();
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    db.close();
  });
});
