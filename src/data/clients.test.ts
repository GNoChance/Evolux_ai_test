import { describe, expect, it } from 'vitest';
import { csvContacts, fichesClients, statsClients } from './clients';
import type { Reservation } from './schemas';

let n = 0;
const r = (p: Partial<Reservation> = {}): Reservation => ({
  id: `r${++n}`,
  jour: '2026-12-01',
  heure: '20:00',
  service: 'soir',
  personnes: 2,
  nom: 'Martin',
  telephone: '0612345678',
  statut: 'venue',
  origine: 'telephone',
  creeeLe: '2026-11-20T10:00:00.000Z',
  ...p,
});
const maintenant = new Date(2026, 11, 4, 10, 0);

describe('fichesClients', () => {
  it('regroupe par téléphone et compte visites et no-shows', () => {
    const fiches = fichesClients(
      [r(), r({ jour: '2026-11-20' }), r({ statut: 'no-show', jour: '2026-11-10' }), r({ telephone: '0699999999', nom: 'Faure' })],
      {},
      maintenant,
    );
    const martin = fiches.find((f) => f.telephone === '0612345678')!;
    expect(fiches).toHaveLength(2);
    expect(martin.visites).toBe(2);
    expect(martin.noShows).toBe(1);
    expect(martin.reservations.map((x) => x.jour)).toEqual(['2026-12-01', '2026-11-20', '2026-11-10']);
  });
  it('nom et e-mail : ceux de la réservation la plus récente qui en a un', () => {
    const [f] = fichesClients(
      [
        r({ nom: 'M. Martin', email: 'ancien@example.com', creeeLe: '2026-10-01T10:00:00.000Z' }),
        r({ nom: 'Claire Martin', email: 'claire@example.com', creeeLe: '2026-11-01T10:00:00.000Z' }),
        r({ nom: 'Martin C.', creeeLe: '2026-11-15T10:00:00.000Z' }),
      ],
      {},
      maintenant,
    );
    expect(f!.nom).toBe('Martin C.');
    expect(f!.email).toBe('claire@example.com');
  });
  it('consentement : le dernier choix donné avec un e-mail fait foi', () => {
    const accord = fichesClients([r({ email: 'a@example.com', consentementLe: '2026-11-01T10:00:00.000Z' })], {}, maintenant)[0]!;
    expect(accord.consentementLe).toBe('2026-11-01T10:00:00.000Z');
    const retrait = fichesClients(
      [
        r({ email: 'a@example.com', consentementLe: '2026-11-01T10:00:00.000Z', creeeLe: '2026-11-01T10:00:00.000Z' }),
        r({ email: 'a@example.com', creeeLe: '2026-11-15T10:00:00.000Z' }),
      ],
      {},
      maintenant,
    )[0]!;
    expect(retrait.consentementLe).toBeUndefined();
  });
  it('prochaine réservation : la plus proche, confirmée, à partir d’aujourd’hui', () => {
    const [f] = fichesClients([r({ jour: '2026-12-10', statut: 'confirmee' }), r({ jour: '2026-12-06', statut: 'confirmee' }), r({ jour: '2026-12-05', statut: 'annulee' })], {}, maintenant);
    expect(f!.prochaine?.jour).toBe('2026-12-06');
  });
  it('notes de l’équipe rattachées par téléphone', () => {
    const [f] = fichesClients([r()], { '0612345678': 'Allergie fruits à coque' }, maintenant);
    expect(f!.notes).toBe('Allergie fruits à coque');
  });
  it('ignore les réservations anonymisées (sans téléphone)', () => {
    expect(fichesClients([r({ telephone: '', nom: 'Client supprimé' })], {}, maintenant)).toEqual([]);
  });
  it('triées par dernière venue, la plus récente d’abord', () => {
    const fiches = fichesClients([r({ jour: '2026-10-01' }), r({ telephone: '0699999999', nom: 'Faure', jour: '2026-11-30' })], {}, maintenant);
    expect(fiches.map((f) => f.nom)).toEqual(['Faure', 'Martin']);
  });
});

describe('statsClients', () => {
  it('visites et no-shows par téléphone', () => {
    const s = statsClients([r(), r(), r({ statut: 'no-show' }), r({ statut: 'confirmee' }), r({ telephone: '' })]);
    expect(s['0612345678']).toEqual({ visites: 2, noShows: 1 });
    expect(s['']).toBeUndefined();
  });
});

describe('csvContacts', () => {
  const fiche = (p: object) => ({ telephone: '0612345678', nom: 'Martin', visites: 1, noShows: 0, reservations: [], ...p });
  it('seulement les clients qui ont accepté, avec un e-mail ; séparateur ; et en-tête', () => {
    const csv = csvContacts([
      fiche({ email: 'a@example.com', consentementLe: '2026-11-01T10:00:00.000Z' }),
      fiche({ nom: 'Sans accord', email: 'b@example.com' }),
      fiche({ nom: 'Sans mail', consentementLe: '2026-11-01T10:00:00.000Z' }),
    ]);
    expect(csv.split('\r\n')).toEqual(['nom;email;telephone;consentement_le', 'Martin;a@example.com;0612345678;2026-11-01']);
  });
  it('guillemets et formules neutralisés', () => {
    const csv = csvContacts([fiche({ nom: '=HYPERLINK("x");"Bob"', email: 'a@example.com', consentementLe: '2026-11-01T10:00:00.000Z' })]);
    expect(csv.split('\r\n')[1]).toBe(`"'=HYPERLINK(""x"");""Bob"""` + ';a@example.com;0612345678;2026-11-01');
  });
});

describe('genererHistorique (démo)', () => {
  it('4 semaines passées, venues ou no-shows, un même nom = un même numéro, des habitués', async () => {
    const { genererHistorique } = await import('./seed');
    const hs = genererHistorique(maintenant);
    expect(hs.length).toBeGreaterThan(20);
    expect(hs.every((h) => h.jour < '2026-12-04' && h.jour >= '2026-11-06')).toBe(true);
    expect(hs.every((h) => h.statut === 'venue' || h.statut === 'no-show')).toBe(true);
    const telParNom = new Map<string, Set<string>>();
    for (const h of hs) telParNom.set(h.nom, (telParNom.get(h.nom) ?? new Set()).add(h.telephone));
    expect([...telParNom.values()].every((t) => t.size === 1)).toBe(true);
    const stats = statsClients(hs);
    expect(Object.values(stats).some((x) => x.visites >= 3)).toBe(true);
    expect(Object.values(stats).some((x) => x.noShows >= 1)).toBe(true);
  });
});
