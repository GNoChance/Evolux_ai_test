import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Creneau, Employe, Livraison, PointControle, Pointage, Produit, Releve, VenteJour } from './schemas';
import { genererDemo, genererVentes } from './seed';

interface EvoluxDB extends DBSchema {
  produits: { key: string; value: Produit };
  employes: { key: string; value: Employe };
  creneaux: { key: string; value: Creneau; indexes: { jour: string } };
  pointages: { key: string; value: Pointage; indexes: { jour: string } };
  livraisons: { key: string; value: Livraison; indexes: { jour: string } };
  points: { key: string; value: PointControle };
  releves: { key: string; value: Releve; indexes: { jour: string } };
  ventes: { key: string; value: VenteJour };
  meta: { key: string; value: { cle: string; valeur: string } };
}

export type Magasin = Exclude<keyof EvoluxDB, 'meta'>;
export type DB = IDBPDatabase<EvoluxDB>;

let dbPromise: Promise<DB> | null = null;

export function ouvrirDB(nom = 'evolux'): Promise<DB> {
  dbPromise ??= openDB<EvoluxDB>(nom, 1, {
    upgrade(db) {
      db.createObjectStore('produits', { keyPath: 'id' });
      db.createObjectStore('employes', { keyPath: 'id' });
      db.createObjectStore('creneaux', { keyPath: 'id' }).createIndex('jour', 'jour');
      db.createObjectStore('pointages', { keyPath: 'id' }).createIndex('jour', 'jour');
      db.createObjectStore('livraisons', { keyPath: 'id' }).createIndex('jour', 'jour');
      db.createObjectStore('points', { keyPath: 'id' });
      db.createObjectStore('releves', { keyPath: 'id' }).createIndex('jour', 'jour');
      db.createObjectStore('ventes', { keyPath: 'jour' });
      db.createObjectStore('meta', { keyPath: 'cle' });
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
  if (deja) return completerVentes(db);
  const demo = genererDemo(new Date());
  const tx = db.transaction(['produits', 'employes', 'creneaux', 'pointages', 'livraisons', 'points', 'releves', 'ventes', 'meta'], 'readwrite');
  await Promise.all([
    ...demo.produits.map((x) => tx.objectStore('produits').put(x)),
    ...demo.employes.map((x) => tx.objectStore('employes').put(x)),
    ...demo.creneaux.map((x) => tx.objectStore('creneaux').put(x)),
    ...demo.pointages.map((x) => tx.objectStore('pointages').put(x)),
    ...demo.livraisons.map((x) => tx.objectStore('livraisons').put(x)),
    ...demo.points.map((x) => tx.objectStore('points').put(x)),
    ...demo.releves.map((x) => tx.objectStore('releves').put(x)),
    ...demo.ventes.map((x) => tx.objectStore('ventes').put(x)),
    tx.objectStore('meta').put({ cle: 'amorce', valeur: new Date().toISOString() }),
    tx.objectStore('meta').put({ cle: 'ventes-v2', valeur: new Date().toISOString() }),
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

/** Pour les tests. */
export function reinitialiserConnexion() {
  dbPromise = null;
}
