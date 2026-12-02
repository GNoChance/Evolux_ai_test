import { describe, expect, it } from 'vitest';
import {
  couvertsReserves,
  creneauxDisponibles,
  creneauxDuService,
  ERREURS,
  normaliserTelephone,
  raisonIndisponible,
  serviceDe,
  verifierDemande,
} from './reservations';
import type { CreneauDispo, DemandeReservation, Reservation } from './schemas';

const maintenant = new Date(2026, 11, 4, 10, 0); // ven. 4 déc. 2026, 10:00
const auj = '2026-12-04';

let n = 0;
const r = (p: Partial<Reservation> = {}): Reservation => ({
  id: `r-${++n}`,
  jour: auj,
  heure: '12:00',
  service: 'midi',
  personnes: 2,
  nom: 'Client',
  telephone: '0600000000',
  statut: 'confirmee',
  origine: 'en-ligne',
  creeeLe: maintenant.toISOString(),
  ...p,
});

describe('creneauxDuService', () => {
  it('midi : 12:00 à 13:30 par 30 min', () => expect(creneauxDuService('midi')).toEqual(['12:00', '12:30', '13:00', '13:30']));
  it('soir : 19:00 à 21:30 par 30 min', () => expect(creneauxDuService('soir')).toEqual(['19:00', '19:30', '20:00', '20:30', '21:00', '21:30']));
});

it('serviceDe', () => {
  expect(serviceDe('12:30')).toBe('midi');
  expect(serviceDe('21:30')).toBe('soir');
  expect(serviceDe('16:00')).toBeNull();
  expect(serviceDe('12:15')).toBeNull();
});

it('couvertsReserves ignore les annulées et les absentes, compte les terminées', () => {
  const rs = [
    r({ personnes: 4 }),
    r({ personnes: 2, statut: 'annulee' }),
    r({ personnes: 3, statut: 'absente' }),
    r({ personnes: 5, statut: 'terminee' }),
    r({ personnes: 6, service: 'soir', heure: '20:00' }),
    r({ personnes: 7, jour: '2026-12-05' }),
  ];
  expect(couvertsReserves(rs, auj, 'midi')).toBe(9);
});

describe('creneauxDisponibles en ligne', () => {
  it('10 créneaux, tous libres un jour vide', () => {
    expect(creneauxDisponibles(auj, 2, [], maintenant, 'en-ligne').filter((c) => c.disponible)).toHaveLength(10);
  });
  it('créneau à moins de 60 min indisponible', () => {
    const c = creneauxDisponibles(auj, 2, [], new Date(2026, 11, 4, 11, 30), 'en-ligne');
    expect(c.find((x) => x.heure === '12:00')!.disponible).toBe(false);
    expect(c.find((x) => x.heure === '12:30')!.disponible).toBe(true);
  });
  it('à 22:00 plus rien aujourd’hui, tout demain', () => {
    const soir = new Date(2026, 11, 4, 22, 0);
    expect(creneauxDisponibles(auj, 2, [], soir, 'en-ligne').some((c) => c.disponible)).toBe(false);
    expect(creneauxDisponibles('2026-12-05', 2, [], soir, 'en-ligne').every((c) => c.disponible)).toBe(true);
  });
  it('groupe qui ne rentre plus : indisponible, couverts et capacité exposés', () => {
    const c = creneauxDisponibles(auj, 3, [r({ personnes: 38 })], maintenant, 'en-ligne').find((x) => x.heure === '13:00')!;
    expect(c).toMatchObject({ disponible: false, couverts: 38, capacite: 40, depasse: true });
  });
  it('annulée libère la place', () => {
    expect(creneauxDisponibles(auj, 3, [r({ personnes: 38, statut: 'annulee' })], maintenant, 'en-ligne').every((c) => c.disponible)).toBe(true);
  });
  it('hors fenêtre (veille, J+31) ou > 8 personnes : liste vide', () => {
    expect(creneauxDisponibles('2026-12-03', 2, [], maintenant, 'en-ligne')).toEqual([]);
    expect(creneauxDisponibles('2027-01-04', 2, [], maintenant, 'en-ligne')).toEqual([]);
    expect(creneauxDisponibles('2027-01-03', 2, [], maintenant, 'en-ligne')).toHaveLength(10);
    expect(creneauxDisponibles(auj, 9, [], maintenant, 'en-ligne')).toEqual([]);
  });
});

describe('creneauxDisponibles téléphone', () => {
  it('créneau commencé et complet restent proposés, depasse signalé', () => {
    const c = creneauxDisponibles(auj, 4, [r({ personnes: 40 })], new Date(2026, 11, 4, 12, 40), 'telephone').find((x) => x.heure === '12:00')!;
    expect(c).toMatchObject({ disponible: true, depasse: true, couverts: 40 });
  });
  it('12 personnes acceptées, J+60 accepté, veille refusée', () => {
    expect(creneauxDisponibles(auj, 12, [], maintenant, 'telephone')).toHaveLength(10);
    expect(creneauxDisponibles('2027-02-02', 2, [], maintenant, 'telephone')).toHaveLength(10);
    expect(creneauxDisponibles('2026-12-03', 2, [], maintenant, 'telephone')).toEqual([]);
  });
});

describe('normaliserTelephone / verifierDemande', () => {
  const d = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
    jour: auj,
    heure: '20:00',
    personnes: 2,
    nom: 'Martin',
    telephone: '06 00 00 00 01',
    origine: 'en-ligne',
    ...p,
  });
  it('normalise', () => {
    expect(normaliserTelephone('+33 6 12 34 56 78')).toBe('0612345678');
    expect(normaliserTelephone('0033 6 12 34 56 78')).toBe('0612345678');
    expect(normaliserTelephone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normaliserTelephone('06.12.34-56 78')).toBe('0612345678');
  });
  it('accepte une demande valide et les formats usuels', () => {
    expect(verifierDemande(d(), [], maintenant)).toBeNull();
    expect(verifierDemande(d({ telephone: '+33 6 12 34 56 78' }), [], maintenant)).toBeNull();
    expect(verifierDemande(d({ telephone: '06-12-34-56-78' }), [], maintenant)).toBeNull();
  });
  it.each([
    [{ nom: '   ' }, ERREURS.nom],
    [{ telephone: '06 12 34' }, ERREURS.telephone],
    [{ personnes: 9 }, ERREURS.personnesEnLigne],
    [{ personnes: 0 }, ERREURS.personnes],
    [{ personnes: 2.5 }, ERREURS.personnes],
    [{ jour: '2027-01-04' }, ERREURS.fenetre],
    [{ heure: '16:00' }, ERREURS.creneau],
    [{ heure: '10:30' }, ERREURS.creneau],
    [{ jour: '2026-12-03' }, ERREURS.passe],
  ] as Array<[Partial<DemandeReservation>, string]>)('refuse %o', (p, msg) => expect(verifierDemande(d(p), [], maintenant)).toBe(msg));
  it('refuse un créneau à moins de 60 min', () => {
    expect(verifierDemande(d({ heure: '12:00' }), [], new Date(2026, 11, 4, 11, 30))).toBe(ERREURS.passe);
  });
  it('refuse un créneau complet en ligne', () => {
    expect(verifierDemande(d({ personnes: 2 }), [r({ personnes: 59, service: 'soir', heure: '19:00' })], maintenant)).toBe(ERREURS.complet);
  });
  it('téléphone : complet et 12 personnes acceptés, 31 refusé', () => {
    expect(verifierDemande(d({ origine: 'telephone', personnes: 12 }), [r({ personnes: 59, service: 'soir', heure: '19:00' })], maintenant)).toBeNull();
    expect(verifierDemande(d({ origine: 'telephone', personnes: 31 }), [], maintenant)).toBe(ERREURS.personnes);
  });
  it('téléphone : créneau déjà commencé accepté, veille refusée', () => {
    expect(verifierDemande(d({ origine: 'telephone', heure: '12:00' }), [], new Date(2026, 11, 4, 12, 40))).toBeNull();
    expect(verifierDemande(d({ origine: 'telephone', jour: '2026-12-03' }), [], maintenant)).toBe(ERREURS.passe);
  });
});

describe('raisonIndisponible', () => {
  const c = (p: Partial<CreneauDispo>): CreneauDispo => ({ heure: '20:00', service: 'soir', disponible: false, couverts: 0, capacite: 60, depasse: false, ...p });
  it('service plein : complet', () => expect(raisonIndisponible(c({ depasse: true, couverts: 60 }))).toBe(ERREURS.complet));
  it('trop tard : passé', () => expect(raisonIndisponible(c({}))).toBe(ERREURS.passe));
  it('créneau disparu de la liste : passé', () => expect(raisonIndisponible(undefined)).toBe(ERREURS.passe));
});
