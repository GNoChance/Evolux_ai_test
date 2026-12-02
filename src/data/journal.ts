/**
 * Journal des mouvements de stock.
 * `appliquerMouvement` est la SEULE fonction qui modifie `Produit.quantite` : elle écrit aussi
 * le mouvement correspondant, dans la même transaction. Le stock ne descend jamais sous 0.
 */
import type { CategoriePerte, Id, MouvementStock, Produit, TypeMouvement } from './schemas';

/** Ce dont on a besoin d'une transaction IndexedDB (produits + mouvements, en écriture). */
export interface TxJournal {
  objectStore(nom: 'produits'): { get(id: string): Promise<Produit | undefined>; put(p: Produit): Promise<unknown> };
  objectStore(nom: 'mouvements'): { put(m: MouvementStock): Promise<unknown> };
}

export interface DemandeMouvement {
  produitId: Id;
  type: Exclude<TypeMouvement, 'initial'>;
  /** Variation souhaitée (signée). Ramenée à ce que le stock permet (jamais sous 0). */
  delta: number;
  date: Date;
  motif?: string;
  refId?: Id;
  categoriePerte?: CategoriePerte;
  perdu?: number;
  /** Champs du produit à mettre à jour en même temps (ex. date de comptage). */
  majProduit?: Partial<Produit>;
}

export const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;

let sequence = 0;
/** Identifiant triable : ordre d'écriture conservé même à la même milliseconde. */
function idMouvement(): Id {
  sequence = (sequence + 1) % 1_000_000;
  return `mv-${String(Date.now()).padStart(14, '0')}-${String(sequence).padStart(6, '0')}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function appliquerMouvement(tx: TxJournal, d: DemandeMouvement): Promise<MouvementStock> {
  const produits = tx.objectStore('produits');
  const p = await produits.get(d.produitId);
  if (!p) throw new Error('Produit introuvable');
  const avant = p.quantite;
  const apres = Math.max(0, arrondi3(avant + d.delta));
  const m: MouvementStock = {
    id: idMouvement(),
    produitId: p.id,
    type: d.type,
    quantite: arrondi3(apres - avant),
    avant,
    apres,
    date: d.date.toISOString(),
    coutUnitaire: p.prixAchat,
    ...(d.motif && { motif: d.motif }),
    ...(d.refId && { refId: d.refId }),
    ...(d.categoriePerte && { categoriePerte: d.categoriePerte }),
    ...(d.perdu !== undefined && { perdu: d.perdu }),
  };
  await produits.put({ ...p, ...d.majProduit, quantite: apres });
  await tx.objectStore('mouvements').put(m);
  return m;
}
