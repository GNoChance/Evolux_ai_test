import { describe, expect, it } from 'vitest';
import {
  alertesStock, arrondiCommande, coutMatiere, fraicheurComptage, margePlat, produitsAEcouler, produitsSousSeuil,
  SEUIL_COUT_MATIERE, suggererCommande, syntheseDesPertes, totalCommandeFournisseur,
} from './rules';
import type { Article, MouvementStock, Produit } from './schemas';

const p = (id: string, extra: Partial<Produit> = {}): Produit => ({ id, nom: id, zone: 'sec', unite: 'kg', quantite: 10, seuil: 4, prixAchat: 2, ...extra });
const MAINT = new Date(2026, 10, 12, 14, 0);

describe('alertes de seuil', () => {
  it('liste ruptures puis produits bas, pas les produits ok', () => {
    const liste = produitsSousSeuil([p('ok'), p('bas', { quantite: 3 }), p('rupture', { quantite: 0 }), p('pile', { quantite: 4 })]);
    expect(liste.map((x) => x.id)).toEqual(['rupture', 'bas']);
  });
});

describe('DLC à écouler', () => {
  it('garde DLC ≤ 2 jours ou dépassée, triée par DLC, ignore le stock vide et les produits sans DLC', () => {
    const l = produitsAEcouler(
      [p('sans'), p('j3', { dlc: '2026-11-15' }), p('j2', { dlc: '2026-11-14' }), p('hier', { dlc: '2026-11-11' }), p('auj', { dlc: '2026-11-12' }), p('vide', { dlc: '2026-11-12', quantite: 0 })],
      '2026-11-12',
    );
    expect(l.map((x) => [x.produit.id, x.jours])).toEqual([['hier', -1], ['auj', 0], ['j2', 2]]);
  });
});

describe('fraîcheur du comptage', () => {
  it('jamais compté', () => {
    expect(fraicheurComptage(p('x'), MAINT)).toEqual({ jours: null, libelle: 'Jamais compté', ancien: true });
  });
  it('compté aujourd\'hui, il y a N jours, et ancien au-delà de 7 jours', () => {
    expect(fraicheurComptage({ compteLe: new Date(2026, 10, 12, 8, 0).toISOString() }, MAINT)).toMatchObject({ jours: 0, libelle: "Compté aujourd'hui", ancien: false });
    expect(fraicheurComptage({ compteLe: new Date(2026, 10, 9, 23, 0).toISOString() }, MAINT)).toMatchObject({ jours: 3, libelle: 'Compté il y a 3 j', ancien: false });
    expect(fraicheurComptage({ compteLe: new Date(2026, 10, 5, 9, 0).toISOString() }, MAINT)).toMatchObject({ jours: 7, ancien: false });
    expect(fraicheurComptage({ compteLe: new Date(2026, 10, 4, 9, 0).toISOString() }, MAINT)).toMatchObject({ jours: 8, ancien: true });
  });
  it('alertesStock regroupe les trois alertes, le plus ancien comptage en premier', () => {
    const a = alertesStock(
      [p('frais', { compteLe: MAINT.toISOString() }), p('jamais'), p('vieux', { compteLe: new Date(2026, 9, 1).toISOString(), quantite: 1, dlc: '2026-11-13' })],
      MAINT,
    );
    expect(a.sousSeuil.map((x) => x.id)).toEqual(['vieux']);
    expect(a.aEcouler.map((x) => x.produit.id)).toEqual(['vieux']);
    expect(a.comptageAncien.map((x) => x.produit.id)).toEqual(['jamais', 'vieux']);
  });
});

describe('coût matière et marge', () => {
  const produits = [p('a', { prixAchat: 10 }), p('b', { prixAchat: 0.5 })];
  const plat = (prix: number, recette: Article['recette']): Article => ({ id: 'x', nom: 'x', categorie: 'Plats', prix, poste: 'cuisine', recette });

  it('coût = Σ quantité × prix d\'achat', () => {
    expect(coutMatiere(plat(20, [{ produitId: 'a', quantite: 0.2 }, { produitId: 'b', quantite: 3 }]), produits)).toBe(3.5);
  });
  it('boissons alcoolisées : prix HT sur TVA 20 %', () => {
    const m = margePlat({ ...plat(24, [{ produitId: 'a', quantite: 0.2 }]), tva: 0.2 }, produits); // HT 20, coût 2
    expect(m.prixHT).toBe(20);
    expect(margePlat(plat(24, [{ produitId: 'a', quantite: 0.2 }]), produits).prixHT).toBe(21.82); // défaut 10 %
  });
  it('marge et ratio sur le prix HT (TVA 10 %)', () => {
    const m = margePlat(plat(22, [{ produitId: 'a', quantite: 0.2 }]), produits); // HT 20, coût 2
    expect(m.prixHT).toBe(20);
    expect(m.cout).toBe(2);
    expect(m.marge).toBe(18);
    expect(m.ratio).toBeCloseTo(0.1, 5);
    expect(m.alerte).toBe(false);
    expect(m.incomplet).toBe(false);
  });
  it('alerte au-dessus de 30 % seulement', () => {
    expect(SEUIL_COUT_MATIERE).toBe(0.3);
    expect(margePlat(plat(11, [{ produitId: 'a', quantite: 0.31 }]), produits).alerte).toBe(true); // HT 10, coût 3,10
    expect(margePlat(plat(11, [{ produitId: 'a', quantite: 0.3 }]), produits).alerte).toBe(false); // ratio = 0,30 pile
  });
  it('signale une recette incomplète', () => {
    expect(margePlat(plat(10, []), produits).incomplet).toBe(true);
    expect(margePlat(plat(10, [{ produitId: 'inconnu', quantite: 1 }]), produits).incomplet).toBe(true);
  });
});

describe('suggestion de commande', () => {
  it('arrondis : pièces entières, kg et L à 0,5', () => {
    expect(arrondiCommande(2.1, 'pièce')).toBe(3);
    expect(arrondiCommande(2, 'pièce')).toBe(2);
    expect(arrondiCommande(2.1, 'kg')).toBe(2.5);
    expect(arrondiCommande(2.5, 'L')).toBe(2.5);
    expect(arrondiCommande(2.6, 'L')).toBe(3);
  });

  it('ramène à 2 × seuil, groupe par fournisseur, estime le montant', () => {
    const c = suggererCommande([
      p('creme', { unite: 'L', quantite: 1, seuil: 3, prixAchat: 4, fournisseur: 'Primeur' }), // 6 - 1 = 5
      p('beurre', { quantite: 0.5, seuil: 2, prixAchat: 10, fournisseur: 'Primeur' }), // 4 - 0,5 = 3,5
      p('oeufs', { unite: 'pièce', quantite: 59.5, seuil: 60, prixAchat: 0.3, fournisseur: 'Ferme' }), // 120 - 59,5 = 60,5 -> 61
      p('ok', { fournisseur: 'Ferme' }),
      p('orphelin', { quantite: 0, seuil: 1, prixAchat: 3 }), // 2
    ]);
    expect(c.map((x) => x.fournisseur)).toEqual(['Ferme', 'Primeur', 'Fournisseur à définir']);
    const primeur = c[1]!;
    expect(primeur.lignes.map((l) => [l.produit.id, l.quantite, l.montant])).toEqual([['beurre', 3.5, 35], ['creme', 5, 20]]);
    expect(primeur.total).toBe(55);
    expect(c[0]!.lignes[0]).toMatchObject({ quantite: 61, montant: 18.3 });
    expect(c[2]!.lignes[0]).toMatchObject({ quantite: 2, montant: 6 });
  });

  it('rien à commander si tout est au-dessus du seuil', () => {
    expect(suggererCommande([p('a'), p('b')])).toEqual([]);
  });

  it('total recalculé après modification des quantités', () => {
    expect(totalCommandeFournisseur([{ produit: { prixAchat: 4 }, quantite: 3 }, { produit: { prixAchat: 0.3 }, quantite: 10 }])).toBe(15);
  });
});

describe('synthèse des pertes', () => {
  const mv = (extra: Partial<MouvementStock>): MouvementStock => ({ id: 'm', produitId: 'a', type: 'perte', quantite: -1, avant: 5, apres: 4, date: new Date(2026, 10, 12, 10).toISOString(), coutUnitaire: 10, ...extra });
  const produits = [p('a', { unite: 'kg' }), p('b', { unite: 'pièce' })];

  it('regroupe par motif, valorise au coût du moment, inclut les annulations après préparation', () => {
    const s = syntheseDesPertes(
      [
        mv({ categoriePerte: 'casse', quantite: -1 }),
        mv({ categoriePerte: 'casse', produitId: 'b', quantite: -2, coutUnitaire: 0.5 }),
        mv({ categoriePerte: 'annulation', quantite: 0, perdu: 0.2 }),
        mv({ categoriePerte: 'dlc', quantite: -0.5, date: new Date(2026, 10, 1, 10).toISOString() }), // hors période
        mv({ type: 'vente', quantite: -3 }), // pas une perte
      ],
      produits,
      '2026-11-06',
      '2026-11-12',
    );
    expect(s.lignes.map((l) => [l.categorie, l.euros, l.nb])).toEqual([['casse', 11, 2], ['annulation', 2, 1]]);
    expect(s.lignes[0]!.quantites).toEqual({ kg: 1, pièce: 2 });
    expect(s.lignes[1]!.quantites).toEqual({ kg: 0.2 });
    expect(s.total).toBe(13);
    expect(s.ecart).toEqual({ euros: 0, nb: 0, quantites: {} });
  });

  it('écarts de comptage négatifs à part, hors total ; surplus et ajustements manuels ignorés', () => {
    const s = syntheseDesPertes(
      [
        mv({ categoriePerte: 'casse', quantite: -1 }),
        mv({ type: 'ajustement', motif: 'Comptage', quantite: -0.5 }),
        mv({ type: 'ajustement', motif: 'Comptage', produitId: 'b', quantite: -2, coutUnitaire: 0.5 }),
        mv({ type: 'ajustement', motif: 'Comptage', quantite: 3 }), // surplus
        mv({ type: 'ajustement', motif: 'Ajustement manuel', quantite: -4 }),
        mv({ type: 'ajustement', motif: 'Comptage', quantite: -1, date: new Date(2026, 10, 1, 10).toISOString() }), // hors période
      ],
      produits,
      '2026-11-06',
      '2026-11-12',
    );
    expect(s.ecart).toEqual({ euros: 6, nb: 2, quantites: { kg: 0.5, pièce: 2 } });
    expect(s.total).toBe(10);
    expect(s.lignes).toHaveLength(1);
  });
});
