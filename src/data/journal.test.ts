import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { servicesLocaux, type Services } from './services';
import { jourDe } from './rules';
import type { MouvementStock } from './schemas';

let n = 0;
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  s = servicesLocaux(() => ouvrirDB(`jrn-${++n}-${Math.random().toString(36).slice(2)}`));
});

const produit = async (id: string) => (await s.stock.lister()).find((p) => p.id === id)!;
const quantite = async (id: string) => (await produit(id)).quantite;
const mouvements = (id: string) => s.stock.mouvements(id, 50);
/** Mouvements dans l'ordre chronologique, sans le stock initial. */
const apresInitial = async (id: string) => (await mouvements(id)).filter((m) => m.type !== 'initial').reverse();
const NOW = new Date(2026, 10, 12, 12, 0);

describe('migration et amorçage', () => {
  it('écrit un mouvement initial par produit', async () => {
    const produits = await s.stock.lister();
    for (const p of produits) {
      const m = await mouvements(p.id);
      expect(m).toHaveLength(1);
      expect(m[0]).toMatchObject({ type: 'initial', avant: 0, apres: p.quantite, quantite: p.quantite, coutUnitaire: p.prixAchat });
    }
  });

  it("migre une base en version 2 : initial par produit, fournisseur déduit de la dernière livraison, sinon « à définir »", async () => {
    const nom = `v2-${Math.random().toString(36).slice(2)}`;
    const v2 = await openDB(nom, 2, {
      upgrade(db) {
        db.createObjectStore('produits', { keyPath: 'id' });
        db.createObjectStore('livraisons', { keyPath: 'id' }).createIndex('jour', 'jour');
        db.createObjectStore('articles', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'cle' });
      },
    });
    const ancien = { categorie: 'Boissons', prix: 5, poste: 'bar', recette: [] };
    await v2.put('articles', { id: 'a-verre', nom: 'Verre', ...ancien });
    await v2.put('articles', { id: 'a-perso', nom: 'Perso', ...ancien });
    await v2.put('produits', { id: 'p-a', nom: 'A', zone: 'sec', unite: 'kg', quantite: 4, seuil: 2, prixAchat: 3 });
    await v2.put('produits', { id: 'p-b', nom: 'B', zone: 'sec', unite: 'kg', quantite: 0, seuil: 2, prixAchat: 5 });
    const ligne = { produitId: 'p-a', nom: 'A', unite: 'kg', attendu: 1 };
    await v2.put('livraisons', { id: 'l1', fournisseur: 'Ancien', jour: '2026-01-01', heurePrevue: '09:00', statut: 'controlee', lignes: [ligne] });
    await v2.put('livraisons', { id: 'l2', fournisseur: 'Récent', jour: '2026-03-01', heurePrevue: '09:00', statut: 'controlee', lignes: [ligne] });
    for (const cle of ['amorce', 'ventes-v2', 'commande-v1']) await v2.put('meta', { cle, valeur: 'x' });
    v2.close();

    reinitialiserConnexion();
    const svc = servicesLocaux(() => ouvrirDB(nom));
    const produits = await svc.stock.lister();
    expect(produits.find((p) => p.id === 'p-a')!.fournisseur).toBe('Récent');
    expect(produits.find((p) => p.id === 'p-b')!.fournisseur).toBe('Fournisseur à définir');
    const a = await svc.stock.mouvements('p-a');
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ type: 'initial', apres: 4, coutUnitaire: 3 });
    expect(await svc.stock.mouvements('p-b')).toHaveLength(1);
    // Migration TVA : taux du seed par id (vin à 20 %), 10 % pour un article inconnu.
    const articles = await svc.carte.articles();
    expect(articles.find((x) => x.id === 'a-verre')!.tva).toBe(0.2);
    expect(articles.find((x) => x.id === 'a-perso')!.tva).toBe(0.1);
  });
});

describe('commande.envoyer', () => {
  it('écrit un mouvement vente par ingrédient, rattaché à la ligne', async () => {
    const cmd = await s.commande.ouvrir('t-1', 2);
    const l = await s.commande.ajouterLigne(cmd.id, { articleId: 'a-risotto', quantite: 2 });
    await s.commande.envoyer(cmd.id, undefined, NOW);
    const m = (await apresInitial('p-riz'))[0]!;
    expect(m).toMatchObject({ type: 'vente', refId: l.id, avant: 3, date: NOW.toISOString() });
    expect(m.quantite).toBeCloseTo(-0.16, 5);
    expect(m.apres).toBeCloseTo(2.84, 5);
    expect(await quantite('p-riz')).toBeCloseTo(2.84, 5);
  });

  it('ne descend jamais sous 0 et journalise ce qui a vraiment été retiré', async () => {
    await s.stock.ajuster('p-glace', 0.1);
    const cmd = await s.commande.ouvrir('t-1', 2);
    await s.commande.ajouterLigne(cmd.id, { articleId: 'a-glace', quantite: 2 }); // 0,30 L demandés
    await s.commande.envoyer(cmd.id);
    expect(await quantite('p-glace')).toBe(0);
    const vente = (await apresInitial('p-glace')).find((m) => m.type === 'vente')!;
    expect(vente.quantite).toBeCloseTo(-0.1, 5);
    expect(vente.apres).toBe(0);
  });
});

describe('commande.annuler', () => {
  it('avant préparation : mouvement annulation positif, stock rétabli', async () => {
    const cmd = await s.commande.ouvrir('t-1', 2);
    const l = await s.commande.ajouterLigne(cmd.id, { articleId: 'a-risotto', quantite: 2 });
    await s.commande.envoyer(cmd.id);
    await s.commande.annuler(cmd.id, l.id, 'Erreur de saisie', NOW);
    const m = (await apresInitial('p-riz')).filter((x) => x.type === 'annulation');
    expect(m).toHaveLength(1);
    expect(m[0]!.quantite).toBeCloseTo(0.16, 5);
    expect(m[0]).toMatchObject({ refId: l.id, apres: 3 });
    expect(await quantite('p-riz')).toBeCloseTo(3, 5);
  });

  it('après préparation : mouvement perte de quantité 0, stock retiré une seule fois', async () => {
    const cmd = await s.commande.ouvrir('t-1', 2);
    const l = await s.commande.ajouterLigne(cmd.id, { articleId: 'a-risotto', quantite: 1 });
    await s.commande.envoyer(cmd.id);
    await s.commande.avancer(cmd.id, l.id, 'en-preparation');
    await s.commande.annuler(cmd.id, l.id, "Le client a changé d'avis", NOW);
    expect(await quantite('p-riz')).toBeCloseTo(2.92, 5);
    const pertes = (await apresInitial('p-riz')).filter((x) => x.type === 'perte');
    expect(pertes).toHaveLength(1);
    expect(pertes[0]).toMatchObject({ quantite: 0, avant: pertes[0]!.apres, categoriePerte: 'annulation', perdu: 0.08, refId: l.id });
    // un seul retrait au total : la vente
    const ventes = (await apresInitial('p-riz')).filter((x) => x.type === 'vente');
    expect(ventes).toHaveLength(1);
  });

  it('brouillon : aucun mouvement', async () => {
    const cmd = await s.commande.ouvrir('t-1', 2);
    const l = await s.commande.ajouterLigne(cmd.id, { articleId: 'a-risotto', quantite: 1 });
    await s.commande.annuler(cmd.id, l.id, '');
    expect(await apresInitial('p-riz')).toHaveLength(0);
  });
});

describe('reception.valider', () => {
  it('écrit un mouvement livraison par ligne conforme', async () => {
    const l = (await s.reception.obtenir('l-primeur'))!;
    const avant = await quantite('p-creme');
    await s.reception.valider('l-primeur', [{ ...l.lignes[0]!, recu: 6, conforme: true }, { ...l.lignes[1]!, recu: 3, conforme: false }], 'e-malik', NOW);
    const m = await apresInitial('p-creme');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ type: 'livraison', quantite: 6, avant, apres: avant + 6, refId: 'l-primeur' });
    expect(await apresInitial('p-beurre')).toHaveLength(0);
  });
});

describe('stock.ajuster', () => {
  it('écrit un ajustement signé et ne descend pas sous 0', async () => {
    await s.stock.ajuster('p-farine', 10, NOW); // 18 -> 10
    await s.stock.ajuster('p-farine', -4, NOW);
    const m = await apresInitial('p-farine');
    expect(m.map((x) => [x.type, x.quantite, x.avant, x.apres])).toEqual([
      ['ajustement', -8, 18, 10],
      ['ajustement', -10, 10, 0],
    ]);
  });
});

describe('stock.compter', () => {
  it("ajuste au réel, date le comptage et renvoie l'écart en quantité et en €", async () => {
    const r = await s.stock.compter('p-boeuf', 3.7, NOW); // théorique 4,2 ; 38 €/kg
    expect(r.theorique).toBe(4.2);
    expect(r.compte).toBe(3.7);
    expect(r.ecart).toBeCloseTo(-0.5, 5);
    expect(r.ecartEuros).toBeCloseTo(-19, 5);
    expect(await quantite('p-boeuf')).toBe(3.7);
    expect((await produit('p-boeuf')).compteLe).toBe(NOW.toISOString());
    const m = (await apresInitial('p-boeuf'))[0]!;
    expect(m).toMatchObject({ type: 'ajustement', motif: 'Comptage', avant: 4.2, apres: 3.7 });
  });
  it('un comptage conforme laisse une trace avec un écart nul', async () => {
    const r = await s.stock.compter('p-farine', 18, NOW);
    expect(r.ecart).toBe(0);
    expect(await apresInitial('p-farine')).toHaveLength(1);
    expect((await produit('p-farine')).compteLe).toBeDefined();
  });
  it('refuse une quantité négative', async () => {
    await expect(s.stock.compter('p-farine', -1)).rejects.toThrow();
  });
});

describe('stock.declarerPerte', () => {
  it('écrit une perte négative avec son motif', async () => {
    const m = await s.stock.declarerPerte('p-saumon', 0.5, 'dlc', NOW);
    expect(m).toMatchObject({ type: 'perte', quantite: -0.5, avant: 3, apres: 2.5, categoriePerte: 'dlc', perdu: 0.5 });
    expect(await quantite('p-saumon')).toBe(2.5);
  });
  it('ne descend pas sous 0 mais garde la quantité déclarée', async () => {
    const m = await s.stock.declarerPerte('p-creme', 5, 'casse', NOW); // 1 L en stock
    expect(m.apres).toBe(0);
    expect(m.quantite).toBe(-1);
    expect(m.perdu).toBe(5);
  });
  it('refuse une quantité nulle', async () => {
    await expect(s.stock.declarerPerte('p-creme', 0, 'casse')).rejects.toThrow();
  });
});

describe('mouvementsPeriode', () => {
  it('filtre par jour', async () => {
    await s.stock.declarerPerte('p-saumon', 0.5, 'casse', NOW);
    const jour = jourDe(NOW);
    const dedans = (await s.stock.mouvementsPeriode(jour, jour)).filter((m: MouvementStock) => m.type === 'perte');
    expect(dedans).toHaveLength(1);
    expect(await s.stock.mouvementsPeriode('2000-01-01', '2000-01-02')).toHaveLength(0);
  });
});
