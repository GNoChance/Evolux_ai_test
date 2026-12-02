import { describe, expect, it } from 'vitest';
import type { Commande, Creneau, LigneCommande, Pointage, PointControle, Releve } from './schemas';
import { ajouterVenteService, commandesDuJour, creneauService, recapService } from './rules';
import {
  ajouterJours, dureeMinutes, etatControle, joursAvantDlc, jourDe, jourSaisissable, lundiDe,
  niveauStock, remplissage, statutPresence,
  consommationLigne, disponibilite, libelleEnvoi, portionsPossibles, statutCommande, suggestionVente, totalCommande, trierCategories, vagueParDefaut, vaguesPremierEnvoi,
} from './rules';

describe('jourDe / ajouterJours', () => {
  it('formate en YYYY-MM-DD local', () => {
    expect(jourDe(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('passe la limite de mois', () => {
    expect(ajouterJours('2026-01-31', 1)).toBe('2026-02-01');
    expect(ajouterJours('2026-03-01', -1)).toBe('2026-02-28');
  });
  it("passe la limite d'année", () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(ajouterJours('2027-01-01', -1)).toBe('2026-12-31');
  });
  it('gère les années bissextiles', () => {
    expect(ajouterJours('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('lundiDe', () => {
  it('renvoie le même jour pour un lundi', () => {
    expect(lundiDe('2026-11-09')).toBe('2026-11-09');
  });
  it('un dimanche donne le lundi précédent', () => {
    expect(lundiDe('2026-11-15')).toBe('2026-11-09');
  });
  it('un mercredi donne le lundi de la semaine', () => {
    expect(lundiDe('2026-11-11')).toBe('2026-11-09');
  });
  it("traverse la limite d'année", () => {
    expect(lundiDe('2027-01-01')).toBe('2026-12-28');
  });
});

describe('niveauStock / remplissage', () => {
  it('rupture quand quantité <= 0', () => {
    expect(niveauStock({ quantite: 0, seuil: 5 })).toBe('rupture');
    expect(niveauStock({ quantite: -1, seuil: 5 })).toBe('rupture');
  });
  it('bas sous le seuil', () => {
    expect(niveauStock({ quantite: 4, seuil: 5 })).toBe('bas');
  });
  it('ok au seuil et au-dessus', () => {
    expect(niveauStock({ quantite: 5, seuil: 5 })).toBe('ok');
    expect(niveauStock({ quantite: 50, seuil: 5 })).toBe('ok');
  });
  it('remplissage proportionnel, borné entre 0 et 1', () => {
    expect(remplissage({ quantite: 5, seuil: 5 })).toBe(0.5);
    expect(remplissage({ quantite: 100, seuil: 5 })).toBe(1);
    expect(remplissage({ quantite: -3, seuil: 5 })).toBe(0);
  });
  it('seuil 0 : plein', () => {
    expect(remplissage({ quantite: 0, seuil: 0 })).toBe(1);
  });
});

describe('joursAvantDlc', () => {
  it('null sans DLC', () => {
    expect(joursAvantDlc({}, '2026-11-12')).toBeNull();
  });
  it('compte les jours', () => {
    expect(joursAvantDlc({ dlc: '2026-11-15' }, '2026-11-12')).toBe(3);
    expect(joursAvantDlc({ dlc: '2026-11-12' }, '2026-11-12')).toBe(0);
    expect(joursAvantDlc({ dlc: '2026-11-10' }, '2026-11-12')).toBe(-2);
  });
  it("traverse un changement d'heure", () => {
    expect(joursAvantDlc({ dlc: '2026-10-26' }, '2026-10-24')).toBe(2);
    expect(joursAvantDlc({ dlc: '2026-03-30' }, '2026-03-28')).toBe(2);
  });
});

describe('statutPresence', () => {
  const c: Creneau = { id: 'c', employeId: 'e', jour: '2026-11-12', debut: '09:00', fin: '17:00', poste: 'Salle' };
  const at = (h: number, m: number) => new Date(2026, 10, 12, h, m);
  const arrivee: Pointage = { id: 'p', employeId: 'e', jour: '2026-11-12', arrivee: at(9, 0).toISOString() };

  it('a-venir avant le début', () => {
    expect(statutPresence(c, undefined, at(8, 30))).toBe('a-venir');
  });
  it('a-venir pendant la tolérance de 5 min (inclus)', () => {
    expect(statutPresence(c, undefined, at(9, 5))).toBe('a-venir');
  });
  it('en-retard après la tolérance', () => {
    expect(statutPresence(c, undefined, at(9, 6))).toBe('en-retard');
  });
  it('en-poste si pointé arrivée', () => {
    expect(statutPresence(c, arrivee, at(12, 0))).toBe('en-poste');
  });
  it('parti si pointé départ', () => {
    expect(statutPresence(c, { ...arrivee, depart: at(17, 0).toISOString() }, at(18, 0))).toBe('parti');
  });
  it('absent après la fin sans pointage', () => {
    expect(statutPresence(c, undefined, at(17, 1))).toBe('absent');
  });
});

describe('dureeMinutes', () => {
  it('durée simple', () => {
    expect(dureeMinutes('09:00', '17:30')).toBe(510);
  });
  it('durée nulle', () => {
    expect(dureeMinutes('09:00', '09:00')).toBe(0);
  });
  it('service passant minuit', () => {
    expect(dureeMinutes('22:00', '02:00')).toBe(240);
    expect(dureeMinutes('18:30', '00:15')).toBe(345);
  });
});

describe('etatControle', () => {
  const tache: PointControle = { id: 't', libelle: 'Sols', zone: 'Cuisine', type: 'tache', moment: 'fermeture' };
  const frigo: PointControle = { id: 'f', libelle: 'Frigo', zone: 'Cuisine', type: 'temperature', min: 0, max: 4, moment: 'ouverture' };
  const congel: PointControle = { id: 'g', libelle: 'Congélateur', zone: 'Réserve', type: 'temperature', max: -18, moment: 'ouverture' };
  const r = (pointId: string, o: Partial<Releve>): Releve => ({ id: `${pointId}:j`, pointId, jour: '2026-11-12', fait: true, par: 'e', heure: '', ...o });

  it('a-faire sans relevé ou non fait', () => {
    expect(etatControle(tache, undefined)).toBe('a-faire');
    expect(etatControle(tache, r('t', { fait: false }))).toBe('a-faire');
  });
  it('tâche faite = conforme', () => {
    expect(etatControle(tache, r('t', {}))).toBe('conforme');
  });
  it('température sans valeur = a-faire', () => {
    expect(etatControle(frigo, r('f', {}))).toBe('a-faire');
  });
  it('température dans la plage (bornes incluses)', () => {
    expect(etatControle(frigo, r('f', { valeur: 3 }))).toBe('conforme');
    expect(etatControle(frigo, r('f', { valeur: 0 }))).toBe('conforme');
    expect(etatControle(frigo, r('f', { valeur: 4 }))).toBe('conforme');
  });
  it('sous le min = non-conforme', () => {
    expect(etatControle(frigo, r('f', { valeur: -1 }))).toBe('non-conforme');
  });
  it('au-dessus du max = non-conforme', () => {
    expect(etatControle(frigo, r('f', { valeur: 5 }))).toBe('non-conforme');
  });
  it('congélateur avec seulement un max', () => {
    expect(etatControle(congel, r('g', { valeur: -20 }))).toBe('conforme');
    expect(etatControle(congel, r('g', { valeur: -18 }))).toBe('conforme');
    expect(etatControle(congel, r('g', { valeur: -10 }))).toBe('non-conforme');
  });
});

describe('jourSaisissable', () => {
  it("aujourd'hui et passé acceptés", () => {
    expect(jourSaisissable('2026-11-12', '2026-11-12')).toBe(true);
    expect(jourSaisissable('2026-11-11', '2026-11-12')).toBe(true);
  });
  it('futur refusé', () => {
    expect(jourSaisissable('2026-11-13', '2026-11-12')).toBe(false);
  });
});

describe('disponibilité des articles', () => {
  const stock = [
    { id: 'a', quantite: 1 },
    { id: 'b', quantite: 0.5 },
  ];
  it('ok quand il reste plus de 3 portions', () => {
    expect(disponibilite({ recette: [{ produitId: 'a', quantite: 0.1 }] }, stock)).toEqual({ etat: 'ok', portions: 10 });
  });
  it('« plus que N » quand N ≤ 3', () => {
    expect(disponibilite({ recette: [{ produitId: 'a', quantite: 0.1 }, { produitId: 'b', quantite: 0.2 }] }, stock)).toEqual({ etat: 'peu', portions: 2 });
    expect(disponibilite({ recette: [{ produitId: 'a', quantite: 0.25 }] }, stock).etat).toBe('ok');
    expect(disponibilite({ recette: [{ produitId: 'a', quantite: 0.34 }] }, stock).etat).toBe('peu');
  });
  it("épuisé dès qu'un ingrédient manque pour une portion, ou est inconnu", () => {
    expect(disponibilite({ recette: [{ produitId: 'b', quantite: 0.6 }] }, stock)).toEqual({ etat: 'epuise', portions: 0 });
    expect(disponibilite({ recette: [{ produitId: 'zz', quantite: 1 }] }, stock).etat).toBe('epuise');
  });
  it('tient le flottant (0,3 / 0,1 = 3 portions)', () => {
    expect(portionsPossibles([{ produitId: 'a', quantite: 0.1 }], [{ id: 'a', quantite: 0.3 }])).toBe(3);
  });
  it('recette vide : toujours disponible', () => {
    expect(disponibilite({ recette: [] }, stock).etat).toBe('ok');
  });
  it('consommation = recette × quantité', () => {
    expect(consommationLigne([{ produitId: 'a', quantite: 0.18 }], 3)).toEqual([{ produitId: 'a', quantite: 0.54 }]);
  });
});

describe('suggestion de vente', () => {
  const l = (vague: 'boisson' | 'entree' | 'plat' | 'dessert', statut: 'brouillon' | 'annulee' = 'brouillon') => ({ vague, statut });
  it('rien tant que le panier est vide', () => {
    expect(suggestionVente([])).toBeNull();
  });
  it('sans boisson : suggère une boisson', () => {
    expect(suggestionVente([l('plat')])?.vague).toBe('boisson');
  });
  it('plat sans dessert : suggère un dessert', () => {
    expect(suggestionVente([l('plat'), l('boisson')])?.vague).toBe('dessert');
  });
  it('complet : pas de suggestion', () => {
    expect(suggestionVente([l('plat'), l('boisson'), l('dessert')])).toBeNull();
  });
  it('ignore les lignes annulées', () => {
    expect(suggestionVente([l('plat'), l('boisson', 'annulee')])?.vague).toBe('boisson');
  });
});

describe('statut de commande dérivé', () => {
  const s = (...statuts: Array<'brouillon' | 'envoyee' | 'en-preparation' | 'prete' | 'servie' | 'annulee'>) => statutCommande(statuts.map((statut) => ({ statut })));
  it('vide sans ligne', () => expect(s()).toBe('vide'));
  it('brouillon', () => expect(s('brouillon')).toBe('brouillon'));
  it('en cours dès qu\'une ligne est envoyée ou en préparation', () => {
    expect(s('envoyee', 'brouillon')).toBe('en-cours');
    expect(s('en-preparation', 'servie')).toBe('en-cours');
  });
  it('prête : une ligne prête passe avant le reste', () => expect(s('prete', 'envoyee')).toBe('prete'));
  it('servie quand tout est servi ou annulé', () => expect(s('servie', 'annulee')).toBe('servie'));
  it('annulée quand tout est annulé', () => expect(s('annulee', 'annulee')).toBe('annulee'));
  it('total : hors brouillon et annulées', () => {
    expect(totalCommande([{ prix: 10, quantite: 2, statut: 'envoyee' }, { prix: 5, quantite: 1, statut: 'brouillon' }, { prix: 9, quantite: 1, statut: 'annulee' }])).toBe(20);
  });
  it('vague par défaut selon la catégorie', () => {
    expect(vagueParDefaut('Entrées')).toBe('entree');
    expect(vagueParDefaut('Boissons')).toBe('boisson');
    expect(vagueParDefaut('Desserts')).toBe('dessert');
    expect(vagueParDefaut('Plats')).toBe('plat');
  });
});

describe('ordre du repas et premier envoi', () => {
  it('trie les catégories : entrées, plats, desserts, boissons', () => {
    expect(trierCategories(['Boissons', 'Entrées', 'Desserts', 'Plats'])).toEqual(['Entrées', 'Plats', 'Desserts', 'Boissons']);
  });
  it("premier envoi : boissons + entrées s'il y en a", () => {
    expect(vaguesPremierEnvoi(['plat', 'dessert', 'boisson', 'entree'])).toEqual(['entree', 'boisson']);
  });
  it('sans entrées : boissons + plats ; sans plats : desserts', () => {
    expect(vaguesPremierEnvoi(['dessert', 'plat'])).toEqual(['plat']);
    expect(vaguesPremierEnvoi(['dessert', 'boisson'])).toEqual(['dessert', 'boisson']);
    expect(vaguesPremierEnvoi(['boisson'])).toEqual(['boisson']);
    expect(vaguesPremierEnvoi([])).toEqual([]);
  });
  it('libellé explicite, boissons en premier', () => {
    expect(libelleEnvoi(['entree', 'boisson'])).toBe('Envoyer boissons + entrées');
    expect(libelleEnvoi(['plat'])).toBe('Envoyer plats');
  });
});

describe('recapService', () => {
  const t = (min: number) => new Date(2026, 11, 2, 12, min).toISOString();
  const ligne = (p: Partial<LigneCommande>): LigneCommande => ({
    id: Math.random().toString(36), articleId: 'a', nom: 'Plat', prix: 10, quantite: 1, poste: 'cuisine', vague: 'plat', statut: 'servie', creeeA: t(0), ...p,
  });
  const commande = (p: Partial<Commande>): Commande => ({ id: Math.random().toString(36), tableId: 't-1', couverts: 2, ouverteA: t(0), lignes: [], historique: [], ...p });

  const commandes = [
    commande({
      couverts: 2, clotureeA: t(90), lignes: [
        ligne({ articleId: 'a-risotto', nom: 'Risotto', prix: 18, quantite: 2, envoyeeA: t(0), preteA: t(12) }),
        ligne({ articleId: 'a-eau', nom: 'Eau', prix: 4, quantite: 1, poste: 'bar', envoyeeA: t(0), preteA: t(2) }),
        ligne({ articleId: 'a-glace', nom: 'Glace', prix: 7, statut: 'annulee', perte: true, envoyeeA: t(30), preteA: t(35) }),
      ],
    }),
    commande({
      couverts: 4, lignes: [
        ligne({ articleId: 'a-risotto', nom: 'Risotto', prix: 18, quantite: 1, statut: 'prete', envoyeeA: t(10), preteA: t(18) }),
        ligne({ articleId: 'a-eau', nom: 'Eau', prix: 4, quantite: 3, poste: 'bar', statut: 'en-preparation', envoyeeA: t(10) }),
        ligne({ articleId: 'a-mozza', nom: 'Mozza', prix: 9, statut: 'annulee', perte: false, envoyeeA: t(10) }),
        ligne({ articleId: 'a-filet', nom: 'Filet', prix: 26, statut: 'brouillon' }),
      ],
    }),
    commande({ couverts: 3, lignes: [ligne({ statut: 'brouillon' })] }), // jamais envoyée : ignorée
  ];
  const r = recapService(commandes);

  it('compte tables, couverts et CA hors brouillons et annulations', () => {
    expect(r.tables).toBe(2);
    expect(r.ouvertes).toBe(1);
    expect(r.couverts).toBe(6);
    expect(r.ca).toBe(36 + 4 + 18 + 12);
    expect(r.ticketMoyen).toBeCloseTo(70 / 6, 2);
  });
  it('mesure le délai moyen envoi → prêt par poste, sans les lignes annulées', () => {
    expect(r.tempsPrepa.cuisine).toBe(10); // (12 + 8) / 2
    expect(r.tempsPrepa.bar).toBe(2);
    expect(r.lignesPretes).toEqual({ bar: 1, cuisine: 2 });
  });
  it('classe les articles par quantité vendue', () => {
    expect(r.top.map((a) => a.nom)).toEqual(['Eau', 'Risotto']);
    expect(r.top[0]).toEqual({ nom: 'Eau', quantite: 4, ca: 16 });
  });
  it('sépare annulations et pertes', () => {
    expect(r.annulations).toBe(2);
    expect(r.pertes).toBe(1);
    expect(r.montantPertes).toBe(7);
  });
  it('service vide : aucun ticket moyen ni délai', () => {
    const v = recapService([]);
    expect(v.ticketMoyen).toBeNull();
    expect(v.tempsPrepa).toEqual({ bar: null, cuisine: null });
  });
  it('ne garde que les commandes du jour', () => {
    const hier = commande({ ouverteA: new Date(2026, 11, 1, 20, 0).toISOString() });
    expect(commandesDuJour([...commandes, hier], '2026-12-02')).toHaveLength(3);
  });
});

describe('ajouterVenteService', () => {
  const base = { jour: '2026-12-02', objectif: 3000, couverts: 2 };
  it("crée le jour s'il n'existe pas", () => {
    const v = ajouterVenteService(undefined, { ...base, montant: 41.5, creneau: 'soir' });
    expect(v).toMatchObject({ jour: '2026-12-02', objectif: 3000, midi: 0, soir: 41.5, montant: 41.5, couvertsMidi: 0, couvertsSoir: 2, depuisService: 41.5 });
  });
  it("ajoute au créneau sans toucher à l'autre ni à l'objectif", () => {
    const avant = { jour: '2026-12-02', objectif: 2800, midi: 1000, soir: 200, montant: 1200, couvertsMidi: 40, couvertsSoir: 6, saisiLe: 'x' };
    const v = ajouterVenteService(avant, { ...base, montant: 30.25, creneau: 'midi' });
    expect(v).toMatchObject({ objectif: 2800, midi: 1030.25, soir: 200, montant: 1230.25, couvertsMidi: 42, couvertsSoir: 6, saisiLe: 'x', depuisService: 30.25 });
  });
  it('jour sans détail midi/soir : le montant connu est conservé', () => {
    const v = ajouterVenteService({ jour: '2026-12-02', objectif: 3000, montant: 500 }, { ...base, montant: 20, creneau: 'soir' });
    expect(v.montant).toBe(520);
  });
  it('bascule midi / soir à 16 h', () => {
    expect(creneauService(new Date(2026, 11, 2, 15, 59))).toBe('midi');
    expect(creneauService(new Date(2026, 11, 2, 16, 0))).toBe('soir');
  });
});
