import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Article, Commande, Creneau, Employe, Livraison, MouvementStock, PointControle, Pointage, Produit, Releve, Reservation, TableSalle, VenteJour } from './schemas';
import { FOURNISSEUR_A_DEFINIR } from './schemas';
import { DUREE_TABLE_MIN } from './plan';
import { dateDe } from './rules';
import { genererCarte, genererDemo, genererHistorique, genererReservations, genererTables, genererVentes, rattacherDemo } from './seed';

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
  /** Notes de l'équipe sur un client (allergies, préférences), par téléphone normalisé. */
  clients: { key: string; value: { telephone: string; notes: string; majLe: string; retraitLe?: string } };
  articles: { key: string; value: Article };
  tables: { key: string; value: TableSalle };
  commandes: { key: string; value: Commande };
  mouvements: { key: string; value: MouvementStock; indexes: { produitId: string; date: string } };
  meta: { key: string; value: { cle: string; valeur: string } };
}

export type Magasin = Exclude<keyof EvoluxDB, 'meta'>;
export type DB = IDBPDatabase<EvoluxDB>;

/**
 * v1 socle · v2 réservations · v3 prise de commande · v4 journal de stock · v5 notes clients.
 * Les réservations (en production en v2) et la prise de commande (branche à part, en v2-v3)
 * ont été écrites en parallèle : un navigateur peut arriver de l'une ou l'autre.
 */
const VERSION = 5;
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
      if (oldVersion < 1) creerStoresV1(db);
      // Pas de « if (oldVersion < N) » ici : une base v2 ou v3 peut venir de l'une ou l'autre branche.
      // On crée chaque table qui manque, ce qui couvre tous les chemins.
      const manque = (nom: 'reservations' | 'articles' | 'tables' | 'commandes' | 'mouvements' | 'clients') => !db.objectStoreNames.contains(nom);
      if (manque('reservations')) db.createObjectStore('reservations', { keyPath: 'id' }).createIndex('jour', 'jour');
      if (manque('articles')) db.createObjectStore('articles', { keyPath: 'id' });
      if (manque('tables')) db.createObjectStore('tables', { keyPath: 'id' });
      if (manque('commandes')) db.createObjectStore('commandes', { keyPath: 'id' });
      if (manque('clients')) db.createObjectStore('clients', { keyPath: 'telephone' });
      if (manque('mouvements')) {
        const m = db.createObjectStore('mouvements', { keyPath: 'id' });
        m.createIndex('produitId', 'produitId');
        m.createIndex('date', 'date');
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
  await completerReservations(db);
  await completerHistorique(db);
  await convertirStatuts(db);
  await completerCommande(db);
  await completerStock(db);
  await completerTva(db);
}

async function premierAmorcage(db: DB) {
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
    tx.objectStore('meta').put({ cle: 'historique-v1', valeur: maintenant }),
    tx.objectStore('meta').put({ cle: 'statuts-v2', valeur: maintenant }),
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

/** Bases créées avant les fiches clients : on ajoute 4 semaines d'historique de démo, sans toucher à l'existant. */
async function completerHistorique(db: DB) {
  if (await db.get('meta', 'historique-v1')) return;
  const tx = db.transaction(['reservations', 'meta'], 'readwrite');
  const magasin = tx.objectStore('reservations');
  for (const r of genererHistorique(new Date())) if (!(await magasin.get(r.id))) await magasin.put(r);
  // Les réservations de démo d'avant avaient chacune leur numéro : on les rattache aux clients de démo.
  for (const r of await magasin.getAll()) {
    const rattachee = rattacherDemo(r);
    if (rattachee) await magasin.put(rattachee);
  }
  await tx.objectStore('meta').put({ cle: 'historique-v1', valeur: new Date().toISOString() });
  await tx.done;
}

/**
 * Bases d'avant le lot 1 : statuts « venue » / « no-show » et une seule table par réservation.
 * venue → terminée (datée de la fin prévue du repas), no-show → absente, tableId → tableIds. Une seule fois.
 */
async function convertirStatuts(db: DB) {
  if (await db.get('meta', 'statuts-v2')) return;
  const tx = db.transaction(['reservations', 'meta'], 'readwrite');
  const magasin = tx.objectStore('reservations');
  for (const ancienne of await magasin.getAll()) {
    const { tableId, ...r } = ancienne as Reservation & { tableId?: string; statut: string };
    const statut = r.statut as string;
    if (statut !== 'venue' && statut !== 'no-show' && !tableId) continue;
    const convertie: Reservation = { ...r, ...(tableId && !r.tableIds ? { tableIds: [tableId] } : {}) };
    if (statut === 'venue') Object.assign(convertie, { statut: 'terminee', termineeLe: new Date(dateDe(r.jour, r.heure).getTime() + DUREE_TABLE_MIN * 60_000).toISOString() });
    if (statut === 'no-show') convertie.statut = 'absente';
    await magasin.put(convertie);
  }
  await tx.objectStore('meta').put({ cle: 'statuts-v2', valeur: new Date().toISOString() });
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
