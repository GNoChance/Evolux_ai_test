import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { ERREURS, normaliserEmail, verifierDemande } from './reservations';
import type { DemandeReservation } from './schemas';
import { servicesLocaux, type Services } from './services';

const maintenant = new Date(2026, 11, 4, 10, 0);
const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
  jour: '2026-12-04', heure: '20:00', personnes: 2, nom: 'Martin', telephone: '0612345678', origine: 'en-ligne', ...p,
});

describe('e-mail dans la demande', () => {
  it('facultatif : absent ou vide, la demande passe', () => {
    expect(verifierDemande(demande(), [], maintenant)).toBeNull();
    expect(verifierDemande(demande({ email: '   ' }), [], maintenant)).toBeNull();
  });
  it('rempli : doit ressembler à une adresse', () => {
    expect(verifierDemande(demande({ email: 'c.martin@example.com' }), [], maintenant)).toBeNull();
    for (const email of ['martin', 'martin@', '@example.com', 'martin@example', 'mar tin@example.com']) {
      expect(verifierDemande(demande({ email }), [], maintenant)).toBe(ERREURS.email);
    }
  });
  it('normaliserEmail : espaces retirés, minuscules', () => {
    expect(normaliserEmail('  C.Martin@Example.COM ')).toBe('c.martin@example.com');
  });
});

describe('reservations.reserver : e-mail et consentement', () => {
  let s: Services;
  beforeEach(() => {
    reinitialiserConnexion();
    const nom = `email-${Math.random().toString(36).slice(2)}`;
    s = servicesLocaux(() => ouvrirDB(nom));
  });

  it('enregistre l’e-mail normalisé et la date du consentement', async () => {
    const r = await s.reservations.reserver(demande({ email: ' C.Martin@Example.com', consentement: true }), maintenant);
    expect(r.email).toBe('c.martin@example.com');
    expect(r.consentementLe).toBe(maintenant.toISOString());
  });
  it('sans consentement : e-mail gardé, pas de date', async () => {
    const r = await s.reservations.reserver(demande({ email: 'c.martin@example.com', consentement: false }), maintenant);
    expect(r.email).toBe('c.martin@example.com');
    expect(r).not.toHaveProperty('consentementLe');
  });
  it('consentement sans e-mail : ignoré', async () => {
    const r = await s.reservations.reserver(demande({ email: '  ', consentement: true }), maintenant);
    expect(r).not.toHaveProperty('email');
    expect(r).not.toHaveProperty('consentementLe');
  });
  it('e-mail invalide : refusé avec le message prévu', async () => {
    await expect(s.reservations.reserver(demande({ email: 'martin@' }), maintenant)).rejects.toThrow(ERREURS.email);
  });
});
