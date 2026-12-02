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
    await s.reservations.changerStatut(r1.id, 'venue');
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
    await s.reservations.changerStatut(r.id, 'venue');
    await s.clients.enregistrerNotes('0712345678', 'Allergie');
    await s.clients.supprimer('0712345678', maintenant);
    expect(await s.clients.fiche('0712345678', maintenant)).toBeNull();
    const anonyme = (await s.reservations.duJour('2026-12-04')).find((x) => x.id === r.id);
    expect(anonyme).toMatchObject({ nom: CLIENT_SUPPRIME, telephone: '', personnes: 2, statut: 'venue' });
    expect(anonyme).not.toHaveProperty('email');
    expect(anonyme).not.toHaveProperty('consentementLe');
    expect(anonyme).not.toHaveProperty('note');
  });
});
