import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLIENT_SUPPRIME, ERREUR_CLIENT_A_VENIR } from './clients';
import { ouvrirDB, reinitialiserConnexion } from './db';
import type { DemandeReservation } from './schemas';
import { servicesLocaux, type Services } from './services';

const maintenant = new Date(2026, 11, 4, 10, 0);
const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
  jour: '2026-12-04', heure: '20:00', personnes: 2, nom: 'Test Client', telephone: '07 12 34 56 78', origine: 'telephone', ...p,
});
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  const nom = `clients-${Math.random().toString(36).slice(2)}`;
  s = servicesLocaux(() => ouvrirDB(nom));
});

describe('services.clients', () => {
  it('fiche reconstituée à partir des réservations du même numéro', async () => {
    const r1 = await s.reservations.reserver(demande({ email: 'test@example.com', consentement: true }), maintenant);
    await s.reservations.changerStatut(r1.id, 'arrivee');
    await s.reservations.reserver(demande({ jour: '2026-12-10', telephone: '0712345678' }), maintenant);
    const f = await s.clients.fiche('0712345678', maintenant);
    expect(f).toMatchObject({ nom: 'Test Client', email: 'test@example.com', visites: 1, noShows: 0 });
    expect(f!.reservations).toHaveLength(2);
    expect(f!.prochaine?.jour).toBe('2026-12-10');
    expect((await s.clients.tous(maintenant)).some((x) => x.telephone === '0712345678')).toBe(true);
    expect((await s.clients.stats())['0712345678']).toEqual({ visites: 1, noShows: 0 });
  });
  it('notes de l’équipe : enregistrées, puis effacées si vides', async () => {
    await s.reservations.reserver(demande(), maintenant);
    await s.clients.enregistrerNotes('0712345678', '  Allergie fruits à coque ');
    expect((await s.clients.fiche('0712345678', maintenant))!.notes).toBe('Allergie fruits à coque');
    await s.clients.enregistrerNotes('0712345678', '   ');
    expect((await s.clients.fiche('0712345678', maintenant))!.notes).toBeUndefined();
  });
  it('suppression refusée tant qu’une réservation est à venir', async () => {
    await s.reservations.reserver(demande({ jour: '2026-12-10' }), maintenant);
    await expect(s.clients.supprimer('0712345678', maintenant)).rejects.toThrow(ERREUR_CLIENT_A_VENIR);
  });
  it('suppression : réservations passées anonymisées, notes effacées, fiche disparue', async () => {
    const r = await s.reservations.reserver(demande({ email: 'test@example.com', consentement: true, note: 'Anniversaire' }), maintenant);
    await s.reservations.changerStatut(r.id, 'arrivee');
    await s.clients.enregistrerNotes('0712345678', 'Allergie');
    const annulee = await s.reservations.reserver(demande({ jour: '2026-12-10' }), maintenant);
    await s.reservations.changerStatut(annulee.id, 'annulee', { motif: 'M. Test Client a appelé' }, maintenant);
    await s.clients.supprimer('0712345678', maintenant);
    expect((await s.reservations.duJour('2026-12-10')).find((x) => x.id === annulee.id)).not.toHaveProperty('motifAnnulation');
    expect(await s.clients.fiche('0712345678', maintenant)).toBeNull();
    const anonyme = (await s.reservations.duJour('2026-12-04')).find((x) => x.id === r.id);
    expect(anonyme).toMatchObject({ nom: CLIENT_SUPPRIME, telephone: '', personnes: 2, statut: 'arrivee' });
    expect(anonyme).not.toHaveProperty('email');
    expect(anonyme).not.toHaveProperty('consentementLe');
    expect(anonyme).not.toHaveProperty('note');
    expect(anonyme).not.toHaveProperty('motifAnnulation');
  });
});

describe('services.clients : retrait du consentement', () => {
  it('retirerConsentement : la fiche n’a plus d’accord, les notes sont gardées', async () => {
    await s.reservations.reserver(demande({ email: 'test@example.com', consentement: true }), maintenant);
    await s.clients.enregistrerNotes('0712345678', 'Allergie');
    await s.clients.retirerConsentement('+33 7 12 34 56 78', new Date(2026, 11, 5));
    const f = await s.clients.fiche('0712345678', new Date(2026, 11, 5));
    expect(f!.consentementLe).toBeUndefined();
    expect(f!.notes).toBe('Allergie');
    await s.clients.enregistrerNotes('0712345678', 'Allergie, table au calme');
    expect((await s.clients.fiche('0712345678'))!.retraitLe).toBeDefined();
  });
});

describe('anciennes données de démo', () => {
  it('les réservations de démo d’avant sont rattachées au numéro du client de démo', async () => {
    const { openDB } = await import('idb');
    const { contactDemo } = await import('./seed');
    reinitialiserConnexion();
    const nom = `ancienne-demo-${Math.random().toString(36).slice(2)}`;
    const v4 = await openDB(nom, 4, {
      upgrade(db) {
        for (const m of ['produits', 'employes', 'points', 'articles', 'tables', 'commandes']) db.createObjectStore(m, { keyPath: 'id' });
        for (const m of ['creneaux', 'pointages', 'livraisons', 'releves']) db.createObjectStore(m, { keyPath: 'id' }).createIndex('jour', 'jour');
        db.createObjectStore('ventes', { keyPath: 'jour' });
        db.createObjectStore('meta', { keyPath: 'cle' });
        db.createObjectStore('reservations', { keyPath: 'id' }).createIndex('jour', 'jour');
        const m = db.createObjectStore('mouvements', { keyPath: 'id' });
        m.createIndex('produitId', 'produitId');
        m.createIndex('date', 'date');
      },
    });
    for (const cle of ['amorce', 'ventes-v2', 'reservations-v1', 'commande-v1', 'stock-v1', 'tva-v1']) await v4.put('meta', { cle, valeur: 'x' });
    const ancienne = { id: 'r-demo-2026-12-04-soir-0', jour: '2026-12-04', heure: '20:00', service: 'soir', personnes: 2, nom: 'Martin', telephone: '0600000001', statut: 'confirmee', origine: 'telephone', creeeLe: 'x', vueLe: 'x' };
    const vraie = { ...ancienne, id: 'r-1234', nom: 'Vrai Client', telephone: '0611111111' };
    await v4.put('reservations', ancienne);
    await v4.put('reservations', vraie);
    v4.close();
    const db = await ouvrirDB(nom);
    expect((await db.get('reservations', ancienne.id))!.telephone).toBe(contactDemo('Martin', new Date()).telephone);
    expect((await db.get('reservations', vraie.id))!.telephone).toBe('0611111111');
    db.close();
  });
});
