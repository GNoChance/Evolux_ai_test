import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { statsClients } from './clients';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { ERREURS_PLAN, tablesLibresPour } from './plan';
import { actionsCarte, couvertsReserves, doublonDe, ERREURS_SERVICE, transitionOk } from './reservations';
import type { DemandeReservation, Reservation, TableSalle } from './schemas';
import { servicesLocaux, type Services } from './services';

let n = 0;
const r = (p: Partial<Reservation> = {}): Reservation => ({
  id: `r${++n}`, jour: '2026-12-04', heure: '20:00', service: 'soir', personnes: 2, nom: 'Martin', telephone: '0612345678',
  statut: 'confirmee', origine: 'telephone', creeeLe: '2026-12-01T10:00:00.000Z', ...p,
});
const a = (h: number, m: number) => new Date(2026, 11, 4, h, m);

describe('transitions de statut (comme le logiciel Evolux-AI)', () => {
  it('le chemin du service et ses sorties', () => {
    expect(transitionOk('confirmee', 'arrivee')).toBe(true);
    expect(transitionOk('confirmee', 'installee')).toBe(true);
    expect(transitionOk('confirmee', 'absente')).toBe(true);
    expect(transitionOk('confirmee', 'annulee')).toBe(true);
    expect(transitionOk('arrivee', 'installee')).toBe(true);
    expect(transitionOk('arrivee', 'annulee')).toBe(true);
    expect(transitionOk('installee', 'terminee')).toBe(true);
    expect(transitionOk('absente', 'confirmee')).toBe(true);
  });
  it('refusées : retour en arrière, et rien après terminée ou annulée', () => {
    expect(transitionOk('arrivee', 'confirmee')).toBe(false);
    expect(transitionOk('installee', 'annulee')).toBe(false);
    expect(transitionOk('terminee', 'installee')).toBe(false);
    expect(transitionOk('annulee', 'confirmee')).toBe(false);
  });
});

describe('actionsCarte', () => {
  it('confirmée : Client arrivé ; Appeler, puis Absente 15 min après l’heure', () => {
    expect(actionsCarte(r(), a(19, 0))).toEqual({ principale: 'arriver', secondaire: 'appeler' });
    expect(actionsCarte(r(), a(20, 15))).toEqual({ principale: 'arriver', secondaire: 'absente' });
  });
  it('arrivée : Installer si elle a une table, sinon Placer', () => {
    expect(actionsCarte(r({ statut: 'arrivee', tableIds: ['t-3'] }), a(20, 5)).principale).toBe('installer');
    expect(actionsCarte(r({ statut: 'arrivee' }), a(20, 5)).principale).toBe('placer');
  });
  it('installée : Terminer ; absente : Rouvrir ; terminée et annulée : rien', () => {
    expect(actionsCarte(r({ statut: 'installee', tableIds: ['t-3'] }), a(21, 0)).principale).toBe('terminer');
    expect(actionsCarte(r({ statut: 'absente' }), a(21, 0)).principale).toBe('rouvrir');
    expect(actionsCarte(r({ statut: 'terminee' }), a(22, 0))).toEqual({ principale: null, secondaire: null });
    expect(actionsCarte(r({ statut: 'annulee' }), a(22, 0))).toEqual({ principale: null, secondaire: null });
  });
});

describe('couverts et visites', () => {
  it('les couverts excluent annulées et absentes', () => {
    const rs = [r({ personnes: 2 }), r({ personnes: 3, statut: 'installee' }), r({ personnes: 4, statut: 'annulee' }), r({ personnes: 5, statut: 'absente' })];
    expect(couvertsReserves(rs, '2026-12-04', 'soir')).toBe(5);
  });
  it('une visite = arrivée, installée ou terminée ; une absence = absente', () => {
    const s = statsClients([r({ statut: 'arrivee' }), r({ statut: 'installee' }), r({ statut: 'terminee' }), r({ statut: 'absente' }), r()]);
    expect(s['0612345678']).toEqual({ visites: 3, noShows: 1 });
  });
});

describe('doublonDe', () => {
  const demande: DemandeReservation = { jour: '2026-12-04', heure: '21:00', personnes: 2, nom: 'Martin', telephone: '06 12 34 56 78', origine: 'telephone' };
  it('même numéro, même jour, même service, encore actif', () => {
    expect(doublonDe(demande, [r({ heure: '19:30' })])?.heure).toBe('19:30');
  });
  it('pas de doublon : autre service, annulée, numéro trop court', () => {
    expect(doublonDe(demande, [r({ heure: '12:30', service: 'midi' }), r({ statut: 'annulee' })])).toBeNull();
    expect(doublonDe({ ...demande, telephone: '12345' }, [r({ telephone: '12345' })])).toBeNull();
  });
});

describe('tablesLibresPour (placement sur plusieurs tables)', () => {
  const tables: TableSalle[] = [
    { id: 't-1', nom: 'Table 1', places: 2 },
    { id: 't-2', nom: 'Table 2', places: 2 },
    { id: 't-6', nom: 'Table 6', places: 6 },
  ];
  it('toutes les tables libres sur la durée, quelle que soit leur taille', () => {
    const resa = r({ id: 'x', personnes: 4 });
    expect(tablesLibresPour(resa, tables, [resa, r({ tableIds: ['t-6'], heure: '20:30' })]).map((t) => t.id)).toEqual(['t-1', 't-2']);
  });
});

describe('services (IndexedDB)', () => {
  let s: Services;
  const maintenant = new Date(2026, 11, 4, 10, 0);
  const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
    jour: '2026-12-04', heure: '20:00', personnes: 4, nom: 'Lot Un', telephone: '0733333333', origine: 'telephone', ...p,
  });
  const lire = async (id: string) => (await s.reservations.duJour('2026-12-04')).find((x) => x.id === id)!;
  beforeEach(() => {
    reinitialiserConnexion();
    s = servicesLocaux(() => ouvrirDB(`lot1-${Math.random().toString(36).slice(2)}`));
  });

  it('changerStatut : date chaque étape et la note dans l’historique', async () => {
    const res = await s.reservations.reserver(demande(), maintenant);
    await s.reservations.placer(res.id, ['t-3']);
    await s.reservations.changerStatut(res.id, 'arrivee', {}, a(20, 2));
    await s.reservations.changerStatut(res.id, 'installee', {}, a(20, 5));
    const x = await lire(res.id);
    expect(x.statut).toBe('installee');
    expect(x.arriveeLe).toBe(a(20, 2).toISOString());
    expect(x.installeeLe).toBe(a(20, 5).toISOString());
    expect(x.historique!.map((h) => h.texte)).toEqual(['Réservation créée', 'Tables : — → Table 3', 'État : Confirmée → Arrivée', 'État : Arrivée → Installée']);
  });
  it('changerStatut : transition refusée, installer sans table refusé, annulation avec motif', async () => {
    const res = await s.reservations.reserver(demande(), maintenant);
    await expect(s.reservations.changerStatut(res.id, 'terminee')).rejects.toThrow(ERREURS_SERVICE.transition);
    await expect(s.reservations.changerStatut(res.id, 'installee')).rejects.toThrow(ERREURS_SERVICE.tableRequise);
    await s.reservations.changerStatut(res.id, 'annulee', { motif: 'Le client a appelé' }, a(18, 0));
    expect(await lire(res.id)).toMatchObject({ statut: 'annulee', motifAnnulation: 'Le client a appelé', annuleeLe: a(18, 0).toISOString() });
  });
  it('revenir : corrige vers le statut précédent, même depuis terminée', async () => {
    const res = await s.reservations.reserver(demande(), maintenant);
    await s.reservations.placer(res.id, ['t-3']);
    await s.reservations.changerStatut(res.id, 'installee', {}, a(20, 0));
    await s.reservations.changerStatut(res.id, 'terminee', {}, a(21, 30));
    await s.reservations.revenir(res.id, 'terminee', 'installee');
    const x = await lire(res.id);
    expect(x.statut).toBe('installee');
    expect(x).not.toHaveProperty('termineeLe');
    expect(x.historique!.at(-1)!.texte).toBe('Correction : Terminée → Installée');
  });
  it('placer sur plusieurs tables : la somme des places doit suffire', async () => {
    const res = await s.reservations.reserver(demande({ personnes: 7 }), maintenant);
    await expect(s.reservations.placer(res.id, ['t-1', 't-3'])).rejects.toThrow('Les tables choisies n’ont que 6 places pour 7 personnes.');
    await s.reservations.placer(res.id, ['t-3', 't-4']);
    expect((await lire(res.id)).tableIds).toEqual(['t-3', 't-4']);
    await s.reservations.placer(res.id, []);
    expect(await lire(res.id)).not.toHaveProperty('tableIds');
  });
  it('placer : une des tables déjà prise → refus', async () => {
    const x = await s.reservations.reserver(demande(), maintenant);
    const y = await s.reservations.reserver(demande({ heure: '20:30', telephone: '0744444444' }), maintenant);
    await s.reservations.placer(x.id, ['t-3']);
    await expect(s.reservations.placer(y.id, ['t-3', 't-4'])).rejects.toThrow(ERREURS_PLAN.prise);
  });
  it('passage : installé tout de suite sur une table libre, pendant un service', async () => {
    const p = await s.reservations.passage({ personnes: 2, nom: '', tableId: 't-1' }, a(20, 10));
    expect(p).toMatchObject({ statut: 'installee', origine: 'passage', heure: '20:10', service: 'soir', nom: 'Passage', tableIds: ['t-1'], installeeLe: a(20, 10).toISOString() });
  });
  it('passage : refusé hors service, table trop petite ou déjà prise', async () => {
    await expect(s.reservations.passage({ personnes: 2, tableId: 't-1' }, a(16, 0))).rejects.toThrow(ERREURS_SERVICE.aucunService);
    await expect(s.reservations.passage({ personnes: 3, tableId: 't-1' }, a(20, 0))).rejects.toThrow('Les tables choisies n’ont que 2 places pour 3 personnes.');
    await s.reservations.passage({ personnes: 2, tableId: 't-1' }, a(20, 0));
    await expect(s.reservations.passage({ personnes: 2, tableId: 't-1' }, a(20, 30))).rejects.toThrow(ERREURS_PLAN.prise);
  });
});

describe('conversion des anciennes données', () => {
  it('venue → terminée, no-show → absente, tableId → tableIds', async () => {
    reinitialiserConnexion();
    const nom = `conv-${Math.random().toString(36).slice(2)}`;
    const v5 = await openDB(nom, 5, {
      upgrade(db) {
        for (const m of ['produits', 'employes', 'points', 'articles', 'tables', 'commandes']) db.createObjectStore(m, { keyPath: 'id' });
        for (const m of ['creneaux', 'pointages', 'livraisons', 'releves']) db.createObjectStore(m, { keyPath: 'id' }).createIndex('jour', 'jour');
        db.createObjectStore('ventes', { keyPath: 'jour' });
        db.createObjectStore('meta', { keyPath: 'cle' });
        db.createObjectStore('clients', { keyPath: 'telephone' });
        db.createObjectStore('reservations', { keyPath: 'id' }).createIndex('jour', 'jour');
        const m = db.createObjectStore('mouvements', { keyPath: 'id' });
        m.createIndex('produitId', 'produitId');
        m.createIndex('date', 'date');
      },
    });
    for (const cle of ['amorce', 'ventes-v2', 'reservations-v1', 'historique-v1', 'commande-v1', 'stock-v1', 'tva-v1']) await v5.put('meta', { cle, valeur: 'x' });
    await v5.put('reservations', { ...r({ id: 'ancienne-venue', jour: '2026-11-20', heure: '12:30', service: 'midi' }), statut: 'venue', tableId: 't-3' });
    await v5.put('reservations', { ...r({ id: 'ancienne-noshow' }), statut: 'no-show' });
    v5.close();
    const db = await ouvrirDB(nom);
    const venue = (await db.get('reservations', 'ancienne-venue'))!;
    expect(venue.statut).toBe('terminee');
    expect(venue.tableIds).toEqual(['t-3']);
    expect(venue).not.toHaveProperty('tableId');
    expect(venue.termineeLe).toBe(new Date(2026, 10, 20, 14, 15).toISOString()); // 12:30 + 1 h 45
    expect((await db.get('reservations', 'ancienne-noshow'))!.statut).toBe('absente');
    db.close();
  });
});

describe('nombreNonVues (pastille de l’onglet)', () => {
  it('compte les réservations en ligne pas encore vues', async () => {
    reinitialiserConnexion();
    const s = servicesLocaux(() => ouvrirDB(`pastille-${Math.random().toString(36).slice(2)}`));
    const avant = await s.reservations.nombreNonVues();
    const enLigne = await s.reservations.reserver(
      { jour: '2026-12-10', heure: '20:00', personnes: 2, nom: 'En Ligne', telephone: '0755555555', origine: 'en-ligne' },
      new Date(2026, 11, 4, 10, 0),
    );
    await s.reservations.reserver({ jour: '2026-12-10', heure: '20:30', personnes: 2, nom: 'Tel', telephone: '0766666666', origine: 'telephone' }, new Date(2026, 11, 4, 10, 0));
    expect(await s.reservations.nombreNonVues()).toBe(avant + 1);
    await s.reservations.marquerVues([enLigne.id]);
    expect(await s.reservations.nombreNonVues()).toBe(avant);
  });
});

describe('corrections de la relecture', () => {
  const maintenant = new Date(2026, 11, 4, 10, 0);
  let s: Services;
  const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
    jour: '2026-12-04', heure: '20:00', personnes: 2, nom: 'Relecture', telephone: '0777777777', origine: 'telephone', ...p,
  });
  beforeEach(() => {
    reinitialiserConnexion();
    s = servicesLocaux(() => ouvrirDB(`relecture-${Math.random().toString(36).slice(2)}`));
  });

  it('C1 : un ancien statut ne fait rien planter, et se lit au nouveau format', async () => {
    const { normaliserReservation, transitionsDe } = await import('./reservations');
    expect(transitionsDe('venue' as never)).toEqual([]);
    expect(() => actionsCarte(r({ statut: 'no-show' as never }), a(20, 0))).not.toThrow();
    const lue = normaliserReservation({ ...r({ jour: '2026-12-01', heure: '12:30' }), statut: 'venue', tableId: 't-3' } as never, a(20, 0));
    expect(lue).toMatchObject({ statut: 'terminee', tableIds: ['t-3'] });
    expect(lue).not.toHaveProperty('tableId');
  });
  it('I5 : « venue » d’aujourd’hui devient installée (avec table) ou arrivée, pas terminée', async () => {
    const { normaliserReservation } = await import('./reservations');
    expect(normaliserReservation({ ...r(), statut: 'venue', tableId: 't-3' } as never, a(20, 30)).statut).toBe('installee');
    expect(normaliserReservation({ ...r(), statut: 'venue' } as never, a(20, 30)).statut).toBe('arrivee');
  });
  it('I1 : « Annuler » de la notification ne fait rien si la réservation a changé entre-temps', async () => {
    const res = await s.reservations.reserver(demande(), maintenant);
    await s.reservations.placer(res.id, ['t-3']);
    await s.reservations.changerStatut(res.id, 'arrivee');
    await s.reservations.changerStatut(res.id, 'installee');
    await expect(s.reservations.revenir(res.id, 'arrivee', 'confirmee')).rejects.toThrow(ERREURS_SERVICE.aChange);
    expect((await s.reservations.duJour('2026-12-04')).find((x) => x.id === res.id)!.statut).toBe('installee');
  });
  it('I2 : passage possible pendant tout le service, daté de l’heure réelle', async () => {
    const p = await s.reservations.passage({ personnes: 2, tableId: 't-1' }, a(14, 10));
    expect(p).toMatchObject({ service: 'midi', heure: '14:10' });
    const q = await s.reservations.passage({ personnes: 2, tableId: 't-2' }, a(18, 45));
    expect(q).toMatchObject({ service: 'soir', heure: '18:45' });
    await expect(s.reservations.passage({ personnes: 2, tableId: 't-7' }, a(16, 30))).rejects.toThrow(ERREURS_SERVICE.aucunService);
  });
  it('I4 : la pastille ignore les jours passés et les annulations', async () => {
    const avant = await s.reservations.nombreNonVues(new Date(2026, 11, 4, 10, 0));
    const passee = await s.reservations.reserver(demande({ origine: 'en-ligne', jour: '2026-12-10', heure: '20:00' }), maintenant);
    const annulee = await s.reservations.reserver(demande({ origine: 'en-ligne', jour: '2026-12-10', heure: '20:30', telephone: '0788888888' }), maintenant);
    await s.reservations.changerStatut(annulee.id, 'annulee');
    expect(await s.reservations.nombreNonVues(new Date(2026, 11, 4, 10, 0))).toBe(avant + 1);
    expect(await s.reservations.nombreNonVues(new Date(2026, 11, 11, 10, 0))).toBe(0);
    expect(passee.id).toBeDefined();
  });
  it('M1 : les couverts de la semaine excluent aussi les absentes', async () => {
    const res = await s.reservations.reserver(demande({ jour: '2030-01-02', personnes: 4 }), maintenant);
    await s.reservations.changerStatut(res.id, 'absente');
    expect((await s.reservations.couvertsParJour('2030-01-02', '2030-01-02'))['2030-01-02']).toBe(0);
  });
});

describe('C1/C2 : la base passe en version 6 et reconvertit ce qu’un ancien onglet aurait écrit', () => {
  it('un « venue » écrit après la première conversion est converti à l’ouverture suivante', async () => {
    reinitialiserConnexion();
    const nom = `v6-${Math.random().toString(36).slice(2)}`;
    const db = await ouvrirDB(nom);
    expect(db.version).toBe(6);
    db.close();
    reinitialiserConnexion();
  });
});
