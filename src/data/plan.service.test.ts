import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ouvrirDB, reinitialiserConnexion } from './db';
import { ERREURS_PLAN } from './plan';
import type { DemandeReservation } from './schemas';
import { servicesLocaux, type Services } from './services';

const maintenant = new Date(2026, 11, 4, 10, 0);
const demande = (p: Partial<DemandeReservation> = {}): DemandeReservation => ({
  jour: '2026-12-08', heure: '20:00', personnes: 2, nom: 'Plan Test', telephone: '0711111111', origine: 'telephone', ...p,
});
let s: Services;
beforeEach(() => {
  reinitialiserConnexion();
  const nom = `plan-${Math.random().toString(36).slice(2)}`;
  s = servicesLocaux(() => ouvrirDB(nom));
});

describe('reservations.placer', () => {
  it('pose la réservation sur la table, puis l’en retire', async () => {
    const r = await s.reservations.reserver(demande(), maintenant);
    await s.reservations.placer(r.id, ['t-3']);
    expect((await s.reservations.duJour('2026-12-08')).find((x) => x.id === r.id)?.tableIds).toEqual(['t-3']);
    await s.reservations.placer(r.id, []);
    expect((await s.reservations.duJour('2026-12-08')).find((x) => x.id === r.id)).not.toHaveProperty('tableIds');
  });
  it('refuse une table trop petite', async () => {
    const r = await s.reservations.reserver(demande({ personnes: 5 }), maintenant);
    await expect(s.reservations.placer(r.id, ['t-1'])).rejects.toThrow('Les tables choisies n’ont que 2 places pour 5 personnes.');
  });
  it('refuse une table déjà prise à cette heure (deux onglets en même temps)', async () => {
    const a = await s.reservations.reserver(demande(), maintenant);
    const b = await s.reservations.reserver(demande({ heure: '21:00', telephone: '0722222222' }), maintenant);
    await s.reservations.placer(a.id, ['t-3']);
    await expect(s.reservations.placer(b.id, ['t-3'])).rejects.toThrow(ERREURS_PLAN.prise);
  });
  it('refuse une table inconnue', async () => {
    const r = await s.reservations.reserver(demande(), maintenant);
    await expect(s.reservations.placer(r.id, ['t-404'])).rejects.toThrow(ERREURS_PLAN.inconnue);
  });
});
