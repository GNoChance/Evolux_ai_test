import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Creneau, Employe, Livraison, PointControle, Pointage, Produit, Releve, Reservation, VenteJour } from './schemas';
import { genererDemo, genererReservations, genererVentes } from './seed';

interface EvoluxDB extends DBSchema {
  produits: { key: string; value: Produit };
  employes: { key: string; value: Employe };
  creneaux: { key: string; value: Creneau; indexes: { jour: string } };
  pointages: { key: string; value: Pointage; indexes: { jour: string } };
  livraisons: { key: string; value: Livraison; indexes: { jour: string } };
  points: { key: string; value: PointControle };
  releves: { key: string; value: Releve; indexes: { jour: string } };
  ventes: { key: string; value: VenteJour };
  reservations: { key: string; value: Reservation; indexes: { jour: string } };
  meta: { key: string; value: { cle: string; valeur: string } };
}

export type Magasin = Exclude<keyof EvoluxDB, 'meta'>;
export type DB = IDBPDatabase<EvoluxDB>;

const VERSION = 2;
let dbPromise: Promise<DB> | null = null;

// ─── Montée de version bloquée par un autre onglet resté sur l'ancienne version ───
const bloquee = new EventTarget();
export const surBaseBloquee = (fn: () => void) => {
  bloquee.addEventListener('bloquee', fn);
  return () => bloquee.removeEventListener('bloquee', fn);
};

export function ouvrirDB(nom = 'evolux'): Promise<DB> {
  dbPromise ??= openDB<EvoluxDB>(nom, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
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
      if (oldVersion < 2) {
        db.createObjectStore('reservations', { keyPath: 'id' }).createIndex('jour', 'jour');
      }
    },
    blocked() {
      bloquee.dispatchEvent(new Event('bloquee'));
    },
    blocking(_actuelle, _demandee, event) {
      // Une version plus récente s'ouvre ailleurs : on lâche la base et on se recharge pour la suivre.
      (event.target as IDBDatabase).close();
      if (typeof location !== 'undefined') location.reload();
    },
  }).then(async (db) => {
    await amorcer(db);
    return db;
  });
  return dbPromise;
}

/** Remplit la base de démonstration au premier lancement (une seule fois). */
async function amorcer(db: DB) {
  const deja = await db.get('meta', 'amorce');
  if (deja) {
    await completerVentes(db);
    await completerReservations(db);
    return;
  }
  const demo = genererDemo(new Date());
  const tx = db.transaction(['produits', 'employes', 'creneaux', 'pointages', 'livraisons', 'points', 'releves', 'ventes', 'reservations', 'meta'], 'readwrite');
  const maintenant = new Date().toISOString();
  await Promise.all([
    ...demo.produits.map((x) => tx.objectStore('produits').put(x)),
    ...demo.employes.map((x) => tx.objectStore('employes').put(x)),
    ...demo.creneaux.map((x) => tx.objectStore('creneaux').put(x)),
    ...demo.pointages.map((x) => tx.objectStore('pointages').put(x)),
    ...demo.livraisons.map((x) => tx.objectStore('livraisons').put(x)),
    ...demo.points.map((x) => tx.objectStore('points').put(x)),
    ...demo.releves.map((x) => tx.objectStore('releves').put(x)),
    ...demo.ventes.map((x) => tx.objectStore('ventes').put(x)),
    ...demo.reservations.map((x) => tx.objectStore('reservations').put(x)),
    tx.objectStore('meta').put({ cle: 'amorce', valeur: maintenant }),
    tx.objectStore('meta').put({ cle: 'ventes-v2', valeur: maintenant }),
    tx.objectStore('meta').put({ cle: 'reservations-v1', valeur: maintenant }),
  ]);
  await tx.done;
}

/**
 * Bases créées avant la page Chiffres : elles n'avaient que 14 jours de ventes sans détail.
 * On ajoute l'historique de démo et le détail midi/soir, sans écraser une saisie manuelle.
 */
async function completerVentes(db: DB) {
  if (await db.get('meta', 'ventes-v2')) return;
  const tx = db.transaction(['ventes', 'meta'], 'readwrite');
  const magasin = tx.objectStore('ventes');
  for (const v of genererVentes(new Date())) {
    const existante = await magasin.get(v.jour);
    if (!existante?.saisiLe) await magasin.put(v);
  }
  await tx.objectStore('meta').put({ cle: 'ventes-v2', valeur: new Date().toISOString() });
  await tx.done;
}

/** Bases créées avant les réservations : on ajoute les réservations de démo, une seule fois. */
async function completerReservations(db: DB) {
  if (await db.get('meta', 'reservations-v1')) return;
  const tx = db.transaction(['reservations', 'meta'], 'readwrite');
  await Promise.all([
    ...genererReservations(new Date()).map((r) => tx.objectStore('reservations').put(r)),
    tx.objectStore('meta').put({ cle: 'reservations-v1', valeur: new Date().toISOString() }),
  ]);
  await tx.done;
}

/** Pour les tests. */
export function reinitialiserConnexion() {
  dbPromise = null;
}
