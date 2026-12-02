import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Article, Commande, Creneau, Employe, Livraison, MouvementStock, PointControle, Pointage, Produit, Releve, TableSalle, VenteJour } from './schemas';
import { FOURNISSEUR_A_DEFINIR } from './schemas';
import { genererCarte, genererDemo, genererTables, genererVentes } from './seed';

interface EvoluxDB extends DBSchema {
  produits: { key: string; value: Produit };
  employes: { key: string; value: Employe };
  creneaux: { key: string; value: Creneau; indexes: { jour: string } };
  pointages: { key: string; value: Pointage; indexes: { jour: string } };
  livraisons: { key: string; value: Livraison; indexes: { jour: string } };
  points: { key: string; value: PointControle };
  releves: { key: string; value: Releve; indexes: { jour: string } };
  ventes: { key: string; value: VenteJour };
  articles: { key: string; value: Article };
  tables: { key: string; value: TableSalle };
  commandes: { key: string; value: Commande };
  mouvements: { key: string; value: MouvementStock; indexes: { produitId: string; date: string } };
  meta: { key: string; value: { cle: string; valeur: string } };
}

export type Magasin = Exclude<keyof EvoluxDB, 'meta'>;
export type DB = IDBPDatabase<EvoluxDB>;

let dbPromise: Promise<DB> | null = null;

export function ouvrirDB(nom = 'evolux'): Promise<DB> {
  dbPromise ??= openDB<EvoluxDB>(nom, 3, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) creerStoresV1(db);
      if (oldVersion < 2) {
        db.createObjectStore('articles', { keyPath: 'id' });
        db.createObjectStore('tables', { keyPath: 'id' });
        db.createObjectStore('commandes', { keyPath: 'id' });
      }
      if (oldVersion < 3) {
        const m = db.createObjectStore('mouvements', { keyPath: 'id' });
        m.createIndex('produitId', 'produitId');
        m.createIndex('date', 'date');
      }
    },
  }).then(async (db) => {
    await amorcer(db);
    return db;
  });
  return dbPromise;
}

function creerStoresV1(db: IDBPDatabase<EvoluxDB>) {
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

/** Remplit la base de démonstration au premier lancement (une seule fois). */
async function amorcer(db: DB) {
  const deja = await db.get('meta', 'amorce');
  if (!deja) await premierAmorcage(db);
  await completerVentes(db);
  await completerCommande(db);
  await completerStock(db);
  await completerTva(db);
}

async function premierAmorcage(db: DB) {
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

/** Bases créées avant la prise de commande : on ajoute la carte et le plan de salle (sans écraser l'existant). */
async function completerCommande(db: DB) {
  if (await db.get('meta', 'commande-v1')) return;
  const tx = db.transaction(['articles', 'tables', 'meta'], 'readwrite');
  for (const a of genererCarte()) if (!(await tx.objectStore('articles').get(a.id))) await tx.objectStore('articles').put(a);
  for (const t of genererTables()) if (!(await tx.objectStore('tables').get(t.id))) await tx.objectStore('tables').put(t);
  await tx.objectStore('meta').put({ cle: 'commande-v1', valeur: new Date().toISOString() });
  await tx.done;
}

/**
 * Bases créées avant le journal : un mouvement `initial` par produit (le stock du jour devient la
 * référence) et un fournisseur déduit de la dernière livraison qui contenait le produit.
 */
async function completerStock(db: DB) {
  if (await db.get('meta', 'stock-v1')) return;
  const tx = db.transaction(['produits', 'livraisons', 'mouvements', 'meta'], 'readwrite');
  const livraisons = (await tx.objectStore('livraisons').getAll()).sort((a, b) => b.jour.localeCompare(a.jour));
  const maintenant = new Date().toISOString();
  for (const p of await tx.objectStore('produits').getAll()) {
    const fournisseur = p.fournisseur ?? livraisons.find((l) => l.lignes.some((x) => x.produitId === p.id))?.fournisseur ?? FOURNISSEUR_A_DEFINIR;
    if (fournisseur !== p.fournisseur) await tx.objectStore('produits').put({ ...p, fournisseur });
    await tx.objectStore('mouvements').put({
      id: `mv-initial-${p.id}`,
      produitId: p.id,
      type: 'initial',
      quantite: p.quantite,
      avant: 0,
      apres: p.quantite,
      date: maintenant,
      motif: 'Stock initial',
      coutUnitaire: p.prixAchat,
    });
  }
  await tx.objectStore('meta').put({ cle: 'stock-v1', valeur: maintenant });
  await tx.done;
}

/** Bases créées avant la TVA par article : on applique le taux du seed par id (20 % pour l'alcool, 10 % sinon). */
async function completerTva(db: DB) {
  if (await db.get('meta', 'tva-v1')) return;
  const tx = db.transaction(['articles', 'meta'], 'readwrite');
  const seed = new Map(genererCarte().map((a) => [a.id, a.tva]));
  for (const a of await tx.objectStore('articles').getAll()) {
    if (a.tva === undefined) await tx.objectStore('articles').put({ ...a, tva: seed.get(a.id) ?? 0.1 });
  }
  await tx.objectStore('meta').put({ cle: 'tva-v1', valeur: new Date().toISOString() });
  await tx.done;
}
