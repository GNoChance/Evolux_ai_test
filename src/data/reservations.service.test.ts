import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { couvertsReserves, creneauxDuService, ERREURS, REGLES } from './reservations';
import { ajouterJours } from './rules';
import type { DemandeReservation, Reservation } from './schemas';
import { genererReservations } from './seed';
import { servicesLocaux, surChangement, surNouvelleReservation, type Services } from './services';

let n = 0;
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  const nom = `resa-${++n}-${Math.random().toString(36).slice(2)}`;
  s = servicesLocaux(() => ouvrirDB(nom));
});

const maintenant = new Date(2026, 11, 4, 10, 0);
const JOUR = '2026-12-04';
const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
  jour: JOUR,
  heure: '20:00',
  personnes: 2,
  nom: '  Martin ',
  telephone: '06 00 00 00 01',
  origine: 'en-ligne',
  ...p,
});
const couvertsDuSoir = async () => couvertsReserves(await s.reservations.duJour(JOUR), JOUR, 'soir');

describe('reservations.reserver', () => {
  it('enregistre confirmée, nom et téléphone normalisés, non vue', async () => {
    const r = await s.reservations.reserver(demande({ note: '  Anniversaire ' }), maintenant);
    expect(r).toMatchObject({ nom: 'Martin', telephone: '0600000001', note: 'Anniversaire', statut: 'confirmee', service: 'soir', origine: 'en-ligne', creeeLe: maintenant.toISOString() });
    expect(r.vueLe).toBeUndefined();
    expect((await s.reservations.duJour(JOUR)).some((x) => x.id === r.id)).toBe(true);
  });
  it('note vide non stockée', async () => {
    const r = await s.reservations.reserver(demande({ note: '   ' }), maintenant);
    expect('note' in r).toBe(false);
  });
  it('refuse une demande invalide avec le message de la règle', async () => {
    await expect(s.reservations.reserver(demande({ nom: ' ' }), maintenant)).rejects.toThrow(ERREURS.nom);
  });
  it('refuse au-delà de la capacité, revérifié à l’écriture', async () => {
    // Remplit le soir jusqu'à ne laisser qu'une place (par paquets de 30 max, limite téléphone).
    for (let reste = REGLES.services.soir.capacite - (await couvertsDuSoir()) - 1; reste > 0; reste -= 30) {
      await s.reservations.reserver(demande({ personnes: Math.min(30, reste), origine: 'telephone' }), maintenant);
    }
    expect(await couvertsDuSoir()).toBe(REGLES.services.soir.capacite - 1);
    await expect(s.reservations.reserver(demande({ personnes: 2 }), maintenant)).rejects.toThrow(ERREURS.complet);
  });
  it('par téléphone : dépassement accepté', async () => {
    await s.reservations.reserver(demande({ personnes: 30, origine: 'telephone' }), maintenant);
    await expect(s.reservations.reserver(demande({ personnes: 30, origine: 'telephone' }), maintenant)).resolves.toBeDefined();
  });
  it('duJour trie par heure', async () => {
    await s.reservations.reserver(demande({ heure: '21:00' }), maintenant);
    await s.reservations.reserver(demande({ heure: '19:00' }), maintenant);
    const heures = (await s.reservations.duJour(JOUR)).map((r) => r.heure);
    expect(heures).toEqual([...heures].sort());
  });
});

describe('reservations.disponibilites', () => {
  it('applique les règles de l’origine', async () => {
    expect(await s.reservations.disponibilites(JOUR, 9, 'en-ligne', maintenant)).toEqual([]);
    expect(await s.reservations.disponibilites(JOUR, 9, 'telephone', maintenant)).toHaveLength(10);
  });
});

describe('reservations.changerStatut / couvertsParJour / marquerVues', () => {
  it('annulee libère les couverts', async () => {
    const r = await s.reservations.reserver(demande({ personnes: 6 }), maintenant);
    const avant = (await s.reservations.couvertsParJour(JOUR, JOUR))[JOUR]!;
    await s.reservations.changerStatut(r.id, 'annulee');
    expect((await s.reservations.couvertsParJour(JOUR, JOUR))[JOUR]).toBe(avant - 6);
  });
  it('couvertsParJour renvoie chaque jour, même vide', async () => {
    const c = await s.reservations.couvertsParJour('2030-01-01', '2030-01-03');
    expect(c).toEqual({ '2030-01-01': 0, '2030-01-02': 0, '2030-01-03': 0 });
  });
  it('changerStatut sur un id inconnu : erreur', async () => {
    await expect(s.reservations.changerStatut('nope', 'arrivee')).rejects.toThrow('Cette réservation n’existe plus.');
  });
  it('marquerVues', async () => {
    const r = await s.reservations.reserver(demande(), maintenant);
    await s.reservations.marquerVues([r.id], maintenant);
    expect((await s.reservations.duJour(JOUR)).find((x) => x.id === r.id)?.vueLe).toBe(maintenant.toISOString());
  });
});

describe('synchro entre onglets', () => {
  it('un message d’un autre onglet déclenche surChangement et surNouvelleReservation', async () => {
    const change = vi.fn();
    const nouvelle = vi.fn();
    const off1 = surChangement(change);
    const off2 = surNouvelleReservation(nouvelle);
    const autreOnglet = new BroadcastChannel('evolux');
    const r = { id: 'r-x', origine: 'en-ligne' } as Reservation;
    autreOnglet.postMessage({ type: 'reservation', reservation: r });
    await vi.waitFor(() => {
      expect(change).toHaveBeenCalled();
      expect(nouvelle).toHaveBeenCalledWith(r);
    });
    off1();
    off2();
    autreOnglet.close();
  });
  it('une réservation en ligne est annoncée aux autres onglets', async () => {
    const autreOnglet = new BroadcastChannel('evolux');
    const recus: unknown[] = [];
    autreOnglet.onmessage = (e) => recus.push(e.data);
    const r = await s.reservations.reserver(demande(), maintenant);
    await vi.waitFor(() => expect(recus).toContainEqual({ type: 'reservation', reservation: r }));
    autreOnglet.close();
  });
});

describe('migration v1 → v2', () => {
  it('garde les données existantes et ajoute des réservations de démo', async () => {
    const nom = `migr-${Math.random().toString(36).slice(2)}`;
    const v1 = await openDB(nom, 1, {
      upgrade(db) {
        for (const m of ['produits', 'employes', 'points']) db.createObjectStore(m, { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'cle' });
        for (const m of ['creneaux', 'pointages', 'livraisons', 'releves']) db.createObjectStore(m, { keyPath: 'id' }).createIndex('jour', 'jour');
        db.createObjectStore('ventes', { keyPath: 'jour' });
      },
    });
    await v1.put('meta', { cle: 'amorce', valeur: 'x' });
    await v1.put('meta', { cle: 'ventes-v2', valeur: 'x' });
    await v1.put('produits', { id: 'p-test', nom: 'Test', zone: 'sec', unite: 'kg', quantite: 7, seuil: 1, prixAchat: 1 });
    v1.close();
    reinitialiserConnexion();
    const db = await ouvrirDB(nom);
    expect((await db.get('produits', 'p-test'))?.quantite).toBe(7);
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
  });

  it('une base neuve contient des réservations de démo', async () => {
    reinitialiserConnexion();
    const db = await ouvrirDB(`neuve-${Math.random().toString(36).slice(2)}`);
    expect((await db.getAll('reservations')).length).toBeGreaterThan(0);
    expect(await db.get('meta', 'reservations-v1')).toBeDefined();
  });
});

describe('genererReservations', () => {
  it('reste sous 70 % de la capacité, déjà vues, créneaux valides', () => {
    const rs = genererReservations(new Date(2026, 11, 4, 10, 0));
    expect(rs.length).toBeGreaterThan(20);
    for (const service of ['midi', 'soir'] as const) {
      for (let i = 0; i < 7; i++) {
        const jour = ajouterJours('2026-12-04', i);
        expect(couvertsReserves(rs, jour, service)).toBeLessThanOrEqual(REGLES.services[service].capacite * 0.7);
      }
    }
    expect(rs.every((r) => r.vueLe && creneauxDuService(r.service).includes(r.heure))).toBe(true);
  });
  it('les réservations dont le repas est fini sont terminées', () => {
    const rs = genererReservations(new Date(2026, 11, 4, 16, 0));
    const midi = rs.filter((r) => r.jour === '2026-12-04' && r.service === 'midi');
    expect(midi.length).toBeGreaterThan(0);
    expect(midi.every((r) => r.statut === 'terminee')).toBe(true);
  });
});
