import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { servicesLocaux, type Services } from './services';

let n = 0;
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  s = servicesLocaux(() => ouvrirDB(`cmd-${++n}-${Math.random().toString(36).slice(2)}`));
});

const quantite = async (id: string) => (await s.stock.lister()).find((p) => p.id === id)!.quantite;
const table = async () => (await s.commande.ouvrir('t-1', 2)).id;
const etat = async (id: string) => (await s.commande.deTable('t-1'))!.lignes.find((l) => l.id === id)!;

describe('amorçage de la carte', () => {
  it('crée la carte et les tables', async () => {
    expect((await s.carte.articles()).length).toBeGreaterThanOrEqual(12);
    expect(await s.carte.tables()).toHaveLength(8);
  });
});

describe('commande.ouvrir', () => {
  it("renvoie la commande existante au lieu d'en créer une seconde", async () => {
    const a = await s.commande.ouvrir('t-2', 3);
    const b = await s.commande.ouvrir('t-2', 5);
    expect(b.id).toBe(a.id);
    expect(b.couverts).toBe(3);
  });
});

describe('commande.envoyer', () => {
  it('décrémente le stock selon la recette × quantité', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-filet', quantite: 2, options: 'À point' });
    const boeuf = await quantite('p-boeuf');
    const frites = await quantite('p-frites');
    const beurre = await quantite('p-beurre');
    expect(await s.commande.envoyer(id)).toBe(1);
    expect(await quantite('p-boeuf')).toBeCloseTo(boeuf - 0.4, 5);
    expect(await quantite('p-frites')).toBeCloseTo(frites - 0.4, 5);
    expect(await quantite('p-beurre')).toBeCloseTo(beurre - 0.04, 5);
  });
  it('un brouillon ne touche pas au stock', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 1 });
    expect(await quantite('p-glace')).toBe(5);
  });
  it('est idempotent : renvoyer ne décrémente pas deux fois', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 2 });
    expect(await s.commande.envoyer(id)).toBe(1);
    expect(await s.commande.envoyer(id)).toBe(0);
    expect(await quantite('p-glace')).toBeCloseTo(4.7, 5);
  });
  it('résiste au double tap simultané', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 2 });
    const [x, y] = await Promise.all([s.commande.envoyer(id), s.commande.envoyer(id)]);
    expect(x + y).toBe(1);
    expect(await quantite('p-glace')).toBeCloseTo(4.7, 5);
  });
  it('envoie par vague : les autres lignes restent en brouillon', async () => {
    const id = await table();
    const entree = await s.commande.ajouterLigne(id, { articleId: 'a-mozza', quantite: 1 });
    const plat = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1 });
    expect(await s.commande.envoyer(id, 'entree')).toBe(1);
    expect((await etat(entree.id)).statut).toBe('envoyee');
    expect((await etat(plat.id)).statut).toBe('brouillon');
    expect(await quantite('p-riz')).toBe(3);
  });
  it("envoie plusieurs vagues d'un coup (premier envoi) et garde les suivantes en brouillon", async () => {
    const id = await table();
    const boisson = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    const entree = await s.commande.ajouterLigne(id, { articleId: 'a-mozza', quantite: 1 });
    const plat = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1 });
    const dessert = await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 1 });
    expect(await s.commande.envoyer(id, ['boisson', 'entree'])).toBe(2);
    expect((await etat(boisson.id)).statut).toBe('envoyee');
    expect((await etat(entree.id)).statut).toBe('envoyee');
    expect((await etat(plat.id)).statut).toBe('brouillon');
    expect((await etat(dessert.id)).statut).toBe('brouillon');
    expect(await s.commande.envoyer(id, ['boisson', 'entree'])).toBe(0);
  });
  it('ne descend jamais sous 0', async () => {
    const id = await table();
    await s.stock.ajuster('p-glace', 0.2);
    await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 3 });
    await s.commande.envoyer(id);
    expect(await quantite('p-glace')).toBe(0);
  });
  it("exige le choix de l'option (cuisson)", async () => {
    const id = await table();
    await expect(s.commande.ajouterLigne(id, { articleId: 'a-filet', quantite: 1 })).rejects.toThrow('cuisson');
  });
});

describe('commande.annuler', () => {
  it('brouillon : suppression sans impact stock', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 1 });
    await s.commande.annuler(id, l.id, '');
    expect((await s.commande.deTable('t-1'))!.lignes).toHaveLength(0);
    expect(await quantite('p-glace')).toBe(5);
  });
  it('avant préparation : réintègre le stock', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 2 });
    await s.commande.envoyer(id);
    expect(await quantite('p-riz')).toBeCloseTo(2.84, 5);
    await s.commande.annuler(id, l.id, 'Erreur de saisie');
    expect(await quantite('p-riz')).toBeCloseTo(3, 5);
    const apres = await etat(l.id);
    expect(apres.statut).toBe('annulee');
    expect(apres.perte).toBe(false);
    expect(apres.motifAnnulation).toBe('Erreur de saisie');
  });
  it('après préparation : perte, sans réintégration', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1 });
    await s.commande.envoyer(id);
    await s.commande.avancer(id, l.id, 'en-preparation');
    await s.commande.annuler(id, l.id, "Le client a changé d'avis");
    expect(await quantite('p-riz')).toBeCloseTo(2.92, 5);
    expect((await etat(l.id)).perte).toBe(true);
  });
  it('ligne prête annulée : perte aussi', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    await s.commande.avancer(id, l.id, 'prete');
    await s.commande.annuler(id, l.id, 'Renversé');
    expect(await quantite('p-eau')).toBe(35);
    expect((await etat(l.id)).perte).toBe(true);
  });
  it('motif obligatoire sur une ligne envoyée', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    await expect(s.commande.annuler(id, l.id, '  ')).rejects.toThrow('motif');
    expect((await etat(l.id)).statut).toBe('envoyee');
  });
  it('ne réintègre pas deux fois', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    await s.commande.annuler(id, l.id, 'Doublon');
    await expect(s.commande.annuler(id, l.id, 'Doublon')).rejects.toThrow();
    expect(await quantite('p-eau')).toBe(36);
  });
  it("une ligne servie ne s'annule plus", async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    await s.commande.avancer(id, l.id, 'prete');
    await s.commande.avancer(id, l.id, 'servie');
    await expect(s.commande.annuler(id, l.id, 'Trop tard')).rejects.toThrow();
  });
});

describe('routage et cycle de vie', () => {
  it('chaque poste ne voit que ses lignes', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1 });
    await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 2 });
    await s.commande.envoyer(id);
    const bar = await s.commande.ticketsPoste('bar');
    const cuisine = await s.commande.ticketsPoste('cuisine');
    expect(bar).toHaveLength(1);
    expect(bar[0]!.lignes.map((l) => l.nom)).toEqual(['Eau pétillante 1 L']);
    expect(cuisine[0]!.lignes.map((l) => l.nom)).toEqual(['Risotto crémeux']);
  });
  it("les brouillons n'apparaissent pas aux postes", async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    expect(await s.commande.ticketsPoste('bar')).toHaveLength(0);
  });
  it('refuse les transitions incohérentes', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await expect(s.commande.avancer(id, l.id, 'prete')).rejects.toThrow();
    await s.commande.envoyer(id);
    await expect(s.commande.avancer(id, l.id, 'servie')).rejects.toThrow();
  });
  it('servirTout sert toutes les lignes prêtes, bar et cuisine, et seulement elles', async () => {
    const id = await table();
    const eau = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    const glace = await s.commande.ajouterLigne(id, { articleId: 'a-glace', quantite: 1 });
    const risotto = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1 });
    await s.commande.envoyer(id);
    await s.commande.avancer(id, eau.id, 'prete');
    await s.commande.avancer(id, glace.id, 'prete');
    expect(await s.commande.servirTout(id)).toBe(2);
    expect((await etat(eau.id)).statut).toBe('servie');
    expect((await etat(glace.id)).statut).toBe('servie');
    expect((await etat(glace.id)).servieA).toBeDefined();
    expect((await etat(risotto.id)).statut).toBe('envoyee');
    expect(await s.commande.servirTout(id)).toBe(0); // idempotent
  });
  it("libère la table seulement quand plus rien n'est en cours", async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    await expect(s.commande.cloturer(id)).rejects.toThrow();
    await s.commande.avancer(id, l.id, 'prete');
    await s.commande.avancer(id, l.id, 'servie');
    await s.commande.cloturer(id);
    expect(await s.commande.deTable('t-1')).toBeUndefined();
  });
  it("libérer la table ajoute son addition et ses couverts au CA du jour (page Chiffres)", async () => {
    const id = await table();
    const ouverte = new Date((await s.commande.deTable('t-1'))!.ouverteA);
    const jour = `${ouverte.getFullYear()}-${String(ouverte.getMonth() + 1).padStart(2, '0')}-${String(ouverte.getDate()).padStart(2, '0')}`;
    const avant = (await s.ventes.periode(jour, jour))[0]!;
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 2 });
    await s.commande.envoyer(id);
    await s.commande.avancer(id, l.id, 'prete');
    await s.commande.avancer(id, l.id, 'servie');
    const du = (await s.commande.deTable('t-1'))!.lignes[0]!.prix * 2;
    await s.commande.cloturer(id);
    const apres = (await s.ventes.periode(jour, jour))[0]!;
    expect(apres.montant).toBeCloseTo(avant.montant + du, 2);
    expect((apres.couvertsMidi ?? 0) + (apres.couvertsSoir ?? 0)).toBe((avant.couvertsMidi ?? 0) + (avant.couvertsSoir ?? 0) + 2);
    expect(apres.depuisService).toBeCloseTo(du, 2);
    await expect(s.commande.cloturer(id)).rejects.toThrow(); // jamais compté deux fois
    expect((await s.ventes.periode(jour, jour))[0]!.montant).toBeCloseTo(apres.montant, 2);
  });
  it("une table sans rien d'envoyé ne touche pas au CA", async () => {
    const id = await table();
    const jour = (await s.commande.deTable('t-1'))!.ouverteA.slice(0, 10);
    const avant = await s.ventes.periode(jour, jour);
    await s.commande.cloturer(id);
    expect(await s.ventes.periode(jour, jour)).toEqual(avant);
  });
  it('garde une trace horodatée', async () => {
    const id = await table();
    await s.commande.ajouterLigne(id, { articleId: 'a-eau', quantite: 1 });
    await s.commande.envoyer(id);
    const h = (await s.commande.deTable('t-1'))!.historique;
    expect(h.length).toBe(2);
    expect(h[1]!.par).toBe('Salle');
  });
  it('allergie : champ dédié, séparé de la note', async () => {
    const id = await table();
    const l = await s.commande.ajouterLigne(id, { articleId: 'a-risotto', quantite: 1, note: 'sans oignon', allergie: 'arachides' });
    expect(l.note).toBe('sans oignon');
    expect(l.allergie).toBe('arachides');
  });
});
